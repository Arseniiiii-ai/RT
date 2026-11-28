"""Independent small-array and saved-prediction checks for reported binary metrics."""
from pathlib import Path
import csv, json, math
import numpy as np
from metrics import classification, ranking, choose_threshold

assert ranking([0,1,0,1],[.1,.9,.2,.8])=={'average_precision':1.,'roc_auc':1.}
tie=ranking([0,1,0,1],[.5,.5,.5,.5]);assert tie=={'average_precision':.5,'roc_auc':.5}
assert ranking([0,1],[1,0])['roc_auc']==0.
sample=classification([0,0,1,1],[.1,.6,.8,.2],.5)
assert sample['confusion_matrix']=={'tn':1,'fp':1,'fn':1,'tp':1}
assert sample['accuracy']==.5 and sample['precision']==.5 and sample['recall']==.5
root=Path(__file__).resolve().parents[1]
saved=json.loads((root/'evaluation.json').read_text())
rows=list(csv.DictReader((root/'test_predictions.csv').open()))
y=np.array([int(r['failure_next_7d']) for r in rows]);p=np.array([float(r['probability']) for r in rows])
assert len(y)==saved['test_rows'] and y.sum()==saved['test_positive_rows']
for name,threshold in [('at_0_5',.5),('at_calibration_f1_threshold',saved['at_calibration_f1_threshold']['threshold'])]:
    calculated=classification(y,p,threshold)
    assert calculated==saved[name]
for key,value in ranking(y,p).items():assert math.isclose(value,saved[key],abs_tol=1e-12)
# Verify the grouped AP against an intentionally slow direct threshold construction.
short_y=np.array([0,1,0,1,1,0]);short_p=np.array([.2,.7,.7,.4,.4,.2])
prev=0.;expected=0.
for threshold in sorted(set(short_p),reverse=True):
    m=classification(short_y,short_p,threshold);expected+=(m['recall']-prev)*m['precision'];prev=m['recall']
assert math.isclose(ranking(short_y,short_p)['average_precision'],expected)
threshold=choose_threshold(short_y,short_p)
assert classification(short_y,short_p,threshold)['f1']==max(classification(short_y,short_p,t)['f1'] for t in set(short_p))
print('Metric formula, tie handling, saved predictions and threshold-selection checks passed.')
