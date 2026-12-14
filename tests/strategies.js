// Strategy check: how often naive rules vs a careful visible estimate pick the best lane. Usage: node tests/strategies.js sim.js
const fs=require('fs');eval(fs.readFileSync(process.argv[2],'utf8')+';global.SIM=SIM;');
const N=4000;const st={};
for(let p=0;p<5;p++){let r={fewPeople:0,fewItems:0,estimate:0,lostEst:0,lostItems:0,lostPeople:0,end:0};
for(let s=0;s<N;s++){const store=SIM.makeFairStore(SIM.hash('x'+s+':'+p),p);const f=SIM.outcomes(store);
const ok=store.lanes.map((l,i)=>f[i]!=null?i:-1).filter(i=>i>=0);const best=Math.min(...ok.map(i=>f[i]));
const by=fn=>ok.reduce((a,i)=>fn(i)<fn(a)?i:a,ok[0]);
const items=i=>store.lanes[i].queue.reduce((a,c)=>a+c.items,0);const ppl=i=>store.lanes[i].queue.length;
const e=by(i=>SIM.estimate(store.lanes[i],store.you)),fi=by(items),fp=by(ppl);
r.estimate+=f[e]-best<=5;r.fewItems+=f[fi]-best<=5;r.fewPeople+=f[fp]-best<=5;r.lostEst+=f[e]-best;r.lostItems+=f[fi]-best;r.lostPeople+=f[fp]-best;r.end+=Math.max(...ok.map(i=>f[i]));}
for(const k in r)r[k]=Math.round(r[k]/N*100)/100;console.log(p,SIM.PLANS[p].title,JSON.stringify(r));}
