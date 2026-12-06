// J492 (06/12 người dùng: "thua không bị trừ chìa"): coboss.loss_free = 1 (mặc định)
//  1) thua bằng lượt MIỄN PHÍ ⇒ hoàn lượt (chìa giữ nguyên), còn lượt trợ giúp ⇒ nhận quà trợ giúp, không điểm
//  2) hết lượt trợ giúp hôm nay ⇒ thua vẫn hoàn lượt, KHÔNG có quà
//  3) thua bằng Chìa sắt TRONG TÚI ⇒ trừ lúc bắt đầu, hoàn 1 chìa qua thư coboss_refund_<trận>_<pid>
// Chạy: PGDATABASE=ninja_test MOCK_PORT=54491 node work/tools/tests/t492_coboss_loss_free.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j492", process.env.T492_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 54491, adminPort: PORTS.adminPort(0, "T492_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail)); if (ok) passes += 1; else fails += 1; };
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const STAMP = Date.now().toString(36).slice(-5);
let ADMIN_ID = 1;

async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key: "coboss." + key, value, reason: "T492 " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + " " + JSON.stringify(r.body));
  await sleep(450);
}
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}
const heroIds = async (p) => Object.keys(D(await rpc(p, "GetHeros")).heros || {}).map(Number).sort((a, b) => a - b);
const keysOf = async (p) => { const r = await rpc(p, "CoBossInfo"); if (errOf(r)) { console.log('   [debug] Info lỗi: ' + JSON.stringify(errOf(r))); return NaN; } return Number(D(r).keys); };
const drop = (p, name) => { p.ws.messages = (p.ws.messages || []).filter((m) => m.func_name !== name); };

async function solo(p, heroes) {
  let r = await rpc(p, "CoBossLeave"); await sleep(200);
  let room = D(await rpc(p, "CoBossCreate", [1, 0])).room;
  if (!room) return { fail: "create" };
  room = D(await rpc(p, "CoBossSelect", heroes.slice(0, 5))).room || room;
  room = D(await rpc(p, "CoBossReady", [1, room.version])).room || room;
  const s = await rpc(p, "CoBossStart", ["k" + STAMP + Math.random().toString(36).slice(2, 6)]);
  if (errOf(s)) return { fail: errOf(s) };
  const bid = D(s).battle.battleId;
  drop(p, "CoBossResult");
  const res = D(await rpc(p, "CoBossResult", [bid]));
  await rpc(p, "CoBossLeave");
  return { res };
}

const fight = async (p, heroes, tag) => {
  await rpc(p, "CoBossLeave"); await sleep(200);
  let room = D(await rpc(p, "CoBossCreate", [1, 0])).room;
  room = D(await rpc(p, "CoBossSelect", heroes.slice(0, 5))).room || room;
  room = D(await rpc(p, "CoBossReady", [1, room.version])).room || room;
  const s = await rpc(p, "CoBossStart", [tag + STAMP]);
  if (errOf(s)) return { fail: errOf(s) };
  const bid = D(s).battle.battleId;
  drop(p, "CoBossResult");
  const res = D(await rpc(p, "CoBossResult", [bid]));
  await rpc(p, "CoBossLeave");
  return { bid, res };
};
const waitPending = async (aid) => { for (let i = 0; i < 80; i += 1) { const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [aid]); if (!rows.length || !rows.some((r) => r.status !== "applied")) break; await sleep(150); } };

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  await setTune("min_members_1", 1);
  await setTune("kaguya_enabled", 0);
  await setTune("per_member_slots", 5);
  await setTune("boss_hp_base", Number(process.env.T492_HP) || 20000000);   // (≤ int32 sau hệ số, J480) boss không thể hạ ⇒ chắc chắn THUA (có sát thương thật)
  const A = await H.playAs(1, "g491a" + STAMP);
  try { A.ws.close(); } catch (e) { /* đóng */ }
  await sleep(1300);
  await pg("UPDATE characters SET level = 60 WHERE id = $1", [A.characterId]);
  const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
  await ADJUST.grantBag({ params: [A.accountId], body: { kind: "hero", ref_id: 10760, delta: 1, reason: "T492 ninja dmg" }, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
  await waitPending(A.accountId);
  await relogin(A);
  const heroes = await heroIds(A);
  heroes.sort((a, b) => (a === 10760 ? -1 : 0) - (b === 10760 ? -1 : 0));
  const me = String(A.characterId);
  const rowOf = (res) => (res.rows || []).find((r) => String(r.pid) === me) || {};

  // 1) lượt miễn phí
  const k0 = await keysOf(A);
  const f1 = await fight(A, heroes, "a");
  check(!f1.fail && f1.res.win === false, "1) trận thua thật", JSON.stringify(f1.fail || { win: f1.res.win, hp: f1.res.bossHpPct }));
  const r1 = rowOf(f1.res);
  check(await keysOf(A) === k0, "1) thua ⇒ hoàn lượt, chìa giữ nguyên", k0 + " → " + (await keysOf(A)));
  check((f1.res.rewards[me] || []).length > 0 && r1.as_help === true, "1) còn lượt trợ giúp ⇒ quà trợ giúp", JSON.stringify({ n: (f1.res.rewards[me] || []).length, reason: r1.reason, help: r1.as_help }));
  // Đội test gây 0 sát thương (như t294) ⇒ trận thật đi nhánh low_share; nhánh "thua CÓ sát thương" kiểm bằng rulesOf (như t318).
  const CB = require(path.join(__dirname, "../../server/coboss"));
  const u1 = CB.rulesOf({ win: false, diff: 1, bossHpPct: 50, rows: [{ pid: 1, dmg: 300, mode: "reward", winBefore: false, helpNo: 0 }, { pid: 2, dmg: 700, mode: "reward", winBefore: false, helpNo: 0 }] });
  check(u1.every((x) => x.reason === "loss_free" && x.as_help === true && x.cells.length > 0 && !x.points && !x.unlock), "1b) thua có sát thương ⇒ reason loss_free, quà trợ giúp, không điểm/không mở", JSON.stringify(u1.map((x) => [x.reason, x.as_help, x.cells.length, x.points])));
  const u2 = CB.rulesOf({ win: false, diff: 1, bossHpPct: 50, rows: [{ pid: 1, dmg: 300, mode: "reward", winBefore: false, helpNo: 99 }] })[0];
  check(u2.reason === "loss_free" && !u2.as_help && u2.cells.length === 0, "1c) thua + hết lượt trợ giúp ⇒ vẫn loss_free (hoàn lượt), không quà", JSON.stringify([u2.reason, u2.as_help, u2.cells.length]));
  check(!Number(r1.points || r1.pts || 0), "1) thua không có điểm BXH", JSON.stringify(r1.points || r1.pts));

  // 2) hết lượt trợ giúp
  await setTune("help_daily", 0);
  const f2 = await fight(A, heroes, "b");
  check(!f2.fail && f2.res.win === false && (f2.res.rewards[me] || []).length === 0, "2) hết lượt trợ giúp ⇒ thua không có quà", JSON.stringify(f2.fail || f2.res.rewards[me]));
  check(await keysOf(A) === k0, "2) vẫn hoàn lượt", k0 + " → " + (await keysOf(A)));
  await setTune("help_daily", 10);

  // 3) chìa túi
  await setTune("daily_reward", 0);
  await ADJUST.grantBag({ params: [A.accountId], body: { kind: "item", ref_id: 10410, delta: 1, reason: "T492 chìa túi" }, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
  await waitPending(A.accountId);
  await relogin(A);
  const bag0 = Number(((await pg("SELECT amount FROM character_items WHERE character_id = $1 AND item_id = 10410", [A.characterId]))[0] || {}).amount || 0);
  const f3 = await fight(A, heroes, "c");
  check(!f3.fail && f3.res.win === false, "3) thua bằng chìa túi", JSON.stringify(f3.fail || f3.res.win));
  await sleep(800);
  const kind = "coboss_refund_" + f3.bid + "_" + A.characterId;
  const mrow = (await pg("SELECT attachments FROM mail WHERE character_id = $1 AND params->>'kind' = $2", [A.characterId, kind]))[0];
  check(!!mrow && JSON.stringify(mrow.attachments).indexOf("10410") >= 0, "3) thua ⇒ thư hoàn 1 Chìa sắt", kind + " " + JSON.stringify(mrow && mrow.attachments));
  const bag1 = Number(((await pg("SELECT amount FROM character_items WHERE character_id = $1 AND item_id = 10410", [A.characterId]))[0] || {}).amount || 0);
  check(bag0 >= 1 && bag1 === bag0 - 1, "3) chìa túi trừ lúc bắt đầu (hoàn bằng thư, không cộng đôi)", bag0 + " → " + bag1);

  await setTune("daily_reward", 3); await setTune("boss_hp_base", 100000);
  await setTune("per_member_slots", 1); await setTune("min_members_1", 2);
  console.log("TỔNG: " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("LỖI TEST: " + e.stack); process.exit(1); });
