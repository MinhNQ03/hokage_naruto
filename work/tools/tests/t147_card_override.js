// J147 — SỬA TÊN + QUÀ CỦA GÓI/THẺ (trang "Nạp & các gói") + BẬT/TẮT SỰ KIỆN NẠP.
//
// Trước: gói thẻ 3101..3105 hiện "chưa model", nút Cấp tay bị khoá, không sửa được tên/quà.
// Sau:  bảng `goods_override` (migration 016) giữ tên + quà admin sửa; server trao ĐÚNG dòng đó ở MỌI
//       đường trao (mua bằng ví, quà ngày của thẻ, cấp tay); client nhận gói `GoodsOverride` ngay sau
//       Login nên thấy tên/quà mới KHÔNG cần build lại.
//
// Kiểm:
//   (1) chưa sửa gì ⇒ Login chỉ có ghi đè 3008 do migration 020 tạo (J310);
//   (2) admin sửa tên + quà 3101 ⇒ 200; danh sách trang Nạp hiện tên/quà mới, gói thẻ CẤP TAY ĐƯỢC;
//   (3) đăng nhập lại ⇒ GoodsOverride đúng tên/quà/quà ngày + task_type của thẻ;
//   (4) cấp tay 3101 ⇒ thư quà trao ĐÚNG: thẻ +5 ngày, vật phẩm 10 ×7, KC nạp lần đầu 111;
//   (5) quà NGÀY của thẻ (DailyTaskAward type 0) trao ĐÚNG dòng admin sửa: KC 12.345 + vật phẩm 10 ×9;
//   (6) "Về mặc định" ⇒ xoá ghi đè, danh sách về tên ConfigData, Login lại KHÔNG còn ghi đè;
//   (7) tắt sự kiện nạp ⇒ file có `off:true`, người chơi KHÔNG thấy ở GetAllEvents; bật lại ⇒ thấy lại
//       và tiến độ cũ giữ nguyên.
//
// Cách chạy tay:
//   PGDATABASE=ninja_test MOCK_PORT=53747 node work/tools/tests/t147_card_override.js
// Không đọc db.env (xem work/tools/ports.js). File lịch sự kiện: dùng BẢN SAO trong
// work/tools/reports/T147/ — không bao giờ ghi vào file của game.
const fs = require("fs");
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t147", process.env.T147_SCHEMA),
  mockPort: PORTS.mockPort(147, "T147_MOCK_PORT"),
  adminPort: PORTS.adminPort(147, "T147_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const REAL_EVENTS = path.join(__dirname, "../../server/data/events.json");
const WORK_EVENTS = path.join(__dirname, "../reports/T147/events_work.json");
const RECHARGE_TYPES = [1, 2, 3, 4, 14];

// Thẻ tháng 3101: quà admin sửa (goods_drop numbering) + quà NGÀY (TaskReward numbering).
const NEW_NAME = "Thẻ tháng (admin sửa)";
const NEW_DROPS = [{ type: 11, amount: 5 }, { type: 1, item_id: 10, amount: 7 }];
const NEW_DAILY = [{ type: 5, amount: 12345 }, { type: 1, item_id: 10, amount: 9 }];
const FIRST_BUY_STONE = 111;

async function attrOf(ws) {
  const r = await H.rpc("PlayerInfo", [], ws);
  return (r.data && r.data.player_attr) || {};
}
const asList = (v) => (Array.isArray(v) ? v
  : (v && typeof v === "object" ? Object.values(v).filter((x) => x && typeof x === "object") : []));
async function bagOf(ws) {
  const r = await H.rpc("BagInfo", [], ws);
  const d = (r.data && (r.data.items || r.data.bag)) || [];
  return asList(d);
}
const itemAmount = (bag, id) => bag.filter((x) => Number(x.item_id) === Number(id))
  .reduce((a, x) => a + (Number(x.amount) || 0), 0);

async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  p.ws = ws;
  return ws;
}
const overridesOf = (ws) => (ws.messages || []).filter((m) => m.func_name === "GoodsOverride")
  .map((m) => m.data).reduce((a, d) => a.concat((d && d.goods) || []), []);

(async () => {
  try {
    fs.mkdirSync(path.dirname(WORK_EVENTS), { recursive: true });
    fs.copyFileSync(REAL_EVENTS, WORK_EVENTS);
    await H.prepare();
    await H.startMock({ GAME_EVENTS_FILE: WORK_EVENTS });
    await H.startAdmin({ GAME_EVENTS_FILE: WORK_EVENTS });
    await H.loginAdmin();

    const p = await H.playAs(1, "t147");

    // ================= (1) chưa ghi đè: không gửi gói thừa =================
    // J310: migration 020 tạo SẴN ghi đè gói 3008 ($800, chỉ sống bằng goods_override) ⇒ chưa sửa gì
    // thì Login chỉ gửi đúng dòng 3008, không dòng thừa nào khác.
    // J396: migration 021 tạo sẵn gói 3009 ($200) cùng cách ⇒ đúng 2 dòng 3008 + 3009.
    H.check("(1) chưa sửa gì: Login chỉ gửi ghi đè gói 3008 + 3009 có sẵn (không đẩy dữ liệu thừa)",
      JSON.stringify(overridesOf(p.ws).map((x) => Number(x.id)).sort()) === "[3008,3009]", "gói=" + JSON.stringify(overridesOf(p.ws).map((x) => x.id)));

    // ================= (2) admin sửa tên + quà thẻ 3101 =================
    const save = await H.api.post("/api/recharge/override", {
      goods_id: 3101, name: NEW_NAME, first_buy_stone: FIRST_BUY_STONE,
      drops: NEW_DROPS, daily: NEW_DAILY, reason: "T147: sửa tên + quà thẻ tháng",
    });
    H.check("(2) admin lưu tên + quà cho gói thẻ 3101 -> 200", save.status === 200 && Number(save.body.goods_id) === 3101,
      save.status + " " + JSON.stringify(save.body).slice(0, 200));

    const list = await H.api.get("/api/recharge");
    const pkg = ((list.body && list.body.packages) || []).find((x) => Number(x.id) === 3101) || {};
    H.check("(2) trang Nạp hiện TÊN đã sửa + dấu 'đã sửa'", pkg.name === NEW_NAME && pkg.edited === true,
      "name=" + pkg.name + " edited=" + pkg.edited);
    H.check("(2) trang Nạp hiện QUÀ đã sửa (thẻ tháng ×5 + vật phẩm ×7), không phải 30 ngày cũ",
      JSON.stringify((pkg.rewards || []).map((r) => [r.type, r.item_id, r.amount])) === JSON.stringify([[11, 0, 5], [1, 10, 7]]),
      JSON.stringify(pkg.rewards));
    H.check("(2) gói THẺ CẤP TAY ĐƯỢC (hết 'chưa model')", pkg.grantable === true && pkg.grant_note === null,
      "grantable=" + pkg.grantable + " note=" + pkg.grant_note);

    // ================= (3) Login gửi ghi đè cho client =================
    await relogin(p);
    const ov = overridesOf(p.ws).find((x) => Number(x.id) === 3101) || {};
    H.check("(3) Login gửi GoodsOverride: đúng tên + quà + quà ngày + task_type của thẻ",
      ov.name === NEW_NAME && Number(ov.task_type) === 0 &&
      JSON.stringify((ov.drops || []).map((d) => [d.type, d.amount])) === JSON.stringify([[11, 5], [1, 7]]) &&
      JSON.stringify((ov.daily || []).map((d) => [d.type, d.item_id, d.amount])) === JSON.stringify([[5, 0, 12345], [1, 10, 9]]) &&
      Number(ov.drops[0].first_buy_extra_stone) === FIRST_BUY_STONE,
      JSON.stringify(ov).slice(0, 300));

    // ================= (4) cấp tay gói thẻ =================
    const before = await attrOf(p.ws);
    const bagBefore = await bagOf(p.ws);
    const grant = await H.api.post("/api/recharge/grant", {
      package_id: 3101, character_id: p.characterId, reason: "T147: cấp tay thẻ đã sửa", first_buy: true,
    });
    H.check("(4) cấp tay gói THẺ không còn bị chặn ('chưa model')", grant.status === 200 && Number(grant.body.mail_id) > 0,
      grant.status + " " + JSON.stringify(grant.body).slice(0, 200));
    // Thư do Cấp tay tạo SAU khi đăng nhập: hòm thư RAM nạp lúc Login nên phải vào lại mới thấy thư.
    await relogin(p);
    const read = await H.rpc("ReadMessage", [Number(grant.body.mail_id)], p.ws);
    H.check("(4) nhận thư quà của gói thẻ -> không lỗi", !read.error, JSON.stringify(read.error || "").slice(0, 160));
    const a1 = await attrOf(p.ws);
    const b1 = await bagOf(p.ws);
    // J151: card_time giờ là HẠN TUYỆT ĐỐI (= max(now, hạn cũ) + số ngày), không còn là số ngày cộng dồn.
    H.check("(4) thẻ +5 ngày theo quà ĐÃ SỬA (config cũ 30 ngày)",
      Math.abs(Number(a1.card_time) - (Math.floor(Date.now() / 1000) + 5 * 86400)) <= 120,
      before.card_time + " -> " + a1.card_time);
    H.check("(4) vật phẩm 10 ×7 vào túi", itemAmount(b1, 10) - itemAmount(bagBefore, 10) === 7,
      itemAmount(bagBefore, 10) + " -> " + itemAmount(b1, 10));
    H.check("(4) kim cương nạp lần đầu theo ghi đè = 111", Number(a1.stone) - Number(before.stone) === FIRST_BUY_STONE,
      before.stone + " -> " + a1.stone);

    // ================= (5) quà NGÀY của thẻ =================
    const d0a = await attrOf(p.ws);
    const d0b = await bagOf(p.ws);
    const daily = await H.rpc("DailyTaskAward", [0], p.ws);
    H.check("(5) nhận quà ngày của thẻ tháng (type 0) -> không lỗi", !daily.error, JSON.stringify(daily.error || "").slice(0, 160));
    const d1a = await attrOf(p.ws);
    const d1b = await bagOf(p.ws);
    H.check("(5) quà ngày theo GHI ĐÈ: KC 12.345 (config cũ 2.000)",
      Number(d1a.stone) - Number(d0a.stone) === 12345, d0a.stone + " -> " + d1a.stone);
    H.check("(5) quà ngày theo GHI ĐÈ: vật phẩm 10 ×9",
      itemAmount(d1b, 10) - itemAmount(d0b, 10) === 9, itemAmount(d0b, 10) + " -> " + itemAmount(d1b, 10));

    // ================= (6) về mặc định =================
    const reset = await H.api.post("/api/recharge/override/reset", { goods_id: 3101, reason: "T147: trả về mặc định" });
    H.check("(6) 'Về mặc định' xoá ghi đè -> 200", reset.status === 200 && reset.body.reset === true,
      reset.status + " " + JSON.stringify(reset.body).slice(0, 160));
    const rows = await pg("SELECT goods_id FROM goods_override WHERE goods_id = $1", [3101]);
    H.check("(6) bảng goods_override không còn dòng 3101", rows.length === 0, "rows=" + rows.length);
    const list2 = await H.api.get("/api/recharge");
    const pkg2 = ((list2.body && list2.body.packages) || []).find((x) => Number(x.id) === 3101) || {};
    H.check("(6) danh sách về đúng cấu hình gốc ConfigData (tên 'Thẻ tháng', không còn dấu đã sửa)",
      pkg2.name === "Thẻ tháng" && pkg2.edited === false && pkg2.rewards.some((r) => Number(r.amount) === 30),
      "name=" + pkg2.name + " rewards=" + JSON.stringify(pkg2.rewards));
    await relogin(p);
    H.check("(6) Login lại KHÔNG còn ghi đè 3101 (client về dữ liệu gốc)",
      !overridesOf(p.ws).some((x) => Number(x.id) === 3101),
      JSON.stringify(overridesOf(p.ws).map((x) => x.id)));

    // ================= (7) bật/tắt sự kiện NẠP =================
    const evDoc = JSON.parse(fs.readFileSync(WORK_EVENTS, "utf8"));
    const typesOf = (e) => String(e.types === undefined ? "" : e.types).split(",").map(Number);
    const ev = (evDoc.events || []).find((e) => typesOf(e).some((t) => RECHARGE_TYPES.includes(t)));
    H.check("(7) lịch sự kiện có sự kiện NẠP để thử công tắc", !!ev, "id=" + (ev && ev.id));
    const evList = await H.api.get("/api/recharge/events");
    H.check("(7) trang Nạp liệt kê sự kiện NẠP qua đúng lịch sự kiện của game",
      evList.status === 200 && (evList.body.events || []).some((x) => Number(x.id) === Number(ev.id)),
      evList.status + " " + JSON.stringify((evList.body.events || []).map((x) => x.id)));
    const procOf = async () => {
      const r = await H.rpc("GetAllEventsProcess", [], p.ws);
      const row = ((r.data && r.data.process_list) || []).find((x) => Number(x.event_id) === Number(ev.id));
      return row ? row.process : null;
    };
    const seenBefore = (await H.rpc("GetAllEvents", [], p.ws)).data.events;
    const progressBefore = await procOf();
    H.check("(7) trước khi tắt: người chơi THẤY sự kiện nạp " + ev.id,
      JSON.stringify(seenBefore).includes('"' + ev.id + '"') || JSON.stringify(seenBefore).includes(String(ev.id)),
      "progress=" + progressBefore);

    const off = await H.api.post("/api/recharge/events/off", { id: ev.id, off: true });
    H.check("(7) tắt sự kiện -> 200 và file ghi `off: true`", off.status === 200 && off.body.off === true &&
      JSON.parse(fs.readFileSync(WORK_EVENTS, "utf8")).events.find((e) => Number(e.id) === Number(ev.id)).off === true,
      off.status + " " + JSON.stringify(off.body).slice(0, 120));
    let hidden = false;
    for (let i = 0; i < 40; i += 1) {
      const evs = (await H.rpc("GetAllEvents", [], p.ws)).data.events;
      hidden = !JSON.stringify(evs).includes(String(ev.id));
      if (hidden) break;
      await sleep(100);
    }
    H.check("(7) đang tắt: người chơi KHÔNG thấy sự kiện nạp ở lần mở danh sách sau", hidden, "hidden=" + hidden);

    const on = await H.api.post("/api/recharge/events/off", { id: ev.id, off: false });
    H.check("(7) bật lại -> 200 và file bỏ `off`", on.status === 200 && on.body.off === false, on.status + " " + JSON.stringify(on.body).slice(0, 120));
    let shown = false;
    for (let i = 0; i < 40; i += 1) {
      const evs = (await H.rpc("GetAllEvents", [], p.ws)).data.events;
      shown = JSON.stringify(evs).includes(String(ev.id));
      if (shown) break;
      await sleep(100);
    }
    H.check("(7) bật lại: người chơi thấy lại sự kiện nạp", shown, "shown=" + shown);
    H.check("(7) bật lại: TIẾN ĐỘ CŨ giữ nguyên", (await procOf()) === progressBefore,
      progressBefore + " -> " + (await procOf()));
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack ? e.stack : e));
    H.fail = (H.fail || 0) + 1;
  } finally {
    try { await H.finish(); } catch (e) { console.log("finish lỗi: " + e); process.exit(1); }
  }
})();
