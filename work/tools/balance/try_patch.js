// Vá THỬ (không đụng ConfigData): node -r work/tools/balance/try_patch.js work/tools/balance/sim.js ...
// PATCH=<json>: {"skill":{"30823":{"var_3_effect":65}},"hq":{"10830":{"hp":1.2,"hp_inc":1.2}}} — hq NHÂN trường hero_quality của hero đó.
const fs=require('fs'); const P=process.env.PATCH&&JSON.parse(fs.readFileSync(process.env.PATCH,'utf8'));
const orig=fs.readFileSync;
fs.readFileSync=function(p,o){ const r=orig.apply(this,arguments);
  if(P&&typeof p==='string'&&p.endsWith('ConfigData.json')){ const d=JSON.parse(typeof r==='string'?r:r.toString('utf8'));
    for(const s of d.skill){ const x=P.skill&&P.skill[s.id]; if(x) Object.assign(s,x); }
    if(P.hq) for(const q of d.hero_quality){ const x=P.hq[q.hero_id]; if(x) for(const k in x) q[k]=q[k]*x[k]; }
    const t=JSON.stringify(d); return (typeof r==='string')?t:Buffer.from(t); }
  return r; };
