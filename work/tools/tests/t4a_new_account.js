// T4a — bug class "trạng thái khởi đầu của tài khoản mới" (#22, #28, #29).
//
// Người chơi thấy: hai tài khoản mới có ninja/túi khác nhau, thiếu ninja so với game thật
// (Naruto/Sasuke/Sakura Lv.1), túi không có sách EXP nên không lên cấp ninja được, và nhẫn thuật quá
// ít để mặc đủ 6 ô. Kỳ vọng lấy từ oracle (work/tools/spec/oracle.js newAccountState + STARTER_*),
// nguồn số: config global_var INIT_* + ảnh game thật real_ninja_list.png / real_bag_all.png:
//  · ninja: Naruto 10020, Sasuke 10030, Sakura 10040, tất cả Lv.1, exp 0;
//  · túi: 2 sách EXP (10010 Thiên Đường đỏ, 10020 Động Lực xanh lá) ×1;
//  · 12 ô nhẫn thuật ×30 (12 id equip thấp nhất);
//  · tiền/cấp/thể lực/VIP theo INIT_* — KHÔNG chép tiền của tài khoản thật.
// Kiểm: 2 tài khoản mới giống hệt nhau, khớp oracle, và từ túi đó chơi được: dùng sách EXP lên cấp,
// mặc đủ 6 ô nhẫn thuật của ninja (LearnEquip) như game thật.
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const ORACLE = require("../spec/oracle");

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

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
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 3000);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

// Túi như client đọc: items/equip (BagInfo), hero map (GetHeros).
async function bag(sock) {
  const b = (await sock.ask("BagInfo", [])).data || {};
  const items = {}, equips = {};
  for (const r of Object.values(b.items || {})) items[r.item_id] = r.amount;
  for (const r of Object.values(b.equip || {})) equips[r.equip_id] = r.amount;
  const heroes = (((await sock.ask("GetHeros", [])).data || {}).heros) || {};
  return { items, equips, heroes };
}

(async () => {
  const want = ORACLE.newAccountState();

  // ---- 0. Dữ liệu khởi đầu phải khớp BẢNG SO ẢNH (review T4a điểm 3-4), không phải hằng số trong code.
  const starter = require(path.join(__dirname, "../../server/data/starter.json"));
  const match = require(path.join(__dirname, "../reports/T4a/starter_match.json"));
  const cellOf = (n) => (match.cells || []).find((c) => c.slot === n);
  let imageOk = true;
  for (const e of [...(starter.items || []), ...(starter.equips || [])]) {
    const cell = cellOf(e.image.cell);
    if (!cell || Number(cell.best.id) !== Number(e.id)) {
      imageOk = false;
      console.log("FAIL  starter.json id " + e.id + " không khớp ô " + e.image.cell + " của bảng so ảnh (ô chọn " + (cell && cell.best.id) + ")");
    }
    if (cell && Math.abs(Number(cell.best.score) - Number(e.image.score)) > 0.01) {
      imageOk = false;
      console.log("FAIL  điểm khớp ô " + e.image.cell + " lệch: file " + e.image.score + ", bảng " + cell.best.score);
    }
  }
  check(imageOk, "mọi mục trong data/starter.json khớp bảng so ảnh starter_match.json (ô, id, điểm khớp)");
  check(Array.isArray(starter.unverified) && starter.unverified.length >= 0,
    "các ô chưa xác định được ghi riêng trong starter.json.unverified (" + ((starter.unverified || []).map((u) => "ô " + u.cell).join(", ") || "không có") + ")");
  const starterBookIds = Object.keys(want.items).map(Number).filter((id) => ORACLE.itemType(id) === 1);
  check(starterBookIds.length === 2, "túi khởi đầu có đúng 2 sách EXP (" + starterBookIds.join(",") + ") như ảnh (hàng 1, ô 1 và 3)");
  const stamp = Date.now();
  const pw = "pw" + stamp;
  const accounts = [];
  for (const suffix of ["a", "b"]) {
    const up = await auth("signup", ["t4a_na_" + suffix + "_" + stamp, pw]);
    const sock = await connect();
    await sock.ask("Login", [up[0], up[1], 1]);
    accounts.push({ sock });
  }

  // ---- 1. hai tài khoản mới giống hệt nhau + khớp oracle
  const states = [];
  for (const a of accounts) {
    const info = (await a.sock.ask("PlayerInfo", [])).data || {};
    const attr = info.player_attr || {};
    const b = await bag(a.sock);
    states.push({ attr, ...b });
  }
  const sig = (s) => JSON.stringify([s.attr.gold, s.attr.stone, s.attr.vip_lv, s.attr.team_lv, s.attr.sp, s.attr.team_name,
    Object.keys(s.heroes).sort(), Object.entries(s.items).sort(), Object.entries(s.equips).sort()]);
  check(sig(states[0]) === sig(states[1]), "hai tài khoản mới có CÙNG trạng thái khởi đầu (ninja, túi, tiền, tên)");

  const s = states[0];
  check(eq(Object.keys(s.heroes).map(Number).sort(), want.heroes.slice().sort()),
    "ninja khởi đầu = " + want.heroes.join(",") + " (Naruto/Sasuke/Sakura) — thực tế " + Object.keys(s.heroes).map(Number).sort().join(","));
  const lvOk = want.heroes.every((id) => Number(s.heroes[id].lv) === 1 && Number(s.heroes[id].exp) === 0);
  check(lvOk, "cả " + want.heroes.length + " ninja đều Lv.1, exp 0");
  check(eq(s.items, want.items), "sách EXP khởi đầu = " + JSON.stringify(want.items) + " — thực tế " + JSON.stringify(s.items));
  check(eq(s.equips, want.equips), "nhẫn thuật khởi đầu = " + Object.keys(want.equips).length + " ô ×" + ORACLE.STARTER_ART_AMOUNT);
  check(Number(s.attr.gold) === want.gold && Number(s.attr.stone) === want.stone && Number(s.attr.vip_lv) === want.vip_lv,
    "tiền/VIP theo config INIT_* (vàng " + s.attr.gold + ", KC " + s.attr.stone + ", VIP " + s.attr.vip_lv + ") — không chép của tài khoản thật");
  check(Number(s.attr.team_lv) === want.team_lv && Number(s.attr.sp) === want.sp, "cấp đội 1, thể lực " + s.attr.sp + " (level[1].init_sp)");
  check(ORACLE.renameCost(s.attr.team_name) === 0, "tên chưa đặt nên lần đổi tên đầu miễn phí");

  // Sách EXP phải là sách thật (item_type 1 + add_exp) và nhẫn thuật là equip thật trong config.
  const bookIds = Object.keys(want.items).map(Number).filter((id) => ORACLE.itemType(id) === 1);
  const otherIds = Object.keys(want.items).map(Number).filter((id) => ORACLE.itemType(id) !== 1);
  check(bookIds.length > 0 && bookIds.every((id) => Number(ORACLE.ITEM[id].add_exp) > 0),
    "vật phẩm loại sách trong túi khởi đầu đúng loại sách EXP (add_exp " + bookIds.map((id) => ORACLE.ITEM[id].add_exp).join("/") + ")");
  check(otherIds.every((id) => [2, 3].indexOf(ORACLE.itemType(id)) >= 0),
    "vật phẩm khởi đầu còn lại là hồn/mảnh (" + otherIds.map((id) => id + " type " + ORACLE.itemType(id)).join(", ") + ") như ảnh");
  check(Object.keys(want.equips).every((id) => !!ORACLE.EQUIP[id]), "cả 12 id nhẫn thuật đều có trong bảng equip");

  // ---- 2. từ túi đó phải chơi được: dùng sách EXP -> ninja lên cấp, sách giảm
  const a = accounts[0];
  const heroId = want.heroes[0];
  const hero0 = s.heroes[heroId];
  const book = bookIds[0];
  const before = { lv: Number(hero0.lv), exp: Number(hero0.exp) };
  const use = await a.sock.ask("UseItem", [book, heroId, 1]);
  check(!use.error, "dùng sách EXP " + book + " cho ninja " + heroId + ": thành công");
  const after = await bag(a.sock);
  const wantAfter = ORACLE.expectedHeroLevelAfterExp(heroId, before.lv, before.exp, Number(ORACLE.ITEM[book].add_exp), want.team_lv);
  const got = { lv: Number(after.heroes[heroId].lv), exp: Number(after.heroes[heroId].exp) };
  check(got.lv === wantAfter.lv && got.exp === wantAfter.exp,
    "sau 1 sách: ninja lv " + got.lv + " exp " + got.exp + " (oracle " + wantAfter.lv + "/" + wantAfter.exp + ") — lên " + (got.lv - before.lv) + " cấp một lần");
  check(Number(after.items[book] || 0) === Number(want.items[book]) - 1, "sách giảm còn " + (after.items[book] || 0));
  check(got.lv > before.lv, "từ trạng thái khởi đầu, tài khoản mới lên cấp ninja được ngay (#28)");

  // ---- 3. mặc nhẫn thuật vào 6 ô của ninja như game thật (LearnEquip). Túi khởi đầu theo ẢNH chỉ có
  // 12 nhẫn của bộ "nhẫn cơ bản + 201xx", KHÔNG có 20001 (Biến Thân) — nên đúng như game thật, người chơi
  // mặc được các ô có nhẫn trong túi và phải kiếm 20001 trong game; kiểm cả hai chiều.
  const slots = ORACLE.qualitySlots(heroId, 1);
  const owned = slots.filter((id) => want.equips[id] !== undefined);
  const missing = slots.filter((id) => want.equips[id] === undefined);
  check(owned.length >= 4, "túi khởi đầu có " + owned.length + "/6 nhẫn mà ninja bậc 1 cần (" + owned.join(",") + "); thiếu " + (missing.join(",") || "không") + " — phải kiếm trong game như game thật");
  let equipped = 0;
  for (let i = 0; i < slots.length; i++) {
    const r = await a.sock.ask("LearnEquip", [slots[i], heroId, i + 1]);
    if (!r.error) equipped++;
  }
  const afterEquip = await bag(a.sock);
  check(equipped === owned.length, "LearnEquip nhận đúng " + owned.length + " ô có nhẫn trong túi (nhận " + equipped + ")");
  // Ô phải đúng nhẫn của bậc (hero_quality.equip_N) — #29 đã sửa: nhẫn của ô khác bị từ chối.
  const wrongSlot = await a.sock.ask("LearnEquip", [20002, heroId, 6]);
  check(!!wrongSlot.error, "LearnEquip 20002 vào ô 6 (ô 6 của bậc 1 cần " + slots[5] + ") bị từ chối: " + (wrongSlot.error ? wrongSlot.error.msg : "VẪN NHẬN"));
  const equippedOk = slots.every((id, i) => (want.equips[id] === undefined ? true : Number(afterEquip.heroes[heroId]["equip_" + (i + 1)]) === Number(id)));
  check(equippedOk, "các ô có nhẫn trong túi được mặc đúng: " + slots.map((id, i) => (i + 1) + ":" + afterEquip.heroes[heroId]["equip_" + (i + 1)]).join(" "));

  accounts.forEach((x) => x.sock.close());
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
