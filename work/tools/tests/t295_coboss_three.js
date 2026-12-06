// J279h/J356b — 3 NGƯỜI + ĐO TÚI: phòng 3 người MỖI NGƯỜI 1 ô (J356b 21/11: bỏ chia ô 2+2+1), cả 3 nhận cùng battle, mỗi người trừ đúng 1 chìa
// (hoặc trợ giúp), và khi nhận thưởng thì VÀNG/KIM CƯƠNG/CHÌA trong túi tăng ĐÚNG bằng quà server hứa.
//   PGDATABASE=ninja_test MOCK_PORT=54040 node work/tools/tests/t295_coboss_three.js
"use strict";
process.env.COBOSS_LOSS_FREE = "0";   // J492: bài này kiểm luật thua CŨ (quà thua/trừ chìa); luật thua mới do t492_coboss_loss_free kiểm
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j295", process.env.T295_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 54040, adminPort: PORTS.adminPort(0, "T295_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail)); if (ok) passes += 1; else fails += 1; };
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const STAMP = Date.now().toString(36).slice(-5);
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
let ADMIN_ID = 1;
const actx = (params, body) => ({ params, body, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
const heroIds = async (p) => Object.keys(D(await rpc(p, "GetHeros")).heros || {}).map(Number).sort((a, b) => a - b);
const inf = (p) => D(rpc(p, "PlayerInfo"));
const keysOf = async (p) => Number(D(await rpc(p, "CoBossInfo")).keys) || 0;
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
async function player(tag, grantIds) {
  const p = await H.playAs(1, "g295" + tag + STAMP);
  try { p.ws.close(); } catch (e) { /* đóng */ }
  await sleep(1200);
  await pg("UPDATE characters SET level = 60 WHERE id = $1", [p.characterId]);
  if (grantIds && grantIds.length) {
    const own = (await pg("SELECT hero_id FROM character_heroes WHERE character_id = $1", [p.characterId])).map((x) => Number(x.hero_id));
    for (const hid of grantIds.filter((id) => own.indexOf(id) < 0)) {
      await ADJUST.grantBag(actx([p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "T295 ninja" }));
    }
    await waitPending(p.accountId);
  }
  await relogin(p);
  p.heroes = await heroIds(p);
  return p;
}
const goldOf = (p) => Number(D(rpc(p, "PlayerInfo")).player_attr && D(rpc(p, "PlayerInfo")).player_attr.gold) || 0;

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  // J356 (21/11): boss 2 đơn vị đánh mạnh ⇒ đội test cấp 60 chết trước khi gây sát thương ⇒ luật J356c (0 sát thương = lượt trợ giúp + hoàn chìa) che mất điều bài này kiểm (kinh tế chìa/lượt). Tắt Kaguya (boss 1 đơn vị như trước J356e, A/B J356f: xanh) — bài này KHÔNG kiểm cân bằng/boss 2 đơn vị (t356 + coboss_calib kiểm).
  { const r = await H.api.post("/api/tunables", { key: "coboss.kaguya_enabled", value: 0, reason: "T295 J356" }); if (r.status !== 200) throw new Error("đặt kaguya_enabled lỗi " + r.status); }
  await new Promise((r) => setTimeout(r, 450));
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  const A = await player("a", [10010]), B = await player("b", [10020, 10040]), C = await player("c", [10030]);
  check(A.heroes.length >= 1 && B.heroes.length >= 1 && C.heroes.length >= 1, "3 tài khoản đủ ninja cho ô mỗi người 1 ninja", [A.heroes.length, B.heroes.length, C.heroes.length].join("/"));

  // đo túi TRƯỚC khi vào trận
  const snap = async (p) => {
    const info = D(await rpc(p, "PlayerInfo"));
    const bag = D(await rpc(p, "ItemList"));
    return { gold: Number((info.player_attr || {}).gold) || 0, stone: Number((info.player_attr || {}).stone) || 0, items: bag.items || {} };
  };
  const s0 = { A: await snap(A), B: await snap(B), C: await snap(C) };
  const k0 = { A: await keysOf(A), B: await keysOf(B), C: await keysOf(C) };
  check(k0.A === 3 && k0.B === 3 && k0.C === 3, "cả 3 có 3 chìa miễn phí/ngày", JSON.stringify(k0));

  const room = D(await rpc(A, "CoBossCreate", [1, 1])).room;
  const j1 = D(await rpc(B, "CoBossJoin", [room.code])).room;
  const j2 = D(await rpc(C, "CoBossJoin", [room.code])).room;
  check(!!room && !!j1 && !!j2 && j2.members.length === 3, "phòng 3 người cùng mã", room && room.code);

  const pickA = [10070], pickB = [10020], pickC = [10030];   // J356b 21/11: mỗi người 1 ô
  let r = D(await rpc(A, "CoBossSelect", pickA)).room;
  r = D(await rpc(B, "CoBossSelect", pickB)).room;
  r = D(await rpc(C, "CoBossSelect", pickC)).room;
  check(!!r && JSON.stringify(r.slots) === JSON.stringify([1, 1, 1]), "J356b 21/11: mỗi người 1 ô (không chia 2+2+1 nữa)", JSON.stringify(r && r.slots));
  for (const p of [A, B, C]) r = D(await rpc(p, "CoBossReady", [1, D(await rpc(p, "CoBossInfo")).room.version])).room;
  check(!!r && r.members.every((m) => m.ready), "cả 3 sẵn sàng", JSON.stringify(r && r.members.map((m) => m.ready)));

  const s = await rpc(A, "CoBossStart", ["t" + STAMP]);
  check(!errOf(s) && D(s).battle && D(s).battle.battleId > 0, "bắt đầu trận 3 người", JSON.stringify(errOf(s)));
  const bid = D(s).battle.battleId;
  await sleep(800);
  const k1 = { A: await keysOf(A), B: await keysOf(B), C: await keysOf(C) };
  check(k1.A >= 2 && k1.A <= 3 && k1.B === 2 && k1.C === 2, "J356b 21/11: mỗi người trả 1 chìa lúc bắt đầu (A thắng lần đầu +1 nên 2–3; B/C góp 0% hoàn qua thư nên vẫn 2)", JSON.stringify(k1));

  for (const p of [A, B, C]) { p.ws.messages = (p.ws.messages || []).filter((m) => m.func_name !== "CoBossResult"); }
  const res = { A: D(await rpc(A, "CoBossResult", [bid])), B: D(await rpc(B, "CoBossResult", [bid])), C: D(await rpc(C, "CoBossResult", [bid])) };
  check(!!res.A && res.A.rows.length === 3 && res.A.rows.every((x) => x.mode === "reward"), "3 dòng kết quả, cả 3 đánh dạng nhận thưởng", JSON.stringify(res.A && res.A.rows.map((x) => x.mode)));

  const s1 = { A: await snap(A), B: await snap(B), C: await snap(C) };
  for (const k of ["A", "B", "C"]) {
    const p = { A, B, C }[k];
    const cells = (res[k].rewards || {})[String(p.characterId)] || [];
    const g = cells.find((c) => Number(c.type) === 3), st = cells.find((c) => Number(c.type) === 4), key = cells.find((c) => Number(c.type) === 1 && Number(c.item_id) === 10410);
    const gotGold = s1[k].gold - s0[k].gold;
    const gotStone = s1[k].stone - s0[k].stone;
    const gotKey = (Number(s1[k].items[10410]) || 0) - (Number(s0[k].items[10410]) || 0);
    check(gotGold === Number(g && g.amount || 0), k + ": vàng nhận ĐÚNG bằng quà", gotGold + " vs " + (g && g.amount));
    check(gotStone === Number(st && st.amount || 0), k + ": kim cương nhận ĐÚNG bằng quà", gotStone + " vs " + (st && st.amount));
    check(gotKey === Number(key && key.amount || 0), k + ": chìa sắt nhận ĐÚNG bằng quà (thắng lần đầu +1 nếu có)", gotKey + " vs " + (key && key.amount));
  }
  const totalDmg = sum(res.A.rows.map((x) => x.dmg));
  check(totalDmg > 0 && Math.abs(sum(res.A.rows.map((x) => x.pct)) - 100) < 0.5, "tổng % 3 người = 100", totalDmg);
  console.log("TỔNG: " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("LỖI TEST: " + e.stack); process.exit(1); });
function sum(a) { return a.reduce((x, y) => x + (Number(y) || 0), 0); }
