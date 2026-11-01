// T3q35 / T3q3 regression: "đang ở trạng thái khác thì không vào được màn / không đánh được trận".
// The reported situations, over WebSocket like the client:
//   1. mở một trận rồi RỚT MẠNG (đóng socket)    -> đăng nhập lại, mọi chế độ khác vẫn vào được, phiên
//      trận cũ không kết thúc được nữa (không thưởng 2 lần, không báo "Phiên chiến đấu không hợp lệ" khi
//      vào trận mới);
//   2. đang ở trong một phòng RAID rồi rớt mạng   -> lần sau RaidCreate không bị chặn bởi phòng cũ;
//   3. đã đánh hết 5 lượt Đấu Trường hôm nay      -> sang ngày mới (mock 05:00, hook /__tick) đánh lại được;
//   4. đã mua hết lượt goods2 hôm nay            -> sang ngày mới mua lại được;
//   5. cờ gamePlayer.isFighting của client hạ ở mọi đường kết thúc trận (kiểm tĩnh trong
//      tools/state_audit.js — test này chỉ nhắc lại để đọc báo cáo).
// Bảng đầy đủ (mọi trạng thái × mọi đường thoát × mọi chế độ) nằm ở tools/state_audit.js (regress).
const path = require("path");
const ARENA = require("../arena_foe");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const URL = "ws://127.0.0.1:" + PORT + "/rpc";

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
  const ws = new WebSocket(URL);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].includes(pkg.func_name)) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  ws.on("error", () => {});
  return new Promise((res) => ws.on("open", () => res({
    ws,
    ask: (fn, params, ms) => new Promise((res2) => {
      const t = setTimeout(() => { pending = null; res2({ timeout: true, func_name: fn }); }, ms || 4000);
      pending = (pkg) => { clearTimeout(t); res2(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params: params === undefined ? [] : params }));
    }),
  })));
}
const err = (pkg) => !!(pkg && pkg.error);
const signOf = (pkg) => (pkg && pkg.data && pkg.data.sign) || null;

(async () => {
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const name = "t3q3_" + stamp, pw = "pw" + stamp;
  let acc = await auth("signup", [name, pw]);
  let c = await connect();
  let r = await c.ask("Login", [acc[0], acc[1], 1]);
  check(!!(r.data && r.data.player_id), "đăng nhập tài khoản mới");

  // ---- 1. rớt mạng giữa trận ----
  const s1 = signOf(await c.ask("BeforeFight", [50011, 1, "10070"]));
  check(!!s1, "mở trận ải thường (có phiên)");
  c.ws.close();
  await new Promise((res) => setTimeout(res, 250));
  acc = await auth("signin", [name, pw]);
  c = await connect();
  r = await c.ask("Login", [acc[0], acc[1], 1]);
  check(!!(r.data && r.data.player_id), "rớt mạng rồi đăng nhập lại được");
  r = await c.ask("AfterFight", [s1, 1, 3]);
  check(err(r), "phiên trận của lần rớt mạng không kết thúc được nữa (" + ((r.error || {}).msg || "") + ")");
  if (err(r)) check(/[àáảãạăâđêôơư]/i.test(String(r.error.msg || "")), "lỗi phiên trận là câu tiếng Việt, không phải mã lạ");
  const other = await c.ask("BeforeTowerFight", [""]);
  check(!err(other) && !!signOf(other), "sau khi rớt mạng vẫn vào được chế độ khác (tháp)");
  if (signOf(other)) await c.ask("AfterTowerFight", [signOf(other), {}]);

  // ---- 2. đang ở trong phòng raid rồi rớt mạng ----
  r = await c.ask("RaidCreate", [1]);
  check(!!(r.data && r.data.room), "tạo phòng Raid (đang ở trạng thái 'trong phòng')");
  c.ws.close();
  await new Promise((res) => setTimeout(res, 250));
  acc = await auth("signin", [name, pw]);
  c = await connect();
  await c.ask("Login", [acc[0], acc[1], 1]);
  const info = await c.ask("RaidInfo", []);
  check(!(info.data && info.data.room), "sau khi rớt mạng, phòng Raid cũ đã được dọn (room = " + JSON.stringify((info.data || {}).room) + ")");
  r = await c.ask("RaidCreate", [1]);
  check(!err(r), "vào lại phòng Raid được, không bị chặn bởi phòng cũ (" + ((r.error || {}).msg || "ok") + ")");
  await c.ask("RaidLeave", []);

  // ---- 3 + 4. hết lượt hôm nay -> sang ngày mới dùng lại được ----
  // #47: ArenaFight kiểm đối thủ THẬT trong bảng xếp hạng và tiêu 1 lượt + đặt CD 600 s. Đối thủ lấy từ
  // MatchFighters như client: từ T12 (arena_ladder.js) NPC = 900000+hạng và hạng thấp có thể đã có người
  // thật giữ, nên id 900001 không phải lúc nào cũng tồn tại.
  // Luật "đối thủ đấu trường" nằm MỘT chỗ: work/tools/arena_foe.js (MatchFighters như client).
  const foeId = await ARENA.foeId((cmd, params) => c.ask(cmd, params));
  await c.ask("ArenaFight", [foeId, 1, "", "", 1]);
  await c.ask("BuyGoods2", [1001]);
  const used = Number((((await c.ask("ArenaInfo", [])).data) || {}).fightCount) || 0;
  const bought = Number((((await c.ask("DailyGet", ["PLAYER_GOODS2_COUNT_ID_1001"])).data) || {}).value) || 0;
  check(used > 0, "đã dùng lượt Đấu Trường hôm nay (fightCount=" + used + ")");
  const tomorrow = Math.floor(Date.now() / 1000) + 24 * 3600;
  const tick = await new Promise((res) => http.get("http://127.0.0.1:" + PORT + "/__tick?now=" + tomorrow, (x) => {
    let d = ""; x.on("data", (ch) => (d += ch)); x.on("end", () => res(d));
  }).on("error", () => res(null)));
  check(!!tick, "gọi được mốc thời gian /__tick (mock chạy MOCK_TEST=1)");
  const afterUsed = Number((((await c.ask("ArenaInfo", [])).data) || {}).fightCount) || 0;
  check(afterUsed === 0, "sang ngày mới lượt Đấu Trường đã đánh về 0 (" + used + " -> " + afterUsed + ")");
  if (bought > 0) {
    const afterBought = Number((((await c.ask("DailyGet", ["PLAYER_GOODS2_COUNT_ID_1001"])).data) || {}).value) || 0;
    check(afterBought === 0, "sang ngày mới bộ đếm mua goods2 về 0 (" + bought + " -> " + afterBought + ")");
  }
  c.ws.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL " + ((e && e.stack) || e)); process.exit(1); });
