// T7b — Hộp thư & Vật phẩm, chạy thật đầu-cuối (admin gửi -> người chơi đang online nhận -> túi tăng
// -> nhận lần hai bị từ chối), đúng đặc tả TASKS_NEXT mục T7:
//   "gửi thư kèm vật phẩm cho 1 nhân vật / cả server; người chơi nhận trong hộp thư game thật (handler
//    thư phải đọc bảng mail); nhận đồ vào túi qua đường ghi của game".
//
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7b_mail.js
// Cô lập: schema riêng (mặc định j9b_mail), mock 8906, console 8896. Script tự DROP schema khi xong.
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({ schema: PORTS.schema("mail", process.env.T7B_SCHEMA), mockPort: PORTS.mockPort(1, "T7B_MOCK_PORT"), adminPort: PORTS.adminPort(1, "T7B_ADMIN_PORT") });
const pg = (text, params) => require(path.join(__dirname, "../t7b_harness")).sql(text, params, H.schema);

// Vật phẩm thật trong config: item 10 = "Khung VIP" (dùng ở báo cáo T7a), equip 20001 = "Biến Thân".
const ITEM = 10;
const EQUIP = 20001;

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    // ---------- 1. người chơi mới: ĐÚNG MỘT thư tân thủ (bug #26: ghi vào bảng `mail`, không seed RAM) ----------
    const player = await H.playAs(1, "t7b_mail");
    const first = await H.rpc("MessageInfo", [], player.ws);
    const firstMails = (first.data && first.data.messages) || [];
    H.check("tài khoản mới: hòm thư có đúng 1 thư tân thủ (không còn 3 thư giả seed trong RAM)",
      firstMails.length === 1 && JSON.parse(firstMails[0].params).kind === "newbie",
      JSON.stringify(firstMails).slice(0, 120));

    const goldBefore = Number((await pg("SELECT gold FROM characters WHERE id = $1", [player.characterId]))[0].gold);
    const itemBefore = Number((await pg("SELECT COALESCE(sum(amount),0) AS n FROM character_items WHERE character_id = $1 AND item_id = $2",
      [player.characterId, ITEM]))[0].n);
    const equipBefore = Number((await pg("SELECT COALESCE(sum(amount),0) AS n FROM character_equips WHERE character_id = $1 AND equip_id = $2",
      [player.characterId, EQUIP]))[0].n);

    // ---------- 2. admin gửi thư có vật phẩm cho nhân vật ĐANG online ----------
    const send = await H.api.post("/api/mail/send", {
      character_id: player.characterId,
      title: "Quà bù sự cố tối qua",
      body: "Xin lỗi vì sự cố máy chủ. Quà đền bù gửi trong thư này.",
      days: 30,
      reason: "Đền bù sự cố mất kết nối tối 30/10",
      rewards: [
        { type: 3, amount: 50000 },              // ActiveItem 3 = vàng
        { type: 1, item_id: ITEM, amount: 2 },   // vật phẩm
        { type: 2, item_id: EQUIP, amount: 1 },  // trang bị
      ],
    });
    H.check("admin gửi thư cho 1 nhân vật -> 200, 1 người nhận, nhân vật online",
      send.status === 200 && send.body.sent === 1 && send.body.online === 1,
      "status=" + send.status + " sent=" + (send.body && send.body.sent) + " online=" + (send.body && send.body.online));

    // ---------- 3. người chơi đang online được đẩy MessageInfo ngay (chấm đỏ thư) ----------
    const push = await H.waitFor((p) => p.func_name === "MessageInfo" && p.data && p.data.messages && p.data.messages.length > 0,
      "push MessageInfo có thư mới", 8000, player.ws);
    const pushed = push.data.messages[0];
    const pushedParams = JSON.parse(pushed.params);
    H.check("người chơi đang online nhận push MessageInfo ngay (không cần đăng nhập lại)",
      pushedParams.intro.indexOf("sự cố máy chủ") >= 0, "thư id " + pushed.id);

    // ---------- 4. MessageInfo đọc bảng `mail` ----------
    const info = await H.rpc("MessageInfo", [], player.ws);
    const mails = info.data.messages;
    // Hộp thư = thư tân thủ (#26, ghi lúc Login) + thư GM vừa gửi; sắp xếp mới nhất trước.
    const mail = mails.find((x) => Number(x.id) === Number(pushed.id)) || {};
    const params = JSON.parse(mail.params || "{}");
    H.check("hòm thư game trả thư vừa gửi (id = dòng trong bảng mail)", mails.length === 2 && !!mail.id,
      "số thư=" + mails.length + " id=" + mail.id);
    H.check("thư có tiêu đề/nội dung/vật phẩm đúng như admin gửi",
      params.intro.indexOf("sự cố máy chủ") >= 0 && params.items.length === 3 &&
      params.items[0].type === 3 && params.items[0].amount === 50000 &&
      params.items[1].item_id === ITEM && params.items[1].amount === 2,
      JSON.stringify(params).slice(0, 120));
    H.check("thư chưa đọc (has_read = 0) nên hiện trong hộp thư", Number(mail.has_read) === 0, "has_read=" + mail.has_read);
    const dbMail = await pg("SELECT read_at, claimed_at, admin_id, batch_id FROM mail WHERE id = $1", [mail.id]);
    H.check("dòng `mail` do admin tạo: có admin_id, chưa nhận", !!dbMail.length && Number(dbMail[0].admin_id) > 0 && !dbMail[0].claimed_at,
      JSON.stringify(dbMail[0]));

    // ---------- 5. nhận thư: túi tăng đúng, ledger + DB đánh dấu ----------
    player.ws.messages.length = 0;
    const read = await H.rpc("ReadMessage", [mail.id], player.ws);
    H.check("nhận thư thành công (không lỗi)", !read.error, JSON.stringify(read.error || read.data));

    const goldAfter = Number((await pg("SELECT gold FROM characters WHERE id = $1", [player.characterId]))[0].gold);
    H.check("nhận thư: vàng +50.000 đúng như thư", goldAfter === goldBefore + 50000, goldBefore + " -> " + goldAfter);
    const itemAfter = Number((await pg("SELECT COALESCE(sum(amount),0) AS n FROM character_items WHERE character_id = $1 AND item_id = $2",
      [player.characterId, ITEM]))[0].n);
    H.check("nhận thư: vật phẩm vào túi (+2)", itemAfter === itemBefore + 2, itemBefore + " -> " + itemAfter);
    const equipAfter = Number((await pg("SELECT COALESCE(sum(amount),0) AS n FROM character_equips WHERE character_id = $1 AND equip_id = $2",
      [player.characterId, EQUIP]))[0].n);
    H.check("nhận thư: trang bị vào túi (+1)", equipAfter === equipBefore + 1, equipBefore + " -> " + equipAfter);

    const claimedRow = await pg("SELECT read_at, claimed_at FROM mail WHERE id = $1", [mail.id]);
    H.check("DB: thư được đánh dấu đã đọc + đã nhận", !!claimedRow[0].read_at && !!claimedRow[0].claimed_at,
      JSON.stringify(claimedRow[0]));
    const ledger = await pg(
      `SELECT kind, ref_id, delta, before, after, source, admin_id, cmd FROM ledger
        WHERE character_id = $1 AND cmd = 'ReadMessage' ORDER BY id`, [player.characterId]);
    const goldLedger = ledger.find((r) => r.kind === "gold");
    const itemLedger = ledger.find((r) => r.kind === "item" && Number(r.ref_id) === ITEM);
    H.check("ledger: vàng +50.000 do GM phát (source='admin' + admin_id)",
      !!goldLedger && Number(goldLedger.delta) === 50000 && Number(goldLedger.after) === goldBefore + 50000 &&
      goldLedger.source === "admin" && Number(goldLedger.admin_id) > 0,
      JSON.stringify(goldLedger));
    H.check("ledger: vật phẩm +2 (kind=item, ref_id=item id)", !!itemLedger && Number(itemLedger.delta) === 2, JSON.stringify(itemLedger));

    // ---------- 6. nhận lần hai bị từ chối ----------
    const again = await H.rpc("ReadMessage", [mail.id], player.ws);
    H.check("nhận thư lần hai bị từ chối (đúng thông báo)", !!again.error && /Đã nhận quà trong thư này/.test(again.error.msg),
      JSON.stringify(again.error));
    const goldAfter2 = Number((await pg("SELECT gold FROM characters WHERE id = $1", [player.characterId]))[0].gold);
    H.check("nhận lần hai không cộng thêm vàng", goldAfter2 === goldAfter, "gold=" + goldAfter2);

    // ---------- 7. gửi cho CẢ SERVER: 1 dòng/1 nhân vật, người offline nhận khi Login ----------
    const second = await H.playAs(1, "t7b_mail2");             // nhân vật thứ hai trên server 1
    const charsOnS1 = Number((await pg("SELECT count(*)::int AS n FROM characters WHERE server_id = 1"))[0].n);
    const before3 = Number((await pg("SELECT count(*)::int AS n FROM mail"))[0].n);
    const broadcast = await H.api.post("/api/mail/send", {
      server_id: 1,
      title: "Thưởng nóng toàn server",
      body: "Toàn bộ người chơi server 1 nhận 500 kim cương.",
      days: 7,
      reason: "Thưởng nóng cuối tuần theo yêu cầu GM",
      rewards: [{ type: 4, amount: 500 }],
    });
    H.check("admin gửi thư cho cả server -> số người nhận = số nhân vật của server (" + charsOnS1 + ")",
      broadcast.status === 200 && broadcast.body.sent === charsOnS1,
      "sent=" + (broadcast.body && broadcast.body.sent));
    const after3 = Number((await pg("SELECT count(*)::int AS n FROM mail"))[0].n);
    H.check("gửi cả server tạo 1 dòng `mail`/1 nhân vật (cùng batch_id)",
      after3 === before3 + charsOnS1, before3 + " -> " + after3);
    const batchRows = await pg("SELECT count(DISTINCT character_id)::int AS n FROM mail WHERE batch_id = $1", [broadcast.body.batch_id]);
    H.check("các dòng của lô gửi chung một batch_id", Number(batchRows[0].n) === charsOnS1, JSON.stringify(batchRows[0]));

    // Nhân vật thứ hai đang online -> nhận push; nhân vật thứ nhất cũng phải thấy thư mới.
    const push2 = await H.waitFor((p) => p.func_name === "MessageInfo" && p.data && p.data.messages.length >= 1,
      "push thư toàn server", 8000, second.ws);
    H.check("nhân vật thứ hai đang online cũng nhận push thư toàn server", push2.data.messages.length === 2,
      "số thư=" + push2.data.messages.length + " (1 thư tân thủ + 1 thư toàn server)");

    const bcastRow = await pg(
      "SELECT id FROM mail WHERE batch_id = $1 AND character_id = $2", [broadcast.body.batch_id, player.characterId]);
    H.check("nhân vật online cũng có dòng thư của lô gửi toàn server", bcastRow.length === 1, JSON.stringify(bcastRow));

    // Đăng nhập lại (client mới) -> hòm thư nạp từ DB có thư toàn server.
    try { player.ws.close(); } catch (e) { /* đã đóng */ }
    const relogin = await H.connect();
    const signin = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([player.username, player.password]) })).json();
    relogin.send(JSON.stringify({ func_name: "Login", params: [Number(signin[0]), signin[1], 1] }));
    const login2 = await H.waitFor((p) => p.func_name === "Login", "reply Login lại", 8000, relogin);
    H.check("đăng nhập lại được sau khi nhận thư", !!(login2.data && login2.data.player_id), JSON.stringify(login2.error || login2.data));
    const info2 = await H.rpc("MessageInfo", [], relogin);
    const bcastMail = (info2.data.messages || []).find((m) => {
      const pi = JSON.parse(m.params || "{}");
      return pi.items && pi.items[0] && pi.items[0].amount === 500;
    }) || {};
    H.check("sau khi đăng nhập lại: thư chưa nhận (toàn server) vẫn còn trong hòm thư",
      info2.data.messages.length === 2 && !!bcastMail.id,
      JSON.stringify(info2.data.messages.map((m) => m.id)));
    const stoneBefore = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    await H.rpc("ReadMessage", [bcastMail.id], relogin);
    const stoneAfter = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    H.check("nhận thư toàn server: kim cương +500", stoneAfter === stoneBefore + 500, stoneBefore + " -> " + stoneAfter);

    // ---------- 8. thư hết hạn không hiện; tiêu đề/lý do bắt buộc ----------
    const badTitle = await H.api.post("/api/mail/send", { character_id: player.characterId, title: "x", body: "", reason: "test lỗi", rewards: [] });
    H.check("thiếu tiêu đề -> 400", badTitle.status === 400, badTitle.body && badTitle.body.error);
    const badReason = await H.api.post("/api/mail/send", { character_id: player.characterId, title: "Thư test", body: "", rewards: [] });
    H.check("thiếu lý do -> 400", badReason.status === 400, badReason.body && badReason.body.error);
    const badItem = await H.api.post("/api/mail/send", {
      character_id: player.characterId, title: "Thư test", body: "", reason: "kiểm tra id sai",
      rewards: [{ type: 1, item_id: 99999999, amount: 1 }],
    });
    H.check("vật phẩm không có trong ConfigData -> 400 (không bịa id)", badItem.status === 400, badItem.body && badItem.body.error);

    const expired = await H.api.post("/api/mail/send", {
      character_id: player.characterId, title: "Thư đã hết hạn", body: "thử hạn", days: 1, reason: "thử thư hết hạn",
      rewards: [{ type: 3, amount: 1 }],
    });
    await pg("UPDATE mail SET expires_at = now() - interval '1 day' WHERE batch_id = $1", [expired.body.batch_id]);
    // Đăng nhập lại (hòm thư nạp lại từ bảng `mail`) -> thư quá hạn không được trả về.
    try { relogin.close(); } catch (e) { /* đã đóng */ }
    const again2 = await H.connect();
    const signin2 = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([player.username, player.password]) })).json();
    again2.send(JSON.stringify({ func_name: "Login", params: [Number(signin2[0]), signin2[1], 1] }));
    await H.waitFor((p) => p.func_name === "Login", "reply Login lần 3", 8000, again2);
    const info3 = await H.rpc("MessageInfo", [], again2);
    const ids = info3.data.messages.map((m) => Number(m.id));
    const expiredIds = (await pg("SELECT id FROM mail WHERE batch_id = $1", [expired.body.batch_id])).map((r) => Number(r.id));
    H.check("thư đã quá hạn không hiện trong hòm thư", expiredIds.length === 1 && expiredIds.every((id) => !ids.includes(id)),
      "thư hết hạn=" + JSON.stringify(expiredIds) + " hòm thư=" + JSON.stringify(ids));

    // ---------- 9. nhật ký GM có dòng gửi thư ----------
    const audit = await H.api.get("/api/audit?action=mail_send&limit=5");
    H.check("nhật ký GM ghi hành động gửi thư (kèm số người nhận + quà)",
      audit.status === 200 && audit.body.rows.length >= 3 &&
      audit.body.rows[0].after && audit.body.rows[0].after.recipients >= 1,
      "số dòng=" + (audit.body && audit.body.rows.length));
  } catch (e) {
    H.check("test chạy hết (không throw)", false, e.message + "\n" + (e.stack || "").split("\n")[1]);
  } finally {
    await H.finish();
  }
})();
