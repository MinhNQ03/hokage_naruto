// J462 — Đấu Hạng Nhẫn Giả: lệnh client (modules/ranked/RankedView.js). Luật + trạng thái: server/ranked.js.
"use strict";
const R = require("../ranked");

module.exports = {
  RankedInfo: () => R.info(),
  // [ refresh(0/1) ]
  RankedOpponents: (p = []) => R.opponents(Number((p || [])[0]) === 1),
  // [ "atk"|"def", "id,id,…" ]
  RankedLineup: (p = []) => R.lineup(String((p || [])[0] || "atk"), (p || [])[1]),
  RankedBuy: () => R.buy(),
  // [ tier ]
  RankedClaim: (p = []) => R.claim((p || [])[0]),
  // [ "all"|"server" ]
  RankedBoard: (p = []) => R.boardInfo(String((p || [])[0] || "all")),
  // [ pid ] → đội thủ 5 ninja + lực của 1 người trên BXH
  RankedPeek: (p = []) => R.peek((p || [])[0]),
  RankedHistory: () => R.history(),
  // [ note_id ]
  RankedReplay: (p = []) => R.replay((p || [])[0]),
  // [ fighter_id, slot ] hoặc RankedRevenge [ note_id ] — engine mô phỏng nền; lượt trừ NGAY phần đồng bộ;
  // barrier (J461): lệnh đọc sau của socket chờ trận chốt xong ⇒ màn không thấy RP cũ.
  // tham số cuối "WIN"/"LOSE" chỉ có tác dụng khi MOCK_TEST=1 (test dựng kết quả xác định).
  // Cấm – Chọn: RankedDraft [fighter_id, slot] | [0, null, note_id] → kho đối thủ 7, số được cấm, ninja mình bị cấm.
  RankedDraft: (p = []) => R.draft((p || [])[0], (p || [])[1], (p || [])[2]),
  // [fighter_id, slot, force, "cấm,cấm", "chọn,…"] / RankedRevenge [note_id, force, "cấm", "chọn"]
  // + Bí Thuật (1 Thiết Bích, 2 Ám Sát, 3 Bão Táp; bỏ trống = lá đã lưu) + mã ván "loạt:ván" | "0" = mở loạt mới (chống bấm đúp)
  RankedFight: (p = []) => fight((p || [])[0], (p || [])[1], 0, (p || [])[2], (p || [])[3], (p || [])[4], (p || [])[5], (p || [])[6]),
  RankedRevenge: (p = []) => fight(0, null, (p || [])[0], (p || [])[1], (p || [])[2], (p || [])[3], (p || [])[4], (p || [])[5]),
  // [ "atk"|"def", 1..3 ] — lá Bí Thuật mặc định (lá thủ bên công không thấy trước trận)
  RankedCard: (p = []) => R.setCard(String((p || [])[0] || "atk"), (p || [])[1]),
  // báo cáo meta (cấm/chọn/thắng theo ninja, liên server) + hồ sơ + danh hiệu mùa trước
  RankedMeta: () => R.metaInfo(),
  // [heroId] — Ấn Phong Thủ: bên thủ cấm sẵn 1 nhân vật (công khai); 0 = bỏ
  RankedSeal: (p = []) => R.setSeal((p || [])[0]),
  // Loạt Bo3/Bo5: bỏ loạt ⇒ các ván còn lại tính thua.
  RankedSerQuit: () => R.serQuit(),
  // Giải Đấu Hạng cuối tuần: xem bảng · dự đoán [key "r-i", "a"|"b"] · xem lại ván [key, ván]
  RankedCup: () => require("../ranked_cup").view(),
  RankedCupVote: (p = []) => require("../ranked_cup").vote((p || [])[0], (p || [])[1]),
  RankedCupReplay: (p = []) => require("../ranked_cup").replay((p || [])[0], (p || [])[1]),
  RankedCupDev: (p = []) => require("../ranked_cup").dev((p || [])[0], (p || [])[1]),   // chỉ MOCK_TEST (tự từ chối ở prod)
};

// Bảng chung nạp từ lúc khởi động (index.js). Chưa nạp xong ⇒ TỪ CHỐI (không chạy startFight trong callback
// async: lúc đó state hiện hành có thể là của người khác).
function fight(fid, slot, revengeId, force, bans, picks, card, tok) {
  if (!R.ready()) { R.ensureLoaded().catch(() => null); return require("../errors").E.invalid("Đấu Hạng đang khởi động — thử lại sau vài giây"); }
  const st = R.startFight(fid, slot, revengeId, force, bans, picks, card, tok);
  if (st.fail) {   // bị từ chối: ghi lý do (người chơi hay báo "bấm mà không đánh được")
    const f = st.fail, msg = (f && (f.error && (f.error.message || f.error.msg || f.error))) || f;
    require("../ranked_log").log("rej", R.myPid(), { fid: Number(fid) || 0, rev: Number(revengeId) || 0, tok: tok || "", m: String(typeof msg === "string" ? msg : JSON.stringify(msg)).slice(0, 160) });
    return st.fail;
  }
  return { __async: st.sim.then((sim) => ({ st, sim }), (err) => ({ st, sim: null, err })), barrier: true, done: finish };
}
function finish(o) {
  const st = o && o.st;
  if (!st) return require("../errors").E.server();
  if (st.fail) return st.fail;
  if (!o.sim) {   // engine lỗi: hoàn lượt, không tính trận
    R.refund(st, o.err ? "engine-throw: " + String(o.err && o.err.message || o.err).slice(0, 120) : "engine-null");
    return require("../errors").E.invalid("Máy chủ trận đang bận — đã hoàn lượt, thử lại sau");
  }
  return R.applyFight(st, o.sim);
}
