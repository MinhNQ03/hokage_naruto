// T99 — KHO DỰ TRỮ thể lực + điểm kỹ năng (J135, luật 11/11), click kiểm như người chơi.
// Dựng: team lv 81 (init_sp 220), VIP 8 (trần kỹ năng 53), 3 ninja Đội 7 (10020,10030,10040) phẩm 3,
// thể lực ĐẦY từ 3 giờ trước (misc.spTime = now−3h), điểm kỹ năng đầy từ 3 giờ trước (misc.skillPts).
// Kỳ vọng: login cộng kho ⇒ thể lực ≈ 220 + floor(3·3600·0.5/20) = 490; thư "Kho dự trữ" số khớp;
// điểm kỹ năng > 53; Duyên có Máu (hp_total); ải chương (cost_sp 8) trừ đúng 8 thể lực.
//   node work/tools/click/scenarios/t99_bank_click.js --slot 8 --shots <dir>
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const HEROES = [10020, 10030, 10040];
const TEAM_CAP = 220;            // ConfigData level[81].init_sp
const VIP_SKILL_CAP = 53;        // SkillView: 50 + vip(8) − 5
const CHAPTER_STAGE = 50091;     // chapter cost_sp = 8, lv_limit 48
const COST = 8;

const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FIND = (cond, pick) => `(function(){ var out=null; (function w(n){ if(out||!n||typeof n.getChildren!=='function')return;
  if(${cond}){ out=${pick}; return; } var ch=n.getChildren(); for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene()); return out; })()`;
const SP_JS = FIND("n.txt_sp&&n.txt_sp[0]&&typeof n.txt_sp[0].getString==='function'",
  "{sp:Number(n.txt_sp[0].getString()),max:String(n.txt_sp[1]&&n.txt_sp[1].getString())}");
const SKILL_JS = FIND("n.MAX_SKILL_POINT!==undefined&&n.txt_point&&typeof n.txt_point.getString==='function'",
  "{txt:String(n.txt_point.getString())}");
const HP_JS = (id) => `(function(){ var hs=gamePlayer.getHeros||[]; for(var i=0;i<hs.length;i++){ var h=hs[i];
  if(Number(h.hero_id||h.id)===${id}) var u=(typeof h.getUnzipObj==='function')?h.getUnzipObj():h; return {hp:u.maxhp, keys:Object.keys(h).slice(0,40).join(',')}; } return null; })()`;
// Số "+N" nằm CÙNG HÀNG (y, parent) và bên phải nhãn "Máu" (LANSTR.FriendshipView_xueliang).
const DUYEN_JS = `(function(){ var key=LANSTR.FriendshipView_xueliang, X=null, L=[];
  (function w(n){ if(!n||typeof n.getChildren!=='function')return; if(typeof n.getString==='function'){ try{ L.push(n); }catch(e){} }
    var ch=n.getChildren(); for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene());
  for(var i=0;i<L.length;i++){ if(String(L[i].getString())===key){ X=L[i]; break; } }
  if(!X) return {ok:false, why:'không thấy nhãn '+key};
  for(var j=0;j<L.length;j++){ var t=String(L[j].getString()); if(/^\\+\\d+$/.test(t) && L[j].getParent()===X.getParent() &&
    Math.abs(L[j].getPositionY()-X.getPositionY())<6 && L[j].getPositionX()>X.getPositionX()) return {ok:true, hp:Number(t.slice(1))}; }
  return {ok:false, why:'không thấy số +N cùng hàng'}; })()`;

async function waitSp(c, pred, ms) {
  const end = Date.now() + ms; let last = null;
  while (Date.now() < end) { last = await ev(c, SP_JS); if (last && pred(last.sp)) return last; await sleep(500); }
  return last;
}
function dbRow(c, id) {
  return (lib.dbSql(c, "SELECT sp, data, online_at FROM characters WHERE id = $1", [id]) || [])[0] || {};
}

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 8));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t99_bank_click");

  // 1) Dựng tài khoản + ghi DB TRƯỚC khi Chrome đăng nhập.
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 81, gold: 1000000,
    stone: 10000, vip: 8, guide: "done", heroes: HEROES.join(",") });
  const id = acc.character_id;
  // Phiên fixture đóng ⇒ server còn ghi state cũ (online_at) xuống DB: chờ xong rồi mới ghi đè (sự cố 1: sp bị lật về 60).
  for (let i = 0; i < 80; i += 1) { const r0 = dbRow(c, id); if (r0.online_at === undefined || r0.online_at === null) break; await sleep(200); }
  await sleep(500);
  const now = Math.floor(Date.now() / 1000), T0 = now - 3 * 3600;
  const row = dbRow(c, id);
  const d = row.data || {}; d.misc = d.misc || {};
  d.misc.spTime = T0; delete d.misc.spBank; delete d.misc.skillBank;
  d.misc.skillPts = { left: VIP_SKILL_CAP, last: T0 };
  lib.dbSql(c, "UPDATE characters SET sp = $1, data = $2::jsonb WHERE id = $3", [TEAM_CAP, JSON.stringify(d), id]);
  lib.dbSql(c, "UPDATE character_heroes SET data = jsonb_set(COALESCE(data,'{}'::jsonb),'{quality}','3'::jsonb) " +
    "WHERE character_id = $1 AND hero_id IN (10020,10030,10040)", [id]);
  result.check("ghi DB: sp=trần, spTime=now−3h, skillPts đầy", dbRow(c, id).sp === TEAM_CAP && (dbRow(c, id).data.misc || {}).spTime === T0,
    "sp=" + dbRow(c, id).sp + " spTime=" + ((dbRow(c, id).data || {}).misc || {}).spTime + " T0=" + T0);

  // 2) Đăng nhập (click thật) + (a) HUD.
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { result.summary(); return finish(c, result, 1); }
  const sp = await waitSp(c, (v) => v > TEAM_CAP, 12000);
  const expSp = TEAM_CAP + Math.floor(3 * 3600 * 0.5 / 20);
  result.check("(a) HUD thể lực > trần, ≈ kỳ vọng", !!sp && sp.sp >= expSp - 1 && sp.sp <= expSp + 1,
    "hiện " + (sp && sp.sp) + " / " + (sp && sp.max) + " · kỳ vọng ≈ " + expSp);
  await lib.shot(c, path.join(shots, "1_hud.png"));
  const hp0 = await ev(c, HP_JS(10020));
  result.check("đọc được ninja 10020 trong gamePlayer", !!(hp0 && hp0.hp), JSON.stringify(hp0));

  // (b) Hòm thư: thư "Kho dự trữ".
  const mail = await openMod.open(c, "mail", {});
  result.check("mở Hòm thư", mail.ok, mail.why || mail.how || "");
  await sleep(1500);
  // Danh sách thư CHỈ hiện "Thông tin hệ thống" (tiêu đề không hiện) ⇒ bấm dòng thư đầu tiên (mới nhất) rồi đọc chi tiết.
  const rows = (await lib.findNodes(c, "Thông tin hệ thống")).filter((n) => n.type === "label").sort((a, b) => b.y - a.y);
  console.log("INFO mail rows: " + rows.length);
  // Thư đầu có thể là "Chào mừng" (tân thủ): đọc, bấm OK rồi thử dòng kế tiếp, tới khi thấy thư Kho dự trữ.
  for (let i = 0; i < rows.length; i += 1) {
    await act.click(c, "", { at: [rows[i].x, rows[i].y], label: "thư#" + (i + 1), wait: 1500 });
    if (/kho dự trữ|thể lực/i.test((await lib.labels(c)).join(" | "))) break;
    await act.click(c, "OK", { wait: 1000 });
  }
  let labs = await lib.labels(c);
  console.log("INFO mail after click: " + labs.join(" | ").slice(0, 600));
  const mm = labs.join(" | ").match(/Kho dự trữ[\s\S]{0,200}/);
  await lib.shot(c, path.join(shots, "2_mail.png"));
  // Client chỉ HIỆN nội dung "Thể lực và điểm kỹ năng … kho dự trữ …" (không có số); số +N nằm ở params.intro
  // của thư trong DB (server ghi) ⇒ kiểm: thư hiện trên màn + params.intro khớp HUD−trần.
  const bankText = labs.join(" | ");
  const mScr = bankText.match(/\+\s*(\d+)\s*thể lực,\s*\+\s*(\d+)\s*điểm kỹ năng/);
  result.check("(b) popup thư 'Kho dự trữ' hiện số (+X thể lực, +Y điểm kỹ năng), X = HUD−trần", !!mScr && Number(mScr[1]) === sp.sp - TEAM_CAP,
    "màn: " + (mScr ? mScr[0] : "KHÔNG có số") + " · HUD−trần " + (sp && sp.sp - TEAM_CAP));
  const bankCount = () => Number(((lib.dbSql(c, "SELECT count(*)::int AS n FROM mail WHERE character_id = $1 AND params::text LIKE '%sp_bank%'", [id]) || [])[0] || {}).n);
  const bankUnread = () => Number(((lib.dbSql(c, "SELECT count(*)::int AS n FROM mail WHERE character_id = $1 AND params::text LIKE '%sp_bank%' AND read_at IS NULL", [id]) || [])[0] || {}).n);
  const bankOnScreen = async () => {   // mở Hòm thư, bấm từng dòng, true nếu có thư Kho dự trữ (đóng popup bằng OK nếu không phải)
    await openMod.open(c, "mail", {}); await sleep(1500);
    const rs = (await lib.findNodes(c, "Thông tin hệ thống")).filter((n) => n.type === "label").sort((x, y) => y.y - x.y);
    for (let i = 0; i < rs.length; i += 1) {
      await act.click(c, "", { at: [rs[i].x, rs[i].y], label: "thư#" + (i + 1), wait: 1200 });
      if (/kho dự trữ/i.test((await lib.labels(c)).join(" | "))) return { found: true, rows: rs.length };
      await act.click(c, "OK", { wait: 800 });
    }
    return { found: false, rows: rs.length };
  };
  // (b2) Đăng nhập lại (tải lại trang) khi CHƯA bấm OK ⇒ vẫn đúng MỘT thư kho.
  await lib.shot(c, path.join(shots, "2_mail.png"));
  await openMod.open(c, "home", {});
  await lib.getJson("http://127.0.0.1:" + c.player + "/reload"); await sleep(4000);
  const home2 = await openMod.ensureHome(c, acc, {});
  result.check("(b2) đăng nhập lại", home2.ok, home2.why || "");
  await sleep(2500);
  console.log("INFO mails: " + JSON.stringify(lib.dbSql(c, "SELECT id, read_at, params FROM mail WHERE character_id = $1", [id])).slice(0, 700));
  result.check("(b2) vẫn chỉ MỘT thư kho (DB)", bankCount() === 1, "số thư sp_bank trong DB = " + bankCount());
  const s2 = await bankOnScreen();
  result.check("(b2) thư kho vẫn hiện, popup còn số", s2.found && /\+\s*\d+\s*thể lực/.test((await lib.labels(c)).join(" | ")), "dòng thư " + s2.rows);
  await lib.shot(c, path.join(shots, "2b_mail_relogin.png"));
  // (b3) Bấm OK ⇒ thư biến mất khỏi danh sách (và DB).
  await act.click(c, "OK", { wait: 1500 });
  const after = await bankOnScreen();
  result.check("(b3) bấm OK ⇒ thư kho biến khỏi danh sách", !after.found, "dòng thư còn " + after.rows + " · DB tổng " + bankCount() + " chưa đọc " + bankUnread());
  await lib.shot(c, path.join(shots, "2c_mail_after_ok.png"));
  await openMod.open(c, "home", {});
  await lib.getJson("http://127.0.0.1:" + c.player + "/reload"); await sleep(4000);
  const home3 = await openMod.ensureHome(c, acc, {});
  await sleep(2500);
  const s3 = await bankOnScreen();
  result.check("(b3) đăng nhập lại ⇒ thư kho không quay lại", home3.ok && !s3.found && bankUnread() === 0, "trên màn: " + (s3.found ? "CÓ" : "không") + " · DB chưa đọc " + bankUnread() + " tổng " + bankCount());
  await lib.shot(c, path.join(shots, "2d_mail_relogin2.png"));
  await openMod.open(c, "home", {});

  // (c) Kỹ năng ninja 10020: điểm hiển thị > trần.
  const skillJs = `(function(){ var hs=gamePlayer.getHeros||[]; var h=null; for(var i=0;i<hs.length;i++){ if(Number(hs[i].hero_id||hs[i].id)===10020){h=hs[i];break;} }
    if(!h) return {ok:false}; var s=cc.director.getRunningScene(); var p=new PartnerPopup(PARTNER.MANNER, h); s.addChild(p,9999); return {ok:true}; })()`;
  const sk = await ev(c, skillJs);
  result.check("mở màn Kỹ năng ninja 10020", !!(sk && sk.ok), JSON.stringify(sk));
  await sleep(1500);
  const skv = await ev(c, SKILL_JS);
  const skNum = skv && Number((skv.txt.match(/^\d+/) || [])[0]);
  result.check("(c) điểm kỹ năng hiển thị > trần " + VIP_SKILL_CAP, skNum > VIP_SKILL_CAP, "hiện " + (skv && skv.txt));
  await lib.shot(c, path.join(shots, "3_skill.png"));
  await openMod.open(c, "home", {});

  // (d) Duyên: Máu tổng + hp ninja.
  const hpBefore = hp0 && hp0.hp;
  const duyenOpen = await ev(c, `(function(){ var m=null; (function w(n,d){ if(m||!n||d>4)return; if(typeof n.clickFriendship==='function'){m=n;return;}
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); if(!m) return {ok:false}; m.clickFriendship(); return {ok:true}; })()`);
  result.check("mở màn Duyên", !!(duyenOpen && duyenOpen.ok), JSON.stringify(duyenOpen));
  await sleep(2000);
  const duyen = await ev(c, DUYEN_JS);
  result.check("(d) đọc được Máu tổng (hp_total) trên Duyên", !!(duyen && duyen.ok), JSON.stringify(duyen));
  const hpAfter = await ev(c, HP_JS(10020));
  const ok = duyen && duyen.ok && hpAfter && hpBefore !== undefined;
  result.check("(d) hp ninja 10020 không đổi sau khi mở Duyên (đã gồm hp_total từ T163)", !!ok && hpAfter.hp === hpBefore,
    "hp (đã gồm Duyên, T163) " + hpBefore + " · Máu Duyên " + (duyen && duyen.hp) + " · gamePlayer " + (hpAfter && hpAfter.hp));
  await lib.shot(c, path.join(shots, "4_duyen.png"));
  await openMod.open(c, "home", {});

  // (e) Đánh 1 ải chương bằng cú bấm thật.
  const spBefore = (await waitSp(c, () => true, 3000)).sp;
  const dbBefore = dbRow(c, id).sp;
  const mapBtn = await act.click(c, "Cốt Truyện", { wait: 3500 });
  result.check("(e) bấm 'Cốt Truyện' mở bản đồ", !!mapBtn.ok, mapBtn.why || "");
  console.log("INFO map labels: " + (await lib.labels(c)).slice(0, 60).join(" | "));
  console.log("INFO stage " + CHAPTER_STAGE + " (cost_sp " + COST + "); spBefore=" + spBefore + " dbBefore=" + dbBefore);
  await lib.shot(c, path.join(shots, "5_map.png"));
  // Chọn ải và bấm nút đánh: điều hướng theo màn của client (chưa có nhãn ải trong kit) — xem log.
  const pick = await ev(c, `(function(){ var out=null; (function w(n){ if(out||!n||typeof n.getChildren!=='function')return;
    if(n.tab!==undefined&&n.chapterId===undefined&&typeof n.getChildren==='function'){} var ch=n.getChildren(); for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene());
    return out ? 'found' : 'none'; })()`);
  result.check("(e) tìm thấy nút ải " + CHAPTER_STAGE + " trên bản đồ", pick === "found", "map: " + pick + " — cần nhãn ải (xem 5_map.png)");

  const dbAfter = await (async () => { const end = Date.now() + 20000; let v = dbRow(c, id).sp; while (Date.now() < end && v === dbBefore) { await sleep(1000); v = dbRow(c, id).sp; } return v; })();
  result.check("(e) thể lực giảm đúng " + COST, dbBefore - dbAfter === COST, "trước " + dbBefore + " → sau " + dbAfter);
  await lib.shot(c, path.join(shots, "5_after_fight.png"));

  // Console error ⇒ FAIL.
  const probs = await common.problems(c);
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  return finish(c, result, result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });

function finish(c, result, code) {
  const s = result.summary();
  console.log("TỔNG: " + s.pass + " PASS, " + s.fail + " FAIL");
  process.exit(code);
}
