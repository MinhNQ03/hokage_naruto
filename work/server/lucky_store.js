// J445 — VÒNG QUAY (Vàng / KC / Vật phẩm): MỘT nguồn = file data/lucky_wheels.json, admin sửa được
// (admin/api/lucky.js) và game nạp lại KHÔNG cần restart — cùng cơ chế với activity_store/events.json:
//   * admin kiểm luật bằng CHÍNH validate() ở đây → ghi nguyên tử (tmp + rename) → NOTIFY {type:'lucky'};
//   * game: reloadIfChanged() so mtime+size ở mỗi lệnh vòng quay (LuckyInfo/Lucky), reload() khi NOTIFY.
//   * file sai luật (sửa tay trên VPS) ⇒ game GIỮ bản đang chạy + log, không sập.
// Trước J445 file được `require` một lần lúc khởi động ⇒ chỉ đổi được bằng commit + deploy.
// update.sh KHÔNG đè file này trên VPS (RUNTIME_DATA) — sau khi cài, nguồn thật là bản trên VPS.
"use strict";
const fs = require("fs");
const path = require("path");
const SCHEMA = require("./events_schema");
const LB_IDS = require("./lb_ids");

const DATA_FILE = process.env.GAME_LUCKY_FILE || path.join(__dirname, "data/lucky_wheels.json");
// Client: tab 1 = vàng, 2 = KC, 3 = vật phẩm (LotteryView.js:545,551,563) ⇒ loại giá cố định theo tab.
const TAB_KIND = { 1: "gold", 2: "stone", 3: "item" };
const TAB_LABEL = { 1: "Vàng", 2: "Kim cương", 3: "Vật phẩm" };
// Client đặt ô thứ i ở góc 15+30i độ (LotteryView.js:521-533) ⇒ ĐÚNG 12 ô mỗi vòng.
const CELLS = 12;
const AMOUNT_MAX = 999999999;
const WEIGHT_MAX = 1e6;

const isInt = (v) => Number.isInteger(Number(v)) && String(v).trim() !== "";

function validate(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return { errors: ["file không phải đối tượng JSON"] };
  if (!Array.isArray(doc.rings) || !doc.rings.length) return { errors: ["rings phải là mảng có ít nhất 1 vòng"] };
  const seen = new Set();
  doc.rings.forEach((r, i) => {
    const at = "vòng #" + (i + 1) + ": ";
    if (!r || typeof r !== "object") { errors.push(at + "không phải đối tượng"); return; }
    const tab = Number(r.tab);
    if (!TAB_KIND[tab]) { errors.push(at + "tab phải là 1 (vàng), 2 (KC) hoặc 3 (vật phẩm)"); return; }
    if (seen.has(tab)) errors.push(at + "trùng tab " + tab);
    seen.add(tab);
    const name = String(r.name || "").trim();
    if (name.length < 1 || name.length > 60) errors.push(at + "tên vòng 1..60 ký tự");
    const c = r.cost || {};
    if (String(c.kind) !== TAB_KIND[tab]) errors.push(at + "giá của tab " + tab + " phải là '" + TAB_KIND[tab] + "' (client trừ theo tab)");
    if (!isInt(c.amount) || Number(c.amount) < 1 || Number(c.amount) > AMOUNT_MAX) errors.push(at + "giá một lượt phải là số nguyên 1.." + AMOUNT_MAX);
    if (tab === 3 && !SCHEMA.IDS.item.has(Number(c.item_id))) errors.push(at + "vật phẩm dùng để quay (id " + c.item_id + ") không có trong ConfigData.item");
    if (!Array.isArray(r.cells) || r.cells.length !== CELLS) { errors.push(at + "phải có đúng " + CELLS + " ô (client vẽ 12 vị trí)"); return; }
    let total = 0;
    r.cells.forEach((cell, j) => {
      const atC = at + "ô " + (j + 1) + ": ";
      if (!cell || typeof cell !== "object") { errors.push(atC + "không phải đối tượng"); return; }
      SCHEMA.rewardErrors({ type: cell.item_type, item_id: cell.item_id, amount: cell.amount }, atC, errors);
      // Khung/avatar động không có ảnh ô vòng quay (LotteryView vẽ icon vật phẩm thường) ⇒ không cho vào vòng.
      if (Number(cell.item_type) === 1 && (LB_IDS.cfg(Number(cell.item_id)) || LB_IDS.isFrameId(Number(cell.item_id)))) {
        errors.push(atC + "khung/avatar động không đặt được vào vòng quay");
      }
      if (Number(cell.amount) > AMOUNT_MAX) errors.push(atC + "số lượng tối đa " + AMOUNT_MAX);
      const w = Number(cell.weight);
      if (!(w > 0) || w > WEIGHT_MAX) errors.push(atC + "trọng số phải > 0 và ≤ " + WEIGHT_MAX);
      else total += w;
      if (cell.name !== undefined && String(cell.name).length > 60) errors.push(atC + "tên tối đa 60 ký tự");
    });
    if (!(total > 0)) errors.push(at + "tổng trọng số phải > 0");
  });
  const d = Number(doc.discount_x10);
  if (doc.discount_x10 !== undefined && (!isInt(d) || d < 1 || d > 100)) errors.push("discount_x10 (giá quay x10, % của 10 lượt) phải là số nguyên 1..100");
  if (doc.rule !== undefined) {
    const rule = String(doc.rule);
    if (rule.length > 600) errors.push("quy tắc tối đa 600 ký tự");
    // Client lấy phần SAU dấu '$' của descble (LotteryView.js:928-940) ⇒ '$' trong quy tắc làm cụt chữ.
    if (rule.includes("$")) errors.push("quy tắc không được chứa ký tự '$'");
  }
  return { errors };
}

// ---------- bản đang chạy (dạng game dùng) ----------
let CUR = null;          // { rings, discount, limits, rule, items }
let stamp = "";
let loadError = null;

function build(doc) {
  const check = validate(doc);
  if (check.errors.length) throw new Error("lucky_wheels.json: " + check.errors.slice(0, 5).join("; "));
  const rings = doc.rings.map((r) => r);
  const items = [];
  // seq = tab*100 + vị trí: client tra ô trúng bằng seq (LotteryView.js:637,904) ⇒ giữ đúng thứ tự file.
  for (const ring of rings) {
    const tab = Number(ring.tab);
    ring.cells.forEach((c, i) => items.push({
      seq: tab * 100 + i, lucky_type: tab, item_type: Number(c.item_type) || 1, item_id: Number(c.item_id) || 0,
      item_amount: Number(c.amount) || 1, weight: Number(c.weight) > 0 ? Number(c.weight) : 1,
    }));
  }
  CUR = {
    rings, items,
    discount: Math.min(100, Math.max(1, Number(doc.discount_x10) || 100)), // 90 = "10%off"
    limits: doc.limits || {},
    rule: typeof doc.rule === "string" ? doc.rule.trim() : "",
  };
  return CUR;
}

function fileStamp() {
  try { const st = fs.statSync(DATA_FILE); return st.mtimeMs + ":" + st.size; } catch (e) { return null; }
}
function loadFromDisk() {
  build(JSON.parse(fs.readFileSync(DATA_FILE, "utf8")));
  stamp = fileStamp() || "";
  loadError = null;
}
function reloadIfChanged() {
  const now = fileStamp();
  if (now === null || now === stamp) return false;
  try {
    loadFromDisk();
    console.log("[lucky] nạp lại vòng quay: " + CUR.rings.length + " vòng (" + DATA_FILE + ")");
    return true;
  } catch (e) {
    stamp = now;
    loadError = e.message;
    console.log("[lucky] KHÔNG nạp được " + DATA_FILE + ": " + e.message);
    return false;
  }
}
function reload() {
  try { loadFromDisk(); return { ok: true, count: CUR.rings.length }; } catch (e) { loadError = e.message; return { ok: false, error: e.message }; }
}
// Lần đầu: file hỏng lúc khởi động ⇒ log to + chạy với vòng quay RỖNG (LuckyInfo tắt 3 tab, Lucky báo lỗi).
// KHÔNG ném: admin cũng require module này — ném ở đây làm sập console, mất luôn chỗ để sửa file.
const EMPTY = { rings: [], items: [], discount: 100, limits: {}, rule: "" };
try { loadFromDisk(); } catch (e) {
  stamp = fileStamp() || "";
  loadError = e.message;
  console.log("[lucky] KHÔNG nạp được " + DATA_FILE + " lúc khởi động — vòng quay TẮT tới khi sửa file: " + e.message);
}

function get() { reloadIfChanged(); return CUR || EMPTY; }
const ring = (tab) => get().rings.find((r) => Number(r.tab) === Number(tab)) || null;

module.exports = { DATA_FILE, TAB_KIND, TAB_LABEL, CELLS, AMOUNT_MAX, WEIGHT_MAX, validate, get, ring, reload, reloadIfChanged, lastError: () => loadError };
