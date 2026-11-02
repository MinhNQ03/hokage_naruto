// J50/#130 — tên đăng nhập còn ký tự vô hình (khoảng trắng/xuống dòng ở hai đầu) phải ĐỌC ĐƯỢC trong
// web quản trị.
//
// Bản ghi `accounts` tạo trước bước chuẩn hoá tên có thể còn khoảng trắng/xuống dòng (vd "apk01test\n").
// Migration `011_t14b_username_trim.sql` dọn phần lớn, nhưng bản ghi có tên sạch ĐÃ thuộc tài khoản khác
// thì cố tình GIỮ NGUYÊN (không gộp, không xoá) — nên vẫn còn tên như vậy trong DB. In nguyên văn ra HTML
// thì trình duyệt gộp khoảng trắng: "apk01test" và "apk01test\n" trông y hệt nhau, quản trị viên không
// phân biệt được tài khoản nào là tài khoản nào. Vì vậy:
//   · display(raw)  — đổi ký tự vô hình thành dạng đọc được (\n, \r, \t, \xNN hoặc \uNNNN);
//   · isOdd(raw)    — true khi tên có ký tự vô hình ⇒ giao diện gắn nhãn cảnh báo.
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/g;
const NAMED = { "\n": "\\n", "\r": "\\r", "\t": "\\t" };

function text(raw) {
  return String(raw === undefined || raw === null ? "" : raw);
}

function display(raw) {
  return text(raw).replace(INVISIBLE, (ch) => NAMED[ch] ||
    "\\u" + ch.codePointAt(0).toString(16).padStart(4, "0"));
}

function isOdd(raw) {
  const s = text(raw);
  return display(s) !== s;
}

module.exports = { display, isOdd };
