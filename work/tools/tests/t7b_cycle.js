// T7b — trang "Chu kỳ" nối thật vào file lịch sự kiện của game (work/server/data/events.json).
//
// Kiểm đúng yêu cầu TASKS_NEXT (T7b): xem/sửa sự kiện (tên, kind, types, mốc, thưởng, chu kỳ) -> ghi
// file an toàn (tmp + rename, kiểm luật trước khi ghi, nhật ký GM) -> game áp dụng KHÔNG cần restart ->
// người chơi thấy thưởng mới trong GetAllEvents và nhận ĐÚNG thưởng mới.
//
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7b_cycle.js
// Cô lập: schema riêng (mặc định j9b_cycle), mock 8917, console 8918, và một BẢN SAO của events.json
// trong work/tools/reports/T7b/ — test không bao giờ ghi vào file lịch sự kiện của game.
const fs = require("fs");
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({ schema: PORTS.schema("cycle", process.env.T7B_SCHEMA), mockPort: PORTS.mockPort(4, "T7B_MOCK_PORT"), adminPort: PORTS.adminPort(4, "T7B_ADMIN_PORT") });
const pg = (text, params) => sql(text, params, H.schema);

const REAL_FILE = path.join(__dirname, "../../server/data/events.json");
const WORK_FILE = path.join(__dirname, "../reports/T7b/cycle_events_work.json");
// Số sự kiện trong file THẬT: đếm động (T7b/T3q4 thêm sự kiện vào data/events.json — hard-code 10
// làm test đỏ dù dữ liệu đúng).
const REAL_COUNT = (JSON.parse(fs.readFileSync(REAL_FILE, "utf8")).events || []).length;
const writeFile = (doc) => fs.writeFileSync(WORK_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
const readFile = () => JSON.parse(fs.readFileSync(WORK_FILE, "utf8"));
const itemStr = (events, id) => {
  for (const card of Object.keys(events || {})) {
    const hit = (events[card] || []).find((e) => Number(e.id) === Number(id));
    if (hit) return hit;
  }
  return null;
};

(async () => {
  try {
    fs.mkdirSync(path.dirname(WORK_FILE), { recursive: true });
    fs.copyFileSync(REAL_FILE, WORK_FILE);           // bản sao của file thật, test sửa trên bản sao
    await H.prepare();
    await H.startAdmin({ GAME_EVENTS_FILE: WORK_FILE });
    await H.startMock({ GAME_EVENTS_FILE: WORK_FILE });
    await H.loginAdmin();

    // ================= 1. đọc file thật =================
    const cyc = await H.api.get("/api/cycle");
    H.check("Chu kỳ: đọc file lịch sự kiện của game (present, đủ " + REAL_COUNT + " sự kiện, hợp luật)",
      cyc.status === 200 && cyc.body.events_file.present === true && cyc.body.events_file.count === REAL_COUNT &&
      (cyc.body.events_file.errors || []).length === 0 && cyc.body.events_file.path === WORK_FILE,
      "count=" + (cyc.body.events_file && cyc.body.events_file.count) + " errors=" + JSON.stringify(cyc.body.events_file && cyc.body.events_file.errors));
    const m = cyc.body.schema;
    H.check("Chu kỳ: trang có ô chọn kind theo 5 thẻ (4 nhóm ACTIVITI_TITLE + thẻ 99), types, chu kỳ, loại quà",
      m && m.cards.length === 5 && m.kinds.length === 54 && m.types.length >= 20 && m.cycles.length >= 3 && m.reward_types.length >= 8,
      "cards=" + (m && m.cards.length) + " kinds=" + (m && m.kinds.length) + " types=" + (m && m.types.length) + " cycles=" + (m && m.cycles.length));
    // Sự kiện dùng trong bài kiểm: 7D Login Day 1 (types 7 — tiến độ = số ngày đã đăng nhập, nên sau
    // Login là đủ mốc; T12b đổi nội dung sang ảnh game thật nên id/kind/types khác bản cũ 9301).
    const EV_ID = 108001, EV_TYPES = 7;
    const ev9301 = cyc.body.events.find((e) => Number(e.id) === EV_ID);
    H.check("Chu kỳ: sự kiện hiện đúng trường người chơi thấy (title/kind/types/conditions/rewards/cycle/from/to)",
      !!ev9301 && typeof ev9301.title === "string" && Number(ev9301.kind) === 1080 && Number(ev9301.types) === EV_TYPES &&
      String(ev9301.conditions) === "1,1" && Array.isArray(ev9301.rewards) && ev9301.rewards.length === 2 &&
      ev9301.cycle === "week" && Number(ev9301.from) > 0 && Number(ev9301.to) > Number(ev9301.from),
      JSON.stringify(ev9301).slice(0, 200));

    // ================= 2. người chơi thấy lịch hiện tại =================
    const player = await H.playAs(1, "t7b_cycle");
    const ev0 = await H.rpc("GetAllEvents", [], player.ws);
    const p9301 = itemStr(ev0.data.events, EV_ID);
    H.check("Người chơi: GetAllEvents thấy sự kiện " + EV_ID + " với quà hiện tại (KC 200 + Hồn Naruto ×1)",
      !!p9301 && p9301.items === "4,0,200-1,20020,1", p9301 && p9301.items);

    // ================= 3. GM sửa thưởng + tên của một mốc =================
    const doc0 = readFile();
    const target = doc0.events.find((e) => Number(e.id) === EV_ID);   // 7D Login Day 1 (types 7)
    const NEW_REWARDS = [{ type: 3, item_id: 0, amount: 12345 }, { type: 1, item_id: 10020, amount: 3 }];
    target.title = "7D Login;Đổi thưởng mới";
    target.rewards = NEW_REWARDS;
    const save = await H.api.post("/api/cycle/events", { events: doc0.events, reason: "Đổi thưởng mốc mua thể lực theo kế hoạch tuần", reset_hour: doc0.reset_hour });
    H.check("GM lưu lịch sự kiện -> 200, nhật ký ghi đúng sự kiện bị sửa (title, rewards)",
      save.status === 200 && save.body.ok === true &&
      save.body.changes.some((c) => c.id === EV_ID && c.action === "edit" && c.fields.includes("rewards") && c.fields.includes("title")),
      JSON.stringify(save.body.changes).slice(0, 200));
    const doc1 = readFile();
    H.check("File trên đĩa có thưởng mới + giữ nguyên _doc/_sources/reset_hour của file game",
      JSON.stringify(doc1.events.find((e) => e.id === EV_ID).rewards) === JSON.stringify(NEW_REWARDS) &&
      !!doc1._doc && !!doc1._sources && Number(doc1.reset_hour) === 5,
      "reset_hour=" + doc1.reset_hour + " keys=" + Object.keys(doc1).join(","));
    const leftovers = fs.readdirSync(path.dirname(WORK_FILE)).filter((f) => f.indexOf("cycle_events_work.json.tmp-") === 0);
    H.check("Ghi nguyên tử: không còn file tạm .tmp-* sau khi lưu", leftovers.length === 0, JSON.stringify(leftovers));

    // ================= 4. game áp dụng NGAY, không restart =================
    const ev1 = await H.rpc("GetAllEvents", [], player.ws);
    const p9201 = itemStr(ev1.data.events, EV_ID);
    H.check("Người chơi (KHÔNG đăng nhập lại): GetAllEvents thấy thưởng mới của mốc vừa sửa",
      !!p9201 && p9201.items === "3,0,12345-1,10020,3", p9201 && p9201.items);
    H.check("Người chơi thấy luôn tên sự kiện mới",
      !!p9201 && p9201.title === "7D Login;Đổi thưởng mới", p9201 && p9201.title);
    await H.sleep(300);
    const mockLog = H.mockSvc ? H.mockSvc.logs.join("") : "";
    H.check("Kênh ninja_admin: game nạp lại lịch sự kiện ngay khi console lưu (NOTIFY {type:'events'})",
      /\[admin-notify\] nạp lại lịch sự kiện/.test(mockLog), (mockLog.match(/\[admin-notify\][^\n]*/g) || []).slice(-2).join(" | "));

    // ================= 5. nhận ĐÚNG thưởng mới =================
    // Tiến độ của 7D Login đến từ MỘT lệnh thật: Login (side_effects bảng TABLE, types 7 đếm 1 ngày/lần).
    const money = async () => {
      const p = await H.rpc("PlayerInfo", [], player.ws);
      const a = (p.data && p.data.player_attr) || {};
      return { gold: Number(a.gold), stone: Number(a.stone) };
    };
    const proc = await H.rpc("GetAllEventsProcess", [], player.ws);
    const pRow = (proc.data.process_list || []).find((r) => Number(r.event_id) === EV_ID);
    H.check("Tiến độ sự kiện " + EV_ID + " = 1 ngày sau lần đăng nhập (types 7)",
      !!pRow && Number(pRow.process) === 1, JSON.stringify(pRow));
    const before = await money();
    const got = await H.rpc("ReceivedEventAward", [EV_TYPES, EV_ID], player.ws);
    H.check("Nhận thưởng sự kiện -> thành công", !got.error, JSON.stringify(got.error || "").slice(0, 120));
    const after = await money();
    H.check("Nhận ĐÚNG thưởng mới: vàng +12.345 (không phải thưởng cũ KC 200)",
      after.gold - before.gold === 12345, before.gold + " -> " + after.gold);
    const items = await H.rpc("BagInfo", [], player.ws);
    const bagText = JSON.stringify(items.data || {});
    H.check("Nhận ĐÚNG vật phẩm mới: sách EXP 10020 ×3 vào túi", bagText.includes("10020"), bagText.slice(0, 160));
    const again = await H.rpc("ReceivedEventAward", [EV_TYPES, EV_ID], player.ws);
    H.check("Nhận lần hai bị từ chối (không phát thưởng trùng)", !!again.error, JSON.stringify(again.error || "").slice(0, 120));

    // ================= 6. sửa file ngoài console (không NOTIFY): game vẫn tự nạp lại =================
    const doc2 = readFile();
    doc2.events.find((e) => Number(e.id) === 108002).title = "7D Login;Sửa tay trên đĩa";
    await H.sleep(20);                                  // mtime khác lần trước
    writeFile(doc2);
    const ev2 = await H.rpc("GetAllEvents", [], player.ws);
    const p9202 = itemStr(ev2.data.events, 108002);
    H.check("Sửa file trực tiếp trên đĩa (không qua console) -> game tự nạp lại theo mtime, không restart",
      !!p9202 && p9202.title === "7D Login;Sửa tay trên đĩa", p9202 && p9202.title);

    // ================= 7. chặn file sai luật (không bao giờ vào game) =================
    const evOk = itemStr((await H.rpc("GetAllEvents", [], player.ws)).data.events, EV_ID);
    const bytesBefore = fs.readFileSync(WORK_FILE);
    const badKind = JSON.parse(JSON.stringify(readFile()));
    badKind.events.find((e) => e.id === EV_ID).kind = "không-phải-số";
    const r1 = await H.api.post("/api/cycle/events", { events: badKind.events, reason: "thử kind sai luật" });
    H.check("kind không phải số -> 400 và KHÔNG ghi file",
      r1.status === 400 && /kind/.test(JSON.stringify(r1.body)) && fs.readFileSync(WORK_FILE).equals(bytesBefore),
      String(r1.body && r1.body.error).slice(0, 140));
    // T12b: kind NGOÀI ACTIVITI_TITLE nay là nhóm thật "Sự Kiện Khác" (thẻ 99 trong ảnh) — phải ghi được.
    const okOther = JSON.parse(JSON.stringify(readFile()));
    const otherEv = okOther.events.find((e) => Number(e.kind) === 4001);
    H.check("kind ngoài ACTIVITI_TITLE (nhóm 99 \"Sự Kiện Khác\") được chấp nhận khi lưu",
      (await H.api.post("/api/cycle/events", { events: okOther.events, reason: "lưu lại lịch có nhóm 99" })).status === 200 &&
      !!otherEv, otherEv && otherEv.title);

    const badReward = JSON.parse(JSON.stringify(readFile()));
    badReward.events.find((e) => e.id === EV_ID).rewards = [{ type: 1, item_id: 99999999, amount: 1 }];
    const r2 = await H.api.post("/api/cycle/events", { events: badReward.events, reason: "thử id vật phẩm bịa" });
    H.check("quà là vật phẩm có id không có trong ConfigData -> 400 (không bịa id)",
      r2.status === 400 && /ConfigData/.test(JSON.stringify(r2.body)), String(r2.body && r2.body.error).slice(0, 140));

    const SCHEMA = require(path.join(__dirname, "../../server/events_schema"));
    const badCard = JSON.parse(JSON.stringify(readFile())).events.filter((e) => SCHEMA.cardOf(e.kind) !== 4);
    const r3 = await H.api.post("/api/cycle/events", { events: badCard, reason: "thử bỏ hết sự kiện thẻ 4" });
    H.check("bỏ hết sự kiện của một thẻ -> 400 (client ẩn cả thẻ)",
      r3.status === 400 && /thẻ 4/.test(JSON.stringify(r3.body)), String(r3.body && r3.body.error).slice(0, 140));

    const badCycle = JSON.parse(JSON.stringify(readFile()));
    badCycle.events.find((e) => e.id === EV_ID).cycle = "quy";
    const r4 = await H.api.post("/api/cycle/events", { events: badCycle.events, reason: "thử chu kỳ sai" });
    H.check("chu kỳ lạ -> 400", r4.status === 400 && /cycle/.test(JSON.stringify(r4.body)), String(r4.body && r4.body.error).slice(0, 140));
    const r5 = await H.api.post("/api/cycle/events", { events: readFile().events });
    H.check("thiếu lý do -> 400 (không ghi lịch sử GM vô nghĩa)", r5.status === 400, String(r5.body && r5.body.error));

    // ================= 8. file hỏng trên đĩa: game GIỮ lịch cũ, không sập =================
    fs.writeFileSync(WORK_FILE, "{ events: [ hỏng", "utf8");
    const evBroken = await H.rpc("GetAllEvents", [], player.ws);
    const pBroken = itemStr(evBroken.data.events, EV_ID);
    H.check("File hỏng trên đĩa: game giữ lịch đang chạy (không sập, người chơi vẫn thấy sự kiện)",
      !!pBroken && pBroken.items === (evOk && evOk.items), pBroken && pBroken.items);
    writeFile(doc2);
    const evBack = await H.rpc("GetAllEvents", [], player.ws);
    H.check("Sửa lại file hợp luật -> game nạp lại bình thường", !!itemStr(evBack.data.events, EV_ID));

    // ================= 9. nhật ký GM =================
    const audit = await H.api.get("/api/audit?action=cycle_events_write&limit=5");
    const row = (audit.body.rows || [])[0];
    H.check("Nhật ký GM: ghi lần sửa lịch (trước/sau + trường đã đổi + lý do)",
      !!row && !!row.before && !!row.after && JSON.stringify(row.after).includes("changes") && String(row.reason).length >= 3,
      JSON.stringify(row && row.after).slice(0, 160));

    // ================= 10. console đọc lại thấy đúng file mới =================
    const cyc2 = await H.api.get("/api/cycle");
    H.check("Console đọc lại: " + REAL_COUNT + " sự kiện, không lỗi luật, thấy tên vừa sửa",
      cyc2.body.events_file.count === REAL_COUNT && (cyc2.body.events_file.errors || []).length === 0 &&
      cyc2.body.events.some((e) => e.id === EV_ID && e.title === "7D Login;Đổi thưởng mới"),
      JSON.stringify(cyc2.body.events_file).slice(0, 160));

    fs.copyFileSync(WORK_FILE, path.join(__dirname, "../reports/T7b/cycle_events_after.json"));
    await H.finish();
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
