// T3q1 — bug class "văng game / crash khi reply sai dạng hoặc lệnh có tham số lạ".
//
// Người chơi thấy: bấm một nút (quay vòng quay, mở khoá ninja, equip x10, vào ải) là game văng.
// Ba tầng gây ra hành vi đó, mỗi tầng đều phải kiểm cho MỌI lệnh chứ không phải lệnh đã gặp:
//   1. handler server ném exception với tham số lạ (index.js bắt được, nhưng người chơi nhận
//      "Lỗi máy chủ test: <lệnh>" = lỗi nội bộ, không phải câu tiếng Việt nói đúng chuyện gì);
//   2. reply THIẾU `data` hoặc `data` là null/không phải object — client đọc `data.data.<field>`
//      là TypeError ngay trong listener (EventDispatcher không có try/catch, xem fuzz_client.js);
//   3. lệnh trả lỗi nhưng state đã bị đổi (trừ/cộng một nửa) — người chơi thấy mất đồ mà không có gì.
//
// Cách kiểm (tự LIỆT KÊ, không danh sách chọn tay):
//   · Danh sách lệnh = bảng handler thật của server (rpc_handlers.loadHandlers) ∪ mọi lệnh client
//     gửi (scan_report.json của scan_commands.py) — nên lệnh mới thêm vào cũng tự được kiểm.
//   · Mỗi lệnh gửi qua WebSocket với pin tham số biên: thiếu params, [], [0], [-1], id không tồn
//     tại, "", null, {}, [], true, chuỗi rác, số thực, object thay cho mảng.
//   · FAIL khi: không có reply / nhiều hơn 1 reply (treo client chờ), reply thiếu `data` hoặc
//     `data` null/không phải object, lỗi rỗng/không phải tiếng Việt, lỗi "Lỗi máy chủ test"
//     (handler ném), hoặc lỗi mà state (túi + tiền + ninja) đã đổi, hoặc server chết giữa chừng.
//
// Chạy: MOCK_PORT=8906 node fuzz_audit.js   (regress.sh gọi; exit != 0 khi có FAIL)
// Chi tiết từng ca ghi ra work/tools/reports/T3q17/fuzz_audit.json (bằng chứng, không in hết).
const path = require("path");
const fs = require("fs");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const OUT_DIR = path.join(__dirname, "reports", "T3q17");

// Tham số biên. `undefined` = gói KHÔNG có trường params (client cũ gửi vậy).
const BATTERY = [
  undefined, [], [0], [-1], [99999], [""], ["x", "y"], [null], [{}], [[]], [1, -1], [true],
  [0.5], [Number.MAX_SAFE_INTEGER], ["' OR 1=1 --"], [{ id: -1, count: -1 }], { id: -1 },
];
const CANVAS = /[àáâãèéêìíòóôõùúýăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
// Token lỗi do CHÍNH client định nghĩa (FightScene/Common báo bằng toast riêng), không phải câu
// server nghĩ ra, nên hợp lệ dù không có dấu.
const CLIENT_TOKENS = /^(ERROR_REPLAYDATA|ERROR_\w+)$/;

let fails = 0;
const failDetails = [];
const check = (ok, msg, detail) => {
  if (!ok) {
    fails++;
    failDetails.push(msg + (detail ? " :: " + detail : ""));
    console.log("FAIL  " + msg + (detail ? "  [" + detail + "]" : ""));
  }
};

function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}

// Gọi /auth với body bất kỳ (undefined = body rỗng), trả cả status + text để kiểm JSON hỏng.
function authRaw(api, args) {
  return new Promise((res) => {
    const body = args === undefined ? "" : JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + encodeURIComponent(api), method: "POST", timeout: 5000 }, (r) => {
      let d = ""; r.on("data", (c) => (d += c));
      r.on("end", () => { let j = null; try { j = JSON.parse(d); } catch (e) { j = null; } res({ status: r.statusCode, json: j, text: d }); });
    });
    req.on("error", () => res({ status: 0, json: null, text: "network error" }));
    req.on("timeout", () => { req.destroy(); res({ status: 0, json: null, text: "timeout" }); });
    req.end(body);
  });
}

function ping() {
  return new Promise((res) => {
    const req = http.get({ host: "127.0.0.1", port: PORT, path: "/static/clientConfigData.json", timeout: 1500 }, (r) => {
      r.resume(); res(r.statusCode === 200);
    });
    req.on("error", () => res(false));
    req.on("timeout", () => { req.destroy(); res(false); });
  });
}

// Một kết nối: mỗi lệnh có đúng MỘT slot chờ; push (PlayerAttr/Item/...) vẫn được ghi lại nhưng không
// làm slot kết thúc; socket đóng thì slot đang chờ kết thúc ngay để test không treo.
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const api = { ws, closed: false, pending: null, pushes: [] };
  ws.on("message", (m) => {
    let pkg;
    try { pkg = JSON.parse(m.toString()); } catch (e) { return; }
    api.pushes.push({ name: pkg.func_name, error: !!pkg.error });
    const slot = api.pending;
    if (!slot) return;
    slot.replies.push(pkg);
    if (pkg.func_name === slot.fn) slot.finish();
  });
  ws.on("close", () => {
    api.closed = true;
    const slot = api.pending;
    if (slot) { slot.replies.push({ closed: true }); slot.finish(); }
  });
  api.ask = (fn, params) => new Promise((res) => {
    if (api.closed) return res({ closed: true, replies: [] });
    const slot = { fn, replies: [], done: false };
    slot.finish = () => {
      if (slot.done) return;
      slot.done = true;
      clearTimeout(timer);
      if (api.pending === slot) api.pending = null;
      res({ replies: slot.replies });
    };
    const timer = setTimeout(() => {
      if (api.pending === slot) api.pending = null;
      if (!slot.done) { slot.done = true; res({ timeout: true, replies: slot.replies }); }
    }, 4000);
    api.pending = slot;
    const pkg = params === undefined ? { func_name: fn } : { func_name: fn, params };
    ws.send(JSON.stringify(pkg));
  });
  return new Promise((res) => ws.on("open", () => res(api)));
}

const snapCache = { bag: null };
// Ảnh chụp state nhìn từ client: tiền/thuộc tính + túi (vật phẩm, trang bị, ninja tool) + ninja.
async function snapshot(api) {
  const attr = await api.ask("PlayerInfo", []);
  const bag = await api.ask("BagInfo", []);
  const heros = await api.ask("GetHeros", []);
  const a = (attr.replies.find((r) => r.func_name === "PlayerInfo") || {}).data || {};
  const b = (bag.replies.find((r) => r.func_name === "BagInfo") || {}).data || {};
  const h = (heros.replies.find((r) => r.func_name === "GetHeros") || {}).data || {};
  // BagInfo trả túi dạng OBJECT đánh số (0,1,2… như mảng) — client duyệt bằng for..in. Chuẩn hoá
  // về mảng record để so số lượng từng id.
  const asRows = (v) => (Array.isArray(v) ? v.filter(Boolean) : Object.values(v || {}).filter(Boolean));
  return {
    attr: a.player_attr || {},
    player: a.player || {},
    items: asRows(b.items),
    equip: asRows(b.equip),
    tools: asRows(b.ninja_tools),
    heros: Object.keys(h.heros || {}).length,
  };
}

// Chỉ so phần "của cải": tiền tệ + số lượng vật phẩm/trang bị/tool + số ninja. Thời gian/thể lực
// hồi tự nhiên không tính.
const PURSE = ["gold", "stone", "arena_point", "ninja_point", "dark_arena_point", "group_point", "vip_lv", "team_lv", "team_exp"];
function purseDiff(before, after) {
  const out = [];
  for (const k of PURSE) {
    if (Number(before.attr[k] || 0) !== Number(after.attr[k] || 0)) out.push(k + " " + before.attr[k] + "->" + after.attr[k]);
  }
  const bags = [["items", "item_id"], ["equip", "equip_id"], ["tools", "ninja_tool_id"]];
  for (const [key, idf] of bags) {
    const m0 = new Map((before[key] || []).map((r) => [r[idf], r.amount]));
    const m1 = new Map((after[key] || []).map((r) => [r[idf], r.amount]));
    for (const [id, n] of m1) if (m0.get(id) !== n) out.push(key + "[" + id + "] " + (m0.get(id) || 0) + "->" + n);
    for (const [id, n] of m0) if (!m1.has(id)) out.push(key + "[" + id + "] " + n + "->0");
  }
  if (before.heros !== after.heros) out.push("heros " + before.heros + "->" + after.heros);
  return out;
}

// Câu lỗi hiện cho người chơi phải là tiếng Việt: quét mọi handler + bảng CORE (rpc_handlers) +
// handlers_ext. Bỏ qua console.log/hàng đợi DB (không tới người chơi).
const CANVAS_RE = CANVAS;
function scanMessages() {
  const files = [];
  const dir = path.join(__dirname, "../server/handlers");
  for (const f of fs.readdirSync(dir)) if (f.endsWith(".js")) files.push(path.join(dir, f));
  files.push(path.join(__dirname, "../server/handlers_ext.js"));
  files.push(path.join(__dirname, "../server/index.js"));
  const PATS = [
    /(?:msg|err_msg)\s*:\s*"([^"]{2,160})"/g,
    /\b(?:err|unsupported|growth|reject|bad)\w*\(\s*"([^"]{2,160})"/g,
  ];
  const out = [];
  for (const f of files) {
    const rel = path.relative(path.join(__dirname, "../server"), f);
    const lines = fs.readFileSync(f, "utf8").split("\n");
    lines.forEach((line, i) => {
      if (/(?:console\.(?:log|error|warn)|\[WS\]|\[db\])/.test(line)) return;
      for (const pat of PATS) {
        pat.lastIndex = 0;
        let m;
        while ((m = pat.exec(line))) {
          const msg = m[1];
          if (!/[A-Za-z]/.test(msg)) continue;
          if (CANVAS_RE.test(msg)) continue;
          if (CLIENT_TOKENS.test(msg)) continue;
          out.push({ where: rel + ":" + (i + 1), msg });
        }
      }
    });
  }
  return out;
}

function commandList() {
  const handlers = require(path.join(__dirname, "../server/rpc_handlers")).loadHandlers();
  const names = new Set(Object.keys(handlers));
  try {
    const scan = JSON.parse(fs.readFileSync(path.join(__dirname, "scan_report.json"), "utf8"));
    for (const row of scan) if ((row.sent_from || []).length) names.add(row.cmd);
  } catch (e) {
    console.log("WARN  không đọc được scan_report.json (chạy scan_commands.py trước): " + e.message);
  }
  names.delete("Login"); // Login do index.js xử lý riêng (không nhận params kiểu này)
  return [...names].sort();
}

(async () => {
  if (!(await ping())) { console.log("FAIL  mock không trả lời trên cổng " + PORT); process.exit(1); }
  const stamp = Date.now();
  const acc = await auth("signup", ["t3q1_" + stamp, "pw" + stamp]);
  check(acc && acc[0] >= 1, "tạo được tài khoản test cho fuzz");
  const api = await connect();
  let r = await api.ask("Login", [acc[0], acc[1], 1]);
  check(!(r.replies[0] || {}).error, "Login OK cho tài khoản fuzz");
  await api.ask("SetLastGuide", [12]);

  let cmds = commandList();
  // Lọc khi debug: FUZZ_ONLY='^(BuyBox|UseItem)$' — không dùng trong regress.
  if (process.env.FUZZ_ONLY) {
    const re = new RegExp(process.env.FUZZ_ONLY);
    cmds = cmds.filter((c) => re.test(c));
  }
  console.log("fuzz " + cmds.length + " lệnh × " + BATTERY.length + " bộ tham số biên");
  const evidence = { port: PORT, commands: cmds.length, cases: 0, failures: [] };
  const serverDeath = [];

  for (const cmd of cmds) {
    if (process.env.FUZZ_VERBOSE) console.log("  · " + cmd);
    for (let bi = 0; bi < BATTERY.length; bi++) {
      const params = BATTERY[bi];
      const before = await snapshot(api);
      const res = await api.ask(cmd, params);
      const replies = (res.replies || []).filter((x) => x.func_name === cmd);
      const tag = cmd + " " + JSON.stringify(params);
      evidence.cases++;

      if (res.timeout) {
        check(false, tag + " → không có reply (client treo chờ)", "timeout 4s");
        evidence.failures.push({ cmd, params, kind: "timeout" });
        continue;
      }
      if (replies.length !== 1) {
        check(false, tag + " → " + replies.length + " reply (phải đúng 1)", "client đọc gói lệch");
        evidence.failures.push({ cmd, params, kind: "reply-count", n: replies.length });
        continue;
      }
      const pkg = replies[0];
      // (2) reply phải có data là object — client đọc data.data.<field> ngay khi mở màn.
      if (pkg.data === undefined || pkg.data === null || typeof pkg.data !== "object") {
        check(false, tag + " → reply thiếu data/không phải object", "data=" + JSON.stringify(pkg.data));
        evidence.failures.push({ cmd, params, kind: "bad-data", data: pkg.data === undefined ? "<missing>" : pkg.data });
      }
      const err = pkg.error;
      if (err) {
        const msg = String(err.msg || "");
        if (!msg) {
          check(false, tag + " → lỗi rỗng (không câu tiếng Việt)", JSON.stringify(err));
          evidence.failures.push({ cmd, params, kind: "empty-error", err });
        } else if (Number(err.code) === -1) {
          // index.js dùng code -1 riêng cho "handler ném exception" (câu gửi người chơi vẫn tiếng Việt).
          check(false, tag + " → handler NÉM exception: " + msg, "lỗi nội bộ tới người chơi");
          evidence.failures.push({ cmd, params, kind: "handler-throw", msg });
        } else if (!CANVAS.test(msg) && !CLIENT_TOKENS.test(msg)) {
          check(false, tag + " → lỗi không phải câu tiếng Việt", JSON.stringify(msg));
          evidence.failures.push({ cmd, params, kind: "non-vietnamese", msg });
        }
        // (3) lệnh trả lỗi thì state không được đổi.
        const after = await snapshot(api);
        const diff = purseDiff(before, after);
        if (diff.length) {
          check(false, tag + " → trả lỗi nhưng state đã đổi: " + diff.join(", "), msg);
          evidence.failures.push({ cmd, params, kind: "state-changed-on-error", msg, diff });
        }
      }
      if (api.closed) { serverDeath.push(tag); break; }
    }
    if (api.closed) break;
  }

  if (serverDeath.length) {
    check(false, "server chết/đóng socket trong lúc fuzz (văng cả server)", serverDeath.join(" | ").slice(0, 400));
  }
  const alive = await ping();
  check(alive, "server vẫn sống sau khi fuzz toàn bộ lệnh");

  // ---- Lớp CLIENT: mọi listener phải chạy trong chỗ bắt lỗi chung ----
  // Reply thiếu field/null làm listener ném là cả game đứng (exception thoát ra Netty.executeCommand,
  // gói sau không xử lý, Loading còn treo) — xem tools/sweep_shapes.js (quét trình duyệt, old=1 tái
  // hiện). Bước tĩnh này giữ cho MỌI đường gọi listener còn được bọc lỗi: nếu ai xoá try/catch hoặc
  // thêm đường dispatch mới không bọc thì regress đỏ.
  const CLIENT_SRC = path.join(__dirname, "../client/src");
  const ed = fs.readFileSync(path.join(CLIENT_SRC, "utils/EventDispatcher.js"), "utf8");
  const guardCount = (ed.match(/EventDispatcher\.reportListenerError\(/g) || []).length;
  check(guardCount >= 2, "client: dispatcher phải bọc lỗi từng callback ở CẢ 2 đường dispatch (có " + guardCount + ")");
  check(/try\s*\{[\s\S]{0,120}cb\.apply\(delegateObj\.delegate,args\)/.test(ed), "client: dispatchEvent gọi listener không còn try/catch (reply hỏng sẽ làm chết game)");
  const netty = fs.readFileSync(path.join(CLIENT_SRC, "netWork/Netty.js"), "utf8");
  check(/try\s*\{\s*\n?\s*EventDispatcher\.shared\(\)\.dispatchEvent\(nettycommand, pkg\);/.test(netty), "client: Netty.executeCommand không bọc dispatch (một gói hỏng dừng cả hàng đợi)");
  console.log("kiểm tĩnh bọc lỗi client: " + guardCount + " chỗ reportListenerError");

  // ---- Lớp HTTP /auth (màn đăng nhập cũng gửi lệnh): tham số biên không được làm sập/JSON hỏng ----
  const AUTH_APIS = ["signin", "signup", "check_guest_user", "get_server_list", "get_notifications", "change_password", "change_username"];
  let httpCases = 0;
  for (const api of AUTH_APIS) {
    for (const params of BATTERY) {
      httpCases++;
      const res = await authRaw(api, params === undefined ? undefined : params);
      const tag = "/auth?" + api + " " + JSON.stringify(params);
      if (res.status !== 200 || !res.json || typeof res.json !== "object") {
        check(false, tag + " → phản hồi không phải JSON hợp lệ", "status " + res.status + " body " + String(res.text).slice(0, 120));
        evidence.failures.push({ cmd: "auth:" + api, params, kind: "auth-bad-response", status: res.status });
        continue;
      }
      const msg = res.json.err_msg;
      if (msg !== undefined) {
        if (!String(msg) || (!CANVAS.test(String(msg)) && !CLIENT_TOKENS.test(String(msg)))) {
          check(false, tag + " → lỗi đăng nhập không phải câu tiếng Việt", JSON.stringify(msg));
          evidence.failures.push({ cmd: "auth:" + api, params, kind: "auth-non-vietnamese", msg });
        }
      }
    }
  }
  check(await ping(), "server vẫn sống sau khi fuzz toàn bộ /auth");
  console.log("fuzz /auth: " + AUTH_APIS.length + " api × " + BATTERY.length + " bộ tham số");

  // ---- Quét TĨNH mọi câu lỗi hiện cho người chơi (không phụ thuộc bộ tham số nào chạm tới) ----
  // Mọi file handler + bảng CORE/handlers_ext: câu lỗi (`msg`, `err_msg`, err("..."), growth("..."),
  // unsupported(...)) phải là tiếng Việt. Quét tĩnh nên câu lỗi ở nhánh hiếm (đủ tiền, đủ lượt) cũng
  // bị bắt, không chỉ nhánh mà fuzz vừa gọi tới.
  const msgScan = scanMessages();
  for (const m of msgScan) {
    check(false, "câu lỗi không phải tiếng Việt: " + m.where + " → " + JSON.stringify(m.msg), "người chơi đọc câu này bằng toast");
  }
  console.log("quét tĩnh câu lỗi: " + msgScan.length + " câu không phải tiếng Việt");

  fs.mkdirSync(OUT_DIR, { recursive: true });
  evidence.fails = fails;
  evidence.nonVietnameseMessages = msgScan;
  evidence.failedCases = failDetails.length;
  fs.writeFileSync(path.join(OUT_DIR, "fuzz_audit.json"), JSON.stringify(evidence, null, 1));
  console.log("fuzz_audit: " + cmds.length + " lệnh, " + evidence.cases + " ca, FAIL=" + fails + " → reports/T3q17/fuzz_audit.json");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  fuzz_audit lỗi: " + e.stack); process.exit(1); });
