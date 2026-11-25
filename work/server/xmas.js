// J366 Lễ Hội Tuyết Trắng (Giáng sinh 2026) — logic DUY NHẤT của mùa; handlers/zzz_xmas.js chỉ gọi vào đây.
// Thiết kế: docs/design/xmas/PLAN.md mục v2. Nội dung: data/xmas_2026.json. Thời gian/giá: tunables xmas.*.
// Trạng thái người chơi: misc.xmas (một khoá, gắn mã mùa ⇒ mùa sau tự làm mới, không đụng dữ liệu khác).
// Nguyên tắc chống lỗi kiểu Huyết Nguyệt: mọi lệnh ghi đều kiểm pha mùa + giới hạn TRƯỚC khi trừ/cấp;
// trừ rồi mới cấp trong cùng một lệnh đồng bộ (index.js lưu DB sau lệnh) ⇒ không có trạng thái nửa vời.
const S = require("./state");
const T = require("./tunables");
const DATA = require("./data/xmas_2026.json");
// Mốc đổi ngày = reset_hour của events.json (đang 5) — CÙNG mốc nhiệm vụ ngày (side_effects.dayKey).
const resetHour = () => Number(require("./activity_store").RESET_HOUR) || 0;

const num = (v) => Number(v) || 0;
const pad = (n) => (n < 10 ? "0" + n : "" + n);
// Ngày game (đổi lúc reset_hour giờ VN). Tiến trình đã ghim TZ VN (vn_time.js).
function gameDay(ms) {
  const d = new Date((ms === undefined ? Date.now() : ms) - resetHour() * 3600 * 1000);
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
const dayStr = (k) => String(k).slice(0, 4) + "-" + String(k).slice(4, 6) + "-" + String(k).slice(6, 8);
// Mốc giây epoch của 05:00 ngày YYYYMMDD (giờ VN) — để client đếm ngược.
function dayStartSec(k) {
  const y = Math.floor(k / 10000), m = Math.floor(k / 100) % 100, d = k % 100;
  return Math.floor(new Date(y, m - 1, d, resetHour(), 0, 0).getTime() / 1000);
}

// Pha mùa: off (tắt/chưa cấu hình) · teaser (trước ngày mở) · open · shop (hết hoạt động, tiệm còn mở)
// · closed. Ngày tính theo gameDay (05:00): ngày `to` là ngày cuối còn chơi trọn.
function phase(ms) {
  if (!num(T.get("xmas.enabled"))) return "off";
  const from = num(T.get("xmas.from")), to = num(T.get("xmas.to")), shopEnd = num(T.get("xmas.shop_end"));
  if (!from || !to) return "off";
  const d = gameDay(ms);
  if (d < from) return "teaser";
  if (d <= to) return "open";
  if (shopEnd && d < shopEnd) return "shop";
  return "closed";
}

// readOnly: chưa có/khác mùa thì trả bản MẶC ĐỊNH tạm, KHÔNG gắn vào state (XmasInfo là lệnh đọc —
// delta_audit/new_account_audit cấm lệnh đọc đổi state).
function bag(st, readOnly) {
  st = st || S.getState();
  st.misc = st.misc || {};
  let x = st.misc.xmas;
  if (!x || x.season !== DATA.season) {
    const fresh = { season: DATA.season, days: 0, lastDay: 0, cal: [], task: { day: 0, got: [], all: 0 },
      shop: {}, shopDay: { day: 0, n: {} }, choco: { day: 0, n: 0 }, chocoG: { day: 0, n: 0 }, spins: 0, ms: [], earned: 0, week: {}, skinPending: 0, packs: {}, packDay: { day: 0, n: {} }, packFirst: 0, rch: [], pity: 0, race: {}, raceMs: {} };
    if (readOnly) return fresh;
    x = st.misc.xmas = fresh;
  }
  if (!x.packs) { x.packs = {}; x.packDay = { day: 0, n: {} }; x.packFirst = 0; x.rch = []; x.pity = 0; }
  if (!x.race) x.race = {};
  if (!x.raceMs) x.raceMs = {};
  if (!x.chocoG) x.chocoG = { day: 0, n: 0 };
  return x;
}

const toRewards = (rows) => (rows || []).map((r) => ({ type: num(r[0]), item_id: num(r[1]), amount: num(r[2]) }));
// Mọi quà của mùa đi qua đây để đếm Tất ĐÃ KIẾM (điểm Đua Tuyết theo tuần) — Tất mua lại bằng Tất thì không.
function give(rows, x, countSocks) {
  const list = toRewards(rows).filter((r) => r.amount > 0);
  if (!list.length) return list;
  S.grantActive(list);
  if (countSocks !== false) {
    const socks = list.filter((r) => r.type === 1 && r.item_id === DATA.socks_id).reduce((a, r) => a + r.amount, 0);
    if (socks > 0) addEarned(x, socks);
  }
  return list;
}
// Tuần Đua Tuyết = tuần bắt đầu Thứ Hai (khoá YYYYMMDD của thứ Hai theo ngày game).
function weekKey(ms) {
  const k = gameDay(ms), d = new Date(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
function addEarned(x, n) {
  x.earned = num(x.earned) + n;
  const w = weekKey();
  x.week[w] = num(x.week[w]) + n;
}

// Đếm NGÀY ĐĂNG NHẬP trong mùa (mỗi ngày game một lần) — ô lịch thứ n mở khi đã có n ngày ⇒ lỡ một ngày
// không mất ô, chỉ chậm lại (26 người chơi: công bằng hơn khoá theo lịch). Ghi ở Login (noteLogin) và ở
// mọi lệnh nhận/đổi; XmasInfo chỉ TÍNH (eff) chứ không ghi.
function touch(x) {
  const d = gameDay();
  if (phase() === "open" && x.lastDay !== d) { x.lastDay = d; x.days = num(x.days) + 1; }
  if (x.task.day !== d) x.task = { day: d, got: [], all: 0 };
  if (x.shopDay.day !== d) x.shopDay = { day: d, n: {} };
  x.shopWeek = shopWeekOf(x);
  if (x.choco.day !== d) x.choco = { day: d, n: 0 };
  if (x.chocoG.day !== d) x.chocoG = { day: d, n: 0 };
  if (x.packDay.day !== d) x.packDay = { day: d, n: {} };
  return x;
}

// Giá trị HIỆU LỰC hôm nay mà không ghi state (cho XmasInfo): như thể vừa touch().
function eff(x) {
  const d = gameDay(), open = phase() === "open", same = (o) => o && o.day === d;
  return { days: num(x.days) + (open && x.lastDay !== d ? 1 : 0), today: open || x.lastDay === d,
    got: same(x.task) ? x.task.got : [], all: same(x.task) ? num(x.task.all) : 0,
    dayN: same(x.shopDay) ? x.shopDay.n : {}, weekN: shopWeekOf(x).n, choco: same(x.choco) ? num(x.choco.n) : 0, chocoG: same(x.chocoG) ? num(x.chocoG.n) : 0,
    packDayN: same(x.packDay) ? x.packDay.n : {} };
}
function dailyProgress(st) {
  const sd = st.misc && st.misc.sideDaily;
  // sideDaily chỉ đúng khi cùng ngày: side_effects reset lúc 05:00 ở lệnh kế tiếp, nên so ngày để không đọc
  // tiến độ hôm qua.
  const today = dayStr(gameDay());
  return sd && sd.day === today ? sd.progress || {} : {};
}
function taskProgress(st, x, t) {
  if (t.type === "login") return x.lastDay === gameDay() || eff(x).today ? 1 : 0;
  return num(dailyProgress(st)[t.type]);
}

// ---- J366d: điều kiện CẤP (người dùng 23/11: cấp 10 mới tham gia; nhiệm vụ chưa mở theo cấp thì ẩn) ----
// xmas.min_lv (0 = không giới hạn). Dưới cấp: XmasInfo trả phase "off" (client ẩn biểu tượng — XmasHub.installEntry),
// mọi lệnh ghi/gói nạp/vòng quay từ chối, đăng nhập không đếm ngày (lịch bắt đầu từ ngày đủ cấp).
const minLv = () => Math.max(0, Math.floor(num(T.get("xmas.min_lv"))));
const lvOf = (st) => num(((st || S.getState() || {}).attr || {}).team_lv);
// Cấp còn thiếu (trả cấp yêu cầu) hoặc 0 nếu đủ.
function lvLock(st) { const m = minLv(); return m > 0 && lvOf(st) < m ? m : 0; }
const lvMsg = (m) => "Đạt cấp " + m + " để tham gia Lễ Hội Tuyết Trắng";
function lvDeny(st) { const m = lvLock(st); return m ? lvMsg(m) : ""; }
// Nhiệm vụ gắn tính năng có cấp mở — CÙNG hằng số client khoá nút "Đi tới" (baseModel/Mission.js reach():
// 8 ARENA, 11 NINJA_FIGHT, 16 TREASURE; modules/honor/HonorItemRender.js case 20 Tháp vô tận = TOWER_OPEN_LV).
// Chưa đủ cấp ⇒ nhiệm vụ ẨN và không tính vào "xong đủ nhiệm vụ" (trước đây quà đủ nhiệm vụ chỉ cấp 60+ nhận được).
const TASK_GV = { 8: "ARENA_OPEN_LV", 11: "NINJA_FIGHT_OPEN_LV", 16: "TREASURE_OPEN_LV", 20: "TOWER_OPEN_LV" };
const taskLv = (t) => num(S.GV && S.GV[TASK_GV[t.type]]);
function tasksFor(st) { const lv = lvOf(st); return DATA.tasks.filter((t) => lv >= taskLv(t)); }
const allDone = (got, vis) => vis.length > 0 && vis.every((t) => got.includes(t.id));

function lim(o, k) { return num(o[k]); }
// J381 (người dùng 23/11: "quà tiệm Tất ít, đổi 1–2 hôm là hết"): món theo TUẦN (per "week") làm mới thứ Hai 5:00
// (weekKey theo ngày game). Bộ đếm x.shopWeek = {wk, n}. Chuyển đổi: trước J381 các món này giới hạn MÙA (đếm ở x.shop);
// lượt đã mua trong tuần ĐẦU (23/11) tính vào tuần này — chỉ tuần đó, vì mua trước J381 đều nằm trong tuần 23/11.
const FIRST_SHOP_WEEK = 20261123;
function shopWeekOf(x) {
  const wk = weekKey();
  if (x.shopWeek && x.shopWeek.wk === wk) return x.shopWeek;
  const n = {};
  if (!x.shopWeek && wk === FIRST_SHOP_WEEK) for (const it of DATA.shop) if (it.per === "week" && num(x.shop[it.id])) n[it.id] = num(x.shop[it.id]);
  return { wk, n };
}
const usedOf = (x, it, dayN, weekN) => (it.per === "day" ? lim(dayN || x.shopDay.n, it.id)
  : it.per === "week" ? lim(weekN || shopWeekOf(x).n, it.id) : lim(x.shop, it.id));
// Giá Tất bậc thang (data cost_steps = [[tới lượt thứ, giá/lượt], ...]); không có ⇒ giá phẳng `cost`.
function sockCost(it, used, n) {
  const steps = Array.isArray(it.cost_steps) ? it.cost_steps.map((r) => [num(r[0]), num(r[1])]) : null;
  if (!steps || !steps.length) return num(it.cost) * n;
  let sum = 0;
  for (let k = used; k < used + n; k++) { const st = steps.find((r) => k < r[0]) || steps[steps.length - 1]; sum += st[1]; }
  return sum;
}
function shopLeft(x, it, dayN, weekN) {
  if (!num(it.limit)) return -1; // không giới hạn
  return Math.max(0, num(it.limit) - usedOf(x, it, dayN, weekN));
}

// Thang giá Chocolate mua bằng KC (data choco_kc_ladder = [[tới lượt thứ, giá/viên], ...]); trần/ngày = mốc cuối.
// Công tắc admin: tunable xmas.choco_sell (0 = ngừng bán).
const ladder = (g) => (DATA[g ? "choco_gold_ladder" : "choco_kc_ladder"] || []).map((r) => [num(r[0]), num(r[1])]);
const chocoCap = (g) => { const l = ladder(g); return l.length ? l[l.length - 1][0] : 0; };
// Tổng KC (g=true: vàng) mua n viên tiếp theo khi hôm nay đã mua `used`; -1 nếu vượt trần.
function chocoCost(used, n, g) {
  if (used + n > chocoCap(g)) return -1;
  let sum = 0, prev = 0;
  for (const [bound, price] of ladder(g)) {
    const lo = Math.max(prev, used), hi = Math.min(bound, used + n);
    if (hi > lo) sum += (hi - lo) * price;
    prev = bound;
  }
  return sum;
}
// Công tắc admin: xmas.choco_sell (KC) / xmas.choco_gold_sell (vàng); 0 = ngừng bán.
function chocoInfo(used, g) {
  const cap = chocoCap(g), on = num(T.get(g ? "xmas.choco_gold_sell" : "xmas.choco_sell")) > 0 && cap > 0, left = Math.max(0, cap - used);
  const n10 = Math.min(10, left);
  return { on, used, cap, daily: cap, price: on && left ? chocoCost(used, 1, g) : 0, n10, price10: on && n10 ? chocoCost(used, n10, g) : 0 };
}
// Giá vàng (mảng cost_gold, tăng dần theo số lần đã mua; quá mảng thì giữ giá cuối) của n lần tiếp theo.
function goldCost(it, used, n) {
  const a = it.cost_gold.map(num);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += a[Math.min(used + i, a.length - 1)];
  return sum;
}

function info() {
  const st = S.getState(), x = bag(st, true), e = eff(x), ph = phase();
  if (ph === "off") return { phase: "off" };
  const lk = lvLock(st);
  if (lk) return { phase: "off", min_lv: lk };   // dưới cấp: như chưa có sự kiện (client ẩn biểu tượng)
  const vis = tasksFor(st);
  const from = num(T.get("xmas.from")), to = num(T.get("xmas.to")), shopEnd = num(T.get("xmas.shop_end"));
  const w = DATA.wheel;
  return {
    phase: ph, now: Math.floor(Date.now() / 1000),
    open_at: from ? dayStartSec(from) : 0,
    end_at: to ? dayStartSec(to) + 86400 : 0,
    shop_end_at: shopEnd ? dayStartSec(shopEnd) : 0,
    socks: num(S.items[DATA.socks_id]), ice: num(S.items[DATA.ice_id]), ice_id: num(DATA.ice_id), ice_rule: DATA.boss_ice ? "Băng Tinh: thắng Huyết Nguyệt mức " + num(DATA.boss_ice.min_diff) + "+ (tối đa " + num(DATA.boss_ice.per_day) + "/ngày)" : "", choco: num(S.items[DATA.choco_id]),
    socks_id: DATA.socks_id, choco_id: DATA.choco_id,
    days: e.days,
    calendar: DATA.calendar.map((c) => ({ day: c.day, big: !!c.big, rewards: toRewards(c.rewards),
      state: x.cal.includes(c.day) ? 2 : ((ph === "open" || ph === "shop") && e.days >= c.day ? 1 : 0) })),
    tasks: vis.map((t) => {
      const p = ph === "open" ? Math.min(taskProgress(st, x, t), t.target) : 0;
      return { id: t.id, name: t.name, target: t.target, progress: p, socks: t.socks,
        state: e.got.includes(t.id) ? 2 : (p >= t.target ? 1 : 0) };
    }),
    task_all: { rewards: toRewards(DATA.task_all_bonus), state: e.all ? 2 : (allDone(e.got, vis) ? 1 : 0) },
    shop: DATA.shop.map((it) => ({ id: it.id, name: it.name, cost: sockCost(it, usedOf(x, it, e.dayN, e.weekN), 1), per: it.per, limit: num(it.limit),
      left: it.skin && skinOwned(it.skin) ? 0 : shopLeft(x, it, e.dayN, e.weekN), top: !!it.top, rewards: toRewards(it.rewards),
      cost_item: num(it.cost_item) || 0, skin: it.skin || null, skin_card: it.skin ? skinCard(it.skin) : "", owned: it.skin ? skinOwned(it.skin) : false,
      cost_gold: Array.isArray(it.cost_gold) ? it.cost_gold.map(num) : [],
      gold_price: Array.isArray(it.cost_gold) ? goldCost(it, usedOf(x, it, e.dayN, e.weekN), 1) : 0 })),
    choco_buy: chocoInfo(e.choco), choco_buy_gold: chocoInfo(e.chocoG, true),
    wheel: { id: w.id, cost: w.cost, spins: num(x.spins),
      // Tỉ lệ CÔNG KHAI (hiện ở luật màn Lễ Hội): trọng số / tổng, 2 chữ số thập phân.
      cells: w.cells.map((c) => ({ type: c[0], item_id: c[1], amount: c[2],
        pct: Math.round(c[3] * 10000 / w.cells.reduce((a, r) => a + r[3], 0)) / 100 })),
      milestones: w.milestones.map((m) => ({ spins: m.spins, rewards: toRewards(m.rewards), skin: m.skin || null,
        state: x.ms.includes(m.spins) ? 2 : (num(x.spins) >= m.spins ? 1 : 0) })) },
    packs: (DATA.packs || []).map((pk) => ({ goods_id: pk.goods_id, name: pk.name, usd: num(pk.price_cents) / 100,
      tag: pk.tag || "", per: pk.per, limit: num(pk.limit), left: packLeft(x, pk, e.packDayN),
      on_sale: !packDenyMsg(x, pk, e.packDayN), first_double: !num(x.packFirst), first_cap: num(DATA.first_double_cap) || 0,
      drops: packDropsOf(pk) })),
    recharge: { usd: seasonUsd(st), tiers: (DATA.recharge_tiers || []).map((t) => ({ usd: t.usd,
      rewards: toRewards(t.rewards), skin: t.skin || null,
      state: x.rch.includes(t.usd) ? 2 : (seasonUsd(st) >= t.usd && ph !== "teaser" ? 1 : 0) })) },
    pity: { every: num((DATA.wheel.pity || {}).every), left: pityLeft(x) },
    earned: num(x.earned), week_earned: num(x.week[weekKey()]),
    skin_pending: num(x.skinPending),
    race_me: raceMine(x),
  };
}

// --- lệnh ghi: trả {err} (thông báo tiếng Việt) hoặc {got: [...quà]} ---
const fail = (msg) => ({ err: msg });
function needOpen(allowShop) {
  const ph = phase();
  if (ph === "open" || (allowShop && ph === "shop")) { const m = lvLock(); return m ? fail(lvMsg(m)) : null; }
  if (ph === "teaser") return fail("Lễ Hội Tuyết Trắng chưa mở");
  return fail("Lễ Hội Tuyết Trắng đã kết thúc");
}

function claimDay(day) {
  // Pha "shop" (sau xmas.to, trước shop_end) vẫn nhận ô ĐÃ ĐỦ NGÀY — hết mùa không nuốt quà người chơi chưa bấm.
  const e = needOpen(true); if (e) return e;
  const x = touch(bag()), c = DATA.calendar.find((r) => r.day === num(day));
  if (!c) return fail("Ô lịch không tồn tại");
  if (x.cal.includes(c.day)) return fail("Bạn đã nhận ô này");
  if (num(x.days) < c.day) return fail("Vào Lễ Hội đủ " + c.day + " ngày để mở ô này");
  x.cal.push(c.day);
  return { got: give(c.rewards, x) };
}

function claimTask(id) {
  const e = needOpen(false); if (e) return e;
  const st = S.getState(), x = touch(bag(st));
  if (num(id) === 0) { // quà làm đủ mọi nhiệm vụ
    if (x.task.all) return fail("Bạn đã nhận quà hoàn thành hôm nay");
    if (!allDone(x.task.got, tasksFor(st))) return fail("Nhận đủ quà mọi nhiệm vụ hôm nay trước");
    x.task.all = 1;
    return { got: give(DATA.task_all_bonus, x) };
  }
  const t = DATA.tasks.find((r) => r.id === num(id));
  if (!t) return fail("Nhiệm vụ không tồn tại");
  if (lvOf(st) < taskLv(t)) return fail("Nhiệm vụ này mở ở cấp " + taskLv(t));
  if (x.task.got.includes(t.id)) return fail("Bạn đã nhận quà nhiệm vụ này");
  if (taskProgress(st, x, t) < t.target) return fail("Chưa hoàn thành nhiệm vụ");
  x.task.got.push(t.id);
  return { got: give([[1, DATA.socks_id, t.socks]], x) };
}

// J410: skin trong Tiệm (it.skin = [hero, skin]) — đã sở hữu ⇒ chặn ở server. cost_item = trả bằng vật phẩm khác Tất (Băng Tinh).
const skinOwned = (sk) => { const o = S.getState(); const h = o.heroes && o.heroes[sk[0]]; return !!h && require("./skin_store").record(o, sk[0]).owned.includes(Number(sk[1])); };
const skinCard = (sk) => { const r = require("./data/hero_skins.json").find((q) => Number(q.hero_id) === Number(sk[0]) && Number(q.skin_id) === Number(sk[1])); return (r && r.card) || ""; };
const costItemOf = (it) => num(it.cost_item) || DATA.socks_id;
function shopBuy(id, count) {
  const e = needOpen(true); if (e) return e;
  const x = touch(bag()), it = DATA.shop.find((r) => r.id === num(id));
  if (!it) return fail("Món hàng không tồn tại");
  const n = Math.max(1, Math.min(99, Math.floor(num(count)) || 1));
  if (it.skin && skinOwned(it.skin)) return fail("Bạn đã sở hữu skin này");
  const left = shopLeft(x, it);
  if (left === 0) return fail(it.per === "day" ? "Hôm nay đã đổi hết lượt món này" : it.per === "week" ? "Tuần này đã đổi hết lượt món này, thứ Hai làm mới" : "Đã đổi hết lượt món này");
  if (left > 0 && n > left) return fail("Chỉ còn đổi được " + left + " lần");
  if (Array.isArray(it.cost_gold)) { // món mua bằng VÀNG (bể rút vàng: vàng → Tất, KHÔNG có đường Tất → vàng)
    const used = usedOf(x, it), gp = goldCost(it, used, n);
    if (num(S.attr.gold) < gp) return { err: "Không đủ vàng (cần " + gp + ")", gold: gp };
    S.attr.gold -= gp;
  } else {
    const price = sockCost(it, usedOf(x, it), n), cid = costItemOf(it);
    if (num(S.items[cid]) < price) return fail(cid === DATA.socks_id ? "Không đủ Tất Giáng Sinh (cần " + price + ")" : "Không đủ Băng Tinh (cần " + price + ")");
    if (it.skin && !require("./skin_store").giveSkin(it.skin[0], it.skin[1])) return fail("Skin chưa mở, thử lại sau");   // cấp TRƯỚC khi trừ: hỏng ⇒ không mất gì
    S.addItem(cid, -price);
  }
  if (it.per === "day") x.shopDay.n[it.id] = lim(x.shopDay.n, it.id) + n;
  else if (it.per === "week") x.shopWeek.n[it.id] = lim(x.shopWeek.n, it.id) + n;
  else x.shop[it.id] = lim(x.shop, it.id) + n;
  const rows = [];
  for (let i = 0; i < n; i++) rows.push(...(it.rewards || []));
  return { got: give(rows, x, false), skin: it.skin ? 1 : 0 };
}
// J410: Băng Tinh từ Huyết Nguyệt. Gọi ở coboss.js lúc chốt trận THẮNG có tiêu chìa; `store` = bộ đếm bền {pid:{day,n}} của coboss
// (người chơi có thể đang offline ⇒ không dùng misc.xmas). Trả mảng ô quà ({type,item_id,amount}) để nhập vào thư/kết quả trận.
function bossIceCells(store, pid, diff, atSec) {
  const c = DATA.boss_ice || {}, ms = num(atSec) * 1000 || Date.now();
  if (phase(ms) !== "open" || num(diff) < num(c.min_diff)) return [];
  const on = S.onlineState(pid); if (on && lvLock(on)) return [];
  const d = gameDay(ms), r = store[pid] && store[pid].day === d ? store[pid] : (store[pid] = { day: d, n: 0 });
  const n = Math.min(num((c.by_diff || {})[diff]) || num(c.per_win), num(c.per_day) - r.n);
  if (n <= 0) return [];
  r.n += n;
  return [{ type: 1, item_id: num(DATA.ice_id), amount: n }];
}

function buyChoco(count, gold) {
  const e = needOpen(false); if (e) return e;
  const g = !!gold, x = touch(bag()), n = Math.max(1, Math.min(100, Math.floor(num(count)) || 1));
  const ctr = g ? x.chocoG : x.choco, used = num(ctr.n), ci = chocoInfo(used, g), unit = g ? "vàng" : "KC";
  if (!ci.on) return fail("Hiện không bán Chocolate bằng " + unit);
  if (used + n > ci.cap) return fail("Mỗi ngày mua tối đa " + ci.cap + " Chocolate bằng " + unit + " (đã mua " + used + ", còn " + (ci.cap - used) + ")");
  const cost = chocoCost(used, n, g);
  if (g) {
    if (num(S.attr.gold) < cost) return { err: "Không đủ vàng (cần " + cost + ")", gold: cost };
    S.attr.gold -= cost;
  } else {
    if (num(S.attr.stone) < cost) return { err: "Không đủ kim cương (cần " + cost + ")", stone: cost };
    S.attr.stone -= cost;
  }
  ctr.n = used + n;
  return { got: give([[1, DATA.choco_id, n]], x, false) };
}

// Gọi từ zz_events Lucky SAU khi quay xong vòng quay Giáng sinh (đã trừ Chocolate) — chỉ đếm lượt.
function noteSpins(n, wonRows) {
  const x = bag();
  x.spins = num(x.spins) + num(n);
  const wk = raceWeek();
  if (wk) { const r = x.race[wk.idx] = x.race[wk.idx] || { n: 0, at: 0 }; r.n = num(r.n) + num(n); r.at = nowSec(); }
  const socks = (wonRows || []).filter((r) => num(r.item_id) === DATA.socks_id && num(r.type || 1) === 1)
    .reduce((a, r) => a + num(r.amount), 0);
  if (socks > 0) addEarned(x, socks);
}

// ---------------- Đua Tuyết (điểm = số lượt quay Giáng sinh trong tuần T2→CN, lb_period.js) ----------------
const nowSec = () => Math.floor(Date.now() / 1000);
const PERIOD = require("./lb_period");
// idx kỳ 7 ngày chứa mốc `ms` (chỉ khi nằm trong các tuần Đua Tuyết của data), null nếu ngoài.
function raceWeek(ms) {
  const idx = PERIOD.periodIdx(Math.floor((ms === undefined ? Date.now() : ms) / 1000), 7);
  return raceWeeks().find((w) => w.idx === idx) || null;
}
// Mỗi tuần: { idx, key (thứ Hai YYYYMMDD), start, end } — start/end là giây epoch (00:00 VN T2 → 00:00 VN T2 kế).
function raceWeeks() {
  return ((DATA.race && DATA.race.weeks) || []).map((k) => {
    const idx = PERIOD.periodIdx(Date.UTC(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100, 5) / 1000, 7);
    const st = idx * 7 * 86400 - 25200 - 3 * 86400;
    return { idx, key: k, start: st, end: st + 7 * 86400 };
  });
}
const raceMin = () => num((DATA.race || {}).min_spins) || 30;
const raceN = (x, idx) => num((x.race[idx] || {}).n);
function raceMine(x) {
  const ws = raceWeeks(), cur = raceWeek();
  return { min: raceMin(), now: nowSec(), cur: cur ? cur.idx : 0,
    weeks: ws.map((w) => ({ idx: w.idx, key: w.key, start: w.start, end: w.end, spins: raceN(x, w.idx),
      ms: ((DATA.race || {}).milestones || []).map((m) => ({ spins: m.spins, rewards: toRewards(m.rewards),
        state: (x.raceMs[w.idx] || []).includes(m.spins) ? 2 : (raceN(x, w.idx) >= m.spins ? 1 : 0) })) })) };
}
function claimRaceMs(idx, spins) {
  const e = needOpen(true); if (e) return e;
  touch(bag());
  const x = bag(), w = raceWeeks().find((r) => r.idx === num(idx));
  const m = ((DATA.race || {}).milestones || []).find((r) => r.spins === num(spins));
  if (!w || !m) return fail("Mốc Đua Tuyết không tồn tại");
  const got = x.raceMs[w.idx] = x.raceMs[w.idx] || [];
  if (got.includes(m.spins)) return fail("Bạn đã nhận mốc này");
  if (raceN(x, w.idx) < m.spins) return fail("Quay đủ " + m.spins + " lượt trong tuần để nhận");
  got.push(m.spins);
  return { got: give(m.rewards, x) };
}

function claimMilestone(spins) {
  const e = needOpen(true); if (e) return e;
  touch(bag());
  const x = bag(), m = DATA.wheel.milestones.find((r) => r.spins === num(spins));
  if (!m) return fail("Mốc không tồn tại");
  if (x.ms.includes(m.spins)) return fail("Bạn đã nhận mốc này");
  if (num(x.spins) < m.spins) return fail("Quay đủ " + m.spins + " lượt để nhận");
  x.ms.push(m.spins);
  const got = give(m.rewards, x);
  let skin = 0;
  if (m.skin) skin = grantSkin(x, m.skin) ? 1 : 2; // 2 = giữ chỗ, cấp khi hệ thống Skin bật
  return { got, skin };
}
// Skin chỉ cấp được khi skin.enabled + dòng skin bật (skin_store.giveSkin). Chưa được ⇒ ghi nợ, cấp ở lần
// mở Lễ Hội kế tiếp sau khi bật (flushSkin trong XmasInfo) — người chơi không bao giờ mất mốc 150.
// Nợ là BỘ ĐẾM: nhiều mốc cùng cho skin khi Skin còn tắt (quay 150 + nạp $2.000 + $8.000) ⇒ bật lên trả đủ
// từng lần (lần đầu mở skin, các lần sau +1 sao — skin_store.giveSkin). Bản cũ là cờ 0/1 ⇒ nuốt mất lần thứ 2.
function grantSkin(x, sk) {
  const K = require("./skin_store");
  if (K.giveSkin(sk[0], sk[1])) return true;
  x.skinPending = num(x.skinPending) + 1;
  return false;
}
function flushSkin() {
  const st = S.getState();
  if (!(st.misc && st.misc.xmas && num(st.misc.xmas.skinPending) > 0)) return;
  const x = bag(st), m = DATA.wheel.milestones.find((r) => r.skin), K = require("./skin_store");
  while (m && num(x.skinPending) > 0 && K.giveSkin(m.skin[0], m.skin[1])) x.skinPending = num(x.skinPending) - 1;
}

// Vòng quay Giáng sinh cho zz_events (LuckyInfo/Lucky): chỉ tab 3 (vật phẩm = Chocolate).
function wheelRing() {
  const w = DATA.wheel;
  return { tab: 3, name: w.name, cost: { kind: "item", item_id: DATA.choco_id, item_name: "Chocolate", amount: w.cost },
    cells: w.cells.map((c) => ({ item_type: c[0], item_id: c[1], amount: c[2], weight: c[3] })) };
}
// ---------------- Kích nạp (PLAN.md v3) ----------------
// Gói bán bằng VÍ qua CreateOrder (wallet.js gọi packPrice/packDrops/packDeny/notePack). Đơn ghi sổ nạp như
// mọi gói ⇒ tự tính VIP exp, BXH Nạp, sự kiện nạp, và Tích Nạp Lễ Hội bên dưới.
const packOf = (id) => (DATA.packs || []).find((p) => p.goods_id === num(id)) || null;
const packDropsOf = (pk) => (pk.drops || []).map((r) => ({ type: num(r[0]), item_id: num(r[1]), amount: num(r[2]) }));
function packLeft(x, pk, dayN) {
  const used = pk.per === "day" ? lim(dayN || x.packDay.n, pk.goods_id) : lim(x.packs, pk.goods_id);
  return Math.max(0, num(pk.limit) - used);
}
// Lý do KHÔNG bán (chuỗi) hoặc "" — kiểm TRƯỚC khi trừ ví.
function packDenyMsg(x, pk, dayN) {
  if (phase() !== "open") return "Gói Lễ Hội chỉ bán trong thời gian Lễ Hội Tuyết Trắng";
  const d = gameDay();
  if (pk.from && d < pk.from) return pk.name + " mở bán từ " + dayStr(pk.from).split("-").reverse().slice(0, 2).join("/");
  if (pk.to && d > pk.to) return pk.name + " đã hết thời gian bán";
  if (packLeft(x, pk, dayN) <= 0) return pk.per === "day" ? "Hôm nay đã mua " + pk.name + ", mai mua lại được" : "Đã mua hết lượt " + pk.name;
  return "";
}
function packPrice(id) {
  const pk = packOf(id);
  return pk ? { usd: Math.round(num(pk.price_cents)) / 100, name: pk.name } : null;
}
// Quà của gói; lần mua gói Lễ Hội ĐẦU TIÊN trong mùa ⇒ ×2 Chocolate (hiện rõ trên thẻ gói: first_double).
function packDrops(st, id) {
  const pk = packOf(id); if (!pk) return null;
  const x = bag(st, true), rows = packDropsOf(pk);
  // ×2 nhưng phần TẶNG THÊM tối đa first_double_cap (sim: Rương ×2 = +120 ⇒ skin ngay ngày 1).
  const cap = num(DATA.first_double_cap) || Infinity;
  if (!num(x.packFirst)) return rows.map((r) => (r.type === 1 && r.item_id === DATA.choco_id ? Object.assign({}, r, { amount: r.amount + Math.min(r.amount, cap) }) : r));
  return rows;
}
function packDeny(st, id) {
  const pk = packOf(id); if (!pk) return "";
  if (lvDeny(st)) return lvDeny(st);   // kiểm TRƯỚC khi trừ ví (wallet.js gọi packDeny trước khi trừ)
  const x = touch(bag(st));
  return packDenyMsg(x, pk);
}
function notePack(st, id) {
  const pk = packOf(id); if (!pk) return;
  const x = touch(bag(st));
  if (pk.per === "day") x.packDay.n[pk.goods_id] = lim(x.packDay.n, pk.goods_id) + 1;
  else x.packs[pk.goods_id] = lim(x.packs, pk.goods_id) + 1;
  x.packFirst = 1;
  const socks = packDropsOf(pk).filter((r) => r.type === 1 && r.item_id === DATA.socks_id).reduce((a, r) => a + r.amount, 0);
  if (socks) addEarned(x, socks);
}
// $ đã nạp trong mùa (sổ nạp recharge_gifts — CÙNG nguồn với sự kiện nạp/BXH Nạp).
function seasonUsd(st) {
  const from = num(T.get("xmas.from")), to = num(T.get("xmas.to"));
  if (!from || !to) return 0;
  return num(require("./recharge_gifts").rechargeUsdOf(st, dayStartSec(from), dayStartSec(to) + 86400 - 1));
}
function claimRecharge(usd) {
  const e = needOpen(true); if (e) return e;
  const st = S.getState(), x = touch(bag(st)), t = (DATA.recharge_tiers || []).find((r) => r.usd === num(usd));
  if (!t) return fail("Mốc nạp không tồn tại");
  if (x.rch.includes(t.usd)) return fail("Bạn đã nhận mốc này");
  if (seasonUsd(st) < t.usd) return fail("Nạp đủ " + t.usd + "$ trong Lễ Hội để nhận");
  x.rch.push(t.usd);
  const got = give(t.rewards, x);
  let skin = 0;
  if (t.skin) skin = grantSkin(x, t.skin) ? 1 : 2;
  return { got, skin };
}
// Bảo hiểm: lượt thứ every, 2·every… chắc chắn ra một ô `big` (ngẫu nhiên trong nhóm big).
function pityLeft(x) {
  const ev = num((DATA.wheel.pity || {}).every);
  return ev > 0 ? ev - (num(x.spins) % ev) : 0;
}
// i = thứ tự lượt trong lần bấm (0..9). Trả index ô bị ép hoặc -1.
function pityCell(i) {
  const pt = DATA.wheel.pity || {}, ev = num(pt.every), big = pt.big || [];
  if (!(ev > 0) || !big.length) return -1;
  const x = bag();
  return (num(x.spins) + i + 1) % ev === 0 ? big[Math.floor(Math.random() * big.length)] : -1;
}

// Gọi từ side_effects khi Login (đếm 1 lần/ngày): ghi ngày đăng nhập + cấp skin đang nợ.
function noteLogin(st) {
  if (phase(Date.now()) === "open" && !lvLock(st)) touch(bag(st));
  flushSkin();
}
const isWheel = (id) => num(id) === DATA.wheel.id;
const wheelLive = () => phase() === "open";   // cấp: zz_events Lucky kiểm lvDeny riêng (thông báo rõ)

module.exports = { bossIceCells, DATA, phase, gameDay, weekKey, bag, info, claimDay, claimTask, shopBuy, buyChoco, noteSpins, claimRaceMs, raceWeeks, raceWeek, raceMin, raceN, chocoCost, chocoInfo, goldCost,
  claimMilestone, flushSkin, noteLogin, wheelRing, minLv, lvLock, lvDeny, tasksFor, taskLv,
  packOf, packPrice, packDrops, packDeny, notePack, seasonUsd, claimRecharge, pityCell, isWheel, wheelLive };
