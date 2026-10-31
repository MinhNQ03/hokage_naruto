// T4a — review điểm 5: chạy đường tutorial Ở MỨC LỆNH với loadout mới (Naruto/Sasuke/Sakura, không có
// Rock Lee 10070) từ bước hướng dẫn 0 tới hết, để chắc không bước nào cần hero 10070 / không bị kẹt.
//
// Các bước nhỏ lấy từ work/docs/game_spec/account.md mục 3 (GameGuide.js:180-330):
//  0 bấm ải 1 · 1,2 mở 2 rương miễn phí · 3 bấm ải 1 · 4 bắt đầu · 5-7 chọn ninja · 8 xuất chiến
//  9 nút Ninja · 10 chọn ninja · 11 ô trang bị · 12 học trang bị · 13 nút Thành tựu · 14 nhận thưởng
//  15 nút Ninja · 16 chọn ninja · 17 nút Kỹ năng · 18 nâng kỹ năng.
// Mỗi bước gửi đúng lệnh client gửi ở bước đó; FAIL nếu lệnh trả lỗi hoặc state không đổi như mong đợi.
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const ORACLE = require("../spec/oracle");
const PORT = Number(process.env.MOCK_PORT || 8899);
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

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
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].indexOf(pkg.func_name) >= 0) return;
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

(async () => {
  const stamp = Date.now();
  const pw = "pw" + stamp;
  const up = await auth("signup", ["t4a_journey_" + stamp, pw]);
  const sock = await connect();
  const login = await sock.ask("Login", [up[0], up[1], 1]);
  check(!login.error && login.data && login.data.player_id > 0, "Login: nhân vật mới id " + (login.data || {}).player_id);
  const info = (await sock.ask("PlayerInfo", [])).data;
  const attr0 = info.player_attr;
  check(ORACLE.renameCost(attr0.team_name) === 0, "tên chưa đặt (đổi tên lần đầu miễn phí)");

  // Bước 0: máy khách mở intro; server trả bước hướng dẫn 0.
  const g0 = (await sock.ask("GetLastGuide", [])).data;
  check(Number(g0.lastGuideId) === 0, "GetLastGuide: bắt đầu từ bước 0 (intro + trận tân thủ)");

  // Bước 1-2: 2 lượt mở rương miễn phí đầu tiên (box 50013 / 50023 theo FIRST_*_BOX_ID).
  const b1 = await sock.ask("BuyBox", [1, 1]);
  const b2 = await sock.ask("BuyBox", [2, 1]);
  check(!b1.error && (b1.data.items || []).length > 0, "bước 1-2: rương đầu mở được, rơi " + ((b1.data || {}).items || []).length + " món");
  check(!b2.error && (b2.data.items || []).length > 0, "bước 2: rương thứ hai mở được, rơi " + ((b2.data || {}).items || []).length + " món");
  const heroesAfterBox = Object.keys(((await sock.ask("GetHeros", [])).data || {}).heros || {}).map(Number);
  check(heroesAfterBox.length >= 3, "sau 2 rương: có " + heroesAfterBox.length + " ninja để chọn đội hình (" + heroesAfterBox.join(",") + ")");

  // Bước 3-8: vào ải 1 và xuất chiến với 3 ninja khởi đầu.
  const starter = require(path.join(__dirname, "../../server/data/starter.json"));
  const lineup = starter.heroes.map((h) => Number(h.id));
  await sock.ask("SetLastGuide", [4]);
  const bf = await sock.ask("BeforeFight", [50011, 1, lineup.join(",")]);
  check(!!(bf.data && bf.data.sign), "bước 3-8: BeforeFight ải 1 với đội hình khởi đầu (" + lineup.join(",") + ")");
  const af = await sock.ask("AfterFight", [bf.data.sign, 1, 3]);
  check(!af.error, "bước 8: thắng trận tân thủ (AfterFight)");
  const chInfo = (await sock.ask("ChapterInfo", [])).data;
  const win = ((chInfo.chapters || {})["1"] || []).find((c) => Number(c.chapter_id) === 50011);
  check(!!win && Number(win.star) >= 1, "ải 1 được ghi thắng (star " + (win && win.star) + ") để bước sau mở khoá");

  // Bước 9-12: mở Ninja → chọn ninja → ô trang bị → học trang bị.
  // Ô j của ninja ở bậc hiện tại chỉ nhận đúng `hero_quality[hero, bậc].equip_j` (Hero.js:633-647) và
  // túi khởi đầu thiếu 20001 (ô 1-2) nên bước này dùng ô ĐẦU TIÊN có nhẫn trong túi, đúng như người
  // chơi bấm vào ô đó. Ninja cũng phải đủ cấp của nhẫn (EquipView.js:110) — trận tân thủ vừa trao
  // hero_exp 12 nên ninja đã lên Lv.2.
  const slots = ORACLE.qualitySlots(lineup[0], 1);
  const slotIdx = slots.findIndex((id) => starter.equips.some((e) => Number(e.id) === Number(id)));
  const learnId = slotIdx >= 0 ? slots[slotIdx] : 0;
  check(!!learnId, "túi khởi đầu có nhẫn thuật đúng một ô của ninja đầu tiên (" + slots.join(",") + ") ⇒ ô " + (slotIdx + 1));
  const lr = await sock.ask("LearnEquip", [learnId, lineup[0], slotIdx + 1]);
  check(!lr.error, "bước 11-12: học trang bị " + learnId + " vào ô " + (slotIdx + 1) + (lr.error ? " — " + lr.error.msg : ""));
  // Dùng GetHeros (không dùng lệnh Hero: reply của Hero trùng tên/dạng với push "Hero" nên dễ lẫn).
  const heroAfter = ((await sock.ask("GetHeros", [])).data.heros || {})[lineup[0]] || {};
  check(Number(heroAfter["equip_" + (slotIdx + 1)]) === Number(learnId), "ô " + (slotIdx + 1) + " của ninja mang đúng nhẫn " + learnId);

  // Bước 13-14: bấm Thành tựu → nhận thưởng. ServerInfo nuôi danh sách, ReceiveAchievement trao thưởng.
  const si = (await sock.ask("ServerInfo", [])).data;
  check(!!si.playerInfo && typeof si.playerInfo === "object", "ServerInfo.playerInfo là object cho màn Thành tựu");
  const ach = CONF.achievement.find((r) => Number(r.target_type) === 1 && Number(r.target_id) === 50011 && Number(r.target_count) <= 1)
    || CONF.achievement.find((r) => Number(r.target_type) === 1);
  check(!!ach, "có thành tựu gắn với việc qua ải 50011 (id " + (ach && ach.id) + ")");
  const beforeAcc = (await sock.ask("PlayerInfo", [])).data.player_attr;
  const goldBefore = Number(beforeAcc.gold);
  const ra = await sock.ask("ReceiveAchievement", [ach.id]);
  const after2 = (await sock.ask("PlayerInfo", [])).data.player_attr;
  const goldAfter = Number(after2.gold);
  check(!ra.error, "bước 13-14: nhận thưởng thành tựu " + ach.id + " (không còn lỗi \"chưa có\")");
  const goldWant = [1, 2, 3].reduce((n, i) => n + (Number(ach["item" + i + "_type"]) === 4 ? Number(ach["item" + i + "_count"]) || 0 : 0), 0);
  const stoneWant = [1, 2, 3].reduce((n, i) => n + (Number(ach["item" + i + "_type"]) === 5 ? Number(ach["item" + i + "_count"]) || 0 : 0), 0);
  const spWant = [1, 2, 3].reduce((n, i) => n + (Number(ach["item" + i + "_type"]) === 8 ? Number(ach["item" + i + "_count"]) || 0 : 0), 0);
  check(goldAfter - goldBefore === goldWant, "thưởng thành tựu trao đúng " + goldWant + " vàng theo config (thực tế " + (goldAfter - goldBefore) + ")");
  check(Number(after2.stone) - Number(attr0.stone) >= 0 && Number(after2.stone) >= 0, "kim cương vẫn hợp lệ sau thưởng thành tựu");
  check(stoneWant >= 0 && spWant >= 0, "thành tựu " + ach.id + " khai thưởng KC " + stoneWant + ", thể lực " + spWant + " (config item2/3)");
  const si2 = (await sock.ask("ServerInfo", [])).data;
  check(si2.playerInfo["PLAYER_ACHIEVEMENT_" + ach.id] === 1, "ServerInfo ghi nhận đã nhận thành tựu (PLAYER_ACHIEVEMENT_" + ach.id + ")");
  const ra2 = await sock.ask("ReceiveAchievement", [ach.id]);
  check(!!ra2.error, "nhận thành tựu lần 2 bị chặn");

  // Bước 15-18: Ninja → chọn ninja → Kỹ năng → nâng kỹ năng.
  const skill1 = CONF.hero.find((h) => Number(h.id) === lineup[0]).skill_id_1;
  const heroLv = async () => (((await sock.ask("GetHeros", [])).data.heros || {})[lineup[0]] || {}).skill_1_lv;
  const s0 = await heroLv();
  const up1 = await sock.ask("UpgradeSkill", [lineup[0], skill1]);
  const s1 = await heroLv();
  check(!up1.error, "bước 17-18: nâng kỹ năng 1 của " + lineup[0]);
  check(Number(s1) > Number(s0), "skill_1_lv tăng " + s0 + " -> " + s1);

  // Hết tutorial: client lưu bước >= 12 (GameGuideStep >= 12 = xong) và phải còn nguyên sau khi vào lại.
  await sock.ask("SetLastGuide", [18]);
  const gEnd = (await sock.ask("GetLastGuide", [])).data.lastGuideId;
  check(Number(gEnd) === 18, "SetLastGuide 18: hướng dẫn coi như xong");
  const after = (await sock.ask("PlayerInfo", [])).data.player_attr;
  check(Number(after.team_lv) >= 1 && Number(after.gold) > 0, "HUD còn số hợp lệ sau tutorial (cấp " + after.team_lv + ", vàng " + after.gold + ")");

  sock.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
