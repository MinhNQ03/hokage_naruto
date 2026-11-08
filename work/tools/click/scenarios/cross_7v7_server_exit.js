// T28d (J109) — CLICK THẬT Liên server 7v7 (modules/crossShadow): mở màn → "Khiêu chiến" → chọn B
// (server khác) → màn đội hình 7 đội (nạp sẵn từ `rank.atk_heros_1..7`) → "Bắt đầu"/"Đồng ý" → 7 ván
// THẬT do CLIENT chạy (nhánh `local_fight`, dừng khi một bên đủ 4 ván — vn.json `CS_ShadowExplain_rule`
// điều 4) → màn kết quả → server áp hạng + lịch sử CẢ HAI BÊN + lưu biên bản.
//
// Chạy sau bước prep (fixture 2 tài khoản + mock dựng lại, xem cross_1v1_flow.js):
//   PGDATABASE=ninja_test node work/tools/click/scenarios/cross_7v7_flow.js --slot 68 \
//        --acc <shots>/acc.json --acc-b <shots>/acc_b.json --shots work/tools/reports/T28d
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const WSC = require("../../ws_client");

const HERO_15 = "10010,10020,10030,10040,10050,10060,10070,10080,10090,10100,10110,10120,10130,10140,10150";
const RESULT_EXIT = [981, 506]; // nút mũi tên "ván kế tiếp" của màn kết quả (nút ảnh, không có chữ)

async function signin(c, user, pass) {
  const r = await fetch("http://127.0.0.1:" + c.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([user, pass]) });
  const j = await r.json();
  if (!Array.isArray(j) || j.length < 2) throw new Error("signin lỗi: " + JSON.stringify(j));
  return { id: Number(j[0]), key: j[1] };
}
async function wsLogin(c, acc) {
  const a = await signin(c, acc.user, acc.pass);
  const s = await WSC.connect("ws://127.0.0.1:" + c.mock + "/rpc?sid=" + Number(acc.server || 1), { defaultTimeoutMs: 15000 });
  const r = await s.ask("Login", [a.id, a.key, 0]);
  if (!Number(((r && r.data) || {}).player_id)) throw new Error("Login lỗi: " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
// Nút "Khiêu chiến" của THẺ đối thủ tên B: nút NHỎ (129x66) cùng cột x với nhãn tên.
async function pressFoeCard(c, nav, name) {
  const labels = await lib.findNodes(c, name);
  const tag = (labels || []).find((n) => n.type === "label" && String(n.text || "").trim() === name);
  if (!tag) return { ok: false, why: "không thấy thẻ tên '" + name + "'" };
  const bs = (await nav.buttons()).filter((b) => b.enabled !== false && Math.abs(b.x - tag.x) < 40 && b.w < 170 && b.h < 90);
  const btn = bs.sort((a, b) => Math.abs(a.x - tag.x) - Math.abs(b.x - tag.x))[0];
  if (!btn) return { ok: false, why: "không thấy nút của thẻ '" + name + "'" };
  const r = await nav.press({ x: btn.x, y: btn.y }, { wait: 3500 });
  return { ok: true, reaction: r.reaction, x: Math.round(btn.x), y: Math.round(btn.y) };
}

(async () => {
  const { opt } = common.args();
  const acc = JSON.parse(fs.readFileSync(path.resolve(opt("acc")), "utf8"));
  const b = JSON.parse(fs.readFileSync(path.resolve(opt("acc-b")), "utf8"));
  const c = lib.cfg(Number(opt("slot", process.env.CLICK_SLOT || 1)));

  // Bảng hạng CHUNG (như 1v1): A hạng 4, B hạng 1 — ghi TRƯỚC mọi lần Login.
  const board = (kind) => ({ [kind]: { 70: { byRank: { 1: b.character_id, 4: acc.character_id }, cards: {} } } });
  const row = { boards: Object.assign({}, board("1v1"), board("7v7")), defNotes: {} };
  lib.dbSql(c, "INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, 'crossArena', $1, now()) " +
    "ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()", [JSON.stringify(row)]);
  for (const who of [acc, b]) {
    lib.dbSql(c, "UPDATE characters SET data = jsonb_set(data, '{misc,crossDarkArena,lastFight}', '0'::jsonb, true) WHERE id = "
      + Number(who.character_id));
  }

  const nav0 = lib.nav(c);
  await nav0.get("/reload");
  await lib.sleep(5000);
  const S = await common.prepare({ name: "cross_7v7_server_exit" });
  const { shots, result } = S;
  const nav = lib.nav(c);
  await openMod.closeAll(c, { max: 12 });
  result.check("2 tài khoản KHÁC server, đủ 15 ninja (điều kiện mở 7v7)", Number(acc.server) !== Number(b.server),
    "A=S" + acc.server + " B=S" + b.server);

  // Đội 7v7: A 7 đội × 2 ninja (cấp 90); B 7 đội × 1 ninja yếu (bảo đảm A thắng ≥ 4 ván).
  const ids = HERO_15.split(",").map(Number);
  const a7 = [];
  for (let i = 0; i < 7; i += 1) a7.push(ids.slice(i * 2, i * 2 + 2).join(","));
  const b7 = ids.slice(0, 7).map(String);
  for (const who of [acc, b]) {
    const s = await wsLogin(c, who);
    const t7 = who === b ? b7 : a7;
    await s.ask("CrossSetArenaLineup", [2, who === b ? "10010" : "10010,10020", who === b ? "10020" : "10030,10040", ""]);
    await s.ask("CrossSetDarkArenaLineup", [2].concat(t7));
    s.close();
  }

  // 1. Mở màn Liên server 7v7 (CrossShadowView).
  const open1 = await openMod.open(c, "crossShadow", {});
  result.check("mở được màn Liên server 7v7", open1.ok, open1.how + (open1.why ? " — " + open1.why : ""));
  if (!open1.ok) { result.summary(); process.exit(1); }
  await lib.shot(c, path.join(shots, "j109_7v7_01_mo_man.png"));

  // 2. "Khiêu chiến" → 3 đối thủ (B hạng 1) → chọn thẻ B.
  const khieu = await act.click(c, "Khiêu chiến", { wait: 3000, shot: path.join(shots, "j109_7v7_02_doi_thu.png") });
  result.check("bấm 'Khiêu chiến' mở danh sách đối thủ", khieu.ok && khieu.reaction !== "dead", khieu.reaction || khieu.why);
  const lb0 = await common.labels(c);
  const bName = "LienSV2";
  result.check("3 ô đối thủ có ĐỘI BẠN B", lb0.some((t) => t === bName), lb0.filter((t) => /LienSV/.test(t)).join(" / "));
  const card = await pressFoeCard(c, nav, bName);
  result.check("bấm 'Khiêu chiến' ở THẺ của B", card.ok, card.why || "x=" + card.x + " y=" + card.y);
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "j109_7v7_03_doi_hinh.png"));

  // 3. Màn đội hình phải NẠP SẴN 7 đội công từ reply (rank.atk_heros_1..7 của server).
  const pre = await nav.ev(`(function(){ try {
    var s = cc.director.getRunningScene(), found = null;
    function walk(n, d) { if (!n || found || (d || 0) > 12) return;
      try { if (n.army_arr_1 && typeof n.onNextStep === "function") { found = n; return; } } catch (e) {}
      var ch = n._children || []; for (var i = 0; i < ch.length; i++) walk(ch[i], (d || 0) + 1); }
    walk(s, 0);
    if (!found) return { ok: false, why: "no-embattle" };
    var lens = []; for (var i = 1; i <= 7; i += 1) lens.push((found["army_arr_" + i] || []).length);
    return { ok: true, teams: found._teamNum, lens: lens };
  } catch (e) { return { ok: false, why: String(e) }; } })()`);
  result.check("màn đội hình 7v7 = 7 đội, NẠP SẴN đủ quân từ server (atk_heros_1..7)", pre && pre.ok && pre.teams === 7 && pre.lens.every((x) => x > 0),
    JSON.stringify(pre));

  // 4. "Bắt đầu"/"Đồng ý" qua 7 đội → ván 1.
  await lib.hookReplies(c);
  const starts = [];
  for (let i = 0; i < 7; i += 1) {
    const lb = await common.labels(c);
    // 7v7: "Bước tiếp theo" ở các đội giữa, "Đồng ý" ở đội cuối (CrossShadowEmbattleView.js:280,342).
    const btn = lb.find((t) => t === "Đồng ý") || lb.find((t) => t === "Bước tiếp theo") || lb.find((t) => /^\s*Bắt đầu$/.test(t));
    if (!btn) break;
    starts.push(await act.click(c, btn.trim(), { wait: 2200 }));
    if (/FightScene/.test(String(await nav.where()))) break;
  }
  result.check("bấm nút qua đủ 7 đội rồi vào trận", starts.length >= 7 && starts.every((r) => r.ok && r.reaction !== "dead"),
    starts.length + " lần: " + starts.map((r) => r.reaction).join(","));

  // 6. T45: server mô phỏng + chốt trận ⇒ client PHÁT LẠI biên bản; bấm Thoát giữa trận ⇒ MainScene ngay.
  const rs0 = await lib.repliesTake(c);
  const tFight = Date.now();
  let rs = rs0.slice(), fightReply = null, replaying = false;
  for (let i = 0; i < 80 && !replaying; i += 1) {
    await lib.sleep(500);
    rs = rs.concat(await lib.repliesTake(c));
    fightReply = rs.filter((x) => x.cmd === "CrossDarkArenaFight").pop() || fightReply;
    if (fightReply) replaying = (await common.labels(c)).some((t) => /^\d\d:\d\d$/.test(t)) && !(await nav.atHome());
  }
  const fd = fightReply && fightReply.data;
  result.check("T45d: CrossDarkArenaFight trả gói NHỎ local_fight + server_settle (không biên bản)", !!fd && fd.local_fight === 1 && fd.server_settle === 1 && JSON.stringify(fd).length < 40000,
    fd ? JSON.stringify({ lf: fd.local_fight, ss: fd.server_settle, bytes: JSON.stringify(fd).length, ms_to_scene: Date.now() - tFight }) : "không có reply");
  result.check("vào cảnh trận (client tự đánh)", replaying, String(await nav.where()).slice(0, 40));
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "t45_7v7_replay.png"));
  await nav.press({ x: 62, y: 51 }, { wait: 1200 });
  await lib.repliesTake(c);
  const tExit = Date.now();
  const q = await act.click(c, "Thoát chiến đấu", { wait: 0 });
  let tHome = 0;
  for (let i = 0; i < 200; i += 1) { if (await nav.atHome()) { tHome = Date.now(); break; } await lib.sleep(50); }
  result.check("bấm 'Thoát chiến đấu' giữa trận ⇒ về MainScene", q.ok && !!tHome, "ms từ bấm Thoát tới MainScene: " + (tHome ? tHome - tExit : "KHÔNG về"));
  console.log("EXIT_MS_7v7 " + (tHome ? tHome - tExit : -1));
  const after = await lib.repliesTake(c);
  result.check("thoát KHÔNG sinh ArenaFightReport", !after.some((x) => x.cmd === "ArenaFightReport"), after.length + " gói");
  // Server tự chốt NỀN (không ai gửi ArenaFightReport): chờ lịch sử có dòng (≤ 60 s) rồi kiểm hạng đúng kết quả server.
  let rankA = 0, histA = [];
  const tS0 = Date.now();
  for (let i = 0; i < 60; i += 1) {
    const sa = await wsLogin(c, acc);
    const infoA = ((await sa.ask("CrossDarkArenaInfo", [])).data || {});
    rankA = Number((infoA.rank || {}).rank) || 0;
    histA = ((await sa.ask("CrossDarkArenaFightHistory", [])).data || {}).history || [];
    sa.close();
    if (histA.length >= 1) break;
    await lib.sleep(1000);
  }
  console.log("SETTLE_MS_7v7 " + (Date.now() - tS0));
  result.check("server tự chốt nền: Lịch sử có dòng, hạng đúng kết quả (thắng 4 → 1, thua giữ 4)", histA.length >= 1 && (Number(histA[0].is_atk_win) === 1 ? rankA === 1 : rankA === 4),
    JSON.stringify({ rank: rankA, win: histA[0] && histA[0].is_atk_win, n: histA.length }));
  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));
  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit(1); });
