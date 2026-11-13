// T178 — trang "Bảng quà Battle Pass": lưới 30 cấp × (Thường | Cao cấp), sửa từng ô hoặc hàng loạt.
// Dữ liệu ở server (admin/api/bprewards.js + server/bp_rewards.js, bảng server_state 'bpRewards').
// Client game vẽ ô quà từ gói BattlePassInfo ⇒ lưu xong là người chơi thấy ngay, không cập nhật nóng.
// Mọi lần lưu/khôi phục: lý do ≥ 3 ký tự + nhật ký admin; viewer chỉ xem.
"use strict";

const BPA = { run: [], work: [], defs: [], custom: false, types: [], cat: {}, max: 1e9, sel: new Set(), last: null, meta: null };
const BPA_TRACKS = ["free", "premium"];
const BPA_TRACK_LABEL = { free: "Thường", premium: "Cao cấp" };
const BPA_CHIP = { 1: ["VP", "#4a90d9"], 2: ["BK", "#9b59b6"], 12: ["NC", "#16a085"], 3: ["V", "#e0a526"], 4: ["KC", "#2bb5e8"], 5: ["TL", "#e2574c"], 10: ["XP", "#35c48b"] };

const bpaKey = (lv, tr) => lv + ":" + tr;
const bpaClone = (x) => JSON.parse(JSON.stringify(x));
const bpaCan = () => !!(state.admin && state.admin.role !== "viewer");
const bpaFold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").toLowerCase();
const bpaTypeDef = (t) => BPA.types.filter((x) => x.type === Number(t))[0] || { type: t, label: "Loại " + t, table: null };

function bpaName(c) {
  const d = bpaTypeDef(c.type);
  if (!d.table) return d.label;
  const hit = (BPA.cat[c.type] || []).filter((r) => r[0] === Number(c.item_id))[0];
  return hit ? hit[1] : "#" + c.item_id;
}
const bpaSame = (a, b) => a && b && a.type === b.type && a.item_id === b.item_id && a.amount === b.amount;
const bpaText = (c) => bpaName(c) + " ×" + fmt(c.amount);

async function pageBpRewards(meta) {
  BPA.meta = meta;
  bpaStyle();
  $("#content").innerHTML = head(meta) + '<div class="card" id="bpa-root">Đang tải…</div>';
  try {
    const d = await api("/api/bprewards");
    BPA.run = d.tiers; BPA.work = bpaClone(d.tiers); BPA.defs = d.defaults; BPA.custom = d.custom;
    BPA.types = d.types; BPA.cat = d.catalog; BPA.max = d.amount_max; BPA.sel = new Set(); BPA.last = null;
    bpaRender();
  } catch (e) { $("#bpa-root").innerHTML = '<p class="muted">Lỗi đọc bảng quà: ' + esc(e.message) + "</p>"; }
}

function bpaStyle() {
  if (document.getElementById("bpa-css")) return;
  const s = document.createElement("style");
  s.id = "bpa-css";
  s.textContent =
    ".bpa-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}" +
    ".bpa-top .sp{flex:1}" +
    ".bpa-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 10px;margin-bottom:10px;background:var(--card-2);border:1px solid var(--border);border-radius:var(--radius)}" +
    ".bpa-bar select,.bpa-grid select{min-width:0;padding:5px 8px;font-size:12px}.bpa-bar input[type=number]{width:70px;padding:5px 8px}.bpa-bar .lbl{font-size:11px;color:var(--muted)}.bpa-bar .sep{width:1px;height:20px;background:var(--border);margin:0 4px}" +
    ".bpa-wrap{overflow:auto;max-height:68vh;border:1px solid var(--border);border-radius:var(--radius)}" +
    ".bpa-grid{min-width:640px;border-collapse:separate;border-spacing:0}" +
    ".bpa-grid th{position:sticky;top:0;background:var(--card);z-index:3}" +
    ".bpa-grid td.lv{position:sticky;left:0;background:var(--card);z-index:2;width:74px;white-space:nowrap;font-weight:700}" +
    ".bpa-grid td{padding:4px 6px;vertical-align:middle}" +
    ".bpa-cell{display:flex;align-items:center;gap:8px;padding:5px 8px;border:1px solid var(--border);border-radius:6px;background:var(--card-2);cursor:pointer;min-width:230px;position:relative}" +
    ".bpa-cell:hover{border-color:#3d5873}.bpa-cell.sel{outline:2px solid var(--blue);background:#1a2e44}.bpa-cell.chg{border-left:4px solid var(--accent)}" +
    ".bpa-chip{flex:0 0 32px;height:32px;border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#fff}" +
    ".bpa-cell .nm{font-size:12px;line-height:1.25;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bpa-cell .am{font-size:11px;color:var(--muted)}" +
    ".bpa-cell input[type=checkbox]{flex:0 0 auto}" +
    ".bpa-tot{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-top:12px}" +
    ".bpa-tot .box{background:var(--card-2);border:1px solid var(--border);border-radius:var(--radius);padding:10px 12px;font-size:12px}" +
    ".bpa-tot h4{margin:0 0 6px;font-size:12.5px}.bpa-tot .ln{display:flex;justify-content:space-between;gap:10px;padding:1px 0}.bpa-tot .dl{color:var(--accent);font-size:11px}" +
    ".bpa-mask{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:100;display:flex;align-items:center;justify-content:center;padding:12px}" +
    ".bpa-modal{background:var(--card);border:1px solid var(--border);border-radius:10px;width:min(560px,100%);max-height:90vh;overflow:auto;padding:16px}" +
    ".bpa-modal h3{margin:0 0 10px}.bpa-pills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}" +
    ".bpa-list{max-height:210px;overflow:auto;border:1px solid var(--border);border-radius:6px;margin:8px 0}" +
    ".bpa-list div{padding:6px 10px;cursor:pointer;font-size:12px;border-bottom:1px solid var(--line)}.bpa-list div:hover,.bpa-list div.on{background:var(--accent-soft)}" +
    ".bpa-diff{max-height:260px;overflow:auto;font-size:12px;margin:8px 0}.bpa-diff div{padding:3px 0;border-bottom:1px solid var(--line)}.bpa-diff s{color:#ff9a92}.bpa-diff b{color:#6fe3b0}" +
    ".bpa-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}";
  document.head.appendChild(s);
}

function bpaChanged(lv, tr) { return !bpaSame(BPA.work[lv - 1][tr], BPA.run[lv - 1][tr]); }
function bpaChangedList() {
  const out = [];
  for (let lv = 1; lv <= BPA.work.length; lv += 1) for (const tr of BPA_TRACKS) if (bpaChanged(lv, tr)) out.push([lv, tr]);
  return out;
}

function bpaCellHtml(lv, tr) {
  const c = BPA.work[lv - 1][tr];
  const chip = BPA_CHIP[c.type] || ["?", "#666"];
  const k = bpaKey(lv, tr), can = bpaCan();
  return '<div class="bpa-cell' + (BPA.sel.has(k) ? " sel" : "") + (bpaChanged(lv, tr) ? " chg" : "") + '" data-lv="' + lv + '" data-tr="' + tr + '" title="' + esc(bpaText(c)) + '">' +
    (can ? '<input type="checkbox" data-bpa-sel' + (BPA.sel.has(k) ? " checked" : "") + ">" : "") +
    '<span class="bpa-chip" style="background:' + chip[1] + '">' + chip[0] + "</span>" +
    '<span class="nm">' + esc(bpaName(c)) + '<br><span class="am">×' + fmt(c.amount) + (c.item_id ? " · #" + c.item_id : "") + "</span></span></div>";
}

function bpaTotals(tiers) {
  const t = {};
  for (const tr of BPA_TRACKS) {
    const m = {};
    tiers.forEach((row) => { const c = row[tr]; const key = c.type + ":" + c.item_id; m[key] = m[key] || { c, n: 0 }; m[key].n += c.amount; });
    t[tr] = m;
  }
  return t;
}
function bpaTotalsHtml() {
  const w = bpaTotals(BPA.work), r = bpaTotals(BPA.run);
  return '<div class="bpa-tot">' + BPA_TRACKS.map((tr) => {
    const keys = Object.keys(w[tr]).sort((a, b) => Number(a.split(":")[0]) - Number(b.split(":")[0]) || a.localeCompare(b));
    const lines = keys.map((k) => {
      const e = w[tr][k], was = (r[tr][k] || { n: 0 }).n, d = e.n - was;
      return '<div class="ln"><span>' + esc(bpaName(e.c)) + "</span><span><b>" + fmt(e.n) + "</b>" + (d ? ' <span class="dl">(' + (d > 0 ? "+" : "") + fmt(d) + ")</span>" : "") + "</span></div>";
    });
    Object.keys(r[tr]).filter((k) => !w[tr][k]).forEach((k) => lines.push('<div class="ln"><span>' + esc(bpaName(r[tr][k].c)) + '</span><span class="dl">bỏ (−' + fmt(r[tr][k].n) + ")</span></div>"));
    return '<div class="box"><h4>Tổng quà cả mùa — ' + BPA_TRACK_LABEL[tr] + "</h4>" + lines.join("") + "</div>";
  }).join("") + "</div>";
}

function bpaRender() {
  const can = bpaCan(), nch = bpaChangedList().length, nsel = BPA.sel.size;
  let h = '<div class="bpa-top"><b>' + (BPA.custom ? "Đang dùng bảng đã sửa" : "Đang dùng bảng mặc định") + "</b>" +
    (nch ? ' <span class="badge admin">' + nch + " ô chưa lưu</span>" : "") + '<span class="sp"></span>';
  if (can) {
    h += '<button class="btn btn-sm" id="bpa-undo"' + (nch ? "" : " disabled") + ">Hoàn tác thay đổi</button>" +
      '<button class="btn btn-sm" id="bpa-reset">Khôi phục mặc định</button>' +
      '<button class="btn btn-primary" id="bpa-save"' + (nch ? "" : " disabled") + ">Xem khác biệt &amp; lưu</button>";
  } else h += '<span class="muted">Tài khoản chỉ xem.</span>';
  h += "</div>";
  if (can) {
    h += '<div class="bpa-bar"><span class="lbl">Chọn mẫu:</span>' +
      [["odd", "Cấp lẻ"], ["even", "Cấp chẵn"], ["m5", "Bội 5"], ["m10", "Bội 10"], ["all", "Tất cả"]].map((p) =>
        '<select data-searchable="1" data-bpa-pat="' + p[0] + '"><option value="">' + p[1] + "…</option><option value=\"free\">Thường</option><option value=\"premium\">Cao cấp</option><option value=\"both\">Cả hai</option></select>").join("") +
      '<span class="sep"></span><span class="lbl">Đã chọn <b>' + nsel + '</b> ô</span>' +
      '<button class="btn btn-sm" id="bpa-setgift"' + (nsel ? "" : " disabled") + ">Đặt cùng quà…</button>" +
      '<span class="lbl">Nhân ×</span><input type="number" id="bpa-mul" value="2" min="0.01" step="any">' +
      '<button class="btn btn-sm" id="bpa-domul"' + (nsel ? "" : " disabled") + ">Áp</button>" +
      '<button class="btn btn-sm" id="bpa-clr"' + (nsel ? "" : " disabled") + ">Bỏ chọn</button></div>";
  }
  h += '<div class="bpa-wrap"><table class="bpa-grid"><thead><tr><th>Cấp</th><th>Thường</th><th>Cao cấp</th>' + (can ? "<th>Chép hàng</th>" : "") + "</tr></thead><tbody>";
  for (let lv = 1; lv <= BPA.work.length; lv += 1) {
    h += '<tr><td class="lv">' + lv + "</td>" + BPA_TRACKS.map((tr) => "<td>" + bpaCellHtml(lv, tr) + "</td>").join("") +
      (can ? '<td><select data-searchable="1" data-bpa-copy="' + lv + '"><option value="">từ cấp…</option>' + BPA.work.map((_, i) => (i + 1 === lv ? "" : '<option value="' + (i + 1) + '">' + (i + 1) + "</option>")).join("") + "</select></td>" : "") + "</tr>";
  }
  h += "</tbody></table></div>" + bpaTotalsHtml();
  $("#bpa-root").innerHTML = h;
  bpaWire();
}

function bpaWire() {
  if (!bpaCan()) return;
  document.querySelectorAll(".bpa-cell").forEach((el) => {
    const lv = Number(el.dataset.lv), tr = el.dataset.tr;
    el.addEventListener("click", (e) => { if (e.target.matches("input")) return; bpaEdit([[lv, tr]]); });
    el.querySelector("input").addEventListener("click", (e) => {
      e.stopPropagation();
      const keys = [];
      if (e.shiftKey && BPA.last && BPA.last.tr === tr) {
        const a = Math.min(BPA.last.lv, lv), b = Math.max(BPA.last.lv, lv);
        for (let i = a; i <= b; i += 1) keys.push(bpaKey(i, tr));
        keys.forEach((k) => (e.target.checked ? BPA.sel.add(k) : BPA.sel.delete(k)));
      } else if (e.target.checked) BPA.sel.add(bpaKey(lv, tr)); else BPA.sel.delete(bpaKey(lv, tr));
      BPA.last = { lv, tr };
      bpaRender();
    });
  });
  document.querySelectorAll("[data-bpa-pat]").forEach((s) => s.addEventListener("change", () => {
    if (!s.value) return;
    const p = s.dataset.bpaPat, trs = s.value === "both" ? BPA_TRACKS : [s.value];
    const ok = (lv) => p === "odd" ? lv % 2 === 1 : p === "even" ? lv % 2 === 0 : p === "m5" ? lv % 5 === 0 : p === "m10" ? lv % 10 === 0 : true;
    for (let lv = 1; lv <= BPA.work.length; lv += 1) if (ok(lv)) trs.forEach((tr) => BPA.sel.add(bpaKey(lv, tr)));
    bpaRender();
  }));
  document.querySelectorAll("[data-bpa-copy]").forEach((s) => s.addEventListener("change", () => {
    if (!s.value) return;
    BPA.work[Number(s.dataset.bpaCopy) - 1] = bpaClone(BPA.work[Number(s.value) - 1]);
    bpaRender();
  }));
  $("#bpa-clr").addEventListener("click", () => { BPA.sel.clear(); bpaRender(); });
  $("#bpa-setgift").addEventListener("click", () => bpaEdit(bpaSelList()));
  $("#bpa-domul").addEventListener("click", () => {
    const k = Number($("#bpa-mul").value);
    if (!(k > 0)) return toast("Hệ số phải > 0", true);
    bpaSelList().forEach(([lv, tr]) => { const c = BPA.work[lv - 1][tr]; c.amount = Math.min(BPA.max, Math.max(1, Math.round(c.amount * k))); });
    bpaRender();
  });
  $("#bpa-undo").addEventListener("click", () => { BPA.work = bpaClone(BPA.run); bpaRender(); });
  $("#bpa-save").addEventListener("click", bpaDiffModal);
  $("#bpa-reset").addEventListener("click", bpaResetModal);
}
function bpaSelList() { return Array.from(BPA.sel).map((k) => { const p = k.split(":"); return [Number(p[0]), p[1]]; }); }

function bpaModal(html) {
  const m = document.createElement("div");
  m.className = "bpa-mask";
  m.innerHTML = '<div class="bpa-modal">' + html + "</div>";
  m.addEventListener("mousedown", (e) => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  return m;
}

// Ô chọn quà: loại + tìm theo tên/id (không dấu) + số lượng. cells = [[lv, track], …]
function bpaEdit(cells) {
  if (!cells.length) return;
  const first = BPA.work[cells[0][0] - 1][cells[0][1]];
  let type = first.type, itemId = first.item_id;
  const title = cells.length === 1 ? "Cấp " + cells[0][0] + " — " + BPA_TRACK_LABEL[cells[0][1]] : "Đặt quà cho " + cells.length + " ô";
  const m = bpaModal("<h3>" + esc(title) + '</h3><div class="bpa-pills" id="bpa-pills"></div>' +
    '<div id="bpa-pick"></div><div class="field" style="margin-top:8px"><label>Số lượng (1…' + fmt(BPA.max) + ')</label><input type="number" id="bpa-amt" min="1" step="1" value="' + first.amount + '"></div>' +
    '<p class="form-error" id="bpa-err"></p><div class="bpa-actions"><button class="btn" id="bpa-x">Huỷ</button><button class="btn btn-primary" id="bpa-ok">Áp dụng</button></div>');
  const draw = () => {
    m.querySelector("#bpa-pills").innerHTML = BPA.types.map((t) => '<button class="btn btn-sm' + (t.type === type ? " btn-primary" : "") + '" data-t="' + t.type + '">' + esc(t.label) + "</button>").join("");
    const def = bpaTypeDef(type);
    const pick = m.querySelector("#bpa-pick");
    if (!def.table) { pick.innerHTML = '<p class="muted">' + esc(def.label) + " — không cần chọn vật phẩm.</p>"; return; }
    pick.innerHTML = '<input type="text" id="bpa-q" placeholder="Tìm theo tên hoặc id… (không cần dấu)" style="width:100%" autocomplete="off"><div class="bpa-list" id="bpa-res"></div>' +
      '<div class="muted" id="bpa-cur"></div>';
    const upd = () => {
      const hit = (BPA.cat[type] || []).filter((r) => r[0] === itemId)[0];
      m.querySelector("#bpa-cur").textContent = hit ? "Đã chọn: #" + hit[0] + " · " + hit[1] : "Chưa chọn vật phẩm";
    };
    const list = () => {
      const q = bpaFold(m.querySelector("#bpa-q").value.trim());
      const rows = (BPA.cat[type] || []).filter((r) => !q || String(r[0]).indexOf(q) >= 0 || bpaFold(r[1]).indexOf(q) >= 0).slice(0, 60);
      m.querySelector("#bpa-res").innerHTML = rows.map((r) => '<div data-id="' + r[0] + '" class="' + (r[0] === itemId ? "on" : "") + '">#' + r[0] + " · " + esc(r[1]) + "</div>").join("") || '<div class="muted">Không có kết quả</div>';
    };
    m.querySelector("#bpa-q").addEventListener("input", list);
    m.querySelector("#bpa-res").addEventListener("click", (e) => { const d = e.target.closest("[data-id]"); if (!d) return; itemId = Number(d.dataset.id); list(); upd(); });
    list(); upd();
  };
  m.querySelector("#bpa-pills").addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (!b) return; type = Number(b.dataset.t); if (bpaTypeDef(type).table === null) itemId = 0; draw(); });
  m.querySelector("#bpa-x").addEventListener("click", () => m.remove());
  m.querySelector("#bpa-ok").addEventListener("click", () => {
    const amount = Number(m.querySelector("#bpa-amt").value), def = bpaTypeDef(type);
    const err = (t) => { m.querySelector("#bpa-err").textContent = t; };
    if (!Number.isInteger(amount) || amount < 1 || amount > BPA.max) return err("Số lượng phải là số nguyên 1…" + fmt(BPA.max));
    if (def.table && !(BPA.cat[type] || []).some((r) => r[0] === itemId)) return err("Hãy chọn một vật phẩm trong danh sách");
    cells.forEach(([lv, tr]) => { BPA.work[lv - 1][tr] = { type, item_id: def.table ? itemId : 0, amount }; });
    m.remove();
    bpaRender();
  });
  draw();
}

function bpaReasonModal(title, bodyHtml, okLabel, onOk, danger) {
  const m = bpaModal("<h3>" + esc(title) + "</h3>" + bodyHtml +
    '<div class="field"><label>Lý do (bắt buộc, ≥ 3 ký tự)</label><input type="text" id="bpa-reason" placeholder="vd: tăng quà Battle Pass mùa lễ" autocomplete="off"></div>' +
    '<p class="form-error" id="bpa-err"></p><div class="bpa-actions"><button class="btn" id="bpa-x">Huỷ</button><button class="btn ' + (danger ? "btn-danger" : "btn-primary") + '" id="bpa-ok">' + okLabel + "</button></div>");
  m.querySelector("#bpa-x").addEventListener("click", () => m.remove());
  m.querySelector("#bpa-ok").addEventListener("click", async () => {
    const reason = m.querySelector("#bpa-reason").value.trim();
    if (reason.length < 3) { m.querySelector("#bpa-err").textContent = "Bắt buộc nhập lý do (≥ 3 ký tự)"; return; }
    try { await onOk(reason); m.remove(); } catch (e) { m.querySelector("#bpa-err").textContent = e.message; toast(e.message, true); }
  });
}

function bpaDiffModal() {
  const ch = bpaChangedList();
  if (!ch.length) return toast("Chưa có thay đổi nào");
  const lines = ch.map(([lv, tr]) => "<div>Cấp " + lv + " " + BPA_TRACK_LABEL[tr] + ": <s>" + esc(bpaText(BPA.run[lv - 1][tr])) + "</s> → <b>" + esc(bpaText(BPA.work[lv - 1][tr])) + "</b></div>").join("");
  bpaReasonModal("Xem khác biệt — " + ch.length + " ô", '<div class="bpa-diff">' + lines + '</div><p class="muted">Ô người chơi đã nhận giữ nguyên; ô chưa nhận sẽ nhận quà mới.</p>', "Lưu bảng quà", async (reason) => {
    const d = await api("/api/bprewards", { method: "POST", body: { tiers: BPA.work, reason } });
    BPA.run = d.tiers; BPA.work = bpaClone(d.tiers); BPA.custom = true;
    toast("Đã lưu bảng quà Battle Pass — game áp dụng ngay, đã ghi nhật ký");
    bpaRender();
  });
}

function bpaResetModal() {
  bpaReasonModal("Khôi phục bảng mặc định", '<p class="muted">Bỏ mọi chỉnh sửa, quay về bảng quà gốc của game (kể cả thay đổi chưa lưu).</p>', "Khôi phục", async (reason) => {
    const d = await api("/api/bprewards/reset", { method: "POST", body: { reason } });
    BPA.run = d.tiers; BPA.work = bpaClone(d.tiers); BPA.custom = false; BPA.sel.clear();
    toast("Đã khôi phục bảng quà mặc định");
    bpaRender();
  }, true);
}

window.T7B_PAGES = window.T7B_PAGES || {};
window.T7B_PAGES.bprewards = pageBpRewards;
