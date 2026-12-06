// J279d — Kinh tế "Chìa sắt" (item 10410) cho Huyết Nguyệt:
//  1) 3 chìa miễn phí/ngày, cấp ĐÚNG 1 lần (mở Info nhiều lần không cộng thêm)
//  2) bắt đầu trận NHẬN THƯỞNG trừ đúng 1 chìa (mỗi thành viên), trợ giúp KHÔNG trừ
//  3) hết/không đủ chìa ⇒ tự chuyển chế độ TRỢ GIÚP (thưởng nhỏ), vẫn vào được
//  4) cứ 3 lượt trợ giúp ⇒ +1 chìa (nằm trong quà, nhận qua CoBossResult)
//  5) thắng lần đầu mỗi độ khó ⇒ +1 chìa
//  6) RuleVars có cb_key_cost / cb_key_help_every / cb_key_first_clear
// Chạy: PGDATABASE=ninja_test MOCK_PORT=54020 node work/tools/tests/t294_coboss_keys.js
"use strict";
process.env.COBOSS_LOSS_FREE = "0";   // J492: bài này kiểm luật thua CŨ (quà thua/trừ chìa); luật thua mới do t492_coboss_loss_free kiểm
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j294", process.env.T294_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 54020, adminPort: PORTS.adminPort(0, "T294_ADMIN_PORT") });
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
  const r = await H.api.post("/api/tunables", { key: "coboss." + key, value, reason: "T294 " + key });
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

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  await setTune("min_members_1", 1);   // J356b 21/11: t294 do chia/sat thuong bang phong 1 nguoi; luat ">=2 nguoi" do t318/t356 kiem
  // J356 (21/11): boss 2 đơn vị đánh mạnh ⇒ đội test cấp 60 chết trước khi gây sát thương ⇒ luật J356c (0 sát thương = lượt trợ giúp + hoàn chìa) che mất điều bài này kiểm (kinh tế chìa/lượt). Tắt Kaguya (boss 1 đơn vị như trước J356e, A/B J356f: xanh) — bài này KHÔNG kiểm cân bằng/boss 2 đơn vị (t356 + coboss_calib kiểm).
  await setTune("kaguya_enabled", 0);
  await setTune("per_member_slots", 5);   // J356b 21/11: bai cu do chia/sat thuong voi 5 ninja/nguoi (luat 1 o/nguoi do t356/t295/t279 kiem)
  const A = await H.playAs(1, "g294a" + STAMP);
  const heroes = await heroIds(A);
  try { A.ws.close(); } catch (e) { /* đóng */ }
  await sleep(1300);
  await pg("UPDATE characters SET level = 60 WHERE id = $1", [A.characterId]);
  // Ninja khởi đầu 10070 là ninja hỗ trợ (gây 0 sát thương ⇒ đúng luật J318 không thưởng): tặng thêm 10010 để có sát thương thật.
  const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
  await ADJUST.grantBag({ params: [A.accountId], body: { kind: "hero", ref_id: 10010, delta: 1, reason: "T294 ninja" }, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
  for (let i = 0; i < 80; i += 1) { const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [A.accountId]); if (!rows.length || !rows.some((r) => r.status !== "applied")) break; await sleep(150); }
  // J321: 10010 đôi khi gây 0 sát thương ⇒ tặng thêm 10760 (vật lý, đo J195 ra sát thương ổn định) và xếp ĐẦU đội.
  await ADJUST.grantBag({ params: [A.accountId], body: { kind: "hero", ref_id: 10760, delta: 1, reason: "T294 ninja dmg" }, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
  for (let i = 0; i < 80; i += 1) { const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [A.accountId]); if (!rows.length || !rows.some((r) => r.status !== "applied")) break; await sleep(150); }
  await relogin(A);
  heroes.splice(0, heroes.length, ...(await heroIds(A)));
  heroes.sort((a, b) => (a === 10760 ? -1 : 0) - (b === 10760 ? -1 : 0));
  check(heroes.length >= 1, "tài khoản thật có ninja", heroes.length);

  // 1) chìa ngày: 3, cấp 1 lần
  const k1 = await keysOf(A), k2 = await keysOf(A);
  check(k1 === 3 && k2 === 3, "3 Chìa sắt miễn phí/ngày, mở Info nhiều lần không cộng thêm", k1 + " → " + k2);
  const info0 = D(await rpc(A, "CoBossInfo"));
  check(info0.key_item === 10410 && info0.key_daily === 3 && info0.key_cost === 1, "Info trả key_item 10410 · 3/ngày · giá 1", JSON.stringify({ i: info0.key_item, d: info0.key_daily, c: info0.key_cost }));

  // 2) trận thưởng trừ 1 chìa (chưa nhận quà ⇒ chưa cộng chìa thắng lần đầu)
  let r = await rpc(A, "CoBossLeave"); await sleep(200);
  let room = D(await rpc(A, "CoBossCreate", [1, 0])).room;
  room = D(await rpc(A, "CoBossSelect", heroes.slice(0, 5))).room || room;
  room = D(await rpc(A, "CoBossReady", [1, room.version])).room || room;
  const s1 = await rpc(A, "CoBossStart", ["a" + STAMP]);
  check(!errOf(s1) && !!D(s1).battle, "đủ chìa ⇒ bắt đầu trận nhận thưởng", JSON.stringify(errOf(s1)));
  check(await keysOf(A) === 2, "bắt đầu trận trừ đúng 1 chìa (3 → 2)", await keysOf(A));
  const bid = D(s1).battle.battleId;
  drop(A, "CoBossResult");
  const res1 = D(await rpc(A, "CoBossResult", [bid]));
  const firstWinKey = (res1.rewards || {})[String(A.characterId)] || [];
  const gotFirst = firstWinKey.filter((c) => Number(c.item_id) === 10410 && Number(c.type) === 1).length > 0;
  check(!!res1 && !gotFirst, "J336: thắng lần đầu KHÔNG có Chìa sắt trong quà", JSON.stringify(firstWinKey.filter((c) => Number(c.item_id) === 10410)));
  await rpc(A, "CoBossLeave");

  // 3) không đủ chìa (key_cost cao) ⇒ trợ giúp, không trừ chìa
  await setTune("key_cost", 1000);
  const before = await keysOf(A);
  const help1 = await solo(A, heroes);
  check(!help1.fail && help1.res && (help1.res.rewards[String(A.characterId)] || []).length > 0, "không đủ chìa ⇒ vẫn vào đánh (trợ giúp) và có thưởng nhỏ", JSON.stringify(help1.fail || ""));
  check(await keysOf(A) === before, "trợ giúp KHÔNG trừ chìa", before + " → " + (await keysOf(A)));

  // 4) mốc 3 lượt trợ giúp ⇒ +1 chìa (quà lần thứ 3 có item 10410)
  await setTune("help_daily", 3);
  const kStart = await keysOf(A);
  const rewards3 = [];
  for (let i = 0; i < 2; i += 1) { const h = await solo(A, heroes); rewards3.push((h.res && h.res.rewards[String(A.characterId)]) || []); }
  // lần trước đã dùng 1 lượt trợ giúp ⇒ thêm 2 lần nữa là chạm mốc 3
  const cellKey = rewards3.some((cells) => cells.some((c) => Number(c.item_id) === 10410 && Number(c.type) === 1));
  check(cellKey, "lượt trợ giúp thứ 3 có thêm 1 Chìa sắt trong quà", JSON.stringify(rewards3.map((c) => c.filter((x) => Number(x.item_id) === 10410))));
  check(await keysOf(A) >= kStart, "chìa không bị trừ khi trợ giúp", kStart + " → " + (await keysOf(A)));

  // 5) RuleVars
  const rv = D(await rpc(A, "RuleVars"));
  check(rv && rv.cb_key_cost !== undefined && rv.cb_key_help_every !== undefined,
    "RuleVars có cb_key_cost / cb_key_help_every", JSON.stringify({ a: rv && rv.cb_key_cost, b: rv && rv.cb_key_help_every, c: rv && rv.cb_key_first_clear }));

  await setTune("per_member_slots", 1);   // tra mac dinh J356b
  await setTune("min_members_1", 2);   // tra mac dinh J356b (d1 can >=2 nguoi)
  await setTune("key_cost", 1); await setTune("help_daily", 10);
  console.log("TỔNG: " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("LỖI TEST: " + e.stack); process.exit(1); });
