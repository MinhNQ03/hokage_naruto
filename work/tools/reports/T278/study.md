# J278 — Học Raid đội + sự kiện XMAS của 2 game cùng gốc (phân tích, không code)

Nhánh: `task/J278-study` · Commit: chỉ `study.md` + 1 dòng `STATUS_LOG.md` · Không deploy, không sửa `work/client|server`.
Nguồn (chỉ đọc): `work/tools/reports/T278/src/` — `odyssey_raid.js` (Raid bản Odyssey), `shinobi_raid.js` (Raid bản ShinobiV2), `odyssey_xmas.js` (XMAS + đoạn gắn nút vào MainScene).

## Mốc tái hiện (chạy lại được)
```
wc -l src/*.js
  845 odyssey_raid.js | 1425 odyssey_xmas.js | 345 shinobi_raid.js   (2615 dòng)
grep -oE "sendPackage\([^)]{0,60}" src/*.js
  odyssey_raid: sendPackage(cmd,args) / (command,args) / ('GlobalLeaderboard',[kind]
  odyssey_xmas: sendPackage(command,params) x2 / ('XmasBossExit',[room.id]) / (command,[ticket.sign])
                / (command,[bm.signCode,!!bm.result,raw]) / ('XmasBossInfo',[])
  shinobi_raid: sendPackage(cmd,args)
```
Lệnh thật lấy từ tên biến `cmd|command` truyền vào `sendPackage`: RaidInfo, RaidCreate, RaidJoin, RaidSelect, RaidStart, RaidLeave, RaidReplay, GlobalLeaderboard; XmasGachaInfo/Spin/Exchange/Claim/Ranking, XmasBossInfo/Create/Join/Decline/Difficulty/Select/Ready/Start/Report/Replay/Exit.

## 1. Raid đội
### 1.1 Luồng người chơi
1. Mở màn: `RaidTeam.open()` tạo `RaidTeamView` (odyssey_raid.js:40) → gửi `RaidInfo` và poll 1 giây/lần (93-94).
2. Chưa có phòng: chọn boss (Đổi Boss, 4 mức), nhập mã 6 số | Tạo phòng `RaidCreate[bossId]` | Vào phòng `RaidJoin[code]` (119-123, bản vẽ lại 205-208).
3. Trong phòng: 5 ô thành viên, thấy mã phòng + tên boss; mỗi người bấm 1 ninja → `RaidSelect[heroId]` (131, 245); chủ phòng bấm `BẮT ĐẦU` → `RaidStart[]` (133, 228).
4. Server tính trận (`state='simulating'`), xong trả `room.state='replay'` + `playAt`; client tự xin `RaidReplay[]` (104) → tải `fightData` (JSON `{bm,maxframetime,result}`) → `RaidTeam.play()` chạy `ReplayScene` CHUNG (81-89).
5. Xem xong: overlay `CHIẾN THẮNG / CHƯA HẠ ĐƯỢC BOSS`, nút "Dữ liệu" (bảng sát thương từng ninja) và "Về phòng Raid" (57-77).
6. Bản ShinobiV2 thêm: chủ phòng mời thành viên ra (`RaidLeave[playerId,code,raidId]`, 241-248) và đánh tiếp lượt mới `RaidStart['reset',raidId]` (250-252).
### 1.2 Giao thức
| Lệnh (client gửi) | Tham số | Reply client đọc |
|---|---|---|
| `RaidInfo` | `[]` | `serverNow, keyCount, rules, bosses[], room` |
| `RaidCreate` | `[bossId]` | như trên (`room` mới) |
| `RaidJoin` | `[code]` | như trên |
| `RaidSelect` | `[heroId]` | như trên (`room.members[].heroId`) |
| `RaidStart` | `[]` (Shinobi: `['reset',raidId]`) | `room.state`, sau đó `playAt` |
| `RaidLeave` | `[]` (Shinobi: `[playerId,code,raidId]`) | như trên |
| `RaidReplay` | `[]` | `fightData, room{raidId,code,bossId,win,reward,rewardItemId,damage}` |
| `GlobalLeaderboard` | `[kind]` | `data` (BXH nạp/chung, odyssey_raid.js:586) |
- Trường `room`: `raidId, code, bossId, hostId, state(waiting|simulating|replay), members[{playerId,name,heroId}], rewardPreview, rewardItemId, win, reward, damage, playAt, nextReadyAt` (đọc ở 90-140, 228-232, 239-252).
- Bản Shinobi thêm cờ `d.roomActions` — mọi nút phá phòng/đánh tiếp chỉ bật khi server gửi `true` (237-239, 296, 308).
- Nghe/gửi: `EventDispatcher.shared().addListener(cmd, cb, this)` + `removeListenerByDelgate` sau mỗi reply, `Netty.shared().sendPackage(cmd,args)`; timeout `scheduleOnce` 12 giây (`RaidStart` 125 giây) (97-106).
- Đồng bộ giờ: `RaidTeam.offset = d.serverNow - (sent+Date.now())/2` (101) — mọi mốc `playAt/nextReadyAt` tính theo `Date.now()+offset`.
### 1.3 Luật suy ra từ client (chỉ điều code cho thấy)
- 2–5 người, mỗi người góp 1 ninja, 1 chìa khoá sắt/người/trận, "không giới hạn lượt/ngày" (chữ cứng 265-266; 5 ô 130-131).
- Thưởng theo độ khó 20/30/40/60 + `rewardItemId` (bảng `bossCatalog` 5-9; `rewardName` 2). Chia thưởng cho TỪNG thành viên: "Mỗi thành viên nhận …" (72) ⇒ server quyết mức chia, client chỉ hiện `room.reward`.
- Điều kiện bấm nút do server: `roomActions` + `state`/`nextReadyAt` (237-239). Số phòng tối đa, TTL phòng, phí chìa khoá trừ lúc nào, ai được kick: **server quyết, chưa rõ** (client không kiểm).
- Replay chung: ẩn nút tốc độ, `setSpeed(1)`, tua theo sự kiện từng 16ms tối đa 240 bước/khung để không lệch HP (48-70); sát thương đọc từ `replaydata.data.d[id].dmgTotal`, không suy từ HP hiện tại (20-29).
- Giới hạn 5 ninja/trang chọn và phân trang (129-131) là UI, không phải luật chơi.

## 2. XMAS — màn chọn
- Modal tự vẽ, scale `min(WINSIZE.w*.80/1000, WINSIZE.h*.89/640, 1)`, 2 thẻ `boss`/`gacha`, nút đóng `UiRes.button_close_up` (odyssey_xmas.js:3-35, 40-57).
- **Không gọi RPC nào**: chỉ mở `XmasBossTestView` / `XmasGachaTestView` (57-108). Đóng thì trả cờ cho chủ (`_closeCallback`), có chặn đóng khi đang mở view con (109-114).
- Chữ cứng "CHỌN CHẾ ĐỘ XMAS", "Tham gia sự kiện Giáng Sinh…" (22-23): không có đa ngôn ngữ.

## 3. XMAS — Gacha (1 vé = 1 lượt, quay x1/x10)
### 3.1 Luồng
Mở tab `spin` → `XmasGachaInfo[]` (487) → bấm `Quay x1`/`Quay x10` → `XmasGachaSpin[count, sequence, requestId]` (518-520) → máy quay chạy 2.1 giây rồi nhả kẹo, sau 1 giây hiện `showResults` (557-565). 4 tab: Quay Gacha / Tích Lũy / Đổi Thưởng / BXH Lượt quay (142).
### 3.2 Giao thức
| Lệnh | Tham số | Reply đọc |
|---|---|---|
| `XmasGachaInfo` | `[]` | `tickets, nextSequence, totalSpins, snowflakes, exchange{costAmount,rewardAmount}, nextExchangeSequence, milestones[], lastResult` (496-499) |
| `XmasGachaSpin` | `[count, sequence, requestId]` | `rewards[]` (hiện thẻ), `lastResult`, state mới |
| `XmasGachaExchange` | `[nextExchangeSequence, requestId]` | `exchangeReceipt\|exchange{costAmount,rewardAmount}`, `tickets` (456-470) |
| `XmasGachaClaim` | `[mốc n]` | state mới + `alreadyClaimed` (421-431) |
| `XmasGachaRanking` | `[]` | `rows[{rank,player_name,spins}], self{rank,spins}, rewards[5]{rank,goldKeys,rin}, otherRewards[0]{rankStart,rankEnd,goldKeys}` (261-321) |
- Idempotency tự chế: giữ nguyên `requestId` sau timeout, bắt bấm lại ĐÚNG `count` cũ mới gửi lại (517-520); exchange tương tự (459-461).
- Nghe/gửi: `rpc()` dùng `addListener(command)` + timeout 15 giây + `sendPackage` (475-482).
### 3.3 Luật suy ra
- Tỉ lệ CHỈ để hiển thị: `XmasGachaRewardPool` weight theo basis point 10000 = 100% — thể lực 3200 (32%), trục EXP 3000 (30%), bí ngô 1400 (14%), kẹo 1300 (13%), khoá bạc 1100 (11%) (126-132). Comment ghi rõ "Rewards are selected/committed by XmasGachaSpin, never by this UI" (124) ⇒ **roll ở server, chưa rõ server có đúng bảng này không**.
- Vé không mua bằng tiền: đổi `Bông Tuyết` (snowflake) theo `exchange.costAmount/rewardAmount` — giá do server (450-470).
- Mốc tích luỹ: `milestones[{n, rewards[]}]`, nhận 1 lần/ních (`alreadyClaimed`), chỉ nhận khi `totalSpins >= n` (421-431, 369-410).
- BXH: top 1–5 = Skin Rin + chìa (mặc định 250/200/150/100/50), top 6–50 = 50 chìa, đồng lượt ai đạt trước xếp trên, chốt mỗi 7 ngày, kỳ mới từ 0 (305-321). Kỳ/giờ chốt do server (`_rankingBoundaryPending`, 261-274).

## 4. XMAS — Boss Giáng sinh (tổ đội 3 người, tối đa 2 ninja/người)
### 4.1 Luồng
Sảnh boss: 4 độ khó, tổ đội 3 người, ô mời bạn bè, ô chọn ninja (n/2) (odyssey_xmas.js:684-766, 859). Chưa phòng → `Tạo phòng` `XmasBossCreate[]` (907) rồi `XmasBossDifficulty[i]` (699, 907-908). Mời: `XmasBossInvite[Number(name)]` (712). Người được mời thấy popup → `XmasBossJoin[roomId]` / `XmasBossDecline[roomId]` (999-1002). Mỗi người `Sẵn sàng` → `XmasBossReady[!ready, roomId, readyVersion, sign]` (956-965). Chủ phòng `XmasBossStart[startRequest]` (729-730). Trận chạy tự động cho cả 3 người; xong gửi `XmasBossReport[signCode, thắng?, raw replay]`, nhận `battleReceipt` (1246-1270). Rời phòng `XmasBossLeave[]` (974), đóng view gửi `XmasBossExit[room.id]` (1010-1012).
### 4.2 Giao thức
| Lệnh | Tham số | Reply đọc |
|---|---|---|
| `XmasBossInfo` | `[]` | `uid, serverTime, snapshotVersion, turns{count,nextAt}, room, invitations[], lastBattle` (902, 909-942) |
| `XmasBossCreate` / `Join` / `Leave` / `Decline` | `[]` / `[roomId]` / `[]` / `[roomId]` | snapshot như trên |
| `XmasBossDifficulty` | `[0..3]` | snapshot (`room.difficulty`) |
| `XmasBossInvite` | `[playerId]` | snapshot (`invitations`) |
| `XmasBossSelect` | `[heroId,...]` (≤2) | snapshot (`room.members[].heroes[]`) |
| `XmasBossReady` | `[ready, roomId, readyVersion, sign]` | snapshot |
| `XmasBossStart` | `[requestId]` (chuỗi ngẫu nhiên, chống bấm 2 lần) | snapshot (`room.battle`) |
| `XmasBossExit` | `[roomId]` | (không đọc) |
| `XmasBossReport` | `[signCode, !!result, raw]` | `battleReceipt` hoặc `room.battle.result` |
| `XmasBossReplay` | `[]` | `{battle, recording}` → `pako.inflate` → `ReplayScene` (1187-1206) |
- `room`: `id, leader, difficulty, readyVersion, members[{uid,name,ready,canReady,heroes[{hero_id}]}], boss{snowMin,snowMax,chapterId,statMultiplier,model,npc{hero_id,hero_quality,hero_level,isboss}}, battle{sign,result{won,amount}}` (909-942, 1207-1238).
- `applyInfo` từ chối reply cũ bằng `snapshotVersion` (tăng dần) và chặn nếu `uid` không khớp (909-916) — bài học chống race.
### 4.3 Luật suy ra
- 3 người/phòng, mỗi người ≤2 ninja, không được trùng ninja với đồng đội (859, 849; wrapper `XMAS_BOSS_UNIQUE_NINJAS_V1` 1015-1052); chỉ chủ phòng bấm bắt đầu (932).
- Lượt: `turns.count+'/2 lượt'` + đếm ngược `nextAt-serverTime` ⇒ 2 lượt, hồi theo giờ server (920-923). Thời gian hồi, giá/lượt: **server quyết, chưa rõ**.
- Độ khó → hệ số máu/sát thương: client CHỈ nhận 4 giá trị cố định — chapter 55096 (Khó) 2.5|4.5, chapter 55097 (Ác mộng) 2|3.6, khác ⇒ 1 (1219-1222); nhân `maxhp` + `physicDmg/magicDmg/physicDef/magicDef` (1223-1227).
- Cả phòng chạy CÙNG một trận: cùng `ticket.seed`, cùng boss model, client không chuyển quyền điều khiển khi có người thoát (1230-1238).
- Thưởng: `Bông Tuyết x snowMin–snowMax` (random trong khoảng, 928); thắng cộng `amount` (932) — công thức do server.
- Chống bấm lặp: `startRequest` id, `lastSign` chặn launch 2 lần (1209), `pendingReport` giữ báo cáo qua lần mở view sau (899-901).

## 5. XMAS — "thư thưởng" (inbox)
- Thực tế code KHÔNG có thư thưởng: `XmasBossInbox` (1274-1294) là node gắn ở MainScene, poll `XmasBossInfo` mỗi 6 giây, chỉ mở `XmasBossTestView` khi `invitations.length>0` và `XmasBossTestView.openViews===0` (1279-1283, đếm view ở 688/1005).
- Gắn vào scene: `XMAS_BOSS_INBOX_ATTACH_V1` trong `MainSceneLayer.onEnter` (1396-1400). ⇒ "thư thưởng" trong đề bài = lời mời vào phòng, không phải mail thưởng.

## 6. Trang trí sảnh Noel
- `LOBBY_MOUNTAIN_SNOW_V1` (652-682): bọc `MainSceneLayer.prototype.initBg` và `_applyNoelBuildingArt`, chỉ đổi texture núi sang `res/local-lobby-noel/mountain-snow-v1.png` (+ `setTextureRect`), tắt thì trả `scene_mountain.png`.
- Cờ bật/tắt là localStorage `'lobbyNoelTest' !== '0'` (674) — không có lệnh server, không có config.
- `XMAS_ITEMS_PRIVATE_V1` (630-650): nhét 2 item 11991/11992 vào `Config.item`, gỡ câu mô tả trùng (`intro===func ⇒ intro=''`), nạp `res/local-xmas-items/items.plist` trong `Config.initItem` + `MainSceneLayer.onEnter`.
- Nút XMAS gắn thẳng vào `menu_player` (1406-1420), `x += 105` để né nút khác.

## 7. Skin Rin Noel
- Chỉ tồn tại như PHẦN THƯỞNG BXH: chuỗi luật "Top 1–5: Skin Rin x1 và chìa khóa" (321) + icon `reward-rin` (310). Không có màn skin, không có WearSkin — server cấp vật phẩm, **cách mặc/chỉ số: chưa rõ**.
- Thứ gần nhất là khung avatar tuyết `IceWingAvatarFrame` (1296-1379): gắn trang trí vào item `#item_812` bằng cách monkey-patch `cc.Sprite.create`, `cc.Sprite.prototype.setSpriteFrame/initWithSpriteFrameName`, `Player.prototype.getFrame`, `NumUnit.initButtonUI` (1352-1388) — trang trí toàn cục theo tên file ảnh.

## 8. So với game mình (dẫn file của mình qua codebase-memory)
| Tính năng | Game mình đã có | Thiếu so với họ |
|---|---|---|
| Raid đội | client `work/client/src/MainScene.js` `RaidTeam` 3805, `RaidTeamView` 3896, `RaidHeroPicker` 4098; mock `work/server/handlers/z_seed_raid.js` (RaidInfo/Create/Join/Select/Start/Replay/Leave, `newRoom` 37-54) | `RaidStart`/`RaidReplay` trả lỗi ⇒ không có trận + `playAt` chung (ERROR_REPLAYDATA); không có kick `RaidLeave[playerId,code,raidId]`, không có `roomActions`/`nextReadyAt` (grep `roomActions` trong MainScene.js = 0); không chia thưởng theo thành viên, không bảng sát thương từng ninja |
| Boss guild | `work/server/handlers/zzz_guild_boss.js` GuildBossInfo/Rally/Rank/Rewards/Fight 15-23 + `work/server/guild_boss.js`; client `GuildBossEmbattleView.js`, `GuildBossPanels.js` (Rank 47-114, Rewards 117-184) | đánh 1 mình, không có phòng 3 người dùng chung 1 trận + seed |
| Boss liên server | `work/server/cs_boss.js` `startFight` 266-301 (chặn 00:00–08:00, chốt 21:30), `applyFight` 303-327; client `CrossBossMainView.js`, `CrossBossEmbattleView.js` | không có phòng mời bạn, không có ready/version chống race |
| Vòng quay | `work/server/handlers/zz_events.js` `Lucky` 414-454 (chọn theo `weight`, 1-10 lượt, trả giá gold/stone/item), `LuckyInfo` 393-402; đặc tả `work/docs/game_spec/lucky_wheel.md` | không có sequence+requestId chống mất kết quả, không có mốc tích luỹ, không BXH lượt quay, không đổi "tiền sự kiện" ra vé |
| Sự kiện theo mùa | client `work/client/src/modules/active/ActiveView.js` 5-1245; server `work/server/activity_store.js`, `events_schema.js`, `handlers/zz_events.js` | không có gói nội dung mùa (asset+config) tự bật/tắt như họ |
| Skin | `work/client/src/modules/ninjas/SkinView.js` 2-524 + `SkinRuleView.js`; API `SkinInfo/SkinUpgrade/SkinUnlock/SkinWear`, `server/data/hero_skins.json`, bonus + collect rank (work/tools/reports/T268_skin_design.md:60-71) | chưa có skin làm phần thưởng BXH; ngoại hình trong trận vẫn pha 2 |
| BXH chung | client `LeaderboardView` `MainScene.js` 3350-3705; server `work/server/handlers/zzz_leaderboard.js` `GetLeaderboard` 18-26 | không có BXH theo hoạt động (lượt quay/lượt đánh) — hiện là BXH lực chiến/nạp |
| Trang trí sảnh | không có (search `Noel` chỉ ra file T278) | toàn bộ trang trí sảnh theo mùa |

## 9. Điểm yếu UX/thiết kế của họ (thấy trong code)
1. Chữ Việt cứng trong code, không qua `LANSTR`/RuleVars: `'RAID BOSS · HỢI CHIẾN'`, `'Kaguya Hắc Hóa'`, `'CHỌN CHẾ ĐỘ XMAS'`, bảng luật BXH (odyssey_raid.js:106, 84; odyssey_xmas.js:22, 321).
2. View "test" để nguyên trong sản phẩm: `XmasSelectionTestView`, `XmasGachaTestView`, `XmasBossTestView`, comment "Private TEST only" (odyssey_xmas.js:3, 123-124, 133, 684).
3. Tỉ lệ gacha + mặc định thưởng BXH hardcode ở client (126-132; `defaults=[250,200,150,100,50]` ở 306) ⇒ lệch server là hiển thị sai.
4. Chống hack yếu: client tự gửi `signCode` + cờ thắng `!!bm.result` + raw replay (1246-1270); "kết quả" do client khai.
5. Số ma thuật rải rác: `chapterId 55096/55097`, `statMultiplier 2|2.5|3.6|4.5`, item `#item_812`, `11991/11992` (630-634, 1219-1222, 1356).
6. Monkey-patch toàn cục: `cc.Sprite.create`, `cc.Sprite.prototype.setSpriteFrame`, `Player.prototype.getFrame`, `MainSceneLayer.prototype.initBg` (654-682, 1352-1388) ⇒ rất dễ vỡ khi engine/nền tảng đổi; không có cờ tắt.
7. Poll thay vì push: RaidInfo 1 giây/lần, XmasBossInbox 6 giây/lần (odyssey_raid.js:94; odyssey_xmas.js:1276) — tốn pin/CPU, dễ thấy trễ trạng thái.
8. Phụ thuộc giờ máy: `Date.now()` + offset tự tính; nếu offset sai thì "chờ đồng đội" đếm sai (odyssey_raid.js:101, 57-65).

## Đề xuất cho game mình
1. **Trận đội do server tính 1 lần, client chỉ phát lại theo mốc chung.** Server lưu job sim + `fightData` + seed + `playAt`, chia thưởng theo sát thương từng ninja; client `ReplayScene` dùng chung, chỉ đếm lùi tới `playAt` (đừng để mỗi người tự bấm Start như họ). Lợi ích: hết lệch/không hack được kết quả, đúng chỗ mình đang kẹt `ERROR_REPLAYDATA`. Server: hàng đợi sim, lưu replay, trừ chìa khoá atomic, chia thưởng. Client: timeline + bảng sát thương. **M**. Rủi ro: replay 30 giây+ làm nghẽn WS, cần giới hạn kích thước + nén.
2. **Chìa khoá trừ theo NGƯỜI lúc trận bắt đầu, hoàn nếu sim lỗi** (họ trừ ở client-lúc-tạo-phòng bằng `keyCount>=1`). Lợi ích: không mất chìa khi phòng tan, không cần tin client. Server: 1 transaction + log; client: ẩn nút khi `keyCount<1`. **S**. Rủi ro: race 2 phòng cùng lúc ⇒ khoá theo nhân vật.
3. **Bảng tỉ lệ + thưởng lấy từ config/RuleVars, client chỉ HIỂN THỊ; chống trùng bằng `sequence + requestId`** (giữ nguyên requestId khi timeout, bắt bấm lại đúng nút). Lợi ích: một nguồn sự thật, không lệch như họ; không mất lượt khi rớt mạng. Server: `sequence` theo nhân vật + bảng weight trong config. Client: hiện % đọc từ reply. **S/M**. Rủi ro: config sửa giữa kỳ ⇒ phải version hoá bảng tỉ lệ.
4. **Sự kiện mùa là module đóng gói (asset + config + cờ bật/tắt), không monkey-patch.** Một nút XMAS trong sảnh mở hub (chọn → gacha/boss), toàn bộ chữ qua `LANSTR`, tắt bằng cờ server (khác họ dùng `localStorage` + patch `cc.Sprite.create`). Lợi ích: bật/tắt an toàn, không vỡ khi engine đổi, dễ tái dùng cho mùa sau. Server: bảng `events` + cờ. Client: 1 entry + view hub. **L**. Rủi ro: asset rơi rác, dễ phình gói; cần dọn theo cờ.
5. **"Thư thưởng" tách hẳn khỏi lời mời phòng.** Server có bảng mail (id, hạn, đã nhận) + push NOTIFY; client 1 màn inbox chung cho mọi sự kiện, hiện hạn nhận. Lợi ích: người chơi không mất quà khi offline; tránh kiểu "inbox" chỉ là poll lời mời như họ. Server: bảng mail + TTL. Client: badge + màn inbox. **M**. Rủi ro: spam NOTIFY ⇒ gộp theo ngày.

### Chưa làm / nghi ngờ
- Không xác định được phía server của họ (không có mã server): mọi mục ghi "server quyết, chưa rõ" ở trên là do thiếu nguồn, không phải suy đoán.
- `XmasBossReady` tham số thứ 3 `readyVersion` và thứ 4 `sign` được client gửi nhưng client không tự kiểm — chưa rõ server dùng để chống replay hay để đồng bộ.
- Ảnh/atlas `res/local-lobby-noel/*` không nằm trong thư mục nguồn ⇒ không kiểm được tên frame có đúng thật.
