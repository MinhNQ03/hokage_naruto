// MỘT trận Đấu Trường đang chạy — biên nhận nằm ở `S.misc.arenaPending` (phân loại ở live_state.js).
//
// Trận do CHÍNH CLIENT chạy (#117): mock không có engine mô phỏng phía server nên server KHÔNG được
// đoán kết quả (trước đây nó so tổng chiến lực rồi trả `skipReply: 1` ⇒ người chơi không thấy trận,
// gần như luôn "thất bại"). Nay server chỉ: kiểm lượt/CD + đối thủ, TIÊU 1 lượt, cấp hạt giống và đội
// thủ để client dựng trận thật (FightScene như PvE), rồi chờ client báo kết quả THẬT qua
// ArenaFightReport — nơi DUY NHẤT áp hạng/lịch sử (cùng biên bản replay, arena_replay.js).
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
const TTL_MS = 5 * 60 * 1000; // một trận Đấu Trường chỉ chạy vài phút

function pending(st) {
  return (st && st.misc && st.misc.arenaPending) || null;
}

// Mở trận: chụp lại hai đội lúc vào trận (dòng lịch sử vẫn đúng khi người chơi đã rời màn).
function arm(st, snap) {
  if (!st || !st.misc) return null;
  const receipt = {
    at: Math.floor(Date.now() / 1000),
    foeId: Number(snap.foeId) || 0,
    foeRank: Number(snap.foeRank) || 0,
    myRank: Number(snap.myRank) || 0,
    seed: Number(snap.seed) || 0,
    atk: snap.atk || {},
    foe: snap.foe || {},
  };
  st.misc.arenaPending = receipt;
  return receipt;
}

// Bóc biên nhận đang chạy (không áp gì) — người gọi quyết định làm gì với nó.
function take(st) {
  const r = pending(st);
  if (!r) return null;
  if (st && st.misc) st.misc.arenaPending = null;
  return r;
}

// MỘT dòng lịch sử (PkNoteVo: PkFightNotes/PkNotesItemRender đọc) cho trận vừa xong.
// `fromReport` = kết quả do client báo (giữ biên nhận ở misc.arenaLast để báo lại lần hai không ghi
// trùng). Trả về dòng đã ghi, hoặc null khi state không có `arena`.
function note(st, receipt, isWin, rankChange, winCount, fromReport) {
  if (!st || !receipt || !st.arena) return null;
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

module.exports = { TTL_MS, pending, arm, take, note };
