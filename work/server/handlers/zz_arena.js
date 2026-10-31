// Arena (PkView / PkRankView / PkFoeItemRender).
// - MatchFighters: object keyed by rank, each value a PkVo record. PkVo maps def_heros/atk_heros
//   (JSON strings of [{hero_id}]) onto the player's own heroes, so lineups use the admin's hero ids.
// - ArenaRank: ranks[] of PkVo records (NPCs plus the admin).
// - PlayerArenaInfo [player_id]: def_heros is a JSON string of full hero records (Hero.initUpdate).
const S = require("../state");
const heroIds = S.NPC_IDS;
const ownIds = () => Object.keys(S.heroes).map(Number).slice(0, 3);
// The formation saved with SetArenaLineup (team 1 = attack, 2 = defense; z_seed_social.js), else the
// first three own heroes for a player who never saved one.
const lineupOf = (team) => {
  const saved = S.arena.lineups[team];
  return saved ? (saved[0] || []).filter((id) => S.heroes[id]) : ownIds();
};
const names = ["Kakashi Hatake", "Rock Lee", "Hyuga Neji", "Gaara", "Uchiha Itachi"];
// Hạng của người chơi trong bảng xếp hạng của bản test (5 NPC + người chơi). Là state của nhân vật
// (S.arena.rank, khởi tạo 6 ở state.js) chứ không phải hằng số, để ArenaFight/thư thưởng hạng/ thành tựu
// đọc cùng một con số.
const ADMIN_RANK = names.length + 1;

function lineupIds(i) { return heroIds.slice(i * 3, i * 3 + 3); }

function fighter(i) {
  const lineup = JSON.stringify(lineupIds(i).map((hero_id) => ({ hero_id })));
  return {
    fighter_id: 900000 + i + 1, player_id: 900000 + i + 1, player_name: names[i], player_lv: 45 + i,
    icon: 10010, fight_value: 150000 + i * 25000, rank: i + 1, server_id: 1, win_count: 10 * (i + 1),
    atk_heros: lineup, def_heros: lineup,
  };
}

// Chiến lực của một ninja = công thức client (Hero.getPower: hp*0.1 + atk*0.6 + def*0.3 + mp*0.6 +
// mp_def*0.3 + cri*25 + mp_cri*25 + tổng cấp kỹ năng*4). Trước T4c hàng của mình trong bảng xếp hạng
// ghi cứng fight_value 120000 cho mọi tài khoản (dữ liệu mồi: tài khoản mới "có" 120.000 chiến lực).
function heroPower(h) {
  if (!h) return 0;
  let skill = 0;
  for (let i = 1; i <= 12; i++) skill += Number(h["skill_" + i + "_lv"]) || 0;
  return Math.floor((h.hp || 0) * 0.1 + (h.atk || 0) * 0.6 + (h.def || 0) * 0.3 + (h.mp || 0) * 0.6
    + (h.mp_def || 0) * 0.3 + (h.cri || 0) * 25 + (h.mp_cri || 0) * 25 + skill * 4);
}

function adminRow() {
  const p = global.__player || {};
  const lineup = (team) => JSON.stringify(lineupOf(team).map((hero_id) => ({ hero_id })));
  const power = lineupOf(2).reduce((sum, id) => sum + heroPower(S.heroes[id]), 0);
  return {
    // Tên hiển thị đúng như HUD: tài khoản mới chưa đặt tên thì để rỗng, không tự nhận là "Admin".
    fighter_id: S.currentPlayerId(), player_id: S.currentPlayerId(), player_name: String(p.team_name || ""), player_lv: p.team_lv || 50,
    icon: p.icon || 10010, fight_value: power, rank: Number(S.arena.rank) || ADMIN_RANK, server_id: S.server_id || 1, win_count: 0,
    atk_heros: lineup(1), def_heros: lineup(2),
  };
}

module.exports = {
  MatchFighters: () => {
    const out = {};
    names.forEach((_, i) => { out[i + 1] = fighter(i); });
    return out;
  },
  ArenaRank: () => ({ ranks: names.map((_, i) => fighter(i)).concat([adminRow()]) }),
  ArenaInfo: () => ({ fightCount: S.arena.fight_count, lastFightTime: 0, rank: Number(S.arena.rank) || ADMIN_RANK }),
  PlayerArenaInfo: (params = []) => {
    const id = Number(params[0]);
    const i = id - 900001;
    const npc = i >= 0 && i < names.length;
    const f = npc ? fighter(i) : adminRow();
    const recs = npc ? lineupIds(i).map((hid) => S.npcHero(hid, f.player_lv)) : lineupOf(2).map((hid) => S.heroes[hid]);
    return {
      def_heros: JSON.stringify(recs),
      fight_value: f.fight_value,
      win_count: f.win_count,
    };
  },
};
