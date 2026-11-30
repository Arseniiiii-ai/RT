"""Join saved held-out predictions to real contemporaneous HVAC measurements.

The UI places six actual NN4MSP coaches at selected positions in a 24-position
interface scenario, including position 24. Other positions have no telemetry.
It does not claim that these coaches ran on the Kazakhstan route.
"""
from pathlib import Path
import csv
import gzip
import json

ROOT = Path(__file__).resolve().parents[1]
# Train_1 is replayed at the same timestamps for a second train in the network view.
# It was part of model training, so no forecast is shown for it, only measurements.
OTHER_VEHICLES = ('Train_1',)
observed = {}
others = {vehicle: {} for vehicle in OTHER_VEHICLES}
with gzip.open(ROOT / 'data/real/hvac_10min.csv.gz', 'rt', newline='') as stream:
    for row in csv.DictReader(stream):
        if row['vehicle'] == 'Train_3':
            observed[(row['timestamp_anonymous'], int(row['coach']))] = row
        elif row['vehicle'] in others:
            others[row['vehicle']][(row['timestamp_anonymous'], int(row['coach']))] = row

frames = {}
with gzip.open(ROOT / 'reports/hvac_test_predictions.csv.gz', 'rt', newline='') as stream:
    for row in csv.DictReader(stream):
        time = row['t']
        coach = int(row['coach'])
        source = observed[(time, coach)]
        frames.setdefault(time, {})[coach] = {
            'coach': coach,
            'interior': round(float(source['interior']), 2),
            'setpoint': round(float(source['setpoint']), 2),
            'outdoor': round(float(source['outdoor']), 2),
            'supply': round(float(source['supply']), 2),
            'signed_error': round(float(source['error']), 2),
            'abs_error': round(float(source['abs_error']), 2),
            'forecast_abs_error_30m': round(float(row['prediction']), 2),
        }

timeline = [{'time': time, 'coaches': [frames[time][c] for c in range(1, 7)]}
            for time in sorted(frames)]
assert len(timeline) == 213
assert all(len(frame['coaches']) == 6 for frame in timeline)
assert all(abs(c['interior']-c['setpoint']-c['signed_error']) < .011
           for frame in timeline for c in frame['coaches'])
out = {
    'scenario': {
        'label': 'Демонстрационный рейс №3/4 Нұрлы жол — Алматы-2',
        'composition_positions': 24,
        'instrumented_positions': 6,
        'source_coach_to_position': {'1': 1, '2': 2, '3': 3, '4': 12, '5': 18, '6': 24},
        'route_source': 'https://railways.kz/ru/news2026/s-5-noyabrya-otkryvaetsya-prodazha-biletov-na-poezda-stadler-po/',
        'gps_context_source': 'https://railways.kz/ru/news2026/passazhiry-mogut-sledit-za-dvizheniem-poezdov-v-rezhime-onlajn/',
        'telemetry_source': 'https://github.com/unina-sfere/NN4MSP',
        'meaning': '24 positions are an interface scenario, not verified actual consist size. '
                   'Route motion is schematic replay, not KTZ GPS. '
                   'Positions 1, 2, 3, 12, 18 and 24 show historical real NN4MSP Train_3 coach measurements; '
                   'other positions have no telemetry. Mapping source coach IDs to these positions is illustrative. '
                   'No claim that the source coaches operated on this Kazakhstan route.',
        'source_year': 'withheld by NN4MSP; month/day timestamps only',
        'temperature_alert_threshold_c': 2.0,
        'threshold_meaning': 'illustrative comfort rule, not a failure label or operating standard',
    },
    'frames': timeline,
    'other_vehicles': {
        vehicle: [
            [
                None if (frame['time'], c) not in rows else {
                    'coach': c,
                    'interior': round(float(rows[(frame['time'], c)]['interior']), 2),
                    'setpoint': round(float(rows[(frame['time'], c)]['setpoint']), 2),
                    'outdoor': round(float(rows[(frame['time'], c)]['outdoor']), 2),
                    'supply': round(float(rows[(frame['time'], c)]['supply']), 2),
                    'signed_error': round(float(rows[(frame['time'], c)]['error']), 2),
                    'abs_error': round(float(rows[(frame['time'], c)]['abs_error']), 2),
                }
                for c in range(1, 7)
            ]
            for frame in timeline
        ]
        for vehicle, rows in others.items()
    },
}
(ROOT / 'dist/operations-real.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print(f"Built {len(timeline)} real replay frames for six coaches, including position 24; 18 positions remain uninstrumented")
