// T183a — BẢNG QUÀ BOSS GUILD (web admin). Một nguồn dữ liệu: `server_state` (server_id 0, name 'guildBossRewards'),
// hình dạng + kiểm tra do work/server/gb_rewards.js giữ. Ghi xong NOTIFY `gb_rewards` ⇒ game nạp lại ngay.
// Lý do ≥ 3 ký tự, mọi lần ghi vào nhật ký admin. Không có bản ghi = bảng mặc định. Thông số số học nằm ở
// "Thông số server" (tunables `guild_boss.*`).
const path = require("path");
const { tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText } = require("../lib/http");
const GBR = require("../../server/gb_rewards");

const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const CATALOG = {};
for (const t of GBR.TYPES) {
  if (t.table) CATALOG[t.type] = (CONFIG[t.table] || []).map((r) => [Number(r.id), String(r.name || "")]);
}

async function overview() {
  const cur = await GBR.readCfg();
  return {
    data: cur || GBR.defaults(), defaults: GBR.defaults(), custom: !!cur, types: GBR.TYPES, catalog: CATALOG,
    lists: GBR.LISTS, list_label: GBR.LIST_LABEL, max_cells: GBR.MAX_CELLS, max_weekly: GBR.MAX_WEEKLY, num_max: GBR.NUM_MAX,
  };
}
function needReason(body) {
  const reason = bodyText(body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  return reason;
}
async function write(ctx, action, next, reason) {
  const before = await GBR.readCfg();
  await tx(async (client) => {
    if (next) {
      await client.query(
        `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3::jsonb, now())
         ON CONFLICT (server_id, name) DO UPDATE SET data = $3::jsonb, updated_at = now()`,
        [GBR.STATE_SERVER, GBR.STATE_NAME, JSON.stringify(next)]);
    } else {
      await client.query("DELETE FROM server_state WHERE server_id = $1 AND name = $2", [GBR.STATE_SERVER, GBR.STATE_NAME]);
    }
    await writeAudit(client, {
      adminId: ctx.admin && ctx.admin.id, ip: ctx.ip, action,
      targetType: "gb_rewards", targetId: GBR.STATE_SERVER,
      before: before || null, after: next || null, reason,
    });
    await notify(client, { type: "gb_rewards" });
  });
  await GBR.load(true);
}
// POST /api/guildboss {tiers, weekly, reason}
async function save(ctx) {
  const body = ctx.body || {};
  const reason = needReason(body);
  let data;
  try { data = GBR.validate({ tiers: body.tiers, weekly: body.weekly }); } catch (e) { throw httpError(400, e.message); }
  await write(ctx, "guildboss.save", data, reason);
  return { data, custom: true };
}
// POST /api/guildboss/reset {reason}
async function reset(ctx) {
  const reason = needReason(ctx.body || {});
  await write(ctx, "guildboss.reset", null, reason);
  return { data: GBR.defaults(), custom: false };
}
module.exports = { overview, save, reset };
