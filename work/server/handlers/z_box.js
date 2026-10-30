// Bí Kíp shop boxes (TreasureBoxView): BuyBox [boxType, count]. boxType 1 = Thiên Đường (gold),
// 2 = Động Lực (diamonds), per the client BoxType. Pools, prices and first-draw boxes come from the
// real config (box, box_drop, global_var *_BOX_ID*), and every reward lands in the bag/heroes.
const S = require("../state");

const box = {};
for (const b of S.CONFIG.box) box[b.id] = b;
const gv = (k) => Number(S.GV[k]);
const [FIRST_TEN_9, FIRST_TEN_1] = String(S.GV.FIRST_TEN_GOLD_BOX_IDS).split(",").map(Number);

const KINDS = {
  1: { normal: gv("NORMAL_BRONZE_ID"), high: gv("ADNV_BRONZE_ID"), free: gv("FIRST_BRONZE_BOX_ID"), firstPaid: gv("FIRST_NONE_FREE_BRONZE_BOX_ID"), discount: Number(S.GV.BRONZE_TEN_DISCOUNT) },
  2: { normal: gv("NORMAL_GOLD_ID"), high: gv("ADNV_GOLD_ID"), free: gv("FIRST_GOLD_BOX_ID"), firstPaid: gv("FIRST_NONE_FREE_GOLD_BOX_ID"), firstTen: [FIRST_TEN_9, FIRST_TEN_1], discount: Number(S.GV.GOLD_TEN_DISCOUNT) },
};
const draws = S.boxDraws = { 1: 0, 2: 0 };

function BuyBox(params = []) {
  const type = Number(params[0]);
  const count = Number(params[1]) === 10 ? 10 : 1;
  const k = KINDS[type];
  if (!k) return { error: { code: 2, msg: "Rương không tồn tại" } };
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
