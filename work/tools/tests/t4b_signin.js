// T4b #17/#111 — điểm danh: tài khoản mới phải là 0 lần, thưởng theo SỐ LẦN (dòng day = số lần),
// tháng đổi thì lịch reset, và không nhận 2 lần trong ngày.
//
// Nguyên nhân cũ: `zz_events.js` khởi tạo `days` = [1 .. hôm nay-1] cho MỌI tài khoản ⇒ tài khoản mới
// hiện "Tích lũy 30 ngày", tô nhận hết các ô đã qua, và trao thưởng theo NGÀY DƯƠNG LỊCH thay vì số lần.
//   MOCK_PORT=8908 node work/tools/tests/t4b_signin.js
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const PORT = Number(process.env.MOCK_PORT || 8899);

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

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

// Bảng thưởng của tháng hiện tại (client cũng đọc Config.signIn[month]).
const month = new Date().getMonth() + 1;
const rowFor = (day) => (CONF.sign_in || []).find((r) => r.month === month && r.day === day);

(async () => {
  const stamp = Date.now();
  const up = await auth("signup", ["t4b_si_" + stamp, "pw" + stamp]);
  const s = await connect();
  const login = await s.ask("Login", [up[0], up[1], 1]);
  check(!login.error, "Login nhân vật mới");
  const attr0 = (await s.ask("PlayerInfo", [])).data.player_attr;

  const info0 = (await s.ask("SignInInfo", [])).data;
  const days0 = info0.days || [];
  check(days0.length === 0, "tài khoản mới: 0 lần điểm danh (thực tế " + days0.length + ")");

  const today = new Date().getDate();
  const row1 = rowFor(1);
  const sign1 = await s.ask("SignIn", []);
  check(!sign1.error, "SignIn lần đầu thành công");
  const attr1 = (await s.ask("PlayerInfo", [])).data.player_attr;
  // Thưởng dòng day=1, nhân đôi nếu VIP đủ (twice_drop_vip_lv)
  let expectStone = 0, expectGold = 0, expectItem = 0;
  if (row1) {
    const needVip = Number(row1.twice_drop_vip_lv) || 0;
    const times = needVip > 0 && Number(attr0.vip_lv) >= needVip ? 2 : 1;
    const amount = Number(row1.amount) * times;
    if (Number(row1.item_type) === 5) expectStone = amount;
    else if (Number(row1.item_type) === 4) expectGold = amount;
  }
  if (expectStone) check(Number(attr1.stone) - Number(attr0.stone) === expectStone, "thưởng dòng day=1: KC +" + (Number(attr1.stone) - Number(attr0.stone)) + " (kỳ vọng +" + expectStone + ")");
  else if (expectGold) check(Number(attr1.gold) - Number(attr0.gold) === expectGold, "thưởng dòng day=1: vàng +" + (Number(attr1.gold) - Number(attr0.gold)) + " (kỳ vọng +" + expectGold + ")");
  else check(true, "dòng day=1 là vật phẩm (không kiểm tiền)");

  const info1 = (await s.ask("SignInInfo", [])).data;
  const days1 = info1.days || [];
  check(days1.length === 1 && Number(days1[0].day) === today, "sau 1 lần: days = [" + days1.map((d) => d.day) + "] (hôm nay " + today + ")");

  const sign2 = await s.ask("SignIn", []);
  check(!!sign2.error, "điểm danh lần 2 trong ngày bị từ chối: " + (sign2.error && sign2.error.msg));
  const attr2 = (await s.ask("PlayerInfo", [])).data.player_attr;
  check(Number(attr2.stone) === Number(attr1.stone) && Number(attr2.gold) === Number(attr1.gold), "không nhận thưởng lần 2");

  await s.close();
  console.log(fails ? `# ${fails} FAIL` : "# PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
