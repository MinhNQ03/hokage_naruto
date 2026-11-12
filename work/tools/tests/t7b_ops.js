// T7b — Vận hành còn lại, chạy thật đầu-cuối:
//   * Thông báo: chữ chạy trong làng (`LanternInfo` + push `LanternInfo` — T3q7 đổi từ tên `Lantern` vì client chỉ nghe SVRCMD.LanternInfo) và bảng thông báo màn đăng nhập
//     (`get_notifications`) — đúng hai chỗ client đọc;
//   * (Chu kỳ: đã tách sang tests/t7b_cycle.js — nối thật vào work/server/data/events.json);
//   * Nạp & các gói: xem gói (seed từ config) + cấp tay có lý do -> đơn nạp + thư GM;
//   * Quà Battle Pass: offline ghi thẳng, online xếp hàng -> game áp vào state đang chạy (BattlePassInfo
//     của người chơi thấy premium/XP mới).
//
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7b_ops.js
// Cô lập: schema riêng (mặc định j9b_ops), mock 8909, console 8899? -> dùng 8899 KHÔNG được (cổng người
// dùng) nên console dùng 8900, mock 8909.
const fs = require("fs");
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({ schema: PORTS.schema("ops", process.env.T7B_SCHEMA), mockPort: PORTS.mockPort(3, "T7B_MOCK_PORT"), adminPort: PORTS.adminPort(3, "T7B_ADMIN_PORT") });
const pg = (text, params) => sql(text, params, H.schema);

// Console đọc file lịch sự kiện của game (trang Chu kỳ) — test này không sửa nó, nhưng vẫn trỏ console
// vào bản sao trong repo để không bao giờ chạm file thật (test trang Chu kỳ là t7b_cycle.js).
const EVENTS_COPY = path.join(__dirname, "../reports/T7b/cycle_events_ops_copy.json");
const EVENTS_REAL = path.join(__dirname, "../../server/data/events.json");

(async () => {
  try {
    fs.mkdirSync(path.dirname(EVENTS_COPY), { recursive: true });
    fs.copyFileSync(EVENTS_REAL, EVENTS_COPY);
    await H.prepare();
    await H.startMock({ GAME_EVENTS_FILE: EVENTS_COPY });
    await H.startAdmin({ GAME_EVENTS_FILE: EVENTS_COPY });
    await H.loginAdmin();

    const player = await H.playAs(1, "t7b_ops");

    // ================= THÔNG BÁO =================
    // 1. chưa có thông báo -> chữ chạy mặc định của mock (không vỡ màn hình)
    const def = await H.rpc("LanternInfo", [], player.ws);
    H.check("chưa có thông báo GM: giữ chữ chạy mặc định (làng vẫn có marquee)",
      def.data && def.data.lanterns.length === 1 && /Chào mừng/.test(def.data.lanterns[0].msg),
      JSON.stringify(def.data).slice(0, 80));

    // 2. admin tạo chữ chạy -> người đang online nhận push LanternInfo (đúng tên client nghe) + nội dung mới
    const mk = await H.api.post("/api/announcements", {
      kind: "marquee", text: "Sự kiện Tết: x2 vàng toàn server từ 20:00", interval_sec: 30,
      reason: "Thông báo sự kiện Tết",
    });
    H.check("admin tạo chữ chạy -> 200", mk.status === 200 && Number(mk.body.announcement.id) > 0,
      JSON.stringify(mk.body.announcement || mk.body.error));
    const lanternPush = await H.waitFor((p) => p.func_name === "LanternInfo" && p.data && Array.isArray(p.data.lanterns) &&
      p.data.lanterns.some((l) => /Sự kiện Tết/.test(l.msg)), "push LanternInfo thông báo mới", 8000, player.ws);
    const pushedMsgs = (lanternPush.data.lanterns || []).map((l) => l.msg).join(" | ");
    H.check("người chơi đang online nhận chữ chạy mới ngay", /x2 vàng/.test(pushedMsgs), pushedMsgs);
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
    // J147: gói THẺ đã cấp tay được (trước đây chặn "chưa model") — quà thẻ trao qua `params.goods`
    // của thư, đúng quy tắc trao của game (goods_override.applyDrops).
    H.check("Nạp: gói thẻ tháng cấp tay được -> 200 (đơn paid + thư quà)", cardPack.status === 200 &&
      Number(cardPack.body.mail_id) > 0, cardPack.status + " " + JSON.stringify(cardPack.body && cardPack.body.error));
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
      if (Number(bp1.data.premium) === 1 && Number(bp1.data.xp) === Number(bp0.data.xp) + 600) break;
      await H.sleep(100);
    }
    // T150: XP Battle Pass có thêm XP NHIỆM VỤ NGÀY (cộng lười, xem battle_pass.md) nên quà GM là
    // DELTA cộng lên XP đang có, không phải con số tuyệt đối: kỳ vọng = XP lúc mở màn (bp0) + 600.
    H.check("Battle Pass: game áp vào state đang chạy -> premium=1, XP = lúc đầu + 600 (cấp 3)",
      Number(bp1.data.premium) === 1 && Number(bp1.data.xp) === Number(bp0.data.xp) + 600 &&
      Number(bp1.data.level) === 3,
      JSON.stringify({ premium: bp1.data.premium, xp: bp1.data.xp, level: bp1.data.level, truoc: bp0.data.xp }));
    let pend = null;
    for (let i = 0; i < 60; i += 1) {
      // Chỉ xét 2 thay đổi Battle Pass: cùng nhân vật còn dòng 'recharge' của phần "Nạp & các gói" ở
      // trên (T12h — bộ đếm nạp, cũng đi qua hàng đợi này), nên không đếm cả bảng.
      const rows = await pg("SELECT kind, status FROM admin_pending_changes WHERE character_id = $1 AND kind LIKE 'battlepass%' ORDER BY id", [player.characterId]);
      pend = rows;
      if (rows.length === 2 && rows.every((r) => r.status === "applied")) break;
      await H.sleep(100);
    }
    H.check("Battle Pass: hàng đợi admin_pending đánh dấu applied cho cả 2 thay đổi",
      !!pend && pend.length === 2 && pend.every((r) => r.status === "applied"), JSON.stringify(pend));
    const bpRow = await pg("SELECT data #> '{misc,battlepass}' AS bp FROM characters WHERE id = $1", [player.characterId]);
    H.check("Battle Pass: DB giữ premium + XP sau khi game ghi",
      !!bpRow[0].bp && Number(bpRow[0].bp.premium) === 1 && Number(bpRow[0].bp.xp) === Number(bp0.data.xp) + 600,
      JSON.stringify(bpRow[0].bp));

    // 8. nhân vật offline -> ghi thẳng DB
    // Đóng socket chỉ xoá `characters.online_at`; trong 60 s đầu T7a vẫn coi là online vì
    // `last_seen_at` vừa đổi (login-race: admin/lib/online.js + test/t7a_contract.js). Cho
    // `last_seen_at` lùi 3 phút = nhân vật đã thoát từ lâu, đúng định nghĩa offline của T7a.
    const other = await H.playAs(1, "t7b_ops2");
    other.ws.close();
    await H.sleep(400);
    await pg("UPDATE characters SET last_seen_at = now() - interval '3 minutes' WHERE id = $1", [other.characterId]);
    const offGrant = await H.api.post("/api/battlepass/grant", {
      character_id: other.characterId, premium: true, reason: "Cấp premium cho nhân vật offline",
    });
    H.check("Quà Battle Pass: nhân vật offline -> mode=direct (ghi thẳng DB)", offGrant.status === 200 && offGrant.body.mode === "direct",
      JSON.stringify(offGrant.body && (offGrant.body.error || offGrant.body.mode)));
    const offRow = await pg("SELECT data #> '{misc,battlepass}' AS bp FROM characters WHERE id = $1", [other.characterId]);
    // T150: cấp cao cấp tay cũng phải mở mùa 30 ngày, nếu không lần mở màn kế tiếp thấy mùa hết hạn và
    // xoá luôn premium vừa cấp (battlepass_state.normalize).
    H.check("Battle Pass: DB của nhân vật offline có premium=1 + mùa mới 30 ngày",
      !!offRow[0].bp && Number(offRow[0].bp.premium) === 1 &&
      Number(offRow[0].bp.season_end) > Math.floor(Date.now() / 1000),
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
    if (fs.existsSync(EVENTS_COPY)) fs.unlinkSync(EVENTS_COPY);
    await H.finish();
  }
})();
