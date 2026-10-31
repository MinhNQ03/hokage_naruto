// Generates the recharge_packages seed rows for migration 005_t7b.sql straight from the game config
// (work/decoded/res_vn/res/ConfigData.json tables `goods` + `goods_drop`) so no id or price is typed
// by hand. Run: node work/admin/test/_gen_recharge_sql.js  (output pasted into the migration).
const C = require("../../decoded/res_vn/res/ConfigData.json");

const byGoods = {};
for (const d of C.goods_drop) (byGoods[d.goods_id] = byGoods[d.goods_id] || []).push(d);

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const rows = C.goods.map((g) => {
  const drops = (byGoods[g.id] || []).map((d) => ({
    type: d.type, target_id: d.target_id, amount: d.amount,
    first_buy_extra_stone: d.first_buy_extra_stone || 0,
  }));
  const rewards = JSON.stringify({ category: g.category, drops });
  return "  (" + g.id + ", " + q(g.name) + ", " + g.price + ", " + q(rewards) + ", true)";
});
console.log(rows.join(",\n"));
