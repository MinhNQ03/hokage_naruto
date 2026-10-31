// T7a — trang Tiền & Thể lực: cộng/trừ vàng, kim cương, thể lực, VIP, cấp cho 1 nhân vật.
// Kiểm DB, một dòng ledger cho mỗi chỉ số thay đổi (source='admin'), admin_audit_log trước/sau và
// các trường hợp bị chặn (thiếu lý do, không có thay đổi, trừ quá số dư, vượt mốc cấu hình).
// Chạy riêng: ADMIN_PORT=8893 PGDATABASE=ninja_test node test/t7a_adjust.js
const u = require("./_util");

const limits = require("../lib/catalog");

async function charRow(id) {
  const { rows } = await u.pool.query(
    "SELECT gold, stone, sp, level, vip_lv FROM characters WHERE id = $1", [id]);
  return rows[0] ? { gold: Number(rows[0].gold), stone: Number(rows[0].stone), sp: rows[0].sp, level: rows[0].level, vip: rows[0].vip_lv } : null;
}

module.exports = {
  name: "t7a_adjust",
  async run() {
    const owner = await u.makeAdmin("t7a_adjadm", "owner");
    const c = new u.Client();
    await c.login(owner.username, owner.password);

    const acc = await u.makeAccount("t7a_adj");
    const ch = await u.makeCharacter(acc.id, 1, { name: "Nhẫn Giả Tiền", gold: 1000, stone: 200, sp: 60, level: 10, vip: 5 });
    const start = await charRow(ch.id);

    // ---------- tìm nhân vật cho trang ----------
    let r = await c.get("/api/characters?q=" + encodeURIComponent(ch.name));
    u.check("tìm nhân vật theo tên", r.status === 200 && (r.body.characters || []).some((x) => x.id === ch.id));
    r = await c.get("/api/characters?q=" + encodeURIComponent(acc.username));
    u.check("tìm nhân vật theo tên tài khoản", (r.body.characters || []).some((x) => x.id === ch.id));
    r = await c.get("/api/characters/" + ch.id);
    u.check("chi tiết nhân vật + giới hạn cấu hình", r.status === 200 && r.body.limits.level === limits.LEVEL_MAX && r.body.limits.vip === limits.VIP_MAX, JSON.stringify(r.body.limits));

    // ---------- các trường hợp bị chặn ----------
    const before = await charRow(ch.id);
    r = await c.post("/api/characters/" + ch.id + "/adjust", { gold: 500 });
    u.check("thiếu lý do -> 400", r.status === 400, "status=" + r.status + " " + (r.body && r.body.error));
    r = await c.post("/api/characters/" + ch.id + "/adjust", { reason: "thử nhưng không đổi" });
    u.check("không nhập thay đổi nào -> 400", r.status === 400, "status=" + r.status);
    r = await c.post("/api/characters/" + ch.id + "/adjust", { reason: "trừ quá số dư", gold: -999999 });
    u.check("trừ quá số dư vàng -> 400", r.status === 400, "status=" + r.status + " " + (r.body && r.body.error));
    r = await c.post("/api/characters/" + ch.id + "/adjust", { reason: "vượt mốc cấp", level: limits.LEVEL_MAX });
    u.check("cấp vượt mốc tối đa -> 400", r.status === 400, "status=" + r.status + " " + (r.body && r.body.error));
    r = await c.post("/api/characters/" + ch.id + "/adjust", { reason: "vượt mốc VIP", vip: limits.VIP_MAX });
    u.check("VIP vượt mốc tối đa -> 400", r.status === 400, "status=" + r.status);
    r = await c.post("/api/characters/" + ch.id + "/adjust", { reason: "cấp xuống 0", level: -10 });
    u.check("cấp nhỏ hơn 1 -> 400", r.status === 400, "status=" + r.status);
    const afterBlocked = await charRow(ch.id);
    u.check("các lần bị chặn không đổi DB", JSON.stringify(before) === JSON.stringify(afterBlocked), JSON.stringify(afterBlocked));

    // ---------- cộng/trừ thật ----------
    const dGold = 1500, dStone = -50, dSp = -10, dVip = 2, dLevel = 3;
    r = await c.post("/api/characters/" + ch.id + "/adjust", {
      gold: dGold, stone: dStone, sp: dSp, vip: dVip, level: dLevel, reason: "Đền bù lỗi mất vật phẩm",
    });
    u.check("cộng/trừ 5 chỉ số -> 200", r.status === 200 && r.body.changes.length === 5, "status=" + r.status + " " + (r.body && r.body.error));
    u.check("nhân vật offline -> mode='direct' (ghi DB ngay)", r.body.mode === "direct", "mode=" + r.body.mode);
    const end = await charRow(ch.id);
    u.check("DB vàng +1500", end.gold === start.gold + dGold, start.gold + " -> " + end.gold);
    u.check("DB kim cương -50", end.stone === start.stone + dStone, start.stone + " -> " + end.stone);
    u.check("DB thể lực -10", end.sp === start.sp + dSp, start.sp + " -> " + end.sp);
    u.check("DB VIP +2", end.vip === start.vip + dVip, start.vip + " -> " + end.vip);
    u.check("DB cấp +3", end.level === start.level + dLevel, start.level + " -> " + end.level);

    // ---------- ledger ----------
    const led = (await u.pool.query(
      "SELECT kind, delta, before, after, source, admin_id, cmd, params FROM ledger WHERE character_id = $1 AND source = 'admin' ORDER BY id",
      [ch.id]
    )).rows;
    u.check("ledger có 5 dòng source='admin'", led.length === 5, "n=" + led.length);
    const byKind = {};
    for (const row of led) byKind[row.kind] = row;
    const expect = { gold: [dGold, start.gold, end.gold], stone: [dStone, start.stone, end.stone], sp: [dSp, start.sp, end.sp], vip_lv: [dVip, start.vip, end.vip], team_lv: [dLevel, start.level, end.level] };
    let ledgerOk = true;
    const ledgerDetail = [];
    for (const [kind, e] of Object.entries(expect)) {
      const row = byKind[kind];
      const good = !!row && Number(row.delta) === e[0] && Number(row.before) === e[1] && Number(row.after) === e[2] &&
        row.source === "admin" && Number(row.admin_id) === owner.id && row.cmd === "admin_adjust" &&
        row.params && row.params.reason === "Đền bù lỗi mất vật phẩm";
      if (!good) ledgerOk = false;
      ledgerDetail.push(kind + "=" + (row ? [row.delta, row.before, row.after].join("/") : "thiếu"));
    }
    u.check("mỗi dòng ledger đúng delta/before/after/nguồn/admin/lý do", ledgerOk, ledgerDetail.join(" "));
    const sums = (await u.pool.query(
      `SELECT kind, sum(delta)::bigint AS s, (array_agg(after ORDER BY id DESC))[1]::bigint AS last_after,
              (array_agg(before ORDER BY id))[1]::bigint AS first_before
         FROM ledger WHERE character_id = $1 AND source = 'admin' GROUP BY kind`,
      [ch.id]
    )).rows;
    const totalsOk = sums.every((s) => Number(s.last_after) - Number(s.first_before) === Number(s.s));
    u.check("tổng delta ledger = số dư cuối - số dư đầu", totalsOk, JSON.stringify(sums.map((s) => s.kind + ":" + s.s)));

    // ---------- audit ----------
    const audit = (await u.pool.query(
      "SELECT action, before, after, reason, target_type, target_id, admin_id FROM admin_audit_log WHERE target_id = $1 ORDER BY id DESC LIMIT 1",
      [ch.id]
    )).rows[0];
    u.check("audit: action/target/đối tượng đúng", audit && audit.action === "character_adjust" && audit.target_type === "character" && Number(audit.target_id) === ch.id && Number(audit.admin_id) === owner.id, audit ? JSON.stringify(audit) : "không có");
    // jsonb trả key theo thứ tự riêng của Postgres, nên so từng khoá thay vì so chuỗi JSON.
    const sameNumbers = (a, b) => !!a && !!b && Object.keys(b).length === Object.keys(a).length &&
      Object.keys(b).every((k) => a[k] === b[k]);
    u.check("audit: trước/sau chỉ gồm chỉ số đã đổi, đúng giá trị", audit &&
      sameNumbers(audit.before, { gold: start.gold, stone: start.stone, sp: start.sp, vip: start.vip, level: start.level }) &&
      sameNumbers(audit.after, { gold: end.gold, stone: end.stone, sp: end.sp, vip: end.vip, level: end.level }),
      audit ? JSON.stringify([audit.before, audit.after]) : "không có");
    u.check("audit ghi lý do bắt buộc", audit && audit.reason === "Đền bù lỗi mất vật phẩm", audit && audit.reason);

    // ---------- id không tồn tại ----------
    const maxId = (await u.pool.query("SELECT COALESCE(max(id),0)::bigint AS m FROM characters")).rows[0].m;
    r = await c.post("/api/characters/" + (Number(maxId) + 1000) + "/adjust", { gold: 1, reason: "thử không tồn tại" });
    u.check("nhân vật không tồn tại -> 404", r.status === 404, "status=" + r.status);

    // ---------- tham số xấu không làm sập ----------
    r = await c.post("/api/characters/" + ch.id + "/adjust", { gold: "abc", reason: "tham số xấu" });
    u.check("gold không phải số -> 400 (không 500)", r.status === 400, "status=" + r.status);
    r = await c.post("/api/characters/" + ch.id + "/adjust", { gold: 1.5, reason: "tham số xấu" });
    u.check("gold là số thập phân -> 400", r.status === 400, "status=" + r.status);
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
