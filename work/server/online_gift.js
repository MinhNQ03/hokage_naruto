// J406 Thiền Chakra — quà thời gian online. handlers/zzz_online.js chỉ gọi vào đây. Nội dung: data/online_chakra.json.
// Đếm thời gian ở SERVER: client gửi OnlineTick ~60 s/lần CHỈ khi game đang hiện; mỗi tick cộng
// min(khoảng cách tới tick trước, tick_credit_max) nếu khoảng cách ≤ tick_max_gap — tab ẩn/app nền/mất mạng
// (không có tick) thì khoảng trống bị bỏ, không cộng bù; tick dồn dập không làm nhanh hơn thời gian thật
// (2 thiết bị cùng tài khoản vẫn chỉ được thời gian thật). Ngày đổi lúc reset_hour (05:00) như nhiệm vụ ngày.
// Trạng thái: misc.onl { d, sec, last, got[], bian{slot,cards}, wk{key, days[], got[]} }.
const S = require("./state");
const T = require("./tunables");
const DATA = require("./data/online_chakra.json");

const num = (v) => Number(v) || 0;
const resetHour = () => Number(require("./activity_store").RESET_HOUR) || 0;
const MAX_SEC = Math.max(...DATA.seals.map((s) => s.min)) * 60;

function gameDate(ms) { return new Date((ms === undefined ? Date.now() : ms) - resetHour() * 3600 * 1000); }
const keyOf = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const dayKey = (ms) => keyOf(gameDate(ms));
// Khoá tuần = ngày game của thứ Hai đầu tuần.
function weekKey(ms) {
  const d = gameDate(ms);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return keyOf(d);
}
const keyToDate = (k) => new Date(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100, 12);
function setIndex(ms) {
  const weeks = Math.floor((keyToDate(weekKey(ms)) - keyToDate(DATA.epoch_monday)) / (7 * 86400000));
  const n = DATA.sets.length;
  return ((weeks % n) + n) % n;
}
// Epoch giây của lần reset tới (05:00 ngày game kế tiếp).
function nextResetSec(ms) {
  const k = dayKey(ms), d = keyToDate(k);
  d.setDate(d.getDate() + 1);
  d.setHours(resetHour(), 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
}

const enabled = () => num(T.get("online.enabled")) === 1;
const minLv = () => Math.max(0, Math.floor(num(T.get("online.min_lv"))));
const lvOf = (st) => num(((st || {}).attr || {}).team_lv);
const lvLock = (st) => { const m = minLv(); return m > 0 && lvOf(st) < m ? m : 0; };

const fresh = (now) => ({ d: dayKey(now), sec: 0, last: 0, got: [], bian: { slot: -1, cards: null }, wk: { key: weekKey(now), days: [], got: [] } });
// Trả bản ĐÃ đổi ngày/tuần. readOnly: không gắn vào state (OnlineInfo là lệnh đọc — delta_audit cấm đổi state).
function bag(st, now, readOnly) {
  st.misc = st.misc || {};
  let x = st.misc.onl;
  if (!x || typeof x !== "object") { x = fresh(now); if (!readOnly) st.misc.onl = x; return x; }
  const d = dayKey(now), wk = weekKey(now);
  if (x.d === d && x.wk && x.wk.key === wk) return x;
  const y = readOnly ? JSON.parse(JSON.stringify(x)) : x;
  if (y.d !== d) { y.d = d; y.sec = 0; y.got = []; y.bian = { slot: -1, cards: null }; }
  if (!y.wk || y.wk.key !== wk) y.wk = { key: wk, days: [], got: [] };
  return y;
}

const toR = (r) => ({ type: num(r[0]), item_id: num(r[1]), amount: num(r[2]) });
const sealRewards = (idx, now) => {
  const s = DATA.sets[setIndex(now)];
  return idx >= 1 && idx <= s.rewards.length ? s.rewards[idx - 1].map(toR) : [];
};

function info(st, now, x) {
  st = st || S.getState();
  now = now === undefined ? Date.now() : now;
  const lock = lvLock(st);
  if (!enabled() || lock) return { on: enabled() ? 1 : 0, lock_lv: lock };
  x = x || bag(st, now, true);
  const set = DATA.sets[setIndex(now)];
  const sec = Math.min(MAX_SEC, Math.floor(num(x.sec)));
  return {
    on: 1, lock_lv: 0, theme: set.theme, week_name: set.week_name,
    day_sec: sec, max_sec: MAX_SEC, tick: 60, next_reset: nextResetSec(now),
    seals: DATA.seals.map((s) => ({ idx: s.idx, name: s.name, min: s.min, bian: s.bian ? 1 : 0,
      rewards: s.bian ? [] : sealRewards(s.idx, now),
      got: x.got.includes(s.idx) ? 1 : 0, ready: !x.got.includes(s.idx) && sec >= s.min * 60 ? 1 : 0 })),
    pool: DATA.pool.map((p) => toR(p.r)),
    bian: { slot: x.bian && x.bian.cards ? num(x.bian.slot) : -1, cards: (x.bian && x.bian.cards) || null },
    week: { days: x.wk.days.length, tracks: DATA.week_tracks.map((t, i) => ({ need: t.need, rewards: t.rewards.map(toR),
      got: x.wk.got.includes(i) ? 1 : 0, ready: !x.wk.got.includes(i) && x.wk.days.length >= t.need ? 1 : 0 })) },
  };
}

const fail = (msg) => ({ err: msg });
function guard(st) {
  if (!st) return "Chưa đăng nhập";
  if (!enabled()) return "Thiền Chakra đang tạm đóng";
  const m = lvLock(st);
  return m ? "Đạt cấp " + m + " để mở Thiền Chakra" : "";
}

function tick(st, now) {
  st = st || S.getState();
  now = now === undefined ? Date.now() : now;
  const g = guard(st);
  if (g) return fail(g);
  const x = bag(st, now, false);
  const gap = now - num(x.last);
  if (x.last && gap > 0 && gap <= DATA.tick_max_gap * 1000) {
    const before = num(x.sec);
    x.sec = Math.min(MAX_SEC, before + Math.min(gap, DATA.tick_credit_max * 1000) / 1000);
    if (before < MAX_SEC && x.sec >= MAX_SEC && !x.wk.days.includes(x.d)) x.wk.days.push(x.d);
  }
  if (gap > 0 || !x.last) x.last = now;   // đồng hồ lùi (gap<0): giữ mốc cũ, không cộng
  return { x };
}

function pickW(list) {
  const tot = list.reduce((a, p) => a + Math.max(0, num(p.w)), 0);
  let r = Math.random() * tot;
  for (let i = 0; i < list.length; i++) { r -= Math.max(0, num(list[i].w)); if (r < 0) return i; }
  return list.length - 1;
}

function claim(st, idx, slot, now) {
  st = st || S.getState();
  now = now === undefined ? Date.now() : now;
  const g = guard(st);
  if (g) return fail(g);
  idx = Math.floor(num(idx));
  const seal = DATA.seals.find((s) => s.idx === idx);
  if (!seal) return fail("Ấn không tồn tại");
  const x = bag(st, now, false);
  if (x.got.includes(idx)) return fail("Đã nhận Ấn " + seal.name + " hôm nay");
  if (num(x.sec) < seal.min * 60) return fail("Chưa đủ " + seal.min + " phút tu luyện");
  let rewards;
  if (seal.bian) {
    // thiếu tham số ≠ cuộn 0 (Number(undefined)||0 từng cho nhận không cần chọn)
    slot = slot === undefined || slot === null || slot === "" ? -1 : Math.floor(Number(slot));
    if (!(slot >= 0 && slot <= 2)) return fail("Hãy chọn 1 trong 3 cuộn bí thuật");
    const pi = pickW(DATA.pool);
    const rest = DATA.pool.map((p, i) => i).filter((i) => i !== pi);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    const cards = [], others = rest.slice(0, 2);
    for (let s = 0; s < 3; s++) cards.push(toR(DATA.pool[s === slot ? pi : others.shift()].r));
    x.bian = { slot, cards };
    rewards = [cards[slot]];
  } else {
    rewards = sealRewards(idx, now);
  }
  x.got.push(idx);
  S.grantActive(rewards);
  return { x, got: rewards };
}

function claimWeek(st, i, now) {
  st = st || S.getState();
  now = now === undefined ? Date.now() : now;
  const g = guard(st);
  if (g) return fail(g);
  i = Math.floor(num(i));
  const t = DATA.week_tracks[i];
  if (!t) return fail("Mốc tuần không tồn tại");
  const x = bag(st, now, false);
  if (x.wk.got.includes(i)) return fail("Đã nhận mốc " + t.need + " ngày");
  if (x.wk.days.length < t.need) return fail("Cần tu luyện đủ 90 phút trong " + t.need + " ngày của tuần");
  const rewards = t.rewards.map(toR);
  x.wk.got.push(i);
  S.grantActive(rewards);
  return { x, got: rewards };
}

module.exports = { info, tick, claim, claimWeek, dayKey, weekKey, setIndex, nextResetSec, MAX_SEC, DATA };
