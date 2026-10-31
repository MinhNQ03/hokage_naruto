// Arena (PkView / PkRankView / PkFoeItemRender).
// - MatchFighters: object keyed by rank, each value a PkVo record. PkVo maps def_heros/atk_heros
//   (JSON strings of [{hero_id}]) onto the player's own heroes, so lineups use the admin's hero ids.
// - ArenaRank: ranks[] of PkVo records (NPCs plus the admin).
// - PlayerArenaInfo [player_id]: def_heros is a JSON string of full hero records (Hero.initUpdate).
const S = require("../state");
const heroIds = S.NPC_IDS;
const ownIds = () => Object.keys(S.heroes).map(Number).slice(0, 3);
const names = ["Kakashi Hatake", "Rock Lee", "Hyuga Neji", "Gaara", "Uchiha Itachi"];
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

function adminRow() {
  const p = global.__player || {};
  const lineup = JSON.stringify(ownIds().map((hero_id) => ({ hero_id })));
  return {
    fighter_id: S.currentPlayerId(), player_id: S.currentPlayerId(), player_name: p.team_name || "Admin", player_lv: p.team_lv || 50,
    icon: p.icon || 10010, fight_value: 120000, rank: ADMIN_RANK, server_id: 1, win_count: 0,
    atk_heros: lineup, def_heros: lineup,
  };
}

module.exports = {
  MatchFighters: () => {
    const out = {};
    names.forEach((_, i) => { out[i + 1] = fighter(i); });
    return out;
  },
  ArenaRank: () => ({ ranks: names.map((_, i) => fighter(i)).concat([adminRow()]) }),
  ArenaInfo: () => ({ fightCount: S.arena.fight_count, lastFightTime: 0, rank: ADMIN_RANK }),
  PlayerArenaInfo: (params = []) => {
    const id = Number(params[0]);
    const i = id - 900001;
    const npc = i >= 0 && i < names.length;
    const f = npc ? fighter(i) : adminRow();
    const recs = npc ? lineupIds(i).map((hid) => S.npcHero(hid, f.player_lv)) : ownIds().map((hid) => S.heroes[hid]);
    return {
      def_heros: JSON.stringify(recs),
      fight_value: f.fight_value,
      win_count: f.win_count,
    };
  },
};
