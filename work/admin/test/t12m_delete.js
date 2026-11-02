// T12m — API xoá tài khoản của web quản trị (mức console): quyền viewer/gm/owner, bắt buộc lý do + gõ lại
// tên đăng nhập, hợp đồng NOTIFY với tiến trình game, admin_audit_log, giải phóng/trả lại tên, hạn khôi
// phục 30 ngày, và xoá vĩnh viễn dọn sạch mọi bảng tham chiếu.
//
// Test đầu-cuối (mock + socket + bang hội + bảng hạng Đấu trường) nằm ở work/tools/tests/t12m_admin_delete.js.
// Chạy riêng: PGDATABASE=ninja_test node work/admin/test/run.js t12m
const path = require("path");
const u = require("./_util");
// T14b/#130: fixture đổi tên tài khoản cũng qua đúng một hàm chuẩn hoá tên của game.
const { normUsername } = require(path.join(__dirname, "../../server/db/accounts"));

module.exports = {
  name: "t12m_delete",
  async run() {
    const viewer = await u.makeAdmin("t12m_viewer", "viewer");
    const gm = await u.makeAdmin("t12m_gm", "gm");
    const owner = await u.makeAdmin("t12m_owner", "owner");
    const cViewer = new u.Client(); await cViewer.login(viewer.username, viewer.password);
    const cGm = new u.Client(); await cGm.login(gm.username, gm.password);
    const cOwner = new u.Client(); await cOwner.login(owner.username, owner.password);
    u.check("3 phiên quản trị viewer/gm/owner đăng nhập được", !!cViewer.cookie && !!cGm.cookie && !!cOwner.cookie);

    // ----- fixture: tài khoản có 2 nhân vật (2 server), tên cố định để kiểm giải phóng/trả lại tên
    const acc = await u.makeAccount("t12m_del");
    const tag = String(Date.now()).slice(-7);
    const ch1 = await u.makeCharacter(acc.id, 1, { name: "T12mName" + tag, gold: 5000 });
    const ch2 = await u.makeCharacter(acc.id, 2, { name: "T12mName2" + tag, gold: 700 });
    const name1 = ch1.name;          // makeCharacter thêm hậu tố ngẫu nhiên vào tên mẫu
    const name2 = ch2.name;
    await u.addItem(ch1.id, 14001, 3);
    await u.addHero(ch1.id, 10020, { lv: 4, quality: 2, exp: 0 });
    await u.pool.query("INSERT INTO mail (character_id, title, body) VALUES ($1, 'Thư T12m', 'x')", [ch1.id]);
    await u.pool.query("INSERT INTO ledger (character_id, cmd, kind, delta, before, after) VALUES ($1, 'T12m', 'gold', 1, 0, 1)", [ch1.id]);

    // ----- quyền
    let r = await cViewer.post("/api/accounts/" + acc.id + "/delete", { reason: "viewer thử xoá", confirm: acc.username });
    u.check("viewer: xoá mềm bị chặn (403)", r.status === 403, "status=" + r.status);
    r = await cGm.post("/api/accounts/" + acc.id + "/purge", { reason: "gm thử xoá vĩnh viễn", confirm: acc.username });
    u.check("gm: xoá vĩnh viễn bị chặn (403) — chỉ owner", r.status === 403, "status=" + r.status);

    // ----- bắt buộc lý do + xác nhận
    r = await cGm.post("/api/accounts/" + acc.id + "/delete", { confirm: acc.username });
    u.check("thiếu lý do ⇒ 400", r.status === 400, JSON.stringify(r.body && r.body.error));
    r = await cGm.post("/api/accounts/" + acc.id + "/delete", { reason: "kiểm thử", confirm: "sai_ten" });
    u.check("xác nhận sai tên đăng nhập ⇒ 400 và KHÔNG xoá",
      r.status === 400 && (await u.pool.query("SELECT deleted_at FROM accounts WHERE id=$1", [acc.id])).rows[0].deleted_at === null,
      JSON.stringify(r.body && r.body.error));

    // ----- NOTIFY + xoá mềm
    const ch = await u.listenChannel();
    r = await cGm.post("/api/accounts/" + acc.id + "/delete", { reason: "T12m: người chơi yêu cầu xoá", confirm: acc.username });
    u.check("gm xoá mềm ⇒ 200", r.status === 200, JSON.stringify(r.body && r.body.account));
    let ev = null;
    try { ev = await ch.waitFor((e) => e.type === "account_delete", 4000); } catch (e) { ev = null; }
    u.check("NOTIFY account_delete mang account + characters[{id,server_id,name}] (để game nhả đúng tên)",
      !!ev && Number(ev.account) === acc.id && Array.isArray(ev.characters) && ev.characters.length === 2
      && ev.characters.some((c) => Number(c.server_id) === 1 && c.name === name1),
      JSON.stringify(ev && { account: ev.account, characters: ev.characters }));
    const rows = (await u.pool.query("SELECT deleted_at, deleted_by, delete_reason FROM accounts WHERE id=$1", [acc.id])).rows[0];
    u.check("DB: accounts.deleted_at/deleted_by/delete_reason đủ", !!rows.deleted_at && Number(rows.deleted_by) === gm.id
      && /yêu cầu xoá/.test(rows.delete_reason), JSON.stringify(rows));
    const names = (await u.pool.query("SELECT id, name, deleted_name FROM characters WHERE account_id=$1 ORDER BY server_id", [acc.id])).rows;
    u.check("DB: mọi nhân vật name = '' và tên cũ ở deleted_name (tên được giải phóng)",
      names.length === 2 && names.every((x) => x.name === "") && names[0].deleted_name === name1 && names[1].deleted_name === name2,
      JSON.stringify(names.map((x) => [x.name, x.deleted_name])));
    const audit = (await u.pool.query(
      "SELECT before, after, reason FROM admin_audit_log WHERE action='account_soft_delete' AND target_id=$1 ORDER BY id DESC LIMIT 1",
      [acc.id])).rows[0];
    u.check("admin_audit_log: account_soft_delete có before (nhân vật + tên) và after (lý do, tên đã giải phóng)",
      !!audit && (audit.before.characters || []).length === 2 && /yêu cầu xoá/.test(audit.after.delete_reason),
      JSON.stringify(audit && { before: audit.before.characters, after: audit.after }));

    r = await cGm.post("/api/accounts/" + acc.id + "/delete", { reason: "xoá lần hai", confirm: acc.username });
    u.check("xoá mềm lần hai ⇒ 400 (đã xoá rồi)", r.status === 400, JSON.stringify(r.body && r.body.error));

    // tên đã được giải phóng: một nhân vật KHÁC cùng server dùng lại được (unique index đã nhả)
    const other = await u.makeAccount("t12m_other");
    const taken = await u.makeCharacter(other.id, 1, { name: "T12mOther" + tag });
    // Đặt ĐÚNG tên cũ (makeCharacter tự thêm hậu tố riêng nên ghi lại bằng UPDATE): chỉ được phép vì
    // tên đã được giải phóng (characters.name của chủ cũ đang là '').
    await u.pool.query("UPDATE characters SET name = $1 WHERE id = $2", [name1, taken.id]);
    u.check("tên đã giải phóng: nhân vật khác cùng server nhận lại được đúng tên đó",
      Number(taken.id) > 0, "character " + taken.id + " dùng tên " + name1);

    // ----- khôi phục: tên đã bị người khác lấy ⇒ phải đặt tên mới
    const ch2b = await u.listenChannel();
    r = await cGm.post("/api/accounts/" + acc.id + "/restore", { reason: "T12m: khôi phục" });
    u.check("gm khôi phục ⇒ 200", r.status === 200, JSON.stringify(r.body && r.body.account));
    let ev2 = null;
    try { ev2 = await ch2b.waitFor((e) => e.type === "account_restore", 4000); } catch (e) { ev2 = null; }
    u.check("NOTIFY account_restore chỉ mang nhân vật LẤY LẠI ĐƯỢC TÊN (danh bạ tên giữ lại đúng tên đó)",
      !!ev2 && Number(ev2.account) === acc.id && Array.isArray(ev2.characters) && ev2.characters.length === 1
      && Number(ev2.characters[0].server_id) === 2 && ev2.characters[0].name === name2,
      JSON.stringify(ev2 && ev2.characters));
    const afterRestore = (await u.pool.query("SELECT server_id, name, deleted_name FROM characters WHERE account_id=$1 ORDER BY server_id", [acc.id])).rows;
    u.check("khôi phục: server 2 lấy lại tên; server 1 (người khác đã dùng tên) name = '' để đặt tên mới",
      afterRestore[0].name === "" && afterRestore[0].deleted_name === null
      && afterRestore[1].name === name2, JSON.stringify(afterRestore));
    const restoreAudit = (await u.pool.query(
      "SELECT before, after FROM admin_audit_log WHERE action='account_restore' AND target_id=$1 ORDER BY id DESC LIMIT 1",
      [acc.id])).rows[0];
    u.check("admin_audit_log: account_restore ghi tên đã trả và tên bị người khác lấy",
      !!restoreAudit && (restoreAudit.after.names_taken_by_others || []).includes(name1)
      && (restoreAudit.after.names_restored || []).includes(name2),
      JSON.stringify(restoreAudit && restoreAudit.after));
    await u.pool.query("DELETE FROM characters WHERE id = $1", [taken.id]);
    u.created.characters.push(taken.id);

    // ----- quá hạn 30 ngày
    await cGm.post("/api/accounts/" + acc.id + "/delete", { reason: "T12m: xoá lần nữa để kiểm hạn", confirm: acc.username });
    await u.pool.query("UPDATE accounts SET deleted_at = now() - interval '31 days' WHERE id = $1", [acc.id]);
    const list = await cGm.get("/api/accounts?q=" + encodeURIComponent(acc.username));
    const row = (list.body.accounts || []).find((a) => Number(a.id) === acc.id) || {};
    u.check("quá 30 ngày: danh sách báo restorable = false + vẫn có deleted/delete_reason",
      row.deleted === true && row.restorable === false && !!row.delete_reason, JSON.stringify({ deleted: row.deleted, restorable: row.restorable }));
    r = await cGm.post("/api/accounts/" + acc.id + "/restore", { reason: "T12m: khôi phục quá hạn" });
    u.check("quá 30 ngày: khôi phục ⇒ 400", r.status === 400 && /30 ngày/.test(String(r.body.error)), JSON.stringify(r.body && r.body.error));
    r = await cOwner.post("/api/accounts/" + acc.id + "/purge", { reason: "T12m: xoá vĩnh viễn", confirm: acc.username });
    u.check("owner xoá vĩnh viễn ⇒ 200 (kể cả khi đã quá hạn khôi phục)", r.status === 200, JSON.stringify(r.body && r.body.account));
    const left = await u.pool.query("SELECT 1 FROM accounts WHERE id = $1", [acc.id]);
    const leftC = await u.pool.query("SELECT 1 FROM characters WHERE account_id = $1", [acc.id]);
    const leftMail = await u.pool.query("SELECT 1 FROM mail WHERE character_id = ANY($1::bigint[])", [[ch1.id, ch2.id]]);
    const leftLedger = await u.pool.query("SELECT 1 FROM ledger WHERE character_id = ANY($1::bigint[])", [[ch1.id, ch2.id]]);
    u.check("xoá vĩnh viễn: accounts / characters / mail / ledger của tài khoản = 0 dòng",
      left.rowCount === 0 && leftC.rowCount === 0 && leftMail.rowCount === 0 && leftLedger.rowCount === 0,
      [left.rowCount, leftC.rowCount, leftMail.rowCount, leftLedger.rowCount].join("/"));
    r = await cGm.get("/api/accounts/" + acc.id);
    u.check("sau khi xoá vĩnh viễn: chi tiết trả 404", r.status === 404, "status=" + r.status);
    const hardAudit = (await u.pool.query(
      "SELECT before FROM admin_audit_log WHERE action='account_hard_delete' AND target_id=$1 ORDER BY id DESC LIMIT 1",
      [acc.id])).rows[0];
    u.check("admin_audit_log: account_hard_delete giữ ảnh chụp TRƯỚC khi xoá (tên cũ của nhân vật)",
      !!hardAudit && (hardAudit.before.characters || []).length === 2
      && (hardAudit.before.characters || []).some((c) => c.deleted_name === name2),
      JSON.stringify(hardAudit && hardAudit.before.characters));
    u.check("xoá vĩnh viễn KHÔNG xoá tài khoản quản trị đang dùng",
      (await u.pool.query("SELECT count(*)::int AS c FROM admin_users WHERE id = ANY($1::bigint[])", [[gm.id, owner.id, viewer.id]])).rows[0].c === 3);

    // ----- không xoá được tài khoản game trùng tên một tài khoản quản trị
    const clash = await u.makeAdmin("t12m_clash", "gm");
    const clashAcc = await u.makeAccount("t12m_clashacc");
    await u.pool.query("UPDATE accounts SET username = $1 WHERE id = $2", [normUsername(clash.username), clashAcc.id]);
    r = await cOwner.post("/api/accounts/" + clashAcc.id + "/delete", { reason: "T12m: trùng tên quản trị", confirm: clash.username });
    u.check("tài khoản game trùng tên tài khoản quản trị ⇒ 400 (không xoá được)", r.status === 400 && /quản trị/.test(String(r.body.error)),
      JSON.stringify(r.body && r.body.error));
    await u.pool.query("DELETE FROM accounts WHERE id = $1", [clashAcc.id]);
    u.created.accounts = u.created.accounts.filter((id) => id !== clashAcc.id);
    await u.pool.query("DELETE FROM admin_users WHERE id = $1", [clash.id]);
    u.created.admins = u.created.admins.filter((id) => id !== clash.id);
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
