// J462 — trang "Đấu Hạng": sửa bảng quà (thăng bậc / cuối mùa / top mùa / Giải Thứ 7 / dự đoán + vàng mỗi loạt)
// và tra nhật ký trận theo ID nhân vật (bảng ranked_log 45 ngày) khi người chơi khiếu nại RP/lượt/quà.
// Dữ liệu + kiểm hợp lệ ở server (admin/api/ranked.js → server/ranked_rewards.js). Lưu = áp ngay (NOTIFY), không restart.
// Dòng quà = [loại, id, số lượng]: 1 vật phẩm/khung động (901–999), 2 ngọc/trang bị/bí kíp, 3 vàng, 4 KC, 99 ví $ (CENT: 10000 = $100).
"use strict";

const RK = { d: null, v: null, tab: "up", logPid: "", logDays: 7 };
const RK_TABS = [["up", "Quà thăng bậc"], ["season", "Quà cuối mùa"], ["top", "Top mùa (liên server)"], ["prize", "Giải Thứ 7"], ["vote", "Dự đoán + vàng"], ["log", "Nhật ký người chơi"], ["board", "BXH"]];

async function pageRanked(meta) {
  $("#content").innerHTML = head(meta) + '<div class="card" id="rk-tabs"></div><div class="card" id="rk-body" style="margin-top:14px">Đang tải…</div>';
  await rkLoad();
}
function rkCan() { return !!(state.admin && state.admin.role !== "viewer"); }
async function rkLoad() {
  try {
    RK.d = await api("/api/ranked");
    RK.v = JSON.parse(JSON.stringify(RK.d.current));
    rkTabs(); rkBody();
  } catch (e) { $("#rk-body").innerHTML = '<p class="muted">Lỗi đọc Đấu Hạng: ' + esc(e.message) + "</p>"; }
}
function rkTabs() {
  $("#rk-tabs").innerHTML = RK_TABS.map((t) => '<button class="btn' + (RK.tab === t[0] ? " btn-primary" : "") + '" data-tab="' + t[0] + '">' + esc(t[1]) + "</button>").join(" ") +
    '<p class="muted" style="margin-top:8px">Mùa hiện tại: <b>' + (RK.d.season || "—") + "</b> · " + RK.d.players + " người trên BXH · " +
    (Object.keys(RK.d.overrides || {}).length ? '<b style="color:#e9a23b">đang GHI ĐÈ: ' + esc(Object.keys(RK.d.overrides).join(", ")) + "</b>" : "đang dùng bảng mặc định") + "</p>";
  document.querySelectorAll("#rk-tabs [data-tab]").forEach((b) => (b.onclick = () => { RK.tab = b.dataset.tab; rkTabs(); rkBody(); }));
}
function rkName(r) {
  const t = Number(r[0]), id = Number(r[1]), n = Number(r[2]);
  if (t === 99) return "Ví $" + (n / 100).toLocaleString("en-US");
  if (t === 3) return "Vàng"; if (t === 4) return "Kim cương";
  return RK.d.names[t + ":" + id] || ("#" + id + " (chưa tra tên — bấm ra ngoài ô id)");
}
// một danh sách quà có thể sửa; path = đường tới mảng trong RK.v (vd ["up", 2] / ["top", 0, "reward"] / ["prize", "champ"])
function rkList(path, title) {
  const list = rkGet(path) || [];
  const opt = (t) => RK.d.types.map((x) => '<option value="' + x.type + '"' + (x.type === t ? " selected" : "") + ">" + esc(x.label) + "</option>").join("");
  const id = "l" + path.join("_");
  return '<div style="margin:8px 0 14px"><b>' + esc(title) + "</b>" +
    '<table class="table" style="margin-top:4px"><tbody>' + list.map((r, i) =>
      "<tr><td><select data-p='" + JSON.stringify(path) + "' data-i='" + i + "' data-k='0'" + (rkCan() ? "" : " disabled") + ">" + opt(Number(r[0])) + "</select></td>" +
      "<td><input style='width:90px' data-p='" + JSON.stringify(path) + "' data-i='" + i + "' data-k='1' value='" + r[1] + "'" + (Number(r[0]) === 1 || Number(r[0]) === 2 ? "" : " disabled") + "></td>" +
      "<td><input style='width:110px' data-p='" + JSON.stringify(path) + "' data-i='" + i + "' data-k='2' value='" + r[2] + "'" + (rkCan() ? "" : " disabled") + "></td>" +
      "<td>" + esc(rkName(r)) + "</td><td>" + (rkCan() ? "<button class='btn' data-del='" + JSON.stringify(path) + "' data-i='" + i + "'>xoá</button>" : "") + "</td></tr>").join("") +
    "</tbody></table>" + (rkCan() ? "<button class='btn' data-add='" + JSON.stringify(path) + "' id='" + id + "'>+ thêm dòng</button>" : "") + "</div>";
}
function rkGet(path) { let x = RK.v; for (const k of path) x = x == null ? x : x[k]; return x; }
function rkSet(path, val) { let x = RK.v; for (let i = 0; i < path.length - 1; i++) x = x[path[i]]; x[path[path.length - 1]] = val; }
function rkBody() {
  const T = RK.d.tiers, el = $("#rk-body");
  let h = "";
  if (RK.tab === "up") { h += '<p class="muted">Nhận MỘT lần mỗi mùa khi chạm bậc (bậc mang sang từ reset mùa coi như đã nhận). Ví $ ở đây cộng thẳng khi bấm nhận.</p>'; T.forEach((n, i) => { if (i) h += rkList(["up", i], n); }); }
  if (RK.tab === "season") { h += '<p class="muted">Thư cuối mùa theo BẬC CAO NHẤT trong mùa (cần ≥ 5 loạt). Quà bậc chưa bấm nhận cũng gửi kèm.</p>'; T.forEach((n, i) => { h += rkList(["season", i], n); }); }
  if (RK.tab === "top") {
    h += '<p class="muted">Theo hạng LIÊN SERVER lúc chốt mùa; cần RP cuối ≥ bậc tối thiểu và ≥ 5 lần thắng người thật. Bot không bao giờ nhận ví $.</p>';
    RK.v.top.forEach((x, i) => { h += '<div>Hạng <b>' + x.rank + "</b> · bậc tối thiểu <select data-mt='" + i + "'" + (rkCan() ? "" : " disabled") + ">" + T.map((n, j) => "<option value='" + j + "'" + (j === x.min_tier ? " selected" : "") + ">" + esc(n) + "</option>").join("") + "</select></div>" + rkList(["top", i, "reward"], "Quà hạng " + x.rank); });
    const usd = RK.v.top.reduce((s, x) => s + x.reward.filter((r) => Number(r[0]) === 99).reduce((q, r) => q + Number(r[2]), 0), 0);
    h += '<p><b>Tổng ví $ mỗi mùa nếu đủ người: $' + (usd / 100).toLocaleString("en-US") + " ≈ " + Math.round(usd / 100 / 4 * 1000).toLocaleString("vi-VN") + "đ</b> (1.000đ = $4)</p>";
  }
  if (RK.tab === "prize") RK.d.places.forEach((p) => { h += rkList(["prize", p], RK.d.place_name[p] || p); });
  if (RK.tab === "vote") {
    h += '<p class="muted">Quà mỗi trận Giải đoán đúng (vé free, tối đa 8/tuần) — không cho ví $.</p>';
    ["Vòng 1/8", "Tứ kết", "Bán kết", "Chung kết"].forEach((n, i) => { h += rkList(["vote", i], n); });
    h += "<p>Vàng mỗi loạt: thắng <input id='rk-wg' style='width:110px' value='" + RK.v.win_gold + "'" + (rkCan() ? "" : " disabled") + "> · thua (đánh hết) <input id='rk-lg' style='width:110px' value='" + RK.v.lose_gold + "'" + (rkCan() ? "" : " disabled") + "></p>";
  }
  if (RK.tab === "log") return rkLog(el);
  if (RK.tab === "board") {
    el.innerHTML = '<table class="table"><thead><tr><th>#</th><th>ID</th><th>S</th><th>Tên</th><th>RP</th><th>T–B</th><th>Chuỗi</th><th></th></tr></thead><tbody>' +
      RK.d.top.map((r, i) => "<tr><td>" + (i + 1) + "</td><td>" + r.pid + "</td><td>" + r.sid + "</td><td>" + esc(r.name || "") + "</td><td>" + r.rp + "</td><td>" + r.w + "–" + r.l + "</td><td>" + (r.streak || 0) +
        "</td><td><button class='btn' data-log='" + r.pid + "'>nhật ký</button></td></tr>").join("") + "</tbody></table>";
    el.querySelectorAll("[data-log]").forEach((b) => (b.onclick = () => { RK.tab = "log"; RK.logPid = b.dataset.log; rkTabs(); rkBody(); }));
    return;
  }
  if (rkCan()) h += '<hr><div class="row">Lý do <input id="rk-reason" style="width:340px" placeholder="vd: tăng quà Kage mùa 2"> <button class="btn btn-primary" id="rk-save">Lưu (áp ngay)</button> <button class="btn" id="rk-reset">Về mặc định (ranked.json)</button></div>';
  el.innerHTML = h;
  el.querySelectorAll("[data-p]").forEach((inp) => (inp.onchange = async () => {
    const p = JSON.parse(inp.dataset.p), i = Number(inp.dataset.i), k = Number(inp.dataset.k), l = rkGet(p);
    l[i][k] = Number(inp.value) || 0;
    if (k === 0 && l[i][0] !== 1 && l[i][0] !== 2) l[i][1] = 0;
    if ((k === 1 || k === 0) && (l[i][0] === 1 || l[i][0] === 2)) { try { const r = await api("/api/ranked/item?type=" + l[i][0] + "&id=" + l[i][1]); RK.d.names[l[i][0] + ":" + l[i][1]] = r.name || "⚠ KHÔNG CÓ id này"; } catch (e) { /* bỏ */ } }
    rkBody();
  }));
  el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { rkGet(JSON.parse(b.dataset.del)).splice(Number(b.dataset.i), 1); rkBody(); }));
  el.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => { const p = JSON.parse(b.dataset.add); if (!rkGet(p)) rkSet(p, []); rkGet(p).push([1, 10040, 1]); RK.d.names["1:10040"] = RK.d.names["1:10040"] || "Mật Quyển Ngày Lễ"; rkBody(); }));
  el.querySelectorAll("[data-mt]").forEach((s) => (s.onchange = () => { RK.v.top[Number(s.dataset.mt)].min_tier = Number(s.value); }));
  const wg = $("#rk-wg"), lg = $("#rk-lg");
  if (wg) wg.onchange = () => { RK.v.win_gold = Number(wg.value) || 0; };
  if (lg) lg.onchange = () => { RK.v.lose_gold = Number(lg.value) || 0; };
  const sv = $("#rk-save"), rs = $("#rk-reset");
  if (sv) sv.onclick = async () => {
    try { const r = await api("/api/ranked/rewards", { method: "POST", body: { value: RK.v, reason: $("#rk-reason").value } }); toast("Đã lưu bảng quà Đấu Hạng — game áp ngay"); RK.d.names = Object.assign(RK.d.names, r.names || {}); await rkLoad(); }
    catch (e) { toast(e.message, true); }
  };
  if (rs) rs.onclick = async () => {
    if (!confirm("Bỏ mọi ghi đè, quay về bảng quà mặc định?")) return;
    try { await api("/api/ranked/rewards/reset", { method: "POST", body: { reason: $("#rk-reason").value } }); toast("Đã về mặc định"); await rkLoad(); }
    catch (e) { toast(e.message, true); }
  };
}
async function rkLog(el) {
  el.innerHTML = '<div class="row">ID nhân vật <input id="rk-pid" style="width:110px" value="' + esc(RK.logPid) + '"> số ngày <input id="rk-days" style="width:60px" value="' + RK.logDays + '"> ' +
    'lọc sự kiện <input id="rk-ev" style="width:220px" placeholder="settle,refund,drop (trống = tất cả)"> <button class="btn btn-primary" id="rk-go">Tra</button></div>' +
    '<p class="muted">Mỗi ván: VÀO VÁN (lượt, cấm, đội, seed để tái hiện) → KẾT QUẢ VÁN → CHỐT RP (RP trước→sau, bên thủ). HOÀN = engine lỗi đã trả lượt. ⚑ = cần xem kỹ.</p><div id="rk-log"></div>';
  const go = async () => {
    RK.logPid = $("#rk-pid").value.trim(); RK.logDays = Number($("#rk-days").value) || 7;
    try {
      const r = await api("/api/ranked/log?pid=" + encodeURIComponent(RK.logPid) + "&days=" + RK.logDays + "&ev=" + encodeURIComponent($("#rk-ev").value.trim()));
      $("#rk-log").innerHTML = "<p><b>" + r.sum.n + " dòng</b> · tổng RP đổi (công + thủ): <b>" + (r.sum.rp >= 0 ? "+" : "") + r.sum.rp + "</b> · hoàn lượt: " + r.sum.refunds + " · ván bị bỏ kết quả: " + r.sum.drops + "</p>" +
        '<table class="table"><tbody>' + r.rows.map((x) => "<tr><td style='white-space:nowrap'>" + esc(new Date(x.t).toLocaleString("vi-VN")) + "</td><td>" + x.cells.map(esc).join(" · ") + "</td></tr>").join("") + "</tbody></table>";
    } catch (e) { $("#rk-log").innerHTML = '<p class="muted">' + esc(e.message) + "</p>"; }
  };
  $("#rk-go").onclick = go;
  if (RK.logPid) go();
}
window.T7B_PAGES.ranked = pageRanked;
