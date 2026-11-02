// MỘT trận Đấu Trường / Lôi Đài đang chạy — biên nhận nằm ở `S.misc.arenaPending` (Đấu trường) hoặc
// `S.misc.darkArenaPending` (Lôi Đài Kage) — phân loại ở live_state.js.
//
// Trận do CHÍNH CLIENT chạy (#117): mock không có engine mô phỏng phía server nên server KHÔNG được
// đoán kết quả (trước đây nó so tổng chiến lực rồi trả `skipReply: 1` ⇒ người chơi không thấy trận,
// gần như luôn "thất bại"). Nay server chỉ: kiểm lượt/CD + đối thủ, TIÊU 1 lượt, cấp hạt giống và đội
// thủ để client dựng trận thật (FightScene như PvE), rồi chờ client báo kết quả THẬT qua
// ArenaFightReport — nơi DUY NHẤT áp hạng/lịch sử (cùng biên bản replay, arena_replay.js).
//
// J64: Lôi Đài dùng CÙNG cơ chế với 3 ván (Đội 1/2/3 đấu đội thủ 1/2/3, best-of-3 — ShadowExplain_rule
// điều 4). Mỗi loại một biên nhận riêng (kind "arena"/"dark") để hai màn không giẫm lên nhau; dòng lịch
// sử của Lôi Đài nằm ở `arena.dark_history` với 3 cột is_atk_win_1..3 (ShadowNotesItemRender.js:19-40
// và NotesView.js:23-46 đọc đúng các khoá này).
//
// Biên nhận có hai việc, cả hai đều không phải "kết quả":
//   · chụp hạng/đội hình HAI BÊN lúc vào trận, để dòng lịch sử đúng kể cả khi hạng/đội đổi giữa trận;
//   · làm căn cứ cho ArenaFightReport: chỉ trận ĐANG mở mới có kết quả để áp (báo khống = 18006).
//
// LUẬT (người dùng + client): thoát/bấm bỏ qua giữa trận CHỈ LÀ BỎ QUA PHẦN XEM — trận vẫn tính đến
// hết và kết quả do TRẬN quyết định ("Skip battle show? (Be added to the battle record)",
// PkTeamSet.js:566). Client mô phỏng nốt bằng chính engine với cùng seed rồi báo kết quả thật
// (FightScene.finishArenaFight). Vì vậy module này KHÔNG có luật "bỏ trận = thua": không ai được bịa
// kết quả. Nếu client biến mất trước khi báo (đóng tab, rớt mạng) thì server không có kết quả —
// biên nhận được BỎ sau TTL, lượt đã tiêu vẫn là lượt đã tiêu, và KHÔNG ghi dòng lịch sử nào.
//
// Module này không đọc state toàn cục: mọi hàm nhận ĐÚNG state của nhân vật (`st`), vì clearFor/sweep
// chạy cho nhân vật vừa rớt kết nối, không phải nhân vật của lệnh đang chạy.
const TTL_MS = 5 * 60 * 1000; // một trận Đấu Trường / Lôi Đài chỉ chạy vài phút

// Mỗi loại một biên nhận + một nhật ký. `row` là hàm dựng dòng lịch sử của loại đó (dưới đây).
const KINDS = {
  arena: { key: "arenaPending", hist: "history", last: "arenaLast" },
  dark: { key: "darkArenaPending", hist: "dark_history", last: "darkArenaLast" },
};
function conf(kind) { return KINDS[kind] || KINDS.arena; }

// `kind` bỏ trống = biên nhận của BẤT KỲ loại nào đang mở (đường dọn cờ lúc rớt kết nối/đăng nhập lại).
function pending(st, kind) {
  if (!st || !st.misc) return null;
  if (kind) return st.misc[conf(kind).key] || null;
  return st.misc.arenaPending || st.misc.darkArenaPending || null;
}

// Mở trận: chụp lại hai đội lúc vào trận (dòng lịch sử vẫn đúng khi người chơi đã rời màn).
function arm(st, snap, kind) {
  if (!st || !st.misc) return null;
  const k = kind || "arena";
  const receipt = {
    at: Math.floor(Date.now() / 1000),
    kind: k,
    foeId: Number(snap.foeId) || 0,
    foeRank: Number(snap.foeRank) || 0,
    myRank: Number(snap.myRank) || 0,
    seed: Number(snap.seed) || 0,
    seeds: Array.isArray(snap.seeds) ? snap.seeds.map(Number) : [],
    atk: snap.atk || {},
    foe: snap.foe || {},
  };
  st.misc[conf(k).key] = receipt;
  return receipt;
}

// Bóc biên nhận đang chạy (không áp gì) — người gọi quyết định làm gì với nó.
function take(st, kind) {
  if (!st || !st.misc) return null;
  if (kind) {
    const r = st.misc[conf(kind).key] || null;
    if (r) st.misc[conf(kind).key] = null;
    return r;
  }
  // Không chỉ loại: dọn CẢ HAI (clearFor/sweep không biết trận nào đang mở).
  const a = st.misc.arenaPending || null;
  if (a) st.misc.arenaPending = null;
  const d = st.misc.darkArenaPending || null;
  if (d) st.misc.darkArenaPending = null;
  return a || d;
}

// MỘT dòng lịch sử (PkNoteVo: PkFightNotes/PkNotesItemRender đọc) cho trận vừa xong.
// `fromReport` = kết quả do client báo (giữ biên nhận ở misc.arenaLast để báo lại lần hai không ghi
// trùng). Trả về dòng đã ghi, hoặc null khi state không có `arena`.
function note(st, receipt, isWin, rankChange, winCount, fromReport, wins) {
  if (!st || !receipt || !st.arena) return null;
  const kind = receipt.kind || "arena";
  return kind === "dark"
    ? darkNote(st, receipt, isWin, rankChange, wins, fromReport)
    : arenaNote(st, receipt, isWin, rankChange, winCount, fromReport);
}

function arenaNote(st, receipt, isWin, rankChange, winCount, fromReport) {
  const arena = st.arena;
  if (!Array.isArray(arena.history)) arena.history = [];
  const atk = receipt.atk || {}, foe = receipt.foe || {};
  const row = {
    id: (Date.now() % 100000000) + arena.history.length,
    is_atk_win: isWin ? 1 : 0,
    viewer_is_win: isWin ? 1 : 0,
    rank_change: Number(rankChange) || 0,
    viewer_rank_change: Number(rankChange) || 0,
    create_time: Math.floor(Date.now() / 1000),
    atk_id: atk.fighter_id, atk_name: atk.player_name, atk_lv: atk.player_lv, atk_icon: atk.icon,
    atk_win_count: Number(winCount) || 0, atk_heros: atk.heros || "[]",
    def_id: foe.fighter_id, def_name: foe.player_name, def_lv: foe.player_lv, def_icon: foe.icon,
    def_win_count: Number(foe.win_count) || 0, def_heros: foe.heros || "[]",
    viewer_is_attacker: 1,
  };
  arena.history.unshift(row);
  if (arena.history.length > 20) arena.history.length = 20;
  if (fromReport && st.misc) {
    st.misc.arenaLast = Object.assign({}, receipt, { isWin: isWin ? 1 : 0, rankChange: Number(rankChange) || 0, noteId: row.id });
  }
  return row;
}

// Dòng lịch sử Lôi Đài: 3 ván trong MỘT dòng (ShadowNotesItemRender.js:19-40). `wins` = [1|2, 1|2, 1|2]
// (1 = bên tấn công thắng ván đó, 2 = thua — đúng quy ước client), `atk.heros`/`foe.heros` mỗi bên là
// MẢNG 3 chuỗi JSON (NotesView.js:23-33 JSON.parse từng cột).
function darkNote(st, receipt, isWin, rankChange, wins, fromReport) {
  const arena = st.arena;
  if (!Array.isArray(arena.dark_history)) arena.dark_history = [];
  const atk = receipt.atk || {}, foe = receipt.foe || {};
  const w = [1, 2, 3].map((i) => {
    const v = Array.isArray(wins) ? Number(wins[i - 1]) : 0;
    return v === 1 ? 1 : 2;
  });
  const atkHeros = Array.isArray(atk.heros) ? atk.heros : ["[]", "[]", "[]"];
  const defHeros = Array.isArray(foe.heros) ? foe.heros : ["[]", "[]", "[]"];
  const row = {
    id: (Date.now() % 100000000) + arena.dark_history.length,
    is_atk_win_1: w[0], is_atk_win_2: w[1], is_atk_win_3: w[2],
    is_atk_win: isWin ? 1 : 0,
    rank_change: Number(rankChange) || 0,
    viewer_rank_change: Number(rankChange) || 0,
    create_time: Math.floor(Date.now() / 1000),
    atk_id: atk.fighter_id, atk_name: atk.player_name, atk_lv: atk.player_lv, atk_icon: atk.icon,
    atk_heros_1: atkHeros[0] || "[]", atk_heros_2: atkHeros[1] || "[]", atk_heros_3: atkHeros[2] || "[]",
    def_id: foe.fighter_id, def_name: foe.player_name, def_lv: foe.player_lv, def_icon: foe.icon,
    def_heros_1: defHeros[0] || "[]", def_heros_2: defHeros[1] || "[]", def_heros_3: defHeros[2] || "[]",
    viewer_is_attacker: 1,
  };
  arena.dark_history.unshift(row);
  if (arena.dark_history.length > 20) arena.dark_history.length = 20;
  if (fromReport && st.misc) {
    st.misc.darkArenaLast = Object.assign({}, receipt, {
      isWin: isWin ? 1 : 0, rankChange: Number(rankChange) || 0, noteId: row.id, wins: w.slice(),
    });
  }
  return row;
}

module.exports = { TTL_MS, pending, arm, take, note };
