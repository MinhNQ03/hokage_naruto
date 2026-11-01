// J40C: dựng tài khoản bằng SCRIPT (không click) — /auth signup → WS Login → CreateRole →
// GM console "Tiền & Thể lực" (work/admin/api/adjust.js) → SetLastGuide = xong (12) → đóng socket.
// Sau đó Chrome đăng nhập thẳng vào làng.
//   PGDATABASE=ninja_test PGOPTIONS="-c search_path=j86,public" node work/tools/reports/T12o/bootstrap.js
const path = require("path");
const fs = require("fs");
const ROOT = path.join(__dirname, "../../..");
const ADMIN = path.join(ROOT, "admin");
const WebSocket = require(path.join(ROOT, "server/node_modules/ws"));
const MOCK = "http://127.0.0.1:" + (process.env.MOCK_PORT || 25701);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const authApi = async (api, body) => (await fetch(MOCK + "/auth?api=" + api, { method: "POST", body: JSON.stringify(body) })).json();

function wsConnect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 25701));
    ws.messages = [];
    ws.on("message", (m) => ws.messages.push(JSON.parse(m.toString())));
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 8000);
  });
}
async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 6000);
  while (Date.now() < end) {
    const i = ws.messages.findIndex(pred);
    if (i >= 0) return ws.messages.splice(i, 1)[0];
    await sleep(50);
  }
  throw new Error("không nhận được " + label);
}
async function call(ws, name, params) {
  ws.send(JSON.stringify({ func_name: name, params: params || [] }));
  const r = await waitFor(ws, (p) => p.func_name === name, "reply " + name);
  return { data: r.data || {}, error: r.error || null };
}

// GM console: Tiền & Thể lực (adjust.js) — nhân vật đang online thì xếp hàng đợi, mock áp vào RAM
// rồi đẩy PlayerAttr; chờ đúng số mới (không PASS giả).
async function gm(p, deltas, reason) {
  const adjust = require(path.join(ADMIN, "api/adjust.js"));
  const { pool } = require(path.join(ADMIN, "lib/db.js"));
  const out = await adjust.adjust({ params: [p.me], body: Object.assign({ reason }, deltas), admin: { id: 1 }, ip: "127.0.0.1" });
  for (const k of Object.keys(deltas)) {
    const want = Number(out.character[k]);
    if (out.mode === "queued") {
      const attrKey = { gold: "gold", stone: "stone", sp: "sp", vip: "vip_lv", level: "team_lv" }[k];
      try {
        await waitFor(p.ws, (q) => q.func_name === "PlayerAttr" && Number(q.data && q.data[attrKey]) === want, "PlayerAttr " + attrKey + "=" + want, 8000);
        console.log("  push PlayerAttr", attrKey, "=", want, "OK");
      } catch (e) {
        console.log("  push PlayerAttr", attrKey, "KHÔNG thấy; các gói đã nhận:", p.ws.messages.map((m) => m.func_name).join(",").slice(0, 200));
      }
    }
  }
  return out;
}

(async () => {
  const stamp = Date.now().toString().slice(-6);
  const STAMP3 = stamp.slice(-3);
  const accounts = {};
  const plan = [
    { key: "A", name: "J40CA" + STAMP3, deltas: { level: 30, gold: 500000, stone: 5000 } },      // kịch bản 5 (KHÔNG nạp)
    { key: "B", name: "J40CB" + STAMP3, deltas: { level: 30, gold: 500000, stone: 5000 } },      // kịch bản 6
    { key: "C", name: "J40CC" + STAMP3, deltas: { level: 30, gold: 500000, stone: 5000 } },      // kịch bản 7 (bị xoá)
    { key: "D", name: "J40CD" + STAMP3, deltas: { level: 10, gold: 100000 } },                   // kịch bản 7 (đặt lại tên)
  ];
  for (const it of plan) {
    const user = "j40c_" + it.key.toLowerCase() + "_" + stamp;
    const pw = "J40c-pass-" + stamp;
    const up = await authApi("signup", [user, pw]);
    if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
    const ws = await wsConnect();
    const login = await call(ws, "Login", [up[0], up[1], 1]);
    if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
    const me = Number(login.data.player_id);
    await call(ws, "PlayerInfo", []); // như client thật: mở sẵn socket nhận push
    const cr = await call(ws, "CreateRole", [it.name]);
    if (cr.error) throw new Error("CreateRole lỗi: " + JSON.stringify(cr.error));
    const g = await gm({ ws, me }, it.deltas, "J40C dựng tài khoản chơi thử bản gộp 1.0.3");
    const sg = await call(ws, "SetLastGuide", [12]);
    const gg = await call(ws, "GetLastGuide", []);
    const attr = (await call(ws, "PlayerInfo", [])).data.player_attr || {};
    accounts[it.key] = { user, pass: pw, accountId: Number(up[0]), playerId: me, name: it.name };
    console.log(it.key, JSON.stringify({
      user, pass: pw, playerId: me, name: it.name,
      adjustMode: g.mode, gold: Number(attr.gold), stone: Number(attr.stone), level: Number(attr.team_lv),
      setGuide: sg.error || sg.data, lastGuide: gg.data, rechargeCount: (await call(ws, "PlayerInfo", [])).data,
    }).slice(0, 400));
    ws.close();
    await sleep(300);
  }
  fs.writeFileSync(path.join(__dirname, "accounts.json"), JSON.stringify(accounts, null, 2));
  console.log("accounts.json đã ghi");
  process.exit(0);
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
