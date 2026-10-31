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
const signIn = () => S.miscGet("evSignIn", () => {
  const days = [];
  for (let d = 1; d < new Date().getDate(); d++) days.push(d);
  return { month: new Date().getMonth() + 1, days };
});

function signInRow(day) {
  return CONF.sign_in.find((r) => r.month === signIn().month && r.day === day);
}

// ---------------- Activities ----------------
const T0 = NOW() - DAY;
const T1 = NOW() + 30 * DAY;
const LOTTERY_ID = 9101;
const activities = {
  1: [
    { id: 9001, types: 7, kind: 1, sort: 30, is_global: 0, from_time: T0, to_time: T1, title: "Đăng nhập nhận quà;Đăng nhập 3 ngày", content: "Đăng nhập đủ 3 ngày để nhận thưởng.", conditions: "3,1", items: `3,0,200000-4,0,300-1,${someItem(0)},5` },
    { id: 9002, types: 7, kind: 1, sort: 30, is_global: 0, from_time: T0, to_time: T1, title: "Đăng nhập nhận quà;Đăng nhập 7 ngày", content: "Đăng nhập đủ 7 ngày để nhận thưởng.", conditions: "7,1", items: `3,0,500000-4,0,800-1,${someItem(1)},10` },
  ],
  2: [
    { id: 9011, types: 13, kind: 2, sort: 20, is_global: 0, from_time: T0, to_time: T1, title: "Quà VIP;VIP 10", content: "VIP 10 trở lên nhận quà.", conditions: "1,10", items: `4,0,1000-1,${someItem(2)},20` },
  ],
  3: [
    { id: 9021, types: 6, kind: 3, sort: 10, is_global: 0, from_time: T0, to_time: T1, title: "Tiêu vàng;Tiêu 100.000 vàng", content: "Tiêu đủ 100.000 vàng để nhận thưởng.", conditions: "100000,1", items: `4,0,200-1,${someItem(3)},5` },
  ],
  4: [
    { id: LOTTERY_ID, types: 101, kind: 4, sort: 40, is_global: 0, from_time: T0, to_time: T1, title: "Vòng quay may mắn;Vòng quay may mắn", content: "Quay để nhận quà ngẫu nhiên.", conditions: "0", items: "" },
  ],
};
// Progress per event id. Login days and VIP are already met for the seeded admin; gold spent starts at 0.
const progress = () => S.miscGet("evProgress", () => ({ 9001: 7, 9002: 7, 9011: 15, 9021: 150000 }));
const received = () => S.miscGet("evReceived", () => ({}));

function activityById(id) {
  for (const list of Object.values(activities)) for (const a of list) if (a.id === id) return a;
  return null;
}
function parseItems(str) {
  return String(str || "").split("-").filter(Boolean).map((s) => {
    const [type, item_id, amount] = s.split(",").map(Number);
    return { type, item_id, amount };
  });
}
function processList() {
  return Object.keys(progress()).map((id) => ({
    event_id: Number(id), player_id: S.currentPlayerId(), process: progress()[id], has_received: received()[id] ? 1 : 0,
  }));
}

// ---------------- Lottery wheel ----------------
const luckyBasic = {
  id: LOTTERY_ID, name: "Vòng quay may mắn", descble: "Mỗi lượt quay nhận ngẫu nhiên một phần thưởng.",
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
const dailyDone = () => S.miscGet("evDailyDone", () => ({}));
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
  for (const t of CONF.daily_task) {
    out["PLAYER_DIALY_TASK_" + t.task_type] = Math.max(1, t.amount || 0);
    if (dailyDone()[t.task_type]) out["PLAYER_COMPLETE_DAILT_TASK_" + t.task_type] = 1;
  }
  return out;
}
// sign_in.item_type and daily_task.award_type use TaskReward numbering (honor/RewardPopup.js):
// 1 item, 2 equip, 3 team exp, 4 gold, 5 diamond, 8 stamina. Map to grant()'s ActiveItem numbering.
const TASK_AWARD = { 1: 1, 2: 2, 4: 3, 5: 4, 8: 5 };

// ---------------- Key/value getters ----------------
const keyValues = () => S.miscGet("evKeyValues", () => ({ LAST_RECHARGE_TIME: NOW() - DAY, DAILY_RECHARGE: 0 }));

module.exports = {
  SignInInfo: () => ({ days: signIn().days.map((day) => ({ day })) }),
  SignIn: () => {
    const today = new Date().getDate();
    if (signIn().days.includes(today)) return err("Hôm nay đã điểm danh rồi");
    signIn().days.push(today);
    const row = signInRow(today);
    if (row) grant([{ type: TASK_AWARD[row.item_type] || 0, item_id: row.item_id, amount: row.amount }]);
    return { day: today };
  },

  GetAllEvents: () => ({ events: activities }),
  GetAllEventsProcess: () => ({ process_list: processList() }),
  GetEventProcess: () => ({ process_list: processList() }),
  ReceivedEventAward: (params = []) => {
    const id = Number(params[1]);
    const a = activityById(id);
    if (!a) return err("Hoạt động không tồn tại");
    if (received()[id]) return err("Phần thưởng đã được nhận");
    const target = Number(String(a.conditions).split(",")[0]) || 0;
    if ((progress()[id] || 0) < target) return err("Chưa đủ điều kiện nhận thưởng");
    received()[id] = 1;
    grant(parseItems(a.items));
    return { process_list: processList() };
  },

  LuckyInfo: () => ({ luckys: { [LOTTERY_ID]: luckyBasic }, items: { [LOTTERY_ID]: luckyItems } }),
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
    if (m.has_read && items.length) return err("Đã nhận quà trong thư này");
    if (m.has_read) return err("Thư này đã đọc rồi");
    m.has_read = 1;
    grant(items);
    // Phần thưởng này do GM phát (thư trong bảng `mail`) nên ledger ghi source='admin' + admin_id.
    if (m.admin_id) S.getState().ledgerOpts = { source: "admin", adminId: m.admin_id };
    // Ghi dấu vào DB (game là chủ ghi của hai cột này). Lỗi ghi không làm hỏng lượt nhận đã trả lời:
    // state RAM đã chặn nhận hai lần trong phiên này.
    const charId = S.currentPlayerId();
    const save = items.length ? mailStore.markClaimed(charId, id) : mailStore.markRead(charId, id);
    save.catch((e) => console.log("[mail] không ghi được trạng thái thư " + id + ": " + e.message));
    return {};
  },

  DailyInfo: () => ({ dailyCount: dailyCount() }),
  DailyTaskAward: (params = []) => {
    const type = Number(params[0]);
    const t = CONF.daily_task.find((x) => x.task_type === type);
    if (!t) return err("Nhiệm vụ không tồn tại");
    if (dailyDone()[type]) return err("Đã nhận thưởng nhiệm vụ này");
    dailyDone()[type] = 1;
    const rewards = [];
    for (let i = 1; i <= 3; i++) {
      const at = t["award_type_" + i];
      if (at) rewards.push({ type: TASK_AWARD[at] || 0, item_id: t["award_id_" + i], amount: t["award_amount_" + i] });
    }
    grant(rewards);
    return {};
  },

  Get: (params = []) => { const key = String(params[0] || ""); return { key, value: keyValues()[key] || 0 }; },
  MidnightGet: (params = []) => { const key = String(params[0] || ""); return { key, value: keyValues()[key] || 0 }; },
};
