// Arena (PkView / PkRankView / PkFoeItemRender) — bug #46 + #47.
//
// HỢP ĐỒNG VỚI CLIENT (đọc listener, không đoán):
//  · ArenaInfo: client dựng `new PkVo(data.rank)` (PkView.js:68) ⇒ `rank` phải là OBJECT PkVo của CHÍNH
//    người chơi, không phải số hạng. `lastFightTime` (giây) là mốc bắt đầu thời gian chờ, `fightCount` là
//    số lượt ĐÃ dùng (còn lại = PkView.DAILY_FIGHTS - fightCount, PkView.js:124-131).
//  · MatchFighters: object khoá theo hạng, mỗi giá trị một PkVo; client tự gán `pkVo.rank = index`
//    (PkView.js:97-100) nên khoá phải là hạng hiện tại của đối thủ.
//  · ArenaFight: client gửi [fighter_id, "FIGHT_SCENE", "id,id,…", 2, requestId] (PkTeamSet.js:563) và
//    đọc `arena_request_id` (khớp requestId), `skipReply` (1 = hiện thẳng bảng kết quả), `isWin` (1/0),
//    `settled`, `reward{gold, items[{id,count}]}`. Mock không có engine replay nên trả `skipReply: 1` và
//    tự quyết định kết quả bằng chính con số người chơi nhìn thấy: tổng chiến lực (`S.heroPower`, công
//    thức client) của đội ra trận so với đội thủ.
//  · ArenaFightReport [fighter_id, isWin, seed]: đường client BÁO KẾT QUẢ THẬT của trận nó vừa chạy
//    (FightScene.js:883-891, ReplayScene.js:695-757 — client đối chiếu `isWin` với replay). Kết quả client
//    báo là CHUẨN: nếu lệch với kết quả server vừa áp thì biên nhận misc.arenaLast được hoàn lại rồi áp
//    lại theo kết quả client.
//  · ArenaFightHistory: `history[]` → PkNoteVo {id, is_atk_win, rank_change, create_time, atk_*/def_*}.
//
// LUẬT (dau_truong.md): 5 lượt/ngày, chờ 600 s giữa hai trận (PkView.TIME_COLD), thắng mà hạng bên công
// thấp hơn (số lớn hơn) thì ĐỔI HẠNG với bên thủ. Vàng/điểm mỗi trận KHÔNG có trong config
// (dau_truong.md §9 "không xác định được từ config/client") nên một trận không tự đẻ ra tiền: điểm đấu
// trường/vật phẩm đến từ thư thưởng hạng 21:00 (side_effects.js, bảng arena_rank_box).
const S = require("../state");
const { E } = require("../errors");
const LIVE = require("../live_state");
const persist = require("../db/persist");
// Thư mốc hạng (loại 6/7) phát ở đây nhưng luật + chỗ ghi bảng `mail` nằm ở side_effects.js (một chỗ
// cho mọi hiệu ứng phụ, T3q4).
const SIDE = require("../side_effects");

const heroIds = S.NPC_IDS;
const ARENA_DAILY_FIGHTS = 5; // PkView.js:604 DAILY_FIGHTS
const ownIds = () => Object.keys(S.heroes).map(Number).slice(0, 3);
// The formation saved with SetArenaLineup (team 1 = attack, 2 = defense; z_seed_social.js), else the
// first three own heroes for a player who never saved one.
const lineupOf = (team) => {
  const saved = S.arena.lineups[team];
  return saved ? (saved[0] || []).filter((id) => S.heroes[id]) : ownIds();
};
const names = ["Kakashi Hatake", "Rock Lee", "Hyuga Neji", "Gaara", "Uchiha Itachi"];
// Hạng đầu tiên của một tài khoản mới: bảng xếp hạng của mock có 5 NPC + người chơi (state.js).
const ADMIN_RANK = names.length + 1;
const NPC_BASE = 900001; // fighter_id của NPC thứ i = NPC_BASE + i

function lineupIds(i) { return heroIds.slice(i * 3, i * 3 + 3); }
const isNpc = (fighterId) => { const i = Number(fighterId) - NPC_BASE; return i >= 0 && i < names.length; };
// Chiến lực của một đội = tổng `S.heroPower` từng ninja (công thức client, dùng chung với cứ điểm Cứ Điểm).
const teamPower = (recs) => (recs || []).reduce((sum, h) => sum + S.heroPower(h), 0);
// Đội thủ NPC dùng chính bộ ninja mà PlayerArenaInfo trả về (npcHero ở cấp của NPC).
const npcTeam = (i) => lineupIds(i).map((hid) => S.npcHero(hid, 45 + i));
const npcPower = (i) => teamPower(npcTeam(i));

// Hạng của NPC trong bảng xếp hạng CỦA NGƯỜI CHƠI. Thắng là ĐỔI hạng hai bên, nên phải nhớ hạng mới của
// NPC (nếu không bảng xếp hạng có hai người cùng hạng). state theo nhân vật: S.misc (isolation_audit).
const npcRanks = () => S.miscGet("arenaNpcRanks", () => ({}));
function npcRank(i) {
  const saved = Number(npcRanks()[NPC_BASE + i]);
  return saved > 0 ? saved : i + 1;
}

function fighter(i) {
  const lineup = JSON.stringify(lineupIds(i).map((hero_id) => ({ hero_id })));
  return {
    fighter_id: NPC_BASE + i, player_id: NPC_BASE + i, player_name: names[i], player_lv: 45 + i,
    icon: 10010, fight_value: npcPower(i), rank: npcRank(i), server_id: 1, win_count: 10 * (i + 1),
    atk_heros: lineup, def_heros: lineup,
  };
}

function adminRow() {
  const p = global.__player || {};
  const lineup = (team) => JSON.stringify(lineupOf(team).map((hero_id) => ({ hero_id })));
  return {
    // Tên hiển thị đúng như HUD: tài khoản mới chưa đặt tên thì để rỗng, không tự nhận là "Admin".
    fighter_id: S.currentPlayerId(), player_id: S.currentPlayerId(), player_name: String(p.team_name || ""),
    player_lv: p.team_lv || 1, icon: p.icon || 10010,
    fight_value: teamPower(lineupOf(2).map((id) => S.heroes[id])),
    rank: Number(S.arena.rank) || ADMIN_RANK, server_id: S.server_id || 1,
    win_count: Number(S.arena.win_count) || 0, atk_heros: lineup(1), def_heros: lineup(2),
  };
}

// Đối thủ theo fighter_id: NPC của bảng xếp hạng mock, hoặc một NHÂN VẬT THẬT (fighter_id = id nhân vật,
// như dòng của chính người chơi do adminRow() trả). null khi id không có thật.
// Đọc state của người khác CHỈ để hiển thị/tính chiến lực; mọi thay đổi hạng của họ đi qua
// persist.editOther (check_persist.js canh đúng cặp này).
function foeRow(fighterId) {
  const id = Number(fighterId);
  if (isNpc(id)) return fighter(id - NPC_BASE);
  const st = S.onlineState(id);
  if (!st) return null;
  const p = st.attr || {};
  const saved = st.arena && st.arena.lineups[2] ? (st.arena.lineups[2][0] || []) : [];
  const own = Object.keys(st.heroes).map(Number);
  const defRecs = (saved.length ? saved.filter((hid) => st.heroes[hid]) : own.slice(0, 3)).map((hid) => st.heroes[hid]);
  return {
    fighter_id: id, player_id: id, player_name: String(p.team_name || ""), player_lv: p.team_lv || 1,
    icon: p.icon || 10010, fight_value: teamPower(defRecs),
    rank: Number(st.arena && st.arena.rank) || 0, server_id: Number(st.server_id) || 1,
    win_count: Number(st.arena && st.arena.win_count) || 0,
    atk_heros: JSON.stringify(defRecs.map((h) => ({ hero_id: h.id }))),
    def_heros: JSON.stringify(defRecs.map((h) => ({ hero_id: h.id }))),
  };
}

// Lịch sử trận: mới nhất trước, giữ 20 dòng (PkFightNotes dựng PkNoteVo từ `history[]`).
function history() {
  if (!Array.isArray(S.arena.history)) S.arena.history = [];
  return S.arena.history;
}

// ---- áp kết quả một trận: hạng (đổi khi thắng), số trận thắng, lịch sử ---------------------------
// Trả về BIÊN NHẬN đủ để hoàn lại (ArenaFightReport có thể báo kết quả khác): hạng trước hai bên + id dòng
// lịch sử. Đối thủ là nhân vật thật thì hạng của họ là state CỦA NGƯỜI KHÁC ⇒ chỉ ghi qua editOther.
function settle(foe, isWin) {
  const me = adminRow();
  const myRank0 = Number(S.arena.rank) || ADMIN_RANK;
  const foeRank0 = Number(foe.rank) || 0;
  let rankChange = 0;
  let myRank = myRank0;
  if (isWin && foeRank0 > 0 && myRank0 > foeRank0) {
    // "Khiêu chiến thắng, nếu hạng bên công thấp hơn (số lớn hơn) sẽ đổi hạng với bên thủ" (dau_truong.md).
    myRank = foeRank0;
    rankChange = myRank0 - foeRank0;
    if (isNpc(foe.fighter_id)) npcRanks()[Number(foe.fighter_id)] = myRank0;
    else {
      persist.editOther(Number(foe.fighter_id), "ArenaFight", [foe.fighter_id], (st) => {
        if (st.arena) st.arena.rank = myRank0;
      });
    }
    S.arena.rank = myRank;
  }
  if (isWin) S.arena.win_count = (Number(S.arena.win_count) || 0) + 1;
  const best0 = Number(S.arena.best_rank) || ADMIN_RANK;
  if (myRank < best0) S.arena.best_rank = myRank;
  // Thư mốc hạng gửi Ở ĐÂY — nơi DUY NHẤT áp kết quả một trận (ArenaFight và ArenaFightReport đều đi
  // qua settle/unsettle), nên mỗi mốc chỉ một thư: loại 6 lần đầu vào top 2000, loại 7 khi hạng cao
  // nhất vừa được cải thiện (bug #48).
  SIDE.arenaFirst2kMail(S.getState());
  SIDE.arenaBestRankMail(S.getState(), best0, myRank);
  const note = {
    id: (Date.now() % 100000000) + history().length,
    is_atk_win: isWin ? 1 : 0,
    viewer_is_win: isWin ? 1 : 0,
    rank_change: rankChange,
    viewer_rank_change: rankChange,
    create_time: Math.floor(Date.now() / 1000),
    atk_id: me.fighter_id, atk_name: me.player_name, atk_lv: me.player_lv, atk_icon: me.icon,
    atk_win_count: Number(S.arena.win_count) || 0, atk_heros: me.atk_heros,
    def_id: foe.fighter_id, def_name: foe.player_name, def_lv: foe.player_lv, def_icon: foe.icon,
    def_win_count: Number(foe.win_count) || 0, def_heros: foe.def_heros || "[]",
    viewer_is_attacker: 1,
  };
  history().unshift(note);
  if (history().length > 20) history().length = 20;
  const receipt = { at: Math.floor(Date.now() / 1000), foeId: Number(foe.fighter_id), isWin: isWin ? 1 : 0,
    myRank0, foeRank0, noteId: note.id, npc: isNpc(foe.fighter_id) };
  S.misc.arenaLast = receipt;
  return receipt;
}

// Hoàn lại một biên nhận (khi client báo kết quả khác với ước lượng của mock).
function unsettle(receipt) {
  if (!receipt) return;
  S.arena.rank = Number(receipt.myRank0) || ADMIN_RANK;
  if (receipt.isWin) S.arena.win_count = Math.max(0, (Number(S.arena.win_count) || 0) - 1);
  const idx = history().findIndex((h) => Number(h.id) === Number(receipt.noteId));
  if (idx >= 0) history().splice(idx, 1);
  if (receipt.npc) npcRanks()[Number(receipt.foeId)] = Number(receipt.foeRank0) || 1;
  else {
    persist.editOther(Number(receipt.foeId), "ArenaFightReport", [receipt.foeId], (st) => {
      if (st.arena) st.arena.rank = Number(receipt.foeRank0) || 0;
    });
  }
  // best_rank là hạng cao nhất TỪNG đạt; hoàn lại một trận thắng có thể để lại mốc cao hơn thật — nó chỉ
  // nuôi thành tựu 70001-70004 + thư hạng, và hạng cao nhất đã đạt thì không "mất" khi thua lại.
}

// Một trận chỉ tiêu 1 lượt: kiểm lượt + thời gian chờ tại MỘT chỗ (ArenaFight là lệnh duy nhất tiêu lượt).
function fightAllowed() {
  if (Number(S.arena.fight_count) >= ARENA_DAILY_FIGHTS) return E.arenaNoFight();
  const left = LIVE.cdLeft(S.getState(), "arena");
  if (left > 0) return E.arenaCd(left);
  return null;
}

module.exports = {
  ArenaInfo: () => ({
    rank: adminRow(),
    fightCount: Number(S.arena.fight_count) || 0,
    lastFightTime: LIVE.cdAt(S.getState(), "arena"),
  }),
  MatchFighters: () => {
    const out = {};
    names.forEach((_, i) => { out[npcRank(i)] = fighter(i); });
    return out;
  },
  ArenaRank: () => ({ ranks: names.map((_, i) => fighter(i)).concat([adminRow()]).sort((a, b) => a.rank - b.rank) }),
  PlayerArenaInfo: (params = []) => {
    const id = Number((params || [])[0]);
    const f = foeRow(id);
    if (!f) return E.arenaFoe();
    const recs = isNpc(id) ? npcTeam(id - NPC_BASE) : lineupOf(2).map((hid) => S.heroes[hid]);
    return {
      def_heros: JSON.stringify(recs),
      fight_value: isNpc(id) ? npcPower(id - NPC_BASE) : f.fight_value,
      win_count: f.win_count,
    };
  },

  // Vào trận: kiểm lượt + chờ + đối thủ, tiêu 1 lượt, đặt mốc chờ 600 s rồi áp kết quả.
  // skipReply = 1: client hiện thẳng bảng kết quả bằng `isWin` server trả (PkTeamSet.js:519-530).
  ArenaFight: (params = []) => {
    const p = params || [];
    const foeId = Number(p[0]);
    if (!isNpc(foeId) && foeId === S.currentPlayerId()) return E.arenaSelf();
    const foe = foeRow(foeId);
    if (!foe) return E.arenaFoe();
    const fail = fightAllowed();
    if (fail) return fail;
    // Đội ra trận: danh sách id client gửi (params[2]); bỏ id không sở hữu.
    const sent = String(p[2] || "").split(",").map(Number).filter((id) => S.heroes[id]);
    const atk = sent.length ? sent : lineupOf(1);
    const atkPower = teamPower(atk.map((id) => S.heroes[id]));
    // Đội thủ: NPC dùng bộ ninja của nó; nhân vật thật dùng đội thủ đã lưu của họ (đọc, không sửa).
    const defPower = isNpc(foeId) ? npcPower(foeId - NPC_BASE) : Number(foe.fight_value) || 0;
    // Hoà cũng là thua: trận quá thời gian tính là thua (PkExplain_pkintro3 điều 3).
    const isWin = atkPower > defPower;
    S.arena.fight_count = (Number(S.arena.fight_count) || 0) + 1;
    LIVE.setCd(S.getState(), "arena");
    settle(foe, isWin);
    return {
      skipReply: 1, isWin: isWin ? 1 : 0, settled: 1, seed: 0, fight_data: "",
      reward: {}, arena_request_id: p[4],
    };
  },

  // Kết quả THẬT client vừa chạy: chuẩn hơn ước lượng của mock. Lệch thì hoàn lại rồi áp lại.
  ArenaFightReport: (params = []) => {
    const p = params || [];
    const foeId = Number(p[0]);
    const isWin = Number(p[1]) === 1;
    const last = S.misc.arenaLast;
    if (!last || Number(last.foeId) !== foeId) return E.fightExpired();
    if ((last.isWin === 1) !== isWin) {
      const foe = foeRow(foeId);
      if (!foe) return E.arenaFoe();
      unsettle(last);
      settle(foe, isWin);
    }
    return { isWin: isWin ? 1 : 0, reward: {} };
  },

  ArenaFightHistory: () => ({ history: history() }),
};
