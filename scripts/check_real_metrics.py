"""Independent checks against saved per-row real-data predictions and source files."""
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import zipfile

import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score, confusion_matrix

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--raw-dir', type=Path, default=ROOT/'data/raw')
args = parser.parse_args()
report = json.loads((ROOT/'reports/hvac_real_metrics.json').read_text())
pred = pd.read_csv(ROOT/'reports/hvac_test_predictions.csv.gz')
assert len(pred) == report['split']['test']['rows'] == 1278
assert pred.vehicle.unique().tolist() == ['Train_3']
assert pred.t.min() >= '08-08 00:00'
feature_time = pd.to_datetime('2000-'+pred.t, format='%Y-%m-%d %H:%M')
target_time = pd.to_datetime('2000-'+pred.target_time, format='%Y-%m-%d %H:%M')
assert ((target_time-feature_time)==pd.Timedelta(minutes=30)).all()
assert np.isfinite(pred[['target','prediction','abs_error']].to_numpy()).all()
assert (pred.target>=0).all() and (pred.prediction>=0).all()
result = report['held_out_vehicle_test']
def close(a,b): assert abs(a-b)<1e-10, (a,b)
close(mean_absolute_error(pred.target,pred.prediction),result['mae_c'])
close(np.sqrt(mean_squared_error(pred.target,pred.prediction)),result['rmse_c'])
close(r2_score(pred.target,pred.prediction),result['r2'])
close(mean_absolute_error(pred.target,pred.abs_error),result['persistence_mae_c'])
close(100*(1-result['mae_c']/result['persistence_mae_c']),result['mae_improvement_percent'])
actual=pred.target>=2; forecast=pred.prediction>=2
assert confusion_matrix(actual,forecast,labels=[False,True]).ravel().tolist()==result['confusion_matrix_tn_fp_fn_tp']
assert report['split']['training']['vehicles']==['Train_1','Train_2']
assert report['split']['validation']['vehicles']==['Train_1','Train_2']
assert report['split']['test']['vehicles']==['Train_3']

metro=json.loads((ROOT/'reports/metropt_real_metrics.json').read_text())
mp=pd.read_csv(ROOT/'reports/metropt_test_predictions.csv.gz')
assert len(mp)==metro['test_bins']
assert int(((mp.persistent_alert==True)&(mp.reported_failure_interval==1)).sum())==0
assert metro['events_detected']==0 and metro['reported_events']==4
assert all(not event['detected_during_interval'] for event in metro['events'])
registry=pd.read_csv(ROOT/'data/real/passenger_coaches.csv')
audit=json.loads((ROOT/'reports/registry_audit.json').read_text())
assert len(registry)==audit['parsed_passenger_coaches']==679
assert int(registry.year.notna().sum())==audit['passenger_with_build_year']
assert int(registry.max_speed_kmh.notna().sum())==audit['passenger_with_speed']
assert ((registry.loc[registry.year.notna(),'age_at_snapshot_years']+registry.loc[registry.year.notna(),'year'])==2022).all()

operations=json.loads((ROOT/'dist/operations-real.json').read_text())
assert operations['scenario']['composition_positions']==24
assert operations['scenario']['instrumented_positions']==6
assert operations['scenario']['source_coach_to_position']=={'1':1,'2':2,'3':3,'4':12,'5':18,'6':24}
assert len(operations['frames'])==213
assert all(len(frame['coaches'])==6 for frame in operations['frames'])
assert operations['frames'][14]['time']=='08-10 08:00'
assert abs(operations['frames'][14]['coaches'][2]['abs_error']-3.38)<1e-9
assert any(frame['coaches'][5]['abs_error']>=2 for frame in operations['frames'])

manifest=json.loads((ROOT/'data/real/source_manifest.json').read_text())
if args.raw_dir.exists():
    for name,spec in manifest['sources'].items():
        raw=args.raw_dir/name
        assert raw.exists(),raw
        assert raw.stat().st_size==spec['bytes'],name
        sha=hashlib.file_digest(raw.open('rb'),'sha256').hexdigest()
        assert sha==spec['sha256'],name
    hvac=pd.read_csv(args.raw_dir/'hvac.csv')
    assert len(hvac)==report['raw_rows'] and hvac.shape[1]==report['raw_columns']
    assert len(hvac[['Vehicle','Timestamp']].drop_duplicates())==len(hvac)
    assert hvac.Vehicle.nunique()==3
    for c in range(1,7):
        err=hvac[f'coach_{c}_InteriorTemp']-hvac[f'coach_{c}_SetPointTemp']
        assert np.allclose(err,hvac[f'DeltaTemp_coach_{c}'])
    with zipfile.ZipFile(args.raw_dir/'faultseg-coco.zip') as z:
        w=json.loads(z.read('test/_annotations.coco.json'))
        assert len(w['images'])==9
    print('Source hashes and raw HVAC identity: OK')
else:
    print('Raw source directory absent; saved-prediction and processed-data checks ran')
print('Real-data metrics, split, registry and negative MetroPT result: OK')
