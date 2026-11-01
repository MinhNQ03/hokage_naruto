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

const LADDER = require("../arena_ladder");

const ARENA_DAILY_FIGHTS = 5; // PkView.js:604 DAILY_FIGHTS
const ownIds = () => Object.keys(S.heroes).map(Number).slice(0, LADDER.TEAM_SIZE);
// The formation saved with SetArenaLineup (team 1 = attack, 2 = defense; z_seed_social.js), else the
// first own heroes for a player who never saved one.
const lineupOf = (team) => {
  const saved = S.arena.lineups[team];
  return saved ? (saved[0] || []).filter((id) => S.heroes[id]) : ownIds();
};
const teamPower = LADDER.teamPower;

// Hạng của mình = bảng xếp hạng CHUNG của server (arena_ladder.js). S.arena.rank chỉ là bản sao để thư
// thưởng/thành tựu đọc nhanh; luôn đồng bộ lại từ bảng ở đây.
function myRank() {
  const r = LADDER.rankOf(S.currentPlayerId());
  if (r && Number(S.arena.rank) !== r) S.arena.rank = r;
  return r;
}

function adminRow() {
  const p = global.__player || {};
  const lineup = (team) => JSON.stringify(lineupOf(team).map((hero_id) => ({ hero_id })));
  return {
    // Tên hiển thị đúng như HUD: tài khoản mới chưa đặt tên thì để rỗng, không tự nhận là "Admin".
    fighter_id: S.currentPlayerId(), player_id: S.currentPlayerId(), player_name: String(p.team_name || ""),
    player_lv: p.team_lv || 1, icon: p.icon || 10010,
    fight_value: teamPower(lineupOf(2).map((id) => S.heroes[id])),
    rank: myRank(), server_id: S.server_id || 1,
    win_count: Number(S.arena.win_count) || 0, atk_heros: lineup(1), def_heros: lineup(2),
  };
}

// Thẻ đội thủ của CHÍNH mình gửi vào bảng (để người khác khiêu chiến được cả khi mình offline).
function saveMyCard() {
  const row = adminRow();
  if (!row.rank) return;
  const def = lineupOf(2).map((id) => S.heroes[id]).filter(Boolean);
  LADDER.saveCard(S.currentPlayerId(), Object.assign({}, row, { def_recs: def }));
}

// Đối thủ theo fighter_id: NPC giữ một hạng trống, hoặc một NHÂN VẬT THẬT (online: state đang chạy;
// offline: thẻ đội thủ đã lưu). null khi id không có thật. Thẻ trả kèm `def_recs` (bản ghi ninja đội thủ).
function foeRow(fighterId) {
  const id = Number(fighterId);
  if (LADDER.isNpcId(id)) {
    const rank = LADDER.npcRankOf(id);
    // Hạng này đã có người thật giữ: NPC đó không còn — TRỪ khi người giữ không dựng được thẻ (offline,
    // chưa từng lưu thẻ đội thủ: dữ liệu trước bản sửa). Khi đó danh sách (rowAt) hiện NPC của hạng, nên
    // đánh cũng phải được NPC đó; nếu không người chơi thấy đối thủ mà bấm đánh lại báo "không tìm thấy".
    const h = LADDER.holder(rank);
    if (h && (h === S.currentPlayerId() || realFoeRow(h))) return null;
    const row = LADDER.npcRow(rank);
    return Object.assign(row, { def_recs: LADDER.npcTeam(rank) });
  }
  return realFoeRow(id);
}
function realFoeRow(id) {
  const rank = LADDER.rankOf(id);
  if (!rank) return null;
  const st = S.onlineState(id);
  if (st) {
    const p = st.attr || {};
    const saved = st.arena && st.arena.lineups[2] ? (st.arena.lineups[2][0] || []) : [];
    const own = Object.keys(st.heroes).map(Number);
    const defRecs = (saved.length ? saved.filter((hid) => st.heroes[hid]) : own.slice(0, LADDER.TEAM_SIZE)).map((hid) => st.heroes[hid]);
    const heros = JSON.stringify(defRecs.map((h) => ({ hero_id: h.hero_id || h.id })));
    return {
      fighter_id: id, player_id: id, player_name: String(p.team_name || ""), player_lv: p.team_lv || 1,
      icon: p.icon || 10010, fight_value: teamPower(defRecs), rank, server_id: Number(st.server_id) || 1,
      win_count: Number(st.arena && st.arena.win_count) || 0, atk_heros: heros, def_heros: heros, def_recs: defRecs,
    };
  }
  const card = LADDER.cardOf(id);
  return card ? Object.assign({}, card, { rank }) : null;
}
const publicRow = (row) => { const out = Object.assign({}, row); delete out.def_recs; return out; };
// Thẻ hiển thị cho một hạng (bảng xếp hạng / danh sách đối thủ).
function rowAt(rank) {
  const pid = LADDER.holder(rank);
  if (!pid) return LADDER.npcRow(rank);
  if (pid === S.currentPlayerId()) return adminRow();
  const f = foeRow(pid);
  return f ? publicRow(f) : LADDER.npcRow(rank);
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
  const myRank0 = me.rank;
  const foeRank0 = Number(foe.rank) || 0;
  let rankChange = 0;
  let swap = null;
  if (isWin && foeRank0 > 0 && myRank0 > foeRank0) {
    // "Khiêu chiến thắng, nếu hạng bên công thấp hơn (số lớn hơn) sẽ đổi hạng với bên thủ" (dau_truong.md).
    swap = LADDER.swapWin(S.currentPlayerId(), foeRank0);
    if (swap) {
      rankChange = myRank0 - foeRank0;
      S.arena.rank = foeRank0;
      // Bản sao hạng trong state của đối thủ THẬT đang online: chỉ ghi qua editOther (check_persist).
      if (swap.foePid) {
        persist.editOther(swap.foePid, "ArenaFight", [swap.foePid], (st) => { if (st.arena) st.arena.rank = myRank0; });
      }
    }
  }
  if (isWin) S.arena.win_count = (Number(S.arena.win_count) || 0) + 1;
  const myRankNow = myRank();
  const best0 = Number(S.arena.best_rank) || 0;
  if (myRankNow && (!best0 || myRankNow < best0)) S.arena.best_rank = myRankNow;
  // Thư mốc hạng gửi Ở ĐÂY — nơi DUY NHẤT áp kết quả một trận (ArenaFight và ArenaFightReport đều đi
  // qua settle/unsettle), nên mỗi mốc chỉ một thư: loại 6 lần đầu vào top 2000, loại 7 khi hạng cao
  // nhất vừa được cải thiện (bug #48).
  SIDE.arenaFirst2kMail(S.getState());
  if (best0) SIDE.arenaBestRankMail(S.getState(), best0, myRankNow);
  saveMyCard();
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
    myRank0, foeRank0, noteId: note.id, swap };
  S.misc.arenaLast = receipt;
  return receipt;
}

// Hoàn lại một biên nhận (khi client báo kết quả khác với ước lượng của mock).
function unsettle(receipt) {
  if (!receipt) return;
  if (receipt.swap) {
    LADDER.unswap(receipt.swap);
    if (receipt.swap.foePid) {
      persist.editOther(receipt.swap.foePid, "ArenaFightReport", [receipt.swap.foePid], (st) => {
        if (st.arena) st.arena.rank = Number(receipt.foeRank0) || 0;
      });
    }
  }
  S.arena.rank = myRank() || Number(receipt.myRank0) || 0;
  if (receipt.isWin) S.arena.win_count = Math.max(0, (Number(S.arena.win_count) || 0) - 1);
  const idx = history().findIndex((h) => Number(h.id) === Number(receipt.noteId));
  if (idx >= 0) history().splice(idx, 1);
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

// Vào đấu trường: lần đầu thì bốc một hạng trống 2000–4000. Mốc mở cấp 10 (ARENA_OPEN_LV) do client chặn
// (MainScene.js:336 chỉ hiện toà Đấu trường khi team_lv ≥ ARENA_OPEN_LV).
function enter() {
  const r = LADDER.ensureRank(S.currentPlayerId());
  if (!r) return E.arenaFull();
  S.arena.rank = r;
  if (!Number(S.arena.best_rank)) S.arena.best_rank = r;
  // Có hạng là phải có thẻ đội thủ: người chỉ mở danh sách đối thủ/BXH (chưa gọi ArenaInfo) rồi offline
  // vẫn phải bị khiêu chiến được (thiếu thẻ ⇒ hạng của họ thành "NPC ma" ở danh sách người khác).
  if (!LADDER.cardOf(S.currentPlayerId())) saveMyCard();
  return null;
}

module.exports = {
  ArenaInfo: () => {
    const fail = enter();
    if (fail) return fail;
    saveMyCard();
    return {
      rank: adminRow(),
      fightCount: Number(S.arena.fight_count) || 0,
      lastFightTime: LIVE.cdAt(S.getState(), "arena"),
    };
  },
  MatchFighters: () => {
    const fail = enter();
    if (fail) return fail;
    const out = {};
    for (const r of LADDER.matchRanks(myRank())) out[r] = rowAt(r);
    return out;
  },
  ArenaRank: () => {
    const fail = enter();
    if (fail) return fail;
    const ranks = [];
    for (let r = 1; r <= 50; r++) ranks.push(rowAt(r));
    const mine = myRank();
    if (mine > 50) ranks.push(adminRow());
    return { ranks };
  },
  PlayerArenaInfo: (params = []) => {
    const id = Number((params || [])[0]);
    const f = foeRow(id);
    if (!f) return E.arenaFoe();
    return { def_heros: JSON.stringify(f.def_recs || []), fight_value: f.fight_value, win_count: f.win_count };
  },

  // Vào trận: kiểm lượt + chờ + đối thủ, tiêu 1 lượt, đặt mốc chờ 600 s rồi áp kết quả.
  // skipReply = 1: client hiện thẳng bảng kết quả bằng `isWin` server trả (PkTeamSet.js:519-530).
  ArenaFight: (params = []) => {
    const p = params || [];
    const foeId = Number(p[0]);
    if (foeId === S.currentPlayerId()) return E.arenaSelf();
    const locked = enter();
    if (locked) return locked;
    const foe = foeRow(foeId);
    if (!foe) return E.arenaFoe();
    const fail = fightAllowed();
    if (fail) return fail;
    // Đội ra trận: danh sách id client gửi (params[2]); bỏ id không sở hữu.
    const sent = String(p[2] || "").split(",").map(Number).filter((id) => S.heroes[id]);
    const atk = sent.length ? sent : lineupOf(1);
    const atkPower = teamPower(atk.map((id) => S.heroes[id]));
    // Đội thủ: NPC dùng bộ ninja của nó; nhân vật thật dùng đội thủ đã lưu của họ (đọc, không sửa).
    const defPower = Number(foe.fight_value) || 0;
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
  // Lưu đội hình (z_seed_social.js) rồi cập nhật thẻ đội thủ trong bảng xếp hạng: người khác khiêu chiến
  // lúc mình offline phải gặp đúng đội thủ mới.
  SetArenaLineup: (params = []) => {
    const r = require("./z_seed_social").SetArenaLineup(params);
    if (!r || !r.error) saveMyCard();
    return r;
  },
};
