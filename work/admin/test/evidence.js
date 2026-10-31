// In ra bằng chứng DB dùng cho báo cáo T7a: nhân vật OFFLINE (ghi trực tiếp) và ONLINE (xếp hàng đợi),
// kèm payload NOTIFY gửi game server. Dữ liệu mẫu bị xoá ngay sau khi in.
//   PGDATABASE=ninja_test node work/admin/test/evidence.js > work/tools/reports/T7a/evidence_db.txt
process.env.ADMIN_PORT = process.env.ADMIN_PORT || String(require("../../tools/ports").adminPort(8));
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
const u = require("./_util");

const show = (title, rows) => {
  console.log("\n== " + title + " ==");
  if (!rows.length) console.log("(không có dòng nào)");
  for (const r of rows) console.log(JSON.stringify(r));
};

(async () => {
  const svc = await u.startService();
  const listener = await u.listenChannel("ninja_admin");
  console.log("DB: " + u.DB + " · console: " + u.BASE + " · kênh NOTIFY: ninja_admin");
  try {
    const admin = await u.makeAdmin("t7a_evid", "owner");
    const acc = await u.makeAccount("t7a_evid");
    const offline = await u.makeCharacter(acc.id, 1, { name: "Bằng Chứng Offline", gold: 1000000, stone: 10000, sp: 60, level: 1, vip: 8 });
    const online = await u.makeCharacter(acc.id, 2, { name: "Bằng Chứng Online", gold: 250000, stone: 4200, sp: 45, level: 12, vip: 3, online: true });

    const c = new u.Client();
    await c.login(admin.username, admin.password);
    console.log("admin: " + admin.username + " (owner, id " + admin.id + ")");

    // ---------- 1. nhân vật offline: ghi trực tiếp ----------
    const direct = await c.post("/api/characters/" + offline.id + "/adjust",
      { gold: 1000, stone: -500, sp: -10, vip: 1, level: 2, reason: "Đền bù lỗi mất vật phẩm ngày 12/11" });
    console.log("\n### 1. adjust trên nhân vật OFFLINE (id " + offline.id + ")");
    console.log("HTTP " + direct.status + " mode=" + direct.body.mode + " audit_id=" + (direct.body.audit && direct.body.audit.id));
    console.log("changes: " + JSON.stringify(direct.body.changes.map((x) => ({ kind: x.kind, delta: x.delta, before: x.before, after: x.after, ledger_id: x.ledger_id }))));
    show("characters (đã đổi ngay)", (await u.pool.query(
      "SELECT id, gold, stone, sp, level, vip_lv FROM characters WHERE id = $1", [offline.id])).rows);
    show("ledger (source='admin', params.audit_id + mode)", (await u.pool.query(
      "SELECT kind, delta, before, after, source, admin_id, cmd, params FROM ledger WHERE character_id = $1 ORDER BY id", [offline.id])).rows);
    show("admin_audit_log", (await u.pool.query(
      "SELECT id, action, target_type, target_id, before, after, reason, ip FROM admin_audit_log WHERE id = $1", [direct.body.audit.id])).rows);
    show("admin_pending_changes (phải rỗng)", (await u.pool.query(
      "SELECT id, kind, delta, status FROM admin_pending_changes WHERE character_id = $1", [offline.id])).rows);
    console.log("NOTIFY: " + JSON.stringify(await listener.waitFor((e) => e.type === "character_delta" && e.character_id === offline.id)));

    // ---------- 2. nhân vật online: xếp hàng, không ghi đè ----------
    const queued = await c.post("/api/characters/" + online.id + "/adjust",
      { stone: 500, sp: -10, reason: "Quà bù sự kiện cho nhân vật đang chơi" });
    console.log("\n### 2. adjust trên nhân vật ONLINE (id " + online.id + ")");
    console.log("HTTP " + queued.status + " mode=" + queued.body.mode + " audit_id=" + (queued.body.audit && queued.body.audit.id));
    console.log("changes: " + JSON.stringify(queued.body.changes.map((x) => ({ kind: x.kind, delta: x.delta, pending_id: x.pending_id }))));
    show("characters (KHÔNG đổi: 4200 đá / 45 thể lực)", (await u.pool.query(
      "SELECT id, gold, stone, sp, level, vip_lv FROM characters WHERE id = $1", [online.id])).rows);
    show("ledger (phải rỗng: game ghi khi áp dụng)", (await u.pool.query(
      "SELECT id, kind, delta FROM ledger WHERE character_id = $1", [online.id])).rows);
    show("admin_pending_changes (đủ delta + lý do + audit_id + admin)", (await u.pool.query(
      "SELECT id, kind, ref_id, delta, status, reason, audit_id, admin_id FROM admin_pending_changes WHERE character_id = $1 ORDER BY id", [online.id])).rows);
    console.log("NOTIFY: " + JSON.stringify(await listener.waitFor((e) => e.type === "character_delta" && e.character_id === online.id)));
    show("GET /api/pending?character_id=" + online.id, (await c.get("/api/pending?character_id=" + online.id)).body.rows);

    // ---------- 3. chặn trừ quá số dư (kiểm trên dòng đã khoá, cùng transaction) ----------
    const blocked = await c.post("/api/characters/" + online.id + "/adjust", { gold: -999999, reason: "Trừ quá số dư" });
    console.log("\n### 3. trừ quá số dư trên nhân vật online");
    console.log("HTTP " + blocked.status + " error=" + (blocked.body && blocked.body.error));
    show("admin_pending_changes (không thêm dòng nào)", (await u.pool.query(
      "SELECT count(*)::int AS n FROM admin_pending_changes WHERE character_id = $1", [online.id])).rows);
  } finally {
    await listener.close();
    await u.cleanup();
    await u.stopService(svc);
    await u.pool.end();
  }
})().catch((e) => {
  console.error("LỖI: " + e.message);
  process.exit(1);
});
