'use strict';
// J200 — nạp MỘT nhân vật THẬT (schema `realcopy` = bản sao lưu server thật 14/11, tên đã ẩn danh)
// vào state server bằng ĐÚNG đường nạp của server: `server/db/characters.js applyData` — chính hàm
// `getOrCreate` dùng sau khi SELECT characters + character_heroes/items/equips. Không chép lại logic.
// Nhờ vậy state trả về gọi được handler thật (zz_modes NinjaFightInfo/npcLineup, hero_snapshot
// heroPower/snapshotTeam) như một người chơi đang đăng nhập.
//
// ★ RIÊNG TƯ (cứng): chỉ SELECT cột CHỈ SỐ GAME; KHÔNG select cột `name`, KHÔNG in nội dung `data`
//   (chỉ đọc trường đội hình/ninja/đá/trang bị/bí kíp/nhẫn cần dựng đội). Nhãn duy nhất lộ ra là
//   "P<rank>" theo thứ hạng power_top5. Không ghi gì vào schema realcopy (pool chỉ đọc).
//
// Dùng: schema realcopy trỏ qua PGOPTIONS search_path (mặc định), đổi bằng J200_SCHEMA.
//   MOCK_PORT=62800 PGDATABASE=ninja_test node -e 'require("./work/tools/sim/real_players").loadRank(1)...'
const path = require('path');
const ROOT = path.join(__dirname, '../..');                       // work/
const SCHEMA = process.env.J200_SCHEMA || 'realcopy';
if (!process.env.PGDATABASE) process.env.PGDATABASE = 'ninja_test';
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = '-c search_path=' + SCHEMA + ',public';

const S = require(path.join(ROOT, 'server/state'));
const CH = require(path.join(ROOT, 'server/db/characters'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const { pool } = require(path.join(ROOT, 'server/db/config'));

// Cột đọc từ `characters`: CHỈ số liệu game + data (lấy misc/hero để dựng đội). `name` KHÔNG có ở đây.
const CHAR_COLS = 'id, level, vip_lv, gold, stone, sp, created_at, last_seen_at, data, power_top5';

const num = (v) => Number(v) || 0;

// Danh sách nhân vật theo thứ hạng lực chiến (power_top5 giảm dần) — nhãn P1..Pn.
async function list() {
  const r = await pool.query(
    'SELECT id, level, vip_lv, power_top5 FROM characters WHERE power_top5 > 0 ORDER BY power_top5 DESC, id ASC');
  return r.rows.map((x, i) => ({
    rank: i + 1, label: 'P' + (i + 1), id: num(x.id),
    level: num(x.level), vip_lv: num(x.vip_lv), power_top5: num(x.power_top5),
  }));
}

const byRank = async (rank) => {
  const all = await list();
  return all[Number(rank) - 1] || null;
};

const asObj = (d) => {
  if (!d) return {};
  if (typeof d === 'string') { try { return JSON.parse(d); } catch (e) { return {}; } }
  return d;
};

// Nạp 1 nhân vật (theo rank or id) vào state toàn cục của server; trả về đủ thứ để đo.
async function load(rankOrId, opts) {
  const o = opts || {};
  let who = null;
  if (o.byId) {
    const r = await pool.query(
      'SELECT id, level, vip_lv, power_top5 FROM characters WHERE id = $1', [Number(rankOrId)]);
    if (r.rows.length) {
      const row = r.rows[0];
      const all = await list();
      const i = all.findIndex((x) => x.id === num(row.id));
      who = { rank: i + 1 || all.length + 1, label: i >= 0 ? all[i].label : 'P?', id: num(row.id),
        level: num(row.level), vip_lv: num(row.vip_lv), power_top5: num(row.power_top5) };
    }
  } else who = await byRank(rankOrId);
  if (!who) throw new Error('real_players: không có nhân vật rank/id ' + rankOrId);

  // Cùng 4 truy vấn như getOrCreate (chỉ đọc) nhưng KHÔNG select `name`.
  const c = await pool.query('SELECT ' + CHAR_COLS + ' FROM characters WHERE id = $1', [who.id]);
  if (!c.rows.length) throw new Error('real_players: thiếu dòng characters id=' + who.id);
  const row = c.rows[0];
  row.data = asObj(row.data);
  const heroes = (await pool.query(
    'SELECT hero_id, data FROM character_heroes WHERE character_id = $1', [who.id])).rows.map((h) => ({ hero_id: h.hero_id, data: asObj(h.data) }));
  const items = (await pool.query(
    'SELECT item_id, amount FROM character_items WHERE character_id = $1', [who.id])).rows;
  const equips = (await pool.query(
    'SELECT equip_id, amount FROM character_equips WHERE character_id = $1', [who.id])).rows;

  const st = S.makeState();
  st.player.user_id = who.id;
  st.player.user_name = who.label;                  // nhãn ẩn danh, không phải tên thật
  st.server_id = 1;
  CH.applyData(st, row, heroes, items, equips);     // ĐÚNG hàm nạp của getOrCreate
  st.attr.team_name = who.label;                    // ghi đè tên thật bằng nhãn P<n>
  S.setState(st);
  global.__player = st.attr;

  // Đội 5 ninja MẠNH NHẤT THẬT: snapshot y như server (hero_snapshot.snapshotTeam — cùng hàm
  // cs_boss/guild_boss dùng để dựng đội đánh), xếp theo heroPower giảm dần.
  const recs = SNAP.snapshotTeam(Object.values(st.heroes || {}), (st.misc && st.misc.secrets) || [], st);
  const byPower = recs.slice().sort((a, b) => SNAP.heroPower(b) - SNAP.heroPower(a));
  const team = byPower.slice(0, 5);
  const power = team.map(SNAP.heroPower).reduce((a, b) => a + b, 0);   // = playerNinjaPower()

  return { S, state: st, label: who.label, rank: who.rank, id: who.id, level: who.level,
    vip_lv: who.vip_lv, power_column: who.power_top5, power, team, recs, byPower };
}

const close = async () => { try { await pool.end(); } catch (e) { /* đã đóng */ } };

module.exports = { SCHEMA, S, SNAP, list, load, byRank, close };
