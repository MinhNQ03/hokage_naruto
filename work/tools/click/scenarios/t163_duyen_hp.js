// #163 — Máu ninja trên màn THÔNG TIN (AttributeView) = máu gốc server (refreshStats) + Máu trên màn Duyên.
// Tài khoản có 10020/10030/10040 (Duyên 1001 đủ, phẩm 3) + 10070 (không thuộc nhóm đủ ⇒ hiện máu gốc).
//   CLICK_SLOT=14 node work/tools/click/scenarios/t163_duyen_hp.js --slot 14 --shots <dir>
const path = require("path");
const { execFileSync } = require("child_process");
const lib = require("../lib");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dbSql = (c, s, p) => lib.dbSql(c, s, p) || [];
// Mở màn thông tin ninja (AttributeView) rồi đọc số bên phải nhãn "Máu" CÙNG HÀNG.
const INFO_JS = (id) => `(function(){ var hs=gamePlayer.getHeros||[], k=-1; for(var i=0;i<hs.length;i++){ if(Number(hs[i].hero_id||hs[i].id)===${id}){k=i;break;} }
  if(k<0) return {ok:false}; var s=cc.director.getRunningScene(); var p=new PartnerMain(hs,k); window.__pm=p; s.addChild(p,20); return {ok:true}; })()`;
const CLOSE_JS = "(function(){ if(window.__pm){ window.__pm.removeFromParent(true); window.__pm=null; } return 1; })()";
const READ_HP = `(function(){ var key=LANSTR.AttributeView_xueliang, L=[], X=null;
  (function w(n){ if(!n||typeof n.getChildren!=='function')return; if(typeof n.getString==='function'&&n.isVisible()) L.push(n);
    var ch=n.getChildren(); for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene());
  for(var i=0;i<L.length;i++){ if(String(L[i].getString()).indexOf(key)>=0){ X=L[i]; break; } }
  if(!X) return {ok:false, why:'không thấy nhãn '+key};
  var best=null; for(var j=0;j<L.length;j++){ var t=String(L[j].getString()); if(/^\\d+$/.test(t)&&L[j].getParent()===X.getParent()&&Math.abs(L[j].getPositionY()-X.getPositionY())<8&&L[j].getPositionX()>X.getPositionX()){ if(!best||L[j].getPositionX()<best.x) best={x:L[j].getPositionX(),v:Number(t)}; } }
  return best?{ok:true,hp:best.v}:{ok:false,why:'không thấy số cùng hàng'}; })()`;
const DUYEN_JS = `(function(){ var key=LANSTR.FriendshipView_xueliang, X=null, L=[];
  (function w(n){ if(!n||typeof n.getChildren!=='function')return; if(typeof n.getString==='function') L.push(n);
    var ch=n.getChildren(); for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene());
  for(var i=0;i<L.length;i++){ if(String(L[i].getString())===key){ X=L[i]; break; } }
  if(!X) return {ok:false, why:'không thấy nhãn '+key};
  for(var j=0;j<L.length;j++){ var t=String(L[j].getString()); if(/^\\+\\d+$/.test(t)&&L[j].getParent()===X.getParent()&&Math.abs(L[j].getPositionY()-X.getPositionY())<6&&L[j].getPositionX()>X.getPositionX()) return {ok:true,hp:Number(t.slice(1))}; }
  return {ok:false, why:'không thấy +N cùng hàng'}; })()`;

function serverBase(data) {
  const out = execFileSync(process.execPath, ["-e", "const s=require('./state.js');console.log(s.refreshStats(JSON.parse(process.argv[1])).hp)", JSON.stringify(data)],
    { cwd: path.join(lib.WORK || path.join(lib.DIR, "../.."), "server"), encoding: "utf8" });
  return Number(out.trim().split("\n").pop());
}

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 14));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t163_duyen_hp");
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 81, gold: 1000000, stone: 10000, vip: 8,
    guide: "done", heroes: "10020,10030,10040,10070" });
  const id = acc.character_id;
  for (let i = 0; i < 80; i += 1) { const r = dbSql(c, "SELECT online_at FROM characters WHERE id=$1", [id])[0] || {}; if (r.online_at == null) break; await sleep(200); }
  await sleep(500);
  dbSql(c, "UPDATE character_heroes SET data = jsonb_set(COALESCE(data,'{}'::jsonb),'{quality}','3'::jsonb) WHERE character_id=$1 AND hero_id IN (10020,10030,10040)", [id]);
  const rows = {}; dbSql(c, "SELECT hero_id, data FROM character_heroes WHERE character_id=$1", [id]).forEach((r) => { rows[r.hero_id] = r.data; });
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { result.summary(); process.exit(1); }

  // Máu trên màn Duyên.
  const open = await ev(c, `(function(){ var m=null; (function w(n,d){ if(m||!n||d>4)return; if(typeof n.clickFriendship==='function'){m=n;return;}
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); if(!m) return {ok:false}; m.clickFriendship(); return {ok:true}; })()`);
  result.check("mở màn Duyên", !!(open && open.ok), JSON.stringify(open));
  await sleep(2000);
  const duyen = await ev(c, DUYEN_JS);
  result.check("đọc Máu (+N) trên màn Duyên", !!(duyen && duyen.ok), JSON.stringify(duyen));
  await lib.shot(c, path.join(shots, "1_duyen.png"));
  await openMod.open(c, "home", {});
  const bonus = (duyen && duyen.hp) || 0;

  for (const hid of [10020, 10030, 10040, 10070]) {
    const base = serverBase(rows[hid]);
    const exp = base + (hid === 10070 ? 0 : bonus);
    const o = await ev(c, INFO_JS(hid));
    await sleep(1500);
    const hp = await ev(c, READ_HP);
    await lib.shot(c, path.join(shots, "2_info_" + hid + ".png"));
    result.check("ninja " + hid + ": Máu trên màn thông tin = gốc server" + (hid === 10070 ? " (không nhóm đủ)" : " + Duyên"),
      !!(o && o.ok) && !!(hp && hp.ok) && hp.hp === exp, "màn " + (hp && (hp.hp || hp.why)) + " · gốc " + base + " + " + (hid === 10070 ? 0 : bonus) + " = " + exp);
    await ev(c, CLOSE_JS); await openMod.open(c, "home", {});
  }
  const probs = await common.problems(c);
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  const s = result.summary(); console.log("TỔNG: " + s.pass + " PASS, " + s.fail + " FAIL · lỗi console " + probs.length);
  process.exit(result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
