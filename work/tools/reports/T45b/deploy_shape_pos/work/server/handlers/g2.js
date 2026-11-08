// Group 2 mock handlers (dark arena, group war, mercenary, misc).
// Lists are empty where the screen is genuinely empty; numeric status fields use safe defaults.
// Fight-replay commands (CrossDarkArenaFight, DarkArenaFight, CsAfterGroupFight) are intentionally not handled.
const NOW = () => Math.floor(Date.now() / 1000);
const { E } = require("../errors");
const empty = () => ({});

module.exports = {
  // #182 (listener_shape_audit): listener war/CrossJoinWarView.js:167,178 đọc `_battleData.point.point`
  // và `.targetPoint.point` không guard — `{}` làm listener văng "Có lỗi khi hiển thị dữ liệu".
  CsBattleInfo: () => E.unsupported("Bang chiến liên server"),
  CsGetGroupFighter: () => ({ fighter: {} }),
  CsGetGroupLinuUp: () => ({ lineup: [] }),
  CsGetHeroLineup: () => ({ lineup: [] }),
  CsGroupFightHistoryInfo: () => ({ history: [] }),
  CsGroupFightHistorys: () => ({ history: [] }),
  // #182: CrossJoinWarView.js:161,165,329 đọc `_myData.group.icon|name|id` + `.opponent.length` không
  // guard; bang chiến chưa model nên trả lỗi tiếng Việt rõ thay vì `{}`.
  CsGroupFightInfo: () => E.unsupported("Bang chiến liên server"),
  CsGroupFightStatus: () => ({ status: 0, change_time: 0 }),
  CsGroupRank: () => ({ groups: [] }),
  CsGroupSeasonRank: () => ({ groups: [] }),
  CsOpponentInfo: empty,
  CsRegistration: empty,
  CsSetGroupFightLineup: empty,
  DarkArenaFightHistory: () => ({ history: [] }),
  DarkArenaFightHistoryInfo: () => ({ history: [] }),
  DarkArenaInfo: () => ({ fightCount: 0, lastFightTime: 0, rank: 0 }),
  DarkArenaRank: () => ({ ranks: [] }),
  DeleteSecret: empty,
  DugTreasure: () => ({ treasure: [] }),
  Equip: () => ({ equip: {} }),
  ExitGroup: empty,
  ExtendGroupBoss: empty,
  FiveStar: () => ({ items: [] }),
  GenerateAwakeTask: empty,
  GetAllHeroStatus: () => ({ heros: [] }),
  GetChapterPerDayCountMulti: () => ({ multi: 0 }),
  GetChatFightData: () => ({ history: [] }),
  GetGroupFighter: () => ({ fighter: {} }),
  GetGroupHires: () => ({ hires: [] }),
  GetGroupInfo: () => ({ group: {} }),
  GetGroupLinuUp: () => ({ lineup: [] }),
  GetGroupResource: () => ({ resource: {} }),
  GetHeroAwakeTasks: empty,
  GetHeroLineup: () => ({ lineup: [] }),
  GetLastDialog: () => ({ lastDialogId: 0 }),
  GetLvReward: empty,
  GetNinjaPassData: empty,
  GetPlayerHireEx: () => ({ hires: [] }),
  GetPlayerHires: () => ({ hires: [] }),
};
