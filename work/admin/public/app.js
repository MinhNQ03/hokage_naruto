// GM console frontend: no framework, no CDN — plain DOM + fetch against /api/*.
// Pages here: Tổng quan, Tài khoản, Tiền & Thể lực, Lịch sử. Các trang còn lại (Hộp thư & Vật phẩm,
// Giftcode, Thông báo, Đóng/mở server, Chu kỳ, Nạp & các gói, Quà Battle Pass, Thiết lập GM) nằm ở
// t7b.js — nạp TRƯỚC file này và đăng ký trong window.T7B_PAGES; route() tra ở đó trước.
"use strict";

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

const state = {
  admin: null, canWrite: false, servers: [], serverId: 0,
  accounts: { q: "", list: [], detailId: 0, detail: null },
  wallet: { q: "", list: [], char: null, limits: null },
  history: { tab: "ledger", offset: 0, limit: 50, total: 0, rows: [], facets: null },
};

// ---------- icons (inline SVG, stroke = currentColor so the nav highlight tints them) ----------
const S = (body) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + body + "</svg>";
const ICON = {
  grid: S('<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/>'),
  power: S('<path d="M12 3v8"/><path d="M6.5 6.5a8 8 0 1 0 11 0"/>'),
  clock: S('<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>'),
  megaphone: S('<path d="M4 10.5v3l10 4.5V6z"/><path d="M14 7.5l5-2v13l-5-2"/>'),
  user: S('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5"/>'),
  mail: S('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>'),
  wallet: S('<rect x="3.5" y="6.5" width="17" height="11" rx="2"/><path d="M3.5 10.5h17"/><circle cx="16.5" cy="14.5" r="1.2"/>'),
  recharge: S('<rect x="6.5" y="3.5" width="11" height="17" rx="2"/><path d="M12 8v6"/><path d="M9.5 11.5 12 14l2.5-2.5"/>'),
  gift: S('<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M4 12.5h16"/><path d="M12 9v11"/><path d="M8.5 9c-2 0-2.8-2.5-1-3.5C9 4.5 11 6 12 9c1-3 3-4.5 4.5-3.5 1.8 1 1 3.5-1 3.5"/>'),
  ticket: S('<path d="M3.5 8.5h17v3a2 2 0 0 0 0 4v2.5h-17v-2.5a2 2 0 0 0 0-4z"/><path d="M12 6v12"/>'),
  history: S('<circle cx="12" cy="12" r="8"/><path d="M12 8.5V12l2.5 1.5"/><path d="M4 12H2.5"/>'),
  gear: S('<circle cx="12" cy="12" r="3"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2"/>'),
};

const NAV = [
  { group: "Bắt đầu", items: [{ id: "overview", label: "Tổng quan", icon: "grid" }] },
  {
    group: "Vận hành", items: [
      { id: "servers", label: "Đóng / mở server", icon: "power" },
      { id: "cycle", label: "Chu kỳ", icon: "clock" },
      // J445: ô quà + trọng số + giá của 3 vòng quay (Gold/Diamond/Medal Roulette).
      { id: "lucky", label: "Vòng quay", icon: "gift" },
      // J120 (#182): Đấu Trường Giới Hạn — tướng được phép theo kỳ.
      { id: "limitedarena", label: "Đấu Trường Giới Hạn", icon: "clock" },
      // T31 (#176): thông số server đổi được không cần restart.
      { id: "tunables", label: "Thông số server", icon: "gear" },
      { id: "announce", label: "Thông báo", icon: "megaphone" },
    ],
  },
  {
    group: "Hành chính", items: [
      { id: "accounts", label: "Tài khoản", icon: "user" },
      { id: "mail", label: "Hộp thư & Vật phẩm", icon: "mail" },
      { id: "wallet", label: "Tiền & Thể lực", icon: "wallet" },
      { id: "recharge", label: "Nạp & các gói", icon: "recharge" },
      // J135: nạp qua ảnh chuyển khoản (cộng $ vào ví người chơi).
      { id: "rechargephoto", label: "Nạp qua ảnh CK", icon: "wallet" },
      // J154: bật/tắt icon màn chính + sửa quà nạp đầu.
      { id: "uiconfig", label: "Giao diện & quà nạp đầu", icon: "gear" },
      // J159: quà xếp hạng 8 chế độ cũ + BXH Nạp (theo mốc hạng, không đụng box_drop dùng chung).
      { id: "rankrewards", label: "Quà xếp hạng", icon: "gift" },
      // J462: Đấu Hạng — bảng quà (ngọc/khung/ví $) + tra nhật ký trận theo ID khi người chơi khiếu nại.
      { id: "ranked", label: "Đấu Hạng", icon: "gift" },
      // T178: bảng quà 30 cấp Battle Pass.
      { id: "bprewards", label: "Bảng quà Battle Pass", icon: "gift" },
      // T183a: bảng quà Boss Guild.
      { id: "guildboss", label: "Boss Guild", icon: "gift" },
    ],
  },
  {
    group: "Quà thưởng", items: [
      { id: "battlepass", label: "Quà Battle Pass", icon: "gift" },
      { id: "giftcode", label: "Giftcode", icon: "ticket" },
    ],
  },
  {
    group: "Lịch sử", items: [
      { id: "history", label: "Lịch sử", icon: "history" },
      { id: "setting", label: "Thiết lập GM", icon: "gear" },
    ],
  },
];

// kind trong ledger = tên attr của T5b: hiện nhãn tiếng Việt cho GM đọc, giữ kind gốc ở tooltip.
const KIND_LABEL = {
  gold: "Vàng", stone: "Kim cương", sp: "Thể lực", vip_lv: "VIP", vip_exp: "Exp VIP",
  team_lv: "Cấp", team_exp: "Exp", arena_point: "Điểm đấu trường", group_point: "Điểm tổ đội",
  cs_group_point: "Điểm tổ đội liên server", ninja_point: "Điểm ninja", dark_arena_point: "Điểm bóng tối",
  cs_dark_arena_point: "Điểm bóng tối liên server", guide: "Bước hướng dẫn",
  item: "Vật phẩm", equip: "Trang bị", tool: "Bí kíp", hero: "Tướng", hero_lv: "Cấp tướng", hero_exp: "Exp tướng",
  // J78 (#154): bí kíp Học viện (`equip.type = 2`, game giữ ở `misc.secrets`).
  secret: "Bí kíp Học viện",
  // T12h: bộ đếm nạp thành công (quà nạp đầu đọc nó) + quà Battle Pass cấp tay.
  recharge: "Lần nạp", battlepass_premium: "Battle Pass premium", battlepass_xp: "XP Battle Pass",
  // #160: điểm kỹ năng (`chars.data.misc.skillPts`) do GM thêm/bớt.
  skill_point: "Điểm kỹ năng",
};

const PAGE_TITLE = {
  overview: ["Tổng quan", "Số liệu chung và thao tác nhanh"],
  accounts: ["Tài khoản", "Tìm tài khoản, xem chi tiết từng server, khoá và đặt lại mật khẩu"],
  wallet: ["Tiền & Thể lực", "Cộng hoặc trừ vàng, kim cương, thể lực, VIP, cấp, điểm kỹ năng của một nhân vật"],
  history: ["Lịch sử", "Tiền tệ, thao tác quản trị và lỗi hệ thống"],
  // T7b (xem t7b.js)
  mail: ["Hộp thư & Vật phẩm", "Gửi thư kèm vật phẩm cho một nhân vật hoặc cả server"],
  giftcode: ["Giftcode", "Tạo mã quà tặng hàng loạt: giới hạn lượt, hạn dùng, theo server"],
  announce: ["Thông báo", "Chữ chạy trong làng và bảng thông báo ở màn đăng nhập"],
  servers: ["Đóng / mở server", "Bảo trì, đóng hoặc mở lại server và thông báo cho người chơi"],
  cycle: ["Chu kỳ", "Lịch sự kiện của game và các mốc reset ngày / tuần / tháng"],
  lucky: ["Vòng quay", "12 ô quà, tỉ lệ và giá của vòng Vàng / KC / Vật phẩm — lưu là game áp dụng ngay (cùng file với game)"],
  // J120
  limitedarena: ["Đấu Trường Giới Hạn", "Tướng được phép trong kỳ và độ dài kỳ (tuần / tháng)"],
  recharge: ["Nạp & các gói", "Xem gói nạp, đơn nạp và cấp gói thủ công có lý do"],
  // J135
  rechargephoto: ["Nạp qua ảnh CK", "Xác nhận ảnh chuyển khoản và cộng $ vào ví người chơi"],
  // J154
  uiconfig: ["Giao diện & quà nạp đầu", "Ẩn/hiện icon màn chính và sửa bảng quà nạp đầu (đẩy ngay cho người đang online)"],
  // J159
  ranked: ["Đấu Hạng", "Bảng quà thăng bậc / cuối mùa / top / Giải / dự đoán (áp ngay) + tra nhật ký trận theo ID người chơi"],
  rankrewards: ["Quà xếp hạng", "Sửa quà theo mốc hạng của 8 chế độ + BXH Nạp (đẩy ngay cho người đang online)"],
  bprewards: ["Bảng quà Battle Pass", "Sửa quà 30 cấp × Thường/Cao cấp (đổi là game áp dụng ngay, ô đã nhận giữ nguyên)"],
  guildboss: ["Boss Guild", "Sửa quà hạ boss theo bậc (mọi người / top 3 / kết liễu / exp+quỹ bang) và quà tuần theo hạng bang — số học ở Thông số server (guild_boss.*)"],
  battlepass: ["Quà Battle Pass", "Xem trạng thái Battle Pass và cấp tay có lý do"],
  setting: ["Thiết lập GM", "Tài khoản quản trị, mật khẩu và thông tin môi trường"],
  // T31 (#176)
  tunables: ["Thông số server", "Giây hồi thể lực/điểm kỹ năng, lượt/ngày, CD, giờ phát thư, hệ số rơi — đổi không cần restart"],
};

// ---------- tiny helpers ----------
function esc(v) {
  return String(v === null || v === undefined ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const nf = new Intl.NumberFormat("vi-VN");
function fmt(n) { return nf.format(Number(n || 0)); }
function num(n) { return '<span class="mono">' + fmt(n) + "</span>"; }
function dt(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (x) => String(x).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
}
// T12n: chỉ NGÀY (dd/mm/yyyy) — dùng cho mốc "sẽ tự xoá vĩnh viễn".
function dmy(v) { const s = dt(v); return s === "—" ? "—" : s.split(" ")[0]; }
function badge(text, cls) { return '<span class="badge ' + (cls || "") + '">' + esc(text) + "</span>"; }
// T14b/#130: tên đăng nhập còn khoảng trắng/xuống dòng (bản ghi cũ) — server trả `username_display` đã
// đổi ký tự vô hình thành dạng đọc được (\n, \r, \t, \uNNNN) và `username_odd`; in nguyên văn thì
// "apk01test" và "apk01test\n" trông y hệt nhau, không phân biệt được.
function accName(a) {
  const name = esc(a.username_display || a.username || "");
  return a.username_odd
    ? name + ' <span class="badge warn" title="Tên còn khoảng trắng/ký tự vô hình — mở chi tiết để xem">ký tự lạ</span>'
    : name;
}
function accPlain(a) { return a.username_display || a.username || ""; }
// T14b/#130: tên tài khoản ở MỌI danh sách khác (server trả `username_display`) — in dạng đọc được thay
// vì để HTML gộp khoảng trắng/xuống dòng, để "apk01test" và "apk01test\n" không lẫn vào nhau.
function userText(o) { return esc((o && (o.username_display || o.username)) || ""); }
function shortJson(v, size) {
  if (v === null || v === undefined) return '<span class="muted">—</span>';
  const s = typeof v === "string" ? v : JSON.stringify(v);
  if (!s || s === "null" || s === "{}") return '<span class="muted">—</span>';
  const cut = s.length > (size || 70) ? s.slice(0, size || 70) + "…" : s;
  return '<span class="mono" title="' + esc(s) + '">' + esc(cut) + "</span>";
}
function gmtLabel() {
  const off = -new Date().getTimezoneOffset() / 60;
  return "GMT" + (off >= 0 ? "+" : "−") + Math.abs(off);
}
function toIso(v) {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}
function canWrite() { return !!state.canWrite; }
// J146: "Reset như mới mở" chỉ vai owner (xoá toàn bộ dữ liệu người chơi của một server).
function isOwner() { return !!(state.admin && state.admin.role === "owner"); }
function guardWrite() {
  if (canWrite()) return true;
  toast("Vai trò " + (state.admin ? state.admin.role : "") + " chỉ được xem, không được sửa dữ liệu", true);
  return false;
}

async function api(path, opts) {
  const o = opts || {};
  const res = await fetch(path, {
    method: o.method || "GET",
    credentials: "same-origin",
    headers: o.body ? { "Content-Type": "application/json" } : {},
    body: o.body ? JSON.stringify(o.body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  if (!res.ok || !data || data.ok === false) {
    const err = new Error((data && data.error) || "Lỗi " + res.status);
    err.status = res.status;
    throw err;
  }
  return data;
}

let toastTimer = null;
function toast(msg, bad) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast" + (bad ? " bad" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), bad ? 5200 : 3200);
}

// ---------- modal ----------
let modalOk = null;
function openModal(cfg) {
  $("#modalTitle").textContent = cfg.title;
  $("#modalBody").innerHTML = cfg.body;
  $("#modalError").textContent = "";
  $("#modalOk").textContent = cfg.okLabel || "Đồng ý";
  $("#modalOk").className = "btn " + (cfg.danger ? "btn-danger" : "btn-primary");
  modalOk = cfg.onOk;
  $("#modal").classList.remove("hidden");
  const first = $("#modalBody input, #modalBody textarea, #modalBody select");
  if (first) first.focus();
}
function closeModal() {
  $("#modal").classList.add("hidden");
  modalOk = null;
}
$("#modalCancel").addEventListener("click", closeModal);
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
$("#modalOk").addEventListener("click", async () => {
  if (!modalOk) return;
  const btn = $("#modalOk");
  btn.disabled = true;
  try {
    await modalOk();
    closeModal();
  } catch (e) {
    $("#modalError").textContent = e.message;
  } finally {
    btn.disabled = false;
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").classList.contains("hidden")) closeModal(); });

// ---------- login / shell ----------
function showLogin() {
  $("#appView").classList.add("hidden");
  $("#loginView").classList.remove("hidden");
  $("#loginError").textContent = "";
  $("#loginPass").value = "";
  $("#loginUser").focus();
}

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("#loginSubmit");
  btn.disabled = true;
  $("#loginError").textContent = "";
  try {
    await fetch("/api/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: $("#loginUser").value.trim(), password: $("#loginPass").value }),
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Đăng nhập thất bại");
    });
    await boot();
  } catch (err) {
    $("#loginError").textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

function fillServerSelect() {
  const sel = $("#serverSelect");
  sel.innerHTML = '<option value="0">Tất cả server</option>' +
    state.servers.map((s) => '<option value="' + s.id + '">' + esc(s.name) + "</option>").join("");
  sel.value = String(state.serverId);
  sel.onchange = () => {
    state.serverId = Number(sel.value) || 0;
    route(true);
  };
}

function renderNav() {
  const page = currentPage();
  $("#nav").innerHTML = NAV.map((g) =>
    '<div class="nav-group"><h2>' + esc(g.group) + "</h2>" +
    g.items.map((it) =>
      '<button type="button" class="nav-item' + (it.id === page ? " active" : "") +
      '" data-page="' + it.id + '">' +
      (ICON[it.icon] || "") + "<span>" + esc(it.label) + "</span></button>"
    ).join("") + "</div>"
  ).join("");
  $$("#nav .nav-item").forEach((b) => b.addEventListener("click", () => { location.hash = "#/" + b.dataset.page; }));
}

function currentPage() {
  const m = String(location.hash || "").match(/^#\/(\w+)/);
  const id = m ? m[1] : "overview";
  return PAGE_TITLE[id] ? id : "overview";
}

// Trang của T7b nằm trong t7b.js (nạp trước file này) — tra ở đó trước khi báo "chưa mở".
function t7bPage(page) {
  return (window.T7B_PAGES && window.T7B_PAGES[page]) || null;
}

async function route(force) {
  const page = currentPage();
  renderNav();
  const meta = PAGE_TITLE[page] || PAGE_TITLE.overview;
  if (page === "overview") return pageOverview(meta);
  if (page === "accounts") return pageAccounts(meta, force);
  if (page === "wallet") return pageWallet(meta, force);
  if (page === "history") return pageHistory(meta, force);
  const extra = t7bPage(page);
  if (extra) return extra(meta, force);
  return pageSoon(meta);
}

function head(meta, extra) {
  return '<div class="page-head"><h2>' + esc(meta[0]) + "</h2><p>" + esc(meta[1]) + "</p>" +
    '<span class="content-badge">' + esc(extra || gmtLabel()) + "</span></div>";
}

function pageSoon(meta) {
  $("#content").innerHTML = head(meta, "") +
    '<div class="card"><h3>Chưa có trang này</h3>' +
    '<p class="card-sub">Không tìm thấy màn tương ứng trong menu — chọn một mục ở cột bên trái.</p></div>';
}

// Dung lượng bảng (pg_total_relation_size) → chuỗi dễ đọc cho thẻ Tổng quan.
function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return v + " B";
  if (v < 1024 * 1024) return (v / 1024).toFixed(1) + " KB";
  if (v < 1024 * 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + " MB";
  return (v / 1024 / 1024 / 1024).toFixed(2) + " GB";
}

// ---------- Tổng quan ----------
async function pageOverview(meta) {
  $("#content").innerHTML = head(meta) + '<div class="empty">Đang tải…</div>';
  const d = await api("/api/overview");
  const shortcuts = [
    { icon: "mail", title: "Hộp quà & Vật phẩm", desc: "Gửi hộp quà và vật phẩm cho người chơi", page: "mail" },
    { icon: "recharge", title: "Nạp & các gói", desc: "Xem gói nạp và cấp gói thủ công", page: "recharge" },
    { icon: "gift", title: "Quà Battle Pass", desc: "Xem và cấp quà Battle Pass", page: "battlepass" },
    { icon: "ticket", title: "Mã Quà Tặng", desc: "Tạo, quản lý mã quà tặng", page: "giftcode" },
    { icon: "user", title: "Tài Khoản", desc: "Tìm, xem chi tiết và khoá tài khoản", page: "accounts" },
    { icon: "power", title: "Đóng / mở server", desc: "Bảo trì và mở lại server", page: "servers" },
  ];
  $("#content").innerHTML = head(meta) +
    '<div class="stat-grid">' +
      '<div class="stat"><span>Đang online</span><strong>' + fmt(d.online) + "</strong><small>" +
        "nhân vật đang mở game (có phiên chơi)</small></div>" +
      '<div class="stat"><span>Tài khoản</span><strong>' + fmt(d.accounts) + "</strong><small>" +
        fmt(d.banned) + " tài khoản đang bị khoá</small></div>" +
      '<div class="stat"><span>Server</span><strong>' + fmt(d.servers) + "</strong><small>" +
        fmt(d.characters) + " nhân vật</small></div>" +
      // J71 #147: ledger phình là lý do có bộ dọn 04:00 — GM nhìn được dung lượng THẬT của bảng.
      '<div class="stat"><span>Bảng ledger</span><strong>' + fmtBytes(d.ledger_bytes) + "</strong><small>" +
        fmt(d.ledger_rows) + " dòng · error_log " + fmt(d.error_rows) + " dòng · dọn tự động 04:00</small></div>" +
    "</div>" +
    '<div class="card"><h3>Thao tác thường dùng</h3>' +
      '<p class="card-sub">Lối tắt tới các trang quản trị.</p>' +
      '<div class="shortcut-grid">' +
      shortcuts.map((s) =>
        '<button type="button" class="shortcut" data-page="' + (s.page || "") + '">' +
        (ICON[s.icon] || "") + "<div><b>" + esc(s.title) + "</b><span>" + esc(s.desc) + "</span></div></button>"
      ).join("") + "</div></div>";
  $$("#content .shortcut").forEach((b) => b.addEventListener("click", () => { location.hash = "#/" + b.dataset.page; }));
}

// ---------- Tài khoản ----------
async function pageAccounts(meta, keep) {
  const st = state.accounts;
  $("#content").innerHTML = head(meta) +
    '<div class="card"><h3>Tìm tài khoản</h3>' +
      '<p class="card-sub">Tìm theo tên đăng nhập, tên nhân vật hoặc ID.</p>' +
      '<div class="toolbar"><div class="field grow"><label for="accQ">Từ khoá</label>' +
        '<input type="search" id="accQ" placeholder="tên đăng nhập, tên nhân vật hoặc ID" value="' + esc(st.q) + '"></div>' +
      '<button type="button" class="btn btn-primary" id="accSearch">Tìm</button></div>' +
      '<div id="accList"><div class="empty">Đang tải…</div></div></div>' +
    // T31: form buff HÀNG LOẠT (public/t31.js) — một form áp cho nhiều nhân vật đã tick.
    '<div id="bulkBox"></div>' +
    '<div id="accDetail"></div>';
  $("#accSearch").addEventListener("click", () => { st.q = $("#accQ").value.trim(); st.detailId = 0; loadAccountList(); });
  $("#accQ").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#accSearch").click(); });
  if (!keep) st.detailId = st.detailId || 0;
  await loadAccountList();
  if (window.T31) await window.T31.renderBulk($("#bulkBox"));
  if (st.detailId) await loadAccountDetail(st.detailId);
}

async function loadAccountList() {
  const st = state.accounts;
  const box = $("#accList");
  if (!box) return;
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const data = await api("/api/accounts?q=" + encodeURIComponent(st.q) + "&server_id=" + state.serverId + "&limit=30");
  st.list = data.accounts;
  if (!st.list.length) {
    box.innerHTML = '<div class="empty">Không tìm thấy tài khoản nào khớp “' + esc(st.q) + "”.</div>";
    return;
  }
  box.innerHTML = '<div class="table-wrap"><table><thead><tr>' +
    // T31 (#176): cột tick để buff hàng loạt (chọn tài khoản = chọn mọi nhân vật của tài khoản đó).
    '<th title="Chọn tất cả trang này"><input type="checkbox" id="accPickAll"></th>' +
    // J86 #161: bỏ cột ID tài khoản — người chơi/GM chỉ thấy MỘT loại ID là ID nhân vật (chip).
    // accounts.id vẫn dùng nội bộ (data-id để mở chi tiết).
    "<th>Tên đăng nhập</th><th>Nhân vật</th><th>Đăng nhập cuối</th><th>IP</th><th>Trạng thái</th>" +
    "</tr></thead><tbody>" +
    st.list.map((a) =>
      '<tr class="selectable" data-id="' + a.id + '"><td><input type="checkbox" class="accPick" data-acc="' + a.id + '"></td>' +
      "<td><b>" + accName(a) + "</b></td>" +
      "<td>" + (a.characters.length
        ? a.characters.map((c) => '<span class="chip">' + esc(c.server_name.split(" ")[0]) + " · " + esc(c.name) + " · Lv" + c.level + " · ID " + c.id + "</span>").join(" ")
        : '<span class="muted">chưa có nhân vật</span>') + "</td>" +
      '<td class="nowrap">' + dt(a.last_login_at) + '</td><td class="mono">' + esc(a.last_ip || "—") + "</td>" +
      "<td>" + (a.deleted
        ? badge("Đã xoá", "bad") + (a.purge_at ? ' <span class="muted nowrap">tự xoá ' + esc(dmy(a.purge_at)) + "</span>" : "")
        : a.banned ? badge("Đã khoá", "bad") : badge("Hoạt động", "ok")) + "</td></tr>"
    ).join("") + "</tbody></table></div>";
  $$("#accList tbody tr").forEach((tr) => tr.addEventListener("click", (e) => {
    // T31: tick chọn để buff hàng loạt KHÔNG mở chi tiết tài khoản.
    if (e.target && e.target.classList && e.target.classList.contains("accPick")) return;
    loadAccountDetail(Number(tr.dataset.id));
  }));
  if (window.T31) window.T31.afterList(st.list);
}

async function loadAccountDetail(id) {
  const st = state.accounts;
  st.detailId = id;
  const box = $("#accDetail");
  box.innerHTML = '<div class="card"><div class="empty">Đang tải chi tiết…</div></div>';
  const data = await api("/api/accounts/" + id);
  const acc = data.account;
  st.detail = acc;
  const banned = !!(acc.banned_until && new Date(acc.banned_until).getTime() > Date.now());
  box.innerHTML = '<div class="card">' +
    '<div class="detail-head"><div><h3>' + accName(acc) + "</h3>" +
      '<p class="card-sub">Tạo ' + dt(acc.created_at) + " · Đăng nhập cuối " + dt(acc.last_login_at) +
      ' · IP <span class="mono">' + esc(acc.last_ip || "—") + "</span>" +
      (banned ? " · " + badge("Đã khoá", "bad") + " đến " + dt(acc.banned_until) + " — " + esc(acc.ban_reason || "không có lý do") : "") +
      (acc.is_tester ? " · " + badge("TESTER", "ok") : "") +
      "</p></div><span class=\"spacer\"></span>" +
      '<button type="button" class="btn" id="btnBan"' + (canWrite() ? "" : " disabled") + ">" +
        (banned ? "Mở khoá tài khoản" : "Khoá tài khoản") + "</button>" +
      // T153: bật/tắt quyền TESTER (vào server đóng/bảo trì/ẩn). Nhãn nói rõ hành động kế tiếp.
      '<button type="button" class="btn" id="btnTester"' + (canWrite() ? "" : " disabled") + ">Tester: " +
        (acc.is_tester ? "Tắt" : "Bật") + "</button>" +
      '<button type="button" class="btn" id="btnPwd"' + (canWrite() ? "" : " disabled") + ">Đặt lại mật khẩu</button>" +
    "</div>" +
    (acc.characters.length
      ? acc.characters.map(renderServerCard).join("")
      : '<div class="empty">Tài khoản chưa có nhân vật nào ở server nào.</div>') +
    "</div>";

  $("#btnBan").addEventListener("click", () => (banned ? openUnban(acc) : openBan(acc)));
  $("#btnPwd").addEventListener("click", () => openResetPassword(acc));
  // T153: nút "Tester: Bật/Tắt" kèm ô lý do (bắt buộc) — POST /api/accounts/:id/tester.
  if ($("#btnTester")) $("#btnTester").addEventListener("click", () => openTester(acc));
  bindCharacterActions(acc);
  // T12m: nút xoá mềm / khôi phục / xoá vĩnh viễn (khối riêng ở public/t12m.js, theo vai trò).
  if (window.T12M_DELETE) window.T12M_DELETE.decorate(box, acc);
}

function renderServerCard(c) {
  const w = canWrite();
  const chip = (kind, id, label, title) =>
    '<span class="chip' + (w ? " chip-edit" : "") + '" data-char="' + c.id + '" data-kind="' + kind + '" data-ref="' + id +
    '" title="' + esc(title || "id " + id) + (w ? " — bấm để thêm/bớt" : "") + '">' + label + "</span>";
  const progress = c.progress.length
    ? c.progress.map((p) => '<span class="chip">Ải ' + p.chapter_id + " · " + p.star + "★</span>").join("")
    : '<span class="muted">chưa đánh ải nào</span>';
  const heroes = c.heroes.length
    ? c.heroes.map((h) => '<span class="chip" title="id ' + h.hero_id + '">' + esc(h.name) + " · Lv" + h.lv + " · P" + h.quality + "</span>").join("")
    : '<span class="muted">chưa có ninja</span>';
  const items = c.items.length
    ? c.items.map((i) => chip("item", i.item_id, esc(i.name) + " ×" + fmt(i.amount))).join("")
    : '<span class="muted">túi trống</span>';
  const equips = (c.equips || []).length
    ? c.equips.map((e) => chip("equip", e.equip_id, esc(e.name) + " ×" + fmt(e.amount))).join("")
    : '<span class="muted">chưa có thuật</span>';
  const tools = (c.tools || []).length
    ? c.tools.map((t) => chip("tool", t.tool_id, esc(t.name) + " ×" + fmt(t.amount))).join("")
    : '<span class="muted">chưa có trang bị</span>';
  const KIND_LABEL = { item: "Vật phẩm", equip: "Thuật", tool: "Trang bị", hero: "Ninja", secret: "Bí kíp Học viện", skill_point: "Điểm kỹ năng" };
  const pend = (c.pending || []).map((p) =>
    '<div class="pending-row">' + (p.status === "pending" ? badge("Chờ áp", "warn") : badge("Bị từ chối", "bad")) + " " +
    esc(KIND_LABEL[p.kind] || p.kind) + " · " + esc(p.name || "") + " " + (p.delta > 0 ? "+" : "") + fmt(p.delta) +
    ' <span class="muted">' + dt(p.created_at) + (p.error ? " — " + esc(p.error) : "") + "</span></div>").join("");
  return '<div class="server-card"><div class="detail-head"><h4>' + esc(c.server_name) + ' · <span class="muted">' + esc(c.name) + "</span> · ID " + c.id + " " +
      (c.online ? badge("Đang online", "ok") : badge("Offline", "")) + "</h4>" +
      '<span class="spacer"></span>' +
      '<button type="button" class="btn" data-act="stats" data-char="' + c.id + '"' + (w ? "" : " disabled") + ">Sửa tiền &amp; chỉ số</button>" +
      '<button type="button" class="btn btn-primary" data-act="bag" data-char="' + c.id + '"' + (w ? "" : " disabled") + ">Thêm / bớt đồ &amp; ninja</button>" +
    "</div>" +
    '<div class="kv-grid">' +
      '<div class="kv"><span>Cấp</span><b>' + c.level + "</b></div>" +
      '<div class="kv"><span>VIP</span><b>' + c.vip_lv + "</b></div>" +
      '<div class="kv"><span>Vàng</span><b>' + fmt(c.gold) + "</b></div>" +
      '<div class="kv"><span>Kim cương</span><b>' + fmt(c.stone) + "</b></div>" +
      '<div class="kv"><span>Thể lực</span><b>' + fmt(c.sp) + "</b></div>" +
      // #160: điểm kỹ năng đang có — GM cần thấy trước khi bấm "Sửa tiền & chỉ số".
      '<div class="kv"><span>Điểm kỹ năng</span><b>' + fmt(c.skill_pts) + "</b></div>" +
      '<div class="kv"><span>Hoạt động cuối</span><b>' + dt(c.last_seen_at) + "</b></div>" +
      '<div class="kv"><span>Bước hướng dẫn</span><b>' + (c.tutorial_step === null ? "—" : c.tutorial_step) + "</b></div>" +
    "</div>" +
    (pend ? '<div class="section-label">Thay đổi của GM chưa áp</div>' + pend : "") +
    '<div class="section-label">Tiến độ ải</div><div class="chips">' + progress + "</div>" +
    '<div class="section-label">Ninja (' + c.heroes.length + ")</div><div class=\"chips\">" + heroes + "</div>" +
    '<div class="section-label">Túi (' + c.items.length + " loại)</div><div class=\"chips\">" + items + "</div>" +
    '<div class="section-label">Thuật (' + (c.equips || []).length + " loại)</div><div class=\"chips\">" + equips + "</div>" +
    '<div class="section-label">Trang bị (' + (c.tools || []).length + " loại)</div><div class=\"chips\">" + tools + "</div>" +
    "</div>";
}

// Nút sửa trên thẻ nhân vật (gắn lại mỗi lần vẽ chi tiết tài khoản).
function bindCharacterActions(acc) {
  const byId = (id) => acc.characters.find((c) => c.id === Number(id));
  $$("#accDetail [data-act=stats]").forEach((b) => b.addEventListener("click", () => openStats(acc, byId(b.dataset.char))));
  $$("#accDetail [data-act=bag]").forEach((b) => b.addEventListener("click", () => openBag(acc, byId(b.dataset.char))));
  $$("#accDetail .chip-edit").forEach((ch) => ch.addEventListener("click", () =>
    openBag(acc, byId(ch.dataset.char), { kind: ch.dataset.kind, ref_id: Number(ch.dataset.ref), name: ch.textContent.replace(/ ×.*$/, "") })));
}

function modeText(mode, online) {
  if (mode === "direct") return "đã ghi vào DB (nhân vật offline)";
  if (mode === "queued" || online) return "game đã nhận, người chơi thấy ngay";
  return "người chơi đang offline — sẽ nhận khi đăng nhập lần tới";
}

function openStats(acc, c) {
  if (!guardWrite() || !c) return;
  const f = (id, label, hint) => '<div class="field"><label for="' + id + '">' + label + ' <span class="muted">' + hint + "</span></label>" +
    '<input type="number" id="' + id + '" step="1" placeholder="0"></div>';
  openModal({
    title: "Sửa tiền & chỉ số · " + c.name + " (" + c.server_name + ")",
    okLabel: "Áp dụng",
    body: '<p class="card-sub">Nhập số CỘNG thêm (dương) hoặc TRỪ đi (âm). Để trống = không đổi.</p>' +
      f("stGold", "Vàng", "hiện " + fmt(c.gold)) + f("stStone", "Kim cương", "hiện " + fmt(c.stone)) +
      f("stSp", "Thể lực", "hiện " + fmt(c.sp)) + f("stVip", "VIP", "hiện " + c.vip_lv) + f("stLevel", "Cấp", "hiện " + c.level) +
      // #160: điểm kỹ năng — số điểm đang có, cộng/trừ không xuống dưới 0.
      f("stSkill", "Điểm kỹ năng", "hiện " + fmt(c.skill_pts)) +
      '<div class="field"><label for="stReason">Lý do (bắt buộc)</label><textarea id="stReason" placeholder="vd: đền bù sự cố bảo trì"></textarea></div>',
    onOk: async () => {
      const v = (id) => ($(id).value.trim() === "" ? 0 : Number($(id).value));
      const out = await api("/api/characters/" + c.id + "/adjust", { method: "POST", body: {
        gold: v("#stGold"), stone: v("#stStone"), sp: v("#stSp"), vip: v("#stVip"), level: v("#stLevel"),
        skill: v("#stSkill"), reason: $("#stReason").value.trim() } });
      toast("Đã sửa " + c.name + ": " + modeText(out.mode));
      await loadAccountDetail(acc.id);
    },
  });
}

function openBag(acc, c, preset) {
  if (!guardWrite() || !c) return;
  const p = preset || {};
  // #149: chọn được NHIỀU mục. `chosen` là mảng {kind, id, name, amount}; mỗi chip có ô số lượng
  // riêng (mặc định lấy ô "Số lượng" chung lúc bấm vào mục) và nút bỏ. Danh sách ĐÃ CHỌN giữ nguyên
  // khi đổi loại vật phẩm / đổi từ khoá / bấm "Tải thêm".
  let chosen = p.ref_id ? [{ kind: p.kind || "item", id: p.ref_id, name: p.name || "#" + p.ref_id, amount: 1 }] : [];
  openModal({
    title: "Thêm / bớt đồ & ninja · " + c.name + " (" + c.server_name + ")",
    okLabel: "Áp dụng",
    body: '<div class="field-row">' +
        '<div class="field"><label for="bgKind">Loại</label><select id="bgKind">' +
          [["item", "Vật phẩm (túi)"], ["equip", "Trang bị"], ["tool", "Bí kíp"], ["secret", "Bí kíp Học viện"], ["gem", "Ngọc (đá)"], ["hero", "Ninja (chỉ thêm)"]]
            .map(([k, l]) => '<option value="' + k + '"' + ((p.kind || "item") === k ? " selected" : "") + ">" + l + "</option>").join("") +
        "</select></div>" +
        '<div class="field" id="bgTypeWrap"><label for="bgType">Loại vật phẩm</label>' +
          '<select id="bgType"><option value="">Tất cả loại</option></select></div>' +
      "</div>" +
      '<div class="field"><label for="bgSearch">Tìm theo tên hoặc id <span class="muted">(gõ không dấu cũng được: keo, bup be, chia)</span></label>' +
        '<input type="text" id="bgSearch" placeholder="vd: Rock Lee, Biến Thân, 10210"></div>' +
      '<div id="bgResults" class="pick-list"></div>' +
      '<div class="toolbar" id="bgMore"></div>' +
      '<div class="field"><label><input type="checkbox" id="bgAll"> <b>Tất cả</b> <span class="muted">— áp MỌI mục đang lọc (loại + từ khoá) với cùng một số lượng bên dưới</span></label></div>' +
      '<div class="field"><label>Đã chọn</label><div id="bgChosen" class="chips"></div></div>' +
      '<div class="field"><label for="bgAmount">Số lượng <span class="muted">dương = thêm, âm = bớt</span></label><input type="number" id="bgAmount" step="1" value="1"></div>' +
      '<div class="field"><label for="bgReason">Lý do (bắt buộc)</label><textarea id="bgReason" placeholder="vd: quà sự kiện, thu hồi đồ lỗi"></textarea></div>',
    onOk: async () => {
      if ($("#bgAll").checked) return applyAll();
      if (!chosen.length) throw new Error("Chưa chọn món nào trong danh sách");
      const items = chosen.map((x) => ({ kind: x.kind, ref_id: x.id, delta: x.kind === "hero" ? 1 : Number(x.amount) }));
      const out = await api("/api/characters/" + c.id + "/bag", { method: "POST", body: {
        items, reason: $("#bgReason").value.trim() } });
      const sum = (out.changes || [out.change]).map((x) => (x.delta > 0 ? "+" : "-") + x.name).join(", ");
      toast("Đã áp " + (out.changes || []).length + " mục (" + sum + ") cho " + c.name + ": " + modeText(out.mode, out.character.online));
      await loadAccountDetail(acc.id);
    },
  });
  // "Tất cả": tải hết danh sách đang lọc (kind + q + type), cùng một số lượng, gửi theo lô
  // BAG_MAX_ITEMS=50 của server (api/adjust.js) — mỗi lô một transaction + một dòng audit.
  const filterQs = () => {
    const kind = $("#bgKind").value;
    return "kind=" + kind + "&q=" + encodeURIComponent($("#bgSearch").value.trim()) +
      "&type=" + encodeURIComponent(kind === "item" ? $("#bgType").value : "");
  };
  const applyAll = async () => {
    const kind = $("#bgKind").value;
    const delta = kind === "hero" ? 1 : Number($("#bgAmount").value);
    if (!Number.isInteger(delta) || !delta) throw new Error("Số lượng phải là số nguyên khác 0");
    const reason = $("#bgReason").value.trim();
    if (!reason) throw new Error("Nhập lý do");
    const rows = [];
    for (let off = 0; ; ) {
      const out = await api("/api/catalog?" + filterQs() + "&offset=" + off + "&limit=1000");
      rows.push(...out.rows);
      off = out.offset + out.rows.length;
      if (!out.rows.length || off >= out.total) break;
    }
    if (!rows.length) throw new Error("Danh sách đang lọc trống");
    if (!confirm("Áp " + (delta > 0 ? "+" : "") + delta + " cho TẤT CẢ " + rows.length + " mục đang lọc của " + c.name + "?")) throw new Error("Đã huỷ");
    let done = 0;
    let last = null;
    for (let i = 0; i < rows.length; i += 50) {
      const items = rows.slice(i, i + 50).map((r) => ({ kind, ref_id: r.id, delta }));
      try {
        last = await api("/api/characters/" + c.id + "/bag", { method: "POST", body: { items, reason: reason + " [tất cả]" } });
      } catch (e) {
        if (done) await loadAccountDetail(acc.id);
        throw new Error("Đã áp " + done + "/" + rows.length + " mục, lô sau lỗi: " + ((e && e.message) || e));
      }
      done += items.length;
    }
    toast("Đã áp " + (delta > 0 ? "+" : "") + delta + " cho " + done + " mục cho " + c.name + ": " + modeText(last.mode, last.character.online));
    await loadAccountDetail(acc.id);
  };
  const showChosen = () => {
    if ($("#bgAll").checked) {
      $("#bgChosen").innerHTML = '<span class="muted">Tất cả ' + fmt(total) + " mục đang lọc (danh sách chọn lẻ tạm bỏ qua)</span>";
      return;
    }
    $("#bgChosen").innerHTML = chosen.length ? chosen.map((x, i) =>
      '<span class="chip">' + esc(x.name) + ' <span class="muted">#' + x.id + "</span>" +
        '<input type="number" step="1" class="bg-qty" data-qty="' + i + '" value="' + x.amount + '"' +
          (x.kind === "hero" ? " disabled" : "") + ' style="width:72px;margin-left:6px"' +
          ' title="Số lượng của riêng mục này (dương = thêm, âm = bớt)">' +
        '<button type="button" class="btn btn-sm" data-rm="' + i + '" title="Bỏ mục này">×</button></span>').join("")
      : '<span class="muted">chưa chọn</span>';
  };
  const syncKind = () => {
    const kind = $("#bgKind").value;
    const hero = kind === "hero";
    $("#bgAmount").disabled = hero;
    if (hero) $("#bgAmount").value = 1;
    $("#bgTypeWrap").style.display = kind === "item" ? "" : "none";
  };
  // Ô chọn xem được TOÀN BỘ danh sách (#122): server trả theo trang (offset/limit/total), nút
  // "Tải thêm" nối dần tới hết — không còn cắt cứng 30/100 dòng; lọc thêm theo loại item_type.
  let timer = null;
  let seq = 0;        // chỉ vẽ kết quả của lần tìm MỚI NHẤT (lần cũ về muộn không được đè)
  let offset = 0;     // số dòng đã tải của danh sách đang xem
  let total = 0;
  let typesFilled = false;
  const pickHtml = (r) => '<button type="button" class="pick" data-id="' + r.id + '" data-name="' + esc(r.name) + '">' +
    esc(r.name) + ' <span class="muted">#' + r.id + " · " + esc(r.label) + "</span></button>";
  const paintMore = () => {
    $("#bgMore").innerHTML = !total ? "" : (offset < total
      ? '<button type="button" class="btn btn-sm" id="bgMoreBtn">Tải thêm (' + fmt(offset) + "/" + fmt(total) + ")</button>"
      : '<span class="muted">đã hiện hết ' + fmt(total) + " dòng</span>");
  };
  const fillTypes = (types) => {
    if (typesFilled || !types || !types.length) return;
    typesFilled = true;
    const all = types.reduce((s, t) => s + t.count, 0);
    $("#bgType").innerHTML = '<option value="">Tất cả loại (' + fmt(all) + ")</option>" +
      types.map((t) => '<option value="' + t.type + '">' + esc(t.label) + " (" + fmt(t.count) + ")</option>").join("");
  };
  const search = async (more) => {
    const my = ++seq;
    if (!more) offset = 0;
    const kind = $("#bgKind").value;
    const out = await api("/api/catalog?kind=" + kind + "&q=" + encodeURIComponent($("#bgSearch").value.trim()) +
      "&type=" + encodeURIComponent(kind === "item" ? $("#bgType").value : "") + "&offset=" + offset + "&limit=50");
    if (my !== seq || !$("#bgResults")) return;
    fillTypes(out.types);
    total = out.total;
    offset = out.offset + out.rows.length;
    if ($("#bgAll").checked) showChosen();
    const html = out.rows.map(pickHtml).join("");
    if (more) $("#bgResults").insertAdjacentHTML("beforeend", html);
    else $("#bgResults").innerHTML = html || '<span class="muted">không có kết quả</span>';
    paintMore();
  };
  $("#bgResults").addEventListener("click", (ev) => {
    const b = ev.target.closest(".pick");
    if (!b) return;
    const kind = $("#bgKind").value;
    const id = Number(b.dataset.id);
    // Bấm vào mục đã có thì thôi (không nhân đôi chip) — bỏ bằng nút × trên chip.
    if (!chosen.some((x) => x.kind === kind && x.id === id)) {
      const common = Number($("#bgAmount").value);
      chosen.push({
        kind, id, name: b.dataset.name,
        amount: kind === "hero" ? 1 : (Number.isFinite(common) && common ? common : 1),
      });
    }
    showChosen();
  });
  // Ô số lượng RIÊNG của từng chip.
  $("#bgChosen").addEventListener("input", (ev) => {
    const i = Number(ev.target.dataset.qty);
    if (ev.target.dataset.qty === undefined || !chosen[i]) return;
    chosen[i].amount = Number(ev.target.value);
  });
  $("#bgChosen").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-rm]");
    if (!b) return;
    chosen.splice(Number(b.dataset.rm), 1);
    showChosen();
  });
  $("#bgMore").addEventListener("click", (ev) => {
    if (ev.target.id !== "bgMoreBtn") return;
    ev.target.disabled = true;
    search(true).catch(() => {});
  });
  $("#bgSearch").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => search().catch(() => {}), 250); });
  // Đổi loại/khoá/Tải thêm KHÔNG xoá danh sách đã chọn (#149) — mỗi chip mang loại của chính nó.
  $("#bgKind").addEventListener("change", () => { syncKind(); search().catch(() => {}); });
  $("#bgType").addEventListener("change", () => { search().catch(() => {}); });
  $("#bgAll").addEventListener("change", showChosen);
  showChosen(); syncKind(); search().catch(() => {});
}

function openBan(acc) {
  if (!guardWrite()) return;
  openModal({
    title: "Khoá tài khoản " + accPlain(acc),
    danger: true,
    okLabel: "Khoá tài khoản",
    body: '<div class="field"><label for="banReason">Lý do (bắt buộc)</label>' +
      '<textarea id="banReason" placeholder="vd: gian lận nạp thẻ"></textarea></div>' +
      '<div class="field"><label for="banDays">Thời hạn (ngày)</label>' +
      '<input type="number" id="banDays" min="1" max="36500" value="7"></div>',
    onOk: async () => {
      const reason = $("#banReason").value.trim();
      const days = Number($("#banDays").value);
      const out = await api("/api/accounts/" + acc.id + "/ban", { method: "POST", body: { reason, days } });
      toast("Đã khoá " + accPlain(acc) + " đến " + dt(out.account.banned_until));
      await loadAccountDetail(acc.id);
      await loadAccountList();
    },
  });
}

function openUnban(acc) {
  if (!guardWrite()) return;
  openModal({
    title: "Mở khoá tài khoản " + accPlain(acc),
    okLabel: "Mở khoá",
    body: '<div class="field"><label for="unbanReason">Lý do (bắt buộc)</label>' +
      '<textarea id="unbanReason" placeholder="vd: đã xác minh lại, khoá nhầm"></textarea></div>',
    onOk: async () => {
      const reason = $("#unbanReason").value.trim();
      await api("/api/accounts/" + acc.id + "/unban", { method: "POST", body: { reason } });
      toast("Đã mở khoá " + accPlain(acc));
      await loadAccountDetail(acc.id);
      await loadAccountList();
    },
  });
}

// T153: bật/tắt TESTER — lý do bắt buộc (≥ 3 ký tự, server cũng kiểm), ghi nhật ký GM.
function openTester(acc) {
  if (!guardWrite()) return;
  const on = !acc.is_tester;
  openModal({
    title: (on ? "Bật" : "Tắt") + " TESTER cho " + accPlain(acc),
    okLabel: on ? "Bật TESTER" : "Tắt TESTER",
    body: '<div class="field"><label for="testerReason">Lý do (bắt buộc)</label>' +
      '<textarea id="testerReason" placeholder="vd: kiểm server đóng trước khi mở cho người chơi"></textarea></div>',
    onOk: async () => {
      const reason = $("#testerReason").value.trim();
      await api("/api/accounts/" + acc.id + "/tester", { method: "POST", body: { value: on, reason } });
      toast((on ? "Đã bật" : "Đã tắt") + " TESTER cho " + accPlain(acc));
      await loadAccountDetail(acc.id);
      await loadAccountList();
    },
  });
}

function openResetPassword(acc) {
  if (!guardWrite()) return;
  openModal({
    title: "Đặt lại mật khẩu " + accPlain(acc),
    okLabel: "Đặt lại",
    body: '<div class="field"><label for="pwdNew">Mật khẩu mới (tối thiểu 4 ký tự)</label>' +
      '<input type="text" id="pwdNew" autocomplete="off" placeholder="mật khẩu mới"></div>' +
      '<div class="field"><label for="pwdReason">Lý do (bắt buộc)</label>' +
      '<textarea id="pwdReason" placeholder="vd: người chơi quên mật khẩu, đã xác minh"></textarea></div>',
    onOk: async () => {
      const password = $("#pwdNew").value;
      const reason = $("#pwdReason").value.trim();
      await api("/api/accounts/" + acc.id + "/password", { method: "POST", body: { password, reason } });
      toast("Đã đặt lại mật khẩu cho " + accPlain(acc));
    },
  });
}

// ---------- Tiền & Thể lực ----------
async function pageWallet(meta, keep) {
  const st = state.wallet;
  $("#content").innerHTML = head(meta) +
    '<div class="card"><h3>1. Chọn nhân vật</h3>' +
      '<p class="card-sub">Tìm theo tên nhân vật, ID hoặc tên đăng nhập. Server lọc ở thanh trên.</p>' +
      '<div class="toolbar"><div class="field grow"><label for="walQ">Từ khoá</label>' +
        '<input type="search" id="walQ" value="' + esc(st.q) + '" placeholder="tên nhân vật, ID hoặc tên đăng nhập"></div>' +
        '<button type="button" class="btn btn-primary" id="walSearch">Tìm</button></div>' +
      '<div id="walList"><div class="empty">Đang tải…</div></div></div>' +
    '<div id="walDetail"></div>';
  $("#walSearch").addEventListener("click", () => { st.q = $("#walQ").value.trim(); loadWalletList(); });
  $("#walQ").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#walSearch").click(); });
  if (!keep) st.char = null;
  await loadWalletList();
  if (st.char) await loadWalletChar(st.char.id);
}

async function loadWalletList() {
  const st = state.wallet;
  const box = $("#walList");
  if (!box) return;
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const data = await api("/api/characters?q=" + encodeURIComponent(st.q) + "&server_id=" + state.serverId + "&limit=30");
  st.list = data.characters;
  if (!st.list.length) {
    box.innerHTML = '<div class="empty">Không tìm thấy nhân vật nào khớp “' + esc(st.q) + "”.</div>";
    return;
  }
  box.innerHTML = '<div class="table-wrap"><table><thead><tr>' +
    "<th>ID</th><th>Nhân vật</th><th>Server</th><th class=\"num\">Cấp</th><th class=\"num\">VIP</th>" +
    "<th class=\"num\">Vàng</th><th class=\"num\">Kim cương</th><th class=\"num\">Thể lực</th><th></th>" +
    "</tr></thead><tbody>" +
    st.list.map((c) =>
      '<tr class="selectable" data-id="' + c.id + '"><td class="num">' + c.id + "</td><td><b>" + esc(c.name) +
      '</b><br><span class="muted mono">' + userText(c) + "</span></td><td>" + esc(c.server_name) +
      '</td><td class="num">' + c.level + '</td><td class="num">' + c.vip_lv + '</td><td class="num">' + fmt(c.gold) +
      '</td><td class="num">' + fmt(c.stone) + '</td><td class="num">' + fmt(c.sp) + "</td>" +
      '<td><button type="button" class="btn btn-sm" data-pick="' + c.id + '">Chọn</button></td></tr>'
    ).join("") + "</tbody></table></div>";
  $$("#walList [data-pick]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    loadWalletChar(Number(b.dataset.pick));
  }));
  $$("#walList tbody tr").forEach((tr) => tr.addEventListener("click", () => loadWalletChar(Number(tr.dataset.id))));
}

async function loadWalletChar(id) {
  const st = state.wallet;
  const box = $("#walDetail");
  if (!box) return;
  const data = await api("/api/characters/" + id);
  st.char = data.character;
  st.limits = data.limits;
  const c = data.character;
  box.innerHTML = '<div class="card"><h3>2. Cộng / trừ chỉ số</h3>' +
    '<p class="card-sub">' + esc(c.name) + " · " + esc(c.server_name) + " · tài khoản " + userText(c) +
    ". Nhập số âm để trừ. Bắt buộc nhập lý do — mọi thay đổi được ghi vào lịch sử (ledger + nhật ký GM).</p>" +
    '<div class="kv-grid">' +
      '<div class="kv"><span>Cấp</span><b>' + c.level + "</b></div>" +
      '<div class="kv"><span>VIP</span><b>' + c.vip_lv + "</b></div>" +
      '<div class="kv"><span>Vàng</span><b>' + fmt(c.gold) + "</b></div>" +
      '<div class="kv"><span>Kim cương</span><b>' + fmt(c.stone) + "</b></div>" +
      '<div class="kv"><span>Thể lực</span><b>' + fmt(c.sp) + "</b></div>" +
      // #160: điểm kỹ năng đang có (vượt trần hồi tự động vẫn hiện đúng số).
      '<div class="kv"><span>Điểm kỹ năng</span><b>' + fmt(c.skill_pts) + "</b></div>" +
      '<div class="kv"><span>Trạng thái</span><b>' + (c.online
        ? badge("Đang online — thay đổi sẽ xếp hàng", "admin")
        : badge("Offline — ghi trực tiếp", "ok")) + "</b></div>" +
    "</div>" +
    '<p class="card-sub" id="walOnlineNote" style="margin-top:8px">' + (c.online
      ? "Nhân vật đang có phiên chơi: thay đổi được ghi vào hàng đợi và game server áp dụng vào state đang chạy, tránh bị lệnh kế tiếp của người chơi ghi đè."
      : "Nhân vật không có phiên chơi: thay đổi được ghi thẳng vào DB trong cùng transaction với ledger và nhật ký GM.") + "</p>" +
    '<div id="walPending"></div>' +
    '<div class="section-label">Thay đổi</div>' +
    '<div class="field-row">' +
      '<div class="field"><label for="dGold">Vàng (Δ)</label><input type="number" id="dGold" value="0" step="1"></div>' +
      '<div class="field"><label for="dStone">Kim cương (Δ)</label><input type="number" id="dStone" value="0" step="1"></div>' +
      '<div class="field"><label for="dSp">Thể lực (Δ)</label><input type="number" id="dSp" value="0" step="1"></div>' +
      '<div class="field"><label for="dVip">VIP (Δ, tối đa ' + st.limits.vip + ')</label><input type="number" id="dVip" value="0" step="1"></div>' +
      '<div class="field"><label for="dLevel">Cấp (Δ, 1–' + st.limits.level + ')</label><input type="number" id="dLevel" value="0" step="1"></div>' +
      // #160: điểm kỹ năng — trần ở đây chỉ là sentinel chống gõ nhầm, không phải trần game.
      '<div class="field"><label for="dSkill">Điểm kỹ năng (Δ, tối đa ' + st.limits.skill + ')</label><input type="number" id="dSkill" value="0" step="1"></div>' +
    "</div>" +
    '<div class="field" style="margin-top:10px"><label for="dReason">Lý do (bắt buộc)</label>' +
      '<textarea id="dReason" placeholder="vd: đền bù lỗi mất vật phẩm ngày 12/11"></textarea></div>' +
    '<div class="toolbar" style="margin-top:10px"><button type="button" class="btn btn-primary" id="doAdjust"' +
      (canWrite() ? "" : " disabled") + ">Thực hiện thay đổi</button>" +
      '<button type="button" class="btn" id="resetAdjust">Xoá số đã nhập</button></div>' +
    '<p class="form-ok" id="adjustMsg"></p>' +
    "</div>";

  $("#resetAdjust").addEventListener("click", () => loadWalletChar(c.id));
  $("#doAdjust").addEventListener("click", () => submitAdjust(c.id));
  await loadWalletPending(c.id);
}

async function loadWalletPending(id) {
  const box = $("#walPending");
  if (!box) return;
  const data = await api("/api/pending?character_id=" + id + "&limit=10");
  if (!data.rows.length) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = '<div class="section-label">Thay đổi xếp hàng cho nhân vật đang online</div>' +
    '<div class="table-wrap"><table><thead><tr><th>#</th><th>Loại</th><th class="num">Δ</th>' +
    "<th>Trạng thái</th><th>Lý do</th><th>Tạo lúc</th></tr></thead><tbody>" +
    data.rows.map((r) =>
      '<tr><td class="num">' + r.id + "</td><td>" + esc(KIND_LABEL[r.kind] || r.kind) + '</td><td class="num">' +
      (r.delta > 0 ? "+" : "") + fmt(r.delta) + '</td><td>' +
      (r.status === "pending" ? badge("chờ áp dụng", "admin") : r.status === "applied" ? badge("đã áp dụng", "ok") : badge("bị từ chối", "bad")) +
      '</td><td class="reason">' + esc(r.reason) + '</td><td class="nowrap">' + dt(r.created_at) + "</td></tr>"
    ).join("") + "</tbody></table></div>";
}

async function submitAdjust(id) {
  if (!guardWrite()) return;
  const body = {
    gold: Number($("#dGold").value || 0),
    stone: Number($("#dStone").value || 0),
    sp: Number($("#dSp").value || 0),
    vip: Number($("#dVip").value || 0),
    level: Number($("#dLevel").value || 0),
    skill: Number($("#dSkill").value || 0),
    reason: $("#dReason").value.trim(),
  };
  if (!body.reason) return toast("Bắt buộc nhập lý do", true);
  if (![body.gold, body.stone, body.sp, body.vip, body.level, body.skill].some((v) => v !== 0)) {
    return toast("Chưa nhập thay đổi nào", true);
  }
  const btn = $("#doAdjust");
  btn.disabled = true;
  try {
    const out = await api("/api/characters/" + id + "/adjust", { method: "POST", body });
    const msg = out.changes.map((ch) =>
      ch.label + ": " + (ch.delta > 0 ? "+" : "") + fmt(ch.delta) + " → " + fmt(ch.after)).join(" · ");
    const queued = out.mode === "queued";
    toast((queued ? "Đã xếp hàng cho " : "Đã cập nhật ") + out.character.name + " — " + msg);
    await loadWalletChar(id);
    await loadWalletList();
    const ok = $("#adjustMsg");
    if (ok) {
      ok.textContent = queued
        ? "Nhân vật đang online: đã xếp hàng " + out.changes.length + " thay đổi (nhật ký GM #" + out.audit.id +
          ") — game server áp dụng vào state đang chạy rồi tự ghi DB + ledger: " + msg
        : "Đã ghi " + out.changes.length + " dòng lịch sử (nhật ký GM #" + out.audit.id + "): " + msg;
    }
  } catch (e) {
    toast(e.message, true);
  } finally {
    btn.disabled = false;
  }
}

// ---------- Lịch sử ----------
const HISTORY_TABS = [
  ["ledger", "Tiền tệ (ledger)"],
  ["audit", "Nhật ký GM"],
  ["errors", "Lỗi hệ thống"],
];

async function pageHistory(meta, keep) {
  const st = state.history;
  if (!st.facets) st.facets = await api("/api/facets");
  if (!keep) st.offset = 0;
  const f = st.facets;
  const opts = (list, current) => list.map((v) =>
    '<option value="' + esc(v) + '"' + (v === current ? " selected" : "") + ">" + esc(v) + "</option>").join("");

  $("#content").innerHTML = head(meta) +
    '<div class="card">' +
      '<div class="tabs">' + HISTORY_TABS.map((t) =>
        '<button type="button" class="tab' + (st.tab === t[0] ? " active" : "") + '" data-tab="' + t[0] + '">' +
        esc(t[1]) + "</button>").join("") + "</div>" +
      // J71 #147: nói rõ cửa sổ lưu của bảng ledger (bộ dọn 04:00 xoá theo lô). Nhật ký GM và
      // admin_audit_log KHÔNG BAO GIỜ bị dọn.
      '<p class="card-sub">Lịch sử dữ liệu: <b>Tiền tệ giữ 90 ngày, exp giữ 14 ngày</b>; nhật ký GM giữ vĩnh viễn. ' +
      "Bộ dọn chạy 04:00 hằng ngày, xoá theo lô 5000 dòng.</p>" +
      '<div id="histFilters"></div>' +
      '<div id="histRows"><div class="empty">Đang tải…</div></div>' +
      '<div class="pager" id="histPager"></div>' +
    "</div>";

  $$("#content .tab").forEach((b) => b.addEventListener("click", () => {
    st.tab = b.dataset.tab; st.offset = 0; pageHistory(meta, true);
  }));

  const filters = $("#histFilters");
  if (st.tab === "ledger") {
    filters.innerHTML = '<div class="toolbar">' +
      '<div class="field"><label for="fChar">ID</label><input type="number" id="fChar" style="width:130px"></div>' +
      '<div class="field"><label for="fKind">Loại</label><select id="fKind"><option value="">Tất cả</option>' + opts(f.kinds) + "</select></div>" +
      '<div class="field"><label for="fCmd">Lệnh</label><select id="fCmd"><option value="">Tất cả</option>' + opts(f.cmds) + "</select></div>" +
      '<div class="field"><label for="fSource">Nguồn</label><select id="fSource"><option value="">Tất cả</option>' + opts(f.sources) + "</select></div>" +
      '<div class="field"><label for="fFrom">Từ</label><input type="datetime-local" id="fFrom"></div>' +
      '<div class="field"><label for="fTo">Đến</label><input type="datetime-local" id="fTo"></div>' +
      '<button type="button" class="btn btn-primary" id="fApply">Lọc</button></div>';
  } else if (st.tab === "audit") {
    filters.innerHTML = '<div class="toolbar">' +
      '<div class="field"><label for="aAdmin">Quản trị viên</label><input type="text" id="aAdmin" style="width:150px"></div>' +
      '<div class="field"><label for="aAction">Hành động</label><select id="aAction"><option value="">Tất cả</option>' + opts(f.actions) + "</select></div>" +
      '<div class="field"><label for="aTarget">ID đối tượng</label><input type="number" id="aTarget" style="width:130px"></div>' +
      '<div class="field"><label for="aFrom">Từ</label><input type="datetime-local" id="aFrom"></div>' +
      '<div class="field"><label for="aTo">Đến</label><input type="datetime-local" id="aTo"></div>' +
      '<button type="button" class="btn btn-primary" id="fApply">Lọc</button></div>';
  } else {
    filters.innerHTML = '<div class="toolbar">' +
      '<div class="field grow"><label for="eQ">Nội dung lỗi</label><input type="search" id="eQ"></div>' +
      '<div class="field"><label for="eCmd">Lệnh</label><input type="text" id="eCmd" style="width:150px"></div>' +
      '<div class="field"><label for="eChar">ID</label><input type="number" id="eChar" style="width:130px"></div>' +
      '<div class="field"><label for="eFrom">Từ</label><input type="datetime-local" id="eFrom"></div>' +
      '<div class="field"><label for="eTo">Đến</label><input type="datetime-local" id="eTo"></div>' +
      '<button type="button" class="btn btn-primary" id="fApply">Lọc</button></div>';
  }
  $("#fApply").addEventListener("click", () => { st.offset = 0; loadHistory(); });
  await loadHistory();
}

function historyQuery() {
  const st = state.history;
  const p = new URLSearchParams();
  p.set("limit", String(st.limit));
  p.set("offset", String(st.offset));
  const v = (id) => { const el = $("#" + id); return el ? el.value.trim() : ""; };
  if (st.tab === "ledger") {
    if (v("fChar")) p.set("character_id", v("fChar"));
    if (v("fKind")) p.set("kind", v("fKind"));
    if (v("fCmd")) p.set("cmd", v("fCmd"));
    if (v("fSource")) p.set("source", v("fSource"));
    if (toIso(v("fFrom"))) p.set("from", toIso(v("fFrom")));
    if (toIso(v("fTo"))) p.set("to", toIso(v("fTo")));
    if (state.serverId) p.set("server_id", String(state.serverId));
  } else if (st.tab === "audit") {
    if (v("aAdmin")) p.set("admin", v("aAdmin"));
    if (v("aAction")) p.set("action", v("aAction"));
    if (v("aTarget")) p.set("target_id", v("aTarget"));
    if (toIso(v("aFrom"))) p.set("from", toIso(v("aFrom")));
    if (toIso(v("aTo"))) p.set("to", toIso(v("aTo")));
  } else {
    if (v("eQ")) p.set("q", v("eQ"));
    if (v("eCmd")) p.set("cmd", v("eCmd"));
    if (v("eChar")) p.set("character_id", v("eChar"));
    if (toIso(v("eFrom"))) p.set("from", toIso(v("eFrom")));
    if (toIso(v("eTo"))) p.set("to", toIso(v("eTo")));
  }
  return p.toString();
}

async function loadHistory() {
  const st = state.history;
  const box = $("#histRows");
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const path = st.tab === "ledger" ? "/api/ledger" : st.tab === "audit" ? "/api/audit" : "/api/errors";
  const data = await api(path + "?" + historyQuery());
  st.rows = data.rows;
  st.total = data.total;
  if (!data.rows.length) {
    box.innerHTML = '<div class="empty">Không có bản ghi nào khớp bộ lọc.</div>';
  } else if (st.tab === "ledger") {
    box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Thời gian</th><th>Nhân vật</th>' +
      '<th>Lệnh</th><th>Loại</th><th class="num">Δ</th><th class="num">Trước</th><th class="num">Sau</th>' +
      "<th>Nguồn</th><th>Lý do</th></tr></thead><tbody>" +
      data.rows.map((r) =>
        "<tr><td class=\"nowrap\">" + dt(r.ts) + "</td><td>" + esc(r.character_name) +
        '<br><span class="muted mono">' + userText(r) + " · " + esc(r.server_name.split(" ")[0]) + "</span></td>" +
        '<td class="mono">' + esc(r.cmd) + '</td><td title="' + esc(r.kind) + '">' +
        esc(KIND_LABEL[r.kind] || r.kind) + "</td>" +
        '<td class="num">' + (r.delta > 0 ? '<span class="badge delta-up">+' + fmt(r.delta) + "</span>" : '<span class="badge delta-down">' + fmt(r.delta) + "</span>") + "</td>" +
        '<td class="num">' + fmt(r.before) + '</td><td class="num">' + fmt(r.after) + "</td>" +
        "<td>" + (r.source === "admin" ? badge("admin", "admin") : badge(r.source)) +
        (r.admin_username ? '<br><span class="muted mono">' + esc(r.admin_username) + "</span>" : "") + "</td>" +
        '<td class="reason">' + esc((r.params && r.params.reason) || "—") + "</td></tr>"
      ).join("") + "</tbody></table></div>";
  } else if (st.tab === "audit") {
    box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Thời gian</th><th>Quản trị viên</th>' +
      "<th>Hành động</th><th>Đối tượng</th><th>Trước</th><th>Sau</th><th>Lý do</th><th>IP</th></tr></thead><tbody>" +
      data.rows.map((r) =>
        '<tr><td class="nowrap">' + dt(r.ts) + "</td><td>" +
        (r.actor === "system" ? "system" : esc(r.admin_username || "—")) +
        '<br><span class="muted">' + esc(r.actor === "system" ? "tự động" : (r.admin_role || "")) + "</span></td>" +
        '<td class="mono">' + esc(r.action) + "</td>" +
        '<td class="nowrap">' + esc(r.target_type || "—") + " #" + esc(r.target_id === null ? "—" : r.target_id) + "</td>" +
        '<td class="json">' + shortJson(r.before) + '</td><td class="json">' + shortJson(r.after) + "</td>" +
        '<td class="reason">' + esc(r.reason || "—") + '</td><td class="mono nowrap">' + esc(r.ip || "—") + "</td></tr>"
      ).join("") + "</tbody></table></div>";
  } else {
    box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Thời gian</th><th>Lệnh</th>' +
      "<th>Nhân vật</th><th>Thông điệp</th><th>Params / stack</th></tr></thead><tbody>" +
      data.rows.map((r) =>
        '<tr><td class="nowrap">' + dt(r.ts) + '</td><td class="mono">' + esc(r.cmd || "—") + "</td>" +
        "<td>" + (r.character_name ? esc(r.character_name) + ' <span class="muted mono">#' + r.character_id + "</span>" : '<span class="muted">—</span>') + "</td>" +
        '<td class="reason">' + esc(r.message || "—") + "</td>" +
        "<td>" + shortJson(r.params, 60) + '<details><summary class="muted">stack</summary><div class="mono">' +
        esc((r.stack || "").split("\n").slice(0, 6).join("\n")) + "</div></details></td></tr>"
      ).join("") + "</tbody></table></div>";
  }
  const page = Math.floor(st.offset / st.limit) + 1;
  const pages = Math.max(1, Math.ceil(st.total / st.limit));
  const pager = $("#histPager");
  pager.innerHTML = "<span>Tổng " + fmt(st.total) + " bản ghi · trang " + page + "/" + pages + "</span>" +
    '<button type="button" class="btn btn-sm" id="pgPrev"' + (st.offset <= 0 ? " disabled" : "") + ">Trước</button>" +
    '<button type="button" class="btn btn-sm" id="pgNext"' + (st.offset + st.limit >= st.total ? " disabled" : "") + ">Sau</button>";
  const prev = $("#pgPrev");
  const next = $("#pgNext");
  if (prev) prev.addEventListener("click", () => { st.offset = Math.max(0, st.offset - st.limit); loadHistory(); });
  if (next) next.addEventListener("click", () => { st.offset += st.limit; loadHistory(); });
}

// ---------- boot ----------
async function boot() {
  try {
    const b = await api("/api/bootstrap");
    state.admin = b.admin;
    state.canWrite = !!b.can_write;
    state.servers = b.servers;
    $("#whoami").innerHTML = "<b>" + esc(b.admin.username) + "</b> · " + esc(b.admin.role);
    fillServerSelect();
    $("#loginView").classList.add("hidden");
    $("#appView").classList.remove("hidden");
    renderNav();
    await route();
  } catch (e) {
    if (e.status === 401) return showLogin();
    showLogin();
    $("#loginError").textContent = e.message;
  }
}

$("#logoutBtn").addEventListener("click", async () => {
  try { await fetch("/api/logout", { method: "POST", credentials: "same-origin" }); } catch (e) { /* ignore */ }
  state.admin = null;
  state.canWrite = false;
  showLogin();
});

window.addEventListener("hashchange", () => route());

// ---------- ô chọn có tìm kiếm: mọi <select> > 15 lựa chọn (kể cả select tạo động) ----------
// Gõ tên hoặc #id ⇒ ẩn option không khớp (không phân biệt hoa thường/dấu); option đang chọn luôn hiện.
// Enter ⇒ chọn option khớp đầu tiên và bắn 'change'.
const SEL_SEARCH_MIN = 15;
function foldVi(s) {
  return String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase();
}
function selMatches(opt, q) {
  if (!q) return true;
  if (q.charAt(0) === "#") return String(opt.value) === q.slice(1).trim();
  return foldVi(opt.textContent).indexOf(q) !== -1;
}
function filterSelect(sel) {
  const q = foldVi(sel._searchBox ? sel._searchBox.value : "").trim();
  for (const opt of sel.options) opt.hidden = !(opt.selected || selMatches(opt, q));
}
function enhanceSelect(sel) {
  if (!sel || sel.tagName !== "SELECT" || sel.dataset.searchable || sel.multiple) return;
  if (sel.options.length <= SEL_SEARCH_MIN || !sel.parentNode) return;
  const box = document.createElement("input");
  box.type = "search";
  box.className = "sel-search";
  box.placeholder = "tìm tên hoặc #id";
  box.autocomplete = "off";
  box.addEventListener("input", () => filterSelect(sel));
  box.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = foldVi(box.value).trim();
    if (!q) return;
    const hit = Array.prototype.find.call(sel.options, (o) => !o.disabled && selMatches(o, q));
    if (!hit) return;
    sel.value = hit.value;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  });
  sel.parentNode.insertBefore(box, sel);
  sel._searchBox = box;
  sel.dataset.searchable = "1";
  filterSelect(sel);
}
function scanSelects(root) {
  if (root.tagName === "SELECT") enhanceSelect(root);
  else if (root.querySelectorAll) root.querySelectorAll("select").forEach(enhanceSelect);
}
(function injectSelSearchStyle() {
  const st = document.createElement("style");
  st.id = "sel-search-style";
  st.textContent =
    ".sel-search{display:inline-block;width:150px;margin:0 6px 0 0;vertical-align:middle;background:#0c1620;" +
    "color:var(--text);border:1px solid #24344a;border-radius:6px;padding:6px 8px;font:inherit;font-size:12.5px;outline:none}" +
    ".sel-search:focus{border-color:var(--accent)}" +
    ".field .sel-search{display:block;width:100%;margin:0 0 4px}";
  document.head.appendChild(st);
})();
new MutationObserver((records) => {
  const touched = new Set();
  for (const r of records) {
    if (r.type !== "childList") continue;
    if (r.target.tagName === "SELECT") touched.add(r.target);
    for (const n of r.removedNodes) {
      if (n.nodeType === 1 && n.tagName === "SELECT" && n._searchBox && !n.isConnected) n._searchBox.remove();
    }
    for (const n of r.addedNodes) if (n.nodeType === 1) scanSelects(n);
  }
  for (const sel of touched) {
    if (!sel.isConnected) continue;
    if (sel._searchBox) filterSelect(sel); else enhanceSelect(sel);
  }
}).observe(document.body, { childList: true, subtree: true });
scanSelects(document.body);

boot();
