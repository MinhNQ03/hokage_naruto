# Dead / unreachable UI actions (static scan, client/src)

## B. Commands sent with no listener anywhere (14)
- GMAddGold, GMAddGroupResource, GMAddItem, GMAddTeamExp, GMCalDarkArenaPoint, GMCompleteAllChapter, GMOnDay, GMSetMyGroupStatus, GMSetSkillCount (mainCtrl/Command.js): GM/debug tools, not player-facing. Safe to ignore.
- ReloadBaseData, SetGroupFightStatus, SetGroupFightLineupEx (baseModel/Army.js), SetLastDialog (modules/battle/FightDialog.js): fire-and-forget or debug. Check only if a feature misbehaves.
- SetArenaLineup (baseModel/Army.js, modules/pk/PkTeamSet.js): player-facing. Arena lineup save has no reply listener, so it can silently fail. Verify in arena.

## D. Missing resources (8, from resource.js)
- res/biantai.plist, res/biantai.png, res/exp_bottom.png, res/exp_top.png: used by UI. Missing files show a blank or a "does not exist" log.
- res/spine/liandaokui.json/.png, res/spine/spineboy.json/.png: spine demo assets. Likely unused in normal play.

## A. Empty or stub callbacks
- No empty click handlers found by pattern scan.
- mainCtrl/Game.js:265 `无效 jsb未实现` (disabled on web). Not player-facing.
- modules/battle/FightDataManager.js:601 and :988: TODO in battle logic (breakcast, unclear). Check during fights.

## C. Error prompts (reachability)
- Most common error keys: teamlevelto (34), ERROR_REPLAYDATA (24), FightEmbattleView_notongshishangchang (19), ShadowSetView_onlyfive (13), ShadowSetView_notchooseotherarmy (9). These fire on real server error codes. ERROR_REPLAYDATA relates to fight replays, which the mock cannot supply.

## Ranked top findings (by player impact)
1. ERROR_REPLAYDATA on any fight replay: fights need real replay data (already known).
2. SetArenaLineup has no reply listener: arena team save may fail silently.
3. Missing biantai/exp_top/exp_bottom assets: blank UI elements.
4. FightDataManager TODO paths: check battle edge cases.
