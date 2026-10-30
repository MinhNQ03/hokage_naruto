# `if (cc.sys.isNative)` review (work/client/src)

47 live branches (5 more are commented out). Classes:
(a) native platform/SDK/file or engine-API code that is correct to skip on web, or has an equivalent web `else`;
(b) visual-only difference (gray shader/filter); (c) gameplay/state logic broken on web.

| File:line | Class | What it does / web behavior |
|---|---|---|
| AssetsManager.js:37 | a | writable path for hot update; web has none |
| InitScene.js:15 | a | defines `Label.string` accessor for JSB; html5 already has it |
| InitScene.js:71 | a | reads language preference file (jsb); web uses localStorage/main.js |
| InitScene.js:177 | a | app version label (package info); not available on web |
| mainCtrl/Config.js:57 | a | native loads local ConfigData; web `else` loads it over HTTP |
| mainCtrl/Game.js:30 | a | native-only hotfix/gate override (local mock URLs) |
| mainCtrl/Game.js:129 | a | package name via jsb reflection |
| mainCtrl/Game.js:480 | a | restart app via native call |
| MainScene.js:2914 | a | `dgb.Cocos2dxFactory.destroyInstance()` (native DragonBones cache) |
| aboard/ChangeLanguageView.js:100 | a | writes language file; localStorage is set before it on all platforms |
| battle/BaseCharacter.js:277 | a | LOOP_COMPLETE listener: native event API vs web `addEventListener` (equivalent) |
| battle/DragonBonesNode.js:129 | a | native factory vs web `DragonBonesNode.buildArmature` (equivalent) |
| battle/FightScene.js:1675 | a | destroyInstance (native cache) |
| battle/ReplayScene.js:1026 | a | destroyInstance (native cache) |
| battle/SkillHelper.js:595, 929, 1007, 1323 | a | COMPLETE/LOOP_COMPLETE listener API (web `else` equivalent) |
| battle/SkillHelper.js:909, 987, 1305 | a | event target lookup: `getArmature()` vs `getDisplay().getParent()` (equivalent) |
| gift/GiftView.js:46, 173 | b | gray shader on native, `color = GRAY` on web |
| login/LogoScene.js:45 | a | version label |
| login/ServerListView.js:51 | a | version label |
| map/MapMain.js:545 | b | locked-stage gray shader; web `else` tint added earlier |
| mercenary/ShowHiresPopup.js:139 | a | animation listener API (equivalent) |
| mercenary/ShowHiresSkill.js:116 | b | gray shader vs web color |
| ninjas/HeroBaMenView.js:127 | a | animation listener API (equivalent) |
| ninjas/PartnerGem.js:377 | a | animation listener API (equivalent) |
| ninjas/PartnerMain.js:513 | a | animation listener API (equivalent) |
| ninjas/PartnerMain.js:1385 | a | empty (destroyInstance commented out) |
| ninjas/PartnerNinjaTool.js:401 | a | animation listener API (equivalent) |
| ninjas/SkillItem.js:42 | b | gray shader vs web color |
| ninjas/UpgradeView.js:127 | a | animation listener API (equivalent) |
| ninjas/UpgradeView.js:355, 403 | b | gray shader vs web color |
| train/TrainChooseItem.js:59 | b | gray shader only, no web branch; covered by the main.js `setShaderProgram` gray fallback |
| train/TrainMain.js:91, 127, 145 | b | closed-day gray vs open-day button; web `else` recolors the same button, which keeps its callback in both cases |
| train/TrialsMain.js:107, 154, 180, 208 | b | same pattern as TrainMain |
| utils/NumUnit.js:1067 | a | effect LOOP_COMPLETE listener API (web `else` equivalent) |
| union/FindUnionView.js:45 | a | empty-input check: `null` on native vs `length == 0` on web (equivalent) |

Counts: a = 32, b = 15, c = 0. No edits were needed.

Out of scope (main.js): on web `languagePack` is hard-coded to `"vn"`, so choosing English in ChangeLanguageView is saved to localStorage but ignored after restart.
