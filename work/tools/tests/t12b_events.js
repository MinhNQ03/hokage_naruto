// T12b — màn Hoạt động (ActiveView) phải ĐÚNG game thật như 39 ảnh người dùng chụp.
// Nguồn nội dung DUY NHẤT: work/docs/game_spec/events_screens_20261101.md (thứ tự menu trái từ trên
// xuống, từng dòng từ trên xuống, thời gian, quà). Hợp đồng client đọc ở:
//   · ActiveView.js:131-200 (events[card] → nhóm theo kind, mục trong nhóm sắp theo id TĂNG, nhóm sắp
//     theo `sort` GIẢM), :51 (`_labelOrder = [1,2,3,4,99]`), :395 (tiêu đề nhóm = ảnh act_bar_title_N),
//   · Activity.js:35-105 (title "Tên;Dòng 2", content "trên<>dưới", types 15 → conditions "lượt;VIP;vật phẩm"),
//   · ActivityItemRender.js:59-126 (thanh "đã làm/mốc", nút Đổi/Đã nhận/Nhận ngay/Tham gia).
// Kiểm 4 phần:
//   A. 5 nhóm + đúng thứ tự 13/9/4/5 mục con + đúng số dòng + quà + thời gian như ảnh.
//   B. Đổi thưởng types 15 qua WS: thiếu vật phẩm / thiếu kim cương / đủ thì trừ + trao + đếm lượt /
//      VIP chưa đủ thì chặn (types 13).
//   C. Sang chu kỳ mới (giả lập bằng chính hàm thời gian của server) thì tiến độ + đã nhận RESET,
//      sự kiện dài hạn thì KHÔNG.
//   D. Hết lượt đổi: mock riêng (cổng ports.mockPort) chạy trên bản sao lịch sự kiện có lượt = 1.
const path = require("path");
const http = require("http");
const fs = require("fs");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORTS = require("../ports");

const PORT = Number(process.env.MOCK_PORT || 0);
const SERVER = path.join(__dirname, "../../server");
const EVENTS_FILE = path.join(SERVER, "data/events.json");
const OUT = path.join(__dirname, "../reports/T12b");

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

// "YYYY-MM-DD HH:mm" theo giờ VN (UTC+7) — dùng để so với chuỗi ngày trong ảnh.
const pad = (n) => (n < 10 ? "0" + n : "" + n);
function vnText(sec) {
  const d = new Date(Number(sec) * 1000 + 7 * 3600 * 1000);
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) + " " +
    pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes());
}
function vnParse(text) {
  const m = String(text).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
  return Math.floor((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) - 7 * 3600 * 1000) / 1000);
}

function auth(port, api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
function connect(port) {
  const ws = new WebSocket("ws://127.0.0.1:" + port);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul"].indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 6000);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}
// Tài khoản mới + đăng nhập; trả { sock, id }.
async function freshPlayer(port, tag) {
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const name = tag + "_" + stamp;
  const up = await auth(port, "signup", [name, "pw" + stamp]);
  const sock = await connect(port);
  const login = await sock.ask("Login", [up[0], up[1], 1]);
  if (login.error) throw new Error("Login hỏng: " + JSON.stringify(login.error));
  return { sock, id: up[0] };
}
const cardOfList = (ev) => ev || {};
// Nhóm theo kind ĐÚNG như client: mục trong nhóm sắp theo id tăng, nhóm sắp theo sort GIẢM (ổn định).
function groups(list) {
  const by = new Map();
  for (const a of list) { if (!by.has(a.kind)) by.set(a.kind, []); by.get(a.kind).push(a); }
  const out = Array.from(by.values());
  for (const g of out) g.sort((x, y) => x.id - y.id);
  out.sort((a, b) => (Number(b[0].sort) || 0) - (Number(a[0].sort) || 0));
  return out;
}
const menuName = (g) => String(g[0].title || "").split(";")[0];
const byName = (list, name) => groups(list).find((g) => menuName(g) === name);
const itemsOf = (row) => String(row.items || "");

(async () => {
  if (!PORT) { console.log("FAIL  thiếu MOCK_PORT (test này chạy trong regress)"); process.exit(1); }

  // ================= A. Nội dung + thứ tự + thời gian =================
  const me = await freshPlayer(PORT, "t12b_ev");
  const sock = me.sock;
  const ev = cardOfList(((await sock.ask("GetAllEvents", [])).data || {}).events);
  check(Object.keys(ev).sort().join(",") === "1,2,3,4,99",
    "GetAllEvents trả đúng 5 nhóm 1,2,3,4,99 (thực tế " + Object.keys(ev).sort().join(",") + ")");

  // --- A1. thứ tự mục con từng nhóm (menu trái, trên xuống) ---
  const WANT = {
    1: ["VIP Pack"],
    2: ["Equip Exchange", "Diamond Exchange", "Spin Exchange", "Armlet(S) Exchange", "Key Exchange",
      "Pumpkin Exchange", "Candy Exchange", "Medal Exchange", "Avatar Exchange", "Doll Exchange",
      "Stamp Exchange", "Soul Exchange", "Scroll Exchange"],
    3: ["2026 - 7D Login", "Gold Spent", "Diamond Spent", "Arena Battle", "Ninjutsu Training",
      "Shadow Arena", "Free Gold", "Free Stamina", "Daily"],
    4: ["Nạp Mỗi Ngày", "Single Recharge", "3 Days Recharge", "Weekly Recharge"],
    99: ["Táo Đấu Trường", "Gold Roulette", "Diamond Roulette", "Medal Roulette", "VIP Nạp Lần Đầu"],
  };
  for (const card of [1, 2, 3, 4, 99]) {
    const got = groups(ev[card] || []).map(menuName);
    check(JSON.stringify(got) === JSON.stringify(WANT[card]),
      "nhóm " + card + ": " + got.length + " mục đúng thứ tự ảnh — " + got.join(" | "));
  }

  // --- A1b. nhãn chu kỳ phải khớp ĐỘ DÀI thật (day = 24 giờ, week = 7 ngày) — nếu lệch thì cửa sổ lặp
  // trôi và người chơi thấy giờ sai; luật nằm ở events_schema.validate (web admin dùng chung) nên đây kiểm
  // CẢ HAI: file đang chạy hợp lệ, và dữ liệu sai nhãn bị TỪ CHỐI (đối chứng âm).
  {
    const SCHEMA = require(path.join(SERVER, "events_schema"));
    const doc = JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8"));
    const okDoc = SCHEMA.validate(doc);
    check(okDoc.errors.length === 0, "lịch đang chạy hợp lệ theo events_schema (" + okDoc.errors.length + " lỗi)");
    const wrong = JSON.parse(JSON.stringify(doc));
    const dayRow = wrong.events.find((e) => e.cycle === "day");
    dayRow.to = dayRow.from + 3 * 86400;
    const badDoc = SCHEMA.validate(wrong);
    check(badDoc.errors.some((m) => m.indexOf("cycle") >= 0 && m.indexOf("phút") >= 0),
      "đối chứng âm: nhãn \"day\" mà khoảng 3 ngày bị TỪ CHỐI (windowOf sẽ dời theo 3 ngày ⇒ giờ sai): " +
      String(badDoc.errors[0] || ""));
  }

  // --- A1c. DỰNG TỪNG DÒNG BẰNG CHÍNH MODEL CỦA CLIENT (`baseModel/Activity.js`) ---------------------------------
  // Đây là chỗ bắt lỗi "server gửi đúng nhưng client hiểu sai" (thiếu ';' ⇒ nút menu sai, thiếu '<>' ⇒ mất
  // dòng 2, `items` sai định dạng ⇒ ô quà ra NaN). Stub tối thiểu cho môi trường cocos.
  {
    const vm = require("vm");
    const src = fs.readFileSync(path.join(__dirname, "../../client/src/baseModel/Activity.js"), "utf8");
    const ActiveView = { TYPE_ONLY_SHOW: 100, TYPE_ITEM_EXCHANGE: 15, TYPE_VIP_REWARD: 13,
      TYPE_LOGIN_DAYS: 7, TYPE_ZUAN_PAN: 101, TYPE_ZUAN_TREE: 102, TYPE_TOTAL_RECHARG: 1 };
    const sandbox = {
      cc: { Class: { extend: (props) => function (data) { props.ctor.call(this, data); } } },
      LANSTR: { language: "vn" },
      ActiveView, NumUnit: {}, gamePlayer: {}, console,
      UiRes: {}, ConfigGoods2: {},
    };
    sandbox.module = { exports: {} };
    vm.createContext(sandbox);
    vm.runInContext(src + "\nmodule.exports = Activity;", sandbox);
    const Activity = sandbox.module.exports;
    const all = Object.values(ev).reduce((a, b) => a.concat(b), []);
    // Một hàm kiểm dùng cho CẢ hai chiều: dữ liệu thật (phải sạch) và dữ liệu cố tình hỏng (phải bị bắt).
    const errOf = (row) => {
      let a;
      try { a = new Activity(row); }
      catch (e) { return ["NÉM:" + (e && e.message)]; }   // dòng hỏng làm CHÍNH client ném lỗi = lỗi nặng nhất
      const err = [];
      if (!a.title || String(row.title).indexOf(";") < 0 || a.name.indexOf("\n") < 0) err.push("title/name");
      if (!a.intro || !a.intro2) err.push("intro<>intro2");
      if (Number(a.types) === 15) {
        if (!(Number(a.exchange_times) > 0) || Number.isNaN(Number(a.exchange_vip))) err.push("exchange_times/vip");
        if (!a.items_need || !a.items_need.length ||
          a.items_need.some((n) => [n.type, n.item_id, n.amount].some((v) => !Number.isFinite(Number(v))))) err.push("items_need");
      }
      if (String(row.items || "").length > 0) {
        if (!a.items || !a.items.length || a.items.some((it) => ![it.type, it.item_id, it.amount].every((v) => Number.isFinite(Number(v))))) err.push("items");
      } else if (a.items && a.items.length) err.push("items thừa");
      return err;
    };
    const bad = all.map((row) => { const e = errOf(row); return e.length ? row.id + "(" + e.join(",") + ")" : null; }).filter(Boolean);
    check(all.length === 104 && bad.length === 0,
      "model CỦA CLIENT dựng được CẢ " + all.length + " dòng: tên mục + dòng 2 tách đúng, content '<>' 2 dòng, " +
      "items_need (types 15) và ô quà không có NaN — lỗi: " + bad.slice(0, 5).join(" "));
    // Đối chứng âm: dòng thiếu ';'/thiếu '<>'/items sai định dạng PHẢI bị chính hàm kiểm này bắt.
    const broken = errOf({ id: 0, types: 15, title: "Thiếu chấm phẩy", content: "Không hai dòng",
      conditions: "x;y", items: "1,abc" });
    check(broken.length >= 1, "đối chứng âm: dòng hỏng (conditions/items sai) bị bắt: " + broken.join(","));
  }

  // --- A2. số dòng trong từng mục đã chụp (ảnh) ---
  const counts = [
    [1, "VIP Pack", 12, "VIP 9..20"],
    [2, "Equip Exchange", 4, ""],
    [2, "Diamond Exchange", 4, ""],
    // 11 ninja ĐỌC ĐƯỢC TÊN × 2 (hồn ×10 / ×50) + 11 dòng mảnh/hồn + 5 dòng vật liệu. Ảnh còn 8 dòng
    // "[ninja]" (tên dòng ghi sai "Shukaku Gaara (Souls)", biểu tượng là ninja khác không đọc được) ⇒
    // KHÔNG bịa id, chờ người dùng chụp lại (xem báo cáo T12b mục "Chưa làm").
    [2, "Spin Exchange", 38, "11 ninja đọc được tên ×2 + 11 mảnh/hồn + 5 vật liệu"],
    [2, "Armlet(S) Exchange", 1, "chưa chụp bên trong → 1 dòng tạm"],
    [3, "2026 - 7D Login", 7, "Day 1..7"],
    // 6 mục Phúc Lợi Ngày giữ NGUYÊN tính năng cũ của mock (review T12b điểm 1): ảnh chưa chụp bên
    // trong nhưng sự kiện này đang nhận thưởng thật từ trước ⇒ chỉ đổi tên/thời gian/vị trí menu.
    [3, "Gold Spent", 1, "types 6 — tiêu vàng, giữ quà cũ"],
    [3, "Diamond Spent", 1, "types 5 — tiêu kim cương, giữ quà cũ"],
    [3, "Arena Battle", 1, "types 12 — trận đấu trường, giữ quà cũ"],
    [3, "Ninjutsu Training", 1, "types 21 — khoá Học viện, giữ quà cũ"],
    [3, "Shadow Arena", 1, "chưa chụp bên trong → 1 dòng tạm"],
    [3, "Free Gold", 1, "types 17 — mua vàng, giữ quà cũ"],
    [3, "Free Stamina", 1, "types 16 — mua thể lực, giữ quà cũ"],
    [3, "Daily", 4, "types 19/8/10/20 — giữ tính năng cũ của mock"],
    [4, "Nạp Mỗi Ngày", 10, "$1..$800"],
    [4, "Weekly Recharge", 1, "chưa chụp bên trong → 1 dòng tạm"],
    [99, "Táo Đấu Trường", 1, ""],
    // 3 mục vòng quay = sự kiện VÒNG QUAY thật (types 101) — KHÔNG được biến thành dòng tạm.
    [99, "Gold Roulette", 1, "types 101 — vòng quay còn chạy"],
    [99, "Diamond Roulette", 1, "types 101 — vòng quay còn chạy"],
    [99, "Medal Roulette", 1, "types 101 — vòng quay còn chạy"],
    [99, "VIP Nạp Lần Đầu", 1, "chưa chụp bên trong → 1 dòng tạm"],
  ];
  for (const [card, name, n, note] of counts) {
    const g = byName(ev[card] || [], name);
    check(!!g && g.length === n, "mục " + name + " có " + (g ? g.length : 0) + "/" + n + " dòng" + (note ? " (" + note + ")" : ""));
  }

  // --- A3. quà + điều kiện của các dòng đã chụp ---
  const vip = byName(ev[1], "VIP Pack") || [];
  check(vip.every((a) => Number(a.types) === 13), "VIP Pack dùng types 13 (mốc VIP) — thanh \"13/1\" như ảnh");
  check(vip.length === 12 && String(vip[0].title).indexOf("VIP 9") > 0 && String(vip[11].title).indexOf("VIP 20") > 0,
    "VIP Pack 12 dòng đúng thứ tự VIP 9 → VIP 20 (" + vip[0].title + " … " + vip[11].title + ")");
  check(vip.every((a, i) => String(a.conditions) === "1," + (9 + i)),
    "mỗi dòng VIP ghi mốc chặn ở conditions[1] (client tô xám nút khi vip_lv < mốc — ActivityItemRender.js:97-106)");
  // ĐỦ 12 dòng như ảnh (không kiểm mẫu): VIP 9..14 = Itachi hồn ×N + cuộn nâu ×N (N = 10/20/40/60/80/100);
  // VIP 15 thêm khung; VIP 16..20 = khung Svip1..5 + chìa vàng (100..500) + bí đỏ (500..2500).
  const VIP_SOUL = [10, 20, 40, 60, 80, 100, 120];   // ảnh: VIP 9…15 = ×10/×20/×40/×60/×80/×100/×120
  const wantVip = {};
  for (let i = 0; i < VIP_SOUL.length; i++) {        // VIP 9…14
    const n = VIP_SOUL[i];
    wantVip[9 + i] = "1,20120," + n + "-1,10490," + n + (9 + i === 15 ? "-1,20,1" : "");
  }
  for (let k = 16; k <= 20; k++) {
    const j = k - 16;
    wantVip[k] = "1," + (21 + j) + ",1-1,10430," + (100 * (j + 1)) + "-1,10140," + (500 * (j + 1));
  }
  const vipBad = Object.entries(wantVip).filter(([k, want]) => {
    const row = vip.find((a) => String(a.title).indexOf("VIP " + k + "(") > 0 || String(a.title).indexOf("VIP " + k) > 0);
    return !row || itemsOf(row) !== want;
  });
  check(vip.length === 12 && Object.keys(wantVip).length === 12 && vipBad.length === 0,
    "VIP Pack: CẢ 12 dòng VIP 9…20 quà đúng ảnh (hồn Itachi + cuộn theo nhịp 10/20/40/60/80/100; " +
    "VIP 15 có khung; VIP 16…20 = khung Svip1…5 + chìa 100…500 + bí đỏ 500…2500) — sai: " +
    vipBad.map(([k]) => k).join(","));

  const equip = byName(ev[2], "Equip Exchange") || [];
  const equipWant = [
    ["99999;0;1,10430,100", "1,11010,10"],
    ["99999;0;1,10430,10", "1,11010,1"],
    ["99999;0;4,0,10000", "1,11020,10"],
    ["99999;0;4,0,1000", "1,11020,1"],
  ];
  check(equip.length === 4 && equipWant.every((w, i) => String(equip[i].conditions) === w[0] && itemsOf(equip[i]) === w[1]),
    "Equip Exchange 4 dòng: 100/10 Golden Key → rương ×10/×1, 10000/1000 KC → rương xanh ×10/×1, giới hạn x/99999 như ảnh");

  const dia = byName(ev[2], "Diamond Exchange") || [];
  check(dia.length === 4 && itemsOf(dia[0]) === "1,10470,5" && itemsOf(dia[2]) === "1,10430,25",
    "Diamond Exchange: cuộn ×5 / chìa vàng ×25 như ảnh");
  // Spin Exchange: ĐỦ 38 dòng theo đúng thứ tự ảnh — 11 ninja đọc được tên ×2 (hồn ×10 / ×50 → chìa
  // vàng ×5 / ×25), 11 dòng mảnh/hồn, 5 dòng vật liệu. (8 mục "[ninja]" của ảnh không đọc được tên ⇒ không
  // dựng, xem báo cáo.)
  const SPIN = [
    ["1,21050,10", "1,10430,5"], ["1,21050,50", "1,10430,25"],
    ["1,21030,10", "1,10430,5"], ["1,21030,50", "1,10430,25"],
    ["1,21010,10", "1,10430,5"], ["1,21010,50", "1,10430,25"],
    ["1,20990,10", "1,10430,5"], ["1,20990,50", "1,10430,25"],
    ["1,20980,10", "1,10430,5"], ["1,20980,50", "1,10430,25"],
    ["1,20950,10", "1,10430,5"], ["1,20950,50", "1,10430,25"],
    ["1,20920,10", "1,10430,5"], ["1,20920,50", "1,10430,25"],
    ["1,20910,10", "1,10430,5"], ["1,20910,50", "1,10430,25"],
    ["1,20890,10", "1,10430,5"], ["1,20890,50", "1,10430,25"],
    ["1,20870,10", "1,10430,5"], ["1,20870,50", "1,10430,25"],
    ["1,20850,10", "1,10430,5"], ["1,20850,50", "1,10430,25"],
    ["1,31604,5", "1,10430,5"], ["1,31602,5", "1,10430,5"], ["1,31605,5", "1,10430,5"],
    ["1,31603,5", "1,10430,5"], ["1,31601,5", "1,10430,5"],
    ["1,20850,100", "1,10430,5"],
    ["1,31604,500", "1,10430,5"], ["1,31602,500", "1,10430,5"], ["1,31605,500", "1,10430,5"],
    ["1,31603,500", "1,10430,5"], ["1,31601,500", "1,10430,5"],
    ["1,10140,1000", "1,10430,50"], ["1,10050,10000", "1,10140,20"], ["1,10210,1000", "1,10140,20"],
    ["1,10220,1000", "1,10210,20"], ["1,10230,1000", "1,10210,20"],
  ];
  const spin = byName(ev[2], "Spin Exchange") || [];
  const spinBad = SPIN.map((w, i) => {
    const a = spin[i];
    return !a || String(a.conditions) !== "99999;0;" + w[0] || itemsOf(a) !== w[1] ? (i + 1) + ":" + (a ? a.conditions + "→" + itemsOf(a) : "thiếu") : null;
  }).filter(Boolean);
  check(spin.length === 38 && spinBad.length === 0,
    "Spin Exchange: ĐỦ 38 dòng đúng thứ tự ảnh (11 ninja ×2 hồn ×10/×50 → chìa ×5/×25, 11 mảnh/hồn, " +
    "5 vật liệu: 1000 Bí đỏ→chìa ×50, 10000 Huân Chương→bí đỏ ×20, 1000 Kẹo/Búp bê→…, 1000 Tem→kẹo ×20) — sai: " +
    spinBad.slice(0, 4).join(" | "));

  const login7 = byName(ev[3], "2026 - 7D Login") || [];
  check(login7.every((a) => Number(a.types) === 7), "7D Login dùng types 7 (đăng nhập tích luỹ) như ảnh");
  const dayWant = ["4,0,200-1,20020,1", "3,0,200000-1,20020,1", "1,10490,20-1,20020,1",
    "1,10220,20-1,20020,1", "1,10460,200-1,20020,1", "1,10210,20-1,20020,2", "1,10140,20-1,20020,3"];
  check(login7.length === 7 && dayWant.every((w, i) => itemsOf(login7[i]) === w),
    "7D Login Day1..7 quà đúng ảnh (KC 200 / vàng 200k / cuộn / búp bê / xanh 200 / kẹo / bí ngô + Naruto)");
  check(String(login7[0].title).indexOf("2026 - 7D Login") === 0 && String(login7[0].title).indexOf(";") > 0,
    "7D Login: title \"Tên;Dòng 2\" (nút menu lấy phần trước \";\" — Activity.js:42-46)");
  // types 7: client đọc conditions[1] là CẤP ĐỘI tối thiểu và tô XÁM nút khi team_lv < mốc
  // (ActivityItemRender.js:104-108) — ghi 2 vào đó là không bấm được. Tài khoản mới có team_lv = 1.
  const teamLv = Number((await sock.ask("PlayerInfo", [])).data.player_attr.team_lv) || 0;
  const dayCond = login7.map((a) => String(a.conditions).split(","));
  check(dayCond.every((c) => Number(c[0]) >= 1 && Number(c[1]) <= teamLv),
    "7D Login: conditions \"<ngày>,<cấp đội>\" với cấp đội " + dayCond.map((c) => c[1]).join("/") +
    " ≤ team_lv " + teamLv + " ⇒ nút KHÔNG bị tô xám (ActivityItemRender.js:104-108)");

  const nap = byName(ev[4], "Nạp Mỗi Ngày") || [];
  check(nap.length === 10 && String(nap[0].conditions) === "1" && String(nap[9].conditions) === "800",
    "Nạp Mỗi Ngày 10 mốc $1..$800 (types 1 = tổng nạp)");
  // ĐỦ 10 mốc theo bảng ảnh: ninja, KC, vàng, bí đỏ = kẹo = số bậc, vật phẩm xanh (0 khi ảnh ghi "?"),
  // mì (3 mốc đầu), xương (từ $20). Ô "?" trong ảnh để TRỐNG chứ không bịa số.
  const NAP = [
    [1, 1, 1000, 1000000, 1, 0, 1, 0], [5, 2, 4000, 4000000, 4, 40, 1, 0],
    [10, 3, 5000, 5000000, 5, 0, 1, 0], [20, 7, 10000, 10000000, 10, 100, 0, 10],
    [60, 20, 30000, 30000000, 30, 300, 0, 30], [120, 40, 60000, 60000000, 60, 600, 0, 60],
    [200, 67, 100000, 100000000, 100, 1000, 0, 100], [300, 100, 150000, 150000000, 150, 1500, 0, 150],
    [500, 167, 250000, 250000000, 250, 2500, 0, 250], [800, 267, 400000, 400000000, 400, 4000, 0, 400],
  ];
  const napBad = NAP.map(([USD, ninja, kc, gold, pumpkin, green, mi, bone], i) => {
    const a = nap[i] || {};
    let want = "1,20020," + ninja + "-4,0," + kc + "-3,0," + gold + "-1,10140," + pumpkin + "-1,10210," + pumpkin;
    if (green) want += "-1,10460," + green;
    if (mi) want += "-1,180,1";
    if (bone) want += "-1,60010," + bone;
    return String(a.conditions) === String(USD) && itemsOf(a) === want ? null
      : "$" + USD + (a.conditions !== String(USD) ? " (mốc " + a.conditions + ")" : " quà " + itemsOf(a));
  }).filter(Boolean);
  check(nap.length === 10 && napBad.length === 0,
    "Nạp Mỗi Ngày: ĐỦ 10 mốc $1…$800 đúng bảng ảnh (ninja ×1…×267, KC, vàng, bí đỏ = kẹo, xanh, mì, xương) — sai: " +
    napBad.slice(0, 4).join(" | "));

  const apple = (byName(ev[99], "Táo Đấu Trường") || [])[0];
  check(!!apple && Number(apple.types) === 15 && String(apple.conditions) === "999999;0;1,10150,100" && itemsOf(apple) === "1,10430,1",
    "Táo Đấu Trường: 100 Táo → 1 Chìa khóa vàng, 11/999999, types 15 như ảnh");

  // --- A4. mục "chưa chụp bên trong" VÀ không có tính năng cũ ⇒ 1 dòng tạm types 100 (TYPE_ONLY_SHOW) ---
  // 10 mục Đổi Thưởng chưa chụp + Shadow Arena + Daily + 3 mục nạp + VIP Nạp Lần Đầu = 16.
  const REAL_GROUP3 = ["2026 - 7D Login", "Gold Spent", "Diamond Spent", "Arena Battle", "Ninjutsu Training",
    "Free Gold", "Free Stamina", "Daily"];
  const ph = groups(ev[2]).filter((g) => ["Equip Exchange", "Diamond Exchange", "Spin Exchange"].indexOf(menuName(g)) < 0);
  const otherPh = [].concat(
    groups(ev[3] || []).filter((g) => REAL_GROUP3.indexOf(menuName(g)) < 0),
    groups(ev[4] || []).filter((g) => menuName(g) !== "Nạp Mỗi Ngày"),
    groups(ev[99] || []).filter((g) => menuName(g) !== "Táo Đấu Trường" && Number(g[0].types) !== 101));
  const allPh = ph.concat(otherPh);
  check(allPh.length === 15 && allPh.every((g) => g.length === 1 && Number(g[0].types) === 100 &&
    String(g[0].content || "").indexOf("Đang cập nhật") === 0),
    "15 mục \"chưa chụp bên trong\" (không có tính năng cũ) = 1 dòng tạm types 100 với nội dung \"Đang cập nhật\" (" + allPh.length + ")");
  // 6 mục Phúc Lợi Ngày đã chụp được TÊN nhưng chưa chụp bên trong: giữ types thật của sự kiện mock cũ
  // (chỗ đang nhận thưởng thật) — không được biến thành types 100.
  const keepType = { "Gold Spent": 6, "Diamond Spent": 5, "Arena Battle": 12, "Ninjutsu Training": 21,
    "Free Gold": 17, "Free Stamina": 16 };
  // "Daily" (ảnh chưa chụp bên trong) giữ 4 sự kiện cũ của mock thay vì xoá: 19 quay vòng quay, 8 mở
  // rương ×10, 10 dùng vật phẩm, 20 cướp mỏ — bảng side_effects vẫn có chỗ cộng tiến độ.
  const daily = (byName(ev[3] || [], "Daily") || []).map((a) => Number(a.types)).sort((x, y) => x - y);
  check(JSON.stringify(daily) === JSON.stringify([8, 10, 19, 20]),
    "mục Daily giữ 4 loại sự kiện cũ của mock (8/10/19/20) nên tính năng nhận thưởng cũ không mất — " + daily.join(","));
  check(Object.keys(keepType).every((n) => {
    const g = byName(ev[3] || [], n) || [];
    return g.length === 1 && Number(g[0].types) === keepType[n] &&
      Number(String(g[0].conditions).split(",")[0]) > 0 && String(g[0].items || "").length > 0;
  }), "6 mục Phúc Lợi Ngày giữ loại sự kiện thật (Gold Spent 6, Diamond Spent 5, Arena Battle 12, " +
    "Ninjutsu Training 21, Free Gold 17, Free Stamina 16) và vẫn có mốc + quà để nhận");

  // --- A5. thời gian THẬT như ảnh ---
  const now = Math.floor(Date.now() / 1000);
  const wk = login7[0];
  const wkLen = Number(wk.to_time) - Number(wk.from_time);
  check(vnText(wk.from_time).endsWith("23:00") && vnText(wk.to_time).endsWith("22:59") && wkLen === 7 * 86400 - 60,
    "7D Login: chu kỳ tuần 23:00 (from " + vnText(wk.from_time) + " → to " + vnText(wk.to_time) + ")");
  check((Number(wk.from_time) - vnParse("2026-10-25 23:00")) % (7 * 86400) === 0,
    "cửa sổ tuần bám đúng mốc 2026-10-25 23:00 như ảnh (không trôi)");
  check(Number(wk.from_time) <= now && now <= Number(wk.to_time), "cửa sổ tuần đang chứa hôm nay");
  const nap0 = nap[0];
  check(vnText(nap0.from_time).endsWith("23:00") && vnText(nap0.to_time).endsWith("22:59") &&
    Number(nap0.to_time) - Number(nap0.from_time) === 86400 - 60,
    "Nạp Mỗi Ngày: chu kỳ ngày 23:00 (from " + vnText(nap0.from_time) + " → to " + vnText(nap0.to_time) + ")");
  check((Number(nap0.from_time) - vnParse("2026-10-31 23:00")) % 86400 === 0,
    "cửa sổ ngày bám đúng mốc 2026-10-31 23:00 như ảnh");
  check(vnText(vip[0].from_time) === "2026-09-24 23:00" && vnText(vip[0].to_time) === "2036-09-21 23:00",
    "VIP Pack: 2026.9.24 23:00 – 2036.9.21 23:00 như ảnh (dài hạn, không lặp)");
  check(vnText(equip[0].from_time) === "2023-12-31 23:00" && vnText(equip[0].to_time) === "2030-12-31 22:59",
    "Đổi Thưởng: 2023.12.31 23:00 – 2030.12.31 22:59 như ảnh");
  check(vnText(apple.from_time) === "2020-01-01 07:00" && vnText(apple.to_time) === "2033-05-18 10:33",
    "Táo Đấu Trường: 2020.1.1 07:00 – 2033.5.18 10:33 như ảnh");

  // --- A6. tiến độ tài khoản mới (không seed) ---
  const list = ((await sock.ask("GetAllEventsProcess", [])).data || {}).process_list || [];
  const pmap = {};
  for (const p of list) pmap[p.event_id] = p;
  const all = Object.values(ev).reduce((a, b) => a.concat(b), []);
  const vipLv = Number(((await sock.ask("PlayerInfo", [])).data || {}).player_attr.vip_lv) || 0;
  const badStart = all.filter((a) => {
    const row = pmap[a.id] || {};
    // types 7 = số ngày đã đăng nhập (1 sau lần đầu); types 13 = cấp VIP hiện tại (ảnh "13/1"); còn lại 0.
    const want = Number(a.types) === 7 ? 1 : Number(a.types) === 13 ? vipLv : 0;
    return Number(row.process || 0) !== want || Number(row.has_received || 0) !== 0;
  });
  check(all.length > 0 && badStart.length === 0,
    "tài khoản mới: tiến độ 0 (types 7 = 1, types 13 = cấp VIP " + vipLv + "), has_received = 0 — sai " +
    badStart.map((a) => a.id + "=" + ((pmap[a.id] || {}).process)).join(","));

  // ================= B. Đổi thưởng types 15 qua WS =================
  const bagItems = async () => Object.values((((await sock.ask("BagInfo", [])).data) || {}).items || {});
  const itemNum = async (id) => {
    const row = (await bagItems()).find((x) => Number(x.item_id) === Number(id));
    return row ? Number(row.amount) : 0;
  };
  const attr = async () => ((await sock.ask("PlayerInfo", [])).data || {}).player_attr || {};

  // B1. thiếu vật phẩm (100 Chìa khóa vàng): báo lỗi nêu đúng tên + KHÔNG trừ gì
  const before1 = await attr();
  const r1 = await sock.ask("ReceivedEventAward", [15, equip[0].id]);
  const after1 = await attr();
  const msg1 = String((r1.error && r1.error.msg) || "");
  check(!!r1.error && msg1.indexOf("Chìa khóa vàng") >= 0,
    "đổi khi thiếu vật phẩm → lỗi nêu đúng món (\"Không đủ Chìa khóa vàng (cần 100)\"): " + msg1);
  check(Number(after1.gold) === Number(before1.gold) && Number(after1.stone) === Number(before1.stone),
    "lượt đổi hỏng không trừ tiền");

  // B2. thiếu kim cương (100000): lỗi nêu số cần
  const r2 = await sock.ask("ReceivedEventAward", [15, dia[0].id]);
  check(!!r2.error && String(r2.error.msg).indexOf("kim cương") >= 0,
    "đổi khi thiếu kim cương → lỗi \"Không đủ kim cương (cần 100000)\": " + String((r2.error && r2.error.msg) || ""));

  // B3. đủ vật phẩm (1000 KC → rương ×1): trừ KC, +1 rương, +1 lượt đổi
  const stone0 = Number((await attr()).stone);
  const chest0 = await itemNum(11020);
  const ok1 = await sock.ask("ReceivedEventAward", [15, equip[3].id]);
  const stone1 = Number((await attr()).stone);
  const chest1 = await itemNum(11020);
  const pmap2 = {};
  for (const p of (((await sock.ask("GetAllEventsProcess", [])).data || {}).process_list || [])) pmap2[p.event_id] = p;
  check(!ok1.error && stone0 - stone1 === 1000, "đổi đủ điều kiện: trừ đúng 1000 kim cương (" + (stone0 - stone1) + ")");
  check(chest1 - chest0 === 1, "rương nhận vào túi: +" + (chest1 - chest0));
  check(Number((pmap2[equip[3].id] || {}).process) === 1, "lượt đổi của nhân vật +1 (process = 1)");
  check(Number((pmap2[equip[3].id] || {}).has_received) === 0,
    "types 15 KHÔNG đánh dấu đã nhận (client vẽ nút Đổi cho mọi lượt — ActivityItemRender.js:116-118)");
  const ok2 = await sock.ask("ReceivedEventAward", [15, equip[3].id]);
  check(!ok2.error && Number((Number((await attr()).stone))) === stone1 - 1000, "đổi lượt 2 vẫn được, trừ tiếp 1000 KC");

  // B4. VIP chưa đủ (types 13, dòng VIP 20): chặn bằng lỗi VIP
  const vip20 = vip[11];
  const r4 = await sock.ask("ReceivedEventAward", [13, vip20.id]);
  const msg4 = String((r4.error && r4.error.msg) || "");
  // Câu lỗi phải NÊU SỐ VIP cần (errors.noVip(need) đi qua withNeed) — truyền chuỗi "VIP 20" thì mất số.
  check(!!r4.error && msg4.indexOf("VIP") >= 0 && msg4.indexOf("(cần 20)") >= 0,
    "dòng VIP 20 khi tài khoản chưa đủ VIP → lỗi VIP kèm SỐ cần: " + msg4);

  // B5. dòng "Đang cập nhật" (types 100) không nhận được gì
  const tmpRow = (byName(ev[3], "Daily") || [])[0];
  const r5 = await sock.ask("ReceivedEventAward", [100, tmpRow.id]);
  check(!!r5.error, "mục \"Đang cập nhật\" (types 100) từ chối nhận thưởng: " + String((r5.error && r5.error.msg) || ""));

  // ===== E. VÒNG QUAY còn chạy (review T12b điểm 1): 3 mục Gold/Diamond/Medal Roulette = types 101 =====
  const roulette = ["Gold Roulette", "Diamond Roulette", "Medal Roulette"].map((n) => (byName(ev[99], n) || [])[0]);
  check(roulette.every((a) => a && Number(a.types) === 101),
    "3 mục Roulette là sự kiện VÒNG QUAY thật (types 101 = ActiveView.TYPE_ZUAN_PAN, client vẽ icon bánh xe) — " +
    roulette.map((a) => (a ? a.types : "thiếu")).join(","));
  const lucky = ((await sock.ask("LuckyInfo", [])).data) || {};
  const luckyIds = Object.keys(lucky.luckys || {}).sort();
  check(luckyIds.length === 3 && roulette.every((a) => !!lucky.luckys[a.id] && Array.isArray(lucky.items[a.id]) && lucky.items[a.id].length > 0),
    "LuckyInfo có vòng quay cho CẢ 3 mục (id " + luckyIds.join(",") + ") — không trả map rỗng");
  const wheel = lucky.luckys[roulette[0].id] || {};
  // Quay xong nhận thưởng NGẪU NHIÊN nên hiệu số ví không đo được giá một lượt (có giải cũng là vàng/kim
  // cương) — đo bằng BỘ ĐẾM LƯỢT ĐÃ QUAY của server (PlayerLuckyInfo) là chắc chắn.
  const used0 = ((await sock.ask("PlayerLuckyInfo", [roulette[0].id])).data) || {};
  const spinGold = await sock.ask("Lucky", [roulette[0].id, 1, 1]);
  const used1 = ((await sock.ask("PlayerLuckyInfo", [roulette[0].id])).data) || {};
  check(!spinGold.error && ((spinGold.data || {}).logs || []).length === 1,
    "quay VÒNG QUAY VÀNG 1 lượt vẫn được (log trả về 1 dòng): " + JSON.stringify(spinGold.error || (spinGold.data || {}).logs));
  check(Number(used1.gold) === Number(used0.gold) + 1,
    "quay vàng: bộ đếm lượt quay vàng +1 (giá mỗi lượt = gold_cost " + wheel.gold_cost + ", " +
    Number(used0.gold) + " → " + Number(used1.gold) + ")");
  // Quay kim cương: so bằng BỘ ĐẾM LƯỢT ĐÃ QUAY (PlayerLuckyInfo) vì giải thưởng có thể cũng là kim cương
  // nên hiệu số ví không phản ánh đúng giá một lượt.
  const usedB = ((await sock.ask("PlayerLuckyInfo", [roulette[1].id])).data) || {};
  const spinStone = await sock.ask("Lucky", [roulette[1].id, 2, 1]);
  const usedA = ((await sock.ask("PlayerLuckyInfo", [roulette[1].id])).data) || {};
  check(!spinStone.error && ((spinStone.data || {}).logs || []).length === 1 &&
    Number(usedA.stone) === Number(usedB.stone) + 1,
    "quay VÒNG QUAY KIM CƯƠNG 1 lượt vẫn được, bộ đếm lượt quay kim cương +1 (" +
    Number(usedB.stone) + " → " + Number(usedA.stone) + ")");
  // Bộ đếm lượt quay tính RIÊNG từng vòng quay: quay ở Gold không làm tăng "đã quay" của 2 vòng kia.
  const otherA = ((await sock.ask("PlayerLuckyInfo", [roulette[2].id])).data) || {};
  const goldA = ((await sock.ask("PlayerLuckyInfo", [roulette[0].id])).data) || {};
  check(Number(otherA.gold) === 0 && Number(otherA.stone) === 0 && Number(goldA.gold) === Number(used0.gold) + 1,
    "mỗi vòng quay có bộ đếm RIÊNG (Medal Roulette vẫn 0/0 sau khi quay Gold; Gold = " + Number(goldA.gold) + ") — " +
    JSON.stringify({ medal: otherA, gold: goldA }));

  // ===== F. 6 mục Phúc Lợi Ngày giữ tính năng cũ: hành động thật vẫn làm tiến độ tăng + nhận được =====
  const actOf = (name) => (byName(ev[3], name) || [])[0] || {};
  const procOf = async (id) => {
    const list = (((await sock.ask("GetAllEventsProcess", [])).data || {}).process_list || []);
    const row = list.find((p) => Number(p.event_id) === Number(id)) || {};
    return Number(row.process) || 0;
  };
  const freeSp = actOf("Free Stamina");
  const p16 = await procOf(freeSp.id);
  const buySp = await sock.ask("BuyGoods2", [1001]);                  // mua thể lực bằng kim cương
  const p16b = await procOf(freeSp.id);
  check(!buySp.error && p16b === p16 + 1, "Free Stamina (types 16) +1 sau khi mua thể lực (" + p16 + " → " + p16b + ")");
  const goldBeforeClaim = Number((await attr()).gold);
  const claimSp = await sock.ask("ReceivedEventAward", [16, freeSp.id]);
  const goldAfterClaim = Number((await attr()).gold);
  check(!claimSp.error && goldAfterClaim - goldBeforeClaim === 50000,
    "nhận được thưởng Free Stamina như trước T12b: +50.000 vàng (" + (goldAfterClaim - goldBeforeClaim) + ")");
  const freeGold = actOf("Free Gold");
  const p17 = await procOf(freeGold.id);
  await sock.ask("BuyGoods2", [2001]);                                // mua vàng
  check(await procOf(freeGold.id) === p17 + 1, "Free Gold (types 17) +1 sau khi mua vàng");
  const claimG = await sock.ask("ReceivedEventAward", [17, freeGold.id]);
  check(!claimG.error, "nhận được thưởng Free Gold (50 kim cương) như trước T12b");
  sock.close();

  // ================= C. chu kỳ mới → reset (dùng chính hàm thời gian của server) =================
  {
    const ACT = require(path.join(SERVER, "activity_store"));
    const nowSec = Math.floor(Date.now() / 1000);
    const st = { misc: {}, attr: { vip_lv: 3 } };
    ACT.resetIfNewCycle(nowSec, st);                                  // ghi mốc chu kỳ hiện tại
    const weekly = ACT.ALL.find((a) => Number(a.types) === 7);
    const daily = ACT.ALL.find((a) => a.cycle === "day");
    const forever = ACT.ALL.find((a) => a.cycle === "forever");
    for (const a of [weekly, daily, forever]) { ACT.progress(st)[a.id] = 4; ACT.received(st)[a.id] = 1; }
    ACT.login(st).days = 5;
    const rolled = ACT.resetIfNewCycle(nowSec + 8 * 86400, st);       // 8 ngày sau: tuần + ngày đều sang chu kỳ mới
    check(rolled >= 2, "sang chu kỳ mới: " + rolled + " sự kiện có chu kỳ được reset");
    check(ACT.progress(st)[weekly.id] === undefined && ACT.received(st)[weekly.id] === undefined,
      "mục tuần (7D Login): tiến độ + đã nhận về 0 ở chu kỳ mới");
    check(ACT.progress(st)[daily.id] === undefined, "mục ngày (Nạp Mỗi Ngày): tiến độ về 0 ở chu kỳ mới");
    check(ACT.progress(st)[forever.id] === 4 && ACT.received(st)[forever.id] === 1,
      "sự kiện dài hạn (VIP Pack / Đổi Thưởng / Táo Đấu Trường) KHÔNG bị reset");
    check(ACT.login(st).days === 0, "đếm ngày đăng nhập (types 7) reset theo chu kỳ");
    const w1 = ACT.windowOf(weekly, nowSec), w2 = ACT.windowOf(weekly, nowSec + 8 * 86400);
    check(w2.from > w1.from && w2.to - w2.from === w1.to - w1.from,
      "chu kỳ mới cùng độ dài, dời đúng 7 ngày (" + vnText(w1.from) + " → " + vnText(w2.from) + ")");
  }

  // --- C2. đường NHẬN cũng tự sang chu kỳ mới: không chặn oan bằng cờ "đã nhận" của chu kỳ trước và
  //         không cho nhận sớm bằng tiến độ cũ (người chơi để màn Hoạt động mở qua mốc 23:00).
  {
    const ERR = require(path.join(SERVER, "errors"));
    const S = require(path.join(SERVER, "state"));
    const ACT = require(path.join(SERVER, "activity_store"));
    const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
    const st = S.getState();
    const nowSec = Math.floor(Date.now() / 1000);
    // Mục chu kỳ NGÀY, đường nhận thường (không phải 100/101/15/13).
    const daily = ACT.ALL.find((a) => a.cycle === "day" && [100, 101, 13, 15].indexOf(Number(a.types)) < 0);
    check(!!daily, "có mục chu kỳ NGÀY để kiểm đường nhận sang chu kỳ mới (" + (daily && daily.title) + ")");
    ACT.resetIfNewCycle(nowSec, st);                                    // mốc = chu kỳ hiện tại
    // Giả trạng thái "chu kỳ TRƯỚC": mốc lùi 1 chu kỳ, tiến độ 9 và đã nhận 1 (bằng tiến độ cũ thì mục
    // này đủ mốc ⇒ nếu handler không tự sang chu kỳ mới thì nó sẽ trả "đã nhận" thay vì "chưa đủ mốc").
    // Mốc của chu kỳ trước = from hiện tại - 1 chu kỳ (không dùng windowOf cho quá khứ xa: sự kiện bắt
    // đầu từ mốc trong file nên trước đó sẽ bị kẹp về chu kỳ đầu).
    S.miscGet("evCycle", () => ({}))[daily.id] = ACT.windowOf(daily, nowSec).from - 86400;
    ACT.progress(st)[daily.id] = 9;
    ACT.received(st)[daily.id] = 1;
    const reply = handlers.ReceivedEventAward([Number(daily.types), daily.id]);
    check(!!reply && !!reply.error && reply.error.code === ERR.CODE.ACTIVITY_NOT_MET,
      "nhận ngay sau mốc chu kỳ mới → dùng tiến độ của CHU KỲ MỚI (lỗi 'chưa đủ mốc', không phải 'đã nhận'): " +
      JSON.stringify(reply && reply.error));
    check(ACT.received(st)[daily.id] === undefined && ACT.progress(st)[daily.id] === undefined,
      "tiến độ + cờ đã nhận của chu kỳ trước bị xoá ngay trong lần nhận (" +
      JSON.stringify({ p: ACT.progress(st)[daily.id], r: ACT.received(st)[daily.id] }) + ")");
  }

  // --- C3. đường NHẬN THÀNH CÔNG của types 13 (VIP Pack): đủ VIP thì trao đúng quà + đánh dấu đã nhận
  //         (bài kiểm qua WS chỉ kiểm được ca BỊ CHẶN vì tài khoản mới chưa đủ VIP).
  {
    const ERR = require(path.join(SERVER, "errors"));
    const S = require(path.join(SERVER, "state"));
    const ACT = require(path.join(SERVER, "activity_store"));
    const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
    const st = S.getState();
    const vipRows = ACT.ALL.filter((a) => Number(a.types) === 13).sort((a, b) => a.id - b.id);
    const top = vipRows[vipRows.length - 1];
    check(vipRows.length === 12 && !!top, "có 12 dòng types 13 để kiểm đường nhận (" + vipRows.length + ")");
    ACT.resetIfNewCycle(Math.floor(Date.now() / 1000), st);
    S.attr.vip_lv = 20;                                // mốc cao nhất trong ảnh (Svip 5)
    const bag0 = JSON.parse(JSON.stringify(st.items || {}));
    const reply = handlers.ReceivedEventAward([13, top.id]);
    const bag1 = st.items || {};
    const want = { 25: 1, 10430: 500, 10140: 2500 };    // khung Svip5 + chìa vàng 500 + bí đỏ 2500
    const got = {};
    for (const id of Object.keys(want)) got[id] = Number(bag1[id] || 0) - Number(bag0[id] || 0);
    check(!reply.error && Object.keys(want).every((id) => got[id] === want[id]),
      "đủ VIP 20 → nhận được VIP Pack Svip5: khung ×1 + chìa ×500 + bí đỏ ×2500 — " + JSON.stringify(got));
    check(Number(ACT.received(st)[top.id]) === 1, "nhận xong đánh dấu ĐÃ NHẬN (client vẽ nút 'Đã nhận')");
    const again = handlers.ReceivedEventAward([13, top.id]);
    check(!!again.error && again.error.code === ERR.CODE.ACTIVITY_CLAIMED,
      "nhận lần 2 bị chặn: " + JSON.stringify(again && again.error));
    S.attr.vip_lv = 8;                                 // trả lại mức của tài khoản mới cho các bài kiểm sau
  }

  // --- C4. types 15 trả bằng VẬT PHẨM (Táo Đấu Trường: 100 Táo → 1 chìa vàng) + mục "Daily" đã khôi phục
  {
    const ERR = require(path.join(SERVER, "errors"));
    const S = require(path.join(SERVER, "state"));
    const ACT = require(path.join(SERVER, "activity_store"));
    const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
    const st = S.getState();
    ACT.resetIfNewCycle(Math.floor(Date.now() / 1000), st);
    const apple = ACT.ALL.find((a) => Number(a.types) === 15 && String(a.title).indexOf("Táo Đấu Trường") === 0);
    check(!!apple, "có mục Táo Đấu Trường (types 15 trả bằng vật phẩm) để kiểm");
    const TÁO = 10150, KEY = 10430;
    // (a) THIẾU vật phẩm: 99 Táo ⇒ lỗi nêu đúng tên + số cần, KHÔNG trừ gì
    st.items[TÁO] = 99;
    const bad = handlers.ReceivedEventAward([15, apple.id]);
    check(!!bad.error && String(bad.error.msg).indexOf("Táo") >= 0 && String(bad.error.msg).indexOf("100") >= 0 &&
      Number(st.items[TÁO]) === 99,
      "thiếu Táo (99/100) → lỗi nêu đúng \"Không đủ Táo (cần 100)\" và không trừ: " + JSON.stringify(bad.error && bad.error.msg));
    // (b) ĐỦ 100 Táo ⇒ trừ đúng 100, nhận 1 chìa vàng, lượt đổi +1
    const key0 = Number(st.items[KEY] || 0);
    st.items[TÁO] = 100;
    const ok = handlers.ReceivedEventAward([15, apple.id]);
    check(!ok.error && Number(st.items[TÁO] || 0) === 0 && Number(st.items[KEY] || 0) === key0 + 1,
      "đủ 100 Táo → trừ hết Táo, +1 Chìa khóa vàng (" + key0 + " → " + Number(st.items[KEY] || 0) + ")");
    check(Number(ACT.progress(st)[apple.id]) === 1, "lượt đổi của Táo Đấu Trường +1");
    // (c) mục "Daily" khôi phục (types 19 quay vòng quay 5 lượt): đủ mốc thì nhận được 100 KC
    const daily19 = ACT.ALL.find((a) => Number(a.types) === 19);
    const stone0 = Number(S.attr.stone || 0);
    ACT.progress(st)[daily19.id] = Number(String(daily19.conditions).split(",")[0]) || 5;
    const dl = handlers.ReceivedEventAward([19, daily19.id]);
    check(!dl.error && Number(S.attr.stone) === stone0 + 100 && Number(ACT.received(st)[daily19.id]) === 1,
      "mục Daily (types 19) đủ mốc → +100 kim cương và đánh dấu đã nhận (" + stone0 + " → " + Number(S.attr.stone) + ")");
  }

  // ================= D. hết lượt đổi (mock riêng, lịch sự kiện có lượt = 1) =================
  {
    fs.mkdirSync(OUT, { recursive: true });
    const copyFile = path.join(OUT, "events_limit_copy.json");
    const doc = JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8"));
    const row = doc.events.find((e) => Number(e.id) === Number(equip[3].id));
    check(!!row, "bản sao lịch sự kiện: tìm thấy dòng đổi thưởng " + equip[3].id);
    row.conditions = "1;0;4,0,1000";                                  // giới hạn 1 lượt cho bài kiểm
    fs.writeFileSync(copyFile, JSON.stringify(doc, null, 1) + "\n", "utf8");
    const limitPort = PORTS.mockPort(11);
    const log = fs.openSync(path.join(OUT, "mock_limit.log"), "w");
    const child = spawn(process.execPath, ["index.js"], {
      cwd: SERVER, detached: true, stdio: ["ignore", log, log],
      env: Object.assign({}, process.env, {
        MOCK_PORT: String(limitPort), GAME_EVENTS_FILE: copyFile, MOCK_TEST: "1", MOCK_RESET: "0", MOCK_LOG_CMDS: "0",
      }),
    });
    const shutdown = () => new Promise((res) => {
      try { http.get({ host: "127.0.0.1", port: limitPort, path: "/__shutdown" }, (r) => { r.resume(); r.on("end", res); }).on("error", res); }
      catch (e) { res(); }
    });
    let up = false;
    for (let i = 0; i < 80 && !up; i++) {
      up = await new Promise((res) => {
        const req = http.get({ host: "127.0.0.1", port: limitPort, path: "/static/clientConfigData.json" }, (r) => { r.resume(); res(r.statusCode === 200); });
        req.on("error", () => res(false));
      });
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    check(up, "mock riêng cho bài kiểm hết lượt chạy ở cổng " + limitPort + " với lịch sự kiện sao lưu");
    if (up) {
      const p2 = await freshPlayer(limitPort, "t12b_limit");
      const a = await p2.sock.ask("ReceivedEventAward", [15, equip[3].id]);
      check(!a.error, "lượt 1 (giới hạn 1): đổi được");
      const b = await p2.sock.ask("ReceivedEventAward", [15, equip[3].id]);
      check(!!b.error && String(b.error.msg).indexOf("lượt") >= 0,
        "lượt 2 khi đã hết lượt → lỗi \"hết lượt\": " + String((b.error && b.error.msg) || ""));
      const stoneAfter = Number(((await p2.sock.ask("PlayerInfo", [])).data || {}).player_attr.stone);
      check(stoneAfter === 10000 - 1000, "lượt bị chặn không trừ thêm kim cương (còn " + stoneAfter + ")");
      p2.sock.close();
    }
    await shutdown();
    try { child.kill(); } catch (e) { /* đã thoát theo /__shutdown */ }
    fs.closeSync(log);
  }

  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
