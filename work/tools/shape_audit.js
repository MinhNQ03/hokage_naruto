// shape_audit.js — bug class "màn mở đầu tính năng nhận reply sai DẠNG" (#69 fightWaves thiếu npc*,
// #80 playerGroup `{}` là truthy nên vào màn "đã có bang").
//
// check_paths.js chỉ kiểm field CÓ hay KHÔNG. File này kiểm DẠNG, suy từ chính file client chứa
// listener của lệnh đó (không phải quét cả client, để không lẫn nghĩa của field trùng tên):
//   .split(                 -> client cần CHUỖI
//   .length / .forEach / .push / .sort / .join / [0]  -> cần MẢNG
//   JSON.parse(x.F)         -> cần CHUỖI
// Field client kiểm `if (data.F)` rồi coi là bản ghi (playerGroup/group) -> phải là null khi chưa có,
// vì object rỗng là truthy (#80).
//
// usage: node shape_audit.js     exit 0 = không sai dạng, 1 = có
const fs = require("fs");
const path = require("path");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const SRC = path.join(__dirname, "../client/src");
const paths = require("./paths_report.json");

// ---------- 1. file client chứa listener của từng lệnh ----------
const FILES = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith(".js")) FILES.push(p);
  }
})(SRC);
const srcByFile = new Map(FILES.map((f) => [f, fs.readFileSync(f, "utf8")]));

// cmds: lệnh client gửi → các file có addListener/SVRCMD.<cmd>
const listeners = {};
for (const [file, src] of srcByFile) {
  const re = /addListener\(\s*SVRCMD\.([A-Za-z0-9_]+)/g;
  let m;
  while ((m = re.exec(src))) (listeners[m[1]] = listeners[m[1]] || new Set()).add(file);
}

// ---------- 2. suy dạng client cần cho từng (lệnh, field) ----------
const RULES = [
  [/\.([A-Za-z_][A-Za-z0-9_]*)\s*\.\s*split\s*\(/g, "string"],
  [/JSON\.parse\(\s*(?:[A-Za-z_$][\w$]*\.)*([A-Za-z_][A-Za-z0-9_]*)\s*\)/g, "string"],
  [/\.([A-Za-z_][A-Za-z0-9_]*)\s*\.\s*(?:forEach|push|sort|join|filter|concat|pop|splice|map)\s*\(/g, "array"],
  [/\.([A-Za-z_][A-Za-z0-9_]*)\s*\.\s*length\b/g, "array"],
  // Truy cập bằng khoá động (`info.items[activity.id]`) nghĩa là OBJECT theo id; nếu cùng field còn bị
  // dùng như mảng (Activity.items) thì wantKind() bỏ qua vì lẫn kiểu.
  [/\.([A-Za-z_][A-Za-z0-9_]*)\s*\[\s*[A-Za-z_$][\w$.]*\s*\]/g, "object"],
];
function wantKind(cmd, field) {
  const files = listeners[cmd];
  if (!files) return null;
  const kinds = new Set();
  for (const file of files) {
    const src = srcByFile.get(file) || "";
    for (const [re, kind] of RULES) {
      re.lastIndex = 0;
      const probe = new RegExp(re.source.replace(/\\.\\\(/, "\\\\."), "g"); // giữ nguyên, chỉ đếm
      let m;
      while ((m = probe.exec(src))) if (m[1] === field) kinds.add(kind);
    }
  }
  if (kinds.size !== 1) return null; // dùng lẫn kiểu trong file đó -> không kết luận
  return [...kinds][0];
}

// Field client kiểm `if (data.X)` rồi vẽ màn "đã có bản ghi" (#80): rỗng phải là null.
// `secret` KHÔNG nằm đây: client gọi Player.updateTactics(data.secret) rồi đọc data.id, nên `{}` mới an
// toàn (null sẽ TypeError) — cùng loại với #80 nhưng hướng ngược lại, ghi rõ để không sửa nhầm.
const NULLABLE = new Set(["playerGroup", "group", "ninjaFight", "layer", "tower"]);

const kindOf = (v) => {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "object") return "object";
  return typeof v;
};

// ---------- 3. gọi lệnh trên mock (mở phiên trận trước như check_paths.js) ----------
const FIGHT_SETUP = {
  AfterFight: ["BeforeFight", [50011, 1, "10020"], (s) => [s, 1, 3]],
  AfterSpecialFight: ["BeforeSpecialFight", [55001, 1, ""], (s) => [s, 1, 3]],
  AfterTaskFight: ["BeforeTaskFight", ["10020"], (s) => [s, 1]],
  AfterSchoolFight: ["BeforeSchoolFight", [1], (s) => [s, 1]],
  AfterTowerFight: ["BeforeTowerFight", [""], (s) => [s, {}]],
  AfterNoEndTowerFight: ["BeforeNoEndTowerFight", ["10020", 10], (s) => [s, 1, ""]],
  AfterNinjaFight: ["BeforeNinjaFight", ["10020", ""], (s) => [s, 1, {}, {}, {}]],
  AfterPlunderTreasure: ["BeforePlunderTreasure", [1, 1, "10020"], (s) => [s, 1, ""]],
};
const ws = new WebSocket("ws://127.0.0.1:" + PORT);
const pending = new Map();
ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  const cb = pending.get(pkg.func_name);
  if (cb) { pending.delete(pkg.func_name); cb(pkg); }
});
const askOne = (cmd, params) => new Promise((resolve) => {
  pending.set(cmd, resolve);
  ws.send(JSON.stringify({ func_name: cmd, params }));
  setTimeout(() => { if (pending.has(cmd)) { pending.delete(cmd); resolve({ timeout: true }); } }, 2000);
});
const ask = async (cmd) => {
  const setup = FIGHT_SETUP[cmd];
  if (!setup) return askOne(cmd, []);
  const before = await askOne(setup[0], setup[1]);
  const sign = before && before.data && before.data.sign;
  if (!sign) return before;
  return askOne(cmd, setup[2](sign));
};
const get = (obj, parts) => parts.reduce((o, k) => (o == null ? undefined : o[k]), obj);

let fails = 0;
const checked = { cmds: 0, paths: 0, rules: 0 };
ws.on("open", async () => {
  for (const cmd of Object.keys(paths)) {
    const reply = await ask(cmd);
    if (!reply || reply.timeout || reply.error) continue;
    checked.cmds++;
    if (reply.data !== null && typeof reply.data !== "object") {
      console.log("FAIL  " + cmd + " — data phải là object, mock trả " + kindOf(reply.data));
      fails++;
      continue;
    }
    for (const p of paths[cmd] || []) {
      const v = get(reply.data, p);
      if (v === undefined) continue; // thiếu field là việc của check_paths
      checked.paths++;
      const field = p[p.length - 1];
      // object rỗng ở field "đã có bản ghi" -> client vào nhầm nhánh (#80)
      if (NULLABLE.has(field) && kindOf(v) === "object" && Object.keys(v).length === 0) {
        console.log("FAIL  " + cmd + " " + p.join(".") + " — object rỗng trong khi client kiểm truthiness: phải là null khi chưa có");
        fails++;
        continue;
      }
      const want = wantKind(cmd, field);
      if (!want) continue;
      checked.rules++;
      const got = kindOf(v);
      if (want === "string" && got !== "string") {
        console.log("FAIL  " + cmd + " " + p.join(".") + " — client .split() cần chuỗi, mock trả " + got);
        fails++;
      } else if (want === "array" && got !== "array" && got !== "string") {
        console.log("FAIL  " + cmd + " " + p.join(".") + " — client duyệt mảng cần array, mock trả " + got);
        fails++;
      }
    }
  }
  console.log("");
  console.log(fails
    ? "shape_audit: " + fails + " sai dạng (đã kiểm " + checked.cmds + " lệnh, " + checked.paths + " đường dẫn, " + checked.rules + " luật dạng)"
    : "shape_audit: " + checked.cmds + " lệnh, " + checked.paths + " đường dẫn, " + checked.rules + " luật dạng — mọi dạng khớp client");
  ws.close();
  process.exit(fails ? 1 : 0);
});
