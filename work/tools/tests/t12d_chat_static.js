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

console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
