// Đọc trạng thái ShopNinja đang mở (CHỈ ĐỌC): tab đang chọn, shop_type, shop_id, danh sách hàng.
// Cổng Chrome/player.js của job, suy ra từ MOCK_PORT (work/tools/ports.js) — không hard-code cổng.
const PORTS = require("./ports");
const PORT = process.argv[2] || String(PORTS.mockPort(61, "T12K_PLAYER_PORT"));
const JS = `(function(){var out=[];var root=cc.director.getRunningScene();var walk=function(n){if(!n)return; if(n.shopList&&n.shop_id){out.push({sel:n._select,st:n.shop_type,sid:n.shop_id,count:n._count,items:(n.shopItems||[]).map(function(i){return i.id+":"+i.name+"@"+i.price+(i.onSell?"":"[sold]")})});} var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)walk(k[i]);};walk(root);return JSON.stringify(out);})()`;
(async () => {
  const r = await fetch("http://127.0.0.1:" + PORT + "/eval?js=" + encodeURIComponent(JS));
  const j = await r.json();
  let v = j.value;
  try { v = JSON.parse(v); } catch (e) { /* giữ nguyên */ }
  console.log(JSON.stringify(v, null, 1));
})();
