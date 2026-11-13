// T178 — BẢNG QUÀ BATTLE PASS (web admin): 30 cấp × {Thường, Cao cấp}.
// Một nguồn dữ liệu: `server_state` (server_id 0, name 'bpRewards'), hình dạng + kiểm tra do
// work/server/bp_rewards.js giữ. Ghi xong NOTIFY `bp_rewards` ⇒ game nạp lại ngay (BattlePassInfo/
// Claim kế tiếp dùng bảng mới, không restart). Lý do ≥ 3 ký tự, mọi lần ghi vào nhật ký admin.
// Không có bản ghi = bảng cứng cũ. Ô đã nhận giữ nguyên (claims theo tier/track), ô chưa nhận nhận quà mới.
const path = require("path");
const { tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText } = require("../lib/http");
const BPR = require("../../server/bp_rewards");

const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

// Danh mục để ô chọn vật phẩm tìm theo tên/id: {type: [[id, name], …]} (≈ 900 dòng, nhỏ).
const CATALOG = {};
for (const t of BPR.TYPES) {
  if (t.table) CATALOG[t.type] = (CONFIG[t.table] || []).map((r) => [Number(r.id), String(r.name || "")]);
}

async function overview() {
  const cur = await BPR.readCfg();
  return { tiers: cur || BPR.defaults(), defaults: BPR.defaults(), custom: !!cur, types: BPR.TYPES, catalog: CATALOG, amount_max: BPR.AMOUNT_MAX };
}

function needReason(body) {
  const reason = bodyText(body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  return reason;
}

async function write(ctx, action, next, reason) {
  const before = await BPR.readCfg();
  await tx(async (client) => {
    if (next) {
      await client.query(
        `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (server_id, name) DO UPDATE SET data = $3::jsonb, updated_at = now()`,
        [BPR.STATE_SERVER, BPR.STATE_NAME, JSON.stringify({ tiers: next })]);
    } else {
      await client.query("DELETE FROM server_state WHERE server_id = $1 AND name = $2", [BPR.STATE_SERVER, BPR.STATE_NAME]);
    }
    await writeAudit(client, {
      adminId: ctx.admin && ctx.admin.id, ip: ctx.ip, action,
      targetType: "bp_rewards", targetId: BPR.STATE_SERVER,
      before: before || null, after: next || null, reason,
    });
    await notify(client, { type: "bp_rewards" });
  });
  await BPR.load(true);
}

// POST /api/bprewards {tiers, reason}
async function save(ctx) {
  const body = ctx.body || {};
  const reason = needReason(body);
  let tiers;
  try { tiers = BPR.validate(body.tiers); } catch (e) { throw httpError(400, e.message); }
  await write(ctx, "bprewards.save", tiers, reason);
  return { tiers, custom: true };
}

// POST /api/bprewards/reset {reason} — bỏ bản ghi ⇒ bảng cứng cũ.
async function reset(ctx) {
  const reason = needReason(ctx.body || {});
  await write(ctx, "bprewards.reset", null, reason);
  return { tiers: BPR.defaults(), custom: false };
}

module.exports = { overview, save, reset };
