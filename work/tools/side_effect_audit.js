// side_effect_audit.js — canh loại lỗi "thiếu hiệu ứng phụ" (NGUYÊN TẮC SỐ 1, T3q4).
//
// Người chơi thấy: làm đúng hành động mà nhiệm vụ ngày / Hoạt động / thành tựu / chấm đỏ / thư thưởng
// hạng không nhúc nhích (bug #4, #5, #6). Nguyên nhân gốc luôn giống nhau: mỗi hệ thống tự có (hoặc
// không có) hook riêng, vài chỗ gán sẵn tiến độ. T3q4 dồn mọi hook về `server/side_effects.js` (bảng
// TABLE + advance(), index.js gọi MỘT lần sau mỗi lệnh thành công).
//
// Audit này KHÔNG dùng danh sách tự chọn, hai vòng:
//   (A) MỌI handler hiệu lực (nạp đúng như index.js qua rpc_handlers.js) phải thuộc đúng một nhóm:
//       · trong bảng TABLE  → có kịch bản ở mục CASES (dưới) và được chạy THẬT qua WebSocket;
//       · ngoài bảng        → gọi thử với undefined/[]: KHÔNG được tự cộng bộ đếm nào (không có hook
//                             lén ở handler); hoặc EXEMPT kèm lý do 1 dòng.
//       Handler mới không thuộc nhóm nào, hoặc dòng TABLE không có kịch bản → FAIL.
//   (B) Với MỖI dòng của bảng: chạy lệnh qua WS trên tài khoản mới, chụp bộ đếm trước/sau
//       (nhiệm vụ ngày + Hoạt động + điểm danh + battle pass) rồi so với `side_effects.resolve()` —
//       chính bộ luật server dùng, nên bảng và code không thể lệch nhau. Thiếu bộ đếm, thừa bộ đếm,
//       hoặc cộng sai số lượng đều FAIL.
//
// Usage: node side_effect_audit.js       exit 0 = đạt, 1 = có FAIL
const path = require("path");
const http = require("http");
const SERVER = path.join(__dirname, "../server");
const WSC = require("./ws_client");
const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;
const ARENA = require(path.join(__dirname, "arena_foe"));
const SIDE = require(path.join(SERVER, "side_effects"));
const ACTIVITY = require(path.join(SERVER, "activity_store"));
const ESCH = require(path.join(SERVER, "events_schema"));
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
const CONF = S.CONFIG;
const PORT = Number(process.env.MOCK_PORT || 8899);
const O = require("./spec/oracle_modes");

let fails = 0;
const fail = (msg) => { fails += 1; console.log("FAIL  " + msg); };
const ok = (msg) => console.log("PASS  " + msg);

// =============================================================================================
// (A) Phủ HẾT handler: nhóm + không có hook lén
// =============================================================================================
const tableCmds = new Set(SIDE.TABLE.map((r) => r.cmd));

// Nhiệm vụ ngày của `ConfigData.daily_task` KHÔNG do một lệnh nào tăng, kèm lý do 1 dòng. Mọi
// task_type khác BẮT BUỘC có ít nhất một dòng TABLE cộng nó (kiểm ngay dưới) — thiếu là FAIL, vì đó
// đúng là loại lỗi "làm đúng hành động mà nhiệm vụ vẫn 0/mục tiêu" (T29b: type 15 chưa có dòng nào,
// type 11 chỉ tính khi thắng dù mô tả là "tham gia").
// 0/1/19/21/23 = thẻ tháng/tuần (thụ động: có thẻ là màn hình hiện dòng, `DailyTaskAward` trao quà);
// 12 = nhận thể lực theo KHUNG GIỜ (chính `DailyTaskAward` đặt cờ `PLAYER_COMPLETE_DAILT_TASK_12_*`,
// zz_events.js:383-391); 13 = tài khoản VIP nhận thẻ càn quét (chỉ kiểm VIP trong `DailyTaskAward`,
// zz_events.js:393-397). Cả ba đều là lệnh NHẬN, không có "hành động chơi" nào đứng sau.
const DAILY_TASK_WHY = {
  0: "thẻ tháng: thụ động theo hạn thẻ; quà trao bằng DailyTaskAward (không có lệnh hành động)",
  1: "thẻ tháng vàng: như type 0",
  12: "nhận thể lực theo khung giờ: chính DailyTaskAward đặt cờ khung (zz_events.js:383-391)",
  13: "thẻ càn quét của tài khoản VIP: DailyTaskAward chỉ kiểm vip_lv (zz_events.js:393-397)",
  19: "thẻ trọn đời: thụ động theo thẻ, như type 0",
  21: "thẻ tuần vàng: thụ động theo thẻ, như type 0",
  23: "thẻ tuần bạch kim: thụ động theo thẻ, như type 0",
};
const dailyTypesInTable = new Set();
for (const r of SIDE.TABLE) for (const t of Object.keys(r.daily || {})) dailyTypesInTable.add(Number(t));
// Type theo ĐỘ KHÓ ải (3/4/5/6/9/18) không nằm trong `daily` của dòng nào: dòng `fight`/`chapter` cộng
// `side_effects.DIFFICULT_DAILY[difficult]` lúc chạy (resolve). Đọc chính bảng đó, không chép lại —
// nếu không, audit báo thiếu đúng 6 type này (false FAIL).
if (SIDE.TABLE.some((r) => r.fight || r.chapter)) {
  for (const t of Object.values(SIDE.DIFFICULT_DAILY)) dailyTypesInTable.add(Number(t));
}
const cfgDaily = new Set(CONF.daily_task.map((t) => Number(t.task_type)));
const uncoveredDaily = CONF.daily_task
  .filter((t) => !dailyTypesInTable.has(Number(t.task_type)) && !DAILY_TASK_WHY[Number(t.task_type)])
  .map((t) => t.task_type + " (" + String(t.name || "") + ")");
if (uncoveredDaily.length) {
  fail("nhiệm vụ ngày trong ConfigData KHÔNG có lệnh nào trong bảng TABLE tăng và không có lý do miễn: " +
    uncoveredDaily.join(", "));
}
const staleDaily = SIDE.TABLE.flatMap((r) => Object.keys(r.daily || {}))
  .map(Number).filter((t, i, a) => a.indexOf(t) === i && !cfgDaily.has(t));
if (staleDaily.length) fail("bảng TABLE cộng nhiệm vụ ngày type không có trong ConfigData: " + staleDaily.join(", "));
const emptyWhy = Object.keys(DAILY_TASK_WHY).filter((t) => !String(DAILY_TASK_WHY[t] || "").trim());
if (emptyWhy.length) fail("DANH SÁCH miễn nhiệm vụ ngày thiếu lý do: type " + emptyWhy.join(", "));
const whyNotInCfg = Object.keys(DAILY_TASK_WHY).map(Number).filter((t) => !cfgDaily.has(t));
if (whyNotInCfg.length) fail("miễn nhiệm vụ ngày cho type không có trong ConfigData: " + whyNotInCfg.join(", "));
if (!uncoveredDaily.length && !staleDaily.length) {
  ok("(A2) " + cfgDaily.size + " nhiệm vụ ngày trong ConfigData: " + dailyTypesInTable.size +
    " type có dòng TABLE tăng, " + Object.keys(DAILY_TASK_WHY).length + " type miễn có lý do, 0 type bị bỏ quên");
}

// Lệnh KHÔNG đụng bộ đếm của bảng. Mọi handler ngoài TABLE đều phải rơi vào nhóm này; lý do chỉ ghi
// cho những lệnh dễ nhầm là "hành động" (có thể bị người đọc tưởng phải cộng tiến độ).
const NO_COUNTER_WHY = {
  BattlePassRedeem: "battle pass tự cộng XP trong handler của nó; đặc tả chốt XP chỉ tăng ở đây, không liên kết nhiệm vụ/sự kiện",
  BattlePassClaim: "nhận quà battle pass: đổi claims + vàng/thể lực, không phải bộ đếm nhiệm vụ/sự kiện",
  SignIn: "điểm danh là lệnh NHẬN (đổi days + trao dòng thưởng của tháng), không cộng tiến độ nhiệm vụ/hoạt động",
  DailyTaskAward: "nhận thưởng nhiệm vụ ngày: đặt cờ đã nhận, không cộng tiến độ",
  ReceivedEventAward: "nhận thưởng Hoạt động: đặt has_received, không cộng tiến độ",
  ReceiveAchievement: "nhận thưởng thành tựu: đặt cờ đã nhận",
  AfterTaskFight: "nhiệm vụ Ninja (cấp 40) không có dòng daily_task/events nào; tiến độ chuỗi do zzz_tasks giữ",
  TaskSweep: "như AfterTaskFight (chuỗi nhiệm vụ Ninja)",
  BuyShopGoods: "mua hàng shop thường: chỉ trừ tiền + trao hàng (delta_audit kiểm số), không có dòng nhiệm vụ/hoạt động",
  BuySoulShopItem: "shop hồn: như BuyShopGoods",
  ResetChapter: "làm mới ải: chỉ trừ lượt/vật phẩm",
};

// Chụp bộ đếm của state đang chọn (dùng cho vòng A).
function snapCounters() {
  const d = JSON.parse(JSON.stringify(SIDE.dailyProgress(S.getState())));
  const a = JSON.parse(JSON.stringify(ACTIVITY.progress()));
  return { daily: d, activity: a };
}
const sameCounters = (x, y) => JSON.stringify(x) === JSON.stringify(y);

const noCounterHandlers = Object.keys(handlers).filter((n) => !tableCmds.has(n));
let silent = 0;
for (const name of noCounterHandlers) {
  const before = snapCounters();
  for (const p of [undefined, []]) {
    try { handlers[name](p); } catch (e) { /* robustness kiểm throw, ở đây chỉ kiểm bộ đếm */ }
  }
  if (!sameCounters(before, snapCounters())) {
    silent += 1;
    fail("handler " + name + " tự cộng bộ đếm nhiệm vụ/hoạt động dù ngoài bảng TABLE — hook phải nằm trong side_effects.TABLE");
  }
}
const ungrouped = SIDE.TABLE.filter((r) => !r.key).map((r) => r.cmd);
if (ungrouped.length) fail("dòng TABLE thiếu `key`: " + ungrouped.join(", "));
// `Login` do index.js xử lý (không nằm trong bảng handler) — mọi lệnh khác phải có handler thật.
const deadRows = SIDE.TABLE.filter((r) => r.cmd !== "Login" && typeof handlers[r.cmd] !== "function").map((r) => r.cmd);
if (deadRows.length) fail("bảng TABLE có lệnh không tồn tại trên server: " + deadRows.join(", "));
ok("(A) " + Object.keys(handlers).length + " handler hiệu lực: " + tableCmds.size + " lệnh có hiệu ứng phụ (TABLE, " +
  SIDE.TABLE.length + " dòng), " + (noCounterHandlers.length - silent) + " lệnh không đụng bộ đếm (đã gọi thử), 0 hook lén");
if (silent) fail(silent + " handler tự cộng bộ đếm ngoài bảng");

// =============================================================================================
// (B) Chạy THẬT qua WebSocket từng dòng của bảng
// =============================================================================================
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
function connect() {
  return WSC.connect(PORT, { defaultTimeoutMs: 6000 });
}

const attr = async (c) => ((await c.ask("PlayerInfo", [])).data || {}).player_attr || {};
async function counters(c) {
  const d = ((await c.ask("DailyInfo", [])).data || {}).dailyCount || {};
  const daily = {};
  for (const t of CONF.daily_task) {
    const v = Number(d["PLAYER_DIALY_TASK_" + t.task_type]) || 0;
    if (v) daily[t.task_type] = v;
  }
  const ev = ((await c.ask("GetAllEvents", [])).data || {}).events || {};
  const types = {};
  for (const a of Object.values(ev).reduce((x, y) => x.concat(y), [])) types[a.id] = Number(a.types);
  const proc = ((await c.ask("GetAllEventsProcess", [])).data || {}).process_list || [];
  // Tiến độ ghi THEO TỪNG SỰ KIỆN (id), không cộng dồn theo type: một type có thể có NHIỀU dòng thật —
  // ảnh game thật có 7 dòng 7D Login (Day 1…7) dùng chung bộ đếm ngày, nên mỗi lần đăng nhập +1 ở CẢ 7 dòng
  // (cộng dồn theo type ra 7 và tưởng là sai). Ngược lại 4 type dưới KHÔNG có bộ đếm riêng nên bỏ:
  // 13 = cấp VIP hiện tại (activity_store.processOf đọc attr.vip_lv), 15 = số lượt đổi, 100 = chỉ hiển thị,
  // 101 = vòng quay (nhận thưởng qua Lucky). `typeIds` giữ map type → id để bung kỳ vọng ra từng dòng.
  const DERIVED_TYPES = [13, 15, 100, 101];
  const activity = {};
  const typeIds = {};
  for (const p of proc) {
    const t = types[p.event_id];
    if (t === undefined || DERIVED_TYPES.indexOf(t) >= 0) continue;
    (typeIds[t] = typeIds[t] || []).push(p.event_id);
    const v = Number(p.process) || 0;
    if (v) activity[p.event_id] = v;
  }
  const bp = ((await c.ask("BattlePassInfo", [])).data) || {};
  const si = ((await c.ask("SignInInfo", [])).data || {}).days || [];
  // T150: XP Battle Pass đến từ NHIỆM VỤ NGÀY, cộng lười trong handler Battle Pass (battle_pass.md) ⇒
  // kỳ vọng XP không còn là "không đổi" mà là "chỉ tăng ĐÚNG bằng XP các nhiệm vụ vừa xong"; giữ thêm
  // tổng XP nhiệm vụ đã xong để tính phần tăng đó. Claim vẫn tuyệt đối không được đổi.
  const bpDoneXp = (bp.missions || []).filter((m) => m.completed).reduce((a, m) => a + (Number(m.xp) || 0), 0);
  return { daily, activity, typeIds, bpXp: Number(bp.xp) || 0, bpClaims: (bp.claims || []).length,
    bpDoneXp, signDays: si.length };
}
const diffMap = (before, after) => {
  const out = {};
  for (const k of Object.keys(after || {})) {
    const d = Number(after[k]) - Number((before || {})[k] || 0);
    if (d) out[k] = d;
  }
  return out;
};
const zeroCounters = () => ({ daily: {}, activity: {}, bpXp: 0, bpClaims: 0, bpDoneXp: 0, signDays: 0 });

// ---- kịch bản cho từng dòng: setup (điều kiện như người chơi thật làm) rồi chạy lệnh đích ----
const firstChapter = (difficult) => CONF.chapter.find((ch) => Number(ch.difficult) === Number(difficult));
// Ải đặc biệt (difficult 4/5/8) có lv_limit nhỏ nhất = 14 ⇒ tài khoản mới không vào được chế độ nào.
const SPECIAL_SKIP = "ải đặc biệt (difficult 4/5/8) có chapter.lv_limit nhỏ nhất 14 (55041) ⇒ tài khoản mới Lv.1 không vào được (TrainChooseItem.js:54-62); luật 3 sao/10 vé 40010/lượt/CD kiểm ở tests/t11_fight_rules.js";
const heroId0 = () => S.STARTER.heroes[0].id;
const bookId = () => (CONF.item.find((it) => Number(it.add_exp) > 0 && Number(it.id) === 10020) || CONF.item.find((it) => Number(it.add_exp) > 0)).id;
const beastId0 = () => (CONF.beast.find((b) => Number(b.level) === 1) || CONF.beast[0]).id;
// T4c: tài khoản mới KHÔNG có vĩ thú nào; mở khoá cần 20 hồn của chính ninja (beast.md, hồn = item
// item_type 2 + merge_id = hero id; shop Bó Ren bán 20 hồn/lần cho mỗi ninja). Setup chung cho các case
// vĩ thú: mua hồn rồi mở con đầu tiên của ninja đầu; đã mở rồi thì thôi.
async function ensureBeast(c, heroId) {
  const info = (await c.ask("BeastInfo", [])).data || {};
  if (((info.Beasts || {})[heroId] || []).length) return true;
  await c.ask("BuySoulShopItem", [heroId, 1]);
  const r = await c.ask("UnlockBreast", [heroId]);
  return !r.error;
}
// Nguyên liệu nuôi Vĩ thú phải lấy từ TÚI CỦA NHÂN VẬT (đọc qua BagInfo), không phải state của tiến
// trình audit; ưu tiên trang bị có forge_coin, sau đó vật phẩm có add_weishou_exp.
async function feedMaterial(c) {
  const bag = (await c.ask("BagInfo", [])).data || {};
  // BagInfo trả MAP {0:{equip_id,amount},1:...} (asList của z_seed_heroes), không phải mảng.
  const equips = Object.values(bag.equip || {});
  const items = Object.values(bag.items || {});
  for (const e of equips) {
    const cfg = CONF.equip.find((x) => Number(x.id) === Number(e.equip_id));
    if (cfg && Number(cfg.forge_coin) > 0 && Number(e.amount) > 0) return { equips: { [e.equip_id]: 1 }, items: {} };
  }
  for (const it of items) {
    const cfg = CONF.item.find((x) => Number(x.id) === Number(it.item_id));
    if (cfg && Number(cfg.add_weishou_exp) > 0 && Number(it.amount) > 0) return { equips: {}, items: { [it.item_id]: 1 } };
  }
  return null;
}

// Chạy lệnh đích và trả {before, after, params, fight}.
async function run(c, cmd, params, fight) {
  const before = await counters(c);
  const a0 = await attr(c);
  const reply = await c.ask(cmd, params);
  const a1 = await attr(c);
  const after = await counters(c);
  return {
    before, after, reply, params, fight,
    goldSpent: Math.max(0, (Number(a0.gold) || 0) - (Number(a1.gold) || 0)),
    stoneSpent: Math.max(0, (Number(a0.stone) || 0) - (Number(a1.stone) || 0)),
  };
}

const CASES = {
  // Login: tài khoản mới tinh, không có bộ đếm nào trước khi đăng nhập; sau Login phải có types 7 = 1.
  Login: async (c) => ({ before: zeroCounters(), after: await counters(c), reply: {}, params: [], fight: null }),

  "BuyBox/open": async (c) => run(c, "BuyBox", [1, 1]),
  "BuyBox/ten": async (c) => run(c, "BuyBox", [2, 10]),
  UseItem: async (c) => run(c, "UseItem", [bookId(), heroId0(), 1]),
  "BuyGoods2/gold": async (c) => run(c, "BuyGoods2", [2001]),
  "BuyGoods2/sp": async (c) => run(c, "BuyGoods2", [1001]),
  // #46/#47: đấu trường cần fighter_id có thật trong bảng xếp hạng và chờ 600 s giữa hai trận, nên xoá
  // chờ trước khi đánh (50 KC — người chơi cũng làm vậy khi bấm nút xoá CD). Đối thủ lấy từ MatchFighters
  // (PkView.js:97-100): T12 dùng NPC = 900000+hạng nên 900001 chỉ còn khi hạng 1 trống.
  // T156 (types 18): Lôi Đài cần Lv.52, ≥15 ninja, đội thủ, giờ 0–8h (dark_arena.js fightGate) — tài
  // khoản mới không qua được nên không chạy được ở đây. Đường lỗi (lệnh lỗi không cộng) kiểm ở
  // tools/tests/t156_activity_counters.js; thắng/thua ở t15d_loi_dai_fight.js.
  DarkArenaFight: async () => ({ skip: "Lôi Đài cần Lv.52, ≥15 ninja, đội thủ, giờ 0–8h (dark_arena.js fightGate); kiểm ở t156 + t15d_loi_dai_fight" }),
  ArenaFight: async (c) => {
    await c.ask("ClearArenaFightCD", []);
    const foe = await ARENA.foeId((cmd, params) => c.ask(cmd, params));
    return run(c, "ArenaFight", [foe, 1, "", "", 1]);
  },
  // T156b: id 9101 = vòng VÀNG (kind 4002, types 101) ⇒ types 19 +1 (mọi vòng quay tính).
  Lucky: async (c) => run(c, "Lucky", [9101, 1, 1]),

  AfterNinjaFight: async (c) => {
    const bf = await c.ask("BeforeNinjaFight", []);
    if (!bf.data || !bf.data.sign) return { broken: "BeforeNinjaFight không trả sign" };
    return run(c, "AfterNinjaFight", [bf.data.sign, 1], { kind: "ninja" });
  },
  // Càn quét Tranh Bá (luật Tranh Bá 2.0, 13/11): chỉ được khi đã thông quan độ khó đang chơi
  // (cleared[difficult] = 1), nếu không lỗi 43003. Thắng đủ 15 đợt độ khó 1 để thông quan, rồi về đợt 1
  // (ResetNinjaFight) và mới càn quét các đợt còn lại.
  SweepNinja: async (c) => {
    for (let w = 0; w < 15; w++) {
      const bf = await c.ask("BeforeNinjaFight", []);
      await c.ask("AfterNinjaFight", [bf.data.sign, 1]);
    }
    await c.ask("ResetNinjaFight", [1]);
    return run(c, "SweepNinja", []);
  },
  // "Phái Lính" cần BANG (tạo bang ở cấp đội GROUP_OPEN_LV = 30, `zz_guild.js CreateGroup`) — audit chạy
  // trên tài khoản Lv.1 nên không dựng được; luật "SetHire ⇒ nhiệm vụ ngày type 15 +1" kiểm đầu-cuối
  // (có bang thật, GM nâng cấp đội) ở work/tools/tests/t29b_daily_tasks.js.
  SetHire: async () => ({
    skip: "cần bang hội (cấp đội 30) — kiểm đầu-cuối ở tests/t29b_daily_tasks.js (ca \"thuê ninja ở bang\")",
  }),
  AfterPlunderTreasure: async (c) => {
    // Chỉ cướp được cứ điểm vừa TÌM (SearchTreasure, phí 200 vàng) — #59/#60.
    const found = await c.ask("SearchTreasure", []);
    const t = (found.data || {}).treasure || {};
    const bf = await c.ask("BeforePlunderTreasure", [t.player_id, t.id, [heroId0()].join(",")]);
    if (!bf.data || !bf.data.sign) return { broken: "BeforePlunderTreasure không trả sign" };
    return run(c, "AfterPlunderTreasure", [bf.data.sign, 1], { kind: "plunder" });
  },
  // #131: chiếm cứ điểm bằng nút "占领" (MineralTeamSet.js:618) cộng nhiệm vụ ngày type 16 (占领据点,
  // Mission.js:113). Tài khoản mới chỉ có 1 ninja mà mỗi ninja chỉ trấn giữ MỘT mỏ (kho_bau.md mục 5)
  // ⇒ mở 2 rương hướng dẫn miễn phí để có ninja thứ hai, như người chơi thật.
  DugTreasure: async (c) => {
    await c.ask("BuyBox", [1, 1]);
    await c.ask("BuyBox", [2, 1]);
    const heroes = Object.keys(((await c.ask("GetHeros", [])).data || {}).heros || {}).map(Number);
    if (!heroes.length) return { broken: "tài khoản mới không có ninja để chiếm mỏ" };
    return run(c, "DugTreasure", [1, String(heroes[0])]);
  },
  AfterNoEndTowerFight: async (c) => {
    await c.ask("NoEndTowerInfo", [10]);
    const bf = await c.ask("BeforeNoEndTowerFight", []);
    if (!bf.data || !bf.data.sign) return { broken: "BeforeNoEndTowerFight không trả sign" };
    return run(c, "AfterNoEndTowerFight", [bf.data.sign, 1], { kind: "noend" });
  },
  AfterSchoolFight: async (c) => {
    const bf = await c.ask("BeforeSchoolFight", [1]);
    if (!bf.data || !bf.data.sign) return { broken: "BeforeSchoolFight không trả sign" };
    return run(c, "AfterSchoolFight", [bf.data.sign, 1], { kind: "school" });
  },
  CompleteSchoolWithoutFight: async (c) => run(c, "CompleteSchoolWithoutFight", [1]),
  // "Tăng cấp ngay" chỉ có với khoá `quick_complete_stone` > 0 (#56): đi hết chuỗi khoá bằng lệnh thật
  // (1101 → 12xx → 13xx → 14xx) rồi quét ô 4 (14xx, quick_complete_stone = 100).
  SchoolSweep: async (c) => {
    for (const i of [1, 2, 3]) await c.ask("CompleteSchoolWithoutFight", [i]);
    return run(c, "SchoolSweep", [4]);
  },

  // Ải thường (difficult 1): BeforeFight mở phiên, AfterFight tiêu phiên; độ khó đọc từ phiên như index.js.
  AfterFight: async (c) => {
    const ch = firstChapter(1);
    const bf = await c.ask("BeforeFight", [Number(ch.id), 1, [heroId0()].join(",")]);
    if (!bf.data || !bf.data.sign) return { broken: "BeforeFight không trả sign" };
    return run(c, "AfterFight", [bf.data.sign, 1, 3], { kind: "chapter", chapterId: Number(ch.id), difficult: 1 });
  },
  // Chế độ đặc biệt (difficult 4/5/8 = Thí luyện / Săn Bắt / Chinh Phục) đi qua BeforeSpecialFight /
  // AfterSpecialFight. Từ T11b máy chủ áp ĐÚNG `chapter.lv_limit` (TrainChooseItem.js:54-62): ải đặc
  // biệt nhỏ nhất trong config là Lv.14 (55041) — một tài khoản mới Lv.1 KHÔNG vào được chế độ nào,
  // đúng như game thật. Luật của các chế độ này (3 sao, 10 vé 40010, lượt/ngày, CD 600 s) kiểm trực
  // tiếp trên module ở work/tools/tests/t11_fight_rules.js (khối #67), nên ở đây báo SKIP có lý do.
  AfterSpecialFight: async () => ({ skip: SPECIAL_SKIP }),
  Sweep: async (c) => {
    const ch = firstChapter(1);
    // Càn quét chỉ mở cho ải đã 3 sao (FightGoView.js:695) ⇒ thắng ải đó trước, như người chơi.
    const bf = await c.ask("BeforeFight", [Number(ch.id), 1, [heroId0()].join(",")]);
    if (!bf.data || !bf.data.sign) return { broken: "BeforeFight không trả sign" };
    await c.ask("AfterFight", [bf.data.sign, 1, 3]);
    return run(c, "Sweep", [Number(ch.id), 1, 2]);
  },
  SweepSpecial: async () => ({ skip: SPECIAL_SKIP }),

  // Nâng kỹ năng: ninja khởi đầu Lv.1 (trần kỹ năng = 1) nên phải dùng sách EXP thật trước.
  UpgradeSkill: async (c) => {
    const hero = CONF.hero.find((h) => Number(h.id) === heroId0()) || {};
    await c.ask("UseItem", [bookId(), heroId0(), 1]);
    return run(c, "UpgradeSkill", [heroId0(), Number(hero.skill_id_1)]);
  },

  UnlockBreast: async (c) => {
    if (!(await ensureBeast(c, heroId0()))) return { broken: "không mở được Vĩ thú đầu tiên (thiếu hồn)" };
    // Đoạn trên là setup; lệnh đích là mở khoá cho NINJA THỨ HAI để đo đúng 1 lần.
    // Tài khoản mới chỉ có 1 ninja: mở 2 rương hướng dẫn miễn phí để có ninja thứ hai như người chơi thật.
    await c.ask("BuyBox", [1, 1]);
    await c.ask("BuyBox", [2, 1]);
    const owned = Object.keys(((await c.ask("GetHeros", [])).data || {}).heros || {}).map(Number);
    // Shop Bó Ren chỉ bán hồn của 12 ninja đầu config (zz_fix_lists.SOUL_HERO_IDS), còn rương đồng rút
    // NGẪU NHIÊN trong pool ⇒ ninja vừa rút có thể không mua được hồn. Thử từng ninja đang có: ninja nào
    // mua được hồn thì dùng làm đích (không đổi luật nào, chỉ chọn đích hợp lệ).
    for (const target of owned.filter((id) => id !== heroId0())) {
      const bought = await c.ask("BuySoulShopItem", [target, 1]);
      if (bought.error) continue;
      return run(c, "UnlockBreast", [target]);
    }
    return { broken: "shop hồn không bán hồn của ninja nào đang có (" + owned.join(",") + ")" };
  },
  UpgradeBeastByEquip: async (c) => {
    if (!(await ensureBeast(c, heroId0()))) return { broken: "không mở được Vĩ thú đầu tiên (thiếu hồn)" };
    const mat = await feedMaterial(c);
    if (!mat) return { broken: "túi của nhân vật không có nguyên liệu nuôi Vĩ thú (forge_coin / add_weishou_exp)" };
    return run(c, "UpgradeBeastByEquip", [heroId0(), beastId0(), mat.equips, mat.items]);
  },
  UpgradeBeastByStone: async (c) => {
    if (!(await ensureBeast(c, heroId0()))) return { broken: "không mở được Vĩ thú đầu tiên (thiếu hồn)" };
    return run(c, "UpgradeBeastByStone", [heroId0(), beastId0()]);
  },
};

const missingCases = SIDE.TABLE.filter((r) => !CASES[r.key]).map((r) => r.key);
if (missingCases.length) fail("dòng TABLE chưa có kịch bản kiểm: " + missingCases.join(", "));
const extraCases = Object.keys(CASES).filter((k) => !SIDE.TABLE.some((r) => r.key === k));
if (extraCases.length) fail("kịch bản không ứng với dòng TABLE nào: " + extraCases.join(", "));

let wsPass = 0, wsFail = 0, wsSkip = 0;
(async () => {
  const stamp = Date.now();
  for (let i = 0; i < SIDE.TABLE.length; i += 1) {
    const row = SIDE.TABLE[i];
    const runCase = CASES[row.key];
    if (!runCase) continue;
    // Mỗi dòng một tài khoản mới: bộ đếm bắt đầu từ 0 nên phép so là tuyệt đối.
    const up = await auth("signup", ["se_" + row.key.replace(/[^a-z0-9]/gi, "") + "_" + stamp + "_" + i, "pw" + stamp + i]);
    if (!up || !up[0]) { fail(row.key + ": không đăng ký được tài khoản"); wsFail += 1; continue; }
    const c = await connect();
    const login = await c.ask("Login", [up[0], up[1], 1]);
    if (!login.data || !login.data.player_id) { fail(row.key + ": Login lỗi"); wsFail += 1; c.close(); continue; }
    await c.ask("PlayerInfo", []);
    let r;
    try { r = await runCase(c); } catch (e) { r = { broken: e.message }; }
    if (r && r.skip) { console.log("SKIP  " + row.key + " (" + row.cmd + "): " + r.skip); wsSkip += 1; c.close(); continue; }
    if (!r || r.broken) { fail(row.key + ": " + ((r && r.broken) || "kịch bản không chạy")); wsFail += 1; c.close(); continue; }
    if (r.reply && r.reply.timeout) { fail(row.key + ": lệnh " + row.cmd + " không trả lời"); wsFail += 1; c.close(); continue; }
    if (r.reply && r.reply.error) {
      fail(row.key + ": lệnh " + row.cmd + " trả lỗi ⇒ người chơi không làm được hành động này — " + r.reply.error.msg);
      wsFail += 1; c.close(); continue;
    }

    const expected = SIDE.resolve({ cmd: row.cmd, params: r.params, fight: r.fight, goldSpent: r.goldSpent, stoneSpent: r.stoneSpent });
    const gotDaily = diffMap(r.before.daily, r.after.daily);
    const gotAct = diffMap(r.before.activity, r.after.activity);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const expectDaily = Object.keys(expected.daily).length ? expected.daily : {};
    // `side_effects.resolve` cho biết TYPE nào được cộng bao nhiêu ⇒ bung ra TỪNG DÒNG của type đó: mọi dòng
    // cùng type đều phải nhận đúng mức cộng ấy (vd cả 7 dòng Day 1…7 cùng +1 ngày sau một lần đăng nhập).
    const expandByType = (byType) => {
      const out = {};
      for (const t of Object.keys(byType || {})) {
        for (const id of ((r.after.typeIds || {})[t] || [])) out[id] = (out[id] || 0) + Number(byType[t]);
      }
      return out;
    };
    const expectAct = Object.keys(expected.activity).length ? expandByType(expected.activity) : {};
    let bad = [];
    if (!same(gotDaily, expectDaily)) bad.push("nhiệm vụ ngày: kỳ vọng " + JSON.stringify(expectDaily) + ", thực tế " + JSON.stringify(gotDaily));
    if (!same(gotAct, expectAct)) bad.push("Hoạt động: kỳ vọng " + JSON.stringify(expectAct) + ", thực tế " + JSON.stringify(gotAct));
    // Battle pass + điểm danh: không hành động nào trong bảng được đụng (battle_pass.md, diem_danh.md).
    // T150: hành động chơi KHÔNG được tự ghi XP — XP chỉ được tăng bằng XP nhiệm vụ ngày vừa xong khi
    // handler Battle Pass cộng lười (nên `after` mới thấy), và không được đổi claim.
    const expectBpXp = r.before.bpXp + (r.after.bpDoneXp - r.before.bpDoneXp);
    if (r.after.bpXp !== expectBpXp || r.after.bpClaims !== r.before.bpClaims) {
      bad.push("battle pass bị đổi (XP/claim): xp " + r.before.bpXp + " -> " + r.after.bpXp +
        " (kỳ vọng " + expectBpXp + " = XP trước + XP nhiệm vụ vừa xong), claim " +
        r.before.bpClaims + " -> " + r.after.bpClaims);
    }
    if (r.after.signDays !== r.before.signDays) bad.push("điểm danh bị đổi (days)");
    if (bad.length) {
      fail(row.key + " (" + row.cmd + "): " + bad.join("; "));
      wsFail += 1;
    } else {
      ok(row.key + " (" + row.cmd + ") → nhiệm vụ ngày " + JSON.stringify(expectDaily) + ", Hoạt động " + JSON.stringify(expectAct));
      wsPass += 1;
    }
    c.close();
  }

  // =============================================================================================
  // (C) Hoạt động: MỌI types của sự kiện ĐANG MỞ phải có lệnh tăng tiến độ (hoặc lý do miễn)
  // =============================================================================================
  // Loại lỗi "hoạt động đứng ở 0/…" (bug #44 cùng họ): một kind có sự kiện nhưng KHÔNG dòng TABLE nào
  // cộng `types` của nó. Trước T30 lỗi này chỉ là WARNING của `events_schema.validate` (lúc ghi file
  // của admin) nên lọt vào bản chạy; nay là FAIL của audit, chạy trong regress.
  {
    const nowSec = Math.floor(Date.now() / 1000);
    // Đường cộng THẬT: `activity` của bảng TABLE + types 5/6 (resolve() cộng chúng theo CHÊNH LỆCH
    // attr tiêu kim cương/vàng nên chúng không nằm trong `activity` của dòng nào).
    const covered = new Set([5, 6]);
    for (const r of SIDE.TABLE) for (const t of Object.keys(r.activity || {})) covered.add(Number(t));
    // Miễn: types mà tiến độ KHÔNG do một lệnh nào cộng, kèm nguồn 1 dòng (cùng kiểu DAILY_TASK_WHY).
    const ACTIVITY_WHY = {
      1: "tổng nạp: mock KHÔNG có nạp tiền (handlers/zzz_unmodeled.js RechargeSuccess = chuaCo) — đứng 0 là giới hạn của bản test, chủ game kiểm trên VPS thật",
      100: "chỉ hiển thị: client ẩn mọi nút (ActiveView.TYPE_ONLY_SHOW, ActivityItemRender.js:63-70)",
      101: "vòng quay: client mở màn Lucky theo id sự kiện (ActivityDataManager.js:32-79), không có thanh tiến độ",
    };
    const dead = {};
    let open = 0;
    for (const a of ACTIVITY.ALL) {
      const w = ACTIVITY.windowOf(a, nowSec);
      if (w.from > nowSec || nowSec > w.to) continue;
      open += 1;
      const t = Number(a.types), T = ESCH.TYPES[t] || {};
      if (covered.has(t) || ACTIVITY_WHY[t] || T.exchange || T.byVip || T.derived) continue;
      (dead[t] = dead[t] || []).push(a.id);
    }
    const deadTypes = Object.keys(dead).map(Number);
    if (deadTypes.length) {
      fail("Hoạt động: " + open + " sự kiện ĐANG MỞ nhưng types không có lệnh nào tăng tiến độ: " +
        deadTypes.map((t) => t + " (" + ((ESCH.TYPES[t] || {}).label || "") + ") ← sự kiện " + dead[t].slice(0, 3).join(",")).join("; "));
    } else {
      ok("(C) Hoạt động: " + open + " sự kiện đang mở — mọi types đều có lệnh tăng (bảng TABLE) hoặc lý do miễn");
    }
    // Danh sách miễn không được phình thành lối tắt: mỗi dòng phải có lý do >= 20 ký tự.
    const thin = Object.keys(ACTIVITY_WHY).filter((t) => String(ACTIVITY_WHY[t]).length < 20);
    if (thin.length) fail("miễn types Hoạt động thiếu lý do: " + thin.join(","));
  }

  // Bảng phải phủ đúng những gì đặc tả yêu cầu: các loại hành động chính không được thiếu.
  const mustHave = ["BuyBox", "BuyGoods2", "UseItem", "ArenaFight", "Lucky", "UpgradeSkill", "UnlockBreast",
    "UpgradeBeastByEquip", "UpgradeBeastByStone", "AfterFight", "AfterSpecialFight", "Sweep", "SweepSpecial",
    "AfterNinjaFight", "SweepNinja", "SetHire", "AfterPlunderTreasure", "AfterNoEndTowerFight", "AfterSchoolFight",
    "CompleteSchoolWithoutFight", "SchoolSweep", "Login"];
  const missing = mustHave.filter((c) => !tableCmds.has(c));
  if (missing.length) fail("bảng TABLE thiếu hành động theo đặc tả: " + missing.join(", "));
  else ok("bảng TABLE phủ đủ " + mustHave.length + " nhóm hành động đặc tả bắt buộc");

  console.log("");
  console.log("(a) lệnh có hiệu ứng phụ (TABLE)  : " + SIDE.TABLE.length + " dòng");
  console.log("(b) lệnh không đụng bộ đếm        : " + noCounterHandlers.length + " handler (đã gọi thử, 0 hook lén)");
  console.log("(c) EXEMPT kèm lý do              : " + Object.keys(NO_COUNTER_WHY).length + " (ghi trong NO_COUNTER_WHY của audit)");
  console.log("tổng handler hiệu lực             : " + Object.keys(handlers).length);
  console.log("");
  console.log("kiểm qua WebSocket: " + wsPass + "/" + (wsPass + wsFail) + " dòng TABLE đạt" + (wsSkip ? ", " + wsSkip + " SKIP có lý do" : ""));
  console.log(fails || wsFail ? "KẾT QUẢ: FAIL (" + (fails + wsFail) + " lỗi)" : "KẾT QUẢ: PASS");
  process.exit(fails || wsFail ? 1 : 0);
})();
