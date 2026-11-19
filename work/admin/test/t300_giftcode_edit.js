// T300: Giftcode — Sửa + Xoá mã (API), kể cả mã tự nhập có dấu cách / chữ có dấu (trước đây route
// chỉ nhận [A-Za-z0-9_-] ⇒ Khoá/Ai đã dùng hỏng với các mã đó).
//   PGDATABASE=ninja_test node work/admin/test/run.js t300_giftcode_edit
const u = require("./_util");

const CODE = "QUÀ TẾT T300";
const enc = encodeURIComponent(CODE);

async function row(code) {
  const { rows } = await u.pool.query("SELECT * FROM gift_codes WHERE code = $1", [code]);
  return rows[0] || null;
}

module.exports = {
  name: "t300_giftcode_edit",
  async run() {
    await u.pool.query("DELETE FROM gift_codes WHERE code = $1", [CODE]);
    const gm = await u.makeAdmin("t300gm", "gm");
    const c = new u.Client();
    await c.login(gm.username, gm.password);
    const viewer = await u.makeAdmin("t300vw", "viewer");
    const cv = new u.Client();
    await cv.login(viewer.username, viewer.password);

    let r = await c.post("/api/giftcodes", {
      codes: CODE, max_uses: 10, per_account: 1, reason: "tạo mã thử T300",
      rewards: [{ type: 3, item_id: 0, amount: 5 }],
    });
    u.check("tạo mã tự nhập có dấu cách", r.status === 200 && r.body.codes[0] === CODE, JSON.stringify(r.body));

    // Ghi 1 lượt dùng như game làm, để kiểm xoá kéo theo lịch sử.
    const acc = await u.makeAccount("t300");
    const ch = await u.makeCharacter(acc.id, 1, { name: "T300 Dùng Mã" });
    await u.pool.query("INSERT INTO gift_code_uses (code, character_id, uses) VALUES ($1, $2, 1)", [CODE, ch.id]);

    r = await c.get("/api/giftcodes/" + enc + "/uses");
    u.check("Ai đã dùng với mã có dấu cách", r.status === 200 && r.body.rows.length === 1, JSON.stringify(r.body));
    r = await c.post("/api/giftcodes/" + enc + "/disable", { reason: "khoá thử" });
    u.check("Khoá mã có dấu cách", r.status === 200 && (await row(CODE)).enabled === false, JSON.stringify(r.body));

    // ---------- Sửa ----------
    const upd = {
      max_uses: 50, per_account: 2, server_id: 0, note: "sửa T300",
      expires_at: new Date(Date.now() + 86400e3).toISOString(),
      rewards: [{ type: 3, item_id: 0, amount: 9 }, { type: 4, item_id: 0, amount: 7 }],
    };
    r = await c.post("/api/giftcodes/" + enc + "/update", upd);
    u.check("sửa thiếu lý do -> 400", r.status === 400, "status=" + r.status);
    r = await cv.post("/api/giftcodes/" + enc + "/update", Object.assign({ reason: "viewer thử" }, upd));
    u.check("viewer không sửa được -> 403", r.status === 403, "status=" + r.status);
    r = await c.post("/api/giftcodes/" + enc + "/update", Object.assign({}, upd, { reason: "sai", max_uses: 1, per_account: 2 }));
    u.check("mỗi TK > tổng lượt -> 400", r.status === 400, "status=" + r.status);
    r = await c.post("/api/giftcodes/" + encodeURIComponent("KHONG CO T300") + "/update", Object.assign({ reason: "không có" }, upd));
    u.check("sửa mã không tồn tại -> 404", r.status === 404, "status=" + r.status);
    r = await c.post("/api/giftcodes/" + enc + "/update", Object.assign({ reason: "đổi quà" }, upd));
    const g = await row(CODE);
    u.check("sửa lưu đúng DB", r.status === 200 && g && g.max_uses === 50 && g.per_account === 2 && g.note === "sửa T300" &&
      g.rewards.length === 2 && g.expires_at && g.enabled === false, JSON.stringify(r.body) + " " + JSON.stringify(g));
    const au = await u.pool.query("SELECT action FROM admin_audit WHERE id = $1", [r.body.audit && r.body.audit.id]).catch(() => ({ rows: [] }));
    u.check("sửa có nhật ký GM", r.body.audit && r.body.audit.id > 0, JSON.stringify(au.rows));
    r = await c.get("/api/giftcodes?q=" + encodeURIComponent("TẾT T300"));
    u.check("danh sách thấy phần thưởng mới", r.status === 200 && r.body.rows[0] && r.body.rows[0].rewards.length === 2, JSON.stringify(r.body.rows[0]));

    // ---------- Xoá ----------
    r = await cv.post("/api/giftcodes/" + enc + "/delete", { reason: "viewer xoá" });
    u.check("viewer không xoá được -> 403", r.status === 403, "status=" + r.status);
    r = await c.post("/api/giftcodes/" + enc + "/delete", {});
    u.check("xoá thiếu lý do -> 400", r.status === 400 && !!(await row(CODE)), "status=" + r.status);
    r = await c.post("/api/giftcodes/" + enc + "/delete", { reason: "tạo nhầm" });
    const left = await u.pool.query("SELECT count(*)::int AS n FROM gift_code_uses WHERE code = $1", [CODE]);
    u.check("xoá mã + lịch sử dùng", r.status === 200 && r.body.uses === 1 && !(await row(CODE)) && left.rows[0].n === 0, JSON.stringify(r.body));
    r = await c.post("/api/giftcodes/" + enc + "/delete", { reason: "xoá lần 2" });
    u.check("xoá lại -> 404", r.status === 404, "status=" + r.status);
  },
};
