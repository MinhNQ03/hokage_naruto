// T11C — quà nạp đầu + quà VIP 5/9/11/13 (#31).
// Đặc tả: work/docs/game_spec/vip_recharge.md. Kỳ vọng lấy từ config: `global_var.FIRST_RECHARGE_ID` /
// `VIP_5_BOX..VIP_13_BOX` + mọi dòng `box_drop` của các rương đó (không chép tay số nào).
// #118 (T12h): quà nạp đầu CHỈ trao khi nhân vật đã nạp thật — test này kiểm câu từ chối trên tài khoản
// mới, rồi dựng fixture "đã nạp" (ghi DB đúng hình dạng bộ đếm `misc.recharge.count`, lúc nhân vật
// offline) để kiểm tiếp phần trao rương + thứ tự quà VIP. Đường nạp THẬT của hệ thống (admin cấp gói)
// kiểm đầu-cuối ở tests/t12h_first_recharge.js.
// Cách chạy: MOCK_PORT=8943 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j43,public" \
//            node work/tools/tests/t11c_gifts.js
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const PORTS = require("../ports");
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));

// Kết nối DB TEST (ports.testDatabase từ chối mọi DB không kết thúc `_test`); schema lấy từ PGOPTIONS.
function pgClient() {
  return new PgClient({
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Fixture: đánh dấu nhân vật ĐÃ nạp bằng đúng hình dạng bộ đếm của game (`misc.recharge.count`; chủ ghi
// thật là work/admin/api/recharge.js). Phải làm lúc nhân vật OFFLINE rồi Login lại — state RAM thắng DB.
async function markRecharged(characterId) {
  const c = pgClient();
  await c.connect();
  try {
    for (let i = 0; i < 100; i += 1) {
      const r = await c.query("SELECT online_at FROM characters WHERE id = $1", [characterId]);
      if (r.rows[0] && !r.rows[0].online_at) break;
      await sleep(100);
    }
    await c.query(
      `UPDATE characters
          SET data = jsonb_set(jsonb_set(COALESCE(data, '{}'::jsonb), '{misc}', COALESCE(data->'misc', '{}'::jsonb), true),
                               '{misc,recharge}', jsonb_build_object('count', 1), true)
        WHERE id = $1`, [characterId]);
  } finally {
    await c.end();
  }
}

const PORT = Number(process.env.MOCK_PORT || 8899);
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

const GV = {};
for (const r of CONF.global_var) GV[r.k] = r.v_string;
const BOX_ROWS = {};
for (const r of CONF.box_drop) (BOX_ROWS[r.box_id] = BOX_ROWS[r.box_id] || []).push(r);

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}

const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 5000);
      pending = (pkg) => { clearTimeout(t); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const D = (r) => (r && r.data) || {};
const errMsg = (r) => ((r && r.error) || {}).msg || "";
const attr = async (s) => D(await s.ask("PlayerInfo", [])).player_attr || {};
const bagOf = async (s) => {
  const b = D(await s.ask("BagInfo", []));
  const out = {};
  for (const it of Object.values(b.items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
};
const daily = async (s, key) => Number(D(await s.ask("DailyGet", [key])).value);

(async () => {
  console.log("== mock=" + PORT + " ==");
  const stamp = Date.now();
  const up = await auth("signup", ["t11c_gift_" + stamp, "pw" + stamp]);
  let s = await connect();
  const login = await s.ask("Login", [up[0], up[1], 1]);
  const characterId = Number(D(login).player_id);
  await s.ask("PlayerInfo", []);

  // ---- tài khoản mới: chưa nhận gì ----
  check((await daily(s, "FIRST_RECHARGE")) === 0, "tài khoản mới: DailyGet FIRST_RECHARGE = 0 (icon quà nạp đầu còn sáng)");
  check((await daily(s, "VIP_GIFTBAG_5")) === 0, "tài khoản mới: DailyGet VIP_GIFTBAG_5 = 0");

  // ---- #118: CHƯA nạp thì KHÔNG được nhận quà nạp đầu (client luôn cho bấm, server quyết) ----
  const n0 = await attr(s), nb0 = await bagOf(s);
  const deny = await s.ask("ReceiveFirstRecharge", []);
  const n1 = await attr(s), nb1 = await bagOf(s);
  check(!!deny.error && /nạp lần đầu/.test(errMsg(deny)), "chưa nạp: ReceiveFirstRecharge bị từ chối, nêu đúng lý do: " + errMsg(deny));
  const boxIds = (BOX_ROWS[Number(GV.FIRST_RECHARGE_ID)] || []).map((r) => Number(r.item_id)).filter(Boolean);
  check(Number(n1.gold) === Number(n0.gold) && Number(n1.stone) === Number(n0.stone) && Number(n1.sp) === Number(n0.sp) &&
    boxIds.every((id) => Number(nb1[id] || 0) === Number(nb0[id] || 0)),
    "chưa nạp: không trao gì (vàng " + n0.gold + "→" + n1.gold + ", KC " + n0.stone + "→" + n1.stone + ", thể lực " + n0.sp + "→" + n1.sp + ", túi không đổi)");
  check((await daily(s, "FIRST_RECHARGE")) === 0, "chưa nạp: DailyGet FIRST_RECHARGE vẫn 0 (icon quà còn sáng)");

  // ---- quà VIP phải sau quà nạp đầu ----
  const early = await s.ask("ReceiveVipGiftBag", [5]);
  check(!!early.error && /nạp đầu/.test(errMsg(early)), "ReceiveVipGiftBag[5] khi chưa nhận quà nạp đầu = lỗi nêu đúng lý do: " + errMsg(early));

  // ---- fixture "đã nạp" (xem markRecharged): đóng socket, ghi DB, Login lại ----
  s.close();
  await markRecharged(characterId);
  s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);

  // ---- quà nạp đầu: CẢ rương 50041 ----
  const a0 = await attr(s), b0 = await bagOf(s);
  const first = await s.ask("ReceiveFirstRecharge", []);
  const a1 = await attr(s), b1 = await bagOf(s);
  const box41 = BOX_ROWS[Number(GV.FIRST_RECHARGE_ID)] || [];
  check(!first.error, "ReceiveFirstRecharge thành công (box_drop " + GV.FIRST_RECHARGE_ID + "): " + (first.error ? errMsg(first) : "ok"));
  let allOk = true;
  const got = [];
  for (const r of box41) {
    const amount = Number(r.amount) || 1;
    const field = { 4: "gold", 5: "stone", 10: "sp" }[Number(r.type)];
    const before = field ? Number(a0[field]) : Number(b0[Number(r.item_id)] || 0);
    const after = field ? Number(a1[field]) : Number(b1[Number(r.item_id)] || 0);
    const ok = after - before === amount;
    if (!ok) allOk = false;
    got.push("type" + r.type + (field || r.item_id) + " " + before + "→" + after + (ok ? "" : " (cần +" + amount + ")"));
  }
  check(allOk, "quà nạp đầu trao đủ mọi dòng box_drop: " + got.join(" · "));
  check((await daily(s, "FIRST_RECHARGE")) === 1, "DailyGet FIRST_RECHARGE = 1 sau khi nhận (icon quà tắt)");
  const again = await s.ask("ReceiveFirstRecharge", []);
  check(!!again.error && /đã nhận/.test(errMsg(again)), "nhận quà nạp đầu lần 2 = lỗi (không nhân đôi phần thưởng): " + errMsg(again));

  // ---- quà VIP 5: rương 50051 ----
  const b2 = await bagOf(s);
  const vip5 = await s.ask("ReceiveVipGiftBag", [5]);
  const b3 = await bagOf(s);
  const box51 = BOX_ROWS[Number(GV.VIP_5_BOX)] || [];
  let v5ok = !vip5.error && box51.length > 0;
  const v5 = [];
  for (const r of box51) {
    const before = Number(b2[Number(r.item_id)] || 0), after = Number(b3[Number(r.item_id)] || 0);
    if (after - before !== (Number(r.amount) || 1)) v5ok = false;
    v5.push(Number(r.item_id) + " " + before + "→" + after);
  }
  check(v5ok, "quà VIP 5 trao đúng rương " + GV.VIP_5_BOX + ": " + (vip5.error ? errMsg(vip5) : v5.join(" · ")));
  check((await daily(s, "VIP_GIFTBAG_5")) === 1, "DailyGet VIP_GIFTBAG_5 = 1 sau khi nhận");
  const vip5again = await s.ask("ReceiveVipGiftBag", [5]);
  check(!!vip5again.error, "nhận quà VIP 5 lần 2 = lỗi: " + errMsg(vip5again));

  // ---- VIP 9 khi vip_lv 8: lỗi mã 16001 (mã client hiện) ----
  const vip9 = await s.ask("ReceiveVipGiftBag", [9]);
  check((vip9.error || {}).code === 16001 && /VIP/.test(errMsg(vip9)),
    "VIP " + a1.vip_lv + " nhận quà VIP 9 = lỗi 16001 cần nâng VIP: " + errMsg(vip9));

  // ---- giá trị lạ: từ chối, không trao gì ----
  const bad = await s.ask("ReceiveVipGiftBag", [7]);
  check(!!bad.error, "ReceiveVipGiftBag[7] (không phải 5/9/11/13) = lỗi: " + errMsg(bad));

  s.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message); process.exit(1); });
