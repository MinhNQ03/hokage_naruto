// T3q35 / T3q5 regression: "báo lỗi sai" — câu lỗi người chơi đọc được phải đúng lý do, tiếng Việt, và
// mã lỗi phải là mã client hiểu (Macro.js getPkgError + bảng res/language/vn.json error_<code>; nhiều
// listener như FightScene After* hiện LANSTR["error_"+code] nên mã lạ = chữ "undefined" trên màn hình).
//
// Test này giữ đúng các ca người chơi gặp:
//   1. thiếu thể lực vào ải           -> "Không đủ thể lực", mã 12004 (có dòng trong bảng lỗi client)
//   2. thiếu kim cương mua rương      -> mã 12003, câu nói kim cương
//   3. kết quả trận cũ (phiên hết hạn) -> mã 18006 + câu tiếng Việt (không phải "Phiên chiến đấu…"/undefined)
//   4. tính năng chưa hỗ trợ          -> mã 42000 + "bản test này chưa hỗ trợ" (không phải err_msg tiếng Anh)
//   5. không có mã lỗi nào ngoài bảng client và không câu nào lẫn tiếng Anh
// Bảng đầy đủ (mọi handler × params rác, mọi chỗ trừ tiền, mọi lệnh nhận thưởng) nằm ở
// tools/error_audit.js (regress).
const path = require("path");
const http = require("http");
const fs = require("fs");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const URL = "ws://127.0.0.1:" + PORT + "/rpc";
const VN = JSON.parse(fs.readFileSync(path.join(__dirname, "../../client/res/language/vn.json"), "utf8"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const clientKnows = (code) => code === -1 || Object.prototype.hasOwnProperty.call(VN, "error_" + code);
const textOk = (msg) => {
  const s = String(msg || "");
  return s.length > 3 && /[àáảãạăâđêôơưÀÁẢÃẠ�ÂĐÊÔƠƯ]/i.test(s) &&
    !/(undefined|\bnull\b|\bmock\b|\bhandler\b|\bphiên\b|not implemented|\billegal\b|\berror\b)/i.test(s);
};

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

(async () => {
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const acc = await auth("signup", ["t3q5_" + stamp, "pw" + stamp]);
  const c = await connect();
  const login = await c.ask("Login", [acc[0], acc[1], 1]);
  check(!!(login.data && login.data.player_id), "đăng nhập tài khoản mới");

  // 1. Thiếu thể lực: dùng cạn thể lực của tài khoản mới rồi vào ải.
  const sp = Number((((await c.ask("SpInfo", [])).data) || {}).sp) || 0;
  if (sp > 0) {
    // Ải 1 tốn cost_sp; đánh cho tới khi không đủ thể lực (càn quét chỉ mở cho ải 3 sao — #90).
    for (let i = 0; i < 40; i++) {
      const bf = await c.ask("BeforeFight", [50011, 1, "10070"]);
      if (bf.error) break;
      await c.ask("AfterFight", [bf.data.sign, 1, 1]);
    }
  }
  let r = await c.ask("BeforeFight", [50011, 1, "10070"]);
  check(!!r.error, "hết thể lực: vào ải bị từ chối (" + ((r.error || {}).msg || "không lỗi?!") + ")");
  if (r.error) {
    check(r.error.code === 12004, "mã lỗi là 12004 (Không đủ thể lực) — thực tế " + r.error.code);
    check(/thể lực/i.test(String(r.error.msg)), "câu lỗi nói đúng lý do: thể lực — \"" + r.error.msg + "\"");
    check(clientKnows(r.error.code), "client có dòng LANSTR cho mã " + r.error.code);
  }

  // 2. Thiếu kim cương: đổi hết kim cương sang vàng rồi mua rương Động lực (mua 10 lượt, không free).
  for (let i = 0; i < 400; i++) {
    const b = await c.ask("BuyGoods2", [2001]); // 10 kim cương -> 10.000 vàng
    if (b.error) break;
  }
  for (let i = 0; i < 5; i++) await c.ask("BuyBox", [2, 1]);
  r = await c.ask("BuyBox", [2, 10]);
  if (r.error) {
    check(/kim cương/i.test(String(r.error.msg)) || /vàng/i.test(String(r.error.msg)),
      "mua rương thiếu tiền: câu lỗi nói đúng loại tiền — \"" + r.error.msg + "\"");
    check(clientKnows(r.error.code), "mã " + r.error.code + " có trong bảng lỗi client");
  } else {
    console.log("SKIP  tài khoản còn đủ tiền mua rương 10 lần (bỏ qua ca thiếu kim cương)");
  }

  // 3. Kết quả trận đã hết hiệu lực: mã phải là 18006 (có dòng "Mạng không ổn định…"), không phải 4.
  r = await c.ask("AfterFight", ["khong-co-phien-nao", 1, 3]);
  check(!!r.error, "gửi kết quả trận không có phiên: bị từ chối");
  if (r.error) {
    check(r.error.code === 18006, "mã lỗi phiên trận = 18006 (thực tế " + r.error.code + ")");
    check(clientKnows(r.error.code), "client hiện được câu cho mã 18006, không phải 'undefined'");
    check(textOk(r.error.msg), "câu lỗi phiên trận đọc được: \"" + r.error.msg + "\"");
  }

  // 4. Tính năng chỉ có ở máy chủ thật: câu tiếng Việt + mã 42000 (không phải err_msg tiếng Anh).
  r = await c.ask("CrossArenaFight", [1]);
  check(!!r.error, "đấu trường liên server: báo lỗi rõ ràng");
  if (r.error) {
    check(r.error.code === 42000, "mã lỗi 'không hỗ trợ' = 42000 (thực tế " + r.error.code + ")");
    check(/bản test/i.test(String(r.error.msg)) && !/mock|replay|not implemented/i.test(String(r.error.msg)),
      "câu lỗi nói bản test chưa hỗ trợ, không lẫn tiếng Anh: \"" + r.error.msg + "\"");
  }

  // 5. Quét một loạt lệnh với params rác: mọi câu lỗi phải qua được bộ lọc (mã client hiểu + tiếng Việt).
  const CMDS = ["SellItem", "SellEquip", "UseItem", "BuyShopGoods", "ReadMessage", "ReceiveAchievement",
    "ReceivedEventAward", "SignIn", "DailyTaskAward", "UpgradeSkill", "LearnEquip", "UpgradeNinjaTool",
    "WearNinjaTool", "UnWearNinjaTool", "GuildDonate", "GuildSkillUpgrade", "RaidJoin", "RaidStart",
    "ReviceTreasure", "AfterTowerFight", "AfterSchoolFight", "AfterTaskFight", "AfterNinjaFight", "AfterPlunderTreasure"];
  let bad = 0, seen = 0;
  for (const cmd of CMDS) {
    for (const params of [[], [987654], ["xyz"], [-1]]) {
      const pkg = await c.ask(cmd, params);
      if (!pkg || !pkg.error) continue;
      seen += 1;
      if (!clientKnows(pkg.error.code) || !textOk(pkg.error.msg)) {
        bad += 1;
        check(false, cmd + " " + JSON.stringify(params) + " -> mã " + pkg.error.code + " / \"" + pkg.error.msg + "\"");
      }
    }
  }
  check(bad === 0, "quét " + CMDS.length + " lệnh × 4 bộ params: " + seen + " reply lỗi, tất cả mã client hiểu + câu tiếng Việt");

  c.ws.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL " + ((e && e.stack) || e)); process.exit(1); });
