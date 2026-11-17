# T279 — "Hợp Kích Boss" (boss đội mới) — thiết kế

Nguồn học: T278/study.md (Raid đội ShinobiV2/Odyssey + Boss XMAS Odyssey). Lấy Ý TƯỞNG, làm theo hạ tầng của mình,
không chép tên/hình. Thay thế hẳn icon "RAID BOSS" cũ (MainScene.js `RaidTeam.installEventEntry` + mock
`z_seed_raid.js` không đánh được — ERROR_REPLAYDATA).

## 1. Lấy gì từ đâu, sửa gì
| Ý tưởng | Nguồn | Mình làm hơn |
|---|---|---|
| Phòng mã 6 số, tạo/vào bằng mã, 1 trận chung | Raid | + mời bạn/guild/công khai/ghép nhanh; đẩy tin (push) thay poll 1 giây |
| Mời → popup Vào/Từ chối ở mọi màn | XMAS (poll 6 s) | push tức thì qua `admin_notify.sendTo`; hết hạn 60 s; offline ⇒ tab "Lời mời" |
| Sẵn sàng + chủ phòng bắt đầu, chống bấm 2 lần (requestId, version) | XMAS | server giữ `roomVersion`; reply cũ bị bỏ |
| Server tính trận 1 lần, mọi người xem cùng `playAt` | Raid | dùng `battle/pool.simulate` sẵn có (đã ra `fightData` cho ReplayScene) — KHÔNG để client khai thắng (lỗi XMAS) |
| Bảng sát thương từng ninja | Raid | + phần trăm đóng góp, MVP, thanh máu boss đã phá |
| Độ khó 4 mức nhân chỉ số boss | cả 2 (số ma thuật trong client) | bảng tunable server, client chỉ hiển thị |
| BXH theo hoạt động, chốt tuần | XMAS gacha | BXH tổng sát thương tuần, thưởng qua thư |
| Lượt có hồi theo giờ | XMAS (2 lượt) | lượt NHẬN THƯỞNG/ngày; đi giúp không giới hạn (thưởng giúp nhỏ) ⇒ luôn có người vào phòng |

## 2. Luồng người chơi
1. Làng → icon "Hợp Kích" (dải sự kiện, chỗ RAID BOSS cũ), mở từ cấp đội `coboss.open_lv`.
2. HUB (4 tab): **Boss** (boss tuần: hình động, tên, kỹ năng nổi bật, "ninja cường hoá tuần", 4 độ khó + thưởng xem trước,
   lượt còn lại) · **Phòng** (danh sách phòng công khai cùng độ khó, ô nhập mã, nút Ghép nhanh) · **Lời mời** (đang chờ, đã hết hạn) ·
   **BXH** (tuần này / tuần trước, thưởng hạng). Nút ? = luật (RuleVars).
3. Tạo phòng (chọn độ khó, Công khai/Riêng) → PHÒNG: mã phòng to + nút Sao chép · 3 ghế thành viên (chủ có vương miện) ·
   mỗi ghế hiện ninja đã chọn + lực chiến · nút **Mời bạn** (danh sách bạn, online lên đầu, chấm xanh) · **Mời guild**
   (đẩy lời mời cho mọi thành viên guild online + 1 dòng chat guild có mã phòng) · **Chọn ninja** · **Sẵn sàng** · chủ: đổi độ khó,
   mời ra, **Bắt đầu** (sáng khi mọi người sẵn sàng; đủ người + tất cả sẵn sàng ⇒ tự đếm 5 giây rồi bắt đầu).
4. Người được mời (đang ở bất kỳ màn nào trừ trong trận): popup trượt xuống "A mời bạn đánh [Boss] – [Độ khó]  Vào | Từ chối" (60 s).
   Bấm Vào ⇒ mở thẳng phòng. Đang trong trận ⇒ xếp hàng, hiện sau trận.
5. Bắt đầu ⇒ server trừ lượt từng người (nguyên tử), tính trận, gửi `CoBossBattle{playAt}` cho cả phòng ⇒ mọi người cùng xem
   (đếm ngược "Bắt đầu sau 3"), được bấm Bỏ qua để xem kết quả ngay (trận đã chốt ở server, thoát không mất gì).
6. KẾT QUẢ: Thắng/Chưa hạ · thanh máu boss % đã phá · bảng sát thương (người → ninja, %), MVP · thưởng của TỪNG người ·
   nút "Đánh tiếp" (giữ phòng, mọi người bấm sẵn sàng lại) / "Về phòng" / "Rời phòng". Rớt mạng ⇒ thưởng vẫn vào (thư nếu offline).

## 3. Luật (mọi số = tunable `coboss.*`, chữ luật qua RuleVars — t181)
- Phòng: 1–3 người (`coboss.room_size`=3). Tổng ô ninja của phòng = `coboss.slots`=5 (giới hạn đội hình trận —
  JOB PHẢI KIỂM số ô tối đa của engine, ghi nguồn): 1 người 5 ô; 2 người 3+2; 3 người 2+2+1 (chủ chọn trước). Không trùng ninja trong phòng.
- Lượt nhận thưởng `coboss.daily_reward`=3/ngày, reset 05:00 như các chế độ khác. Hết lượt vẫn vào đánh "trợ giúp":
  thưởng giúp `coboss.help_reward_*` (nhỏ), tối đa `coboss.help_daily`=10.
- Boss tuần: xoay theo `coboss.boss_rotation` (danh sách boss NPC đã có trong ConfigData — dùng mẫu boss có sẵn, ví dụ
  Kaguya 17001 + vĩ thú như Raid cũ / boss guild). 4 độ khó: hệ số máu/công `coboss.diff_hp/atk` [1, 2, 3.5, 6]
  (Claude chỉnh trên đội hình thật — memory balance-real-data). Mở độ khó k khi đã thắng k-1 (theo người).
- "Ninja cường hoá tuần" `coboss.week_heroes` (6–9 id) +`coboss.week_bonus_pct`=20% sát thương ⇒ đổi meta mỗi tuần.
- Thắng = hạ boss trong thời gian trận. Thua vẫn có thưởng theo % máu đã phá (≥ 10% mới có).
- Thưởng mỗi người = gốc(độ khó) × (0.6 + 0.4 × tỉ lệ đóng góp × số người) chặn [0.6, 1.4] ⇒ người yếu vẫn đáng đi, người gánh được hơn.
  Lần đầu thắng mỗi độ khó: thưởng thêm. MVP +10%. Gốc dùng rương/vật phẩm CÓ SẴN (Claude chọn id + cân theo kinh tế thật).
- BXH tuần: tổng sát thương tốt nhất mỗi độ khó quy điểm; top 1–3/4–10/11–50 nhận thưởng thư lúc chốt (CN 22:00).
- Chống lạm dụng: mời tối đa 1 lần/người/30 s; phòng không hoạt động 10 phút tự giải tán; mỗi người chỉ ở 1 phòng.

## 4. Giao thức (server `work/server/coboss.js` + `handlers/zzz_coboss.js`; push qua `admin_notify.sendTo`)
| Lệnh | Tham số | Reply / push |
|---|---|---|
| CoBossInfo | [] | `{now, lv, turns{left,help}, week{boss, heroes, endsAt}, diffs[{id,unlocked,reward}], room, invites[]}` |
| CoBossCreate | [diff, public 0/1] | snapshot (`room`) |
| CoBossJoin | [code] | snapshot; push `CoBossRoom` cho cả phòng |
| CoBossQuick | [diff] | vào phòng công khai còn chỗ hoặc tạo mới |
| CoBossList | [diff] | `rooms[{code, host, members, diff}]` |
| CoBossInvite | [kind 'friend'\|'guild', targetId?] | `{sent}`; push `CoBossInvited{code, from, boss, diff, expireAt}` |
| CoBossDecline | [code] | — |
| CoBossSelect | [heroIds...] | snapshot (kiểm ô, trùng, ninja đang bận) |
| CoBossReady | [0/1, roomVersion] | snapshot |
| CoBossSetDiff / CoBossKick / CoBossLeave | [diff] / [pid] / [] | snapshot |
| CoBossStart | [requestId] | push `CoBossBattle{battleId, playAt, fightData}` cho cả phòng |
| CoBossResult | [battleId] | `{win, bossHpPct, rows[{pid,name,heroes[{id,dmg}],dmg,pct,mvp}], rewards[pid]:[…]}` |
| CoBossRank | [week 0/-1] | `rows, self, rewards` |
- Mọi snapshot có `roomVersion`; client bỏ snapshot cũ hơn bản đang giữ.
- Phòng ở RAM theo server (`server_store.forServer`), không lưu DB; lượt/ngày + đã thắng độ khó + BXH lưu misc/bảng như các chế độ khác.
- Trận: `battle/pool.simulate({atk: bản ghi ninja các thành viên (hero_snapshot + withFriendship), def: boss × hệ số})`;
  sát thương từng ninja đọc từ replay (`d[id].dmgTotal` như Raid) — lưu `fightData` để người vào muộn/xem lại.

## 5. Client (ES5, `work/client/src/modules/coboss/`)
CoBossHub.js · CoBossRoom.js · CoBossInvitePopup.js (gắn toàn cục ở MainScene onEnter, nghe push) · CoBossInviteFriend.js ·
CoBossResult.js · CoBossRank.js · CoBossRule.js. Phát trận bằng ReplayScene có sẵn (như xem lại Đấu trường).
Dùng khung/ảnh sẵn có (ninjia_bg, tool_item_bg, head_*, armature boss) + hiệu ứng: ghế sáng khi sẵn sàng, mã phòng nhấp nháy khi
mới tạo, popup mời trượt xuống + thanh đếm 60 s, kết quả: thanh máu boss chạy, bảng sát thương mọc dần, MVP có vương miện.
Gỡ icon RAID BOSS cũ (để 1 lối vào duy nhất). Chữ tiếng Việt, luật từ RuleVars.

## 6. Chia việc + kiểm
- J279a SERVER: coboss.js + handlers + tunables + RuleVars + t279_coboss.js (WebSocket NHIỀU tài khoản: tạo/vào mã/ghép nhanh,
  mời bạn+guild nhận push, từ chối/hết hạn, chọn ô 5/3+2/2+2+1, trùng ninja, sẵn sàng/version cũ, bắt đầu ⇒ cả 3 nhận CoBossBattle
  cùng playAt, sát thương cộng đúng, thưởng theo công thức + lượt trừ đúng + trợ giúp, rớt mạng ⇒ thư, BXH chốt tuần, tài khoản cũ).
- J279b CLIENT: 7 view + popup mời + click kiểm 2 trình duyệt (slot A tạo phòng mời, slot B nhận popup bấm Vào) + bot WS người thứ 3,
  đánh 1 trận, xem kết quả; ảnh từng bước; so ảnh trước/sau dải icon làng.
- Claude: duyệt thiết kế với người dùng → chỉnh số thưởng/hệ số trên dữ liệu thật → review + click → hotfix + update.sh.

## 7. Đại đội (J279e — làm SAU khi Tiểu đội chạy ổn; người dùng đồng ý 16/11 "phối hợp lý nhất, hay nhất")
- Phòng 4–5 người = Đại đội: 2 ĐỢT liên tiếp, mỗi đợt 5 ô (engine trần 5/phe), mỗi người 2 ninja tự xếp vào đợt 1/2;
  máu boss GIỮ qua đợt (như Tranh Bá giữ máu, tools/sim/real_tb_run.js), boss máu ≈ ×1,8 Tiểu đội cùng mức, đợt 2 "cuồng nộ"
  (công tăng khi máu < 50%) — số chốt bằng sim đội thật như J279d.
- Mở từ mức 2; thưởng +20%/người; BXH riêng "Đại đội"; tem Đại đội. Client: 5 ghế + bảng chia đợt (kéo ninja vào Đợt 1/Đợt 2), phát 2 replay nối nhau, kết quả gộp 2 đợt.
- Lý do: phòng 5 người góp 10 ninja THẬT ⇒ boss mạnh hơn là công bằng; thêm chiến thuật xếp đợt; hoạt động cho cả guild (nút Mời guild).

## 3b. Chìa sắt — vé vào trận nhận thưởng (J279d, chốt 17/11)

Học từ **Ninja Odyssey** và **Shinobi v2** (`~/Downloads/waydroid_games/extract/{odyssey_raid.js,shinobi_raid.js}`):
hai bản đó hiển thị *"Chìa khóa sắt: N · Không giới hạn lượt/ngày"* và **disable nút TẠO/VÀO khi `keyCount < 1`**
⇒ mỗi lượt tốn 1 chìa, không giới hạn lượt/ngày. Bản mình giữ tinh thần đó nhưng KHÔNG để phòng trống:

| Điều | Số / nguồn |
|---|---|
| Vật phẩm | **10410 "Chìa sắt"** (có sẵn trong ConfigData — không thêm item mới, không sửa ConfigData) |
| Giá 1 trận nhận thưởng | `coboss.key_cost` = **1** (admin chỉnh 1..5000) |
| Miễn phí mỗi ngày | `coboss.daily_reward` = **3 chìa/ngày** (đếm theo ngày, KHÔNG ghi túi; reset 05:00) |
| Chìa trong túi | cộng thêm vào hạn mức: mua/tặng/giftcode/admin/quà BXH |
| Không có chìa | vẫn vào đánh **Trợ giúp** (miễn phí), tối đa `coboss.help_daily` = **10 lượt/ngày**, thưởng nhỏ |
| Kiếm chìa | 3 free/ngày · cứ `coboss.key_help_every` = **3 lượt trợ giúp** → +1 chìa · thắng lần đầu mỗi độ khó +`coboss.key_first_clear` = **1** · **BXH tuần**: top 1–3 +5, 4–10 +3, 11–50 +1 · giftcode/admin |
| Trừ lúc nào | **khi bắt đầu trận** (nguyên tử, mỗi thành viên), hoàn nếu mô phỏng lỗi |
| Chống lạm dụng | mỗi người 1 phòng, trùng ninja bị chặn, help_daily chặn farm trợ giúp, chìa không âm |

Vì sao không bán chìa trong shop ngay: shop cần `ConfigData` (không đi qua cập nhật nóng) ⇒ giai đoạn này
phát chìa qua **daily / trợ giúp / first-clear / BXH / giftcode / admin**; muốn thêm gói shop thì mở job riêng
kèm build mới.

Luồng: mở Hub thấy `Chìa sắt: N (túi X + Y miễn phí hôm nay)`; bấm thẻ độ khó tạo phòng → Bắt đầu:
đủ chìa = trận thưởng (−1 chìa), không đủ = trận trợ giúp (0 chìa, thưởng nhỏ). Kết quả ghi rõ dòng nào
"trợ giúp (không tốn chìa)".
