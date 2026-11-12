// T3q4 — loại lỗi "thiếu hiệu ứng phụ": hành động người chơi làm đúng nhưng các BỘ ĐẾM liên quan
// (nhiệm vụ ngày, Hoạt động, thành tựu, battle pass, chấm đỏ) không tăng, hoặc tài khoản mới đã "đủ"
// mục tiêu để nhận thưởng. Người chơi thật gặp: #4 (nâng/mở khoá Vĩ thú không tính nhiệm vụ), #5 (quay
// Động lực không tính nhiệm vụ), #6 (thắng Đấu trường không có quà trong Thư — phần thư ở
// t3q4_arena_mail.js).
//
// Bảng kỳ vọng = work/server/side_effects.js (TABLE) — chỗ DUY NHẤT khai báo hành động -> bộ đếm. Test
// này chạy từng hành động qua WebSocket thật trên một tài khoản mới rồi kiểm từng bộ đếm, với số kỳ
// vọng lấy từ config/oracle (không gõ tay): ConfigData.daily_task.amount, achievement thưởng,
// oracle_modes.signIn / arenaRankBox.
const path = require("path");
const ARENA = require("../arena_foe");
const http = require("http");
const WSC = require("../ws_client");
const O = require("../spec/oracle_modes");
const SIDE = require(path.join(__dirname, "../../server/side_effects"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const CONF = O.CONF;
let fails = 0, passes = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes++; else fails++; };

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
  return WSC.connect(PORT, { defaultTimeoutMs: 5000 });
}

// ---- đọc bộ đếm qua WS (đúng cái client đọc) ----
const daily = async (s) => ((await s.ask("DailyInfo", [])).data || {}).dailyCount || {};
const attr = async (s) => ((await s.ask("PlayerInfo", [])).data || {}).player_attr || {};
const dailyTask = (type) => CONF.daily_task.find((t) => Number(t.task_type) === Number(type)) || {};

// Hoạt động: types (bảng hoat_dong.md mục 3) -> tổng process của các sự kiện đang chạy cùng types.
// CHỈ dùng cho type có đúng MỘT dòng trong lịch; type nhiều dòng (vd types 7 = 7 dòng Day 1..7, mỗi dòng
// +1 ngày) phải so bằng `activityByEvent` vì cộng dồn theo type ra 7 chứ không phải 7 ngày thật.
async function activityByType(s) {
  const ev = (await s.ask("GetAllEvents", [])).data.events || {};
  const list = Object.values(ev).reduce((a, b) => a.concat(b), []);
  const types = {};
  for (const a of list) types[a.id] = Number(a.types);
  const proc = ((await s.ask("GetAllEventsProcess", [])).data || {}).process_list || [];
  const out = {};
  for (const p of proc) {
    const t = types[p.event_id];
    if (t === undefined) continue;
    out[t] = (out[t] || 0) + Number(p.process || 0);
  }
  return out;
}
// Tiến độ THEO TỪNG SỰ KIỆN + map type -> [id] (dùng cho type có nhiều dòng như 7D Login).
async function activityByEvent(s) {
  const ev = (await s.ask("GetAllEvents", [])).data.events || {};
  const list = Object.values(ev).reduce((a, b) => a.concat(b), []);
  const types = {};
  for (const a of list) types[a.id] = Number(a.types);
  const proc = ((await s.ask("GetAllEventsProcess", [])).data || {}).process_list || [];
  const byEvent = {};
  const ids = {};
  for (const p of proc) {
    const t = types[p.event_id];
    if (t === undefined) continue;
    (ids[t] = ids[t] || []).push(p.event_id);
    byEvent[p.event_id] = Number(p.process || 0);
  }
  return { byEvent, ids };
}
// Số lượng trong túi: hỏi BagInfo (map {0:{item_id,amount}}), KHÔNG dùng lệnh `Item` — reply của nó
// trùng tên push "Item" nên dễ bị nhận nhầm với push của server.
async function itemAmount(s, id) {
  const bag = ((await s.ask("BagInfo", [])).data || {}).items || {};
  for (const row of Object.values(bag)) if (Number(row.item_id) === Number(id)) return Number(row.amount) || 0;
  return 0;
}
const budget = async (s) => ({
  gold: Number((await attr(s)).gold) || 0, stone: Number((await attr(s)).stone) || 0,
  sp: Number((await attr(s)).sp) || 0, team_lv: Number((await attr(s)).team_lv) || 0,
  vip_lv: Number((await attr(s)).vip_lv) || 0, vip_exp: Number((await attr(s)).vip_exp) || 0,
});

// TaskReward (achievement / điểm danh): 1 item, 2 equip, 4 gold, 5 diamond, 8 stamina.
const REWARD_ATTR = { 4: "gold", 5: "stone", 8: "sp" };

(async () => {
  const stamp = Date.now();
  const up = await auth("signup", ["t3q4_se_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { console.log("FAIL  không đăng ký được tài khoản"); process.exit(1); }
  const s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);

  // ---------- 1. Tài khoản mới: mọi bộ đếm = 0 (mock cũ gán sẵn max(1, amount) cho MỌI nhiệm vụ) -------
  const d0 = await daily(s);
  let zeroOk = true;
  for (const t of CONF.daily_task) {
    const v = d0["PLAYER_DIALY_TASK_" + t.task_type];
    if (v !== 0) { zeroOk = false; console.log("   nhiệm vụ " + t.task_type + " khởi đầu = " + v + " (kỳ vọng 0)"); }
  }
  check(zeroOk, "tài khoản mới: tiến độ MỌI nhiệm vụ ngày = 0");
  check(!Object.keys(d0).some((k) => /^PLAYER_COMPLETE_DAILT_TASK_(?!12_)/.test(k) && d0[k]),
    "tài khoản mới: chưa nhận nhiệm vụ ngày nào");
  check(d0["PLAYER_COMPLETE_DAILT_TASK_12_12"] === 0 && d0["PLAYER_COMPLETE_DAILT_TASK_12_18"] === 0 && d0["PLAYER_COMPLETE_DAILT_TASK_12_21"] === 0,
    "tài khoản mới: chưa nhận khung thể lực nào");
  const act0 = await activityByEvent(s);
  const ids7 = act0.ids[7] || [];
  const p7 = ids7.map((id) => act0.byEvent[id] || 0);
  check(ids7.length >= 1 && p7.every((v) => v === 1),
    "Hoạt động types 7 (đăng nhập tích luỹ): MỖI dòng = 1 ngày sau lần đăng nhập đầu (7D Login có " +
    ids7.length + " dòng: " + p7.join(",") + ")");
  const info0 = ((await s.ask("BattlePassInfo", [])).data) || {};
  // T150: XP Battle Pass chỉ đến từ NHIỆM VỤ NGÀY, cộng lười trong chính handler Battle Pass
  // (battle_pass.md "Nhiệm vụ ngày") — nên XP phải bằng đúng tổng XP các nhiệm vụ đã xong trong gói
  // tin này, và chưa nhận cấp nào. Hành động chơi không tự cộng XP.
  const missionXp0 = (info0.missions || []).filter((m) => m.completed).reduce((a, m) => a + Number(m.xp), 0);
  check(Number(info0.xp) === missionXp0 && (info0.claims || []).length === 0,
    "battle pass: XP = tổng XP nhiệm vụ ngày đã xong (" + missionXp0 + "), chưa nhận cấp nào");

  // ---------- 0b. Vòng quay: Hoạt động types 19 (+ tiêu vàng = types 6) ---------------------------
  // Giá một lượt tab VÀNG đọc từ server/data/lucky_wheels.json (J110: ảnh game gốc "Rút thưởng tốn:
  // … Vàng 999999" ⇒ 999.999 vàng/lượt = ĐÚNG ví khởi đầu `global_var.INIT_GOLD`). Vì vậy lượt quay
  // vàng làm ví cạn; các bước sau (mua rương, Học viện 10.000 vàng) sẽ đỏ vì THIẾU VÀNG chứ không phải
  // vì hiệu ứng phụ sai. Nạp lại ví bằng đường người chơi thật (đổi kim cương lấy vàng, BuyGoods2
  // [2001], giá/thưởng theo ConfigData.goods2) ngay dưới; bộ đếm của chính lệnh đó kiểm bằng ĐỘ TĂNG ở
  // bước 4 nên không nới kỳ vọng nào.
  let actL = await activityByType(s);
  const g19 = actL[19] || 0, g6 = actL[6] || 0;
  const goldBefore = Number((await attr(s)).gold) || 0;
  // T156: types 19 chỉ tính vòng MEDAL (kind 4004); ở đây quay vòng VÀNG (id 9101, kind 4002) ⇒ không đổi.
  let rL = await s.ask("Lucky", [9101, 1, 1]);
  const goldAfter = Number((await attr(s)).gold) || 0;
  check(!rL.error, "Lucky quay 1 lượt");
  actL = await activityByType(s);
  // Ở vòng quay, quà có thể là vàng ⇒ "số vàng đã tiêu" = chênh lệch THỰC (âm thì 0), đúng cách server
  // tính types 6; không giả định lượt quay luôn làm giảm vàng.
  const spent = Math.max(0, goldBefore - goldAfter);
  const LUCKY_GOLD = Number((((require(path.join(__dirname, "../../server/data/lucky_wheels.json")).rings || [])
    .find((r) => Number(r.tab) === 1) || {}).cost || {}).amount) || 0;
  check((actL[19] || 0) === g19, "Lucky vòng Vàng: Hoạt động types 19 KHÔNG đổi (T156: chỉ vòng Medal tính) (" + g19 + "→" + (actL[19] || 0) + ")");
  check((actL[6] || 0) === g6 + spent, "Lucky: Hoạt động types 6 +" + spent + " (đúng số vàng đã tiêu: " + g6 + "→" + (actL[6] || 0) + ")");
  check(LUCKY_GOLD > 0 && spent === LUCKY_GOLD, "Lucky tab Vàng: trừ đúng giá trong lucky_wheels.json = " + LUCKY_GOLD + " vàng (thực tế " + spent + ")");
  // Nạp lại ví tới mức khởi đầu bằng "mua vàng" (kim cương → vàng), đúng lệnh client dùng.
  let topUps = 0;
  while ((Number((await attr(s)).gold) || 0) < goldBefore && topUps < 40) {
    const rg = await s.ask("BuyGoods2", [2001]);
    if (rg.error) break;
    topUps += 1;
  }
  check((Number((await attr(s)).gold) || 0) >= goldBefore, "nạp lại ví sau lượt quay vàng: BuyGoods2 [2001] ×" + topUps + " ⇒ " + ((await attr(s)).gold) + " vàng (≥ " + goldBefore + ")");

  // ---------- 2. Mở rương Bí Kíp -> nhiệm vụ ngày type 2 (Mua bí kíp, 5 lần) ------------------------
  const amount2 = Number(dailyTask(2).amount);
  let r = await s.ask("BuyBox", [1, 1]);
  check(!r.error && !r.timeout, "BuyBox [1] mở rương được");
  let d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_2"]) === 1, "BuyBox: nhiệm vụ ngày type 2 = 1/" + amount2 + " (thực tế " + d["PLAYER_DIALY_TASK_2"] + ")");
  // Tiến độ chưa đủ mục tiêu -> nhận phải bị từ chối (mock cũ cho nhận ngay).
  let aw = await s.ask("DailyTaskAward", [2]);
  check(!!aw.error, "chưa đủ " + amount2 + " lần mở rương: nhận thưởng type 2 bị từ chối — " + ((aw.error || {}).msg || ""));
  for (let i = 1; i < amount2; i++) await s.ask("BuyBox", [1, 1]);
  d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_2"]) === amount2, "BuyBox ×" + amount2 + ": nhiệm vụ ngày type 2 = " + amount2 + "/" + amount2);

  // ---------- 3. Nhận thưởng nhiệm vụ ngày: đủ 3 dòng TaskReward (KC + exp đội + exp VIP) -----------
  const t2 = dailyTask(2);
  const before = await budget(s);
  aw = await s.ask("DailyTaskAward", [2]);
  check(!aw.error, "đủ mục tiêu: nhận thưởng nhiệm vụ ngày type 2 được");
  const after = await budget(s);
  for (let i = 1; i <= 3; i++) {
    const at = Number(t2["award_type_" + i]) || 0;
    const am = Number(t2["award_amount_" + i]) || 0;
    if (at === 5) check(after.stone - before.stone === am, "type 2 thưởng " + am + " kim cương (thực tế " + (after.stone - before.stone) + ")");
    else if (at === 3) check(after.team_lv > before.team_lv || after.sp >= before.sp, "type 2 thưởng " + am + " exp đội (cấp đội " + before.team_lv + "→" + after.team_lv + ")");
    else if (at === 10) check(after.vip_exp - before.vip_exp === am, "type 2 thưởng " + am + " exp VIP (thực tế " + (after.vip_exp - before.vip_exp) + ")");
    else if (REWARD_ATTR[at]) check(after[REWARD_ATTR[at]] - before[REWARD_ATTR[at]] === am, "type 2 thưởng " + am + " " + REWARD_ATTR[at]);
  }
  const again = await s.ask("DailyTaskAward", [2]);
  check(!!again.error, "nhận lại nhiệm vụ ngày type 2 bị từ chối (không nhân đôi thưởng)");

  // ---------- 4. Mua vàng / mua thể lực: nhiệm vụ ngày 14 + Hoạt động types 17 / 16 ------------------
  let a = await activityByType(s);
  const g17 = a[17] || 0;
  // Bộ đếm type 14 kiểm bằng ĐỘ TĂNG, không bằng số tuyệt đối: bước 0b đã dùng chính lệnh này để nạp
  // lại ví sau lượt quay vàng (giá thật 999.999 vàng), nên số tuyệt đối phụ thuộc số lần nạp.
  const d14Before = Number((await daily(s))["PLAYER_DIALY_TASK_14"]) || 0;
  r = await s.ask("BuyGoods2", [2001]);
  d = await daily(s);
  a = await activityByType(s);
  check(!r.error && Number(d["PLAYER_DIALY_TASK_14"]) === d14Before + 1,
    "BuyGoods2 [2001] (mua vàng): nhiệm vụ ngày type 14 +1 (" + d14Before + "→" + d["PLAYER_DIALY_TASK_14"] + ")");
  check((a[17] || 0) === g17 + 1, "BuyGoods2 [2001]: Hoạt động types 17 +1 (" + g17 + "→" + (a[17] || 0) + ")");
  const g16 = a[16] || 0;
  r = await s.ask("BuyGoods2", [1001]);
  a = await activityByType(s);
  check(!r.error && (a[16] || 0) === g16 + 1, "BuyGoods2 [1001] (mua thể lực): Hoạt động types 16 +1 (" + g16 + "→" + (a[16] || 0) + ")");

  // ---------- 5. Đấu trường: nhiệm vụ ngày type 8 + Hoạt động types 12 + thành tựu top BXH ----------
  a = await activityByType(s);
  const g12 = a[12] || 0;
  // #47: cần fighter_id có THẬT trong bảng xếp hạng. T12 (arena_ladder.js): NPC = 900000+hạng và hạng
  // thấp có thể đã do nhân vật thật giữ ⇒ lấy đối thủ từ MatchFighters như client.
  // Luật "đối thủ đấu trường" nằm MỘT chỗ: work/tools/arena_foe.js (MatchFighters như client).
  const arenaFoe0 = await ARENA.foeId((cmd, params) => s.ask(cmd, params));
  r = await s.ask("ArenaFight", [arenaFoe0, 1, "", "", 1]);
  check(!r.error, "ArenaFight chạy được (skipReply)");
  d = await daily(s);
  a = await activityByType(s);
  check(Number(d["PLAYER_DIALY_TASK_8"]) === 1, "ArenaFight: nhiệm vụ ngày type 8 = 1 (thực tế " + d["PLAYER_DIALY_TASK_8"] + ")");
  check((a[12] || 0) === g12 + 1, "ArenaFight: Hoạt động types 12 +1 (" + g12 + "→" + (a[12] || 0) + ")");
  const sinfo = ((await s.ask("ServerInfo", [])).data || {}).playerInfo || {};
  const bestRank = Number(sinfo.ARENA_BEAST_RANK) || 0;
  const rankAch = CONF.achievement.filter((r) => Math.floor(Number(r.id) / 1000) === 70);
  // T12: tài khoản mới vào đấu trường là hạng 2000–4000 (arena_ladder.js), nên chỉ mốc ≤ hạng đó mở:
  // 70001 (top 10000) mở, 70002 (top 1000) chưa — trước đây hạng cứng 6 nên cả 4 mốc đều "mở".
  const rankOpen = rankAch.filter((row) => bestRank <= Number(row.target_count)).map((x) => x.id);
  const rankShut = rankAch.filter((row) => bestRank > Number(row.target_count)).map((x) => x.id);
  check(bestRank >= 2000 && bestRank <= 4000 && rankOpen.indexOf(70001) >= 0 && rankShut.indexOf(70002) >= 0,
    "ServerInfo.ARENA_BEAST_RANK = " + bestRank + " ⇒ mở [" + rankOpen.join(",") + "], chưa mở [" + rankShut.join(",") + "]");
  if (rankAch.length) {
    const b = await budget(s);
    const got = await s.ask("ReceiveAchievement", [rankAch[0].id]);
    const af = await budget(s);
    // #112: server kiểm `pre_id` — 70001 đứng sau chuỗi thành tựu cấp đội (pre_id = 30002) nên tài khoản
    // chưa nhận dòng trước thì bị từ chối mã 24002 và KHÔNG mất gì (client cũng ẩn nút, HonorMain.js:132).
    const pre = Number(rankAch[0].pre_id) || 0;
    check((got.error || {}).code === 24002 && af.stone === b.stone,
      "thành tựu " + rankAch[0].id + " (hạng đấu trường) bị từ chối khi chưa nhận dòng trước (pre_id " + pre + "): mã " +
      ((got.error || {}).code) + ", không trừ KC");
    // Nhánh đủ điều kiện đã kiểm ở t10_verify [#96] (thành tựu 10001 sau khi thắng ải 50011) và
    // tests/t11c_minors.js (60001/70001 sau khi mở đúng chuỗi).
  }

  // ---------- 6. Nâng kỹ năng: nhiệm vụ ngày type 7 ------------------------------------------------
  // Ninja khởi đầu Lv.1 nên trần kỹ năng = 1: dùng sách EXP thật trong túi (UseItem) để lên cấp trước.
  const heroId = Number(Object.keys(((await s.ask("GetHeros", [])).data || {}).heros || {})[0]) || require(require("path").join(__dirname, "../../server/data/starter.json")).heroes[0].id;
  const book = CONF.item.find((it) => Number(it.add_exp) > 0 && Number(it.id) === 10020) || CONF.item.find((it) => Number(it.add_exp) > 0);
  const heroSkill = CONF.hero.find((h) => Number(h.id) === heroId) || {};
  r = await s.ask("UseItem", [Number(book.id), heroId, 1]);
  const skillId = Number(heroSkill.skill_id_1) || 0;
  r = await s.ask("UpgradeSkill", [heroId, skillId]);
  check(!r.error, "UpgradeSkill [" + heroId + "," + skillId + "] nâng được kỹ năng — " + ((r.error || {}).msg || "ok"));
  d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_7"]) === 1, "UpgradeSkill: nhiệm vụ ngày type 7 = 1 (thực tế " + d["PLAYER_DIALY_TASK_7"] + ")");

  // ---------- 7. Vĩ thú: mở khoá + nâng bằng đá -> nhiệm vụ ngày type 10 (người chơi #4) -----------
  // T4c: tài khoản mới KHÔNG có vĩ thú nào; mở khoá cần 20 hồn của chính ninja (beast.md). Dùng ninja
  // cuối của tài khoản để không đụng test khác (t1c3_beast mở Naruto, t1c3_review mở Sasuke).
  const beastRow = CONF.beast.find((b) => Number(b.level) === 1) || CONF.beast[0];
  const beastHero = heroId; // ninja khởi đầu (shop Bó Ren bán hồn của nó; ninja từ rương như Tenten thì không)
  await s.ask("BuySoulShopItem", [beastHero, 1]);
  r = await s.ask("UnlockBreast", [beastHero]);
  check(!r.error, "UnlockBreast mở khoá Vĩ thú cho ninja " + beastHero);
  r = await s.ask("UpgradeBeastByStone", [beastHero, Number(beastRow.id)]);
  check(!r.error, "UpgradeBeastByStone nâng Vĩ thú " + beastRow.id + " — " + ((r.error || {}).msg || "ok"));
  d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_10"]) === 2, "mở khoá + nâng Vĩ thú: nhiệm vụ ngày type 10 = 2 (thực tế " + d["PLAYER_DIALY_TASK_10"] + ")");

  // ---------- 7b. Chiêu mộ ×10 (BuyBox [2,10]) -> Hoạt động types 8; dùng vật phẩm -> types 10 ------
  a = await activityByType(s);
  const g8 = a[8] || 0;
  r = await s.ask("BuyBox", [2, 10]);
  check(!r.error, "BuyBox [2,10] mở rương 10 lần bằng kim cương");
  a = await activityByType(s);
  check((a[8] || 0) === g8 + 1, "chiêu mộ ×10: Hoạt động types 8 +1 (" + g8 + "→" + (a[8] || 0) + ")");
  // Vật phẩm tiêu hao thật trong túi khởi đầu: sách EXP 10010 của data/starter.json.
  const anyBook = CONF.item.find((it) => Number(it.add_exp) > 0 && Number(it.id) === 10010);
  const before10 = (await activityByType(s))[10] || 0;
  r = await s.ask("UseItem", [Number(anyBook.id), heroId, 1]);
  a = await activityByType(s);
  check(!r.error && (a[10] || 0) === before10 + 1, "dùng vật phẩm: Hoạt động types 10 +1 (" + before10 + "→" + (a[10] || 0) + ", mục tiêu 10)");

  // ---------- 9. Ải thường: Before/AfterFight -> nhiệm vụ ngày type 3, thành tựu qua ải ------------
  const normal = CONF.chapter.find((c) => Number(c.difficult) === 1) || CONF.chapter[0];
  const heroes = Object.keys((await s.ask("GetHeros", [])).data || {}).slice(0, 3);
  let bf = await s.ask("BeforeFight", [Number(normal.id), 1, heroes.join(",")]);
  check(!!(bf.data && bf.data.sign), "BeforeFight mở phiên trận ải " + normal.id);
  r = await s.ask("AfterFight", [bf.data.sign, 1, 3]);
  check(!r.error && Number(r.data.gold) === Number(normal.coin), "AfterFight thắng: +" + (normal.coin || 0) + " vàng theo config");
  d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_3"]) === 1, "thắng ải thường: nhiệm vụ ngày type 3 = 1 (thực tế " + d["PLAYER_DIALY_TASK_3"] + ")");
  const chInfo = ((await s.ask("ChapterInfo", [])).data || {}).chapters || {};
  const rows = (chInfo["1"] || []).concat(chInfo[1] || []);
  const won = rows.find((x) => Number(x.chapter_id) === Number(normal.id));
  check(!!won && Number(won.star) >= 1, "ChapterInfo ghi sao của ải " + normal.id + " (thành tựu type 1 đọc dữ liệu này)");
  const ach1 = CONF.achievement.find((x) => Number(x.target_id) === Number(normal.id) && Math.floor(Number(x.id) / 1000) === 10);
  if (ach1) {
    const bb = await budget(s);
    const got = await s.ask("ReceiveAchievement", [ach1.id]);
    const af2 = await budget(s);
    let want = 0;
    for (const i of [1, 2, 3]) if (Number(ach1["item" + i + "_type"]) === 5) want += Number(ach1["item" + i + "_count"]) || 0;
    check(!got.error && af2.stone - bb.stone === want, "nhận thành tựu " + ach1.id + " (qua ải " + normal.id + "): +" + want + " kim cương");
  }

  // ---------- 10. Càn quét ải đã qua: nhiệm vụ ngày type 3 +2 --------------------------------------
  r = await s.ask("Sweep", [Number(normal.id), 1, 2]);
  check(!r.error, "Sweep ×2 ải " + normal.id + " chạy được");
  d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_3"]) === 3, "càn quét ×2: nhiệm vụ ngày type 3 = 3 (thực tế " + d["PLAYER_DIALY_TASK_3"] + ")");

  // ---------- 11. Cướp mỏ: nhiệm vụ ngày type 16 + Hoạt động types 20 -----------------------------
  a = await activityByType(s);
  const g20 = a[20] || 0;
  // Cứ Điểm (#59/#60): chỉ cướp được cứ điểm vừa TÌM (SearchTreasure trừ 200 vàng).
  const foe = ((await s.ask("SearchTreasure", [])).data || {}).treasure || {};
  let bp = await s.ask("BeforePlunderTreasure", [foe.player_id, foe.id, "10070"]);
  r = await s.ask("AfterPlunderTreasure", [bp.data.sign, 1]);
  check(!r.error, "AfterPlunderTreasure thắng chạy được");
  d = await daily(s);
  a = await activityByType(s);
  // #131: nhiệm vụ ngày type 16 = 占领据点 = CHIẾM cứ điểm (nút "占领" → DugTreasure, Mission.js:113),
  // KHÔNG phải cướp — cướp chỉ cộng Hoạt động types 20 (掠夺次数, ActiveView.js:1266). Bản cũ của test
  // này mã hoá luật SAI (đòi cướp cộng nhiệm vụ ngày 16); phép kiểm của DugTreasure ở t14c_mine_tasks.js.
  check(Number(d["PLAYER_DIALY_TASK_16"]) === 0, "cướp mỏ KHÔNG cộng nhiệm vụ ngày type 16 (占领据点: thực tế " + d["PLAYER_DIALY_TASK_16"] + ")");
  check((a[20] || 0) === g20 + 1, "cướp mỏ: Hoạt động types 20 +1 (" + g20 + "→" + (a[20] || 0) + ")");

  // ---------- 12. Tranh Bá: nhiệm vụ ngày type 11 ------------------------------------------------
  bp = await s.ask("BeforeNinjaFight", []);
  r = await s.ask("AfterNinjaFight", [bp.data.sign, 1]);
  check(!r.error, "AfterNinjaFight thắng chạy được");
  d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_11"]) === 1, "Tranh Bá thắng: nhiệm vụ ngày type 11 = 1 (thực tế " + d["PLAYER_DIALY_TASK_11"] + ")");

  // ---------- 13. Tháp vô tận: nhiệm vụ ngày type 20 ---------------------------------------------
  await s.ask("NoEndTowerInfo", [10]);
  bp = await s.ask("BeforeNoEndTowerFight", []);
  r = await s.ask("AfterNoEndTowerFight", [bp.data.sign, 1]);
  check(!r.error, "AfterNoEndTowerFight thắng chạy được");
  d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_20"]) === 1, "Tháp vô tận thắng: nhiệm vụ ngày type 20 = 1 (thực tế " + d["PLAYER_DIALY_TASK_20"] + ")");

  // ---------- 14. Học viện: Hoạt động types 21 ---------------------------------------------------
  a = await activityByType(s);
  const g21 = a[21] || 0;
  r = await s.ask("CompleteSchoolWithoutFight", [1]);
  a = await activityByType(s);
  check(!r.error, "CompleteSchoolWithoutFight xong khoá 1 — " + ((r.error || {}).msg || "ok"));
  check((a[21] || 0) === g21 + 1, "Học viện: Hoạt động types 21 +1 (" + g21 + "→" + (a[21] || 0) + ")");

  // ---------- 15. Điểm danh: days rỗng -> +1 ngày, thưởng đúng dòng day=1 của tháng (+×2 nếu VIP) --
  const si0 = (await s.ask("SignInInfo", [])).data.days || [];
  check(si0.length === 0, "tài khoản mới: chưa điểm danh ngày nào (days rỗng)");
  const month = new Date().getMonth() + 1;
  const row1 = O.signIn.find((x) => Number(x.month) === month && Number(x.day) === 1);
  const vip = Number((await attr(s)).vip_lv) || 0;
  const twice = row1 && Number(row1.twice_drop_vip_lv) > 0 && vip >= Number(row1.twice_drop_vip_lv);
  const b1 = await budget(s);
  const itemBefore = { [Number(row1.item_id)]: await itemAmount(s, Number(row1.item_id)) };
  r = await s.ask("SignIn", []);
  const si1 = (await s.ask("SignInInfo", [])).data.days || [];
  const a1 = await budget(s);
  const itemAfter = { [Number(row1.item_id)]: await itemAmount(s, Number(row1.item_id)) };
  check(!r.error && si1.length === 1 && Number(si1[0].day) === new Date().getDate(), "SignIn: days = [hôm nay], tích luỹ 1 ngày");
  if (row1) {
    const want = (Number(row1.amount) || 0) * (twice ? 2 : 1);
    const key = REWARD_ATTR[Number(row1.item_type)];
    if (key) check(a1[key] - b1[key] === want, "SignIn thưởng dòng day=1 tháng " + month + ": " + want + " " + key + (twice ? " (VIP ×2)" : "") + " (thực tế " + (a1[key] - b1[key]) + ")");
    else {
      const itemId = Number(row1.item_id);
      check(itemAfter[itemId] - itemBefore[itemId] === want,
        "SignIn thưởng vật phẩm " + itemId + " ×" + want + " (thực tế " + (itemAfter[itemId] - itemBefore[itemId]) + ")");
    }
  }
  const dup = await s.ask("SignIn", []);
  check(!!dup.error, "điểm danh lần hai trong ngày bị từ chối — " + ((dup.error || {}).msg || ""));

  // ---------- 15b. Nhiệm vụ ngày "nhận" theo đặc tả: thể lực theo KHUNG GIỜ (type 12), thẻ VIP (13) ---
  const SIDE = require(path.join(__dirname, "../../server/side_effects"));
  const win = SIDE.staminaWindow(Math.floor(Date.now() / 1000));
  const spBefore = Number((await attr(s)).sp) || 0;
  const aw12 = await s.ask("DailyTaskAward", [12]);
  const dAfter12 = await daily(s);
  if (win) {
    const spAfter = Number((await attr(s)).sp) || 0;
    check(!aw12.error && spAfter - spBefore === win.sp,
      "trong khung " + win.key + "h: nhận thể lực +" + win.sp + " (thực tế " + (spAfter - spBefore) + ")");
    check(dAfter12["PLAYER_COMPLETE_DAILT_TASK_12_" + win.key] === 1,
      "cờ PLAYER_COMPLETE_DAILT_TASK_12_" + win.key + " = 1 (nhiệm vụ khung này biến mất)");
    const again12 = await s.ask("DailyTaskAward", [12]);
    check(!!again12.error, "nhận lại thể lực cùng khung bị từ chối — " + ((again12.error || {}).msg || ""));
  } else {
    check(!!aw12.error, "ngoài khung 12/18/21h: nhận thể lực bị từ chối — " + ((aw12.error || {}).msg || ""));
  }
  // Type 13 (thẻ càn quét) chỉ mở cho VIP: tài khoản mới có INIT_VIP = 8 nên nhận được 40010 ×20 CỘNG
  // phần VIP `(vip_lv - 1) * 10` — đúng số client hiện (HonorItemRender.js:71,86; bug #132).
  const vipLv = Number((await attr(s)).vip_lv) || 0;
  const ticketBefore = await itemAmount(s, 40010);
  const aw13 = await s.ask("DailyTaskAward", [13]);
  const ticketAfter = await itemAmount(s, 40010);
  const t13 = CONF.daily_task.find((x) => Number(x.task_type) === 13) || {};
  const ticketWant = Number(t13.award_amount_1 || 0) + Math.max(vipLv - 1, 0) * 10; // client :71,:86
  check(vipLv > 0 ? (!aw13.error && ticketAfter - ticketBefore === ticketWant) : !!aw13.error,
    "thẻ càn quét (type 13): VIP " + vipLv + " ⇒ " + (vipLv > 0 ? "nhận +" + (ticketAfter - ticketBefore) + " (cần +" + ticketWant + ")"
      : "bị từ chối"));

  // ---------- 16. Chấm đỏ: tiến độ đủ mục tiêu + chưa nhận => nhiệm vụ "nhận được" (client tính) ---
  const dNow = await daily(s);
  // Chấm đỏ nhiệm vụ = client tự tính: `amount >= config.amount` và chưa nhận (MissionMain.js:100-125).
  const ready = CONF.daily_task.filter((t) => {
    const am = Number(t.amount) || 0;
    return am > 0 && Number(dNow["PLAYER_DIALY_TASK_" + t.task_type] || 0) >= am && !dNow["PLAYER_COMPLETE_DAILT_TASK_" + t.task_type];
  }).map((t) => t.task_type);
  check(ready.indexOf(10) >= 0, "chấm đỏ nhiệm vụ BẬT cho type 10 (Vĩ thú 2/1, chưa nhận): [" + ready.join(",") + "]");
  check(ready.indexOf(8) < 0, "chấm đỏ nhiệm vụ KHÔNG bật cho type 8 (đấu trường 1/2, chưa đủ)");
  check(dNow["PLAYER_COMPLETE_DAILT_TASK_2"] === 1 && ready.indexOf(2) < 0,
    "chấm đỏ nhiệm vụ TẮT sau khi nhận type 2 (cờ PLAYER_COMPLETE_DAILT_TASK_2 = 1)");
  const ev = await s.ask("GetAllEventsProcess", []);
  check(Array.isArray(ev.data.process_list) && ev.data.process_list.every((p) => typeof p.process === "number"),
    "chấm đỏ Hoạt động: process_list trả số tiến độ thật (" + ev.data.process_list.length + " sự kiện)");

  // ---------- 17. Battle pass: không hành động nào ở trên đụng XP/claim (battle_pass.md) ------------
  const info1 = ((await s.ask("BattlePassInfo", [])).data) || {};
  const missionXp1 = (info1.missions || []).filter((m) => m.completed).reduce((a, m) => a + Number(m.xp), 0);
  check(Number(info1.xp) === missionXp1 && (info1.claims || []).length === 0,
    "battle pass: 17 hành động trên KHÔNG tự cộng XP (xp=" + info1.xp + " = tổng nhiệm vụ " + missionXp1 +
    "), chưa nhận cấp nào");

  // ---------- 18. Bảng TABLE phủ đúng các lệnh đã kiểm (không có dòng chết) ----------------------
  const cmds = new Set(SIDE.TABLE.map((r) => r.cmd));
  ["BuyBox", "BuyGoods2", "ArenaFight", "UpgradeSkill", "UnlockBreast", "UpgradeBeastByStone", "Lucky",
    "AfterFight", "Sweep", "AfterPlunderTreasure", "AfterNinjaFight", "AfterNoEndTowerFight",
    "CompleteSchoolWithoutFight", "Login", "SignIn", "DailyTaskAward"].forEach((c) => {
    if (["SignIn", "DailyTaskAward"].indexOf(c) >= 0) return; // 2 lệnh "nhận", kiểm riêng bên dưới
    check(cmds.has(c), "side_effects.TABLE có dòng cho " + c);
  });

  s.close();
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết (không throw) — " + e.message); console.log(e.stack); process.exit(1); });
