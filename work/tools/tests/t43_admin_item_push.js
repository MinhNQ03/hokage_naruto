// T43 — Admin buff vật phẩm/trang bị cho người chơi ĐANG ONLINE: socket của họ có NHẬN gói push ngay không.
//
// Lỗi người dùng (VPS): admin buff Bí đỏ #10140 cho người đang online ⇒ admin_pending_changes 'applied',
// DB character_items đúng, nhưng client vẫn hiện số cũ tới khi tiêu vật phẩm đó.
// Đường áp: admin_notify.js (editOther → takePushes → sendTo(characterId) chỉ tới socket có ws._ready).
// Ca này đo đúng điều client thấy: sau buff, socket đang mở có nhận gói func_name "Item" (item_id 10140,
// amount = số cũ + 1000) trong ≤ 5 giây không; ca equip (20001) để biết lỗi chung hay riêng item.
//
// Chạy: T43_SCHEMA? không cần — tự suy ra từ ports.js. node work/tools/tests/t43_admin_item_push.js > log 2>&1
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T43_SCHEMA || PORTS.schema("t43");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(143, "T43_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ITEM = 10140;   // Bí đỏ
const EQUIP = 20001;  // Biến Thân
const GRANT = 1000;
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi: " + JSON.stringify(errOf(r) || r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 60; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
async function dbAmount(id, table, col, refCol, ref) {
  const r = await sql("SELECT " + col + " AS amount FROM " + table + " WHERE character_id = $1 AND " + refCol + " = $2", [id, ref], SCHEMA);
  return r.length ? Number(r[0].amount) || 0 : 0;
}
// Tên gói + tóm tắt id/amount cho log.
const brief = (p) => {
  const d = p.data || p;
  const it = d.item || d.equip || null;
  return p.func_name + (it ? " " + JSON.stringify(it).slice(0, 120) : "");
};
// Gói `Item`/`Equip` của đúng id với amount mong đợi, nhận sau mốc `from`.
function findPush(packets, from, fn, idKey, id, amount) {
  for (const p of packets.slice(from)) {
    if (p.func_name !== fn) continue;
    const d = p.data || p;
    const it = d[fn === "Item" ? "item" : "equip"] || d;
    if (Number(it[idKey]) === id && Number(it.amount) === amount) return p;
  }
  return null;
}
// Chờ tới 5 giây gói đúng; trả về gói tìm được hoặc null.
async function waitPush(s, from, fn, idKey, id, amount) {
  for (let i = 0; i < 50; i += 1) {
    const p = findPush(s.packets, from, fn, idKey, id, amount);
    if (p) return p;
    await sleep(100);
  }
  return null;
}

(async () => {
  console.log("== t43_admin_item_push: mock " + H.mockPort + " · schema " + SCHEMA + " · DB " + DB + " ==");
  await H.prepare();
  await H.startMock();
  const stamp = Date.now();
  let S = null;
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const user = "t43_" + stamp, pass = "pw" + stamp;
    const up = await signup(user, pass);
    const acc = { accountId: Number(up[0]), key: up[1] };
    // Tạo nhân vật rồi để nó OFFLINE, dựng đủ bước như người chơi thật (login → thoát).
    let s0 = await login(acc);
    const id = s0.playerId;
    await offline(s0);
    s0 = null;
    // Mở game cho nhân vật (cấp 10) để PlayerInfo đầy đủ — giống t28a.
    await adjust.adjust(actx(aid, [id], { level: 10, reason: "T43: dựng nhân vật" }));
    await waitPending(id);

    // Người chơi ONLINE: socket mở, đã PlayerInfo.
    S = await login(acc);
    await sleep(300);
    const beforeItem = await dbAmount(id, "character_items", "amount", "item_id", ITEM);
    const beforeEquip = await dbAmount(id, "character_equips", "amount", "equip_id", EQUIP);
    console.log("INFO  trước buff: DB item " + ITEM + " = " + beforeItem + " · DB equip " + EQUIP + " = " + beforeEquip);

    // CA 1: buff vật phẩm cho người đang online.
    let mark = S.packets.length;
    const r1 = await adjust.grantBag(actx(aid, [id], { kind: "item", ref_id: ITEM, delta: GRANT, reason: "T43: buff Bí đỏ online" }));
    const pend1 = (r1 && r1.change && r1.change.pending_id) || null;
    console.log("INFO  grantBag item trả pending_id=" + pend1);
    const ok1 = await waitPending(id);
    check(ok1, "admin_pending_changes đã 'applied' (item)");
    const afterItem = await dbAmount(id, "character_items", "amount", "item_id", ITEM);
    check(afterItem === beforeItem + GRANT, "DB character_items item " + ITEM + " = " + (beforeItem + GRANT), "DB=" + afterItem);
    const want1 = beforeItem + GRANT;
    const p1 = await waitPush(S, mark, "Item", "item_id", ITEM, want1);
    const got1 = S.packets.slice(mark).map(brief);
    console.log("LOG   gói socket nhận sau buff item (" + got1.length + "): " + (got1.join(" | ") || "(không gói nào)"));
    check(!!p1, "socket online NHẬN gói Item item_id " + ITEM + " amount " + want1 + " trong ≤5s", p1 ? "" : "không thấy");

    // CA 2: buff trang bị cho người đang online.
    mark = S.packets.length;
    await adjust.grantBag(actx(aid, [id], { kind: "equip", ref_id: EQUIP, delta: 1, reason: "T43: buff trang bị online" }));
    const ok2 = await waitPending(id);
    check(ok2, "admin_pending_changes đã 'applied' (equip)");
    const afterEquip = await dbAmount(id, "character_equips", "amount", "equip_id", EQUIP);
    check(afterEquip === beforeEquip + 1, "DB character_equips equip " + EQUIP + " = " + (beforeEquip + 1), "DB=" + afterEquip);
    const p2 = await waitPush(S, mark, "Equip", "equip_id", EQUIP, beforeEquip + 1);
    const got2 = S.packets.slice(mark).map(brief);
    console.log("LOG   gói socket nhận sau buff equip (" + got2.length + "): " + (got2.join(" | ") || "(không gói nào)"));
    check(!!p2, "socket online NHẬN gói Equip equip_id " + EQUIP + " amount " + (beforeEquip + 1) + " trong ≤5s", p2 ? "" : "không thấy");
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e.message);
  } finally {
    try { if (S) S.close(); } catch (e) { /* */ }
    await H.stopMock();
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
