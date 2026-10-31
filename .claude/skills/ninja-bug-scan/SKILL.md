---
name: ninja-bug-scan
description: Find and fix "feature fails in the local Shinobi Saga / Ninja Rebirth test build" bugs by scanning client command listeners against the mock backend. Use when a game feature shows an error toast ("... thất bại", "lỗi"), a list stays empty, or a screen never finishes loading, and when asked to scan the whole game for the same kind of bug.
---

# Ninja bug scan (local test build)

## Project layout (all under `work/`)
- `client/`: browser copy of the game (cocos2d-html5 3.12 in `client/frameworks/`). Edited copies only; never edit `ipa/`.
- `server/index.js`: mock backend (HTTP `/auth` on 8899, WebSocket JSON `{func_name, params}` -> `{func_name, data}`). Extra handlers go in `server/handlers_ext.js`.
- `decoded/res_vn/res/ConfigData.json`: real game config. Use it for valid ids.
- `tools/scan_commands.py`: static scan -> `tools/scan_report.json` (commands sent, listener fields, whether a toast shows on failure).
- `tools/gap_report.json`: commands with listeners but no mock handler.
- `tools/cdp_run.js`: headless Chrome runner (`node cdp_run.js <url> <waitMs> <outPrefix>`, env `STEPS`, `DIAG_JS`).

## Known bug class (the "Mua thất bại" case)
A client sends command X. The listener does `if (!data.data || !data.data.items) { NumUnit.prompts(<fail string>); return; }`. The mock returned `{}` (or had no handler), so the UI shows a failure toast.

Rule: any listener that reads `data.data.<field>` and shows a failure toast needs a mock handler that returns that field with valid content.

## Fix by bug class, not by single bug (user rule)
Each reported bug stands for a behavior class. Name the class by what the player sees, list the layers that can cause it, enumerate every instance in the code (server handlers, push shapes, client listeners, counters), fix them all in the same task, and add one automated regress step for the whole class. Example: "gold does not move on the HUD" had two causes. One was the `PlayerAttr` push shape. The other was that `BuyGoods2` charged diamonds but never granted gold. Fixing only the first left the second.

## Player-reported bug classes (real Android/iOS builds) — sweep ALL of these
Source: `work/tools/reference/player_bug_reports.md`. Each line is a class; enumerate every instance, fix all, add one automated check.
1. **Crash on action** (wheel, unlock ninja, equip x10, stage, auto): uncaught JS exception in a listener or popup when the reply has an unexpected shape, an empty list, x10 batch results, or a native-only API (`jsb.*`, `cc.sys.isNative` branch). Check: fuzz every reply shape on every button (sweep_deep + /log exceptions); for each batch command (x10), reply length must equal the count.
2. **Stuck / frozen** (screen stops, "Trận trước chưa kết thúc", auto stops): a request whose reply never arrives or arrives as an error the listener ignores, so `Loading` stays or a fight sign is never cleared. Check: every client `sendPackage` gets exactly one reply; server clears per-fight state on every end path (win, lose, quit, reconnect); `Loading.add` always paired with `remove` on error paths.
3. **Navigation blocked by state** (cannot open Tasks during a stage): flags like `isFighting` or modal stacks that never reset. Check: open every main-menu screen from every other screen state.
4. **Missing side effects**: an action counts toward tasks, achievements, battle pass, events, red dots and mail rewards (arena rank-up mail). Check: map each config task/achievement type to the commands that should advance it (jq on task/achievement tables), and audit that each command advances its counters.
5. **Wrong or misleading error text** ("chọn trang bị" when feeding a beast, "bản ghi không hợp lệ" when rolling a secret): the server returns a generic error, or the client sends different params than the handler expects. Check: for each error the server can return, the message matches the real cause, and params match what the client sends.
6. **Platform-only bugs (iOS ≠ Android ≠ web)**: `cc.sys.os`/`isNative` branches (about 40 files), case-sensitive file names (iOS), `new Date(string)` parsing (iOS JS engines reject "YYYY-MM-DD HH:mm"; `NumUnit.js:844/867/889`), sort comparators returning booleans, timers (`setTimeout` vs `scheduleOnce`), and memory or texture limits (iOS kills the app). Check: static scan for these patterns and a list per file, then test on Waydroid (Android) and the native JSB path.
7. **Item not received** (shop shards not in bag): every grant pushes `Item`/`Equip`/`Hero` in the shape the bag model reads, and the bag tab that shows that item type actually lists it.
8. **Dead button** (PK "Đổi", badge quick-compose): `sweep_touch.js` dead-click detection on every screen, not just main.
9. **Text, font and color**: untranslated, overflowing or overlapping text, wrong color or font; vision playtest plus a check of string tables for Chinese, English or empty values.

## Procedure
1. `python3 work/tools/scan_commands.py`, then compare with mock handlers (see the gap script pattern in tools/).
2. Prioritize commands with `toast_on_fail` AND fields. Then commands that fill lists on main screens.
3. Read the listener in `client/src` to get the exact shape. Fill values from `ConfigData.json`.
4. Add the handler. Mutating commands (buy, use, spend) must deduct currency or items and return the updated state.
5. Test with a WebSocket script (no browser needed) before a browser run.
6. Restart the mock only by killing node processes whose cwd is `work/server` (`readlink /proc/PID/cwd`). Never `pkill -x node` or `pkill -f`, which can kill unrelated processes.
7. Browser check: `cdp_run.js` with steps (login -> Vào game -> bỏ qua intro -> OK on popup). Screenshot and grep the log for `EXCEPTION` and `unhandled command`.

## Missing-data workflow (added after the empty-shop / no-hero bugs)
1. `python3` scanner -> `tools/scan_report.json` (commands + listener fields).
2. Nested path scan -> `tools/paths_report.json` (for example `playerShop.info`).
3. `node tools/check_paths.js` (mock must be running) -> `tools/missing_data.json`.
   - "missing" = the field is absent: a real bug, fix it.
   - "empty" = the field exists but is []/{}/"": may be a legit empty screen, verify in the browser.
4. Fix by domain in separate files `server/handlers/z_seed_<domain>.js` (the `z_` prefix loads last and overrides). Seed data from `decoded/res_vn/res/ConfigData.json`, never invented ids.
5. Known false positives: `.length` paths (scanner reads array length on parsed JSON), and paths that need a request param (`Hero` needs a hero id).
6. Fight replays (`*Fight`, group/cross/dark arena battles) need real battle results. They are not seedable from config; report them as unsupported.

## UI sweep and scenario tests
- `tools/sweep.js`: logs in, then calls every visible button's callback in the main scene and records sent commands, error toasts (`NumUnit.prompts`) and JS errors per button -> `tools/sweep.json`. Takes about 6 minutes; run it in the background and do other work meanwhile.
- Scenario tests over WebSocket (no browser) per domain: shop, heroes/bag, social. Each domain owns one `server/handlers/z_seed_<domain>.js`.
- Mutating handlers must change shared state. Currency lives in `index.js` and is exposed as `global.__player` with the price-type map `global.__currency` (1 gold, 2 stone/diamond, 10 arena_point, 11 ninja_point). A purchase must return `{error: {code, msg}}` when currency is short; `{}` means success to the client.
- `UseItem` must decrement the seeded bag item (`z_seed_heroes.js`).

## Bug classes found by the UI sweep (not visible to the SVRCMD scanner)
- Custom commands sent with `this.request('Name', args)` (Battle Pass, Guild growth screens in `MainScene.js`) are not in `Command.js`, so `scan_commands.py` misses them. Also run: `grep -rhoE "request\(\s*'[A-Za-z0-9_]+'" client/src` and check each name has a handler.
- Screens that store `pkg.data` wholesale (`self._data = pkg.data`) need every action reply (claim, redeem, upgrade) to return the full screen state, not a delta.
- Engine API renames between the native build and cocos2d-html5 3.12 throw at runtime (e.g. `setIgnoreAnchorPointForPosition` vs `ignoreAnchorPointForPosition`). Fix with a small polyfill at the top of `cc.game.onStart` in `client/main.js`.

## Feature status in this build (keep updated)
- Legit locks, not bugs: diamond shop tab 1 is hard-locked in client code; beast stages open by weekday (`chapter.open_weekday`), stages 6-9 have no config.
- Cross-server modes are closed on purpose (`CrossServerStatus` returns enabled:false with a Vietnamese reason): one local server, and their fights need replays.
- Raid Boss: rooms, join by code, pick ninjas work; RaidStart/RaidReplay need replays.

## Web-only rendering issues
- `cc.EditBox` is a DOM `<input>` on web. A hidden parent panel stops visiting it, so its placeholder stays on screen over other panels (seen on the login screen: login + signup panels = 5 inputs). `client/main.js` syncs each EditBox DOM `display` with the whole parent chain every 100 ms. To check: count `document.querySelectorAll("input")` with `offsetParent != null`.

## Gaps that let bugs through (fixed after the "Nhấp Ải thứ 1" report)
1. Callback sweeps (`sweep.js`, `sweep_deep.js`) call button callbacks directly, so they never see touch blockers: tutorial `MaskLayer`, invisible modal layers, wrong hit areas. Always also run `tools/sweep_touch.js` (real mouse clicks at each button's screen position; reports DEAD clicks that send no command, show no toast and change no scene).
2. Tutorial state: `GetLastGuide` must return the persisted step and `SetLastGuide` must store it. `GameGuideStep >= 12` means finished. Returning 0 replays the tutorial every login, and its masks block clicks when the target layout differs.
3. Silent no-ops are bugs too. Many listeners `return` without a toast when a field is missing (e.g. `BeforeFight` without `data.sign` -> the stage start arrow does nothing). Treat "click -> request -> reply -> nothing happens" as a failure, not a pass.
4. Fields read inside helper functions are invisible to `scan_commands.py`. Also run `tools/scan_helpers.py` (listener passes the packet to `this.method(packet)`) and `tools/scan_helpers2.py` (listener passes `packet.data...` to any function), then `node tools/check_helpers.js` against the running mock.
5. Follow each feature past its first screen: open the chapter screen, start a stage, finish the fight (Before*Fight -> FightScene -> After*Fight), mop-up. A screen that opens is not a feature that works.

## Full check list (run all of these before saying the game is OK)
1. Assets: no file under `client/res` or `client/res_vn` may start with `DDS` or `CCZ!` (encrypted). A copied `client/res_vn/res` folder of originals caused 2462 encrypted files to be served; it is now a symlink to `../res`.
2. `node tools/check_paths.js`, `node tools/check_helpers.js`, `node tools/check_guards.js` against the running mock (after `scan_commands.py`, `scan_helpers*.py`, `scan_guards.py`).
3. Robustness: call every handler with undefined, [], [1], [1,1], ["x","y"]; 0 may throw.
4. `sweep_deep.js` (callbacks, popups) and `sweep_touch.js` (real clicks, dead-click detection, the stage scenario main -> map -> stage -> start -> fight -> result).
5. Empty-data review: list commands whose data is only "empty"; history/guild/cross lists may be empty, but core screens (sign-in, events, lottery, mail, daily tasks, arena ranks and defense lineups, game modes) must have seeded data.

## PvE fight contract (z_seed_fight.js)
- Before*Fight returns `{sign, items, seed}`; After*Fight accepts only an issued sign once. Chapter drops: box_drop rows with box_id = chapterId - 40000. A win adds coin and team_exp, spends cost_sp, and records stars that `ChapterInfo` merges so the next stage unlocks. Sweep/SweepSpecial return `allItems` per run.

## More web-only differences
- `gray_shader` (locked stages, disabled skills/gifts, train slots; 10 files) does nothing in canvas mode, so locked things looked unlocked on web. `client/main.js` maps `getProgram('gray_shader')` to a marker and `setShaderProgram(marker)` to a gray tint (restored on the next normal program). `MapMain.js` also tints locked stages in its web branch.
- Grep for `cc.sys.isNative` branches that only do visuals on native: each is a candidate web-only gap.

## Sweep tool notes
- Map buildings on the main scene are images with a separate text label: find the text node and click just above it (`findStory` in `sweep_touch.js`).
- Stage widgets on the map are ccui images with touch listeners; click the bouncing pointer `MapMain.arrows` (current stage) first.

## Test from a real starting state (lesson from the map 1 / star bar report)
- Never seed fake progress to "get past" content (stages marked passed, tutorial skipped, maxed counters) when testing a feature: it hides the real flow and the user notices. The account starts at stage 1 of map 1; progress comes only from wins.
- Records the listener stores and a model reads later are not covered by the listener scanners. `ChapterInfo` rows are pushed into `gameMap.mapCommonArr` and `Map.js` reads `.star`; the seed used `star_num`, so the star bar summed undefined -> NaN and rendered full. For every stored record, grep the model that reads it (`baseModel/*.js`) and match field names exactly.
- Some listeners read index 0 without a guard (`chapters["1"][0].chapter_id`): an empty list crashes login. Keep the server's always-present rows (tutorial chapter 50001).
- When the user reports a bug, test the exact path they took, from their starting state, with real clicks, and look at every on-screen number (bars, counters) for plausibility.

## Known limits
- ArenaFight works with `skipReply: true` (result screen, no replay). AfterGroupFight, CsAfterGroupFight, CrossArenaFight, CrossBossFight, CrossDarkArenaFight and DarkArenaFight need real replay data (`bm`, `result`, `maxframetime`); an empty reply shows ERROR_REPLAYDATA without crashing. Do not fake replays. See `tools/fight_report.md`.
- Battle fights need full battle results. Return a minimal win only if the client does not replay the fight; otherwise report it.
- The local backend seeds one admin player for every account. There is no per-account persistence.
- Static scan finds listeners that read fields, not every runtime path. Confirm by playing the feature.

## Pitfalls seen
- Every handler must survive `undefined`, `[]` and wrong-typed params. `index.js` wraps handlers in try/catch so one bad handler returns an error instead of crashing the mock; still check with the "call every handler" snippet (load handlers_ext + handlers/*, call each with undefined, [], [1], [1,1]).
- Error shape: the client reads failures from the top-level `pkg.error.{code,msg}` (`getPkgError` in `client/src/mainCtrl/Macro.js`). `index.js` lifts a handler's `{error}` or legacy `{err_code, err_msg}` out of `data` into `pkg.error`. Before this fix every handler error looked like success (a failed purchase showed as bought). Verify with `tools/err_test.js`. Some custom screens (Raid) read `packet.msg`, so `index.js` also copies the message there.
- Mock dispatch must pass request params: `fn(pkg.params)`. Without it, handlers that read counts or ids (BuyBox count, DailyGet key, UseItem id) silently use defaults.
- Fight commands (group/cross/dark arena) need a real battle replay; they currently return an explicit "needs a real battle replay" error.

## Rules
- `decoded/res_vn/res/landing.png` is hand-edited (Vietnamese login labels; original in `landing.orig.png`). Re-running `decoder/decode_all.py` overwrites it: redo the label edit afterwards.
- Never idle while a background test or agent runs. Before waiting, list the independent work (scan, data seeding for another domain, skill/docs update, checker runs) and start it in the same turn. Split independent domains across agents from the start.
- Do not modify the original `.ipa` or its extracted folder.
- Keep the production IP (180.93.102.45) out of the client copy.
- Save every change inside `work/` so it survives a session reset.
