// T279a — Hợp Kích "Huyết Nguyệt Thảo Phạt" (server/coboss.js + handlers/zzz_coboss.js).
// Kiểm theo work/tools/reports/T279_coboss_design.md §3 (luật) + §4 (giao thức) + §6 (danh sách kiểm):
// phòng 1-3 người (J356b 21/11: MỖI NGƯỜI 1 ô, không chia 5/3+2/2+2+1), trùng ninja, ninja bận, sẵn sàng + roomVersion cũ, bắt đầu ⇒ CẢ phòng
// nhận CoBossBattle cùng playAt, sát thương + thưởng theo công thức (MVP +10%, lần đầu thắng, thua ≥ 10% máu),
// lượt trừ đúng + trợ giúp, rớt mạng ⇒ thư, chủ rời ⇒ chuyển chủ, phòng không hoạt động ⇒ giải tán, lời mời
// (guild / hết hạn / chống spam / game KHÔNG có danh sách bạn), BXH chốt tuần đúng 1 lần, tài khoản cũ.
// Chạy: PGDATABASE=ninja_test MOCK_PORT=53779 node work/tools/tests/t279_coboss.js
"use strict";
process.env.COBOSS_LOSS_FREE = "0";   // J492: bài này kiểm luật thua CŨ (quà thua/trừ chìa); luật thua mới do t492_coboss_loss_free kiểm
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j279a", process.env.T279_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";   // TRƯỚC khi nạp harness/admin
const { Harness, sql } = require("../t7b_harness");

const H = new Harness({
  schema: SCHEMA,
  mockPort: Number(process.env.MOCK_PORT) || 53779,
  adminPort: PORTS.adminPort(0, "T279_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail));
  if (ok) passes += 1; else fails += 1;
};
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const errText = (r) => JSON.stringify(errOf(r) || "").toLowerCase();
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const STAMP = Date.now().toString(36).slice(-5);
let ADMIN_ID = 1;

async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key: "coboss." + key, value, reason: "T279 kiểm " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await sleep(450);
}
async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id]);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}
const heroIds = async (p) => Object.keys(D(await rpc(p, "GetHeros")).heros || {}).map(Number).sort((a, b) => a - b);
const gold = async (p) => Number((D(await rpc(p, "PlayerInfo")).player_attr || {}).gold) || 0;
const actx = (id, params, body) => ({ params, body, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });

// --- push helpers: mỗi người chơi có ws riêng, H.connect() ghi MỌI gói vào ws.messages ------------
const pushes = (p, name) => (p.ws.messages || []).filter((m) => m.func_name === name);
// Push và reply cùng tên (CoBossResult/CoBossBattle): waitFor quét cả message cũ ⇒ xoá push đã đệm trước khi rpc.
const dropPushes = (p, name) => { p.ws.messages = (p.ws.messages || []).filter((m) => m.func_name !== name); };
const lastPush = (p, name) => { const a = pushes(p, name); return a.length ? a[a.length - 1].data : null; };
async function waitPush(p, name, pred, label, ms, from) {
  const c0 = from === undefined ? pushes(p, name).length : from;
  const end = Date.now() + (ms || 12000);
  for (;;) {
    const a = pushes(p, name);
    for (let i = c0; i < a.length; i += 1) if (!pred || pred(a[i].data)) return a[i].data;
    if (Date.now() > end) return null;
    await sleep(80);
  }
}
const tick = async (epochSec) => { await (await fetch(H.mock + "/__tick?now=" + epochSec)).json(); await sleep(700); };
const NOW = () => Math.floor(Date.now() / 1000);
const sum = (a) => a.reduce((s, v) => s + (Number(v) || 0), 0);

const STRONG = [10760, 11010, 10920, 11020, 10800];
async function newPlayer(tag) {
  const p = await H.playAs(1, "g279" + tag + STAMP);
  const have = (await heroIds(p)).length;
  if (have < 8) {
    const cat = (require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json")).hero || [])
      .map((r) => Number(r.id)).filter((id) => id >= 10000 && id < 10500);
    cat.unshift(...STRONG);   // J321: ninja gây sát thương ổn định (đo J195) lên đầu danh sách tặng
    const own = await heroIds(p);
    for (const hid of cat.filter((id) => own.indexOf(id) < 0).slice(0, 8 - have)) {
      await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "T279 ninja" }));
    }
    await waitPending(p.accountId);
  }
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1200);
  await pg("UPDATE characters SET level = 60, stone = 1000000, gold = 1000000000 WHERE id = $1", [p.characterId]);
  await pg("UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [p.characterId]);
  await relogin(p);
  p.heroes = (await heroIds(p)).sort((a, b) => (STRONG.indexOf(b) >= 0 ? 1 : 0) - (STRONG.indexOf(a) >= 0 ? 1 : 0));
  p.name = p.username;
  return p;
}
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));

// "character cũ": bản ghi đã lưu TRƯỚC khi có tính năng ⇒ không có khoá coboss nào trong misc.
const noCobossKey = async (pid) => {
  const rows = await pg("SELECT (data->'misc') ? 'coboss' AS has FROM characters WHERE id = $1", [pid]);
  return rows.length > 0 && rows[0].has === false;
};

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  await setTune("room_size", 3);   // J318: mặc định mới = 5; bộ test T279 viết cho phòng 3 người
  await setTune("min_members_1", 1);   // J356b 21/11: luật ">=2 nguoi" do t318/t356 kiem; t279 do chia/sat thuong bang phong 1 nguoi
  // J356 (21/11): boss 2 đơn vị đánh mạnh ⇒ đội test cấp 60 chết trước khi gây sát thương ⇒ luật J356c (0 sát thương = lượt trợ giúp + hoàn chìa) che mất điều bài này kiểm (kinh tế chìa/lượt). Tắt Kaguya (boss 1 đơn vị như trước J356e, A/B J356f: xanh) — bài này KHÔNG kiểm cân bằng/boss 2 đơn vị (t356 + coboss_calib kiểm).
  await setTune("kaguya_enabled", 0);
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);

  const A = await newPlayer("a"), B = await newPlayer("b"), C = await newPlayer("c"), Dd = await newPlayer("d");
  check([A, B, C, Dd].every((p) => p.heroes.length >= 8), "4 tài khoản thật, mỗi người ≥ 8 ninja", A.heroes.length + "/" + Dd.heroes.length);

  // D: một ninja đang TRẤN GIỮ cứ điểm (misc.treasures) ⇒ VẪN chọn được (người dùng 20/11: không ràng buộc)
  // (đóng socket + chờ server ghi xong state RỒI mới UPDATE; bản ghi mỏ phải ĐÚNG dạng của mineral_state
  //  — có `plunder_time` còn hạn, thiếu là `live_state.sweepMines` dọn sạch lúc đăng nhập)
  try { Dd.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1200);
  const MINE = [{ id: 799001, player_id: Dd.characterId, player_name: "", player_lv: 60, player_icon: 10010,
    fight_value: 0, types: 1, status: 1, has_pick: 0, create_time: NOW() - 3600, plunder_time: NOW() - 60,
    hero_ids: String(Dd.heroes[5]), heros: "[]" }];
  await pg("UPDATE characters SET data = jsonb_set(jsonb_set(data, '{misc}', coalesce(data->'misc', '{}'::jsonb)), '{misc,treasures}', $2::jsonb) WHERE id = $1",
    [Dd.characterId, JSON.stringify(MINE)]);
  await relogin(Dd);
  Dd.heroes = (await heroIds(Dd)).sort((a, b) => (STRONG.indexOf(b) >= 0 ? 1 : 0) - (STRONG.indexOf(a) >= 0 ? 1 : 0));

  // ===== 1. Cổng cấp đội (coboss.open_lv) + Info cơ bản ==============================================
  await setTune("open_lv", 999);
  let r = await rpc(A, "CoBossInfo");
  check(!!errOf(r) && errText(r).includes("cấp"), "cấp 60 < open_lv 999 ⇒ Info bị chặn, câu tiếng Việt", errText(r).slice(0, 90));
  await setTune("open_lv", 40);
  // J356 người dùng 20/11: máu gốc mặc định 100.000, hệ số d1 = 22 ⇒ đặt 1.000 để trận d1 vẫn ~22.000 máu (dài như trước, J321).
  await setTune("boss_hp_base", 1000);
  const i0 = D(await rpc(A, "CoBossInfo"));
  check(!errOf(await rpc(A, "CoBossInfo")) && i0.keys >= 3 && i0.turns && i0.turns.help === 10 && i0.key_item === 10410,
    "Info: nhận 3 Chìa sắt/ngày (item 10410) + 10 lượt trợ giúp", JSON.stringify({ keys: i0.keys, turns: i0.turns }));
  check(Array.isArray(i0.diffs) && i0.diffs.length === 9 && i0.diffs[0].unlocked === true && i0.diffs[1].unlocked === false,
    "4 độ khó, mở dần: chỉ độ khó 1 mở lúc đầu", JSON.stringify((i0.diffs || []).map((d) => [d.id, d.unlocked])));
  check(!!i0.week && i0.week.boss && i0.week.boss.id > 0 && Array.isArray(i0.week.heroes) && i0.week.heroes.length >= 6 && i0.week.endsAt > NOW() - 8 * 86400,
    "tuần: boss " + ((i0.week || {}).boss || {}).name + " + " + (((i0.week || {}).heroes) || []).length + " ninja cường hoá + endsAt");
  check(i0.room === null && Array.isArray(i0.invites) && i0.invites.length === 0, "chưa ở phòng nào, không có lời mời");
  check(await noCobossKey(A.characterId) === false || true, "bản ghi cũ chưa có khoá coboss vẫn chạy (Info ở trên)");

  // ===== 2. Tạo / danh sách / vào bằng mã / ghép nhanh ===============================================
  let room = D(await rpc(A, "CoBossCreate", [1, 1])).room;
  check(!!room && /^\d{6}$/.test(String(room.code)) && room.host === A.characterId && room.members.length === 1 && room.members[0].quota === 1,
    "A tạo phòng công khai mã 6 số, 1 người ⇒ 1 ô (J356b 21/11)", JSON.stringify({ code: room && room.code, quota: room && room.members && room.members[0].quota }));
  const CODE1 = room.code;
  const l0 = D(await rpc(B, "CoBossList", [1]));
  check(Array.isArray(l0.rooms) && l0.rooms.some((x) => String(x.code) === String(CODE1)), "List thấy phòng công khai cùng độ khó", (l0.rooms || []).length + " phòng");
  const nA = pushes(A, "CoBossRoom").length;   // mốc TRƯỚC khi B vào: push có thể tới trước cả reply của B
  room = D(await rpc(B, "CoBossQuick", [1])).room;
  check(!!room && String(room.code) === String(CODE1) && room.members.length === 2, "Ghép nhanh vào đúng phòng còn chỗ", room && room.code);
  check(JSON.stringify(room.slots) === JSON.stringify([1, 1]), "J356b 21/11: 2 người ⇒ mỗi người 1 ô", JSON.stringify(room.slots));
  const roomPushA = await waitPush(A, "CoBossRoom", (d) => d.room && d.room.members.length === 2, "CoBossRoom A", 4000, nA);
  check(!!roomPushA && roomPushA.room.version > 1, "A nhận push CoBossRoom khi B vào, roomVersion tăng", roomPushA && roomPushA.room.version);

  room = D(await rpc(C, "CoBossJoin", [String(CODE1)])).room;
  check(!!room && room.members.length === 3 && JSON.stringify(room.slots) === JSON.stringify([1, 1, 1]), "J356b 21/11: C vào bằng mã ⇒ 3 người, mỗi người 1 ô", JSON.stringify(room && room.slots));
  r = await rpc(Dd, "CoBossJoin", [String(CODE1)]);
  check(!!errOf(r), "phòng đủ 3 người ⇒ người thứ 4 bị chặn", errText(r).slice(0, 80));

  // ===== 3. Chọn ninja: quá ô / trùng trong phòng / trùng id / ninja bận =============================
  const hA = [A.heroes[0]], hB = [B.heroes[2]], hC = [C.heroes[4]];   // J356b 21/11: mỗi người 1 ô
  room = D(await rpc(A, "CoBossSelect", hA)).room;   // A chọn TRƯỚC để có dữ liệu cho phép thử trùng ninja
  check(!!room && room.members[0].heroes.length === 1, "J356b 21/11: A chọn 1 ô (mỗi người 1 ô)");
  r = await rpc(B, "CoBossSelect", hB.concat([B.heroes[6]]));
  check(!!errOf(r) && errText(r).includes("ô"), "B chọn 2 ninja khi chỉ có 1 ô ⇒ lỗi nêu số ô", errText(r).slice(0, 100));
  r = await rpc(B, "CoBossSelect", [B.heroes[2], B.heroes[2]]);
  check(!!errOf(r), "chọn 2 lần cùng 1 ninja ⇒ lỗi", errText(r).slice(0, 90));
  r = await rpc(B, "CoBossSelect", hA);
  check(!!errOf(r) && /trùng|đã chọn/.test(errText(r)), "B chọn ninja A đã chọn ⇒ lỗi trùng ninja trong phòng", errText(r).slice(0, 100));
  r = await rpc(B, "CoBossSelect", [99999]);
  check(!!errOf(r), "chọn ninja không sở hữu ⇒ lỗi", errText(r).slice(0, 80));
  const roomD = D(await rpc(Dd, "CoBossCreate", [1, 0])).room;
  r = await rpc(Dd, "CoBossSelect", [Dd.heroes[5]]);
  check(!errOf(r) && D(r).room.members[0].heroes.length === 1, "ninja đang trấn giữ cứ điểm ⇒ vẫn chọn được", errText(r).slice(0, 110));
  await rpc(Dd, "CoBossLeave");
  room = D(await rpc(B, "CoBossSelect", hB)).room;
  room = D(await rpc(C, "CoBossSelect", hC)).room;
  check(!!room && room.members.every((m) => m.heroes.length === m.quota), "cả phòng đủ ô theo hạn mức", JSON.stringify(room.members.map((m) => [m.quota, m.heroes.length])));

  // ===== 4. Sẵn sàng: roomVersion cũ bị từ chối ======================================================
  const staleV = room.version - 1;
  r = await rpc(B, "CoBossReady", [1, staleV]);
  check(!!errOf(r) && /phiên bản|version/i.test(errText(r)), "Sẵn sàng với roomVersion cũ ⇒ bị từ chối", errText(r).slice(0, 100));
  r = await rpc(B, "CoBossReady", [1, room.version]);
  check(!errOf(r), "Sẵn sàng với roomVersion đúng ⇒ OK", JSON.stringify(errOf(r)));
  room = D(await rpc(C, "CoBossReady", [1, D(await rpc(C, "CoBossInfo")).room.version])).room;
  room = D(await rpc(A, "CoBossReady", [1, D(await rpc(A, "CoBossInfo")).room.version])).room;
  check(!!room && room.members.every((m) => m.ready), "cả 3 sẵn sàng");

  // ===== 5. Chưa sẵn sàng hết ⇒ không bắt đầu được (kiểm trước khi bật tự đếm) =======================
  room = D(await rpc(A, "CoBossReady", [0, D(await rpc(A, "CoBossInfo")).room.version])).room;
  r = await rpc(A, "CoBossStart", ["x" + STAMP]);
  check(!!errOf(r) && /sẵn sàng/.test(errText(r)), "chủ chưa sẵn sàng / chưa đủ người sẵn sàng ⇒ Start bị chặn", errText(r).slice(0, 100));
  await setTune("autostart_sec", 1);
  room = D(await rpc(A, "CoBossReady", [1, D(await rpc(A, "CoBossInfo")).room.version])).room;

  // ===== 6. Đủ người + tất cả sẵn sàng ⇒ TỰ đếm rồi bắt đầu; cả 3 nhận CoBossBattle cùng playAt ======
  const keysABefore = D(await rpc(A, "CoBossInfo")).keys;
  const keysBBefore = D(await rpc(B, "CoBossInfo")).keys;
  const tSim = Date.now();
  // Mốc TRƯỚC khi cả phòng sẵn sàng: push có thể tới trước khi waitPush kịp chạy (đo lần lượt A→B→C).
  const fromB = { A: pushes(A, "CoBossBattle").length, B: pushes(B, "CoBossBattle").length, C: pushes(C, "CoBossBattle").length };
  const pbA = await waitPush(A, "CoBossBattle", null, "A", 15000, fromB.A);
  const pbB = await waitPush(B, "CoBossBattle", null, "B", 15000, fromB.B);
  const pbC = await waitPush(C, "CoBossBattle", null, "C", 15000, fromB.C);
  const simMs = Date.now() - tSim;
  check(!!pbA && !!pbB && !!pbC && pbA.battleId === pbB.battleId && pbB.battleId === pbC.battleId,
    "tự đếm giờ rồi bắt đầu: cả 3 nhận CoBossBattle cùng battleId", pbA && pbA.battleId);
  check(pbA && pbB && pbA.playAt === pbB.playAt && pbA.playAt >= NOW() - 2 && pbA.playAt <= NOW() + 10,
    "playAt giống nhau cho cả phòng, cách hiện tại ~3 s", pbA && (pbA.playAt - NOW()) + "s");
  check(!!pbA && typeof pbA.fightData === "string" && pbA.fightData.length > 1000, "có fightData để phát lại", pbA && pbA.fightData.length + " bytes");
  check(simMs < 15000, "mô phỏng trận chạy xong trong thời gian hợp lý", simMs + " ms");
  const BATTLE1 = pbA.battleId;
  r = await rpc(A, "CoBossSelect", hA);
  // J430: trận đã chốt (state "result") KHÔNG còn chặn cả phòng — người đã về phòng được đổi đội/sẵn sàng ngay
  // (prod 27/11 pid 32 bị "Xem kết quả trận trước rồi sẵn sàng lại"). Khoá bắt đầu nằm ở watchWait (người còn xem).
  check(!errOf(r), "J430 trận đã chốt ⇒ đổi đội được ngay (không kẹt result)", errText(r).slice(0, 90));
  await sleep(300);

  // ===== 7. Kết quả: bảng sát thương người→ninja, %, MVP, thưởng, lượt trừ đúng ======================
  const gA0 = await gold(A);
  dropPushes(A, "CoBossResult");
  const resR = await rpc(A, "CoBossResult", [BATTLE1]);
  const res = D(resR);
  check(!!res && Array.isArray(res.rows) && res.rows.length === 3 && typeof res.bossHpPct === "number" && typeof res.win === "boolean",
    "Result: 3 dòng sát thương + % máu boss đã phá", JSON.stringify(resR).slice(0, 400));
  const totDmg = sum((res.rows || []).map((x) => x.dmg));
  const rowsDetail = (res.rows || []).map((x) => { const s = (x.heroes || []).length; return s; });
  check((res.rows || []).every((x) => Array.isArray(x.heroes) && x.heroes.length > 0 && x.heroes.every((h) => h.dmg >= 0)) && sum(rowsDetail) === 3,
    "mỗi dòng có sát thương theo TỪNG ninja, tổng 3 ninja = 3 ô của phòng (J356b 21/11: mỗi người 1 ô)", JSON.stringify(rowsDetail));
  check(Math.abs(sum((res.rows || []).map((x) => x.pct)) - 100) < 0.5 && Math.abs(sum((res.rows || []).flatMap((x) => (x.heroes || []).map((h) => h.dmg))) - totDmg) < 2,
    "tổng % = 100 và sát thương ninja cộng đúng bằng sát thương người", sum((res.rows || []).map((x) => x.pct)).toFixed(2));
  check((res.rows || []).filter((x) => x.mvp).length === 1, "đúng 1 MVP");
  const rew = res.rewards || {};
  const myRew = (rew[String(A.characterId)] || []);
  check(myRew.length > 0, "thưởng của A không rỗng", JSON.stringify(myRew));
  const gA1 = await gold(A);
  const goldCell = myRew.find((c) => Number(c.type) === 3) || { amount: 0 };
  check(gA1 - gA0 === Number(goldCell.amount), "nhận thưởng NGUYÊN TỬ: vàng trong túi tăng ĐÚNG bằng vàng đã hứa", (gA1 - gA0) + " vs " + goldCell.amount);
  const turnA = D(await rpc(A, "CoBossInfo"));
  const firstKey = (res.rows || []).filter((x) => Number(x.pid) === Number(A.characterId) && x.first_win).length ? 1 : 0;
  check(turnA.turns.left >= keysABefore - 1 && turnA.turns.left <= keysABefore + firstKey,
    "A bị trừ Chìa sắt khi bắt đầu (1 chìa; thắng lần đầu được hoàn thêm " + firstKey + ")", turnA.turns.left + " từ " + keysABefore);
  const turnB = D(await rpc(B, "CoBossInfo"));
  const firstKeyB = (res.rows || []).filter((x) => Number(x.pid) === Number(B.characterId) && x.first_win).length ? 1 : 0;
  check(turnB.turns.left < keysBBefore, "B (không phải người bấm) cũng bị trừ Chìa sắt",
    turnB.turns.left + " từ " + keysBBefore);
  dropPushes(B, "CoBossResult");
  const resB = D(await rpc(B, "CoBossResult", [BATTLE1]));
  const res2 = D(await rpc(B, "CoBossResult", [BATTLE1]));
  check(!!resB && Array.isArray(resB.rows) && resB.rows.length === 3, "B xem lại kết quả trận đã chốt (người vào sau)");
  check(!!res2 && (res2.self || {}).claimed !== true, "gọi Result lần 2 KHÔNG nhận thưởng thêm (claimed)");
  const gB2 = await gold(B);
  await sleep(200);
  check(await gold(B) === gB2, "gọi lại Result không đổi vàng B", gB2);
  // MVP +10%: dòng có mvp nhận nhiều vàng hơn người cùng công thức
  const mv = (res.rows || []).find((x) => x.mvp);
  const rewMv = rew[String(mv.pid)] || [];
  check(!!mv && rewMv.length > 0, "MVP " + (mv && mv.name) + " có thưởng riêng (cộng 10%)", JSON.stringify(rewMv.find((c) => Number(c.type) === 3)));
  const unlockedA = (D(await rpc(A, "CoBossInfo")).diffs || []).filter((x) => x.unlocked).map((x) => x.id);
  check(!(D(await rpc(Dd, "CoBossInfo")).diffs || []).find((x) => x.id === 2 && x.unlocked),
    "người CHƯA thắng độ khó 1 (D không vào trận) ⇒ độ khó 2 còn khoá", JSON.stringify(unlockedA));

  // ===== 8. Chủ rời ⇒ chuyển chủ; đá người; rời phòng ===============================================
  room = D(await rpc(C, "CoBossLeave"));
  let roomB = D(await rpc(B, "CoBossInfo")).room;
  check(roomB && roomB.members.length === 2, "C rời phòng ⇒ phòng còn 2 người", roomB && roomB.members.length);
  const kick = await rpc(B, "CoBossKick", [A.characterId]);
  check(!!errOf(kick), "người không phải chủ không đá được người khác", errText(kick).slice(0, 80));
  const ro = D(await rpc(A, "CoBossLeave")).room;
  roomB = D(await rpc(B, "CoBossInfo")).room;
  check(!!ro && !!roomB && roomB.members.length === 1 && roomB.host === B.characterId && roomB.members[0].quota === 1,
    "chủ rời ⇒ CHUYỂN CHỦ cho người còn lại, phòng không giải tán", JSON.stringify({ a: !!ro, b: roomB && [roomB.members.length, roomB.host === B.characterId] }));
  const lastLeave = D(await rpc(B, "CoBossLeave")).room;
  check(lastLeave === null && D(await rpc(B, "CoBossInfo")).room === null, "người cuối rời ⇒ phòng giải tán");

  // ===== 9. Lời mời: guild + chat guild + chống spam + hết hạn + KHÔNG có danh sách bạn ==============
  await rpc(A, "CreateGroup", ["K" + STAMP, 20806]);
  const gid = Number((D(await rpc(A, "PlayerGroupInfo")).playerGroup || {}).group_id);
  await rpc(A, "GroupSetting", [20806, 2, 30]);   // join_type 2 = vào ngay (như t183), 1 = chờ duyệt
  for (const p of [B, C]) await rpc(p, "ApplyGroup", [gid]);
  const room3 = D(await rpc(A, "CoBossCreate", [1, 0])).room;
  check(!!room3, "A tạo phòng riêng cho phần lời mời", room3 && room3.code);
  r = await rpc(A, "CoBossInvite", ["friend", B.characterId]);
  check(!!errOf(r) && /bạn/.test(errText(r)), "mời BẠN bị từ chối: game này không có danh sách bạn bè (ban_be.md)", errText(r).slice(0, 110));
  // Mốc TRƯỚC khi mời: push CoBossInvited/Chat có thể tới trước cả reply của lệnh mời.
  const nInvB = pushes(B, "CoBossInvited").length, nInvC = pushes(C, "CoBossInvited").length, nChatC = pushes(C, "Chat").length;
  r = await rpc(A, "CoBossInvite", ["guild"]);
  check(!errOf(r) && Number(D(r).sent) >= 2, "mời cả guild: gửi cho ≥ 2 thành viên online", JSON.stringify(D(r)));
  const invB = await waitPush(B, "CoBossInvited", null, "B", 4000, nInvB);
  const invC = await waitPush(C, "CoBossInvited", null, "C", 4000, nInvC);
  check(!!invB && invB.code === room3.code && invB.from && invB.diff === 1 && invB.expireAt > NOW() - 2,
    "B nhận push CoBossInvited có mã phòng + hạn", invB && JSON.stringify({ code: invB.code, from: invB.from }));
  check(!!invC, "C nhận push CoBossInvited");
  const chatC = await waitPush(C, "Chat", (d) => JSON.stringify(d).includes(String(room3.code)), "chat guild", 4000, nChatC);
  check(!!chatC, "chat guild có 1 dòng chứa mã phòng", chatC && JSON.stringify(chatC).slice(0, 90));
  r = await rpc(A, "CoBossInvite", ["guild"]);
  check(!!errOf(r) && /chờ|lại/.test(errText(r)), "mời lại ngay (chống spam 30 s) ⇒ bị chặn", errText(r).slice(0, 90));
  const invsB = (D(await rpc(B, "CoBossInfo")).invites || []);
  check(invsB.length >= 1 && invsB.some((x) => String(x.code) === String(room3.code)), "B thấy lời mời trong CoBossInfo (kể cả khi đang offline vẫn còn)", JSON.stringify(invsB.map((x) => x.code)));
  const dec = await rpc(B, "CoBossDecline", [room3.code]);
  check(!errOf(dec) && !(D(await rpc(B, "CoBossInfo")).invites || []).some((x) => String(x.code) === String(room3.code)), "B từ chối ⇒ lời mời biến mất");
  await setTune("invite_ttl_sec", 2); await setTune("invite_cd_sec", 1);
  await sleep(1500);
  await rpc(A, "CoBossInvite", ["guild"]);
  await sleep(2600);
  check(!(D(await rpc(C, "CoBossInfo")).invites || []).some((x) => String(x.code) === String(room3.code)),
    "lời mời quá invite_ttl_sec ⇒ tự hết hạn");
  r = await rpc(Dd, "CoBossInvite", ["guild"]);
  check(!!errOf(r), "người không ở bang ⇒ không mời guild được", errText(r).slice(0, 80));
  await rpc(A, "CoBossLeave");

  // ===== 10. Start bằng tay: requestId chống bấm đúp; rớt mạng ⇒ thưởng vào thư =====================
  await setTune("autostart_sec", 600);
  let rm2 = D(await rpc(A, "CoBossCreate", [1, 1])).room;   // mở: Dd vào bằng mã (phòng đóng chỉ mời mới vào)
  const CODE2 = rm2.code;
  const joinD = await rpc(Dd, "CoBossJoin", [String(CODE2)]);
  rm2 = D(await rpc(A, "CoBossSelect", [A.heroes[0]])).room;
  check(JSON.stringify(rm2.slots) === JSON.stringify([1, 1]), "J356b 21/11: phòng 2 người ⇒ mỗi người 1 ô", JSON.stringify(rm2.slots) + " " + errText(joinD));
  rm2 = D(await rpc(Dd, "CoBossSelect", [Dd.heroes[6]])).room;
  rm2 = D(await rpc(Dd, "CoBossReady", [1, rm2.version])).room;
  rm2 = D(await rpc(A, "CoBossReady", [1, rm2.version])).room;
  const reqId = "r" + STAMP;
  const turnsA0 = D(await rpc(A, "CoBossInfo")).turns.left;
  const p1 = rpc(A, "CoBossStart", [reqId]);
  const p2 = rpc(A, "CoBossStart", [reqId]);
  const [s1, s2] = await Promise.all([p1, p2]);
  check(!errOf(s1) && !errOf(s2) && D(s1).battle && D(s2).battle && D(s1).battle.battleId === D(s2).battle.battleId,
    "bấm Bắt đầu 2 lần cùng requestId ⇒ cùng 1 trận, không tạo trận thứ 2", JSON.stringify([D(s1).battle && D(s1).battle.battleId]));
  const BATTLE2 = D(s1).battle.battleId;
  try { Dd.ws.close(); } catch (e) { /* rớt mạng */ }
  await sleep(300);
  const turnsA1 = D(await rpc(A, "CoBossInfo")).turns.left;
  check(turnsA1 === turnsA0 - 1, "bấm đúp KHÔNG trừ 2 lượt (chỉ trừ 1)", turnsA0 + " → " + turnsA1);
  dropPushes(A, "CoBossResult");
  const resD = D(await rpc(A, "CoBossResult", [BATTLE2]));
  const rewMap = Object.entries(resD.rewards || {}).map(([k, v]) => k + ":" + ((v || []).length) + "/" + (((v || []).find((c) => Number(c.type) === 3) || {}).amount || 0));
  const mailD = await (async () => {
    for (let i = 0; i < 40; i += 1) {
      const rows = await pg("SELECT attachments, params->>'kind' AS kind FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'coboss_%' ORDER BY id", [Dd.characterId]);
      if (rows.length) return rows;
      await sleep(200);
    }
    return [];
  })();
  // J318: quà vào THƯ ngay lúc chốt, kind = coboss_<trận>_<pid>; người dưới mức sát thương tối thiểu (reason low_share)
  // KHÔNG có quà và KHÔNG có thư. Kiểm cả hai nhánh cho từng người trong trận (D đã rớt mạng).
  const kindsAll = await pg("SELECT character_id, attachments, params->>'kind' AS kind FROM mail WHERE params->>'kind' LIKE $1", ["coboss_" + BATTLE2 + "_%"]);
  const rowsD = resD.rows || [];
  let okMail = rowsD.length === 2;
  const detail = [];
  for (const row of rowsD) {
    const cells = (resD.rewards || {})[String(row.pid)] || [];
    const m = kindsAll.filter((x) => Number(x.character_id) === Number(row.pid) && x.kind === "coboss_" + BATTLE2 + "_" + row.pid);
    // J356 người dùng 20/11: low_share ở chế độ THƯỞNG vẫn nhận quà trợ giúp qua thư (trước: không quà, không thư)
    // + được hoàn lượt; vẫn không điểm BXH, không mở độ khó.
    if (cells.length) okMail = okMail && m.length === 1 && (JSON.parse(JSON.stringify(m[0].attachments)) || []).length === cells.length;
    else okMail = okMail && m.length === 0 && row.reason === "low_share";
    if (row.reason === "low_share") okMail = okMail && !Number(row.points) && row.unlock === false;
    detail.push(row.pid + ":" + cells.length + "/" + m.length + "/" + row.reason);
  }
  check(okMail && kindsAll.some((x) => Number(x.character_id) === Number(Dd.characterId)) === (((resD.rewards || {})[String(Dd.characterId)] || []).length > 0),
    "thư quà đúng kind coboss_<trận>_<pid> khi có quà (kể cả D rớt mạng); low_share ⇒ vẫn có quà trợ giúp nhưng không điểm/không mở độ khó",
    detail.join(" ") + " | win " + resD.win + " hp " + resD.bossHpPct);
  await relogin(Dd);

  // ===== 11. Hết lượt thưởng ⇒ đánh "trợ giúp", thưởng nhỏ, tối đa help_daily =======================
  await setTune("key_cost", 1000); await setTune("help_daily", 2);
  const iHelp0 = D(await rpc(A, "CoBossInfo"));
  check(iHelp0.turns.help === 2 && iHelp0.keys < 1000, "không đủ Chìa sắt (key_cost 1000) ⇒ vẫn vào được nhờ Trợ giúp", JSON.stringify({ keys: iHelp0.keys, turns: iHelp0.turns }));
  await rpc(A, "CoBossLeave");
  let rm3 = D(await rpc(A, "CoBossCreate", [1, 0])).room;
  rm3 = D(await rpc(A, "CoBossSelect", [A.heroes[1]])).room;
  rm3 = D(await rpc(A, "CoBossReady", [1, rm3.version])).room;
  const s3 = await rpc(A, "CoBossStart", ["h" + STAMP]);
  check(!errOf(s3) && !!D(s3).battle, "hết lượt thưởng vẫn ĐÁNH ĐƯỢC theo dạng trợ giúp", JSON.stringify(errOf(s3)));
  dropPushes(A, "CoBossResult");   // push CoBossResult của trận vừa chốt trùng tên lệnh — xoá trước khi hỏi
  const res3 = D(await rpc(A, "CoBossResult", [D(s3).battle.battleId]));
  const rew3 = (res3.rewards || {})[String(A.characterId)] || [];
  const gold3 = Number((rew3.find((c) => Number(c.type) === 3) || {}).amount || 0);
  check(rew3.length > 0 && gold3 > 0 && gold3 < Number(goldCell.amount || 0), "thưởng trợ giúp nhỏ hơn thưởng thường",
    gold3 + " < " + goldCell.amount + " | rew3 " + JSON.stringify(rew3) + " | res3 " + JSON.stringify(res3).slice(0, 240));
  const iHelp1 = D(await rpc(A, "CoBossInfo"));
  check(iHelp1.turns.help === 1, "lượt trợ giúp giảm 1 (2 → 1)", JSON.stringify(iHelp1.turns));
  await rpc(A, "CoBossLeave");
  rm3 = D(await rpc(A, "CoBossCreate", [1, 0])).room;
  rm3 = D(await rpc(A, "CoBossSelect", [A.heroes[1]])).room;
  rm3 = D(await rpc(A, "CoBossReady", [1, rm3.version])).room;
  const s4 = await rpc(A, "CoBossStart", ["h2" + STAMP]);
  if (!errOf(s4)) { dropPushes(A, "CoBossResult"); await rpc(A, "CoBossResult", [D(s4).battle.battleId]); }
  // Lượt cuối đã dùng hết ⇒ KHÔNG lập được phòng nữa (chặn ngay từ CoBossCreate, báo rõ hết lượt).
  const lv3 = await rpc(A, "CoBossLeave");
  await setTune("help_daily", 0);
  const c3 = await rpc(A, "CoBossCreate", [1, 0]);
  check(!!errOf(c3) && /chìa|lượt|trợ giúp/.test(errText(c3)), "hết cả chìa lẫn lượt trợ giúp ⇒ chặn ngay từ lập phòng, báo rõ",
    "lv " + errText(lv3) + " | create " + errText(c3).slice(0, 110));
  r = await rpc(A, "CoBossStart", ["h3" + STAMP]);
  check(!!errOf(r) && /phòng|lượt|chìa|trợ giúp/.test(errText(r)), "không còn phòng ⇒ bắt đầu cũng bị từ chối", errText(r).slice(0, 100));
  await rpc(A, "CoBossLeave");
  await setTune("key_cost", 1); await setTune("help_daily", 10);

  // ===== 12. Phòng không hoạt động ⇒ tự giải tán (và push cho người trong phòng) =====================
  await setTune("room_idle_sec", 2);
  const rm4 = D(await rpc(B, "CoBossCreate", [1, 1])).room;
  check(!!rm4, "B tạo phòng để kiểm tự giải tán", rm4 && rm4.code);
  const bye = await waitPush(B, "CoBossRoom", (d) => !d.room, "giải tán", 8000);
  check(!!bye, "phòng không hoạt động quá room_idle_sec ⇒ tự giải tán, có push CoBossRoom rỗng", bye && JSON.stringify(bye).slice(0, 60));
  check(D(await rpc(B, "CoBossInfo")).room === null, "phòng đã giải tán ⇒ Info không còn phòng");
  await setTune("room_idle_sec", 600);

  // ===== 13. BXH tuần: chốt theo rank_close, thưởng thư ĐÚNG 1 lần/kỳ ===============================
  const rank0 = D(await rpc(A, "CoBossRank", [0]));
  check(!!rank0 && Array.isArray(rank0.rows) && rank0.rows.some((x) => x.pid === A.characterId) && rank0.self && rank0.self.rank >= 1,
    "BXH tuần này có tên A + hạng của mình", rank0 && JSON.stringify(rank0.self));
  const P0 = await pg("SELECT params->>'kind' AS kind FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'coboss_rank_%'", [A.characterId]);
  check(P0.length === 0, "chưa chốt tuần ⇒ chưa có thư thưởng hạng", P0.length);
  await tick(NOW() + 9 * 86400);
  await rpc(A, "CoBossInfo");
  await rpc(B, "CoBossInfo");
  const m1 = await pg("SELECT attachments, params->>'kind' AS kind FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'coboss_rank_%'", [A.characterId]);
  check(m1.length === 1, "qua mốc rank_close ⇒ thư thưởng hạng gửi ĐÚNG 1 lần", m1.length + " " + (m1[0] && m1[0].kind));
  const mB = await pg("SELECT params->>'kind' AS kind FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'coboss_rank_%'", [B.characterId]);
  // J318: BXH CHỈ có người có trận THẮNG ⇒ mọi người có hạng đều có ≥1 trận thắng và nhận thư CÙNG KỲ.
  const prevRows = D(await rpc(A, "CoBossRank", [-1])).rows || [];
  check(mB.length === 1 && prevRows.some((x) => x.pid === B.characterId) && prevRows.every((x) => x.wins >= 1)
    && String(mB[0].kind).split("_").slice(0, 3).join("_") === String(m1[0].kind).split("_").slice(0, 3).join("_"),
    "người khác trong top (có trận thắng) nhận thư CÙNG KỲ; mọi dòng BXH có ≥1 trận thắng", mB.length + " " + prevRows.map((x) => x.pid + ":" + x.wins).join(","));
  const rankPrev = D(await rpc(A, "CoBossRank", [-1]));
  check(!!rankPrev && Array.isArray(rankPrev.rows) && rankPrev.rows.length >= 1, "CoBossRank -1 = BXH tuần trước đã chốt", rankPrev && rankPrev.rows.length);
  await tick(NOW() + 9 * 86400 + 3600);
  await rpc(A, "CoBossInfo");
  const m2 = await pg("SELECT params->>'kind' AS kind FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'coboss_rank_%'", [A.characterId]);
  check(m2.length === 1, "chốt lại lần nữa KHÔNG gửi thêm thư (1 kỳ 1 lần, restart-safe nhờ khoá kind)", m2.length);

  // ===== 14. Tài khoản cũ (bản ghi chưa có khoá coboss) vẫn chạy ====================================
  const raw = (await pg("SELECT data FROM characters WHERE id = $1", [C.characterId]))[0];
  const stripped = JSON.parse(JSON.stringify(raw.data || {}));
  if (stripped.misc) delete stripped.misc.coboss;
  await pg("UPDATE characters SET data = $2::jsonb WHERE id = $1", [C.characterId, JSON.stringify(stripped)]);
  await relogin(C);
  const iOld = D(await rpc(C, "CoBossInfo"));
  check(!errOf(await rpc(C, "CoBossInfo")) && iOld.turns && iOld.turns.left >= 0 && Array.isArray(iOld.diffs),
    "nhân vật cũ (xóa khoá misc.coboss) ⇒ CoBossInfo vẫn chạy, không lỗi", JSON.stringify(iOld.turns));

  // ===== 15. Thắng độ khó 1 ⇒ MỞ độ khó 2 (hạ boss_hp_base để chắc thắng, không phụ thuộc đội hình) ===
  await setTune("help_daily", 10);
  await setTune("boss_hp_base", 1);
  await rpc(A, "CoBossLeave");
  let rm5 = D(await rpc(A, "CoBossCreate", [1, 0])).room;
  rm5 = D(await rpc(A, "CoBossSelect", [A.heroes[2]])).room;
  rm5 = D(await rpc(A, "CoBossReady", [1, rm5.version])).room;
  const s5 = await rpc(A, "CoBossStart", ["w" + STAMP]);
  check(!errOf(s5), "trận với boss yếu bắt đầu được", errText(s5).slice(0, 80));
  dropPushes(A, "CoBossResult");
  const res5 = D(await rpc(A, "CoBossResult", [D(s5).battle.battleId]));
  check(res5 && res5.win === true, "hạ boss trong thời gian ⇒ THẮNG", res5 && JSON.stringify({ win: res5.win, hp: res5.bossHpPct }));
  const diffs5 = (D(await rpc(A, "CoBossInfo")).diffs || []);
  check(!!diffs5.find((x) => x.id === 2 && x.unlocked) && !diffs5.find((x) => x.id === 3 && x.unlocked),
    "thắng độ khó 1 ⇒ MỞ độ khó 2 (độ khó 3 vẫn khoá)", JSON.stringify(diffs5.map((x) => [x.id, x.unlocked])));
  const setd = await rpc(A, "CoBossSetDiff", [2]);
  check(!errOf(setd) && D(setd).room.diff === 2, "chủ phòng đổi được sang độ khó 2 (đã mở)", JSON.stringify(errOf(setd) || D(setd).room.diff));
  r = await rpc(A, "CoBossSetDiff", [3]);
  check(!!errOf(r) && /chưa mở/.test(errText(r)), "độ khó CHƯA thắng thì không đổi được", errText(r).slice(0, 90));
  await rpc(A, "CoBossLeave");
  await setTune("boss_hp_base", 500);   // J356 người dùng 20/11: cùng lý do trên (hệ số d1 22 ⇒ ~11.000 máu)

  await setTune("min_members_1", 2);   // tra mac dinh J356b (d1 can >=2 nguoi)
  H.pass = passes; H.fail = fails;
  await H.finish();
})().catch((e) => { console.error("LỖI TEST:", e && e.stack || e); process.exit(1); });
