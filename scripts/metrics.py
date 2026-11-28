"""Binary metrics with explicit thresholds and tie-aware ranking. Requires numpy."""
import math
import numpy as np

def classification(y, probability, threshold):
    y=np.asarray(y,dtype=int); positive=np.asarray(probability)>=threshold
    tp=int(np.sum((y==1)&positive)); fp=int(np.sum((y==0)&positive))
    tn=int(np.sum((y==0)&~positive)); fn=int(np.sum((y==1)&~positive))
    divide=lambda a,b: float(a/b) if b else 0.0
    precision=divide(tp,tp+fp);recall=divide(tp,tp+fn);specificity=divide(tn,tn+fp)
    return {'threshold':float(threshold),'accuracy':divide(tp+tn,len(y)),
        'balanced_accuracy':(recall+specificity)/2,'precision':precision,'recall':recall,
        'f1':divide(2*tp,2*tp+fp+fn),'specificity':specificity,
        'negative_predictive_value':divide(tn,tn+fn),'false_positive_rate':1-specificity,
        'matthews_correlation':divide(tp*tn-fp*fn,math.sqrt((tp+fp)*(tp+fn)*(tn+fp)*(tn+fn))),
        'alert_rate':divide(tp+fp,len(y)),
        'confusion_matrix':{'tn':tn,'fp':fp,'fn':fn,'tp':tp},
        'support':{'negative':tn+fp,'positive':tp+fn},
        'class_0':{'precision':divide(tn,tn+fn),'recall':specificity,'f1':divide(2*tn,2*tn+fp+fn),'support':tn+fp},
        'class_1':{'precision':precision,'recall':recall,'f1':divide(2*tp,2*tp+fp+fn),'support':tp+fn}}

def ranking(y,probability):
    y=np.asarray(y,dtype=int);p=np.asarray(probability)
    order=np.argsort(-p,kind='stable');ys=y[order];ps=p[order]
    ends=np.r_[np.flatnonzero(ps[:-1]!=ps[1:]),len(ps)-1]
    tp=np.cumsum(ys)[ends];fp=ends+1-tp
    positives=int(y.sum());negatives=len(y)-positives
    recall=tp/max(positives,1);precision=tp/(ends+1)
    ap=float(np.sum(np.diff(np.r_[0,recall])*precision))
    tpr=np.r_[0,tp/max(positives,1)];fpr=np.r_[0,fp/max(negatives,1)]
    auc=float(np.sum(np.diff(fpr)*(tpr[:-1]+tpr[1:])/2))
    return {'average_precision':ap,'roc_auc':auc}

def choose_threshold(y,probability):
    """Select F1 threshold using calibration data only; prefer fewer alerts on ties."""
    y=np.asarray(y,dtype=int);p=np.asarray(probability)
    order=np.argsort(-p,kind='stable');ys=y[order];ps=p[order]
    ends=np.r_[np.flatnonzero(ps[:-1]!=ps[1:]),len(ps)-1]
    tp=np.cumsum(ys)[ends];fp=ends+1-tp;fn=int(y.sum())-tp
    denom=2*tp+fp+fn
    f1=np.divide(2*tp,denom,out=np.zeros(len(tp),dtype=float),where=denom!=0)
    best=int(np.argmax(f1))
    return float(ps[ends[best]])
