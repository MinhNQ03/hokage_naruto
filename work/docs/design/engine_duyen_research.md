# J259 — Nghiên cứu engine và Duyên Ra Trận
Nhánh: task/J256-engine-research. Tiếp tục bản nháp còn lại sau lỗi API; các dẫn nguồn được kiểm lại trong phiên J259. Phạm vi: tài liệu; chưa thay đổi game/balance. Mọi thiết kế mới ghi **ĐỀ XUẤT**; số dòng triển khai là ước lượng, không phải cam kết.

## 1. Bản đồ engine và bằng chứng
Quy ước nguồn: `BAG` = `work/client/src/modules/battle/BattleActionGenerater.js`; `BM` = cùng thư mục `/BattleManager.js`; `BU` = `/BattleUnit.js`; `CS` = `work/client/src/baseConfig/ConfigSkill.js`; các số sau dấu `:` là dòng nguồn đã mở. Trích trong dấu backtick giữ nguyên code, mỗi trích ≤5 dòng.
- **Các loại có sẵn**: CS:11–17 phân loại passive/active/rate/cooldown/onstart/link; CS:59–126 khai báo effect 1–68. Trích CS:15: `var SKILLTYPE_ONSTART = 5;                       //开局技能`.
- **Đầu trận/seed**: `beginWithModle`, BM:294–407 reset AI, dựng SCRandom (seed 0 hợp lệ), sao lưu đội, loại unit chết/calledUnit, placeUnit rồi addPassiveAction. Trích BM:305–307: `if (seed != null && seed !== undefined) {` / `this.randomNode = new SCRandom();` / `this.randomNode.reset(seed);`. Thiếu seed rơi về Math.random (BM:312–313).
- **Nộ khi thi triển**: `generateLogic`, BAG:198–201 cộng 7 cho RATE/COOLDOWN/ONSTART ở lượt mục tiêu đầu; trích: `actor.setPower(actor.getPower() + 7);`. POWER (20) và POWERPERTIME (47) đã có (BAG:2936–2943,3630–3654).
- **Triệu hồi có thật**: BAG:2858–2903 đặt id mới, calledUnit=true, push vào nhóm chủ, đứng lệch ±60 trục x, cứng 1000ms, phát onNewUnitJoin và ghi replay; Bạch Zetsu 15261 được gắn skill 25002 tới _timemax_. Trích BAG:2862–2864: `monster.calledUnit = true;` / `var fg = actor.getFriends(bm);` / `fg.push(monster);`.
- **Kết liễu**: `doEffect`, BAG:3665–3703 dùng HP hiện tại/max, ngưỡng **≤**, chia đôi ngưỡng cho TROOP_TAIL, chặn khi magicBuffCounter=-2, đặt HP=0 và gỡ REVIVE. Trích BAG:3679–3682: `if (per <= effval && mc != -2)` / `{` / `target.setHp(0);` / `var dmg = 99999;`. Vì vậy yêu cầu “<15%” chưa đồng nghĩa chính xác với effect49 hiện có.
- **hasSameBuff không chặn cộng số**: `resumeBuff`, BAG:4958–5029 hoàn trả từng phép cộng/nhân trước khi BAG:5126–5133 kiểm buff cùng id để giữ hiển thị onBuffEnd. Trích BAG:5126: `var hassamebuff = target.hasSameBuff(skill);`. Không được diễn giải đây là chống stack.
- **Friendship phía server**: `friendshipBonus`, `work/server/state.js:129–163` chỉ xuất hp/atk/mp/def/mp_def; type1 đủ hero sở hữu quality>0 thì dùng min quality, base+(q−1)*inc, q>10 nhân đôi; type khác kiểm đồ/VIP. Trích :141–142: `const qs = need.map((id) => Number((heroes[id] || heroes[Number(id)] || {}).quality) || 0);` / `if (qs.every((q) => q > 0)) level = Math.min(...qs);`.
- **Sửa lại bối cảnh vendor**: vendor thật ở `work/server/battle/vendor/src`, không phải dưới client; `vendorConfigPath`, `work/tools/balance/sync_patch.js:25–35` lấy đường từ engine_node.FILES. `main`, :129–148 chỉ đồng bộ khối patch và applyBalancePatch trong Config.js, **không đồng bộ mọi file engine**. Trích :136: `const sameApply = start >= 0 && end > start && txt.slice(start, end) === applySource;`.

### 1b. Bổ sung (J259, đã mở file xác nhận)
Nguồn thêm: `BG`=`BAG`, `CFG` = `work/decoded/res_vn/res/ConfigData.json` (đọc bằng python3 -I).
| # | Điều kiện | Kết quả | Nguồn |
|---|---|---|---|
| 1 | Thời gian | Khung 16 ms (`_battle_check_time`), `battleTime()=_runningprocess*16`; xác định, cùng đường cho replay | BM:10, BM:157-176 |
| 2 | Vòng lặp trận | `onProcess` gọi `unit.onProcess` từng unit rồi `checkBattleEnd` — chỗ duy nhất để thêm timer cấp trận ("mỗi N giây") | BM:820-905 (bản đọc: dòng 76-88 của hàm) |
| 3 | Lúc ulti | Có người đang tung ulti (`castingBigSkill`) ⇒ unit khác return sớm, KHÔNG chạy logic/đếm hồi | BU:4308-4311 |
| 4 | Thắng/thua | Chỉ xét `attackGroupBackup/defenceGroupBackup` (đội gốc); unit triệu hồi KHÔNG tính; hết giờ = timeup | BM:968-1022 |
| 5 | Đầu trận | `beginWithModle`: lọc `calledUnit`/chết (BM:372-390) → `placeUnit` → `addPassiveAction` (BM:466-486) → mỗi unit `addPassiveActionByList` dựng BattleAction vô hạn cho skill type 1 (BU:1454-1500). Đây là hook "vào trận" cho duyên | BM:294-407 |
| 6 | Đã có tiền lệ code theo tướng+phẩm | `hero.quality.quality` đọc trong BU:226-340 (vd 10810, quality ≥ 15 thêm skill 20817); phẩm tối đa trong CFG hero_quality = 17 | BU:226,288-339 |
| 7 | Tiền lệ cổng phẩm theo dữ liệu | `applyQualityGate` (balance_patch `quality_gate`, J206) chọn số theo phẩm không if theo id | work/client/src/baseModel/Hero.js:274-300 |
| 8 | **Hồi chiêu = SỐ LẦN, không phải giây** | `cooldown += cd_rnd` khi dùng (BG:306-313); `cooldown--` mỗi khi chính unit tung skill KHÁC (BG:322-338); AI chọn khi `start_rnd <= getRound()` và `cooldown==0` (BattleAI:71). `_round` +1 mỗi lượt hành động, chờ `4000-150*tốc độ` ms (BU:1414-1422) | xem cột |
| 9 | **Nộ khi bị đánh** | Mục tiêu +4 nộ khi dính sát thương (effect 1/2/25/45/46) ở effindex 1, không copy, skill không passive, không miễn nhiễm. KHÔNG có cờ theo người đánh | BG:4201-4214 |
| 10 | Nộ khi giết | Kẻ giết +`dead_power||30` nộ (id>0); cũng không có cờ | BG:4014-4020 |
| 11 | Nộ khi tung chiêu | +7 cho RATE/COOLDOWN/ONSTART ở mục tiêu đầu | BG:198-201 |
| 12 | Zetsu không ulti | `MonsterUnitGenerater.gen`: id>15000 ⇒ maxPower 99999999, power 0 ⇒ không bao giờ đầy nộ ulti; nhưng đòn của Zetsu VẪN cộng nộ cho địch (mục 9) | work/client/src/modules/battle/MonsterUnitGenerater.js:36-37 |
| 13 | Triệu hồi **đã** cho chỉ số = % chủ | `gen(var_1_base, var_1_inc, cấp skill)`; nếu `var_1_up!=0`: `precent=var_1_up+(lv-1)*var_2_up`, cộng precent*(maxHP, atk vật lý, def, atk chakra, def chakra) của chủ; crit=0; KHÔNG sao chép tốc độ/chí mạng. Không thấy giới hạn số lượng trong đoạn này (mỗi lần cast thêm 1) | BG:2846-2856, 2866-2867 |
| 14 | **Kabuto đã có triệu hồi Zetsu** | Skill 20282/30282 "Gọi Edo Tensei": type 4 (COOLDOWN), effect 18, var_1_base=15261, `cd_rnd`=5 lần, `var_1_up`=0.134, `var_2_up`=0.004/cấp, intro: "triệu hồi Zetsu trắng… Kế thừa ${Var_2} trạng thái" (CFG skill, đọc bằng python) | CFG skill 20282 |
| 15 | Ngắt chiêu | `breakCast` gọi từ choáng/mê/ngủ (BG:2383-2385, 2455, 2788…), từ sát thương (act!=null, BG:4338-4356) | BG:4338-4430 |
| 16 | **Cờ "không thể ngắt" CÓ SẴN** | Trong `breakCast`, action của skill có `dam_time >= 20000` bị `continue` (không bị hủy). Quy ước "20000+độ trễ". CFG: 20041, 20102, 20116, 20125, 20165… dùng cờ này | BG:4413-4418; CFG skill dam_time |
| 17 | Giết theo ngưỡng | effect 49 xem Mục 1 (BAG:3665-3703), ngưỡng **≤** | BG:3665 |
| 18 | Cộng công theo lần hạ | Địch chết ⇒ MỌI đồng minh còn sống của người giết mang buff 48 được `physicDmgAppendOnlyABattle += buffEffVal` (cộng dồn từng lần, chỉ trong 1 trận). Có bản thứ hai cho nhánh sát thương khác | BG:1538-1555, 2243; BU:2666-2690 |
| 19 | Vendor | 5 file engine (BAG, BM, BU, BattleAI, MonsterUnitGenerater) giữa `work/client/src/modules/battle` và `work/server/battle/vendor/src/modules/battle` **hiện giống hệt từng byte** (cmp). Mọi sửa engine PHẢI copy cả hai; test chạm vendor: t158, t232 | cmp; work/tools/tests/t158_balance_patch.js |
| 20 | Seed | `SCRandom` khi có seed; `getRdn` rơi về Math.random khi không có (BU:1600-1606) ⇒ timer/unit mới không dùng `getRdn` ngoài đường đã có để replay khớp | BM:305-315, BU:1600 |

## 2. Ma trận khả thi J247 và Kabuto–Zetsu
Ký hiệu: ✔ có sẵn | S cần thêm nhỏ (ước dòng, ĐỀ XUẤT) | L cần thêm lớn | ? chưa mở đủ dòng để chắc.
| Yêu cầu | Trạng thái | Hook / ghi chú |
|---|---|---|
| (a) giảm thủ VL+chakra cộng dồn tới hết trận (30481/30483/30485) | S (config) / ✔ cộng số | Cộng dồn số học đã có (Mục 1: resumeBuff BAG:4958-5029, 5126). Thời hạn: effect thường có `time` (30483: 10000 ms). Giữ đến hết trận = đặt `time` rất lớn trong ConfigData/patch (tiền lệ `removePoint=_timemax_` BAG:2893). Cần test: 5 lần ra ngoài? Kiểm bằng engine thật. 30483 effect 9 base -20 đã âm (CFG) |
| (b) vào trận phía ĐỐI THỦ của Hanzo chỉ còn 75% máu nếu có Jiraiya/Orochimaru/Tsunade | S ~15 dòng | Sau `placeUnit`, trước `addPassiveAction` (BM:~400-404): nếu có Hanzo(10480) bên mình, `unit.setHp(max*0.75)` cho địch id 10100/10110/10130. Skill 30484 hiện là effect 58 (SHANBI) – không liên quan (CFG). Có tiền lệ code theo id (BU:226) |
| (c) Konoha Senpuu choáng 5 tướng 3 s + không thể ngắt | ✔ cờ / ? số mục tiêu | Choáng ✔ (effect 5 ở 20072/30072, BG:2347). Không thể ngắt ✔ qua `dam_time>=20000` (BG:4413-4418) nhưng KHÔNG chắc nó còn chặn được choáng lên chính Lee trước khi ra đòn (đoạn trước 4413 vẫn `removeIdea`, `resetSkillGrow`); cần test engine thật. 5 mục tiêu phụ thuộc `target_range` (CFG 150/230), ? chưa mở `BattleAI.getTargets` |
| (d) Bijudama kết liễu <15% | S (config) | Effect 49 ✔ (BAG:3665-3703) nhưng ngưỡng ≤ và các Bijudama (20175/20571/20651/20685/20962) đều dùng đủ 3 ô effect (CFG) ⇒ cần chọn skill cụ thể; sửa ConfigData/patch không đi hot-update (CLAUDE.md) ⇒ dùng đường balance_patch nếu có hàng skill |
| (e) Suika chỉ buff chính Suigetsu | ? | 20342: effect 12 + 9 (CFG), `arng`=13; phạm vi theo `arng`/`target_point` — ? chưa mở `getTargets` |
| (f) Kẻ Sưu Tập Nhẫn Đao: mỗi lần hạ +1500 công & +5% chí mạng cộng dồn, có sẵn 1 tầng | S ~15 dòng engine | Cộng công ✔ (effect 48, BG:1538-1555) nhưng chỉ ĐỒNG MINH mang buff và chỉ `physicDmgAppendOnlyABattle`; thêm chí mạng = trường mới cạnh dòng 1549 và 2243 + chỗ đọc (BU:2387 hasPhysicCrit). "Sẵn 1 tầng" = cộng ban đầu ở `addPassiveActionByList` (BU:1454-1500), hiện chưa có (CFG intro: "Lúc đầu có 1 tầng") |
| (g) Di Chuyển Chakra +500 công chakra mỗi lần dùng, cộng dồn | S (config) | Như (a): cộng số có sẵn, cần `time` dài |
| **Kabuto gọi Zetsu mỗi 5 giây** | **L/S tuỳ cách** | Đã có skill 20282 nhưng 5 = 5 lần Kabuto tung skill khác (BG:306-338). "5 giây" thật = timer cấp trận BM:820 (xem Phần 3). Tạo unit đã ✔ (BG:2858-2903) |
| **Zetsu đánh KHÔNG làm tăng nộ địch** | S ~6 dòng ×(client+vendor) | BG:4202 thêm `&& !act.actor.noPowerGain` (act.actor có sẵn); gán cờ tại BG:2862 khi tạo từ duyên. Cờ này cũng chặn nộ giết (BG:4014) nếu muốn |
| **25%→50% chỉ số của 3 con** | S (dữ liệu) | Đã có cơ chế % chủ (BG:2846-2856) nhưng theo CHỦ DUY NHẤT (Kabuto); "3 con" cần tính ở mức duyên (Phần 3) |
| **Bậc cả 3 càng cao càng mạnh** | S | Đọc `unit.hero.quality.quality` (BU:226) của 3 thành viên cùng đội; dùng min như friendship loại 1 (state.js:141-142) |
| Số lượng/giới hạn Zetsu | **THIẾU, phải thêm** | Không thấy giới hạn (BG:2863 push mãi) ⇒ ĐỀ XUẤT trần (vd ≤3 sống) |
| Duyên cần thành viên CÙNG ĐỘI trận | **THIẾU** | Friendship hiện = sở hữu, cộng vào MỌI ninja (state.js:129-170); engine không biết duyên ⇒ phải thêm |

## 3. Khung Duyên Ra Trận — ĐỀ XUẤT
Đang viết.

## 4. Mười hai duyên — ĐỀ XUẤT
Đang viết.
