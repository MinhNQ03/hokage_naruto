// T352: Thông báo — Sửa (trước chỉ Tạo/Tắt/Xoá; gõ sai phải xoá tạo lại).
//   PGDATABASE=ninja_test node work/admin/test/run.js t352_announce_edit
const u = require("./_util");

async function row(id) {
  const { rows } = await u.pool.query("SELECT * FROM announcements WHERE id = $1", [id]);
  return rows[0] || null;
}

module.exports = {
  name: "t352_announce_edit",
  async run() {
    const gm = await u.makeAdmin("t352gm", "gm");
    const c = new u.Client();
    await c.login(gm.username, gm.password);
    const viewer = await u.makeAdmin("t352vw", "viewer");
    const cv = new u.Client();
    await cv.login(viewer.username, viewer.password);

    let r = await c.post("/api/announcements", { kind: "marquee", text: "Bảo trì lúc 22h (gõ sai)", interval_sec: 30, reason: "tạo thử T352" });
    u.check("tạo thông báo", r.status === 200 && r.body.announcement.id > 0, JSON.stringify(r.body));
    const id = Number(r.body.announcement.id);
    await c.post("/api/announcements/" + id + "/disable", { reason: "tắt thử" });

    const upd = { kind: "notice", title: "Bảo trì", text: "Bảo trì lúc 23:00 hôm nay", interval_sec: 60, server_id: 0,
      ends_at: new Date(Date.now() + 86400e3).toISOString() };
    r = await c.post("/api/announcements/" + id + "/update", upd);
    u.check("sửa thiếu lý do -> 400", r.status === 400, "status=" + r.status);
    r = await cv.post("/api/announcements/" + id + "/update", Object.assign({ reason: "viewer thử" }, upd));
    u.check("viewer không sửa được -> 403", r.status === 403, "status=" + r.status);
    r = await c.post("/api/announcements/" + id + "/update", Object.assign({}, upd, { reason: "thiếu tiêu đề", title: "" }));
    u.check("bảng thông báo thiếu tiêu đề -> 400", r.status === 400, "status=" + r.status);
    r = await c.post("/api/announcements/99999999/update", Object.assign({ reason: "không có" }, upd));
    u.check("sửa thông báo không tồn tại -> 404", r.status === 404, "status=" + r.status);

    r = await c.post("/api/announcements/" + id + "/update", Object.assign({ reason: "sửa giờ bảo trì" }, upd));
    const a = await row(id);
    u.check("sửa lưu đúng DB (giữ id + trạng thái tắt)", r.status === 200 && a && a.kind === "notice" && a.title === "Bảo trì" &&
      a.text === "Bảo trì lúc 23:00 hôm nay" && Number(a.interval_sec) === 60 && a.ends_at && a.enabled === false,
      JSON.stringify(r.body) + " " + JSON.stringify(a));
    const au = await u.pool.query("SELECT action, before, after FROM admin_audit_log WHERE id = $1", [r.body.audit && r.body.audit.id]);
    u.check("sửa có nhật ký GM (trước/sau)", au.rows[0] && au.rows[0].action === "announcement_update" &&
      au.rows[0].before.text === "Bảo trì lúc 22h (gõ sai)" && au.rows[0].after.text === upd.text, JSON.stringify(au.rows));

    r = await c.get("/api/announcements?server_id=0&limit=200");
    const listed = r.body.rows.find((x) => x.id === id);
    u.check("danh sách trả nội dung mới", listed && listed.text === upd.text, JSON.stringify(listed));

    await c.post("/api/announcements/" + id + "/delete", { reason: "dọn T352" });
  },
};
