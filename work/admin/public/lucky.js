// J445 — trang "Vòng quay": 3 vòng (Vàng / KC / Vật phẩm) × 12 ô quà + trọng số (tỉ lệ) + giá một lượt,
// giá x10, quy tắc. Dữ liệu = CÙNG file game đọc (server/data/lucky_wheels.json qua admin/api/lucky.js);
// lưu là game áp dụng ngay (không restart, không cập nhật nóng). Ô chọn quà dùng lại bộ của Chu kỳ
// (rewardRowHtml/paintRewardRow trong t7b.js, chế độ KHÔNG ô tìm để luôn giữ món đang lưu).
"use strict";

const LK = { data: null, meta: null, rowIds: {} };

function lkStyle() {
  if (document.getElementById("lk-css")) return;
  const st = document.createElement("style");
  st.id = "lk-css";
  st.textContent = ".lk-ring{margin-bottom:16px}.lk-grid{width:100%;border-collapse:collapse}.lk-grid th,.lk-grid td{padding:4px 6px;border-bottom:1px solid var(--line,#2a3140);text-align:left;vertical-align:middle}" +
    ".lk-grid .rw-del{display:none}.lk-grid .reward-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.lk-w{width:90px}.lk-pct{min-width:60px;font-variant-numeric:tabular-nums}" +
    ".lk-name{width:160px}.lk-head{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-bottom:8px}.lk-sum{font-weight:600}.lk-err{color:#f08a8a;white-space:pre-wrap}";
  document.head.appendChild(st);
}

async function pageLucky(meta) {
  LK.meta = meta;
  lkStyle();
  $("#content").innerHTML = head(meta) + '<div class="card" id="lk-root">Đang tải…</div>';
  try {
    const d = await api("/api/lucky");
    LK.data = d.data; LK.info = d;
    lkRender();
  } catch (e) { $("#lk-root").innerHTML = '<p class="muted">Lỗi đọc vòng quay: ' + esc(e.message) + "</p>"; }
}

function lkRender() {
  const d = LK.data, info = LK.info, dis = canWrite() ? "" : " disabled";
  LK.rowIds = {};
  const ringHtml = (r) => {
    const tab = r.tab;
    const costItem = tab === 3
      ? '<div class="field"><label>Vật phẩm dùng để quay (id)</label><input class="lk-cost-item" data-tab="' + tab + '" type="number" min="1" step="1" value="' + (Number(r.cost.item_id) || 0) + '"' + dis + "></div>" +
        '<div class="field"><label>Tên hiện khi thiếu</label><input class="lk-cost-iname" data-tab="' + tab + '" maxlength="60" value="' + esc(r.cost.item_name || "") + '"' + dis + "></div>"
      : "";
    const rows = r.cells.map((c, i) => {
      rewardRowSeq += 1;
      const rid = "lkrw" + rewardRowSeq;
      (LK.rowIds[tab] = LK.rowIds[tab] || []).push({ rid, cell: c });
      return '<tr data-tab="' + tab + '" data-i="' + i + '"><td>' + (i + 1) + "</td>" +
        "<td>" + rewardRowHtml({ type: c.item_type, item_id: c.item_id, amount: c.amount }, rid) + "</td>" +
        '<td><input class="lk-w" type="number" min="0" step="any" value="' + c.weight + '"' + dis + ' aria-label="Trọng số"></td>' +
        '<td class="lk-pct"></td>' +
        '<td><input class="lk-name" maxlength="60" value="' + esc(c.name) + '" placeholder="(tự lấy tên món)"' + dis + "></td></tr>";
    }).join("");
    return '<div class="card lk-ring" data-tab="' + tab + '">' +
      '<div class="lk-head"><div class="field"><label>Tab ' + tab + " — " + esc(info.tab_label[tab] || "") + '</label><input class="lk-rname" data-tab="' + tab + '" maxlength="60" value="' + esc(r.name) + '"' + dis + "></div>" +
      '<div class="field"><label>Giá 1 lượt (' + esc(info.tab_kind[tab]) + ')</label><input class="lk-cost" data-tab="' + tab + '" type="number" min="1" step="1" value="' + (Number(r.cost.amount) || 0) + '"' + dis + "></div>" + costItem +
      '<span class="lk-sum" data-tab="' + tab + '"></span></div>' +
      '<table class="lk-grid"><thead><tr><th>Ô</th><th>Quà (loại · món · số lượng)</th><th>Trọng số</th><th>Tỉ lệ</th><th>Tên (tuỳ chọn)</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<p class="muted">Ô 1 ở vị trí 3 giờ, tăng ngược chiều kim đồng hồ (LotteryView.js:521-533). Tỉ lệ = trọng số / tổng trọng số của vòng.</p></div>';
  };
  $("#lk-root").innerHTML =
    (info.errors && info.errors.length ? '<div class="lk-err">File hiện tại có lỗi luật (game đang giữ bản trước):\n' + esc(info.errors.join("\n")) + "</div>" : "") +
    '<div class="lk-head"><div class="field"><label>Giá quay x10 (% của 10 lượt, 90 = giảm 10%)</label><input id="lk-disc" type="number" min="1" max="100" step="1" value="' + d.discount_x10 + '"' + dis + "></div>" +
    '<div class="field grow"><label>Quy tắc (khung phải màn vòng quay; ";" = xuống dòng, không dùng "$")</label><input id="lk-rule" maxlength="600" value="' + esc(d.rule) + '"' + dis + "></div></div>" +
    d.rings.map(ringHtml).join("") +
    '<div class="toolbar"><button type="button" class="btn btn-primary" id="lk-save"' + dis + ">Lưu vòng quay</button>" +
    '<button type="button" class="btn" id="lk-reload">Tải lại</button><span class="muted">File: ' + esc(info.path) + "</span></div>";
  Object.keys(LK.rowIds).forEach((tab) => LK.rowIds[tab].forEach(({ rid, cell }) => {
    const t = $('.rw-type[data-row="' + rid + '"]');
    if (t) t.addEventListener("change", () => paintRewardRow(rid));
    paintRewardRow(rid, Number(cell.item_id) || 0);
    if (!canWrite()) $$('[data-row="' + rid + '"]').forEach((el) => { el.disabled = true; });
  }));
  $$("#lk-root .lk-w").forEach((el) => el.addEventListener("input", lkPercents));
  lkPercents();
  $("#lk-reload").addEventListener("click", () => pageLucky(LK.meta));
  const sv = $("#lk-save");
  if (sv) sv.addEventListener("click", lkSave);
}

function lkPercents() {
  $$("#lk-root .lk-ring").forEach((card) => {
    const ws = $$(".lk-w", card).map((el) => Math.max(0, Number(el.value) || 0));
    const total = ws.reduce((a, b) => a + b, 0);
    $$(".lk-pct", card).forEach((el, i) => { el.textContent = total > 0 ? (ws[i] * 100 / total).toFixed(2) + "%" : "—"; });
    const s = $(".lk-sum", card);
    if (s) s.textContent = "Tổng trọng số: " + (Math.round(total * 1000) / 1000);
  });
}

// Đọc form -> dạng gửi API. Món chưa chọn ⇒ item_id 0 ⇒ server trả lỗi rõ ô nào (không lặng lẽ bỏ ô).
function lkCollect() {
  const d = LK.data;
  return {
    discount_x10: Number($("#lk-disc").value),
    rule: $("#lk-rule").value,
    rings: d.rings.map((r) => {
      const tab = r.tab;
      const cost = { amount: Number($('.lk-cost[data-tab="' + tab + '"]').value) };
      if (tab === 3) { cost.item_id = Number($('.lk-cost-item[data-tab="3"]').value); cost.item_name = $('.lk-cost-iname[data-tab="3"]').value; }
      const cells = (LK.rowIds[tab] || []).map(({ rid }, i) => {
        const tr = $('#lk-root tr[data-tab="' + tab + '"][data-i="' + i + '"]');
        const type = Number($('.rw-type[data-row="' + rid + '"]').value);
        const pick = $('.rw-item[data-row="' + rid + '"]');
        return { item_type: type, item_id: pick ? Number(pick.value) : 0, amount: Number($('.rw-amount[data-row="' + rid + '"]').value),
          weight: Number($(".lk-w", tr).value), name: $(".lk-name", tr).value.trim() };
      });
      return { tab, name: $('.lk-rname[data-tab="' + tab + '"]').value, cost, cells };
    }),
  };
}

async function lkSave() {
  const body = lkCollect();
  const reason = (prompt("Lý do sửa vòng quay (bắt buộc, ≥ 3 ký tự) — ghi vào nhật ký GM:") || "").trim();
  if (!reason) return;
  if (reason.length < 3) return toast("Lý do phải ≥ 3 ký tự", true);
  try {
    const r = await api("/api/lucky", { method: "POST", body: Object.assign(body, { reason }) });
    if (r.unchanged) return toast("Không có thay đổi nào");
    toast("Đã lưu " + r.changes.length + " thay đổi — game áp dụng ngay, đã ghi nhật ký");
    LK.data = r.data;
    lkRender();
  } catch (e) { toast(e.message, true); }
}

window.T7B_PAGES = window.T7B_PAGES || {};
window.T7B_PAGES.lucky = pageLucky;
