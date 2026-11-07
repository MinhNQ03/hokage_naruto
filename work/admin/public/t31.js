// T31 (#176) — hai phần của console: buff HÀNG LOẠT (trang Tài khoản) và trang "Thông số server".
//
// Nạp TRƯỚC app.js như t7b.js: đăng ký trang vào window.T7B_PAGES và để app.js gọi
// `T31.renderBulk()`/`T31.afterList()` sau khi dựng bảng tài khoản.
"use strict";

(function () {
  const picked = new Set();      // id TÀI KHOẢN đang tick (mỗi tài khoản có thể có nhiều nhân vật)
  let chosen = [];               // [{kind, ref_id, delta, label}]
  let limitsCache = null;
  let running = false;

  const charIdsOf = () => {
    const out = [];
    for (const a of (state.accounts.list || [])) {
      if (picked.has(a.id)) for (const c of a.characters || []) out.push(c.id);
    }
    return out;
  };

  function itemLabel(r) {
    return (r.name || ("#" + r.id)) + " · #" + r.id;
  }

  // ---------- phần chọn: checkbox ở bảng tài khoản ----------
  // Bảng do app.js dựng lại mỗi lần tải ⇒ dùng uỷ nhiệm sự kiện trên document (gắn một lần).
  function initPickers() {
    document.addEventListener("change", (e) => {
      const t = e.target;
      if (!t || t.id !== "accPickAll") return;
      for (const a of (state.accounts.list || [])) {
        if (t.checked) picked.add(a.id); else picked.delete(a.id);
      }
      syncPickers();
    });
    document.addEventListener("click", (e) => {
      const t = e.target;
      if (!t || !t.classList || !t.classList.contains("accPick")) return;
      e.stopPropagation();
      const id = Number(t.dataset.acc);
      if (t.checked) picked.add(id); else picked.delete(id);
      updateCount();
    });
  }

  // Gọi sau mỗi lần app.js dựng lại danh sách: tick lại đúng những dòng đã chọn.
  function afterList(list) {
    for (const a of list || []) {
      const box = document.querySelector('#accList input.accPick[data-acc="' + a.id + '"]');
      if (box) box.checked = picked.has(a.id);
    }
    const all = document.getElementById("accPickAll");
    if (all) {
      const rows = (list || []).length;
      all.checked = rows > 0 && (list || []).every((a) => picked.has(a.id));
    }
    updateCount();
  }

  function syncPickers() {
    for (const a of (state.accounts.list || [])) {
      const box = document.querySelector('#accList input.accPick[data-acc="' + a.id + '"]');
      if (box) box.checked = picked.has(a.id);
    }
    updateCount();
  }

  function updateCount() {
    const el = document.getElementById("bulkCount");
    if (!el) return;
    const chars = charIdsOf();
    el.textContent = picked.size + " tài khoản đã chọn · " + chars.length + " nhân vật";
  }

  // ---------- form buff hàng loạt ----------
  async function loadLimits() {
    if (!limitsCache) limitsCache = await api("/api/bulk/limits");
    return limitsCache;
  }

  async function renderBulk(box) {
    if (!box) return;
    let lim;
    try {
      lim = await loadLimits();
    } catch (e) {
      box.innerHTML = '<div class="card"><div class="empty">Không tải được cấu hình buff hàng loạt: ' + esc(e.message) + "</div></div>";
      return;
    }
    const fieldInputs = lim.fields.map((f) =>
      '<div class="field"><label for="bf_' + f.key + '">' + esc(f.label) + " (cộng/trừ)</label>" +
      '<input type="number" id="bf_' + f.key + '" data-field="' + f.key + '" value="0" min="' + (-f.max) + '" max="' + f.max + '"></div>'
    ).join("");
    const kindOpts = lim.bag_kinds.map((k) => '<option value="' + k.kind + '">' + esc(k.label) + "</option>").join("");
    const presetBtns = (lim.presets || []).map((p) =>
      '<button type="button" class="btn" data-preset="' + esc(p.id) + '" title="' + esc(p.description || "") + '">' +
      esc(p.label) + "</button>").join(" ");
    box.innerHTML = '<div class="card" id="bulkCard"><h3>Buff hàng loạt</h3>' +
      '<p class="card-sub">Một form áp cho NHIỀU nhân vật cùng lúc: mỗi nhân vật một transaction, lỗi một người không chặn người khác. ' +
      "Vai trò gm tối đa " + lim.gm_max + " nhân vật/lần; owner không giới hạn nhưng chạy theo lô " + lim.chunk + ".</p>" +
      '<div class="toolbar"><span id="bulkCount" class="muted">0 tài khoản đã chọn · 0 nhân vật</span>' +
        '<span class="spacer"></span>' +
        '<button type="button" class="btn" id="bulkPickAll">Chọn tất cả trang này</button>' +
        presetBtns + "</div>" +
      '<div class="toolbar" role="radiogroup" aria-label="Phạm vi">' +
        '<label><input type="radio" name="bulkMode" value="ids" checked> Nhân vật của các tài khoản đã chọn</label>' +
        (canWriteOwner() ? '<label><input type="radio" name="bulkMode" value="server"> TẤT CẢ nhân vật của server</label>' : "") +
      "</div>" +
      '<div id="bulkServerRow" class="toolbar hidden"><div class="field"><label for="bulkServer">Server</label>' +
        '<select id="bulkServer">' + (state.servers || []).map((s) => '<option value="' + s.id + '">' + esc(s.name) + "</option>").join("") + "</select></div>" +
        '<div class="field grow"><label for="bulkConfirm">Gõ lại đúng tên server để xác nhận (chỉ owner)</label>' +
        '<input id="bulkConfirm" placeholder="tên server"></div></div>' +
      '<h4>Thay đổi chỉ số</h4><div class="kv-grid">' + fieldInputs + "</div>" +
      "<h4>Vật phẩm (nhiều món)</h4>" +
      '<div class="toolbar"><div class="field"><label for="biKind">Loại</label><select id="biKind">' + kindOpts + "</select></div>" +
        '<div class="field grow"><label for="biQ">Tìm theo tên/id</label><input id="biQ" placeholder="vd Động Lực hoặc 10020"></div>' +
        '<button type="button" class="btn" id="biFind">Tìm</button>' +
        '<div class="field"><label for="biDelta">Số lượng</label><input type="number" id="biDelta" value="1" min="-1000000"></div>' +
        '<button type="button" class="btn btn-primary" id="biAdd">Thêm món</button></div>' +
      '<div class="field grow"><label for="biPick">Kết quả tìm</label><select id="biPick" size="4"></select></div>' +
      '<div id="biList" class="pending-row muted">Chưa chọn món nào.</div>' +
      '<div class="field grow" style="margin-top:10px"><label for="bulkReason">Lý do (bắt buộc)</label>' +
        '<input id="bulkReason" maxlength="300" placeholder="ít nhất 3 ký tự"></div>' +
      '<div class="toolbar"><button type="button" class="btn btn-primary" id="bulkRun">Buff hàng loạt</button>' +
        '<span id="bulkProgress" class="muted"></span></div>' +
      '<div id="bulkResult"></div></div>';

    document.getElementById("bulkPickAll").addEventListener("click", () => {
      const list = state.accounts.list || [];
      const allOn = list.length > 0 && list.every((a) => picked.has(a.id));
      for (const a of list) { if (allOn) picked.delete(a.id); else picked.add(a.id); }
      syncPickers();
    });
    const pickAll = document.getElementById("accPickAll");
    if (pickAll) pickAll.checked = (state.accounts.list || []).length > 0 && (state.accounts.list || []).every((a) => picked.has(a.id));

    document.querySelectorAll('input[name="bulkMode"]').forEach((r) => r.addEventListener("change", () => {
      const srv = document.getElementById("bulkServerRow");
      if (srv) srv.classList.toggle("hidden", document.querySelector('input[name="bulkMode"]:checked').value !== "server");
    }));
    box.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => applyPreset(b.dataset.preset, lim)));
    document.getElementById("biFind").addEventListener("click", () => findItems());
    document.getElementById("biQ").addEventListener("keydown", (e) => { if (e.key === "Enter") findItems(); });
    document.getElementById("biAdd").addEventListener("click", () => addItem(lim));
    document.getElementById("bulkRun").addEventListener("click", () => runBulk(lim));
    renderItemList();
    updateCount();
  }

  const canWriteOwner = () => !!(state.admin && state.admin.role === "owner");

  function applyPreset(id, lim) {
    const p = (lim.presets || []).find((x) => x.id === id);
    if (!p) return;
    for (const f of lim.fields) {
      const el = document.getElementById("bf_" + f.key);
      if (el) el.value = Number((p.fields || {})[f.key] || 0);
    }
    chosen = (p.items || []).map((it) => Object.assign({}, it, { label: it.kind + " #" + it.ref_id }));
    renderItemList();
    toast("Đã điền " + p.label + " (" + chosen.length + " món)");
  }

  async function findItems() {
    const kind = document.getElementById("biKind").value;
    const q = document.getElementById("biQ").value.trim();
    const data = await api("/api/catalog?kind=" + encodeURIComponent(kind) + "&q=" + encodeURIComponent(q) + "&limit=100");
    const sel = document.getElementById("biPick");
    sel.innerHTML = data.rows.map((r) => '<option value="' + r.id + '">' + esc(itemLabel(r)) + "</option>").join("");
    if (!data.rows.length) sel.innerHTML = '<option value="">Không tìm thấy</option>';
  }

  function addItem(lim) {
    const sel = document.getElementById("biPick");
    const opt = sel.options[sel.selectedIndex];
    if (!opt || !opt.value) { toast("Chọn một món trong danh sách kết quả", true); return; }
    const delta = Number(document.getElementById("biDelta").value) || 0;
    if (!delta) { toast("Nhập số lượng", true); return; }
    const kind = document.getElementById("biKind").value;
    const refId = Number(opt.value);
    const same = chosen.find((c) => c.kind === kind && Number(c.ref_id) === refId);
    if (same) same.delta += delta;
    else chosen.push({ kind, ref_id: refId, delta, label: opt.textContent });
    renderItemList();
  }

  function renderItemList() {
    const box = document.getElementById("biList");
    if (!box) return;
    if (!chosen.length) { box.innerHTML = '<span class="muted">Chưa chọn món nào.</span>'; return; }
    box.innerHTML = chosen.map((c, i) =>
      '<span class="chip">' + esc(c.label) + " " + (c.delta > 0 ? "+" : "") + fmt(c.delta) +
      ' <button type="button" class="btn" data-del="' + i + '" aria-label="Bỏ món">×</button></span>').join(" ");
    box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
      chosen.splice(Number(b.dataset.del), 1);
      renderItemList();
    }));
  }

  async function runBulk(lim) {
    if (running) return;
    const reason = document.getElementById("bulkReason").value.trim();
    if (reason.length < 3) { toast("Bắt buộc nhập lý do (ít nhất 3 ký tự)", true); return; }
    const fields = {};
    for (const f of lim.fields) {
      const v = Number(document.getElementById("bf_" + f.key).value) || 0;
      if (v) fields[f.key] = v;
    }
    const items = chosen.map((c) => ({ kind: c.kind, ref_id: Number(c.ref_id), delta: Number(c.delta) }));
    if (!Object.keys(fields).length && !items.length) { toast("Chưa nhập thay đổi nào", true); return; }

    const mode = (document.querySelector('input[name="bulkMode"]:checked') || {}).value || "ids";
    const body = { reason, mode, fields, items };
    if (mode === "server") {
      body.server_id = Number(document.getElementById("bulkServer").value) || 0;
      body.confirm_name = document.getElementById("bulkConfirm").value.trim();
    } else {
      body.character_ids = charIdsOf();
      if (!body.character_ids.length) { toast("Chưa chọn nhân vật nào", true); return; }
    }

    running = true;
    const prog = document.getElementById("bulkProgress");
    const out = document.getElementById("bulkResult");
    const btn = document.getElementById("bulkRun");
    btn.disabled = true;
    let cursor = 0;
    let batchId = null;
    let processed = 0;
    let total = 0;
    const rows = [];
    try {
      for (;;) {
        const r = await api("/api/bulk/run", { method: "POST", body: Object.assign({}, body, { cursor, batch_id: batchId }) });
        batchId = r.batch_id;
        total = r.total;
        processed += r.processed;
        for (const x of r.results) rows.push(x);
        prog.textContent = "Đang chạy " + processed + "/" + total + " nhân vật (lô " + r.chunk + ")";
        out.innerHTML = resultsTable(rows);
        if (r.done) {
          prog.textContent = "Xong " + processed + "/" + total + " nhân vật" + (r.summary ? " · batch " + r.summary.batch_id + " · lỗi " + r.summary.failed : "");
          toast("Buff hàng loạt xong: " + processed + " nhân vật, lỗi " + rows.filter((x) => !x.ok).length);
          break;
        }
        cursor = r.cursor;
      }
    } catch (e) {
      prog.textContent = "Dừng: " + e.message;
      toast("Buff hàng loạt dừng: " + e.message, true);
    } finally {
      running = false;
      btn.disabled = false;
    }
  }

  function resultsTable(rows) {
    if (!rows.length) return "";
    return '<div class="table-wrap"><table><thead><tr><th>Nhân vật</th><th>ID</th><th>Trạng thái</th><th>Kết quả</th></tr></thead><tbody>' +
      rows.map((r) => "<tr><td>" + esc(r.name) + "</td><td>" + r.character_id + "</td>" +
        "<td>" + (r.ok ? badge("Xong", "ok") : badge("Lỗi", "bad")) + "</td><td>" +
        (r.ok ? esc(r.mode || "") + " · " + (r.changes || []).length + " chỉ số · " + (r.bag || []).length + " món" : esc(r.error || "")) +
        "</td></tr>").join("") + "</tbody></table></div>";
  }

  // ---------- trang "Thông số server" ----------
  async function pageTunables(meta) {
    $("#content").innerHTML = head(meta) +
      '<div class="card"><h3>Thông số server</h3>' +
      '<p class="card-sub">Đổi là áp NGAY cho tiến trình game (nạp lại qua NOTIFY), không cần restart. ' +
      "Mặc định là đúng số code/config đang dùng; đặt lại mặc định = xoá giá trị đã lưu.</p>" +
      '<div class="field grow"><label for="tnReason">Lý do (bắt buộc cho mọi thay đổi)</label>' +
      '<input id="tnReason" maxlength="300" placeholder="ít nhất 3 ký tự"></div>' +
      '<div id="tnList"><div class="empty">Đang tải…</div></div></div>';
    await loadTunables();
  }

  async function loadTunables() {
    const box = document.getElementById("tnList");
    if (!box) return;
    const data = await api("/api/tunables");
    box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Khoá</th><th>Mô tả</th><th>Giá trị</th>' +
      "<th>Mặc định</th><th>Khoảng</th><th>Nguồn / cảnh báo</th><th></th></tr></thead><tbody>" +
      data.rows.map((r) =>
        '<tr data-key="' + esc(r.key) + '"><td class="mono">' + esc(r.key) + "</td>" +
        "<td>" + esc(r.desc) + (r.warn ? ' <span class="muted">⚠ ' + esc(r.warn) + "</span>" : "") + "</td>" +
        '<td><input type="number" class="tnVal" data-key="' + esc(r.key) + '" value="' + r.value + '" step="' + r.step + '" min="' + r.min + '" max="' + r.max + '"> ' +
        (r.changed ? badge("Đã đổi", "warn") : badge("Mặc định", "")) + "</td>" +
        '<td class="mono">' + r.def + " " + esc(r.unit) + "</td>" +
        '<td class="nowrap">' + r.min + " … " + r.max + "</td>" +
        '<td class="muted">' + esc(r.src) + "</td>" +
        '<td class="nowrap"><button type="button" class="btn btn-primary" data-set="' + esc(r.key) + '">Đặt giá trị</button> ' +
        '<button type="button" class="btn" data-reset="' + esc(r.key) + '">Đặt lại mặc định</button></td></tr>'
      ).join("") + "</tbody></table></div>";
    box.querySelectorAll("[data-set]").forEach((b) => b.addEventListener("click", () => setTunable(b.dataset.set)));
    box.querySelectorAll("[data-reset]").forEach((b) => b.addEventListener("click", () => resetTunable(b.dataset.reset)));
  }

  function tnReason() {
    const v = document.getElementById("tnReason").value.trim();
    if (v.length < 3) { toast("Bắt buộc nhập lý do (ít nhất 3 ký tự)", true); return null; }
    return v;
  }

  async function setTunable(key) {
    const reason = tnReason();
    if (!reason) return;
    const el = document.querySelector('.tnVal[data-key="' + key + '"]');
    try {
      const r = await api("/api/tunables", { method: "POST", body: { key, value: Number(el.value), reason } });
      toast("Đã đặt " + key + " = " + r.value);
      await loadTunables();
    } catch (e) { toast(e.message, true); }
  }

  async function resetTunable(key) {
    const reason = tnReason();
    if (!reason) return;
    try {
      const r = await api("/api/tunables/reset", { method: "POST", body: { key, reason } });
      toast("Đã đặt lại " + key + " = " + r.value + " (mặc định)");
      await loadTunables();
    } catch (e) { toast(e.message, true); }
  }

  window.T31 = { renderBulk, afterList, picked, pageTunables };
  initPickers();
  if (window.T7B_PAGES) window.T7B_PAGES.tunables = pageTunables;
})();
