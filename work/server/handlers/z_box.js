// Bí Kíp shop boxes (TreasureBoxView): BuyBox [boxType, count]. boxType 1 = Thiên Đường (gold),
// 2 = Động Lực (diamonds), per the client BoxType. Pools, prices and first-draw boxes come from the
// real config (box, box_drop, global_var *_BOX_ID*), and every reward lands in the bag/heroes.
const S = require("../state");
const { E } = require("../errors");

const box = {};
for (const b of S.CONFIG.box) box[b.id] = b;
const gv = (k) => Number(S.GV[k]);
const [FIRST_TEN_9, FIRST_TEN_1] = String(S.GV.FIRST_TEN_GOLD_BOX_IDS).split(",").map(Number);

const KINDS = {
  1: { normal: gv("NORMAL_BRONZE_ID"), high: gv("ADNV_BRONZE_ID"), free: gv("FIRST_BRONZE_BOX_ID"), firstPaid: gv("FIRST_NONE_FREE_BRONZE_BOX_ID"), discount: Number(S.GV.BRONZE_TEN_DISCOUNT) },
  2: { normal: gv("NORMAL_GOLD_ID"), high: gv("ADNV_GOLD_ID"), free: gv("FIRST_GOLD_BOX_ID"), firstPaid: gv("FIRST_NONE_FREE_GOLD_BOX_ID"), firstTen: [FIRST_TEN_9, FIRST_TEN_1], discount: Number(S.GV.GOLD_TEN_DISCOUNT) },
};
// Chiến Thuật (BoxType.MYSTER_BOX = 3, ConfigBox.js:15): client chỉ có nút "Mua 1 lần", chỉ nhận khi vip_lv >= 11
// (TreasureBoxView.js:559-563), hiện "Hot hôm nay" = 4 món đầu của box_drop[MYSTER_BOX_IDS[thứ hôm nay]] với
// thứ = new Date(serverTime).getDay() (CN = 0, :486-490). Giá = box[đó].open_price (3.000 kim cương, price_type 2).
// Tỉ lệ = đúng box_drop gốc (giống hệt config ShinobiV2/Odyssey): vàng 1,1% · bạc 36% · bí đỏ 45% · kẹo ×5 18%.
const MYSTER_IDS = String(S.GV.MYSTER_BOX_IDS || "").split(",").map(Number).filter(Boolean);
const MYSTER_VIP = 11;
const MYSTER_EXTRA = Number(S.GV.MYSTER_ID) || 50038;
const TUNE = require("../tunables");
function buyMyster() {
  const vip = Number((S.attr || {}).vip_lv) || 0;
  if (vip < MYSTER_VIP) return E.noVip(MYSTER_VIP);
  const id = MYSTER_IDS[new Date().getDay()];
  const b = box[id];
  if (!b) return E.boxMissing();
  const fail = S.charge(b.price_type, Number(b.open_price) || 0);
  if (fail) return fail;
  // 1 món từ rương theo thứ (đúng 4 món "Hot hôm nay") + N món từ rương phụ MYSTER_ID 50038 ("亲热战术-杂物",
  // kẹo nhiều nhất → bí đỏ → chìa bạc → chìa vàng ít nhất). Mặc định N = 9 ⇒ 10 món, đúng khuôn "9 + 1" của mua 10
  // (TreasurePopup hiện được 10 món). N chỉnh bằng tunable box.myster_extra_draws.
  const extra = Math.max(0, Math.min(20, Math.round(Number(TUNE.get("box.myster_extra_draws")))));
  const ids = [id].concat(Array(extra).fill(MYSTER_EXTRA));
  const items = ids.map((x) => S.drawFrom(x)).filter(Boolean);
  items.forEach((r) => S.grant(r));
  return { items };
}

function BuyBox(params = []) {
  const type = Number(params[0]);
  const count = Number(params[1]) === 10 ? 10 : 1;
  if (type === 3) return buyMyster();
  const k = KINDS[type];
  const draws = S.boxDraws;
  if (!k) return E.boxMissing();
  // Which pool each draw uses: the first single draw is the free starter box (the tutorial opens it,
  // it gives a ninja), the second the "first paid" box, the first ten-draw its own boxes; a ten-draw
  // always ends with one draw from the high-grade pool.
  const single = draws[type] === 0 ? k.free : draws[type] === 1 ? k.firstPaid : k.normal;
  const base = box[k.normal];
  const price = count === 1 ? box[single].open_price : Math.round(base.open_price * 10 * k.discount);
  const fail = S.charge(base.price_type, price);
  if (fail) return fail;

  let ids;
  if (count === 1) ids = [single];
  else if (draws[type] === 0 && k.firstTen) ids = Array(9).fill(k.firstTen[0]).concat(k.firstTen[1]);
  else ids = Array(9).fill(k.normal).concat(k.high);
  draws[type] += count;

  const items = ids.map((id) => S.drawFrom(id) || S.drawFrom(k.normal)).filter(Boolean);
  items.forEach((r) => S.grant(r));
  return { items };
}

module.exports = { BuyBox };
