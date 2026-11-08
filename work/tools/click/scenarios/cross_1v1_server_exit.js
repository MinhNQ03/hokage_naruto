// T28d (J109) — CLICK THẬT Liên server 1v1: mở màn → "Khiêu chiến" → 3 đối thủ → chọn B (server khác)
// → màn đội hình → vào trận THẬT do CLIENT chạy (nhánh `local_fight` mới) → màn thắng/thua → server áp
// hạng + lịch sử CẢ HAI BÊN (CrossArenaFightHistory của B) + lưu biên bản xem lại.
//
// Trạng thái dựng bằng script (KHÔNG click): 2 tài khoản fixture khác server (A = server Chrome,
// B = server khác), B có 2 đội thủ + 7 đội (cho 7v7); bảng hạng chung đặt A hạng 4 / B hạng 1 để 3 ô
// đối thủ của A có B (thẻ đầu, dải `arena_ladder.rankBand(4) = [1,2,3]`). Bảng hạng phải ghi TRƯỚC khi
// mock đọc (index.js `CROSS.ensureLoaded()` chạy ở MỌI lần Login) ⇒ kịch bản ghi DB trước khi đăng nhập
// Chrome, và mock phải vừa được dựng lại sau bước fixture (xem prep.sh bên dưới).
//
//   bash work/tools/click/scenarios/cross_prep.sh 68          # fixture A+B rồi dựng lại mock
//   PGDATABASE=ninja_test node work/tools/click/scenarios/cross_1v1_flow.js --slot 68 \
//        --acc <shots>/acc.json --acc-b <shots>/acc_b.json --shots work/tools/reports/T28d
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const WSC = require("../../ws_client");

const HERO_15 = "10010,10020,10030,10040,10050,10060,10070,10080,10090,10100,10110,10120,10130,10140,10150";
const RESULT_EXIT = [981, 506]; // nút mũi tên thoát màn kết quả (nút ảnh, không có chữ)

const teams2 = (ids) => [ids.slice(0, 5).join(","), ids.slice(5, 10).join(",")];
const teams7 = (ids) => ids.slice(0, 7).map((id) => String(id));

async function signin(c, user, pass) {
  const r = await fetch("http://127.0.0.1:" + c.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([user, pass]) });
  const j = await r.json();
  if (!Array.isArray(j) || j.length < 2) throw new Error("signin lỗi: " + JSON.stringify(j));
  return { id: Number(j[0]), key: j[1] };
}
async function wsLogin(c, acc) {
  const a = await signin(c, acc.user, acc.pass);
  // ?sid=<server> quyết định NHÂN VẬT của server đó (không có sid ⇒ Login tạo nhân vật mới ở server 1).
  const s = await WSC.connect("ws://127.0.0.1:" + c.mock + "/rpc?sid=" + Number(acc.server || 1), { defaultTimeoutMs: 15000 });
  const r = await s.ask("Login", [a.id, a.key, 0]);
  if (!Number(((r && r.data) || {}).player_id)) throw new Error("Login lỗi: " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
// Nút "Khiêu chiến" của THẺ đối thủ có TÊN B: tên thẻ là nhãn, nút nằm ngay DƯỚI cùng cột x.
async function pressFoeCard(c, nav, name) {
  const labels = await lib.findNodes(c, name);
  const tag = (labels || []).find((n) => n.type === "label" && String(n.text || "").trim() === name);
  if (!tag) return { ok: false, why: "không thấy thẻ tên '" + name + "'" };
  // Nút "Khiêu chiến" của thẻ là NÚT NHỎ (129x66) cùng cột x với tên; nút to 222x172 cùng cột là
  // vùng bấm xem chi tiết đối thủ (CrossPKChallengeItemRender foe_frame) — KHÔNG bấm nhầm.
  const bs = (await nav.buttons()).filter((b) => b.enabled !== false && Math.abs(b.x - tag.x) < 40 &&
    b.w < 170 && b.h < 90);
  const btn = bs.sort((a, b) => Math.abs(a.x - tag.x) - Math.abs(b.x - tag.x))[0];
  if (!btn) return { ok: false, why: "không thấy nút của thẻ '" + name + "'" };
  const r = await nav.press({ x: btn.x, y: btn.y }, { wait: 3500 });
  return { ok: true, reaction: r.reaction, x: Math.round(btn.x), y: Math.round(btn.y) };
}

(async () => {
  const { opt } = common.args();
  const acc = JSON.parse(fs.readFileSync(path.resolve(opt("acc")), "utf8"));
  const b = JSON.parse(fs.readFileSync(path.resolve(opt("acc-b")), "utf8"));
  const slot = Number(opt("slot", process.env.CLICK_SLOT || 1));
  const c = lib.cfg(slot);

  // 1. Bảng hạng CHUNG: A hạng 4, B hạng 1 — TRƯỚC mọi lần Login (ensureLoaded một lần/tiến trình).
  const board = (kind) => ({ [kind]: { 70: { byRank: { 1: b.character_id, 4: acc.character_id }, cards: {} } } });
  const row = { boards: Object.assign({}, board("1v1"), board("7v7")), defNotes: {} };
  lib.dbSql(c, "INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, 'crossArena', $1, now()) " +
    "ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()", [JSON.stringify(row)]);
  // Xoá CD 10 phút của lần chạy trước (server đặt lastFight khi nhận ArenaFightReport) — trạng thái dựng
  // bằng script, còn thao tác trong màn là click thật.
  for (const who of [acc, b]) {
    lib.dbSql(c, "UPDATE characters SET data = jsonb_set(data, '{misc,crossArena,lastFight}', '0'::jsonb, true) WHERE id = "
      + Number(who.character_id));
  }

  // Dựng lại mock xong Chrome có thể còn scene đăng nhập cũ ⇒ tải lại trang rồi mới đăng nhập
  // (ensureHome tự chọn server của hồ sơ).
  const nav0 = lib.nav(c);
  await nav0.get("/reload");
  await lib.sleep(5000);
  const S = await common.prepare({ name: "cross_1v1_server_exit" });
  const { shots, result } = S;
  const nav = lib.nav(c);
  // Dọn hết màn cũ (open.js chỉ dọn tối đa 6 lớp; các lần chạy trước có thể còn CrossPkView xếp lớp).
  await openMod.closeAll(c, { max: 12 });
  result.check("2 tài khoản KHÁC server, đúng dải cấp 70 (A=S" + acc.server + ", B=S" + b.server + ")",
    Number(acc.server) !== Number(b.server), "A=" + acc.character_id + " B=" + b.character_id);

  // 2. Đặt đội cho CẢ HAI (thẻ đội thủ của B để A đánh được NGƯỜI THẬT; atk_heros_1..7 cho màn 7v7).
  const idsA = HERO_15.split(",").map(Number);
  const names = { [acc.character_id]: "LienSV1", [b.character_id]: "LienSV2" };
  for (const who of [acc, b]) {
    const s = await wsLogin(c, who);
    // fixture để tên làng rỗng khi CreateRole lúc dựng tài khoản lỗi ⇒ đặt tên TẠI ĐÂY (thẻ đối thủ
    // hiện đúng tên, lịch sử ghi đúng def_name).
    await s.ask("CreateRole", [names[who.character_id]]);
    // B giữ 2 đội thủ YẾU (1 ninja/đội) để trận click kiểm CHẮC CHẮN thắng ⇒ kiểm được luật đổi hạng
    // (thắng + hạng công thấp hơn ⇒ tráo hạng). A giữ 2 đội 5 ninja.
    const t2 = who === b ? ["10010", "10020"] : teams2(idsA);
    const t7 = who === b ? ["10010", "10020", "10030", "10040", "10050", "10060", "10070"] : teams7(idsA);
    await s.ask("CrossSetArenaLineup", [2, t2[0], t2[1], ""]);
    await s.ask("CrossSetDarkArenaLineup", [2].concat(t7));
    s.close();
  }

  // 3. Mở màn Liên server 1v1 (CrossPkView) — mock trả CrossServerStatus enabled=false ⇒ mở bằng hàm
  // dựng màn của client (đường cổng LSV của làng bị chặn trong mock).
  const open1 = await openMod.open(c, "cross", {});
  result.check("mở được màn Liên server 1v1", open1.ok, open1.how + (open1.why ? " — " + open1.why : ""));
  if (!open1.ok) { result.summary(); process.exit(1); }
  await lib.shot(c, path.join(shots, "j109_01_mo_man.png"));

  // 4. "Khiêu chiến" → 3 đối thủ, thẻ đầu là B (hạng 1).
  const khieu = await act.click(c, "Khiêu chiến", { wait: 3000, shot: path.join(shots, "j109_02_doi_thu.png") });
  result.check("bấm 'Khiêu chiến' mở danh sách đối thủ", khieu.ok && khieu.reaction !== "dead", khieu.reaction || khieu.why);
  const lb0 = await common.labels(c);
  const bName = "LienSV2";
  result.check("3 ô đối thủ có ĐỘI BẠN B (tên làng B trên thẻ)", lb0.some((t) => t === bName),
    lb0.filter((t) => /LienSV/.test(t)).join(" / "));

  const card = await pressFoeCard(c, nav, bName);
  result.check("bấm 'Khiêu chiến' ở THẺ của B", card.ok, card.why || "x=" + card.x + " y=" + card.y);
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "j109_03_doi_hinh.png"));

  // 5. Dựng đội CÔNG (trạng thái, không click): 2 đội 5 ninja lấy từ chính tài khoản.
  const fill = await nav.ev(`(function(){ try {
    var s = cc.director.getRunningScene(), found = null;
    function walk(n, d) { if (!n || found || (d || 0) > 12) return;
      try { if (n.army_arr_1 && n.army_arr_2 && typeof n.onNextStep === "function") { found = n; return; } } catch (e) {}
      var ch = n._children || []; for (var i = 0; i < ch.length; i++) walk(ch[i], (d || 0) + 1); }
    walk(s, 0);
    if (!found) return { ok: false, why: "no-embattle" };
    var hs = gamePlayer.getHeros;
    found.army_arr_1 = hs.slice(0, 5); found.army_arr_2 = hs.slice(5, 10);
    found.army_index_1 = found.army_arr_1.length; found.army_index_2 = found.army_arr_2.length;
    found.updateArmy();
    return { ok: true, a1: found.army_arr_1.length, a2: found.army_arr_2.length, teams: found._teamNum };
  } catch (e) { return { ok: false, why: String(e) }; } })()`);
  result.check("màn đội hình nhận đủ 2 đội công (5+5 ninja)", fill && fill.ok && fill.a1 === 5 && fill.a2 === 5, JSON.stringify(fill));

  // Nút "Bắt đầu" của màn đội hình (CrossPKEmbattleView.js:458-461, LANSTR.UnionWarView_kaishi):
  // mỗi lần bấm chuyển sang đội kế, bấm ở đội CUỐI thì gửi CrossSetArenaLineup + CrossArenaFight.
  await lib.hookReplies(c);
  const starts = [];
  for (let i = 0; i < 7; i += 1) {
    const lb = await common.labels(c);
    // Đội giữa: nhãn "Bắt đầu"; tới đội CUỐI nhãn đổi thành "Đồng ý" (onNextStep đặt
    // LANSTR.ShadowSetView_sure) — bấm đúng nhãn đang hiện.
    const btn = lb.find((t) => t === "Đồng ý") || lb.find((t) => /^\s*Bắt đầu$/.test(t));
    if (!btn) break;
    starts.push(await act.click(c, btn.trim(), { wait: 2500, shot: i === 0 ? path.join(shots, "j109_04_chon_doi.png") : undefined }));
    if (/FightScene/.test(String(await nav.where()))) break;
  }
  result.check("bấm nút 'Bắt đầu'/'Đồng ý' qua các đội rồi vào trận", starts.length >= 1 && starts.every((r) => r.ok && r.reaction !== "dead"),
    starts.map((r) => r.reaction).join(" / "));

  // 6. T45: server mô phỏng + chốt trận ⇒ client PHÁT LẠI biên bản; bấm Thoát giữa trận ⇒ MainScene ngay.
  const rs0 = await lib.repliesTake(c);
  const tFight = Date.now();
  let rs = rs0.slice(), fightReply = null, replaying = false;
  for (let i = 0; i < 80 && !replaying; i += 1) {
    await lib.sleep(500);
    rs = rs.concat(await lib.repliesTake(c));
    fightReply = rs.filter((x) => x.cmd === "CrossArenaFight").pop() || fightReply;
    if (fightReply) replaying = (await common.labels(c)).some((t) => /^\d\d:\d\d$/.test(t)) && !(await nav.atHome());
  }
  const fd = fightReply && fightReply.data;
  result.check("T45d: CrossArenaFight trả gói NHỎ local_fight + server_settle (không biên bản)", !!fd && fd.local_fight === 1 && fd.server_settle === 1 && JSON.stringify(fd).length < 40000,
    fd ? JSON.stringify({ lf: fd.local_fight, ss: fd.server_settle, bytes: JSON.stringify(fd).length, ms_to_scene: Date.now() - tFight }) : "không có reply");
  result.check("vào cảnh trận (client tự đánh)", replaying, String(await nav.where()).slice(0, 40));
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "t45_1v1_replay.png"));
  await nav.press({ x: 62, y: 51 }, { wait: 1200 });
  await lib.repliesTake(c);
  const tExit = Date.now();
  const q = await act.click(c, "Thoát chiến đấu", { wait: 0 });
  let tHome = 0;
  for (let i = 0; i < 200; i += 1) { if (await nav.atHome()) { tHome = Date.now(); break; } await lib.sleep(50); }
  result.check("bấm 'Thoát chiến đấu' giữa trận ⇒ về MainScene", q.ok && !!tHome, "ms từ bấm Thoát tới MainScene: " + (tHome ? tHome - tExit : "KHÔNG về"));
  console.log("EXIT_MS_1v1 " + (tHome ? tHome - tExit : -1));
  const after = await lib.repliesTake(c);
  result.check("thoát KHÔNG sinh ArenaFightReport", !after.some((x) => x.cmd === "ArenaFightReport"), after.length + " gói");
  // Server tự chốt NỀN (không ai gửi ArenaFightReport): chờ lịch sử có dòng (≤ 60 s) rồi kiểm hạng đúng kết quả server.
  let rankA = 0, histA = [];
  const tS0 = Date.now();
  for (let i = 0; i < 60; i += 1) {
    const sa = await wsLogin(c, acc);
    const infoA = ((await sa.ask("CrossArenaInfo", [])).data || {});
    rankA = Number((infoA.rank || {}).rank) || 0;
    histA = ((await sa.ask("CrossArenaFightHistory", [])).data || {}).history || [];
    sa.close();
    if (histA.length >= 1) break;
    await lib.sleep(1000);
  }
  console.log("SETTLE_MS_1v1 " + (Date.now() - tS0));
  result.check("server tự chốt nền: Lịch sử có dòng, hạng đúng kết quả (thắng 4 → 1, thua giữ 4)", histA.length >= 1 && (Number(histA[0].is_atk_win) === 1 ? rankA === 1 : rankA === 4),
    JSON.stringify({ rank: rankA, win: histA[0] && histA[0].is_atk_win, n: histA.length }));
  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));
  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit(1); });
