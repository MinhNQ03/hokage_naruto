// T7a — hợp đồng với game server (review điểm 1): admin KHÔNG được ghi đè dữ liệu của nhân vật đang
// online. Kiểm:
//   * nhân vật offline  -> mode 'direct': UPDATE characters + ledger ngay trong transaction;
//   * nhân vật online   -> mode 'queued': KHÔNG đụng characters, chỉ ghi admin_pending_changes
//     (kind/delta/reason/audit_id/admin_id) và phát delta đầy đủ qua pg_notify('ninja_admin');
//   * payload notify có đủ character_id, kind, ref_id, delta, reason, audit_id, mode, pending_id;
//   * game áp dụng xong thì đánh dấu applied -> /api/pending thấy đúng trạng thái;
//   * trừ quá số dư bị chặn ngay cả khi nhân vật đang online (kiểm trên dòng đã khoá, cùng transaction).
// Chạy riêng: PGDATABASE=ninja_test node test/t7a_contract.js
const u = require("./_util");

const charRow = async (id) => {
  const { rows } = await u.pool.query(
    "SELECT gold, stone, sp, level, vip_lv FROM characters WHERE id = $1", [id]);
  return rows[0] ? { gold: Number(rows[0].gold), stone: Number(rows[0].stone), sp: rows[0].sp, level: rows[0].level, vip: rows[0].vip_lv } : null;
};

const pendingRows = async (id) => (await u.pool.query(
  "SELECT id, kind, delta, status, reason, audit_id, admin_id, applied_at FROM admin_pending_changes WHERE character_id = $1 ORDER BY id",
  [id]
)).rows;

const ledgerRows = async (id) => (await u.pool.query(
  "SELECT kind, delta, before, after, source, admin_id, params FROM ledger WHERE character_id = $1 ORDER BY id", [id]
)).rows;

module.exports = {
  name: "t7a_contract",
  async run() {
    const admin = await u.makeAdmin("t7a_ctadm", "owner");
    const c = new u.Client();
    await c.login(admin.username, admin.password);

    const acc = await u.makeAccount("t7a_ct");
    const offline = await u.makeCharacter(acc.id, 1, { name: "Nhẫn Giả Offline", gold: 1000, stone: 200, sp: 60, level: 4, vip: 1 });
    // unique(account_id, server_id) nên 2 nhân vật của cùng tài khoản phải ở 2 server khác nhau.
    const online = await u.makeCharacter(acc.id, 2, { name: "Nhẫn Giả Online", gold: 1000, stone: 200, sp: 60, level: 4, vip: 1, online: true });

    const listener = await u.listenChannel("ninja_admin");
    try {
      // ================= 1. nhân vật offline: ghi trực tiếp =================
      let r = await c.get("/api/characters/" + offline.id);
      u.check("chi tiết nhân vật offline báo online=false", r.status === 200 && r.body.character.online === false, JSON.stringify(r.body.character && r.body.character.online));

      r = await c.post("/api/characters/" + offline.id + "/adjust", { gold: 250, reason: "Đền bù offline" });
      u.check("offline: cộng vàng -> 200 mode=direct", r.status === 200 && r.body.mode === "direct", "mode=" + (r.body && r.body.mode));
      let db = await charRow(offline.id);
      u.check("offline: DB đã đổi ngay (1000 -> 1250)", db.gold === 1250, "gold=" + db.gold);
      let led = await ledgerRows(offline.id);
      u.check("offline: có dòng ledger source=admin, params.audit_id, mode=direct", led.length === 1 && led[0].source === "admin" &&
        Number(led[0].params.audit_id) === r.body.audit.id && led[0].params.mode === "direct", JSON.stringify(led[0] && led[0].params));
      u.check("offline: không tạo dòng hàng đợi", (await pendingRows(offline.id)).length === 0);
      const evDirect = await listener.waitFor((e) => e.type === "character_delta" && e.character_id === offline.id && e.mode === "direct");
      u.check("offline: notify mang mode=direct + delta đúng", evDirect.changes.length === 1 && evDirect.changes[0].kind === "gold" &&
        evDirect.changes[0].delta === 250 && evDirect.audit_id === r.body.audit.id, JSON.stringify(evDirect.changes));

      // ================= 2. nhân vật online: xếp hàng, không ghi đè =================
      r = await c.get("/api/characters/" + online.id);
      u.check("chi tiết nhân vật online báo online=true", r.body.character.online === true, JSON.stringify(r.body.character && r.body.character.online));

      r = await c.post("/api/characters/" + online.id + "/adjust", { gold: 500, sp: -10, reason: "Đền bù online" });
      u.check("online: cộng/trừ -> 200 mode=queued", r.status === 200 && r.body.mode === "queued", "mode=" + (r.body && r.body.mode));
      db = await charRow(online.id);
      u.check("online: KHÔNG ghi vào bảng characters (tránh bị ghi đè)", db.gold === 1000 && db.sp === 60, "gold=" + db.gold + " sp=" + db.sp);
      let pend = await pendingRows(online.id);
      u.check("online: tạo 2 dòng hàng đợi (gold 500, sp -10)", pend.length === 2 &&
        pend[0].kind === "gold" && Number(pend[0].delta) === 500 && pend[1].kind === "sp" && Number(pend[1].delta) === -10,
        JSON.stringify(pend.map((p) => p.kind + ":" + p.delta)));
      u.check("online: hàng đợi ghi đúng lý do + audit_id + admin_id + status pending", pend.every((p) =>
        p.reason === "Đền bù online" && Number(p.audit_id) === r.body.audit.id && Number(p.admin_id) === admin.id && p.status === "pending"), JSON.stringify(pend[0] || null));
      u.check("online: không ghi ledger (ledger do game ghi khi áp dụng)", (await ledgerRows(online.id)).length === 0);

      const audit = (await u.pool.query(
        "SELECT action, target_id, before, after, reason FROM admin_audit_log WHERE id = $1", [r.body.audit.id]
      )).rows[0];
      u.check("online: vẫn ghi admin_audit_log trước/sau + lý do", audit && audit.action === "character_adjust" &&
        Number(audit.target_id) === online.id && audit.before.gold === 1000 && audit.after.gold === 1500 && audit.reason === "Đền bù online", JSON.stringify(audit));

      const evQueued = await listener.waitFor((e) => e.type === "character_delta" && e.character_id === online.id && e.mode === "queued");
      u.check("online: notify mang đủ character_id/audit_id/reason/mode", evQueued.character_id === online.id &&
        evQueued.audit_id === r.body.audit.id && evQueued.reason === "Đền bù online" && evQueued.mode === "queued" && Number(evQueued.admin_id) === admin.id,
        JSON.stringify({ c: evQueued.character_id, a: evQueued.audit_id, m: evQueued.mode }));
      u.check("online: notify có kind + ref_id + delta + pending_id cho TỪNG thay đổi", evQueued.changes.length === 2 &&
        evQueued.changes.every((x) => x.kind && x.ref_id === null && typeof x.delta === "number" && x.pending_id) &&
        evQueued.changes[0].delta === 500 && evQueued.changes[1].delta === -10, JSON.stringify(evQueued.changes));

      // ================= 3. /api/pending =================
      r = await c.get("/api/pending?character_id=" + online.id);
      u.check("GET /api/pending: 2 thay đổi đang chờ, đúng nhân vật", r.status === 200 && r.body.rows.length === 2 &&
        r.body.rows.every((x) => x.character_id === online.id && x.status === "pending"), "n=" + (r.body.rows || []).length);
      u.check("GET /api/pending: có tên nhân vật + lý do + audit_id + admin", r.body.rows[0].character_name === online.name &&
        r.body.rows[0].reason === "Đền bù online" && !!r.body.rows[0].audit_id && r.body.rows[0].admin_username === admin.username,
        JSON.stringify(r.body.rows[0] && { n: r.body.rows[0].character_name, a: r.body.rows[0].admin_username }));

      // ================= 4. giả lập game áp dụng delta =================
      for (const p of pend) {
        const field = p.kind === "gold" ? "gold" : p.kind === "stone" ? "stone" : p.kind === "sp" ? "sp" : p.kind === "vip" ? "vip_lv" : "level";
        const cur = (await u.pool.query(`SELECT ${field} AS v FROM characters WHERE id = $1`, [online.id])).rows[0].v;
        const before = Number(cur);
        const after = before + Number(p.delta);
        await u.pool.query(`UPDATE characters SET ${field} = $2 WHERE id = $1`, [online.id, after]);
        await u.pool.query(
          `INSERT INTO ledger (character_id, cmd, kind, delta, before, after, source, admin_id, params)
           VALUES ($1, 'admin_adjust', $2, $3, $4, $5, 'admin', $6, $7)`,
          [online.id, p.kind, Number(p.delta), before, after, admin.id,
            JSON.stringify({ reason: p.reason, audit_id: Number(p.audit_id), mode: "queued-applied" })]
        );
        await u.pool.query("UPDATE admin_pending_changes SET status = 'applied', applied_at = now() WHERE id = $1", [p.id]);
      }
      db = await charRow(online.id);
      u.check("sau khi game áp dụng: DB đúng (1000+500=1500 vàng, 60-10=50 thể lực)", db.gold === 1500 && db.sp === 50, "gold=" + db.gold + " sp=" + db.sp);
      u.check("sau khi game áp dụng: ledger do game ghi (source=admin, before/after thật)", (await ledgerRows(online.id)).length === 2);
      r = await c.get("/api/pending?character_id=" + online.id + "&status=applied");
      u.check("GET /api/pending?status=applied: 2 dòng đã áp dụng, có applied_at", r.body.rows.length === 2 &&
        r.body.rows.every((x) => x.status === "applied" && x.applied_at), "n=" + r.body.rows.length);
      r = await c.get("/api/pending?character_id=" + online.id + "&status=pending");
      u.check("GET /api/pending?status=pending: không còn dòng chờ", r.body.rows.length === 0, "n=" + r.body.rows.length);

      // ================= 5. chặn trừ quá số dư khi đang online =================
      await u.touchSeen(online.id, 0, new Date());
      const beforeBlocked = await charRow(online.id);
      r = await c.post("/api/characters/" + online.id + "/adjust", { gold: -999999, reason: "Trừ quá số dư khi online" });
      u.check("online: trừ quá số dư -> 400", r.status === 400, "status=" + r.status + " " + (r.body && r.body.error));
      u.check("online: không tạo dòng hàng đợi khi bị chặn", (await pendingRows(online.id)).length === 2, "n=" + (await pendingRows(online.id)).length);
      u.check("online: DB không đổi khi bị chặn", JSON.stringify(await charRow(online.id)) === JSON.stringify(beforeBlocked));

      // ================= 6. cách nhận biết online (#128: CHỈ online_at, không đoán theo thời gian) ====
      const probe = await u.makeCharacter(acc.id, 3, { name: "Nhẫn Giả Dò", gold: 500 });
      await u.touchSeen(probe.id, 120, null);
      r = await c.post("/api/characters/" + probe.id + "/adjust", { gold: 10, reason: "last_seen 2 giờ trước" });
      u.check("online_at NULL + last_seen 2 giờ trước -> offline, ghi trực tiếp", r.body.mode === "direct", "mode=" + r.body.mode);
      // Phiên chơi DÀI hơn cửa sổ 5 phút của bản cũ: online_at cũ 37 phút vẫn là ĐANG online (bug #128).
      await u.touchSeen(probe.id, 37, new Date(Date.now() - 37 * 60 * 1000));
      r = await c.post("/api/characters/" + probe.id + "/adjust", { gold: 20, reason: "phiên chơi dài 37 phút" });
      u.check("online_at 37 phút trước (đang chơi lâu) -> vẫn online, xếp hàng", r.body.mode === "queued", "mode=" + r.body.mode);
      await u.touchSeen(probe.id, 0, null);
      r = await c.post("/api/characters/" + probe.id + "/adjust", { gold: 30, reason: "last_seen vừa cập nhật" });
      u.check("online_at NULL (dù last_seen vừa cập nhật) -> offline, ghi trực tiếp", r.body.mode === "direct", "mode=" + r.body.mode);

      // online_at do game set là nguồn đúng: NULL = không có phiên, dù last_seen_at mới 2 phút.
      await u.touchSeen(probe.id, 2, null);
      const beforeProbe = Number((await u.pool.query("SELECT gold FROM characters WHERE id = $1", [probe.id])).rows[0].gold);
      r = await c.post("/api/characters/" + probe.id + "/adjust", { gold: 40, reason: "online_at NULL, last_seen 2 phút" });
      u.check("online_at NULL + last_seen 2 phút -> coi là offline (ghi trực tiếp)", r.body.mode === "direct", "mode=" + r.body.mode);
      const probeRow = (await u.pool.query("SELECT gold FROM characters WHERE id = $1", [probe.id])).rows[0];
      u.check("ghi trực tiếp đó có hiệu lực ngay trong DB", Number(probeRow.gold) === beforeProbe + 40, beforeProbe + " -> " + probeRow.gold);
    } finally {
      await listener.close();
    }
  },
};

if (require.main === module) {
  (async () => {
    const svc = await u.startService();
    try { await module.exports.run(); } finally { await u.stopService(svc); await u.cleanup(); await u.pool.end(); }
    const s = u.summary();
    console.log("\n" + module.exports.name + ": " + s.pass + " PASS / " + s.fail + " FAIL");
    process.exit(s.fail ? 1 : 0);
  })();
}
