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
# Other trains in the network get their own real replay windows: 213 consecutive
# timestamps of one NN4MSP vehicle where all six coaches were measured. Windows
# never overlap each other or the held-out Train_3 test window. They are shown
# as measurements only, without forecast (Train_1 and Train_2 were used in training).
OTHER_VEHICLES = ('Train_1', 'Train_2', 'Train_3')
WINDOWS = {'Train_1': 3, 'Train_2': 3, 'Train_3': 1}
observed = {}
others = {vehicle: {} for vehicle in OTHER_VEHICLES}
with gzip.open(ROOT / 'data/real/hvac_10min.csv.gz', 'rt', newline='') as stream:
    for row in csv.DictReader(stream):
        key = (row['timestamp_anonymous'], int(row['coach']))
        if row['vehicle'] == 'Train_3':
            observed[key] = row
        if row['vehicle'] in others:
            others[row['vehicle']][key] = row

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


def reading(row):
    return {
        'interior': round(float(row['interior']), 2),
        'setpoint': round(float(row['setpoint']), 2),
        'outdoor': round(float(row['outdoor']), 2),
        'supply': round(float(row['supply']), 2),
        'signed_error': round(float(row['error']), 2),
        'abs_error': round(float(row['abs_error']), 2),
    }


def pick_windows(rows, count, avoid):
    """Non-overlapping windows of 213 complete timestamps, preferring short real
    time spans (few gaps) and some measured exceedances, so the replay has events."""
    complete = sorted(t for t in {k[0] for k in rows} if all((t, c) in rows for c in range(1, 7)))
    candidates = []
    for start in range(0, len(complete) - 213 + 1, 20):
        times = complete[start:start + 213]
        if avoid and not (times[-1] < avoid[0] or times[0] > avoid[1]):
            continue
        hot = sum(any(float(rows[(t, c)]['abs_error']) >= 2.0 for c in range(1, 7)) for t in times)
        span_days = (int(times[-1][:2]) * 31 + int(times[-1][3:5])) - (int(times[0][:2]) * 31 + int(times[0][3:5]))
        score = -span_days * 2 + min(hot, 25) - max(0, hot - 40)
        candidates.append((score, times))
    chosen = []
    for score, times in sorted(candidates, key=lambda x: -x[0]):
        if all(times[-1] < c[0] or times[0] > c[-1] for c in chosen):
            chosen.append(times)
        if len(chosen) == count:
            break
    return sorted(chosen)


test_span = (timeline[0]['time'], timeline[-1]['time'])
windows = {}
for vehicle in OTHER_VEHICLES:
    avoid = test_span if vehicle == 'Train_3' else None
    for k, times in enumerate(pick_windows(others[vehicle], WINDOWS[vehicle], avoid), 1):
        rows = others[vehicle]
        windows[f'{vehicle}#{k}'] = {
            'vehicle': vehicle,
            'frames': [{'time': t, 'coaches': [reading(rows[(t, c)]) for c in range(1, 7)]} for t in times],
        }
        print(f"window {vehicle}#{k}: {times[0]} .. {times[-1]}")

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
    'windows': windows,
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
        for vehicle, rows in others.items() if vehicle == 'Train_1'
    },
}
(ROOT / 'dist/operations-real.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print(f"Built {len(timeline)} replay frames for the held-out Train_3 and {len(windows)} more real windows for other trains")
