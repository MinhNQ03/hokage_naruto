// T12s — kiểm RIÊNG phần server (commit 1: hợp đồng dòng thưởng Battle Pass) trên mock 26701.
// Vì sao cần: máy khách cũ vẫn đọc `reward.name` nên "test đầy đủ" chỉ xanh sau khi sửa cả client;
// commit server phải có phép kiểm riêng của nó: reply đúng shape {type,item_id,amount}, KHÔNG còn
// `kind`/`itemId`, và đường PHÁT thưởng vẫn cộng đúng tiền sau khi đổi shape.
const path = require("path");
const http = require("http");
const SERVER = path.join(__dirname, "../../../server");
const WebSocket = require(path.join(SERVER, "node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
let pass = 0, fail = 0;
const check = (ok, name, detail) => {
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  ok ? pass++ : fail++;
};
const auth = (api, args) => new Promise((res) => {
  const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
    let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
  });
  req.on("error", () => res(null));
  req.end(JSON.stringify(args));
});

(async () => {
  const stamp = Date.now();
  const up = await auth("signup", ["t12s_p1_" + stamp, "pw" + stamp]);
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let goldPush = null, pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (pkg.func_name === "PlayerAttr") { const a = pkg.data || {}; if (a.gold !== undefined) goldPush = a.gold; return; }
    if (pkg.func_name === "Item" || pkg.func_name === "Equip" || pkg.func_name === "NinjaTool") return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const ask = (fn, params) => new Promise((res) => {
    const t = setTimeout(() => { pending = null; res({ timeout: true }); }, 4000);
    pending = (pkg) => { clearTimeout(t); res(pkg); };
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  await new Promise((r) => ws.on("open", r));
  await ask("Login", [up[0], up[1], 1]);

  const info = (await ask("BattlePassInfo", [])).data || {};
  const t0 = (info.tiers || [])[0] || {};
  const keys = (r) => Object.keys(r || {}).sort().join(",");
  check(keys(t0.free) === "amount,item_id,type" && keys(t0.premium) === "amount,item_id,type",
    "[P1.1] tiers[i].{free,premium} = {type,item_id,amount} (số hiệu ActiveItem), không còn kind/itemId",
    "free=" + JSON.stringify(t0.free) + " premium=" + JSON.stringify(t0.premium));
  check(t0.free.type === 3 && t0.free.amount === 10000, "[P1.2] cấp 1 free = vàng (type 3) 10.000", JSON.stringify(t0.free));
  const lv2 = (info.tiers || [])[1] || {};
  check(lv2.free.type === 5 && lv2.free.amount === 50, "[P1.3] cấp 2 free = thể lực (type 5) ×50", JSON.stringify(lv2.free));
  check((info.tiers || []).every((t) => t.free && t.premium && !("kind" in t.free) && !("itemId" in t.free)),
    "[P1.4] 30 cấp không còn trường kind/itemId", (info.tiers || []).length + " cấp");
  check(JSON.stringify(info).indexOf("undefined") < 0, "[P1.5] reply không có chuỗi 'undefined'");

  // Ví vàng đọc từ PlayerInfo (Login chỉ trả player_id) — không đoán field.
  const wallet = async () => Number((((await ask("PlayerInfo", [])).data || {}).player_attr || {}).gold);
  const before = await wallet();
  await ask("BattlePassClaim", [1, "free"]);
  const gold = await wallet();
  check(before !== null && gold === before + 10000,
    "[P1.6] đường PHÁT vẫn đúng sau khi đổi shape: +10.000 vàng khi nhận free cấp 1",
    "gold " + before + " → " + gold + " (push PlayerAttr cũng thấy " + goldPush + ")");
  const claims = ((await ask("BattlePassInfo", [])).data || {}).claims || [];
  check(claims.some((c) => Number(c.tier) === 1 && c.track === "free"), "[P1.7] claims ghi nhận cấp 1/free", JSON.stringify(claims));
  ws.close();
  console.log("PASS " + pass + " / FAIL " + fail);
  process.exit(fail ? 1 : 0);
})();
