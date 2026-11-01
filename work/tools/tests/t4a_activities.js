// T4a — bug class "Hoạt động (sự kiện) không hiện đủ / tiến độ không đúng" (#42, #43, #44, #45).
// (T12b: nội dung sự kiện nay chép từ 39 ảnh game thật — events_screens_20261101.md — nên các phép kiểm
//  dưới đây bám đúng dữ liệu ảnh: types 7 đăng nhập, types 13 mốc VIP, types 15 đổi thưởng.)
//
// Người chơi thấy: mở Hoạt động chỉ có thẻ "Hoạt Động Khác"; 4 thẻ chính trống; tiến độ sẵn sàng nhận
// thưởng dù mới tạo tài khoản; làm đúng hành động mà tiến độ đứng im; nút fanpage không mở gì.
// Kỳ vọng từ oracle_modes (activityKindGroups / activityCardOf / newAccountProcess — đọc
// global_var.ACTIVITI_TITLE, docs/game_spec/hoat_dong.md mục 1/6) và từ chính config:
//  1. Mỗi thẻ 1..4 phải có ≥1 sự kiện với kind thuộc nhóm kind của thẻ đó.
//  2. Tiến độ tài khoản mới: mọi sự kiện 0, riêng types 7 (đăng nhập tích luỹ) = 1; has_received = 0.
//  3. Hành động thật làm tiến độ tăng: tiêu vàng (types 6), tiêu kim cương (types 5), mua thể lực
//     (16), mua vàng (17), khiêu chiến đấu trường (12). Nhận thưởng: đủ điều kiện mới nhận được, 1 lần.
//  4. GetFaceBookUrl trả facebook_group_url / facebook_page_url (MainScene.js:2880-2895).
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const O = require("../spec/oracle_modes");

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}

function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul"].indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 4000);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const flat = (events) => Object.values(events || {}).reduce((a, b) => a.concat(b), []);
const progressOf = async (sock) => {
  const list = ((await sock.ask("GetAllEventsProcess", [])).data || {}).process_list || [];
  const out = {};
  for (const p of list) out[p.event_id] = p;
  return out;
};

(async () => {
  const stamp = Date.now();
  const pw = "pw" + stamp;
  const up = await auth("signup", ["t4a_act_" + stamp, pw]);
  const sock = await connect();
  await sock.ask("Login", [up[0], up[1], 1]);
  const info = (await sock.ask("PlayerInfo", [])).data || {};
  const attr = info.player_attr || {};

  // ---- 1. danh sách sự kiện: mỗi thẻ 1..4 có sự kiện với kind hợp lệ trong config
  const events = flat((await sock.ask("GetAllEvents", [])).data.events);
  check(events.length > 0, "GetAllEvents trả " + events.length + " sự kiện");
  const groups = O.activityKindGroups();
  let cardsOk = true;
  for (let card = 1; card <= 4; card++) {
    const mine = events.filter((a) => O.activityCardOf(a.kind) === card);
    const kindsOk = mine.every((a) => groups[card - 1].indexOf(Number(a.kind)) >= 0);
    check(mine.length >= 1 && kindsOk,
      "thẻ " + card + " có " + mine.length + " sự kiện, kind " + mine.map((a) => a.kind).join(",") + " thuộc ACTIVITI_TITLE nhóm " + card);
    if (!(mine.length >= 1 && kindsOk)) cardsOk = false;
  }
  // Tên 4 thẻ + thẻ 99 đúng ảnh game thật (events_screens_20261101.md; thứ tự thẻ do client vẽ
  // `_labelOrder = [1,2,3,4,99]` — ActiveView.js:51): 1 Ưu Đãi Nạp, 2 Đổi Thưởng, 3 Phúc Lợi Ngày,
  // 4 Nạp Tích Lũy, 99 Sự Kiện Khác.
  check(cardsOk, "cả 4 thẻ chính (Ưu Đãi Nạp / Đổi Thưởng / Phúc Lợi Ngày / Nạp Tích Lũy) đều có sự kiện (#42)");
  const odd = events.filter((a) => O.activityCardOf(a.kind) === 99);
  check(odd.length >= 1, "thẻ 99 \"Sự Kiện Khác\" có sự kiện với kind ngoài ACTIVITI_TITLE (" +
    Array.from(new Set(odd.map((a) => a.kind))).join(",") + ") — nhóm này CÓ THẬT trong ảnh (Táo Đấu Trường, các Roulette)");

  // ---- 2. tiến độ tài khoản mới: 0, riêng types 7 = 1 (đăng nhập) và types 13 = cấp VIP hiện tại
  const info0 = (await sock.ask("PlayerInfo", [])).data || {};
  const vipLv = Number((info0.player_attr || {}).vip_lv) || 0;
  let pr = await progressOf(sock);
  const badStart = events.filter((a) => {
    const want = Number(a.types) === 13 ? vipLv : O.newAccountProcess(a.types, true);
    const got = pr[a.id] ? Number(pr[a.id].process) : 0;
    return got !== want || (pr[a.id] && Number(pr[a.id].has_received) !== 0);
  });
  check(badStart.length === 0, "tiến độ khởi đầu đúng: 0 (riêng đăng nhập tích luỹ = 1, mốc VIP = cấp VIP " + vipLv + "), has_received = 0 — sai " +
    badStart.map((a) => a.id + "=" + (pr[a.id] && pr[a.id].process)).join(",") + " (#43)");

  // ---- 3. hành động thật làm tiến độ tăng (dữ liệu = ảnh game thật: types 7 đăng nhập, types 13 mốc
  //      VIP, types 15 đổi thưởng; các types cũ 5/6/16/17/12 nay là mục "chưa chụp bên trong")
  const byType = (t) => events.filter((a) => Number(a.types) === t);
  const progOf = (a) => Number((pr[a.id] || {}).process || 0);

  // 3a. types 7 (đăng nhập tích luỹ): sau lần Login đầu = 1, không tăng thêm trong cùng ngày
  check(byType(7).length >= 7 && byType(7).every((a) => progOf(a) === 1),
    "types 7 (7D Login): " + byType(7).length + " dòng, tiến độ = 1 ngày sau lần đăng nhập đầu");
  await sock.ask("Login", [up[0], up[1], 1]);
  pr = await progressOf(sock);
  check(byType(7).every((a) => progOf(a) === 1), "đăng nhập lại trong cùng ngày: tiến độ ngày KHÔNG tăng (đếm 1 lần/ngày)");

  // 3b. types 15 (đổi thưởng): một lượt đổi thật trừ vật phẩm, +1 lượt đổi của nhân vật
  const ex = byType(15).find((a) => /^99999;0;4,0,1000$/.test(String(a.conditions)));
  check(!!ex, "có dòng đổi thưởng trả bằng kim cương để kiểm (Equip Exchange 1000 KC)");
  if (ex) {
    const stone0 = Number(((await sock.ask("PlayerInfo", [])).data || {}).player_attr.stone);
    const p0 = progOf(ex);
    const r1 = await sock.ask("ReceivedEventAward", [15, ex.id]);
    pr = await progressOf(sock);
    const stone1 = Number(((await sock.ask("PlayerInfo", [])).data || {}).player_attr.stone);
    check(!r1.error && stone0 - stone1 === 1000, "đổi 1 lượt: trừ đúng 1000 kim cương");
    check(progOf(ex) === p0 + 1, "lượt đổi của nhân vật +1 (" + p0 + " → " + progOf(ex) + ") (#44)");
  }

  // 3d2. thời gian sự kiện = from/to THẬT trong data/events.json, chu kỳ lặp lại đúng độ dài (ảnh ghi
  //      2026.10.25 23:00 – 2026.11.1 22:59 cho chu kỳ tuần), sự kiện dài hạn giữ nguyên khoảng.
  {
    const DATA = require(path.join(__dirname, "../../server/data/events.json"));
    const ACT = require(path.join(__dirname, "../../server/activity_store"));
    const nowSec = Math.floor(Date.now() / 1000);
    const withTime = events.filter((e) => Number(e.from_time) > 0 && Number(e.to_time) > 0);
    check(withTime.length === events.length, "mọi sự kiện có from_time/to_time (" + withTime.length + "/" + events.length + ")");
    const badWin = withTime.filter((e) => {
      const def = (DATA.events || []).find((x) => Number(x.id) === Number(e.id));
      if (!def) return true;
      const w = ACT.windowOf(def, nowSec);
      if (Number(w.from) !== Number(e.from_time) || Number(w.to) !== Number(e.to_time)) return true;
      // cửa sổ đang chạy phải chứa hôm nay (trừ sự kiện chưa tới chu kỳ đầu)
      if (String(def.cycle) === "forever") return !(Number(w.from) <= nowSec && nowSec <= Number(w.to));
      return !(Number(w.from) <= nowSec && nowSec <= Number(w.to));
    });
    check(badWin.length === 0, "cửa sổ mỗi sự kiện = from/to trong file và đang chứa hôm nay — sai " +
      badWin.map((e) => e.id).slice(0, 5).join(","));
    // Gọi lại: cửa sổ phải tính lại (cùng chu kỳ → cùng mốc), không dùng mốc đóng băng lúc khởi động.
    const again = flat((await sock.ask("GetAllEvents", [])).data.events);
    const sameFrom = again.every((e) => {
      const first = events.find((x) => x.id === e.id);
      return first && Number(first.from_time) === Number(e.from_time) && Number(first.to_time) === Number(e.to_time);
    });
    check(sameFrom, "gọi GetAllEvents lần 2: cửa sổ tính lại nhưng vẫn đúng chu kỳ đang chạy");
  }

  // ---- 3d3. nội dung thưởng lấy từ data/events.json (không phải công thức trong code) + chưa đủ mốc bị chặn
  {
    const DATA = require(path.join(__dirname, "../../server/data/events.json"));
    let dataOk = true;
    for (const e of events) {
      const def = (DATA.events || []).find((x) => Number(x.id) === Number(e.id));
      if (!def) { dataOk = false; console.log("FAIL  sự kiện " + e.id + " không có trong data/events.json"); continue; }
      const want = (def.rewards || []).map((r) => [r.type, r.item_id || 0, r.amount || 1].join(",")).join("-");
      if (String(e.items || "") !== want) dataOk = false;
      if (Number(def.kind) !== Number(e.kind)) dataOk = false;
    }
    check(dataOk, "mọi sự kiện gửi client khớp data/events.json (kind + danh sách thưởng)");
    // Sự kiện chưa đủ mốc (Nạp Mỗi Ngày $800 — chưa nạp) phải bị từ chối.
    const notYet = events.find((a) => Number(a.types) === 1 && Number(String(a.conditions)) > 1);
    if (notYet) {
      const r = await sock.ask("ReceivedEventAward", [notYet.types, notYet.id]);
      check(!!r.error, "chưa đủ mốc (sự kiện " + notYet.id + ") thì bị từ chối nhận thưởng");
    }
    // Đủ mốc: nhận Day 1 của 7D Login, so ĐÚNG số tuyệt đối với data/events.json (KC 200).
    pr = await progressOf(sock);
    const day1 = events.find((a) => Number(a.types) === 7 && /Day 1$/.test(String(a.title)));
    check(!!day1 && progOf(day1) >= 1, "có dòng 7D Login Day 1 đã đủ mốc (đăng nhập 1 ngày)");
    if (day1) {
      const def = (DATA.events || []).find((x) => Number(x.id) === Number(day1.id));
      const stoneWant = (def.rewards || []).filter((x) => Number(x.type) === 4).reduce((n, x) => n + Number(x.amount || 1), 0);
      const stoneBefore = Number(((await sock.ask("PlayerInfo", [])).data || {}).player_attr.stone);
      const r2 = await sock.ask("ReceivedEventAward", [day1.types, day1.id]);
      const stoneAfter = Number(((await sock.ask("PlayerInfo", [])).data || {}).player_attr.stone);
      check(!r2.error, "đủ mốc (7D Login Day 1): nhận được");
      check(stoneAfter - stoneBefore === stoneWant,
        "kim cương tăng đúng " + stoneWant + " như data/events.json (thực tế " + (stoneAfter - stoneBefore) + ")");
      pr = await progressOf(sock);
      check(Number(pr[day1.id].has_received) === 1, "has_received = 1 sau khi nhận");
      const r3 = await sock.ask("ReceivedEventAward", [day1.types, day1.id]);
      check(!!r3.error, "nhận lần 2 bị chặn");
    }
  }

  // ---- 4. fanpage: đúng field client đọc
  const fb = (await sock.ask("GetFaceBookUrl", [])).data || {};
  check("facebook_group_url" in fb && "facebook_page_url" in fb,
    "GetFaceBookUrl có facebook_group_url + facebook_page_url (#45) — thực tế " + JSON.stringify(fb));

  sock.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
