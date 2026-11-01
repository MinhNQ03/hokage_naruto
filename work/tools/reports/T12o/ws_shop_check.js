// J40B — đọc ShopInfo các shop bằng WS (CHỈ ĐỌC) để đối chiếu: hàng trên màn hình phải là hàng của
// đúng shop đang chọn (Ninja = type 1, Đấu Trường = type 4), KHÔNG phải shop Lục Đạo/Guild (3/6).
//   node work/tools/reports/T12o/ws_shop_check.js <user> <pass>
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 24701);
const [user, pass] = process.argv.slice(2);

function signin(u, p) {
  return new Promise((res, rej) => {
    const body = JSON.stringify([u, p]);
    const req = http.request(
      { host: "127.0.0.1", port: PORT, path: "/auth?api=signin", method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) } },
      (r) => { let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => res(JSON.parse(b))); }
    );
    req.on("error", rej);
    req.end(body);
  });
}

(async () => {
  const sg = await signin(user, pass);
  if (!Array.isArray(sg)) throw new Error("signin: " + JSON.stringify(sg));
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let waiters = [];
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast", "Player"].includes(pkg.func_name)) return;
    const w = waiters.shift();
    if (w) w(pkg);
  });
  const ask = (fn, params) => new Promise((res) => {
    waiters.push(res);
    ws.send(JSON.stringify({ func_name: fn, params }));
    setTimeout(() => res({ timeout: true, func_name: fn }), 8000);
  });
  await new Promise((r) => ws.on("open", r));
  await ask("Login", [sg[0], sg[1], 1]);
  for (const t of [1, 4, 3, 6]) {
    const r = await ask("ShopInfo", [t]);
    const d = r.data || {};
    const list = (d.goods || d.items || d.shop || []);
    const names = (Array.isArray(list) ? list : []).map((g) => (g.name || g.item_name || g.goods_name || "") + "×" + (g.amount || g.num || "")).filter(Boolean);
    console.log("shop_type " + t + ": " + (names.length ? names.join(", ") : JSON.stringify(d).slice(0, 300)));
  }
  ws.close();
  setTimeout(() => process.exit(0), 1000);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
