"""Generate a compact file for an already-ready snapshot; never changes its pointer.

Used for first activation/backfills, without re-collecting Lolalytics or refitting.
"""
import argparse
import json
from pathlib import Path
import re
import tempfile
from pipeline import encoded, digest, validate
from publish import query, literal
from analysis_artifact import publish_artifact
from artifact_storage import prune


def backfill(snapshot=None, execute=query, upload=publish_artifact):
    if snapshot is None:
        snapshot = execute('select snapshot_id from public.statistics_current')[0]['snapshot_id']
    if not re.fullmatch('[a-f0-9]{64}', snapshot):
        raise ValueError('Invalid snapshot identifier')
    sid = literal(snapshot)
    row = execute(f'select metadata::text as metadata_json from public.statistics_snapshots where id={sid} and ready')
    if len(row) != 1:
        raise ValueError('Published snapshot unavailable')
    metadata = json.loads(row[0]['metadata_json'])
    model = execute(f'select model from public.statistics_calibrations where snapshot_id={sid}')[0]['model']
    catalogue = execute(f'select catalogue from public.statistics_role_catalogues where snapshot_id={sid}')[0]['catalogue']
    keys = execute(f'select candidate_key from public.statistics_shards where snapshot_id={sid} order by candidate_key')
    pairs = []
    for start in range(0, len(keys), 10):
        batch = keys[start:start + 10]
        rows = execute(f"select candidate_key,pairs::text as pairs_json from public.statistics_shards where snapshot_id={sid} and candidate_key in ({','.join(literal(x['candidate_key']) for x in batch)})")
        if {r['candidate_key'] for r in rows} != {r['candidate_key'] for r in batch}:
            raise ValueError('Snapshot changed during backfill')
        # Preserve 1.0 versus 1 in the original snapshot hash: management
        # API JSON serializers may otherwise coerce integral JSONB decimals.
        pairs.extend(p for r in rows for p in json.loads(r['pairs_json']))
    document = {**{k: v for k, v in metadata.items() if k != 'snapshotId'}, 'pairs': pairs}
    groups = validate(document)
    document['pairs'] = [p for key in sorted(groups) for p in groups[key]]
    if digest(encoded(document)) != snapshot:
        raise ValueError('Backfill snapshot identity mismatch')
    with tempfile.TemporaryDirectory() as folder:
        Path(folder, 'role-catalogue.json').write_bytes(encoded(catalogue))
        return upload(folder, dict(metadata=metadata), groups, model)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot', help='Default: current published snapshot')
    args = parser.parse_args()
    print(json.dumps(dict(analysisArtifact=backfill(args.snapshot or None), cleanup=prune()), indent=2))
