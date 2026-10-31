// T4a — bug class "Hoạt động (sự kiện) không hiện đủ / tiến độ không đúng" (#42, #43, #44, #45).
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
  check(cardsOk, "cả 4 thẻ chính (Ưu Đãi Nạp / Phúc Lợi Ngày / Đổi Thưởng / Thử Thách) đều có sự kiện (#42)");
  const odd = events.filter((a) => O.activityCardOf(a.kind) === 99);
  check(odd.length === 0, "không còn sự kiện nào rơi vào thẻ 'Hoạt Động Khác' do kind lạ (" + odd.map((a) => a.kind).join(",") + ")");

  // ---- 2. tiến độ tài khoản mới = 0 (trừ types 7 = 1 sau lần đăng nhập), chưa nhận gì
  let pr = await progressOf(sock);
  const badStart = events.filter((a) => {
    const want = O.newAccountProcess(a.types, true);
    const got = pr[a.id] ? Number(pr[a.id].process) : 0;
    return got !== want || (pr[a.id] && Number(pr[a.id].has_received) !== 0);
  });
  check(badStart.length === 0, "tiến độ khởi đầu đúng: 0 (riêng đăng nhập tích luỹ = 1), has_received = 0 — sai " +
    badStart.map((a) => a.id + "=" + (pr[a.id] && pr[a.id].process)).join(",") + " (#43)");

  // ---- 3. hành động thật làm tiến độ tăng
  const byType = (t) => events.filter((a) => Number(a.types) === t);
  const prog = (t) => byType(t).map((a) => Number((pr[a.id] || {}).process || 0)).reduce((a, b) => a + b, 0);

  // 3a. tiêu vàng: mua rương vàng (BuyBox [1,1] sau lượt miễn phí) — vàng giảm bao nhiêu thì types 6 tăng bấy nhiêu
  await sock.ask("BuyBox", [1, 1]);                       // lượt đầu: miễn phí
  const gold0 = Number((await sock.ask("PlayerInfo", [])).data.player_attr.gold);
  const p6a = prog(6);
  const buy = await sock.ask("BuyBox", [1, 1]);           // lượt sau: trả vàng
  const gold1 = Number((await sock.ask("PlayerInfo", [])).data.player_attr.gold);
  pr = await progressOf(sock);
  const spent = gold0 - gold1;
  check(!buy.error && spent > 0, "mua rương vàng lần 2 trừ " + spent + " vàng");
  check(byType(6).every((a) => pr[a.id] && Number(pr[a.id].process) === p6a + spent),
    "tiến độ types 6 (tiêu vàng) tăng đúng " + spent + " → " + prog(6) + " (#44)");

  // 3b. mua thể lực bằng kim cương: types 16 +1, types 5 + số KC đã tiêu
  const stone0 = Number((await sock.ask("PlayerInfo", [])).data.player_attr.stone);
  const p16a = prog(16), p5a = prog(5);
  const sp = await sock.ask("BuyGoods2", [1001]);
  pr = await progressOf(sock);
  const stone1 = Number((await sock.ask("PlayerInfo", [])).data.player_attr.stone);
  check(!sp.error && stone1 < stone0, "mua thể lực trừ kim cương " + (stone0 - stone1));
  check(byType(16).every((a) => Number(pr[a.id].process) === p16a + 1), "types 16 (mua thể lực) +1");
  check(byType(5).every((a) => Number(pr[a.id].process) === p5a + (stone0 - stone1)), "types 5 (tiêu kim cương) +" + (stone0 - stone1));

  // 3c. mua vàng: types 17 +1
  const gold2 = Number((await sock.ask("PlayerInfo", [])).data.player_attr.gold);
  const p17a = prog(17);
  const bg = await sock.ask("BuyGoods2", [2001]);
  pr = await progressOf(sock);
  check(!bg.error && Number((await sock.ask("PlayerInfo", [])).data.player_attr.gold) > gold2, "mua vàng: vàng tăng");
  check(byType(17).every((a) => Number(pr[a.id].process) === p17a + 1), "types 17 (mua vàng) +1");

  // 3d. khiêu chiến đấu trường: types 12 +1
  const p12a = prog(12);
  const row = ((await sock.ask("ArenaRank", [])).data.ranks || []);
  const foe = row.find((r) => r && r.player_id && r.player_id !== up[0]) || row[0];
  await sock.ask("ArenaFight", [foe && foe.player_id, 0]);
  pr = await progressOf(sock);
  check(byType(12).every((a) => Number(pr[a.id].process) === p12a + 1), "types 12 (khiêu chiến đấu trường) +1");

  // ---- 3d2. thời gian sự kiện tính theo chu kỳ (tuần, mốc 05:00), không đóng băng lúc khởi động
  {
    const ACT = require(path.join(__dirname, "../../server/activity_store"));
    const RESET = Number(ACT.RESET_HOUR);
    check(RESET >= 0 && RESET <= 12, "events.json có reset_hour = " + RESET + " (mốc ngày 05:00 giờ server)");
    const nowSec = Math.floor(Date.now() / 1000);
    const withTime = events.filter((e) => e.from_time !== undefined && e.to_time !== undefined);
    check(withTime.length === events.length, "mọi sự kiện có from_time/to_time (" + withTime.length + "/" + events.length + ")");
    const windowOk = withTime.every((e) => {
      const from = Number(e.from_time), to = Number(e.to_time);
      if (!(from <= nowSec && nowSec < to)) return false;
      if (to - from !== 7 * 86400) return false;
      const start = new Date(from * 1000);
      return start.getHours() === RESET && start.getMinutes() === 0 && start.getDay() === 1; // thứ Hai
    });
    check(windowOk, "cửa sổ mỗi sự kiện là tuần hiện tại, bắt đầu thứ Hai lúc " + RESET + ":00 và đang chứa hôm nay");
    // Gọi lại: cửa sổ phải tính lại (cùng tuần → cùng mốc), không dùng mốc đóng băng lúc khởi động.
    const again = flat((await sock.ask("GetAllEvents", [])).data.events);
    const sameFrom = again.every((e) => {
      const first = events.find((x) => x.id === e.id);
      return first && Number(first.from_time) === Number(e.from_time) && Number(first.to_time) === Number(e.to_time);
    });
    check(sameFrom, "gọi GetAllEvents lần 2: cửa sổ tính lại nhưng vẫn đúng tuần hiện tại");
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
    // Sự kiện chưa đủ mốc (types 1 tích nạp 100) phải bị từ chối.
    const notYet = events.find((a) => Number(a.types) === 1);
    if (notYet) {
      const r = await sock.ask("ReceivedEventAward", [notYet.types, notYet.id]);
      check(!!r.error, "chưa đủ mốc (sự kiện " + notYet.id + ") thì bị từ chối nhận thưởng");
    }
    // Đủ mốc: trao ĐÚNG thưởng trong file. Chọn sự kiện mà phần thưởng là VÀNG (types 16, mua thể lực —
    // đã làm ở 3b) để so được số tuyệt đối; không so thể lực vì thể lực có trần theo cấp đội.
    pr = await progressOf(sock);
    const goldEvent = events.find((a) => {
      const def = (DATA.events || []).find((x) => Number(x.id) === Number(a.id));
      const target = Number(String(a.conditions).split(",")[0]) || 0;
      return def && target > 0 && Number((pr[a.id] || {}).process || 0) >= target &&
        (def.rewards || []).some((x) => Number(x.type) === 3);
    });
    check(!!goldEvent, "có sự kiện đã đủ mốc và thưởng bằng vàng để kiểm số tuyệt đối");
    if (goldEvent) {
      const def = (DATA.events || []).find((x) => Number(x.id) === Number(goldEvent.id));
      const goldWant = (def.rewards || []).filter((x) => Number(x.type) === 3).reduce((n, x) => n + Number(x.amount || 1), 0);
      const goldBefore = Number((await sock.ask("PlayerInfo", [])).data.player_attr.gold);
      const r2 = await sock.ask("ReceivedEventAward", [goldEvent.types, goldEvent.id]);
      const goldAfter = Number((await sock.ask("PlayerInfo", [])).data.player_attr.gold);
      check(!r2.error, "đủ mốc (sự kiện " + goldEvent.id + "): nhận được");
      check(goldAfter - goldBefore === goldWant,
        "vàng tăng đúng " + goldWant + " như data/events.json (thực tế " + (goldAfter - goldBefore) + ")");
    }
  }

  // ---- 3e. nhận thưởng: đủ điều kiện mới nhận, chỉ 1 lần
  pr = await progressOf(sock);
  const claimable = events.find((a) => {
    const target = Number(String(a.conditions).split(",")[0]) || 0;
    const row = pr[a.id] || {};
    return target > 0 && Number(row.process || 0) >= target && Number(row.has_received) === 0;
  });
  check(!!claimable, "có sự kiện đã đủ điều kiện để nhận sau các hành động trên");
  if (claimable) {
    const gold3 = Number((await sock.ask("PlayerInfo", [])).data.player_attr.gold);
    const stone3 = Number((await sock.ask("PlayerInfo", [])).data.player_attr.stone);
    const bagBefore = ((await sock.ask("BagInfo", [])).data || {});
    const r1 = await sock.ask("ReceivedEventAward", [claimable.types, claimable.id]);
    check(!r1.error, "nhận thưởng sự kiện " + claimable.id + ": thành công");
    const after = await sock.ask("PlayerInfo", []);
    const bagAfter = ((await sock.ask("BagInfo", [])).data || {});
    const changed = Number(after.data.player_attr.gold) !== gold3 || Number(after.data.player_attr.stone) !== stone3 ||
      JSON.stringify(bagBefore.items || {}) !== JSON.stringify(bagAfter.items || {});
    check(changed, "nhận thưởng thật sự trao quà (vàng/kim cương/túi đổi)");
    pr = await progressOf(sock);
    check(Number(pr[claimable.id].has_received) === 1, "has_received = 1 sau khi nhận");
    const r2 = await sock.ask("ReceivedEventAward", [claimable.types, claimable.id]);
    check(!!r2.error, "nhận lần 2 bị chặn");
  }

  // ---- 4. fanpage: đúng field client đọc
  const fb = (await sock.ask("GetFaceBookUrl", [])).data || {};
  check("facebook_group_url" in fb && "facebook_page_url" in fb,
    "GetFaceBookUrl có facebook_group_url + facebook_page_url (#45) — thực tế " + JSON.stringify(fb));

  sock.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
