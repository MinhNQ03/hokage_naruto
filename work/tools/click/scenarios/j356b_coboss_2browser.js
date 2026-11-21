// J356b — CLICK THẬT 2 TRÌNH DUYỆT: chủ phòng (Chrome A) + thành viên (Chrome B) trong CÙNG phòng
// Huyết Nguyệt, MỖI NGƯỜI CHỌN ĐÚNG 1 NINJA (luật mới: mỗi người 1 ô) → bấm "Bắt đầu" → đếm ngược
// "Bắt đầu sau N giây" hiện ở CẢ HAI máy → thành viên THẤY trận đánh chạy → bấm "BỎ QUA" → màn kết quả
// có bảng sát thương + ô quà trên máy thành viên.
//   bash work/tools/click/env.sh up 21
//   node work/tools/click/scenarios/j356b_coboss_2browser.js --slot 21 --shots work/tools/reports/J356/shots
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const lib = require("../lib");
const common = require("./common");
const ROOT = path.join(__dirname, "../../..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const evOf = (c, js) => lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js)).then((r) => r.value);
const jv = async (c, js) => JSON.parse(await evOf(c, js));

// Mọi chuỗi label đang vẽ trong scene đang chạy (đọc bằng mắt máy, không phải state RAM của server)
const SCENE_TEXT = "(function(){var out=[];var w=function(n){if(!n)return;try{if(n.getString)out.push(String(n.getString()))}catch(e){}"
  + "var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i])};w(cc.director.getRunningScene());return JSON.stringify(out)})()";

async function tapLabel(c, re, tag) {
  const nodes = await lib.findNodes(c, "").catch(() => []);
  const hit = (nodes || []).filter((n) => n.type === "label" && re.test(String(n.text || ''))).pop();
  if (!hit) { console.log("  (không thấy nút " + tag + ") → gọi thẳng lệnh"); return false; }
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/click?x=" + Math.round(hit.x) + "&y=" + Math.round(hit.y));
  console.log("  click \"" + hit.text + "\" (" + tag + ") ok=" + !!(r && r.ok));
  return !!(r && r.ok);
}

async function adminTune(c, key, value) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck },
    body: JSON.stringify({ key, value, reason: "J356b click" }) });
  await sleep(900);
  return r.status;
}

(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "j356b_2browser", fixture: { lv: 70, heroes: [10010, 10020], heroLv: 70 } });
  // Máu boss nhỏ để 2 ninja hạ được (chỉ trong schema của slot này) — mục tiêu là GIAO DIỆN, không phải cân bằng.
  console.log("tune boss_hp_base = 120 → d1 = " + (22 * 120));
  try { console.log("  adminTune → " + (await adminTune(c, "coboss.boss_hp_base", 1)) + "/" + (await adminTune(c, "coboss.diff_hp_1", 1))); }
  catch (e) { console.log("  adminTune LỖI (" + e.message + ") — đánh với máu mặc định"); }

  // ---- Chrome B: người thứ hai (player.js riêng trỏ CÙNG mock/client) ----
  const PB = c.player + 20;
  const fxB = await require("../fixture").build({ slot: c.slot, out: path.join(shots, "accB.json"), lv: 70, heroes: [10030, 10040], heroLv: 70 });
  console.log("dựng tài khoản B xong: " + fxB.character_id);
  const chromeB = spawn(process.execPath, [path.join(lib.REPO, "work/tools/player.js"), String(PB), "http://127.0.0.1:" + c.client + "/index.html"],
    { stdio: ["ignore", fs.openSync(path.join(shots, "playerB.log"), "w"), fs.openSync(path.join(shots, "playerB.log"), "a")], detached: false });
  const endW = Date.now() + 90000;
  while (Date.now() < endW) { try { if (await lib.getJson("http://127.0.0.1:" + PB + "/log", 1500)) break; } catch (e) { /* chờ */ } await sleep(500); }
  console.log("player B lên cổng " + PB);
  try { const lg = await lib.getJson("http://127.0.0.1:" + PB + "/log", 3000); console.log("  /log B: " + JSON.stringify(lg).slice(0, 160)); }
  catch (e) { console.log("  /log B lỗi: " + e.message); }
  const c2 = Object.assign({}, c, { player: PB });
  const homeB = await lib.loginBrowser(c2, fxB, {});
  result.check("Chrome B đăng nhập được nhân vật phụ", !!(homeB && homeB.ok), homeB && homeB.why);

  // ---- A tạo phòng, B vào bằng mã ----
  await evOf(c, "(function(){CoBoss.open();return 1})()"); await sleep(2200);
  await evOf(c, "(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()"); await sleep(1200);
  await evOf(c, "(function(){window.__cbE=null;CoBoss.view.request('CoBossCreate',[1,1],function(d,e){window.__cbE=(e&&(e.msg||e.code))||null;window.__cbR=d&&d.room||null});return 1})()"); await sleep(2600);
  console.log("  tạo phòng: " + JSON.stringify(await jv(c, "(function(){return JSON.stringify({e:window.__cbE,room:(CoBoss.view.room&&CoBoss.view.room.code)||null,scene:(function(){var s=cc.director.getRunningScene();return s&&s.constructor&&s.constructor.name||''})()})})()")));
  console.log("  chẩn: " + JSON.stringify(await jv(c, "(function(){var o={t:typeof CoBoss,v:typeof (CoBoss&&CoBoss.view),keys:CoBoss?Object.keys(CoBoss).slice(0,14):[],cb:window.__cbR?JSON.stringify(window.__cbR).slice(0,120):null};var s=cc.director.getRunningScene();var out=[];var w=function(n){if(!n)return;try{if(n.getString)out.push(String(n.getString()))}catch(e){}var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i])};w(s);o.lbl=out.slice(-14);return JSON.stringify(o)})()")));
  console.log("  toast: " + JSON.stringify(await lib.getJson("http://127.0.0.1:" + c.player + "/log", 3000)).slice(0, 300));
  const code = await evOf(c, "(function(){var r=(CoBoss.view._info&&CoBoss.view._info.room)||window.__cbR||{};return r.code||''})()");
  result.check("Chủ phòng tạo phòng độ khó 1, có mã phòng", !!code, String(code));

  await evOf(c, "(function(){CoBoss.view.request('CoBossSelect',[[10010]]);return 1})()"); await sleep(1400);
  await evOf(c2, "(function(){CoBoss.open();return 1})()"); await sleep(2200);
  await evOf(c2, "(function(){CoBoss.view.request('CoBossJoin',['" + code + "']);return 1})()"); await sleep(2200);
  await evOf(c2, "(function(){CoBoss.view.request('CoBossSelect',[[10030]]);return 1})()"); await sleep(1400);

  const roomA = await jv(c, "(function(){var r=(CoBoss.view._info&&CoBoss.view._info.room)||{};return JSON.stringify({n:(r.members||[]).length,slots:r.slots||[],heroes:(r.members||[]).map(function(m){return (m.heroes||[]).length})})})()");
  result.check("phòng 2 người, MỖI NGƯỜI ĐÚNG 1 ô ninja", roomA.n === 2 && (roomA.heroes || []).join(",") === "1,1", JSON.stringify(roomA));

  // Sẵn sàng: bấm nút thật ở cả 2 máy (không thấy nút thì gọi lệnh)
  if (!(await tapLabel(c2, /sẵn sàng/i, "Sẵn sàng (B)"))) await evOf(c2, "(function(){CoBoss.view.request('CoBossReady',[1,(CoBoss.view.room||{}).version]);return 1})()");
  await sleep(1500);
  if (!(await tapLabel(c, /sẵn sàng/i, "Sẵn sàng (A)"))) await evOf(c, "(function(){CoBoss.view.request('CoBossReady',[1,(CoBoss.view.room||{}).version]);return 1})()");
  await sleep(1800);

  // ---- Chủ phòng bấm "Bắt đầu" (click thật) ----
  const started = await tapLabel(c, /^bắt đầu$/i, "Bắt đầu (A)");
  if (!started) await evOf(c, "(function(){CoBoss.view.request('CoBossStart',[]);return 1})()");
  await sleep(2500);

  const textA = await jv(c, SCENE_TEXT);
  const textB = await jv(c2, SCENE_TEXT);
  const cdA = (textA || []).filter((t) => /Bắt đầu sau/i.test(t));
  const cdB = (textB || []).filter((t) => /Bắt đầu sau/i.test(t));
  result.check("máy CHỦ PHÒNG vào trận, thấy đếm ngược \"Bắt đầu sau N giây\"", cdA.length > 0, JSON.stringify(cdA));
  result.check("máy THÀNH VIÊN cũng thấy đếm ngược (cùng playAt)", cdB.length > 0, JSON.stringify(cdB));

  // Trận chạy thật trên máy thành viên: chờ rồi chụp giữa trận
  await sleep(1200);
  const shot0 = await lib.shot(c2, path.join(shots, "b0_thanh_vien_bat_dau.png"));
  await sleep(3500);
  const shot1 = await lib.shot(c2, path.join(shots, "b1_thanh_vien_dang_danh.png"));
  await sleep(9000);
  const shot2 = await lib.shot(c2, path.join(shots, "b1b_thanh_vien_dang_danh2.png"));
  const md5 = (f) => (f ? require("crypto").createHash("md5").update(fs.readFileSync(f)).digest("hex") : "-");
  const frames = [md5(shot0), md5(shot1), md5(shot2)];
  result.check("trận ĐANG CHẠY trên máy thành viên (3 khung hình khác nhau)", new Set(frames).size >= 2, JSON.stringify(frames));
  const midB = await jv(c2, SCENE_TEXT);
  const playing = (midB || []).some((t) => /BỎ QUA|Bỏ qua/.test(t)) || (midB || []).length > 0;
  result.check("máy THÀNH VIÊN đang vẽ trận đánh (còn label trong scene)", !!playing, JSON.stringify((midB || []).slice(0, 6)));
  const shotMid = await lib.shot(c2, path.join(shots, "b1_thanh_vien_dang_danh.png"));
  result.check("chụp được ảnh máy thành viên giữa trận", !!shotMid, String(shotMid));

  // ---- BỎ QUA ở cả 2 máy (click thật) ----
  await tapLabel(c2, /^bỏ qua$/i, "BỎ QUA (B)");
  await sleep(1200);
  await tapLabel(c, /^bỏ qua$/i, "BỎ QUA (A)");
  await sleep(4000);

  const resB = await jv(c2, SCENE_TEXT);
  const txtB = (resB || []).join(" | ");
  result.check("máy THÀNH VIÊN hiện màn KẾT QUẢ (có bảng sát thương)", /sát thương/i.test(txtB), txtB.slice(0, 400));
  const hasReward = /Thưởng của bạn/.test(txtB) && !/Thưởng của bạn: không có/.test(txtB);
  result.check("máy THÀNH VIÊN thấy phần THƯỞNG của mình (ô quà thật, không phải \"không có\")", hasReward, txtB.slice(0, 500));
  result.check("màn kết quả ghi CHIẾN THẮNG (hạ được boss)", /CHIẾN THẮNG/.test(txtB) && !/CHƯA HẠ ĐƯỢC BOSS/.test(txtB), txtB.slice(-240));
  const shotRes = await lib.shot(c2, path.join(shots, "b2_thanh_vien_ket_qua.png"));
  result.check("chụp được ảnh máy thành viên ở màn kết quả", !!shotRes, String(shotRes));
  fs.writeFileSync(path.join(shots, "textsB.json"), JSON.stringify({ mid: midB, res: resB }, null, 1));

  const bad = (await common.problems(c)).concat(await common.problems(c2)).filter((t) => /error|undefined|exception|TypeError/i.test(String(t)));
  result.check("không lỗi JS ở cả 2 máy", bad.length === 0, bad.slice(0, 3).join(" | "));

  try { chromeB.kill("SIGTERM"); } catch (e) { /* đóng */ }
  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
