// J448 (người dùng 29/11) — phía SERVER của bot chơi cùng (dịch vụ ninja-bots: work/server/bots/runner.js).
//  · Login đọc accounts.is_bot ⇒ mark(state): cờ chỉ nằm trong RAM (WeakSet), không ghi vào state/DB.
//  · BotWalletTopUp: chỉ phiên bot được nạp ví (dòng sổ ví kind "bot_topup"), trần $/ngày = tunable
//    bots.daily_usd_cap. Sau đó bot mua gói bằng CreateOrder như người thật (VIP, quà nạp, BXH nạp).
//  · Bot hiện + nhận quà trên BXH nạp/lực chiến như người chơi (J448j 30/11: bỏ luật "người lạ" — mọi tài khoản S3 do chủ tạo).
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
const PROGRESS_KEYS = ["noEnd", "lastNoEnd", "tower", "fightProgress", "chapterCount", "specialFight", "ninja", "ninjaHard", "achievements", "treasures"];
// Gộp chỉ tăng: số ⇒ max; mảng số/chuỗi ⇒ hợp; mảng object ⇒ giữ mảng dài hơn; object ⇒ đệ quy theo khoá; khác ⇒ giữ của bot nếu có.
function mergeMax(cur, tpl) {
  if (cur === undefined || cur === null) return JSON.parse(JSON.stringify(tpl));
  if (typeof tpl === "number" && typeof cur === "number") return Math.max(cur, tpl);
  if (Array.isArray(tpl) && Array.isArray(cur)) {
    if (tpl.every((x) => typeof x !== "object") && cur.every((x) => typeof x !== "object")) return [...new Set([...cur, ...tpl])];
    return tpl.length > cur.length ? JSON.parse(JSON.stringify(tpl)) : cur;
  }
  if (tpl && typeof tpl === "object" && cur && typeof cur === "object" && !Array.isArray(tpl) && !Array.isArray(cur)) {
    const out = cur;
    for (const [k, v] of Object.entries(tpl)) out[k] = mergeMax(cur[k], v);
    return out;
  }
  return cur;
}

function syncExtras(st, tpl) {
  let n = 0;
  const tm = tpl.misc || {}, sm = st.misc || (st.misc = {});
  const clone = (v) => JSON.parse(JSON.stringify(v));
  // vĩ thú: theo hero_id; giữ bản của mẫu nếu bot chưa có hoặc cấp mẫu cao hơn
  for (const [hid, b] of Object.entries(tm.beasts || {})) {
    const cur = (sm.beasts || {})[hid];
    if (!cur || JSON.stringify(b).length > JSON.stringify(cur).length || (Number(b.lv || b.level) || 0) > (Number(cur.lv || cur.level) || 0)) {
      (sm.beasts = sm.beasts || {})[hid] = clone(b); n++;
    }
  }
  // skin: hợp owned, sao lấy max
  for (const [hid, r] of Object.entries(tm.skins || {})) {
    const cur = (sm.skins = sm.skins || {})[hid] || (sm.skins[hid] = {});
    const owned = new Set((cur.owned || []).map(Number));
    for (const x of (r.owned || []).map(Number)) if (!owned.has(x)) { owned.add(x); n++; }
    cur.owned = [...owned];
    cur.stars = cur.stars || {};
    for (const [sid, v] of Object.entries(r.stars || {})) if ((Number(v) || 0) > (Number(cur.stars[sid]) || 0)) { cur.stars[sid] = Number(v); n++; }
    if (cur.wear === undefined && r.wear !== undefined) cur.wear = r.wear;
  }
  for (const key of ["framesOwned", "headsOwned"]) {
    const set = new Set((sm[key] || []).map(Number));
    for (const x of (tm[key] || []).map(Number)) if (!set.has(x)) { set.add(x); n++; }
    if (set.size) sm[key] = [...set];
  }
  // J448q (người dùng 1/12: "bao quát mọi thứ như user thật"): TIẾN ĐỘ người theo ngày D — Tháp vô hạn/mở rộng
  // (misc.noEnd → BXH tháp tower_rank.js), sao cốt truyện (misc.fightProgress → chapter_stars.js), ải tinh anh/ninja,
  // thành tích, kho báu. Gộp CHỈ TĂNG (số lấy max, mảng hợp, object đệ quy). KHÔNG chép mục gắn thế giới chung/tiền/
  // quà (khoáng mạch, Huyết Nguyệt, bang, ví, nạp, quà BXH, sự kiện) — những mục đó bot tự làm hoặc không làm.
  for (const key of PROGRESS_KEYS) {
    if (tm[key] === undefined) continue;
    const before = JSON.stringify(sm[key] === undefined ? null : sm[key]);
    sm[key] = mergeMax(sm[key], tm[key]);
    if (JSON.stringify(sm[key]) !== before) n++;
  }
  // vật phẩm: số lượng lấy max (tài nguyên/mảnh/đồ duyên như người thật đang có)
  st.items = st.items || {};
  for (const [id, c] of Object.entries(tpl.items || {})) {
    if ((Number(c) || 0) > (Number(st.items[id]) || 0)) { st.items[id] = Number(c); n++; }
  }
  return n;
}

function growFrom(st, tpl) {
  if (!isBot(st)) return { error: "not_bot" };
  if (!tpl || !tpl.heroes) return { error: "no_template" };
  const LB = require("./leaderboard");
  const power = (s) => Math.floor(LB.top5Power(s.heroes, s.misc && s.misc.secrets, s));
  const before = power(st), cand = power(tpl);
  // J448k11: ngoài ninja + bí kíp còn chép phần lực chiến nằm ở NHÂN VẬT (state.withFriendship): vĩ thú (misc.beasts),
  // skin (misc.skins), vật phẩm tính duyên (items, framesOwned/headsOwned). CHỈ TĂNG: lấy max từng món, không xoá gì.
  const extra = syncExtras(st, tpl);
  if (cand <= before) {
    if (!extra) return { grown: 0, power: before, template_power: cand };
    return { grown: 1, power_before: before, power: power(st), team_lv: st.attr.team_lv, heroes: Object.keys(st.heroes).length, extra };
  }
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

module.exports = { mark, isBot, topUp, toppedToday, growFrom, mergeMax, PROGRESS_KEYS };
