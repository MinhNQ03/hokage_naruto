// T3q17 review point 1 — công cụ trình duyệt KHÔNG được mù khi client bọc lỗi listener.
//
// T3q1 bọc `EventDispatcher.reportListenerError` để reply thiếu field/null không làm văng game. Hệ quả:
// lỗi JS của listener không còn là exception/console.error nữa, nên các sweep cũ (bắt
// Runtime.exceptionThrown / console error) sẽ PASS GIẢ. Mọi công cụ phải đọc bộ đếm
// `EventDispatcher._listenerErrorCount` (và danh sách `window.__listenerErrors`) trước/sau mỗi bước,
// ghi lại delta và FAIL khi tăng.
//
// Dùng: const L = require("./listener_errors");
//   await ev(L.hookExpr());              // cài bộ đếm (sau khi trang load; gọi lại được)
//   const before = await L.read(ev);     // {count, items}
//   ... bấm/thao tác ...
//   const after = await L.read(ev);      // L.failed(before, after) -> true nếu có lỗi mới
const HOOK_JS = `(function(){
  if (window.__listenerHookInstalled) return 'already';
  window.__listenerErrors = window.__listenerErrors || [];
  window.__listenerErrorCount = Number(window.__listenerErrorCount) || 0;
  var ED = window.EventDispatcher;
  if (ED && typeof ED.reportListenerError === 'function' && !ED.__pw) {
    var orig = ED.reportListenerError;
    ED.reportListenerError = function (key, e) {
      window.__listenerErrorCount += 1;
      window.__listenerErrors.push(String(key) + ': ' + String((e && (e.message || e)) || e));
      return orig.apply(this, arguments);
    };
    ED.__pw = true;
  }
  window.__listenerHookInstalled = !!(ED && ED.__pw);
  return window.__listenerHookInstalled ? 'hooked' : 'wait';
})()`;

// Trả về {count, items} — count luôn đọc từ client (`_listenerErrorCount` là nguồn thật), items là
// phần chưa đọc (đã splice) để in ra lỗi nào.
const READ_JS = `(function(){
  var ED = window.EventDispatcher;
  var n = Number(window.__listenerErrorCount) || Number(ED && ED._listenerErrorCount) || 0;
  var items = (window.__listenerErrors || []).splice(0);
  return { count: n, items: items };
})()`;

const hookExpr = () => HOOK_JS;
const readExpr = () => READ_JS;
async function read(ev) {
  const v = await ev(READ_JS);
  if (!v || typeof v !== "object" || v.jsError) return { count: 0, items: [], unknown: true };
  return { count: Number(v.count) || 0, items: v.items || [] };
}
const failed = (before, after) => !!(after && (after.count > (before ? before.count : 0)));
// Dòng tổng kết cho log/JSON của công cụ.
function line(before, after, label) {
  const d = (after ? after.count : 0) - (before ? before.count : 0);
  return "LISTENER_ERRORS " + (label ? label + " " : "") + "delta=" + d + " total=" + (after ? after.count : 0) +
    (after && after.items.length ? " | " + after.items.slice(0, 3).join(" | ") : "");
}
module.exports = { HOOK_JS, READ_JS, hookExpr, readExpr, read, failed, line };
