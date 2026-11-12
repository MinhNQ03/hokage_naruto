/* T161 — tách "Nội dung CK" + số tiền VND từ text OCR ảnh chuyển khoản.
 * Hàm thuần parseCk(text) => { content: string|null, amount: number|null }.
 * Dùng chung: Node (module.exports) và trình duyệt (window.parseCk).
 * content chuẩn hoá "NR25 Linh1902 S1" để khớp CONTENT_RE work/admin/api/rechargephoto.js:31.
 */
(function (root) {
  "use strict";

  // "N R 25", "NR 25", "NR25" + tên + server; S có thể bị OCR đọc thành "5"/"$".
  var CONTENT_RE = /N\s*R\s*(\d{1,8})\s+([A-Za-z0-9_.\-]{1,32})\s*[S5$]\s*([0-9lI|]{1,3})(?!\d)/i;
  var NUM_RE = /\d{1,3}(?:[.,\u00a0 ]\d{3})+|\d+/g;
  var DATE_RE = /\d{1,2}\s*[\/.\-]\s*\d{1,2}\s*[\/.\-]\s*\d{2,4}/g;
  var DATE_SP_RE = /\b\d{1,2}\s+\d{1,2}\s+\d{4}\b/g;
  var TIME_RE = /\d{1,2}\s*:\s*\d{2}(?:\s*:\s*\d{2})?/g;
  // Mã giao dịch dạng chữ+số (AB920818) và số tài khoản liền ≥ 9 chữ số.
  var CODE_RE = /\b[A-Za-z]{1,6}\d{4,}\b/g;
  var ACCT_RE = /(?<![\d.,])\d{9,}(?![\d.,])/g;

  function stripNoise(line) {
    return String(line || "")
      .replace(DATE_RE, " ")
      .replace(DATE_SP_RE, " ")
      .replace(TIME_RE, " ")
      .replace(CODE_RE, " ")
      .replace(ACCT_RE, " ");
  }

  function numValue(tok) {
    var s = String(tok).replace(/[\s\u00a0]/g, "");
    // "200,000.00" (phần thập phân) — bỏ 2 số cuối trước khi bỏ dấu phân cách nghìn.
    if (/[.,]\d{2}$/.test(s) && !/[.,]\d{3}$/.test(s)) s = s.slice(0, -3);
    s = s.replace(/[.,]/g, "");
    var n = parseInt(s, 10);
    return isFinite(n) ? n : null;
  }

  function isWordChar(ch) {
    return !!ch && /[A-Za-z0-9\u00C0-\u1EF9]/.test(ch);
  }

  // Vị trí các đơn vị tiền tệ trong dòng; "đ" chỉ tính khi đứng riêng (không nằm trong chữ).
  function currencyIdx(line) {
    var out = [], re = /VND|VN\u0110|\u20AB|\u0111/gi, m;
    while ((m = re.exec(line))) {
      if (m[0].toLowerCase() === "\u0111") {
        if (isWordChar(line[m.index - 1]) || isWordChar(line[m.index + 1])) continue;
      }
      out.push({ pos: m.index, end: m.index + m[0].length });
    }
    return out;
  }

  function candidates(line) {
    var out = [], m;
    NUM_RE.lastIndex = 0;
    while ((m = NUM_RE.exec(line))) {
      var value = numValue(m[0]);
      if (value === null) continue;
      out.push({ text: m[0], index: m.index, value: value });
    }
    return out;
  }

  // Khoảng cách giữa số và đơn vị tiền tệ (0 khi dính nhau) — không tính theo vị trí bắt đầu.
  function gap(c, cur) {
    if (cur.pos >= c.index + c.text.length) return cur.pos - (c.index + c.text.length);
    if (c.index >= cur.end) return c.index - cur.end;
    return 0;
  }

  function nearest(list, cur) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < list.length; i++) {
      var d = gap(list[i], cur);
      if (d < bestD || (d === bestD && best && list[i].value > best.value)) { best = list[i]; bestD = d; }
    }
    return best;
  }

  function parseAmount(text) {
    var lines = String(text || "").split(/[\r\n]+/);
    var i, j, cl, cur, cands;
    // 1) Dòng có VND/đ/₫: lấy số gần đơn vị tiền tệ nhất.
    for (i = 0; i < lines.length; i++) {
      cl = stripNoise(lines[i]);
      cur = currencyIdx(cl);
      if (!cur.length) continue;
      cands = candidates(cl);
      var best = null, bestD = Infinity;
      for (j = 0; j < cur.length; j++) {
        var b = nearest(cands, cur[j]);
        if (!b) continue;
        var d = gap(b, cur[j]);
        if (d < bestD || (d === bestD && best && b.value > best.value)) { best = b; bestD = d; }
      }
      if (best && best.value > 0) return best.value;
    }
    // 2) Không có đơn vị tiền tệ: số lớn nhất ≥ 1000 dạng có dấu phân cách nghìn.
    var plain = stripNoise(String(text || ""));
    cands = candidates(plain);
    var max = null;
    for (j = 0; j < cands.length; j++) {
      if (!/[.,\u00a0 ]/.test(cands[j].text)) continue;
      if (cands[j].value < 1000) continue;
      if (max === null || cands[j].value > max) max = cands[j].value;
    }
    return max;
  }

  function parseContent(text) {
    var m = CONTENT_RE.exec(String(text || ""));
    if (!m) return null;
    return "NR" + m[1] + " " + m[2] + " S" + m[3].replace(/[lI|]/g, "1");
  }

  function parseCk(text) {
    return { content: parseContent(text), amount: parseAmount(text) };
  }

  // Chuẩn hoá để so tên OCR với tên thật: thường hoá, 1/i/l/| → 1, 0/o → 0, 5/s → 5, 8/b → 8.
  function normName(s) {
    return String(s || "").toLowerCase()
      .replace(/[il|]/g, "1").replace(/o/g, "0").replace(/s/g, "5").replace(/b/g, "8");
  }

  function levenshtein(a, b) {
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur[0] = i;
      for (j = 1; j <= b.length; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[b.length];
  }

  // Trả về tên thật (real) nếu tên OCR (ocr) khớp sau chuẩn hoá (bằng nhau hoặc Levenshtein ≤ 2), không thì null.
  function fixName(ocr, real) {
    if (!ocr || !real) return null;
    var a = normName(ocr), b = normName(real);
    return a === b || levenshtein(a, b) <= 2 ? String(real) : null;
  }

  root.parseCk = parseCk;
  root.fixName = fixName;
  if (typeof module !== "undefined" && module.exports) module.exports = { parseCk: parseCk, fixName: fixName };
})(typeof window !== "undefined" ? window : globalThis);
