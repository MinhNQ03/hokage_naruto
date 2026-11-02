// T12m — XOÁ TÀI KHOẢN trên trang "Tài khoản" của web quản trị.
//
// Chỉ thêm phần của T12m, không sửa phần ô chọn vật phẩm của job khác (J37) trong app.js: app.js chỉ
// gọi `window.T12M_DELETE.decorate(box, account)` ngay sau khi vẽ xong thẻ tài khoản.
//
// Luật hiển thị (khớp route ở work/admin/server.js):
//   · viewer  → KHÔNG có nút nào (chỉ xem);
//   · gm      → "Xoá tài khoản" (xoá mềm) và, với tài khoản đã xoá, "Khôi phục tài khoản";
//   · owner   → thêm "Xoá vĩnh viễn" (chỉ với tài khoản ĐÃ xoá mềm).
// Cả ba thao tác BẮT BUỘC lý do + gõ lại đúng tên đăng nhập; server kiểm lại lần nữa nên gõ sai thì
// hiện đúng câu lỗi của server, không cần đoán.
"use strict";

function t12mOwner() { return !!(state.admin && state.admin.role === "owner"); }

// Ngày (dd/mm/yyyy) cho mốc tự xoá vĩnh viễn — đúng chữ người dùng yêu cầu trên trang Tài khoản.
function t12mDate(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (x) => String(x).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
}

function t12mBadge(text, cls) { return '<span class="badge ' + (cls || "") + '">' + esc(text) + "</span>"; }

// Form chung: lý do (bắt buộc) + gõ lại tên đăng nhập (bắt buộc).
function t12mForm(kind, acc) {
  const isPurge = kind === "purge";
  const isRestore = kind === "restore";
  const label = isPurge ? "Xoá vĩnh viễn" : isRestore ? "Khôi phục" : "Xoá";
  const hint = isPurge
    ? "Xoá vĩnh viễn KHÔNG khôi phục được: mọi dữ liệu của tài khoản (nhân vật, túi, thư, lịch sử) bị "
      + "xoá thật khỏi cơ sở dữ liệu trong một transaction."
    : isRestore
      ? "Mở khoá tài khoản cho người chơi đăng nhập lại. Tên nhân vật chỉ được trả lại nếu chưa có ai dùng; "
        + "hạng Đấu trường và bang hội KHÔNG được khôi phục (như người mới vào)."
      : "Xoá mềm: tài khoản bị khoá đăng nhập, mọi nhân vật biến khỏi game (bảng hạng Đấu trường, bang hội, "
        + "chat, danh bạ tên). Dữ liệu vẫn còn để khôi phục trong 30 ngày; HẾT 30 NGÀY hệ thống tự xoá vĩnh "
        + "viễn (trang này hiện ngày cụ thể), không cần bấm tay.";
  // T14b/#130: tên còn khoảng trắng/xuống dòng in dạng đọc được (server trả `username_display`); nói rõ
  // là xác nhận bỏ qua khoảng trắng hai đầu — nếu không, quản trị viên gõ đúng tên nhìn thấy mà vẫn bị
  // báo "không khớp".
  const shown = acc.username_display || acc.username;
  const oddHint = acc.username_odd
    ? " — tên này còn ký tự vô hình ở hai đầu; gõ tên khi đã bỏ khoảng trắng hai đầu"
    : "";
  return {
    title: label + " tài khoản " + shown,
    body:
      '<p class="t12m-hint">' + esc(hint) + "</p>" +
      '<div class="field"><label for="t12mReason">Lý do (bắt buộc, ít nhất 3 ký tự)</label>' +
      '<textarea id="t12mReason" placeholder="vd: người chơi yêu cầu xoá / gian lận nạp thẻ"></textarea></div>' +
      (isRestore ? "" :
        '<div class="field"><label for="t12mConfirm">Gõ lại đúng tên đăng nhập để xác nhận: ' +
        '<b>' + esc(shown) + "</b>" + esc(oddHint) + "</label>" +
        '<input type="text" id="t12mConfirm" autocomplete="off" placeholder="' + esc(shown) + '"></div>'),
    okLabel: label,
    danger: !isRestore,
  };
}

function t12mSubmit(kind, acc) {
  const form = t12mForm(kind, acc);
  openModal(Object.assign({}, form, {
    onOk: async () => {
      const reason = ($("#t12mReason").value || "").trim();
      const confirm = $("#t12mConfirm") ? ($("#t12mConfirm").value || "").trim() : "";
      if (reason.length < 3) throw new Error("Phải nhập lý do (ít nhất 3 ký tự)");
      if (kind !== "restore" && !confirm) throw new Error("Phải gõ lại đúng tên đăng nhập để xác nhận");
      const path = "/api/accounts/" + acc.id + "/" + (kind === "purge" ? "purge" : kind);
      const out = await api(path, { method: "POST", body: { reason, confirm } });
      // J86 #161: không in accounts.id cho người dùng admin — chỉ tên đăng nhập (ID hiện cho người
      // chơi là ID nhân vật, xem trang Tài khoản).
      if (kind === "purge") toast("Đã xoá vĩnh viễn tài khoản " + shown);
      else if (kind === "restore") {
        toast("Đã khôi phục tài khoản " + shown +
          ((out.name_taken || []).length ? " — tên cũ đã bị người khác dùng, người chơi phải đặt tên mới" : ""));
      } else {
        toast("Đã xoá tài khoản " + shown + " (khôi phục được trong " + (out.restore_days || 30) + " ngày)");
      }
      await loadAccountDetail(acc.id);
      await loadAccountList();
    },
  }));
}

function t12mButton(id, label, danger) {
  const b = document.createElement("button");
  b.type = "button";
  b.id = id;
  b.dataset.t12m = "1";
  b.className = "btn" + (danger ? " btn-danger" : "");
  b.textContent = label;
  return b;
}

// Gắn nút + băng cảnh báo vào thẻ tài khoản vừa vẽ. Gọi lại nhiều lần không nhân đôi nút.
function decorate(box, acc) {
  if (!box || !acc || !acc.id) return;
  const head = box.querySelector(".detail-head");
  if (!head) return;
  for (const el of box.querySelectorAll("[data-t12m]")) el.remove();
  const card = head.parentNode;
  const insert = (btn) => { head.insertBefore(btn, head.firstChild); return btn; };
  if (acc.deleted) {
    // Băng cảnh báo: ai xoá, vì sao, còn bao lâu khôi phục được.
    const note = document.createElement("div");
    note.className = "t12m-deleted";
    note.dataset.t12m = "1";
    const until = acc.restore_until ? dt(acc.restore_until) : "—";
    // T12n: mốc hệ thống TỰ xoá vĩnh viễn (xoá mềm + 30 ngày) — GM thấy trước, không phải chờ timer chạy.
    const purgeAt = t12mDate(acc.purge_at || acc.restore_until);
    note.innerHTML = t12mBadge("Đã xoá", "bad") + " " +
      (acc.restorable
        ? "Khôi phục được đến <b>" + esc(until) + "</b>"
        : "Đã quá hạn " + esc(String(acc.restore_days || 30)) + " ngày — chỉ còn xoá vĩnh viễn") +
      " · Sẽ tự xoá vĩnh viễn ngày <b>" + esc(purgeAt) + "</b>" +
      (acc.delete_reason ? " · Lý do: " + esc(acc.delete_reason) : "");
    card.insertBefore(note, head.nextSibling);
    if (canWrite()) {
      const b = t12mButton("btnRestore", "Khôi phục tài khoản", false);
      b.addEventListener("click", () => t12mSubmit("restore", acc));
      insert(b);
    }
    if (canWrite() && t12mOwner()) {
      const b = t12mButton("btnPurge", "Xoá vĩnh viễn", true);
      b.addEventListener("click", () => t12mSubmit("purge", acc));
      insert(b);
    }
  } else if (canWrite()) {
    const b = t12mButton("btnDelete", "Xoá tài khoản", true);
    b.addEventListener("click", () => t12mSubmit("delete", acc));
    insert(b);
  }
}

window.T12M_DELETE = { decorate, t12mSubmit };
