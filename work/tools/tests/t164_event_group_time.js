// T164 — MỘT khung thời gian cho MỖI sự kiện (kind), admin sửa 1 chỗ rồi áp cho MỌI mốc.
//
// Gốc (ảnh người dùng 12/11): "3 Days Recharge" / "Weekly Recharge" hiện "Thời gian sự kiện"
// 2026.11.11 23:00 – 2026.11.12 22:59 (1 ngày) dù tên là 3 ngày / theo tuần; admin không có chỗ
// sửa khung CHUNG cho cả sự kiện, mỗi mốc ($10/$30/…) lại có ô thời gian riêng nên các mốc lệch giờ
// nhau và mỗi mốc thành một chu kỳ riêng.
//
// Kiểm:
//   (a) events_schema.groupTimeErrors: file thật = [] (mọi kind chung khung); một dòng cùng kind lệch
//       giờ ⇒ báo lỗi đúng kind. Dữ liệu mẫu: kind 1820 dài ĐÚNG 3 ngày, kind 1810 đúng 7 ngày, và
//       file vẫn hợp luật (SCHEMA.validate = 0 lỗi).
//   (b) GM lưu lịch có 1 dòng lệch giờ ⇒ 400, KHÔNG ghi file (đối chứng âm: master không có luật này).
//   (c) GM lưu khung 3 ngày / 7 ngày cho kind ⇒ 200; GetAllEvents (đường thật) trả MỌI mốc cùng
//       from_time/to_time, to_time - from_time = 3 ngày - 60 / 7 ngày - 60.
//   (d) người chơi đã nhận mốc $20, admin chỉ NỚI `to` ⇒ 200 (không cần xác nhận), "đã nhận" giữ
//       nguyên, nhận lại bị từ chối.
//   (e) admin dời giờ BẮT ĐẦU sang sau ⇒ 409 khi thiếu confirm_new_cycle; có confirm ⇒ 200 và chu kỳ
//       mới thật sự reset "đã nhận" (nhận lại được) — đúng lý do phải cảnh báo trước khi lưu.
//   (f) tĩnh t7b.js: có khối "Thời gian sự kiện" theo kind, dòng mốc KHÔNG còn ô cycle/from/to riêng.
//
// Cách chạy tay (cổng/schema riêng của job):
//   PGDATABASE=ninja_test MOCK_PORT=9164 node work/tools/tests/t164_event_group_time.js
const fs = require("fs");
const os = require("os");
const path = require("path");
const PORTS = require("../ports");
const { Harness, sql, sleep } = require("../t7b_harness");

const H = new Harness({
  schema: process.env.T164_SCHEMA || PORTS.schema("t164"),
  mockPort: PORTS.mockPort(164, "T164_MOCK_PORT"),
  adminPort: PORTS.adminPort(164, "T164_ADMIN_PORT"),
});

const SCHEMA = require("../../server/events_schema");
const REAL_FILE = path.join(__dirname, "../../server/data/events.json");
const T7B = path.join(__dirname, "../../admin/public/t7b.js");
const DAY = 86400;
const K3 = 1820;   // "3 Days Recharge"
const K7 = 1810;   // "Weekly Recharge"
const clone = (o) => JSON.parse(JSON.stringify(o));

const REAL = JSON.parse(fs.readFileSync(REAL_FILE, "utf8"));
const rowsOf = (doc, kind) => (doc.events || []).filter((e) => Number(e && e.kind) === Number(kind));

// Lịch THỬ = lịch thật + 2 mốc nữa của kind 1820 (đúng cách người dùng sẽ dựng: cùng khung giờ).
const DOC = clone(REAL);
const SH3 = (DOC.events || []).find((e) => Number(e.id) === 1820001);
const SH7 = (DOC.events || []).find((e) => Number(e.id) === 1810001);
const EV20 = { id: 1820090, kind: K3, types: 1, title: "3 Days Recharge;Nạp $20", content: "T164 mốc $20",
  conditions: "1,20", cycle: SH3.cycle, from: SH3.from, to: SH3.to, sort: 5,
  rewards: [{ type: 4, item_id: 0, amount: 300 }], why: "T164: mốc $20 để kiểm 'đã nhận' khi đổi giờ" };
const EV10 = { id: 1820091, kind: K3, types: 100, title: "3 Days Recharge;Nạp $10", content: "",
  conditions: "0", cycle: SH3.cycle, from: SH3.from, to: SH3.to, sort: 6, rewards: [],
  why: "T164: mốc thứ ba cùng kind" };
DOC.events.push(EV20, EV10);

const WORK_FILE = path.join(os.tmpdir(), "t164_events_" + process.pid + ".json");
fs.writeFileSync(WORK_FILE, JSON.stringify(DOC, null, 1) + "\n", "utf8");

const PKG = 916401;   // gói nạp $20 THẬT trong bảng của schema test (price_cents = 2000 ⇒ usd = 20)
const rsOf = (r) => String((r.body && (r.body.error || r.body.message)) || JSON.stringify(r.body || {})).slice(0, 200);

async function postEvents(events, extra) {
  return H.api.post("/api/cycle/events", Object.assign({
    events, reason: "T164: kiểm khung thời gian theo kind", reset_hour: DOC.reset_hour,
  }, extra || {}));
}
async function eventsOf(ws) {
  const r = await H.rpc("GetAllEvents", [], ws);
  const cards = (r.data || {}).events || {};
  return Object.keys(cards).reduce((a, k) => a.concat(cards[k] || []), []);
}
async function procOf(id, ws) {
  const r = await H.rpc("GetAllEventsProcess", [], ws);
  const row = ((r.data || {}).process_list || []).find((x) => Number(x.event_id) === Number(id));
  return row || {};
}
const attrOf = async (ws) => (await H.rpc("PlayerInfo", [], ws)).data.player_attr || {};
const stoneOf = async (ws) => Number((await attrOf(ws)).stone) || 0;

// Cấp gói $20 qua console (đúng đường hệ thống dùng) rồi chờ hàng đợi áp xong.
async function grant20(characterId) {
  const r = await H.api.post("/api/recharge/grant", { package_id: PKG, character_id: characterId, reason: "T164: nạp $20" });
  if (r.status !== 200) throw new Error("cấp gói $20 lỗi: " + rsOf(r));
  const re = (r.body || {}).recharge || {};
  for (let i = 0; re.pending_id && i < 100; i += 1) {
    const row = (await sql("SELECT status FROM admin_pending_changes WHERE id = $1", [Number(re.pending_id)], H.schema))[0];
    if (row && row.status !== "pending") break;
    await sleep(100);
  }
  return r.body;
}

(async () => {
  try {
    // ================= (a) luật nhóm giờ: hàm thuần + dữ liệu mẫu =================
    // Kiểm sự TỒN TẠI trước (bản cũ không có hàm này: các phép dưới phải ĐỎ chứ không được ném lỗi
    // làm cả test dừng — cần cho đối chứng âm trên commit trước J164).
    const hasFn = typeof SCHEMA.groupTimeErrors === "function";
    const gte = (doc) => (hasFn ? SCHEMA.groupTimeErrors(doc) : ["<bản này chưa có events_schema.groupTimeErrors>"]);
    H.check("(a) events_schema có groupTimeErrors(doc) (chỉ admin dùng, KHÔNG nằm trong validate)",
      hasFn && typeof SCHEMA.validate === "function", typeof SCHEMA.groupTimeErrors);
    const realErrs = gte(REAL);
    H.check("(a) groupTimeErrors(file thật) = [] — mọi dòng cùng kind chung một khung thời gian",
      Array.isArray(realErrs) && realErrs.length === 0, JSON.stringify(realErrs).slice(0, 200));
    H.check("(a) groupTimeErrors nhận cả dạng mảng thuần (writeEvents truyền gì cũng đúng)",
      gte(REAL.events).length === 0, "");

    const dev = clone(DOC);
    dev.events.find((e) => Number(e.id) === EV10.id).from += 60;
    dev.events.find((e) => Number(e.id) === EV10.id).to += 60;
    const devErrs = gte(dev);
    H.check("(a) một dòng cùng kind lệch giờ ⇒ báo lỗi đúng \"kind " + K3 + "\"",
      devErrs.length === 1 && devErrs[0].indexOf("kind " + K3) === 0, JSON.stringify(devErrs).slice(0, 220));

    const r3 = rowsOf(REAL, K3), r7 = rowsOf(REAL, K7);
    H.check("(a) dữ liệu mẫu: kind " + K3 + " \"3 Days Recharge\" dài ĐÚNG 3 ngày (to-from+60 = " + 3 * DAY + "s)",
      r3.length > 0 && r3.every((e) => Number(e.to) - Number(e.from) + 60 === 3 * DAY),
      r3.map((e) => e.id + ":" + (Number(e.to) - Number(e.from) + 60) / DAY + "d").join(","));
    H.check("(a) dữ liệu mẫu: kind " + K7 + " \"Weekly Recharge\" dài ĐÚNG 7 ngày",
      r7.length > 0 && r7.every((e) => Number(e.to) - Number(e.from) + 60 === 7 * DAY),
      r7.map((e) => e.id + ":" + (Number(e.to) - Number(e.from) + 60) / DAY + "d").join(","));
    const valErrs = SCHEMA.validate(REAL).errors;
    H.check("(a) file thật vẫn HỢP LUỆ (validate = 0 lỗi) sau khi sửa độ dài chu kỳ",
      valErrs.length === 0, valErrs.slice(0, 3).join("; "));

    // ================= dựng mock + console trên BẢN SAO =================
    await H.prepare();
    await sql(`INSERT INTO recharge_packages (id, name, price_cents, rewards, enabled)
               VALUES ($1, '$20.00 (T164)', 2000, $2::jsonb, true) ON CONFLICT (id) DO UPDATE SET price_cents = 2000`,
      [PKG, JSON.stringify({ category: 114, drops: [{ type: 5, target_id: 0, amount: 2000, first_buy_extra_stone: 0 }] })], H.schema);
    await H.startMock({ GAME_EVENTS_FILE: WORK_FILE });
    await H.startAdmin({ GAME_EVENTS_FILE: WORK_FILE });
    await H.loginAdmin();
    const player = await H.playAs(1, "t164");

    // ================= (b) GM lưu lịch lệch giờ ⇒ 400, không ghi =================
    const bytesBefore = fs.readFileSync(WORK_FILE);
    const badBody = clone(DOC).events;
    const badRow = badBody.find((e) => Number(e.id) === EV10.id);
    badRow.from += 60; badRow.to += 60;
    const rb = await postEvents(badBody);
    H.check("(b) lưu lịch có 1 dòng cùng kind lệch giờ ⇒ 400 (đối chứng âm: master trả 200)",
      rb.status === 400 && /kind "?1820/.test(rsOf(rb)), "HTTP " + rb.status + " " + rsOf(rb));
    H.check("(b) bị từ chối thì file trên đĩa KHÔNG đổi", fs.readFileSync(WORK_FILE).equals(bytesBefore), "");

    // ================= (c) GM lưu khung 3 ngày / 7 ngày cho kind ⇒ 200 =================
    const body3 = clone(DOC).events;
    for (const e of body3) {
      if (Number(e.kind) === K3) e.to = Number(e.from) + 3 * DAY - 60;
      if (Number(e.kind) === K7) e.to = Number(e.from) + 7 * DAY - 60;
    }
    const rc = await postEvents(body3);
    H.check("(c) GM lưu khung 3 ngày (kind " + K3 + ") / 7 ngày (kind " + K7 + ") ⇒ 200",
      rc.status === 200, "HTTP " + rc.status + " " + rsOf(rc));
    const evs = await eventsOf(player.ws);
    const g3 = evs.filter((e) => Number(e.kind) === K3), g7 = evs.filter((e) => Number(e.kind) === K7);
    H.check("(c) GetAllEvents: cả " + g3.length + " mốc kind " + K3 + " CHUNG from_time/to_time (một sự kiện, một khung)",
      g3.length >= 3 && g3.every((e) => e.from_time === g3[0].from_time && e.to_time === g3[0].to_time),
      JSON.stringify(g3.map((e) => e.id + "@" + e.from_time + "-" + e.to_time)).slice(0, 220));
    H.check("(c) GetAllEvents: kind " + K3 + " to_time - from_time = 3 ngày - 60 = " + (3 * DAY - 60) + "s",
      !!g3.length && g3[0].to_time - g3[0].from_time === 3 * DAY - 60,
      g3.length ? String(g3[0].to_time - g3[0].from_time) : "không có dòng");
    H.check("(c) GetAllEvents: kind " + K7 + " to_time - from_time = 7 ngày - 60 = " + (7 * DAY - 60) + "s",
      !!g7.length && g7[0].to_time - g7[0].from_time === 7 * DAY - 60,
      g7.length ? String(g7[0].to_time - g7[0].from_time) : "không có dòng");

    // ================= (d) đã nhận mốc $20, admin chỉ NỚI `to` =================
    await grant20(player.characterId);
    const p20 = await procOf(EV20.id, player.ws);
    H.check("(d) nạp $20 ⇒ tiến độ mốc $20 = 20 (đọc sổ nạp trong khung 3 ngày)", Number(p20.process) === 20, JSON.stringify(p20));
    const s0 = await stoneOf(player.ws);
    const claim1 = await H.rpc("ReceivedEventAward", [0, EV20.id], player.ws);
    H.check("(d) nhận mốc $20 THÀNH CÔNG", !claim1.error, JSON.stringify(claim1.error || "ok").slice(0, 160));
    const s1 = await stoneOf(player.ws);
    H.check("(d) quà trao đúng 300 kim cương", s1 - s0 === 300, "KC " + s0 + "→" + s1);

    const body4 = clone(body3);
    for (const e of body4) if (Number(e.kind) === K3) e.to = Number(e.from) + 6 * DAY - 60;
    const rd = await postEvents(body4);
    H.check("(d) chỉ nới `to` (giữ `from`) ⇒ 200, KHÔNG đòi confirm_new_cycle (không reset chu kỳ)",
      rd.status === 200, "HTTP " + rd.status + " " + rsOf(rd));
    const p20b = await procOf(EV20.id, player.ws);
    H.check("(d) sau khi nới `to`: mốc $20 vẫn \"đã nhận\" (has_received = 1)",
      Number(p20b.has_received) === 1 && Number(p20b.process) === 20, JSON.stringify(p20b));
    const s2 = await stoneOf(player.ws);
    const claim2 = await H.rpc("ReceivedEventAward", [0, EV20.id], player.ws);
    H.check("(d) nhận lại mốc $20 = BỊ TỪ CHỐI, không trao thêm (đối chứng âm chống nhận 2 lần)",
      !!claim2.error && (await stoneOf(player.ws)) === s2, JSON.stringify(claim2.error || "không có lỗi!"));

    // ================= (e) dời giờ BẮT ĐẦU sang sau =================
    const body5 = clone(body4);
    // 23/11: trước là from+2 ngày ⇒ chu kỳ mới có thể SỚM hơn mốc người chơi đã ghi ở (c) (mốc theo khung 3 ngày,
    // (d) nới `to` làm cửa sổ hiện tại lùi lại) ⇒ đỏ tuỳ ngày chạy. Lấy đúng phút hiện tại: cửa sổ mới luôn muộn
    // hơn mọi cửa sổ/mốc trước (chỉ trùng nếu chạy đúng phút 23:00 đầu chu kỳ).
    const fromE = Math.floor(Date.now() / 60000) * 60;
    for (const e of body5) if (Number(e.kind) === K3) { e.from = fromE; e.to = fromE + 3 * DAY - 60; }
    const re1 = await postEvents(body5);
    H.check("(e) dời giờ bắt đầu sang sau, thiếu xác nhận ⇒ 409 và nói rõ confirm_new_cycle",
      re1.status === 409 && /confirm_new_cycle/.test(rsOf(re1)), "HTTP " + re1.status + " " + rsOf(re1));
    H.check("(e) 409 thì file trên đĩa vẫn là khung CŨ (không ghi nửa vời)",
      JSON.parse(fs.readFileSync(WORK_FILE, "utf8")).events.find((e) => Number(e.id) === SH3.id).from === Number(SH3.from), "");
    const re2 = await postEvents(body5, { confirm_new_cycle: true });
    H.check("(e) đã xác nhận (confirm_new_cycle: true) ⇒ 200", re2.status === 200, "HTTP " + re2.status + " " + rsOf(re2));
    const p20c = await procOf(EV20.id, player.ws);
    H.check("(e) sang chu kỳ mới: \"đã nhận\" về 0 (đúng cảnh báo \"nhận lại quà được\")",
      Number(p20c.has_received) === 0, JSON.stringify(p20c));
    const s3 = await stoneOf(player.ws);
    const claim3 = await H.rpc("ReceivedEventAward", [0, EV20.id], player.ws);
    H.check("(e) chu kỳ mới nhận lại được, KC +300 (lý do phải cảnh báo trước khi lưu)",
      !claim3.error && (await stoneOf(player.ws)) - s3 === 300,
      JSON.stringify(claim3.error || ("KC " + s3 + "→" + (await stoneOf(player.ws)))));

    // ================= (g) cùng from, chỉ đổi `to` làm độ dài chu kỳ đổi ⇒ cửa sổ đang chạy có thể nhảy sang sau =================
    // Số: F = bây giờ − 10 ngày. Cũ: chu kỳ 7 ngày ⇒ cửa sổ đang chạy bắt đầu F+7d. Mới: chu kỳ 3 ngày ⇒ F+9d (> F+7d) ⇒ 409.
    const nowG = Math.floor(Date.now() / 1000);
    const F = nowG - 10 * DAY;
    const body6 = clone(body5);
    for (const e of body6) if (Number(e.kind) === K3) { e.from = F; e.to = F + 7 * DAY - 60; }
    const rg0 = await postEvents(body6, { confirm_new_cycle: true });
    H.check("(g) chuẩn bị: K3 đặt from = bây giờ − 10 ngày, chu kỳ 7 ngày ⇒ 200", rg0.status === 200, "HTTP " + rg0.status + " " + rsOf(rg0));
    const body7 = clone(body6);
    for (const e of body7) if (Number(e.kind) === K3) e.to = Number(e.from) + 3 * DAY - 60;   // from giữ nguyên, chỉ đổi to
    const wOld = SCHEMA.windowOf(body6.find((e) => Number(e.kind) === K3), nowG).from;
    const wNew = SCHEMA.windowOf(body7.find((e) => Number(e.kind) === K3), nowG).from;
    console.log("(g) windowOf.from cũ = F+" + (wOld - F) / DAY + "d, mới = F+" + (wNew - F) / DAY + "d");
    const rg1 = await postEvents(body7);
    H.check("(g) cùng from, đổi to 7→3 ngày làm windowOf.from tăng (F+7d → F+9d) ⇒ 409 thiếu confirm_new_cycle",
      wNew > wOld && rg1.status === 409 && /confirm_new_cycle/.test(rsOf(rg1)), "HTTP " + rg1.status + " " + rsOf(rg1));
    const rg2 = await postEvents(body7, { confirm_new_cycle: true });
    H.check("(g) có confirm_new_cycle: true ⇒ 200", rg2.status === 200, "HTTP " + rg2.status + " " + rsOf(rg2));

    // ================= (f) tĩnh: trang Chu kỳ sửa thời gian ở MỘT chỗ / kind =================
    const src = fs.readFileSync(T7B, "utf8");
    H.check("(f) t7b.js có khối \"Thời gian sự kiện\" riêng cho từng kind (data-kt + kt-cycle/kt-from/kt-to)",
      src.indexOf("Thời gian sự kiện") > 0 && src.indexOf("data-kt=") > 0 &&
      src.indexOf("kt-cycle") > 0 && src.indexOf("kt-from") > 0 && src.indexOf("kt-to") > 0, "");
    H.check("(f) dòng mốc KHÔNG còn ô chu kỳ/bắt đầu/kết thúc riêng (cyc-cycle / cyc-from / cyc-to)",
      src.indexOf("cyc-cycle") < 0 && src.indexOf("cyc-from") < 0 && src.indexOf("cyc-to") < 0, "");
    H.check("(f) có cảnh báo đỏ + ô xác nhận chu kỳ mới, và gửi confirm_new_cycle khi đã tích",
      src.indexOf("cycNewCycleWarn") > 0 && src.indexOf("cycNewCycleKinds") > 0 &&
      src.indexOf("refreshNewCycle") > 0 && src.indexOf("confirm_new_cycle") > 0, "");

    await H.finish();
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
