// J448 (người dùng 29/11) — phía SERVER của bot chơi cùng (dịch vụ ninja-bots: work/server/bots/runner.js).
//  · Login đọc accounts.is_bot ⇒ mark(state): cờ chỉ nằm trong RAM (WeakSet), không ghi vào state/DB.
//  · BotWalletTopUp: chỉ phiên bot được nạp ví (dòng sổ ví kind "bot_topup"), trần $/ngày = tunable
//    bots.daily_usd_cap. Sau đó bot mua gói bằng CreateOrder như người thật (VIP, quà nạp, BXH nạp).
//  · OUTSIDER_SQL: "server có người lạ" = nhân vật của tài khoản không phải bot, không phải chủ ⇒
//    leaderboard.js loại bot khỏi BXH nạp + quà hạng; runner thôi chat.
const W = require("./wallet");
const TUN = require("./tunables");

const marked = new WeakSet();
function mark(st) { if (st) marked.add(st); }
function isBot(st) { return !!st && marked.has(st); }

const VN_OFFSET = 7 * 3600;
const dayOf = (sec) => Math.floor((sec + VN_OFFSET) / 86400);

// $ đã nạp ví bằng BotWalletTopUp trong NGÀY (giờ VN) của `now`.
function toppedToday(st, now) {
  const w = W.walletOf(st, false);
  const d = dayOf(now);
  return ((w && w.log) || []).filter((r) => r && r.kind === "bot_topup" && dayOf(Number(r.t) || 0) === d)
    .reduce((a, r) => a + (Number(r.usd) || 0), 0);
}

function topUp(st, usd, nowSec) {
  if (!isBot(st)) return { error: "not_bot" };
  const now = Math.floor(Number(nowSec) || Date.now() / 1000);
  const want = Math.round((Number(usd) || 0) * 100) / 100;
  if (!(want > 0)) return { error: "bad_amount" };
  const cap = Number(TUN.get("bots.daily_usd_cap")) || 0;
  const used = toppedToday(st, now);
  if (used + want > cap + 1e-9) return { error: "cap", used, cap };
  const cents = W.centsOf(st) + Math.round(want * 100);
  const balance = W.setCents(st, cents, { t: now, usd: want, kind: "bot_topup" });
  return { balance, used: used + want, cap };
}

// Người dùng 29/11: việc CHỈ bot thấy (ải, càn quét, tháp, tranh bá…) KHÔNG mô phỏng — cộng thẳng cho giống.
// growFrom: chép đội hình của một nhân vật THẬT làm mẫu (runner chọn: cùng số ngày chơi + cùng kiểu nạp, S1/S2)
// — ninja (cấp, phẩm, sao, kỹ năng, trang bị, nhẫn cụ nằm trong data hero), bí kíp, cấp đội. CHỈ TĂNG: mẫu yếu
// hơn bot (lực chiến top 5) ⇒ không làm gì. Không chép ví, túi, thư, bang, sổ nạp… của người mẫu.
function growFrom(st, tpl) {
  if (!isBot(st)) return { error: "not_bot" };
  if (!tpl || !tpl.heroes) return { error: "no_template" };
  const LB = require("./leaderboard");
  const power = (s) => Math.floor(LB.top5Power(s.heroes, s.misc && s.misc.secrets, s));
  const before = power(st), cand = power(tpl);
  if (cand <= before) return { grown: 0, power: before, template_power: cand };
  const S = require("./state");
  // Ghi đè TẠI CHỖ (giữ nguyên object heroes — nơi khác đang giữ tham chiếu).
  for (const k of Object.keys(st.heroes)) delete st.heroes[k];
  for (const [k, h] of Object.entries(JSON.parse(JSON.stringify(tpl.heroes)))) st.heroes[k] = S.refreshStats(h);
  st.misc.secrets = JSON.parse(JSON.stringify((tpl.misc && tpl.misc.secrets) || []));
  if ((Number(tpl.attr.team_lv) || 0) > (Number(st.attr.team_lv) || 0)) {
    st.attr.team_lv = Number(tpl.attr.team_lv);
    st.attr.team_exp = Number(tpl.attr.team_exp) || 0;
  }
  return { grown: 1, power_before: before, power: power(st), team_lv: st.attr.team_lv, heroes: Object.keys(st.heroes).length };
}

// Một câu SQL dùng chung: $1 = server_id. true khi server có "người lạ".
const OUTSIDER_SQL = `EXISTS (SELECT 1 FROM characters oc JOIN accounts oa ON oa.id = oc.account_id
   WHERE oc.server_id = $1 AND NOT oa.is_bot AND NOT oa.bot_owner AND oa.deleted_at IS NULL)`;

module.exports = { mark, isBot, topUp, toppedToday, growFrom, OUTSIDER_SQL };
