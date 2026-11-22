// Arena (PkView / PkRankView / PkFoeItemRender) — bug #46 + #47.
//
// HỢP ĐỒNG VỚI CLIENT (đọc listener, không đoán):
//  · ArenaInfo: client dựng `new PkVo(data.rank)` (PkView.js:68) ⇒ `rank` phải là OBJECT PkVo của CHÍNH
//    người chơi, không phải số hạng. `lastFightTime` (giây) là mốc bắt đầu thời gian chờ, `fightCount` là
//    số lượt ĐÃ dùng (còn lại = PkView.DAILY_FIGHTS - fightCount, PkView.js:124-131).
//  · MatchFighters: object khoá theo hạng, mỗi giá trị một PkVo; client tự gán `pkVo.rank = index`
//    (PkView.js:97-100) nên khoá phải là hạng hiện tại của đối thủ.
//  · ArenaFight: client gửi [fighter_id, "FIGHT_SCENE", "id,id,…", 2, requestId] (PkTeamSet.js:563) và
//    đọc `arena_request_id` (khớp requestId), `local_fight` + `def_heros`/`seed` (client TỰ CHẠY trận như
//    PvE rồi báo kết quả), hoặc `skipReply` (1 = hiện thẳng bảng kết quả) / `fight_data` (replay) của
//    đường cũ. #117: mock KHÔNG có engine mô phỏng nên server KHÔNG được đoán kết quả — trước đây nó so
//    tổng chiến lực rồi trả `skipReply: 1`, người chơi không thấy trận và gần như luôn "thất bại".
//  · ArenaFightReport [fighter_id, isWin, seed, fight_data]: đường client BÁO KẾT QUẢ THẬT của trận nó
//    vừa chạy (FightScene.js:883-891, ReplayScene.js:695-757). Đây là nơi DUY NHẤT áp hạng/lịch sử
//    (#117); biên nhận trận đang chạy nằm ở arena_match.js (misc.arenaPending). Tham số 4 (client thêm)
//    là biên bản REPLAY do chính engine vừa chạy ghi ra — lưu ở arena_replay.js để Lịch sử xem lại và
//    chia sẻ trận ra đúng trận đó. Không có biên bản ⇒ không lưu gì (không bịa replay).
//  · ArenaFightHistory: `history[]` → PkNoteVo {id, is_atk_win, rank_change, create_time, atk_*/def_*}.
//
// LUẬT (dau_truong.md): 5 lượt/ngày, chờ 600 s giữa hai trận (PkView.TIME_COLD), thắng mà hạng bên công
// thấp hơn (số lớn hơn) thì ĐỔI HẠNG với bên thủ. Vàng/điểm mỗi trận KHÔNG có trong config
// (dau_truong.md §9 "không xác định được từ config/client") nên một trận không tự đẻ ra tiền: điểm đấu
// trường/vật phẩm đến từ thư thưởng hạng 21:00 (side_effects.js, bảng arena_rank_box).
const S = require("../state");
const { E } = require("../errors");
const TUNE = require("../tunables");
const LIVE = require("../live_state");
const persist = require("../db/persist");
// Thư mốc hạng (loại 6/7) phát ở đây nhưng luật + chỗ ghi bảng `mail` nằm ở side_effects.js (một chỗ
// cho mọi hiệu ứng phụ, T3q4).
const SIDE = require("../side_effects");

const LADDER = require("../arena_ladder");
// ẢNH CHỤP ninja đối thủ (#168): đủ trường client cần + chiến lực theo đúng công thức client.
const SNAP = require("../hero_snapshot");
// Một trận đang chạy: biên nhận (hạng/đội hai bên + seed) — căn cứ DUY NHẤT để áp kết quả client báo.
const MATCH = require("../arena_match");
// Biên bản replay của trận (client chạy trận + ghi) — nguồn cho "xem lại" và "chia sẻ trận".
const REPLAY = require("../arena_replay");

// T31 #176: MẶC ĐỊNH của tunable `arena.daily_fights`; mọi chỗ kiểm lượt đọc qua TUNE.get.
const ARENA_DAILY_FIGHTS = 5; // PkView.js:604 DAILY_FIGHTS
const ownIds = () => Object.keys(S.heroes).map(Number).slice(0, LADDER.TEAM_SIZE);
// The formation saved with SetArenaLineup (team 1 = attack, 2 = defense; z_seed_social.js), else the
// first own heroes for a player who never saved one.
const lineupOf = (team) => {
  const saved = S.arena.lineups[team];
  return saved ? (saved[0] || []).filter((id) => S.heroes[id]) : ownIds();
};

// Hạng của mình = bảng xếp hạng CHUNG của server (arena_ladder.js). S.arena.rank chỉ là bản sao để thư
// thưởng/thành tựu đọc nhanh; luôn đồng bộ lại từ bảng ở đây.
function myRank() {
  const r = LADDER.rankOf(S.currentPlayerId());
  if (r && Number(S.arena.rank) !== r) S.arena.rank = r;
  return r;
}

// Ảnh chụp đội hình của một bên: đủ trường (client dựng Hero bằng `initUpdate`) + chiến lực client.
function snapLineup(team) {
  // #163: chỉ số gốc + duyên của CHÍNH chủ đội này. `saveMyCard` đã đổi `current` sang state của người
  // cần lưu trước khi gọi, nên `S.getState()` ở đây LÀ chủ đội.
  return SNAP.snapshotTeam(lineupOf(team).map((id) => S.heroes[id]).filter(Boolean), S.misc.secrets || [], S.getState());
}
function adminRow() {
  const p = global.__player || {};
  const atk = snapLineup(1);
  const def = snapLineup(2);
  return {
    // Tên hiển thị đúng như HUD: tài khoản mới chưa đặt tên thì để rỗng, không tự nhận là "Admin".
    fighter_id: S.currentPlayerId(), player_id: S.currentPlayerId(), player_name: String(p.team_name || ""),
    player_lv: p.team_lv || 1, icon: p.icon || 10010,
    fight_value: SNAP.totalPower(def),
    rank: myRank(), server_id: S.server_id || 1,
    win_count: Number(S.arena.win_count) || 0,
    atk_heros: JSON.stringify(atk), def_heros: JSON.stringify(def),
  };
}

// Thẻ đội thủ của CHÍNH mình gửi vào bảng (để người khác khiêu chiến được cả khi mình offline).
// J98 (#168 phần offline): `st` = state của nhân vật cần lưu, bỏ trống = state ĐANG chạy
// (ArenaInfo / SetArenaLineup / sau trận). index.js gọi hàm này lúc socket đóng, khi `current` có thể
// đã là nhân vật KHÁC ⇒ phải chạy trên state được truyền vào: đổi `current` + global.__player y như
// persist.editOther rồi trả lại (một chỗ giữ nguyên cách repo "chạy lệnh cho state khác").
function saveMyCard(st) {
  const swap = !!(st && st.heroes && st.player);
  const prev = S.getState(), prevPlayer = global.__player, prevServer = global.__server_id;
  try {
    if (swap) { S.setState(st); global.__player = st.attr; global.__server_id = st.server_id || 0; }
    const row = adminRow();
    if (!row.rank) return;
    // Thẻ đội thủ = ẢNH CHỤP đầy đủ (đủ trường + `fight_value`), nên người khiêu chiến lúc mình offline
    // vẫn thấy đúng chiến lực/đội hình thật (thẻ nằm trong Postgres, arena_ladder.saveCard).
    const def = snapLineup(2);
    LADDER.saveCard(S.currentPlayerId(), Object.assign({}, row, { def_recs: def }));
  } finally {
    if (swap) { S.setState(prev); global.__player = prevPlayer; global.__server_id = prevServer; }
  }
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
  // Đội thủ NGƯỜI THẬT: online lấy state sống, offline lấy thẻ đội thủ đã lưu trong Postgres — cả hai đi
  // qua CÙNG một ảnh chụp (hero_snapshot.team) nên danh sách/xem thông tin/trận đều thấy đủ ninja.
  // Trước đây online chỉ gửi [{hero_id}] và chiến lực tính bằng công thức rút gọn (#168).
  const t = SNAP.team(id);
  if (!t || !t.recs.length) {
    const card = LADDER.cardOf(id);
    return card ? Object.assign({}, card, { rank }) : null;
  }
  const heros = JSON.stringify(t.recs);
  return {
    fighter_id: id, player_id: id, player_name: t.name, player_lv: t.lv, icon: t.icon,
    fight_value: SNAP.totalPower(t.recs), rank, server_id: t.server_id || 1,
    win_count: t.win_count, atk_heros: heros, def_heros: heros, def_recs: t.recs,
  };
}
const publicRow = (row) => { const out = Object.assign({}, row); delete out.def_recs; return out; };
// Thẻ đội thủ lưu trong server_store là ảnh chụp ninja từ lần trước: `has_awake` có thể là 0 dù
// quality >= 12 (bản ghi cũ). Luật thức tỉnh chỉ nằm ở state.js `awakeFlag` ⇒ chuẩn hoá khi TRẢ cho client.
// Mọi bản ghi gửi cho client (def_heros, PlayerArenaInfo, trận local_fight) đi qua ảnh chụp: thẻ đội thủ
// CŨ lưu trước bản sửa vẫn được bổ sung `has_awake`/`fight_value`, không mất trường nào đã có.
const defRecsOf = (recs) => SNAP.snapshotTeam(recs, null);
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
// `receipt` = biên nhận lúc vào trận (arena_match.arm): chụp sẵn hạng hai bên + hai đội, nên dòng lịch
// sử đúng kể cả khi đội hình/hạng đã đổi trong lúc đánh. Kết quả là của TRẬN client vừa chạy — server
// không tự đoán (#117). Đối thủ là nhân vật thật thì hạng của họ là state CỦA NGƯỜI KHÁC ⇒ chỉ ghi qua
// editOther.
function settle(receipt, isWin) {
  const foeRank0 = Number(receipt.foeRank) || 0;
  const myRank0 = Number(receipt.myRank) || 0;
  let rankChange = 0;
  if (isWin && foeRank0 > 0) {
    // T64: đổi chỗ với ĐÚNG người đã đánh nếu họ vẫn hạng cao hơn người đánh lúc chốt (swapWin chặn phần "vẫn cao hơn");
    // không bao giờ đổi với người khác đang giữ hạng cũ của họ. Thắng người hạng thấp hơn ⇒ không đổi (J99).
    const target = LADDER.foeTargetRank(receipt.foe, foeRank0, LADDER.rankOf, LADDER.holder);
    const swap = target ? LADDER.swapWin(S.currentPlayerId(), target) : null;
    if (swap) {
      rankChange = swap.myRank0 - swap.foeRank0;
      S.arena.rank = swap.foeRank0;
      // Bản sao hạng trong state của đối thủ THẬT: MỘT đường (online áp ngay, offline áp lúc Login).
      if (swap.foePid) require("../pending_edits").push(swap.foePid, { type: "rank", key: "arena", rank: swap.myRank0 }, "ArenaFight");
    }
  }
  if (isWin) S.arena.win_count = (Number(S.arena.win_count) || 0) + 1;
  // #169: NGƯỜI BỊ ĐÁNH cũng phải có một dòng lịch sử của chính họ — cùng trận, thắng/thua ĐẢO, hạng
  // của họ đổi NGƯỢC lại (họ đi từ foeRank0 xuống myRank0 khi hai hạng vừa đổi chỗ). NPC không có state
  // nên MATCH.defNote tự bỏ qua. `receipt.defRow` để ArenaFightReport lưu biên bản replay cho dòng đó.
  receipt.defRow = MATCH.defNote(receipt, isWin, -rankChange, null, Number(S.arena.win_count) || 0);
  const myRankNow = myRank();
  const best0 = Number(S.arena.best_rank) || 0;
  if (myRankNow && (!best0 || myRankNow < best0)) S.arena.best_rank = myRankNow;
  // Thư thưởng gửi Ở ĐÂY — nơi DUY NHẤT áp kết quả một trận (ArenaFightReport). LUẬT CHỦ GAME 2/11:
  // loại 7 = KC leo hạng = best_cũ - hạng_mới (chỉ phần lần đầu đạt tới, best_cũ = 0 ⇒ không có KC);
  // loại 6 = mốc lần đầu top 2000 (top 1000/top 100 dùng loại 3 + params.intro), mỗi mốc 1000 KC
  // đúng MỘT lần (bug #48 + #133 sửa lại ở J60b).
  SIDE.arenaRankMails(S.getState(), best0, myRankNow)
    .catch((e) => console.log("[arena-mail] " + e.message));
  saveMyCard();
  return MATCH.note(S.getState(), receipt, isWin, rankChange, Number(S.arena.win_count) || 0, true);
}

// Một trận chỉ tiêu 1 lượt: kiểm lượt + thời gian chờ tại MỘT chỗ (ArenaFight là lệnh duy nhất tiêu lượt).
function fightAllowed() {
  if (Number(S.arena.fight_count) >= TUNE.get("arena.daily_fights")) return E.arenaNoFight();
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

// ---------------------------------------------------------------- danh sách ĐANG hiện (client vẽ)
// PkView vẽ 5 ô từ `MatchFighters` (nút "Đổi" gọi lại đúng lệnh này) và màn Bảng xếp hạng vẽ từ
// `ArenaRank`. Danh sách lần gần nhất lưu theo NHÂN VẬT (S.misc.arenaFoes, phân loại ở live_state.js):
//   · `ranks` = 5 hạng đang hiện ⇒ lần bốc sau phải KHÁC lần trước (#116, nút "Đổi" phải đổi danh sách),
//   · `ids`   = fighter_id của 5 ô, `board` = của bảng xếp hạng vừa mở, `pick` = đối thủ vừa bấm xem
//     chi tiết ⇒ ArenaFight chỉ nhận đối thủ ĐANG HIỆN (và mọi đối thủ hiện ra đều đánh được — #115).
function shownBag() {
  const b = S.misc.arenaFoes;
  const ok = b && typeof b === "object" && !Array.isArray(b);
  if (!ok) S.misc.arenaFoes = { ranks: [], ids: [], board: [], pick: 0 };
  const bag = S.misc.arenaFoes;
  for (const k of ["ranks", "ids", "board"]) if (!Array.isArray(bag[k])) bag[k] = [];
  if (!Number(bag.pick)) bag.pick = 0;
  return bag;
}
const idsOf = (rows) => rows.map((row) => Number(row && row.fighter_id)).filter(Boolean);
function showList(rows) {
  const bag = shownBag();
  bag.ranks = rows.map((row) => Number(row.rank)).filter(Boolean);
  bag.ids = idsOf(rows);
  return rows;
}

// T45: SERVER mô phỏng cả trận (battle/engine_node.js = chính engine client, chạy trong worker_threads) rồi
// trả biên bản `fight_data` + isWin + settled:true; client chỉ PHÁT LẠI (PkTeamSet.js:506-562 → ReplayScene).
// Hạng/lịch sử/thưởng chốt NGAY ở đây bằng đúng `settle` cũ (ArenaFightReport trước kia). Khác bản #117:
// KHÔNG còn `local_fight` (client tự đánh) cho Đấu trường.
const SIM = require("../battle/pool");
// T45b: luồng CŨ (#117, trước T45) làm DỰ PHÒNG: engine server hỏng/tắt (BATTLE_SERVER=0)/mô phỏng lỗi ⇒ trả
// `local_fight` để client tự đánh; hạng/lịch sử chốt ở ArenaFightReport. Người chơi không bao giờ thấy lỗi.
function localFight(foe, seed, requestId) {
  return {
    skipReply: 0, local_fight: 1, fight_data: "", seed, settled: false, reward: {},
    arena_request_id: requestId,
    foe_id: Number(foe.fighter_id),
    def_heros: JSON.stringify(defRecsOf(foe.def_recs)),
    def_name: String(foe.player_name || ""), def_lv: Number(foe.player_lv) || 1,
    def_icon: Number(foe.icon) || 10010,
  };
}
const BG = require("../battle/bg_settle");
// Test cũ: reply đồng bộ có biên bản (xem ArenaFight). Mặc định TẮT; chỉ có hiệu lực khi MOCK_TEST=1.
const SYNC_REPLY = process.env.MOCK_TEST === "1" && process.env.BATTLE_SYNC_REPLY === "1";
const MAX_TEAM = 5; // client chỉ cho đội tối đa 5 (PkTeamSet.js:174), engine chỉ có 5 vị trí mỗi bên

// Biên bản replay client gửi kèm kết quả: kiểm ĐÚNG dạng mà chính client đòi khi phát lại
// (PkTeamSet.js:605 — `bm` chuỗi, `result` boolean, `seed` khớp trận, `arena_protocol === 2`,
// `maxframetime > 0`). Sai dạng ⇒ KHÔNG lưu (không bao giờ phục vụ một replay giả); kết quả trận vẫn áp
// theo client báo (nguồn chuẩn, #47) — chỉ mất phần xem lại của đúng trận đó.
function replayRecord(raw, seed, isWin) {
  // Luật kiểm dạng biên bản nằm MỘT chỗ (arena_replay.validRecord) — Lôi Đài dùng lại đúng luật này.
  return REPLAY.validRecord(raw, seed, isWin);
}

module.exports = {
  ArenaInfo: () => BG.settleThen(S.currentPlayerId(), "arena", "mở màn", () => {
    const fail = enter();
    if (fail) return fail;
    saveMyCard();
    return {
      rank: adminRow(),
      fightCount: Number(S.arena.fight_count) || 0,
      lastFightTime: LIVE.cdAt(S.getState(), "arena"),
    };
  }),
  // Nút "Đổi" (#116): mỗi lần gọi bốc 5 hạng KHÁC lần trước, trong dải cao hơn mình.
  MatchFighters: () => {
    const fail = enter();
    if (fail) return fail;
    // T219: client PkView vẽ đúng 3 ô (updateFoeData i<3) sau khi SẮP hạng tăng dần ⇒ trả 5 (TEAM_SIZE
    // mặc định) thì 2 hạng cao số nhất (vd 10, 11 khi mình hạng 12) không bao giờ hiện. Bốc đúng 3.
    const ranks = LADDER.matchRanks(myRank(), shownBag().ranks, undefined, 3);
    const rows = ranks.map((r) => rowAt(r));
    showList(rows);
    const out = {};
    for (const row of rows) out[Number(row.rank)] = row;
    return out;
  },
  ArenaRank: () => {
    const fail = enter();
    if (fail) return fail;
    const ranks = [];
    for (let r = 1; r <= 50; r++) ranks.push(rowAt(r));
    const mine = myRank();
    if (mine > 50) ranks.push(adminRow());
    // Bảng xếp hạng cũng là danh sách người chơi ĐANG nhìn ⇒ hàng trong đó đánh được (#115).
    shownBag().board = idsOf(ranks);
    return { ranks };
  },
  PlayerArenaInfo: (params = []) => {
    const id = Number((params || [])[0]);
    const f = foeRow(id);
    if (!f) return E.arenaFoe();
    // Client LUÔN gửi lệnh này khi người chơi bấm vào một đối thủ, TRƯỚC khi mở màn đội hình để đánh
    // (PkFoeItemRender.onPk, PkRankItemRender.onShow ⇒ PkFoeDetial ⇒ PkTeamSet) ⇒ nhớ id vừa xem.
    shownBag().pick = id;
    return { def_heros: JSON.stringify(defRecsOf(f.def_recs)), fight_value: f.fight_value, win_count: f.win_count };
  },

  // Vào trận: kiểm lượt + chờ + đối thủ, TIÊU 1 lượt, đặt mốc chờ 600 s, rồi để SERVER mô phỏng trận (worker)
  // và CHỐT kết quả ngay (T45). Handler trả `{__async, done}` — index.js chờ worker rồi gọi `done` trong đúng
  // state của người chơi. Mô phỏng lỗi/quá hạn ⇒ hoàn lại lượt + CD (người chơi không mất lượt oan).
  ArenaFight: (params = []) => {
    const p = params || [];
    const foeId = Number(p[0]);
    if (foeId === S.currentPlayerId()) return E.arenaSelf();
    BG.flush(S.currentPlayerId(), "arena", "trận mới cùng loại"); // T61: trận trước chưa có báo cáo ⇒ chốt theo server TRƯỚC khi mở trận mới
    const locked = enter();
    if (locked) return locked;
    const foe = foeRow(foeId);
    if (!foe) return E.arenaFoe();
    // Chỉ khiêu chiến đối thủ ĐANG hiện (5 ô MatchFighters / bảng xếp hạng vừa mở): #116.
    const bag = shownBag();
    if (!bag.ids.includes(foeId) && !bag.board.includes(foeId) && Number(bag.pick) !== foeId) return E.arenaFoe();
    const fail = fightAllowed();
    if (fail) return fail;
    // Đội ra trận: danh sách id client gửi (params[2]); bỏ id không sở hữu.
    const sent = String(p[2] || "").split(",").map(Number).filter((id) => S.heroes[id]);
    const atkIds = (sent.length ? sent : lineupOf(1)).slice(0, MAX_TEAM);
    const atkRecs = SNAP.snapshotTeam(atkIds.map((id) => S.heroes[id]), S.misc.secrets || [], S.getState());
    const defRecs = defRecsOf(foe.def_recs).slice(0, MAX_TEAM);
    if (!atkRecs.length || !defRecs.length) return E.arenaFoe();
    // Biên nhận cũ chưa có kết quả (không còn xảy ra với đường server, nhưng còn từ phiên cũ): bỏ.
    MATCH.take(S.getState(), "arena");
    const prevCd = LIVE.cdAt(S.getState(), "arena");
    S.arena.fight_count = (Number(S.arena.fight_count) || 0) + 1;
    // Lượt ĐÃ MUA (goods2 3001) không có thời gian chờ 10 phút giữa các trận (người dùng 22/11: mua 5 lượt
    // vẫn bị CD trên web). Lượt miễn phí vẫn chờ 600 s như cũ.
    const boughtLeft = Number(S.arena.bought_left) || 0;
    if (boughtLeft > 0) { S.arena.bought_left = boughtLeft - 1; LIVE.setCd(S.getState(), "arena", 0); }
    else LIVE.setCd(S.getState(), "arena");
    let seed = 1 + Math.floor(Math.random() * 2147483646);
    const seed0 = seed;
    const me = adminRow();
    const receipt = MATCH.arm(S.getState(), {
      foeId, foeRank: Number(foe.rank) || 0, myRank: Number(me.rank) || 0, seed,
      atk: {
        fighter_id: me.fighter_id, player_name: me.player_name, player_lv: me.player_lv, icon: me.icon,
        heros: JSON.stringify(atkRecs),
      },
      foe: {
        fighter_id: foe.fighter_id, player_name: foe.player_name, player_lv: foe.player_lv,
        icon: foe.icon, win_count: foe.win_count, heros: JSON.stringify(defRecs),
      },
    });
    const requestId = p[4];
    // Engine server không dùng được ⇒ luồng client tự đánh (biên nhận KHÔNG đánh dấu server ⇒ ArenaFightReport áp).
    if (!SIM.usable()) return localFight(foe, seed, requestId);
    // CHỈ khi chạy thử/regress (MOCK_TEST=1; VPS không đặt): tham số thứ 6 "WIN"/"LOSE" ép KẾT QUẢ để test dựng
    // được hạng/lịch sử xác định. Vẫn là một trận THẬT của engine: nếu kết quả tự nhiên khác, đánh lại với
    // chỉ số bên cần thắng nhân 1000 (biên bản vẫn đúng với trận đó).
    const force = process.env.MOCK_TEST === "1" ? String(p[5] || "") : "";
    const runSim = (opts) => {
      let sim = SIM.simulate({ atk: atkRecs, def: defRecs, seed }, opts);
      if (force === "WIN" || force === "LOSE") {
        const want = force === "WIN";
        const boost = (recs) => recs.map((r) => Object.assign({}, r, { hp: r.hp * 1000, atk: r.atk * 1000, mp: r.mp * 1000, def: r.def * 1000, mp_def: r.mp_def * 1000 }));
        // Có hạt giống mà engine đánh hoà/hết giờ dù đã nhân x1000 (xác định với seed đó, ~5%) ⇒ thử hạt giống kế
        // tiếp (seed+1…): biên bản vẫn đúng với seed cuối cùng, biên nhận (pend.seed) được cập nhật theo.
        sim = sim.then(async (r) => {
          if (r.result === want) return r;
          for (let k = 0; k < 12; k += 1) {
            const sd = ((seed0 + k - 1) % 2147483646) + 1;
            const r2 = await SIM.simulate(want ? { atk: boost(atkRecs), def: defRecs, seed: sd } : { atk: atkRecs, def: boost(defRecs), seed: sd }, opts);
            if (r2.result === want) { seed = sd; return r2; }
          }
          // Có đội hình mà engine hoà/hết giờ với MỌI hạt giống (vd tướng trùng hai bên, 5 đấu 1) ⇒ thu nhỏ đội
          // bên cần thua (chỉ để test dựng được kết quả; biên bản vẫn là trận thật của đội đã thu nhỏ).
          for (let n = 4; n >= 1; n -= 1) {
            const r3 = await SIM.simulate(want ? { atk: boost(atkRecs), def: defRecs.slice(0, n), seed: seed0 } : { atk: atkRecs.slice(0, n), def: boost(defRecs), seed: seed0 }, opts);
            if (r3.result === want) return r3;
          }
          return r;
        });
      }
      return sim;
    };
    const refund = () => {
      MATCH.take(S.getState(), "arena");
      S.arena.fight_count = Math.max(0, (Number(S.arena.fight_count) || 1) - 1);
      LIVE.setCd(S.getState(), "arena", prevCd);
      S.arena.bought_left = boughtLeft;
    };
    // Chốt kết quả mô phỏng (chạy TRONG state người chơi): hạng/lịch sử 2 bên/biên bản nén. null = không áp được.
    const apply = (r) => {
      if (!r || !foeRow(foeId)) return null;
      receipt.seed = seed; // seed cuối (khác seed0 chỉ khi ép WIN/LOSE phải đổi hạt giống)
      const isWin = !!r.result;
      const rec = replayRecord(r.fightData, seed, isWin);
      if (!rec) { receipt.seed = seed0; return null; }
      if (MATCH.pending(S.getState(), "arena") === receipt) MATCH.take(S.getState(), "arena"); // T61: không xoá biên nhận của trận MỚI
      const row = settle(receipt, isWin);
      if (row) REPLAY.put(row.id, row, rec);
      // #169: người bị đánh xem lại ĐÚNG trận đó từ dòng lịch sử của họ (cùng biên bản, khoá riêng).
      if (receipt.defRow) REPLAY.put(receipt.defRow.id, receipt.defRow, rec);
      if (S.misc.arenaLast) S.misc.arenaLast.server = 1;
      return { isWin: isWin ? 1 : 0, note_id: row ? row.id : 0, rec };
    };
    // HYBRID (T45d, mặc định): trả NGAY gói nhỏ `local_fight` + `server_settle:1` (client tự đánh, thoát là về ngay);
    // server mô phỏng NỀN rồi tự chốt (battle/bg_settle.js). Biên bản 9–12 MB/ván KHÔNG đi qua mạng nữa.
    if (!SYNC_REPLY) {
      // T61: báo cáo client hợp lệ = đúng đối thủ + đúng seed + biên bản qua REPLAY.validRecord + biên nhận còn nguyên.
      const validClient = (pp, j) => Number((pp || [])[0]) === foeId && Number((pp || [])[2]) === Number(receipt.seed) &&
        !!replayRecord((pp || [])[3], receipt.seed, Number((pp || [])[1]) === 1) && MATCH.pending(j.state, "arena") === receipt;
      const job = BG.start({ state: S.getState(), kind: "arena", foeId, receipt, run: runSim, refund, rounds: 1, validClient,
        apply: (r) => { const x = apply(r); return x && { isWin: x.isWin, note_id: x.note_id }; } });
      if (!job) return localFight(foe, seed, requestId);
      return Object.assign(localFight(foe, seed, requestId), { server_settle: 1 });
    }
    // Chế độ TEST cũ (BATTLE_SYNC_REPLY=1, chỉ MOCK_TEST): trả biên bản trong reply như T45/T45b — giữ để các test cũ
    // kiểm ngữ nghĩa chốt (hạng/lịch sử/lượt) bằng một reply đồng bộ. KHÔNG dùng trên VPS.
    receipt.server = true;
    const toLocal = (why) => {
      console.log("[arena] " + why + " — chuyển luồng client tự đánh");
      const pend = MATCH.pending(S.getState(), "arena");
      if (!pend || Number(pend.foeId) !== foeId || Number(pend.seed) !== seed) { refund(); return E.fightExpired(); }
      pend.server = false;
      return localFight(foe, seed, requestId);
    };
    const sim = runSim({});
    sim.catch(() => {}); // gọi trực tiếp (audit) không có ai chờ ⇒ không để "unhandled rejection"
    return {
      __async: sim,
      done: (r, err) => {
        if (err || !r) return toLocal("mô phỏng trận lỗi: " + (err && err.message));
        const pend = MATCH.pending(S.getState(), "arena");
        if (!pend || Number(pend.foeId) !== foeId || Number(pend.seed) !== seed0) return E.fightExpired();
        const x = apply(r);
        if (!x) return toLocal("biên bản engine sai dạng");
        return { skipReply: 0, fight_data: x.rec, seed, isWin: x.isWin, settled: true, reward: {}, arena_request_id: requestId, note_id: x.note_id };
      },
    };
  },

  // Kết quả báo từ client. T45: Đấu trường đã được server chốt ở ArenaFight ⇒ lệnh này chỉ còn trả kết quả
  // ĐÃ CHỐT (nhánh `arenaLast` dưới), KHÔNG áp lại. Nhánh `pend` dành cho biên nhận cũ còn sót từ phiên chạy
  // trước khi nâng cấp (client tự chạy, #117).
  ArenaFightReport: (params = []) => {
    const p = params || [];
    const foeId = Number(p[0]);
    const isWin = Number(p[1]) === 1;
    const pend = MATCH.pending(S.getState(), "arena");
    if (pend && pend.server) return E.fightExpired();
    if (pend && Number(pend.foeId) === foeId) {
      const foe = foeRow(foeId);
      if (!foe) return E.arenaFoe();
      MATCH.take(S.getState(), "arena");
      const row = settle(pend, isWin);
      // Biên bản replay client gửi kèm (tham số 4 — chính engine vừa chạy ghi ra): giữ lại để Lịch sử
      // xem lại và chia sẻ trận ra ĐÚNG trận này (arena_replay.js). Không có/sai dạng ⇒ không lưu.
      const rec = replayRecord(p[3], pend.seed, isWin);
      if (row && rec) REPLAY.put(row.id, row, rec);
      // #169: người bị đánh xem lại ĐÚNG trận đó từ dòng lịch sử của họ (cùng biên bản, khoá riêng).
      if (pend.defRow && rec) REPLAY.put(pend.defRow.id, pend.defRow, rec);
      return { isWin: isWin ? 1 : 0, reward: {}, note_id: row ? row.id : 0, replay: rec ? 1 : 0 };
    }
    // Báo lại lần hai cho ĐÚNG trận vừa áp (client gửi lặp): trả kết quả đã áp, không ghi thêm lần nữa.
    const last = S.misc.arenaLast;
    if (last && Number(last.foeId) === foeId && (Number(last.isWin) === (isWin ? 1 : 0) || last.server)) {
      if (last.server) return { isWin: Number(last.isWin), reward: {} }; // server đã chốt: trả KẾT QUẢ SERVER
      return { isWin: isWin ? 1 : 0, reward: {} };
    }
    return E.fightExpired();
  },

  ArenaFightHistory: () => BG.settleThen(S.currentPlayerId(), "arena", "lịch sử", () => ({ history: history() })),
  // Lưu đội hình (z_seed_social.js) rồi cập nhật thẻ đội thủ trong bảng xếp hạng: người khác khiêu chiến
  // lúc mình offline phải gặp đúng đội thủ mới.
  SetArenaLineup: (params = []) => {
    // T307: đội THỦ không bao giờ rỗng (PkTeamSet.onSetDefTeam chặn đội rỗng — LANSTR.PkTeamSet_setarmy).
    // Lệnh đội thủ không có ninja nào của mình là client tự gửi (PkView mở màn/đóng màn với localStorage trống
    // của trình duyệt, hoặc không khớp danh sách ninja) ⇒ bỏ qua, giữ đội thủ đã lưu từ máy khác.
    if (Number(params[0]) === 2) {
      const ids = String(params[1] == null ? "" : params[1]).split(",").map(Number).filter((id) => id && S.heroes[id]);
      if (!ids.length) return {};
    }
    const r = require("./z_seed_social").SetArenaLineup(params);
    if (!r || !r.error) saveMyCard();
    return r;
  },
};

// J98: index.js gọi `saveMyCard(ws._state)` lúc socket đóng. Để NON-ENUMERABLE để
// rpc_handlers.loadHandlers (Object.assign) KHÔNG coi đây là lệnh RPC client gọi được.
Object.defineProperty(module.exports, "saveMyCard", { value: saveMyCard, enumerable: false });
Object.defineProperty(module.exports, "settle", { value: settle, enumerable: false });   // T64: test
