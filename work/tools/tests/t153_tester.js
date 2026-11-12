// T153 — tài khoản TESTER vào được server ĐÓNG / BẢO TRÌ / ẨN để kiểm trước khi mở cho người chơi.
//
//  · Người chơi thường: get_server_list bỏ server ẩn, server đóng/bảo trì trả mã 5/7; Login sid bảo
//    trì/đóng bị từ chối đúng mã 7/5.
//  · Tester (accounts.is_tester = true): danh sách trả MỌI server, status luôn 1, tên kèm hậu tố
//    " [Đóng]" / " [Bảo trì]" / " [Ẩn]"; Login vào được cả server đóng/bảo trì/ẩn.
//  · Bảo trì toàn bộ: người thường bị ngắt (Login lỗi 7) nhưng tester VẪN còn kết nối và vẫn nhận chữ chạy.
//  · API admin POST /api/accounts/:id/tester {value, reason}: gm/owner bật/tắt + ghi admin_audit_log;
//    viewer bị 403; value không phải boolean / lý do < 3 ký tự bị 400.
//
// Chạy: MOCK_PORT=9153 PGDATABASE=ninja_test node work/tools/tests/t153_tester.js > /tmp/j153_t153.log 2>&1
// Cô lập: schema t<MOCK_PORT>_t153, mock MOCK_PORT+100, console MOCK_PORT+200 (PORTS), tự DROP schema.
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, Api, sql, ADMIN_DIR } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t153"),
  mockPort: PORTS.mockPort(0, "T153_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T153_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const NOTICE = "Bảo trì kiểm tester T153";
PORTS.testDatabase();

async function signup(prefix) {
  const username = prefix + "_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
  const password = "pw_" + Math.random().toString(36).slice(2, 10);
  const r = await (await fetch(H.mock + "/auth?api=signup", {
    method: "POST", body: JSON.stringify([username, password]),
  })).json();
  if (!r || !r[0]) throw new Error("đăng ký thất bại: " + JSON.stringify(r));
  return { username, password, accountId: Number(r[0]), sessionKey: String(r[1]) };
}

// /auth?api=get_server_list — mô phỏng đúng client: body là mảng tham số (client gửi []), tester gửi
// thêm sessionKey do /auth cấp (xem serverList trong work/server/index.js).
async function serverList(params) {
  const res = await fetch(H.mock + "/auth?api=get_server_list", {
    method: "POST", body: JSON.stringify(params || []),
  });
  return res.json();
}

async function tryLogin(acc, sid) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [acc.accountId, acc.sessionKey, sid] }));
  const msg = await H.waitFor((p) => p.func_name === "Login", "reply Login sid " + sid, 8000, ws);
  return { ws, msg };
}

async function waitClosed(ws, ms) {
  const end = Date.now() + (ms || 6000);
  while (Date.now() < end) {
    if (ws.closed) return true;
    await H.sleep(50);
  }
  return ws.closed;
}

(async () => {
  try {
    await H.prepare();
    await H.startAdmin();
    // ---------- kiểm tĩnh: client gửi sessionKey làm params[0] của get_server_list ----------
    const svSrc = fs.readFileSync(path.join(__dirname, "../../client/src/modules/login/ServerListView.js"), "utf8");
    H.check("tĩnh: GET_SERVET_LIST truyền Cache.accountInfo.sessionKey (params[0])",
      /GET_SERVET_LIST,\s*null,\s*function[\s\S]*?\}\s*,\s*\(Cache\.accountInfo\s*&&\s*Cache\.accountInfo\.sessionKey\)\s*\|\|\s*""\s*,/.test(svSrc),
      "lời gọi GET_SERVET_LIST thiếu sessionKey");
    await H.startMock();
    await H.loginAdmin();

    // ---------- dựng 3 trạng thái: 1 bảo trì, 2 đóng, 3 ẩn ----------
    await pg("UPDATE servers SET status='maintenance', hidden=false WHERE id=1");
    await pg("UPDATE servers SET status='closed', hidden=false WHERE id=2");
    await pg("UPDATE servers SET status='open', hidden=true WHERE id=3");

    // ---------- người chơi thường ----------
    const normal = await signup("t153_normal");
    const nlist = await serverList([]);
    const nids = (nlist.servers || []).map((s) => s.id);
    const nmap = {};
    for (const s of nlist.servers || []) nmap[s.id] = s;
    H.check("thường: danh sách KHÔNG có server ẩn (id 3)", nids.indexOf(3) < 0, JSON.stringify(nids));
    H.check("thường: server bảo trì trả status 7 + tên không hậu tố",
      nmap[1] && nmap[1].status === 7 && nmap[1].name === "S1 Làng Lá", JSON.stringify(nmap[1]));
    H.check("thường: server đóng trả status 5 + tên không hậu tố",
      nmap[2] && nmap[2].status === 5 && nmap[2].name === "S2 Làng Cát", JSON.stringify(nmap[2]));

    const n1 = await tryLogin(normal, 1);
    H.check("thường: Login server bảo trì bị từ chối mã 7", n1.msg.error && Number(n1.msg.error.code) === 7,
      JSON.stringify(n1.msg.error || n1.msg.data));
    n1.ws.close();
    const n2 = await tryLogin(normal, 2);
    H.check("thường: Login server đóng bị từ chối mã 5", n2.msg.error && Number(n2.msg.error.code) === 5,
      JSON.stringify(n2.msg.error || n2.msg.data));
    n2.ws.close();
    const n3 = await tryLogin(normal, 3);
    H.check("thường: Login server ẩn bị từ chối mã 5", n3.msg.error && Number(n3.msg.error.code) === 5,
      JSON.stringify(n3.msg.error || n3.msg.data));
    n3.ws.close();

    // ---------- tester ----------
    const tester = await signup("t153_tester");
    await pg("UPDATE accounts SET is_tester = true WHERE id = $1", [tester.accountId]);
    const tlist = await serverList([tester.sessionKey]);
    const tmap = {};
    for (const s of tlist.servers || []) tmap[s.id] = s;
    H.check("tester: danh sách có ĐỦ 3 server kể cả ẩn", (tlist.servers || []).length === 3,
      JSON.stringify((tlist.servers || []).map((s) => s.id)));
    H.check("tester: server bảo trì status 1 + hậu tố ' [Bảo trì]'",
      tmap[1] && tmap[1].status === 1 && tmap[1].name === "S1 Làng Lá [Bảo trì]", JSON.stringify(tmap[1]));
    H.check("tester: server đóng status 1 + hậu tố ' [Đóng]'",
      tmap[2] && tmap[2].status === 1 && tmap[2].name === "S2 Làng Cát [Đóng]", JSON.stringify(tmap[2]));
    H.check("tester: server ẩn status 1 + hậu tố ' [Ẩn]'",
      tmap[3] && tmap[3].status === 1 && tmap[3].name === "S3 Làng Sương Mù [Ẩn]", JSON.stringify(tmap[3]));

    const t1 = await tryLogin(tester, 1);
    H.check("tester: Login server bảo trì VÀO ĐƯỢC", !!(t1.msg.data && t1.msg.data.player_id),
      JSON.stringify(t1.msg.error || { pid: t1.msg.data && t1.msg.data.player_id }));
    t1.ws.close();
    const t2 = await tryLogin(tester, 2);
    H.check("tester: Login server đóng VÀO ĐƯỢC", !!(t2.msg.data && t2.msg.data.player_id),
      JSON.stringify(t2.msg.error || { pid: t2.msg.data && t2.msg.data.player_id }));
    t2.ws.close();
    const t3 = await tryLogin(tester, 3);
    H.check("tester: Login server ẩn VÀO ĐƯỢC", !!(t3.msg.data && t3.msg.data.player_id),
      JSON.stringify(t3.msg.error || { pid: t3.msg.data && t3.msg.data.player_id }));
    const testerConn = t3.ws;
    // PlayerInfo đánh dấu socket đã sẵn sàng (ws._ready) — điều kiện để nhận chữ chạy bảo trì.
    await H.rpc("PlayerInfo", [], testerConn);

    // ---------- bảo trì toàn bộ: thường bị ngắt, tester còn kết nối ----------
    await pg("UPDATE servers SET status='open', hidden=false");
    const normal2 = await H.playAs(1, "t153_normal2");
    if (!testerConn.messages) testerConn.messages = [];
    const st = await H.api.post("/api/maintenance/start", { minutes: 0, notice: NOTICE, reason: "kiểm tester T153" });
    H.check("bảo trì toàn bộ: 200 + đã chuyển sang maintenance",
      st.status === 200 && st.body.job && st.body.job.phase === "maintenance", "status=" + st.status);

    const lantern = await H.waitFor((m) => {
      if (m.func_name === "LanternInfo") return (m.data && m.data.lanterns || []).some((l) => l.msg === NOTICE);
      if (m.func_name === "Lantern") return m.data && m.data.lantern && m.data.lantern.msg === NOTICE;
      return false;
    }, "Lantern bảo trì cho tester", 10000, testerConn).catch(() => null);
    H.check("bảo trì toàn bộ: tester VẪN nhận chữ chạy thông báo", !!lantern, lantern && lantern.func_name);

    const kick = await H.waitFor((m) => m.func_name === "Login" && m.error && Number(m.error.code) === 7,
      "Login lỗi 7 cho người thường", 10000, normal2.ws).catch(() => null);
    H.check("bảo trì toàn bộ: người thường bị ngắt bằng Login lỗi 7", !!kick && kick.error.msg === NOTICE,
      kick && JSON.stringify(kick.error));
    H.check("bảo trì toàn bộ: socket người thường ĐÓNG thật", await waitClosed(normal2.ws, 6000));

    const alive = await H.rpc("PlayerInfo", [], testerConn).catch((e) => ({ error: e.message }));
    H.check("bảo trì toàn bộ: tester CÒN kết nối, lệnh vẫn trả lời",
      !!(alive && !alive.error), JSON.stringify(alive && alive.error));
    H.check("bảo trì toàn bộ: socket tester KHÔNG bị đóng", testerConn.closed === false);

    // ---------- API admin ----------
    const det0 = await H.api.get("/api/accounts/" + tester.accountId);
    H.check("admin detail trả is_tester=true", det0.status === 200 && det0.body.account.is_tester === true,
      JSON.stringify(det0.body.account && det0.body.account.is_tester));

    const off = await H.api.post("/api/accounts/" + tester.accountId + "/tester", { value: false, reason: "kiểm xong" });
    const dbOff = await pg("SELECT is_tester FROM accounts WHERE id = $1", [tester.accountId]);
    H.check("admin: tắt tester 200 + DB false", off.status === 200 && dbOff[0].is_tester === false,
      "status=" + off.status + " db=" + JSON.stringify(dbOff));
    const on = await H.api.post("/api/accounts/" + tester.accountId + "/tester", { value: true, reason: "bật lại để kiểm" });
    const dbOn = await pg("SELECT is_tester FROM accounts WHERE id = $1", [tester.accountId]);
    H.check("admin: bật tester 200 + DB true", on.status === 200 && dbOn[0].is_tester === true,
      "status=" + on.status + " db=" + JSON.stringify(dbOn));

    const audits = await pg(
      `SELECT action, before, after, reason FROM admin_audit_log
        WHERE action = 'account_tester' AND target_type = 'account' AND target_id = $1
        ORDER BY id`, [tester.accountId]);
    H.check("admin: có 2 dòng audit account_tester (before/after + lý do)",
      audits.length === 2 && Number(audits[0].before.is_tester) === 1 && Number(audits[0].after.is_tester) === 0 &&
      audits[0].reason === "kiểm xong" && Number(audits[1].after.is_tester) === 1,
      JSON.stringify(audits));

    const search = await H.api.get("/api/accounts?q=" + encodeURIComponent(tester.username));
    const found = (search.body.accounts || []).find((r) => r.id === tester.accountId);
    H.check("admin search trả is_tester", !!found && found.is_tester === true,
      JSON.stringify(found && { id: found.id, is_tester: found.is_tester }));

    const badValue = await H.api.post("/api/accounts/" + tester.accountId + "/tester", { value: "yes", reason: "thử" });
    const badReason = await H.api.post("/api/accounts/" + tester.accountId + "/tester", { value: true, reason: "ab" });
    H.check("admin: value không phải boolean -> 400", badValue.status === 400, "status=" + badValue.status);
    H.check("admin: lý do < 3 ký tự -> 400", badReason.status === 400, "status=" + badReason.status);

    const viewerPass = "t153-viewer-1234";
    execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), "t153_viewer", "viewer"], {
      env: H.env({ ADMIN_PASSWORD: viewerPass }), encoding: "utf8", timeout: 60000,
    });
    const viewerApi = new Api(H.adminBase);
    const vlogin = await viewerApi.post("/api/login", { username: "t153_viewer", password: viewerPass });
    const vres = await viewerApi.post("/api/accounts/" + tester.accountId + "/tester", { value: false, reason: "viewer thử" });
    H.check("admin: viewer bị TỪ CHỐI (403)", vlogin.status === 200 && vres.status === 403,
      "login=" + vlogin.status + " tester=" + vres.status);

    await H.finish();
    console.log("KẾT QUẢ: " + H.pass + " PASS / " + H.fail + " FAIL");
    if (H.fail) console.log("FAIL: " + H.failures.join(" | "));
    process.exitCode = H.fail ? 1 : 0;
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { /* bỏ */ }
    process.exitCode = 1;
  }
})();
