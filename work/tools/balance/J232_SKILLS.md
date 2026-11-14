# J232 — hiện trạng và quyết định Kabuto / Kimimaro
Nguồn trước vá: ConfigData.json bảng hero 10280/10140 và skill đúng các id dưới; nguồn sau: server/balance_patch.json. Không sửa ConfigData hay engine.
Quy ước mỗi V = `effect:type:base:inc:rat:rat_inc`; V không có effect vẫn có thể là tham số triệu hồi. `time` và `time_inc` tính ms. Target = `arng / target_point / target_range`.
## Hiện trạng trước vá
| Ninja / skill | id | V1 | V2 | V3 | time (+inc) | target | Mô tả hiện tại / lệch đặc tả |
|---|---:|---|---|---|---|---|---|
| Kimimaro Sawarabi | 20141 | 2:0:100:4:1:0 | 5:0:0:0:1:0 | 39:0:0:0:1:0 | 2000+0 | 9/300/0 | Chakra cố định; choáng 2s |
| Sawarabi+ | 30141 | 2:0:300:4:1:0 | 5:0:0:0:1:0 | 39:0:0:0:1:0 | 4000+0 | 9/300/0 | Chakra cố định, choáng 4s; không phải 216,9% vật lý |
| Tessenka | 20142 | 2:0:20:11:1:0 | 5:0:0:0:1:0 | 0:0:0:0:0:0 | 5000+0 | 1/150/0 | Chakra cố định; choáng 5s |
| Tessenka+ | 30142 | 2:0:320:11:1:0 | 5:0:0:0:1:0 | 0:0:0:0:0:0 | 5000+0 | 1/150/0 | Chakra cố định thay vì vật lý % |
| Karamatsu | 20143 | 2:0:176:9:1:0 | 0:0:0:0:0:0 | 0:0:0:0:0:0 | 0+0 | 4/150/0 | Chakra cố định, không choáng |
| Karamatsu+ | 30143 | 2:0:476:9:1:0 | 0:0:0:0:0:0 | 0:0:0:0:0:0 | 0+0 | 4/150/0 | Chakra cố định, thiếu choáng |
| Shikotsumyaku | 20144 | 8:0:300:15:1:0 | 3:0:1500:150:1:0 | 0:0:0:0:0:0 | 0+0 | 13/0/0 | Bản thân, HP và thủ tăng theo cấp |
| Shikotsumyaku+ | 30144 | 8:0:300:15:1:0 | 3:0:1500:150:1:0 | 0:0:0:0:0:0 | 0+0 | 10/0/0 | THẬT SỰ toàn đội; mô tả chưa ghi đối tượng |
| Chi no Juin | 20145 | 1:1:1.155:.005:1:0 | 5:0:0:0:1:0 | 0:0:0:0:0:0 | 2000+0 | 16/200/200 | Text nói 1s nhưng data 2s; thiếu giảm thủ |
| Chi no Juin+ | 30145 | 1:1:1.355:.005:1:0 | 5:0:0:0:1:0 | 0:0:0:0:0:0 | 4000+0 | 16/200/200 | Text nói 1s nhưng data 4s; thiếu giảm thủ |
| Kabuto Nehanshouja | 20281 | 42:0:0:0:1:0 | 9:0:-150:-3.5:1:0 | 0:0:0:0:0:0 | 6000+0 | 9/800/0 | Ngủ 6s, giảm thủ chakra tăng theo cấp |
| Nehanshouja+ | 30281 | 42:0:0:0:1:0 | 9:0:-150:-3.5:1:0 | 0:0:0:0:0:0 | 7000+0 | 9/800/0 | Text 6s, data 7s; thiếu -1500/-1665 |
| Gọi Edo Tensei | 20282 | 18:0:15261:1:1:0 | 0:1:.134:.004:0:0 | 0:0:0:0:0:0 | 0+0 | 13/500/0 | var_1_up=.134,var_2_up=.004; không phải 90% |
| Gọi Edo Tensei+ | 30282 | 18:0:15261:1:1:0 | 0:1:.234:.004:0:0 | 0:0:0:0:0:0 | 0+0 | 13/325/0 | var_1_up=.234,var_2_up=.004; không phải 105% |
| Dao Chakra | 20283 | 2:0:286:14:1:0 | 0:0:0:0:0:0 | 0:0:0:0:0:0 | 0+0 | 4/325/0 | Sát thương cố định, thiếu trừ chakra |
| Dao Chakra+ | 30283 | 2:0:686:14:1:0 | 0:0:0:0:0:0 | 0:0:0:0:0:0 | 0+0 | 4/325/0 | Sát thương cố định, thiếu trừ chakra |
| Inyushoumetsu | 20284 | 31:1:1:0:.05:.005 | 0:0:0:0:0:0 | 0:0:0:0:0:0 | 0+0 | 13/0/0 | Xác suất 5% +0,5%/cấp |
| Inyushoumetsu+ | 30284 | 31:1:1:0:.1:.005 | 0:0:0:0:0:0 | 0:0:0:0:0:0 | 0+0 | 13/0/0 | Xác suất 10% +0,5%/cấp, không phải 36/42% |
| Senpo-Hakugeki | 20285 | 2:1:.91:.01:1:0 | 42:0:0:0:1:0 | 0:0:0:0:0:0 | 1550+50 | 16/325/200 | Text tiếng Anh; thiếu trừ chakra |
| Senpo-Hakugeki+ | 30285 | 2:1:1.11:.01:1:0 | 42:0:0:0:1:0 | 0:0:0:0:0:0 | 1550+50 | 16/325/200 | Thiếu trừ chakra; thời gian tăng theo cấp |
## Số sau vá (chỉ hàng “+”)
| Skill | Dưới mốc / tại mốc trở lên | Thay đổi chung |
|---|---|---|
| 30281 TT1 q13 | -1500/7s → -1665/8s | Ngủ + giảm thủ chakra toàn địch, không tăng theo cấp |
| 30282 TT2 q14 | 90% → 105% | Zetsu cấp chiêu; hệ số không tăng theo cấp, thêm vào chỉ số nền của Zetsu theo engine |
| 30283 VQ1 q15 | 140%, -10 chakra → 160% +1%/cấp, -20 chakra | Chakra hàng thẳng, effect20 âm chỉ giảm chakra, không hút về Kabuto |
| 30284 VQ2 q16 | 36% → 42% | Chuyển toàn bộ sát thương thành hồi phục, xác suất không tăng theo cấp |
| 30285 VQ3 q17 | 160%, -25 chakra → 180% +1%/cấp, -50 chakra | Ngủ cố định 3,5s, khu vực |
| 30141 TT1 q13 | Choáng 4s → 6s | Vật lý toàn địch 120% +0,5%/cấp; vẫn có hất tung |
| 30142 TT2 q14 | 160% → 180% +1%/cấp | Vật lý một địch; choáng 5s |
| 30143 VQ1 q15 | 140%/0,5s → 160% +1%/cấp /1s | Vật lý hàng thẳng |
| 30144 (không có phần sau mốc) | Bản thân 1500 thủ +10000 HP, không tăng theo cấp | arng10→13; không thêm gate riêng |
| 30145 VQ3 q17 | 160%/3s → 180% +1%/cấp /5s | Vật lý khu vực, choáng và giảm 20% thủ vật lý cùng thời gian |
## Lý do và giới hạn
- Sawarabi đề xuất hạ từ 216,9% xuống 120% +0,5%/cấp: cấp 80 =159,5%, thấp hơn ulti toàn địch Madara 6P 30701 =190% (1,11+0,01×79). Madara có choáng 3s; Kimimaro có choáng 6s và hất tung nên dùng hệ số thấp hơn. `dam_times=3` của Madara chia tổng sát thương, không được nhân ba khi so.
- Shikotsumyaku+ gốc arng10 là toàn đội thật (`BattleAI.getTargets` 338–342: target=unit, targetAppend=friends). Lv40 gốc cho mỗi người 885 thủ/7350 HP, đội5 tổng 4425 thủ/36750 HP. Nếu dùng đặc tả toàn đội 1500/10000: tổng 7500 thủ/50000 HP; tự thân giảm phần cộng 80%, giữ vai trò đỡ đòn. So tự thân Taijutsu+30074 lv40=8000HP/395thủ, Rối Hóa+30154=1975HP/1980thủ; phương án1500/10000 mạnh nhưng đổi từ hỗ trợ cả đội sang đỡ đòn.
- Skill.getSkillIntro (baseModel/Skill.js:76) đọc intro2, không có trường des trong ConfigSkill. sync_patch chép mọi trường nên intro/intro2/intro3 đã đổi cùng số; các token var/time hiện theo cấp và gate.
- Hero.initReplaceSkill (Hero.js:484) dùng `k < this.quality.quality`: thực tế ô+ tự nhiên từ q13..17; gate bảo vệ bản ghi mang sẵn+ dưới mốc. Mốc TT/VQ theo người dùng J232, thay cho ghi chú cũ chưa xác định.
- Không làm được bằng dữ liệu: kéo dài HẤT TUNG từ800ms tới6s (engine runtime xác nhận PUSHSTIFFTIME=800). BattleActionGenerater.countSkillEffectByAction:2447–2448 đặt `target.pushstiffpoint = timepoint + PUSHSTIFFTIME;`, không đọc time. Chỉ choáng tăng lên6s; mô tả không hứa thời gian bay.
- Hiệu ứng dùng sẵn: 1 vật lý,2 chakra,3 HP,5 choáng,8 thủ vật lý,9 thủ chakra,18 triệu hồi,20 năng lượng (âm=giảm),31 sát thương→hồi phục,39 hất tung,42 ngủ (ConfigSkill.js:59–100).
- Triệu hồi dùng `MonsterUnitGenerater.gen(id,inc,skillLevel)` rồi cộng actor×hệ số (`BattleActionGenerater.js:2842–2855`); 105% là phần kế thừa cộng thêm, không thay tổng chỉ số Zetsu bằng105%.
### Giới hạn phép đo ulti trước đây
Bản vá3 dùng Naruto10810 vs Minato10820 để suy luận sim không kích hoạt ulti. Harness J232 lặp phép thử baseline với cùng seed, n20, nhân5 hệ số30811: win0%, frames2647,5 và HP3,9151% không đổi, nhưng bộ đếm cho thấy Naruto chưa từng đầy chakra/cast30811; Minato có19 cast30821 và175 lần xử lý từng effect lên target thật. Nhân hệ số một skill chưa được kích hoạt không chứng minh lỗi toàn cục của simulator. Kabuto30281 và Kimimaro30141 có cast và effect thực thi trong trận tự nhiên; kết quả sim phải kèm bộ đếm, timeout và giới hạn di chuyển/khống chế. Chế độ opening-full (cả hai đội đầy chakra lúc mở đầu) là phép đo thay riêng, không đại diện trận tự nhiên.
### Trích nguồn phạm vi toàn đội và giới hạn bay
`BattleAI.getTargets`, BattleAI.js:338; áp cho target toàn đội của Shikotsumyaku+ gốc:
```js
            case SKILLARNG_ALLFRIEND:
                target = unit;
                targetAppend = unit.getAliveFriends(battleModel).slice(0);
                this.removeUnit(targetAppend, target);
                break;
```
`BattleActionGenerater.countSkillEffectByAction`, BattleActionGenerater.js:2447; áp cho thời gian cứng của hất tung, không thể đổi bằng skill.time:
```js
                //设置击飞硬直
                target.pushstiffpoint = timepoint + PUSHSTIFFTIME;


                //设置位置
```
