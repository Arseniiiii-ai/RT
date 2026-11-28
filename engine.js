(function(root){
'use strict';
const sigmoid=x=>1/(1+Math.exp(-Math.max(-25,Math.min(25,x))));
function risk(w,model,stress=0){
 const features=[1,w.age/35,w.km/50000,Math.min(1,w.cold+stress),w.missing?.25:Math.min(1,w.errors/10+stress*.4),w.missing?.25:Math.min(1,w.deficit/12+stress*.4),Number(w.missing)];
 const z=features.reduce((s,x,i)=>s+x*model.weights[i],0);
 return sigmoid(model.cal_a*z+model.cal_b);
}
function prepare(data,cfg){return data.fleet.map(w=>({...w,p:risk(w,data.model,cfg.stress)}));}
function combinations(items,k){if(k===0)return [[]]; if(items.length<k)return [];return items.flatMap((v,i)=>combinations(items.slice(i+1),k-1).map(t=>[v,...t]));}
function evaluate(data,cfg,routeIds,policy='risk'){
 const fleet=prepare(data,cfg), removed=new Set(), repaired=new Set();
 const eventCost=cfg.eventCost, detach=.4, repairEffect=.7, repairCost=35000;
 for(const r of routeIds){
   const candidates=fleet.filter(w=>w.route===r).sort((a,b)=>Number(b.ready===false)-Number(a.ready===false)||(policy==='risk'?b.p-a.p:b.age-a.age));
   candidates.slice(0,16).forEach(w=>removed.add(w.id));
 }
 const benefit=w=>w.p*detach*eventCost*repairEffect-repairCost;
 const eligible=fleet.filter(w=>!removed.has(w.id)&&w.ready&&w.window&&benefit(w)>0)
  .sort((a,b)=>policy==='risk'?benefit(b)-benefit(a):b.age-a.age);
 eligible.slice(0,cfg.slots).forEach(w=>repaired.add(w.id));
 let failures=0, readyDays=0, travel=0, uncoveredCost=0;
 const perRoute=data.routes.map(r=>{
  const active=fleet.filter(w=>w.route===r.id&&!removed.has(w.id));
  const newCount=routeIds.includes(r.id)?16:0;
  const fail=active.filter(w=>w.ready).reduce((s,w)=>s+w.p*(repaired.has(w.id)?1-repairEffect:1)*detach,0)+newCount*.02*detach;
  const repairs=active.filter(w=>repaired.has(w.id)).length;
  const available=active.filter(w=>w.ready).length+newCount;
  const days=Math.max(0,available*7-repairs-fail*2);
  const uncovered=(32-available)*7;
  failures+=fail;readyDays+=days;travel+=days*r.dailyKm;uncoveredCost+=uncovered*r.margin/32;
  return {...r,newCount,repairs,failures:fail,readyDays:days,withdrawn:fleet.filter(w=>w.route===r.id&&removed.has(w.id)).map(w=>w.id)};
 });
 const transfer=data.routes.filter(r=>routeIds.includes(r.id)).reduce((s,r)=>s+r.transfer,0);
 const cost=failures*eventCost+repaired.size*repairCost+transfer+uncoveredCost;
 return {fleet,routeIds,removed:[...removed],repaired:[...repaired],perRoute,failures,ktg:readyDays/(fleet.length*7),dailyKm:travel/(fleet.length*7),cost,transfer,repairCost:repaired.size*repairCost,uncoveredCost,assumptions:{detach,repairEffect,repairCost,eventCost,newFailureProbability:.02,repairDays:1,unplannedDays:2},policy};
}
function optimize(data,cfg){
 const compatible=data.routes.filter(r=>r.compatible).map(r=>r.id), count=Math.min(cfg.bundles,compatible.length);
 const candidates=combinations(compatible,count).filter(set=>!cfg.social||count===0||set.some(id=>data.routes.find(r=>r.id===id).social));
 if(!candidates.length)return {status:'infeasible',message:'Не удалось выполнить обязательное покрытие социального маршрута.'};
 const ranked=[...candidates].sort((a,b)=>b.reduce((s,id)=>s+data.routes.find(r=>r.id===id).margin,0)-a.reduce((s,id)=>s+data.routes.find(r=>r.id===id).margin,0));
 const baseline=evaluate(data,cfg,ranked[0],'age');
 let best=null, feasible=0;
 candidates.forEach(set=>{const plan=evaluate(data,cfg,set);if(cfg.guardReady&&plan.ktg+1e-12<baseline.ktg)return;feasible++;if(!best||plan.cost<best.cost)best=plan;});
 if(!best)return {status:'infeasible',message:'Нет плана, сохраняющего готовность. Требуется изменить ограничения.'};
 return {status:'optimal_in_demo_model',best,baseline,examined:candidates.length,feasible,unused:cfg.bundles-count,saving:baseline.cost-best.cost};
}
const api={risk,prepare,evaluate,optimize,combinations};
if(typeof module!=='undefined'&&module.exports)module.exports=api; else root.RailEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this);
