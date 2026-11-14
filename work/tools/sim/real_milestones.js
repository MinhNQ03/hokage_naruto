'use strict';
// J201 — ĐO MỐC LỰC CHIẾN THẬT cho Tranh Bá Ác Mộng (d5) trên dữ liệu người chơi THẬT (schema realcopy).
//
// ★ RIÊNG TƯ như J200: chỉ SELECT cột chỉ số game (real_players.js đã ẩn danh), nhãn duy nhất là P1..Pn;
//   KHÔNG in tên, KHÔNG ghi vào realcopy.
//
// Phần 1: mỗi nhân vật thật — P (playerNinjaPower = tổng lực chiến 5 ninja mạnh nhất), số ninja thật,
//   phẩm cao nhất, có trang bị / bí kíp / ngọc hay không.
// Phần 2: ĐỘI CHIẾU dựng từ đội THẬT mạnh nhất (P1) rồi nâng bằng ĐÚNG hệ thống của game
//   (real_teams.js: state.newHero + refreshStats, trang bị 21701-21705 quality 5, bí kíp đỏ 30601-30606,
//   ngọc lv10 40110/40210/40310) — P và CHỈ SỐ THẬT (state.heroPower, không có fight_value bí kíp/nhẫn)
//   của từng mốc: phẩm 11 (Lục Đạo 1) → phẩm 12 (Thức Tỉnh 1) → + đá + đồ + bí kíp đỏ.
//
// Chạy: MOCK_PORT=63000 PGDATABASE=ninja_test node work/tools/sim/real_milestones.js > /tmp/j201_milestones.txt
const path = require('path');
const P = require(path.join(__dirname, 'real_players'));
const RT = require(path.join(__dirname, 'real_teams'));

const num = (v) => Number(v) || 0;

(async () => {
  const all = await P.list();
  console.log('J201 — MỐC LỰC CHIẾN THẬT (realcopy, nhãn P1..Pn theo thứ hạng lực chiến)\n');
  console.log('## Phần 1 — từng nhân vật thật');
  console.log('| Nhãn | P (playerNinjaPower) | ninja thật | phẩm cao nhất | trang bị | bí kíp | ngọc |');
  console.log('|---|---|---|---|---|---|---|');
  let top = null;
  for (const c of all) {
    const me = await P.load(c.rank);
    if (!top) top = me;
    const hs = Object.values(me.state.heroes || {});
    const maxQ = hs.reduce((m, h) => Math.max(m, num(h && h.quality) || 1), 1);
    const nEq = hs.filter((h) => [1, 2, 3, 4, 5, 6].some((e) => num(h['equip_' + e]))).length;
    const sec = (me.state.misc && me.state.misc.secrets) || [];
    const books = sec.filter((x) => num(x.pos) >= 1 && num(x.pos) <= 6).length;
    const gems = sec.filter((x) => num(x.pos) > 100 && num(x.pos) <= 106).length;
    console.log('| ' + me.label + ' | ' + me.power + ' | ' + hs.length + ' | ' + maxQ + ' | ' + nEq + ' | ' + books + ' | ' + gems + ' |');
  }

  console.log('\n## Phần 2 — đội CHIẾU (nâng từ đội mạnh nhất thật bằng hệ thống game)');
  console.log('| Mốc | cấp | phẩm | P (hiển thị) | chỉ số thật (state.heroPower) |');
  console.log('|---|---|---|---|---|');
  for (const m of RT.milestones(top)) {
    console.log('| ' + m.label + ' | ' + m.lv + ' | ' + m.q + ' | ' + m.power + ' | ' + m.eff + ' |');
  }
  await P.close();
  process.exit(0);
})().catch((e) => { console.error('real_milestones lỗi: ' + ((e && e.stack) || e)); process.exit(1); });
