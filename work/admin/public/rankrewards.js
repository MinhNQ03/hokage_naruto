// J159 — trang "Quà xếp hạng": sửa quà theo (chế độ, mốc hạng) cho 8 chế độ; J290 thêm tab BXH Nạp.
//
// Đơn vị dữ liệu nằm ở server (`admin/api/rankrewards.js` + `server/rank_rewards.js`): bảng
// `server_state` 'rankRewards', mỗi chế độ một mảng dòng {rank_start, rank_end[, level], items[]|point}.
// KHÔNG sửa `box_drop` vì một hộp dùng chung cho nhiều chế độ (80001 = Đấu trường hạng 1 VÀ Guild
// chiến hạng 1; 81951 = LSV 1vs1 VÀ Boss LSV). Không có dòng nào = dùng ConfigData như cũ.
// Lý do ≥ 3 ký tự, mọi lần lưu đều vào nhật ký admin; tài khoản viewer chỉ xem.
"use strict";

const RR = { modes: [], rows: {}, defaults: {}, custom: {}, types: [], mode: "arena", level: 0, names: {}, meta: {} };

async function pageRankRewards(meta) {
  RR.meta = meta || {};
  $("#content").innerHTML = head(meta) +
    '<div class="card" id="rr-tabs">Đang tải…</div>' +
    '<div class="card" id="rr-body" style="margin-top:14px"></div>';
  await rrLoad();
}

function rrCanWrite() { return !!(state.admin && state.admin.role !== "viewer"); }
// Chế độ chưa hoạt động (server chưa kết toán quà): chỉ xem, không sửa/lưu/về mặc định.
function rrEditable() { return rrCanWrite() && (RR.modes.filter((m) => m.key === RR.mode)[0] || {}).active !== false; }

async function rrLoad() {
  try {
    const d = await api("/api/rankrewards");
    RR.modes = d.modes || [];
    RR.rows = d.rows || {};
    RR.defaults = d.defaults || {};
    RR.custom = d.custom || {};
    RR.types = d.types || [];
    // J290: tên món có sẵn từ server (kể cả bí kíp) ⇒ hiện tên ngay, không phải sửa ô id mới tra.
    if (d.names) Object.keys(d.names).forEach((id) => { if (RR.names[id] === undefined) RR.names[id] = d.names[id]; });
    if (!RR.modes.some((m) => m.key === RR.mode)) RR.mode = (RR.modes[0] || {}).key || "arena";
    rrLevelInit();
    rrRenderTabs();
    rrRenderBody();
  } catch (e) {
    $("#rr-tabs").innerHTML = '<p class="muted">Lỗi đọc dữ liệu quà xếp hạng: ' + esc(e.message) + "</p>";
    $("#rr-body").innerHTML = "";
  }
}

function rrMode() { return RR.modes.filter((m) => m.key === RR.mode)[0] || {}; }
function rrIsPoint() { return rrMode().kind === "point"; }

// Bảng tách theo CẤP (`cs_arena_rank_box`, `cs_world_boss_rank_box`): chọn cấp đang sửa; 0 = mọi cấp.
function rrLevels() {
  if (!rrMode().levels) return [0];
  const seen = [];
  (RR.rows[RR.mode] || []).forEach((r) => { const lv = Number(r.level) || 0; if (seen.indexOf(lv) < 0) seen.push(lv); });
  return seen.length ? seen.sort((a, b) => a - b) : [0];
}
function rrLevelInit() {
  const ls = rrLevels();
  if (ls.indexOf(RR.level) < 0) RR.level = ls[0];
}
function rrLevelRows() { return (RR.rows[RR.mode] || []).filter((r) => (Number(r.level) || 0) === RR.level); }
function rrOtherRows() { return (RR.rows[RR.mode] || []).filter((r) => (Number(r.level) || 0) !== RR.level); }

function rrRenderTabs() {
  $("#rr-tabs").innerHTML =
    "<h3>Quà xếp hạng theo chế độ</h3>" +
    '<p class="muted">Chọn chế độ để xem/sửa quà theo mốc hạng. Chế độ nào chưa sửa sẽ dùng quà mặc định của game.</p>' +
    RR.modes.map((m) => '<button class="btn' + (m.key === RR.mode ? " btn-primary" : "") + '" data-rr-mode="' + esc(m.key) + '"' +
      (m.active === false ? ' style="opacity:.5"' : "") + ">" +
      esc(m.label) + (RR.custom[m.key] ? " •" : "") + (m.active === false ? " (chưa hoạt động)" : "") + "</button>").join(" ");
  document.querySelectorAll("[data-rr-mode]").forEach((b) => b.addEventListener("click", () => {
    RR.mode = b.dataset.rrMode;
    RR.level = 0;
    rrLevelInit();
    rrRenderTabs();
    rrRenderBody();
  }));
}

function rrItemLine(it, k) {
  const can = rrEditable();
  const dis = can ? "" : " disabled";
  const type = Number(it.type) || 4;
  return '<div data-rr-item="' + k + '" style="margin:2px 0">' +
    '<select data-rr-type' + dis + ">" +
    // T221: loại không có trong danh sách vẫn hiện ĐÚNG số của nó (không rơi về Vàng rồi lưu đè).
    (RR.types.some((t) => t.type === type) ? "" : '<option value="' + type + '" selected>Loại ' + type + "</option>") +
    RR.types.filter((t) => !t.only || [].concat(t.only).indexOf(RR.mode) >= 0 || t.type === type).map((t) => '<option value="' + t.type + '"' + (type === t.type ? " selected" : "") + ">" + esc(t.label) + "</option>").join("") +
    "</select> " +
    // J290: bí kíp (type 13) cũng nhập id như vật phẩm (id thuộc ConfigData.ninja_tool).
    '<input data-rr-id value="' + esc(type === 1 || type === 13 ? (it.item_id || "") : "") + '"' + ((type === 1 || type === 13) && can ? "" : " disabled") + ' placeholder="Gõ tên hoặc id…" style="width:110px"> ' +
    '<span class="muted" data-rr-name style="min-width:120px;display:inline-block">' + esc(it.item_id && (type === 1 || type === 13) ? (RR.names[it.item_id] || "—") : "") + "</span>" +
    '<input data-rr-amount value="' + esc(it.amount || "") + '"' + dis + ' placeholder="số lượng" style="width:100px"> ' +
    (can ? '<button class="btn" data-rr-delitem>Xoá quà</button>' : "") +
    "</div>";
}

function rrRowHtml(r, i, start) {
  const can = rrEditable();
  const dis = can ? "" : " disabled";
  const items = rrIsPoint()
    ? '<input data-rr-point value="' + esc(r.point === null || r.point === undefined ? "" : r.point) + '"' + dis + ' placeholder="điểm" style="width:110px"> <span class="muted">điểm / giờ</span>'
    : (r.items || []).map((it, k) => rrItemLine(it, k)).join("") +
      (can ? '<button class="btn" data-rr-additem>+ Thêm quà</button>' : "");
  return '<tr data-rr-row="' + i + '">' +
    "<td><b>" + start + "</b></td>" +
    '<td><input data-rr-end value="' + esc(r.rank_end || "") + '"' + dis + ' style="width:90px"></td>' +
    "<td>" + items + "</td>" +
    "<td>" + (can ? '<button class="btn" data-rr-delrow>Xoá mốc</button>' : "") + "</td></tr>";
}

function rrRenderBody() {
  const m = rrMode();
  const can = rrEditable();
  const rows = rrLevelRows().slice().sort((a, b) => a.rank_start - b.rank_start);
  let html = "<h3>" + esc(m.label || m.key) + "</h3>" +
    '<p class="muted">' + (m.kind === "point" ? "Thưởng điểm theo hạng khi kết toán." : "Quà gửi qua thư theo hạng khi kết toán.") + "</p>" +
    '<p class="muted">Trạng thái: <b>' + (RR.custom[m.key] ? "đã sửa" : "mặc định") + "</b>" +
    (m.note && m.active !== false ? " — " + esc(m.note) : "") + "</p>" +
    (m.active === false ? '<p style="color:#d97706"><b>' + esc(m.note || "Chế độ này chưa hoạt động") + "</b></p>" : "");
  if (m.levels) {
    html += '<div class="row"><label>Cấp đang sửa</label> <select id="rr-level">' +
      rrLevels().map((lv) => '<option value="' + lv + '"' + (lv === RR.level ? " selected" : "") + ">" + (lv ? "cấp " + lv : "mọi cấp") + "</option>").join("") +
      "</select></div>";
  }
  html += '<table class="table"><thead><tr><th>Hạng từ</th><th>Hạng đến</th><th>Quà</th><th></th></tr></thead><tbody>';
  if (!rows.length) html += '<tr><td colspan="4" class="muted">Chế độ này chưa có mốc hạng nào. Bấm "+ Thêm mốc hạng" để đặt quà.</td></tr>';
  let start = 1;
  rows.forEach((r, i) => {
    html += rrRowHtml(r, i, start);
    start = (Number(r.rank_end) || start) + 1;
  });
  html += "</tbody></table>";
  if (can) {
    html += '<button class="btn" id="rr-addrow">+ Thêm mốc hạng</button> ' +
      '<button class="btn" id="rr-reset">Về mặc định của game</button> ' +
      '<button class="btn btn-primary" id="rr-save">Lưu quà xếp hạng</button>' +
      '<div class="row"><label>Lý do sửa (bắt buộc)</label> <input id="rr-reason" placeholder="vd: tăng quà hạng 1 Đấu trường dịp lễ" style="min-width:340px"></div>';
  } else if (m.active === false) {
    html += '<p class="muted">Chế độ chưa hoạt động — chỉ xem.</p>';
  } else {
    html += '<p class="muted">Tài khoản chỉ xem.</p>';
  }
  $("#rr-body").innerHTML = html;
  document.querySelectorAll("[data-rr-id]:not([disabled])").forEach((el) => attachItemSearch(el, el.parentNode.querySelector("[data-rr-name]")));
  if (!can) return;
  const lvSel = $("#rr-level");
  if (lvSel) lvSel.addEventListener("change", () => { RR.level = Number(lvSel.value) || 0; rrRenderBody(); });
  $("#rr-addrow").addEventListener("click", rrAddRow);
  $("#rr-reset").addEventListener("click", rrReset);
  $("#rr-save").addEventListener("click", rrSave);
  document.querySelectorAll("[data-rr-delrow]").forEach((b) => b.addEventListener("click", () => rrDelRow(b)));
  document.querySelectorAll("[data-rr-additem]").forEach((b) => b.addEventListener("click", () => rrMutate((list) => {
    const i = rrRowIndex(b);
    list[i].items = (list[i].items || []).concat([{ type: 4, item_id: 0, amount: 1 }]);
  })));
  document.querySelectorAll("[data-rr-delitem]").forEach((b) => b.addEventListener("click", () => rrMutate((list) => {
    const i = rrRowIndex(b);
    list[i].items.splice(rrItemIndex(b), 1);
  })));
  document.querySelectorAll("[data-rr-type]").forEach((s) => s.addEventListener("change", () => rrMutate(() => {})));
  document.querySelectorAll("[data-rr-id]").forEach((i2) => i2.addEventListener("change", () => rrNameOf(i2.value)));
}

function rrRowIndex(el) { return Number(el.closest("[data-rr-row]").dataset.rrRow); }
function rrItemIndex(el) { return Number(el.closest("[data-rr-item]").dataset.rrItem); }

// Đọc bảng đang hiển thị (chỉ CẤP đang sửa) rồi ghi lại vào RR.rows; "Hạng từ" luôn = mốc trước + 1
// nên bảng không thể chồng/hở dù admin sửa "Hạng đến" thế nào.
function rrReadLevel() {
  const out = [];
  const rows = document.querySelectorAll("[data-rr-row]");
  let start = 1;
  Array.prototype.forEach.call(rows, (tr) => {
    const end = Number(tr.querySelector("[data-rr-end]").value) || 0;
    const row = { rank_start: start, rank_end: end, level: RR.level, items: [], point: null };
    if (rrIsPoint()) {
      const p = tr.querySelector("[data-rr-point]");
      row.point = p && p.value !== "" ? Number(p.value) : null;
    } else {
      const lines = tr.querySelectorAll("[data-rr-item]");
      Array.prototype.forEach.call(lines, (d) => {
        const type = Number(d.querySelector("[data-rr-type]").value) || 0;
        const amount = Number(d.querySelector("[data-rr-amount]").value) || 0;
        const itemId = type === 1 || type === 13 ? Number(d.querySelector("[data-rr-id]").value) || 0 : 0;
        if (amount > 0) row.items.push({ type, item_id: itemId, amount });
      });
    }
    out.push(row);
    start = end + 1;
  });
  return out;
}

function rrMutate(fn) {
  const list = rrReadLevel();
  fn(list);
  RR.rows[RR.mode] = rrOtherRows().concat(list);
  rrLevelInit();
  rrRenderBody();
}

function rrAddRow() {
  rrMutate((list) => {
    const last = list.length ? list[list.length - 1].rank_end : 0;
    list.push({ rank_start: last + 1, rank_end: last + 1, level: RR.level, items: [{ type: 4, item_id: 0, amount: 1 }], point: rrIsPoint() ? 0 : null });
  });
}

// Xoá mốc: giữ bảng liền mạch bằng cách nối hạng của mốc bị xoá vào mốc trước (mốc đầu thì dồn xuống
// mốc sau). Nhờ vậy không bao giờ gặp lỗi "chồng/hở" khi chỉ muốn bỏ một dải.
function rrDelRow(btn) {
  rrMutate((list) => {
    const i = rrRowIndex(btn);
    const gapEnd = list[i].rank_end;
    list.splice(i, 1);
    if (!list.length) return;
    if (i > 0) list[i - 1].rank_end = gapEnd;
    else list[0].rank_start = 1;
  });
}

async function rrNameOf(id) {
  const itemId = Number(id) || 0;
  if (!itemId || RR.names[itemId] !== undefined) return;
  try { RR.names[itemId] = (await api("/api/rankrewards/item?id=" + itemId)).name || ""; } catch (e) { RR.names[itemId] = ""; }
  rrRenderBody();
}

async function rrSave() {
  if (!rrEditable()) return;
  const list = rrReadLevel();
  RR.rows[RR.mode] = rrOtherRows().concat(list);
  try {
    const d = await api("/api/rankrewards", {
      method: "POST",
      body: { mode: RR.mode, rows: RR.rows[RR.mode], reason: ($("#rr-reason") || {}).value || "" },
    });
    RR.rows[RR.mode] = d.rows || list;
    RR.custom[RR.mode] = true;
    const warn = (d.warnings || []).length ? " · " + d.warnings.join("; ") : "";
    toast("Đã lưu quà xếp hạng — người chơi online nhận cập nhật ngay" + warn);
    rrRenderTabs();
    rrRenderBody();
  } catch (e) { toast(e.message, true); }
}

async function rrReset() {
  if (!rrEditable()) return;
  try {
    const d = await api("/api/rankrewards/reset", { method: "POST", body: { mode: RR.mode, reason: ($("#rr-reason") || {}).value || "" } });
    RR.rows[RR.mode] = d.rows || RR.defaults[RR.mode] || [];
    RR.custom[RR.mode] = false;
    toast("Đã về mặc định của game");
    rrLevelInit();
    rrRenderTabs();
    rrRenderBody();
  } catch (e) { toast(e.message, true); }
}

window.T7B_PAGES = window.T7B_PAGES || {};
window.T7B_PAGES.rankrewards = pageRankRewards;
