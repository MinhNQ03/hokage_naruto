// Core "daily life" features that were returning empty data: sign-in, activities (events + progress +
// claim), lottery wheel, marquee (lantern), mail, daily tasks, key/value getters.
// Shapes follow the client readers:
//   SignInView (days[{day}]), ActiveView/Activity (events{kind:[activity]}, process_list[{event_id,
//   player_id,process,has_received}]), ActivityDataManager/LotteryView (luckys{id:basic},
//   items{id:[{seq,lucky_type,item_type,item_id,item_amount}]}, logs[{seq,player_name,item}]),
//   MainScene lantern ({id,from,to,interval,msg}), Mail ({id,box_id,has_read,message_type,params,
//   send_name,create_time}), MissionMain dailyCount (PLAYER_DIALY_TASK_<type>,
//   PLAYER_COMPLETE_DAILT_TASK_<type>, card expiry keys).
// Reward item types follow ActiveItem: 1 item, 2 equip, 3 gold, 4 stone (diamond), 5 sp.
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const NOW = () => Math.floor(Date.now() / 1000);
const DAY = 86400;
const err = (msg) => ({ error: { code: 1, msg } });

const S = require("../state");

// Apply a reward list of {type, item_id, amount} (ActiveItem numbering) to the shared player state.
// The ActiveItem -> BoxDrop mapping lives in state.js so gift codes and mail use the same one.
const grant = (rewards) => S.grantActive(rewards);

const itemIds = CONF.item.filter((r) => r.item_type === 1 || r.item_type === 0).slice(0, 12).map((r) => r.id);
const someItem = (i) => itemIds[i % itemIds.length] || CONF.item[0].id;

// ---------------- Sign-in ----------------
// days[] = những NGÀY TRONG THÁNG đã điểm danh (SignInView.js:34-64: "Tích lũy N ngày" = days.length,
// "hôm nay đã điểm danh" = có phần tử day == getDate()). Tài khoản mới: rỗng (diem_danh.md "Kỳ vọng");
// sang tháng mới thì lịch đổi tháng, danh sách về rỗng (SignInView.js:77-80).
const signIn = () => S.miscGet("evSignIn", () => ({ month: 0, days: [] }));
function signInSync() {
  const month = new Date().getMonth() + 1;
  if (signIn().month !== month) { signIn().month = month; signIn().days = []; }
}
// Dòng thưởng của lần điểm danh thứ k = dòng `day == k` của tháng (diem_danh.md mục Quy tắc: thưởng
// theo SỐ LẦN, không theo ngày dương lịch — client tô sáng dòng `day == count + 1`).
function signInRow(k) {
  signInSync();
  return CONF.sign_in.find((r) => r.month === signIn().month && r.day === k);
}

// ---------------- Activities ----------------
// Danh sách sự kiện + tiến độ nằm ở MỘT chỗ: server/activity_store.js (kind lấy từ
// global_var.ACTIVITI_TITLE, tiến độ do activity_store.advance() cộng từ index.js).
const ACT = require("../activity_store");
// Nhiệm vụ ngày + điểm danh: bộ đếm nằm ở MỘT chỗ (server/side_effects.js, bảng TABLE) — handler này chỉ
// ĐỌC bộ đếm để trả DailyInfo và TRAO thưởng khi người chơi bấm nhận.
const SIDE = require("../side_effects");

function parseItems(str) {
  return String(str || "").split("-").filter(Boolean).map((s) => {
    const [type, item_id, amount] = s.split(",").map(Number);
    return { type, item_id, amount };
  });
}

// ---------------- Lottery wheel ----------------
const luckyBasic = {
  id: ACT.LOTTERY_ID, name: "Vòng quay may mắn", descble: "Mỗi lượt quay nhận ngẫu nhiên một phần thưởng.",
  gold_enable: 1, stone_enable: 1, item_enable: 0,
  gold_cost: 50000, stone_cost: 100, item_id: 0, item_amount: 0,
  gold_limit: 100, stone_limit: 100, item_limit: 0,
};
const luckyItems = [];
for (const tab of [1, 2]) {
  for (let i = 0; i < 12; i++) {
    const seq = tab * 100 + i;
    if (i % 3 === 0) luckyItems.push({ seq, lucky_type: tab, item_type: 3, item_id: 0, item_amount: (tab === 1 ? 20000 : 100000) * (1 + (i % 4)) });
    else if (i % 3 === 1) luckyItems.push({ seq, lucky_type: tab, item_type: 4, item_id: 0, item_amount: (tab === 1 ? 20 : 100) * (1 + (i % 3)) });
    else luckyItems.push({ seq, lucky_type: tab, item_type: 1, item_id: someItem(i), item_amount: tab === 1 ? 1 : 3 });
  }
}
const luckyLogs = () => S.miscGet("evLuckyLogs", () => []);
const luckyUsed = () => S.miscGet("evLuckyUsed", () => ({ gold: 0, stone: 0, item: 0 }));

// ---------------- Mail ----------------
// Hòm thư là bảng Postgres `mail` (T7b): web admin INSERT dòng (gửi cả server = 1 dòng/1 nhân vật),
// game chỉ ĐỌC. TSb "thư" chốt tài khoản mới có 0 thư (quà khởi đầu đến từ INIT_*), nên không còn
// thư nào được seed ở đây. `state.mails` được mail_store.refresh() nạp lúc Login; ReadMessage trao
// quà qua đường ghi state bình thường (T5b ghi túi + ledger) và đánh dấu read_at/claimed_at.
const mailStore = require("../mail_store");
const announceStore = require("../announce_store");
const mails = () => S.mails || [];
// Chữ chạy trong làng: thông báo admin tạo; không có thì giữ câu chào mặc định của mock.
const LANTERN_DEFAULT = "Chào mừng đến với bản test Shinobi Saga!";
function marquees() {
  const list = announceStore.lanterns(S.server_id);
  if (list.length) return list;
  return [{ id: 1, from: NOW() - 60, to: NOW() + 7 * DAY, interval: 5, msg: LANTERN_DEFAULT }];
}
// Thư trong state đã ở đúng dạng client đọc (params là CHUỖI json), nên chỗ cần đọc lại phải parse.
function parseParams(p) {
  if (!p) return {};
  if (typeof p === "object") return p;
  try { return JSON.parse(p); } catch (e) { return {}; }
}

// ---------------- Daily tasks ----------------
const CARD_KEYS = ["PLAYER_CARD_EXPIRE_TIME", "PLAYER_GOLD_CARD_EXPIRE_TIME", "PLAYER_WHITE_GOLD_EXPIRE_TIME",
  "PLAYER_WEEK_CARD_EXPIRE_TIME", "PLAYER_PLATINUM_WEEK_CARD_EXPIRE_TIME"];
function dailyCount() {
  // Month cards / first recharge only exist on the MOCK_ADMIN profile; a new account has none.
  const out = S.ADMIN ? { MONTH_CARD_FOREVER: 1, FIRST_RECHARGE: 1 } : {};
  if (S.ADMIN) CARD_KEYS.forEach((k) => { out[k] = NOW() + 30 * DAY; });
  const draws = S.boxDraws || {};
  out.GOLD_BOX_COUNT = draws[2] || 0;
  out.FIRST_BUY_NONE_FREE_BRONZE_BOX = draws[1] ? 1 : 0;
  out.FIRST_BUY_NONE_FREE_GOLD_BOX = draws[2] ? 1 : 0;
  // Tiến độ là bộ đếm THẬT (side_effects.advance cộng theo bảng TABLE), không gán sẵn max(1, amount)
  // như mock cũ — nhờ vậy tài khoản mới vào 0/mục tiêu và mỗi hành động đúng làm tiến độ +1.
  const st = S.getState();
  SIDE.resetIfDue(st, NOW());
  const prog = SIDE.dailyProgress(st);
  const done = SIDE.dailyDone(st);
  const windows = SIDE.dailyWindows(st);
  for (const t of CONF.daily_task) {
    out["PLAYER_DIALY_TASK_" + t.task_type] = Number(prog[t.task_type]) || 0;
    if (done[t.task_type]) out["PLAYER_COMPLETE_DAILT_TASK_" + t.task_type] = 1;
  }
  // 3 khung nhận thể lực (MissionMain.js:195-247): cờ riêng từng khung.
  out["PLAYER_COMPLETE_DAILT_TASK_12_12"] = windows["12"] ? 1 : 0;
  out["PLAYER_COMPLETE_DAILT_TASK_12_18"] = windows["18"] ? 1 : 0;
  out["PLAYER_COMPLETE_DAILT_TASK_12_21"] = windows["21"] ? 1 : 0;
  // Hạng cao nhất từng đạt của Đấu trường: thành tựu 70001-70004 (DropMenu.js:453-456 đọc
  // `ARENA_BEAST_RANK` trong ServerInfo.playerInfo; ở đây trả cùng khoá để lệnh DailyGet thấy).
  out.ARENA_BEAST_RANK = Number(S.arena.best_rank) || 0;
  return out;
}
// sign_in.item_type and daily_task.award_type use TaskReward numbering (honor/RewardPopup.js):
// 1 item, 2 equip, 3 team exp, 4 gold, 5 diamond, 8 stamina, 10 VIP exp. Types 3 and 10 are not items:
// they go through their own path (team exp with level-ups / VIP exp), otherwise the reward list of a
// daily task would silently drop them (it did: only 500 of the 500 KC + 200 exp đội + 100 exp VIP came).
const TASK_AWARD = { 1: 1, 2: 2, 4: 3, 5: 4, 8: 5 };
const VIP_ROW = {};
for (const r of CONF.vip_level || []) VIP_ROW[Number(r.vip)] = Number(r.upg_vip_exp) || 0;
function addVipExp(n) {
  S.attr.vip_exp = (Number(S.attr.vip_exp) || 0) + (Number(n) || 0);
  // Lên VIP khi exp đạt mốc bảng vip_level (upg_vip_exp của cấp kế tiếp); dừng ở cấp cao nhất.
  for (;;) {
    const next = Number(S.attr.vip_lv) + 1;
    if (!(next in VIP_ROW)) break;
    const need = VIP_ROW[next];
    if (!need || S.attr.vip_exp < need) break;
    S.attr.vip_lv = next;
  }
}
// Trao một dòng thưởng TaskReward {type, id, amount}; type 3 / 10 không phải vật phẩm.
function grantTaskReward(type, id, amount) {
  const t = Number(type) || 0;
  const n = Number(amount) || 0;
  if (!t || !n) return;
  if (t === 3) { S.addTeamExp(n); return; }
  if (t === 10) { addVipExp(n); return; }
  const mapped = TASK_AWARD[t];
  if (mapped) S.grantActive([{ type: mapped, item_id: Number(id) || 0, amount: n }]);
}

// ---------------- Key/value getters ----------------
// Tài khoản mới CHƯA nạp lần nào ⇒ LAST_RECHARGE_TIME = 0 (trước T4c mock để "hôm qua", tức là coi
// như vừa nạp). Client ActiveView.js:240-266 chỉ hiện mốc này theo giá trị server trả.
const keyValues = () => S.miscGet("evKeyValues", () => ({ LAST_RECHARGE_TIME: 0, DAILY_RECHARGE: 0 }));

module.exports = {
  SignInInfo: () => { signInSync(); return { days: signIn().days.map((day) => ({ day })) }; },
  // Điểm danh: nhận dòng thưởng của lần thứ count+1 của tháng, nhân đôi khi VIP đủ mức
  // `twice_drop_vip_lv` (diem_danh.md mục Quy tắc + SignInReward.js:16-33).
  SignIn: () => {
    signInSync();
    const today = new Date().getDate();
    if (signIn().days.includes(today)) return err("Hôm nay đã điểm danh rồi");
    const row = signInRow(signIn().days.length + 1);
    if (!row) return err("Tháng này đã điểm danh đủ rồi");
    signIn().days.push(today);
    const vipNeed = Number(row.twice_drop_vip_lv) || 0;
    const twice = vipNeed > 0 && (Number(S.attr.vip_lv) || 0) >= vipNeed;
    grantTaskReward(row.item_type, row.item_id, (Number(row.amount) || 0) * (twice ? 2 : 1));
    return { day: today };
  },

  // Thời gian sự kiện tính theo chu kỳ hiện tại ở mỗi lần hỏi (activity_store.windowOf).
  GetAllEvents: () => ({ events: ACT.eventsForClient(NOW()) }),
  GetAllEventsProcess: () => ({ process_list: ACT.processList() }),
  GetEventProcess: () => ({ process_list: ACT.processList() }),
  ReceivedEventAward: (params = []) => {
    const id = Number(params[1]);
    const a = ACT.activityById(id);
    if (!a) return err("Hoạt động không tồn tại");
    if (ACT.received()[id]) return err("Phần thưởng đã được nhận");
    const target = Number(String(a.conditions).split(",")[0]) || 0;
    if ((ACT.progress()[id] || 0) < target) return err("Chưa đủ điều kiện nhận thưởng");
    ACT.received()[id] = 1;
    grant(parseItems(a.items));
    return { process_list: ACT.processList() };
  },

  // id đọc lại từ activity_store mỗi lần gọi (sự kiện vòng quay sửa được từ web admin, không cần restart).
  LuckyInfo: () => ({ luckys: { [ACT.LOTTERY_ID]: Object.assign({}, luckyBasic, { id: ACT.LOTTERY_ID }) }, items: { [ACT.LOTTERY_ID]: luckyItems } }),
  PlayerLuckyInfo: () => Object.assign({}, luckyUsed()),
  LuckyLogs: () => ({ logs: luckyLogs().slice(-30) }),
  Lucky: (params = []) => {
    const tab = Number(params[1]);
    const count = Math.max(1, Math.min(10, Number(params[2]) || 1));
    const p = global.__player;
    const pool = luckyItems.filter((x) => x.lucky_type === tab);
    if (!pool.length) return err("Vòng quay này chưa mở");
    if (p) {
      if (tab === 1) { if (p.gold < luckyBasic.gold_cost * count) return err("Không đủ vàng"); p.gold -= luckyBasic.gold_cost * count; luckyUsed().gold += count; }
      else if (tab === 2) { if (p.stone < luckyBasic.stone_cost * count) return err("Không đủ kim cương"); p.stone -= luckyBasic.stone_cost * count; luckyUsed().stone += count; }
    }
    const logs = [];
    for (let i = 0; i < count; i++) {
      const won = pool[Math.floor(Math.random() * pool.length)];
      grant([{ type: won.item_type, item_id: won.item_id, amount: won.item_amount }]);
      const log = { seq: won.seq, player_name: "Admin", item: won.item_id };
      logs.push(log);
      luckyLogs().push(log);
    }
    return { logs };
  },

  // Chữ chạy trong làng = thông báo kind='marquee' do web admin tạo (bảng `announcements`). Không có
  // thông báo nào thì giữ câu chào cũ để làng vẫn có marquee như trước.
  LanternInfo: () => ({ lanterns: marquees() }),
  Lantern: () => {
    const list = marquees();
    const l = list[list.length - 1];
    return { lantern: { id: l.id, type: 1, msg: l.msg, params: [] } };
  },

  // Lọc lại theo hạn dùng tại thời điểm gọi (thư có thể hết hạn trong lúc nhân vật đang online, khi đó
  // state.mails là ảnh chụp lúc Login).
  MessageInfo: () => {
    const now = NOW();
    return { messages: mails().filter((m) => !m.expires_at || Number(m.expires_at) > now) };
  },
  // Nhận thư: trao quà (một lần) rồi đánh dấu đã đọc/đã nhận. Thư đã nhận thì từ chối, để bấm hai
  // lần (hoặc hai tab) không nhân đôi phần thưởng; cột claimed_at trong DB là bản ghi bền.
  ReadMessage: (params = []) => {
    const id = Number((params || [])[0]);
    const m = mails().find((x) => x.id === id);
    if (!m) return err("Thư không tồn tại");
    const data = parseParams(m.params);
    const items = data.items || [];
    const hasReward = items.length > 0 || Number(m.box_id) > 0;
    if (m.has_read && hasReward) return err("Đã nhận quà trong thư này");
    if (m.has_read) return err("Thư này đã đọc rồi");
    m.has_read = 1;
    grant(items);
    // Thư có rương thưởng (loại 2 = thưởng hạng Đấu trường): trao CẢ rương theo bảng `box_drop`, đúng
    // danh sách client vẽ trong thư (MailReward.js:321-345), không chỉ `params.items`.
    const boxRows = Number(m.box_id) > 0 ? S.boxDropRows(m.box_id) : [];
    boxRows.forEach((r) => S.grant(r));
    // Phần thưởng này do GM phát (thư trong bảng `mail`) nên ledger ghi source='admin' + admin_id.
    if (m.admin_id) S.getState().ledgerOpts = { source: "admin", adminId: m.admin_id };
    // Ghi dấu vào DB (game là chủ ghi của hai cột này). Lỗi ghi không làm hỏng lượt nhận đã trả lời:
    // state RAM đã chặn nhận hai lần trong phiên này.
    const charId = S.currentPlayerId();
    const save = hasReward ? mailStore.markClaimed(charId, id) : mailStore.markRead(charId, id);
    save.catch((e) => console.log("[mail] không ghi được trạng thái thư " + id + ": " + e.message));
    return {};
  },

  DailyInfo: () => ({ dailyCount: dailyCount() }),
  // Nhận thưởng nhiệm vụ ngày. Điều kiện đủ mục tiêu kiểm Ở SERVER (trước đây thiếu, nên nhận được
  // thưởng dù chưa làm), thưởng trao đủ 3 dòng TaskReward (KC + exp đội + exp VIP), và type 12 (thể lực)
  // theo đúng khung giờ với cờ riêng từng khung.
  DailyTaskAward: (params = []) => {
    const type = Number(params[0]);
    const t = CONF.daily_task.find((x) => x.task_type === type);
    if (!t) return err("Nhiệm vụ không tồn tại");
    const st = S.getState();
    SIDE.resetIfDue(st, NOW());
    const done = SIDE.dailyDone(st);
    if (type === 12) {
      const win = SIDE.staminaWindow(NOW());
      if (!win) return err("Chưa tới giờ nhận thể lực");
      const windows = SIDE.dailyWindows(st);
      if (windows[win.key]) return err("Đã nhận thể lực khung này rồi");
      windows[win.key] = 1;
      S.attr.sp = (Number(S.attr.sp) || 0) + win.sp;
      return {};
    }
    if (done[type]) return err("Đã nhận thưởng nhiệm vụ này");
    // Type 13 (thẻ càn quét) chỉ mở cho tài khoản VIP (MissionMain.js:96-101, Mission.getReach:13).
    if (type === 13 && !(Number(S.attr.vip_lv) > 0)) return err("Cần là thành viên VIP để nhận");
    if (type !== 13 && (Number(SIDE.dailyProgress(st)[type]) || 0) < (Number(t.amount) || 0)) {
      return err("Chưa hoàn thành nhiệm vụ này");
    }
    done[type] = 1;
    for (let i = 1; i <= 3; i++) grantTaskReward(t["award_type_" + i], t["award_id_" + i], t["award_amount_" + i]);
    return {};
  },

  Get: (params = []) => { const key = String(params[0] || ""); return { key, value: keyValues()[key] || 0 }; },
  // Client ghi cờ hướng dẫn bằng `Set` (GameGuide.setGuideResult: addEmbattle/enterFight/releaseSkill/
  // callHero/openChat/openGroupFight/LAST_RECHARGE_TIME). Trước đây `Set` là no-op nên cờ không bao giờ
  // được lưu: mask hướng dẫn đã làm rồi lại hiện lại (và mask thứ hai chặn click, xem #105 T4b).
  Set: (params = []) => {
    const key = String((params && params[0]) || "");
    if (!key) return err("Thiếu tên biến cần lưu");
    keyValues()[key] = Number(params[1]) || 0;
    return { key, value: keyValues()[key] };
  },
  MidnightGet: (params = []) => { const key = String(params[0] || ""); return { key, value: keyValues()[key] || 0 }; },
};
