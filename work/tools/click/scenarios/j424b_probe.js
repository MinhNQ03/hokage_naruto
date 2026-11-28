// J424b — MỔ XẺ thành phần scene trận tháp 10 vs 13 để tìm gốc render 15x.
// Đếm: loại node (constructor), DragonBones (armature/bone/slot/mesh-FFD), ParticleSystem (+particle),
// node có shader riêng, tổng MB texture đang dùng. Mục tiêu: biết CÁI GÌ nặng, không đoán.
//   bash work/tools/click/env.sh up 72 && node work/tools/click/scenarios/j424b_probe.js --slot 72 --shots tools/reports/J424b
const path = require("path"), fs = require("fs");
const lib = require("../lib"), openMod = require("../open"), common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TEAM = process.env.TEAM || "10710,10030,10610,10230,10870,11020";
const CASES = (process.env.CASES || "10:20,13:138").split(",").map((s) => s.split(":").map(Number));

const SCENE = "(function(){var s=cc.director.getRunningScene();return (typeof FightScene!=='undefined'&&s instanceof FightScene)?'fight':'other';})()";
const FIND_EMB = `(function(){ try { var v=null,e=null;
  (function walk(n){ if(!n||!n.getChildren)return; if(typeof NOEndTowerView!=='undefined'&&n instanceof NOEndTowerView)v=n;
    if(typeof NoEndEmbattleView!=='undefined'&&n instanceof NoEndEmbattleView)e=n;
    var cs=n.getChildren(); for(var i=0;i<cs.length;i++)walk(cs[i]); })(cc.director.getRunningScene());
  if(!e&&v){ v.toChallenge(); return {opened:1}; }
  if(!e) return {error:'no view'};
  e.requestBattle(); return {battle:1};
} catch(err){ return {error:String(err)}; } })()`;

// Probe: walk running scene, phân loại. Trả JSON gọn.
const PROBE = `(function(){ try {
  var hist={}, dbN=0, bones=0, slots=0, meshSlots=0, partN=0, parts=0, shaderN=0, texUsed={}, spriteN=0;
  function clsOf(n){ return n.__className || (n.constructor&&n.constructor.name) || 'Obj'; }
  function isDefShader(n){ try{ var p=n._glProgramState||(n.getGLProgramState&&n.getGLProgramState()); if(!p)return true;
    var g=p._glprogram||p.getGLProgram&&p.getGLProgram(); return !g; }catch(e){return true;} }
  function tex(n){ try{ var t=n._texture||(n.getTexture&&n.getTexture()); if(t&&t.url){ var w=t.getPixelsWide?t.getPixelsWide():0,h=t.getPixelsHigh?t.getPixelsHigh():0; texUsed[t.url]=w*h*4; } }catch(e){} }
  function armStat(a){ try{ dbN++; var b=a.getBones?a.getBones():(a._boneList||[]); var s=a.getSlots?a.getSlots():(a._slotList||[]);
    bones+=b.length; slots+=s.length;
    for(var i=0;i<s.length;i++){ var sl=s[i]; var dd=sl._displayDataList||sl.displayDataList||[]; var hasMesh=false;
      for(var j=0;j<dd.length;j++){ if(dd[j]&&(dd[j].meshData||dd[j].type==='mesh')) hasMesh=true; }
      if(hasMesh) meshSlots++; }
  }catch(e){} }
  (function walk(n){ if(!n)return; var c=clsOf(n); hist[c]=(hist[c]||0)+1;
    if(n instanceof cc.Sprite){ spriteN++; tex(n); if(!isDefShader(n)) shaderN++; }
    if(n.mArmature) armStat(n.mArmature);
    else if(typeof dragonBones!=='undefined'&&n.getArmature&&n.getArmature()) armStat(n.getArmature());
    if(typeof cc.ParticleSystem!=='undefined'&&n instanceof cc.ParticleSystem){ partN++; try{parts+=(n.getParticleCount?n.getParticleCount():0);}catch(e){} }
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++)walk(ch[i]); })(cc.director.getRunningScene());
  var texMB=0,texList=[]; for(var u in texUsed){ texMB+=texUsed[u]; texList.push([u.split('/').pop(), Math.round(texUsed[u]/1048576*10)/10]); }
  texList.sort(function(a,b){return b[1]-a[1];});
  var top=Object.keys(hist).map(function(k){return [k,hist[k]];}).sort(function(a,b){return b[1]-a[1];}).slice(0,12);
  var draws=(typeof cc.g_NumberOfDraws!=='undefined')?cc.g_NumberOfDraws:-1;
  return {draws:draws,db:dbN,bones:bones,slots:slots,meshSlots:meshSlots,part:partN,parts:parts,shaderN:shaderN,sprites:spriteN,
    texMB:Math.round(texMB/1048576*10)/10,texTop:texList.slice(0,8),nodeTop:top};
} catch(err){ return {error:String(err)+' '+(err.stack||'')}; } })()`;

(async () => {
  const noEnd = {};
  for (const [d, l] of CASES) noEnd[d] = { layer: l, max_layer: l, chest: 0 };
  const { c, shots } = await common.prepare({
    name: "j424b_probe",
    fixture: { lv: 90, gold: 2e6, stone: 2e4, vip: 8, heroes: TEAM, heroLv: Number(process.env.HERO_LV || 80), heroQ: Number(process.env.HERO_Q || 16), noEnd },
  });
  const ev = async (js) => ((await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))) || {}).value;
  const out = {};
  for (const [d, l] of CASES) {
    const tag = "d" + d + "_L" + (l + 1);
    await openMod.closeAll(c); await sleep(800);
    await openMod.open(c, d === 10 ? "noend" : "noendex" + d, { timeout: 20000 });
    await sleep(1500);
    await ev(FIND_EMB); await sleep(2500);
    await ev(FIND_EMB);
    for (let i = 0; i < 120; i++) { if ((await ev(SCENE)) === "fight") break; await sleep(100); }
    await sleep(1500);
    // lấy 3 mẫu trong trận, giữ mẫu slots lớn nhất
    let best = null, maxDraws = 0;
    for (let i = 0; i < 6 && (await ev(SCENE)) === "fight"; i++) {
      const p = await ev(PROBE);
      if (p && !p.error) { if (p.draws > maxDraws) maxDraws = p.draws; if (!best || (p.slots || 0) > (best.slots || 0)) best = p; }
      if (p && p.error) best = p;
      await sleep(700);
    }
    if (best && !best.error) best.drawsMax = maxDraws;
    if (shots) await lib.shot(c, path.join(shots, tag + ".png")).catch(() => {});
    out[tag] = best;
    console.log(tag + " " + JSON.stringify(best));
    for (let i = 0; i < 30 && (await ev(SCENE)) === "fight"; i++) await sleep(1000);
    await sleep(2000);
  }
  if (shots) { fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, "probe.json"), JSON.stringify(out, null, 1)); }
  process.exit(0);
})().catch((e) => { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
