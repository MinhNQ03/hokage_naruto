---
name: ninja-playtest
description: Play the local Shinobi Saga / Ninja Rebirth test build like a real player (look at the screen, click, read results) and log every bug a normal user would hit. Use when asked to playtest, "chơi thử", test the game like a user, or verify a feature end to end before handing the game to the user.
---

# Playtest like a real player

Automated scanners prove handlers exist; they do not prove the game is playable. A playtest is a
person-like session: look at the screen, decide what a player would do, click, check the result
makes sense, and write down anything wrong. Use real input only, never calling game JS to act.

## Setup
1. Servers running: mock backend `work/server` (8899) and static client `work/client` (8080). Restart the mock first for a clean account (fresh account = map 1 stage 1, nothing pre-passed).
2. Start the player: `cd work/tools && setsid nohup node player.js 9333 > player.out 2>&1 < /dev/null &`
3. Control it with curl (URL-encode paths/text):
   - `curl -s "http://127.0.0.1:9333/shot?path=<abs png path>"` then open the png with the Read tool to SEE the screen.
   - `curl -s "http://127.0.0.1:9333/click?x=<x>&y=<y>"` (CSS pixels of the 1136x661 screenshot).
   - `/drag?x1=&y1=&x2=&y2=` for swipes/scrolling lists, `/type?text=` for inputs.
   - `/log` returns new JS exceptions, console errors, HTTP errors and in-game toasts since the last call. Call it after every action.
   - `/eval?js=` only for read-only checks (e.g. current scene); never to perform actions.
   - `/ui?q=<chữ>` lists the visible UI nodes (label/button/image/editbox) with their text, node name, center `x,y` (same 1136x661 CSS px as `/click`) and size — use it to find a button's coordinates when you cannot read the screenshot, then `/click` that x,y.
4. Wait for the game to load (about 60–90 s after start): take shots until the login screen is visible.

## Loop (repeat for every action)
1. Shot -> Read the image. Describe what is on screen in one line.
2. Decide the next action a normal player would take toward the current goal.
3. Click. Wait 2–5 s (longer for scene loads and fights). Shot + `/log`.
4. Judge the result like a player: did the expected thing happen? Are numbers plausible (currency changed by the right amount, stars/progress bars match, counters decrease)? Any text overlap, untranslated/Chinese text, black/empty areas, stuck loading, a button that does nothing?
5. Log every problem immediately in the bug log (below) with the screenshot path.

Anything that feels wrong to a player is a bug: dead buttons, silent failures, wrong numbers, freezes, confusing locks, missing images, overlapping text, crashes. Retry once before logging a dead click (the first click may land during an animation).

## Coverage plan (a real player's first hours)
Login -> enter game -> main village -> story map: play map 1 stage 1 (lineup, fight, result), stage 2 unlocks, stars and star bar update, star chest -> sweep a cleared stage -> heroes (view, level up, skills, equip, ninja tools) -> bag (use an item) -> shops (buy with gold and diamonds, insufficient-currency case) -> treasure box (1x, 10x) -> daily: sign-in, daily tasks, events, lottery, mail -> arena (opponents, fight, rank) -> tower, school, ninja campaign, treasure -> chat (world chat send) -> guild screens -> settings. Note features that are expected locked (see work/QA_REPORT.md) instead of logging them as bugs.

## Bug log
Write to `work/tools/playtest_log.md`, one row per bug:
| # | Screen | Steps to reproduce | Expected | Actual | Severity (blocker/major/minor) | Screenshot |

Keep a short "played OK" list too, so coverage is visible. At the end, summarize: blockers first, then majors, then minors.

## Rules
- Real clicks only. Coordinates come from what you see in the latest screenshot.
- One player session at a time against the mock (sessions share server state). Do not run sweeps at the same time.
- Do not "fix" during a playtest unless asked; the log is the deliverable. Fixes follow the ninja-bug-scan skill.
- Stop the player when done: kill the `node player.js` process.
