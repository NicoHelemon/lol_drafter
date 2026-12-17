"""Versioned public analysis binary: Float64 consolidated values, directional masks.

The original observations stay in statistics_shards. This is a derived, optional
snapshot artifact; it must never gate publication of the authoritative data.
"""
from array import array
import gzip
import json
import math
import struct
import sys
import time
from pathlib import Path
from pipeline import ROLES, ROOT, encoded, digest, atomic_write

BUCKET = 'statistics-analysis'
VERSION = 1
MAGIC = b'DRAANA01'


def generate(directory, manifest, groups, model):
    started = time.perf_counter()
    catalogue_path = Path(directory) / 'role-catalogue.json'
    if not catalogue_path.exists():
        raise ValueError('A role catalogue is required for an analysis artifact')
    catalogue = json.loads(catalogue_path.read_text())
    ids = sorted((c['id'] for c in json.loads((ROOT / 'src/data/champions.json').read_text())), key=int)
    index = {c: i for i, c in enumerate(ids)}
    width = len(ids) * len(ROLES)
    size = width * (width - 1) // 2
    values = {r: array('d', [0.0]) * size for r in ('with', 'vs')}
    masks = {r: bytearray(size) for r in values}
    for key, pairs in groups.items():
        for p in pairs:
            if key != f"{p['candidateChampionId']}:{p['candidateRole']}":
                raise ValueError('Mixed analysis row')
            a = ROLES.index(p['candidateRole']) * len(ids) + index[p['candidateChampionId']]
            b = ROLES.index(p['otherRole']) * len(ids) + index[p['otherChampionId']]
            if a == b or p['candidateChampionId'] == p['otherChampionId']:
                raise ValueError('Self interaction in analysis data')
            relation = p['relation']
            if relation not in values or (relation == 'with' and p['candidateRole'] == p['otherRole']):
                raise ValueError('Invalid analysis relation')
            n, delta = p.get('games'), p['delta2']
            if delta is None or n is None or n <= 0:
                continue
            if type(n) is not int or not math.isfinite(delta) or abs(delta) > 100:
                raise ValueError('Invalid analysis direction')
            adjusted = 0.0 if model['k'] is None else delta * (n / (n + model['k']))
            lo, hi = min(a, b), max(a, b)
            pos = lo * (2 * width - lo - 1) // 2 + hi - lo - 1
            bit = 1 if a < b else 2
            if masks[relation][pos] & bit:
                raise ValueError('Duplicate analysis direction')
            masks[relation][pos] |= bit
            values[relation][pos] += -adjusted if relation == 'vs' and a > b else adjusted
    for data in values.values():
        for i in range(size):
            data[i] /= 2.0
        if sys.byteorder != 'little':
            data.byteswap()
    header = encoded(dict(version=VERSION, representation='consolidated-float64-triangle',
                          snapshotId=manifest['metadata']['snapshotId'], championIds=ids,
                          roles=ROLES, model=model, catalogue=catalogue,
                          metadata=manifest['metadata']))
    prefix = MAGIC + struct.pack('<I', len(header)) + header
    prefix += bytes((-len(prefix)) % 8)
    raw = prefix + values['with'].tobytes() + values['vs'].tobytes() + masks['with'] + masks['vs']
    compressed = gzip.compress(raw, compresslevel=6, mtime=0)
    sha = digest(compressed)
    descriptor = dict(version=VERSION, snapshotId=manifest['metadata']['snapshotId'],
                      file=f'analysis-{sha}.bin.gz', sha256=sha,
                      decodedSha256=digest(raw), compressedBytes=len(compressed),
                      decodedBytes=len(raw))
    folder = Path(directory) / 'analysis-v1'
    atomic_write(folder / descriptor['file'], compressed)
    atomic_write(folder / 'manifest.json', encoded(descriptor))
    return dict(descriptor=descriptor, bytes=compressed, folder=folder,
                generationSeconds=time.perf_counter() - started,
                championRoles=width, triangleEntries=size)


def publish_artifact(directory, manifest, groups, model):
    from artifact_storage import Storage
    artifact = generate(directory, manifest, groups, model)
    storage = Storage()
    storage.ensure_bucket()
    prefix = manifest['metadata']['snapshotId'] + '/v1/'
    # Immutable data object first; the small manifest is the final commit point.
    storage.put(prefix + artifact['descriptor']['file'], artifact['bytes'], 'application/octet-stream', '31536000')
    storage.put(prefix + 'manifest.json', encoded(artifact['descriptor']), 'application/json', '60')
    return dict(status='available', **artifact['descriptor'],
                generationSeconds=artifact['generationSeconds'], championRoles=artifact['championRoles'])
