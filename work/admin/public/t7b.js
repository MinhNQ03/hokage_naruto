// GM console — các trang của T7b: Hộp thư & Vật phẩm, Giftcode, Thông báo, Đóng/mở server, Chu kỳ,
// Nạp & các gói, Quà Battle Pass, Thiết lập GM.
//
// Chỉ là DOM thuần + fetch tới /api/* (không framework, không CDN). Dùng lại helper của app.js
// (esc, fmt, dt, badge, toast, api, openModal, guardWrite, canWrite, state) — app.js nạp SAU file này
// nên các hàm ở đây chỉ được GỌI lúc người dùng bấm/chuyển trang, khi mọi thứ đã có.
"use strict";

// Cây Chu kỳ (trang admin): Thẻ (theo meta.cards) > Nhóm (tên = phần trước ";") > sự kiện (idx = chỉ số trong rows).
// Kind không có trong meta.kinds ⇒ thẻ 99. Trong nhóm: sort giảm dần, rồi id tăng; nhóm xếp theo lần xuất hiện đầu tiên.
// Hàm thuần (không đụng DOM) để test bằng node.
function groupEvents(rows, meta) {
  const cardOfKind = new Map(((meta && meta.kinds) || []).map((k) => [Number(k.kind), Number(k.card)]));
  const cards = ((meta && meta.cards) || []).map((c) => ({ card: Number(c.card), title: String(c.title || ""), groups: [] }));
  const byCard = new Map(cards.map((c) => [c.card, c]));
  const order = rows.map((e, i) => i).sort((a, b) =>
    ((Number(rows[b].sort) || 0) - (Number(rows[a].sort) || 0)) || ((Number(rows[a].id) || 0) - (Number(rows[b].id) || 0)) || (a - b));
  for (const i of order) {
    const e = rows[i];
    const cNum = cardOfKind.has(Number(e.kind)) ? cardOfKind.get(Number(e.kind)) : 99;
    if (!byCard.has(cNum)) { const extra = { card: cNum, title: "Khác", groups: [] }; byCard.set(cNum, extra); cards.push(extra); }
    const card = byCard.get(cNum);
    const name = String(e.title || "").split(";")[0].trim();
    let g = card.groups.find((x) => x.name === name);
    if (!g) { g = { name, idx: [] }; card.groups.push(g); }
    g.idx.push(i);
  }
  return cards;
}

// T48: bảo đảm select luôn có option giá trị hiện tại. Thiếu thì thêm mục makeItem(cur) (vd kind tự do của thẻ 99
// không nằm trong meta.kinds). Trả về mảng MỚI, không sửa items. cur rỗng/undefined ⇒ không thêm.
function ensureOption(items, cur, makeItem) {
  if (cur === undefined || cur === null || cur === "") return items.slice();
  const key = String(cur);
  if (items.some((it) => String(it.value) === key)) return items.slice();
  return items.concat([makeItem(cur)]);
}
// T48: giá trị an toàn của select: rỗng hoặc không khớp option nào ⇒ giữ fallback (giá trị cũ của dòng), không đọc mù.
function selectValue(sel, fallback) {
  if (!sel || sel.value === "" || ![...sel.options].some((o) => o.value === sel.value)) return fallback;
  return sel.value;
}
// T48: vẽ <option> từ [{value,label}] (label đã escape sẵn), đánh dấu selected theo cur.
function optionsOf(items, cur) {
  return items.map((o) => '<option value="' + esc(String(o.value)) + '"' + (String(o.value) === String(cur) ? " selected" : "") + ">" + o.label + "</option>").join("");
}

// 18/11: ô "Giá gói tối thiểu ($)" của Single Recharge (types 14) ⇒ pack_usd (+ pack_days giữ/mặc định 30).
// Không có ô (types khác) ⇒ {} — server PRESERVED_KEYS vẫn giữ giá trị cũ cùng id.
function packOf(box, ty, e) {
  const el = box.querySelector(".cyc-pack");
  if (Number(ty) !== 14 || !el) return {};
  const v = Number(String(el.value).replace(",", "."));
  return v > 0 ? { pack_usd: Math.round(v * 100) / 100, pack_days: Number(e && e.pack_days) || 30 } : {};
}

// Gộp giá trị đang nhập trên form (edited = collect()) vào rows; trường không có trên form giữ nguyên từ rows gốc.
function mergeEdited(rows, edited) {
  return edited.map((e, i) => Object.assign({}, rows[i] || {}, e));
}

// Bỏ các dòng có chỉ số trong idxList (chỉ số lạ/trùng thì bỏ qua); trả về mảng MỚI, không sửa rows gốc.
function removeByIdx(rows, idxList) {
  const drop = new Set((idxList || []).map(Number));
  return rows.filter((_, i) => !drop.has(i));
}

// Trạng thái mở/đóng của cây Chu kỳ (localStorage "cycOpen"); lỗi storage thì bỏ qua, cây vẫn chạy.
function loadCycOpen() {
  try { return new Set(JSON.parse(localStorage.getItem("cycOpen") || "[]")); } catch (_) { return new Set(); }
}
function saveCycOpen() {
  try { localStorage.setItem("cycOpen", JSON.stringify(Array.from(CYC.open))); } catch (_) { /* không ghi được thì thôi */ }
}

// Đổi thưởng (types 15): conditions "lượt;VIP;type,item,amount-type,item,amount" — đúng luật ở
// work/server/events_schema.js (types 15). Hai hàm này thuần (không đụng DOM) để test bằng node.
function exchangeParse(str) {
  const parts = String(str == null ? "" : str).split(";");
  const times = parseInt(parts[0], 10);
  const vip = parseInt(parts[1], 10);
  const items = [];
  String(parts[2] || "").split("-").forEach((seg) => {
    const f = seg.split(",").map((x) => parseInt(x.trim(), 10));
    if (f.length === 3 && f.every((n) => Number.isFinite(n))) items.push({ type: f[0], item_id: f[1], amount: f[2] });
  });
  return { times: Number.isFinite(times) ? times : 1, vip: Number.isFinite(vip) ? vip : 0, items };
}

function exchangeBuild(obj) {
  const o = obj || {};
  const num = (v, d) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? d : Math.trunc(Number(v)));
  const items = (o.items || []).map((r) => [num(r.type, 0), num(r.item_id, 0), num(r.amount, 0)].join(","));
  return num(o.times, 1) + ";" + num(o.vip, 0) + ";" + items.join("-");
}

// ---------- T47: nhóm Đổi thưởng (types 15) dạng BẢNG DÒNG ĐỔI — hàm thuần, test bằng node ----------
// Một nhóm đổi thưởng = phần đầu dùng chung (tên, dòng phụ, kind, chu kỳ, giờ, mô tả) + N dòng đổi; mỗi dòng
// là MỘT sự kiện (conditions = exchangeBuild({times, vip, items: cần}), rewards = nhận). Client:
// Activity.js:41-59 (tách title ";" và content "<>", đọc conditions đổi thưởng), ActiveView.js:160-180 (cùng kind
// xếp id tăng, các nhóm xếp sort giảm dần).
const exchangeTitle = (h) => String(h.name || "").trim() + (String(h.sub || "").trim() ? ";" + String(h.sub).trim() : "");

// Nhóm có ít nhất 1 sự kiện và TẤT CẢ là types 15 thì vẽ dạng bảng.
function isExchangeGroup(rows, idxList) {
  return !!(idxList && idxList.length) && idxList.every((i) => Number(rows[i].types) === 15);
}

// T48: đổi cả nhóm sang đổi thưởng (types 15). conditions đã đúng dạng "a;b;..." giữ nguyên, còn lại ⇒ "1;0;"
// (1 lượt, VIP 0, chưa có món cần). rewards giữ nguyên. Dòng ngoài idxList trả về nguyên object.
function toExchangeGroup(rows, idxList) {
  const set = new Set(idxList || []);
  return rows.map((e, i) => {
    if (!set.has(i)) return e;
    const cond = String(e.conditions == null ? "" : e.conditions);
    return Object.assign({}, e, {
      types: 15,
      conditions: /^[^;]*;[^;]*;/.test(cond) ? cond : "1;0;",
      rewards: (e.rewards || []).map((r) => Object.assign({}, r)),
    });
  });
}

// rows của một nhóm -> { header, lines } (lines theo thứ tự game: sort giảm dần, rồi id tăng).
function rowsToExchangeGroup(rows) {
  const order = rows.map((e, i) => i).sort((a, b) =>
    ((Number(rows[b].sort) || 0) - (Number(rows[a].sort) || 0)) || ((Number(rows[a].id) || 0) - (Number(rows[b].id) || 0)) || (a - b));
  const first = rows[order[0]] || {};
  const t = String(first.title || "");
  const cut = t.indexOf(";");
  const header = {
    name: (cut < 0 ? t : t.slice(0, cut)).trim(), sub: cut < 0 ? "" : t.slice(cut + 1).trim(),
    kind: Number(first.kind) || 0, cycle: String(first.cycle || "forever"), from: Number(first.from) || 0, to: Number(first.to) || 0,
    content: String(first.content || ""), sortTop: Number(first.sort) || 0,
  };
  const lines = order.map((i) => {
    const e = rows[i];
    const ex = exchangeParse(e.conditions);
    return Object.assign({ id: Number(e.id) || 0, times: ex.times, vip: ex.vip, need: ex.items, get: (e.rewards || []).map((r) => Object.assign({}, r)), why: String(e.why || ""), content: String(e.content || "") }, e.off === true ? { off: true } : {});
  });
  return { header, lines };
}

// { header, lines } -> rows (sự kiện). Dòng chưa có id nhận baseId+1, +2…; sort giảm dần theo thứ tự dòng
// (đỉnh = max(header.sortTop, n-1) để luôn >= 0). Phần đầu áp cho MỌI dòng; mô tả (content) lấy riêng từng dòng.
function exchangeGroupToRows(header, lines, baseId) {
  const top = Math.max(Number(header.sortTop) || 0, lines.length - 1);
  let next = Number(baseId) || 0;
  return lines.map((ln, i) => {
    const id = Number(ln.id) > 0 ? Number(ln.id) : ++next;
    return Object.assign({
      id, title: exchangeTitle(header), content: String(ln.content != null ? ln.content : (header.content || "")), kind: Number(header.kind), types: 15,
      conditions: exchangeBuild({ times: ln.times, vip: ln.vip, items: ln.need }), cycle: String(header.cycle || "forever"),
      why: String(ln.why || ""), from: Number(header.from) || 0, to: Number(header.to) || 0, sort: top - i,
      rewards: (ln.get || []).map((r) => Object.assign({}, r)),
    }, ln.off === true ? { off: true } : {});
  });
}

// Món "Cần" trùng (type,item_id) trong cùng một dòng = cộng dồn (Activity.js:62-76 items_count) — dấu hiệu nhập nhầm
// (100 + 200 Chìa cùng dòng = cần 300). Trả [{type,item_id,amounts:[…]}] cho từng món trùng.
function exchangeDupNeed(line) {
  const seen = new Map();
  (line.need || []).forEach((m) => {
    const k = m.type + ":" + m.item_id;
    if (!seen.has(k)) seen.set(k, { type: m.type, item_id: m.item_id, amounts: [] });
    seen.get(k).amounts.push(m.amount);
  });
  return Array.from(seen.values()).filter((x) => x.amounts.length >= 2);
}

// Tách dòng có món trùng thành nhiều dòng: dòng j lấy món thứ j của mỗi món trùng + mọi món không trùng.
// Lượt/VIP/quà nhận giữ nguyên; dòng đầu giữ id, các dòng sau id = 0 (xin id mới khi đổi ra rows).
function exchangeSplitLine(line) {
  const dups = exchangeDupNeed(line);
  if (!dups.length) return [line];
  const n = Math.max(...dups.map((d) => d.amounts.length));
  const isDup = (m) => dups.some((d) => d.type === m.type && d.item_id === m.item_id);
  const out = [];
  for (let j = 0; j < n; j++) {
    const used = new Map();
    const need = [];
    (line.need || []).forEach((m) => {
      if (!isDup(m)) { if (j === 0) need.push(Object.assign({}, m)); return; }
      const k = m.type + ":" + m.item_id;
      const c = used.get(k) || 0;
      used.set(k, c + 1);
      if (c === j) need.push(Object.assign({}, m));
    });
    out.push(Object.assign({}, line, { id: j === 0 ? line.id : 0, need, get: (line.get || []).map((r) => Object.assign({}, r)) }));
  }
  return out;
}

// Thêm 1 dòng đổi vào nhóm (idxList = chỉ số dòng của nhóm trong rows): kế thừa phần đầu, id = maxId+1, nằm CUỐI
// (sort nhỏ nhất; nếu sort nhỏ nhất đã là 0 thì cả nhóm +1 để dòng mới = 0). Trả rows MỚI.
function appendExchangeLine(rows, idxList, maxId) {
  const idx = new Set(idxList);
  const g = rowsToExchangeGroup(idxList.map((i) => rows[i]));
  const minSort = Math.min(...idxList.map((i) => Number(rows[i].sort) || 0));
  const shift = minSort <= 0 ? 1 - minSort : 0;
  const out = rows.map((e, i) => (idx.has(i) ? Object.assign({}, e, { sort: (Number(e.sort) || 0) + shift }) : e));
  const nr = exchangeGroupToRows(g.header, [{ id: 0, times: 1, vip: 0, need: [{ type: 3, item_id: 0, amount: 1000 }], get: [{ type: 3, item_id: 0, amount: 1000 }], why: "" }], Number(maxId) || 0)[0];
  nr.sort = minSort + shift - 1;
  nr.from = g.header.from; nr.to = g.header.to;
  out.push(nr);
  return out;
}

// Đổi chỗ dòng idx (chỉ số trong rows) với dòng liền trên (dir=-1) hoặc liền dưới (dir=+1) trong nhóm bằng cách
// đổi `sort`; hai dòng cùng sort thì tách ra trước. Trả rows MỚI.
function moveExchangeLine(rows, idxList, idx, dir) {
  const order = idxList.slice().sort((a, b) =>
    ((Number(rows[b].sort) || 0) - (Number(rows[a].sort) || 0)) || ((Number(rows[a].id) || 0) - (Number(rows[b].id) || 0)) || (a - b));
  const p = order.indexOf(idx);
  const q = p + dir;
  if (p < 0 || q < 0 || q >= order.length) return rows;
  const top = Math.max(...order.map((i) => Number(rows[i].sort) || 0), order.length - 1);
  const sorts = new Map(order.map((i, k) => [i, top - k]));
  const a = order[p], b = order[q];
  const sa = sorts.get(a); sorts.set(a, sorts.get(b)); sorts.set(b, sa);
  return rows.map((e, i) => (sorts.has(i) ? Object.assign({}, e, { sort: sorts.get(i) }) : e));
}

// "mô tả chính<>mô tả phụ" (Activity.js:48-53). Gộp lại: phụ rỗng thì không có "<>".
function contentSplit(s) {
  const t = String(s == null ? "" : s);
  const i = t.indexOf("<>");
  return i < 0 ? [t, ""] : [t.slice(0, i), t.slice(i + 2)];
}
function contentJoin(a, b) {
  const x = String(a || "").trim(), y = String(b || "").trim();
  return y ? x + "<>" + y : x;
}

// ID kế tiếp theo quy ước của file (giống work/admin/api/cycle.js nextIds): max id cùng kind + 1; kind chưa có thì
// kind*10^(6-số chữ số)+1 (220 -> 220001); bỏ qua id đã dùng ở bất kỳ kind nào.
function nextEventId(rows, kind) {
  const same = rows.filter((e) => Number(e.kind) === Number(kind)).map((e) => Number(e.id)).filter((n) => Number.isInteger(n) && n > 0);
  let id = same.length ? Math.max(...same) + 1 : Number(kind) * Math.pow(10, Math.max(1, 6 - String(Number(kind)).length)) + 1;
  const used = new Set(rows.map((e) => Number(e.id)));
  while (used.has(id)) id += 1;
  return id;
}

// Sự kiện đầu của nhóm mới trong một thẻ: kind = kind đầu của thẻ (meta.cards[].kinds[0]; thẻ 99 tự do ⇒ 99),
// thẻ Đổi Thưởng (kinds có types 15 trong file, card 2) ⇒ types 15; giờ từ bây giờ (làm tròn phút) đến +7 ngày.
function newGroupRow(rows, card, name, nowSec) {
  const kind = card.kinds && card.kinds.length ? card.kinds[0] : 99;
  const ex = Number(card.card) === 2;
  const from = Math.floor(nowSec / 60) * 60;
  return {
    id: nextEventId(rows, kind), title: String(name).trim() + ";Mô tả ngắn", content: "", kind, types: ex ? 15 : 5,
    conditions: ex ? exchangeBuild({ times: 1, vip: 0, items: [{ type: 3, item_id: 0, amount: 1000 }] }) : "1",
    // J164: `to` là phút CUỐI của chu kỳ ⇒ 7 ngày đúng = from + 7*86400 - 60 (validate đòi "week" là bội số 7 ngày).
    cycle: ex ? "forever" : "week", why: "", from, to: from + 7 * 86400 - 60, sort: 0,
    rewards: [{ type: 3, item_id: 0, amount: 1000 }],
  };
}

// ---------- helper dùng chung cho các trang T7b ----------
// Loại phần thưởng = numbering ActiveItem của client (xem work/admin/lib/rewards.js).
const REWARD_TYPES = [
  { type: 3, label: "Vàng" },
  { type: 4, label: "Kim cương" },
  { type: 5, label: "Thể lực" },
  { type: 6, label: "Điểm đấu trường" },
  { type: 7, label: "Điểm bóng tối" },
  { type: 8, label: "Điểm ninja" },
  { type: 1, label: "Vật phẩm", picker: true },
  { type: 2, label: "Trang bị", picker: true },
  { type: 12, label: "Bí kíp", picker: true },
];
// J166: loại quà THẺ của bảng `goods_drop` (11/12/16/17 = thẻ NGÀY, 14 = thẻ trọn đời) — dùng cho
// form "Sửa" gói/thẻ (`#rcOvDrops`, nhãn lấy từ RC_DROP_TYPES bên dưới). Thẻ trọn đời có amount 0
// trong ConfigData goods_drop 3102 nên dòng đó KHÔNG được coi là dòng rỗng khi đọc form (bỏ đi ⇒
// server lưu drops [] ⇒ người chơi mất thẻ + KC "Nhận ngay").
const CARD_DROP_TYPES = new Set([11, 12, 14, 16, 17]);

let rewardRowSeq = 0;
// type -> danh sách ĐẦY ĐỦ của bảng config (một lần cho cả trang). Ô chọn chỉ dựng option của món đang
// lưu và dựng TRỌN danh sách khi GM trỏ chuột vào/mở ô: trang Chu kỳ có ~140 dòng phần thưởng, nhồi 588
// option vào từng ô làm trang chậm thêm 2,4 s (đo ở work/admin/test/bench_select_t12l.js) — bug #122 chỉ
// cần GM với tới được món nào cũng được, không cần cả danh sách nằm sẵn trong mọi ô.
const rewardRows = {};
const rewardLoad = {};
function loadCatalog(type) {
  if (!rewardLoad[type]) {
    rewardLoad[type] = api("/api/mail/catalog?type=" + type + "&limit=1000").then((d) => {
      rewardRows[type] = d.rows;
      return d.rows;
    });
  }
  return rewardLoad[type];
}

// Một dòng trong ô chọn: "tên · #id · loại" (nhãn loại lấy từ item_type của config).
const rewardOption = (r) => '<option value="' + r.id + '">' + esc(r.name + " · #" + r.id + " · " + r.label) + "</option>";

// Dựng TOÀN BỘ danh sách cho MỘT ô chọn (giữ món đang chọn). Gọi khi GM trỏ chuột vào/focus/mở ô.
function fillRewardSelect(sel, type, keep) {
  if (!sel || sel.dataset.full) return;
  const rows = rewardRows[type];
  if (!rows) { loadCatalog(type).then(() => fillRewardSelect(sel, type, keep)).catch(() => {}); return; }
  sel.dataset.full = "1";
  const cur = String(keep || sel.value || 0);
  sel.innerHTML = '<option value="0">— chọn ' + rows.length + " món —</option>" + rows.map(rewardOption).join("");
  sel.value = cur;
}

// Một dòng phần thưởng: [loại] [chọn vật phẩm | tiền tệ: không cần] [số lượng] [xoá]
function rewardRowHtml(row, id) {
  const r = row || { type: 3, item_id: 0, amount: 1 };
  return '<div class="reward-row" data-row="' + id + '">' +
    '<select class="rw-type" data-row="' + id + '" aria-label="Loại phần thưởng">' +
    REWARD_TYPES.map((t) => '<option value="' + t.type + '"' + (Number(r.type) === t.type ? " selected" : "") + ">" + esc(t.label) + "</option>").join("") +
    "</select>" +
    '<span class="rw-pick" data-row="' + id + '"></span>' +
    '<input class="rw-amount" data-row="' + id + '" type="number" min="1" step="1" value="' + (r.amount || 1) + '" aria-label="Số lượng">' +
    '<button type="button" class="btn btn-sm rw-del" data-row="' + id + '">Xoá</button>' +
    "</div>";
}

// T31 (#177): dòng quà nào được bật Ô TÌM (gõ tên KHÔNG DẤU) — chỉ form Chu kỳ/chuỗi mốc bật, các
// trang khác giữ nguyên ô chọn cũ. Tìm bằng lib/catalog.js (fold dấu) qua /api/mail/catalog?q=.
const rewardSearch = {};
function searchCatalog(type, q) {
  return api("/api/mail/catalog?type=" + type + "&limit=100&q=" + encodeURIComponent(q || "")).then((d) => d.rows);
}

// Ô id vật phẩm gõ được TÊN: gợi ý tìm không dấu (searchCatalog) ngay dưới ô; chọn ⇒ điền id + tên.
function attachItemSearch(input, nameEl) {
  if (!input || input._itemSearch) return;
  input._itemSearch = true;
  input.placeholder = "Gõ tên hoặc id…";
  input.style.width = "200px";
  input.autocomplete = "off";
  const box = document.createElement("div");
  box.style.cssText = "position:absolute;z-index:50;display:none;min-width:260px;max-height:260px;overflow:auto;" +
    "background:var(--panel,#1e2430);border:1px solid var(--line,#444);border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,.35)";
  document.body.appendChild(box);
  const hide = () => { box.style.display = "none"; };
  const show = (html) => {
    const r = input.getBoundingClientRect();
    box.style.left = (r.left + window.scrollX) + "px";
    box.style.top = (r.bottom + window.scrollY + 2) + "px";
    box.innerHTML = html;
    box.style.display = "block";
  };
  box.addEventListener("mousedown", (e) => {
    const row = e.target.closest("[data-pick]");
    if (!row) return;
    e.preventDefault(); // giữ focus, không để blur ẩn trước khi chọn
    input.value = row.dataset.pick;
    if (nameEl) nameEl.textContent = row.dataset.name;
    hide();
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  let timer = null;
  let seq = 0;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q || /^\d+$/.test(q)) { hide(); return; } // rỗng hoặc toàn số: giữ id, trang tự tra như cũ
    timer = setTimeout(() => {
      const my = ++seq;
      searchCatalog(1, q).then((rows) => {
        if (my !== seq || !input.isConnected) return;
        if (!rows.length) { show('<div class="muted" style="padding:6px 10px">Không thấy vật phẩm</div>'); return; }
        show(rows.slice(0, 30).map((r) => '<div data-pick="' + esc(String(r.id)) + '" data-name="' + esc(r.name) +
          '" style="padding:5px 10px;cursor:pointer;white-space:nowrap">' + esc(r.name + " · #" + r.id) + "</div>").join(""));
      }).catch(() => { if (my === seq) hide(); });
    }, 250);
  });
  input.addEventListener("blur", () => setTimeout(hide, 150));
}

// Vẽ ô chọn vật phẩm/trang bị/bí kíp cho một dòng (tiền tệ thì không cần chọn gì).
function paintRewardRow(id, wantItemId) {
  const box = $('.rw-pick[data-row="' + id + '"]');
  if (!box) return;
  const type = Number($('.rw-type[data-row="' + id + '"]').value);
  const meta = REWARD_TYPES.find((t) => t.type === type);
  box.innerHTML = "";
  if (!meta || !meta.picker) return;
  const want = Number(wantItemId) || 0;
  const search = !!rewardSearch[id];
  if (search) box.style.flexDirection = "column";
  box.innerHTML = (search ? '<input class="rw-q" data-row="' + id + '" type="search" placeholder="Tìm tên (không dấu), vd keo">' : "") +
    '<select class="rw-item" data-row="' + id + '" aria-label="Chọn ' + esc(meta.label) + '">' +
    '<option value="0">Đang tải…</option></select>';
  const sel = $('.rw-item[data-row="' + id + '"]');
  if (search) {
    const inp = $('.rw-q[data-row="' + id + '"]');
    let timer = null;
    const run = () => {
      searchCatalog(type, inp.value.trim()).then((rows) => {
        if (!sel.isConnected) return;
        sel.innerHTML = '<option value="0">— ' + (rows.length ? "chọn" : "không thấy") + " " +
          esc(meta.label).toLowerCase() + " (" + rows.length + " món) —</option>" + rows.map(rewardOption).join("");
        if (want && rows.some((r) => r.id === want)) sel.value = String(want);
      }).catch((e) => { if (sel.isConnected) sel.innerHTML = '<option value="0">Lỗi: ' + esc(e.message) + "</option>"; });
    };
    inp.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, 250); });
    run();
    return;
  }
  const fill = () => fillRewardSelect(sel, type, want);
  // Trỏ chuột vào (trước khi bấm) hoặc focus/bấm/gõ phím đều dựng trọn danh sách của CHÍNH ô đó.
  ["pointerover", "focus", "mousedown", "keydown"].forEach((ev) => sel.addEventListener(ev, fill));
  loadCatalog(type).then((rows) => {
    if (!sel.isConnected) return;
    const cur = want ? rows.find((r) => r.id === want) : null;
    sel.innerHTML = '<option value="0">— chọn ' + esc(meta.label).toLowerCase() + " (" + rows.length + " món) —</option>" +
      (cur ? rewardOption(cur) : "");
    if (cur) sel.value = String(cur.id);
  }).catch((e) => {
    if (sel.isConnected) sel.innerHTML = '<option value="0">Lỗi: ' + esc(e.message) + "</option>";
  });
}

// Dựng bộ sửa phần thưởng vào #<containerId>; đọc lại bằng collectRewards(containerId).
function mountRewards(containerId, list, opts) {
  const box = $("#" + containerId);
  const o = opts || {};
  const seed = (list && list.length) ? list : (o.empty ? [] : [{ type: 3, item_id: 0, amount: 1 }]);
  const rows = seed.map((r) => {
    rewardRowSeq += 1;
    return { id: "rw" + rewardRowSeq, data: r };
  });
  box.innerHTML = rows.map((x) => rewardRowHtml(x.data, x.id)).join("") +
    '<div class="toolbar" style="margin-top:8px">' +
    '<button type="button" class="btn btn-sm" id="' + containerId + '_add">' + (o.addLabel || "+ Thêm phần thưởng") + "</button>" +
    (o.note ? '<span class="muted">' + esc(o.note) + "</span>" : "") + "</div>";

  const bind = (id) => {
    const t = $('.rw-type[data-row="' + id + '"]');
    if (t) t.addEventListener("change", () => paintRewardRow(id));
    const d = $('.rw-del[data-row="' + id + '"]');
    if (d) d.addEventListener("click", () => {
      const row = $('.reward-row[data-row="' + id + '"]');
      if (row) row.remove();
    });
  };
  rows.forEach((x) => {
    if (o.search) rewardSearch[x.id] = true;
    bind(x.id);
    paintRewardRow(x.id, x.data && x.data.item_id ? Number(x.data.item_id) : 0);
  });
  $("#" + containerId + "_add").addEventListener("click", () => {
    rewardRowSeq += 1;
    const id = "rw" + rewardRowSeq;
    if (o.search) rewardSearch[id] = true;
    const holder = document.createElement("div");
    holder.innerHTML = rewardRowHtml({ type: 3, item_id: 0, amount: 1 }, id);
    box.insertBefore(holder.firstChild, $("#" + containerId + "_add").parentNode);
    bind(id);
    paintRewardRow(id);
  });
}

// Đọc các dòng phần thưởng đã nhập -> [{type,item_id,amount}]
function collectRewards(containerId) {
  const out = [];
  $$("#" + containerId + " .reward-row").forEach((row) => {
    const type = Number(row.querySelector(".rw-type").value);
    const amount = Number(row.querySelector(".rw-amount").value || 0);
    const pick = row.querySelector(".rw-item");
    const itemId = pick ? Number(pick.value) : 0;
    const meta = REWARD_TYPES.find((t) => t.type === type);
    if (!meta) return;
    if (!meta.picker) { if (amount > 0) out.push({ type, item_id: 0, amount }); return; }
    if (itemId > 0 && amount > 0) out.push({ type, item_id: itemId, amount });
  });
  return out;
}

// Chọn nhân vật: ô tìm + bảng kết quả, gọi lại onPick(id).
function characterPickHtml(idPrefix, hint) {
  return '<div class="toolbar"><div class="field grow"><label for="' + idPrefix + 'Q">Tìm nhân vật</label>' +
    '<input type="search" id="' + idPrefix + 'Q" placeholder="tên nhân vật, id hoặc tên tài khoản"></div>' +
    '<button type="button" class="btn" id="' + idPrefix + 'Search">Tìm</button></div>' +
    '<div id="' + idPrefix + 'List"><div class="empty">' + esc(hint || "Nhập từ khoá rồi bấm Tìm.") + "</div></div>";
}

async function characterPickSearch(idPrefix, onPick) {
  const q = $("#" + idPrefix + "Q").value.trim();
  const box = $("#" + idPrefix + "List");
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const d = await api("/api/characters?q=" + encodeURIComponent(q) + "&server_id=" + state.serverId + "&limit=20");
  if (!d.characters.length) { box.innerHTML = '<div class="empty">Không tìm thấy nhân vật nào.</div>'; return; }
  box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Nhân vật</th><th>Server</th>' +
    '<th class="num">Cấp</th><th class="num">Vàng</th><th class="num">Kim cương</th><th></th></tr></thead><tbody>' +
    d.characters.map((c) => '<tr><td class="num">' + c.id + "</td><td><b>" + esc(c.name) + '</b><br><span class="muted mono">' +
      userText(c) + "</span></td><td>" + esc(c.server_name) + '</td><td class="num">' + c.level +
      '</td><td class="num">' + fmt(c.gold) + '</td><td class="num">' + fmt(c.stone) + "</td>" +
      '<td><button type="button" class="btn btn-sm" data-cid="' + c.id + '">Chọn</button></td></tr>').join("") +
    "</tbody></table></div>";
  $$("#" + idPrefix + "List [data-cid]").forEach((b) => b.addEventListener("click", () => onPick(Number(b.dataset.cid),
    d.characters.find((c) => c.id === Number(b.dataset.cid)))));
}

function isoLocal(v) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const p = (x) => String(x).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
}

// ============================================================================
// 1. Hộp thư & Vật phẩm
// ============================================================================
const MAIL = { scope: "character", characterId: 0, characterName: "" };

async function pageMail(meta) {
  $("#content").innerHTML = head(meta) +
    '<div class="card"><h3>1. Người nhận</h3>' +
      '<p class="card-sub">Gửi cho <b>một nhân vật</b> hoặc <b>cả server</b> (mỗi nhân vật một dòng thư trong bảng mail). ' +
      "Người chơi đang online nhận thư ngay (chấm đỏ hòm thư); người offline nhận khi đăng nhập.</p>" +
      '<div class="chips" id="mailScope">' +
        '<button type="button" class="chip' + (MAIL.scope === "character" ? " on" : "") + '" data-scope="character">Một nhân vật</button>' +
        '<button type="button" class="chip' + (MAIL.scope === "server" ? " on" : "") + '" data-scope="server">Cả server</button>' +
      "</div>" +
      '<div id="mailTarget"></div></div>' +
    '<div class="card"><h3>2. Nội dung thư</h3>' +
      '<p class="card-sub">Game hiện tiêu đề theo loại thư (hệ thống), nên thư trong game hiển thị: <b>Tiêu đề</b> rồi tới nội dung.</p>' +
      '<div class="field"><label for="mailTitle">Tiêu đề</label><input id="mailTitle" maxlength="120" placeholder="vd: Quà đền bù sự cố tối 30/10"></div>' +
      '<div class="field" style="margin-top:10px"><label for="mailBody">Nội dung</label>' +
        '<textarea id="mailBody" maxlength="2000" placeholder="Lời nhắn gửi người chơi…"></textarea></div>' +
      '<div class="field-row" style="margin-top:10px">' +
        '<div class="field"><label for="mailDays">Hiệu lực (ngày, 0 = không hết hạn)</label><input id="mailDays" type="number" min="0" max="3650" value="30"></div>' +
        '<div class="field"><label for="mailReason">Lý do (bắt buộc)</label><input id="mailReason" maxlength="300" placeholder="vd: đền bù sự cố mất kết nối"></div>' +
      "</div></div>" +
    '<div class="card"><h3>3. Vật phẩm đính kèm</h3>' +
      '<p class="card-sub">Chọn id từ danh sách lấy trong <code>ConfigData.json</code> (tên tiếng Việt); để trống nếu chỉ gửi lời nhắn.</p>' +
      '<div id="mailRewards"></div></div>' +
    '<div class="card"><div class="toolbar"><button type="button" class="btn btn-primary" id="mailSend"' +
      (canWrite() ? "" : " disabled") + ">Gửi thư</button>" +
      '<span class="muted" id="mailHint">Mọi lần gửi đều ghi nhật ký GM + transaction.</span></div>' +
      '<p class="form-ok" id="mailMsg"></p></div>' +
    '<div class="card"><h3>Thư đã gửi</h3>' +
      '<div class="toolbar"><div class="field grow"><label for="mailFilter">Lọc</label>' +
        '<input id="mailFilter" type="search" placeholder="tiêu đề, tên nhân vật, tài khoản, id thư"></div>' +
        '<div class="field"><label for="mailStatus">Trạng thái</label><select id="mailStatus">' +
          '<option value="">Tất cả</option><option value="unread">Chưa nhận</option><option value="claimed">Đã nhận</option>' +
        "</select></div>" +
        '<button type="button" class="btn" id="mailReload">Xem</button></div>' +
      '<div id="mailList"><div class="empty">Đang tải…</div></div></div>';

  mountRewards("mailRewards", [], { empty: true, note: "Tối đa 10 phần thưởng mỗi thư." });
  paintMailTarget();
  $$("#mailScope .chip").forEach((b) => b.addEventListener("click", () => {
    MAIL.scope = b.dataset.scope;
    $$("#mailScope .chip").forEach((x) => x.classList.toggle("on", x === b));
    paintMailTarget();
  }));
  $("#mailSend").addEventListener("click", submitMail);
  $("#mailReload").addEventListener("click", loadMailList);
  $("#mailFilter").addEventListener("keydown", (e) => { if (e.key === "Enter") loadMailList(); });
  $("#mailStatus").addEventListener("change", loadMailList);
  await loadMailList();
}

function paintMailTarget() {
  const box = $("#mailTarget");
  if (!box) return;
  if (MAIL.scope === "server") {
    box.innerHTML = '<div class="field-row"><div class="field"><label for="mailServer">Server nhận</label>' +
      '<select id="mailServer"><option value="1">' + esc((state.servers[0] || {}).name || "Server 1") + "</option>" +
      state.servers.slice(1).map((s) => '<option value="' + s.id + '">' + esc(s.name) + "</option>").join("") +
      '<option value="0">Tất cả server</option></select></div></div>' +
      '<p class="card-sub">Gửi cả server sẽ tạo 1 thư cho MỖI nhân vật của server đó (kèm một batch_id để lần vết).</p>';
    return;
  }
  box.innerHTML = characterPickHtml("mailPick", "Tìm nhân vật nhận thư.") +
    '<p class="form-ok" id="mailPicked">' + (MAIL.characterId ? "Đã chọn: <b>" + esc(MAIL.characterName) + "</b> (#" + MAIL.characterId + ")" : "") + "</p>";
  $("#mailPickSearch").addEventListener("click", () => characterPickSearch("mailPick", (id, c) => {
    MAIL.characterId = id;
    MAIL.characterName = c ? c.name : "";
    $("#mailPicked").innerHTML = "Đã chọn: <b>" + esc(MAIL.characterName) + "</b> (#" + id + ", " + esc(c ? c.server_name : "") + ")";
  }));
  $("#mailPickQ").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#mailPickSearch").click(); });
}

async function submitMail() {
  if (!guardWrite()) return;
  const body = {
    title: $("#mailTitle").value.trim(),
    body: $("#mailBody").value.trim(),
    days: Number($("#mailDays").value || 0),
    reason: $("#mailReason").value.trim(),
    rewards: collectRewards("mailRewards"),
  };
  if (MAIL.scope === "server") body.server_id = Number($("#mailServer").value || 0);
  else {
    if (!MAIL.characterId) return toast("Chưa chọn nhân vật nhận thư", true);
    body.character_id = MAIL.characterId;
  }
  if (!body.title) return toast("Chưa nhập tiêu đề thư", true);
  if (!body.reason) return toast("Bắt buộc nhập lý do", true);
  const btn = $("#mailSend");
  btn.disabled = true;
  try {
    const out = await api("/api/mail/send", { method: "POST", body });
    toast("Đã gửi " + out.sent + " thư" + (out.online ? " (" + out.online + " người đang online nhận ngay)" : ""));
    $("#mailMsg").innerHTML = "Đã gửi <b>" + out.sent + "</b> thư (lô <span class=\"mono\">" + esc(String(out.batch_id).slice(0, 8)) +
      "</span>, nhật ký GM #" + out.audit.id + ")" + (out.summary ? " · quà: " + esc(out.summary) : " · chỉ lời nhắn") +
      (out.online ? " · " + out.online + " người đang online nhận ngay" : "");
    await loadMailList();
  } catch (e) {
    toast(e.message, true);
    $("#mailMsg").textContent = "";
  } finally {
    btn.disabled = false;
  }
}

async function loadMailList() {
  const box = $("#mailList");
  if (!box) return;
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const q = $("#mailFilter").value.trim();
  const status = $("#mailStatus").value;
  const d = await api("/api/mail?q=" + encodeURIComponent(q) + "&status=" + status + "&server_id=" + state.serverId + "&limit=80");
  if (!d.rows.length) { box.innerHTML = '<div class="empty">Chưa có thư nào khớp bộ lọc.</div>'; return; }
  box.innerHTML = '<p class="card-sub">' + fmt(d.total) + " thư · " + fmt(d.claimed) + " đã nhận</p>" +
    '<div class="table-wrap"><table><thead><tr><th>#</th><th>Người nhận</th><th>Server</th><th>Tiêu đề</th>' +
    "<th>Quà</th><th>Trạng thái</th><th>Tạo lúc</th><th>Hết hạn</th></tr></thead><tbody>" +
    d.rows.map((r) => "<tr><td class=\"num\">" + r.id + "</td><td><b>" + esc(r.character_name) +
      '</b><br><span class="muted mono">' + userText(r) + "</span></td><td>" + esc(r.server_name) + "</td><td>" +
      esc(r.title) + (r.admin_username ? '<br><span class="muted">bởi ' + esc(r.admin_username) + "</span>" : "") +
      "</td><td>" + esc(r.summary || "—") + "</td><td>" +
      (r.claimed_at ? badge("đã nhận", "ok") : r.read_at ? badge("đã đọc", "admin") : badge("chưa đọc", "")) +
      '</td><td class="nowrap">' + dt(r.created_at) + '</td><td class="nowrap">' + (r.expires_at ? dt(r.expires_at) : "—") +
      "</td></tr>").join("") + "</tbody></table></div>";
}

// ============================================================================
// 2. Giftcode
// ============================================================================
async function pageGiftcode(meta) {
  $("#content").innerHTML = head(meta) +
    '<div class="card"><h3>Tạo mã quà tặng</h3>' +
      '<p class="card-sub">Người chơi nhập mã trong game (hòm thư → đổi mã). Mã do game kiểm: còn hạn, đúng server, còn lượt, ' +
      "mỗi tài khoản dùng tối đa N lần.</p>" +
      '<div class="field-row">' +
        '<div class="field"><label for="gcCount">Số mã (1–200)</label><input id="gcCount" type="number" min="1" max="200" value="5"></div>' +
        '<div class="field"><label for="gcPrefix">Tiền tố</label><input id="gcPrefix" maxlength="10" value="SAGA"></div>' +
        '<div class="field"><label for="gcLen">Độ dài ngẫu nhiên</label><input id="gcLen" type="number" min="4" max="20" value="6"></div>' +
        '<div class="field"><label for="gcMax">Tổng lượt dùng (0 = không giới hạn)</label><input id="gcMax" type="number" min="0" value="100"></div>' +
        '<div class="field"><label for="gcPer">Mỗi tài khoản (lần)</label><input id="gcPer" type="number" min="1" max="1000" value="1"></div>' +
      "</div>" +
      // T289: GM gõ mã tuỳ ý — bỏ trống thì tạo ngẫu nhiên theo tiền tố/độ dài ở trên.
      '<div class="field" style="margin-top:10px"><label for="gcCodes">Mã tự nhập (bỏ trống = tạo ngẫu nhiên)</label>' +
        '<textarea id="gcCodes" rows="2" maxlength="4000" placeholder="Mỗi dòng một mã, hoặc ngăn bằng dấu phẩy — gõ chữ gì cũng được: TET2026, SAGA QUA TET… (tối đa 19 ký tự mỗi mã). Có mã tự nhập thì ô Số mã / Tiền tố / Độ dài ở trên được bỏ qua."></textarea>' +
        '<p class="card-sub" id="gcCodesHint"></p></div>' +
      '<div class="field-row" style="margin-top:10px">' +
        '<div class="field"><label for="gcServer">Server áp dụng</label><select id="gcServer"><option value="0">Mọi server</option>' +
          state.servers.map((s) => '<option value="' + s.id + '">' + esc(s.name) + "</option>").join("") + "</select></div>" +
        '<div class="field"><label for="gcStart">Bắt đầu (bỏ trống = ngay)</label><input id="gcStart" type="datetime-local"></div>' +
        '<div class="field"><label for="gcEnd">Hạn dùng (bỏ trống = không hạn)</label><input id="gcEnd" type="datetime-local"></div>' +
      "</div>" +
      '<div class="field" style="margin-top:10px"><label for="gcNote">Ghi chú</label><input id="gcNote" maxlength="200" placeholder="vd: mã sự kiện Tết 2026"></div>' +
      '<div class="field" style="margin-top:10px"><label for="gcReason">Lý do (bắt buộc)</label><input id="gcReason" maxlength="300" placeholder="vd: phát mã theo kế hoạch sự kiện"></div>' +
      "</div>" +
    '<div class="card"><h3>Phần thưởng của mã</h3><div id="gcRewards"></div></div>' +
    '<div class="card"><div class="toolbar"><button type="button" class="btn btn-primary" id="gcCreate"' +
      (canWrite() ? "" : " disabled") + ">Tạo mã</button></div>" +
      '<p class="form-ok" id="gcMsg"></p><div id="gcCreated"></div></div>' +
    '<div class="card"><h3>Danh sách mã</h3>' +
      '<div class="toolbar"><div class="field grow"><label for="gcFilter">Lọc theo mã / ghi chú</label>' +
        '<input id="gcFilter" type="search"></div><button type="button" class="btn" id="gcReload">Xem</button></div>' +
      '<div id="gcList"><div class="empty">Đang tải…</div></div></div>';

  mountRewards("gcRewards", [], { note: "Mọi người dùng mã đều nhận đúng danh sách này." });
  $("#gcCodes").addEventListener("input", gcRefreshCodesHint);
  gcRefreshCodesHint();
  $("#gcCreate").addEventListener("click", submitGiftcode);
  $("#gcReload").addEventListener("click", loadGiftcodeList);
  $("#gcFilter").addEventListener("keydown", (e) => { if (e.key === "Enter") loadGiftcodeList(); });
  await loadGiftcodeList();
}

// T289: tách đúng như server (dòng / dấu phẩy / ';'), KHÔNG tách theo khoảng trắng để giữ mã có dấu cách.
function gcCodesList() {
  return ($("#gcCodes").value || "").split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
}
function gcRefreshCodesHint() {
  const list = gcCodesList();
  const hint = $("#gcCodesHint");
  if (hint) hint.textContent = list.length
    ? "Sẽ tạo ĐÚNG " + list.length + " mã tự nhập (bỏ qua Số mã / Tiền tố / Độ dài)."
    : "Để trống ⇒ tạo ngẫu nhiên theo Số mã / Tiền tố / Độ dài.";
  const count = $("#gcCount");
  if (count) count.disabled = list.length > 0;
}

async function submitGiftcode() {
  if (!guardWrite()) return;
  const custom = gcCodesList();
  const body = {
    count: custom.length || Number($("#gcCount").value || 1),
    codes: custom.join("\n"),
    prefix: $("#gcPrefix").value.trim(),
    length: Number($("#gcLen").value || 8),
    max_uses: Number($("#gcMax").value || 0),
    per_account: Number($("#gcPer").value || 1),
    server_id: Number($("#gcServer").value || 0),
    starts_at: $("#gcStart").value ? new Date($("#gcStart").value).toISOString() : "",
    expires_at: $("#gcEnd").value ? new Date($("#gcEnd").value).toISOString() : "",
    note: $("#gcNote").value.trim(),
    reason: $("#gcReason").value.trim(),
    rewards: collectRewards("gcRewards"),
  };
  if (!body.reason) return toast("Bắt buộc nhập lý do", true);
  const btn = $("#gcCreate");
  btn.disabled = true;
  try {
    const out = await api("/api/giftcodes", { method: "POST", body });
    toast("Đã tạo " + out.count + " mã");
    $("#gcMsg").textContent = "Đã tạo " + out.count + " mã (nhật ký GM #" + out.audit.id + ") · " + out.summary;
    $("#gcCreated").innerHTML = '<div class="section-label">Mã vừa tạo (bấm để copy)</div><div class="chips">' +
      out.codes.map((c) => '<button type="button" class="chip copy" data-code="' + esc(c) + '">' + esc(c) + "</button>").join("") + "</div>";
    $$("#gcCreated .copy").forEach((b) => b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(b.dataset.code); toast("Đã copy " + b.dataset.code); }
      catch (e) { toast("Không copy được, mã: " + b.dataset.code); }
    }));
    await loadGiftcodeList();
  } catch (e) {
    toast(e.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function loadGiftcodeList() {
  const box = $("#gcList");
  if (!box) return;
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const q = $("#gcFilter").value.trim();
  const d = await api("/api/giftcodes?q=" + encodeURIComponent(q) + "&limit=100");
  if (!d.rows.length) { box.innerHTML = '<div class="empty">Chưa có mã nào.</div>'; return; }
  gcRows = new Map(d.rows.map((r) => [r.code, r]));
  box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Mã</th><th>Phần thưởng</th><th class="num">Đã dùng</th>' +
    "<th>Giới hạn</th><th>Server</th><th>Hạn</th><th>Trạng thái</th><th></th></tr></thead><tbody>" +
    d.rows.map((r) => "<tr><td><b class=\"mono\">" + esc(r.code) + "</b>" + (r.note ? '<br><span class="muted">' + esc(r.note) + "</span>" : "") +
      "</td><td>" + esc(r.summary) + '</td><td class="num">' + fmt(r.used) + "/" + (r.max_uses || "∞") +
      '</td><td>tối đa ' + r.per_account + " lần/tài khoản</td><td>" + esc(r.server_name || "Mọi server") +
      '</td><td class="nowrap">' + (r.expires_at ? dt(r.expires_at) : "không hạn") + "</td><td>" +
      (r.enabled ? badge("đang bật", "ok") : badge("đã khoá", "bad")) + "</td><td>" +
      '<button type="button" class="btn btn-sm" data-uses="' + esc(r.code) + '">Ai đã dùng</button> ' +
      (r.enabled ? '<button type="button" class="btn btn-sm btn-danger" data-off="' + esc(r.code) + '">Khoá</button>'
        : '<button type="button" class="btn btn-sm" data-on="' + esc(r.code) + '">Mở</button>') +
      ' <button type="button" class="btn btn-sm" data-edit="' + esc(r.code) + '">Sửa</button>' +
      ' <button type="button" class="btn btn-sm btn-danger" data-del="' + esc(r.code) + '">Xoá</button>' +
      "</td></tr>").join("") + "</tbody></table></div>";
  $$("#gcList [data-uses]").forEach((b) => b.addEventListener("click", () => showGiftUses(b.dataset.uses)));
  $$("#gcList [data-off]").forEach((b) => b.addEventListener("click", () => toggleGift(b.dataset.off, false)));
  $$("#gcList [data-on]").forEach((b) => b.addEventListener("click", () => toggleGift(b.dataset.on, true)));
  $$("#gcList [data-edit]").forEach((b) => b.addEventListener("click", () => editGift(b.dataset.edit)));
  $$("#gcList [data-del]").forEach((b) => b.addEventListener("click", () => deleteGift(b.dataset.del)));
}

let gcRows = new Map();
// ISO → giá trị ô datetime-local theo giờ máy.
function gcLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
}

// Sửa cài đặt một mã (không đổi tên — lượt dùng đã ghi gắn theo tên mã).
function editGift(code) {
  if (!guardWrite()) return;
  const r = gcRows.get(code);
  if (!r) return toast("Không thấy mã " + code + ", bấm Xem để tải lại", true);
  openModal({
    title: "Sửa mã " + code,
    body: '<p class="card-sub">Tên mã không đổi được (lượt đã dùng gắn theo tên). Muốn đổi tên: tạo mã mới rồi xoá mã này. ' +
        "Đã dùng: " + fmt(r.used) + " lượt.</p>" +
      '<div class="field-row">' +
        '<div class="field"><label for="geMax">Tổng lượt dùng (0 = không giới hạn)</label><input id="geMax" type="number" min="0" value="' + r.max_uses + '"></div>' +
        '<div class="field"><label for="gePer">Mỗi tài khoản (lần)</label><input id="gePer" type="number" min="1" max="1000" value="' + r.per_account + '"></div>' +
        '<div class="field"><label for="geServer">Server áp dụng</label><select id="geServer"><option value="0">Mọi server</option>' +
          state.servers.map((s) => '<option value="' + s.id + '"' + (Number(r.server_id) === Number(s.id) ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</select></div>" +
      "</div>" +
      '<div class="field-row" style="margin-top:10px">' +
        '<div class="field"><label for="geStart">Bắt đầu (bỏ trống = ngay)</label><input id="geStart" type="datetime-local" value="' + gcLocalInput(r.starts_at) + '"></div>' +
        '<div class="field"><label for="geEnd">Hạn dùng (bỏ trống = không hạn)</label><input id="geEnd" type="datetime-local" value="' + gcLocalInput(r.expires_at) + '"></div>' +
      "</div>" +
      '<div class="field" style="margin-top:10px"><label for="geNote">Ghi chú</label><input id="geNote" maxlength="200" value="' + esc(r.note || "") + '"></div>' +
      '<div class="section-label" style="margin-top:10px">Phần thưởng</div><div id="geRewards"></div>' +
      '<div class="field" style="margin-top:10px"><label for="geReason">Lý do (bắt buộc)</label><input id="geReason" maxlength="300" placeholder="vd: thêm quà theo sự kiện"></div>',
    okLabel: "Lưu",
    onOk: async () => {
      const reason = $("#geReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/giftcodes/" + encodeURIComponent(code) + "/update", { method: "POST", body: {
        max_uses: Number($("#geMax").value || 0),
        per_account: Number($("#gePer").value || 1),
        server_id: Number($("#geServer").value || 0),
        starts_at: $("#geStart").value ? new Date($("#geStart").value).toISOString() : "",
        expires_at: $("#geEnd").value ? new Date($("#geEnd").value).toISOString() : "",
        note: $("#geNote").value.trim(),
        rewards: collectRewards("geRewards"),
        reason,
      } });
      toast("Đã lưu mã " + code);
      await loadGiftcodeList();
    },
  });
  mountRewards("geRewards", r.rewards || [], {});
}

// Xoá hẳn một mã (kèm lịch sử ai đã dùng; bản chụp nằm trong nhật ký GM).
function deleteGift(code) {
  if (!guardWrite()) return;
  const r = gcRows.get(code) || {};
  openModal({
    title: "Xoá mã " + code,
    body: '<p class="card-sub">Xoá hẳn mã này' + (r.used ? " và lịch sử " + fmt(r.used) + " lượt đã dùng" : "") +
        ". Người chơi nhập mã sẽ báo không tồn tại. Chỉ muốn tạm dừng thì dùng <b>Khoá</b>.</p>" +
      '<div class="field"><label for="delReason">Lý do (bắt buộc)</label>' +
      '<input id="delReason" maxlength="300" placeholder="vd: tạo nhầm mã"></div>',
    okLabel: "Xoá mã",
    danger: true,
    onOk: async () => {
      const reason = $("#delReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/giftcodes/" + encodeURIComponent(code) + "/delete", { method: "POST", body: { reason } });
      toast("Đã xoá " + code);
      await loadGiftcodeList();
    },
  });
}

async function toggleGift(code, enable) {
  if (!guardWrite()) return;
  openModal({
    title: (enable ? "Mở lại" : "Khoá") + " mã " + code,
    body: '<div class="field"><label for="toggleReason">Lý do (bắt buộc)</label>' +
      '<input id="toggleReason" maxlength="300" placeholder="vd: mã bị lộ ra ngoài"></div>',
    okLabel: enable ? "Mở lại" : "Khoá mã",
    danger: !enable,
    onOk: async () => {
      const reason = $("#toggleReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/giftcodes/" + encodeURIComponent(code) + (enable ? "/enable" : "/disable"), { method: "POST", body: { reason } });
      toast((enable ? "Đã mở lại " : "Đã khoá ") + code);
      await loadGiftcodeList();
    },
  });
}

async function showGiftUses(code) {
  const d = await api("/api/giftcodes/" + encodeURIComponent(code) + "/uses");
  openModal({
    title: "Ai đã dùng mã " + code,
    okLabel: "Đóng",
    body: d.rows.length
      ? '<div class="table-wrap"><table><thead><tr><th>Nhân vật</th><th>Server</th><th class="num">Số lần</th><th>Lần cuối</th></tr></thead><tbody>' +
        d.rows.map((r) => "<tr><td><b>" + esc(r.character_name) + '</b><br><span class="muted mono">' + userText(r) +
          "</span></td><td>" + esc(r.server_name) + '</td><td class="num">' + r.uses + '</td><td class="nowrap">' +
          dt(r.last_used_at || r.used_at) + "</td></tr>").join("") + "</tbody></table></div>"
      : '<div class="empty">Chưa ai dùng mã này.</div>',
    onOk: () => {},
  });
}

// ============================================================================
// 3. Thông báo
// ============================================================================
async function pageAnnounce(meta) {
  $("#content").innerHTML = head(meta) +
    '<div class="card"><h3>Tạo thông báo</h3>' +
      '<p class="card-sub">"Chữ chạy trong làng" hiện ngay khi người chơi vào làng (và đẩy ngay cho người đang chơi). ' +
      '"Bảng thông báo màn đăng nhập" hiện trước khi vào game — dùng cho thông báo bảo trì.</p>' +
      '<div class="field-row">' +
        '<div class="field"><label for="anKind">Loại</label><select id="anKind">' +
          '<option value="marquee">Chữ chạy trong làng</option><option value="notice">Bảng thông báo màn đăng nhập</option>' +
        "</select></div>" +
        '<div class="field"><label for="anServer">Server</label><select id="anServer"><option value="0">Mọi server</option>' +
          state.servers.map((s) => '<option value="' + s.id + '">' + esc(s.name) + "</option>").join("") + "</select></div>" +
        '<div class="field"><label for="anInterval">Lặp lại (giây)</label><input id="anInterval" type="number" min="1" max="3600" value="30"></div>' +
      "</div>" +
      '<div class="field" style="margin-top:10px"><label for="anTitle">Tiêu đề (chỉ bảng thông báo)</label>' +
        '<input id="anTitle" maxlength="120" placeholder="vd: Bảo trì khẩn cấp"></div>' +
      '<div class="field" style="margin-top:10px"><label for="anText">Nội dung</label>' +
        '<textarea id="anText" maxlength="2000" placeholder="vd: Máy chủ bảo trì lúc 22:00 hôm nay"></textarea></div>' +
      '<div class="field-row" style="margin-top:10px">' +
        '<div class="field"><label for="anStart">Bắt đầu (bỏ trống = ngay)</label><input id="anStart" type="datetime-local"></div>' +
        '<div class="field"><label for="anEnd">Kết thúc (bỏ trống = không hạn)</label><input id="anEnd" type="datetime-local"></div>' +
        '<div class="field"><label for="anReason">Lý do (bắt buộc)</label><input id="anReason" maxlength="300"></div>' +
      "</div>" +
      '<div class="toolbar" style="margin-top:10px"><button type="button" class="btn btn-primary" id="anCreate"' +
      (canWrite() ? "" : " disabled") + ">Tạo thông báo</button></div>" +
      '<p class="form-ok" id="anMsg"></p></div>' +
    '<div class="card"><h3>Danh sách thông báo</h3><div id="anList"><div class="empty">Đang tải…</div></div></div>';
  $("#anCreate").addEventListener("click", submitAnnounce);
  await loadAnnounceList();
}

async function submitAnnounce() {
  if (!guardWrite()) return;
  const body = {
    kind: $("#anKind").value,
    server_id: Number($("#anServer").value || 0),
    interval_sec: Number($("#anInterval").value || 30),
    title: $("#anTitle").value.trim(),
    text: $("#anText").value.trim(),
    starts_at: $("#anStart").value ? new Date($("#anStart").value).toISOString() : "",
    ends_at: $("#anEnd").value ? new Date($("#anEnd").value).toISOString() : "",
    reason: $("#anReason").value.trim(),
  };
  if (!body.reason) return toast("Bắt buộc nhập lý do", true);
  const btn = $("#anCreate");
  btn.disabled = true;
  try {
    const out = await api("/api/announcements", { method: "POST", body });
    toast("Đã tạo thông báo");
    $("#anMsg").textContent = "Đã tạo thông báo #" + out.announcement.id + " (nhật ký GM #" + out.audit.id + ")";
    await loadAnnounceList();
  } catch (e) {
    toast(e.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function loadAnnounceList() {
  const box = $("#anList");
  if (!box) return;
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const d = await api("/api/announcements?server_id=" + state.serverId + "&limit=100");
  anRows = new Map(d.rows.map((r) => [String(r.id), r]));
  if (!d.rows.length) { box.innerHTML = '<div class="empty">Chưa có thông báo nào.</div>'; return; }
  box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>#</th><th>Loại</th><th>Nội dung</th><th>Server</th>' +
    "<th>Hiệu lực</th><th>Trạng thái</th><th></th></tr></thead><tbody>" +
    d.rows.map((r) => "<tr><td class=\"num\">" + r.id + "</td><td>" + esc(d.kinds[r.kind] || r.kind) +
      "</td><td><b>" + esc(r.title || "—") + "</b><br>" + esc(r.text) + "</td><td>" + esc(r.server_name || "Mọi server") +
      '</td><td class="nowrap">' + (r.starts_at ? dt(r.starts_at) : "ngay") + " → " + (r.ends_at ? dt(r.ends_at) : "không hạn") +
      "</td><td>" + (!r.enabled ? badge("đã tắt", "bad") : r.live ? badge("đang hiện", "ok") : badge("chờ / hết hạn", "admin")) +
      "</td><td>" + (r.enabled
        ? '<button type="button" class="btn btn-sm btn-danger" data-anoff="' + r.id + '">Tắt</button>'
        : '<button type="button" class="btn btn-sm" data-anon="' + r.id + '">Bật</button>') +
      ' <button type="button" class="btn btn-sm" data-anedit="' + r.id + '">Sửa</button>' + ' <button type="button" class="btn btn-sm btn-danger" data-andel="' + r.id + '">Xoá</button>' + "</td></tr>").join("") +
    "</tbody></table></div>";
  $$("#anList [data-anoff]").forEach((b) => b.addEventListener("click", () => toggleAnnounce(b.dataset.anoff, false)));
  $$("#anList [data-anon]").forEach((b) => b.addEventListener("click", () => toggleAnnounce(b.dataset.anon, true)));
  $$("#anList [data-andel]").forEach((b) => b.addEventListener("click", () => deleteAnnounce(b.dataset.andel)));
  $$("#anList [data-anedit]").forEach((b) => b.addEventListener("click", () => editAnnounce(b.dataset.anedit)));
}

// Sửa thông báo: cùng các trường như lúc tạo, giữ nguyên số # và trạng thái bật/tắt.
let anRows = new Map();
function editAnnounce(id) {
  if (!guardWrite()) return;
  const r = anRows.get(String(id));
  if (!r) return toast("Không thấy thông báo #" + id + ", tải lại trang", true);
  openModal({
    title: "Sửa thông báo #" + id,
    body: '<div class="field-row">' +
        '<div class="field"><label for="aeKind">Loại</label><select id="aeKind">' +
          '<option value="marquee"' + (r.kind === "marquee" ? " selected" : "") + '>Chữ chạy trong làng</option>' +
          '<option value="notice"' + (r.kind === "notice" ? " selected" : "") + ">Bảng thông báo màn đăng nhập</option></select></div>" +
        '<div class="field"><label for="aeServer">Server</label><select id="aeServer"><option value="0">Mọi server</option>' +
          state.servers.map((s) => '<option value="' + s.id + '"' + (Number(r.server_id) === Number(s.id) ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</select></div>" +
        '<div class="field"><label for="aeInterval">Lặp lại (giây)</label><input id="aeInterval" type="number" min="1" max="3600" value="' + (Number(r.interval_sec) || 30) + '"></div>' +
      "</div>" +
      '<div class="field" style="margin-top:10px"><label for="aeTitle">Tiêu đề (chỉ bảng thông báo)</label><input id="aeTitle" maxlength="120" value="' + esc(r.title || "") + '"></div>' +
      '<div class="field" style="margin-top:10px"><label for="aeText">Nội dung</label><textarea id="aeText" maxlength="2000" rows="6">' + esc(r.text || "") + "</textarea></div>" +
      '<div class="field-row" style="margin-top:10px">' +
        '<div class="field"><label for="aeStart">Bắt đầu (bỏ trống = ngay)</label><input id="aeStart" type="datetime-local" value="' + gcLocalInput(r.starts_at) + '"></div>' +
        '<div class="field"><label for="aeEnd">Kết thúc (bỏ trống = không hạn)</label><input id="aeEnd" type="datetime-local" value="' + gcLocalInput(r.ends_at) + '"></div>' +
      "</div>" +
      '<div class="field" style="margin-top:10px"><label for="aeReason">Lý do (bắt buộc)</label><input id="aeReason" maxlength="300" placeholder="vd: sửa giờ bảo trì"></div>',
    okLabel: "Lưu",
    onOk: async () => {
      const reason = $("#aeReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/announcements/" + id + "/update", { method: "POST", body: {
        kind: $("#aeKind").value,
        server_id: Number($("#aeServer").value || 0),
        interval_sec: Number($("#aeInterval").value || 30),
        title: $("#aeTitle").value.trim(),
        text: $("#aeText").value.trim(),
        starts_at: $("#aeStart").value ? new Date($("#aeStart").value).toISOString() : "",
        ends_at: $("#aeEnd").value ? new Date($("#aeEnd").value).toISOString() : "",
        reason,
      } });
      toast("Đã sửa thông báo #" + id);
      await loadAnnounceList();
    },
  });
}

// T178: xoá hẳn thông báo (audit vẫn giữ nội dung đã xoá).
function deleteAnnounce(id) {
  if (!guardWrite()) return;
  openModal({
    title: "Xoá thông báo #" + id,
    body: '<p>Xoá hẳn khỏi danh sách và khỏi game (không bật lại được). Nhật ký vẫn lưu nội dung.</p>' +
      '<div class="field"><label for="anDelReason">Lý do (bắt buộc)</label><input id="anDelReason" maxlength="300"></div>',
    danger: true,
    okLabel: "Xoá",
    onOk: async () => {
      const reason = $("#anDelReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/announcements/" + id + "/delete", { method: "POST", body: { reason } });
      toast("Đã xoá thông báo");
      await loadAnnounceList();
    },
  });
}

function toggleAnnounce(id, enable) {
  if (!guardWrite()) return;
  openModal({
    title: (enable ? "Bật lại" : "Tắt") + " thông báo #" + id,
    body: '<div class="field"><label for="anToggleReason">Lý do (bắt buộc)</label><input id="anToggleReason" maxlength="300"></div>',
    danger: !enable,
    okLabel: enable ? "Bật" : "Tắt",
    onOk: async () => {
      const reason = $("#anToggleReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/announcements/" + id + (enable ? "/enable" : "/disable"), { method: "POST", body: { reason } });
      toast(enable ? "Đã bật thông báo" : "Đã tắt thông báo");
      await loadAnnounceList();
    },
  });
}

// ============================================================================
// 4. Đóng / mở server
// ============================================================================
async function pageServers(meta) {
  $("#content").innerHTML = head(meta) + '<div id="srvList"><div class="empty">Đang tải…</div></div>';
  await loadServers();
}

async function loadServers() {
  const box = $("#srvList");
  if (!box) return;
  const d = await api("/api/servers");
  box.innerHTML = '<div class="card" id="mtBox"><div class="empty">Đang tải…</div></div>' +
    '<div class="card"><h3>Trạng thái server</h3>' +
    '<p class="card-sub">Người chơi thấy đúng thông báo: danh sách server ghi "Server đang bảo trì" (mã 7) hoặc "Server này đã đóng" (mã 5) ' +
    "và <b>không vào được</b>; nếu họ đang chơi, thông báo của bạn hiện ngay dưới dạng chữ chạy. " +
    'Server <b>ẨN</b> không còn trong danh sách chọn server (kể cả người đã có nhân vật ở đó) và Login vào thẳng bị từ chối như server đóng — dữ liệu giữ nguyên, người đang online không bị ngắt.</p>' +
    '<div class="toolbar"><button type="button" class="btn btn-sm' + (canWrite() ? "" : '" disabled="disabled') + '" id="srvHideBtn">Ẩn đã chọn</button>' +
    '<button type="button" class="btn btn-sm' + (canWrite() ? "" : '" disabled="disabled') + '" id="srvShowBtn">Hiện đã chọn</button>' +
    '<button type="button" class="btn btn-sm btn-primary' + (canWrite() ? "" : '" disabled="disabled') + '" id="srvAddBtn">+ Thêm server</button></div>' +
    '<div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="srvAll" aria-label="Chọn tất cả"></th>' +
    '<th>#</th><th>Server</th><th>Trạng thái</th><th>Hiển thị</th><th class="num">Nhân vật</th>' +
    '<th class="num">Đang online</th><th>Thông báo cho người chơi</th><th>Lần đổi cuối</th><th></th></tr></thead><tbody>' +
    d.rows.map((r) => '<tr><td><input type="checkbox" class="srv-pick" value="' + r.id + '" aria-label="Chọn server ' + r.id + '"></td>' +
      '<td class="num">' + r.id + "</td><td><b>" + esc(r.name) + "</b></td><td>" +
      (r.status === "open" ? badge("Mở", "ok") : r.status === "maintenance" ? badge("Bảo trì", "admin") : badge("Đóng", "bad")) +
      ' <span class="muted">mã ' + r.client_code + "</span></td><td>" +
      (r.hidden ? badge("Ẩn", "bad") : badge("Hiện", "ok")) + "</td>" +
      '<td class="num">' + fmt(r.characters) + '</td><td class="num">' + fmt(r.online) + "</td><td>" +
      esc(r.notice || "—") + '</td><td class="nowrap">' + (r.status_at ? dt(r.status_at) + (r.status_by ? " · " + esc(r.status_by) : "") : "—") +
      '</td><td class="nowrap"><button type="button" class="btn btn-sm' + (canWrite() ? "" : '" disabled="disabled') + '" data-srv="' + r.id +
      '" data-cur="' + r.status + '">Đổi trạng thái</button> ' +
      // J146: đổi tên server (gm) — danh sách chọn server trong game đọc thẳng bảng servers nên hiện ngay.
      '<button type="button" class="btn btn-sm' + (canWrite() ? "" : '" disabled="disabled') + '" data-rename="' + r.id +
      '" data-name="' + esc(r.name) + '">Đổi tên</button> ' +
      // J146: "Reset như mới mở" — CHỈ owner, và chỉ bấm được khi server đang Đóng/Bảo trì.
      '<button type="button" class="btn btn-sm' + (isOwner() && r.status !== "open" ? "" : '" disabled="disabled') +
      '" data-reset="' + r.id + '" data-curname="' + esc(r.name) + '" data-cstatus="' + r.status +
      '" title="Xoá toàn bộ dữ liệu người chơi của server này">Reset như mới mở</button></td></tr>').join("") +
    "</tbody></table></div></div>";
  $$("#srvList [data-srv]").forEach((b) => b.addEventListener("click", () => openServerModal(Number(b.dataset.srv), b.dataset.cur)));
  $$("#srvList [data-rename]").forEach((b) => b.addEventListener("click", () => openRenameModal(Number(b.dataset.rename), b.dataset.name)));
  $$("#srvList [data-reset]").forEach((b) => b.addEventListener("click", () => openResetModal(Number(b.dataset.reset), b.dataset.curname, b.dataset.cstatus)));
  const all = $("#srvAll");
  if (all) all.addEventListener("change", () => {
    $$("#srvList .srv-pick").forEach((cb) => { cb.checked = all.checked; });
  });
  const addBtn = $("#srvAddBtn");
  if (addBtn) addBtn.onclick = () => openAddServerModal();
  const hide = $("#srvHideBtn");
  if (hide) hide.addEventListener("click", () => openHideModal(true));
  const show = $("#srvShowBtn");
  if (show) show.addEventListener("click", () => openHideModal(false));
  await loadMaintenance();
}

// J71 #146: ẩn/hiện HÀNG LOẠT server đã chọn — MỘT request, server xử lý cả lô trong một transaction.
function openHideModal(hidden) {
  if (!guardWrite()) return;
  const ids = $$("#srvList .srv-pick").filter((cb) => cb.checked).map((cb) => Number(cb.value));
  if (!ids.length) { toast("Chưa chọn server nào"); return; }
  openModal({
    title: (hidden ? "Ẩn " : "Hiện ") + ids.length + " server",
    body: '<p class="card-sub">' + (hidden
      ? "Server bị ẩn KHÔNG còn trong danh sách chọn server và không đăng nhập được (cùng câu lỗi với server đóng). Người đang chơi không bị ngắt; dữ liệu giữ nguyên."
      : "Server hiện lại trong danh sách chọn server và đăng nhập được như cũ.") + "</p>" +
      '<p class="card-sub">Server: ' + esc(ids.map((i) => "#" + i).join(", ")) + "</p>" +
      '<div class="field" style="margin-top:10px"><label for="srvHideReason">Lý do (bắt buộc)</label>' +
      '<input id="srvHideReason" maxlength="300" placeholder="vd: gộp server 3 vào server 1"></div>',
    okLabel: hidden ? "Ẩn đã chọn" : "Hiện đã chọn",
    onOk: async () => {
      const reason = $("#srvHideReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      const r = await api("/api/servers/hidden", { method: "POST", body: { ids, hidden, reason } });
      toast((hidden ? "Đã ẩn " : "Đã hiện ") + ((r.changed || []).length) + " server");
      await loadServers();
    },
  });
}

function openServerModal(id, cur) {
  if (!guardWrite()) return;
  openModal({
    title: "Đổi trạng thái server #" + id,
    body: '<div class="field"><label for="srvStatus">Trạng thái mới</label><select id="srvStatus">' +
      '<option value="open"' + (cur === "open" ? "" : "") + ">Mở</option>" +
      '<option value="maintenance">Bảo trì</option><option value="closed">Đóng</option></select></div>' +
      '<div class="field" style="margin-top:10px"><label for="srvNotice">Thông báo cho người chơi (bắt buộc khi đóng/bảo trì)</label>' +
      '<input id="srvNotice" maxlength="300" placeholder="vd: Bảo trì tới 23:00 để nâng cấp máy chủ"></div>' +
      '<div class="field" style="margin-top:10px"><label for="srvReason">Lý do (bắt buộc)</label>' +
      '<input id="srvReason" maxlength="300" placeholder="vd: nâng cấp cơ sở dữ liệu theo kế hoạch"></div>',
    okLabel: "Lưu trạng thái",
    onOk: async () => {
      const body = {
        status: $("#srvStatus").value,
        notice: $("#srvNotice").value.trim(),
        reason: $("#srvReason").value.trim(),
      };
      if (!body.reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/servers/" + id + "/status", { method: "POST", body });
      toast("Đã đổi trạng thái server #" + id);
      await loadServers();
    },
  });
  $("#srvStatus").value = cur === "open" ? "maintenance" : "open";
}

// Thêm server: tạo ĐÓNG + ẨN; chuẩn bị xong thì "Hiện đã chọn" + "Đổi trạng thái" → Mở.
function openAddServerModal() {
  if (!guardWrite()) return;
  openModal({
    title: "Thêm server mới",
    body: '<div class="field"><label for="srvNewName">Tên server (1–30 ký tự, không trùng)</label>' +
      '<input id="srvNewName" maxlength="30" placeholder="vd S4 Làng Mây"></div>' +
      '<p class="card-sub" style="margin-top:10px">Server mới tạo ở trạng thái <b>Đóng + Ẩn</b> — người chơi chưa thấy. ' +
      "Chuẩn bị xong thì bấm <b>Hiện đã chọn</b> rồi <b>Đổi trạng thái → Mở</b>. Không cần khởi động lại server game.</p>",
    okLabel: "Tạo server",
    onOk: async () => {
      const name = $("#srvNewName").value.trim();
      if (!name) throw new Error("Tên server không được để trống");
      const r = await api("/api/servers", { method: "POST", body: { name } });
      toast("Đã tạo server #" + r.server.id + " " + r.server.name + " (Đóng + Ẩn)");
      await loadServers();
    },
  });
}

// J146 — Đổi tên server. Không cần khởi động lại tiến trình game: danh sách chọn server trong game đọc
// thẳng bảng `servers` ở mỗi lần mở (work/server/index.js serverList), nên tên mới hiện ngay lần sau.
function openRenameModal(id, curName) {
  if (!guardWrite()) return;
  openModal({
    title: "Đổi tên server #" + id,
    body: '<div class="field"><label for="srvName">Tên mới (1–30 ký tự, không trùng server khác)</label>' +
      '<input id="srvName" maxlength="30" value="' + esc(curName) + '"></div>' +
      '<p class="card-sub" style="margin-top:10px">Tên mới hiện trong danh sách chọn server của game ở lần mở ' +
      "kế tiếp — không phải khởi động lại server game.</p>",
    okLabel: "Lưu tên",
    onOk: async () => {
      const name = $("#srvName").value.trim();
      if (!name) throw new Error("Tên server không được để trống");
      await api("/api/servers/" + id + "/name", { method: "POST", body: { name } });
      toast("Đã đổi tên server #" + id);
      await loadServers();
    },
  });
}

// J146 — "Reset như mới mở": xoá TOÀN BỘ dữ liệu người chơi của server (nhân vật + con, bang hội, xếp
// hạng, đấu trường, thư, đơn nạp theo nhân vật, trạng thái sự kiện…), GIỮ tài khoản đăng nhập + tài
// khoản GM + cấu hình server. Bắt buộc gõ ĐÚNG tên server (như GitHub) để tránh bấm nhầm.
function openResetModal(id, curName, curStatus) {
  if (!isOwner()) { toast("Chỉ vai owner được reset dữ liệu server", true); return; }
  if (curStatus === "open") { toast("Server đang Mở — đóng server trước rồi mới reset", true); return; }
  openModal({
    title: "Reset như mới mở — server #" + id,
    body: '<p class="card-sub" style="color:#c0392b"><b>XOÁ VĨNH VIỄN</b> toàn bộ dữ liệu người chơi của ' +
      "server <b>" + esc(curName) + "</b>: nhân vật và mọi thứ thuộc nhân vật (anh hùng, vật phẩm, trang bị, " +
      "sổ cái, thư, mã quà đã dùng, yêu cầu chờ, ảnh ví, log lỗi), thế giới của server (bang hội, kênh chat, " +
      "xếp hạng đấu trường thường/giới hạn/hắc ám, biên bản trận, trạng thái sự kiện).</p>" +
      '<p class="card-sub">GIỮ LẠI: tài khoản đăng nhập, tài khoản GM + nhật ký, tên/trạng thái server, ' +
      "thông số GM đặt, mã quà + thông báo (chưa phát), đơn nạp gắn TÀI KHOẢN, và dữ liệu của server khác " +
      "(kể cả kho Liên server). Không khôi phục được.</p>" +
      '<p class="card-sub">Mọi kết nối đang ở server này bị ngắt; dữ liệu trong bộ nhớ của server bị xoá ' +
      "nên không cần khởi động lại server game. Nếu tiến trình game không chạy, hãy khởi động lại nó.</p>" +
      '<div class="field" style="margin-top:10px"><label for="srvResetName">Gõ đúng tên server để xác nhận</label>' +
      '<input id="srvResetName" maxlength="30" autocomplete="off" placeholder="' + esc(curName) + '"></div>' +
      '<div class="field" style="margin-top:10px"><label for="srvResetReason">Lý do (bắt buộc)</label>' +
      '<input id="srvResetReason" maxlength="300" placeholder="vd: mở server mùa mới, xoá dữ liệu thử"></div>',
    okLabel: "Reset server",
    onOk: async () => {
      const confirm = $("#srvResetName").value.trim();
      const reason = $("#srvResetReason").value.trim();
      if (confirm !== curName) throw new Error('Phải gõ đúng tên server ("' + curName + '")');
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      const r = await api("/api/servers/" + id + "/reset", { method: "POST", body: { confirm, reason } });
      const total = Object.keys(r.deleted || {}).reduce((a, k) => a + (r.deleted[k] || 0), 0);
      toast("Đã reset server #" + id + ": xoá " + total + " dòng" +
        (r.restart_required ? " — cần khởi động lại server game (còn kết nối chưa ngắt)" : ""));
      await loadServers();
    },
  });
}

// ============================================================================
// 5. Chu kỳ — sửa lịch sự kiện của game (work/server/data/events.json)
// ============================================================================
// Mỗi sự kiện hiện đúng những gì người chơi thấy trong màn Hoạt động: tên (title; client tách tên
// ngắn/dòng phụ bằng ";"), kind (thuộc 4 thẻ ACTIVITI_TITLE), types (cách cộng tiến độ), conditions
// (mốc nhận), rewards (numbering ActiveItem = đúng cái client vẽ) và cycle (chu kỳ). Server kiểm luật
// TRƯỚC khi ghi file (work/server/events_schema.js) nên file hỏng không bao giờ vào game.
const CYC = { rows: [], meta: null, file: null };
// Một sự kiện từ server -> dạng trang giữ trong CYC.rows (dùng cho cả lúc tải lẫn sau khi lưu: sau lưu vẫn đủ from/to/sort).
// Giữ MỌI khoá phụ của dòng (pack_usd/pack_days của Single Recharge, grant_frame/grant_head, cờ off…):
// trước 17/11 hàm này dựng object MỚI chỉ với các khoá UI biết ⇒ mỗi lần "Lưu lịch sự kiện" là xoá
// pack_usd khỏi file, sự kiện Single Recharge mất mốc (nạp gói xong tiến độ vẫn 0/1). Server cũng có
// lưới an toàn (admin/api/cycle.js PRESERVED_KEYS) cho trình duyệt còn cache JS cũ.
const cycNormalize = (e) => {
  const out = Object.assign({}, e, {
    id: Number(e.id), title: String(e.title || ""), content: String(e.content || ""),
    kind: Number(e.kind), types: Number(e.types), conditions: String(e.conditions || "0"),
    cycle: String(e.cycle || "forever"), why: String(e.why || ""),
    from: Number(e.from) || 0, to: Number(e.to) || 0, sort: Number(e.sort) || 0,
    rewards: Array.isArray(e.rewards) ? e.rewards.map((r) => ({ type: Number(r.type), item_id: Number(r.item_id) || 0, amount: Number(r.amount) || 1 })) : [],
  });
  // off chỉ ghi khi bật (giá trị false/rác từ file cũ không được làm dòng "đang tắt").
  if (e.off === true) out.off = true; else delete out.off;
  return out;
};

async function pageCycle(meta) {
  CYC.pageMeta = meta;
  CYC.open = loadCycOpen();
  $("#content").innerHTML = head(meta) + '<div id="cycBox"><div class="empty">Đang tải…</div></div>';
  const d = await api("/api/cycle");
  CYC.meta = d.schema;
  CYC.file = d.events_file;
  CYC.rows = d.events.map(cycNormalize);
  // Ảnh chụp lịch ĐANG CÓ trên file: so cửa sổ đang chạy của từng kind để cảnh báo "sang chu kỳ mới".
  CYC.base = d.events.map(cycNormalize);
  CYC.configEvents = d.config_events || [];
  const f = d.events_file;
  const bad = (f.errors || []).length;
  const warn = (f.warnings || []).length;
  const fileCard = '<div class="card"><h3>Lịch sự kiện (file của game)</h3>' +
    (f.present
      ? '<p class="card-sub">File: <span class="mono">' + esc(f.path) + "</span> · " + fmt(f.count) + " sự kiện · mốc đổi ngày " +
        esc(String(f.reset_hour === null ? 0 : f.reset_hour)) + ':00 · sửa lần cuối ' + dt(f.mtime) + "</p>" +
        '<p class="card-sub">' + (bad ? '<span class="badge bad">' + fmt(bad) + " lỗi luật</span>" : '<span class="badge ok">Hợp luật</span>') +
        (warn ? ' <span class="badge admin">' + fmt(warn) + " cảnh báo</span>" : "") +
        " — game đọc lại file này ngay khi lưu (không cần restart).</p>" +
        (bad ? '<div class="empty">' + f.errors.map((e) => esc(e)).join("<br>") + "</div>" : "") +
        '<input id="cycSearch" maxlength="80" placeholder="Tìm theo id, tên hoặc nội dung…" style="width:100%;margin-bottom:8px">' +
        '<div id="cycRows"></div>' +
        // J164: cảnh báo đỏ khi dời `from` của cửa sổ ĐANG CHẠY sang sau (activity_store.resetIfNewCycle
        // xoá tiến độ + "Đã nhận" của người chơi) — bắt tích xác nhận trước khi lưu.
        '<div id="cycNewCycleWarn" style="display:none;margin-top:10px;padding:8px 10px;border:1px solid #7a2a2a;' +
        'background:rgba(200,45,45,.14);color:#ffb3b3;border-radius:6px">' +
        '<b>Đổi giờ bắt đầu ⇒ người chơi sang chu kỳ mới: tiến độ và \'Đã nhận\' về 0, nhận lại quà được</b>' +
        '<div id="cycNewCycleKinds" class="muted" style="margin-top:4px"></div>' +
        '<label style="display:block;margin-top:6px"><input type="checkbox" id="cycNewCycle"> Tôi hiểu và đồng ý ' +
        "reset chu kỳ của (các) kind trên</label></div>" +
        '<div class="toolbar" style="margin-top:10px"><button type="button" class="btn btn-primary" id="cycSave" style="display:none"' +
        (canWrite() ? "" : " disabled") + ">Lưu lịch sự kiện</button>" +
        '<button type="button" class="btn btn-sm" id="cycAdd">+ Thêm sự kiện</button>' +
        '<span class="muted">5 thẻ của game: ' + esc(CYC.meta.cards.map((c) => c.title).join(" · ")) + "</span></div>" +
        '<p class="form-ok" id="cycMsg"></p>' +
        '<div class="field" style="margin-top:10px"><label for="cycReason">Lý do (bắt buộc)</label>' +
        '<input id="cycReason" maxlength="300" placeholder="vd: giảm mốc nạp 100 xuống 50 theo kế hoạch"></div>' +
        '<div class="cyc-savebar" style="position:sticky;bottom:0;z-index:5;display:flex;gap:10px;align-items:center;flex-wrap:wrap;' +
        'margin-top:10px;padding:8px 0;background:var(--card);border-top:1px solid var(--border)">' +
        '<button type="button" class="btn btn-primary" id="cycSaveBar"' + (canWrite() ? "" : " disabled") + ">Lưu lịch sự kiện</button>" +
        '<span class="badge admin" id="cycDirty" style="display:none">Có thay đổi chưa lưu</span></div>'
      : '<p class="card-sub">' + esc(f.note || "Chưa có file lịch sự kiện.") + "</p>" +
        '<p class="card-sub">Đường dẫn sẽ dùng: <span class="mono">' + esc(f.path) + "</span></p>") + "</div>";

  const resetCard = '<div class="card"><h3>Chu kỳ reset</h3>' +
    '<p class="card-sub">Mock đang reset theo ngày/tháng của giờ máy (nhiệm vụ ngày, điểm danh, lượt ải dùng chung mốc này). Múi giờ: GMT' +
    (d.resets.tz_offset_min >= 0 ? "+" : "−") + Math.abs(d.resets.tz_offset_min / 60) + ".</p>" +
    '<div class="kv-grid">' +
      '<div class="kv"><span>Reset ngày</span><b>' + esc(d.resets.daily) + "</b></div>" +
      '<div class="kv"><span>Reset tuần</span><b>' + esc(d.resets.weekly) + "</b></div>" +
      '<div class="kv"><span>Reset tháng</span><b>' + esc(d.resets.monthly) + "</b></div>" +
      '<div class="kv"><span>Lần reset ngày tới</span><b>' + dt(d.resets.next_daily) + "</b></div>" +
      '<div class="kv"><span>Lần reset tuần tới</span><b>' + dt(d.resets.next_weekly) + "</b></div>" +
      '<div class="kv"><span>Lần reset tháng tới</span><b>' + dt(d.resets.next_monthly) + "</b></div>" +
    "</div></div>";

  const cfgCard = '<div class="card"><h3>Sự kiện trong config game (chỉ đọc)</h3>' +
    '<p class="card-sub">Bảng <code>server_activity</code> của <code>ConfigData.json</code> — nguồn sự kiện thật của bản game; ' +
    "trang này không sửa config.</p>" +
    (d.config_events.length
      ? '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Tên</th><th>Điều kiện</th><th>Mốc</th><th>Quà</th></tr></thead><tbody>' +
        d.config_events.map((e) => '<tr><td class="num">' + e.activity_id + "</td><td><b>" + esc(e.name) + "</b><br>" +
          '<span class="muted">' + esc(e.desc || "") + "</span></td><td>loại " + e.condition + ": " + e.condition_value1 + "/" +
          e.condition_value2 + "</td><td>ngày " + e.from_day + "–" + e.to_day + ", giờ " + e.from_hour + "–" + e.to_hour +
          '</td><td>' + esc(e.award_desc || "—") + "</td></tr>").join("") + "</tbody></table></div>"
      : '<div class="empty">Config không có dòng sự kiện nào.</div>') + "</div>";

  // T31 (#177): tạo chuỗi mốc (một lần lưu ra N sự kiện) + danh sách nhóm/lọc/nhân bản.
  const chainCard = f.present ? '<div class="card"><h3>Tạo chuỗi mốc</h3>' +
    '<p class="card-sub">Một chuỗi mốc = nhiều sự kiện cùng tên/kind/giờ, mỗi sự kiện một mốc (conditions) và quà riêng — ' +
    "đúng cách người chơi thấy ở màn Hoạt động. Nhập chung MỘT lần, bảng dòng mốc ở dưới, lưu MỘT lần " +
    "(id tự cấp theo quy ước của kind, kiểm luật + nhật ký GM như sửa tay).</p>" +
    '<div class="toolbar"><button type="button" class="btn btn-primary" id="cycChainBtn"' +
    (canWrite() ? "" : " disabled") + ">Tạo chuỗi mốc</button>" +
    '<span class="muted">VD chuỗi 7 mốc 108001..108007 — không phải thêm 7 lần.</span></div></div>' : "";
  const groupsCard = f.present ? '<details class="card"><summary><h3 style="display:inline">Xem tổng quan theo thời gian (đang mở / sắp mở / đã hết)</h3></summary>' +
    '<p class="card-sub">Nhóm theo kind + tên chuỗi (phần trước ";"), lọc <b>đang mở / sắp mở / đã hết</b> theo đúng ' +
    "cửa sổ thời gian game dùng; bấm tiêu đề nhóm để thu gọn. Nhân bản 1 sự kiện hoặc cả chuỗi ngay trong nhóm.</p>" +
    '<div id="cycGroups"><div class="empty">Đang tải…</div></div></details>' : "";
  $("#cycBox").innerHTML = fileCard + chainCard + groupsCard + resetCard + cfgCard;
  if (!f.present) return;

  const kindOptions = (cur, card) => optionsOf(ensureOption(CYC.meta.kinds
    .filter((k) => !card || k.card === card || k.kind === cur)
    .map((k) => ({ value: k.kind, label: k.kind + " — thẻ " + k.card + " " + esc(k.card_title) })), cur,
    (v) => ({ value: v, label: v + " — kind tự do (thẻ Sự Kiện Khác)" })), cur);

  // Giờ VN (UTC+7) <-> epoch: file lịch sự kiện ghi `from`/`to` bằng giây epoch của giờ VN (ảnh game
  // thật ghi 2026.10.25 23:00 – 2026.11.1 22:59). Trang này hiện dạng đọc được và ghi lại đúng epoch.
  const pad2 = (n) => (n < 10 ? "0" + n : "" + n);
  const vnText = (sec) => {
    if (!Number(sec)) return "";
    const d = new Date(Number(sec) * 1000 + 7 * 3600 * 1000);
    return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate()) + " " +
      pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes());
  };
  const vnParse = (txt) => {
    const m = String(txt || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
    if (!m) return 0;
    return Math.floor((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0)) - 7 * 3600 * 1000) / 1000);
  };

  // Đổi thưởng (types 15): khối "Đổi bằng" thay cho ô conditions thô; đọc sẵn từ conditions cũ.
  // Khóa mở: c:<thẻ> / g:<thẻ>|<tên nhóm>. Đang lọc thì mở mục có kết quả và KHÔNG ghi nhớ.
  const keyCard = (c) => "c:" + c;
  const keyGrp = (c, name) => "g:" + c + "|" + name;
  const queryText = () => (($("#cycSearch") && $("#cycSearch").value) || "").trim().toLowerCase();
  const openRowGroup = (idx) => {
    groupEvents(CYC.rows, CYC.meta).forEach((c) => c.groups.forEach((g) => {
      if (g.idx.includes(idx)) { CYC.open.add(keyCard(c.card)); CYC.open.add(keyGrp(c.card, g.name)); }
    }));
    saveCycOpen();
  };
  // Chữ để tìm: id + tên + mô tả của dòng; dòng đổi thì thêm mô tả riêng của dòng + phần đầu nhóm (tên/dòng phụ).
  const evText = (el) => {
    const q = (sel, root) => { const n = (root || el).querySelector(sel); return n ? n.value : ""; };
    const h = el.closest("[data-xgrp]");
    return [q(".cyc-id"), q(".cyc-title"), q(".cyc-c1"), q(".cyc-c2"), q(".xl-c1"), q(".xl-c2"),
      h ? [q(".xh-name", h), q(".xh-sub", h)].join(" ") : ""].join(" ").toLowerCase();
  };
  // Lọc chỉ ẩn/hiện bằng DOM (không vẽ lại) nên chữ đang gõ chưa lưu không mất.
  const applyFilter = () => {
    const q = queryText();
    const hit = new Map();
    $$("#cycRows [data-ev]").forEach((el) => {
      const txt = evText(el);
      const ok = !q || txt.includes(q);
      el.style.display = ok ? "" : "none";
      hit.set(el, ok);
    });
    const show = (box, key) => {
      const n = Array.from(box.querySelectorAll("[data-ev]")).filter((el) => hit.get(el)).length;
      box.style.display = !q || n ? "" : "none";
      box.open = q ? n > 0 : CYC.open.has(key);
    };
    $$("#cycRows .cyc-grp").forEach((g) => show(g, g.dataset.key));
    $$("#cycRows .cyc-card").forEach((c) => show(c, c.dataset.key));
  };

  const setDirty = (on) => { const b = $("#cycDirty"); if (b) b.style.display = on ? "" : "none"; };
  // J164 — CHỐNG NHẬN 2 LẦN: kind nào có cửa sổ ĐANG CHẠY (windowOf, cùng hàm game dùng) dời sang SAU
  // thì người chơi sang chu kỳ mới (activity_store.resetIfNewCycle xoá tiến độ + "Đã nhận").
  // Chỉ kéo dài/rút ngắn `to` (from giữ nguyên) ⇒ không cảnh báo.
  const newCycleKinds = (list) => {
    const now = Math.floor(Date.now() / 1000);
    const oldBy = new Map();
    (CYC.base || []).forEach((e) => { const k = Number(e.kind); if (!oldBy.has(k)) oldBy.set(k, e); });
    const hit = [], seen = new Set();
    (list || []).forEach((e) => {
      const k = Number(e.kind);
      if (!Number.isFinite(k) || seen.has(k)) return;
      seen.add(k);
      const o = oldBy.get(k);
      if (!o) return;
      if ((Number(cycWindow(e, now).from) || 0) > (Number(cycWindow(o, now).from) || 0)) hit.push(k);
    });
    return hit;
  };
  const refreshNewCycle = (list) => {
    const hit = newCycleKinds(list);
    const box = $("#cycNewCycleWarn");
    if (box) box.style.display = hit.length ? "" : "none";
    const kt = $("#cycNewCycleKinds");
    if (kt) kt.textContent = hit.length ? "Kind bị ảnh hưởng: " + hit.map((k) => "kind " + k).join(", ") : "";
    const cb = $("#cycNewCycle");
    if (!hit.length && cb) cb.checked = false;
    return hit;
  };
  const paint = () => {
    const EXS = CYC.rows.map((e) => exchangeParse(e.conditions));
    // Nhãn theo cách GAME hiển thị (work/client/src): title tách ";" — phần trước = tên ở MENU TRÁI
    // (modules/active/ActiveView.js:444-455), cả title (";" thành xuống dòng) = tiêu đề khung phải (ActiveView.js:774,
    // baseModel/Activity.js:41-45). content tách "<>" — phần trước = mô tả trong dòng sự kiện + đầu khung chi tiết
    // (ActivityItemRender.js:25, ActiveView.js:918), phần sau = mô tả phụ (ActiveView.js:930/961); ";" = xuống dòng
    // (Activity.js:49-53). Thời gian: ActiveView.js:786-834. sort lớn đứng trước (ActiveView.js:175), cùng kind id tăng (:160).
    // Mốc conditions: ActivityItemRender.js:62-70. Quà: ActiveView.js:1032 + nút Nhận ActivityItemRender.js:80-110.
    const parts = (e) => contentSplit(e.content);
    // T53: tạm tắt / bật lại (trường off; game coi sự kiện off như không tồn tại, tiến độ người chơi vẫn giữ).
    const offBtn = (i, e) => '<button type="button" class="btn btn-sm" data-off="' + i + '"' + (canWrite() ? "" : " disabled") + ">" + (e.off === true ? "Bật lại" : "Tạm tắt") + "</button>";
    const offTag = (e) => (e.off === true ? '<span class="off-tag">ĐANG TẮT</span>' : "");
    // J164: MỘT khối "Thời gian sự kiện" cho MỖI kind trong nhóm — lưu là áp cycle/from/to của khối cho
    // MỌI dòng cùng kind (events_schema.groupTimeErrors chặn lệch). Dòng mới/nhân bản trong kind lấy giờ
    // của khối này; chuỗi/nhân bản/xh vẫn tự ghi đủ cycle/from/to từng dòng như trước.
    const ktHtml = (kind, e) => {
      const w = cycWindow(e, Math.floor(Date.now() / 1000));
      const cyc = optionsOf(ensureOption(CYC.meta.cycles.map((c) => ({ value: c.cycle, label: esc(c.cycle) + " — " + esc(c.label) })),
        e.cycle, (v) => ({ value: v, label: esc(v) + " — (không có trong danh sách)" })), e.cycle);
      // T170: ô = chu kỳ ĐANG CHẠY (người dùng 13/11) — lặp cùng độ dài nên lưu lại không đổi cửa sổ/không reset
      return '<div class="kt" data-kt="' + Number(kind) + '" style="border:1px solid #1d3040;border-radius:8px;padding:8px 10px;margin:8px 0;background:#0b141d">' +
        '<div class="toolbar"><div class="field grow"><label><b>Thời gian sự kiện</b> — kind ' + Number(kind) +
        " (áp cho MỌI mốc cùng kind khi lưu)</label>" +
        '<span class="muted kt-prev">Đang chạy: ' + esc(vnText(w.from)) + " – " + esc(vnText(w.to)) + "</span></div>" +
        '<div class="field"><label>Chu kỳ</label><select class="kt-cycle">' + cyc + "</select></div>" +
        '<div class="field"><label title="from/to lặp lại đúng độ dài này; cửa sổ đang chạy tính bằng events_schema.windowOf (ActiveView.js:786-834)">Bắt đầu (giờ VN)</label>' +
        '<input class="kt-from" maxlength="16" value="' + esc(vnText(w.from)) + '" style="width:150px" placeholder="2026-10-25 23:00"></div>' +
        '<div class="field"><label>Kết thúc (giờ VN)</label>' +
        '<input class="kt-to" maxlength="16" value="' + esc(vnText(w.to)) + '" style="width:150px" placeholder="2026-11-01 22:59"></div></div></div>';
    };
    const ktBlocks = (idxList) => {
      const seen = [], out = [];
      idxList.forEach((i) => {
        const e = CYC.rows[i], k = Number(e.kind);
        if (!e || seen.indexOf(k) >= 0) return;
        seen.push(k);
        out.push(ktHtml(k, e));
      });
      return out.join("");
    };
    const rowHtml = (e, i) =>
      '<div class="card' + (e.off === true ? " is-off" : "") + '" data-ev="' + i + '" style="background:#101a25">' + offTag(e) +
        '<div class="toolbar"><div class="field"><label title="Cùng kind, id nhỏ đứng trước (ActiveView.js:160)">ID</label>' +
          '<input class="cyc-id" type="number" min="1" step="1" value="' + e.id + '" style="width:100px"></div>' +
          '<div class="field grow"><label title="Phần trước dấu ; = tên ở menu trái (ActiveView.js:444). Cả hai phần hiện ở tiêu đề khung phải (ActiveView.js:774).">Tên ở menu trái ; Dòng phụ (tiêu đề khung phải)</label>' +
          '<input class="cyc-title" maxlength="200" value="' + esc(e.title) + '"></div>' +
          offBtn(i, e) + '<button type="button" class="btn btn-sm btn-danger" data-del="' + i + '">Xoá sự kiện</button></div>' +
        '<div class="toolbar"><div class="field grow"><label>kind (thẻ của sự kiện)</label>' +
          '<select class="cyc-kind">' + kindOptions(e.kind) + "</select></div>" +
          '<div class="field grow"><label>types (cách cộng tiến độ)</label><select class="cyc-types">' +
          optionsOf(ensureOption(CYC.meta.types.map((t) => ({ value: t.types, label: t.types + " — " + esc(t.label) + (t.advance ? "" : " (chưa có đường tăng)") })),
            e.types, (v) => ({ value: v, label: v + " — (không có trong danh sách)" })), e.types) + "</select></div>" +
          '<div class="field cyc-cond-wrap"' + (e.types === 15 ? ' style="display:none"' : "") + '><label title="Số cần đạt: thanh tiến độ hiện x/mốc (ActivityItemRender.js:62-70)">Mốc nhận (thanh tiến độ x/mốc)</label>' +
          '<input class="cyc-cond" maxlength="60" value="' + esc(e.conditions) + '" style="width:130px" placeholder="vd 100 hoặc 3,1"></div>' +
          // 18/11: Single Recharge (types 14) — giá gói tối thiểu để mở mốc (wallet: một ĐƠN gói KC lẻ ≥ giá này).
          (Number(e.types) === 14 ? '<div class="field"><label title="Mua MỘT gói Kim cương lẻ (3001–3009, không tính thẻ) có giá ≥ số này là mở mốc. Giá VPS: 28 / 128 / 252 / 500 / 800 / 1252 / 2500 / 3752">Giá gói tối thiểu ($)</label>' +
            '<input class="cyc-pack" type="number" min="0.01" step="0.01" value="' + (Number(e.pack_usd) > 0 ? Number(e.pack_usd) : "") + '" style="width:110px" placeholder="vd 499.75"></div>' : "") +
          "</div>" +
        '<div class="cyc-exch"' + (e.types === 15 ? "" : ' style="display:none"') + ">" +
          '<div class="toolbar"><div class="field"><label>Lượt đổi tối đa</label>' +
          '<input class="cyc-ex-times" type="number" min="0" step="1" value="' + EXS[i].times + '" style="width:120px"></div>' +
          '<div class="field"><label>VIP tối thiểu</label>' +
          '<input class="cyc-ex-vip" type="number" min="0" step="1" value="' + EXS[i].vip + '" style="width:120px"></div></div>' +
          '<div class="field" style="margin-top:8px"><label>Vật phẩm cần DÙNG để đổi (mỗi lượt trừ đủ các dòng này)</label>' +
          '<div id="cycExch' + i + '"></div></div></div>' +
        // J164: dòng KHÔNG còn ô chu kỳ/bắt đầu/kết thúc riêng — thời gian lấy từ khối "Thời gian sự kiện"
        // của kind trong nhóm (mọi mốc cùng kind dùng chung một khung).
        '<div class="toolbar"><div class="field"><label title="Số lớn đứng trước trong menu (ActiveView.js:175)">Thứ tự menu (sort, lớn = trước)</label>' +
          '<input class="cyc-sort" type="number" min="0" step="1" value="' + (Number(e.sort) || 0) + '" style="width:120px"></div></div>' +
        '<div class="toolbar"><div class="field grow"><label title="Phần trước &lt;&gt; (ActivityItemRender.js:25, ActiveView.js:918). ; = xuống dòng.">Mô tả trong dòng sự kiện + khung chi tiết</label>' +
          '<input class="cyc-c1" maxlength="1000" value="' + esc(parts(e)[0]) + '"></div>' +
          '<div class="field grow"><label title="Phần sau &lt;&gt; (ActiveView.js:930/961). Để trống nếu không cần.">Mô tả phụ dưới khung chi tiết (sau &lt;&gt;)</label>' +
          '<input class="cyc-c2" maxlength="1000" value="' + esc(parts(e)[1]) + '"></div></div>' +
        '<div class="field" style="margin-top:8px"><label title="Hiện ở khung phải kèm nút Nhận (ActiveView.js:1032)">Phần thưởng người chơi nhận</label>' +
          '<div id="cycRewards' + i + '"></div></div>' +
        '<div class="field" style="margin-top:8px"><label>Ghi chú nội bộ (why — không gửi client)</label>' +
          '<input class="cyc-why" maxlength="500" value="' + esc(e.why) + '"></div>' +
      "</div>";
    const delBtn = (kind, label, extra) => '<button type="button" class="btn btn-sm btn-danger cyc-sum-btn" data-del-' + kind + '="1"' + (extra || "") +
      (canWrite() ? "" : ' disabled="disabled"') + ">" + label + "</button>";
    const itemName = (m) => (m.item_id ? cycRewardName(m.type, m.item_id) : (REWARD_TYPES.find((t) => t.type === m.type) || { label: "loại " + m.type }).label);
    // Bảng dòng đổi: phần đầu chung (áp cho mọi dòng khi lưu) + mỗi dòng = 1 sự kiện.
    const lineHtml = (i, ln) => {
      const dups = exchangeDupNeed(ln);
      const cl = contentSplit(ln.content);
      const warn = dups.length
        ? '<div class="xl-warn">Dòng này có món CẦN trùng: ' + dups.map((d) => esc(itemName(d)) + " " + d.amounts.join(" + ") + " = cần " + d.amounts.reduce((a, b) => a + b, 0)).join("; ") +
          ' (game cộng dồn, Activity.js:62-76). Nếu định là các cách đổi riêng, hãy tách. ' +
          '<button type="button" class="btn btn-sm" data-xl-split="' + i + '">Tách thành dòng riêng</button></div>' : "";
      return '<div class="xl' + (CYC.rows[i].off === true ? " is-off" : "") + '" data-ev="' + i + '" data-xl="1">' + offTag(CYC.rows[i]) + '<div class="xl-id"><input class="cyc-id" type="number" min="1" step="1" value="' + ln.id + '" aria-label="ID dòng"></div>' +
        '<div class="xl-need"><div id="cycExch' + i + '"></div></div><div class="xl-arrow">→</div>' +
        '<div class="xl-get"><div id="cycRewards' + i + '"></div></div>' +
        '<div class="xl-n"><input class="cyc-ex-times" type="number" min="0" step="1" value="' + ln.times + '" aria-label="Lượt tối đa"></div>' +
        '<div class="xl-n"><input class="cyc-ex-vip" type="number" min="0" step="1" value="' + ln.vip + '" aria-label="VIP tối thiểu"></div>' +
        '<div class="xl-act"><button type="button" class="btn btn-sm" data-xl-up="' + i + '" title="Đẩy dòng lên (đổi sort)">⇅▲</button>' +
        '<button type="button" class="btn btn-sm" data-xl-down="' + i + '" title="Đẩy dòng xuống (đổi sort)">⇅▼</button>' +
        offBtn(i, CYC.rows[i]) + '<button type="button" class="btn btn-sm btn-danger" data-del="' + i + '">Xoá dòng</button></div>' +
        '<div class="xl-desc"><input class="xl-c1" maxlength="1000" value="' + esc(cl[0]) + '" placeholder="Mô tả khung trên (vd 100 Golden Key)" title="Phần trước &lt;&gt; (ActivityItemRender.js:25, ActiveView.js:918)" aria-label="Mô tả khung trên">' +
        '<input class="xl-c2" maxlength="1000" value="' + esc(cl[1]) + '" placeholder="Mô tả phụ (sau &lt;&gt;)" title="ActiveView.js:930/961" aria-label="Mô tả phụ"></div>' + warn + "</div>";
    };
    const xGroupHtml = (c, g) => {
      const grp = rowsToExchangeGroup(g.idx.map((i) => CYC.rows[i]));
      const h = grp.header;
      const cyc = optionsOf(ensureOption(CYC.meta.cycles.map((x) => ({ value: x.cycle, label: esc(x.cycle) + " — " + esc(x.label) })),
        h.cycle, (v) => ({ value: v, label: esc(v) + " — (không có trong danh sách)" })), h.cycle);
      return '<div class="xgrp" data-xgrp="1">' +
        '<div class="xh"><div class="toolbar">' +
          '<div class="field grow"><label title="Tên ở menu trái của game (ActiveView.js:444)">Tên nhóm (menu trái)</label><input class="xh-name" maxlength="100" value="' + esc(h.name) + '"></div>' +
          '<div class="field grow"><label title="Dòng thứ hai của tiêu đề khung phải (ActiveView.js:774)">Dòng phụ (tiêu đề khung phải)</label><input class="xh-sub" maxlength="100" value="' + esc(h.sub) + '"></div>' +
          '<div class="field grow"><label>kind</label><select class="xh-kind">' + kindOptions(h.kind, c.card) + "</select></div></div>" +
        '<div class="toolbar"><div class="field"><label>Chu kỳ</label><select class="xh-cycle">' + cyc + "</select></div>" +
          '<div class="field"><label title="Dòng Thời gian ở khung phải (ActiveView.js:786-834)">Bắt đầu (giờ VN)</label><input class="xh-from" maxlength="16" value="' + esc(vnText(h.from)) + '" style="width:150px" placeholder="2026-10-25 23:00"></div>' +
          '<div class="field"><label>Kết thúc (giờ VN)</label><input class="xh-to" maxlength="16" value="' + esc(vnText(h.to)) + '" style="width:150px" placeholder="2026-11-01 22:59"></div></div>' +
        '<p class="card-sub">Phần đầu (tên/kind/chu kỳ/giờ) áp cho cả ' + g.idx.length + " dòng; mô tả khung trên sửa riêng ở từng dòng.</p></div>" +
        '<div class="xl xl-head"><div class="xl-id">ID</div><div class="xl-need">CẦN (trừ đủ các món)</div><div class="xl-arrow"></div><div class="xl-get">NHẬN</div>' +
        '<div class="xl-n">Lượt tối đa</div><div class="xl-n">VIP</div><div class="xl-act"></div></div>' +
        g.idx.map((i, k) => lineHtml(i, grp.lines[k])).join("") +
        '<div class="toolbar" style="margin:8px 0"><button type="button" class="btn btn-sm" data-add-xl="1"' + (canWrite() ? "" : " disabled") + ">+ Thêm dòng đổi</button></div></div>";
    };
    // Xem trước ngắn như game: menu trái / tiêu đề khung phải / mô tả (từ sự kiện đầu nhóm).
    const previewHtml = (g) => {
      const e = CYC.rows[g.idx[0]];
      const t = String(e.title || "");
      const cut = t.indexOf(";");
      const cp = contentSplit(e.content);
      return '<div class="cyc-prev"><span class="muted">Game hiện:</span> menu trái <b>' + esc(g.name || "(không tên)") + "</b>" +
        (cut >= 0 ? ' · dòng phụ <b>' + esc(t.slice(cut + 1)) + "</b>" : "") +
        (cp[0] ? ' · mô tả «' + esc(cp[0].replace(/;/g, " / ").slice(0, 80)) + (cp[1] ? " …" : "") + "»" : "") + "</div>";
    };
    const cfgHtml = () => (CYC.configEvents || []).map((x) =>
      '<div class="cyc-ro"><b>' + esc(String(x.name || "").split(";")[0]) + "</b> <span class=\"badge\">chỉ đọc</span> " +
      '<span class="muted">nguồn: ConfigData.json bảng server_activity (id ' + esc(x.activity_id) + ", client Config.activity, ActiveView.js:548-554); " +
      "sửa ở file config — không sửa ở trang này (xem bảng Sự kiện trong config game bên dưới)</span></div>").join("");
    const tree = groupEvents(CYC.rows, CYC.meta);
    $("#cycRows").innerHTML = '<p class="card-sub">Game chỉ có đúng 5 thẻ cố định (ActiveView.js:52 _labelOrder [1,2,3,4,99]) nên không thêm/xoá thẻ được — chỉ thêm nhóm vào thẻ.</p>' +
      tree.map((c) => {
        const nEv = c.groups.reduce((sum, g) => sum + g.idx.length, 0);
        const groupsHtml = c.groups.map((g) => {
          const gKey = keyGrp(c.card, g.name);
          const ex = isExchangeGroup(CYC.rows, g.idx);
          const nEx = g.idx.filter((i) => Number(CYC.rows[i].types) === 15).length;
          const nOff = g.idx.filter((i) => CYC.rows[i].off === true).length;
          const allOff = nOff === g.idx.length;
          const grpOffBtn = '<button type="button" class="btn btn-sm cyc-sum-btn" data-off-grp="' + (allOff ? "0" : "1") + '"' + (canWrite() ? "" : ' disabled="disabled"') + ">" + (allOff ? "Bật cả nhóm" : "Tắt cả nhóm") + "</button>";
          const bulkBtn = '<button type="button" class="btn btn-sm" data-to-exch="1"' + (canWrite() ? "" : " disabled") + ">Chuyển cả nhóm sang đổi thưởng</button>";
          const warn = !ex && (nEx > 0 || c.card === 2)
            ? '<div class="cyc-exwarn" style="background:rgba(240,165,60,.12);border:1px solid #5b4525;color:#f7c877;border-radius:6px;padding:6px 10px;margin:8px 0">' +
              (nEx ? "Nhóm đang lẫn kiểu (" + nEx + " đổi thưởng / " + (g.idx.length - nEx) + " khác) — " : "Nhóm thuộc thẻ Đổi Thưởng nhưng chưa ở dạng bảng — ") + bulkBtn + "</div>"
            : "";
          return '<details class="cyc-grp cyc-l2" data-key="' + esc(gKey) + '"' + (CYC.open.has(gKey) ? " open" : "") + ">" +
            '<summary class="cyc-sum2"><b>' + esc(g.name || "(không tên)") + "</b> (" + g.idx.length + (ex ? " dòng đổi" : " sự kiện") + (nOff ? " · " + nOff + " đang tắt" : "") + ")" + grpOffBtn + delBtn("grp", "Xoá nhóm") + "</summary>" +
            '<div class="cyc-body2">' + warn + previewHtml(g) + (ex ? xGroupHtml(c, g)
              : '<div class="toolbar" style="margin:8px 0"><button type="button" class="btn btn-sm" data-add-grp="1"' + (canWrite() ? "" : " disabled") + ">+ Thêm vào nhóm này</button></div>" +
                ktBlocks(g.idx) +
                g.idx.map((i) => rowHtml(CYC.rows[i], i)).join("")) + "</div></details>";
        }).join("");
        const cKey = keyCard(c.card);
        return '<details class="cyc-card cyc-l1" data-key="' + esc(cKey) + '"' + (CYC.open.has(cKey) ? " open" : "") + ">" +
          '<summary class="cyc-sum1"><b>' + esc(c.title) + "</b> (" + c.groups.length + " nhóm · " + nEv + " sự kiện)" +
          '<button type="button" class="btn btn-sm cyc-sum-btn" data-add-card="' + c.card + '"' + (canWrite() ? "" : " disabled") + ">+ Thêm nhóm</button>" +
          (nEv ? delBtn("card", "Xoá cả thẻ") : "") + "</summary>" +
          '<div class="cyc-body1">' + (groupsHtml || '<div class="empty">Chưa có sự kiện trong thẻ này.</div>') + (c.card === 99 ? cfgHtml() : "") + "</div></details>";
      }).join("");
    CYC.rows.forEach((e, i) => {
      if (!$("#cycRewards" + i)) return;
      mountRewards("cycRewards" + i, e.rewards, { empty: true, addLabel: "+" });
      mountRewards("cycExch" + i, e.types === 15 ? EXS[i].items : [], { empty: true, addLabel: "+", note: $("#cycExch" + i).closest(".xl") ? "" : "Đủ các dòng này mới đổi được 1 lượt." });
    });
    // Đổi types ⇒ hiện/ẩn ngay khối đổi thưởng. Rời khỏi types 15 mà ô conditions còn chuỗi đổi thưởng ⇒ về mốc "1".
    $$("#cycRows .cyc-types").forEach((s) => s.addEventListener("change", () => {
      const box = s.closest("[data-ev]");
      const ex = Number(s.value) === 15;
      if (ex !== (Number(CYC.rows[Number(box.dataset.ev)].types) === 15)) { syncEdits(); paint(); return; } // T48: đổi dạng ngay
      if ((Number(s.value) === 14) !== (Number(CYC.rows[Number(box.dataset.ev)].types) === 14)) { syncEdits(); paint(); return; } // hiện/ẩn ô giá gói
      box.querySelector(".cyc-cond-wrap").style.display = ex ? "none" : "";
      box.querySelector(".cyc-exch").style.display = ex ? "" : "none";
      const cond = box.querySelector(".cyc-cond");
      if (!ex && cond.value.includes(";")) cond.value = "1";
    }));
    const setOff = (idx, on) => {
      syncEdits();
      idx.forEach((i) => { if (CYC.rows[i]) CYC.rows[i].off = on ? true : undefined; });
      paint();
      setDirty(true);
    };
    $$("#cycRows [data-off]").forEach((b) => b.addEventListener("click", () => setOff([Number(b.dataset.off)], CYC.rows[Number(b.dataset.off)].off !== true)));
    $$("#cycRows [data-off-grp]").forEach((b) => b.addEventListener("click", (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      setOff(idxOf(b.closest(".cyc-grp")), b.dataset.offGrp === "1");
    }));
    $$("#cycRows [data-del]").forEach((b) => b.addEventListener("click", () => {
      syncEdits();
      CYC.rows.splice(Number(b.dataset.del), 1);
      paint();
      setDirty(true);
    }));
    const idxOf = (det) => Array.from(det.querySelectorAll("[data-ev]")).map((el) => Number(el.dataset.ev));
    const maxIdOfKind = (kind) => nextEventId(CYC.rows, kind) - 1;
    // T48: chuyển cả nhóm sang đổi thưởng (types 15); giữ tên nhóm nên trạng thái mở vẫn đúng.
    $$("#cycRows [data-to-exch]").forEach((b) => b.addEventListener("click", (ev) => {
      ev.preventDefault();
      const det = b.closest(".cyc-grp");
      const idx = idxOf(det);
      if (!idx.length) return;
      if (!confirm("Chuyển cả nhóm " + det.querySelector(".cyc-sum2 b").textContent + " (" + idx.length + " sự kiện) sang đổi thưởng? Bấm Lưu để áp dụng.")) return;
      syncEdits();
      CYC.rows = toExchangeGroup(CYC.rows, idx);
      paint();
      setDirty(true);
    }));
    // Thêm dòng mới chép tên/kind/types/chu kỳ/khoảng/mốc/phần thưởng của sự kiện cuối nhóm; sort = nhỏ nhất - 1.
    $$("#cycRows [data-add-grp]").forEach((b) => b.addEventListener("click", () => {
      syncEdits(); // giữ chữ đang gõ ở các thẻ khác trước khi vẽ lại
      const idx = idxOf(b.closest(".cyc-grp"));
      const last = idx.slice().sort((a, c) => (CYC.rows[c].sort - CYC.rows[a].sort) || (CYC.rows[a].id - CYC.rows[c].id)).pop();
      const src = CYC.rows[last];
      const gName = b.closest(".cyc-grp").dataset.key.split("|").slice(1).join("|"); // khóa nhóm = "g:<thẻ>|<tên>"
      const minSort = Math.min(...idx.map((i) => CYC.rows[i].sort));
      // Object.assign: push(a, b) từng đẩy {} thành dòng rỗng thứ hai ⇒ "(không tên)" ở Sự Kiện Khác.
      CYC.rows.push(Object.assign({
        id: nextEventId(CYC.rows, src.kind), title: gName + ";Mục mới", content: "", kind: src.kind, types: src.types, conditions: src.conditions,
        cycle: src.cycle, why: "", from: src.from, to: src.to, sort: minSort - 1,
        rewards: src.rewards.map((r) => Object.assign({}, r)),
      }, Number(src.pack_usd) > 0 ? { pack_usd: Number(src.pack_usd), pack_days: Number(src.pack_days) || 30 } : {}));
      openRowGroup(CYC.rows.length - 1);
      paint();
      setDirty(true);
    }));
    // Bảng dòng đổi: thêm dòng / đổi thứ tự / tách dòng trùng món. Luôn syncEdits trước khi vẽ lại.
    $$("#cycRows [data-add-xl]").forEach((b) => b.addEventListener("click", () => {
      syncEdits();
      const idx = idxOf(b.closest(".cyc-grp"));
      CYC.rows = appendExchangeLine(CYC.rows, idx, maxIdOfKind(CYC.rows[idx[0]].kind));
      openRowGroup(CYC.rows.length - 1);
      paint();
      setDirty(true);
    }));
    const moveLine = (b, dir) => {
      syncEdits();
      const i = Number(b.dataset[dir < 0 ? "xlUp" : "xlDown"]);
      CYC.rows = moveExchangeLine(CYC.rows, idxOf(b.closest(".cyc-grp")), i, dir);
      openRowGroup(i);
      paint();
      setDirty(true);
    };
    $$("#cycRows [data-xl-up]").forEach((b) => b.addEventListener("click", () => moveLine(b, -1)));
    $$("#cycRows [data-xl-down]").forEach((b) => b.addEventListener("click", () => moveLine(b, 1)));
    $$("#cycRows [data-xl-split]").forEach((b) => b.addEventListener("click", () => {
      syncEdits();
      const i = Number(b.dataset.xlSplit);
      const idx = idxOf(b.closest(".cyc-grp"));
      const g = rowsToExchangeGroup(idx.map((x) => CYC.rows[x]));
      const k = idx.slice().sort((a, c) => ((Number(CYC.rows[c].sort) || 0) - (Number(CYC.rows[a].sort) || 0)) || (CYC.rows[a].id - CYC.rows[c].id)).indexOf(i);
      const lines = g.lines.slice();
      lines.splice(k, 1, ...exchangeSplitLine(g.lines[k]));
      const rest = removeByIdx(CYC.rows, idx);
      const base = maxIdOfKind(g.header.kind);
      CYC.rows = rest.concat(exchangeGroupToRows(g.header, lines, base));
      openRowGroup(CYC.rows.length - 1);
      paint();
      setDirty(true);
    }));
    // + Thêm nhóm trong thẻ: hỏi tên, tạo 1 sự kiện kind đầu của thẻ, mở sẵn nhóm.
    $$("#cycRows [data-add-card]").forEach((b) => b.addEventListener("click", (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const card = CYC.meta.cards.find((c) => c.card === Number(b.dataset.addCard));
      const name = (prompt("Tên nhóm mới (hiện ở menu trái của game, thẻ " + card.title + "):", "") || "").trim();
      if (!name) return;
      syncEdits();
      CYC.rows.push(newGroupRow(CYC.rows, card, name, Math.floor(Date.now() / 1000)));
      openRowGroup(CYC.rows.length - 1);
      paint();
      setDirty(true);
    }));
    // Xoá cả nhóm / cả thẻ: chép chữ đang nhập về rows trước, bỏ đúng các dòng trong khối, vẽ lại, đánh dấu chưa lưu.
    $$("#cycRows [data-del-grp]").forEach((b) => b.addEventListener("click", (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const det = b.closest(".cyc-grp");
      const idx = idxOf(det);
      if (!confirm("Xoá nhóm " + det.querySelector(".cyc-sum2 b").textContent + " (" + idx.length + " sự kiện)? Bấm Lưu để áp dụng.")) return;
      syncEdits();
      CYC.rows = removeByIdx(CYC.rows, idx);
      paint();
      setDirty(true);
    }));
    $$("#cycRows [data-del-card]").forEach((b) => b.addEventListener("click", (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const det = b.closest(".cyc-card");
      const idx = idxOf(det);
      const nGrp = det.querySelectorAll(".cyc-grp").length;
      if (!confirm('Xoá cả thẻ "' + det.querySelector(".cyc-sum1 b").textContent + '": ' + nGrp + " nhóm, " + idx.length + " sự kiện? Bấm Lưu để áp dụng.")) return;
      syncEdits();
      CYC.rows = removeByIdx(CYC.rows, idx);
      paint();
      setDirty(true);
    }));
    renderCycGroups();
    applyFilter();
    // Xem trước "Đang chạy: …" của từng khối thời gian theo đúng windowOf (ghi trước khi lưu).
    $$("#cycRows .kt").forEach((b) => {
      const upd = () => {
        const e = { cycle: selectValue(b.querySelector(".kt-cycle"), "forever"),
          from: vnParse(b.querySelector(".kt-from").value), to: vnParse(b.querySelector(".kt-to").value) };
        const w = cycWindow(e, Math.floor(Date.now() / 1000));
        b.querySelector(".kt-prev").textContent = "Đang chạy: " + vnText(w.from) + " – " + vnText(w.to);
      };
      b.addEventListener("input", upd);
      b.addEventListener("change", upd);
    });
    refreshNewCycle(CYC.rows);
  };
  paint();
  mountCycleTools();
  // Mọi thay đổi trong danh sách (gõ, chọn, bấm thêm/xoá dòng) ⇒ đánh dấu chưa lưu + kiểm cảnh báo chu kỳ mới.
  $("#cycRows").addEventListener("input", () => { setDirty(true); refreshNewCycle(collect()); });
  $("#cycRows").addEventListener("change", () => { setDirty(true); refreshNewCycle(collect()); });
  $("#cycRows").addEventListener("click", (ev) => { if (!ev.target.closest("summary")) setDirty(true); });
  $("#cycRows").addEventListener("toggle", (ev) => {
    const d = ev.target;
    if (!d.dataset || !d.dataset.key || queryText()) return;
    if (d.open) CYC.open.add(d.dataset.key); else CYC.open.delete(d.dataset.key);
    saveCycOpen();
  }, true);
  $("#cycSearch").addEventListener("input", applyFilter);
  // Bấm nút trên dòng tiêu đề (kể cả nút disabled khi không có quyền ghi) không được đóng/mở khối.
  $("#cycRows").addEventListener("click", (ev) => {
    const s = ev.target.closest("summary");
    const b = s && s.querySelector(".cyc-sum-btn");
    if (!b) return;
    const r = b.getBoundingClientRect();
    const inBtn = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
    if (inBtn || ev.target.closest(".cyc-sum-btn")) ev.preventDefault();
  }, true);

  // Đọc lại toàn bộ ô nhập -> danh sách sự kiện gửi lên server.
  const collect = () => CYC.rows.map((e, i) => {
    const box = $('#cycRows [data-ev="' + i + '"]');
    const num = (sel, root) => Number((root || box).querySelector(sel).value || 0);
    const rewards = collectRewards("cycRewards" + i);
    const ty = Number(selectValue(box.querySelector(".cyc-types"), e.types));
    if (box.dataset.xl) {
      // Dòng đổi: phần đầu nhóm (tên/dòng phụ/kind/chu kỳ/giờ) áp cho MỌI dòng; mô tả (content) riêng từng dòng; sort + why giữ từ rows.
      const h = box.closest("[data-xgrp]");
      const hv = (sel) => h.querySelector(sel).value;
      return {
        id: num(".cyc-id"),
        title: exchangeTitle({ name: hv(".xh-name"), sub: hv(".xh-sub") }),
        content: contentJoin(box.querySelector(".xl-c1").value, box.querySelector(".xl-c2").value),
        kind: Number(selectValue(h.querySelector(".xh-kind"), e.kind)), types: 15, cycle: selectValue(h.querySelector(".xh-cycle"), e.cycle),
        conditions: exchangeBuild({ times: box.querySelector(".cyc-ex-times").value, vip: box.querySelector(".cyc-ex-vip").value, items: collectRewards("cycExch" + i) }),
        from: vnParse(hv(".xh-from")), to: vnParse(hv(".xh-to")),
        sort: Number(e.sort) || 0, rewards, why: String(e.why || ""),
      };
    }
    // J164: chu kỳ/from/to lấy từ KHỐI "Thời gian sự kiện" của kind trong nhóm (mọi mốc cùng kind dùng
    // chung một khung — groupTimeErrors ở server chặn nếu lệch). Không có khối ⇒ giữ giá trị của dòng.
    const kk = Number(selectValue(box.querySelector(".cyc-kind"), e.kind));
    const grp = box.closest(".cyc-grp");
    const kt = (grp && grp.querySelector('.kt[data-kt="' + kk + '"]')) || (grp && grp.querySelector(".kt"));
    return Object.assign({
      id: num(".cyc-id"),
      title: box.querySelector(".cyc-title").value.trim(),
      content: contentJoin(box.querySelector(".cyc-c1").value, box.querySelector(".cyc-c2").value),
      kind: kk,
      types: ty,
      cycle: kt ? selectValue(kt.querySelector(".kt-cycle"), e.cycle) : e.cycle,
      conditions: ty === 15
        ? exchangeBuild({ times: box.querySelector(".cyc-ex-times").value, vip: box.querySelector(".cyc-ex-vip").value, items: collectRewards("cycExch" + i) })
        : box.querySelector(".cyc-cond").value.trim(),
      from: kt ? vnParse(kt.querySelector(".kt-from").value) : e.from,
      to: kt ? vnParse(kt.querySelector(".kt-to").value) : e.to,
      sort: num(".cyc-sort"),
      rewards,
      why: box.querySelector(".cyc-why").value.trim(),
    }, packOf(box, ty, e));
  });

  // Trước mọi lần vẽ lại từ nút Xoá / Thêm: chép chữ đang nhập trên form về CYC.rows để không mất.
  const syncEdits = () => { CYC.rows = mergeEdited(CYC.rows, collect()); };

  $("#cycAdd").addEventListener("click", () => {
    syncEdits();
    const k0 = CYC.meta.cards[0].kinds[0];
    CYC.rows.push({
      id: nextEventId(CYC.rows, k0), title: "Sự kiện mới;Mô tả ngắn", content: "", kind: CYC.meta.cards[0].kinds[0],
      types: 5, conditions: "1", cycle: "week", why: "",
      from: vnParse(vnText(Math.floor(Date.now() / 1000) - 86400)),
      to: vnParse(vnText(Math.floor(Date.now() / 1000) + 6 * 86400 - 60)), sort: 0,
      rewards: [{ type: 3, item_id: 0, amount: 1000 }],
    });
    openRowGroup(CYC.rows.length - 1);
    paint();
    setDirty(true);
  });

  // Thanh lưu ghim đáy: bấm = đúng nút "Lưu lịch sự kiện" cũ (cùng kiểm quyền, lý do, ghi file).
  $("#cycSaveBar").addEventListener("click", () => $("#cycSave").click());

  // XEM TRƯỚC: server dry_run trả diff đầy đủ (không ghi gì); admin đọc rồi mới bấm đồng ý lưu.
  const cycShort = (s, n) => { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n) + "…" : s; };
  const cycFmt = (f, v) => {
    if (f === "from" || f === "to") return vnText(v) || "—";
    if (v === undefined) return "—";
    return cycShort(JSON.stringify(v), 60);
  };
  const cycPreviewLines = (changes, events) => {
    const titleOf = {};
    (events || []).forEach((e) => { titleOf[Number(e.id)] = e.title; });
    const out = [];
    changes.forEach((c) => {
      const title = cycShort(titleOf[c.id] || (c.after && c.after.title) || (c.before && c.before.title) || "", 30);
      if (c.action === "add") out.push("#" + c.id + " THÊM " + title);
      else if (c.action === "remove") out.push("#" + c.id + " XOÁ");
      else (c.fields || []).forEach((f) => out.push("#" + c.id + " " + title + ": " + f + ": " + cycFmt(f, c.before[f]) + " → " + cycFmt(f, c.after[f])));
    });
    return out;
  };
  $("#cycSave").addEventListener("click", async () => {
    if (!guardWrite()) return;
    const reason = $("#cycReason").value.trim();
    if (!reason) return toast("Bắt buộc nhập lý do", true);
    const msg = $("#cycMsg");
    const body = { events: mergeEdited(CYC.rows, collect()), reason, reset_hour: CYC.file.reset_hour };
    // J164: dời `from` của cửa sổ đang chạy ⇒ người chơi sang chu kỳ mới (mất tiến độ + "đã nhận"): bắt
    // tích ô xác nhận; server cũng từ chối 409 nếu thiếu confirm_new_cycle.
    if (refreshNewCycle(body.events).length) {
      const cb = $("#cycNewCycle");
      if (!cb || !cb.checked) return toast("Đổi giờ bắt đầu ⇒ người chơi sang chu kỳ mới: tích ô xác nhận trước khi lưu", true);
      body.confirm_new_cycle = true;
    }
    try {
      const pre = await api("/api/cycle/events", { method: "POST", body: Object.assign({}, body, { dry_run: true }) });
      const lines = cycPreviewLines(pre.changes || [], body.events);
      if (!lines.length) return toast("Không có thay đổi nào để lưu");
      const n = pre.changes.length;
      if (!confirm("Sẽ lưu " + n + " thay đổi:\n\n" + lines.slice(0, 40).join("\n") +
        (lines.length > 40 ? "\n… (+" + (lines.length - 40) + ")" : "") + "\n\nĐồng ý lưu?")) return;
      const out = await api("/api/cycle/events", { method: "POST", body });
      CYC.rows = out.events.map(cycNormalize);
      CYC.base = out.events.map(cycNormalize);
      paint();
      setDirty(false);
      const changed = out.changes.map((c) => "#" + c.id + " " + c.action + (c.fields ? " (" + c.fields.join(", ") + ")" : "")).join("; ");
      toast("Đã lưu " + out.events_file.count + " sự kiện");
      msg.textContent = "Đã ghi file lịch sự kiện (" + out.events_file.count + " sự kiện, nhật ký GM #" + out.audit.id + ")" +
        (changed ? " — đổi: " + changed : "") +
        (out.warnings && out.warnings.length ? " · cảnh báo: " + out.warnings.join("; ") : "");
    } catch (e) {
      toast(e.message, true);
      msg.textContent = "";
    }
  });
}

// ============================================================================
// T31 (#177): TẠO CHUỖI MỐC · NHÂN BẢN · XEM TRƯỚC · NHÓM SỰ KIỆN
// ============================================================================
// Người chơi thấy MỖI MỐC là MỘT sự kiện (cùng tên/kind/giờ, khác conditions + quà). Form dưới đây
// nhập MỘT lần rồi sinh đủ N sự kiện, còn kiểm luật/ghi file/nhật ký GM/NOTIFY vẫn nằm ở
// api/cycle.js writeEvents — không có đường ghi thứ hai.
const CYC_UI = { filter: "all" };

// Cửa sổ đang chạy của sự kiện — CHÉP đúng work/server/events_schema.js windowOf để bộ lọc của admin
// không nói khác game.
function cycWindow(e, now) {
  const from0 = Number(e.from) || 0, to0 = Number(e.to) || 0;
  if (!from0 || !to0 || to0 <= from0) return { from: now - 86400, to: now + 3650 * 86400 };
  if (String(e.cycle || "forever") === "forever") return { from: from0, to: to0 };
  const len = to0 - from0 + 60;
  const k = Math.max(0, Math.floor((now - from0) / len));
  return { from: from0 + k * len, to: from0 + k * len + len - 60 };
}
const CYC_PHASE_LABEL = { open: "Đang mở", upcoming: "Sắp mở", ended: "Đã hết" };
function cycPhase(e, now) {
  const w = cycWindow(e, now);
  if (now < w.from) return "upcoming";
  if (now > w.to) return "ended";
  return "open";
}

// Tên quà đọc từ catalog vật phẩm của admin (lib/catalog.js qua /api/mail/catalog) — không cần client.
function cycRewardName(type, id) {
  const rows = rewardRows[Number(type)];
  const hit = rows && rows.find((x) => x.id === Number(id));
  return hit ? hit.name : "#" + id;
}
function cycRewardText(r) {
  const meta = REWARD_TYPES.find((t) => t.type === Number(r.type));
  if (!meta) return "#" + r.type;
  if (!meta.picker) return meta.label + " ×" + fmt(r.amount);
  return cycRewardName(r.type, r.item_id) + " ×" + fmt(r.amount);
}
function cycRewardsCell(list) {
  if (!list || !list.length) return '<span class="muted">—</span>';
  return list.map((r) => esc(cycRewardText(r))).join(" · ");
}
// Nạp tên của 3 bảng vật phẩm có ô chọn (một lần/trang); xong thì vẽ lại phần đang hiện.
function primeCycCatalog(after) {
  Promise.all([loadCatalog(1), loadCatalog(2), loadCatalog(12)]).then(() => { if (after) after(); }).catch(() => {});
}
function cycKindLabel(kind) {
  const k = CYC.meta && CYC.meta.kinds.find((x) => x.kind === Number(kind));
  return k ? "kind " + k.kind + " · thẻ " + k.card + " " + k.card_title : "kind " + kind;
}
function cycKindOptions(cur) {
  return optionsOf(ensureOption((CYC.meta ? CYC.meta.kinds : []).map((k) => ({ value: k.kind, label: k.kind + " — thẻ " + k.card + " " + esc(k.card_title) })),
    cur, (v) => ({ value: v, label: v + " — kind tự do (thẻ Sự Kiện Khác)" })), cur);
}

// Nhóm sự kiện theo kind + tên chính (phần trước ";" = một chuỗi mốc của người chơi).
function cycBuildGroups(rows, now) {
  const map = new Map();
  for (const e of rows) {
    const name = String(e.title || "").split(";")[0].trim();
    const key = Number(e.kind) + "|" + name;
    if (!map.has(key)) map.set(key, { key, kind: Number(e.kind), title: name, sort: Number(e.sort) || 0, rows: [] });
    map.get(key).rows.push(e);
  }
  const out = Array.from(map.values());
  for (const g of out) {
    g.rows.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
    g.phases = g.rows.map((e) => cycPhase(e, now));
    g.phase = g.phases.includes("open") ? "open" : g.phases.includes("upcoming") ? "upcoming" : "ended";
  }
  out.sort((a, b) => (b.sort - a.sort) || (b.kind - a.kind) || a.title.localeCompare(b.title));
  return out;
}

function renderCycGroups() {
  const box = $("#cycGroups");
  if (!box) return;
  const now = Math.floor(Date.now() / 1000);
  const groups = cycBuildGroups(CYC.rows, now);
  const filters = [["all", "Tất cả"], ["open", "Đang mở"], ["upcoming", "Sắp mở"], ["ended", "Đã hết"]];
  const shown = groups.filter((g) => CYC_UI.filter === "all" || g.rows.some((e) => cycPhase(e, now) === CYC_UI.filter));
  box.innerHTML = '<div class="toolbar"><span class="muted">' + groups.length + " nhóm · " + CYC.rows.length + " sự kiện</span>" +
    filters.map((f) => '<button type="button" class="btn btn-sm' + (CYC_UI.filter === f[0] ? " btn-primary" : "") +
      '" data-cycf="' + f[0] + '">' + f[1] + "</button>").join("") + "</div>" +
    (shown.length ? shown.map((g) => {
      const openRows = g.rows.filter((e) => cycPhase(e, now) === "open").length;
      return '<details class="cyc-grp" open style="border:1px solid #1d3040;border-radius:8px;padding:8px 10px;margin-top:8px">' +
        '<summary style="cursor:pointer"><b>' + esc(g.title || "(không tên)") + "</b> " +
        '<span class="muted">' + esc(cycKindLabel(g.kind)) + " · " + g.rows.length + " mốc · " + openRows + " đang mở</span> " +
        badge(CYC_PHASE_LABEL[g.phase], g.phase === "open" ? "ok" : g.phase === "upcoming" ? "admin" : "bad") + "</summary>" +
        '<div class="toolbar" style="margin-top:6px"><button type="button" class="btn btn-sm" data-dup="' + g.rows[0].id +
        '" data-dup-mode="chain"' + (canWrite() ? "" : " disabled") + ">Nhân bản cả chuỗi (" + g.rows.length + " mốc)</button></div>" +
        '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Mốc</th><th>Điều kiện</th><th>Thời gian</th><th>Quà</th><th></th></tr></thead><tbody>' +
        g.rows.map((e) => {
          const w = cycWindow(e, now);
          return "<tr><td class=\"num\">" + e.id + "</td><td><b>" + esc(String(e.title || "").split(";").slice(1).join(";") || "—") +
            "</b></td><td>" + esc(e.conditions) + "</td><td class=\"nowrap\">" + dt(w.from * 1000) + " → " + dt(w.to * 1000) +
            "</td><td>" + cycRewardsCell(e.rewards) + "</td><td><button type=\"button\" class=\"btn btn-sm\" data-dup=\"" + e.id +
            '" data-dup-mode="event"' + (canWrite() ? "" : " disabled") + ">Nhân bản</button></td></tr>";
        }).join("") + "</tbody></table></div></details>";
    }).join("") : '<div class="empty">Không có sự kiện nào ở mức lọc này.</div>');
  $$("#cycGroups [data-cycf]").forEach((b) => b.addEventListener("click", () => {
    CYC_UI.filter = b.dataset.cycf;
    renderCycGroups();
  }));
  $$("#cycGroups [data-dup]").forEach((b) => b.addEventListener("click", () => openCycDupModal(Number(b.dataset.dup), b.dataset.dupMode)));
}

// Nhân bản 1 sự kiện hoặc cả chuỗi sang khoảng thời gian khác / kind khác; id mới do server tự cấp.
function openCycDupModal(seedId, mode) {
  if (!guardWrite()) return;
  const seed = CYC.rows.find((e) => Number(e.id) === Number(seedId));
  if (!seed) return toast("Không thấy sự kiện #" + seedId, true);
  const name = String(seed.title || "").split(";")[0].trim();
  const src = mode === "chain"
    ? CYC.rows.filter((e) => Number(e.kind) === Number(seed.kind) && String(e.title || "").split(";")[0].trim() === name)
    : [seed];
  const dFrom = Math.min.apply(null, src.map((e) => Number(e.from) || 0));
  const dTo = Math.max.apply(null, src.map((e) => Number(e.to) || 0));
  const len = Math.max(60, dTo - dFrom + 60);
  const nFrom = dFrom + len, nTo = dTo + len;      // mặc định: chu kỳ kế tiếp (tuần sau với cycle week)
  openModal({
    title: "Nhân bản " + (mode === "chain" ? "cả chuỗi (" + src.length + " mốc)" : "sự kiện #" + seed.id),
    body: '<p class="card-sub">' + (mode === "chain" ? "Chuỗi" : "Sự kiện") + ': <b>' + esc(seed.title || "") +
      "</b> · " + esc(cycKindLabel(seed.kind)) + "</p>" +
      '<div class="toolbar"><div class="field grow"><label for="dupFrom">Bắt đầu mới (giờ VN)</label>' +
      '<input id="dupFrom" maxlength="16" value="' + esc(cycVnText(nFrom)) + '"></div>' +
      '<div class="field grow"><label for="dupTo">Kết thúc mới (giờ VN)</label>' +
      '<input id="dupTo" maxlength="16" value="' + esc(cycVnText(nTo)) + '"></div></div>' +
      '<div class="field" style="margin-top:10px"><label for="dupKind">kind mới (để trống = giữ nguyên)</label>' +
      '<select id="dupKind"><option value="">— giữ nguyên (' + seed.kind + ") —</option>" + cycKindOptions(seed.kind) + "</select></div>" +
      '<div class="field" style="margin-top:10px"><label for="dupReason">Lý do (bắt buộc)</label>' +
      '<input id="dupReason" maxlength="300" placeholder="vd: mở lại chuỗi tuần sau theo kế hoạch"></div>',
    okLabel: "Nhân bản",
    onOk: async () => {
      const from = cycVnParse($("#dupFrom").value), to = cycVnParse($("#dupTo").value);
      const reason = $("#dupReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      if (from <= 0 || to <= 0) throw new Error("Nhập đủ thời gian bắt đầu/kết thúc (giờ VN, vd 2026-11-02 00:00)");
      if (to <= from) throw new Error("Thời gian kết thúc phải sau thời gian bắt đầu");
      const kind = $("#dupKind").value;
      const out = await api("/api/cycle/duplicate", { method: "POST", body: { ids: src.map((e) => e.id), mode, from, to, kind: kind === "" ? null : Number(kind), reason } });
      toast("Đã nhân bản " + out.created.length + " sự kiện (id " + out.created.map((e) => e.id).join(", ") + ")");
      await pageCycle(CYC.pageMeta);
    },
  });
}

// Form "Tạo chuỗi mốc": một lần nhập chung + bảng dòng mốc; lưu MỘT lần.
function openCycChainModal() {
  if (!guardWrite()) return;
  const now = Math.floor(Date.now() / 1000);
  const dayStart = Math.floor((now + 7 * 3600) / 86400) * 86400 - 7 * 3600;   // 00:00 giờ VN hôm nay
  const rows = [{ label: "Mốc 1", conditions: "1", rewards: [{ type: 3, item_id: 0, amount: 1000 }] }];
  let previewOn = false;

  const paint = () => {
    const box = $("#chRows");
    if (!box) return;
    box.innerHTML = rows.map((r, i) => {
      return '<div class="card" data-mi="' + i + '" style="background:#101a25;margin-top:8px">' +
        '<div class="toolbar"><div class="field grow"><label>Nhãn mốc (dòng phụ sau ";")</label>' +
        '<input class="mi-label" maxlength="80" value="' + esc(r.label) + '"></div>' +
        '<div class="field"><label>conditions (mốc nhận)</label>' +
        '<input class="mi-cond" maxlength="60" value="' + esc(r.conditions) + '" style="width:150px" placeholder="vd 100 hoặc 3,1"></div>' +
        '<button type="button" class="btn btn-sm btn-danger" data-midel="' + i + '">Xoá mốc</button></div>' +
        '<div class="field" style="margin-top:6px"><label>Quà riêng của mốc</label><div id="chRw' + i + '"></div></div>' +
        "</div>";
    }).join("") || '<div class="empty">Chưa có mốc nào.</div>';
    rows.forEach((r, i) => mountRewards("chRw" + i, r.rewards, { empty: true, search: true }));
    $$("#chRows [data-midel]").forEach((b) => b.addEventListener("click", () => {
      collect();
      rows.splice(Number(b.dataset.midel), 1);
      paint();
      if (previewOn) renderPreview();
    }));
    if (previewOn) renderPreview();
  };

  const collect = () => {
    $$("#chRows [data-mi]").forEach((el, i) => {
      rows[i].label = el.querySelector(".mi-label").value.trim();
      rows[i].conditions = el.querySelector(".mi-cond").value.trim();
      rows[i].rewards = collectRewards("chRw" + i);
    });
    return rows;
  };

  const base = () => ({
    title: $("#chTitle").value.trim(),
    kind: Number($("#chKind").value),
    types: Number($("#chTypes").value),
    cycle: $("#chCycle").value,
    from: cycVnParse($("#chFrom").value),
    to: cycVnParse($("#chTo").value),
    sort: Number($("#chSort").value || 0),
    content: $("#chContent").value.trim(),
    why: $("#chWhy").value.trim(),
  });

  const renderPreview = () => {
    collect();
    const b = base();
    const box = $("#chPreview");
    if (!box) return;
    box.innerHTML = '<h4 style="margin:10px 0 6px">Xem trước — ' + rows.length + " sự kiện, mỗi mốc một sự kiện</h4>" +
      '<div class="table-wrap"><table><thead><tr><th>#</th><th>Tên hiện trong màn Hoạt động</th><th>Điều kiện</th><th>Quà (tên × số lượng)</th></tr></thead><tbody>' +
      rows.map((r, i) => "<tr><td class=\"num\">" + (i + 1) + "</td><td><b>" + esc(b.title || "(chưa nhập tên)") +
        "; " + esc(r.label || "Mốc " + (i + 1)) + "</b></td><td>" + esc(r.conditions || "—") + "</td><td>" +
        cycRewardsCell(r.rewards) + "</td></tr>").join("") + "</tbody></table></div>" +
      '<p class="card-sub">Thời gian: ' + esc(cycVnText(b.from) || "?") + " → " + esc(cycVnText(b.to) || "?") +
      " (giờ VN) · " + esc($("#chCycle").value) + " · " + esc(cycKindLabel(b.kind)) + "</p>";
  };

  openModal({
    title: "Tạo chuỗi mốc — một lần lưu ra N sự kiện",
    body:
      '<p class="card-sub">Nhập chung tên/kind/types/chu kỳ/thời gian/nội dung MỘT lần, rồi thêm từng dòng mốc ' +
      "(conditions + quà riêng). Mỗi mốc thành một sự kiện cùng tên/kind/giờ, id tự cấp liên tiếp.</p>" +
      '<div class="toolbar"><div class="field grow"><label for="chTitle">Tên chuỗi</label>' +
      '<input id="chTitle" maxlength="200" placeholder="vd 2026 - 7D Login"></div>' +
      '<div class="field"><label for="chKind">kind</label><select id="chKind">' + cycKindOptions((CYC.meta.cards[0].kinds[0])) + "</select></div>" +
      '<div class="field"><label for="chTypes">types</label><select id="chTypes">' +
      CYC.meta.types.map((t) => '<option value="' + t.types + '"' + (t.types === 7 ? " selected" : "") + ">" + t.types + " — " + esc(t.label) + "</option>").join("") + "</select></div></div>" +
      '<div class="toolbar"><div class="field"><label for="chCycle">Chu kỳ</label><select id="chCycle">' +
      CYC.meta.cycles.map((c) => '<option value="' + esc(c.cycle) + '"' + (c.cycle === "week" ? " selected" : "") + ">" + esc(c.cycle) + " — " + esc(c.label) + "</option>").join("") + "</select></div>" +
      '<div class="field"><label for="chFrom">Bắt đầu (giờ VN)</label><input id="chFrom" maxlength="16" value="' + esc(cycVnText(dayStart)) + '" style="width:150px"></div>' +
      '<div class="field"><label for="chTo">Kết thúc (giờ VN)</label><input id="chTo" maxlength="16" value="' + esc(cycVnText(dayStart + 7 * 86400 - 60)) + '" style="width:150px"></div>' +
      '<div class="field"><label for="chSort">sort</label><input id="chSort" type="number" min="0" step="1" value="0" style="width:90px"></div></div>' +
      '<div class="field"><label for="chContent">Nội dung hiện trong màn Hoạt động</label><input id="chContent" maxlength="1000"></div>' +
      '<div class="field"><label for="chWhy">Ghi chú nội bộ (why)</label><input id="chWhy" maxlength="500"></div>' +
      '<div class="toolbar" style="margin-top:10px"><b>Danh sách mốc</b>' +
      '<button type="button" class="btn btn-sm" id="chAdd">+ Thêm mốc</button>' +
      '<button type="button" class="btn btn-sm" id="chPreviewBtn">Xem trước</button></div>' +
      '<div id="chRows"></div><div id="chPreview"></div>' +
      '<div class="field" style="margin-top:10px"><label for="chReason">Lý do (bắt buộc)</label>' +
      '<input id="chReason" maxlength="300" placeholder="vd: mở chuỗi 7 mốc theo kế hoạch tuần"></div>',
    okLabel: "Lưu chuỗi",
    onOk: async () => {
      collect();
      const b = base();
      const reason = $("#chReason").value.trim();
      if (!b.title) throw new Error("Nhập tên chuỗi");
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      if (!b.from || !b.to) throw new Error("Nhập đủ thời gian bắt đầu/kết thúc (giờ VN)");
      if (b.to <= b.from) throw new Error("Thời gian kết thúc phải sau thời gian bắt đầu");
      if (!rows.length) throw new Error("Thêm ít nhất một mốc");
      const out = await api("/api/cycle/chain", { method: "POST", body: { base: b, milestones: rows, reason } });
      toast("Đã tạo " + out.created.length + " sự kiện: id " + out.created.map((e) => e.id).join(", "));
      await pageCycle(CYC.pageMeta);
    },
  });
  paint();
  $("#chAdd").addEventListener("click", () => {
    collect();
    rows.push({ label: "Mốc " + (rows.length + 1), conditions: String(rows.length + 1), rewards: [{ type: 3, item_id: 0, amount: 1000 }] });
    paint();
  });
  $("#chPreviewBtn").addEventListener("click", () => { previewOn = true; renderPreview(); });
  primeCycCatalog(() => { if (previewOn) renderPreview(); });
}

// Giờ VN của form (cùng công thức với form sửa từng sự kiện bên trên).
function cycVnText(sec) {
  if (!Number(sec)) return "";
  const d = new Date(Number(sec) * 1000 + 7 * 3600 * 1000);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate()) + " " +
    p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
}
function cycVnParse(txt) {
  const m = String(txt || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!m) return 0;
  return Math.floor((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0)) - 7 * 3600 * 1000) / 1000);
}
// Gắn nút "Tạo chuỗi mốc" + vẽ danh sách nhóm (gọi từ pageCycle sau khi dựng thẻ).
function mountCycleTools() {
  const b = $("#cycChainBtn");
  if (b) b.addEventListener("click", openCycChainModal);
  renderCycGroups();
  primeCycCatalog(renderCycGroups);
}

// ============================================================================
// T31 (#178): BẢO TRÌ TẤT CẢ SERVER (chỉ owner)
// ============================================================================
function isOwner() { return !!(state.admin && state.admin.role === "owner"); }
let mtTimer = null;

async function loadMaintenance() {
  const box = $("#mtBox");
  if (!box) return;
  const d = await api("/api/maintenance");
  const job = d.job;
  const owner = isOwner();
  let html = '<h3>Bảo trì toàn bộ server</h3>';
  if (!owner) {
    html += '<p class="card-sub">Chỉ <b>owner</b> được bấm bảo trì toàn bộ. Vai trò hiện tại: <b>' +
      esc(state.admin ? state.admin.role : "?") + "</b> — dùng nút \"Đổi trạng thái\" từng server bên dưới nếu cần.</p>";
  } else if (job && job.phase === "scheduled") {
    html += '<p class="card-sub">Đang đếm ngược tới <b>' + dt(job.end_at) + "</b> (còn " + job.remaining_sec +
      " giây). Chữ chạy cho mọi người: <b>" + esc(job.notice) + "</b> — nhắc lại mỗi phút.</p>" +
      '<div class="toolbar"><button type="button" class="btn btn-danger" id="mtCancel">Huỷ đếm ngược</button></div>';
  } else if (job && job.phase === "maintenance") {
    html += '<p class="card-sub">Đang <b>bảo trì toàn bộ</b>: ' + fmt(job.servers_changed) + " server đã chuyển, người chơi bị ngắt, Login bị từ chối mã 7. Thông báo: <b>" +
      esc(job.notice) + "</b>.</p>" +
      '<div class="toolbar"><button type="button" class="btn btn-primary" id="mtReopen">Mở lại tất cả</button></div>';
  } else {
    const notOpen = Object.keys(d.servers.by_status || {}).some((k) => k !== "open");
    html += '<p class="card-sub">Bấm nút dưới đây để: đẩy chữ chạy tới mọi người đang online (nhắc lại mỗi phút) → hết giờ chuyển ' +
      '<b>mọi</b> server sang Bảo trì → game ghi xong dữ liệu rồi ngắt mọi người chơi (Login từ chối mã 7). ' +
      "Dùng nút này TRƯỚC khi chạy <code>update.sh</code> khi thay đổi lớn.</p>" +
      '<div class="toolbar"><button type="button" class="btn btn-primary" id="mtStart">Bảo trì tất cả server</button>' +
      (notOpen ? '<button type="button" class="btn" id="mtReopen">Mở lại tất cả</button>' : "") + "</div>";
  }
  html += '<p class="card-sub">Trạng thái hiện tại: ' + Object.keys(d.servers.by_status || {})
    .map((k) => esc(k) + " " + fmt(d.servers.by_status[k])).join(" · ") + " / " + fmt(d.servers.total) + " server.</p>";
  box.innerHTML = html;
  const bind = (sel, fn) => { const b = $(sel); if (b) b.addEventListener("click", fn); };
  bind("#mtStart", openMaintenanceModal);
  bind("#mtCancel", openMaintenanceCancelModal);
  bind("#mtReopen", openMaintenanceReopenModal);
  if (mtTimer) { clearTimeout(mtTimer); mtTimer = null; }
  if (job && job.phase === "scheduled") mtTimer = setTimeout(() => loadMaintenance().catch(() => {}), 10000);
}

function openMaintenanceModal() {
  if (!guardWrite()) return;
  const auto = (n) => (n > 0 ? "Máy chủ bảo trì sau " + n + " phút" : "Máy chủ bảo trì ngay bây giờ");
  openModal({
    title: "Bảo trì tất cả server",
    danger: true,
    body: '<p class="card-sub">Mọi server chuyển Bảo trì, người đang chơi nhận câu thông báo rồi bị ngắt. ' +
      "Dữ liệu vừa đổi được ghi xong trước khi ngắt.</p>" +
      '<div class="field"><label for="mtNotice">Thông báo cho người chơi</label>' +
      '<input id="mtNotice" maxlength="300" value="' + esc(auto(0)) + '"></div>' +
      '<div class="field" style="margin-top:10px"><label for="mtMinutes">Đếm ngược (phút, 0 = ngay)</label>' +
      '<input id="mtMinutes" type="number" min="0" max="1440" step="1" value="0"></div>' +
      '<div class="field" style="margin-top:10px"><label for="mtReason">Lý do (bắt buộc)</label>' +
      '<input id="mtReason" maxlength="300" placeholder="vd: bảo trì để chạy update.sh bản 1.0.6"></div>',
    okLabel: "Bắt đầu bảo trì",
    onOk: async () => {
      const minutes = Number($("#mtMinutes").value || 0);
      const reason = $("#mtReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) throw new Error("Số phút phải trong 0..1440");
      const notice = $("#mtNotice").value.trim() || auto(minutes);
      await api("/api/maintenance/start", { method: "POST", body: { minutes, notice, reason } });
      toast(minutes > 0 ? "Đã hẹn bảo trì sau " + minutes + " phút" : "Đã bắt đầu bảo trì toàn bộ");
      await loadServers();
    },
  });
  const min = $("#mtMinutes");
  const note = $("#mtNotice");
  min.addEventListener("input", () => {
    const n = Number(min.value || 0);
    if (!note.value.trim() || /^Máy chủ bảo trì (sau \d+ phút|ngay bây giờ)$/.test(note.value.trim())) note.value = auto(n);
  });
}

function openMaintenanceCancelModal() {
  if (!guardWrite()) return;
  openModal({
    title: "Huỷ đếm ngược bảo trì",
    body: '<p class="card-sub">Huỷ lịch: KHÔNG ai bị ngắt, các server giữ nguyên trạng thái hiện tại.</p>' +
      '<div class="field"><label for="mtCancelReason">Lý do (bắt buộc)</label><input id="mtCancelReason" maxlength="300"></div>',
    okLabel: "Huỷ lịch",
    onOk: async () => {
      const reason = $("#mtCancelReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/maintenance/cancel", { method: "POST", body: { reason } });
      toast("Đã huỷ đếm ngược bảo trì");
      await loadServers();
    },
  });
}

function openMaintenanceReopenModal() {
  if (!guardWrite()) return;
  openModal({
    title: "Mở lại tất cả server",
    body: '<p class="card-sub">Mọi server về trạng thái Mở; người chơi đăng nhập lại được.</p>' +
      '<div class="field"><label for="mtReopenReason">Lý do (bắt buộc)</label><input id="mtReopenReason" maxlength="300"></div>',
    okLabel: "Mở lại tất cả",
    onOk: async () => {
      const reason = $("#mtReopenReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      const out = await api("/api/maintenance/reopen", { method: "POST", body: { reason } });
      toast("Đã mở lại " + (out.servers || []).length + " server");
      await loadServers();
    },
  });
}

// ============================================================================
// 6. Nạp & các gói
// ============================================================================
const RECHARGE = { characterId: 0, characterName: "", packageId: 0, packageName: "" };

async function pageRecharge(meta) {
  $("#content").innerHTML = head(meta) + '<div id="rcBox"><div class="empty">Đang tải…</div></div>';
  await loadRecharge();
}

async function loadRecharge() {
  const box = $("#rcBox");
  if (!box) return;
  const d = await api("/api/recharge?limit=30");
  box.innerHTML = '<div class="stat-grid">' +
      '<div class="stat"><span>Đơn nạp</span><strong>' + fmt(d.stats.orders) + "</strong><small>tất cả đơn đã ghi</small></div>" +
      '<div class="stat"><span>Đã thanh toán</span><strong>' + fmt(d.stats.paid) + "</strong><small>đơn trạng thái paid</small></div>" +
      '<div class="stat"><span>Doanh thu ghi nhận</span><strong>$' + (Number(d.stats.paid_cents) / 100).toFixed(2) +
        "</strong><small>chưa có cổng thanh toán thật</small></div>" +
    "</div>" +
    '<div class="card"><h3>Gói nạp</h3>' +
      '<p class="card-sub">Danh sách lấy từ <code>goods</code> + <code>goods_drop</code> của <code>ConfigData.json</code> (migration 005). ' +
      "Cấp tay = ghi một đơn nạp <b>paid</b> + gửi thư quà cho nhân vật (quà vào túi qua đường ghi của game).</p>" +
      '<div class="table-wrap"><table><thead><tr><th>Mã gói</th><th>Tên</th><th class="num">Giá</th><th>Quà cấu hình</th>' +
      "<th>Cấp tay</th><th></th></tr></thead><tbody>" +
      d.packages.map((p) => '<tr><td class="num">' + p.id + "</td><td><b>" + esc(p.name) + "</b>" +
        (p.edited ? ' <span class="card-sub">(đã sửa)</span>' : "") + "</td>" +
        '<td class="num">$' + p.price +
          (p.price_overridden ? ' <span class="card-sub">(đã sửa)</span>' : "") +
          // J162: giá ConfigData client cũ đang hiện ≠ giá hiệu lực (như thẻ 3101) ⇒ cảnh báo nhỏ.
          (p.price_client_differs ? '<div class="card-sub">client cũ hiện $' + esc(p.price_client) + "</div>" : "") +
        "</td><td>" + (p.rewards.map((r) => esc(r.label) + " ×" + fmt(r.amount)).join(" · ") || "—") +
        "</td><td>" + (p.grantable ? badge("kim cương " + fmt(p.stone), "ok") + (p.rewards.some((r) => r.type !== 5) ? " " + badge("kèm thẻ/quà", "") : "") : badge("chưa có quà", "")) +
        '</td><td><button type="button" class="btn btn-sm' + (p.grantable && canWrite() ? "" : '" disabled="disabled') +
        '" data-pkg="' + p.id + '" data-name="' + esc(p.name) + '">Cấp tay</button>' +
        (canWrite() ? ' <button type="button" class="btn btn-sm" data-ov="' + p.id + '">Sửa</button>' +
          (p.edited ? ' <button type="button" class="btn btn-sm" data-ovreset="' + p.id + '">Về mặc định</button>' : "") : "") +
        "</td></tr>").join("") +
      "</tbody></table></div></div>" +
    '<div class="card"><h3>Sự kiện nạp — bật/tắt</h3>' +
      '<p class="card-sub">Dùng đúng cơ chế tắt sự kiện của game: ghi <code>off</code> vào ' +
      "<code>events.json</code> — sự kiện đang tắt thì người chơi KHÔNG thấy ở lần mở danh sách sau, " +
      "bật lại thì tiến độ cũ vẫn còn nguyên.</p>" +
      '<div id="rcEvents"><div class="empty">Đang tải…</div></div></div>' +
    '<div class="card"><h3>Đơn nạp gần đây</h3>' +
      (d.orders.length
        ? '<div class="table-wrap"><table><thead><tr><th>#</th><th>Tài khoản</th><th>Gói</th><th>Trạng thái</th>' +
          "<th>Lý do</th><th>Người cấp</th><th>Thời gian</th></tr></thead><tbody>" +
          d.orders.map((o) => '<tr><td class="num">' + o.id + "</td><td>" + userText(o) + "</td><td>" + esc(o.package_name) +
            "</td><td>" + (o.status === "paid" ? badge("đã thanh toán", "ok") : badge(o.status, "")) + '</td><td class="reason">' +
            esc(o.reason || "—") + "</td><td>" + esc(o.admin_username || "—") + '</td><td class="nowrap">' +
            dt(o.paid_at || o.created_at) + "</td></tr>").join("") + "</tbody></table></div>"
        : '<div class="empty">Chưa có đơn nạp nào.</div>') + "</div>";
  $$("#rcBox [data-pkg]").forEach((b) => b.addEventListener("click", () => openRechargeModal(Number(b.dataset.pkg), b.dataset.name)));
  $$("#rcBox [data-ov]").forEach((b) => b.addEventListener("click", () => {
    const p = d.packages.find((x) => Number(x.id) === Number(b.dataset.ov));
    if (p) openOverrideModal(p);
  }));
  $$("#rcBox [data-ovreset]").forEach((b) => b.addEventListener("click", async () => {
    const id = Number(b.dataset.ovreset);
    const reason = prompt("Lý do trả gói " + id + " về cấu hình gốc? (ít nhất 3 ký tự)");
    if (reason === null) return;
    try {
      await api("/api/recharge/override/reset", { method: "POST", body: { goods_id: id, reason } });
      toast("Gói " + id + " đã về cấu hình gốc");
      await loadRecharge();
    } catch (e) { toast(e.message || String(e), "err"); }
  }));
  await loadRechargeEvents();
}

// Sự kiện NẠP: danh sách + công tắc dùng field `off` của lịch sự kiện (xem api/cycle.setEventOff).
async function loadRechargeEvents() {
  const box = $("#rcEvents");
  if (!box) return;
  let d;
  try {
    d = await api("/api/recharge/events");
  } catch (e) {
    box.innerHTML = '<div class="empty">Không đọc được lịch sự kiện: ' + esc(e.message || String(e)) + "</div>";
    return;
  }
  if (!d.events.length) {
    box.innerHTML = '<div class="empty">Lịch sự kiện chưa có sự kiện NẠP nào.</div>';
    return;
  }
  box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>#</th><th>Tên</th><th>Loại</th><th>Thời gian</th>' +
    "<th>Trạng thái</th><th></th></tr></thead><tbody>" +
    d.events.map((e) => '<tr><td class="num">' + e.id + "</td><td>" + esc(e.title || "") + "</td><td>" +
      esc((e.types || []).map((t) => (d.types.find((x) => x.type === Number(t)) || {}).label || ("loại " + t)).join(" · ")) +
      '</td><td class="nowrap">' + esc(String(e.from || "")) + " → " + esc(String(e.to || "")) + "</td><td>" +
      (e.off ? badge("đang tắt", "") : badge("đang bật", "ok")) + '</td><td><button type="button" class="btn btn-sm' +
      (canWrite() ? "" : '" disabled="disabled') + '" data-evoff="' + e.id + '" data-off="' + (e.off ? "1" : "0") + '">' +
      (e.off ? "Bật" : "Tắt") + "</button></td></tr>").join("") + "</tbody></table></div>";
  $$("#rcEvents [data-evoff]").forEach((b) => b.addEventListener("click", async () => {
    const id = Number(b.dataset.evoff);
    const off = b.dataset.off !== "1";
    try {
      await api("/api/recharge/events/off", { method: "POST", body: { id, off } });
      toast((off ? "Đã tắt" : "Đã bật") + " sự kiện #" + id);
      await loadRechargeEvents();
    } catch (e) { toast(e.message || String(e), "err"); }
  }));
}

// Nhãn loại quà: hai bảng số hiệu khác nhau (quà GÓI = goods_drop, quà NGÀY của thẻ = TaskReward).
const RC_DROP_TYPES = [[1, "vật phẩm"], [2, "trang bị"], [3, "tướng"], [4, "vàng"], [5, "kim cương"],
  [8, "điểm ninja"], [9, "điểm đấu trường"], [10, "thể lực"], [11, "thẻ tháng"], [12, "thẻ tháng vàng"],
  [13, "bí kíp"], [14, "thẻ trọn đời"], [15, "hộp quà nạp"], [16, "thẻ tuần vàng"], [17, "thẻ tuần bạch kim"]];
const RC_TASK_TYPES = [[1, "vật phẩm"], [2, "trang bị"], [3, "exp đội"], [4, "vàng"], [5, "kim cương"],
  [6, "hồn"], [7, "mảnh"], [8, "thể lực"], [9, "điểm nhóm"], [10, "exp VIP"]];
const rcOptions = (types, value) => types.map((t) => '<option value="' + t[0] + '"' +
  (Number(value) === Number(t[0]) ? " selected" : "") + ">" + esc(t[1]) + "</option>").join("");
const rcRow = (types, r) => '<div class="rc-ov-row"><select class="rc-ov-type">' + rcOptions(types, r && r.type) +
  '</select> <input class="rc-ov-id" placeholder="id (nếu cần)" value="' + esc(r && r.item_id ? String(r.item_id) : "") +
  '" style="width:120px"> <input class="rc-ov-amount" type="number" min="0" placeholder="số lượng" value="' +
  esc(r && r.amount !== undefined ? String(r.amount) : "") + '" style="width:120px"></div>';

function openOverrideModal(p) {
  if (!guardWrite()) return;
  const ov = p.override || {};
  const drops = (ov.drops && ov.drops.length ? ov.drops : (p.rewards || []).map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount })));
  const daily = ov.daily || [];
  // J162: giá — ô "Giá ($)" để TRỐNG = về giá mặc định. Hiện giá mặc định gốc ở gợi ý (thẻ: quy từ
  // CARD_VND; gói lẻ: goods.price) và số tiền người chơi cần chuyển (need_vnd) ngay dưới ô.
  const ovPrice = ov.price_cents !== undefined && ov.price_cents !== null ? (Number(ov.price_cents) / 100).toFixed(2) : "";
  const defPrice = p.price_default !== undefined ? String(p.price_default) : String(p.price);
  const needOf = (usd) => Math.ceil((Math.round((Number(usd) || 0) * 100) * 1000) / 400);
  openModal({
    title: "Sửa tên + quà gói " + p.id,
    body: '<p class="card-sub">Tên và quà dưới đây là thứ NGƯỜI CHƠI THẤY trong shop và là thứ server trao ' +
      "(mua bằng ví, quà ngày của thẻ, cấp tay). Lưu ở bảng <code>goods_override</code>, không sửa ConfigData. " +
      "Id phải có trong ConfigData.</p>" +
      '<div class="field"><label for="rcOvName">Tên gói</label><input id="rcOvName" maxlength="60" value="' +
      esc(ov.name || p.name) + '"></div>' +
      '<div class="field"><label for="rcOvPrice">Giá ($)</label><input id="rcOvPrice" type="number" min="0.01" step="0.01" value="' +
      esc(ovPrice) + '" placeholder="' + esc(defPrice) + '">' +
      '<div class="card-sub">Giá mặc định: $' + esc(defPrice) + '. Để trống = về giá mặc định. ' +
      'Lưu ý: giá này là giá THU của ví VÀ giá người chơi thấy ở màn nạp.</div>' +
      '<div class="card-sub" id="rcOvPriceNeed"></div></div>' +
      '<div class="field"><label for="rcOvFirst">Kim cương nạp lần đầu</label><input id="rcOvFirst" type="number" min="0" value="' +
      esc(String(ov.first_buy_stone !== undefined ? ov.first_buy_stone : (p.rewards.reduce((a, r) => a + (r.first_buy_extra_stone || 0), 0)))) +
      '"></div>' +
      "<h4>Quà của gói</h4>" +
      '<div id="rcOvDrops">' + drops.map((r) => rcRow(RC_DROP_TYPES, r)).join("") + "</div>" +
      '<button type="button" class="btn btn-sm" id="rcOvAddDrop">Thêm dòng quà</button>' +
      "<h4 style=\"margin-top:14px\">Quà NGÀY (thẻ có quà ngày; tối đa 3 dòng)</h4>" +
      '<div id="rcOvDaily">' + daily.map((r) => rcRow(RC_TASK_TYPES, r)).join("") + "</div>" +
      '<button type="button" class="btn btn-sm" id="rcOvAddDaily">Thêm dòng quà ngày</button>',
    okLabel: "Lưu",
    onOk: async () => {
      const readRows = (sel, max) => {
        const out = [];
        $$(sel + " .rc-ov-row").forEach((row) => {
          const type = Number(row.querySelector(".rc-ov-type").value);
          const amount = Number(row.querySelector(".rc-ov-amount").value);
          const idTxt = row.querySelector(".rc-ov-id").value.trim();
          // J166: form "Sửa" gói — dòng quà THẺ phải GIỮ kể cả khi số lượng 0 (thẻ trọn đời 14 có
          // amount 0 trong ConfigData goods_drop 3102). Trước đây câu này bỏ dòng ⇒ admin chỉ đặt
          // giá cũng lưu drops [] ⇒ người chơi mất thẻ + KC. Thẻ NGÀY vẫn cần số lượng > 0.
          const card = CARD_DROP_TYPES.has(type) && (amount > 0 || type === 14);
          if (!amount && !idTxt && !card) return;
          out.push({ type, item_id: Number(idTxt) || 0, amount: amount || 0 });
        });
        if (out.length > max) throw new Error("tối đa " + max + " dòng");
        return out;
      };
      const out = await api("/api/recharge/override", {
        method: "POST",
        body: {
          goods_id: p.id, name: $("#rcOvName").value.trim(),
          price_usd: $("#rcOvPrice").value.trim(),
          first_buy_stone: Number($("#rcOvFirst").value) || 0,
          drops: readRows("#rcOvDrops", 10), daily: readRows("#rcOvDaily", 3),
          reason: "sửa từ trang Nạp & các gói",
        },
      });
      toast("Đã lưu gói " + out.goods_id);
      await loadRecharge();
    },
  });
  // Dòng xem trước "Người chơi cần chuyển: … VND" — cập nhật ngay khi gõ giá.
  const priceEl = $("#rcOvPrice");
  const needEl = $("#rcOvPriceNeed");
  const updNeed = () => {
    const raw = String(priceEl.value).trim().replace(",", ".");
    const usd = raw === "" ? Number(defPrice) : Number(raw);
    const need = Number.isFinite(usd) && usd > 0 ? needOf(usd) : 0;
    needEl.textContent = (raw === "" ? "Không sửa giá ⇒ " : "") +
      "Người chơi cần chuyển: " + fmt(need) + " VND (1.000đ = 4$)";
  };
  priceEl.addEventListener("input", updNeed);
  updNeed();
  const addRow = (sel, types, max) => {
    const box = $(sel);
    if ($$(sel + " .rc-ov-row").length >= max) return;
    box.insertAdjacentHTML("beforeend", rcRow(types, null));
  };
  $("#rcOvAddDrop").addEventListener("click", () => addRow("#rcOvDrops", RC_DROP_TYPES, 10));
  $("#rcOvAddDaily").addEventListener("click", () => addRow("#rcOvDaily", RC_TASK_TYPES, 3));
}

function openRechargeModal(packageId, packageName) {
  if (!guardWrite()) return;
  RECHARGE.characterId = 0;
  openModal({
    title: "Cấp tay gói " + packageName,
    body: '<p class="card-sub">Chọn nhân vật nhận quà, nhập lý do. Hệ thống ghi một đơn nạp và gửi thư quà cho nhân vật.</p>' +
      characterPickHtml("rcPick", "Tìm nhân vật nhận quà.") +
      '<p class="form-ok" id="rcPicked"></p>' +
      '<div class="field"><label for="rcReason">Lý do (bắt buộc)</label>' +
      '<input id="rcReason" maxlength="300" placeholder="vd: khách báo đã chuyển khoản, cấp tay"></div>' +
      '<label style="display:block;margin-top:10px"><input type="checkbox" id="rcFirst"> Nạp lần đầu (cộng thêm kim cương khuyến mãi)</label>',
    okLabel: "Cấp gói",
    onOk: async () => {
      const reason = $("#rcReason").value.trim();
      if (!RECHARGE.characterId) throw new Error("Chưa chọn nhân vật");
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      const out = await api("/api/recharge/grant", {
        method: "POST",
        body: { package_id: packageId, character_id: RECHARGE.characterId, reason, first_buy: !!$("#rcFirst").checked },
      });
      // J293: cấp tay cũng cộng exp VIP theo giá đơn (server/vip_exp.js) — báo luôn số exp đã cộng.
      toast("Đã cấp " + out.stone + " kim cương cho " + out.character.name +
        (out.vip && out.vip.gain ? " · +" + out.vip.gain + " exp VIP" : ""));
      await loadRecharge();
    },
  });
  $("#rcPickSearch").addEventListener("click", () => characterPickSearch("rcPick", (id, c) => {
    RECHARGE.characterId = id;
    $("#rcPicked").innerHTML = "Đã chọn: <b>" + esc(c ? c.name : "") + "</b> (#" + id + ")";
  }));
}

// ============================================================================
// 7. Quà Battle Pass
// ============================================================================
const BP = { characterId: 0, characterName: "" };

async function pageBattlepass(meta) {
  $("#content").innerHTML = head(meta) +
    '<div class="card"><h3>Tìm nhân vật</h3>' +
      '<p class="card-sub">Battle Pass không có trong game gốc (bản dev thêm vào). Trang này xem trạng thái và ' +
      "cấp tay có lý do: nhân vật <b>offline</b> ghi thẳng DB, <b>đang online</b> thì xếp hàng để game áp vào state đang chạy.</p>" +
      '<div class="toolbar"><div class="field grow"><label for="bpQ">Từ khoá</label>' +
        '<input id="bpQ" type="search" placeholder="tên nhân vật, id, tài khoản"></div>' +
        '<button type="button" class="btn" id="bpSearch">Tìm</button></div>' +
      '<div id="bpList"><div class="empty">Đang tải…</div></div></div>';
  $("#bpSearch").addEventListener("click", loadBattlepassList);
  $("#bpQ").addEventListener("keydown", (e) => { if (e.key === "Enter") loadBattlepassList(); });
  await loadBattlepassList();
}

async function loadBattlepassList() {
  const box = $("#bpList");
  if (!box) return;
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const q = ($("#bpQ") || {}).value || "";
  const d = await api("/api/battlepass?q=" + encodeURIComponent(q.trim()) + "&server_id=" + state.serverId + "&limit=40");
  if (!d.rows.length) { box.innerHTML = '<div class="empty">Không có nhân vật nào khớp.</div>'; return; }
  box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Nhân vật</th><th>Server</th>' +
    '<th class="num">Cấp đội</th><th class="num">Cấp BP</th><th class="num">XP</th><th>Premium</th><th class="num">Đã nhận</th>' +
    "<th>Trạng thái</th><th></th></tr></thead><tbody>" +
    d.rows.map((r) => '<tr><td class="num">' + r.character_id + "</td><td><b>" + esc(r.name) +
      '</b><br><span class="muted mono">' + userText(r) + "</span></td><td>" + esc(r.server_name) +
      '</td><td class="num">' + r.level + '</td><td class="num">' + r.bp_level + '</td><td class="num">' + fmt(r.xp) +
      "</td><td>" + (r.premium ? badge("đã có", "ok") : badge("chưa có", "")) + '</td><td class="num">' + r.claims +
      "</td><td>" + (r.online ? badge("đang online", "admin") : badge("offline", "")) +
      '</td><td><button type="button" class="btn btn-sm' + (canWrite() ? "" : '" disabled="disabled') + '" data-bp="' + r.character_id +
      '" data-name="' + esc(r.name) + '">Cấp quà</button></td></tr>').join("") + "</tbody></table></div>" +
    '<p class="card-sub">Giới hạn: ' + d.limits.max_level + " cấp, " + d.limits.xp_per_level + " XP/cấp (tối đa " + fmt(d.limits.xp_max) + " XP).</p>";
  $$("#bpList [data-bp]").forEach((b) => b.addEventListener("click", () => openBattlepassModal(Number(b.dataset.bp), b.dataset.name)));
}

function openBattlepassModal(characterId, characterName) {
  if (!guardWrite()) return;
  openModal({
    title: "Cấp quà Battle Pass — " + characterName,
    body: '<label style="display:block"><input type="checkbox" id="bpPremium"> Mở Premium</label>' +
      '<div class="field" style="margin-top:10px"><label for="bpXp">Cộng XP (0 = không cộng)</label>' +
      '<input id="bpXp" type="number" min="0" value="0"></div>' +
      '<div class="field" style="margin-top:10px"><label for="bpReason">Lý do (bắt buộc)</label>' +
      '<input id="bpReason" maxlength="300" placeholder="vd: đền bù mùa trước bị lỗi"></div>',
    okLabel: "Cấp",
    onOk: async () => {
      const reason = $("#bpReason").value.trim();
      const body = { character_id: characterId, premium: !!$("#bpPremium").checked, xp: Number($("#bpXp").value || 0), reason };
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      if (!body.premium && !body.xp) throw new Error("Chưa nhập thay đổi nào");
      const out = await api("/api/battlepass/grant", { method: "POST", body });
      toast((out.mode === "queued" ? "Đã xếp hàng cho " : "Đã cấp cho ") + out.character.name);
      await loadBattlepassList();
    },
  });
}

// ============================================================================
// 8. Thiết lập GM
// ============================================================================
async function pageSetting(meta) {
  const d = await api("/api/settings");
  const owner = state.admin && state.admin.role === "owner";
  $("#content").innerHTML = head(meta) +
    '<div class="card"><h3>Tài khoản của tôi</h3>' +
      '<p class="card-sub">Đang đăng nhập: <b>' + esc(d.me.username) + "</b> · vai trò " + esc(d.me.role) +
      " · phiên hiện tại còn " + Math.round(d.session_seconds / 3600) + " giờ.</p>" +
      '<div class="field-row"><div class="field"><label for="pwOld">Mật khẩu hiện tại</label><input id="pwOld" type="password" autocomplete="current-password"></div>' +
      '<div class="field"><label for="pwNew">Mật khẩu mới</label><input id="pwNew" type="password" autocomplete="new-password"></div>' +
      '<div class="field"><label for="pwNew2">Nhập lại mật khẩu mới</label><input id="pwNew2" type="password" autocomplete="new-password"></div></div>' +
      '<div class="toolbar" style="margin-top:10px"><button type="button" class="btn btn-primary" id="pwSave"' +
      (canWrite() ? "" : " disabled") + ">Đổi mật khẩu</button>" +
      '<span class="muted">Đổi xong các phiên khác của bạn bị đăng xuất.</span></div>' +
      '<p class="form-ok" id="pwMsg"></p></div>' +
    '<div class="card"><h3>Quản trị viên</h3>' +
      '<p class="card-sub">Vai trò: <b>viewer</b> chỉ xem · <b>gm</b> được ghi dữ liệu · <b>owner</b> quản lý cả tài khoản quản trị.</p>' +
      '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Tên đăng nhập</th><th>Vai trò</th><th class="num">Số thao tác</th>' +
      "<th>Thao tác gần nhất</th>" + (owner ? "<th></th>" : "") + "</tr></thead><tbody>" +
      d.admins.map((a) => '<tr><td class="num">' + a.id + '</td><td><b>' + esc(a.username) + "</b></td><td>" + badge(a.role, a.role === "owner" ? "ok" : a.role === "gm" ? "admin" : "") +
        '</td><td class="num">' + fmt(a.actions) + '</td><td class="nowrap">' + dt(a.last_action) + "</td>" +
        (owner ? '<td><button type="button" class="btn btn-sm" data-role="' + a.id + '" data-cur="' + a.role + '">Đổi vai trò</button> ' +
          '<button type="button" class="btn btn-sm" data-reset="' + a.id + '" data-name="' + esc(a.username) + '">Đặt lại mật khẩu</button></td>' : "") +
        "</tr>").join("") + "</tbody></table></div>" +
      (owner ? '<div class="toolbar" style="margin-top:10px"><button type="button" class="btn" id="adminNew">+ Tạo tài khoản quản trị</button></div>' : "") +
      "</div>" +
    '<div class="card"><h3>Môi trường</h3><div class="kv-grid">' +
      '<div class="kv"><span>Cơ sở dữ liệu</span><b class="mono">' + esc(d.env.database) + "</b></div>" +
      '<div class="kv"><span>Postgres</span><b class="mono">' + esc(d.env.host) + ":" + d.env.port + "</b></div>" +
      '<div class="kv"><span>Cổng console</span><b class="mono">' + d.env.admin_port + "</b></div>" +
      '<div class="kv"><span>Cổng game</span><b class="mono">' + d.env.game_port + "</b></div>" +
      '<div class="kv"><span>Tài khoản quản trị</span><b>' + fmt(d.stats.admins) + "</b></div>" +
      '<div class="kv"><span>Dòng nhật ký GM</span><b>' + fmt(d.stats.audit_rows) + "</b></div>" +
      '<div class="kv"><span>Nhân vật</span><b>' + fmt(d.stats.characters) + "</b></div>" +
      '<div class="kv"><span>Phiên đang mở</span><b>' + fmt(d.stats.sessions) + "</b></div>" +
      "</div></div>";

  $("#pwSave").addEventListener("click", async () => {
    if (!guardWrite()) return;
    const oldPassword = $("#pwOld").value;
    const newPassword = $("#pwNew").value;
    if (newPassword !== $("#pwNew2").value) return toast("Mật khẩu nhập lại không khớp", true);
    try {
      const out = await api("/api/settings/password", { method: "POST", body: { old_password: oldPassword, new_password: newPassword } });
      toast("Đã đổi mật khẩu");
      $("#pwMsg").textContent = "Đã đổi mật khẩu (nhật ký GM #" + out.audit.id + ")";
      $("#pwOld").value = ""; $("#pwNew").value = ""; $("#pwNew2").value = "";
    } catch (e) {
      toast(e.message, true);
    }
  });
  if (!owner) return;
  $("#adminNew").addEventListener("click", () => openModal({
    title: "Tạo tài khoản quản trị",
    body: '<div class="field"><label for="nuName">Tên đăng nhập</label><input id="nuName" autocomplete="off"></div>' +
      '<div class="field" style="margin-top:10px"><label for="nuPass">Mật khẩu</label><input id="nuPass" type="password" autocomplete="new-password"></div>' +
      '<div class="field" style="margin-top:10px"><label for="nuRole">Vai trò</label><select id="nuRole">' +
      '<option value="viewer">viewer — chỉ xem</option><option value="gm">gm — được ghi dữ liệu</option>' +
      '<option value="owner">owner — toàn quyền</option></select></div>' +
      '<div class="field" style="margin-top:10px"><label for="nuReason">Lý do (bắt buộc)</label><input id="nuReason" maxlength="300"></div>',
    okLabel: "Tạo",
    onOk: async () => {
      const reason = $("#nuReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/settings/admins", {
        method: "POST",
        body: { username: $("#nuName").value.trim(), password: $("#nuPass").value, role: $("#nuRole").value, reason },
      });
      toast("Đã tạo tài khoản quản trị");
      await pageSetting(meta);
    },
  }));
  $$("#content [data-role]").forEach((b) => b.addEventListener("click", () => openModal({
    title: "Đổi vai trò quản trị viên #" + b.dataset.role,
    body: '<div class="field"><label for="rRole">Vai trò mới</label><select id="rRole">' +
      '<option value="viewer"' + (b.dataset.cur === "viewer" ? " selected" : "") + ">viewer</option>" +
      '<option value="gm"' + (b.dataset.cur === "gm" ? " selected" : "") + ">gm</option>" +
      '<option value="owner"' + (b.dataset.cur === "owner" ? " selected" : "") + ">owner</option></select></div>" +
      '<div class="field" style="margin-top:10px"><label for="rReason">Lý do (bắt buộc)</label><input id="rReason" maxlength="300"></div>',
    okLabel: "Lưu",
    onOk: async () => {
      const reason = $("#rReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/settings/admins/" + b.dataset.role + "/role", { method: "POST", body: { role: $("#rRole").value, reason } });
      toast("Đã đổi vai trò");
      await pageSetting(meta);
    },
  })));
  $$("#content [data-reset]").forEach((b) => b.addEventListener("click", () => openModal({
    title: "Đặt lại mật khẩu — " + b.dataset.name,
    body: '<div class="field"><label for="rpPass">Mật khẩu mới</label><input id="rpPass" type="password" autocomplete="new-password"></div>' +
      '<div class="field" style="margin-top:10px"><label for="rpReason">Lý do (bắt buộc)</label><input id="rpReason" maxlength="300"></div>',
    okLabel: "Đặt lại",
    onOk: async () => {
      const reason = $("#rpReason").value.trim();
      if (!reason) throw new Error("Bắt buộc nhập lý do");
      await api("/api/settings/admins/" + b.dataset.reset + "/password", { method: "POST", body: { password: $("#rpPass").value, reason } });
      toast("Đã đặt lại mật khẩu");
      await pageSetting(meta);
    },
  })));
}

// Bảng điều phối cho app.js (route() tra ở đây trước).
window.T7B_PAGES = {
  mail: pageMail,
  giftcode: pageGiftcode,
  announce: pageAnnounce,
  servers: pageServers,
  cycle: pageCycle,
  recharge: pageRecharge,
  battlepass: pageBattlepass,
  setting: pageSetting,
};

if (typeof module !== "undefined") module.exports = { groupEvents, mergeEdited, removeByIdx, exchangeParse, exchangeBuild };
