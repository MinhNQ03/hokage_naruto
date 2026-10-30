# Fight-replay commands: what the client needs

Source: work/client/src (read-only). Helper: `getBattleRecData(useZip, str)` in utils/Common.js returns null on unparseable input, and every caller then shows `LANSTR.ERROR_REPLAYDATA` (an error toast) and stops.

## Replay-based commands (need a real battle record)
The client plays the reply through BattleModle + ReplayScene. The record must contain `bm` (comma-separated battle model string), `result`, `maxframetime`, and for arena also `seed` and `arena_protocol`. None of these can be produced without a battle simulator, and config has no recorded replays.

| Command | Listener | Fields read | Empty/minimal reply result |
|---|---|---|---|
| AfterGroupFight | modules/war/WarEmbattleView.js | useZip, fightData | toast ERROR_REPLAYDATA, no crash |
| CsAfterGroupFight | modules/war/CrossWarEmbattleVie.js | useZip, fightDatas.fightData1..n | toast, no crash (loop skips empties) |
| CrossArenaFight | modules/crossPK/CrossPKEmbattleView.js | useZip, fightData1 | toast, no crash |
| CrossBossFight | modules/crossBoss/CrossBossEmbattleView.js | useZip, fightData | toast, no crash |
| CrossDarkArenaFight | modules/crossShadow/CrossShadowEmbattleView.js | useZip, fightData1..3 | toast, no crash |
| DarkArenaFight | modules/Shadow/ShadowEmbattleView.js | useZip, fightData1..3 | toast, no crash |

Risk of a stub: low (toast only), but the player cannot finish the fight. Fabricating `fightData` would crash or show a broken battle, so do not fake it.

## ArenaFight (modules/pk/PkTeamSet.js)
The client sends `goPk(false)`, so the non-skip branch runs. That branch parses `fight_data` through getVideoBattleRecData and requires `replay.seed === data.data.seed`, `arena_protocol === 2`, a string `bm`, and boolean `result`. Failing that it shows ERROR_REPLAYDATA.

The skip branch runs only when `data.data.skipReply` is truthy. It then shows FightResult using `data.data.isWin == 1` and needs no battle record.

Recommendation: reply with `skipReply: true` and `isWin: 1` (or 0) plus `settled`/`reward`. This shows the result screen without a replay. Note: the player does not see the battle.

## Recommendation summary
- ArenaFight: return `{skipReply: true, isWin: 1, settled: true, reward: {}}`. Works without a replay.
- The 6 replay commands: keep returning the explicit error. A real fix needs a battle record source (server-side battle simulation or recorded replays). Out of scope for the mock.
