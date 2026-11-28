"""RT real-data pipeline. No synthetic observations or injected fault labels.

HVAC: +30 minute absolute temperature-error forecast; never mechanical-failure probability.
MetroPT: unsupervised condition monitoring evaluated against four published intervals.
Traficom: historical registration attributes, never operational readiness.
"""
from pathlib import Path
import argparse, json, math, zipfile, shutil, re
import numpy as np
import pandas as pd
import joblib
from sklearn.ensemble import HistGradientBoostingRegressor, IsolationForest
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score, confusion_matrix, accuracy_score, precision_score, recall_score, f1_score, roc_auc_score, average_precision_score

ROOT=Path(__file__).resolve().parents[1]
REAL=ROOT/'data/real';REPORT=ROOT/'reports';MODELS=ROOT/'models';DIST=ROOT/'dist'
for p in [REAL,REPORT,MODELS,DIST]:p.mkdir(parents=True,exist_ok=True)
def save_json(path,d):path.write_text(json.dumps(d,ensure_ascii=False,indent=2,allow_nan=False))
def fmt(t):return pd.Timestamp(t).strftime('%m-%d %H:%M')
def reg_metrics(y,p,baseline):
    y=np.asarray(y);p=np.asarray(p);actual=y>=2.;prediction=p>=2.
    base_class=np.asarray(baseline)>=2.
    return {'rows':len(y),'mae_c':float(mean_absolute_error(y,p)),'rmse_c':float(np.sqrt(mean_squared_error(y,p))),
        'r2':float(r2_score(y,p)),'persistence_mae_c':float(mean_absolute_error(y,baseline)),
        'mae_improvement_percent':float(100*(1-mean_absolute_error(y,p)/mean_absolute_error(y,baseline))),
        'threshold_c':2.,'threshold_meaning':'chosen temperature-deviation threshold, NOT an independent failure label',
        'accuracy':float(accuracy_score(actual,prediction)),'precision':float(precision_score(actual,prediction,zero_division=0)),
        'recall':float(recall_score(actual,prediction,zero_division=0)),'f1':float(f1_score(actual,prediction,zero_division=0)),
        'confusion_matrix_tn_fp_fn_tp':confusion_matrix(actual,prediction,labels=[False,True]).ravel().tolist(),
        'positive_prevalence':float(actual.mean()),'always_below_threshold_accuracy':float((~actual).mean()),
        'persistence_accuracy':float(accuracy_score(actual,base_class)),
        'persistence_precision':float(precision_score(actual,base_class,zero_division=0)),
        'persistence_recall':float(recall_score(actual,base_class,zero_division=0)),
        'persistence_f1':float(f1_score(actual,base_class,zero_division=0)),
        'roc_auc':float(roc_auc_score(actual,p)) if len(set(actual))>1 else None,
        'average_precision':float(average_precision_score(actual,p)) if actual.sum() else None}

def hvac(raw):
    data=pd.read_csv(raw/'hvac.csv');data['t']=pd.to_datetime('2000-'+data.Timestamp,format='%Y-%m-%d %H:%M:%S')
    allrows=[];observations=[];series={};summaries=[]
    for vehicle,d in data.groupby('Vehicle',sort=True):
        # Anchor year exists for arithmetic only: the source intentionally withholds its real year.
        d=d.set_index('t').sort_index();grid=d.drop(columns=['Timestamp','Vehicle']).resample('10min',label='right',closed='right').mean()
        counts=d.resample('10min',label='right',closed='right').size();grid.loc[counts<3,:]=np.nan
        peer=np.column_stack([grid[f'DeltaTemp_coach_{c}'].abs() for c in range(1,7)])
        peer_median=pd.DataFrame(peer,index=grid.index).median(axis=1)
        for coach in range(1,7):
            g=pd.DataFrame(index=grid.index);g['error']=grid[f'DeltaTemp_coach_{coach}'];g['abs_error']=g.error.abs()
            g['outdoor']=grid[f'coach_{coach}_OutdoorTemp'];g['interior']=grid[f'coach_{coach}_InteriorTemp'];g['setpoint']=grid[f'coach_{coach}_SetPointTemp'];g['supply']=grid[f'coach_{coach}_SupplyTemp']
            g['supply_setpoint']=g.supply-g.setpoint;g['peer_abs_median']=peer_median
            g['lag_10']=g.abs_error.shift(1);g['lag_30']=g.abs_error.shift(3)
            g['past_mean_30']=g.abs_error.rolling(3,min_periods=3).mean();g['past_mean_60']=g.abs_error.rolling(6,min_periods=6).mean();g['past_std_30']=g.abs_error.rolling(3,min_periods=3).std()
            g['change_10']=g.error.diff();g['hour_sin']=np.sin(2*np.pi*g.index.hour/24);g['hour_cos']=np.cos(2*np.pi*g.index.hour/24)
            g['target']=g.abs_error.shift(-3);g['target_time']=g.index+pd.Timedelta(minutes=30)
            # Require all intermediate bins to be observed: no interpolation through acquisition gaps.
            future_ok=pd.concat([g.abs_error.shift(-n).notna() for n in range(1,4)],axis=1).all(axis=1)
            g.loc[~future_ok,'target']=np.nan;g['vehicle']=vehicle;g['coach']=coach
            allrows.append(g)
            clean=g.dropna(subset=['abs_error','outdoor','interior','setpoint','supply'])
            key=f'{vehicle}/{coach}'
            selected=clean.iloc[::3]
            series[key]=[[fmt(t),*[round(float(row[x]),3) for x in ['abs_error','interior','setpoint','outdoor','supply']]] for t,row in selected.iterrows()]
            summaries.append({'vehicle':vehicle,'coach':coach,'rows':len(clean),'first':fmt(clean.index.min()),'last':fmt(clean.index.max()),'mean_error_c':float(clean.abs_error.mean()),'max_error_c':float(clean.abs_error.max()),'share_above_2c':float((clean.abs_error>=2).mean()),'last_error_c':float(clean.abs_error.iloc[-1])})
            obs=clean[['error','abs_error','outdoor','interior','setpoint','supply','vehicle','coach']].copy();obs.index=obs.index.strftime('%m-%d %H:%M');obs.index.name='timestamp_anonymous';observations.append(obs)
    features=['error','abs_error','outdoor','setpoint','supply','supply_setpoint','peer_abs_median','lag_10','lag_30','past_mean_30','past_mean_60','past_std_30','change_10','hour_sin','hour_cos']
    complete=pd.concat(allrows).reset_index(names='t').sort_values(['t','vehicle','coach']).dropna(subset=features+['target'])
    boundary=pd.Timestamp('2000-08-01');test_start=pd.Timestamp('2000-08-08')
    training=complete[(complete.vehicle!='Train_3')&(complete.target_time<boundary)]
    validation=complete[(complete.vehicle!='Train_3')&(complete.t>=boundary)&(complete.target_time<test_start)]
    test=complete[(complete.vehicle=='Train_3')&(complete.t>=test_start)]
    known_test=complete[(complete.vehicle!='Train_3')&(complete.t>=test_start)]
    assert len(training) and len(validation) and len(test)
    models={
      'ridge':make_pipeline(StandardScaler(),Ridge(alpha=10.)),
      'hist_gradient_boosting':HistGradientBoostingRegressor(max_iter=220,max_leaf_nodes=15,min_samples_leaf=40,learning_rate=.05,l2_regularization=1.,early_stopping=False,random_state=42),
    }
    validation_results={}
    for name,model in models.items():
        model.fit(training[features],training.target)
        pred=np.maximum(0,model.predict(validation[features]));validation_results[name]=float(mean_absolute_error(validation.target,pred))
    selected=min(validation_results,key=validation_results.get);model=models[selected]
    # No refit: train, calibration/selection and test are distinct.
    pred=np.maximum(0,model.predict(test[features]));known_pred=np.maximum(0,model.predict(known_test[features]))
    report={'data_kind':'real_operational_measurements','source':'NN4MSP / Hitachi Rail STS','raw_rows':len(data),'raw_columns':32,'vehicles':3,'coaches_per_vehicle':6,
      'target':'absolute interior-minus-setpoint temperature deviation 30 minutes ahead','target_unit':'degree Celsius','confirmed_failure_labels_available':False,
      'source_year':'withheld by source; internal year 2000 only anchors month/day arithmetic','aggregation':'right-closed 10-minute means, >=3 raw measurements; no imputation/interpolation',
      'features':features,'selected_model':selected,'selection_criterion':'minimum validation MAE on Train_1 and Train_2 only','validation_mae_c':validation_results,
      'split':{'training':{'vehicles':['Train_1','Train_2'],'target_before':'08-01 00:00','rows':len(training)},'validation':{'vehicles':['Train_1','Train_2'],'feature_from':'08-01 00:00','target_before':'08-08 00:00','rows':len(validation)},'test':{'vehicles':['Train_3'],'feature_from':'08-08 00:00','rows':len(test)}},
      'held_out_vehicle_test':reg_metrics(test.target,pred,test.abs_error),'known_vehicles_later_test':reg_metrics(known_test.target,known_pred,known_test.abs_error),
      'warnings':['Not a seven-day failure forecast.','Threshold labels are derived temperature excursions, not engineer-confirmed failures.','One held-out train; no KTZ transfer evidence.','No published operating year; no invented wagon age/mileage/cost.','Rows remain correlated in time; row-wise confidence intervals are inappropriate.']}
    per_coach={}
    for coach in range(1,7):
        mask=test.coach==coach;per_coach[str(coach)]=reg_metrics(test.loc[mask,'target'],pred[mask],test.loc[mask,'abs_error'])
    report['test_by_coach']=per_coach
    residual=np.abs(validation.target-np.maximum(0,model.predict(validation[features])))
    report['validation_absolute_error_90pct_c']=float(np.quantile(residual,.9))
    pd.concat(observations).to_csv(REAL/'hvac_10min.csv.gz',compression='gzip')
    exported=test[['t','target_time','vehicle','coach','target','abs_error']].copy();exported['prediction']=pred
    for column in ['t','target_time']:exported[column]=exported[column].dt.strftime('%m-%d %H:%M')
    exported.to_csv(REPORT/'hvac_test_predictions.csv.gz',index=False,compression='gzip')
    json_predictions={}
    for coach in range(1,7):
        s=exported[exported.coach==coach].iloc[::3]
        json_predictions[str(coach)]=[[r.target_time,round(float(r.target),3),round(float(r.prediction),3),round(float(r.abs_error),3),r.t] for r in s.itertuples()]
    joblib.dump({'model':model,'features':features,'target':report['target'],'provenance':report['source']},MODELS/'hvac_forecaster.joblib',compress=3)
    save_json(REPORT/'hvac_real_metrics.json',report)
    save_json(DIST/'hvac-real.json',{'report':report,'coaches':summaries,'series':series,'test_predictions':json_predictions})
    print('HVAC',json.dumps({'selected':selected,'validation':validation_results,'test':report['held_out_vehicle_test']},ensure_ascii=False),flush=True)

FAILURES=[('air_leak_1','2020-04-18 00:00','2020-04-18 23:59'),('air_leak_2','2020-05-29 23:30','2020-05-30 06:00'),('air_leak_3','2020-06-05 10:00','2020-06-07 14:30'),('air_leak_4','2020-07-15 14:30','2020-07-15 19:00')]
def metro(raw):
    with zipfile.ZipFile(raw/'metropt3.zip') as z:
        with z.open('MetroPT3(AirCompressor).csv') as stream:d=pd.read_csv(stream)
        (REAL/'MetroPT-source-description.pdf').write_bytes(z.read('Data Description_Metro.pdf'))
    d['timestamp']=pd.to_datetime(d.timestamp);d=d.set_index('timestamp');cols=[c for c in d.columns if not c.startswith('Unnamed')]
    g=d[cols].resample('10min',label='right',closed='right').agg(['mean','std']);g.columns=['__'.join(t) for t in g.columns]
    g['samples']=d.resample('10min',label='right',closed='right').size();g=g[g.samples>=30].dropna()
    features=[c for c in g.columns if c!='samples'];training=g[g.index<'2020-03-01'];cal=g[(g.index>='2020-03-01')&(g.index<'2020-04-01')];test=g[g.index>='2020-04-01']
    model=IsolationForest(n_estimators=250,max_samples=1024,random_state=42,n_jobs=2,contamination='auto');model.fit(training[features])
    calibration=-model.score_samples(cal[features]);threshold=float(np.quantile(calibration,.995));scores=-model.score_samples(g[features])
    g['anomaly_score']=scores;g['raw_alert']=scores>threshold
    g['persistent_alert']=g.raw_alert&g.raw_alert.shift(1,fill_value=False)&(g.index.to_series().diff()==pd.Timedelta(minutes=10))
    y=np.zeros(len(g),dtype=int);events=[]
    for name,start,end in FAILURES:
        start=pd.Timestamp(start);end=pd.Timestamp(end);during=(g.index>start)&(g.index<=end)
        y[during]=1;alerts=g.loc[during&g.persistent_alert]
        before=g.loc[(g.index>=start-pd.Timedelta(hours=24))&(g.index<start)&g.persistent_alert]
        events.append({'id':name,'start':str(start),'end':str(end),'observed_10min_bins':int(during.sum()),'alert_bins_during':len(alerts),'detected_during_interval':bool(len(alerts)),
          'first_detection':str(alerts.index.min()) if len(alerts) else None,'warning_in_previous_24h':bool(len(before)),
          'first_warning':str(before.index.min()) if len(before) else None,'warning_lead_hours':float((start-before.index.min()).total_seconds()/3600) if len(before) else None})
    g['reported_failure_interval']=y
    t=g[g.index>='2020-04-01'];actual=t.reported_failure_interval.to_numpy();prediction=t.persistent_alert.to_numpy()
    starts=t.index[(t.persistent_alert)&~t.persistent_alert.shift(1,fill_value=False)]
    cm=confusion_matrix(actual,prediction,labels=[0,1]).ravel().tolist()
    report={'data_kind':'real_operational_telemetry','source':'UCI MetroPT-3, DOI 10.24432/C5VW3R','raw_rows':len(d),'first':str(d.index.min()),'last':str(d.index.max()),'missing_raw':int(d.isna().sum().sum()),
      'aggregation':'right-closed 10-minute means/std; >=30 measurements; no interpolation','model':'IsolationForest','features':features,
      'training_period':'2020-02-01 to before 2020-03-01','calibration_period':'2020-03-01 to before 2020-04-01','test_period':'2020-04-01 onward',
      'training_bins':len(training),'calibration_bins':len(cal),'test_bins':len(t),'threshold':threshold,'threshold_rule':'99.5th percentile of March anomaly scores, selected without test event labels',
      'persistence':'two consecutive 10-minute above-threshold bins','events':events,'reported_events':4,'events_detected':sum(e['detected_during_interval'] for e in events),
      'accuracy_against_reported_intervals':float(accuracy_score(actual,prediction)),'precision_against_reported_intervals':float(precision_score(actual,prediction,zero_division=0)),
      'recall_against_reported_intervals':float(recall_score(actual,prediction,zero_division=0)),'f1_against_reported_intervals':float(f1_score(actual,prediction,zero_division=0)),
      'confusion_matrix_tn_fp_fn_tp':cm,'roc_auc_against_reported_intervals':float(roc_auc_score(actual,t.anomaly_score)),
      'average_precision_against_reported_intervals':float(average_precision_score(actual,t.anomaly_score)),
      'alert_bins_outside_reported_intervals':int(((actual==0)&prediction).sum()),'alert_episode_starts':len(starts),
      'unconfirmed_alert_bins_per_observed_day':float(((actual==0)&prediction).sum()/max(len(t)/144,1)),
      'warnings':['Four interval reports on one APU, not four independent vehicles.','Outside reported intervals is not independently certified healthy.','Dataset documentation inconsistently says 1 Hz and 0.1 Hz; downloaded timestamps are approximately 10 seconds apart.','Maintenance annotation after the May event references April; not silently corrected or used as a label.','Anomaly detection during a failure is not advance failure prediction.','Pre-24h warnings alone do not prove prognostic skill: background alert rate matters.']}
    g.to_parquet(REAL/'metropt_10min.parquet')
    t[['anomaly_score','raw_alert','persistent_alert','reported_failure_interval']].to_csv(REPORT/'metropt_test_predictions.csv.gz',compression='gzip')
    pd.DataFrame(FAILURES,columns=['event_id','start','end']).to_csv(REAL/'metropt_failure_intervals.csv',index=False)
    save_json(REPORT/'metropt_real_metrics.json',report);joblib.dump(model,MODELS/'metropt_isolation_forest.joblib',compress=3)
    hourly=g.resample('1h').agg({'TP3__mean':'mean','Oil_temperature__mean':'mean','Motor_current__mean':'mean','anomaly_score':'max','persistent_alert':'max','reported_failure_interval':'max'}).dropna()
    points=[[str(t),round(float(r['TP3__mean']),3),round(float(r['Oil_temperature__mean']),2),round(float(r['Motor_current__mean']),3),round(float(r.anomaly_score),5),bool(r.persistent_alert),int(r.reported_failure_interval)] for t,r in hourly.iterrows()]
    save_json(DIST/'metropt-real.json',{'report':report,'series':points})
    print('METRO',json.dumps({k:report[k] for k in ['raw_rows','events_detected','precision_against_reported_intervals','recall_against_reported_intervals','alert_bins_outside_reported_intervals']},ensure_ascii=False),flush=True)

def registry(raw):
    with zipfile.ZipFile(raw/'traficom-rolling-stock.zip') as z:
        with z.open(z.namelist()[0]) as f:d=pd.read_csv(f,sep=';',encoding='utf-8-sig',dtype=str)
    passenger=d[d.Laji=='Henkilöliikenteen vaunut'].copy();rows=[]
    def value(row,column):
        v=row.get(column);return None if pd.isna(v) else str(v)
    def number(row,column):
        v=value(row,column)
        try:return float(v.replace(',','.')) if v else None
        except ValueError:return None
    for _,row in passenger.iterrows():
        built=pd.to_datetime(value(row,'Valmistumispvm'),format='%d.%m.%Y',errors='coerce')
        rows.append({'series':value(row,'Sarjatunnus'),'number':value(row,'Sarjanro'),'subseries':value(row,'Alasarjanro'),'evn':value(row,'EU_sarjatunnus'),
          'built':built.strftime('%Y-%m-%d') if not pd.isna(built) else None,'year':int(built.year) if not pd.isna(built) else None,
          'age_at_snapshot_years':int(2022-built.year) if not pd.isna(built) else None,
          'axes':number(row,'Akseliluku'),'max_speed_kmh':number(row,'Suurin_nopeus'),'tare_t':number(row,'Taara'),'length_m':number(row,'Pituus_puskimineen')})
    report={'source':'Traficom national rolling stock open-data snapshot','snapshot_date':'2022-06-21','download_date':'2026-11-29','license':'CC BY 4.0','raw_rows':len(d),'portal_claimed_rows':10856,
      'parsed_passenger_coaches':len(rows),'categories':d.Laji.value_counts().to_dict(),'passenger_with_build_year':sum(r['year'] is not None for r in rows),
      'passenger_with_evn':sum(r['evn'] is not None for r in rows),'passenger_with_speed':sum(r['max_speed_kmh'] is not None for r in rows),
      'warnings':['Historical register, not a current fleet inventory.','No failure, repair, mileage, cost, route or readiness labels.','Some records may be historic or museum stock; no operational eligibility inferred.','Downloaded file is UTF-8 with BOM, despite portal ISO8859-1 description.','Portal row count differs from parsed rows by one; parsed count is reported.','Anonymous HVAC coach IDs cannot be joined to these Finnish vehicle IDs.']}
    pd.DataFrame(rows).to_csv(REAL/'passenger_coaches.csv',index=False);save_json(REPORT/'registry_audit.json',report);save_json(DIST/'registry-real.json',{'report':report,'coaches':rows})
    print('REGISTRY',json.dumps(report,ensure_ascii=False),flush=True)

def wheel_samples(raw):
    directory=DIST/'wheel-samples';directory.mkdir(exist_ok=True);examples=[];counts={};families={}
    with zipfile.ZipFile(raw/'faultseg-coco.zip') as z:
        for split in ['train','valid','test']:
            d=json.loads(z.read(split+'/_annotations.coco.json'));counts[split]={'images':len(d['images']),'annotations':len(d['annotations'])};families[split]={re.split(r'_jpg\.rf\.',i['file_name'])[0] for i in d['images']}
            if split=='test':
                cats={c['id']:c['name'] for c in d['categories']}
                for image in d['images'][:6]:
                    name=image['file_name'];dest=directory/name;dest.write_bytes(z.read('test/'+name))
                    labels=sorted({cats[a['category_id']] for a in d['annotations'] if a['image_id']==image['id']})
                    examples.append({'file':'wheel-samples/'+name,'labels':labels,'source':'https://zenodo.org/records/13162335','license':'CC BY 4.0','meaning':'source annotations, NOT RT predictions'})
    audit={'source':'FaultSeg, DOI 10.5281/zenodo.13162335','counts':counts,'source_filename_family_overlap':{a+'/'+b:len(families[a]&families[b]) for a in families for b in families if a<b},'model_trained':False,'warning':'Frame families do not overlap by filename, but adjacent frames from the same train may remain correlated. No vision accuracy claimed.'}
    save_json(REPORT/'faultseg_audit.json',audit);save_json(DIST/'wheels-real.json',{'report':audit,'examples':examples})

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--raw-dir',type=Path,default=ROOT/'data/raw');parser.add_argument('--only',choices=['hvac','metro','registry','wheels','all'],default='all');args=parser.parse_args()
    for name,fn in [('hvac',hvac),('metro',metro),('registry',registry),('wheels',wheel_samples)]:
        if args.only in ['all',name]:fn(args.raw_dir)
