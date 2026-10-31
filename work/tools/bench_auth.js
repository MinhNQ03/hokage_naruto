// T5c: đo chi phí /auth lên ĐỘ TRỄ LỆNH TRONG GAME (một event loop duy nhất).
//
// Kịch bản: một socket đang chơi gửi lệnh ChapterInfo mỗi 50 ms (đo RTT), trong khi N=100 yêu cầu
// /auth signup dồn cùng lúc — giống lúc 150 người/server bấm đăng ký. Nếu băm mật khẩu chạy ĐỒNG BỘ
// (crypto.scryptSync) thì event loop bị chặn ~14 ms mỗi lượt và RTT của người đang chơi vọt lên.
//
// Dùng: MOCK_PORT=... node bench_auth.js [N]
// In: RTT p50/p95/max của người đang chơi, thời gian N lượt /auth, và (nếu mock có /__metrics) event
// loop lag không có — chỉ số đủ để so trước/sau khi đổi sang scrypt bất đồng bộ.
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const N = Number(process.argv[2] || 100);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (s, p) => (s.length ? s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))] : 0);

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res(d));
    });
    req.on("error", () => res(""));
    req.end(JSON.stringify(args));
  });
}

function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
  let pending = null;
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].includes(pkg.func_name)) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const ask = (fn, params) => new Promise((res) => {
    const t = setTimeout(() => { pending = null; res(null); }, 20000);
    const t0 = process.hrtime.bigint();
    pending = (pkg) => { clearTimeout(t); res({ pkg, ms: Number(process.hrtime.bigint() - t0) / 1e6 }); };
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  return new Promise((r) => ws.on("open", () => r({ ws, ask })));
}

(async () => {
  const stamp = Date.now();
  const acc = JSON.parse(await auth("signup", ["bench_auth_" + stamp, "pw" + stamp]));
  const s = await connect();
  await s.ask("Login", [acc[0], acc[1], 1]);
  await s.ask("PlayerInfo", []);

  const rtts = [];
  let stop = false;
  const probe = (async () => {
    while (!stop) {
      const r = await s.ask("ChapterInfo", []);
      if (r) rtts.push(r.ms);
      await sleep(50);
    }
  })();

  await sleep(500);                    // RTT lúc rảnh (không có /auth)
  const idle = rtts.slice();
  const t0 = Date.now();
  // N lượt đăng ký DỒN CÙNG LÚC: mỗi lượt băm mật khẩu một lần.
  await Promise.all(Array.from({ length: N }, (_, i) => auth("signup", ["bench_burst_" + stamp + "_" + i, "pw" + stamp])));
  const authMs = Date.now() - t0;
  await sleep(300);
  stop = true;
  await probe;
  const burst = rtts.slice(idle.length);
  const sort = (a) => a.slice().sort((x, y) => x - y);
  const si = sort(idle), sb = sort(burst);
  console.log("N =", N, "lượt /auth ×", authMs, "ms (≈", (authMs / N).toFixed(1), "ms/lượt)");
  console.log("RTT lúc rảnh : n=" + si.length, "p50", pct(si, 50).toFixed(2), "p95", pct(si, 95).toFixed(2), "max", (si[si.length - 1] || 0).toFixed(2), "ms");
  console.log("RTT trong lúc /auth dồn: n=" + sb.length, "p50", pct(sb, 50).toFixed(2), "p95", pct(sb, 95).toFixed(2), "max", (sb[sb.length - 1] || 0).toFixed(2), "ms");
  const ok = pct(sb, 95) < 50;
  console.log((ok ? "PASS  " : "FAIL  ") + "p95 RTT khi có " + N + " lượt /auth dồn < 50 ms");
  s.ws.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error("CRASH " + (e && e.stack || e)); process.exit(2); });
