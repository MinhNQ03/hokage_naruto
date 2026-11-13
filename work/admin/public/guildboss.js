// T183a — trang "Boss Guild": sửa BẢNG QUÀ (quà hạ boss theo bậc + quà tuần theo hạng bang).
// Dữ liệu: admin/api/guildboss.js + server/gb_rewards.js (server_state 'guildBossRewards'). Lưu xong game áp dụng ngay.
// Mỗi danh sách quà viết dạng `loại:id:số`, cách nhau dấu phẩy (vd `3:0:50000, 4:0:100, 1:10120:5`);
// loại = 1 vật phẩm, 2 bí kíp, 3 vàng, 4 kim cương, 5 thể lực, 10 exp đội, 12 nhẫn cụ (vàng/KC/thể lực/exp để id = 0).
// Số học (máu, lượt, phá giáp, hiệu triệu, quà mỗi trận) ở trang "Thông số server" (guild_boss.*).
"use strict";

const GBA = { data: null, run: null, defaults: null, custom: false, types: [], cat: {}, lists: [], label: {}, meta: null };
const gbaClone = (x) => JSON.parse(JSON.stringify(x));
const gbaCan = () => !!(state.admin && state.admin.role !== "viewer");
const gbaTypeDef = (t) => GBA.types.filter((x) => x.type === Number(t))[0] || { type: t, label: "Loại " + t, table: null };

function gbaName(c) {
  const d = gbaTypeDef(c.type);
  if (!d.table) return d.label;
  const hit = (GBA.cat[c.type] || []).filter((r) => r[0] === Number(c.item_id))[0];
  return hit ? hit[1] : "#" + c.item_id;
}
const gbaToText = (cells) => (cells || []).map((c) => c.type + ":" + c.item_id + ":" + c.amount).join(", ");
function gbaParse(text) {
  const out = [];
  for (const part of String(text || "").split(",")) {
    const t = part.trim();
    if (!t) continue;
    const m = t.match(/^(\d+)\s*:\s*(\d+)\s*:\s*(\d+)$/);
    if (!m) throw new Error("Sai cú pháp «" + t + "» — dùng loại:id:số");
    out.push({ type: Number(m[1]), item_id: Number(m[2]), amount: Number(m[3]) });
  }
  return out;
}
const gbaPreview = (cells) => (cells || []).map((c) => gbaName(c) + " ×" + fmt(c.amount)).join(" · ") || "(không quà)";

async function pageGuildBoss(meta) {
  GBA.meta = meta;
  $("#content").innerHTML = head(meta) + '<div class="card" id="gba-root">Đang tải…</div>';
  try {
    const d = await api("/api/guildboss");
    GBA.run = d.data; GBA.data = gbaClone(d.data); GBA.defaults = d.defaults; GBA.custom = d.custom;
    GBA.types = d.types; GBA.cat = d.catalog; GBA.lists = d.lists; GBA.label = d.list_label;
    gbaRender();
  } catch (e) { $("#gba-root").innerHTML = '<p class="muted">Lỗi đọc bảng quà: ' + esc(e.message) + "</p>"; }
}

function gbaInput(attrs, val, w) {
  return '<input type="text" ' + attrs + ' value="' + esc(val) + '" style="width:' + (w || "100%") + '"' + (gbaCan() ? "" : " disabled") + ">";
}

function gbaRender() {
  const can = gbaCan();
  let h = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px"><b>' +
    (GBA.custom ? "Đang dùng bảng đã sửa" : "Đang dùng bảng mặc định") + "</b><span style=\"flex:1\"></span>";
  if (can) {
    h += '<input type="text" id="gba-reason" placeholder="Lý do (≥ 3 ký tự)" style="width:240px" autocomplete="off">' +
      '<button class="btn btn-sm" id="gba-undo">Hoàn tác</button>' +
      '<button class="btn btn-sm" id="gba-reset">Khôi phục mặc định</button>' +
      '<button class="btn btn-primary" id="gba-save">Lưu bảng quà</button>';
  } else h += '<span class="muted">Tài khoản chỉ xem.</span>';
  h += "</div><p class=\"muted\" style=\"font-size:12px\">Mỗi ô quà: <code>loại:id:số</code>, cách nhau dấu phẩy. Loại 1 = vật phẩm, 2 = bí kíp, 3 = vàng, 4 = KC, 5 = thể lực, 10 = exp đội, 12 = nhẫn cụ. Dòng nhỏ dưới ô là tên vật phẩm để kiểm tra.</p>";
  h += '<h3 style="margin:14px 0 6px">Quà hạ boss theo bậc (bậc ≥ 9 dùng dòng bậc 9)</h3><div style="overflow:auto"><table class="table" style="min-width:1100px"><thead><tr><th>Bậc</th>' +
    GBA.lists.map((k) => "<th>" + esc(GBA.label[k]) + "</th>").join("") + "<th>Exp bang</th><th>Quỹ bang</th></tr></thead><tbody>";
  GBA.data.tiers.forEach((row, i) => {
    h += "<tr><td><b>" + (i + 1) + "</b></td>" + GBA.lists.map((k) =>
      '<td style="vertical-align:top">' + gbaInput('data-t="' + i + '" data-k="' + k + '"', gbaToText(row[k]), "190px") +
      '<div class="muted" style="font-size:11px" data-pv="' + i + ":" + k + '">' + esc(gbaPreview(row[k])) + "</div></td>").join("") +
      "<td>" + gbaInput('data-t="' + i + '" data-k="guild_exp"', row.guild_exp, "90px") + "</td>" +
      "<td>" + gbaInput('data-t="' + i + '" data-k="guild_fund"', row.guild_fund, "100px") + "</td></tr>";
  });
  h += "</tbody></table></div>";
  h += '<h3 style="margin:16px 0 6px">Quà tuần theo hạng bang (thư gửi thành viên có ≥ 1 trận trong tuần)</h3><div style="overflow:auto"><table class="table" style="min-width:640px"><thead><tr><th>Từ hạng</th><th>Đến hạng</th><th>Quà</th>' + (can ? "<th></th>" : "") + "</tr></thead><tbody>";
  GBA.data.weekly.forEach((r, i) => {
    h += "<tr><td>" + gbaInput('data-w="' + i + '" data-k="from"', r.from, "70px") + "</td><td>" + gbaInput('data-w="' + i + '" data-k="to"', r.to, "70px") + "</td>" +
      '<td style="vertical-align:top">' + gbaInput('data-w="' + i + '" data-k="items"', gbaToText(r.items), "420px") +
      '<div class="muted" style="font-size:11px" data-pv="w' + i + '">' + esc(gbaPreview(r.items)) + "</div></td>" +
      (can ? '<td><button class="btn btn-sm" data-wdel="' + i + '">Xoá</button></td>' : "") + "</tr>";
  });
  h += "</tbody></table></div>" + (can ? '<button class="btn btn-sm" id="gba-wadd" style="margin-top:8px">Thêm mốc hạng</button>' : "");
  $("#gba-root").innerHTML = h;
  gbaWire();
}

function gbaWire() {
  if (!gbaCan()) return;
  document.querySelectorAll("#gba-root input[data-k]").forEach((el) => el.addEventListener("input", () => gbaRead(el)));
  document.querySelectorAll("[data-wdel]").forEach((b) => b.addEventListener("click", () => { gbaReadAll(); GBA.data.weekly.splice(Number(b.dataset.wdel), 1); gbaRender(); }));
  $("#gba-wadd").addEventListener("click", () => {
    gbaReadAll();
    const last = GBA.data.weekly[GBA.data.weekly.length - 1];
    const from = last ? last.to + 1 : 1;
    GBA.data.weekly.push({ from, to: from, items: [] });
    gbaRender();
  });
  $("#gba-undo").addEventListener("click", () => { GBA.data = gbaClone(GBA.run); gbaRender(); });
  $("#gba-save").addEventListener("click", gbaSave);
  $("#gba-reset").addEventListener("click", async () => {
    const reason = $("#gba-reason").value.trim();
    if (reason.length < 3) return toast("Nhập lý do (≥ 3 ký tự) trước", true);
    if (!window.confirm("Khôi phục bảng quà Boss Guild về mặc định?")) return;
    try {
      const d = await api("/api/guildboss/reset", { method: "POST", body: { reason } });
      GBA.run = d.data; GBA.data = gbaClone(d.data); GBA.custom = false;
      toast("Đã khôi phục bảng quà mặc định");
      gbaRender();
    } catch (e) { toast(e.message, true); }
  });
}

// Đọc một ô nhập vào GBA.data (ô quà sai cú pháp: báo lỗi nhẹ, giữ giá trị cũ).
function gbaRead(el) {
  const k = el.dataset.k;
  try {
    let target, pv;
    if (el.dataset.t !== undefined) { target = GBA.data.tiers[Number(el.dataset.t)]; pv = el.dataset.t + ":" + k; }
    else { target = GBA.data.weekly[Number(el.dataset.w)]; pv = "w" + el.dataset.w; }
    if (k === "items" || GBA.lists.indexOf(k) >= 0) target[k] = gbaParse(el.value);
    else target[k] = Number(el.value);
    el.style.outline = "";
    const box = document.querySelector('[data-pv="' + pv + '"]');
    if (box && target[k] && Array.isArray(target[k])) box.textContent = gbaPreview(target[k]);
  } catch (e) { el.style.outline = "2px solid #e2574c"; el.title = e.message; }
}
function gbaReadAll() { document.querySelectorAll("#gba-root input[data-k]").forEach(gbaRead); }

async function gbaSave() {
  gbaReadAll();
  const bad = document.querySelector('#gba-root input[style*="outline"]');
  if (bad) return toast("Có ô quà sai cú pháp (viền đỏ): " + bad.title, true);
  const reason = $("#gba-reason").value.trim();
  if (reason.length < 3) return toast("Nhập lý do (≥ 3 ký tự)", true);
  try {
    const d = await api("/api/guildboss", { method: "POST", body: { tiers: GBA.data.tiers, weekly: GBA.data.weekly, reason } });
    GBA.run = d.data; GBA.data = gbaClone(d.data); GBA.custom = true;
    toast("Đã lưu bảng quà Boss Guild — game áp dụng ngay, đã ghi nhật ký");
    gbaRender();
  } catch (e) { toast(e.message, true); }
}

window.T7B_PAGES = window.T7B_PAGES || {};
window.T7B_PAGES.guildboss = pageGuildBoss;
