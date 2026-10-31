#!/usr/bin/env node
// Canh loại lỗi "âm thanh/ảnh dựng đường dẫn theo ID mà file không có → 404 + exception" (#109).
//
// 1. MỌI tiếng động/nhạc của game phải đi qua `mainCtrl/Sound.js` (một cửa duy nhất có kiểm tra file
//    tồn tại trên web). Gọi thẳng `cc.audioEngine.playEffect/playMusic` ở chỗ khác = FAIL.
// 2. `Sound.js` phải còn bước hỏi file tồn tại trước khi nạp (chuỗi kiểm tra cố định — xoá đi = FAIL).
// 3. Đối chiếu dữ liệu: bao nhiêu hero NPC trong `chapter_npc` KHÔNG có file `res/deadSound/dead_<id>.*`
//    (in ra để biết quy mô; client phải bỏ qua chứ không ném).
//
// exit 0 = đạt; exit 1 = có vi phạm. Chạy: node work/tools/scan_audio_assets.js
const fs = require("fs");
const path = require("path");

const WORK = path.join(__dirname, "..");
const CLIENT = path.join(WORK, "client");
const SRC = path.join(CLIENT, "src");
const SOUND = path.join(SRC, "mainCtrl", "Sound.js");
const CONFIG = path.join(WORK, "decoded", "res_vn", "res", "ConfigData.json");
const DEAD = path.join(CLIENT, "res", "deadSound");

const fails = [];
const infos = [];

// 1. gọi thẳng audioEngine ngoài Sound.js
function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".js")) out.push(p);
  }
  return out;
}
for (const file of walk(SRC, [])) {
  if (file === SOUND) continue;
  const rel = path.relative(CLIENT, file);
  const lines = fs.readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, "");
    if (/cc\.audioEngine\.(playEffect|playMusic)\s*\(/.test(code)) {
      fails.push(`${rel}:${i + 1} gọi thẳng cc.audioEngine — phải qua SoundManager (có kiểm tra file tồn tại)`);
    }
  });
}

// 2. Sound.js còn bước kiểm tra tồn tại
const sound = fs.readFileSync(SOUND, "utf8");
if (!/probeFile\s*=\s*function|fileReady\s*=\s*function/.test(sound)) fails.push("mainCtrl/Sound.js: mất bước dò file tồn tại (probeFile/fileReady)");
if (!/SoundManager\.fileReady\(path\)/.test(sound)) fails.push("mainCtrl/Sound.js: playEffect/playMusic không gọi fileReady(path)");

// 3. dữ liệu: hero NPC thiếu file âm thanh chết
let cfgNpc = [];
try {
  const cfg = JSON.parse(fs.readFileSync(CONFIG, "utf8"));
  cfgNpc = cfg.chapter_npc || [];      // mảng phẳng: {chapter_id, wave, hero_id, ...}
} catch (e) {
  fails.push("không đọc được ConfigData.json: " + e.message);
}
const have = new Set(
  fs.readdirSync(DEAD).map((f) => Number((f.match(/dead_(\d+)\./) || [])[1])).filter(Boolean)
);
const npcIds = new Set();
for (const row of cfgNpc) npcIds.add(Number(row.hero_id));
const missing = [...npcIds].filter((id) => !have.has(id)).sort((a, b) => a - b);
infos.push(`${npcIds.size} hero NPC trong chapter_npc, ${have.size} file deadSound, THIẾU ${missing.length}`);
if (missing.length) infos.push("  thiếu (client phải bỏ qua, không ném): " + missing.slice(0, 12).join(", ") + (missing.length > 12 ? " …" : ""));

for (const i of infos) console.log("INFO " + i);
for (const f of fails) console.log("FAIL " + f);
console.log(fails.length ? `# ${fails.length} FAIL` : "# PASS");
process.exit(fails.length ? 1 : 0);
