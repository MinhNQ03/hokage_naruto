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
| 2 | Vòng lặp trận | `onProcess` gọi `unit.onProcess` từng unit rồi `checkBattleEnd` — chỗ duy nhất để thêm timer cấp trận ("mỗi N giây") | BM:820-940 (vòng unit.onProcess ở BM:895-907) |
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
| (a) giảm thủ VL+chakra cộng dồn tới hết trận (30481/30483/30485) | S (config) / ✔ cộng số | Cộng dồn số học đã có (Mục 1: resumeBuff BAG:4958-5029, 5126). Thời hạn: effect thường có `time` (30483: 10000 ms). Giữ đến hết trận = đặt `time` rất lớn trong ConfigData/patch (tiền lệ `removePoint=_timemax_` BAG:2893). Cần test engine thật (cộng dồn nhiều lần + đòn bị miễn nhiễm). 30483 effect 9 base -20 đã âm (CFG) |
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
**Quyết định gốc (cần người dùng chốt):** friendship hiện là SƯU TẬP theo sở hữu, cộng chỉ số cho mọi ninja (state.js:129-170, chú thích 117-127) và bảng không có trường hiệu ứng (hp/atk/def/mp/mp_def/cri/mp_cri). Ra trận phải là lớp MỚI: kích hoạt khi các thành viên CÙNG ĐỘI HÌNH trong trận (engine thấy `attackGroup/defenceGroup`, BM:372-390) — đề xuất giữ nguyên duyên sưu tập, thêm duyên ra trận cạnh nó, cộng chỉ số tách biệt để không lệch hero_snapshot/BXH.
**(i) Dữ liệu** — `balance_patch.json` khoá mới `battle_bonds` (có tiền lệ `quality_gate`, J206): mỗi mục `{id, friendship_id, members[], need:"all"|n, trigger:"start"|"every_ms"|"on_death"|"on_ult", every_ms, effect:{kind, ...}, tier:{stat:"min_quality", from:1, to:17, v0, v1}, cap}`. Hệ số = nội suy theo min phẩm thành viên (tối đa 17, CFG hero_quality); đồng bộ qua sync_patch (chỉ khối patch trong Config.js, sync_patch.js:129-148 ⇒ mục mới phải nằm TRONG khối đó).
**(ii) Hook engine** (mỗi dòng phải sửa y hệt ở client và vendor):
| Trigger | Chỗ gắn | Ước lượng |
|---|---|---|
| start | sau `placeUnit`, trước `addPassiveAction` (BM:~400-404): quét đội, đủ thành viên ⇒ gắn skill passive tổng hợp (BU:1461-1500) hoặc nhân chỉ số | ~30 dòng |
| every_ms | BM `onProcess` trước vòng unit (BM:~895): `if (timepoint>=nextAt) {…}`; xác định (16 ms/khung). QUYẾT ĐỊNH: có dừng khi ulti (BU:4308) không — nên dùng `timepoint` tuyệt đối, dừng khi `castingBigSkill.length>0` cho giống cooldown unit | ~25 dòng |
| on_death | cạnh BG:4014 (đã biết `target.getHp()<=0`): duyệt đồng minh cùng đội | ~20 dòng |
| spawn | tái dùng `MonsterUnitGenerater.gen` + code BG:2858-2903 (tách thành hàm `spawnFor(actor, heroid, pct)`) | ~40 dòng (tách, không đổi hành vi) |
| không tăng nộ | cờ `noPowerGain` trên unit tạo ra; BG:4202 và BG:4014 kiểm tra | ~6 dòng |
| trần số lượng | đếm `calledUnit` sống cùng chủ trước khi spawn | ~8 dòng |
(iii) **Chữ tự sinh**: ghi vào `intro2` kiểu `${Var_n}` / RuleVars như luật hiện có (feedback "Rule text follows config"): chữ duyên sinh từ chính `battle_bonds` (v0, v1, every_ms, cap).
(iv) **Test**: engine thật 5v5 có ulti (không dùng sim 1v1/5v5 không ulti, J205); kiểm replay khớp client–server bằng cmp vendor + chạy cùng seed 2 lần; test bản ghi cũ (không có duyên) vẫn ra kết quả cũ; test thành viên thiếu 1 ⇒ không kích hoạt; test 2 duyên cùng lúc không phá nhau (mỗi bond ghi tên nguồn riêng).
(v) **Rủi ro cân bằng + chặn**: (1) duyên tướng cũ rẻ (exchange Kẹo/Búp bê/Tem/Huân Chương) vượt VQ ⇒ trần cộng tổng ≤ X% chỉ số gốc/đội, tính trên min phẩm; (2) Zetsu vô hạn ⇒ trần sống; (3) nhiều bond cộng dồn ⇒ cộng cộng (không nhân) + trần tổng; (4) Zetsu cũng tính vào "địch còn sống"? KHÔNG (BM:968-994 chỉ đội gốc) nhưng vẫn nhận/đánh sát thương ⇒ hút đòn; (5) cần số liệu thực: hiệu chỉnh trên đội thật (feedback balance-real-data).

## 4. Mười hai duyên — ĐỀ XUẤT
Tướng đổi được (từ `work/deploy/events/*_exchange.json`, đã đối chiếu CFG): Kẹo=Asuma,Black Zetsu,Tayuya,Mu,Yamato,Kurenai,Rin,Chiyo,Yagura,Chojuro,Kurotsuchi,Guren; Búp bê=Kakashi,Zabuza,Gaara,Jiraiya,Orochimaru,Tsunade,Kimimaro,Bee,Iruka,Haku,Kabuto,Suigetsu,Karin,Gai,Konohamaru,Danzo,Hanzo,Raikage III,Rasa,Jugo,Gengetsu,Asuma,Tayuya; Tem=Hokage IV,Naruto,Sasuke,Sakura,Lee,Hinata,Gaara,Sasori,Obito,Shikamaru…Kushina,Hidan,Kakuzu,Konan,Asuma,Tayuya; Huân Chương=Gaara,Itachi,Madara,Pain,Sarutobi,Oonoki,Raikage IV,Mei,Hokage II,Asuma,Tayuya.
Cốt truyện: chỗ "(chắc)" là kiến thức Naruto phổ biến; "(?)" = không chắc, cần người dùng xác nhận. Cột "Engine" tham chiếu Phần 2.
| # | Duyên (friendship id) | Thành viên | Trigger → hiệu ứng ĐỀ XUẤT | Hệ số theo phẩm | Cốt truyện | Engine |
|---|---|---|---|---|---|---|
| 1 | Orochimaru's Gang (1029) | Tayuya, Kabuto, Orochimaru | start: Kabuto + mỗi 5 s gọi Zetsu (chỉ số = pct × TB chỉ số 3 thành viên — cần xác nhận "của 3 con" hay "của Kabuto"); Zetsu không tăng nộ địch; trần 3 sống | pct 25%→50% theo min phẩm 1→17 | Tay chân Orochimaru; Kabuto dùng Edo Tensei/clone Zetsu trắng (skill 20282 trong CFG mô tả "triệu hồi Zetsu trắng", chi tiết cốt truyện ?) | cần S: timer BM, cờ nộ, trần |
| 2 | Người Kế Nhiệm (1013) | Orochimaru, Kimimaro | on_death Kimimaro: Orochimaru +công & hồi nộ 1 lần; Orochimaru sống ⇒ Kimimaro +thủ | min phẩm | Kimimaro là vật chủ dự định của Orochimaru, chết vì bệnh (chắc) | on_death S; ✔ buff công |
| 3 | Gia tộc Uchiha (1024) | Madara, Itachi, Sasuke | on_death Itachi: Sasuke +chí mạng chakra & công cộng dồn | min phẩm | Itachi chết, mắt/ý chí truyền Sasuke (chắc) | on_death S + trường chí mạng (như f) |
| 4 | Người Nhà (1021) | Kushina, Hokage IV, Naruto | start: Naruto +% máu; khi Kushina/Minato chết, Naruto +nộ | min phẩm | Cha mẹ Naruto, chakra Kyuubi (chắc) | S |
| 5 | SanHoku (1005) | Hidan, Kakuzu | start: Hidan/Kakuzu chia sát thương (effect 30 DAMAGECOPY "共生" có sẵn, CS:59-126) | min phẩm | Cặp đôi bất tử Akatsuki; lời nguyền Jashin (chắc, chi tiết ?). Lưu ý Hidan id 10320 đang có logic hồi sinh riêng BM:977 | S, ✔ effect 30 |
| 6 | SeiTama (1007) | Obito, Sasori, Deidara | on_ult: tướng này tung ulti ⇒ cả đội +công 3 s (kiểu "nghệ thuật nổ") | min phẩm | Nhóm nghệ thuật Akatsuki; Obito dẫn nhóm (?) | on_ult L (chưa có hook ulti toàn cục) |
| 7 | Jinchuuriki hoàn hảo (1036) | Yagura, Killer Bee, Naruto | start: +hồi nộ mỗi 5 s theo số Jinchuuriki sống; cờ không bị ngắt khi ulti (cờ `dam_time` BG:4413) | min phẩm | Jinchuuriki điều khiển được vĩ thú (chắc: Bee, Naruto; Yagura bị ảo thuật điều khiển ?) | S timer + dữ liệu |
| 8 | Kaminari no Kuni (1042) | Kinkaku, Darui, Raikage III, Raikage IV | start: tốc độ tấn công nhóm Lôi | Raikage III/Kinkaku? | Nước Sấm, Kumo (chắc) | ✔ effect 11 |
| 9 | Mizukage tiền nhiệm (1038) | Gengetsu, Yagura, Mei, Chojuro | khi Mizukage đời trước chết, đời sau +thủ chakra (kế thừa) | min phẩm | Thứ tự Mizukage: Gengetsu(2) → Yagura(4) → Mei(5) → Chojuro(6) — thứ tự đời chắc nhờ canon, chi tiết ? | on_death S |
| 10 | Đội Taka (1014) | Suigetsu, Karin, Sasuke | start: Suigetsu +thủ vật lý (nước) khi Karin sống (hồi máu nhỏ); Suika (e) chỉ buff Suigetsu | min phẩm | Đội Hebi/Taka của Sasuke (chắc) | S, liên (e) |
| 11 | Ông Cháu (1018) | Sarutobi, Konohamaru | on_death Sarutobi: Konohamaru +công, hồi nộ | min phẩm | Konohamaru là cháu Hokage III, chứng kiến ông chết (chắc) | on_death S |
| 12 | Phản bội (1023) | Hanzo, Pain | start: bên địch Hanzo giảm sát thương nhận? — gắn với skill 30484 (b), chỉ liên hệ số; CHƯA nên làm trước (b) | min phẩm | Hanzo bị Pain/Yahiko giết kế hoạch, Nagato phản bội (chắc), chi tiết ? | phụ thuộc (b) |
**Phối được:** bond 1,2,3,4 chung Orochimaru/Itachi/Sasuke/Naruto/Kabuto — cộng cộng + trần tổng. Tướng trong ≥2 bond: Orochimaru (1,2), Sasuke (3,10), Naruto (4,7), Yagura (7,9), Kabuto (1), Madara (3).
**Làm ngay (nhỏ, ít rủi ro):** cờ `noPowerGain` + trần Zetsu; (a)(g) bằng `time` dài; (b) hook đầu trận; (f) chí mạng theo lần hạ.

## 5. Đã làm (J261)
Xem `work/tools/reports/T261.md`: khung `battle_bonds` + `DuyenBattle` (BattleManager.js), 7 duyên (1029, 1013, 1024, 1021, 1005, 1036, 1018) kèm lý do cốt truyện; chưa làm SeiTama (cần hook ulti toàn cục), Kaminari, Mizukage, Taka, Phản bội.
