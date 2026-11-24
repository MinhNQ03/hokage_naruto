# J390 — Duyên Ra Trận v2

## Vì sao làm lại
J261 chỉ có 7 duyên ra trận, 4 trong số đó cùng một kiểu "A ngã xuống → B được buff". Người chơi thấy lặp lại, không có gì mới. 40 nhóm còn lại chỉ cộng chỉ số sưu tập.

## Học được gì từ Hồi Ức Ninja (hotfix 1.1.0.165)
Nguồn: `~/Downloads/waydroid_games/hoiuc_hot/all/src/modules/battle/BattleModle.js` (`NRDuyen`). Lấy từ hotfix công khai của họ, giải mã bằng `~/Downloads/dds_decrypt.py`.
- Có 30 nhóm, nhóm nào cũng có cơ chế riêng. Chỉ có 1 nhóm dùng kiểu "chết".
- Hiệu ứng chủ yếu luôn bật suốt trận. Có đủ kiểu nhịp độ: bùng ngay đầu trận (nộ, tốc độ), mạnh dần theo giây (Thủ/Công cộng dồn có trần), theo chu kỳ (hồi máu 7 giây, gọi Zetsu), và có điều kiện (cả nhóm còn sống thì trừ chakra địch).
- Có hiệu ứng khắc chế: giảm hồi máu để đánh đội hồi máu, giảm sát thương nhận để đỡ dồn sát thương, trừ chakra để chặn đội sống nhờ ulti. Có hiệu ứng đánh đổi: Hội Nghị Kage tăng sát thương gây ra nhưng nhận thêm sát thương.
- Có trần ở mọi chỗ (GST tối đa 80%, cộng dồn tối đa 30). Cấp duyên tính theo phẩm của thành viên.
- Những chỗ họ làm dở, mình KHÔNG học: một số hiệu ứng dùng random (đòn đánh thường x% hồi nộ), và Mizukage tự làm yếu chính Gengetsu của đội mình.

## Thiết kế của mình (cải tiến thêm)
- Đủ cả 47 nhóm loại 1, mỗi nhóm một cơ chế gắn với cốt truyện. Kiểu "chết truyền lại" chỉ giữ ở 2 chỗ đúng cốt truyện nhất: Sarutobi → Konohamaru, Itachi → Sasuke.
- Thêm 2 trigger mới mà Hồi Ức không có:
  - **ult**: một thành viên tung tuyệt kỹ thì đồng đội được tiếp nộ để nối chiêu (Đội 7, Cha Con, Đội Minato, Ashura–Indra, 4 đời Mizukage); riêng SeiTama cộng Công.
  - **last**: khi trong nhóm chỉ còn 1 người đứng vững, người đó bùng nổ đúng 1 lần (Haku/Zabuza, Jugo/Kimimaro).
- Tất định hoàn toàn, không dùng random, nên xem lại trận ra đúng như cũ. Engine client và vendor giống nhau từng byte.
- Trần: cộng chỉ số tối đa 50%/unit (`cap_total`); mod dmg 30%, red 40%, hút máu 20%, chí mạng 15%, vuln 30%, antiheal 50%; giảm chỉ số địch tối đa 30%. Boss miễn drain/debuff.
- Chữ "Ra trận: …" trong popup duyên sinh tự động từ dữ liệu (`DuyenBattle.text`).

## J401 (24/11) — cấp theo phẩm thấp nhất + trigger "đòn trúng"
- **Cấp duyên ra trận = phẩm THẤP NHẤT trong nhóm** (trước: phẩm trung bình). Nhóm (4,4,17) giờ ra cấp 4, không phải 8 ⇒ phải nâng đều cả nhóm. Người dùng chốt 24/11. Popup Duyên hiện số theo cùng luật.
- **Trigger mới `on:"hit"`**: mỗi `every` đòn trúng địch của từng thành viên (đếm theo act: đòn nhiều hit = 1, chiêu diện rộng trúng 3 địch = 3). `who:"target"` = chỉ địch vừa trúng (drain/debuff, boss miễn), `who:"self"` = người ra đòn. Không random.
- Vì sao đếm cả chiêu, không chỉ đòn thường: đo 90s trận thật thì đa số ninja chỉ đánh thường 0–4 lần (Raikage III/IV: 1 lần, Guren/Toneri: 0), còn chiêu thì 4–58 lần ⇒ chỉ đòn thường thì gần như không nổ (Hồi Ức normpow/normdrain dính đúng lỗi này). Vẫn giữ `attack:"normal"` nếu cần.
- 7 nhóm trùng kiểu (5 nhóm +ST, 2 hút máu, 2 giảm hồi máu, 2 trừ nộ theo giờ, 2 cộng Công dần) chuyển sang "hit", mỗi nhóm một kiểu: 1004, 1023, 1025, 1033, 1034, 1040, 1042.
- Đo: trận thật nổ 7–24 lần/trận. Sim gương j390 cho margin thấp (0–5; 1042: 8–20) vì thành viên yếu chết sớm thì ít đòn ⇒ sức mạnh phụ thuộc thành viên sống lâu. Số đặt bằng tổng tác động/trận ≈ nhóm cũ cùng kiểu (vd 1025 ≈ 225 nộ trừ / 1003 ≈ 450), trần 1025 = 16 nộ/lần để không khoá ulti một mục tiêu.
- Test: `work/tools/tests/t401_duyen_hit_minq.js` (16).

## Bảng 47 duyên
| id | Duyên | Thành viên | Cơ chế | Cốt truyện |
|---|---|---|---|---|
| 1001 | Đội 7 Làng Lá | Naruto, Sasuke, Sakura | ult/power | Đội 7: một người tung tuyệt kỹ, đồng đội tiếp nộ để nối chiêu |
| 1002 | Đội 8 Làng Lá | Hinata, Kiba, Shino | start/debuff | Byakugan, khứu giác, côn trùng: nhìn thấu điểm yếu đối phương |
| 1003 | Đội 10 Làng Lá | Shikamaru, Chouji, Ino | every/drain | Ino-Shika-Cho: Ảnh trói thuật kìm chân, đối phương chậm tích nộ |
| 1004 | Đội 3 Làng Lá | Tenten, Neji, Rock Lee | hit/ramp (self) | Đội Gai thể thuật: mỗi 2 đòn trúng, người ra đòn +Công (cộng dồn) |
| 1005 | SanHoku | Hidan, Kakuzu | every/heal + start/mod | Cặp bất tử: Kakuzu vá thân Hidan, Hidan hút máu nhờ nghi lễ Jashin |
| 1006 | Akatsuki | Itachi, Kisame | start/mod | Samehada nuốt chakra, Itachi – Kisame bền bỉ |
| 1007 | SeiTama | Obito, Sasori, Deidara | ult/buff | Nghệ thuật là bùng nổ: mỗi tuyệt kỹ làm cả nhóm mạnh thêm |
| 1008 | Ninja Làng Mưa | Pain, Konan | start/mod | Thần Đạo của Pain và giấy của Konan che chắn |
| 1009 | Ninja Làng Sương Mù | Zabuza, Haku | last/buff | Haku hi sinh, Zabuza hoá quỷ (và ngược lại) |
| 1010 | Sannin | Jiraiya, Orochimaru, Tsunade | every/heal | Tsunade chữa thương cho Sannin |
| 1011 | Jinchuuriki | Naruto, Killer Bee, Gaara | start/power | Vĩ thú trong người: chakra dồi dào ngay từ đầu |
| 1012 | Cha Con | Hokage IV, Naruto | ult/power | Phi Lôi Thần mở đường, Naruto nối Rasengan |
| 1013 | Người Kế Nhiệm | Orochimaru, Kimimaro | every/ramp | Giáp xương Kimimaro, thân thể bất hoại của Orochimaru |
| 1014 | Đội Taka | Suigetsu, Karin, Sasuke | every/heal | Karin cho cắn để hồi chakra |
| 1015 | Thầy | Kakashi, Gai, Iruka | start/mod | Thầy dạy đánh vào chỗ hiểm: thương khó lành |
| 1016 | Ninja Làng Cát | Gaara, Temari, Kankuro | start/buff | Lá chắn cát, quạt gió, rối gỗ |
| 1017 | ANBU | Kabuto, Sai | start/mod | ANBU ám sát: một đòn chí mạng |
| 1018 | Ông Cháu | Sarutobi, Konohamaru | death/buff | Konohamaru kế thừa ý chí của Hokage Đệ Tam |
| 1019 | Hội Nghị Kage | Oonoki, Raikage IV, Terumi Mei | start/mod | Năm Kage dốc toàn lực, bỏ phòng thủ |
| 1020 | Thầy Trò | Hokage II, Danzo | start/debuff | Root của Danzo phá hoại từ bên trong |
| 1021 | Người Nhà | Kushina, Hokage IV, Naruto | start/buff + every/power | Xích chakra của Kushina kìm Cửu Vĩ, Naruto tụ chakra |
| 1022 | Kazekage | Rasa, Gaara | start/mod | Cát vàng và cát sắt của hai đời Kazekage |
| 1023 | Phản bội | Hanzo, Pain | hit/debuff (target) | Độc kỳ nhông Ibuse ngấm dần vào kẻ trúng đòn (−Máu tối đa, trần 30%) |
| 1024 | Gia tộc Uchiha | Madara, Itachi, Sasuke | death/buff | Itachi trao mắt và ý chí cho Sasuke |
| 1025 | Raikage | Raikage III, Raikage IV | hit/drain (target) | Lôi giáp: mỗi 2 đòn trúng, mục tiêu mất nộ |
| 1026 | Người bảo vệ tâm linh | Jugo, Kimimaro | last/buff | Ấn chú nguyền: người còn lại hoá cuồng |
| 1027 | Mizukage | Gengetsu, Terumi Mei | start/debuff | Dung độn axit của Mei làm mục giáp chakra |
| 1028 | Sarutobi Clan | Asuma, Sarutobi, Konohamaru | start/buff | Ý chí lửa nhà Sarutobi |
| 1029 | Orochimaru’s Gang | Tayuya, Kabuto, Orochimaru | every/summon | Kabuto gọi Zetsu trắng bằng Uế Thổ |
| 1030 | Tsuchikage | Mu, Oonoki | start/mod | Trần độn của hai đời Tsuchikage |
| 1031 | Gia tộc Senju | Senju Hashirama, Hokage II, Tsunade | every/heal | Mộc độn tái sinh của Hashirama |
| 1032 | Team Minato | Hokage IV, Kakashi, 6P-Obito | ult/power | Đội Minato: thầy ra tay, trò tiếp chiêu |
| 1033 | Accomplice | 6P-Obito, Madara | hit/heal (self) | Tế bào Hashirama: mỗi 2 đòn trúng, người ra đòn tự hồi máu |
| 1034 | Trong bóng tối | Black Zetsu, Madara, Obito | hit/power (self) | Hắc Zetsu hút chakra theo từng đòn trúng |
| 1035 | Sếp | Shisui, Kurenai, Kushina | start/power | Ảo thuật mở màn |
| 1036 | Jinchuuriki hoàn hảo | Yagura, Killer Bee, Naruto | every/power | Jinchuuriki hoàn hảo hoà hợp vĩ thú |
| 1037 | Sức mạnh của Lục Đạo | 6P-Madara, 6P-Obito, Toneri | every/ramp | Chakra Lục Đạo dâng dần |
| 1038 | Mizukage tiền nhiệm | Gengetsu, Yagura, Terumi Mei, Chojuro | ult/power | Bốn đời Mizukage nối tiếp |
| 1039 | Hokage mới | Chojuro, Darui, Kurotsuchi, Gaara | start/buff | Thế hệ Kage mới vững vàng |
| 1040 | Những kẻ ngoại tộc | Guren, Toneri | hit/debuff (target) | Pha lê / Tenseigan đập vỡ giáp kẻ trúng đòn (−Thủ, −C.Thủ, trần 30%) |
| 1041 | Kunoichi cao cấp | Kurenai, Nohara Rin, Chiyo, Tsunade | every/heal | Kunoichi y thuật chăm đồng đội |
| 1042 | Kaminari no Kuni | Kinkaku, Darui, Raikage III, Raikage IV | hit/power (members) | Sét lan: mỗi 4 đòn trúng, cả nhóm +nộ |
| 1043 | Sannin thời trẻ | Young Tsunade, Young Orochimaru, Sage Jiraiya | every/ramp | Sannin trẻ trưởng thành qua từng trận |
| 1044 | Góc khuất | Yamato, Shisui, Tayuya | start/debuff | Mộc độn, Kotoamatsukami, sáo ma: phá chakra địch |
| 1045 | Sức mạnh Lục đạo | 6P Naruto, Rinnegan Sasuke, 6P-Madara, 6P-Obito | start/mod | Sức mạnh Lục Đạo |
| 1046 | Sannin mới | Byakugo Sakura, 6P Naruto, Rinnegan Sasuke | every/heal | Bách Hào của Sakura |
| 1047 | Sự khởi đầu của số phận | Ashura, Indra | ult/power | Ashura và Indra: hai nửa của Lục Đạo |

Số đầy đủ: `work/server/balance_patch.json` → `battle_bonds`. Engine: `DuyenBattle` (BattleManager.js). Móc vào engine: `hitMod`/`afterHit` (BAG, sau chí mạng và sau killHp) và `healMul` (BU.healHp).
Test: `work/tools/tests/t261_duyen_battle.js` (49) và `t390_duyen_v2.js` (24). Đo cân bằng: `work/tools/sim/j390_duyen.js`.


## Đo cân bằng (J390b)
Cách đo: `node work/tools/sim/j390_duyen.js --n 60 --q 17|7`. Trận gương: cùng đội, một bên bật duyên, một bên tắt, cùng seed, đổi bên.
- Không dùng tỉ lệ thắng: trận gương do bên đánh trước quyết định, nên kể cả mốc "+10% mọi chỉ số" vẫn ra 50%. Thước đo là Δ% máu còn lại (bên có duyên trừ bên không có).
- Mốc chuẩn REF10 / REF20 (3 người +10% / +20% mọi chỉ số): q17 = 1.1 / 13.7, q7 = 12.5 / 19.8. Nhiễu khoảng ±5.
- Đã giảm, vì vượt REF20: 1003 trừ nộ (22→17 / 24→7), hồi máu 1014 / 1031 / 1046. Đã tăng: ulti tiếp nộ, hút máu, GST, chí mạng, cộng dồn, giảm chỉ số địch.
- Lỗi đã sửa: trigger ult trước đây dựa vào castingBigSkill (chỉ có khi chiêu có pause_time) nên KHÔNG BAO GIỜ chạy trong trận thật. Giờ móc thẳng vào BattleUnit, ngay lúc trừ nộ khi tung ulti (`DuyenBattle.onUlt`). Lưu ý: ulti hiếm (khoảng 2 lần trong 40 giây cho cả 2 đội), nên duyên ulti thiên về nối chiêu cuối trận.
- Hút máu / chí mạng / antiheal / last / death đo ra gần 0 trong trận gương. Đây là hiệu ứng tình huống (antiheal chỉ có tác dụng khi địch có hồi máu), không phải lỗi; t390 đã chứng minh cơ chế chạy đúng.
