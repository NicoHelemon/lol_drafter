"""Publish a verified local snapshot to Supabase; promote only after all shards.

Requires SUPABASE_ACCESS_TOKEN (management token) and SUPABASE_PROJECT_REF.
This is an offline administrative command; it is never included in the frontend.
"""
import argparse
import json
import os
from itertools import combinations
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from pipeline import ROLES, digest, encoded, verify
from role_catalogue import validate as validate_catalogue
from calibration import context_key, fit, reusable, summarize


def literal(value):
    # SQL literal escaping, not shell quoting. PostgreSQL standard_conforming_strings.
    return "'" + value.replace("'", "''") + "'"


def query(sql):
    project = os.environ['SUPABASE_PROJECT_REF']
    if not project.isalnum():
        raise ValueError('Invalid project reference')
    request = Request(f'https://api.supabase.com/v1/projects/{project}/database/query',
                      data=json.dumps({'query': sql}).encode(),
                      headers={'Authorization': 'Bearer ' + os.environ['SUPABASE_ACCESS_TOKEN'],
                               'Content-Type': 'application/json'})
    with urlopen(request, timeout=60) as response:
        return json.load(response)


def publication_catalogue(directory, manifest):
    """Legacy snapshots remain readable, but only usable catalogues can go live."""
    if not manifest.get('roleCatalogueSha256'):
        raise ValueError('Publication requires a verified role catalogue')
    raw = (Path(directory) / 'role-catalogue.json').read_bytes()
    if digest(raw) != manifest['roleCatalogueSha256']:
        raise ValueError('Corrupt role catalogue')
    catalogue = validate_catalogue(json.loads(raw))
    if catalogue.get('fictional', False) is not False or catalogue['context'] != manifest['metadata']['context']:
        raise ValueError('Publication requires a real role catalogue matching the snapshot context')
    # Hall's condition on the 31 non-empty role subsets. General population
    # must admit a distinct champion per role before user picks and bans.
    eligible = {role: set() for role in ROLES}
    for row in catalogue['entries']:
        if row['games'] >= 5000:
            eligible[row['role']].add(row['championId'])
    for size in range(1, len(ROLES) + 1):
        for roles in combinations(ROLES, size):
            if len(set().union(*(eligible[r] for r in roles))) < size:
                raise ValueError(f'Role catalogue cannot form a legal general population for {roles}')
    return catalogue


def publish(directory, execute=query, max_batch_bytes=900_000, progress=None, artifact_publish=None):
    manifest, groups = verify(directory)  # No remote changes before full validation.
    metadata = manifest['metadata']
    if metadata['fictional']:
        raise ValueError('Refusing to promote fictional statistics to the shared daily source')
    if not all(manifest['coverage'].get(relation, 0) for relation in ('vs', 'with')):
        raise ValueError('Against and Synergy observations are required for promotion')
    catalogue = publication_catalogue(directory, manifest)
    catalogue_sql_value = literal(encoded(catalogue).decode())
    sid = literal(metadata['snapshotId'])
    meta = literal(encoded(metadata).decode())
    rows = execute(f"select metadata,ready from public.statistics_snapshots where id={sid}")
    if rows and rows[0]['metadata'] != metadata:
        raise ValueError('Existing snapshot has different metadata')
    ready = bool(rows and rows[0]['ready'])
    models = execute(f"select model from public.statistics_calibrations where snapshot_id={sid}")
    if models:
        model = models[0]['model']
    else:
        previous = execute(f"""select c.model from public.statistics_calibrations c
          join public.statistics_snapshots s on s.id=c.snapshot_id where s.ready
          and c.model->>'contextKey'={literal(context_key(metadata))}
          order by (c.model->>'fittedAt')::timestamptz desc limit 1""")
        model = previous[0]['model'] if previous and reusable(previous[0]['model'], metadata) else fit(*summarize(groups), metadata)
    model_sql = literal(encoded(model).decode())
    if not ready:
        execute(f"insert into public.statistics_snapshots(id,metadata) values({sid},{meta}::jsonb) on conflict do nothing")
        prefix = "insert into public.statistics_shards(snapshot_id,candidate_key,pairs) values"
        suffix = " on conflict(snapshot_id,candidate_key) do update set pairs=excluded.pairs"
        base_size = len(json.dumps({'query': prefix + suffix}).encode())
        batch, size = [], base_size
        uploaded = 0

        def write_batch(rows):
            nonlocal uploaded
            sql = prefix + ','.join(rows) + suffix
            try:
                execute(sql)
            except HTTPError as error:
                reason = error.read().decode('utf-8', errors='replace').lower()
                if (len(rows) > 1 and (error.code == 413 or
                        (error.code == 503 and any(s in reason for s in
                         ('request size too large', 'payload too large'))))):
                    middle = len(rows) // 2
                    write_batch(rows[:middle]); write_batch(rows[middle:])
                    return
                raise
            uploaded += len(rows)
            if progress:
                progress(uploaded, len(groups))

        for key, pairs in sorted(groups.items()):
            row = f"({sid},{literal(key)},{literal(encoded(pairs).decode())}::jsonb)"
            row_size = len(json.dumps(row).encode()) - 2
            if base_size + row_size > max_batch_bytes:
                raise ValueError('A shard exceeds the configured publication request limit')
            extra = row_size + bool(batch)
            if batch and size + extra > max_batch_bytes:
                write_batch(batch); batch, size = [], base_size
                extra = row_size
            batch.append(row); size += extra
        if batch:
            write_batch(batch)
    # Completeness verification AND pointer change in one database transaction.
    # Old current stays valid on any HTTP or SQL failure before/inside this query.
    execute(f"""begin;
      select pg_advisory_xact_lock(765432100);
      select id from public.statistics_snapshots where id={sid} for update;
      do $check$ begin
        if (select count(*) from public.statistics_shards where snapshot_id={sid}) <> {len(groups)}
          or (select coalesce(sum(jsonb_array_length(pairs)),0) from public.statistics_shards where snapshot_id={sid}) <> {manifest['pairCount']}
        then raise exception 'Incomplete snapshot';end if;
      end $check$;
      insert into public.statistics_calibrations(snapshot_id,model) values({sid},{model_sql}::jsonb) on conflict do nothing;
      do $model$ begin
        if (select model from public.statistics_calibrations where snapshot_id={sid}) is distinct from {model_sql}::jsonb
        then raise exception 'Calibration conflict';end if;
      end $model$;
      insert into public.statistics_role_catalogues(snapshot_id,catalogue)
        values({sid},{catalogue_sql_value}::jsonb) on conflict do nothing;
      do $catalogue$ begin
        if (select catalogue from public.statistics_role_catalogues where snapshot_id={sid})
            is distinct from {catalogue_sql_value}::jsonb
        then raise exception 'Role catalogue conflict';end if;
      end $catalogue$;
      update public.statistics_snapshots set ready=true where id={sid} and not ready;
      insert into public.statistics_current(singleton,snapshot_id) values(true,{sid})
        on conflict(singleton) do update set snapshot_id=excluded.snapshot_id;
      commit;""")
    result = {'snapshotId': metadata['snapshotId'], 'shards': len(groups), 'pairs': manifest['pairCount'], 'calibration':model,
              'catalogueEntries': len(catalogue['entries'])}
    if artifact_publish is not None:
        try:
            result['analysisArtifact'] = artifact_publish(directory, manifest, groups, model)
        except Exception as error:
            # A derived-file outage must not undo or fail a valid daily refresh.
            reason = type(error).__name__ + (f' HTTP {error.code}' if isinstance(error, HTTPError) else '')
            print('::warning::Analysis artifact unavailable; raw-data fallback remains active. ' + reason, flush=True)
            result['analysisArtifact'] = dict(status='unavailable', reason=reason)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    from analysis_artifact import publish_artifact
    print(json.dumps(publish(args.directory, artifact_publish=publish_artifact), indent=2))
