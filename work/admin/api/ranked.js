// J462 — trang "Đấu Hạng" của admin:
//   GET  /api/ranked               bảng quà (mặc định + ghi đè + đang dùng), tên món, BXH top 30, mùa
//   POST /api/ranked/rewards       lưu bảng quà ghi đè {value, reason} (validate ở server/ranked_rewards.js) + NOTIFY
//   POST /api/ranked/rewards/reset bỏ ghi đè (về ranked.json)
//   GET  /api/ranked/log?pid=&days=&ev=   nhật ký Đấu Hạng 1 người (bảng ranked_log, ≤ 45 ngày) — xử khiếu nại
//   GET  /api/ranked/item?type=&id=       tên món (ô sửa quà hiện tên ngay)
// Ghi = gm, lý do ≥ 3 ký tự, mọi lần ghi vào nhật ký admin. Xem = viewer.
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText, qText, qInt } = require("../lib/http");
const RW = require("../../server/ranked_rewards");
const FMT = require("../../server/ranked_logfmt");
const D = require("../../server/data/ranked.json");

const TIERS = D.tiers.map((t) => t.name);
const PLACE = (D.cup && D.cup.place_name) || {};

function namesOf(v) {
  const out = {};
  const add = (l) => (l || []).forEach((r) => { if (r[0] === 1 || r[0] === 2) out[r[0] + ":" + r[1]] = RW.nameOf(r[0], r[1]); });
  for (const x of [v, RW.defaults()]) { (x.up || []).forEach(add); (x.season || []).forEach(add); (x.top || []).forEach((t) => add(t.reward)); Object.values(x.prize || {}).forEach(add); (x.vote || []).forEach(add); }
  return out;
}

async function overview() {
  await RW.load(true);
  const cur = RW.cur();
  let top = [], season = 0, players = 0;
  try {
    const r = await pool.query("SELECT pid, sid, data->>'name' AS name, (data->>'rp')::int AS rp, (data->>'w')::int AS w, (data->>'l')::int AS l, (data->>'streak')::int AS streak FROM ranked_entries ORDER BY (data->>'rp')::int DESC, (data->>'w')::int DESC LIMIT 30");
    top = r.rows;
    const c = await pool.query("SELECT count(*)::int AS n FROM ranked_entries"); players = c.rows[0].n;
    const m = await pool.query("SELECT (data->>'season')::int AS s FROM server_state WHERE server_id = 0 AND name = 'ranked'"); season = m.rows[0] ? m.rows[0].s : 0;
  } catch (e) { /* bảng chưa có (chưa ai vào Đấu Hạng) */ }
  return { current: cur, defaults: RW.defaults(), overrides: RW.overrides(), names: namesOf(cur), types: RW.TYPES, tiers: TIERS, places: RW.PLACES, place_name: PLACE,
    top, players, season };
}

async function save(ctx) {
  const body = ctx.body || {};
  const reason = bodyText(body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  const v = RW.validate(body.value || {});
  if (v.errors.length) throw httpError(400, "Bảng quà chưa hợp lệ: " + v.errors.slice(0, 6).join(" · "));
  const before = RW.overrides();
  await RW.save(v.value);
  await tx(async (client) => {
    await writeAudit(client, { adminId: ctx.admin && ctx.admin.id, ip: ctx.ip, action: "ranked.rewards.save", targetType: "ranked_rewards", targetId: 0, before, after: v.value, reason });
    await notify(client, { type: "ranked_rewards" });
  });
  return { ok: 1, current: RW.cur(), names: namesOf(RW.cur()) };
}

async function reset(ctx) {
  const reason = bodyText(ctx.body || {}, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (≥ 3 ký tự)");
  const before = RW.overrides();
  await RW.save({});
  await tx(async (client) => {
    await writeAudit(client, { adminId: ctx.admin && ctx.admin.id, ip: ctx.ip, action: "ranked.rewards.reset", targetType: "ranked_rewards", targetId: 0, before, after: {}, reason });
    await notify(client, { type: "ranked_rewards" });
  });
  return { ok: 1, current: RW.cur() };
}

async function log(ctx) {
  const pid = qInt(ctx.query, "pid", 0), days = Math.min(45, Math.max(1, qInt(ctx.query, "days", 7)));
  const evs = qText(ctx.query, "ev").split(",").map((x) => x.trim()).filter(Boolean);
  if (!(pid > 0)) throw httpError(400, "Nhập ID nhân vật");
  let rows = [];
  try {
    const r = await pool.query("SELECT t, pid, ev, d FROM ranked_log WHERE t > now() - ($1::int * interval '1 day') AND (pid = $2 OR (d->'def'->>'pid')::bigint = $2 OR pid = 0) " +
      (evs.length ? "AND ev = ANY($3) " : "") + "ORDER BY id DESC LIMIT 1000", evs.length ? [days, pid, evs] : [days, pid]);
    rows = r.rows;
  } catch (e) { throw httpError(500, "Chưa có bảng ranked_log (chưa ai đánh Đấu Hạng?): " + e.message); }
  const out = [];
  for (const x of rows) {
    const j = Object.assign({ ev: x.ev, pid: Number(x.pid) }, x.d || {});
    if (!FMT.involves(j, pid)) continue;
    out.push({ t: x.t, ev: x.ev, cells: FMT.cells(j), raw: j });
  }
  // tóm tắt nhanh để trả lời người chơi: tổng RP đổi theo dòng chốt (công + thủ), số lượt hoàn, số ván bị bỏ kết quả
  let rp = 0, refunds = 0, drops = 0;
  for (const o of out) {
    if (o.ev === "settle") rp += o.raw.pid === pid ? Number(o.raw.d || 0) : Number((o.raw.def || {}).d || 0);
    if (o.ev === "refund" && o.raw.pid === pid) refunds += 1;
    if (o.ev === "drop" && o.raw.pid === pid) drops += 1;
  }
  return { pid, days, rows: out, sum: { rp, refunds, drops, n: out.length } };
}

async function item(ctx) {
  const t = qInt(ctx.query, "type", 0), id = qInt(ctx.query, "id", 0);
  return { type: t, id, name: RW.nameOf(t, id) };
}

module.exports = { overview, save, reset, log, item };
