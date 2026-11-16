// T188 — ba lỗi Cứ Điểm (Mineral) người chơi báo:
//  (a) Popup "Cướp tiếp 5 lần — Cần 10 KC" báo "Tính năng mua mục này cần máy chủ thật": goods2 type 12
//      (id 10001) không có trong GOODS_SUPPORTED của zzz_shop.js ⇒ E.unsupported. Luật client
//      (BuyPlunderTimes.js:65,75 + MineralView.js:71-77): mua N lượt ⇒ số lượt CÒN LẠI tăng N, và
//      `PLUNDER_COUNT` là số lượt ĐÃ DÙNG nên mua phải GIẢM bộ đếm. Giá theo bậc: rows[i].price,
//      rows[i].need_vip_lv = i (ConfigData goods2: 21 dòng 10001, 10/20/30… KC, value = 5 mỗi dòng).
//  (b) Màn "Tìm cứ điểm" chỉ ra mỏ NPC (can_pick 0 ⇒ không cướp được) nên không có địch thật để cướp,
//      trong khi mình vẫn bị cướp. Nay mỗi cứ điểm THẬT đang khai thác sinh ra `mineral.bot_per_mine`
//      bóng "Đội vô danh" (player_id ÂM ⇒ không đổi state của ai), trộn đều 1 thật : N bóng.
//  (c) Người bị cướp mở Lịch sử thấy "Bại · tập kích Làng của bạn" với TÊN/CẤP trống: server chỉ ghi
//      dòng lịch sử cho BÊN ĐI CƯỚP, và dòng đó chỉ có `foe_*` trong khi client đọc `atk_name/atk_lv/
//      atk_icon` (MineralNotesVo.js:27-29, 47-50). Nay ghi MỘT dòng cho cả hai phía
//      (mineral_state.historyRow), tên người cướp lấy từ state của chính người cướp.
//  (d) Dòng lịch sử CŨ (lưu trước khi sửa, thiếu tên) vẫn đọc được, không lỗi.
//
// Chạy: MOCK_PORT=61800 PGDATABASE=ninja_test node work/tools/tests/t188_mineral.js
const path = require("path");
const fs = require("fs");

const REPO = path.join(__dirname, "../../..");
const ROOT = path.join(REPO, "work");
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = PORTS.schema("t188");
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(188, "T188_MOCK_PORT"),
  adminPort: PORTS.adminPort(188, "T188_ADMIN_PORT"),
});

const check = (ok, msg) => H.check(msg, ok);
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const errText = (r) => { const e = errOf(r); return e ? "error " + e.code + " " + e.msg : "ok"; };
const BOT_NAME = "Đội vô danh";
const isBot = (t) => Number(t.player_id) < 0;
const isNpc = (t) => !isBot(t) && Number(t.player_id) >= 900000;

const daily = async (ws, key) => Number(D(await H.rpc("DailyGet", [key], ws)).value) || 0;
const attrOf = async (ws) => D(await H.rpc("PlayerInfo", [], ws)).player_attr || {};
const stoneOf = async (ws) => Number((await attrOf(ws)).stone) || 0;
const heroIds = async (ws) => Object.keys(D(await H.rpc("GetHeros", [], ws)).heros || {}).map(Number);
const histOf = async (ws) => D(await H.rpc("PlunderHistorys", [], ws)).historys || [];
const minesOf = async (ws) => D(await H.rpc("PlayerTreasure", [], ws)).treasures || [];

// Đăng nhập lại như người chơi thật (t155_tunables.js relogin): đóng socket, chờ nhân vật xuống
// offline (characters.online_at = NULL) rồi Login lại. Cần thiết vì state được nạp lúc Login.
async function goOffline(p) {
  if (p.ws) { try { p.ws.close(); } catch (e) { /* đã đóng */ } }
  for (let i = 0; i < 90; i += 1) {
    const rows = await sql("select online_at from characters where id=$1", [p.characterId]);
    if (rows.length && !rows[0].online_at) return;
    await H.sleep(150);
  }
  throw new Error("nhân vật " + p.characterId + " không xuống offline");
}
async function login(p) {
  const reg = await (await fetch(H.mock + "/auth?api=signin", {
    method: "POST", body: JSON.stringify([p.username, p.password]),
  })).json();
  const key = Array.isArray(reg) ? reg[1] : p.sessionKey;
  const ws = await H.connect();
  const lg = await H.rpc("Login", [p.accountId, key, 1], ws);
  if (errOf(lg)) throw new Error("Login lại lỗi: " + JSON.stringify(errOf(lg)));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return ws;
}
async function relogin(p) {
  await goOffline(p);
  return login(p);
}
// Sửa cột của characters (tên/vàng/KC/VIP) rồi đăng nhập lại — như admin sửa trong console. Phải sửa
// SAU khi nhân vật đã offline: lúc đóng socket mock ghi state xuống cột nên UPDATE trước sẽ bị ghi đè.
async function patch(p, o) {
  await goOffline(p);
  const sets = [];
  const vals = [p.characterId];
  for (const k of ["name", "gold", "stone", "vip_lv"]) {
    if (o[k] !== undefined) { vals.push(o[k]); sets.push(k + "=$" + vals.length); }
  }
  if (sets.length) await sql("update characters set " + sets.join(",") + " where id=$1", vals);
  return login(p);
}

const search = async (p) => { const r = await H.rpc("SearchTreasure", [], p.ws); return { err: errOf(r), t: D(r).treasure || {} }; };
async function plunderFound(p, t) {
  const hero = (await heroIds(p.ws))[0];
  const bf = await H.rpc("BeforePlunderTreasure", [Number(t.player_id), Number(t.id), String(hero)], p.ws);
  if (errOf(bf)) return { err: errOf(bf) };
  const af = await H.rpc("AfterPlunderTreasure", [D(bf).sign, 1, ""], p.ws);
  return { err: errOf(af), data: D(af), t };
}
// Tìm tới khi ra mục tiêu rồi cướp — client: MineralTeamSet.js:743 (Before) + FightScene.js:1072 (After).
async function findAndPlunder(p, pred, tries) {
  for (let i = 0; i < (tries || 12); i += 1) {
    const s = await search(p);
    if (s.err) return { err: s.err, tries: i + 1 };
    if (!pred(s.t)) continue;
    const r = await plunderFound(p, s.t);
    return Object.assign({ tries: i + 1 }, r);
  }
  return { err: { code: -1, msg: "không tìm được mục tiêu" }, tries: tries || 12 };
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    const A = await H.playAs(1, "t188a");
    const B = await H.playAs(1, "t188b");

    // ================= (a) mua thêm lượt cướp bằng KC =================
    await patch(A, { name: "Sơn Tinh 188", gold: 500000, stone: 200, vip_lv: 0 });
    check((await daily(A.ws, "PLUNDER_COUNT")) === 0, "(a) mới vào: PLUNDER_COUNT = 0 (chưa dùng lượt nào)");
    const buy1 = await H.rpc("BuyGoods2", [10001], A.ws);
    check(!errOf(buy1), "(a) mua 'Cướp tiếp 5 lần' (goods2 10001) KHÔNG còn báo 'cần máy chủ thật': " + errText(buy1));
    check(Number(D(buy1).value) === 5 && Number(D(buy1).count) === 1,
      "(a) reply value = 5 lượt, count = 1 (dòng goods2 đầu): " + JSON.stringify(D(buy1)));
    check((await stoneOf(A.ws)) === 190, "(a) trừ đúng 10 KC của dòng 1: " + (await stoneOf(A.ws)));
    check((await daily(A.ws, "PLUNDER_COUNT")) === -5, "(a) PLUNDER_COUNT = -5 ⇒ số lượt CÒN LẠI +5: " + (await daily(A.ws, "PLUNDER_COUNT")));
    check((await daily(A.ws, "PLAYER_GOODS2_COUNT_ID_10001")) === 1, "(a) bộ đếm mua của goods2 10001 = 1");

    await patch(A, { vip_lv: 1 }); // dòng 2 (giá 20 KC) đòi VIP 1
    const buy2 = await H.rpc("BuyGoods2", [10001], A.ws);
    check(!errOf(buy2) && (await stoneOf(A.ws)) === 170 && (await daily(A.ws, "PLUNDER_COUNT")) === -10,
      "(a) lần mua thứ 2 dùng DÒNG KẾ (20 KC, VIP 1): " + errText(buy2) + " stone=" + (await stoneOf(A.ws)) +
      " plunder=" + (await daily(A.ws, "PLUNDER_COUNT")));
    check((await daily(A.ws, "PLAYER_GOODS2_COUNT_ID_10001")) === 2, "(a) bộ đếm mua của goods2 10001 = 2");

    await patch(A, { vip_lv: 2, stone: 5 }); // dòng 3 đòi VIP 2 + 30 KC
    const buy3 = await H.rpc("BuyGoods2", [10001], A.ws);
    check(!!errOf(buy3) && (await stoneOf(A.ws)) === 5 && (await daily(A.ws, "PLUNDER_COUNT")) === -10 &&
      (await daily(A.ws, "PLAYER_GOODS2_COUNT_ID_10001")) === 2,
      "(a) thiếu KC: báo lỗi, KHÔNG trừ tiền, KHÔNG thêm lượt, KHÔNG tăng bộ đếm mua: " + errText(buy3));

    // ================= (b) "Đội vô danh" khi tìm cứ điểm =================
    await patch(A, { name: "Sơn Tinh 188", gold: 500000, stone: 200, vip_lv: 0 });
    const heroA = (await heroIds(A.ws))[0];
    const dug = await H.rpc("DugTreasure", [1, String(heroA)], A.ws);
    const mineA = D(dug).treasure || {};
    check(!errOf(dug) && Number(mineA.id) > 0, "(b) A chiếm 1 cứ điểm Làng (DugTreasure): " + errText(dug));
    check(String(mineA.player_name) === "Sơn Tinh 188", "(b) mỏ ghi đúng tên chủ: " + JSON.stringify(mineA.player_name));
    // B cần ≥ 3 lượt cướp cho (b) + (c) ⇒ VIP 5 (lượt/ngày = 2 + VIP, MineralView.js:43).
    await patch(B, { name: "Kẻ Cướp 188", gold: 500000, stone: 200, vip_lv: 5 });

    const seen = [];
    for (let i = 0; i < 30; i += 1) {
      const s = await search(B);
      if (s.err) { check(false, "(b) SearchTreasure lỗi ở lần " + (i + 1) + ": " + errText({ error: s.err })); break; }
      seen.push(s.t);
    }
    const bots = seen.filter(isBot);
    const reals = seen.filter((t) => Number(t.player_id) === A.characterId && Number(t.id) === Number(mineA.id));
    check(seen.length === 30, "(b) B tìm 30 lần đều có kết quả (" + seen.length + ")");
    check(bots.length > 0 && bots.every((t) => String(t.player_name) === BOT_NAME),
      "(b) có cứ điểm 'Đội vô danh' để cướp: " + bots.length + "/30 lần, player_id âm: " +
      JSON.stringify(bots[0] ? { id: bots[0].id, player_id: bots[0].player_id, name: bots[0].player_name } : {}));
    check(reals.length > 0, "(b) vẫn ra cứ điểm THẬT của A (" + reals.length + "/30 lần, mỏ " + mineA.id + ")");
    const ratio = bots.length / Math.max(1, seen.length);
    check(Math.abs(ratio - 2 / 3) <= 0.2,
      "(b) tỉ lệ bóng ≈ mineral.bot_per_mine = 2 trên 1 mỏ thật ⇒ 2/3 (đo được " + ratio.toFixed(2) + " ± 0,2)");
    check(bots.length + reals.length === seen.length,
      "(b) mọi kết quả là bóng hoặc mỏ thật, không lẫn mỏ NPC cũ: " + (seen.length - bots.length - reals.length) + " mục khác");

    const seenA = [];
    for (let i = 0; i < 30; i += 1) {
      const s = await search(A);
      if (s.err) { check(false, "(b) A SearchTreasure lỗi: " + errText({ error: s.err })); break; }
      seenA.push(s.t);
    }
    check(seenA.length === 30 && seenA.every((t) => Number(t.player_id) !== A.characterId && Number(t.id) !== Number(mineA.id)),
      "(b) A tìm 30 lần KHÔNG bao giờ ra mỏ của chính A");
    check(seenA.every((t) => !isBot(t)), "(b) A không thấy bóng 'Đội vô danh' nào — bóng chỉ sinh từ mỏ NGƯỜI KHÁC");

    const before = (await minesOf(A.ws)).find((t) => Number(t.id) === Number(mineA.id)) || {};
    const histAbot = await histOf(A.ws);
    const hitBot = await findAndPlunder(B, isBot);
    check(!hitBot.err, "(b) B cướp được 1 bóng 'Đội vô danh' (" + hitBot.tries + " lần tìm): " +
      (hitBot.err ? JSON.stringify(hitBot.err) : "tg_num=" + hitBot.data.tg_num));
    const after = (await minesOf(A.ws)).find((t) => Number(t.id) === Number(mineA.id)) || {};
    check(Number(after.status) === Number(before.status) && after.plundered_at === undefined,
      "(b) cướp bóng KHÔNG đổi cứ điểm THẬT của A (status " + before.status + " ⇒ " + after.status + ")");
    check((await histOf(A.ws)).length === histAbot.length,
      "(b) cướp bóng không ghi lịch sử cho chủ mỏ thật (" + histAbot.length + " ⇒ " + (await histOf(A.ws)).length + ")");
    // 16/11: màn Lịch sử = NHẬT KÝ BỊ TẬP KÍCH (client đảo is_win, câu "X tập kích Làng của bạn") ⇒ người
    // ĐI CƯỚP không có dòng nào (trước ghi ⇒ cướp thắng bóng lại hiện "Bại · Đội vô danh tập kích Làng của bạn").
    const histB = await histOf(B.ws);
    check(histB.every((h) => String(h.foe_name) !== BOT_NAME),
      "(b) B đi cướp bóng KHÔNG có dòng 'Đội vô danh tập kích Làng của bạn' trong lịch sử của B: " + JSON.stringify(histB[0] || {}).slice(0, 120));

    // ================= (c) người bị cướp thấy TÊN người cướp =================
    // --- A ĐANG online: dòng mới phải hiện ngay (pending_edits áp vào state sống của A) ---
    const before1 = (await minesOf(A.ws)).find((t) => Number(t.id) === Number(mineA.id)) || {};
    const histA0 = await histOf(A.ws);
    const on = await findAndPlunder(B, (t) => Number(t.player_id) === A.characterId && Number(t.id) === Number(mineA.id));
    check(!on.err, "(c) B cướp mỏ THẬT của A khi A ĐANG online (" + on.tries + " lần tìm): " +
      (on.err ? JSON.stringify(on.err) : "ok"));
    const histAon = await histOf(A.ws);
    const after1 = (await minesOf(A.ws)).find((t) => Number(t.id) === Number(mineA.id)) || {};
    check(Number(after1.status) === 2 && Number(after1.plundered_at) !== Number(before1.plundered_at),
      "(c) mỏ thật của A chuyển status 2 + plundered_at mới ngay trên state sống (" +
      before1.status + " ⇒ " + after1.status + ", " + before1.plundered_at + " ⇒ " + after1.plundered_at + ")");
    check(histAon.length === histA0.length + 1 && String(histAon[0].foe_name) === "Kẻ Cướp 188",
      "(c) A đang online thấy NGAY dòng mới có tên kẻ cướp (" + histA0.length + " ⇒ " + histAon.length +
      ", đầu: " + JSON.stringify(histAon[0] && histAon[0].foe_name) + ")");

    // --- A offline: đi qua pending_edits (hàng đợi áp lúc Login) ---
    await goOffline(A);
    const off = await findAndPlunder(B, (t) => Number(t.player_id) === A.characterId && Number(t.id) === Number(mineA.id));
    check(!off.err, "(c) B cướp mỏ thật của A khi A offline (" + off.tries + " lần tìm): " +
      (off.err ? JSON.stringify(off.err) : "ok"));
    const wsA = await relogin(A);
    const histAoff = await histOf(wsA);
    const roff = histAoff[0] || {};
    check(histAoff.length === histAon.length + 1, "(c) A đăng nhập lại: dòng chờ được áp (" + histAon.length +
      " ⇒ " + histAoff.length + " dòng)");
    check(!!roff.foe_name && String(roff.foe_name) === "Kẻ Cướp 188" && Number(roff.foe_lv) >= 1,
      "(c) dòng đó ghi TÊN kẻ cướp: foe_name=" + JSON.stringify(roff.foe_name) + " foe_lv=" + roff.foe_lv +
      " (trước: trống)");
    check(String(roff.atk_name) === "Kẻ Cướp 188" && Number(roff.atk_lv) >= 1,
      "(c) cùng dòng có cả atk_name/atk_lv mà client thật sự đọc: " + JSON.stringify(roff.atk_name));
    check(Number(roff.is_win) === 1 && Number(roff.type) === 1,
      "(c) is_win = 1 = người đi cướp THẮNG, type = 1 = Làng (client đảo is_win nên người bị cướp thấy 'Bại'): " +
      JSON.stringify({ is_win: roff.is_win, type: roff.type }));
    // 16/11: khung chi tiết (ShowPlunderTeam) đọc phía BỊ CƯỚP def_* + đội 2 bên atk_heros/def_heros (chuỗi JSON).
    check(String(roff.def_name) === "Sơn Tinh 188" && Number(roff.def_lv) >= 1,
      "(c) dòng có tên/cấp phía bị cướp (def_name/def_lv): " + JSON.stringify({ def_name: roff.def_name, def_lv: roff.def_lv }));
    const team = (raw) => { try { const t = JSON.parse(raw || "[]"); return Array.isArray(t) ? t : []; } catch (e) { return []; } };
    const atkT = team(roff.atk_heros), defT = team(roff.def_heros);
    check(atkT.length > 0 && atkT.every((h) => Number(h.hero_id) > 0 && Number(h.hp) > 0),
      "(c) đội TẤN CÔNG của kẻ cướp có trong dòng (" + atkT.length + " ninja, có chỉ số)");
    check(defT.length > 0 && defT.every((h) => Number(h.hero_id) > 0 && Number(h.hp) > 0),
      "(c) đội TRẤN GIỮ mỏ của A có trong dòng (" + defT.length + " ninja, có chỉ số)");

    // Hợp đồng với client: tên hiển thị đọc từ atk_*, is_win bị ĐẢO (nên dòng của người bị cướp là 1).
    const vo = fs.readFileSync(path.join(ROOT, "client/src/baseModel/MineralNotesVo.js"), "utf8");
    check(vo.indexOf('data["atk_name"]') > 0 && vo.indexOf('if(data["is_win"] == 1)') > 0,
      "(c) client đọc tên địch từ data[\"atk_name\"] và đảo is_win (MineralNotesVo.js:27-29, 47-50)");

    // ================= (d) dòng lịch sử CŨ thiếu tên =================
    await sql(`update characters set data = jsonb_set(data, '{misc,minerals,history}',
      coalesce(data->'misc'->'minerals'->'history', '[]'::jsonb) || '[{"is_win":1,"type":2,"time_gap":0}]'::jsonb)
      where id=$1`, [A.characterId]);
    const wsA2 = await relogin(A);
    const old = await H.rpc("PlunderHistorys", [], wsA2);
    const histOld = D(old).historys || [];
    // 16/11: dòng không có uid = dòng của người ĐI CƯỚP (J188 cũ) hoặc dòng hỏng ⇒ ẩn khi đọc, không lỗi.
    check(!errOf(old) && histOld.length === histAoff.length,
      "(d) dòng cũ không uid bị ẩn, lệnh không lỗi: " + errText(old) + " (" + histOld.length + " dòng)");
    check(histOld.length > 0 && String(histOld[0].foe_name) === "Kẻ Cướp 188" && histOld.every((h) => !!h.uid),
      "(d) chỉ còn dòng bị tập kích (có uid), dòng mới đủ tên");

    // ================= (e) SearchTreasure báo TÊN BANG của chủ mỏ (MineralPlunderTeam.js:9-33) =================
    await patch(A, { stone: 5000 });
    await goOffline(A);
    await sql("update characters set level=30 where id=$1", [A.characterId]);
    await login(A);
    const cg = await H.rpc("CreateGroup", ["BangT188", 20806], A.ws);
    check(!errOf(cg), "(e) A tạo bang ở Lv30 (làm chủ mỏ có bang): " + errText(cg));
    const seenE = [];
    for (let i = 0; i < 60; i += 1) {
      const r = await H.rpc("SearchTreasure", [], B.ws);
      if (errOf(r)) { check(false, "(e) SearchTreasure lỗi: " + errText(r)); break; }
      seenE.push({ t: D(r).treasure || {}, g: D(r).group_name });
    }
    const realE = seenE.filter((s) => Number(s.t.player_id) === A.characterId);
    const botE = seenE.filter((s) => isBot(s.t));
    const npcE = seenE.filter((s) => isNpc(s.t));
    check(realE.length > 0 && realE.every((s) => s.g === "BangT188"),
      "(e) tìm trúng mỏ thật của A (" + realE.length + " lần) ⇒ group_name = tên bang của A: " +
      JSON.stringify(realE[0] && realE[0].g));
    check(botE.length > 0 && botE.every((s) => s.g === ""),
      "(e) tìm trúng bóng 'Đội vô danh' (" + botE.length + " lần) ⇒ group_name = \"\"");
    check(npcE.every((s) => s.g === ""), "(e) tìm trúng NPC ⇒ group_name = \"\" (" + npcE.length + " lần)");

    await H.finish();
  } catch (e) {
    console.log("FAIL  ngoại lệ: " + (e && e.stack ? e.stack : e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
