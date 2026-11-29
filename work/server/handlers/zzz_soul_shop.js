// J429 — Tiệm Boruto (ShopBoRen, cửa hàng trên núi ở làng). Luật trong game:
//   · LANSTR.ShopNinja_update24 = "Cập nhật hàng ngày lúc 24:00"   ⇒ 3 lượt đổi/ngày, làm mới 00:00 giờ VN;
//   · LANSTR.ShopNinja_growup6  = "Mảnh của ninja Lục Đạo có thể được sử dụng để trao đổi"
//     ⇒ ĐỔI (trả) 20 mảnh của ninja CỦA MÌNH đã Lục Đạo (Hero.QUALITY_LIUDAO = 11) lấy rương;
//   · ConfigData box 50101 tên gốc "魂魄兑换宝箱" (Rương ĐỔI HỒN), ô "×20" + icon hồn = GIÁ, rương 4204/4205/4206
//     = phần thưởng cố định, nút Xem ghi "Phần thưởng ngẫu nhiên khác" = extraItems bốc thêm từ box 50101.
// J441 (29/11) — người chơi báo 3 lỗi của bản J429 (bản đó TẶNG +20 mảnh, sai luật gốc):
//   1) danh sách cố định cả ngày, vào lại không đổi ⇒ nay MỖI LẦN MỞ TIỆM bốc lại các ô chưa đổi từ TẤT CẢ
//      ninja Lục Đạo đang có ≥ 20 mảnh ⇒ ai cũng có cơ hội gặp con mình muốn đổi;
//   2) hiện cả ninja không đủ 20 mảnh ⇒ nay chỉ bốc ninja có ≥ 20 mảnh, đổi thì TRỪ 20 mảnh (thiếu ⇒ từ chối);
//   3) popup hiện 6 kẹo (client ghép rương ô + extraItems, ShopBoRen.onBuy :204) nhưng server chỉ cộng 1 rương
//      (3 kẹo) và gửi lại CHÍNH rương đó làm extraItems ⇒ nay extraItems = 1 dòng bốc thêm từ box 50101 và
//      CỘNG THẬT ⇒ hiện bao nhiêu nhận bấy nhiêu.
// Lưu ở misc.soulShop = {day: "YYYY-MM-DD" (giờ VN), offer: [hero id], bought: [hero id]}.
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

const soulHave = (heroId) => { const it = soulItemOf(heroId); return it ? Number((S.items || {})[it.id]) || 0 : 0; };
// Ninja của mình đã Lục Đạo VÀ đang có ≥ 20 mảnh (đủ trả giá đổi).
function eligible() {
  const out = [];
  for (const id of Object.keys(S.heroes || {})) {
    const h = S.heroes[id];
    if ((Number(h && h.quality) || 0) >= QUALITY_LIUDAO && soulHave(id) >= SOUL_AMOUNT) out.push(Number(id));
  }
  return out;
}
const EXTRA_ROWS = CONFIG.box_drop.filter((r) => Number(r.box_id) === 50101);
function rollExtra() {
  const tot = EXTRA_ROWS.reduce((a, r) => a + (Number(r.weight) || 0), 0);
  let x = Math.random() * tot;
  for (const r of EXTRA_ROWS) { x -= Number(r.weight) || 0; if (x < 0) return r; }
  return EXTRA_ROWS[0] || null;
}
function pick(list, n) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a.slice(0, n);
}
// Trạng thái của NGÀY hiện tại (sang ngày ⇒ xoá lượt đã đổi).
function today() {
  const m = S.miscGet("soulShop", () => ({}));
  const day = dayOf(NOW());
  if (m.day !== day || !Array.isArray(m.bought)) {
    console.log("[soulshop] sang ngày pid=" + S.currentPlayerId() + " " + (m.day || "(bản cũ)") + " → " + day);
    m.day = day; m.bought = []; m.offer = [];
  }
  if (!Array.isArray(m.offer)) m.offer = [];
  return m;
}
// Mỗi lần mở tiệm: bốc lại các ô CHƯA đổi từ toàn bộ ninja đủ điều kiện (trừ con đã đổi hôm nay).
function reroll(m) {
  const left = Math.max(0, OFFER_MAX - m.bought.length);
  m.offer = pick(eligible().filter((id) => !m.bought.includes(id)), left);
  return m.offer;
}

module.exports = {
  GetSoulShopInfo: () => {
    const m = today();
    reroll(m);
    console.log("[soulshop] mở pid=" + S.currentPlayerId() + " offer=" + m.offer.join(",") + " đã đổi=" + m.bought.join(","));
    return {
      heroIds: m.offer.slice(),
      buyedHeroIds: m.bought.slice(),
      boxIds: BOX_IDS,
      items: [],
      extraItems: [],
      refresh_time: nextResetOf(NOW()),
    };
  },
  // params: [heroId, ô 1..3, playerId] (ShopBoRen.onBuy :215). Trả 20 mảnh ⇒ rương ô + 1 phần thưởng bốc thêm.
  BuySoulShopItem: (params = []) => {
    const m = today();
    const heroId = Number(params[0]);
    if (m.bought.includes(heroId)) return E.claimed("mảnh ninja này");
    if (m.bought.length >= OFFER_MAX) return E.claimed("đủ " + OFFER_MAX + " lượt đổi hôm nay");
    if (!m.offer.includes(heroId)) { console.log("[soulshop] từ chối pid=" + S.currentPlayerId() + " hero=" + heroId + " không có trong offer " + m.offer.join(",")); return E.itemMissing(); }
    const soul = soulItemOf(heroId);
    if (!soul) return E.itemMissing();
    const h = (S.heroes || {})[heroId];
    if ((Number(h && h.quality) || 0) < QUALITY_LIUDAO) return E.itemMissing();
    if (soulHave(heroId) < SOUL_AMOUNT) return E.noSoul(SOUL_AMOUNT);
    S.addItem(soul.id, -SOUL_AMOUNT);
    const drop = CONFIG.box_drop.find((r) => r.id === Number(BOX_IDS[Number(params[1]) || 1]) ) || CONFIG.box_drop.find((r) => r.id === BOX_IDS[1]);
    if (drop) S.grant(drop);
    const extra = [];
    const x = rollExtra();
    if (x) { S.grant(x); extra.push(x); }
    m.bought.push(heroId);
    m.offer = m.offer.filter((id) => id !== heroId);
    console.log("[soulshop] đổi pid=" + S.currentPlayerId() + " hero=" + heroId + " -" + SOUL_AMOUNT + " mảnh ô=" + (Number(params[1]) || 1) + " rương=" + (drop && drop.id) + " thêm=" + (x && x.id) + " ngày " + m.day);
    return { extraItems: extra };
  },
  _test: { dayOf, nextResetOf, QUALITY_LIUDAO, SOUL_AMOUNT },
};
