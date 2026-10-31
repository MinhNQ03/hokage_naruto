// T4b #105 (phần server) — cờ hướng dẫn (`Get`/`Set`) phải là biến THEO NHÂN VẬT và được lưu lại.
//
// Client ghi cờ bằng `GameGuide.setGuideResult(key, value)` → `Set [key, value]`, đọc bằng `Get [key]`.
// Trước đây `Set` là no-op (rpc_handlers) nên cờ không bao giờ được lưu: mask hướng dẫn đã làm rồi lại
// hiện lại, và mask thứ hai trên màn đội hình chặn hết click (#105).
//   MOCK_PORT=8908 node work/tools/tests/t4b_guide_vars.js
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true }); }, 4000);
      pending = (pkg) => { clearTimeout(t); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => new Promise((r) => { ws.on("close", r); ws.close(); }),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}
const two = async () => {
  const stamp = Date.now() + String(Math.random()).slice(2, 6);
  const up = await auth("signup", ["t4b_gv_" + stamp, "pw" + stamp]);
  const s = await connect();
  const login = await s.ask("Login", [up[0], up[1], 1]);
  return { s, up, login };
};

(async () => {
  const { s: a, up, login } = await two();
  check(!login.error, "Login nhân vật A");

  const g0 = (await a.ask("Get", ["addEmbattle"])).data;
  check(Number(g0.value) === 0, "biến chưa đặt trả 0 (không lỗi): " + JSON.stringify(g0));

  const set = await a.ask("Set", ["addEmbattle", 1]);
  check(!set.error && Number(set.data.value) === 1, "Set [addEmbattle,1] lưu được: " + JSON.stringify(set.data));

  const g1 = (await a.ask("Get", ["addEmbattle"])).data;
  check(Number(g1.value) === 1, "Get lại đúng 1");
  check(g1.key === "addEmbattle", "Get trả đúng key: " + g1.key);

  // Cờ của nhân vật A không được lẫn sang nhân vật B.
  const { s: b, up: upB, login: loginB } = await two();
  check(!loginB.error, "Login nhân vật B");
  const gb = (await b.ask("Get", ["addEmbattle"])).data;
  check(Number(gb.value) === 0, "nhân vật B không thấy cờ của A (thực tế " + gb.value + ")");

  // Bền qua nối lại socket (Login lần hai) — cờ nằm trong state nhân vật.
  await a.close();
  await sleep(300);
  const a2 = await connect();
  const l2 = await a2.ask("Login", [up[0], up[1], 1]);
  check(!l2.error, "A nối lại");
  const g2 = (await a2.ask("Get", ["addEmbattle"])).data;
  check(Number(g2.value) === 1, "sau nối lại, cờ A vẫn 1");

  // Các cờ khác client dùng (GameGuide/ActiveView) cũng phải lưu được, không chỉ một khoá.
  const others = ["enterFight", "releaseSkill", "callHero", "openChat", "openGroupFight", "LAST_RECHARGE_TIME"];
  let ok = true;
  for (const k of others) {
    await a2.ask("Set", [k, 1]);
    const v = (await a2.ask("Get", [k])).data;
    if (Number(v.value) !== 1) { ok = false; console.log("      khoá " + k + " không lưu được: " + JSON.stringify(v)); }
  }
  check(ok, "lưu được mọi khoá client dùng: " + others.join(", "));

  await a2.close();
  await b.close();
  console.log(fails ? `# ${fails} FAIL` : "# PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
