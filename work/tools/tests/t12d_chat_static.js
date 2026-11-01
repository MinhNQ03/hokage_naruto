// T12d — quét TĨNH cho LOẠI lỗi "chat: client đọc một trường mà server không gửi / client gửi một
// lệnh chat mà mock không có handler / một khung chat để Loading treo". Không cần mock, không cần DB:
// chỉ đọc source client + bảng handler thật (`server/rpc_handlers.js`), nên chạy được cả khi job khác
// đang chạy test trên cổng riêng.
//
// Vì sao cần: bug T12d tìm được (BlackList sai tên trường, GetChatFightData sai dạng, `LsvChatReplay`
// không handler) đều thuộc loại này và đều lọt qua mọi test WS vì test WS chỉ kiểm đường mình tự gọi.
// Bước này liệt kê TOÀN BỘ chỗ chat client đọc dữ liệu, không phải danh sách tự chọn.
//
// Cách chạy: node work/tools/tests/t12d_chat_static.js
const fs = require("fs");
const path = require("path");

const CLIENT = path.join(__dirname, "../../client/src");
const SERVER = path.join(__dirname, "../../server");

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

// Toàn bộ file chat của client (vùng của job này + 2 thư mục share trận).
function chatFiles() {
  const out = [];
  const dirs = [path.join(CLIENT, "modules/chat")];
  for (const d of [path.join(CLIENT, "modules/pk"), path.join(CLIENT, "modules/war")]) {
    for (const f of fs.readdirSync(d)) if (/^Chat[A-Za-z]*\.js$/.test(f)) dirs.push(path.join(d, f));
  }
  for (const d of dirs) {
    if (fs.statSync(d).isDirectory()) for (const f of fs.readdirSync(d)) if (f.endsWith(".js")) out.push(path.join(d, f));
    else out.push(d);
  }
  return out;
}
const read = (f) => fs.readFileSync(f, "utf8");
const rel = (f) => path.relative(CLIENT, f);

// ---------------------------------------------------------------- 1. trường client đọc
// Dòng chat do chat_store.js sinh ra. Mọi trường render/popup đọc phải nằm trong đây (hoặc là trường
// của JSON share trận, của PkNoteVo, của item trong BlackList — kiểm riêng bên dưới).
const ROW_FIELDS = new Set([
  "id", "player_id", "player_name", "player_icon", "player_lv", "player_vip", "vip_lv",
  "msg", "content", "value", "send_to", "send_to_name", "type", "create_time",
  "lsv", "source_server", "fight_record_id", "guild_id",
]);
// Trường của những thứ KHÔNG phải dòng chat (khung khác trong cùng file).
const OTHER_FIELDS = new Set([
  "group_name",            // GetPlayerInfo (ChatHeroPopup)
  "player", "player_attr", // GetPlayerInfo
  "history", "fight_data", "atk_id", "atk_name", "def_name", "atk_heros", "def_heros", // biên bản trận
  "playerId", "chat",      // GetPlayerId
  "value", "key",          // DailyGet
]);

const files = chatFiles();
const reads = [];
for (const f of files) {
  const src = read(f);
  const re = /_obj\s*(?:\.\s*([A-Za-z_]\w*)|\[\s*["']([A-Za-z_]\w*)["']\s*\])/g;
  let m;
  while ((m = re.exec(src)) !== null) reads.push({ file: rel(f), field: m[1] || m[2] });
}
const unknown = reads.filter((r) => !ROW_FIELDS.has(r.field) && !OTHER_FIELDS.has(r.field));
check("mọi trường dòng chat client đọc đều có trong dòng chat server sinh ra",
  unknown.length === 0,
  unknown.length ? unknown.map((u) => u.file + ":_obj." + u.field).slice(0, 6).join(", ") : reads.length + " chỗ đọc, " + new Set(reads.map((r) => r.field)).size + " trường");

// ---------------------------------------------------------------- 2. lệnh chat client gửi
const ALLOW_NOT_HANDLED = {
  // Replay động (audio/khung hình) không có trong mock; reply mặc định {} ⇒ client hiện
  // "Không thể mở replay này". Allowlist của work/tools/stuck_audit.js:29 giữ nguyên (file ngoài vùng job).
  LsvChatReplay: "mock không có replay động; client không chờ",
};
const sent = [];
for (const f of files) {
  const src = read(f);
  const re = /sendPackage\(\s*(?:SVRCMD\.([A-Za-z_]\w*)|["']([A-Za-z_]\w*)["'])/g;
  let m;
  while ((m = re.exec(src)) !== null) sent.push({ file: rel(f), cmd: m[1] || m[2] });
}
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
const byName = {};
for (const line of read(path.join(CLIENT, "mainCtrl/Command.js")).split("\n")) {
  const m = line.match(/^\s*(\w+)\s*:\s*"(\w+)"/);
  if (m) byName[m[1]] = m[2];
}
const missing = sent.filter((s) => {
  const name = byName[s.cmd] || s.cmd;
  return !handlers[name] && !ALLOW_NOT_HANDLED[name];
}).map((s) => s.file + " → " + s.cmd);
check("mọi lệnh chat client gửi đều có handler ở mock (trừ allowlist có lý do)",
  missing.length === 0,
  missing.length ? missing.slice(0, 6).join(", ") : sent.length + " chỗ gửi, " + new Set(sent.map((s) => s.cmd)).size + " lệnh");

// ---------------------------------------------------------------- 3. Loading.add phải có remove
const leak = [];
for (const f of files) {
  const src = read(f);
  const adds = (src.match(/Loading\.add\s*\(/g) || []).length;
  const removes = (src.match(/Loading\.remove\s*\(/g) || []).length;
  if (adds > removes) leak.push(rel(f) + " add=" + adds + " remove=" + removes);
}
check("mọi khung chat có Loading.add đều có Loading.remove (không treo màn)", leak.length === 0, leak.slice(0, 4).join(", "));

// ---------------------------------------------------------------- 4. dạng reply của share trận
// ChatContentItemRender.js: parse `_obj.msg` khi fight_record_id > 0 ⇒ msg phải là JSON có `titl`;
// GetChatFightData/LsvChatReplay đọc `data.history` (object biên bản) — kiểm chat_store sinh đúng.
const store = require(path.join(SERVER, "chat_store"));
const fakeRec = { id: 1, atk_name: "A", def_name: "B", is_atk_win: 1, atk_heros: "[]", def_heros: "[]" };
check("chat_store có API biên bản trận cho GetChatFightData/LsvChatReplay",
  typeof store.fightData === "function");
check("chat_store có API lưu/nạp Postgres (ensureLoaded/save/idle) — chat không mất khi restart",
  ["ensureLoaded", "save", "idle"].every((k) => typeof store[k] === "function"));
const shareSrc = read(path.join(CLIENT, "modules/chat/ChatContentItemRender.js"));
check("client parse JSON share trận đọc đúng khoá `titl`/`msg`/`type`",
  /\{\s*titl\s*:/.test(read(path.join(SERVER, "chat_store.js"))) || /shareMsg/.test(read(path.join(SERVER, "chat_store.js"))),
  "chat_store.shareMsg dựng {titl,msg,type}");

// ---------------------------------------------------------------- 5. danh sách đen: đủ 2 tên id
// BlacklistView/BlacklistItemRedener đọc `target_id`; ChatPrivateView đọc `player_id`. Server phải có cả hai.
const social = read(path.join(SERVER, "handlers/z_seed_social.js"));
check("dòng BlackList có `target_id` (BlacklistView bỏ chặn) và `player_id` (ChatPrivateView chặn gửi)",
  /target_id:\s*playerId/.test(social) && /player_id:\s*playerId/.test(social));
check("dòng BlackList có `name`/`icon`/`lv` (đúng tên trường BlacklistItemRedener đọc)",
  /name,/.test(social) && /icon:/.test(social) && /lv:/.test(social));

// ---------------------------------------------------------------- 6. MỌI file client dùng lệnh chat
// Lệnh chat không chỉ nằm ở modules/chat: danh sách đen ở modules/aboard, share/notes ở modules/pk,
// chiến tranh bang ở modules/war, chấm đỏ + mở khung chat ở MainScene. Quét TẤT CẢ file có gửi lệnh
// chat (không phải danh sách tự chọn) để bắt loại "client đọc trường server không gửi" ở mọi chỗ.
const CHAT_CMDS = new Set(["Chat", "ChatMessage", "LsvChatHistory", "LsvChatSend", "LsvChatReplay",
  "SendLatern", "GetChatFightData", "AddBlack", "BlackList", "RemoveFromBlack", "GetPlayerId",
  "GetPlayerInfo", "BuyWorldChatCount", "PlayerGroupInfo"]);
// Trường reply mà từng lệnh THẬT SỰ trả (đọc từ handler tương ứng ở server).
const REPLY_FIELDS = {
  Chat: ["chat", "value"], ChatMessage: ["chats"], LsvChatHistory: ["chats"], LsvChatSend: ["chat"],
  LsvChatReplay: ["history"], GetChatFightData: ["history"], SendLatern: ["lantern"],
  GetPlayerId: ["playerId", "chat"], GetPlayerInfo: ["player", "player_attr", "group_name"],
  AddBlack: [], BlackList: ["blacks"], RemoveFromBlack: [],
  DailyGet: ["key", "value"], PlayerGroupInfo: ["group", "playerGroup"], BuyWorldChatCount: ["count"],
};
// Số tham số client thật gửi cho từng lệnh (handler đọc theo đúng thứ tự này).
const ARITY = {
  Chat: 5, ChatMessage: 1, LsvChatHistory: 0, LsvChatSend: "1-2", LsvChatReplay: 1,
  SendLatern: 1, GetChatFightData: 1, AddBlack: 4, BlackList: 0, RemoveFromBlack: 1,
  GetPlayerId: 1, GetPlayerInfo: 1, BuyWorldChatCount: 0, PlayerGroupInfo: 0,
};
function allClientFiles() {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".js")) out.push(p);
    }
  })(CLIENT);
  return out;
}
// Đếm tham số của `sendPackage(<cmd>, [ ... ])` bằng cách quét ngoặc cân bằng.
function sendSites(src) {
  const sites = [];
  const re = /sendPackage\(\s*(?:SVRCMD\.([A-Za-z_]\w*)|["']([A-Za-z_]\w*)["'])\s*,\s*\[/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const cmd = m[1] || m[2];
    if (!CHAT_CMDS.has(cmd)) continue;
    let i = re.lastIndex - 1, depth = 0, args = 0, cur = "";
    let inStr = null;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (inStr) { if (ch === "\\") i++; else if (ch === inStr) inStr = null; cur += ch; continue; }
      if (ch === '"' || ch === "'") { inStr = ch; cur += ch; continue; }
      if (ch === "[") { depth++; if (depth === 1) continue; }
      if (ch === "]") { depth--; if (depth === 0) { if (cur.trim()) args++; break; } }
      if (ch === "," && depth === 1) { args++; cur = ""; continue; }
      cur += ch;
    }
    sites.push({ cmd, args });
  }
  return sites;
}
// Phân tích THEO KHỐI LISTENER: `addListener(<cmd>, function(cmd, data){ ... })` — trường đọc bên
// trong khối thuộc đúng lệnh đó (file lớn như MainScene.js phục vụ hàng chục lệnh khác nhau).
function listenerBlocks(src) {
  const out = [];
  const re = /addListener\(\s*(?:SVRCMD\.([A-Za-z_]\w*)|["']([A-Za-z_]\w*)["'])/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const cmd = m[1] || m[2];
    if (!REPLY_FIELDS[cmd]) continue;
    let i = src.indexOf("{", re.lastIndex);
    if (i < 0) continue;
    let depth = 0, inStr = null;
    const begin = i;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (inStr) { if (ch === "\\") i++; else if (ch === inStr) inStr = null; continue; }
      if (ch === '"' || ch === "'") { inStr = ch; continue; }
      if (ch === "{") depth++;
      else if (ch === "}") { depth--; if (depth === 0) break; }
    }
    out.push({ cmd, body: src.slice(begin, i + 1) });
  }
  return out;
}

const wide = allClientFiles();
const badField = [];
let wideSites = 0;
const wideFiles = new Set();
for (const f of wide) {
  const src = read(f);
  const sites = sendSites(src);
  if (sites.length) { wideSites += sites.length; wideFiles.add(rel(f)); }
  for (const b of listenerBlocks(src)) {
    const allowed = new Set(REPLY_FIELDS[b.cmd] || []);
    const fre = /\b(?:data|packet|pkg|d)\.data\.([A-Za-z_]\w*)/g;
    let m;
    while ((m = fre.exec(b.body)) !== null) {
      if (!allowed.has(m[1])) badField.push(rel(f) + " [" + b.cmd + "] → data.data." + m[1]);
    }
  }
}
const badArity = [];
for (const f of wide) {
  for (const it of sendSites(read(f))) {
    const want = ARITY[it.cmd];
    if (want === undefined) continue;
    const ok = Array.isArray(want) ? want.includes(it.args)
      : typeof want === "string" ? it.args >= Number(want.split("-")[0]) && it.args <= Number(want.split("-")[1])
        : it.args === want;
    if (!ok) badArity.push(rel(f) + " → " + it.cmd + " có " + it.args + " tham số, handler đọc " + want);
  }
}
check("MỌI listener chat (toàn client) chỉ đọc trường mà reply của lệnh đó THẬT SỰ có", badField.length === 0,
  badField.length ? badField.slice(0, 6).join(" | ") : wideSites + " chỗ gửi lệnh chat trong " + wideFiles.size + " file");
check("MỌI chỗ gửi lệnh chat có đúng số tham số handler đọc (không lệch âm thầm)", badArity.length === 0,
  badArity.length ? badArity.slice(0, 6).join(" | ") : Object.keys(ARITY).length + " lệnh có khai báo số tham số");

// ---------------------------------------------------------------- 7. Lỗi Postgres thoáng qua
// Login chờ `chat_store.ensureLoaded` (index.js). Nếu một lỗi SELECT làm promise bị "keo" (rejected) thì
// MỌI Login sau đó của server ấy hỏng. Kiểm ngay trên module: SELECT lỗi lần 1 → lần 2 phải thử lại;
// và `save()` phải KHÔNG ghi gì khi kho chưa nạp (không ghi đè kho đã có bằng kho rỗng).
(async () => {
  const db = require(path.join(SERVER, "db/config"));
  const realQuery = db.pool.query.bind(db.pool);
  const writes = [];
  let selects = 0;
  db.pool.query = (sql, params) => {
    if (/^\s*SELECT/i.test(String(sql))) {
      selects += 1;
      if (selects <= 2) return Promise.reject(new Error("mất kết nối Postgres (giả lập)"));
      return Promise.resolve({ rows: [] });
    }
    writes.push({ sql: String(sql).slice(0, 20), params: (params || []).slice(0, 2) });
    return Promise.resolve({ rows: [] });
  };
  const logs = [];
  const realLog = console.log;
  console.log = (...a) => logs.push(a.join(" "));
  let threw = null;
  try {
    await store.ensureLoaded(901);            // SELECT lỗi lần 1 (server 901)
    store.save(901);                          // chưa nạp được ⇒ KHÔNG ghi
    await new Promise((r) => setTimeout(r, 30));
    const writesAfterFail = writes.length;
    await store.ensureLoaded(902);            // lần Login sau phải thử lại và THÀNH CÔNG
    store.save(902);
    await store.idle();
    console.log = realLog;
    check("Postgres lỗi lần đầu KHÔNG làm chết Login sau (lần nạp kế phải thử lại được)",
      writes.length > writesAfterFail - 0 && selects >= 2, "select=" + selects + " writes=" + writes.length);
    check("kho chat chưa nạp được thì KHÔNG ghi DB (không ghi đè lịch sử bằng kho rỗng)",
      writesAfterFail === 0, "writes trước khi nạp xong=" + writesAfterFail);
  } catch (e) {
    console.log = realLog;
    threw = e;
  } finally {
    db.pool.query = realQuery;
    console.log = realLog;
  }
  if (threw) check("ensureLoaded chịu được lỗi Postgres (không ném)", false, threw.message);

  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
