// T17 (#142, #143, #144) — ba lỗi người chơi báo.
//
// #142 "18:09 giờ VN bấm nhận ramen khung 18:00-20:00 mà server báo chưa tới khung giờ":
//   gốc ở `server/side_effects.js` `staminaWindow` (và MỌI `getHours/setHours` phía server: reset 05:00,
//   thư hạng Đấu trường, tuần Tháp, bang chiến, "hôm nay" của điểm danh) đọc giờ của TIẾN TRÌNH, mà VPS chạy
//   UTC ⇒ lệch 7 tiếng so với client (`MissionMain.js:202` tính theo `Cache.timezoneOffset` = `offset`
//   25200 server trả ở `rpc_handlers.js` `Time`). Nay `server/vn_time.js` pin `process.env.TZ` ngay khi
//   nạp, và được require ở đầu `index.js` + mọi module đọc đồng hồ.
//   ĐỐI CHỨNG ÂM của phần này: mock spawn với `TZ=UTC` bên ngoài, và một tiến trình `TZ=UTC` KHÔNG nạp
//   vn_time (mô phỏng code cũ) phải ra GIỜ UTC ⇒ rơi ngoài khung 18:00-20:00 (tức bug cũ tái hiện).
//   Kèm #142b: chuỗi ngôn ngữ có "% s" ⇒ `cc.formatStr` không thay (`client MissionMain.js:210,224,235`).
//
// #143 "cho thuê lính": `SetHire` giãn cách 30 phút giữa hai lần phái ⇒ không phái được đủ slot.
//   Nay bỏ giãn cách (vẫn giữ trần slot `2 + vip/5` và luật "gọi về sau 30 phút" của RemoveHire).
//
// #144 "chặn chat": A chặn B thì A không thấy tin của B ở Thế giới / Bang hội / Liên SV, cả lịch sử
//   lẫn push; bỏ chặn thì thấy lại. Lọc ở `server/chat_store.js` (history/lsvHistory + mọi đường push).
//
// Chạy: MOCK_PORT=42000 PGDATABASE=ninja_test TEST_SCHEMA_PREFIX=j96 node work/tools/tests/t17_tz_hire_block.js
const path = require("path");
const fs = require("fs");
const http = require("http");
const { spawn, execFileSync } = require("child_process");

const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client")); // client WS dùng chung (khớp reply theo func_name)
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const CLIENT = path.join(ROOT, "client/src");
const PORT = PORTS.mockPort(33, "T17_MOCK_PORT");
if (!/_test$/.test(String(process.env.PGDATABASE || "ninja_test"))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
const SCHEMA = String(process.env.T17_SCHEMA || PORTS.schema("t17")).toLowerCase();
process.env.PGDATABASE = PORTS.testDatabase(process.env.PGDATABASE || "ninja_test");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { Client: Pg } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));

let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const errText = (r) => (errOf(r) ? "error " + errOf(r).code + " " + errOf(r).msg : "ok");

// ---------------------------------------------------------------------------------------------
// Hạ tầng (giống tests/t15c_hire_busy.js): schema riêng + admin console + mock
// ---------------------------------------------------------------------------------------------
function pgClient(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new Pg(cfg);
}
async function sql(text, params, schema) {
  const c = pgClient(schema);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE, PGOPTIONS: process.env.PGOPTIONS }, extra);

let mock = null;
// `extraEnv` dùng để đặt TZ=UTC bên ngoài (đối chứng âm #142): server vẫn phải ra giờ VN.
async function startMock(extraEnv) {
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: env(Object.assign({ MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "0", MOCK_LOG_CMDS: "0" }, extraEnv || {})),
    cwd: SERVER, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (b) => (log += String(b)));
  child.stderr.on("data", (b) => (log += String(b)));
  for (let i = 0; i < 120; i += 1) {
    await sleep(150);
    if (child.exitCode !== null) throw new Error("mock của test thoát sớm (exit " + child.exitCode + "): " + log.slice(-500));
    const ok = await new Promise((res) => {
      const r = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=get_server_list", method: "POST" }, (x) => { x.resume(); res(true); });
      r.on("error", () => res(false));
      r.end("[]");
    });
    if (ok) return child;
  }
  throw new Error("mock không lên: " + log.slice(-500));
}
async function stopMock(child) {
  if (!child) return;
  try { await fetch("http://127.0.0.1:" + PORT + "/__shutdown"); } catch (e) { /* đã tắt */ }
  await new Promise((res) => { child.once("exit", res); setTimeout(res, 5000); });
}
async function authApi(api, body) {
  const r = await fetch("http://127.0.0.1:" + PORT + "/auth?api=" + api, { method: "POST", body: JSON.stringify(body) });
  return r.json();
}
async function call(c, name, params) {
  const r = await c.ask(name, params || []);
  return { data: D(r), error: errOf(r), raw: r };
}
async function newPlayer(tag) {
  const stamp = Date.now() + "" + Math.floor(Math.random() * 1e5);
  const user = "t17_" + tag + "_" + stamp;
  const pw = "pw_" + stamp;
  const up = await authApi("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const c = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const login = await call(c, "Login", [up[0], up[1], 1]);
  if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
  await call(c, "PlayerInfo", []);
  return { c, me: Number(login.data.player_id), user, pass: pw, acc: up[0] };
}
const attrOf = async (p) => D(await p.c.ask("PlayerInfo", [])).player_attr || {};
const heroMap = async (p) => D(await p.c.ask("GetHeros", [])).heros || {};
let adminId = 0;
// GM console "Tiền & Thể lực" — đường có sẵn để dựng cấp đội 30 (tạo bang) và VIP 5 (trần 3 slot lính).
async function gm(p, body) {
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  const out = await adjust.adjust({
    params: [p.me], body: Object.assign({ reason: "T17: dựng trạng thái để kiểm #142/#143/#144" }, body),
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  for (let i = 0; i < 40; i += 1) {
    const a = await attrOf(p);
    if ((body.level === undefined || Number(a.team_lv) === Number(out.character && out.character.level))
      && (body.vip === undefined || Number(a.vip_lv) === Number(out.character && out.character.vip_lv))) break;
    await sleep(150);
  }
  return out;
}
// Push trong bộ nhớ client WS: `pushes` giữ mọi gói KHÔNG khớp ai (push thật của server).
const pushesOf = (p) => p.c.pushes.filter((x) => x && x.func_name === "Chat").map((x) => x.data && x.data.chat).filter(Boolean);
const rowsWith = (rows, id, msg) => (rows || []).filter((r) => Number(r.player_id) === Number(id) && (!msg || String(r.msg) === msg));
const lsvRows = async (p) => D(await p.c.ask("LsvChatHistory", [])).chats || [];
const histRows = async (p, type) => D(await p.c.ask("ChatMessage", [type])).chats || [];

// ---------------------------------------------------------------------------------------------
(async () => {
  console.log("== T17 #142/#143/#144 — mock=" + PORT + " schema=" + SCHEMA + " (mock spawn TZ=UTC) ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE", [], null);
  await sql("CREATE SCHEMA " + SCHEMA, [], null);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000, cwd: REPO });
  const adminUser = "t17_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t17-owner-pass" }), encoding: "utf8", timeout: 60000, cwd: REPO,
  });
  adminId = Number((await sql("select id from admin_users where username=$1", [adminUser]))[0].id);
  mock = await startMock({ TZ: "UTC" });   // #142: VPS chạy UTC — mock phải vẫn tính giờ VN

  try {
    // ================================================================== #142 — đồng hồ giờ VN
    // Mốc "18:09 giờ VN hôm nay" = 11:09 UTC (đúng ca người chơi báo).
    const vnNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const todayVN = Date.UTC(vnNow.getFullYear(), vnNow.getMonth(), vnNow.getDate());
    // mốc VN → epoch: trừ 7 tiếng ra UTC, rồi đổi ms→giây (Date.UTC trả MILI-giây).
    const vnSec = (h, m) => Math.floor((todayVN + (h * 3600 + m * 60 - 7 * 3600) * 1000) / 1000);
    const at1809 = vnSec(18, 9);
    const at0430 = vnSec(4, 30);
    const at0530 = vnSec(5, 30);

    // Tiến trình `TZ=UTC` nạp server/side_effects.js (⇒ vn_time pin TZ) — bug cũ trả null ở đây.
    const probe = (code) => execFileSync(process.execPath, ["-e", code], {
      env: env({ TZ: "UTC" }), encoding: "utf8", cwd: ROOT,
    }).trim();
    const fixed = JSON.parse(probe(`
      const SIDE = require(${JSON.stringify(path.join(SERVER, "side_effects.js"))});
      const w = SIDE.staminaWindow(${at1809});
      // Mốc giờ phát thư hạng Đấu trường đọc TỪ server (luật chủ game 2/11: 20:00 giờ VN) — test không
      // viết cứng giờ, để đổi luật chỉ sửa ARENA_MAIL_HOUR.
      const MAIL_HOUR = SIDE.ARENA_MAIL_HOUR;
      const base = new Date(${at1809} * 1000);
      const at = (h, m) => Math.floor(new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0).getTime() / 1000);
      console.log(JSON.stringify({
        tz: process.env.TZ, hour: new Date(${at1809} * 1000).getHours(),
        win: w && w.key, sp: w && w.sp,
        dayEarly: SIDE.dayKey(${at0430}), dayLate: SIDE.dayKey(${at0530}),
        mailHour: MAIL_HOUR,
        mailPrev: SIDE.arenaMailDay(at(MAIL_HOUR - 1, 30)),
        mailNow: SIDE.arenaMailDay(at(MAIL_HOUR, 30)),
      }));`));
    check(fixed.tz === "Asia/Ho_Chi_Minh" && fixed.hour === 18,
      "A1 tiến trình `TZ=UTC` nạp side_effects: 18:09 VN vẫn là 18h (TZ=" + fixed.tz + ", getHours=" + fixed.hour + ")");
    check(fixed.win === "18" && fixed.sp === 60,
      "A2 staminaWindow(18:09 VN) = khung 18:00-20:00 / 60 thể lực (thực ra: " + JSON.stringify(fixed.win) + "/" + fixed.sp + ")");
    check(fixed.dayEarly !== fixed.dayLate,
      "A3 mốc reset ngày 05:00 là giờ VN (04:30 ⇒ " + fixed.dayEarly + ", 05:30 ⇒ " + fixed.dayLate + ")");
    check(fixed.mailHour === 20 && fixed.mailPrev !== fixed.mailNow,
      "A4 mốc thư hạng Đấu trường " + fixed.mailHour + ":00 (luật chủ game 2/11) là giờ VN: " +
      (fixed.mailHour - 1) + ":30 ⇒ kỳ hôm trước " + fixed.mailPrev + ", " + fixed.mailHour + ":30 ⇒ kỳ hôm nay " + fixed.mailNow);

    // ĐỐI CHỨNG ÂM: cùng mốc, tiến trình `TZ=UTC` KHÔNG nạp vn_time = code cũ ⇒ 11h ⇒ ngoài khung.
    const old = JSON.parse(probe(`
      const h = new Date(${at1809} * 1000).getHours();
      const inWin = (h >= 12 && h < 14) || (h >= 18 && h < 20) || (h >= 21);
      console.log(JSON.stringify({ hour: h, inWin }));`));
    check(old.hour === 11 && old.inWin === false,
      "A5 đối chứng âm (code cũ, không pin TZ): 18:09 VN bị đọc thành " + old.hour + "h ⇒ NGOÀI khung (bug #142 tái hiện)");

    // E2E: mock đang chạy với TZ=UTC. `Time` trả offset 25200 (Cache.js:264) và quyết định khung thể lực
    // của server phải khớp GIỜ VN của chính lúc chạy test (không phụ thuộc giờ máy test).
    const A = await newPlayer("a");
    const time = D(await A.c.ask("Time", []));
    check(Number(time.offset) === 25200,
      "A6 Time.offset = 25200 (7 tiếng — Cache.js:264 dùng để tính giờ VN ở client): " + time.offset);
    const vnHour = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hour12: false }));
    const inWindow = (vnHour >= 12 && vnHour < 14) || (vnHour >= 18 && vnHour < 20) || (vnHour >= 21);
    const spBefore = Number((await attrOf(A)).sp);
    const claim = await call(A.c, "DailyTaskAward", [12]);
    const spAfter = Number((await attrOf(A)).sp);
    if (inWindow) {
      check(!claim.error && spAfter > spBefore,
        "A7 giờ VN hiện tại " + vnHour + "h ∈ khung ⇒ nhận thể lực THÀNH CÔNG (thể lực " + spBefore + "→" + spAfter + ")"
        + (claim.error ? " · " + errText(claim) : ""));
    } else {
      check(!!claim.error && /chưa tới khung giờ/.test(String(claim.error.msg)) ,
        "A7 giờ VN hiện tại " + vnHour + "h ∉ khung ⇒ server từ chối đúng lý do (" + errText(claim) + ")");
    }

    // #142b: chuỗi ngôn ngữ "% s" — 3 chỗ formatStr phải tự đổi về "%s" trước khi format.
    const mm = fs.readFileSync(path.join(CLIENT, "modules/honor/MissionMain.js"), "utf8");
    const badFormat = mm.split("\n").filter((l) => /formatStr\(LANSTR\.MissionMain_intro0[123]/.test(l));
    const goodFormat = mm.split("\n").filter((l) => /formatStr\(String\(LANSTR\.MissionMain_intro0[123]\)\.replace\(\/%/.test(l));
    check(badFormat.length === 0 && goodFormat.length === 3,
      "A8 MissionMain.js: cả 3 câu \"Nhận % s thể lực\" đổi \"% s\"→\"%s\" ngay trước formatStr (còn "
      + badFormat.length + " chỗ cũ / " + goodFormat.length + " chỗ mới)");

    // ================================================================== #143 — phái lính
    const B = await newPlayer("b");
    await gm(A, { level: 29 });   // tạo bang cần cấp đội 30 (CreateGroup)
    await gm(B, { level: 29 });
    for (const box of [1, 2]) { await call(A.c, "BuyBox", [box, 1]); await call(B.c, "BuyBox", [box, 1]); }
    const aHeroes = Object.keys(await heroMap(A)).map(Number);
    // VIP về 0 trước ⇒ trần slot = 2 + floor(0/5) = 2; sau đó nâng lên 5 ⇒ trần 3. Tài khoản mới của bản
    // test đã có sẵn VIP nên phải đặt DELTA theo giá trị đang có, không đặt tuyệt đối.
    const vipNow = Number((await attrOf(A)).vip_lv) || 0;
    if (vipNow) await gm(A, { vip: -vipNow });
    const vipA = Number((await attrOf(A)).vip_lv) || 0;
    check(vipA === 0 && aHeroes.length >= 3,
      "B1 dựng trạng thái: A VIP " + vipA + " (trần 2 slot), A có " + aHeroes.length + " ninja");

    const created = await call(A.c, "CreateGroup", ["BangT17", 20806]);
    const groupId = Number((D(await A.c.ask("PlayerGroupInfo", [])).playerGroup || {}).group_id);
    await call(B.c, "ApplyGroup", [groupId]);
    const approved = await call(A.c, "AduitGroupApplyLog", [B.me, 1]);
    check(!created.error && !approved.error && groupId > 0,
      "B2 tạo bang + B vào cùng bang (group_id=" + groupId + ")" + (created.error ? " · " + errText(created) : ""));

    const h1 = await call(A.c, "SetHire", [aHeroes[0]]);
    const h2 = await call(A.c, "SetHire", [aHeroes[1]]);
    const capped = await call(A.c, "SetHire", [aHeroes[2]]);
    check(!h1.error && !h2.error,
      "B3 phái 2 lính LIỀN NHAU đều được ở trần 2 (bỏ giãn cách 30 phút): " + [h1, h2].map(errText).join(" | "));
    check(!!capped.error && /lính/.test(String(capped.error.msg)) && !/30 phút/.test(String(capped.error.msg)),
      "B4 vẫn GIỮ trần slot perPlayer: lính thứ 3 khi trần 2 bị từ chối vì TRẦN, không phải vì giãn cách ("
      + errText(capped) + ")");
    await gm(A, { vip: 5 });   // VIP 5 ⇒ trần 3
    const vipAfter = Number((await attrOf(A)).vip_lv) || 0;
    const h3 = await call(A.c, "SetHire", [aHeroes[2]]);
    const mineA = (await call(A.c, "GetPlayerHires", [])).data.hires || [];
    check(!h3.error && mineA.length === 3,
      "B5 VIP " + vipAfter + " ⇒ trần 3: phái tiếp lính thứ 3 NGAY được, GetPlayerHires có "
      + mineA.length + " lính (3 lần phái trong vài giây)" + (h3.error ? " · " + errText(h3) : ""));
    const early = await call(A.c, "RemoveHire", [aHeroes[0]]);
    check(!!early.error && /30 phút/.test(String(early.error.msg)),
      "B6 vẫn GIỮ luật \"gọi về sau 30 phút\": RemoveHire ngay bị từ chối (" + errText(early) + ")");

    // ================================================================== #144 — chặn chat
    const C = await newPlayer("c");
    const wB1 = "t17-world-B-truoc-chan";
    const gB1 = "t17-guild-B-truoc-chan";
    const lB1 = "t17-lsv-B-truoc-chan";
    await sleep(200);
    const pushBefore = pushesOf(A).length;
    await call(B.c, "Chat", [0, "", 0, wB1, 0]);
    await call(B.c, "Chat", [-1, "", 0, gB1, 0]);
    await call(B.c, "LsvChatSend", [lB1, 0]);
    await call(C.c, "Chat", [0, "", 0, "t17-world-C", 0]);
    await sleep(500);
    const pushed = pushesOf(A).slice(pushBefore).map((r) => String(r.msg));
    check(rowsWith(await histRows(A, 0), B.me, wB1).length === 1
      && rowsWith(await histRows(A, -1), B.me, gB1).length === 1
      && rowsWith(await lsvRows(A), B.me, lB1).length === 1,
      "C1 (trước khi chặn) A thấy tin của B ở Thế giới + Bang hội + Liên SV");
    check(pushed.includes(wB1) && pushed.includes(gB1),
      "C2 (trước khi chặn) A nhận PUSH Chat của B (Thế giới + Bang hội): " + JSON.stringify(pushed));

    const blk = await call(A.c, "AddBlack", [B.me, 10010, 1, "B-T17"]);
    check(!blk.error, "C3 A chặn B (AddBlack) thành công" + (blk.error ? " · " + errText(blk) : ""));

    const worldAfter = await histRows(A, 0);
    const guildAfter = await histRows(A, -1);
    const lsvAfter = await lsvRows(A);
    check(rowsWith(worldAfter, B.me).length === 0,
      "C4 lịch sử THẾ GIỚI của A không còn dòng nào của B (còn " + rowsWith(worldAfter, B.me).length + ")");
    check(rowsWith(guildAfter, B.me).length === 0,
      "C5 lịch sử BANG HỘI của A không còn dòng nào của B (còn " + rowsWith(guildAfter, B.me).length + ")");
    check(rowsWith(lsvAfter, B.me).length === 0,
      "C6 lịch sử LIÊN SV của A không còn dòng nào của B (còn " + rowsWith(lsvAfter, B.me).length + ")");
    check(rowsWith(worldAfter, C.me).length === 1,
      "C7 đối chứng: tin của người KHÁC (C) vẫn hiện với A — không lọc quá tay");

    const wB2 = "t17-world-B-sau-chan";
    const gB2 = "t17-guild-B-sau-chan";
    const lB2 = "t17-lsv-B-sau-chan";
    const pushMark = pushesOf(A).length;
    const worldDelta = A.c.packets.length;
    await call(B.c, "Chat", [0, "", 0, wB2, 0]);
    await call(B.c, "Chat", [-1, "", 0, gB2, 0]);
    await call(B.c, "LsvChatSend", [lB2, 0]);
    await sleep(500);
    const pushedAfter = pushesOf(A).slice(pushMark).map((r) => String(r.msg));
    check(!pushedAfter.includes(wB2) && !pushedAfter.includes(gB2),
      "C8 A KHÔNG nhận push tin mới của B (Thế giới + Bang hội): " + JSON.stringify(pushedAfter));
    check(A.c.packets.slice(worldDelta).filter((p) => p.func_name === "Chat").length === 0,
      "C9 A không nhận BẤT KỲ gói `Chat` nào sau khi chặn");
    const lsvNow = await lsvRows(A);
    check(rowsWith(lsvNow, B.me, lB2).length === 0,
      "C10 Liên SV (client hỏi lại mỗi 2 s) không trả tin mới của B");

    // B chặn A nữa (hai chiều): A không thấy B, B không thấy A.
    await call(B.c, "AddBlack", [A.me, 10010, 1, "A-T17"]);
    check(rowsWith(await histRows(B, 0), A.me).length === 0,
      "C11 chặn NGƯỢC LẠI cũng đúng: B không thấy dòng nào của A (mỗi người lọc theo danh sách của mình)");

    // Bỏ chặn ⇒ thấy lại (tin cũ vẫn nằm trong kho).
    await call(A.c, "RemoveFromBlack", [B.me]);
    const worldBack = await histRows(A, 0);
    const lsvBack = await lsvRows(A);
    check(rowsWith(worldBack, B.me, wB1).length === 1 && rowsWith(worldBack, B.me, wB2).length === 1,
      "C12 bỏ chặn ⇒ A thấy LẠI cả tin CŨ và tin MỚI của B ở Thế giới");
    check(rowsWith(await histRows(A, -1), B.me).length >= 2,
      "C13 bỏ chặn ⇒ Bang hội thấy lại tin của B");
    check(rowsWith(lsvBack, B.me).length >= 2, "C14 bỏ chặn ⇒ Liên SV thấy lại tin của B");

    // Client: bỏ dòng của người vừa chặn khỏi danh sách ĐANG hiện (ChatHeroPopup AddBlack → 3 khung chat).
    const popup = fs.readFileSync(path.join(CLIENT, "modules/chat/ChatHeroPopup.js"), "utf8");
    const world = fs.readFileSync(path.join(CLIENT, "modules/chat/ChatWorldView.js"), "utf8");
    const society = fs.readFileSync(path.join(CLIENT, "modules/chat/ChatSocietyView.js"), "utf8");
    check(/dispatchEvent\("ChatBlackAdded"/.test(popup)
      && /dropChatOfPlayer/.test(world) && /dropChatOfPlayer/.test(society)
      && (world.match(/ChatFilter\.listen\(this\)/g) || []).length === 2,
      "C15 client: AddBlack báo `ChatBlackAdded`, 3 khung chat (Thế giới/Bang hội/Liên SV) bỏ dòng của người vừa chặn");
  } finally {
    await stopMock(mock);
    mock = null;
  }

  console.log("== T17: PASS " + passes + " / FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL  ngoại lệ: " + (e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  if (mock) await stopMock(mock);
  process.exit(1);
});
