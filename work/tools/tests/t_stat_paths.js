// t_stat_paths: chặn đường tính chỉ số ninja mới chưa qua bản đồ work/docs/design/stat_pipeline.md
// Chạy: node work/tools/tests/t_stat_paths.js   (STAT_ROOT=<thư mục server> để thử bản copy) 'use strict';
const fs = require('fs'), path = require('path');
const ROOT = process.env.STAT_ROOT || path.join(__dirname, '..', '..', 'server');
const NAMES = ['withFriendship', 'snapshotTeam', 'refreshStats', 'heroSnapshot', 'tfSelected', 'npcHeroQ', 'npcHero'];
// "file:FUNC" (file tính từ work/server) -> số call site hiện tại
const ALLOWLIST = {
  'arena_ladder.js:npcHeroQ': 1, 'cross_arena.js:snapshotTeam': 4, 'cs_boss.js:npcHeroQ': 1, 'cs_boss.js:snapshotTeam': 1,
  'dark_arena.js:npcHeroQ': 1, 'dark_arena.js:refreshStats': 1, 'dark_arena.js:snapshotTeam': 6,
  'db/characters.js:tfSelected': 1, 'db/persist.js:heroSnapshot': 2, 'handlers/z_seed_heroes.js:tfSelected': 1, 'handlers/z_seed_heroes.js:refreshStats': 1, 'handlers/z_seed_heroes.js:withFriendship': 1,
  'handlers/zz_modes.js:refreshStats': 1, 'handlers/zz_modes.js:withFriendship': 1, 'handlers/zz_modes.js:tfSelected': 1,
  'handlers/zz_arena.js:snapshotTeam': 3, 'handlers/zzz_guild_hires.js:heroSnapshot': 1,
  'handlers/zzz_guild_hires.js:refreshStats': 1, 'handlers/zzz_guild_hires.js:withFriendship': 1,
  'hero_snapshot.js:snapshotTeam': 1, 'hero_snapshot.js:tfSelected': 1, 'hero_snapshot.js:withFriendship': 1,
  'index.js:refreshStats': 1, 'index.js:withFriendship': 1, 'limited_arena.js:snapshotTeam': 1,
  'state.js:refreshStats': 3, 'state.js:tfSelected': 2, 'state.js:withFriendship': 2,
};
// snapshotTeam( gọi 2 tham số (không có chủ = NPC/đội địch, truyền null) — đếm tối đa được phép
const SHORT_OK = { 'cross_arena.js:snapshotTeam': 3, 'dark_arena.js:snapshotTeam': 3, 'handlers/zz_arena.js:snapshotTeam': 1 };
const MSG = (k) => `Đường chỉ số ninja mới: ${k.replace(':', ' ')} — cập nhật work/docs/design/stat_pipeline.md mục 2 (chủ là ai? NPC có bị cộng phần theo chủ không?) rồi sửa ALLOWLIST`;
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const rel = path.relative(ROOT, p).split(path.sep).join('/');
    if (e.name === 'node_modules' || rel === 'battle/vendor') continue;
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.js')) out.push(rel);
  }
  return out;
};
// src[open] là '('; trả số tham số cấp 1 (đếm dấu phẩy, bỏ qua chuỗi và ngoặc lồng)
const argCount = (src, open) => {
  let depth = 0, commas = 0, nonEmpty = false, q = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; if (depth === 1) nonEmpty = true; continue; }
    if ('([{'.includes(c)) { depth++; if (depth === 1) continue; }
    else if (')]}'.includes(c)) { depth--; if (depth === 0) return nonEmpty ? commas + 1 : 0; }
    else if (c === ',' && depth === 1) { commas++; continue; }
    if (depth === 1 && !/\s/.test(c)) nonEmpty = true;
  }
  return -1;
};
const scan = () => {
  const found = {}, short = {};
  for (const rel of walk(ROOT)) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const lines = src.split('\n');
    for (const fn of NAMES) {
      const re = new RegExp('\\b' + fn + '\\s*\\(', 'g');
      let m;
      while ((m = re.exec(src))) {
        const ln = src.slice(0, m.index).split('\n').length;
        const text = lines[ln - 1];
        if (/^\s*(\/\/|\/?\*)/.test(text)) continue; // dòng chú thích
        // bỏ qua chính định nghĩa: "function NAME(" hoặc "NAME = (" / "NAME: function"
        if (/function\s+$/.test(src.slice(Math.max(0, m.index - 12), m.index)) || new RegExp('^' + fn + '\\s*[:=]\\s*(function|\\()').test(src.slice(m.index, m.index + 80))) continue;
        const key = rel + ':' + fn;
        found[key] = (found[key] || 0) + 1;
        if (fn === 'snapshotTeam' && rel !== 'hero_snapshot.js' && argCount(src, m.index + m[0].length - 1) < 3) (short[key] = short[key] || []).push(`${rel}:${ln}`);
      }
    }
  }
  return { found, short };
};
const { found, short } = scan();
const fails = [];
for (const k of Object.keys(found)) {
  const exp = ALLOWLIST[k];
  if (exp === undefined) fails.push(MSG(k));
  else if (found[k] > exp) fails.push(`${k} tăng ${exp}→${found[k]}. ` + MSG(k));
}
for (const k of Object.keys(ALLOWLIST)) {
  if ((found[k] || 0) < ALLOWLIST[k]) fails.push(`Đường chỉ số ninja ${k.replace(':', ' ')} đã bỏ (${ALLOWLIST[k]}→${found[k] || 0}) — sửa ALLOWLIST + stat_pipeline.md`);
}
for (const k of Object.keys(short)) {
  if (short[k].length > (SHORT_OK[k] || 0)) fails.push(`snapshotTeam( thiếu tham số chủ (cần ≥3 args) ở ${short[k].join(', ')} — truyền chủ, hoặc cập nhật SHORT_OK + stat_pipeline.md`);
}
if (fails.length) { fails.forEach((f) => console.log('FAIL ' + f)); process.exit(1); }
console.log(`PASS t_stat_paths: ${Object.keys(found).length} đường`);
