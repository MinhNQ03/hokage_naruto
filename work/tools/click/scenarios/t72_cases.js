// T72 — click kiểm 5 ca sửa mới (T68–T71) trên master 989b84d9. KHÔNG sửa code game.
//
//   node work/tools/click/scenarios/t72_cases.js --slot 7 --case 1
//   (case 1..5 — mỗi lần chạy 1 ca, tài khoản mới, 1 ảnh/ca ở shots)
const path = require("path");
const { execFileSync } = require("child_process");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const CONF = require(path.join(lib.WORK, "decoded/res_vn/res/ConfigData.json"));
const CASE = String(common.args().opt("case", "1"));
const HERO_IDS = CONF.hero.map((h) => Number(h.id)).filter((n) => n > 0).sort((a, b) => a - b);

// ---- tiện ích trong trang: toạ độ CSS của 1 node (bấm THẬT qua nav.press) ----
const HELP = `
var CV=document.getElementById('gameCanvas'), RR=CV.getBoundingClientRect();
var VP=cc.view.getViewPortRect(), SX=cc.view.getScaleX(), SY=cc.view.getScaleY();
function TS(v){var s=v.getContentSize(),p=v.convertToWorldSpace(cc.p(s.width/2,s.height/2));
  var x=p.x*SX+VP.x,y=CV.height-(p.y*SY+VP.y);
  return {x:Math.round(RR.left+x*RR.width/CV.width),y:Math.round(RR.top+y*RR.height/CV.height)};}
function VIS(n){for(var c=n;c;c=c.getParent()) if(c.isVisible&&!c.isVisible()) return false; return true;}
function WALK(n,f){(function w(x){if(!x||!x.getChildren)return;f(x);var ch=x.getChildren();
  for(var i=0;i<ch.length;i++)w(ch[i]);})(n);}
var SC=cc.director.getRunningScene();
`;

const ev = (nav, body) => nav.ev("(function(){try{" + HELP + body + "}catch(e){return {why:String(e)};}})()");

// Gọi 1 hàm của MainScene (goPkArea / goGift / goWorld ...) — như open.js nhưng không cần màn định sẵn.
async function callMain(nav, fn) {
  return ev(nav, "var M=null;WALK(SC,function(n){if(!M&&typeof n['" + fn + "']==='function')M=n;});" +
    "if(!M)return{why:'no-main'};M['" + fn + "']();return{ok:true};");
}

// Bấm nút ẢNH không nhãn: tìm MenuItem có _callback === _target[prop] (vd onBattleClick).
async function pressProp(nav, prop) {
  const p = await ev(nav, "var H=null;WALK(SC,function(n){if(!H&&VIS(n)&&n._target&&n._target['" + prop +
    "']&&n._callback===n._target['" + prop + "'])H=n;});if(!H)return{why:'no-" + prop + "'};return TS(H);");
  if (!p || !p.x) return p || { why: "no-node" };
  await nav.press(p, { wait: 1500 });
  return p;
}

const has = (labels, re) => labels.some((t) => re.test(String(t)));
const cnt = (labels, re) => labels.filter((t) => re.test(String(t))).length;
const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();

// Mở lại màn Đấu Trường → chế độ giới hạn (dùng sau khi đóng popup bằng closeAll).
async function openLimited(c, nav) {
  await openMod.closeAll(c);
  await lib.sleep(500);
  const r = await callMain(nav, "goPkArea");
  await lib.sleep(1500);
  const k = await act.click(c, "VÀO THỬ THÁCH", { wait: 2500 });
  return { r, k };
}

// ---- admin API: đặt danh sách tướng giới hạn cho hôm nay ----
function adminLimited(slot, shots, heroes) {
  const adm = 30003 + 100 * slot;
  const jar = path.join(shots, "admin.jar");
  const curl = (args) => execFileSync("curl", ["-s", ...args], { encoding: "utf8", timeout: 30000 });
  curl(["-o", "/dev/null", "-c", jar, "-H", "Content-Type: application/json",
    "-d", JSON.stringify({ username: "click_owner", password: "click-owner-pass" }),
    "http://127.0.0.1:" + adm + "/api/login"]);
  return curl(["-b", jar, "-H", "Content-Type: application/json", "-w", "\\n%{http_code}",
    "-d", JSON.stringify({ heroes, cycle: "week", reason: "T72 click kiểm" }),
    "http://127.0.0.1:" + adm + "/api/limitedarena"]);
}

// ================= CA 1 — Đấu Trường Giới Hạn =================
async function c1() {
  const grant = [10030, 10040, 10050];   // KHÔNG dùng id ngoài dải 100xx: client vỡ khi GetHeros
  const S = await common.prepare({ name: "T72 C1", fixture: { heroes: grant.join(",") } });
  const { c, acc, shots, result } = S;
  const nav = lib.nav(c);
  const result2 = result;

  // Danh sách cố định: 2 tướng tài khoản sở hữu + 8 tướng chưa có (không có 10070 = tướng khởi đầu,
  // không có 10050 = tướng sở hữu NGOÀI danh sách).
  const banned = grant[2];
  const list = grant.slice(0, 2).concat([10010, 10020, 10060, 10080, 10090, 10100, 10110, 10120]);

  const w = await lib.wsLogin(c, acc);
  const admOut = adminLimited(c.slot, shots, list);
  result.check("admin API đặt 10 tướng giới hạn", /"ok"/.test(admOut) && !/"error"/.test(admOut),
    norm(admOut).slice(0, 80) + " · gửi " + JSON.stringify(list));

  // Đội hình hợp lệ đặt sẵn bằng WS (như fixture) để click "Khiêu chiến" chỉ còn 1 bước.
  const info = (await w.conn.ask("LimitedArenaInfo", [])).data || {};
  const lu = await w.conn.ask("LimitedArenaLineup", ["attack", list[0] + "," + list[1], info.day, info.revision]);
  result.check("đặt được đội hình (WS LimitedArenaLineup)", !lu.error, norm(JSON.stringify(lu.error || "")).slice(0, 60));

  const o = await openLimited(c, nav);
  let lb = await common.labels(c);
  result.check("mở màn, KHÔNG lỗi/loading", o.k.ok && !has(lb, /Không thể|Đang tải|thất bại|Lỗi/i),
    lb.filter((t) => /Không thể|Đang tải|thất bại/i.test(t)).slice(0, 2).join(" | ") || "sạch");

  await act.click(c, "Thể lệ", { wait: 1800 });
  lb = await common.labels(c);
  result.check("nút thể lệ hiện 'THỂ LỆ ARENA LIMITED'", has(lb, /THỂ LỆ ARENA LIMITED/i),
    lb.filter((t) => /THỂ LỆ/i.test(t)).join(" / "));

  await openLimited(c, nav);
  await act.click(c, "Tướng cấm", { wait: 1800 });
  lb = await common.labels(c);
  const own = cnt(lb, /^ĐÃ SỞ HỮU/i), miss = cnt(lb, /^CHƯA CÓ/i);
  await lib.shot(c, path.join(shots, "t72_c1_tuong_cam.png"));
  result.check("màn 'TƯỚNG GIỚI HẠN & CẤM HÔM NAY' đúng 10 tướng + sở hữu",
    has(lb, /TƯỚNG GIỚI HẠN & CẤM HÔM NAY/i) && own === 2 && own + miss === 10,
    "sở hữu " + own + ", chưa có " + miss + ", tổng " + (own + miss) + ", danh sách " + list.length);

  await openLimited(c, nav);
  const k = await act.click(c, "Khiêu chiến", { wait: 2500 });
  lb = await common.labels(c);
  const bannedLbl = norm((lb.find((t) => /^BỊ CẤM/i.test(t))) || "");
  const armyJs = "var H=null;WALK(SC,function(n){if(!H&&n.army_arr&&n.army_arr.map)H=n;});" +
    "return {ids:H?H.army_arr.map(function(a){return Number(a.id);}):null};";
  const before = await ev(nav, armyJs);
  result.check("màn đội hình có nhãn 'BỊ CẤM'", k.ok && !!bannedLbl, bannedLbl || "không thấy");

  if (bannedLbl) await act.click(c, "BỊ CẤM", { wait: 1200 });
  const after = await ev(nav, armyJs);
  const b = String(banned);
  result.check("tướng BỊ CẤM không chọn được", JSON.stringify(before.ids) === JSON.stringify(after.ids) && !(after.ids || []).includes(Number(b)),
    "đội " + JSON.stringify(before.ids) + " → " + JSON.stringify(after.ids) + ", tướng cấm " + b);

  // Vào trận: nút ảnh của màn đội hình (onBattleClick) → gửi lineup + fight.
  const fb = await pressProp(nav, "onBattleClick");
  await act.setTimeScale(c, 12);
  const ended = await lib.waitFor(async () => {
    const l = await common.labels(c);
    return l.some((t) => /Dữ liệu/.test(t)) ? "Dữ liệu" : null;
  }, "kết quả trận", 90000, 1000);
  await act.setTimeScale(c, 1);
  result.check("đánh được 1 trận", !!ended && !!fb.x, String(ended || "không có màn kết quả"));
  await lib.shot(c, path.join(shots, "t72_c1.png"));
  await nav.press({ x: 981, y: 506 }, { wait: 3000 });   // thoát màn kết quả (nút ảnh)
  await openLimited(c, nav);
  const h = await act.click(c, "Chiến báo", { wait: 2500 });
  lb = await common.labels(c);
  const rows = cnt(lb, /^Hạng \d+/i);
  result.check("chiến báo có đúng 1 dòng", h.ok && rows === 1, "số dòng: " + rows);

  // BXH (bug người dùng a/c): bảng phải có NPC giữ hạng trống và hạng của mình KHÔNG phải 1.
  await openLimited(c, nav);
  const xh = await act.click(c, "Xếp hạng", { wait: 2500 });
  lb = await common.labels(c);
  await lib.shot(c, path.join(shots, "t72_c1_bxh.png"));
  const rk = ((await w.conn.ask("LimitedArenaRank", [])).data || {}).ranks || [];
  const meInfo = (await w.conn.ask("LimitedArenaInfo", [])).data || {};
  const npcCount = rk.filter((r) => Number(r.fighter_id) >= 900000).length;
  const mineRow = rk.some((r) => Number(r.rank) === Number(meInfo.rank));
  result.check("BXH ARENA LIMITED: có NPC giữ hạng, hạng của mình ≠ 1 và có dòng riêng trong bảng",
    xh.ok && has(lb, /BXH ARENA LIMITED/i) && npcCount >= 10 && Number(meInfo.rank) > 50 && mineRow,
    "npc=" + npcCount + " hạng tôi=" + meInfo.rank + " dòng=" + rk.length);
  return result.summary();
}

// ================= CA 2 — Lôi Đài: bấm dòng của CHÍNH MÌNH =================
async function c2() {
  // Lôi Đài Kage chỉ mở khi team_lv >= DARK_ARENA_OPEN_LV và có >= 15 tướng.
  const S = await common.prepare({ name: "T72 C2", fixture: { lv: 60, heroes: HERO_IDS.slice(0, 15).join(",") } });
  const { c, acc, shots, result } = S;
  const nav = lib.nav(c);
  const w = await lib.wsLogin(c, acc);
  await w.conn.ask("DarkArenaInfo", []);               // ensureRank: tài khoản mới phải có hạng
  const rk = await w.conn.ask("DarkArenaRank", []);
  const rows = (rk.data && rk.data.ranks) || [];
  const mine = rows.find((x) => x.player_name === acc.name) || null;
  const r = await openMod.open(c, "shadow", {});
  result.check("mở màn Lôi Đài", r.ok, r.how + (r.why ? " — " + r.why : ""));
  if (!r.ok) { await lib.shot(c, path.join(shots, "t72_c2.png")); return result.summary(); }
  const bx = (await act.click(c, "Bảng XH", { wait: 2800 })) || {};
  await lib.shot(c, path.join(shots, "t72_c2_bang.png"));
  const NAME = JSON.stringify(acc.name || "");
  // Dòng của mình thường ở cuối BXH: cuộn ScrollView xuống đáy rồi bấm THẬT vào dòng đó.
  const sc = await ev(nav, "var EN=null,N=" + NAME + ";WALK(SC,function(n){if(!EN&&n._data&&n._data.player_name===N)EN=n;});" +
    "if(!EN)return{why:'no-row'};var sv=null;for(var p=EN.getParent();p;p=p.getParent())if(p.jumpToPercentVertical){sv=p;break;}" +
    "if(!sv)return{why:'no-scroll'};sv.jumpToPercentVertical(100);" +
    "return{ok:1,rank:Number(EN._data.rank),fid:String(EN._data.fighter_id)};");
  await lib.sleep(1200);
  const pos = await ev(nav, "var EN=null,N=" + NAME + ";WALK(SC,function(n){if(!EN&&n._data&&n._data.player_name===N)EN=n;});" +
    "if(!EN)return{why:'no-row2'};return TS(EN);");
  const own = pos && pos.x ? await nav.press(pos, { wait: 2600 }) : { cmds: [], toasts: [] };
  let lb = await common.labels(c);
  await lib.shot(c, path.join(shots, "t72_c2.png"));
  const detial = lb.some((t) => /^Hạng lần trước/.test(norm(t))) || lb.some((t) => /^Số trận thắng/.test(norm(t)));
  const asked = (own.cmds || []).some((x) => /PlayerDarkArenaInfo/.test(String(x)));
  result.check("server trả dòng của chính mình trong BXH Lôi Đài",
    !!mine, mine ? ("hạng " + mine.rank + ", fighter_id " + mine.fighter_id) : ("KHÔNG có '" + acc.name + "' trong " + rows.length + " dòng"));
  result.check("bấm dòng của mình mở chi tiết, không báo 'Chưa tìm thấy đối thủ này'",
    !!sc.ok && !!pos.x && (detial || asked) && !has(lb, /Chưa tìm thấy đối thủ này/i),
    "bấm được: " + (pos.x ? "có" : "KHÔNG") + " · gửi PlayerDarkArenaInfo: " + (asked ? "có" : "không") +
    " · chi tiết hiện: " + (detial ? "có" : "không") + " · " +
    (has(lb, /Chưa tìm thấy đối thủ này/i) ? "CÒN lỗi 'Chưa tìm thấy đối thủ này'" : "không lỗi"));
  return result.summary();
}

// ================= CA 3 — VIP 9 + 2440 exp ⇒ VIP10, bar 940/3000 =================
async function c3() {
  const S = await common.prepare({ name: "T72 C3", fixture: { vip: 9 } });
  const { c, acc, shots, result } = S;
  const nav = lib.nav(c);
  const id = await lib.currentPlayerId(c);
  await nav.get("/reload");                              // nhân vật offline rồi mới ghi DB
  await lib.sleep(2500);
  const ok = lib.dbSql(c, "UPDATE characters SET vip_lv=$2, data=jsonb_set(COALESCE(data,'{}'::jsonb),'{attr,vip_exp}',to_jsonb($3::int)) WHERE id=$1",
    [id, 9, 2440]);
  await lib.loginBrowser(c, acc);
  let lb = await common.labels(c);
  result.check("đăng nhập lại được", has(lb, /Cốt Truyện/), lb.slice(0, 3).join(" / "));
  await openMod.open(c, "shop:stone", {});
  lb = await common.labels(c);
  await lib.shot(c, path.join(shots, "t72_c3.png"));
  const bar = lb.find((t) => /^\d+\s*\/\s*\d+$/.test(norm(t))) || "";
  const lv = await ev(nav, "return {lv:Number(gamePlayer.vip_lv), exp:Number(gamePlayer.vip_exp)};");
  result.check("VIP hiện 10, thanh 940/3000", norm(bar) === "940/3000" && Number(lv.lv) === 10,
    "bar '" + norm(bar) + "', client vip_lv " + lv.lv + ", vip_exp " + lv.exp + " (db " + JSON.stringify(ok).slice(0, 30) + ")");
  return result.summary();
}

// ================= CA 4 — Quà VIP: mốc 9 (không phải 5) + nhận đúng =================
async function c4() {
  const S = await common.prepare({ name: "T72 C4", fixture: { vip: 9 } });
  const { c, acc, shots, result } = S;
  const nav = lib.nav(c);
  const id = await lib.currentPlayerId(c);
  await nav.get("/reload");                                   // offline rồi mới ghi DB
  await lib.sleep(2500);
  lib.dbSql(c, "UPDATE characters SET data=jsonb_set(COALESCE(data,'{}'::jsonb),'{attr,had_recharge_gift}',to_jsonb(1)) WHERE id=$1", [id]);
  await lib.loginBrowser(c, acc);
  const w = await lib.wsLogin(c, acc);

  // Chuẩn bị: đã nhận quà mốc 5 ⇒ màn quà phải nhảy lên mốc 9 (lỗi cũ: hard-code VIP_5).
  const c5 = await w.conn.ask("ReceiveVipGiftBag", [5]);
  result.check("(setup) đã nhận quà mốc 5", !c5.error, norm(JSON.stringify(c5.error || "ok")).slice(0, 60));

  // items = { "<slot>": {item_id, amount} }
  const bagMap = async () => {
    const b = (await w.conn.ask("BagInfo", [])).data || {};
    const m = {};
    const o = b.items || {};
    const list = Array.isArray(o) ? o : Object.keys(o).map((k) => o[k]);
    list.forEach((x) => { m[Number(x.item_id)] = Number(x.amount || x.count || 0); });
    return m;
  };
  const before = await bagMap();

  await callMain(nav, "goGift");
  await lib.sleep(2200);
  const readUi = () => ev(nav, "var M=null;WALK(SC,function(n){if(!M&&n._tier!==undefined)M=n;});if(!M)return{why:'no-gift-view'};" +
    "return {tier:M._tier,state:M._tier_state,btn:M._txt_get&&M._txt_get.getString?M._txt_get.getString():''};");
  const ui = await readUi();
  await lib.shot(c, path.join(shots, "t72_c4.png"));
  result.check("màn quà hiện mốc VIP 9 (không phải VIP 5), trạng thái nhận được",
    Number(ui.tier) === 9 && Number(ui.state) === 1, "client tier " + ui.tier + "/" + ui.state + " · nút '" + norm(ui.btn) + "'");

  const get = await pressProp(nav, "toget");
  await lib.sleep(2200);
  const after = await bagMap();
  const diff = {};
  Object.keys(after).forEach((k) => { const d = Number(after[k]) - Number(before[k] || 0); if (d) diff[k] = d; });
  const ui2 = await readUi();
  await lib.shot(c, path.join(shots, "t72_c4_sau.png"));
  result.check("bấm Nhận: túi tăng đúng quà mốc 9 (20260 ×50), nút 'Đã nhận'",
    get.x && Number(diff[20260]) === 50 && Object.keys(diff).length === 1 &&
    Number(ui2.state) === 2 && /Đã nhận/.test(norm(ui2.btn)),
    "túi tăng " + JSON.stringify(diff) + " · client state " + ui2.state + " · nút '" + norm(ui2.btn) + "'");
  return result.summary();
}

// ================= CA 5 — Tranh Bá: cấp đối thủ đợt 1 theo độ khó =================
async function c5() {
  const S = await common.prepare({ name: "T72 C5", fixture: { lv: 60 } });
  const { c, acc, shots, result } = S;
  const nav = lib.nav(c);
  const readDiff = () => ev(nav, "var H=null;WALK(SC,function(n){if(!H&&typeof n._diff_index==='number')H=n;});" +
    "return H?{diff:Number(H._diff_index)}:{why:'no-world'};");
  const openWorld = async () => {
    await openMod.closeAll(c);
    await lib.sleep(600);
    await callMain(nav, "goWorld");
    await lib.sleep(2500);
    return readDiff();
  };
  // Bấm THẬT vào mốc ải đợt 1 (node type 1, tab 60001) rồi đọc CẤP đối thủ đang in ra.
  const wave1 = async () => {
    const p = await ev(nav, "var H=null;WALK(SC,function(n){if(!H&&VIS(n)&&n.type===1&&n.tab===60001)H=n;});" +
      "if(!H)return{why:'no-node'};return TS(H);");
    if (!p || !p.x) return { why: "no-node-wave1" };
    await nav.press(p, { wait: 1800 });
    const info = await ev(nav, "var H=null;WALK(SC,function(n){if(!H&&n._obj&&n._obj.npc&&n._obj.npc_lv!==undefined)H=n;});" +
      "if(!H)return{why:'no-enemy-info'};return{lv:Number(H._obj.npc_lv),wave:Number(H._obj.wave),name:String(H._obj.npc_name||'')};");
    if (info.lv !== undefined) info.shown = has(await common.labels(c), new RegExp("^" + info.lv + "$"));
    await ev(nav, "var H=null;WALK(SC,function(n){if(!H&&n._obj&&n._obj.npc&&n.onClose)H=n;});" +
      "if(!H)return{why:'no-popup'};H.onClose();return{ok:1};");
    await lib.sleep(900);
    return info;
  };

  const w = await lib.wsLogin(c, acc);
  await w.conn.ask("SetNinjaFightDifficult", [3]);        // Khó (3): nút trong màn chỉ cho GIẢM
  const d1 = await openWorld();
  const hard = await wave1();

  // Đổi sang Dễ bằng CHÍNH nút "Giảm độ khó" + hộp xác nhận (Khó → Bình thường → Dễ).
  await act.click(c, "Giảm độ khó", { wait: 1500 });
  const dlg = has(await common.labels(c), /Không thể phục hồi sau khi giảm độ khó/);
  await lib.shot(c, path.join(shots, "t72_c5_xacnhan.png"));
  await act.click(c, "OK", { wait: 3000 });
  const s2 = await readDiff();

  // Tách lỗi: đặt Dễ (1) bằng WS rồi đọc lại cấp đối thủ đợt 1.
  await w.conn.ask("SetNinjaFightDifficult", [1]);
  const d2 = await openWorld();
  const easy = await wave1();
  await lib.shot(c, path.join(shots, "t72_c5.png"));

  result.check("cấp đối thủ đợt 1 KHÁC nhau giữa Khó (3) và Dễ (1): Khó ≥ Dễ",
    hard.lv !== undefined && easy.lv !== undefined && hard.shown && easy.shown &&
    hard.wave === 1 && easy.wave === 1 && hard.lv !== easy.lv && hard.lv >= easy.lv,
    "Khó(" + d1.diff + "): cấp " + hard.lv + " (" + hard.name + ") · Dễ(" + d2.diff + "): cấp " + easy.lv +
    " (" + easy.name + ")");
  result.check("bấm 'Giảm độ khó' trong màn hạ được độ khó 3 → 2",
    dlg && s2.diff === 2, "hộp xác nhận: " + (dlg ? "có" : "KHÔNG") + " · sau khi bấm OK độ khó = " + s2.diff +
    " (server zz_modes.js:413 resetNinja(param+1), client ExpeditionMain.js:680 gửi _diff_index-1 ⇒ giữ nguyên)");
  return result.summary();
}

(async () => {
  const fn = { "1": c1, "2": c2, "3": c3, "4": c4, "5": c5 }[CASE];
  if (!fn) throw new Error("ca chưa viết: " + CASE);
  const s = await fn();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit(1); });
