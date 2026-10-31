// check_persist.js — keep the "a command changes ANOTHER character's state but that character is
// never written to Postgres" class of bug out of the mock (T5b review point 1, NGUYÊN TẮC SỐ 1).
//
// A handler may only reach another character through state.onlineState(id) and must then write it
// through persist.editOther() / persist.markDirty(); a handler that touches the DB itself bypasses
// the ledger. This scan lists every handler file that reaches other characters (the class, so the
// answer to "which handlers write another player's state?" is always current) and FAILs when one of
// them does not persist what it changed.
//
// Usage: node check_persist.js      exit 0 = no unp persisted cross-character write
const fs = require("fs");
const path = require("path");
const SERVER = path.join(__dirname, "../server");

const files = [path.join(SERVER, "handlers_ext.js")].concat(
  fs.readdirSync(path.join(SERVER, "handlers")).filter((f) => f.endsWith(".js")).sort()
    .map((f) => path.join(SERVER, "handlers", f))
);

const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const has = (src, re) => re.test(src);

const fails = [];
const cross = [];   // files that can change another character
const direct = [];  // files that talk to the DB themselves (bypass the ledger)

for (const f of files) {
  const rel = path.relative(SERVER, f);
  const src = strip(fs.readFileSync(f, "utf8"));
  const reachesOther = has(src, /\bonlineState\s*\(/) || has(src, /\beditOther\s*\(/) ||
    has(src, /otherCharacter|other_char|receiver_id|target_char/i);
  const persists = has(src, /\beditOther\s*\(/) || has(src, /\bmarkDirty\s*\(/);
  // db/persist.js LÀ đường ghi hợp lệ (ledger + hàng đợi theo nhân vật) — chỉ các module DB khác mới là lỗi.
  const db = has(src, /require\(\s*["'][^"']*\/db\/(?!persist)/) || has(src, /\bpool\.query\s*\(/) || has(src, /\bdb\/(config|characters)/);
  if (reachesOther && !persists) fails.push(rel + " — đổi state của nhân vật khác mà không gọi persist.editOther/markDirty");
  if (reachesOther) cross.push(rel + (persists ? " (editOther/markDirty)" : ""));
  if (db) { direct.push(rel); fails.push(rel + " — handler tự viết DB (bỏ qua ledger; dùng db/persist.js)"); }
}

console.log("handler đổi state của nhân vật khác: " + (cross.length ? cross.join(", ") : "0 file"));
console.log("handler tự truy cập DB: " + (direct.length ? direct.join(", ") : "0 file"));
for (const f of fails) console.log("FAIL  " + f);
if (!fails.length) {
  console.log("KẾT QUẢ: PASS — không có handler nào đổi nhân vật khác mà không ghi, không handler nào tự ghi DB");
}
process.exit(fails.length ? 1 : 0);
