// T7b — Đóng / mở server, chạy thật đầu-cuối: admin đổi `servers.status` -> người chơi KHÔNG vào được
// (Login bị từ chối đúng mã) -> thấy thông báo bảo trì/đóng (danh sách server + chữ chạy trong làng cho
// người đang online) -> mở lại thì vào được như thường.
//
// Mã lỗi Login trùng đúng mã trạng thái mà danh sách server của client dùng (ServerListView):
//   5 = đóng, 7 = bảo trì, 1 = bình thường.
//
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7b_server.js
// Cô lập: schema riêng (mặc định j9b_srv), mock 8908, console 8898. Script tự DROP schema khi xong.
const path = require("path");
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

// Cổng đọc từ env (regress.sh suy ra từ MOCK_PORT) để job song song không giẫm cổng nhau — bài học
// "tool/test không trỏ cứng cổng" trong work/tools/dsh/LESSONS.md; mặc định giữ 8908/8898.
const H = new Harness({ schema: process.env.T7B_SCHEMA || "j9b_srv",
  mockPort: Number(process.env.T7B_MOCK_PORT || 8908), adminPort: Number(process.env.T7B_ADMIN_PORT || 8898) });
const pg = (text, params) => sql(text, params, H.schema);

// Xin một phiên đăng nhập mới (không mở WS) để thử Login bị từ chối.
async function session(username, password) {
  const r = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([username, password]) })).json();
  return { accountId: Number(r[0]), key: r[1] };
}

async function tryLogin(sess, serverId) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [sess.accountId, sess.key, serverId] }));
  const reply = await H.waitFor((p) => p.func_name === "Login", "reply Login", 8000, ws);
  ws.close();
  return reply;
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    // ---------- 1. server đang mở: vào được ----------
    const player = await H.playAs(1, "t7b_srv");
    const sess = await session(player.username, player.password);
    H.check("server mở: người chơi vào game được", !!player.characterId, "nhân vật " + player.characterId);
    const list0 = await (await fetch(H.mock + "/auth?api=get_server_list", { method: "POST", body: "[]" })).json();
    H.check("danh sách server: server 1 ở trạng thái bình thường (status 1)",
      list0.servers.find((s) => s.id === 1).status === 1, JSON.stringify(list0.servers.map((s) => s.id + ":" + s.status)));

    // ---------- 2. admin cho server 1 bảo trì ----------
    const mnt = await H.api.post("/api/servers/1/status", {
      status: "maintenance", notice: "Bảo trì tới 23:00 để nâng cấp máy chủ", reason: "Nâng cấp DB theo kế hoạch",
    });
    H.check("admin đặt server 1 sang bảo trì -> 200, mã trạng thái client = 7",
      mnt.status === 200 && mnt.body.server.client_code === 7 && mnt.body.server.notice.indexOf("23:00") >= 0,
      JSON.stringify(mnt.body.server || mnt.body.error));

    // người chơi đang online nhận chữ chạy thông báo bảo trì ngay
    const lantern = await H.waitFor((p) => p.func_name === "Lantern" && p.data && p.data.lantern &&
      /bảo trì/i.test(p.data.lantern.msg), "push Lantern bảo trì", 8000, player.ws);
    H.check("người chơi đang chơi nhận thông báo bảo trì (chữ chạy) kèm lý do",
      /23:00/.test(lantern.data.lantern.msg), lantern.data.lantern.msg);

    // ---------- 3. Login bị từ chối đúng mã ----------
    const denied = await tryLogin(sess, 1);
    H.check("đóng/bảo trì: Login bị từ chối với mã 7 (bảo trì)", !!denied.error && denied.error.code === 7,
      JSON.stringify(denied.error || denied.data));
    H.check("thông báo lỗi Login có lý do GM ghi", !!denied.error && /Bảo trì tới 23:00/.test(denied.error.msg),
      denied.error && denied.error.msg);

    const list1 = await (await fetch(H.mock + "/auth?api=get_server_list", { method: "POST", body: "[]" })).json();
    H.check("danh sách server trả status 7 (client hiện \"Server đang bảo trì\" và chặn bấm vào)",
      list1.servers.find((s) => s.id === 1).status === 7, JSON.stringify(list1.servers.map((s) => s.id + ":" + s.status)));
    H.check("server khác vẫn mở (không đóng nhầm cả cụm)", list1.servers.find((s) => s.id === 2).status === 1);

    // ---------- 4. đóng hẳn -> mã 5 ----------
    const closed = await H.api.post("/api/servers/1/status", {
      status: "closed", notice: "Server đã đóng để bảo dưỡng dài hạn", reason: "Đóng server theo yêu cầu vận hành",
    });
    H.check("admin đóng server -> 200, mã trạng thái client = 5", closed.status === 200 && closed.body.server.client_code === 5,
      JSON.stringify(closed.body.server || closed.body.error));
    const denied2 = await tryLogin(sess, 1);
    H.check("server đóng: Login bị từ chối với mã 5", !!denied2.error && denied2.error.code === 5,
      JSON.stringify(denied2.error || denied2.data));
    H.check("server đóng: thông báo nói rõ đã đóng", !!denied2.error && /đã đóng/.test(denied2.error.msg), denied2.error && denied2.error.msg);
    const list2 = await (await fetch(H.mock + "/auth?api=get_server_list", { method: "POST", body: "[]" })).json();
    H.check("danh sách server trả status 5 (client hiện \"Server này đã đóng\")",
      list2.servers.find((s) => s.id === 1).status === 5);

    // ---------- 5. mở lại -> vào được ----------
    const reopen = await H.api.post("/api/servers/1/status", { status: "open", reason: "Bảo trì xong, mở lại server" });
    H.check("admin mở lại server -> 200, mã trạng thái 1",
      reopen.status === 200 && reopen.body.server.client_code === 1 && !reopen.body.server.notice,
      JSON.stringify(reopen.body.server || reopen.body.error));
    const ok = await tryLogin(sess, 1);
    H.check("mở lại: Login thành công như trước", !!(ok.data && ok.data.player_id), JSON.stringify(ok.error || ok.data));
    const list3 = await (await fetch(H.mock + "/auth?api=get_server_list", { method: "POST", body: "[]" })).json();
    H.check("danh sách server trả lại status 1", list3.servers.find((s) => s.id === 1).status === 1);

    // ---------- 6. dữ liệu vào được kiểm: ràng buộc tham số ----------
    const noReason = await H.api.post("/api/servers/2/status", { status: "closed", notice: "Đóng thử" });
    H.check("đổi trạng thái mà thiếu lý do -> 400", noReason.status === 400, JSON.stringify(noReason.body && noReason.body.error));
    const noNotice = await H.api.post("/api/servers/2/status", { status: "closed", reason: "Đóng thử thiếu thông báo" });
    H.check("đóng/bảo trì mà thiếu thông báo cho người chơi -> 400", noNotice.status === 400,
      JSON.stringify(noNotice.body && noNotice.body.error));
    const sameStatus = await H.api.post("/api/servers/1/status", { status: "open", reason: "Thử đặt lại trạng thái cũ" });
    H.check("đặt lại đúng trạng thái đang có -> 400 (không ghi rác vào nhật ký)", sameStatus.status === 400,
      JSON.stringify(sameStatus.body && sameStatus.body.error));
    const noServer = await H.api.post("/api/servers/9/status", { status: "closed", notice: "Đóng thử", reason: "Thử server không tồn tại" });
    H.check("server không tồn tại -> 404", noServer.status === 404, JSON.stringify(noServer.body && noServer.body.error));
    const badStatus = await H.api.post("/api/servers/2/status", { status: "sleeping", notice: "Đóng thử", reason: "Thử trạng thái lạ" });
    H.check("trạng thái lạ -> 400", badStatus.status === 400, JSON.stringify(badStatus.body && badStatus.body.error));

    // ---------- 7. trang danh sách server của console ----------
    const page = await H.api.get("/api/servers");
    const s1 = (page.body.rows || []).find((r) => r.id === 1);
    H.check("trang Đóng/mở server: hiện trạng thái, số nhân vật, số đang online",
      page.status === 200 && !!s1 && s1.status === "open" && s1.characters >= 1 && s1.characters >= s1.online,
      JSON.stringify(s1));

    // ---------- 8. nhật ký GM có dòng đổi trạng thái (trước/sau + lý do) ----------
    const audit = await H.api.get("/api/audit?action=server_status&limit=5");
    const first = (audit.body.rows || [])[0];
    H.check("nhật ký GM ghi 3 lần đổi trạng thái, có trước/sau + lý do",
      audit.status === 200 && audit.body.rows.length === 3 && !!first.before && !!first.after && !!first.reason,
      "số dòng=" + (audit.body && audit.body.rows.length));

    // ---------- 9. cột servers phản ánh đúng (nguồn mà game đọc) ----------
    const row = await pg("SELECT status, notice FROM servers WHERE id = 1");
    H.check("bảng servers là nguồn duy nhất: status=open, notice=NULL sau khi mở lại",
      row[0].status === "open" && row[0].notice === null, JSON.stringify(row[0]));
  } catch (e) {
    H.check("test chạy hết (không throw)", false, e.message + "\n" + (e.stack || "").split("\n")[1]);
  } finally {
    await H.finish();
  }
})();
