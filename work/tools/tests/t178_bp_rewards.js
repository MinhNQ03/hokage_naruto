// T178 — admin sửa BẢNG QUÀ BATTLE PASS (server_state 'bpRewards').
//  (1) chưa có bản ghi ⇒ BattlePassInfo.tiers y bảng cứng cũ; (2) API từ chối: lý do ngắn, type lạ,
//  item không tồn tại, amount 0/1.5, thiếu cấp, viewer 403; (3) lưu ⇒ game nạp lại KHÔNG restart, Info trả
//  bảng mới, Claim trao đúng quà mới, ô đã nhận trước khi đổi không nhận lại; (4) khôi phục ⇒ như cũ;
//  (5) dây nối tĩnh: route + trang + menu.
// Chạy: PGDATABASE=ninja_test MOCK_PORT=60600 node work/tools/tests/t178_bp_rewards.js
const fs = require("fs");
const path = require("path");
const PORTS = require("../ports");
PORTS.testDatabase();
const { Harness, Api, sql } = require("../t7b_harness");
const BPR = require("../../server/bp_rewards");

const H = new Harness({
  schema: PORTS.schema("t178", process.env.T178_SCHEMA),
  mockPort: PORTS.mockPort(0, "T178_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T178_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = path.join(__dirname, "../../..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

// Bảng cũ viết lại độc lập (đúng bảng người dùng chốt), KHÔNG lấy từ bp_rewards.defaults().
const OLD = Array.from({ length: 30 }, (_, i) => {
  const lv = i + 1;
  return {
    free: lv % 5 === 0 ? { type: 4, item_id: 0, amount: 500 } : (lv % 2 ? { type: 3, item_id: 0, amount: 100000 * lv } : { type: 1, item_id: 10050, amount: 3 }),
    premium: lv % 10 === 0 ? { type: 4, item_id: 0, amount: 2000 } : (lv % 2 ? { type: 4, item_id: 0, amount: 300 } : { type: 1, item_id: 10050, amount: 10 }),
  };
});
const attr = async (ws) => (await H.rpc("PlayerInfo", [], ws)).data.player_attr || {};
const claim = (p, tier, track) => H.rpc("BattlePassClaim", [tier, track], p.ws);
const info = async (p) => (await H.rpc("BattlePassInfo", [], p.ws)).data;

async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}

(async () => {
  try {
    await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
    const p = await H.playAs(1, "t178");
    await info(p);
    try { p.ws.close(); } catch (e) { /* đã đóng */ }
    await sleep(1600);
    const bp = { xp: 8700, premium: 1, claims: [], season_end: Math.floor(Date.now() / 1000) + 10 * 86400, xp_day: "", xp_uses: 3, mission_day: "", mission_done: [] };
    await pg("UPDATE characters SET data = jsonb_set(data, '{misc,battlepass}', $2::jsonb) WHERE id = $1", [p.characterId, JSON.stringify(bp)]);
    await relogin(p);

    const d0 = await info(p);
    H.check("(1) chưa có bản ghi: tiers y bảng cũ (30 cấp)", JSON.stringify(d0.tiers) === JSON.stringify(OLD), "len=" + (d0.tiers || []).length);
    const ov0 = await H.api.get("/api/bprewards");
    H.check("(1b) GET /api/bprewards custom=false, 30 cấp, có catalog", ov0.status === 200 && ov0.body.custom === false && ov0.body.tiers.length === 30 && ov0.body.catalog["1"].length > 100, "status=" + ov0.status);

    const g0 = (await attr(p.ws)).gold;
    await claim(p, 1, "free");
    const g1 = (await attr(p.ws)).gold;
    H.check("(1c) nhận cấp 1 Thường (bảng cũ) = +100.000 vàng", g1 - g0 === 100000, "delta=" + (g1 - g0));

    // (2) từ chối
    const mk = () => JSON.parse(JSON.stringify(OLD));
    const st = async (tiers, reason) => (await H.api.post("/api/bprewards", { tiers, reason })).status;
    const a = mk(); a[0].free = { type: 4, item_id: 0, amount: 1 };
    H.check("(2a) lý do ngắn ⇒ 400", (await st(a, "ab")) === 400);
    const b = mk(); b[0].free = { type: 99, item_id: 0, amount: 1 };
    H.check("(2b) type lạ ⇒ 400", (await st(b, "thử type lạ")) === 400);
    const c = mk(); c[0].free = { type: 1, item_id: 987654321, amount: 1 };
    H.check("(2c) item không tồn tại ⇒ 400", (await st(c, "thử item lạ")) === 400);
    const e = mk(); e[0].free = { type: 4, item_id: 0, amount: 0 };
    H.check("(2d) amount 0 ⇒ 400", (await st(e, "thử amount 0")) === 400);
    const f = mk(); f[0].free = { type: 4, item_id: 0, amount: 1.5 };
    H.check("(2e) amount 1.5 ⇒ 400", (await st(f, "thử amount lẻ")) === 400);
    H.check("(2f) thiếu cấp (29) ⇒ 400", (await st(mk().slice(1), "thử thiếu cấp")) === 400);
    const rows = await pg("SELECT 1 FROM server_state WHERE server_id = 0 AND name = 'bpRewards'");
    H.check("(2g) các lần bị từ chối KHÔNG ghi DB", rows.length === 0);
    const vApi = new Api(H.adminBase);
    H.check("(2h) viewer chưa đăng nhập không ghi được", [401, 403].includes((await vApi.call("POST", "/api/bprewards", { tiers: mk(), reason: "xxx yyy" })).status));

    // (3) lưu bảng mới
    const n = mk();
    n[0].free = { type: 4, item_id: 0, amount: 777 };         // đã nhận trước đó ⇒ không nhận lại
    n[1].free = { type: 1, item_id: 10120, amount: 5 };
    n[2].free = { type: 3, item_id: 0, amount: 123 };
    n[3].premium = { type: 4, item_id: 0, amount: 55 };
    const sv = await H.api.post("/api/bprewards", { tiers: n, reason: "T178 đổi quà thử" });
    H.check("(3a) lưu hợp lệ ⇒ 200", sv.status === 200, "status=" + sv.status + " " + JSON.stringify(sv.body).slice(0, 120));
    await sleep(500);
    const d1 = await info(p);
    H.check("(3b) BattlePassInfo trả bảng mới KHÔNG restart", JSON.stringify(d1.tiers) === JSON.stringify(n));
    const s0 = (await attr(p.ws)).stone, gA = (await attr(p.ws)).gold;
    await claim(p, 1, "free");
    const a1 = await attr(p.ws);
    H.check("(3c) ô đã nhận cấp 1 Thường KHÔNG nhận lại (không +777 KC, không +vàng)", a1.stone === s0 && a1.gold === gA, "stone " + s0 + "→" + a1.stone + " gold " + gA + "→" + a1.gold);
    await claim(p, 3, "free");
    const a2 = await attr(p.ws);
    H.check("(3d) nhận cấp 3 Thường = +123 vàng (quà mới)", a2.gold - a1.gold === 123, "delta=" + (a2.gold - a1.gold));
    await claim(p, 4, "premium");
    const a3 = await attr(p.ws);
    H.check("(3e) nhận cấp 4 Cao cấp = +55 KC (quà mới)", a3.stone - a2.stone === 55, "delta=" + (a3.stone - a2.stone));
    const bag = await H.rpc("BagInfo", [], p.ws);
    const before = JSON.stringify(bag.data).length;
    await claim(p, 2, "free");
    const bag2 = await H.rpc("BagInfo", [], p.ws);
    H.check("(3f) nhận cấp 2 Thường = vật phẩm #10120 ×5 vào túi", JSON.stringify(bag2.data).length !== before && JSON.stringify(bag2.data).indexOf("10120") >= 0);
    const cl = (await info(p)).claims;
    H.check("(3g) claims giữ nguyên theo (tier, track)", cl.some((x) => x.tier === 1 && x.track === "free") && cl.some((x) => x.tier === 3 && x.track === "free"));
    const audit = await pg("SELECT count(*)::int AS c FROM admin_audit_log WHERE action LIKE 'bprewards.%'").catch(() => null);
    if (audit) H.check("(3h) nhật ký admin có bprewards.save", audit[0].c >= 1, "c=" + audit[0].c);

    // (4) khôi phục
    const rs = await H.api.post("/api/bprewards/reset", { reason: "ab" });
    H.check("(4a) reset lý do ngắn ⇒ 400", rs.status === 400);
    const rs2 = await H.api.post("/api/bprewards/reset", { reason: "T178 khôi phục" });
    H.check("(4b) reset ⇒ 200 custom=false", rs2.status === 200 && rs2.body.custom === false);
    await sleep(500);
    const d2 = await info(p);
    H.check("(4c) Info lại y bảng cũ", JSON.stringify(d2.tiers) === JSON.stringify(OLD));
    const gB = (await attr(p.ws)).gold;
    await claim(p, 7, "free");
    H.check("(4d) cấp 7 Thường lại = +700.000 vàng", (await attr(p.ws)).gold - gB === 700000);

    // (5) dây nối tĩnh
    H.check("(5) route + trang + menu", /api\/bprewards/.test(read("work/admin/server.js")) && /bprewards\.js/.test(read("work/admin/public/index.html")) && /id: "bprewards"/.test(read("work/admin/public/app.js")) && /BPR\.current\(\)/.test(read("work/server/handlers/z_seed_battlepass.js")));
    await H.finish();
  } catch (err) {
    console.error("LỖI TEST: " + (err && err.stack || err));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
