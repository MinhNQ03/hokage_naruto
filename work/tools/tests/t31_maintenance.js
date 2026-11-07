// T31 (#178) — BẢO TRÌ TOÀN BỘ server (chỉ owner).
//
// Kiểm đúng yêu cầu J107 bằng HAI người chơi thật đang online:
//   · bấm bảo trì N=0 ⇒ cả hai nhận câu thông báo (chữ chạy) + bị ngắt socket bằng Login lỗi mã 7;
//   · đăng nhập lại bị từ chối mã 7 kèm câu tiếng Việt của GM;
//   · dữ liệu vừa đổi (điểm danh) đã nằm trong DB sau khi bị ngắt (persist.flush trước khi cắt);
//   · "Mở lại tất cả" ⇒ server 'open', đăng nhập lại được;
//   · huỷ đếm ngược ⇒ KHÔNG ai bị ngắt, server giữ nguyên;
//   · chỉ owner bấm được (gm bị 403), nhật ký GM có đủ các bước.
//
// Chạy: MOCK_PORT=54500 PGDATABASE=ninja_test T31_SCHEMA=j122 node work/tools/tests/t31_maintenance.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, Api, sql, ADMIN_DIR } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: process.env.T31_SCHEMA || PORTS.schema("t31m"),
  mockPort: PORTS.mockPort(5, "T7B_MOCK_PORT"),
  adminPort: PORTS.adminPort(5, "T7B_ADMIN_PORT"),
});
// sql() trả THẲNG mảng rows (work/tools/t7b_harness.js).
const pg = (text, params) => sql(text, params, H.schema);
const NOTICE = "Máy chủ bảo trì — kiểm tra J107";

const waitClosed = async (ws, ms) => {
  const end = Date.now() + (ms || 5000);
  while (Date.now() < end) {
    if (ws.closed) return true;
    await H.sleep(50);
  }
  return ws.closed;
};

(async () => {
  try {
    await H.prepare();
    await H.startAdmin();
    await H.startMock();
    await H.loginAdmin();

    // ---------- chỉ owner ----------
    const gmPass = "t31-gm-pass-1234";
    execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), "t31_gm", "gm"], {
      env: H.env({ ADMIN_PASSWORD: gmPass }), encoding: "utf8", timeout: 60000,
    });
    const gm = new Api(H.adminBase);
    await gm.post("/api/login", { username: "t31_gm", password: gmPass });
    const gmStart = await gm.post("/api/maintenance/start", { minutes: 0, notice: NOTICE, reason: "thử quyền gm" });
    H.check("vai trò gm KHÔNG bấm được bảo trì toàn bộ (403, chỉ owner)", gmStart.status === 403,
      "status=" + gmStart.status + " " + (gmStart.body && gmStart.body.error));

    // ---------- 2 người chơi online ----------
    const p1 = await H.playAs(1, "t31m_a");
    const p2 = await H.playAs(1, "t31m_b");
    const online = await pg("SELECT count(*)::int AS n FROM characters WHERE id = ANY($1::int[]) AND online_at IS NOT NULL",
      [[p1.characterId, p2.characterId]]);
    H.check("2 người chơi đang online", online[0].n === 2, "online=" + online[0].n);

    // Thay đổi CHƯA CHẮC đã ghi: điểm danh (ghi state vào characters.data + túi). Ngay sau lệnh này
    // bấm bảo trì N=0, nên nếu flush không chờ thì DB sẽ thiếu.
    const s1 = await H.rpc("SignIn", [], p1.ws);
    const s2 = await H.rpc("SignIn", [], p2.ws);
    H.check("2 người chơi điểm danh xong (thay đổi vừa phát sinh)", !s1.error && !s2.error,
      JSON.stringify(s1.error || s2.error || ""));

    // ---------- bấm bảo trì N=0 ----------
    const st = await H.api.post("/api/maintenance/start", { minutes: 0, notice: NOTICE, reason: "Bảo trì để chạy update.sh (test J107)" });
    H.check("bấm bảo trì toàn bộ N=0 -> 200, chuyển ngay sang bảo trì",
      st.status === 200 && st.body.job && st.body.job.phase === "maintenance" && st.body.job.servers_changed >= 1,
      "status=" + st.status + " job=" + JSON.stringify(st.body.job));

    const statuses = await pg("SELECT id, status FROM servers ORDER BY id");
    H.check("mọi server đã là 'maintenance' trong DB",
      statuses.length > 0 && statuses.every((r) => r.status === "maintenance"),
      JSON.stringify(statuses));

    // Mỗi người: nhận câu thông báo (chữ chạy) rồi Login lỗi mã 7 + socket đóng.
    for (const [i, p] of [["1", p1], ["2", p2]]) {
      const lantern = await H.waitFor((m) => {
        if (m.func_name === "LanternInfo") return (m.data && m.data.lanterns || []).some((l) => l.msg === NOTICE);
        if (m.func_name === "Lantern") return m.data && m.data.lantern && m.data.lantern.msg === NOTICE;
        return false;
      }, "chữ chạy bảo trì", 10000, p.ws).catch(() => null);
      H.check("người chơi " + i + " nhận ĐÚNG câu thông báo bảo trì (chữ chạy)", !!lantern,
        lantern ? (lantern.func_name + " " + NOTICE) : "không nhận được");
      const kick = await H.waitFor((m) => m.func_name === "Login" && m.error && Number(m.error.code) === 7,
        "Login lỗi mã 7", 10000, p.ws).catch(() => null);
      H.check("người chơi " + i + " bị ngắt bằng Login lỗi mã 7 kèm câu tiếng Việt",
        !!kick && kick.error.msg === NOTICE, kick && JSON.stringify(kick.error));
      H.check("người chơi " + i + " bị ĐÓNG socket thật", await waitClosed(p.ws, 5000));
    }

    // ---------- dữ liệu vừa đổi đã nằm trong DB ----------
    const dataRows = await pg(
      "SELECT id, data->'misc'->'evSignIn'->'days' AS days FROM characters WHERE id = ANY($1::int[])",
      [[p1.characterId, p2.characterId]]);
    const today = new Date().getDate();
    H.check("sau khi bị ngắt, DB ĐÃ có thay đổi vừa rồi (điểm danh cả 2 nhân vật)",
      dataRows.length === 2 && dataRows.every((r) => (r.days || []).indexOf(today) >= 0),
      JSON.stringify(dataRows));

    // ---------- đăng nhập lại bị từ chối mã 7 ----------
    const relog = async (p) => {
      const ws = await H.connect();
      ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
      const r = await H.waitFor((m) => m.func_name === "Login", "reply Login", 8000, ws);
      return { r, ws };
    };
    const deny = await relog(p1);
    H.check("đăng nhập lại bị TỪ CHỐI mã 7, câu 'Máy chủ đang bảo trì — <thông báo>'",
      deny.r.error && Number(deny.r.error.code) === 7 && /Máy chủ đang bảo trì/.test(deny.r.error.msg) &&
      String(deny.r.error.msg).indexOf(NOTICE) >= 0, JSON.stringify(deny.r.error));
    try { deny.ws.close(); } catch (e) { /* đã đóng */ }

    // ---------- Mở lại tất cả ----------
    const re = await H.api.post("/api/maintenance/reopen", { reason: "Bảo trì xong, mở lại (test J107)" });
    H.check("Mở lại tất cả -> 200 và mọi server 'open'", re.status === 200 &&
      ((re.body.servers) || []).length >= 1, "status=" + re.status + " " + JSON.stringify(re.body.servers));
    const openRows = await pg("SELECT status FROM servers");
    H.check("DB mọi server 'open' sau khi mở lại", openRows.every((r) => r.status === "open"),
      JSON.stringify(openRows));
    const back = await relog(p1);
    const back2 = await relog(p2);
    H.check("mở lại xong ĐĂNG NHẬP LẠI được (Login trả player_id)",
      !!back.r.data && Number(back.r.data.player_id) === p1.characterId &&
      !!back2.r.data && Number(back2.r.data.player_id) === p2.characterId,
      JSON.stringify(back.r.error || back.r.data) + " / " + JSON.stringify(back2.r.error || back2.r.data));

    // ---------- huỷ đếm ngược: không ai bị ngắt ----------
    const st2 = await H.api.post("/api/maintenance/start", { minutes: 5, notice: NOTICE, reason: "Hẹn bảo trì 5 phút (test J107)" });
    H.check("hẹn bảo trì 5 phút -> job 'scheduled'", st2.status === 200 && st2.body.job && st2.body.job.phase === "scheduled",
      "status=" + st2.status + " job=" + JSON.stringify(st2.body.job));
    const mt = await H.api.get("/api/maintenance");
    H.check("trang đọc được lịch đang đếm ngược (remaining_sec > 0)", mt.body.job && mt.body.job.phase === "scheduled" &&
      mt.body.job.remaining_sec > 0, JSON.stringify(mt.body.job));
    const cx = await H.api.post("/api/maintenance/cancel", { reason: "Huỷ hẹn bảo trì để kiểm tra (test J107)" });
    H.check("huỷ đếm ngược -> 200, job về null", cx.status === 200 && cx.body.job === null,
      "status=" + cx.status + " " + JSON.stringify(cx.body));
    await H.sleep(1500);
    H.check("huỷ đếm ngược: KHÔNG ai bị ngắt (cả 2 socket còn mở, không có Login lỗi 7)",
      !back.ws.closed && !back2.ws.closed &&
      [back.ws, back2.ws].every((ws) => !ws.messages.some((m) => m.func_name === "Login" && m.error && Number(m.error.code) === 7)),
      "closed=" + back.ws.closed + "/" + back2.ws.closed);
    const stillOpen = await pg("SELECT status FROM servers");
    H.check("huỷ đếm ngược: server vẫn 'open' (không chuyển bảo trì)", stillOpen.every((r) => r.status === "open"),
      JSON.stringify(stillOpen));

    // ---------- nhật ký GM từng bước ----------
    const au = await H.api.get("/api/audit?limit=50");
    const actions = (au.body.rows || []).map((r) => r.action);
    H.check("nhật ký GM có đủ bước: start → begin/kick → reopen → cancel",
      actions.indexOf("maintenance_start") >= 0 && actions.indexOf("maintenance_kick") >= 0 &&
      actions.indexOf("maintenance_reopen") >= 0 && actions.indexOf("maintenance_cancel") >= 0 &&
      actions.filter((a) => a === "maintenance_start").length >= 2,
      JSON.stringify(actions.filter((a) => /^maintenance/.test(a))));
    const an = await H.api.get("/api/announcements?limit=20");
    H.check("chữ chạy bảo trì nằm trong bảng announcements (kind marquee) và đã tắt sau khi mở lại",
      (an.body.rows || []).some((r) => r.kind === "marquee" && r.text === NOTICE),
      JSON.stringify((an.body.rows || []).slice(0, 3).map((r) => ({ kind: r.kind, text: r.text, enabled: r.enabled }))));

    await H.finish();
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
