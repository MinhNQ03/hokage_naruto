// J154 — CẤU HÌNH GIAO DIỆN màn chính + QUÀ NẠP ĐẦU (web admin).
//
// Người dùng 12/11: 7 icon màn chính (nạp, điểm danh, hoạt động, quà nạp đầu, vòng quay, battle pass,
// RAID BOSS) phải bật/tắt được từ console, và quà nạp đầu phải sửa được thay vì bám rương
// `box_drop[ConfigGlobalVar.FIRST_RECHARGE_ID]`.
//
// Một nguồn dữ liệu: bảng `server_state` (server_id 0, name 'uiConfig') — hình dạng + chuẩn hoá do
// work/server/handlers/zzz_ui_config.js giữ (hidden[] 7 khoá, first_gift null | [{type,item_id,amount}]).
// Ghi xong NOTIFY `ui_config`: tiến trình game nạp lại ngay và đẩy lệnh `UiConfig` cho người đang online
// (work/server/admin_notify.js onUiConfig). Lý do ≥ 3 ký tự, mọi lần ghi đều vào nhật ký admin.
const path = require("path");
const { tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText } = require("../lib/http");
const UICFG = require("../../server/handlers/zzz_ui_config");

// Tên vật phẩm để admin đọc được bảng quà (ConfigData là nguồn tên duy nhất của game).
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const ITEM = new Map();
for (const r of CONFIG.item) ITEM.set(Number(r.id), String(r.name || ""));

function nameOf(id) { return ITEM.get(Number(id)) || ""; }

function rowText(r) {
  if (Number(r.type) === 4) return "Vàng +" + r.amount;
  if (Number(r.type) === 5) return "Kim cương +" + r.amount;
  return "Vật phẩm #" + r.item_id + (nameOf(r.item_id) ? " · " + nameOf(r.item_id) : "") + " ×" + r.amount;
}

async function curCfg() { return UICFG.publicCfg(await UICFG.readCfg()); }

function view(cfg) {
  return {
    hidden: cfg.hidden.slice(),
    first_gift: cfg.first_gift ? cfg.first_gift.map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount })) : null,
    texts: (cfg.first_gift || []).map(rowText),
  };
}

// GET /api/uiconfig — trạng thái hiện tại + danh mục để dựng trang.
async function overview() {
  return {
    cfg: view(await curCfg()),
    keys: UICFG.KEYS.slice(),
    types: [
      { type: 4, label: "Vàng", currency: true },
      { type: 5, label: "Kim cương", currency: true },
      { type: 1, label: "Vật phẩm", currency: false },
    ],
    defaults: { hidden: [], first_gift: null },
  };
}

// GET /api/uiconfig/item?id=101 — tra tên vật phẩm theo ConfigData (bảng quà hiện tên thay vì id trần).
async function item(ctx) {
  const id = Number((ctx.query && (ctx.query.id || ctx.query.q)) || 0);
  if (!id) throw httpError(400, "Thiếu id vật phẩm");
  const name = nameOf(id);
  if (!name) throw httpError(404, "Vật phẩm #" + id + " không có trong ConfigData");
  return { item_id: id, name };
}

// Đọc + kiểm tra đầu vào. KHÔNG dùng sanitize một mình: sanitize bỏ dòng sai im lặng, còn admin gõ
// sai phải thấy lỗi tiếng Việt.
function readBody(body) {
  const b = body || {};
  if (!Array.isArray(b.hidden)) throw httpError(400, "Danh sách icon cần ẩn không hợp lệ");
  for (const k of b.hidden) {
    if (UICFG.KEYS.indexOf(String(k)) < 0) throw httpError(400, "Khoá icon lạ: " + String(k));
  }
  const hidden = UICFG.KEYS.filter((k) => b.hidden.indexOf(k) >= 0);
  const raw = b.first_gift === null || b.first_gift === undefined ? null : b.first_gift;
  if (raw !== null && !Array.isArray(raw)) throw httpError(400, "Danh sách quà nạp đầu không hợp lệ");
  let first = null;
  if (raw && raw.length) {
    if (raw.length > 10) throw httpError(400, "Tối đa 10 dòng quà nạp đầu");
    first = raw.map((r, i) => {
      const where = "Dòng " + (i + 1) + ": ";
      const type = Number(r && r.type);
      const amount = Math.round(Number(r && r.amount));
      let itemId = Math.round(Number(r && r.item_id)) || 0;
      if (!UICFG.TYPES.includes(type)) throw httpError(400, where + "loại quà không hợp lệ");
      if (!(amount >= 1)) throw httpError(400, where + "số lượng phải ≥ 1");
      if (type === 4 || type === 5) itemId = 0; // vàng/kim cương không có item_id (BOXDROPTYPE)
      if (type === 1 && !ITEM.has(itemId)) throw httpError(400, where + "vật phẩm #" + itemId + " không có trong ConfigData");
      return { type, item_id: itemId, amount };
    });
  }
  return { hidden, first_gift: first };
}

// POST /api/uiconfig — lưu cả hai phần (icon ẩn + bảng quà nạp đầu).
async function save(ctx) {
  const reason = bodyText(ctx.body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  const after = readBody(ctx.body);
  const before = await curCfg();
  await tx(async (client) => {
    await client.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = $3::jsonb, updated_at = now()`,
      [UICFG.STATE_SERVER, UICFG.STATE_NAME, JSON.stringify(after)]
    );
    await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "ui_config", targetType: "server_state",
      targetId: UICFG.STATE_SERVER, before, after, reason,
    });
    await notify(client, { type: "ui_config" });
  });
  await UICFG.loadCfg(true); // cache của tiến trình console dùng ngay, không chờ 5 s
  return { cfg: view(await curCfg()) };
}

// POST /api/uiconfig/reset — "Về mặc định config": bỏ bảng quà tự đặt (quay lại rương box_drop của
// config). KHÔNG đụng danh sách icon đang ẩn — hai nút ở hai thẻ khác nhau trên trang.
async function reset(ctx) {
  const reason = bodyText(ctx.body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  const before = await curCfg();
  const after = { hidden: before.hidden, first_gift: null };
  await tx(async (client) => {
    await client.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = $3::jsonb, updated_at = now()`,
      [UICFG.STATE_SERVER, UICFG.STATE_NAME, JSON.stringify(after)]
    );
    await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "ui_config", targetType: "server_state",
      targetId: UICFG.STATE_SERVER, before, after, reason,
    });
    await notify(client, { type: "ui_config" });
  });
  await UICFG.loadCfg(true);
  return { cfg: view(await curCfg()) };
}

module.exports = { overview, save, reset, item };
