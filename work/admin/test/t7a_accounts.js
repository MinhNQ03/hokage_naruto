// T7a — trang Tài khoản: tìm (username / tên nhân vật / id), chi tiết theo server, khoá & mở khoá
// có lý do + thời hạn, đặt lại mật khẩu. Kiểm cả DB, ledger và admin_audit_log.
// Chạy riêng: ADMIN_PORT=8893 PGDATABASE=ninja_test node test/t7a_accounts.js
const path = require("path");
const u = require("./_util");
const accountsDb = require(path.join(__dirname, "../../server/db/accounts"));

const nowPlus = (days) => Date.now() + days * 24 * 3600 * 1000;

module.exports = {
  name: "t7a_accounts",
  async run() {
    const owner = await u.makeAdmin("t7a_accadm", "owner");
    const c = new u.Client();
    await c.login(owner.username, owner.password);

    const acc = await u.makeAccount("t7a_acc");
    const s1 = await u.makeCharacter(acc.id, 1, { name: "Nhẫn Giả S1", gold: 500, stone: 20, sp: 30, level: 5, vip: 2 });
    const s2 = await u.makeCharacter(acc.id, 2, { name: "Nhẫn Giả S2", gold: 700, level: 7, vip: 3 });
    await u.addHero(s1.id, 10020, { lv: 3, quality: 2, exp: 0 });
    await u.addItem(s1.id, 10, 2);

    // ---------- tìm ----------
    let r = await c.get("/api/accounts?q=" + encodeURIComponent(acc.username));
    let row = (r.body.accounts || []).find((a) => a.id === acc.id);
    u.check("tìm theo tên đăng nhập ra tài khoản", r.status === 200 && !!row, "status=" + r.status);
    u.check("kết quả gộp nhân vật cả 2 server", !!row && row.characters.length === 2 && row.characters.map((x) => x.server_id).join(",") === "1,2", row ? JSON.stringify(row.characters.map((x) => x.server_id)) : "");

    r = await c.get("/api/accounts?q=" + encodeURIComponent(s2.name));
    u.check("tìm theo tên nhân vật ra tài khoản", (r.body.accounts || []).some((a) => a.id === acc.id), "q=" + s2.name);

    // J86 #161: số gõ vào so với characters.id (ID nhân vật), KHÔNG còn so accounts.id.
    r = await c.get("/api/accounts?q=" + s2.id);
    u.check("tìm theo ID nhân vật ra tài khoản", (r.body.accounts || []).some((a) => a.id === acc.id), "q=" + s2.id);

    r = await c.get("/api/accounts?q=" + encodeURIComponent(acc.username) + "&server_id=2");
    u.check("lọc server=2 vẫn thấy tài khoản", (r.body.accounts || []).some((a) => a.id === acc.id));
    r = await c.get("/api/accounts?q=" + encodeURIComponent(acc.username) + "&server_id=3");
    u.check("lọc server=3 thì không thấy (không có nhân vật S3)", !(r.body.accounts || []).some((a) => a.id === acc.id), JSON.stringify((r.body.accounts || []).map((a) => a.id)));

    r = await c.get("/api/accounts?q=" + encodeURIComponent("khong_ton_tai_" + Date.now()));
    u.check("từ khoá rác -> danh sách rỗng", r.status === 200 && r.body.accounts.length === 0);

    // ---------- chi tiết ----------
    r = await c.get("/api/accounts/" + acc.id);
    const detail = r.body.account;
    u.check("chi tiết: 2 nhân vật ở S1 và S2", r.status === 200 && detail.characters.length === 2, "n=" + (detail ? detail.characters.length : "?"));
    const d1 = detail.characters.find((x) => x.server_id === 1);
    const d2 = detail.characters.find((x) => x.server_id === 2);
    u.check("chi tiết: tên server tiếng Việt", d1.server_name === "S1 Làng Lá" && d2.server_name === "S2 Làng Cát", d1.server_name + " / " + d2.server_name);
    u.check("chi tiết: cấp/VIP/vàng/đá/thể lực đúng", d1.level === 5 && d1.vip_lv === 2 && d1.gold === 500 && d1.stone === 20 && d1.sp === 30, JSON.stringify([d1.level, d1.vip_lv, d1.gold, d1.stone, d1.sp]));
    u.check("chi tiết: tên tướng lấy từ ConfigData (Naruto)", d1.heroes.length === 1 && d1.heroes[0].name === "Naruto", JSON.stringify(d1.heroes.map((h) => h.name)));
    u.check("chi tiết: tên vật phẩm tiếng Việt (Khung VIP ×2)", d1.items.length === 1 && d1.items[0].name === "Khung VIP" && d1.items[0].amount === 2, JSON.stringify(d1.items));
    u.check("chi tiết: tiến độ ải từ characters.data", d1.progress.some((p) => p.chapter_id === 40001 && p.star === 3), JSON.stringify(d1.progress));
    u.check("chi tiết: bước hướng dẫn", d1.tutorial_step === 3, "guide=" + d1.tutorial_step);

    r = await c.get("/api/accounts/999999999");
    u.check("tài khoản không tồn tại -> 404", r.status === 404, "status=" + r.status);

    // ---------- khoá tài khoản ----------
    r = await c.post("/api/accounts/" + acc.id + "/ban", { days: 5 });
    let db = (await u.pool.query("SELECT banned_until, ban_reason FROM accounts WHERE id = $1", [acc.id])).rows[0];
    u.check("khoá thiếu lý do -> 400", r.status === 400 && db.banned_until === null, "status=" + r.status);
    r = await c.post("/api/accounts/" + acc.id + "/ban", { reason: "thử khoá", days: 0 });
    u.check("thời hạn 0 ngày -> 400", r.status === 400, "status=" + r.status);
    r = await c.post("/api/accounts/" + acc.id + "/ban", { reason: "thử khoá", days: 999999 });
    u.check("thời hạn quá lớn -> 400", r.status === 400, "status=" + r.status);

    r = await c.post("/api/accounts/" + acc.id + "/ban", { reason: "Gian lận nạp thẻ", days: 5 });
    db = (await u.pool.query("SELECT banned_until, ban_reason FROM accounts WHERE id = $1", [acc.id])).rows[0];
    const until = db.banned_until ? new Date(db.banned_until).getTime() : 0;
    u.check("khoá 5 ngày -> 200 và DB có banned_until", r.status === 200 && until > nowPlus(4) && until < nowPlus(6), "đến " + (db.banned_until && db.banned_until.toISOString()));
    u.check("khoá ghi đúng lý do vào DB", db.ban_reason === "Gian lận nạp thẻ", db.ban_reason);
    let audit = (await u.pool.query(
      "SELECT action, reason, before, after, ip FROM admin_audit_log WHERE target_type = 'account' AND target_id = $1 ORDER BY id DESC LIMIT 1",
      [acc.id]
    )).rows[0];
    u.check("khoá ghi admin_audit_log (action, before, after, lý do)", audit && audit.action === "account_ban" && audit.before.banned_until === null && audit.after.ban_reason === "Gian lận nạp thẻ" && audit.reason === "Gian lận nạp thẻ" && !!audit.ip, audit ? JSON.stringify(audit) : "không có dòng audit");

    r = await c.get("/api/accounts/" + acc.id);
    u.check("chi tiết báo tài khoản đang bị khoá", r.body.account.banned === true && r.body.account.ban_reason === "Gian lận nạp thẻ");

    // ---------- mở khoá ----------
    r = await c.post("/api/accounts/" + acc.id + "/unban", {});
    u.check("mở khoá thiếu lý do -> 400", r.status === 400, "status=" + r.status);
    r = await c.post("/api/accounts/" + acc.id + "/unban", { reason: "Đã xác minh lại, khoá nhầm" });
    db = (await u.pool.query("SELECT banned_until, ban_reason FROM accounts WHERE id = $1", [acc.id])).rows[0];
    u.check("mở khoá -> DB sạch banned_until/ban_reason", r.status === 200 && db.banned_until === null && db.ban_reason === null, JSON.stringify(db));
    audit = (await u.pool.query(
      "SELECT action, before, after FROM admin_audit_log WHERE target_type = 'account' AND target_id = $1 ORDER BY id DESC LIMIT 1",
      [acc.id]
    )).rows[0];
    u.check("mở khoá ghi audit trước/sau", audit && audit.action === "account_unban" && audit.before.banned_until !== null && audit.after.banned_until === null, audit ? JSON.stringify(audit) : "không có");

    // ---------- đặt lại mật khẩu ----------
    const newPassword = "matkhaumoi123";
    r = await c.post("/api/accounts/" + acc.id + "/password", { password: "ab" });
    u.check("mật khẩu mới quá ngắn -> 400", r.status === 400, "status=" + r.status);
    r = await c.post("/api/accounts/" + acc.id + "/password", { password: newPassword, reason: "Người chơi quên mật khẩu" });
    u.check("đặt lại mật khẩu -> 200", r.status === 200, "status=" + r.status + " " + (r.body && r.body.error));
    const signinNew = await accountsDb.signin(acc.username, newPassword);
    const signinOld = await accountsDb.signin(acc.username, acc.password);
    u.check("mật khẩu mới đăng nhập được vào game", !signinNew.error && signinNew.id === acc.id, JSON.stringify(signinNew));
    u.check("mật khẩu cũ bị từ chối", !!signinOld.error, JSON.stringify(signinOld));
    const ph = (await u.pool.query("SELECT pass_hash FROM accounts WHERE id = $1", [acc.id])).rows[0].pass_hash;
    u.check("DB lưu 'salt:hash' scrypt, không lưu mật khẩu rõ", /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(ph) && ph.indexOf(newPassword) < 0, ph.slice(0, 12) + "…");
    const pwdAudit = (await u.pool.query(
      "SELECT action, before, after, reason FROM admin_audit_log WHERE target_id = $1 AND action = 'account_reset_password'",
      [acc.id]
    )).rows;
    u.check("audit ghi nhận đặt lại mật khẩu nhưng KHÔNG chứa mật khẩu", pwdAudit.length === 1 && JSON.stringify(pwdAudit).indexOf(newPassword) < 0, JSON.stringify(pwdAudit));

    // ---------- id không tồn tại ----------
    const maxId = (await u.pool.query("SELECT COALESCE(max(id),0)::bigint AS m FROM accounts")).rows[0].m;
    r = await c.post("/api/accounts/" + (Number(maxId) + 1000) + "/ban", { reason: "thử", days: 1 });
    u.check("khoá tài khoản không tồn tại -> 404", r.status === 404, "status=" + r.status);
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
