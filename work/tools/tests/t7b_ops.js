// T7b — Vận hành còn lại, chạy thật đầu-cuối:
//   * Thông báo: chữ chạy trong làng (`LanternInfo` + push `Lantern`) và bảng thông báo màn đăng nhập
//     (`get_notifications`) — đúng hai chỗ client đọc;
//   * Chu kỳ: đọc/ghi file lịch sự kiện (work/server/data/events.json của T4a). File CHƯA có trên master
//     -> API trả 409 và KHÔNG tạo file (không tự dựng hệ sự kiện thứ hai); có file thì ghi được, có audit;
//   * Nạp & các gói: xem gói (seed từ config) + cấp tay có lý do -> đơn nạp + thư GM;
//   * Quà Battle Pass: offline ghi thẳng, online xếp hàng -> game áp vào state đang chạy (BattlePassInfo
//     của người chơi thấy premium/XP mới).
//
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7b_ops.js
// Cô lập: schema riêng (mặc định j9b_ops), mock 8909, console 8899? -> dùng 8899 KHÔNG được (cổng người
// dùng) nên console dùng 8900, mock 8909.
const fs = require("fs");
const path = require("path");
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({ schema: process.env.T7B_SCHEMA || "j9b_ops", mockPort: 8909, adminPort: 8900 });
const pg = (text, params) => sql(text, params, H.schema);

// File lịch sự kiện dùng cho test: nằm trong repo (bằng chứng), KHÔNG phải file của game trên master.
const EVENTS_FILE = path.join(__dirname, "../reports/T7b/cycle_events_test.json");

(async () => {
  try {
    fs.mkdirSync(path.dirname(EVENTS_FILE), { recursive: true });
    if (fs.existsSync(EVENTS_FILE)) fs.unlinkSync(EVENTS_FILE);       // bắt đầu từ "chưa có file"
    await H.prepare();
    await H.startMock();
    await H.startAdmin({ GAME_EVENTS_FILE: EVENTS_FILE });
    await H.loginAdmin();

    const player = await H.playAs(1, "t7b_ops");

    // ================= THÔNG BÁO =================
    // 1. chưa có thông báo -> chữ chạy mặc định của mock (không vỡ màn hình)
    const def = await H.rpc("LanternInfo", [], player.ws);
    H.check("chưa có thông báo GM: giữ chữ chạy mặc định (làng vẫn có marquee)",
      def.data && def.data.lanterns.length === 1 && /Chào mừng/.test(def.data.lanterns[0].msg),
      JSON.stringify(def.data).slice(0, 80));

    // 2. admin tạo chữ chạy -> người đang online nhận push Lantern + LanternInfo có thông báo mới
    const mk = await H.api.post("/api/announcements", {
      kind: "marquee", text: "Sự kiện Tết: x2 vàng toàn server từ 20:00", interval_sec: 30,
      reason: "Thông báo sự kiện Tết",
    });
    H.check("admin tạo chữ chạy -> 200", mk.status === 200 && Number(mk.body.announcement.id) > 0,
      JSON.stringify(mk.body.announcement || mk.body.error));
    const lanternPush = await H.waitFor((p) => p.func_name === "Lantern" && p.data && p.data.lantern &&
      /Sự kiện Tết/.test(p.data.lantern.msg), "push Lantern thông báo mới", 8000, player.ws);
    H.check("người chơi đang online nhận chữ chạy mới ngay", /x2 vàng/.test(lanternPush.data.lantern.msg),
      lanternPush.data.lantern.msg);
    const info1 = await H.rpc("LanternInfo", [], player.ws);
    H.check("LanternInfo trả thông báo GM (id, from/to là giây, interval, msg)",
      info1.data.lanterns.length === 1 && Number(info1.data.lanterns[0].id) === Number(mk.body.announcement.id) &&
      Number(info1.data.lanterns[0].interval) === 30 && Number(info1.data.lanterns[0].to) > Math.floor(Date.now() / 1000),
      JSON.stringify(info1.data.lanterns[0]));

    // 3. thông báo màn đăng nhập -> get_notifications (client hiện bảng thông báo trước khi vào)
    const emptyNotice = await (await fetch(H.mock + "/auth?api=get_notifications", { method: "POST", body: "[]" })).json();
    H.check("chưa có thông báo màn đăng nhập -> trả mảng rỗng (client không hiện bảng)",
      Array.isArray(emptyNotice) && emptyNotice.length === 0, JSON.stringify(emptyNotice));
    const notice = await H.api.post("/api/announcements", {
      kind: "notice", title: "Bảo trì khẩn cấp", text: "Server sẽ bảo trì lúc 22:00 hôm nay, mong các ninja thoát game trước 21:50.",
      reason: "Thông báo bảo trì khẩn cấp",
    });
    H.check("admin tạo thông báo màn đăng nhập -> 200", notice.status === 200, JSON.stringify(notice.body && notice.body.error));
    const notices = await (await fetch(H.mock + "/auth?api=get_notifications", { method: "POST", body: "[]" })).json();
    H.check("get_notifications trả thông báo (common[].title/create_time/content)",
      !Array.isArray(notices) && notices.common.length === 1 && /Bảo trì khẩn cấp/.test(notices.common[0].title) &&
      /22:00/.test(notices.common[0].content) && !!notices.common[0].create_time,
      JSON.stringify(notices).slice(0, 160));
    H.check("chữ chạy thì KHÔNG lẫn vào bảng thông báo màn đăng nhập (tách theo kind)",
      notices.common.every((n) => !/Sự kiện Tết/.test(n.content)));

    // 4. tắt thông báo -> biến mất
    const off = await H.api.post("/api/announcements/" + notice.body.announcement.id + "/disable", { reason: "Đã xong bảo trì" });
    H.check("tắt thông báo -> 200", off.status === 200 && off.body.enabled === false, JSON.stringify(off.body && off.body.error));
    const notices2 = await (await fetch(H.mock + "/auth?api=get_notifications", { method: "POST", body: "[]" })).json();
    H.check("thông báo đã tắt không còn trong get_notifications", Array.isArray(notices2) && notices2.length === 0,
      JSON.stringify(notices2));

    const badKind = await H.api.post("/api/announcements", { kind: "popup", text: "thử loại lạ", reason: "thử loại lạ" });
    H.check("loại thông báo lạ -> 400", badKind.status === 400, JSON.stringify(badKind.body && badKind.body.error));
    const badText = await H.api.post("/api/announcements", { kind: "marquee", text: "", reason: "thử nội dung rỗng" });
    H.check("nội dung rỗng -> 400", badText.status === 400, JSON.stringify(badText.body && badText.body.error));

    // ================= CHU KỲ =================
    // 5. file lịch sự kiện CHƯA có (đúng trạng thái master) -> không ghi, không tạo file
    const cyc0 = await H.api.get("/api/cycle");
    H.check("Chu kỳ: báo rõ file lịch sự kiện chưa có trên nhánh này (present=false + đường dẫn)",
      cyc0.status === 200 && cyc0.body.events_file.present === false &&
      cyc0.body.events_file.path === EVENTS_FILE && !!cyc0.body.events_file.note,
      JSON.stringify(cyc0.body.events_file).slice(0, 140));
    H.check("Chu kỳ: vẫn đọc được sự kiện trong config game (server_activity) để đối chiếu",
      Array.isArray(cyc0.body.config_events) && cyc0.body.config_events.length >= 1 &&
      !!cyc0.body.config_events[0].name, JSON.stringify(cyc0.body.config_events[0] && cyc0.body.config_events[0].name));
    H.check("Chu kỳ: có mốc reset ngày/tuần/tháng tính từ giờ máy",
      !!cyc0.body.resets.next_daily && !!cyc0.body.resets.next_weekly && !!cyc0.body.resets.next_monthly,
      JSON.stringify(cyc0.body.resets).slice(0, 120));
    const write0 = await H.api.post("/api/cycle/events", {
      reason: "thử ghi khi chưa có file", events: [{ id: 1, name: "Tết", from: 1, to: 2 }],
    });
    H.check("Chu kỳ: chưa có file -> 409 và KHÔNG tự tạo file (không dựng hệ sự kiện thứ hai)",
      write0.status === 409 && !fs.existsSync(EVENTS_FILE), JSON.stringify(write0.body && write0.body.error).slice(0, 120));

    // 6. T4a đưa file vào -> console đọc + ghi được
    fs.writeFileSync(EVENTS_FILE, JSON.stringify({ events: [{ id: 9001, name: "Đăng nhập 3 ngày", from: 100, to: 200, kind: 1 }] }, null, 2));
    const cyc1 = await H.api.get("/api/cycle");
    H.check("Chu kỳ: có file -> đọc được danh sách sự kiện (present=true, count=1)",
      cyc1.body.events_file.present === true && cyc1.body.events_file.count === 1 && cyc1.body.events[0].id === 9001,
      JSON.stringify(cyc1.body.events_file));
    const write1 = await H.api.post("/api/cycle/events", {
      reason: "Thêm sự kiện Tết theo kế hoạch",
      events: [
        { id: 9001, name: "Đăng nhập 3 ngày", from: 100, to: 200, kind: 1 },
        { id: 9002, name: "Sự kiện Tết", from: 300, to: 400, kind: 2 },
      ],
    });
    H.check("Chu kỳ: ghi lịch sự kiện -> 200, file trên đĩa có 2 sự kiện",
      write1.status === 200 && JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8")).events.length === 2,
      "file=" + fs.readFileSync(EVENTS_FILE, "utf8").replace(/\s+/g, " ").slice(0, 120));
    const cyc2 = await H.api.get("/api/cycle");
    H.check("Chu kỳ: đọc lại thấy đúng 2 sự kiện vừa ghi", cyc2.body.events_file.count === 2);
    const writeBad = await H.api.post("/api/cycle/events", { reason: "thử sự kiện thiếu tên", events: [{ id: 1 }] });
    H.check("Chu kỳ: sự kiện thiếu tên -> 400", writeBad.status === 400, JSON.stringify(writeBad.body && writeBad.body.error));
    const writeDup = await H.api.post("/api/cycle/events", {
      reason: "thử trùng id", events: [{ id: 5, name: "A", from: 1, to: 2 }, { id: 5, name: "B", from: 1, to: 2 }],
    });
    H.check("Chu kỳ: trùng id sự kiện -> 400", writeDup.status === 400, JSON.stringify(writeDup.body && writeDup.body.error));
    const auditCycle = await H.api.get("/api/audit?action=cycle_events_write&limit=3");
    H.check("Chu kỳ: nhật ký GM ghi lần sửa lịch (trước/sau + lý do)",
      auditCycle.body.rows.length === 1 && !!auditCycle.body.rows[0].before && !!auditCycle.body.rows[0].reason,
      JSON.stringify(auditCycle.body.rows[0] && auditCycle.body.rows[0].after).slice(0, 120));

    // ================= NẠP & CÁC GÓI =================
    const rec = await H.api.get("/api/recharge");
    H.check("Nạp: danh sách gói lấy từ config (19 gói, có giá và quà)",
      rec.status === 200 && rec.body.packages.length === 19 &&
      rec.body.packages.every((p) => p.price_cents > 0 && p.rewards.length >= 1),
      "số gói=" + (rec.body && rec.body.packages.length));
    const stoneBefore = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    const grantRec = await H.api.post("/api/recharge/grant", {
      package_id: 3001, character_id: player.characterId, reason: "Khách báo đã chuyển khoản, cấp tay",
    });
    H.check("Nạp: cấp tay gói 2.500 kim cương -> 200 (tạo đơn + thư GM)",
      grantRec.status === 200 && grantRec.body.stone === 2500 && grantRec.body.mail_id > 0,
      JSON.stringify(grantRec.body && (grantRec.body.error || grantRec.body.stone)));
    const order = await pg("SELECT status, admin_id, reason, package_id FROM recharge_orders WHERE id = $1", [grantRec.body.order.id]);
    H.check("Nạp: đơn nạp ghi status='paid', có admin_id + lý do",
      order[0].status === "paid" && Number(order[0].admin_id) > 0 && /chuyển khoản/.test(order[0].reason),
      JSON.stringify(order[0]));
    // Người chơi nhận thư quà nạp trong game -> kim cương vào túi qua đường ghi của game
    const mailPush = await H.waitFor((p) => p.func_name === "MessageInfo" && p.data && p.data.messages.some(
      (m) => /Gói nạp/.test(JSON.parse(m.params).intro)), "push thư quà nạp", 8000, player.ws);
    const payMail = mailPush.data.messages.find((m) => /Gói nạp/.test(JSON.parse(m.params).intro));
    await H.rpc("ReadMessage", [payMail.id], player.ws);
    const stoneAfter = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    H.check("Nạp: nhận thư quà nạp -> kim cương +2.500 vào túi", stoneAfter === stoneBefore + 2500,
      stoneBefore + " -> " + stoneAfter);
    const cardPack = await H.api.post("/api/recharge/grant", {
      package_id: 3101, character_id: player.characterId, reason: "thử gói thẻ tháng",
    });
    H.check("Nạp: gói thẻ tháng (chưa model) -> 400, không trao sai quà", cardPack.status === 400,
      JSON.stringify(cardPack.body && cardPack.body.error));
    const noPkg = await H.api.post("/api/recharge/grant", { package_id: 999999, character_id: player.characterId, reason: "thử gói lạ" });
    H.check("Nạp: gói không tồn tại -> 404", noPkg.status === 404, JSON.stringify(noPkg.body && noPkg.body.error));

    // ================= QUÀ BATTLE PASS =================
    // 7. nhân vật đang online -> xếp hàng, game áp vào state đang chạy; BattlePassInfo thấy ngay
    const bp0 = await H.rpc("BattlePassInfo", [], player.ws);
    H.check("Battle Pass: người chơi mở màn -> cấp 1, chưa premium", Number(bp0.data.level) === 1 && Number(bp0.data.premium) === 0,
      JSON.stringify({ level: bp0.data.level, premium: bp0.data.premium }));
    const bpGrant = await H.api.post("/api/battlepass/grant", {
      character_id: player.characterId, premium: true, xp: 600, reason: "Đền bù mùa trước bị lỗi",
    });
    H.check("Quà Battle Pass: nhân vật online -> mode=queued (không ghi đè state RAM)",
      bpGrant.status === 200 && bpGrant.body.mode === "queued", JSON.stringify(bpGrant.body && (bpGrant.body.error || bpGrant.body.mode)));
    let bp1 = null;
    for (let i = 0; i < 60; i += 1) {
      bp1 = await H.rpc("BattlePassInfo", [], player.ws);
      if (Number(bp1.data.premium) === 1 && Number(bp1.data.xp) === 600) break;
      await H.sleep(100);
    }
    H.check("Battle Pass: game áp vào state đang chạy -> premium=1, XP=600 (cấp 3)",
      Number(bp1.data.premium) === 1 && Number(bp1.data.xp) === 600 && Number(bp1.data.level) === 3,
      JSON.stringify({ premium: bp1.data.premium, xp: bp1.data.xp, level: bp1.data.level }));
    let pend = null;
    for (let i = 0; i < 60; i += 1) {
      const rows = await pg("SELECT kind, status FROM admin_pending_changes WHERE character_id = $1 ORDER BY id", [player.characterId]);
      pend = rows;
      if (rows.length === 2 && rows.every((r) => r.status === "applied")) break;
      await H.sleep(100);
    }
    H.check("Battle Pass: hàng đợi admin_pending đánh dấu applied cho cả 2 thay đổi",
      !!pend && pend.length === 2 && pend.every((r) => r.status === "applied"), JSON.stringify(pend));
    const bpRow = await pg("SELECT data #> '{misc,battlepass}' AS bp FROM characters WHERE id = $1", [player.characterId]);
    H.check("Battle Pass: DB giữ premium + XP sau khi game ghi",
      !!bpRow[0].bp && Number(bpRow[0].bp.premium) === 1 && Number(bpRow[0].bp.xp) === 600, JSON.stringify(bpRow[0].bp));

    // 8. nhân vật offline -> ghi thẳng DB
    const other = await H.playAs(1, "t7b_ops2");
    other.ws.close();
    await H.sleep(400);
    const offGrant = await H.api.post("/api/battlepass/grant", {
      character_id: other.characterId, premium: true, reason: "Cấp premium cho nhân vật offline",
    });
    H.check("Quà Battle Pass: nhân vật offline -> mode=direct (ghi thẳng DB)", offGrant.status === 200 && offGrant.body.mode === "direct",
      JSON.stringify(offGrant.body && (offGrant.body.error || offGrant.body.mode)));
    const offRow = await pg("SELECT data #> '{misc,battlepass}' AS bp FROM characters WHERE id = $1", [other.characterId]);
    H.check("Battle Pass: DB của nhân vật offline có premium=1", !!offRow[0].bp && Number(offRow[0].bp.premium) === 1,
      JSON.stringify(offRow[0].bp));
    const bpList = await H.api.get("/api/battlepass?limit=10");
    H.check("Quà Battle Pass: trang danh sách hiện cấp/XP/premium của nhân vật",
      bpList.status === 200 && bpList.body.rows.some((r) => r.character_id === other.characterId && r.premium === 1),
      "số dòng=" + (bpList.body && bpList.body.rows.length));
    const bpSame = await H.api.post("/api/battlepass/grant", {
      character_id: other.characterId, premium: true, reason: "thử cấp lại premium",
    });
    H.check("Battle Pass: cấp lại thứ đã có -> 400", bpSame.status === 400, JSON.stringify(bpSame.body && bpSame.body.error));
    const bpNoReason = await H.api.post("/api/battlepass/grant", { character_id: other.characterId, xp: 100 });
    H.check("Battle Pass: thiếu lý do -> 400", bpNoReason.status === 400, JSON.stringify(bpNoReason.body && bpNoReason.body.error));

    // ================= THIẾT LẬP GM =================
    const settings = await H.api.get("/api/settings");
    H.check("Thiết lập GM: hiện tài khoản quản trị + thông tin môi trường (không có mật khẩu)",
      settings.status === 200 && settings.body.admins.length === 1 && !JSON.stringify(settings.body).includes("pass_hash") &&
      !!settings.body.env.database, JSON.stringify(settings.body.env));
    const mkAdmin = await H.api.post("/api/settings/admins", {
      username: "gm_viewer_t7b", password: "viewer-pass-1234", role: "viewer", reason: "Tạo tài khoản chỉ xem cho CTV",
    });
    H.check("Thiết lập GM: owner tạo tài khoản viewer -> 200", mkAdmin.status === 200 && mkAdmin.body.admin.role === "viewer",
      JSON.stringify(mkAdmin.body && (mkAdmin.body.error || mkAdmin.body.admin)));
    const viewer = new (require(path.join(__dirname, "../t7b_harness")).Api)(H.adminBase);
    const vlogin = await viewer.post("/api/login", { username: "gm_viewer_t7b", password: "viewer-pass-1234" });
    H.check("Thiết lập GM: tài khoản viewer đăng nhập được", vlogin.status === 200);
    const vWrite = await viewer.post("/api/mail/send", { character_id: player.characterId, title: "Thử quyền", body: "", rewards: [], reason: "thử quyền viewer" });
    H.check("Thiết lập GM: viewer KHÔNG được gửi thư (403)", vWrite.status === 403, JSON.stringify(vWrite.body && vWrite.body.error));
    const vRole = await viewer.post("/api/settings/admins", { username: "x_y_z", password: "1234", role: "gm", reason: "thử quyền" });
    H.check("Thiết lập GM: viewer không tạo được quản trị viên (403)", vRole.status === 403, JSON.stringify(vRole.body && vRole.body.error));
    const selfRole = await H.api.post("/api/settings/admins/" + (await pg("SELECT id FROM admin_users WHERE username = 'gm_viewer_t7b'"))[0].id + "/role",
      { role: "gm", reason: "Nâng quyền cho CTV" });
    H.check("Thiết lập GM: owner đổi vai trò viewer -> gm", selfRole.status === 200 && selfRole.body.admin.role === "gm",
      JSON.stringify(selfRole.body && (selfRole.body.error || selfRole.body.admin)));
    const auditSettings = await H.api.get("/api/audit?action=admin_create&limit=3");
    H.check("Thiết lập GM: nhật ký GM ghi việc tạo tài khoản quản trị (không có mật khẩu)",
      auditSettings.body.rows.length === 1 && !JSON.stringify(auditSettings.body.rows[0]).includes("viewer-pass"),
      JSON.stringify(auditSettings.body.rows[0] && auditSettings.body.rows[0].after));
  } catch (e) {
    H.check("test chạy hết (không throw)", false, e.message + "\n" + (e.stack || "").split("\n")[1]);
  } finally {
    if (fs.existsSync(EVENTS_FILE)) fs.unlinkSync(EVENTS_FILE);
    await H.finish();
  }
})();
