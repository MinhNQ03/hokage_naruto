// Snapshot a fresh account over WS (read-only after Login): prints the state the game starts from.
// usage: node snap.js <accountName> [port]
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.argv[3] || process.env.MOCK_PORT || 8899);
const ACC = process.argv[2] || "tj_snap";

const post = (api, body) =>
  fetch("http://127.0.0.1:" + PORT + "/auth?api=" + api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

(async () => {
  const [uid, sess] = await post("signup", [ACC, "123456"]);
  const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
  const got = {};
  let wait = null;
  ws.on("message", (m) => {
    const p = JSON.parse(m.toString());
    got[p.func_name] = p;
    if (wait) wait();
  });
  const once = (name) => new Promise((res) => {
    if (got[name]) return res(got[name]);
    const t = setTimeout(() => res(got[name] || null), 4000);
    wait = () => { if (got[name]) { clearTimeout(t); res(got[name]); } };
  });
  const send = (n, params = []) => ws.send(JSON.stringify({ func_name: n, params }));
  await new Promise((r) => ws.on("open", r));
  send("Login", [uid, sess, 0]);
  await once("Login");
  for (const n of ["PlayerInfo", "BagInfo", "GetHeros", "GetLastGuide", "ChapterInfo", "MessageInfo"]) { send(n, []); await once(n); }
  const pi = (got.PlayerInfo || {}).data || {};
  const attr = pi.player_attr || {};
  const bag = (got.BagInfo || {}).data || {};
  const heros = (got.GetHeros || {}).data || {};
  const out = {
    account: ACC,
    team_name: attr.team_name,
    team_lv: attr.team_lv, team_exp: attr.team_exp, vip_lv: attr.vip_lv,
    gold: attr.gold, stone: attr.stone, sp: attr.sp,
    heroes: Object.keys(heros.heros || {}).map(Number).sort((a, b) => a - b),
    hero_lv: Object.entries(heros.heros || {}).map(([k, v]) => k + ":lv" + (v.level || v.lv) + "/q" + ((v.quality || {}).quality || "?")),
    equips: Object.entries(bag.equip || {}).map(([k, v]) => k + "x" + (v.amount || v.num || v.count || 1)),
    items: Object.entries(bag.items || {}).map(([k, v]) => k + "x" + (v.amount ?? v.num ?? v.count ?? 1)),
    ninja_tools: Object.keys(bag.ninja_tools || {}),
    guide: ((got.GetLastGuide || {}).data || {}).lastGuideId,
    msg_count: (((got.MessageInfo || {}).data || {}).messages || []).length,
  };
  console.log(JSON.stringify(out, null, 1));
  ws.close();
})();
