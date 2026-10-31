// Group 1 mock handlers: commands AddBlack .. CrossDarkArenaAllRankInfo.
// Each handler returns the `data` object the client listener reads. Fight-replay commands are
// explicitly unsupported and return err_code so the client shows a clear failure, not a silent one.
const NOW = () => Math.floor(Date.now() / 1000);
// Câu lỗi hiện cho người chơi bằng tiếng Việt (T3q1): trận cần dữ liệu diễn biến thật, mock không có.
const unsupported = () => ({ err_code: 1, err_msg: "Trận này cần dữ liệu diễn biến thật, bản test chưa có" });
// A group fight is played from a server-side replay this mock cannot produce. Returning err_code
// made the client return before it could report anything (WarEmbattleView:809) so the screen just
// stayed on the lineup. An empty replay record is not a fake battle: getBattleRecData returns null
// and the client shows its own ERROR_REPLAYDATA toast (utils/Common.js:252, WarEmbattleView:820).
const noReplay = () => ({ useZip: 0, fightData: "" });
const ok = () => ({});

module.exports = {
  AddBlack: () => ok(),
  AduitGroupApplyLog: () => ({ logs: [] }),
  AfterFight: () => ({ exp: 0, gold: 0, items: [], isFirst3Star: 0 }),
  AfterGroupFight: noReplay,
  AfterNinjaFight: () => ok(),
  AfterNoEndTowerFight: () => ok(),
  AfterPlunderTreasure: () => ({ gold: 0, items: [], tg_num: 0 }),
  AfterSchoolFight: () => ok(),
  AfterTaskFight: () => ({ exp: 0, gold: 0, items: [], is_win: 1 }),
  AfterTowerFight: () => ok(),
  ApplyGroup: () => ok(),
  ArenaFightHistory: () => ({ history: [] }),
  ArenaInfo: () => ({ fightCount: 0, lastFightTime: 0, rank: 0 }),
  ArenaRank: () => ({ ranks: [] }),
  BattleInfo: () => ok(),
  Beast: () => ({ beast: [] }),
  BeforeNinjaFight: () => ok(),
  BeforeNoEndTowerFight: () => ok(),
  BeforePlunderTreasure: () => ({ seed: NOW(), sign: "local" }),
  BeforeSchoolFight: () => ok(),
  BeforeTaskFight: () => ok(),
  BeforeTowerFight: () => ok(),
  BestMatchGroups: () => ({ groups: [], logs: [] }),
  BlackList: () => ({ blacks: [] }),
  BuyGoods2: () => ok(),
  BuyShopGoods: () => ok(),
  BuySoulShopItem: () => ({ extraItems: [] }),
  BuyWorldChatCount: () => ok(),
  CancelApplyGroup: () => ok(),
  ChangeFrame: () => ok(),
  ChapterCountInfo: () => ({ resetCount: 0, todayCount: 0 }),
  Chat: () => ({ chat: [], value: 0 }),
  CheckTowerTime: () => ok(),
  ClearArenaFightCD: () => ok(),
  ClearDarkArenaFightCD: () => ok(),
  CompleteSchoolWithoutFight: () => ok(),
  Connected: () => ok(),
  CreateGroup: () => ok(),
  CreateOrder: () => ({ orderId: "local-order-" + NOW() }),
  CreateRole: () => ok(),
  CrossArenaAllRankInfo: () => ok(),
  CrossArenaFight: unsupported,
  CrossArenaFightHistory: () => ({ history: [] }),
  CrossArenaFightHistoryInfo: () => ({ history: [] }),
  CrossArenaInfo: () => ({ fightCount: 0, lastFightTime: 0, rank: 0 }),
  CrossArenaRank: () => ({ ranks: [] }),
  CrossBossFight: unsupported,
  CrossBossInfo: () => ok(),
  CrossBossRank: () => ({ ranks: [] }),
  CrossClearArenaFightCD: () => ok(),
  CrossClearDarkArenaFightCD: () => ok(),
  CrossDarkArenaAllRankInfo: () => ok(),
};
