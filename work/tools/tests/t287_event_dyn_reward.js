// J287 — màn SỬA SỰ KIỆN của console cho gắn KHUNG/AVATAR ĐỘNG làm quà.
// Người dùng 17/11 (ảnh lỗi): thêm quà "Vật phẩm · Khung động TOP NẠP #903" cho dòng 184010 ⇒ lưu báo
//   "Lịch sự kiện không hợp lệ: sự kiện #409 (id 184010): phần thưởng #8: id 903 không có trong
//    ConfigData.item (không bịa id)".
// Luật (work/tools/dsh/prompts/J287_event_dyn_reward.txt): id động (work/server/lb_ids.js) KHÔNG phải
// vật phẩm ConfigData ⇒ không được nằm trong `rewards` (ô quà client là ô trống). Console coi DÒNG QUÀ
// chứa id động là cách GM nhập rồi TÁCH thành `grant_frame` (khung, J283) / `grant_head` (avatar, mới)
// của chính dòng sự kiện; nhận thưởng ⇒ state.ownDynamic mở VĨNH VIỄN, không vào túi.
//
// Kiểm:
//   (a) tĩnh: rewards chứa 903/9004 ⇒ lỗi CHỈ ĐÚNG trường cần dùng (grant_frame/grant_head);
//       grant_frame 903 / grant_head 9004 hợp lệ; grant_head 901/9005 bị từ chối; thư/giftcode vẫn chặn.
//   (b) HTTP console: lưu sự kiện có dòng quà 903 + 9004 ⇒ 200 (bản master trả 400 = đỏ), FILE ghi ra
//       có grant_frame/grant_head, KHÔNG còn id động trong rewards, `content` có câu "… (vĩnh viễn)";
//       dòng không đụng tới giữ nguyên từng byte JSON.
//   (c) đối chứng âm: hai khung trong MỘT dòng ⇒ 400 lời rõ, file không đổi.
//   (d) mở lại trang Chu kỳ (GET /api/cycle) ⇒ khung/avatar hiện LẠI thành dòng quà, không có trường
//       grant_* (xoá dòng quà = bỏ quà, không bị trường cũ giữ lại).
//   (e) nhận thưởng THẬT qua WS: lb_owned.frames có 903 / heads có 9004, TÚI KHÔNG có 903.
//   (f) bật/tắt sự kiện nạp vẫn giữ khung/avatar đã cấu hình.
//
// Cách chạy tay: PGDATABASE=ninja_test MOCK_PORT=53931 node work/tools/tests/t287_event_dyn_reward.js
const fs = require("fs");
const os = require("os");
const path = require("path");
const PORTS = require("../ports");

const ROOT = path.join(__dirname, "../..");
const SCHEMA = require(path.join(ROOT, "server/events_schema"));
const LB = require(path.join(ROOT, "server/lb_ids"));
const REW = require(path.join(ROOT, "admin/lib/rewards"));
const REAL_FILE = path.join(ROOT, "server/data/events.json");
const clone = (o) => JSON.parse(JSON.stringify(o));
const FRAME = 903, HEAD = 9004, TARGET = 184010, NEW = 184099;

// BASE = lịch HỢP LUỆ để mock nạp được; INPUT = đúng thứ console gửi lên khi GM thêm dòng quà id động.
const BASE = clone(JSON.parse(fs.readFileSync(REAL_FILE, "utf8")));
const NOW = Math.floor(Date.now() / 1000);
// Sự kiện kind 1840 phải nằm TRONG cửa sổ đang chạy để nhận thưởng được: bản sao /tmp đặt khung quanh
// hiện tại cho CẢ NHÓM (events_schema.groupTimeErrors đòi mọi dòng cùng kind chung cycle/from/to).
const FROM = NOW - 3600, TO = NOW + 3600;
for (const e of BASE.events) if (Number(e.kind) === 1840) Object.assign(e, { cycle: "forever", from: FROM, to: TO });
BASE.events.push({
  id: NEW, kind: 1840, types: 5, title: "Nạp Mỗi Ngày;T287 thử khung", content: "T287: mốc thử nhận khung",
  conditions: "0", cycle: "forever", from: FROM, to: TO, sort: 99,
  rewards: [{ type: 4, item_id: 0, amount: 7 }], why: "T287: dòng thử để nhận thưởng",
});
const UNTOUCHED_JSON = JSON.stringify(BASE.events.find((e) => Number(e.id) === 184001));
// GM thêm quà "Khung động TOP NẠP #903" + "Avatar động Naruto Cửu Vĩ #9004" vào hai dòng.
const INPUT = clone(BASE);
const addDyn = (id) => {
  const e = INPUT.events.find((x) => Number(x.id) === Number(id));
  e.rewards = (e.rewards || []).concat([{ type: 1, item_id: FRAME, amount: 1 }, { type: 1, item_id: HEAD, amount: 1 }]);
};
addDyn(TARGET); addDyn(NEW);

const WORK_FILE = path.join(os.tmpdir(), "t287_events_" + process.pid + ".json");
fs.writeFileSync(WORK_FILE, JSON.stringify(BASE, null, 1) + "\n", "utf8");
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({
  schema: process.env.T287_SCHEMA || PORTS.schema("j287", "T287_SCHEMA"),
  mockPort: PORTS.mockPort(21, "T287_MOCK_PORT"),
  adminPort: PORTS.adminPort(21, "T287_ADMIN_PORT"),
});
const readWork = () => JSON.parse(fs.readFileSync(WORK_FILE, "utf8"));
const rowOf = (id, doc) => (doc || readWork()).events.find((e) => Number(e.id) === Number(id)) || {};
const rsOf = (r) => String((r.body && (r.body.error || r.body.message)) || JSON.stringify(r.body || {})).slice(0, 240);
const postEvents = (events, extra) => H.api.post("/api/cycle/events",
  Object.assign({ events, reason: "T287: gắn khung/avatar động vào quà sự kiện", reset_hour: BASE.reset_hour }, extra || {}));

(async () => {
  try {
    // ================= (a) luật tĩnh (không cần DB/cổng) =================
    const withReward = (id) => {
      const d = clone(BASE);
      const e = d.events.find((x) => Number(x.id) === TARGET);
      delete e.grant_frame; delete e.grant_head;
      e.rewards = [{ type: 1, item_id: id, amount: 1 }];
      return SCHEMA.validate(d).errors;
    };
    // J288: id động nằm THẲNG trong rewards là HỢP LỆ (để Game vẽ hình khung trong mục quà sự kiện) —
    // đây chính là điều người dùng 17/11 cần; J287 (bản trước) từ chối = đỏ.
    const err903 = withReward(FRAME).filter((x) => /phần thưởng/.test(x));
    H.check("(a) quà #903 trong rewards ⇒ HỢP LỆ (Game vẽ hình khung, không còn lỗi ConfigData.item)",
      err903.length === 0, err903[0]);
    const err9004 = withReward(HEAD).filter((x) => /phần thưởng/.test(x));
    H.check("(a) quà #9004 (avatar động) trong rewards ⇒ HỢP LỆ", err9004.length === 0, err9004[0]);
    const amount2 = clone(BASE);
    amount2.events.find((x) => Number(x.id) === TARGET).rewards = [{ type: 1, item_id: FRAME, amount: 2 }];
    const amount2Err = SCHEMA.validate(amount2).errors.filter((x) => /amount phải là 1/.test(x));
    H.check("(a) khung động ×2 bị từ chối (quyền sở hữu vĩnh viễn, không nhân bản)", amount2Err.length === 1, amount2Err[0]);
    const errUnknown = withReward(950).filter((x) => /phần thưởng/.test(x));
    H.check("(a) #950 (dải khung nhưng không có trong bảng client) ⇒ lỗi nói rõ bảng khung", errUnknown.length === 1 && /901\.\.903/.test(errUnknown[0]), errUnknown[0]);
    const okBoth = clone(BASE);
    okBoth.events.find((x) => Number(x.id) === TARGET).grant_head = HEAD;
    H.check("(a) grant_frame 903 + grant_head 9004 trên một dòng ⇒ 0 lỗi", SCHEMA.validate(okBoth).errors.length === 0,
      SCHEMA.validate(okBoth).errors.slice(0, 2).join("; "));
    const badHead = clone(okBoth);
    badHead.events.find((x) => Number(x.id) === TARGET).grant_head = 901;
    const badHeadErr = SCHEMA.validate(badHead).errors.filter((x) => /grant_head/.test(x));
    H.check("(a) grant_head 901 (khung, không phải avatar) bị từ chối", badHeadErr.length === 1, badHeadErr[0]);
    // 23/11: J366 thêm khung động 904 (Băng Vương, quà top 3 Đua Tuyết) ⇒ 8 mục. 24/11 J399: + khung 905..908 ⇒ 12 mục. 29/11 J425d: + 909/910 (Cây Thông) ⇒ 14.
    H.check("(a) lb_ids có bảng khung 901..910 + avatar 9001..9004, isLbId(910)/isLbId(9004)",
      LB.isLbId(903) && LB.isLbId(910) && LB.isLbId(9004) && !LB.isLbId(9005) && LB.LIST.length === 14, JSON.stringify(LB.LIST));
    const mail = REW.normalize([{ type: 1, item_id: FRAME, amount: 1 }]);
    H.check("(a) thư/giftcode VẪN CHẶN #903 như J286 (ảnh ô quà MailReward không guard)", !!mail.error && /Tài khoản/.test(mail.error), String(mail.error).slice(0, 110));

    // ================= (b) lưu qua HTTP console =================
    await H.prepare();
    await H.startMock({ GAME_EVENTS_FILE: WORK_FILE });
    await H.startAdmin({ GAME_EVENTS_FILE: WORK_FILE });
    await H.loginAdmin();
    const player = await H.playAs(1, "t287");
    const input = clone(INPUT).events;
    const rb = await postEvents(input);
    H.check("(b) GM lưu dòng có quà #903 + #9004 ⇒ 200 (bản master trả 400 \"không có trong ConfigData.item\")",
      rb.status === 200, "HTTP " + rb.status + " " + rsOf(rb));
    const after = readWork();
    const r800 = rowOf(TARGET, after), rNew = rowOf(NEW, after);
    H.check("(b) file: dòng " + TARGET + " có grant_frame 903 + grant_head 9004",
      Number(r800.grant_frame) === FRAME && Number(r800.grant_head) === HEAD, JSON.stringify({ f: r800.grant_frame, h: r800.grant_head }));
    H.check("(b) file: rewards GIỮ dòng #903 + #9004 (Game vẽ hình khung trong mục quà)",
      r800.rewards.some((r) => Number(r.item_id) === FRAME && Number(r.amount) === 1) &&
      r800.rewards.some((r) => Number(r.item_id) === HEAD && Number(r.amount) === 1),
      JSON.stringify(r800.rewards.map((r) => r.item_id)));
    H.check("(b) file: content có câu \"+ Khung động TOP NẠP (vĩnh viễn)\" và \"+ Avatar động Naruto Cửu Vĩ (vĩnh viễn)\"",
      String(r800.content).indexOf("+ Khung động TOP NẠP (vĩnh viễn)") >= 0 &&
      String(r800.content).indexOf("+ Avatar động Naruto Cửu Vĩ (vĩnh viễn)") >= 0, String(r800.content).slice(-150));
    H.check("(b) dòng thử " + NEW + " có grant_* và 3 dòng quà (kim cương + khung + avatar)",
      Number(rNew.grant_frame) === FRAME && Number(rNew.grant_head) === HEAD && rNew.rewards.length === 3,
      JSON.stringify({ f: rNew.grant_frame, h: rNew.grant_head, rw: rNew.rewards }));
    H.check("(b) dòng KHÔNG đụng tới (#184001) giữ nguyên từng byte JSON", JSON.stringify(rowOf(184001, after)) === UNTOUCHED_JSON, "");
    const changed = ((rb.body || {}).changes || []).filter((c) => Number(c.id) === TARGET)[0] || {};
    H.check("(b) nhật ký/xem trước có trường grant_frame + grant_head của dòng " + TARGET,
      ["grant_frame", "grant_head"].every((f) => (changed.fields || []).indexOf(f) >= 0), JSON.stringify(changed.fields));

    // ================= (c) đối chứng âm: id không có thật / số lượng sai =================
    const bytes = fs.readFileSync(WORK_FILE);
    const bad = clone(after).events;
    bad.find((e) => Number(e.id) === TARGET).rewards = [{ type: 1, item_id: 950, amount: 1 }];
    const rbad = await postEvents(bad, { confirm_new_cycle: true });
    H.check("(c) id 950 (dải khung nhưng client không có ảnh) ⇒ 400, không ghi file",
      rbad.status === 400 && /901\.\.903/.test(rsOf(rbad)) && fs.readFileSync(WORK_FILE).equals(bytes),
      "HTTP " + rbad.status + " " + rsOf(rbad));
    const bad2 = clone(after).events;
    bad2.find((e) => Number(e.id) === TARGET).rewards = [{ type: 1, item_id: FRAME, amount: 3 }];
    const rbad2 = await postEvents(bad2, { confirm_new_cycle: true });
    const r800b = rowOf(TARGET, readWork()).rewards.filter((r) => Number(r.item_id) === FRAME);
    H.check("(c) khung động amount=3 ⇒ console chuẩn hoá về 1 (quyền sở hữu không nhân bản), lưu 200",
      rbad2.status === 200 && r800b.length === 1 && Number(r800b[0].amount) === 1,
      "HTTP " + rbad2.status + " " + JSON.stringify(r800b));

    // ================= (d) mở lại trang Chu kỳ =================
    const ov = await H.api.get("/api/cycle");
    const ovRow = ((ov.body || {}).events || []).find((e) => Number(e.id) === TARGET) || {};
    H.check("(d) GET /api/cycle: quà #903 + #9004 hiện LẠI thành dòng quà (sửa/xoá được)",
      (ovRow.rewards || []).some((r) => Number(r.item_id) === FRAME) && (ovRow.rewards || []).some((r) => Number(r.item_id) === HEAD),
      JSON.stringify((ovRow.rewards || []).map((r) => r.item_id)));
    H.check("(d) GET /api/cycle: KHÔNG trả trường grant_* (xoá dòng quà = bỏ quà, không bị trường cũ giữ lại)",
      ovRow.grant_frame === undefined && ovRow.grant_head === undefined, JSON.stringify({ f: ovRow.grant_frame, h: ovRow.grant_head }));

    // ================= (e) nhận thưởng THẬT ⇒ mở vĩnh viễn, KHÔNG vào túi =================
    for (let i = 0; i < 60; i += 1) {
      const all = await H.rpc("GetAllEvents", [], player.ws);
      const ids = Object.keys((all.data || {}).events || {}).reduce((a, k) => a.concat((all.data.events[k] || []).map((x) => Number(x.id))), []);
      if (ids.indexOf(NEW) >= 0) break;
      await H.sleep(150);
    }
    const attr0 = ((await H.rpc("PlayerInfo", [], player.ws)).data || {}).player_attr || {};
    const s0 = Number(attr0.stone) || 0;
    const cr = await H.rpc("ReceivedEventAward", [0, NEW], player.ws);
    H.check("(e) nhận dòng thử " + NEW + " THÀNH CÔNG (không lỗi activityMissing/ngoài khung)", !cr.error, JSON.stringify(cr.error || "ok").slice(0, 160));
    const attr1 = ((await H.rpc("PlayerInfo", [], player.ws)).data || {}).player_attr || {};
    const lb1 = attr1.lb_owned || {};
    H.check("(e) attr.lb_owned.frames có 903 / heads có 9004 (client thấy khung/avatar ở màn Đổi)",
      (lb1.frames || []).indexOf(FRAME) >= 0 && (lb1.heads || []).indexOf(HEAD) >= 0, JSON.stringify(lb1));
    H.check("(e) quà tiền vẫn trao bình thường (kim cương +7)", (Number(attr1.stone) || 0) - s0 === 7, "KC " + s0 + "→" + attr1.stone);
    const items = ((await sql("SELECT data->'items' AS items FROM characters WHERE id = $1", [player.characterId], H.schema))[0] || {}).items || {};
    H.check("(e) TÚI KHÔNG có dòng 903/9004 (id động = quyền sở hữu, không phải vật phẩm)",
      items[FRAME] === undefined && items[HEAD] === undefined, JSON.stringify({ 903: items[FRAME], 9004: items[HEAD] }));

    // ================= (f) bật/tắt sự kiện nạp giữ khung/avatar =================
    const off = await H.api.post("/api/recharge/events/off", { id: TARGET, off: true, reason: "T287: kiểm bật/tắt" });
    const r800off = rowOf(TARGET, readWork());
    H.check("(f) bật/tắt sự kiện nạp #" + TARGET + " ⇒ 200 và VẪN giữ grant_frame 903 + grant_head 9004",
      off.status === 200 && Number(r800off.grant_frame) === FRAME && Number(r800off.grant_head) === HEAD,
      "HTTP " + off.status + " " + JSON.stringify({ f: r800off.grant_frame, h: r800off.grant_head }));

    // ================= (g) CLIENT: ô quà vẽ được hình khung động (J288) =================
    const clientDir = path.join(ROOT, "client/src");
    const actJs = fs.readFileSync(path.join(clientDir, "baseModel/Activity.js"), "utf8");
    const itemJs = fs.readFileSync(path.join(clientDir, "modules/active/ActiveItem.js"), "utf8");
    const playerJs = fs.readFileSync(path.join(clientDir, "baseModel/Player.js"), "utf8");
    H.check("(g) Activity.getItemIcon: id động ⇒ ảnh alias của LbReward (ensure + #alias)",
      /Activity\.lbCfgOf/.test(actJs) && /LbReward\.ensure\(lbc\.kind, lbc\.id\)/.test(actJs) && /"#" \+ lbc\.alias/.test(actJs), "");
    H.check("(g) Activity.getRewardName: id động ⇒ \"Khung động …\" / \"Avatar động …\"",
      /Activity\.lbName\(Activity\.lbCfgOf\(id\)\)/.test(actJs) && /Khung động /.test(actJs), "");
    H.check("(g) ActiveItem: TYPE_ITEM thiếu Config.item ⇒ dùng Activity.getItemIcon + thu ảnh vừa ô",
      /var lbIcon = Activity\.getItemIcon\(data, "active"\)/.test(itemJs) && /lbFit/.test(itemJs) && /setScale\(lbFit \|\| 0\.7\)/.test(itemJs), "");
    H.check("(g) ActiveItem: bấm ô id động KHÔNG đọc Config.item[id].name (guard popup)",
      /if\(!item\)[ \t]*\/\/ J288[^\n]*\n\s*return;/.test(itemJs), "");
    H.check("(g) alias ảnh khung 903 có thật trong LbReward.CFG (client)",
      playerJs.indexOf('alias: "item_903.png"') >= 0 && playerJs.indexOf('alias: "head_9004.jpg"') >= 0, "");
    // J288 — ĐÚNG LỖI NGƯỜI DÙNG: dải ô quà của màn Hoạt động vẽ bằng Activity.getImage (KHÔNG phải
    // ActiveItem): hàm đó `return null` khi thiếu Config.item[id] ⇒ trước J288 ô khung biến mất.
    H.check("(g) Activity.getImage: id động ⇒ vẽ bằng Activity.getItemIcon + thu về cỡ ô (không bỏ ô)",
      /var lbFile = Activity\.getItemIcon\(data, "active"\)/.test(actJs) && /img\.setScale\(Math\.min\(0\.5, 60 \/ Math\.max\(img\.width/.test(actJs), "");
    const stripJs = fs.readFileSync(path.join(clientDir, "modules/active/ActivityItemRender.js"), "utf8");
    H.check("(g) dải quà web: KHÔNG dùng ccui.ScrollView + SCISSOR khi dòng >7 quà (thu nhỏ cho vừa khung)",
      /if \(!cc\.sys\.isNative\)\s*\n\s*scale = Math\.min\(scale, scroll_W \/ Math\.max\(contentW, 1\)\)/.test(stripJs), "");
    const mailJs = fs.readFileSync(path.join(clientDir, "modules/mailbox/MailReward.js"), "utf8");
    H.check("(g) thư CHƯA sửa (không dùng getItemIcon/lbCfgOf) ⇒ J286 vẫn phải chặn id động ở thư/giftcode",
      !/Activity\.getItemIcon|lbCfgOf/.test(mailJs) && /item\.icon_id/.test(mailJs), "");
    let clientSyntax = true, synErr = "";
    try { new Function(actJs); new Function(itemJs); new Function(stripJs); } catch (e) { clientSyntax = false; synErr = e.message; }
    H.check("(g) 2 file client sửa đổi đúng cú pháp (ES5 parse)", clientSyntax, synErr);
  } catch (e) {
    console.log("FAIL  test dừng vì exception: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" ") : e));
    H.fail += 1; H.failures.push("exception: " + (e && e.message));
  } finally {
    try { fs.unlinkSync(WORK_FILE); } catch (e) { /* không có */ }
    await H.finish();
  }
})();
