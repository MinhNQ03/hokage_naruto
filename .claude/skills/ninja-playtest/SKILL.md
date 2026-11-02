---
name: ninja-playtest
description: Play the local Shinobi Saga / Ninja Rebirth test build like a real player (look at the screen, click, read results) and log every bug a normal user would hit. Use when asked to playtest, "chơi thử", test the game like a user, or verify a feature end to end before handing the game to the user.
---

# Playtest like a real player

Automated scanners prove handlers exist; they do not prove the game is playable. A playtest is a
person-like session: look at the screen, decide what a player would do, click, check the result
makes sense, and write down anything wrong.

## Pick the mode first (người dùng 1/11: "giảm tối đa time test click mà vẫn test đủ, đúng, nhanh nhất")
- **Journey mode** (fresh-player journey, release gate "click-test to lv30", "chơi thử như người mới"):
  fresh account, real input only from login onward, never calling game JS to act. Everything below
  "Setup/Loop/Coverage" is this mode.
- **Verify mode** (DEFAULT for checking specific bug fixes / a merged batch before release): reach the
  state by SCRIPT, open the screen DIRECTLY, and click for real ONLY the behavior under test. See the
  "Verify mode" section. Never use Verify mode to claim a new-player journey works.

## Verify mode (fast fix verification)

**Dùng bộ kit sẵn có `work/tools/click/` — đừng dựng lại từ đầu.** Hướng dẫn đầy đủ + bẫy đã gặp:
`work/tools/click/README.md`; kết quả lần chạy thật + số đo: `work/tools/reports/T12v.md`.

```bash
bash work/tools/click/env.sh up 1            # slot 1: mock 30100, client 30101, chrome 30102, schema c1
node work/tools/click/fixture.js --slot 1 --lv 30 --gold 1e6 --stone 1e4 --vip 8 \
     --items 10210:5 --heroes 10010,10020,10030,10040,10250 --arena --out work/tools/click/logs/1/acc.json
node work/tools/click/open.js --slot 1 --acc work/tools/click/logs/1/acc.json --screen battlepass
node work/tools/click/act.js --slot 1 --click "Làm mới" --wait 2500 --shot work/tools/click/logs/1/a.png
node work/tools/click/act.js --slot 1 --fast 12     # fast_fight: tăng tốc đồng hồ trận (chỉ Verify mode)
bash work/tools/click/scenarios/run_all.sh 1 work/tools/reports/<T>  # 3 kịch bản mẫu, in PASS/FAIL + thời gian
bash work/tools/click/env.sh down 1           # 0 tiến trình, 0 cổng — LUÔN chạy khi xong
```

Cổng/slot: `mock = 30000 + 100·slot`, client `+1`, chrome `+2`, console GM `+3`; schema `c<slot>` trong
`ninja_test`. Log của slot ở `work/tools/click/logs/<slot>/` (trong clone, KHÔNG `/tmp`).

1. **State by script, not clicks** (seconds instead of 20–40 min): `fixture.js` = /auth signup → WS Login →
   GM console `work/admin/api/adjust.js` (level, gold, diamonds, VIP, items, ninja) → đội hình Đấu trường →
   `SetLastGuide 999` (tắt hẳn hướng dẫn tân thủ) → Chrome đăng nhập vào thẳng làng. Viết tay thì theo
   `work/tools/reports/T12f/ws_set_guide.js`.
2. **Open the screen directly**: `open.js --screen <tên>` (click thật vào toà nhà ở làng khi có nhãn, không
   thì gọi đúng hàm mở màn của client), hoặc `work/tools/screen_nav.js`. Mở màn bằng JS là hợp lệ trong
   mode này; HÀNH VI cần kiểm vẫn phải là một cú `/click` thật trên nút thật.
3. **Shortest real sequence for sequence bugs**: when the bug is in a chain (popup during a fight, exit
   twice), script everything up to the chain, then play only that chain for real.
4. **Parallel**: split scenarios into 2–3 jobs/sessions, each with its own slot (mock + schema + client +
   Chrome port, never 8899/8080/8095/8995). Reuse an environment that is already up.
5. **Evidence only at conclusions**: one before/after screenshot per scenario + `/log`; ~10 min cap per
   scenario — if stuck, log FAIL with the reason and move on.
6. Clean up your own mock/client/Chrome (`env.sh down <slot>`) when done.

Ba bẫy làm mất thời gian nhất (chi tiết ở README của kit): Chrome vào **server CUỐI** danh sách nên fixture
phải dựng nhân vật ở đúng server đó; **màn phủ cũ nuốt click** (gọi `open.js` để nó tự `closeAll`); nhãn
chữ có khi **lệch khỏi nút** (dùng `act.js` — nó bấm node nút thật; `--by-label` chỉ khi nhãn rời hẳn nút
như tab shop).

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
- Journey mode: real clicks only. Verify mode: scripted state + direct screen open allowed, the tested action is a real click. Coordinates come from what you see in the latest screenshot.
- One player session per mock (sessions share server state); parallel sessions need separate mocks + schemas. Do not run sweeps on the same mock at the same time.
- Do not "fix" during a playtest unless asked; the log is the deliverable. Fixes follow the ninja-bug-scan skill.
- Stop the player when done: kill the `node player.js` process.
