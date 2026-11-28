const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),engine=require(root+'/dist/engine.js'),data=JSON.parse(fs.readFileSync(root+'/dist/data.json'));
let count=0;
for(let bundles=0;bundles<=4;bundles++)for(const slots of [0,1,4,8,12])for(const social of [false,true])for(const stress of [0,.25])for(const eventCost of [200000,1200000,2400000])for(const guardReady of [false,true]){
 const cfg={bundles,slots,social,stress,eventCost,guardReady},r=engine.optimize(data,cfg),p=r.best;
 assert(p);assert.equal(p.routeIds.length,Math.min(bundles,4));assert.equal(new Set(p.routeIds).size,p.routeIds.length);
 assert(p.routeIds.every(id=>data.routes.find(x=>x.id===id).compatible));
 if(social&&bundles)assert(p.routeIds.some(id=>data.routes.find(x=>x.id===id).social));
 assert.equal(p.removed.length,p.routeIds.length*16);assert.equal(new Set(p.removed).size,p.removed.length);
 assert(p.repaired.length<=slots);assert(p.repaired.every(id=>{const w=p.fleet.find(w=>w.id===id);return w.window&&w.ready&&!p.removed.includes(id)}));
 assert(p.fleet.every(w=>Number.isFinite(w.p)&&w.p>0&&w.p<1));assert(p.ktg>=0&&p.ktg<=1);if(guardReady)assert(p.ktg+1e-12>=r.baseline.ktg);
 assert(p.cost<=r.baseline.cost+.0001,'Plan should not exceed transparent baseline');
 for(const set of engine.combinations(data.routes.filter(x=>x.compatible).map(x=>x.id),Math.min(bundles,4))){if(social&&bundles&&!set.some(id=>data.routes.find(x=>x.id===id).social))continue;const q=engine.evaluate(data,cfg,set);if(!guardReady||q.ktg+1e-12>=r.baseline.ktg)assert(p.cost<=q.cost+.0001)}
 count++;
}
const html=fs.readFileSync(root+'/dist/index.html','utf8');assert(!html.includes('__DATA__'));
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);for(const s of scripts)if(s.trim()&&!s.trim().startsWith('{'))new Function(s);
console.log(JSON.stringify({passed:true,scenario_combinations:count,checks:'supply, compatibility, social coverage, repair windows, disjoint actions, probability bounds, objective enumeration, baseline, JS syntax'}));
console.log(JSON.stringify({defaultPlan:engine.optimize(data,{bundles:3,slots:8,social:true,guardReady:true,stress:0,eventCost:1200000}).best.routeIds}));
