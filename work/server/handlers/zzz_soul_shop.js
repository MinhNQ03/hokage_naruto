// J429 — Tiệm Boruto (ShopBoRen, cửa hàng trên núi ở làng). Bản cũ (zz_fix_lists.js) là giả lập: danh sách
// đã mua lưu VĨNH VIỄN (không bao giờ làm mới) và bán cố định 12 ninja đầu bảng config. Luật ghi trong game:
//   · LANSTR.ShopNinja_update24 = "Cập nhật hàng ngày lúc 24:00"   ⇒ làm mới mỗi ngày 00:00 giờ VN;
//   · LANSTR.ShopNinja_growup6  = "Mảnh của ninja nâng cấp lên Lục Đạo có thể được sử dụng để trao đổi"
//     ⇒ chỉ bán mảnh của ninja CỦA MÌNH đã đạt Lục Đạo (Hero.QUALITY_LIUDAO = 11, client Hero.js:1219);
//   · client hiện tối đa 3 ô (ShopBoRen.initItems: len ≤ 3), mỗi ô một rương box_drop 4204/4205/4206 + ×20 mảnh
//     (ShopBoRen.addItems :169), không có giá (quà ngày). Không có ninja Lục Đạo ⇒ heroIds rỗng ⇒ client tự hiện
//     "Không có mảnh để đổi".
// Lưu ở misc.soulShop = {day: "YYYY-MM-DD" (giờ VN), offer: [hero id], bought: [hero id]}. Bản cũ {bought} không có
// `day` ⇒ coi là ngày cũ ⇒ làm mới ngay (gỡ "đã bán hết" vĩnh viễn của người chơi).
const S = require("../state");
const { E } = require("../errors");
const CONFIG = require("../../decoded/res_vn/res/ConfigData.json");

const QUALITY_LIUDAO = 11;
const OFFER_MAX = 3;
const SOUL_AMOUNT = 20;
const BOX_IDS = { 1: 4204, 2: 4205, 3: 4206 };
const VN = 7 * 3600;
const NOW = () => Math.floor(Date.now() / 1000);

const soulItemOf = (heroId) => CONFIG.item.find((r) => r.item_type === 2 && Number(r.merge_id) === Number(heroId)) || null;
const dayOf = (sec) => new Date((sec + VN) * 1000).toISOString().slice(0, 10);
// Mốc 00:00 giờ VN kế tiếp (client hiện "cập nhật lúc 24:00").
const nextResetOf = (sec) => { const d = Math.floor((sec + VN) / 86400) + 1; return d * 86400 - VN; };

function eligible() {
  const out = [];
  for (const id of Object.keys(S.heroes || {})) {
    const h = S.heroes[id];
    if ((Number(h && h.quality) || 0) >= QUALITY_LIUDAO && soulItemOf(id)) out.push(Number(id));
  }
  return out;
}
function pick(list, n) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a.slice(0, n);
}
// Trạng thái của NGÀY hiện tại (làm mới khi sang ngày; offer rỗng mà nay đã có ninja Lục Đạo ⇒ chọn lại).
function today() {
  const m = S.miscGet("soulShop", () => ({}));
  const day = dayOf(NOW());
  if (m.day !== day || !Array.isArray(m.offer)) {
    const old = m.day || "(chưa có/bản cũ)";
    m.day = day; m.offer = pick(eligible(), OFFER_MAX); m.bought = [];
    console.log("[soulshop] làm mới pid=" + S.currentPlayerId() + " ngày " + old + " → " + day + " offer=" + m.offer.join(","));
  } else if (!m.offer.length) {
    const el = eligible();
    if (el.length) { m.offer = pick(el, OFFER_MAX); console.log("[soulshop] có ninja Lục Đạo mới pid=" + S.currentPlayerId() + " offer=" + m.offer.join(",")); }
  }
  if (!Array.isArray(m.bought)) m.bought = [];
  return m;
}

module.exports = {
  GetSoulShopInfo: () => {
    const m = today();
    return {
      heroIds: m.offer.filter((id) => !m.bought.includes(id)),
      buyedHeroIds: m.bought.slice(),
      boxIds: BOX_IDS,
      items: [],
      extraItems: [],
      refresh_time: nextResetOf(NOW()),
    };
  },
  // params: [heroId, ô 1..3, playerId] (ShopBoRen.onBuy :215).
  BuySoulShopItem: (params = []) => {
    const m = today();
    const heroId = Number(params[0]);
    if (!m.offer.includes(heroId)) { console.log("[soulshop] từ chối pid=" + S.currentPlayerId() + " hero=" + heroId + " không có trong offer " + m.offer.join(",")); return E.itemMissing(); }
    if (m.bought.includes(heroId)) return E.claimed("mảnh ninja này");
    const soul = soulItemOf(heroId);
    if (!soul) return E.itemMissing();
    const extra = [];
    const drop = CONFIG.box_drop.find((r) => r.id === Number(BOX_IDS[Number(params[1]) || 1]));
    if (drop) { S.grant(drop); extra.push(drop); }
    S.addItem(soul.id, SOUL_AMOUNT);
    m.bought.push(heroId);
    console.log("[soulshop] mua pid=" + S.currentPlayerId() + " hero=" + heroId + " ô=" + (Number(params[1]) || 1) + " ngày " + m.day);
    return { extraItems: extra };
  },
  _test: { dayOf, nextResetOf, QUALITY_LIUDAO },
};
