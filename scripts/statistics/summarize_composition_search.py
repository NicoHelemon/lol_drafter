"""Summarize the offline Chromium experiment; never reruns a simulation.

python scripts/statistics/summarize_composition_search.py OUTPUT_DIR
"""
import csv
import itertools
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
experiment = json.loads((root / 'chromium-search.json').read_text())
reference_path = root / 'scout-wide-8-exact-reference.json'
quality = []
if reference_path.exists():
    reference = json.loads(reference_path.read_text())
    wanted = [r['id'] for r in reference['top']]
    reference_means = {r['id']: r['mean'] for r in reference['top']}
    for row in experiment['rows']:
        if row['kind'] != 'scout-wide' or row['n'] != reference['n']:
            continue
        recommendations = row['result']['recommendations']
        actual = [r['id'] for r in recommendations]
        quality.append({
            'seed': row['seed'], 'reference': 'exhaustive weighted mean',
            'allied_compositions': reference['count'], 'enemy_support': reference['N'],
            'top5': len(set(wanted[:5]) & set(actual[:5])),
            'top10': len(set(wanted[:10]) & set(actual[:10])),
            'best_regret': max(0, reference['top'][0]['mean'] - reference_means.get(actual[0], recommendations[0]['mean'])),
            'final_mean_roundoff': recommendations[0]['mean'] - reference_means.get(actual[0], recommendations[0]['mean']),
            'retention': {phase: {
                'top5': len(set(wanted[:5]) & set(ids)),
                'top10': len(set(wanted[:10]) & set(ids)),
            } for phase, ids in row['selections'].items()},
        })
general = [r for r in experiment['rows'] if r['kind'] == 'general' and r['n'] == 5]
stability = []
for a, b in itertools.combinations(general, 2):
    ai = [r['id'] for r in a['result']['recommendations']]
    bi = [r['id'] for r in b['result']['recommendations']]
    stability.append({'seeds': [a['seed'], b['seed']],
                      'top5Overlap': len(set(ai[:5]) & set(bi[:5])),
                      'top10Overlap': len(set(ai[:10]) & set(bi[:10])),
                      'sameBest': ai[0] == bi[0]})
(root / 'quality.json').write_text(json.dumps({
    'snapshot': experiment['snapshot'], 'chromium': experiment['chromium'],
    'quality': quality, 'general5Stability': stability,
}, indent=2) + '\n')
with (root / 'benchmarks.csv').open('w', newline='') as stream:
    writer = csv.writer(stream)
    writer.writerow(['population', 'pool_size', 'seed', 'allied_compositions',
                     'feasible', 'finalists', 'exact_search', 'seconds'])
    for row in experiment['rows']:
        result = row['result']
        writer.writerow([row['kind'], row['n'], row['seed'], result['explored'],
                         result['feasible'], result['finalists'], result['exact'], row['ms'] / 1000])
print(json.dumps({'quality': quality, 'stability': stability}, indent=2))
