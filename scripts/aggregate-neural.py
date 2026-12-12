import json
from pathlib import Path
from statistics import median
import sys

def normalize(text):
    return ' '.join(text.casefold().split())

source = Path(sys.argv[1])
results = []
for file in sorted(source.glob('neural-*.json')):
    data = json.loads(file.read_text())
    results.extend(data['sample'])

results.sort(key=lambda row: row['count'])
expected = {index * 200 // 150 + 1 for index in range(150)}
unique = {row['count'] for row in results}
valid = len(results) == 150 and unique == expected and all(
    row['neuralStatus'] == 'PASS' and row['network'] == 'offline' and row['neuralText'].strip()
    for row in results
)
times = sorted(row['lastMs'] for row in results)
report = {
    'generationStatus': 'PASS' if valid else 'INCOMPLETE',
    'qualityReviewStatus': 'NOT_RUN',
    'expected': 150,
    'observed': len(unique),
    'uniqueProcedural': len({normalize(row['procedural']) for row in results}),
    'formatAccepted': sum(row.get('formatAccepted') is True for row in results),
    'uniqueNeural': len({normalize(row['neuralText']) for row in results}),
    'distantFactsAvailable': sum(row['context']['related'] is not None for row in results),
    'medianNeuralMs': median(times) if times else None,
    'p95NeuralMs': times[int((len(times) - 1) * 0.95)] if times else None,
    'results': results,
}
Path('results/v3-neural-benchmark.json').write_text(
    json.dumps(report, ensure_ascii=False, indent=2) + '\n'
)
print(json.dumps({key: value for key, value in report.items() if key != 'results'}))
if not valid:
    sys.exit(1)
