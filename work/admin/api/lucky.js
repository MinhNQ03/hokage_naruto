// J445 — VÒNG QUAY (web admin): sửa 3 vòng Vàng / KC / Vật phẩm của game (12 ô, số lượng, trọng số, giá).
// MỘT nguồn với game: file server/data/lucky_wheels.json (đường dẫn + luật lấy từ server/lucky_store.js,
// không chép). Lưu = kiểm luật → ghi nguyên tử (tmp + rename) → nhật ký GM → NOTIFY {type:'lucky'} ⇒ game
// nạp lại ngay (lệnh LuckyInfo/Lucky kế tiếp dùng bản mới; kể cả mất NOTIFY game vẫn tự thấy file đổi).
// Giữ nguyên các khoá phụ của file (_doc, _sources, limits…). Lý do ≥ 3 ký tự.
"use strict";
const fs = require("fs");
const path = require("path");
const { tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText } = require("../lib/http");
const LS = require(path.join(__dirname, "../../server/lucky_store"));
const SCHEMA = require(path.join(__dirname, "../../server/events_schema"));

const FILE = LS.DATA_FILE;

function readDoc() {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { throw httpError(409, "Không đọc được " + FILE + ": " + e.message); }
}

// Phần GM sửa được (dạng gửi/nhận của trang): không trả _doc/_sources dài.
function editable(doc) {
  return {
    rings: (doc.rings || []).map((r) => ({
      tab: Number(r.tab), name: String(r.name || ""),
      cost: Object.assign({}, r.cost || {}),
      cells: (r.cells || []).map((c) => ({ name: String(c.name || ""), item_type: Number(c.item_type) || 1, item_id: Number(c.item_id) || 0, amount: Number(c.amount) || 1, weight: Number(c.weight) || 0 })),
    })),
    discount_x10: Number(doc.discount_x10) || 100,
    rule: typeof doc.rule === "string" ? doc.rule : "",
  };
}

async function overview() {
  const doc = readDoc();
  return {
    path: FILE, mtime: fs.statSync(FILE).mtime, data: editable(doc), errors: LS.validate(doc).errors,
    tab_kind: LS.TAB_KIND, tab_label: LS.TAB_LABEL, cells: LS.CELLS,
    reward_types: Object.keys(SCHEMA.REWARD_TYPES).map((t) => Object.assign({ type: Number(t) }, SCHEMA.REWARD_TYPES[t])),
  };
}

const cellText = (c) => "loại " + c.item_type + " #" + c.item_id + " ×" + c.amount + " (w " + c.weight + ")";
function diff(before, after) {
  const out = [];
  for (const r of after.rings) {
    const b = before.rings.find((x) => x.tab === r.tab);
    if (!b) { out.push("tab " + r.tab + ": vòng mới"); continue; }
    if (b.name !== r.name) out.push("tab " + r.tab + ": tên " + b.name + " → " + r.name);
    if (JSON.stringify(b.cost) !== JSON.stringify(r.cost)) out.push("tab " + r.tab + ": giá " + JSON.stringify(b.cost) + " → " + JSON.stringify(r.cost));
    r.cells.forEach((c, i) => {
      const o = b.cells[i];
      if (!o || cellText(o) !== cellText(c) || o.name !== c.name) out.push("tab " + r.tab + " ô " + (i + 1) + ": " + (o ? cellText(o) : "—") + " → " + cellText(c));
    });
  }
  if (before.discount_x10 !== after.discount_x10) out.push("giá x10: " + before.discount_x10 + "% → " + after.discount_x10 + "%");
  if (before.rule !== after.rule) out.push("quy tắc đổi");
  return out;
}

// POST /api/lucky {rings, discount_x10, rule, reason}
async function save(ctx) {
  const body = ctx.body || {};
  const reason = bodyText(body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  if (!Array.isArray(body.rings)) throw httpError(400, "rings phải là mảng vòng quay");
  const cur = readDoc();
  const before = editable(cur);
  // Phải gửi ĐỦ đúng các tab đang có: thiếu một vòng = xoá vòng đó khỏi game (tab tắt) — không cho qua API.
  const tabsOf = (rs) => (rs || []).map((r) => Number(r && r.tab)).sort().join(",");
  if (tabsOf(body.rings) !== tabsOf(cur.rings)) throw httpError(400, "Phải gửi đủ các vòng (tab " + tabsOf(cur.rings) + "), đang gửi tab " + (tabsOf(body.rings) || "—"));
  // Chỉ nhận đúng các trường sửa được; giữ thứ tự tab + khoá phụ của file.
  const rings = body.rings.map((r) => {
    const old = (cur.rings || []).find((x) => Number(x.tab) === Number(r && r.tab)) || {};
    const cost = Object.assign({}, old.cost || {}, { kind: LS.TAB_KIND[Number(r.tab)] || (old.cost || {}).kind, amount: Number(r.cost && r.cost.amount) });
    if (Number(r.tab) === 3) { cost.item_id = Number(r.cost && r.cost.item_id); if (r.cost && r.cost.item_name) cost.item_name = String(r.cost.item_name).slice(0, 60); }
    return Object.assign({}, old, {
      tab: Number(r.tab), name: String(r.name || "").trim(), cost,
      cells: (Array.isArray(r.cells) ? r.cells : []).map((c, i) => {
        const o = (old.cells || [])[i] || {};
        let name = String((c && c.name) || "").trim().slice(0, 60);
        // Tên ô chỉ là ghi chú (client không đọc): đổi món mà còn tên cũ ⇒ bỏ tên để khỏi hiện sai.
        if (name && name === String(o.name || "") && (Number(o.item_id) !== Number(c && c.item_id) || Number(o.item_type) !== Number(c && c.item_type))) name = "";
        return { name, item_type: Number(c && c.item_type), item_id: Number(c && c.item_id), amount: Number(c && c.amount), weight: Number(c && c.weight) };
      }),
    });
  });
  const doc = Object.assign({}, cur, { rings, discount_x10: Number(body.discount_x10), rule: String(body.rule == null ? "" : body.rule).trim() });
  const check = LS.validate(doc);
  if (check.errors.length) throw httpError(400, "Vòng quay không hợp lệ (" + check.errors.length + " lỗi): " + check.errors.slice(0, 6).join("; ") + (check.errors.length > 6 ? " …" : ""));
  const after = editable(doc);
  const changes = diff(before, after);
  if (!changes.length) return { data: after, changes, unchanged: true };

  const tmp = FILE + ".tmp-" + process.pid + "-" + Date.now();
  try {
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, FILE);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) { /* chưa tạo */ }
    throw httpError(500, "Không ghi được file vòng quay: " + e.message);
  }
  return tx(async (client) => {
    const audit = await writeAudit(client, {
      adminId: ctx.admin && ctx.admin.id, ip: ctx.ip, action: "lucky_save", targetType: "file", targetId: null,
      before, after: Object.assign({ path: FILE, changes }, after), reason,
    });
    await notify(client, { type: "lucky", audit_id: audit.id, changes: changes.length });
    return { data: after, changes, audit };
  });
}

module.exports = { overview, save, FILE };
