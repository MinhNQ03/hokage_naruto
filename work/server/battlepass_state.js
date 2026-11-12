// Battle pass state of one character, in one place: the screen handler (handlers/z_seed_battlepass.js)
// and the admin bridge (admin/api/battlepass.js, admin_notify.js) must agree on the shape, otherwise a
// GM grant writes a different object than BattlePassInfo reads.
//
// T150 (người dùng chốt 12/11): mùa 30 ngày tính từ lần mở đầu tiên, hết mùa thì XOÁ toàn bộ tiến độ
// (XP, claim, premium, nhiệm vụ ngày, lượt EXP) và mở mùa mới; +500 EXP tốn 300 kim cương và tối đa 3
// lượt/ngày; mở Cao cấp phải có Thẻ tháng vàng còn hạn.
const S = require("./state");
const SIDE = require("./side_effects");

const XP_PER_LEVEL = 290;
const MAX_LEVEL = 30;
const XP_MAX = XP_PER_LEVEL * MAX_LEVEL;      // 8.700 — client in "Full cấp 30 cần 8.700 EXP"
const SEASON_SECONDS = 30 * 86400;            // mùa 30 ngày
const XP_DAILY = 3;                           // 3 lượt mua EXP / ngày
const XP_COST = 300;                          // mỗi lượt -300 kim cương
const XP_GAIN = 500;                          // mỗi lượt +500 EXP

const NOW = () => Math.floor(Date.now() / 1000);

function defaults() {
  return {
    xp: 0, premium: 0, claims: [], season_end: 0,
    xp_day: "", xp_uses: XP_DAILY,          // lượt mua EXP của NGÀY xp_day
    mission_day: "", mission_done: [],      // nhiệm vụ ngày đã cộng XP
  };
}

// Ngày theo mốc reset 05:00 — dùng CHUNG với bộ đếm nhiệm vụ ngày (side_effects.dayKey).
const dayKeyOf = (nowSec) => SIDE.dayKey(nowSec);

// Thẻ tháng vàng (goods 3103 → goods_drop type 12). J151 ghi hạn vào st.misc.cards["12"].
const goldCardEnd = (st) => Number((((st || {}).misc || {}).cards || {})["12"]) || 0;

// Lượt mua EXP còn lại trong ngày `day`.
function xpLeft(bp, day) {
  if (!bp) return XP_DAILY;
  if (bp.xp_day !== day) return XP_DAILY;
  return Math.max(0, Number(bp.xp_uses) || 0);
}

// Hết mùa ⇒ xoá tiến độ + mở mùa mới 30 ngày. Trả true khi vừa reset.
function normalize(bp, nowSec, goldEnd) {
  const now = Number(nowSec) || NOW();
  const d = defaults();
  for (const k of Object.keys(d)) if (bp[k] === undefined) bp[k] = d[k];
  if (!Array.isArray(bp.claims)) bp.claims = [];
  if (!Array.isArray(bp.mission_done)) bp.mission_done = [];
  const end = Number(bp.season_end) || 0;
  if (!end) {   // mở mùa đầu tiên / hồ sơ cũ: thu hồi Cao cấp miễn phí của bản cũ nếu không có Thẻ tháng vàng
    if (Number(bp.premium) && !(Number(goldEnd) > now)) bp.premium = 0;
    bp.season_end = now + SEASON_SECONDS;
    return false;
  }
  if (now < end) return false;
  bp.xp = 0;
  bp.premium = 0;
  bp.claims = [];
  bp.xp_day = "";
  bp.xp_uses = XP_DAILY;
  bp.mission_day = "";
  bp.mission_done = [];
  bp.season_end = now + SEASON_SECONDS;
  return true;
}

// State of an explicit character state bundle (admin bridge: the OTHER character's state).
function stateOf(st) {
  if (!st) return defaults();
  if (!st.misc) st.misc = {};
  if (!st.misc.battlepass) st.misc.battlepass = defaults();
  const bp = st.misc.battlepass;
  const d = defaults();
  for (const k of Object.keys(d)) if (bp[k] === undefined) bp[k] = d[k];
  if (!Array.isArray(bp.claims)) bp.claims = [];
  if (!Array.isArray(bp.mission_done)) bp.mission_done = [];
  return bp;
}

// State of the character whose command is running.
function state() { return stateOf(S.getState()); }

function levelOf(bp) { return Math.min(MAX_LEVEL, Math.floor((Number((bp || {}).xp) || 0) / XP_PER_LEVEL) + 1); }

module.exports = {
  XP_PER_LEVEL, MAX_LEVEL, XP_MAX, SEASON_SECONDS, XP_DAILY, XP_COST, XP_GAIN, NOW,
  defaults, state, stateOf, levelOf, goldCardEnd, normalize, dayKeyOf, xpLeft,
};
