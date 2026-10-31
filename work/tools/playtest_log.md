# Playtest log — Shinobi Saga local build

Session: fresh account (mock restarted), real clicks via `tools/player.js`. Screenshots in `tools/playtest/`.

| # | Screen | Steps to reproduce | Expected | Actual | Severity | Screenshot |
|---|---|---|---|---|---|---|
| 1 | Battle (map 1 stage 1) | Map → stage 1 "Muốn Làm Hokage" → start → pick 5 lv100 ninjas → fight | Our ninjas appear and fight; easy win | Instant "Thất bại" at wave 1/3, our ninjas never appear, toast "Illegal data" (anti-cheat `checkCheat()` in `battle/BattleManager.js:652` rejects our units; likely NaN stats, see #3) | blocker | playtest/10_fight_start.png |
| 2 | Daily sign-in popup | Main → "Điểm danh" | Calendar of rewards, sign today | Grid empty, "Đang load......" forever; the X close button does nothing (loading layer swallows touches) → soft-lock, only a page reload escapes | blocker | playtest/30_signin_wait.png, playtest/32_close_retry.png |
| 3 | Ninja detail → Kỹ năng | Main → menu V → Ninja → Sai → Kỹ năng | Skill points number, combat power number | "Điểm kỹ năng: NaN (NaN:NaN)", "Chiến lực: NaN" | major | playtest/18_skills.png |
| 4 | Ninja detail → Kỹ năng | Click + on a Lv.10 skill | Skill goes to Lv.11 and costs gold | Skill drops to Lv.1 (cost shows 500) | major | playtest/19_skill_up.png |
| 5 | Shop Bí Kíp (boxes) | Buy Thiên đường 1x and 10x | Gold display decreases by 10,000 / 90,000 | Client gold stays 999,999,999 (server did deduct: 999,889,999). Currency HUD never updates after purchases | major | playtest/27_dongluc.png |
| 6 | Shop Bí Kíp → Động lực | Buy Động lực 1x (price 200 diamonds) | 200 diamonds spent | Server charged 10,000 gold instead; diamonds untouched | major | playtest/28_dongluc_buy1.png |
| 7 | Bag → Tiêu hao | Main → menu V → Túi → Tiêu hao | Consumables (EXP books, stamina) to use | Tab empty; level-up popup also shows 0 of every EXP book, so item use and hero leveling by books cannot be played | major | playtest/22_bag_consumable.png, playtest/17_levelup.png |
| 8 | Shop Bí Kíp | Buy 10x Thiên đường; Động lực 1x | Varied rewards | All 11 rewards are the same item "Biến Thân" (both boxes share one drop pool) | minor | playtest/26_buy10.png |
| 9 | Story map | Open map 1 | Locked stages grayed | Locked stages look identical to the open one (only a toast "Ải trước chưa vượt qua" on click) | minor | playtest/05_map.png |
| 10 | Server select | After login | Server name readable | "Local Test Server" overlaps "Đổi server" | minor | playtest/03_login_click.png |
| 11 | Main HUD | Any screen | Full numbers | Gold/diamond show "999,999,99" (last digit cut off) | minor | playtest/04_enter.png |
| 12 | Main village | Top icons | RAID BOSS icon | Plain brown circle, icon image missing | minor | playtest/04_enter.png |
| 13 | Ninja detail | Open any ninja | Clean UI | Raw English text "equip" over the left arrow button | minor | playtest/16_hero_detail.png |
| 14 | Ninja → Kỹ năng | Skill tab header | Readable | "NaN:NaN" overlaps "Được 1 điểm kỹ năng" | minor | playtest/19_skill_up.png |
| 15 | Ninja → Tăng cấp | Level-up popup | Button label fits | "Tăng Cấp Nhanh" overflows its button | minor | playtest/17_levelup.png |
| 16 | Story map → map 1 → Ải 1 (lineup) | New account (mock restarted) → play the intro tutorial battle → village → Cốt Truyện → Ải 1 → Nhấp bắt đầu | Choose ninja then the crossed-swords button starts the fight | Account has only 3 ninja and the lineup shows 2 empty slots; the crossed-swords button does not react (8 clicks at 5 positions around x≈992,y≈571, `server.log` shows no `BeforeFight`). While the guide bubble is up, taps outside the guided target (Điểm danh, chat, gold "+") do nothing, so the fresh account cannot leave the tutorial — blocks T1c3's 3-command playtest | blocker | playtest/t1c3r_33_lineup2.png, playtest/t1c3r_34_lineup3.png |

## Played OK
- Login: empty account shows "Nhập tài khoản 4-12 ký tự"; typed account/password and logged in; server list → "Vào game".
- Main village loads with labels in Vietnamese; function menu (V) opens Ninja/Túi/Bạn/Thành tựu/Nhiệm vụ.
- Story map opens on map 1 "Làng Lá" with an empty star bar and the pointer on stage 1 (fresh start correct).
- Stage info panel: name, story text, stamina cost x6, 50/50 tries, enemy lineup, drops.
- Lineup screen: pick 5 ninjas, auto arrangement into slots.
- Clicking a locked stage shows "Ải trước chưa vượt qua".
- Defeat costs no stamina (999 unchanged).
- Ninja list and detail (story, attributes radar), level-up popup with stats.
- Bag "Toàn bộ" lists items.
- Shop Bí Kíp: Thiên đường 1x and 10x reward popups; Động lực 1x popup.

## Fix status (2026-10-30)
Root causes were mostly in the mock server; `client/src` differs from the IPA source only in 4 files
(local server IP, web-only shader guard, locked-stage tint, RAID/Battle Pass icons below).
Fresh accounts now start like the real game (config `INIT_*`: Lv.1, VIP 8, 1,000,000 gold, 10,000 diamonds,
60 stamina, Rock Lee + 6 starter jutsu) and the story intro + tutorial (guide steps 0→12) run again.
`MOCK_ADMIN=1 node index.js` keeps the old seeded admin profile.

| # | Status | Fix |
|---|---|---|
| 1 | fixed | Hero records had no computed stats (hp/atk/def/mp/mp_def/cri/mp_cri) → units NaN → anti-cheat. `state.js refreshStats` |
| 2 | fixed (verify) | `Time` returned a bare number; client reads `data.time` → server clock NaN (calendar, skill timer). |
| 3 | fixed | same `Time` root cause; skill points now real (`zz_hero.js SkillUpgradeInfo`) |
| 4 | fixed | `UpgradeSkill` was a stub returning Lv.1; now +1 level, gold price from `skill_level`, cap by hero level |
| 5 | fixed (re-verified 2026-10-31) | lần sửa đầu chưa đủ: push phẳng nhưng vẫn đẩy `PlayerAttr` **trước** reply `PlayerInfo` → client mở `TeamLevelUpView` với `last_lv=0` và exception; `BuyGoods2` (mua vàng/KC) chỉ trừ mà không trao. Nay: `index.js` chờ `PlayerInfo` mới đẩy, `zzz_shop.js` trao đúng config (vàng/thể lực/điểm kỹ năng/lượt + bộ đếm lượt mua), `delta_audit` + playtest HUD xác nhận (vàng 991.500 → 1.001.500 khi mua bằng KC) |
| 6 | fixed | `BuyBox` ignored the box type; now per box config (Động lực = 200 diamonds, 10x = 1800) |
| 7 | fixed | bag rewards (drops, boxes, events) now land in the bag; consumables appear once obtained |
| 8 | fixed | each box uses its own `box_drop` pool; first free draws give Tenten / Naruto as in the real tutorial |
| 9 | fixed | web overlay of a darkened stage image (native uses a gray-shader copy) |
| 10 | fixed | server name shortened to "S1 Làng Lá" |
| 11 | original | real game also cuts long numbers (user's iOS screenshot shows "35,990,50("); fresh balances fit |
| 12 | fixed | RAID icon used ClippingNode, which canvas mode cannot draw; canvas now draws the portrait directly |
| 13 | original | "equip" is part of the game's own `tool_page.png` art (ninja tool button) |
| 14 | fixed | NaN from `Time` (see #3) |
| 15 | open | label length in the Vietnamese translation; cosmetic |
| new | fixed | Battle Pass badge scaled to Infinity when its PNG was not loaded yet → giant "BATTLE PASS" over the village |
| new | fixed | hero level cap: max(HERO_UPGRADE_LIMIT=10, team level), as the client UpgradeView (tutorial equip step needs Lv.2) |
| new | fixed | first 3-star clear pays gold x3 (client already announced it) |
| new | original | `res/deadSound/dead_15201/15212.*` missing in the IPA too (silent monster death) |
