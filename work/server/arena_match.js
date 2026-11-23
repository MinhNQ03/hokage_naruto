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
// #169: dòng lịch sử của NGƯỜI BỊ ĐÁNH cần biết người đó có đang online không (`S.onlineState` — chỉ
// tra sổ đăng ký, KHÔNG đọc state của ai), và ghi vào state của họ qua persist.editOther.
const S = require("./state");
const TTL_MS = 5 * 60 * 1000; // một trận Đấu Trường / Lôi Đài chỉ chạy vài phút

// Mỗi loại một biên nhận + một nhật ký. `row` là hàm dựng dòng lịch sử của loại đó (dưới đây).
const KINDS = {
  arena: { key: "arenaPending", hist: "history", last: "arenaLast" },
  dark: { key: "darkArenaPending", hist: "dark_history", last: "darkArenaLast" },
  // J100: Liên server — cùng cơ chế (client chạy trận, báo kết quả), chỉ khác lịch sử/biên nhận riêng.
  cross: { key: "crossArenaPending", hist: "cross_history", last: "crossArenaLast" },
  crossDark: { key: "crossDarkArenaPending", hist: "cross_dark_history", last: "crossDarkArenaLast" },
  // J274: Liên server 3v3 — cùng cơ chế, sổ hạng/lịch sử/biên nhận riêng.
  cross3v3: { key: "cross3v3ArenaPending", hist: "cross_3v3_history", last: "cross3v3ArenaLast" },
};
function conf(kind) { return KINDS[kind] || KINDS.arena; }

// `kind` bỏ trống = biên nhận của BẤT KỲ loại nào đang mở (đường dọn cờ lúc rớt kết nối/đăng nhập lại).
function pending(st, kind) {
  if (!st || !st.misc) return null;
  if (kind) return st.misc[conf(kind).key] || null;
  return st.misc.arenaPending || st.misc.darkArenaPending || st.misc.crossArenaPending || st.misc.crossDarkArenaPending || st.misc.cross3v3ArenaPending || null;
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
  // J274: dọn cả biên nhận Liên server còn treo (rớt kết nối/đăng nhập lại).
  const cs = st.misc.crossArenaPending || null;
  if (cs) st.misc.crossArenaPending = null;
  const cd = st.misc.crossDarkArenaPending || null;
  if (cd) st.misc.crossDarkArenaPending = null;
  const c3 = st.misc.cross3v3ArenaPending || null;
  if (c3) st.misc.cross3v3ArenaPending = null;
  return a || d || cs || cd || c3;
}

// MỘT dòng lịch sử (PkNoteVo: PkFightNotes/PkNotesItemRender đọc) cho trận vừa xong.
// `fromReport` = kết quả do client báo (giữ biên nhận ở misc.arenaLast để báo lại lần hai không ghi
// trùng). `asDefender` = dòng của NGƯỜI BỊ ĐÁNH (#169, xem defNote): vẫn là CÙNG trận (is_atk_win = kết
// quả của bên công) nhưng `viewer_*` nhìn từ phía bên thủ. `rowId` = id đã cấp sẵn (dòng chờ của người
// offline cần id TRƯỚC khi vào lịch sử của họ, để biên bản replay trỏ đúng dòng).
// Trả về dòng đã ghi, hoặc null khi state không có `arena`.
function note(st, receipt, isWin, rankChange, winCount, fromReport, wins, asDefender, rowId) {
  if (!st || !receipt || !st.arena) return null;
  const kind = receipt.kind || "arena";
  return kind === "dark" || kind === "crossDark" || kind === "cross3v3"
    ? darkNote(st, receipt, isWin, rankChange, wins, fromReport, asDefender, rowId)
    : arenaNote(st, receipt, isWin, rankChange, winCount, fromReport, asDefender, rowId);
}

function arenaNote(st, receipt, isWin, rankChange, winCount, fromReport, asDefender, rowId) {
  const arena = st.arena;
  const hist = conf(receipt.kind || "arena").hist;
  if (!Array.isArray(arena[hist])) arena[hist] = [];
  const atk = receipt.atk || {}, foe = receipt.foe || {};
  const row = {
    id: Number(rowId) || ((Date.now() % 100000000) + arena.history.length),
    is_atk_win: isWin ? 1 : 0,
    viewer_is_win: (asDefender ? !isWin : !!isWin) ? 1 : 0,
    rank_change: asDefender ? Math.abs(Number(rankChange) || 0) : Number(rankChange) || 0,
    // Bên thủ: người gọi (defNote) đã truyền hạng đổi NGƯỢC DẤU, ở đây chỉ chép lại đúng số đó.
    viewer_rank_change: Number(rankChange) || 0,
    create_time: Math.floor(Date.now() / 1000),
    atk_id: atk.fighter_id, atk_name: atk.player_name, atk_lv: atk.player_lv, atk_icon: atk.icon,
    atk_win_count: Number(winCount) || 0, atk_heros: atk.heros || "[]",
    def_id: foe.fighter_id, def_name: foe.player_name, def_lv: foe.player_lv, def_icon: foe.icon,
    def_win_count: Number(foe.win_count) || 0, def_heros: foe.heros || "[]",
    viewer_is_attacker: asDefender ? 0 : 1,
  };
  arena[hist].unshift(row);
  if (arena[hist].length > 20) arena[hist].length = 20;
  if (fromReport && st.misc) {
    st.misc[conf(receipt.kind || "arena").last] = Object.assign({}, receipt, { isWin: isWin ? 1 : 0, rankChange: Number(rankChange) || 0, noteId: row.id });
  }
  return row;
}

// Dòng lịch sử Lôi Đài: 3 ván trong MỘT dòng (ShadowNotesItemRender.js:19-40). `wins` = [1|2, 1|2, 1|2]
// (1 = bên tấn công thắng ván đó, 2 = thua — đúng quy ước client), `atk.heros`/`foe.heros` mỗi bên là
// MẢNG 3 chuỗi JSON (NotesView.js:23-33 JSON.parse từng cột).
function darkNote(st, receipt, isWin, rankChange, wins, fromReport, asDefender, rowId) {
  const arena = st.arena;
  const hist = conf(receipt.kind || "dark").hist;
  if (!Array.isArray(arena[hist])) arena[hist] = [];
  const atk = receipt.atk || {}, foe = receipt.foe || {};
  // J391: Liên server 7v7 / 3v3 có N ván (không chỉ 3 như Lôi Đài) — CrossNotesView.js đọc is_atk_win_1..N +
  // atk_heros_N/def_heros_N (JSON). Trước cố định 3 cột ⇒ dòng 7v7 không có ván nào hiện ⇒ màn trống (đen).
  const atkHeros = Array.isArray(atk.heros) ? atk.heros : ["[]", "[]", "[]"];
  const defHeros = Array.isArray(foe.heros) ? foe.heros : ["[]", "[]", "[]"];
  const n = Math.min(9, Math.max(3, Array.isArray(wins) ? wins.length : 0, atkHeros.length, defHeros.length));
  const w = [];
  for (let i = 1; i <= n; i += 1) {
    const v = Array.isArray(wins) ? Number(wins[i - 1]) : 0;
    // J303: 0 = "ván chưa đánh" (best-of-3 dừng sớm 2-0/0-2) — giữ nguyên 0 để NotesView bỏ cột ván đó.
    w.push(v === 1 ? 1 : (v === 2 ? 2 : 0));
  }
  const row = {
    id: Number(rowId) || ((Date.now() % 100000000) + arena[hist].length),   // J391: đúng danh sách của kind (trước luôn dark_history)
    is_atk_win: isWin ? 1 : 0,
    viewer_is_win: (asDefender ? !isWin : !!isWin) ? 1 : 0,
    rank_change: asDefender ? Math.abs(Number(rankChange) || 0) : Number(rankChange) || 0,
    // Bên thủ: người gọi (defNote) đã truyền hạng đổi NGƯỢC DẤU, ở đây chỉ chép lại đúng số đó.
    viewer_rank_change: Number(rankChange) || 0,
    create_time: Math.floor(Date.now() / 1000),
    atk_id: atk.fighter_id, atk_name: atk.player_name, atk_lv: atk.player_lv, atk_icon: atk.icon,
    def_id: foe.fighter_id, def_name: foe.player_name, def_lv: foe.player_lv, def_icon: foe.icon,
    viewer_is_attacker: asDefender ? 0 : 1,
  };
  for (let i = 1; i <= n; i += 1) {
    row["is_atk_win_" + i] = w[i - 1];
    row["atk_heros_" + i] = atkHeros[i - 1] || "[]";
    row["def_heros_" + i] = defHeros[i - 1] || "[]";
  }
  arena[hist].unshift(row);
  if (arena[hist].length > 20) arena[hist].length = 20;
  if (fromReport && st.misc) {
    st.misc[conf(receipt.kind || "dark").last] = Object.assign({}, receipt, {
      isWin: isWin ? 1 : 0, rankChange: Number(rankChange) || 0, noteId: row.id, wins: w.slice(),
    });
  }
  return row;
}

// ---------------------------------------------------------------- lịch sử của NGƯỜI BỊ ĐÁNH (#169)
// Lỗi: mọi trận chỉ ghi lịch sử cho BÊN CÔNG (`arena.history` / `arena.dark_history` của chính người
// báo kết quả) ⇒ người bị đánh không bao giờ thấy trận mình đã thua/thắng. Client ĐÃ có sẵn chỗ hiển thị
// phía bên thủ: `PkNoteVo.js:70-84` đọc `viewer_is_attacker` / `viewer_is_win` / `viewer_rank_change`
// (Netty.js:410-414 `isHistoryAttacker` chỉ là đường dự phòng khi thiếu cờ), và `PkNotesItemRender.js:23-38`
// vẽ mũi tên lên/xuống theo `rank_change`. Vì vậy mỗi trận giữa HAI NGƯỜI THẬT ghi thêm MỘT dòng cho
// người bị đánh: cùng trận, `viewer_is_attacker: 0`, thắng/thua ĐẢO, hạng của họ đổi ngược lại.
// NPC (fighter_id = 800000+hạng Lôi Đài / 900000+hạng Đấu trường) KHÔNG có state ⇒ không ghi.
const NPC_MIN = 800000;   // mọi fighter_id NPC đều ≥ 800000; id nhân vật thật nhỏ hơn rất nhiều
let defSeq = 0;
function nextDefId() { return (Date.now() % 99000000) + (defSeq = (defSeq + 1) % 900000); }
function defNote(receipt, isWin, foeRankChange, wins, atkWinCount) {
  const foe = (receipt && receipt.foe) || {};
  const pid = Number(foe.fighter_id) || 0;
  if (!pid || pid >= NPC_MIN) return null;
  const rowId = nextDefId();
  // T64: MỘT đường — dựng dòng bằng note() trên state tạm (không phụ thuộc người kia online hay không), rồi
  // pending_edits.push: online áp ngay, offline xếp hàng áp lúc Login bằng CHÍNH hàm apply đó.
  const row = note({ arena: {} }, receipt, isWin, foeRankChange, atkWinCount, false, wins, true, rowId);
  require("./pending_edits").push(pid, { type: "def", kind: receipt.kind || "arena", row }, "ArenaFightReport");
  return row;
}
const histKey = (kind) => conf(kind).hist;

// Giao các dòng "bị đánh" đã chờ vào lịch sử của nhân vật — gọi ở Login (index.js), SAU ảnh chụp
// persist.capture để dòng mới nằm trong lần ghi của chính nhân vật đó.
function mergeDefNotes(st) {
  if (!st || !st.arena) return 0;
  const pid = Number(st.player && st.player.id) || 0;
  if (!pid) return 0;
  const pend = require("./arena_ladder").takeDefNotes(pid);
  let n = 0;
  for (const rec of pend) {
    const row = rec && rec.row;
    if (!row) continue;
    const key = conf(rec.kind || "arena").hist;
    if (!Array.isArray(st.arena[key])) st.arena[key] = [];
    st.arena[key].unshift(row);
    if (st.arena[key].length > 20) st.arena[key].length = 20;
    n += 1;
  }
  return n;
}

module.exports = { TTL_MS, pending, arm, take, note, defNote, mergeDefNotes, histKey };
