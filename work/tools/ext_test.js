// Send each risky command to the local mock and print the reply keys.
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const cmds = [
  ["AfterGroupFight", [1, 2, 3]], ["ArenaFight", [1]], ["BuyBox", [1, 1]], ["BuySoulShopItem", [1, 0, 1]],
  ["Chat", [0, "hi", 0, "{}", 0]], ["CrossArenaFight", [1]], ["CrossArenaFightHistoryInfo", []],
  ["CrossBossFight", [1]], ["CrossDarkArenaFight", [1]], ["CrossDarkArenaFightHistoryInfo", []],
  ["CrossReceiceDarkArenaRecordPoint", []], ["CsAfterGroupFight", [1]], ["CsGroupFightHistoryInfo", []],
  ["DailyGet", ["NINJA_FIGHT_RESET_COUNT"]], ["DarkArenaFight", [1]], ["DarkArenaFightHistoryInfo", []],
  ["GetChatFightData", []], ["GroupFightHistoryInfo", []], ["PlayerGroupInfo", []],
  ["ReceiceDarkArenaRecordPoint", []], ["SearchGroup", [1]], ["UseGiftBagCode", ["CODE"]], ["UseItem", [1, 0, 0]],
];
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
let i = 0;
const next = () => {
  if (i >= cmds.length) return ws.close();
  const [name, params] = cmds[i++];
  ws.send(JSON.stringify({ func_name: name, params }));
};
ws.on("open", next);
ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  const keys = pkg.data && typeof pkg.data === "object" ? Object.keys(pkg.data).join(",") : "(none)";
  const err = pkg.data && pkg.data.err_msg ? " ERR: " + pkg.data.err_msg : "";
  console.log(pkg.func_name.padEnd(34) + " keys=[" + keys + "]" + err);
  next();
});
ws.on("error", (e) => console.error("ws error", e.message));
