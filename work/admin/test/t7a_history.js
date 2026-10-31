// T7a — trang Lịch sử: ledger (lọc theo nhân vật, lệnh, loại, nguồn, thời gian), admin_audit_log và
// error_log; kiểm cả phân trang và tham số lọc xấu.
// Chạy riêng: ADMIN_PORT=8893 PGDATABASE=ninja_test node test/t7a_history.js
const u = require("./_util");

const iso = (ms) => new Date(ms).toISOString();

module.exports = {
  name: "t7a_history",
  async run() {
    const owner = await u.makeAdmin("t7a_hisadm", "owner");
    const c = new u.Client();
    await c.login(owner.username, owner.password);

    const acc = await u.makeAccount("t7a_his");
    const ch = await u.makeCharacter(acc.id, 1, { name: "Nhẫn Giả Sử", gold: 400, stone: 80, sp: 40, level: 6, vip: 1 });

    // Dữ liệu lịch sử: 2 dòng ledger của người chơi + 1 lần admin cộng vàng (qua API) + 2 dòng lỗi.
    await u.pool.query(
      `INSERT INTO ledger (character_id, cmd, kind, delta, before, after, source, params) VALUES
        ($1, 'BuyBox', 'gold', 100, 400, 500, 'player', '{"box_id":1}'),
        ($1, 'BuyBox', 'stone', -10, 80, 70, 'player', '{"box_id":1}')`,
      [ch.id]
    );
    let r = await c.post("/api/characters/" + ch.id + "/adjust", { gold: 250, reason: "Thưởng sự kiện" });
    u.check("tạo dữ liệu: cộng vàng qua API -> 200", r.status === 200 && r.body.changes.length === 1, "status=" + r.status);
    const errA = await u.addErrorLog(ch.id, "BuyBox", "Lỗi máy chủ test: BuyBox");
    const errB = await u.addErrorLog(ch.id, "AfterFight", "Không tìm thấy trận đấu");

    // ---------- ledger ----------
    r = await c.get("/api/ledger?character_id=" + ch.id);
    u.check("ledger lọc theo nhân vật: đúng 3 dòng", r.status === 200 && r.body.total === 3 && r.body.rows.length === 3, "total=" + r.body.total);
    u.check("ledger sắp xếp mới nhất trước", r.body.rows[0].kind === "gold" && r.body.rows[0].source === "admin", JSON.stringify(r.body.rows.map((x) => x.kind + "/" + x.source)));
    u.check("ledger trả tên nhân vật + tài khoản + server", r.body.rows[0].character_name === ch.name && r.body.rows[0].username === acc.username && !!r.body.rows[0].server_name, JSON.stringify([r.body.rows[0].character_name, r.body.rows[0].username, r.body.rows[0].server_name]));

    r = await c.get("/api/ledger?character_id=" + ch.id + "&kind=gold");
    u.check("lọc kind=gold chỉ còn dòng vàng", r.status === 200 && r.body.total === 2 && r.body.rows.every((x) => x.kind === "gold"), "total=" + r.body.total);
    r = await c.get("/api/ledger?character_id=" + ch.id + "&source=admin");
    u.check("lọc source=admin chỉ còn dòng admin", r.body.total === 1 && r.body.rows[0].source === "admin" && r.body.rows[0].admin_username === owner.username, "total=" + r.body.total);
    r = await c.get("/api/ledger?character_id=" + ch.id + "&cmd=BuyBox");
    u.check("lọc cmd=BuyBox", r.body.total === 2 && r.body.rows.every((x) => x.cmd === "BuyBox"), "total=" + r.body.total);
    r = await c.get("/api/ledger?character_id=" + ch.id + "&cmd=admin_adjust");
    u.check("lọc cmd=admin_adjust thấy dòng của GM", r.body.total === 1 && r.body.rows[0].delta === 250 && r.body.rows[0].before === 400 && r.body.rows[0].after === 650, JSON.stringify(r.body.rows[0] && [r.body.rows[0].delta, r.body.rows[0].before, r.body.rows[0].after]));
    u.check("ledger trả lý do từ params", r.body.rows[0].params.reason === "Thưởng sự kiện", JSON.stringify(r.body.rows[0].params));

    r = await c.get("/api/ledger?character_id=" + ch.id + "&from=" + encodeURIComponent(iso(Date.now() + 60 * 60 * 1000)));
    u.check("lọc from ở tương lai -> 0 dòng", r.status === 200 && r.body.total === 0, "total=" + r.body.total);
    r = await c.get("/api/ledger?character_id=" + ch.id + "&to=" + encodeURIComponent(iso(Date.now() + 60 * 60 * 1000)));
    u.check("lọc to ở tương lai -> đủ 3 dòng", r.body.total === 3, "total=" + r.body.total);
    r = await c.get("/api/ledger?character_id=" + ch.id + "&from=khong-phai-thoi-gian");
    u.check("thời gian lọc sai -> 400", r.status === 400, "status=" + r.status);

    r = await c.get("/api/ledger?character_id=" + ch.id + "&limit=1&offset=1");
    u.check("phân trang: total giữ 3, trang trả 1 dòng", r.body.total === 3 && r.body.rows.length === 1 && r.body.limit === 1 && r.body.offset === 1, JSON.stringify([r.body.total, r.body.rows.length]));
    r = await c.get("/api/ledger?character_id=" + ch.id + "&limit=99999");
    u.check("limit bị chặn ở 200", r.body.limit === 200, "limit=" + r.body.limit);

    // ---------- nhật ký GM ----------
    r = await c.get("/api/audit?target_id=" + ch.id);
    u.check("audit lọc theo đối tượng -> có dòng character_adjust", r.status === 200 && r.body.rows.length >= 1 && r.body.rows[0].action === "character_adjust", "total=" + r.body.total);
    u.check("audit trả tên + vai trò quản trị", r.body.rows[0].admin_username === owner.username && r.body.rows[0].admin_role === "owner", JSON.stringify([r.body.rows[0].admin_username, r.body.rows[0].admin_role]));
    u.check("audit trả trước/sau + lý do", r.body.rows[0].before.gold === 400 && r.body.rows[0].after.gold === 650 && r.body.rows[0].reason === "Thưởng sự kiện", JSON.stringify([r.body.rows[0].before, r.body.rows[0].after]));
    r = await c.get("/api/audit?action=character_adjust&admin=" + encodeURIComponent(owner.username));
    u.check("audit lọc theo hành động + quản trị viên", r.body.total >= 1 && r.body.rows.every((x) => x.action === "character_adjust" && x.admin_username === owner.username), "total=" + r.body.total);
    r = await c.get("/api/audit?action=khong_co_hanh_dong_nay");
    u.check("audit lọc hành động không tồn tại -> 0 dòng", r.body.total === 0, "total=" + r.body.total);

    // ---------- lỗi hệ thống ----------
    r = await c.get("/api/errors?character_id=" + ch.id);
    u.check("errors lọc theo nhân vật -> 2 dòng", r.status === 200 && r.body.total === 2 && r.body.rows.length === 2, "total=" + r.body.total);
    u.check("errors trả lệnh, params, thông điệp, stack", !!r.body.rows[0].cmd && !!r.body.rows[0].params && /Lỗi|Không tìm/.test(r.body.rows[0].message) && /at handler/.test(r.body.rows[0].stack), JSON.stringify([r.body.rows[0].cmd, r.body.rows[0].message]));
    r = await c.get("/api/errors?cmd=BuyBox&q=BuyBox");
    u.check("errors lọc theo lệnh + nội dung", r.body.total >= 1 && r.body.rows.every((x) => x.cmd === "BuyBox"), "total=" + r.body.total);
    r = await c.get("/api/errors?q=" + encodeURIComponent("Không tìm thấy trận đấu"));
    u.check("errors lọc theo thông điệp", r.body.total === 1 && r.body.rows[0].id === errB, "total=" + r.body.total);
    r = await c.get("/api/errors?id=" + errA);
    u.check("errors không nhận filter lạ (vẫn 200)", r.status === 200, "status=" + r.status);

    // ---------- facets cho bộ lọc ----------
    r = await c.get("/api/facets");
    u.check("facets có kind/cmd/source/action thật", r.status === 200 &&
      r.body.kinds.indexOf("gold") >= 0 && r.body.cmds.indexOf("BuyBox") >= 0 &&
      r.body.sources.indexOf("admin") >= 0 && r.body.actions.indexOf("character_adjust") >= 0,
      JSON.stringify(r.body));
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
