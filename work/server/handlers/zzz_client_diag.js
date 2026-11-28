// J208 — CHẨN ĐOÁN từ client thật (iPhone): khung động BXH đứng ⇒ client gửi ClientDiag
// {k:"lb", native, tagged, active, pending, running_frames, errs:[..3], ver}. Ở đây CHỈ ghi 1 dòng log để đọc
// trên máy chủ; KHÔNG ghi DB, KHÔNG trả dữ liệu cho client (trả {} để client không thấy lỗi).
// Giới hạn 20 lần/giờ/người chơi (bộ đếm trong bộ nhớ, restart server là reset); quá hạn mức thì bỏ qua im lặng.
const S = require("../state");

const LIMIT = 20;                    // số lần / người / giờ
const WINDOW = 60 * 60 * 1000;
const MAX_KEYS = 5000;               // chặn phình bộ nhớ khi nhiều người chơi
const seen = new Map();              // "pid:loại" -> { t0, n }  (chỉ trong bộ nhớ)

module.exports = {
  ClientDiag: (params) => {
    try {
      const st = S.getState() || {};
      const pid = (st.player && st.player.id) || 0;
      const now = Date.now();
      // J403: hạn mức RIÊNG từng loại — "lb" định kỳ 30 s từng ăn hết 20 lần/giờ, làm rơi mất báo lỗi lerr/ferr.
      const kind = String((params && (params.k || (Array.isArray(params) && params[0] && params[0].k))) || "").slice(0, 8);
      const bk = pid + ":" + kind;
      let b = seen.get(bk);
      if (!b || now - b.t0 > WINDOW) {
        if (seen.size > MAX_KEYS) seen.clear();
        b = { t0: now, n: 0 };
        seen.set(bk, b);
      }
      if (b.n < LIMIT) {
        b.n++;
        // index.js chuẩn hoá params KHÔNG phải mảng thành [params] (index.js:452) ⇒ bóc lại đúng object.
        let p = params;
        if (Array.isArray(p)) p = (p.length === 1 && p[0] && typeof p[0] === "object") ? p[0] : {};
        if (!p || typeof p !== "object") p = {};
        // J426: bỏ tiền tố đường dẫn máy (iOS ~110 ký tự) TRƯỚC khi cắt — trước đây cắt 120 ký tự làm mất
        // luôn "File.js:dòng:cột", không biết lỗi ở đâu. Áp cho cả client cũ.
        const strip = (s) => String(s).replace(/\/var\/mobile\/Containers\/Data\/Application\/[^/]+\/Documents\//g, "")
          .replace(/\/data\/user\/0\/[^/]+\/files\//g, "").replace(/https?:\/\/[^/\s]+\//g, "");
        if (Array.isArray(p.errs)) p.errs = p.errs.slice(0, 8).map((s) => strip(s).slice(0, 240));
        if (p.msg != null) p.msg = strip(p.msg).slice(0, 300);
        console.log("[diag] " + JSON.stringify(Object.assign({ pid: pid }, p)).slice(0, 2400));
      }
    } catch (e) { /* chẩn đoán không bao giờ được làm hỏng lệnh của người chơi */ }
    return {};
  },
};
