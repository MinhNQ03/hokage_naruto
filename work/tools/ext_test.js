// Send each risky command to the local mock and print the reply keys.
const WSC = require("./ws_client");
const cmds = [
  ["AfterGroupFight", [1, 2, 3]], ["ArenaFight", [1]], ["BuyBox", [1, 1]], ["BuySoulShopItem", [1, 0, 1]],
  ["Chat", [0, "hi", 0, "{}", 0]], ["CrossArenaFight", [1]], ["CrossArenaFightHistoryInfo", []],
  ["CrossBossFight", [1]], ["CrossDarkArenaFight", [1]], ["CrossDarkArenaFightHistoryInfo", []],
  ["CrossReceiceDarkArenaRecordPoint", []], ["CsAfterGroupFight", [1]], ["CsGroupFightHistoryInfo", []],
  ["DailyGet", ["NINJA_FIGHT_RESET_COUNT"]], ["DarkArenaFight", [1]], ["DarkArenaFightHistoryInfo", []],
  ["GetChatFightData", []], ["GroupFightHistoryInfo", []], ["PlayerGroupInfo", []],
  ["ReceiceDarkArenaRecordPoint", []], ["SearchGroup", [1]], ["UseGiftBagCode", ["CODE"]], ["UseItem", [1, 0, 0]],
];
(async () => {
  // Client dùng chung ws_client.js: reply khớp theo `func_name`, push của server tự vào `pushes`.
  const c = await WSC.connect(process.env.MOCK_PORT || 8899);
  for (const [name, params] of cmds) {
    const pkg = await c.ask(name, params);
    const keys = pkg.data && typeof pkg.data === "object" ? Object.keys(pkg.data).join(",") : "(none)";
    const err = pkg.data && pkg.data.err_msg ? " ERR: " + pkg.data.err_msg : "";
    console.log(pkg.func_name.padEnd(34) + " keys=[" + keys + "]" + err);
  }
  c.close();
})().catch((e) => console.error("ws error", e.message));
