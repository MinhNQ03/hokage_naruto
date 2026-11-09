// "Nhân vật này có đang chơi không?" — MỘT luật cho MỌI route admin đổi nhân vật (#128).
//
// ONLINE = nhân vật đang có socket, và nguồn sự thật là TIẾN TRÌNH GAME:
//   · game đặt `characters.online_at` lúc Login, trong transaction đang `FOR UPDATE` dòng characters
//     (server/db/characters.js getOrCreate) — nhân vật mới cũng INSERT kèm online_at;
//   · game xoá khi socket CUỐI đóng VÀ mọi lần ghi của phiên đã xuống DB (server/index.js close);
//   · game quét xoá online_at mồ côi lúc khởi động (server/admin_notify.js sweepOrphans).
// Vì vậy `online_at` khác NULL ⇔ có phiên chơi; NULL ⇔ không có state nào trong RAM.
//
// Bản cũ đoán theo thời gian (online_at trong 5 phút) nên phiên chơi dài hơn 5 phút bị coi là offline:
// admin ghi thẳng bảng characters, còn lệnh kế tiếp của người chơi ghi LẠI TOÀN BỘ
// `characters.data` + cột tiền (server/db/persist.js) ⇒ mất thay đổi của GM (nạp gói/bộ đếm nạp, cộng
// tiền, thêm đồ…). Không đoán thời gian nữa; KHÔNG đoán theo `last_seen_at`.
//
// `mode` quyết định cách đi cho mọi route (adjust, recharge, mail, đồ & ninja, Battle Pass…):
//   queued = chỉ ghi `admin_pending_changes` + `pg_notify`; game áp bằng đúng hàm của nó rồi tự ghi DB +
//            ledger; nếu thật ra đã offline thì `applyPending` lúc Login áp cùng delta đó ⇒ không mất.
//   direct = không có state trong RAM ⇒ ghi thẳng DB, BẮT BUỘC trong transaction đã `FOR UPDATE` dòng
//            characters (mọi route gọi `decide()` sau khi khoá dòng). Login cũng khoá đúng dòng này và
//            đặt online_at trong cùng transaction, nên không có lúc nào admin ghi thẳng xen giữa lúc
//            game đang nạp state.
const ms = (v) => {
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
};

// row cần có online_at (có thể null).
function isOnline(row) {
  return !!row && ms(row.online_at) > 0;
}

// Cách đi cho một thay đổi của GM trên nhân vật `row`: { online, mode: 'queued' | 'direct' }.
// T64 (luật 9/11): MỘT đường — mọi thay đổi của GM đều qua `admin_pending_changes` (online áp ngay bằng applyPending,
// offline áp lúc Login bằng CHÍNH hàm đó). `online` chỉ còn để HIỂN THỊ; `mode` luôn "queued".
function decide(row) {
  const online = isOnline(row);
  return { online, mode: "queued" };
}

module.exports = { isOnline, decide };
