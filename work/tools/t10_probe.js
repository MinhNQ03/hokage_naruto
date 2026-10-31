// T10 — thăm dò (chỉ đọc): gọi từng lệnh liên quan tới bug "open/chưa rõ" trên MỘT tài khoản mới,
// ghi reply thô ra work/tools/reports/T10/probe_<time>.json để đối chiếu đặc tả bằng tay.
// Chạy: MOCK_PORT=8917 node work/tools/t10_probe.js
// Không sửa code game; không ghi gì vào DB ngoài tài khoản mới của chính nó.
const path = require("path");
const http = require("http");
const fs = require("fs");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const OUT = path.join(__dirname, "reports/T10");

function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}

function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const pushes = [];
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero"].indexOf(pkg.func_name) >= 0) { pushes.push(pkg); return; }
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws, pushes,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 4000);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const CMD_LIST = [
  // tài khoản mới / khởi đầu (#17, #21, #22, #26, #28)
  "PlayerInfo", "GetHeros", "BagInfo", "MessageInfo", "SignInInfo", "DailyGet", "ServerInfo",
  // kinh tế (#29, #30, #31, #34, #35, #38, #39, #41)
  "ShopInfo", "GoodsInfo", "BeastInfo", "GetSecrets", "PlayerSchoolInfo", "DailyInfo",
  // chế độ (#46–#52, #54, #57–#62)
  "ArenaInfo", "ArenaRank", "DarkArenaInfo", "PlayerDarkArenaInfo", "CrossArenaInfo",
  "TreasureInfo", "PlayerTreasure", "PlunderHistorys", "NinjaFightInfo", "GetNinjaPassData",
  // nhiệm vụ / thành tựu / battle pass (#75–#79, #95, #96, #97)
  "TaskInfo", "GetHeroAwakeTasks", "ReceiveAchievement", "BattlePassInfo",
  // bang hội (#81–#87)
  "PlayerGroupInfo", "GetGroupInfo", "SearchGroup", "GroupRank", "GetGroupResource",
  "GroupFightStatus", "GroupSetting", "GroupStatus", "GetGroupHires", "GroupEventLogs",
  // boss (#88, #89)
  "CrossBossInfo", "CrossBossRank", "RaidInfo",
  // ải / tháp (#18, #19, #64, #68, #90, #91, #92)
  "ChapterInfo", "ChapterCountInfo", "PlayerTowerInfo", "NoEndTowerInfo", "NoEndTowerRank",
  // lệnh có handler thiếu (#98, #99, #72)
  "LimitedArenaInfo", "ArenaFightReport", "SweepNinja",
  // nhiệm vụ thức tỉnh / vĩ thú
  "GetHeroAwakeTasks", "UnlockBreast",
];

(async () => {
  const stamp = Date.now();
  const pw = "pw" + stamp;
  const up = await auth("signup", ["t10_" + stamp, pw]);
  const sock = await connect();
  await sock.ask("Login", [up[0], up[1], 1]);
  await sock.ask("PlayerInfo", []);
  const out = { account: "t10_" + stamp, ts: new Date().toISOString(), port: PORT, replies: {}, pushes: [] };
  for (const fn of CMD_LIST) {
    const r = await sock.ask(fn, []);
    out.replies[fn] = r;
  }
  // vài lệnh cần tham số
  out.replies["ShopInfo[1]"] = await sock.ask("ShopInfo", [1]);
  out.replies["ShopInfo[3]"] = await sock.ask("ShopInfo", [3]);
  out.replies["MessageInfo.raw"] = out.replies["MessageInfo"];
  out.replies["LimitedArenaRank"] = await sock.ask("LimitedArenaRank", []);
  out.replies["LimitedArenaFight"] = await sock.ask("LimitedArenaFight", []);
  out.replies["CrossArenaFight"] = await sock.ask("CrossArenaFight", []);
  out.replies["CrossDarkArenaFight"] = await sock.ask("CrossDarkArenaFight", []);
  out.replies["RaiseRaidStart"] = await sock.ask("RaidStart", []);
  out.replies["SearchTreasure"] = await sock.ask("SearchTreasure", []);
  out.replies["DugTreasure"] = await sock.ask("DugTreasure", []);
  out.replies["ResetNinjaFight"] = await sock.ask("ResetNinjaFight", []);
  out.replies["Worship"] = await sock.ask("Worship", []);
  out.replies["SetGroupFightLineupEx"] = await sock.ask("SetGroupFightLineupEx", []);
  out.replies["NoEndSkipLayer"] = await sock.ask("NoEndSkipLayer", []);
  out.replies["OpenTowerBox"] = await sock.ask("OpenTowerBox", [1]);
  out.replies["ClearArenaFightCD"] = await sock.ask("ClearArenaFightCD", []);
  out.replies["ReceiveFirstRecharge"] = await sock.ask("ReceiveFirstRecharge", []);
  out.replies["ReceiveVipGiftBag"] = await sock.ask("ReceiveVipGiftBag", [1]);
  out.replies["UpgradeBaMen"] = await sock.ask("UpgradeBaMen", [1]);
  out.replies["WearSecret"] = await sock.ask("WearSecret", [10020, 1]);
  out.replies["ReceiveWorship"] = await sock.ask("ReceiveWorship", []);
  out.replies["ResetChapter"] = await sock.ask("ResetChapter", [50011]);
  out.replies["RefreshTask"] = await sock.ask("RefreshTask", []);
  out.replies["TaskSweep"] = await sock.ask("TaskSweep", []);
  out.replies["SweepSpecial"] = await sock.ask("SweepSpecial", [55041]);
  out.replies["SchoolSweep"] = await sock.ask("SchoolSweep", [1101]);
  out.replies["ReceiceDarkArenaRecordPoint"] = await sock.ask("ReceiceDarkArenaRecordPoint", []);
  out.replies["BuyGoods2[3001]"] = await sock.ask("BuyGoods2", [3001, 1]);
  out.replies["BuyGoods2[10001]"] = await sock.ask("BuyGoods2", [10001, 1]);
  out.replies["BuyBox[1,1]"] = await sock.ask("BuyBox", [1, 1]);
  out.replies["BuyBox[3,1]"] = await sock.ask("BuyBox", [3, 1]);
  out.replies["CreateGroup"] = await sock.ask("CreateGroup", ["t10g" + stamp]);
  out.replies["ApplyGroup"] = await sock.ask("ApplyGroup", [1]);
  out.replies["GuildDonate"] = await sock.ask("GuildDonate", []);
  out.replies["LearnEquip"] = await sock.ask("LearnEquip", [10020, 20001, 1]);
  out.pushes = sock.pushes.map((p) => ({ func_name: p.func_name, data: p.data }));
  sock.close();
  fs.mkdirSync(OUT, { recursive: true });
  const f = path.join(OUT, "probe_" + stamp + ".json");
  fs.writeFileSync(f, JSON.stringify(out, null, 1));
  console.log("wrote " + f);
  // tóm tắt ngắn để đọc nhanh trên terminal
  for (const k of Object.keys(out.replies)) {
    const r = out.replies[k];
    const s = JSON.stringify(r && r.data !== undefined ? r.data : r);
    console.log((r && r.timeout ? "TIMEOUT " : (r && r.pkg && r.pkg.error ? "ERR " : "OK ")) + k + " :: " + (s || "").slice(0, 220));
  }
  process.exit(0);
})().catch((e) => { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
