// J154 — trang "Giao diện & quà nạp đầu": bật/tắt 7 icon màn chính + sửa bảng quà nạp đầu.
//
// Đơn vị dữ liệu nằm ở server (`admin/api/uiconfig.js` + `server/handlers/zzz_ui_config.js`): bảng
// `server_state` 'uiConfig', hidden[] theo 7 khoá dưới đây, first_gift null (dùng rương box_drop của
// config) hoặc mảng dòng {type, item_id, amount} theo bảng BOXDROPTYPE như `box_drop`. Trang chỉ gửi
// dữ liệu; lý do ≥ 3 ký tự và mọi lần lưu đều vào nhật ký admin.
"use strict";

const UC = { cfg: null, keys: [], types: [], names: {} };

// Nhãn tiếng Việt của 7 khoá — khớp node client (MainScene.js:1026/1037/1042/1053/2786/3336/3544).
const UC_LABEL = {
  recharge: "Nạp thẻ (btn_shop)",
  sign: "Điểm danh (btn_sign_in)",
  activity: "Hoạt động (btn_active)",
  first_recharge: "Quà nạp đầu (btn_gift)",
  raid: "RAID BOSS (hàng sự kiện)",
  medal: "Vòng quay may mắn (hàng sự kiện)",
  battlepass: "Battle Pass (huy hiệu)",
};

async function pageUiConfig(meta) {
  $("#content").innerHTML = head(meta) +
    '<div class="card" id="uc-icons">Đang tải…</div>' +
    '<div class="card" id="uc-gift" style="margin-top:14px">Đang tải…</div>';
  await ucLoad();
}

function ucCanWrite() { return !!(state.admin && state.admin.role !== "viewer"); }

async function ucLoad() {
  try {
    const d = await api("/api/uiconfig");
    UC.cfg = d.cfg;
    UC.keys = d.keys || [];
    UC.types = d.types || [];
    ucRenderIcons();
    ucRenderGift();
  } catch (e) {
    $("#uc-icons").innerHTML = '<p class="muted">Lỗi đọc cấu hình: ' + esc(e.message) + "</p>";
    $("#uc-gift").innerHTML = "";
  }
}

function ucChecked(key) {
  const h = (UC.cfg && UC.cfg.hidden) || [];
  return h.indexOf(key) >= 0;
}

function ucRows() { return (UC.cfg && UC.cfg.first_gift) || []; }

function ucRenderIcons() {
  const can = ucCanWrite();
  const dis = can ? "" : " disabled";
  $("#uc-icons").innerHTML =
    "<h3>Icon màn chính</h3>" +
    '<p class="muted">Tích = ẨN icon đó. Icon còn hiện được xếp lại sát nhau (cách 105 px); ô không tích ' +
    "giữ nguyên như game đang chạy.</p>" +
    UC.keys.map((k) =>
      '<div class="row"><label><input type="checkbox" data-uc-key="' + esc(k) + '"' +
      (ucChecked(k) ? " checked" : "") + dis + "> " + esc(UC_LABEL[k] || k) + "</label></div>").join("") +
    '<div class="row"><label>Lý do sửa (bắt buộc)</label> <input id="uc-reason" placeholder="vd: tắt RAID BOSS đợt bảo trì"' + dis + ' style="min-width:320px"></div>' +
    (can ? '<button class="btn btn-primary" id="uc-save">Lưu giao diện &amp; quà</button>' : '<p class="muted">Tài khoản chỉ xem.</p>');
  if (can) $("#uc-save").addEventListener("click", ucSave);
}

function ucReadRows() {
  const out = [];
  document.querySelectorAll("[data-uc-row]").forEach((tr) => {
    const type = Number(tr.querySelector("[data-uc-type]").value);
    const itemId = Number(tr.querySelector("[data-uc-id]").value) || 0;
    const amount = Number(tr.querySelector("[data-uc-amount]").value) || 0;
    out.push({ type, item_id: type === 4 || type === 5 ? 0 : itemId, amount });
  });
  return out;
}

function ucRenderGift() {
  const can = ucCanWrite();
  const dis = can ? "" : " disabled";
  const rows = ucRows();
  const cur = rows.length ? rows.map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount })) : [{ type: 4, item_id: 0, amount: 0 }];
  $("#uc-gift").innerHTML =
    "<h3>Quà nạp đầu</h3>" +
    '<p class="muted">Để trống rồi lưu = quay về rương <code>box_drop</code> của config (mặc định). ' +
    "Loại quà theo bảng số hiệu BOXDROPTYPE mà client đọc (vàng/KC không cần id).</p>" +
    '<table class="table"><thead><tr><th>Loại</th><th>ID vật phẩm</th><th>Tên</th><th>Số lượng</th><th></th></tr></thead><tbody>' +
    cur.map((r) =>
      "<tr data-uc-row>" +
      '<td><select data-uc-type' + dis + ">" +
      UC.types.map((t) => '<option value="' + t.type + '"' + (Number(r.type) === t.type ? " selected" : "") + ">" + esc(t.label) + "</option>").join("") +
      "</select></td>" +
      '<td><input data-uc-id value="' + esc(r.item_id || "") + '"' + (Number(r.type) === 4 || Number(r.type) === 5 ? " disabled" : dis) + ' style="width:90px"></td>' +
      '<td class="muted">' + esc(UC.names[r.item_id] || (r.item_id ? "—" : "")) + "</td>" +
      '<td><input data-uc-amount value="' + esc(r.amount || "") + '"' + dis + ' style="width:110px"></td>' +
      "<td>" + (can ? '<button class="btn" data-uc-del>Xoá</button>' : "") + "</td></tr>").join("") +
    "</tbody></table>" +
    (can ? '<button class="btn" id="uc-add">+ Thêm dòng</button> <button class="btn" id="uc-reset">Về mặc định config</button>' : "") +
    '<p class="muted">' + (rows.length ? "Đang dùng bảng quà tự đặt (" + rows.length + " dòng)." : "Đang dùng rương box_drop của config.") + "</p>";
  if (!can) return;
  const refresh = () => { UC.cfg = { hidden: ucCheckedAll(), first_gift: ucReadRows().filter((r) => r.amount > 0) }; ucRenderGift(); };
  $("#uc-add").addEventListener("click", () => { UC.cfg = { hidden: ucCheckedAll(), first_gift: ucReadRows().concat([{ type: 4, item_id: 0, amount: 0 }]) }; ucRenderGift(); });
  $("#uc-reset").addEventListener("click", ucReset);
  document.querySelectorAll("[data-uc-del]").forEach((b) => b.addEventListener("click", () => {
    const tr = b.closest("[data-uc-row]");
    const idx = Array.prototype.indexOf.call(tr.parentNode.children, tr);
    const list = ucReadRows();
    list.splice(idx, 1);
    UC.cfg = { hidden: ucCheckedAll(), first_gift: list };
    ucRenderGift();
  }));
  document.querySelectorAll("[data-uc-type]").forEach((s) => s.addEventListener("change", refresh));
  document.querySelectorAll("[data-uc-id]").forEach((i) => i.addEventListener("change", ucNameOf));
  document.querySelectorAll("[data-uc-id]:not([disabled])").forEach((el) => attachItemSearch(el, el.closest("tr").querySelector("td.muted")));
}

function ucCheckedAll() {
  const out = [];
  document.querySelectorAll("[data-uc-key]").forEach((c) => { if (c.checked) out.push(c.dataset.ucKey); });
  return out;
}

// Tra tên vật phẩm theo ConfigData để admin thấy mình vừa gõ id nào.
async function ucNameOf() {
  if (!ucCanWrite()) return;
  const rows = ucReadRows();
  const ids = rows.filter((r) => Number(r.type) === 1 && r.item_id).map((r) => r.item_id);
  for (const id of ids) {
    if (UC.names[id] !== undefined) continue;
    try { UC.names[id] = (await api("/api/uiconfig/item?id=" + id)).name; } catch (e) { UC.names[id] = ""; }
  }
  ucRenderGift();
}

async function ucSave() {
  try {
    const d = await api("/api/uiconfig", {
      method: "POST",
      body: { hidden: ucCheckedAll(), first_gift: ucReadRows().filter((r) => r.amount > 0), reason: $("#uc-reason").value },
    });
    UC.cfg = d.cfg;
    toast("Đã lưu giao diện & quà nạp đầu");
    ucRenderIcons();
    ucRenderGift();
  } catch (e) { toast(e.message, true); }
}

async function ucReset() {
  try {
    const d = await api("/api/uiconfig/reset", { method: "POST", body: { reason: $("#uc-reason").value } });
    UC.cfg = d.cfg;
    toast("Đã về mặc định config");
    ucRenderIcons();
    ucRenderGift();
  } catch (e) { toast(e.message, true); }
}

window.T7B_PAGES = window.T7B_PAGES || {};
window.T7B_PAGES.uiconfig = pageUiConfig;
