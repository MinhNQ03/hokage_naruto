/**
 * Created with JetBrains WebStorm.
 * User: A2xm
 * Date: 14-5-13
 * Time: 下午1:48
 */

/* T158 — VÁ CÂN BẰNG DÙNG CHUNG. Khối JSON giữa 2 dấu dưới đây do
   `node work/tools/balance/sync_patch.js` ghi từ work/server/balance_patch.json (ĐỪNG sửa tay).
   ConfigData.json không đi qua cập nhật nóng nên mọi lần cân bằng sau chỉ sửa tệp vá rồi chạy sync. */
/* BALANCE_PATCH_BEGIN */
var BALANCE_PATCH = {
    "version": 3,
    "note": "T158 vá cân bằng tướng dùng chung + J169 thêm hàng bảng qua rows_add (shop/box_drop): client (Config.initData) + server (state.CONFIG + engine trận). ConfigData.json không đi qua cập nhật nóng nên mọi lần cân bằng/thêm hàng sau chỉ sửa tệp này rồi chạy node work/tools/balance/sync_patch.js. J170: 3 loại đá mới ô 4/5/6 (Hổ Phách 40401-40410, Nguyệt Thạch 40501-40510, Tử Tinh 40601-40610). J205: Naruto thường 10020 ulti+ 30026 đổi sang SÁT THƯƠNG THEO % đúng cơ chế Madara 6P 30701 (var_1_type 1, 1.11 +0.01/lv, giữ var_1_effect 2); Ảnh Phân Thân+ 30023 thêm KẾT LIỄU địch dưới 5% máu (var_2_effect 49 = SKILLEFFECT_KILL, ngưỡng theo tỉ lệ máu); Hokage Kakashi ulti+ 30751 sang % (1.11/0.01); Killer Bee ulti+ 30171 thêm khống chế không giải được 3s (var_2_effect 65). J206: quality_gate — số vá của 30026/30751 (ulti % ) chỉ dùng khi tướng ĐẠT phẩm 13, 30023 (kết liễu 49) chỉ khi ĐẠT phẩm 15; dưới mốc engine dùng lại trường below (số cố định gốc). J357: Nhẫn cụ tím 'Shuriken quỷ' +1..+5 (skill 110202-110206) Công Chakra (var_3, effect 4) kẹt 15% mọi sao trong ConfigData dù mô tả vật phẩm ghi 18/21/24/27/30% — vá var_3_base = var_2_base (bằng Công vật lý, đúng chữ mô tả). J358: Oonoki skill 2 'tăng tốc độ cho đội' 20432/30432 cd_rnd 99/10 → 3 để buff lặp lại mỗi 3 lượt (thay vì 1 lần cả trận). J365: Shop Lục Đạo làm mới tối đa 100 lượt/ngày (goods2 6001 dòng 51-100, giá tiếp nhịp +5 KC mỗi 2 lượt: 250→375). J374: Haku 10190 — ô 8 = 30196 (Makyouhyoushou+ base 686, trước đây trống) + thiên phú 40191 Ma Kính Băng Phong / 40192 Băng Kính Hộ Chủ (tools/balance/j374_haku_patch.py). J420: port Shinobi/Odyssey — Young Tsunade 10790/Young Orochimaru 10800 mở skill_id_10 (30795 1.41/1.41, 30805 var_2 0.81); Kamui Shuriken+ 30755 1.11→1.41, nhốt 6→8s; Susanoo Sasuke Lv40 130%→178%: sát thương THẬT nằm ở đòn thường Susanoo 10031 (Hero.installAwakenSkill: Sasuke thức tỉnh đổi đòn 10030→10031, cấp = cấp 20036) 0.91→1.39; 20036/30036 chỉ là số hiển thị ⇒ cùng 1.39 cho khớp. J421: Tháp mở rộng 11–14 lên 250 tầng (port Shinobi): chapter/chapter_npc 201–250, phẩm 15→17 theo Shinobi, cấp tăng đều ×(339150/56525)^(1/50) ≈ +3,65%/tầng từ 56525 (tầng 200) tới 339150 (tầng 250) — tools/balance/j421_tower250.py. J421b: thêm chapter_box + box_drop rương tầng 201–250 (chép nguyên Shinobi).",
    "skill": {
        "10031": {
            "var_1_base": 1.39
        },
        "20023": {
            "var_1_base": 0.855,
            "start_rnd": 1
        },
        "20024": {
            "var_1_base": 4,
            "var_2_base": 300,
            "var_2_inc": 7,
            "var_3_base": 300,
            "var_3_inc": 7
        },
        "20036": {
            "var_1_base": 1.39
        },
        "20072": {
            "target_range": 2000,
            "var_2_effect": 5,
            "time": 3000,
            "intro2": "Tăng ${var_1} sát thương; gây choáng ${time}s cho cả 5 tướng địch. Không thể bị ngắt chiêu."
        },
        "20202": {
            "start_rnd": 1
        },
        "20432": {
            "cd_rnd": 3
        },
        "20817": {
            "priority": 0.5
        },
        "30023": {
            "var_2_effect": 49,
            "var_2_base": 0.05,
            "var_2_type": 0,
            "intro2": "Tăng ${var_1} sát thương; kết liễu ngay kẻ địch còn dưới 5% máu."
        },
        "30024": {
            "var_1_base": 5.5,
            "var_2_base": 300,
            "var_2_inc": 7,
            "var_3_base": 300,
            "var_3_inc": 7
        },
        "30026": {
            "var_1_type": 1,
            "var_1_base": 1.11,
            "var_1_inc": 0.01
        },
        "30027": {
            "var_1_base": 480,
            "var_1_inc": 18
        },
        "30036": {
            "var_1_base": 1.39
        },
        "30072": {
            "target_range": 2000,
            "var_2_effect": 5,
            "time": 4000,
            "intro2": "Tăng ${var_1} sát thương; gây choáng ${time}s cho cả 5 tướng địch. Không thể bị ngắt chiêu."
        },
        "30141": {
            "var_1_effect": 1,
            "var_1_type": 1,
            "var_1_base": 1.2,
            "var_1_inc": 0.005,
            "time": 6000,
            "intro": "Điệu nhảy xương gây sát thương vật lý cho toàn bộ địch, làm choáng và hất tung.",
            "intro2": "Gây ${var_1} sát thương vật lý toàn địch; choáng ${time}s và hất tung.",
            "intro3": "Sát thương +0,5%/cấp. TT1: choáng thêm 2s; thời gian hất tung theo engine."
        },
        "30142": {
            "var_1_effect": 1,
            "var_1_type": 1,
            "var_1_base": 1.8,
            "var_1_inc": 0.01,
            "intro": "Dùng xương nhọn tấn công một mục tiêu, gây sát thương vật lý và choáng.",
            "intro2": "Gây ${var_1} sát thương vật lý một mục tiêu; choáng ${time}s.",
            "intro3": "TT2: sát thương +20%, sau đó +1%/cấp."
        },
        "30143": {
            "var_1_effect": 1,
            "var_1_type": 1,
            "var_1_base": 1.6,
            "var_1_inc": 0.01,
            "var_2_effect": 5,
            "var_2_rat": 1,
            "time": 1000,
            "intro": "Mọc xương từ cơ thể, tấn công hàng thẳng bằng sát thương vật lý và choáng.",
            "intro2": "Gây ${var_1} sát thương vật lý hàng thẳng; choáng ${time}s.",
            "intro3": "VQ1: sát thương +20%, sau đó +1%/cấp; choáng thêm 0,5s."
        },
        "30144": {
            "arng": 13,
            "var_1_base": 1500,
            "var_1_inc": 0,
            "var_2_base": 10000,
            "var_2_inc": 0,
            "intro": "Huyết kế giới hạn giúp bản thân Kimimaro cứng cáp hơn.",
            "intro2": "Bản thân tăng ${var_1} thủ vật lý và ${var_2} HP tối đa.",
            "intro3": "Chỉ tác dụng lên bản thân; chỉ số không tăng theo cấp."
        },
        "30145": {
            "var_1_base": 1.8,
            "var_1_inc": 0.01,
            "var_3_effect": 8,
            "var_3_type": 1,
            "var_3_base": -0.2,
            "var_3_inc": 0,
            "var_3_rat": 1,
            "time": 5000,
            "intro2": "Gây ${var_1} sát thương vật lý khu vực; choáng và giảm ${var_3} thủ vật lý trong ${time}s.",
            "intro3": "VQ3: sát thương +20%, sau đó +1%/cấp; hiệu ứng thêm 2s."
        },
        "30171": {
            "var_1_effect": 2,
            "var_1_type": 1,
            "var_1_base": 1.8,
            "var_1_inc": 0.00772,
            "var_1_rat": 1,
            "var_2_effect": 65,
            "var_2_rat": 1,
            "var_2_base": 0,
            "time": 3000,
            "intro2": "Gây ${var_1} sát thương chakra lên các mục tiêu trong khu vực, khiến mục tiêu choáng trong 3.00s (không bị giải)."
        },
        "30172": {
            "var_1_effect": 20,
            "var_1_type": 0,
            "var_1_base": 95,
            "var_1_inc": 0,
            "var_1_rat": 1,
            "var_2_effect": 4,
            "var_2_type": 0,
            "var_2_base": 500,
            "var_2_inc": 0,
            "var_2_rat": 1,
            "intro2": "Tăng 95 chakra và 500 công chakra (cộng dồn mỗi lần dùng, đến hết trận)."
        },
        "30173": {
            "var_1_type": 1,
            "var_1_base": 1.6,
            "var_1_inc": 0,
            "var_1_rat": 1,
            "var_2_effect": 8,
            "var_2_type": 1,
            "var_2_base": -0.15,
            "var_2_inc": 0,
            "var_2_rat": 1,
            "lauch_num": 5,
            "time": 10000,
            "intro2": "Tấn công 5 mục tiêu bất kỳ, gây 160% sát thương vật lý, giảm 15% thủ vật lý của mục tiêu trong 10.00s."
        },
        "30174": {
            "arng": 5,
            "lauch_num": 2,
            "var_1_effect": 1,
            "var_1_type": 1,
            "var_1_base": 3.1,
            "var_1_inc": 0,
            "var_1_rat": 1,
            "var_2_effect": 5,
            "var_3_effect": 0,
            "var_3_base": 0,
            "var_3_inc": 0,
            "var_3_rat": 0,
            "var_2_rat": 1,
            "time": 5000,
            "intro2": "Gây ${var_1} sát thương vật lý lên 2 mục tiêu ngẫu nhiên, khiến mục tiêu choáng trong 5.00s."
        },
        "30175": {
            "var_1_effect": 1,
            "var_1_type": 1,
            "var_1_base": 1.8,
            "var_1_inc": 0,
            "var_1_rat": 1,
            "var_2_effect": 2,
            "var_2_type": 1,
            "var_2_base": 1.8,
            "var_2_inc": 0,
            "var_2_rat": 1,
            "var_3_effect": 11,
            "var_3_type": 1,
            "var_3_base": -0.6,
            "var_3_inc": 0,
            "var_3_rat": 1,
            "time": 6000,
            "intro2": "Gây 180% sát thương vật lý và 180% sát thương chakra lên toàn bộ địch, kết liễu mục tiêu dưới 15% máu và giảm 60% tốc độ trong 6.00s."
        },
        "30196": {
            "var_1_base": 686
        },
        "30202": {
            "start_rnd": 1
        },
        "30281": {
            "var_2_base": -1665,
            "var_2_inc": 0,
            "time": 8000,
            "intro2": "Toàn bộ địch ngủ mê và giảm ${var_2} thủ chakra trong ${time}s.",
            "intro3": "TT1: giảm thêm 165 thủ chakra, thêm 1s."
        },
        "30282": {
            "var_1_up": 1.05,
            "var_2_up": 0,
            "var_2_base": 1.05,
            "var_2_inc": 0,
            "intro2": "Triệu hồi Zetsu cấp bằng cấp chiêu; cộng thêm chỉ số bằng ${var_2} chỉ số Kabuto.",
            "intro3": "TT2: kế thừa thêm 15%; hệ số không tăng theo cấp."
        },
        "30283": {
            "var_1_type": 1,
            "var_1_base": 1.6,
            "var_1_inc": 0.01,
            "var_2_effect": 20,
            "var_2_rat": 1,
            "var_2_base": -20,
            "intro2": "Gây ${var_1} sát thương chakra hàng thẳng; giảm ${var_2} chakra mục tiêu.",
            "intro3": "VQ1: sát thương +20%, sau đó +1%/cấp; giảm thêm 10 chakra."
        },
        "30284": {
            "var_1_rat": 0.42,
            "var_1_rat_inc": 0,
            "intro2": "${var_1_rat} xác suất chuyển toàn bộ sát thương nhận vào thành hồi máu.",
            "intro3": "VQ2: xác suất +6%; không tăng theo cấp."
        },
        "30285": {
            "var_1_base": 1.8,
            "var_1_inc": 0.01,
            "var_3_effect": 20,
            "var_3_type": 0,
            "var_3_base": -50,
            "var_3_inc": 0,
            "var_3_rat": 1,
            "time": 3500,
            "time_inc": 0,
            "intro2": "Gây ${var_1} sát thương chakra khu vực; giảm ${var_3} chakra và ngủ ${time}s.",
            "intro3": "VQ3: sát thương +20%, sau đó +1%/cấp; giảm thêm 25 chakra."
        },
        "30341": {
            "var_1_effect": 1,
            "var_1_type": 1,
            "var_1_base": 1.6,
            "var_1_inc": 0.00193,
            "var_3_effect": 39,
            "intro2": "Gây ${var_1} sát thương vật lý lên các mục tiêu trên đường thẳng, kèm hất tung."
        },
        "30342": {
            "var_1_effect": 12,
            "arng": 13,
            "var_2_effect": 9,
            "var_2_type": 0,
            "var_2_base": 500,
            "var_2_inc": 0,
            "time": 15000,
            "intro2": "Hóa nước: miễn sát thương vật lý, tăng 500 thủ chakra trong 15.00s (chỉ bản thân Suigetsu)."
        },
        "30343": {
            "var_1_effect": 1,
            "var_1_type": 1,
            "var_1_base": 1.5,
            "var_1_inc": 0,
            "intro2": "Gây 150% sát thương vật lý lên các mục tiêu trên đường thẳng."
        },
        "30344": {
            "var_1_effect": 7,
            "var_1_type": 0,
            "var_1_base": 1500,
            "var_1_inc": 0,
            "var_2_effect": 48,
            "var_2_type": 0,
            "var_2_base": 1500,
            "var_2_inc": 0,
            "var_3_effect": 59,
            "var_3_type": 0,
            "var_3_base": 0.05,
            "var_3_inc": 0,
            "intro2": "Mỗi khi hạ 1 kẻ địch tăng 1500 công vật lý, 5% tỷ lệ chí mạng (ban đầu có sẵn 1 tầng)."
        },
        "30345": {
            "var_1_effect": 12,
            "var_1_type": 1,
            "var_1_base": 0.8,
            "var_1_inc": 0,
            "var_2_effect": 24,
            "var_2_type": 1,
            "var_2_base": 0.8,
            "var_2_inc": 0,
            "var_3_effect": 21,
            "var_3_type": 1,
            "var_3_base": 0.1,
            "var_3_inc": 0,
            "time": 9000,
            "intro2": "Giảm 80% sát thương vật lý, 80% sát thương chakra nhận vào cho toàn đội trong 9.00s, hồi cho toàn đội 10% máu tối đa của bản thân."
        },
        "30432": {
            "cd_rnd": 3
        },
        "30481": {
            "var_1_effect": 2,
            "var_1_type": 1,
            "var_1_base": 1.8,
            "var_1_inc": 0,
            "time": 2000,
            "var_2_effect": 5,
            "var_2_base": 0,
            "intro2": "Gây 180% sát thương chakra lên toàn bộ địch, khiến mục tiêu choáng 2.00s. Giảm 5% thủ vật lý và 5% thủ chakra của mục tiêu (cộng dồn đến hết trận, tối đa 10 lần)."
        },
        "30482": {
            "var_1_effect": 1,
            "var_1_type": 1,
            "var_1_base": 1.4,
            "var_1_inc": 0.00257,
            "var_2_effect": 61,
            "var_3_effect": 8,
            "var_3_base": -1500,
            "var_3_inc": 0,
            "time": 10000,
            "intro2": "Gây ${var_1} sát thương vật lý lên các mục tiêu trên đường thẳng, giảm 1500 thủ vật lý của mục tiêu, kèm trúng độc trong 10.00s."
        },
        "30483": {
            "var_1_effect": 2,
            "var_1_type": 1,
            "var_1_base": 1.6,
            "var_1_inc": 0,
            "var_3_effect": 9,
            "var_3_base": -780,
            "var_3_inc": 0,
            "time": 10000,
            "intro2": "Gây 160% sát thương chakra lên các mục tiêu trong khu vực, giảm 780 thủ chakra của mục tiêu, kèm trúng độc trong 10.00s. Giảm 5% thủ vật lý và 5% thủ chakra của mục tiêu (cộng dồn đến hết trận, tối đa 10 lần)."
        },
        "30484": {
            "var_1_effect": 58,
            "var_1_rat": 0.55,
            "var_1_rat_inc": 0,
            "var_2_effect": 11,
            "var_2_base": 3,
            "var_2_inc": 0,
            "intro2": "55% tỉ lệ né đòn tấn công, tăng 3 tốc độ. Jiraiya, Orochimaru, Tsunade phía đối thủ vào trận chỉ còn 75% máu."
        },
        "30485": {
            "var_1_effect": 2,
            "var_1_type": 1,
            "var_1_base": 3.05,
            "var_1_inc": 0.05,
            "intro2": "Gây ${var_1} sát thương chakra lên toàn bộ địch. Giảm 5% thủ vật lý và 5% thủ chakra của mục tiêu (cộng dồn đến hết trận, tối đa 10 lần)."
        },
        "30751": {
            "var_1_type": 1,
            "var_1_base": 1.11,
            "var_1_inc": 0.01
        },
        "30755": {
            "var_1_base": 1.41,
            "time": 8000,
            "intro2": "Gây ${var_1} DMG, nhốt địch trong 8s."
        },
        "30795": {
            "var_1_base": 1.41,
            "var_2_base": 1.41
        },
        "30805": {
            "var_2_base": 0.81
        },
        "30822": {
            "var_2_effect": 65,
            "start_rnd": 0,
            "cd_rnd": 4,
            "intro2": "Gây ${var_1} sát thương; choáng ${time}s (không bị giải), giảm ${var_3} chakra."
        },
        "30823": {
            "var_3_effect": 65,
            "intro2": "Gây ${var_1} sát thương chakra và ${var_2} sát thương vật lý; choáng (không bị giải)."
        },
        "30832": {
            "start_rnd": 0,
            "cd_rnd": 3
        },
        "30833": {
            "var_2_effect": 65,
            "intro2": "Gây ${var_1} sát thương; choáng ${time}s (không bị giải)."
        },
        "30834": {
            "var_1_effect": 24,
            "var_1_base": 0.115,
            "var_1_inc": 0.015,
            "var_2_effect": 63,
            "var_2_base": 0.41,
            "var_2_inc": 0.01,
            "var_2_rat": 1,
            "intro2": "Susanoo: ${var_1} giải hiệu ứng xấu, hấp thụ sát thương chakra nhận vào, tồn tại ${time}s."
        },
        "30835": {
            "var_1_effect": 2,
            "intro2": "Gây ${var_1} sát thương chakra. Gây ${var_2} sát thương chakra liên tục."
        },
        "40921": {
            "quality": 6
        },
        "55001": {
            "name": "SR.H.M Hyosho",
            "intro2": "Tăng công vật lý ${var_2}, tăng thủ chakra ${var_1}."
        },
        "55002": {
            "name": "SR.F.Komu",
            "intro2": "Tăng công chakra ${var_2}, tăng thủ chakra ${var_1}."
        },
        "55003": {
            "name": "SR.M.J Kotan",
            "intro2": "Tăng thủ vật lý ${var_2}, tăng thủ chakra ${var_1}."
        },
        "55004": {
            "name": "SR.R.L Halo",
            "intro2": "Tăng chí mạng chakra ${var_2}, tăng công chakra ${var_1}, tăng thủ chakra ${var_3}."
        },
        "55005": {
            "name": "SR.Y.Lava River",
            "intro2": "Tăng thủ vật lý ${var_2}, tăng công chakra ${var_1}."
        },
        "55006": {
            "name": "SR.B.L Fist",
            "intro2": "Tăng chí mạng vật lý ${var_2}, tăng công vật lý ${var_1}, tăng thủ vật lý ${var_3}."
        },
        "55007": {
            "name": "SR.J.E Peeler",
            "intro2": "Tăng công vật lý ${var_2}, tăng thủ vật lý ${var_1}."
        },
        "55008": {
            "name": "SR.S.Joki Boi",
            "intro2": "Tăng công vật lý ${var_2}, tăng công chakra ${var_1}."
        },
        "55009": {
            "name": "SR.Y.Revive",
            "intro2": "Tăng HP ${var_2}."
        },
        "55010": {
            "name": "SR.G.Ko matsukami",
            "intro2": "Giảm sát thương vật lý nhận vào ${var_2}, giảm sát thương chakra nhận vào ${var_1}."
        },
        "55011": {
            "name": "SR.Âm Dương Độn",
            "intro2": "Tăng năng lượng khởi đầu ${var_2}."
        },
        "55012": {
            "name": "SR.Thuật Trị Liệu",
            "intro2": "Tăng năng lượng khởi đầu ${var_2}, tăng HP ${var_1}."
        },
        "55013": {
            "name": "SR.Kasumi Jusha",
            "intro2": "Tăng năng lượng khởi đầu ${var_2}, tăng công chakra ${var_1}, tăng công vật lý ${var_3}."
        },
        "110202": {
            "var_3_base": 0.18
        },
        "110203": {
            "var_3_base": 0.21
        },
        "110204": {
            "var_3_base": 0.24
        },
        "110205": {
            "var_3_base": 0.27
        },
        "110206": {
            "var_3_base": 0.3
        }
    },
    "hero_quality_mul": {
        "10020": {
            "hp": 1.2,
            "hp_inc": 1.2,
            "def": 1.1,
            "def_inc": 1.1,
            "mpdef": 1.1,
            "mpdef_inc": 1.1
        },
        "10820": {
            "hp": 1.1,
            "hp_inc": 1.1,
            "def": 1.1,
            "def_inc": 1.1,
            "mpdef": 1.1,
            "mpdef_inc": 1.1
        },
        "10830": {
            "hp": 1.2,
            "hp_inc": 1.2,
            "def": 1.4,
            "def_inc": 1.4,
            "mpdef": 1.4,
            "mpdef_inc": 1.4
        }
    },
    "rows_add": {
        "shop": [
            {
                "id": 160,
                "shop_type": 5,
                "box_id": 70078,
                "price_type": 11,
                "price": 0,
                "discount_info": "0",
                "name": "Thương nhân Nhẫn giới",
                "sort": -1
            },
            {
                "id": 155,
                "shop_type": 5,
                "box_id": 70057,
                "price_type": 11,
                "price": 1500,
                "discount_info": "0",
                "name": "Thương nhân Nhẫn giới",
                "sort": 0
            },
            {
                "id": 156,
                "shop_type": 5,
                "box_id": 70058,
                "price_type": 11,
                "price": 2000,
                "discount_info": "0",
                "name": "Thương nhân Nhẫn giới",
                "sort": 1
            },
            {
                "id": 157,
                "shop_type": 4,
                "box_id": 70059,
                "price_type": 10,
                "price": 800,
                "discount_info": "0",
                "name": "Thương nhân Đấu trường",
                "sort": 0
            },
            {
                "id": 158,
                "shop_type": 6,
                "box_id": 70060,
                "price_type": 12,
                "price": 1000,
                "discount_info": "0",
                "name": "Thương nhân Bang hội",
                "sort": 0
            },
            {
                "id": 159,
                "shop_type": 7,
                "box_id": 70077,
                "price_type": 13,
                "price": 400,
                "discount_info": "0",
                "name": "Thương nhân Ảnh",
                "sort": 0
            }
        ],
        "box_drop": [
            {
                "id": 126117,
                "box_id": 70078,
                "type": 1,
                "item_id": 10180,
                "amount": 1,
                "weight": 100
            },
            {
                "id": 75627,
                "box_id": 70057,
                "type": 1,
                "item_id": 11030,
                "amount": 1,
                "weight": 1
            },
            {
                "id": 75628,
                "box_id": 70058,
                "type": 2,
                "item_id": 40403,
                "amount": 1,
                "weight": 1
            },
            {
                "id": 75629,
                "box_id": 70059,
                "type": 2,
                "item_id": 40503,
                "amount": 1,
                "weight": 1
            },
            {
                "id": 75630,
                "box_id": 70060,
                "type": 2,
                "item_id": 40603,
                "amount": 1,
                "weight": 1
            },
            {
                "id": 75631,
                "box_id": 70077,
                "type": 6,
                "item_id": 20460,
                "amount": 4,
                "weight": 1
            },
            {
                "box_id": 81156,
                "weight": 1,
                "drop_limit": 0,
                "amount": 20,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 126099
            },
            {
                "box_id": 81151,
                "weight": 1,
                "drop_limit": 0,
                "amount": 150,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126100
            },
            {
                "box_id": 81152,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126101
            },
            {
                "box_id": 81153,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126102
            },
            {
                "box_id": 81154,
                "weight": 1,
                "drop_limit": 0,
                "amount": 60,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126103
            },
            {
                "box_id": 81155,
                "weight": 1,
                "drop_limit": 0,
                "amount": 40,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126104
            },
            {
                "box_id": 81156,
                "weight": 1,
                "drop_limit": 0,
                "amount": 20,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126105
            },
            {
                "box_id": 98211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10030,
                "next_id": 0,
                "type": 1,
                "id": 126106
            },
            {
                "box_id": 98211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 1,
                "day_limit": 0,
                "item_id": 31401,
                "next_id": 0,
                "type": 7,
                "id": 126107
            },
            {
                "box_id": 98211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 3,
                "day_limit": 0,
                "item_id": 21070,
                "next_id": 0,
                "type": 6,
                "id": 126108
            },
            {
                "box_id": 81951,
                "weight": 1,
                "drop_limit": 0,
                "amount": 55,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126109
            },
            {
                "box_id": 81952,
                "weight": 1,
                "drop_limit": 0,
                "amount": 34,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126110
            },
            {
                "box_id": 81953,
                "weight": 1,
                "drop_limit": 0,
                "amount": 21,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126111
            },
            {
                "box_id": 81954,
                "weight": 1,
                "drop_limit": 0,
                "amount": 13,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126112
            },
            {
                "box_id": 81955,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126113
            },
            {
                "box_id": 81956,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126114
            },
            {
                "box_id": 81957,
                "weight": 1,
                "drop_limit": 0,
                "amount": 3,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126115
            },
            {
                "box_id": 81958,
                "weight": 1,
                "drop_limit": 0,
                "amount": 2,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 126116
            },
            {
                "box_id": 105201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001804
            },
            {
                "box_id": 105201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001805
            },
            {
                "box_id": 105201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001806
            },
            {
                "box_id": 105201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001807
            },
            {
                "box_id": 105202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001808
            },
            {
                "box_id": 105202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001809
            },
            {
                "box_id": 105202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001810
            },
            {
                "box_id": 105202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001811
            },
            {
                "box_id": 105203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001812
            },
            {
                "box_id": 105203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001813
            },
            {
                "box_id": 105203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001814
            },
            {
                "box_id": 105203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001815
            },
            {
                "box_id": 105204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001816
            },
            {
                "box_id": 105204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001817
            },
            {
                "box_id": 105204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001818
            },
            {
                "box_id": 105204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001819
            },
            {
                "box_id": 105205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001820
            },
            {
                "box_id": 105205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001821
            },
            {
                "box_id": 105205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001822
            },
            {
                "box_id": 105205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001823
            },
            {
                "box_id": 105206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001824
            },
            {
                "box_id": 105206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001825
            },
            {
                "box_id": 105206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001826
            },
            {
                "box_id": 105206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001827
            },
            {
                "box_id": 105207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001828
            },
            {
                "box_id": 105207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001829
            },
            {
                "box_id": 105207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001830
            },
            {
                "box_id": 105207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001831
            },
            {
                "box_id": 105208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001832
            },
            {
                "box_id": 105208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001833
            },
            {
                "box_id": 105208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001834
            },
            {
                "box_id": 105208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001835
            },
            {
                "box_id": 105209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001836
            },
            {
                "box_id": 105209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001837
            },
            {
                "box_id": 105209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001838
            },
            {
                "box_id": 105209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001839
            },
            {
                "box_id": 105210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001840
            },
            {
                "box_id": 105210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 65000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001841
            },
            {
                "box_id": 105210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 4,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001842
            },
            {
                "box_id": 105210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001843
            },
            {
                "box_id": 105211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001844
            },
            {
                "box_id": 105211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001845
            },
            {
                "box_id": 105211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001846
            },
            {
                "box_id": 105211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001847
            },
            {
                "box_id": 105212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001848
            },
            {
                "box_id": 105212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001849
            },
            {
                "box_id": 105212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001850
            },
            {
                "box_id": 105212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001851
            },
            {
                "box_id": 105213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001852
            },
            {
                "box_id": 105213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001853
            },
            {
                "box_id": 105213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001854
            },
            {
                "box_id": 105213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001855
            },
            {
                "box_id": 105214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001856
            },
            {
                "box_id": 105214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001857
            },
            {
                "box_id": 105214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001858
            },
            {
                "box_id": 105214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001859
            },
            {
                "box_id": 105215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001860
            },
            {
                "box_id": 105215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001861
            },
            {
                "box_id": 105215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001862
            },
            {
                "box_id": 105215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001863
            },
            {
                "box_id": 105216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001864
            },
            {
                "box_id": 105216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001865
            },
            {
                "box_id": 105216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001866
            },
            {
                "box_id": 105216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001867
            },
            {
                "box_id": 105217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001868
            },
            {
                "box_id": 105217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001869
            },
            {
                "box_id": 105217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001870
            },
            {
                "box_id": 105217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001871
            },
            {
                "box_id": 105218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001872
            },
            {
                "box_id": 105218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001873
            },
            {
                "box_id": 105218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001874
            },
            {
                "box_id": 105218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001875
            },
            {
                "box_id": 105219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001876
            },
            {
                "box_id": 105219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001877
            },
            {
                "box_id": 105219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001878
            },
            {
                "box_id": 105219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001879
            },
            {
                "box_id": 105220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001880
            },
            {
                "box_id": 105220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001881
            },
            {
                "box_id": 105220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001882
            },
            {
                "box_id": 105220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001883
            },
            {
                "box_id": 105221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001884
            },
            {
                "box_id": 105221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001885
            },
            {
                "box_id": 105221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001886
            },
            {
                "box_id": 105221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001887
            },
            {
                "box_id": 105222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001888
            },
            {
                "box_id": 105222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001889
            },
            {
                "box_id": 105222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001890
            },
            {
                "box_id": 105222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001891
            },
            {
                "box_id": 105223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001892
            },
            {
                "box_id": 105223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001893
            },
            {
                "box_id": 105223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001894
            },
            {
                "box_id": 105223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001895
            },
            {
                "box_id": 105224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001896
            },
            {
                "box_id": 105224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001897
            },
            {
                "box_id": 105224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001898
            },
            {
                "box_id": 105224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001899
            },
            {
                "box_id": 105225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001900
            },
            {
                "box_id": 105225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001901
            },
            {
                "box_id": 105225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001902
            },
            {
                "box_id": 105225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001903
            },
            {
                "box_id": 105226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001904
            },
            {
                "box_id": 105226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001905
            },
            {
                "box_id": 105226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001906
            },
            {
                "box_id": 105226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001907
            },
            {
                "box_id": 105227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001908
            },
            {
                "box_id": 105227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001909
            },
            {
                "box_id": 105227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001910
            },
            {
                "box_id": 105227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001911
            },
            {
                "box_id": 105228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001912
            },
            {
                "box_id": 105228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001913
            },
            {
                "box_id": 105228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001914
            },
            {
                "box_id": 105228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001915
            },
            {
                "box_id": 105229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001916
            },
            {
                "box_id": 105229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001917
            },
            {
                "box_id": 105229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001918
            },
            {
                "box_id": 105229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001919
            },
            {
                "box_id": 105230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001920
            },
            {
                "box_id": 105230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001921
            },
            {
                "box_id": 105230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001922
            },
            {
                "box_id": 105230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001923
            },
            {
                "box_id": 105231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001924
            },
            {
                "box_id": 105231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001925
            },
            {
                "box_id": 105231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001926
            },
            {
                "box_id": 105231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001927
            },
            {
                "box_id": 105232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001928
            },
            {
                "box_id": 105232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001929
            },
            {
                "box_id": 105232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001930
            },
            {
                "box_id": 105232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001931
            },
            {
                "box_id": 105233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001932
            },
            {
                "box_id": 105233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001933
            },
            {
                "box_id": 105233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001934
            },
            {
                "box_id": 105233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001935
            },
            {
                "box_id": 105234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001936
            },
            {
                "box_id": 105234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001937
            },
            {
                "box_id": 105234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001938
            },
            {
                "box_id": 105234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001939
            },
            {
                "box_id": 105235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001940
            },
            {
                "box_id": 105235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001941
            },
            {
                "box_id": 105235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001942
            },
            {
                "box_id": 105235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001943
            },
            {
                "box_id": 105236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001944
            },
            {
                "box_id": 105236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001945
            },
            {
                "box_id": 105236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001946
            },
            {
                "box_id": 105236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001947
            },
            {
                "box_id": 105237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001948
            },
            {
                "box_id": 105237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001949
            },
            {
                "box_id": 105237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001950
            },
            {
                "box_id": 105237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001951
            },
            {
                "box_id": 105238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001952
            },
            {
                "box_id": 105238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001953
            },
            {
                "box_id": 105238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001954
            },
            {
                "box_id": 105238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001955
            },
            {
                "box_id": 105239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001956
            },
            {
                "box_id": 105239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001957
            },
            {
                "box_id": 105239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001958
            },
            {
                "box_id": 105239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001959
            },
            {
                "box_id": 105240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001960
            },
            {
                "box_id": 105240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001961
            },
            {
                "box_id": 105240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001962
            },
            {
                "box_id": 105240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001963
            },
            {
                "box_id": 105241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001964
            },
            {
                "box_id": 105241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001965
            },
            {
                "box_id": 105241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001966
            },
            {
                "box_id": 105241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001967
            },
            {
                "box_id": 105242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001968
            },
            {
                "box_id": 105242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001969
            },
            {
                "box_id": 105242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001970
            },
            {
                "box_id": 105242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001971
            },
            {
                "box_id": 105243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001972
            },
            {
                "box_id": 105243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001973
            },
            {
                "box_id": 105243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001974
            },
            {
                "box_id": 105243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001975
            },
            {
                "box_id": 105244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001976
            },
            {
                "box_id": 105244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001977
            },
            {
                "box_id": 105244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001978
            },
            {
                "box_id": 105244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001979
            },
            {
                "box_id": 105245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001980
            },
            {
                "box_id": 105245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001981
            },
            {
                "box_id": 105245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001982
            },
            {
                "box_id": 105245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001983
            },
            {
                "box_id": 105246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001984
            },
            {
                "box_id": 105246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001985
            },
            {
                "box_id": 105246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001986
            },
            {
                "box_id": 105246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001987
            },
            {
                "box_id": 105247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001988
            },
            {
                "box_id": 105247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001989
            },
            {
                "box_id": 105247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001990
            },
            {
                "box_id": 105247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001991
            },
            {
                "box_id": 105248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001992
            },
            {
                "box_id": 105248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001993
            },
            {
                "box_id": 105248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001994
            },
            {
                "box_id": 105248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001995
            },
            {
                "box_id": 105249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12001996
            },
            {
                "box_id": 105249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12001997
            },
            {
                "box_id": 105249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12001998
            },
            {
                "box_id": 105249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12001999
            },
            {
                "box_id": 105250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002000
            },
            {
                "box_id": 105250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002001
            },
            {
                "box_id": 105250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002002
            },
            {
                "box_id": 105250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002003
            },
            {
                "box_id": 110201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002804
            },
            {
                "box_id": 110201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002805
            },
            {
                "box_id": 110201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002806
            },
            {
                "box_id": 110201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002807
            },
            {
                "box_id": 110202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002808
            },
            {
                "box_id": 110202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002809
            },
            {
                "box_id": 110202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002810
            },
            {
                "box_id": 110202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002811
            },
            {
                "box_id": 110203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002812
            },
            {
                "box_id": 110203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002813
            },
            {
                "box_id": 110203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002814
            },
            {
                "box_id": 110203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002815
            },
            {
                "box_id": 110204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002816
            },
            {
                "box_id": 110204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002817
            },
            {
                "box_id": 110204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002818
            },
            {
                "box_id": 110204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002819
            },
            {
                "box_id": 110205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002820
            },
            {
                "box_id": 110205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002821
            },
            {
                "box_id": 110205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002822
            },
            {
                "box_id": 110205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002823
            },
            {
                "box_id": 110206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002824
            },
            {
                "box_id": 110206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002825
            },
            {
                "box_id": 110206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002826
            },
            {
                "box_id": 110206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002827
            },
            {
                "box_id": 110207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002828
            },
            {
                "box_id": 110207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002829
            },
            {
                "box_id": 110207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002830
            },
            {
                "box_id": 110207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002831
            },
            {
                "box_id": 110208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002832
            },
            {
                "box_id": 110208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002833
            },
            {
                "box_id": 110208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002834
            },
            {
                "box_id": 110208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002835
            },
            {
                "box_id": 110209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002836
            },
            {
                "box_id": 110209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002837
            },
            {
                "box_id": 110209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002838
            },
            {
                "box_id": 110209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002839
            },
            {
                "box_id": 110210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002840
            },
            {
                "box_id": 110210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 70000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002841
            },
            {
                "box_id": 110210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002842
            },
            {
                "box_id": 110210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002843
            },
            {
                "box_id": 110211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002844
            },
            {
                "box_id": 110211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002845
            },
            {
                "box_id": 110211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002846
            },
            {
                "box_id": 110211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002847
            },
            {
                "box_id": 110212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002848
            },
            {
                "box_id": 110212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002849
            },
            {
                "box_id": 110212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002850
            },
            {
                "box_id": 110212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002851
            },
            {
                "box_id": 110213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002852
            },
            {
                "box_id": 110213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002853
            },
            {
                "box_id": 110213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002854
            },
            {
                "box_id": 110213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002855
            },
            {
                "box_id": 110214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002856
            },
            {
                "box_id": 110214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002857
            },
            {
                "box_id": 110214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002858
            },
            {
                "box_id": 110214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002859
            },
            {
                "box_id": 110215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002860
            },
            {
                "box_id": 110215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002861
            },
            {
                "box_id": 110215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002862
            },
            {
                "box_id": 110215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002863
            },
            {
                "box_id": 110216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002864
            },
            {
                "box_id": 110216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002865
            },
            {
                "box_id": 110216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002866
            },
            {
                "box_id": 110216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002867
            },
            {
                "box_id": 110217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002868
            },
            {
                "box_id": 110217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002869
            },
            {
                "box_id": 110217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002870
            },
            {
                "box_id": 110217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002871
            },
            {
                "box_id": 110218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002872
            },
            {
                "box_id": 110218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002873
            },
            {
                "box_id": 110218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002874
            },
            {
                "box_id": 110218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002875
            },
            {
                "box_id": 110219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002876
            },
            {
                "box_id": 110219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002877
            },
            {
                "box_id": 110219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002878
            },
            {
                "box_id": 110219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002879
            },
            {
                "box_id": 110220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002880
            },
            {
                "box_id": 110220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002881
            },
            {
                "box_id": 110220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002882
            },
            {
                "box_id": 110220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002883
            },
            {
                "box_id": 110221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002884
            },
            {
                "box_id": 110221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002885
            },
            {
                "box_id": 110221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002886
            },
            {
                "box_id": 110221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002887
            },
            {
                "box_id": 110222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002888
            },
            {
                "box_id": 110222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002889
            },
            {
                "box_id": 110222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002890
            },
            {
                "box_id": 110222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002891
            },
            {
                "box_id": 110223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002892
            },
            {
                "box_id": 110223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002893
            },
            {
                "box_id": 110223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002894
            },
            {
                "box_id": 110223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002895
            },
            {
                "box_id": 110224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002896
            },
            {
                "box_id": 110224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002897
            },
            {
                "box_id": 110224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002898
            },
            {
                "box_id": 110224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002899
            },
            {
                "box_id": 110225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002900
            },
            {
                "box_id": 110225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002901
            },
            {
                "box_id": 110225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002902
            },
            {
                "box_id": 110225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002903
            },
            {
                "box_id": 110226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002904
            },
            {
                "box_id": 110226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002905
            },
            {
                "box_id": 110226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002906
            },
            {
                "box_id": 110226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002907
            },
            {
                "box_id": 110227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002908
            },
            {
                "box_id": 110227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002909
            },
            {
                "box_id": 110227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002910
            },
            {
                "box_id": 110227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002911
            },
            {
                "box_id": 110228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002912
            },
            {
                "box_id": 110228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002913
            },
            {
                "box_id": 110228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002914
            },
            {
                "box_id": 110228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002915
            },
            {
                "box_id": 110229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002916
            },
            {
                "box_id": 110229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002917
            },
            {
                "box_id": 110229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002918
            },
            {
                "box_id": 110229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002919
            },
            {
                "box_id": 110230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002920
            },
            {
                "box_id": 110230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002921
            },
            {
                "box_id": 110230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002922
            },
            {
                "box_id": 110230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002923
            },
            {
                "box_id": 110231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002924
            },
            {
                "box_id": 110231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002925
            },
            {
                "box_id": 110231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002926
            },
            {
                "box_id": 110231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002927
            },
            {
                "box_id": 110232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002928
            },
            {
                "box_id": 110232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002929
            },
            {
                "box_id": 110232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002930
            },
            {
                "box_id": 110232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002931
            },
            {
                "box_id": 110233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002932
            },
            {
                "box_id": 110233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002933
            },
            {
                "box_id": 110233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002934
            },
            {
                "box_id": 110233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002935
            },
            {
                "box_id": 110234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002936
            },
            {
                "box_id": 110234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002937
            },
            {
                "box_id": 110234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002938
            },
            {
                "box_id": 110234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002939
            },
            {
                "box_id": 110235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002940
            },
            {
                "box_id": 110235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002941
            },
            {
                "box_id": 110235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002942
            },
            {
                "box_id": 110235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002943
            },
            {
                "box_id": 110236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002944
            },
            {
                "box_id": 110236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002945
            },
            {
                "box_id": 110236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002946
            },
            {
                "box_id": 110236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002947
            },
            {
                "box_id": 110237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002948
            },
            {
                "box_id": 110237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002949
            },
            {
                "box_id": 110237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002950
            },
            {
                "box_id": 110237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002951
            },
            {
                "box_id": 110238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002952
            },
            {
                "box_id": 110238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002953
            },
            {
                "box_id": 110238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002954
            },
            {
                "box_id": 110238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002955
            },
            {
                "box_id": 110239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002956
            },
            {
                "box_id": 110239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002957
            },
            {
                "box_id": 110239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002958
            },
            {
                "box_id": 110239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002959
            },
            {
                "box_id": 110240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002960
            },
            {
                "box_id": 110240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002961
            },
            {
                "box_id": 110240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002962
            },
            {
                "box_id": 110240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002963
            },
            {
                "box_id": 110241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002964
            },
            {
                "box_id": 110241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002965
            },
            {
                "box_id": 110241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002966
            },
            {
                "box_id": 110241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002967
            },
            {
                "box_id": 110242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002968
            },
            {
                "box_id": 110242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002969
            },
            {
                "box_id": 110242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002970
            },
            {
                "box_id": 110242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002971
            },
            {
                "box_id": 110243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002972
            },
            {
                "box_id": 110243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002973
            },
            {
                "box_id": 110243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002974
            },
            {
                "box_id": 110243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002975
            },
            {
                "box_id": 110244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002976
            },
            {
                "box_id": 110244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002977
            },
            {
                "box_id": 110244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002978
            },
            {
                "box_id": 110244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002979
            },
            {
                "box_id": 110245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002980
            },
            {
                "box_id": 110245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002981
            },
            {
                "box_id": 110245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002982
            },
            {
                "box_id": 110245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002983
            },
            {
                "box_id": 110246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002984
            },
            {
                "box_id": 110246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002985
            },
            {
                "box_id": 110246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002986
            },
            {
                "box_id": 110246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002987
            },
            {
                "box_id": 110247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002988
            },
            {
                "box_id": 110247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002989
            },
            {
                "box_id": 110247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002990
            },
            {
                "box_id": 110247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002991
            },
            {
                "box_id": 110248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002992
            },
            {
                "box_id": 110248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002993
            },
            {
                "box_id": 110248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002994
            },
            {
                "box_id": 110248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002995
            },
            {
                "box_id": 110249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12002996
            },
            {
                "box_id": 110249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12002997
            },
            {
                "box_id": 110249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12002998
            },
            {
                "box_id": 110249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12002999
            },
            {
                "box_id": 110250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003000
            },
            {
                "box_id": 110250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003001
            },
            {
                "box_id": 110250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003002
            },
            {
                "box_id": 110250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003003
            },
            {
                "box_id": 115201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003804
            },
            {
                "box_id": 115201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003805
            },
            {
                "box_id": 115201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003806
            },
            {
                "box_id": 115201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003807
            },
            {
                "box_id": 115202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003808
            },
            {
                "box_id": 115202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003809
            },
            {
                "box_id": 115202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003810
            },
            {
                "box_id": 115202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003811
            },
            {
                "box_id": 115203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003812
            },
            {
                "box_id": 115203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003813
            },
            {
                "box_id": 115203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003814
            },
            {
                "box_id": 115203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003815
            },
            {
                "box_id": 115204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003816
            },
            {
                "box_id": 115204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003817
            },
            {
                "box_id": 115204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003818
            },
            {
                "box_id": 115204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003819
            },
            {
                "box_id": 115205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003820
            },
            {
                "box_id": 115205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003821
            },
            {
                "box_id": 115205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003822
            },
            {
                "box_id": 115205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003823
            },
            {
                "box_id": 115206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003824
            },
            {
                "box_id": 115206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003825
            },
            {
                "box_id": 115206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003826
            },
            {
                "box_id": 115206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003827
            },
            {
                "box_id": 115207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003828
            },
            {
                "box_id": 115207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003829
            },
            {
                "box_id": 115207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003830
            },
            {
                "box_id": 115207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003831
            },
            {
                "box_id": 115208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003832
            },
            {
                "box_id": 115208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003833
            },
            {
                "box_id": 115208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003834
            },
            {
                "box_id": 115208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003835
            },
            {
                "box_id": 115209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003836
            },
            {
                "box_id": 115209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003837
            },
            {
                "box_id": 115209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003838
            },
            {
                "box_id": 115209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003839
            },
            {
                "box_id": 115210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003840
            },
            {
                "box_id": 115210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 75000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003841
            },
            {
                "box_id": 115210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003842
            },
            {
                "box_id": 115210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003843
            },
            {
                "box_id": 115211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003844
            },
            {
                "box_id": 115211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003845
            },
            {
                "box_id": 115211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003846
            },
            {
                "box_id": 115211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003847
            },
            {
                "box_id": 115212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003848
            },
            {
                "box_id": 115212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003849
            },
            {
                "box_id": 115212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003850
            },
            {
                "box_id": 115212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003851
            },
            {
                "box_id": 115213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003852
            },
            {
                "box_id": 115213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003853
            },
            {
                "box_id": 115213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003854
            },
            {
                "box_id": 115213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003855
            },
            {
                "box_id": 115214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003856
            },
            {
                "box_id": 115214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003857
            },
            {
                "box_id": 115214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003858
            },
            {
                "box_id": 115214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003859
            },
            {
                "box_id": 115215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003860
            },
            {
                "box_id": 115215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003861
            },
            {
                "box_id": 115215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003862
            },
            {
                "box_id": 115215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003863
            },
            {
                "box_id": 115216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003864
            },
            {
                "box_id": 115216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003865
            },
            {
                "box_id": 115216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003866
            },
            {
                "box_id": 115216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003867
            },
            {
                "box_id": 115217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003868
            },
            {
                "box_id": 115217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003869
            },
            {
                "box_id": 115217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003870
            },
            {
                "box_id": 115217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003871
            },
            {
                "box_id": 115218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003872
            },
            {
                "box_id": 115218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003873
            },
            {
                "box_id": 115218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003874
            },
            {
                "box_id": 115218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003875
            },
            {
                "box_id": 115219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003876
            },
            {
                "box_id": 115219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003877
            },
            {
                "box_id": 115219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003878
            },
            {
                "box_id": 115219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003879
            },
            {
                "box_id": 115220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003880
            },
            {
                "box_id": 115220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 85000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003881
            },
            {
                "box_id": 115220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003882
            },
            {
                "box_id": 115220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003883
            },
            {
                "box_id": 115221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003884
            },
            {
                "box_id": 115221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003885
            },
            {
                "box_id": 115221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003886
            },
            {
                "box_id": 115221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003887
            },
            {
                "box_id": 115222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003888
            },
            {
                "box_id": 115222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003889
            },
            {
                "box_id": 115222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003890
            },
            {
                "box_id": 115222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003891
            },
            {
                "box_id": 115223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003892
            },
            {
                "box_id": 115223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003893
            },
            {
                "box_id": 115223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003894
            },
            {
                "box_id": 115223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003895
            },
            {
                "box_id": 115224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003896
            },
            {
                "box_id": 115224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003897
            },
            {
                "box_id": 115224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003898
            },
            {
                "box_id": 115224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003899
            },
            {
                "box_id": 115225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003900
            },
            {
                "box_id": 115225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003901
            },
            {
                "box_id": 115225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003902
            },
            {
                "box_id": 115225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003903
            },
            {
                "box_id": 115226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003904
            },
            {
                "box_id": 115226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003905
            },
            {
                "box_id": 115226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003906
            },
            {
                "box_id": 115226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003907
            },
            {
                "box_id": 115227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003908
            },
            {
                "box_id": 115227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003909
            },
            {
                "box_id": 115227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003910
            },
            {
                "box_id": 115227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003911
            },
            {
                "box_id": 115228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003912
            },
            {
                "box_id": 115228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003913
            },
            {
                "box_id": 115228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003914
            },
            {
                "box_id": 115228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003915
            },
            {
                "box_id": 115229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003916
            },
            {
                "box_id": 115229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003917
            },
            {
                "box_id": 115229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003918
            },
            {
                "box_id": 115229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003919
            },
            {
                "box_id": 115230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003920
            },
            {
                "box_id": 115230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 95000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003921
            },
            {
                "box_id": 115230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003922
            },
            {
                "box_id": 115230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003923
            },
            {
                "box_id": 115231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003924
            },
            {
                "box_id": 115231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003925
            },
            {
                "box_id": 115231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003926
            },
            {
                "box_id": 115231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003927
            },
            {
                "box_id": 115232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003928
            },
            {
                "box_id": 115232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003929
            },
            {
                "box_id": 115232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003930
            },
            {
                "box_id": 115232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003931
            },
            {
                "box_id": 115233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003932
            },
            {
                "box_id": 115233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003933
            },
            {
                "box_id": 115233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003934
            },
            {
                "box_id": 115233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003935
            },
            {
                "box_id": 115234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003936
            },
            {
                "box_id": 115234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003937
            },
            {
                "box_id": 115234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003938
            },
            {
                "box_id": 115234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003939
            },
            {
                "box_id": 115235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003940
            },
            {
                "box_id": 115235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003941
            },
            {
                "box_id": 115235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003942
            },
            {
                "box_id": 115235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003943
            },
            {
                "box_id": 115236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003944
            },
            {
                "box_id": 115236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003945
            },
            {
                "box_id": 115236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003946
            },
            {
                "box_id": 115236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003947
            },
            {
                "box_id": 115237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003948
            },
            {
                "box_id": 115237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003949
            },
            {
                "box_id": 115237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003950
            },
            {
                "box_id": 115237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003951
            },
            {
                "box_id": 115238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003952
            },
            {
                "box_id": 115238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003953
            },
            {
                "box_id": 115238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003954
            },
            {
                "box_id": 115238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003955
            },
            {
                "box_id": 115239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003956
            },
            {
                "box_id": 115239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003957
            },
            {
                "box_id": 115239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003958
            },
            {
                "box_id": 115239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003959
            },
            {
                "box_id": 115240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003960
            },
            {
                "box_id": 115240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 105000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003961
            },
            {
                "box_id": 115240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003962
            },
            {
                "box_id": 115240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003963
            },
            {
                "box_id": 115241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003964
            },
            {
                "box_id": 115241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003965
            },
            {
                "box_id": 115241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003966
            },
            {
                "box_id": 115241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003967
            },
            {
                "box_id": 115242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003968
            },
            {
                "box_id": 115242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003969
            },
            {
                "box_id": 115242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003970
            },
            {
                "box_id": 115242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003971
            },
            {
                "box_id": 115243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003972
            },
            {
                "box_id": 115243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003973
            },
            {
                "box_id": 115243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003974
            },
            {
                "box_id": 115243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003975
            },
            {
                "box_id": 115244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003976
            },
            {
                "box_id": 115244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003977
            },
            {
                "box_id": 115244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003978
            },
            {
                "box_id": 115244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003979
            },
            {
                "box_id": 115245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003980
            },
            {
                "box_id": 115245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003981
            },
            {
                "box_id": 115245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003982
            },
            {
                "box_id": 115245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003983
            },
            {
                "box_id": 115246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003984
            },
            {
                "box_id": 115246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003985
            },
            {
                "box_id": 115246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003986
            },
            {
                "box_id": 115246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003987
            },
            {
                "box_id": 115247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003988
            },
            {
                "box_id": 115247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003989
            },
            {
                "box_id": 115247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003990
            },
            {
                "box_id": 115247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003991
            },
            {
                "box_id": 115248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003992
            },
            {
                "box_id": 115248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003993
            },
            {
                "box_id": 115248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003994
            },
            {
                "box_id": 115248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003995
            },
            {
                "box_id": 115249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12003996
            },
            {
                "box_id": 115249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12003997
            },
            {
                "box_id": 115249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12003998
            },
            {
                "box_id": 115249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12003999
            },
            {
                "box_id": 115250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004000
            },
            {
                "box_id": 115250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 115000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004001
            },
            {
                "box_id": 115250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004002
            },
            {
                "box_id": 115250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004003
            },
            {
                "box_id": 120201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004804
            },
            {
                "box_id": 120201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004805
            },
            {
                "box_id": 120201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004806
            },
            {
                "box_id": 120201,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004807
            },
            {
                "box_id": 120202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004808
            },
            {
                "box_id": 120202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004809
            },
            {
                "box_id": 120202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004810
            },
            {
                "box_id": 120202,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004811
            },
            {
                "box_id": 120203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004812
            },
            {
                "box_id": 120203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004813
            },
            {
                "box_id": 120203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004814
            },
            {
                "box_id": 120203,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004815
            },
            {
                "box_id": 120204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004816
            },
            {
                "box_id": 120204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004817
            },
            {
                "box_id": 120204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004818
            },
            {
                "box_id": 120204,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004819
            },
            {
                "box_id": 120205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004820
            },
            {
                "box_id": 120205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004821
            },
            {
                "box_id": 120205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004822
            },
            {
                "box_id": 120205,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004823
            },
            {
                "box_id": 120206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004824
            },
            {
                "box_id": 120206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004825
            },
            {
                "box_id": 120206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004826
            },
            {
                "box_id": 120206,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004827
            },
            {
                "box_id": 120207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004828
            },
            {
                "box_id": 120207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004829
            },
            {
                "box_id": 120207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004830
            },
            {
                "box_id": 120207,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004831
            },
            {
                "box_id": 120208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004832
            },
            {
                "box_id": 120208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004833
            },
            {
                "box_id": 120208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004834
            },
            {
                "box_id": 120208,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004835
            },
            {
                "box_id": 120209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004836
            },
            {
                "box_id": 120209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004837
            },
            {
                "box_id": 120209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004838
            },
            {
                "box_id": 120209,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004839
            },
            {
                "box_id": 120210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004840
            },
            {
                "box_id": 120210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 80000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004841
            },
            {
                "box_id": 120210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 5,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004842
            },
            {
                "box_id": 120210,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004843
            },
            {
                "box_id": 120211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004844
            },
            {
                "box_id": 120211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004845
            },
            {
                "box_id": 120211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004846
            },
            {
                "box_id": 120211,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004847
            },
            {
                "box_id": 120212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004848
            },
            {
                "box_id": 120212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004849
            },
            {
                "box_id": 120212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004850
            },
            {
                "box_id": 120212,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004851
            },
            {
                "box_id": 120213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004852
            },
            {
                "box_id": 120213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004853
            },
            {
                "box_id": 120213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004854
            },
            {
                "box_id": 120213,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004855
            },
            {
                "box_id": 120214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004856
            },
            {
                "box_id": 120214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004857
            },
            {
                "box_id": 120214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004858
            },
            {
                "box_id": 120214,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004859
            },
            {
                "box_id": 120215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004860
            },
            {
                "box_id": 120215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004861
            },
            {
                "box_id": 120215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004862
            },
            {
                "box_id": 120215,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004863
            },
            {
                "box_id": 120216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004864
            },
            {
                "box_id": 120216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004865
            },
            {
                "box_id": 120216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004866
            },
            {
                "box_id": 120216,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004867
            },
            {
                "box_id": 120217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004868
            },
            {
                "box_id": 120217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004869
            },
            {
                "box_id": 120217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004870
            },
            {
                "box_id": 120217,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004871
            },
            {
                "box_id": 120218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004872
            },
            {
                "box_id": 120218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004873
            },
            {
                "box_id": 120218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004874
            },
            {
                "box_id": 120218,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004875
            },
            {
                "box_id": 120219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004876
            },
            {
                "box_id": 120219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004877
            },
            {
                "box_id": 120219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004878
            },
            {
                "box_id": 120219,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004879
            },
            {
                "box_id": 120220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004880
            },
            {
                "box_id": 120220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 90000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004881
            },
            {
                "box_id": 120220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004882
            },
            {
                "box_id": 120220,
                "weight": 1,
                "drop_limit": 0,
                "amount": 9,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004883
            },
            {
                "box_id": 120221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004884
            },
            {
                "box_id": 120221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004885
            },
            {
                "box_id": 120221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004886
            },
            {
                "box_id": 120221,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004887
            },
            {
                "box_id": 120222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004888
            },
            {
                "box_id": 120222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004889
            },
            {
                "box_id": 120222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004890
            },
            {
                "box_id": 120222,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004891
            },
            {
                "box_id": 120223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004892
            },
            {
                "box_id": 120223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004893
            },
            {
                "box_id": 120223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004894
            },
            {
                "box_id": 120223,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004895
            },
            {
                "box_id": 120224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004896
            },
            {
                "box_id": 120224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004897
            },
            {
                "box_id": 120224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004898
            },
            {
                "box_id": 120224,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004899
            },
            {
                "box_id": 120225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004900
            },
            {
                "box_id": 120225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004901
            },
            {
                "box_id": 120225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004902
            },
            {
                "box_id": 120225,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004903
            },
            {
                "box_id": 120226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004904
            },
            {
                "box_id": 120226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004905
            },
            {
                "box_id": 120226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004906
            },
            {
                "box_id": 120226,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004907
            },
            {
                "box_id": 120227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004908
            },
            {
                "box_id": 120227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004909
            },
            {
                "box_id": 120227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004910
            },
            {
                "box_id": 120227,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004911
            },
            {
                "box_id": 120228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004912
            },
            {
                "box_id": 120228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004913
            },
            {
                "box_id": 120228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004914
            },
            {
                "box_id": 120228,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004915
            },
            {
                "box_id": 120229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004916
            },
            {
                "box_id": 120229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004917
            },
            {
                "box_id": 120229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004918
            },
            {
                "box_id": 120229,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004919
            },
            {
                "box_id": 120230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004920
            },
            {
                "box_id": 120230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 100000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004921
            },
            {
                "box_id": 120230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 6,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004922
            },
            {
                "box_id": 120230,
                "weight": 1,
                "drop_limit": 0,
                "amount": 10,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004923
            },
            {
                "box_id": 120231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004924
            },
            {
                "box_id": 120231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004925
            },
            {
                "box_id": 120231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004926
            },
            {
                "box_id": 120231,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004927
            },
            {
                "box_id": 120232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004928
            },
            {
                "box_id": 120232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004929
            },
            {
                "box_id": 120232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004930
            },
            {
                "box_id": 120232,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004931
            },
            {
                "box_id": 120233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004932
            },
            {
                "box_id": 120233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004933
            },
            {
                "box_id": 120233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004934
            },
            {
                "box_id": 120233,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004935
            },
            {
                "box_id": 120234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004936
            },
            {
                "box_id": 120234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004937
            },
            {
                "box_id": 120234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004938
            },
            {
                "box_id": 120234,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004939
            },
            {
                "box_id": 120235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004940
            },
            {
                "box_id": 120235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004941
            },
            {
                "box_id": 120235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004942
            },
            {
                "box_id": 120235,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004943
            },
            {
                "box_id": 120236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004944
            },
            {
                "box_id": 120236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004945
            },
            {
                "box_id": 120236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004946
            },
            {
                "box_id": 120236,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004947
            },
            {
                "box_id": 120237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004948
            },
            {
                "box_id": 120237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004949
            },
            {
                "box_id": 120237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004950
            },
            {
                "box_id": 120237,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004951
            },
            {
                "box_id": 120238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004952
            },
            {
                "box_id": 120238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004953
            },
            {
                "box_id": 120238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004954
            },
            {
                "box_id": 120238,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004955
            },
            {
                "box_id": 120239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004956
            },
            {
                "box_id": 120239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004957
            },
            {
                "box_id": 120239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004958
            },
            {
                "box_id": 120239,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004959
            },
            {
                "box_id": 120240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004960
            },
            {
                "box_id": 120240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 110000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004961
            },
            {
                "box_id": 120240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 7,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004962
            },
            {
                "box_id": 120240,
                "weight": 1,
                "drop_limit": 0,
                "amount": 11,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004963
            },
            {
                "box_id": 120241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004964
            },
            {
                "box_id": 120241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004965
            },
            {
                "box_id": 120241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004966
            },
            {
                "box_id": 120241,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004967
            },
            {
                "box_id": 120242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004968
            },
            {
                "box_id": 120242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004969
            },
            {
                "box_id": 120242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004970
            },
            {
                "box_id": 120242,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004971
            },
            {
                "box_id": 120243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004972
            },
            {
                "box_id": 120243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004973
            },
            {
                "box_id": 120243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004974
            },
            {
                "box_id": 120243,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004975
            },
            {
                "box_id": 120244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004976
            },
            {
                "box_id": 120244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004977
            },
            {
                "box_id": 120244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004978
            },
            {
                "box_id": 120244,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004979
            },
            {
                "box_id": 120245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004980
            },
            {
                "box_id": 120245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004981
            },
            {
                "box_id": 120245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004982
            },
            {
                "box_id": 120245,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004983
            },
            {
                "box_id": 120246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004984
            },
            {
                "box_id": 120246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004985
            },
            {
                "box_id": 120246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004986
            },
            {
                "box_id": 120246,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004987
            },
            {
                "box_id": 120247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004988
            },
            {
                "box_id": 120247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004989
            },
            {
                "box_id": 120247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004990
            },
            {
                "box_id": 120247,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004991
            },
            {
                "box_id": 120248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004992
            },
            {
                "box_id": 120248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004993
            },
            {
                "box_id": 120248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004994
            },
            {
                "box_id": 120248,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004995
            },
            {
                "box_id": 120249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12004996
            },
            {
                "box_id": 120249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12004997
            },
            {
                "box_id": 120249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12004998
            },
            {
                "box_id": 120249,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12004999
            },
            {
                "box_id": 120250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 5,
                "id": 12005000
            },
            {
                "box_id": 120250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 120000,
                "day_limit": 0,
                "item_id": 0,
                "next_id": 0,
                "type": 4,
                "id": 12005001
            },
            {
                "box_id": 120250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 8,
                "day_limit": 0,
                "item_id": 10140,
                "next_id": 0,
                "type": 1,
                "id": 12005002
            },
            {
                "box_id": 120250,
                "weight": 1,
                "drop_limit": 0,
                "amount": 12,
                "day_limit": 0,
                "item_id": 10420,
                "next_id": 0,
                "type": 1,
                "id": 12005003
            }
        ],
        "equip": [
            {
                "img_id": "40401",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +1%, bạo kích ninjutsu +1%, ô 4",
                "offer_pc": 0,
                "skill": 60401,
                "quality": 1,
                "forge_coin": 10000,
                "forge_id": 40402,
                "id": 40401,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv1",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40402",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +2%, bạo kích ninjutsu +2%, ô 4",
                "offer_pc": 0,
                "skill": 60402,
                "quality": 2,
                "forge_coin": 20000,
                "forge_id": 40403,
                "id": 40402,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv2",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40403",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +3%, bạo kích ninjutsu +3%, ô 4",
                "offer_pc": 0,
                "skill": 60403,
                "quality": 2,
                "forge_coin": 30000,
                "forge_id": 40404,
                "id": 40403,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv3",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40404",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +4%, bạo kích ninjutsu +4%, ô 4",
                "offer_pc": 0,
                "skill": 60404,
                "quality": 3,
                "forge_coin": 50000,
                "forge_id": 40405,
                "id": 40404,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv4",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40405",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +5%, bạo kích ninjutsu +5%, ô 4",
                "offer_pc": 0,
                "skill": 60405,
                "quality": 3,
                "forge_coin": 100000,
                "forge_id": 40406,
                "id": 40405,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv5",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40406",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +6%, bạo kích ninjutsu +6%, ô 4",
                "offer_pc": 0,
                "skill": 60406,
                "quality": 4,
                "forge_coin": 200000,
                "forge_id": 40407,
                "id": 40406,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv6",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40407",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +8%, bạo kích ninjutsu +8%, ô 4",
                "offer_pc": 0,
                "skill": 60407,
                "quality": 4,
                "forge_coin": 300000,
                "forge_id": 40408,
                "id": 40407,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv7",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40408",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +10%, bạo kích ninjutsu +10%, ô 4",
                "offer_pc": 0,
                "skill": 60408,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 40409,
                "id": 40408,
                "type": 3,
                "forge_item_amount": 30,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 10040,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv8",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40409",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +12%, bạo kích ninjutsu +12%, ô 4",
                "offer_pc": 0,
                "skill": 60409,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 40410,
                "id": 40409,
                "type": 3,
                "forge_item_amount": 100,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 10430,
                "skill_pos": "4",
                "forge_amount": 4,
                "name": "Hổ Phách lv9",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40410",
                "mp_cri": 0,
                "intro": "Bạo kích vật lý +15%, bạo kích ninjutsu +15%, ô 4",
                "offer_pc": 0,
                "skill": 60410,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 0,
                "id": 40410,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "4",
                "forge_amount": 0,
                "name": "Hổ Phách lv10",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40501",
                "mp_cri": 0,
                "intro": "Né tránh +1%, ô 5",
                "offer_pc": 0,
                "skill": 60501,
                "quality": 1,
                "forge_coin": 10000,
                "forge_id": 40502,
                "id": 40501,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv1",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40502",
                "mp_cri": 0,
                "intro": "Né tránh +1,5%, ô 5",
                "offer_pc": 0,
                "skill": 60502,
                "quality": 2,
                "forge_coin": 20000,
                "forge_id": 40503,
                "id": 40502,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv2",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40503",
                "mp_cri": 0,
                "intro": "Né tránh +2%, ô 5",
                "offer_pc": 0,
                "skill": 60503,
                "quality": 2,
                "forge_coin": 30000,
                "forge_id": 40504,
                "id": 40503,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv3",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40504",
                "mp_cri": 0,
                "intro": "Né tránh +3%, ô 5",
                "offer_pc": 0,
                "skill": 60504,
                "quality": 3,
                "forge_coin": 50000,
                "forge_id": 40505,
                "id": 40504,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv4",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40505",
                "mp_cri": 0,
                "intro": "Né tránh +4%, ô 5",
                "offer_pc": 0,
                "skill": 60505,
                "quality": 3,
                "forge_coin": 100000,
                "forge_id": 40506,
                "id": 40505,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv5",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40506",
                "mp_cri": 0,
                "intro": "Né tránh +5%, ô 5",
                "offer_pc": 0,
                "skill": 60506,
                "quality": 4,
                "forge_coin": 200000,
                "forge_id": 40507,
                "id": 40506,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv6",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40507",
                "mp_cri": 0,
                "intro": "Né tránh +6%, ô 5",
                "offer_pc": 0,
                "skill": 60507,
                "quality": 4,
                "forge_coin": 300000,
                "forge_id": 40508,
                "id": 40507,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv7",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40508",
                "mp_cri": 0,
                "intro": "Né tránh +8%, ô 5",
                "offer_pc": 0,
                "skill": 60508,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 40509,
                "id": 40508,
                "type": 3,
                "forge_item_amount": 30,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 10040,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv8",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40509",
                "mp_cri": 0,
                "intro": "Né tránh +10%, ô 5",
                "offer_pc": 0,
                "skill": 60509,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 40510,
                "id": 40509,
                "type": 3,
                "forge_item_amount": 100,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 10430,
                "skill_pos": "5",
                "forge_amount": 4,
                "name": "Nguyệt Thạch lv9",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40510",
                "mp_cri": 0,
                "intro": "Né tránh +12%, ô 5",
                "offer_pc": 0,
                "skill": 60510,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 0,
                "id": 40510,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "5",
                "forge_amount": 0,
                "name": "Nguyệt Thạch lv10",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40601",
                "mp_cri": 0,
                "intro": "Hút máu +1%, ô 6",
                "offer_pc": 0,
                "skill": 60601,
                "quality": 1,
                "forge_coin": 10000,
                "forge_id": 40602,
                "id": 40601,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv1",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40602",
                "mp_cri": 0,
                "intro": "Hút máu +2%, ô 6",
                "offer_pc": 0,
                "skill": 60602,
                "quality": 2,
                "forge_coin": 20000,
                "forge_id": 40603,
                "id": 40602,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv2",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40603",
                "mp_cri": 0,
                "intro": "Hút máu +3%, ô 6",
                "offer_pc": 0,
                "skill": 60603,
                "quality": 2,
                "forge_coin": 30000,
                "forge_id": 40604,
                "id": 40603,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv3",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40604",
                "mp_cri": 0,
                "intro": "Hút máu +4%, ô 6",
                "offer_pc": 0,
                "skill": 60604,
                "quality": 3,
                "forge_coin": 50000,
                "forge_id": 40605,
                "id": 40604,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv4",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40605",
                "mp_cri": 0,
                "intro": "Hút máu +5%, ô 6",
                "offer_pc": 0,
                "skill": 60605,
                "quality": 3,
                "forge_coin": 100000,
                "forge_id": 40606,
                "id": 40605,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv5",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40606",
                "mp_cri": 0,
                "intro": "Hút máu +6%, ô 6",
                "offer_pc": 0,
                "skill": 60606,
                "quality": 4,
                "forge_coin": 200000,
                "forge_id": 40607,
                "id": 40606,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv6",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40607",
                "mp_cri": 0,
                "intro": "Hút máu +7%, ô 6",
                "offer_pc": 0,
                "skill": 60607,
                "quality": 4,
                "forge_coin": 300000,
                "forge_id": 40608,
                "id": 40607,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv7",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40608",
                "mp_cri": 0,
                "intro": "Hút máu +8%, ô 6",
                "offer_pc": 0,
                "skill": 60608,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 40609,
                "id": 40608,
                "type": 3,
                "forge_item_amount": 30,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 10040,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv8",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40609",
                "mp_cri": 0,
                "intro": "Hút máu +10%, ô 6",
                "offer_pc": 0,
                "skill": 60609,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 40610,
                "id": 40609,
                "type": 3,
                "forge_item_amount": 100,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 10430,
                "skill_pos": "6",
                "forge_amount": 4,
                "name": "Tử Tinh lv9",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            },
            {
                "img_id": "40610",
                "mp_cri": 0,
                "intro": "Hút máu +12%, ô 6",
                "offer_pc": 0,
                "skill": 60610,
                "quality": 5,
                "forge_coin": 0,
                "forge_id": 0,
                "id": 40610,
                "type": 3,
                "forge_item_amount": 0,
                "drop_chapters": "0",
                "hp": 0,
                "mp_def": 0,
                "forge_item_id": 0,
                "skill_pos": "6",
                "forge_amount": 0,
                "name": "Tử Tinh lv10",
                "level": 1,
                "atk": 0,
                "mp": 0,
                "cri": 0,
                "def": 0
            }
        ],
        "skill": [
            {
                "var_1_effect": 60,
                "var_1_base": 0.01,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.01,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 1,
                "id": 60401,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv1"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.02,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.02,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 2,
                "id": 60402,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv2"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.03,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.03,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 2,
                "id": 60403,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv3"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.04,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.04,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 3,
                "id": 60404,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv4"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.05,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.05,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 3,
                "id": 60405,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv5"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.06,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.06,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 4,
                "id": 60406,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv6"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.08,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.08,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 4,
                "id": 60407,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv7"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.1,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.1,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 5,
                "id": 60408,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv8"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.12,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.12,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 5,
                "id": 60409,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv9"
            },
            {
                "var_1_effect": 60,
                "var_1_base": 0.15,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 59,
                "var_2_base": 0.15,
                "var_2_inc": 0,
                "var_2_rat": 1,
                "var_2_rat_inc": 0,
                "var_2_up": 1.2,
                "var_2_type": 1,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng bạo kích vật lý và bạo kích ninjutsu.",
                "intro3": "",
                "quality": 5,
                "id": 60410,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Hổ Phách lv10"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.01,
                "var_1_inc": 0,
                "var_1_rat": 0.01,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 1,
                "id": 60501,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv1"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.015,
                "var_1_inc": 0,
                "var_1_rat": 0.015,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 2,
                "id": 60502,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv2"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.02,
                "var_1_inc": 0,
                "var_1_rat": 0.02,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 2,
                "id": 60503,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv3"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.03,
                "var_1_inc": 0,
                "var_1_rat": 0.03,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 3,
                "id": 60504,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv4"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.04,
                "var_1_inc": 0,
                "var_1_rat": 0.04,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 3,
                "id": 60505,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv5"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.05,
                "var_1_inc": 0,
                "var_1_rat": 0.05,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 4,
                "id": 60506,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv6"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.06,
                "var_1_inc": 0,
                "var_1_rat": 0.06,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 4,
                "id": 60507,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv7"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.08,
                "var_1_inc": 0,
                "var_1_rat": 0.08,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 5,
                "id": 60508,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv8"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.1,
                "var_1_inc": 0,
                "var_1_rat": 0.1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 5,
                "id": 60509,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv9"
            },
            {
                "var_1_effect": 58,
                "var_1_base": 0.12,
                "var_1_inc": 0,
                "var_1_rat": 0.12,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Tăng tỉ lệ né tránh đòn đánh.",
                "intro3": "",
                "quality": 5,
                "id": 60510,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Nguyệt Thạch lv10"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.01,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 1,
                "id": 60601,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv1"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.02,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 2,
                "id": 60602,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv2"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.03,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 2,
                "id": 60603,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv3"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.04,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 3,
                "id": 60604,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv4"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.05,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 3,
                "id": 60605,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv5"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.06,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 4,
                "id": 60606,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv6"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.07,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 4,
                "id": 60607,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv7"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.08,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 5,
                "id": 60608,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv8"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.1,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 5,
                "id": 60609,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv9"
            },
            {
                "var_1_effect": 32,
                "var_1_base": 0.12,
                "var_1_inc": 0,
                "var_1_rat": 1,
                "var_1_rat_inc": 0,
                "var_1_up": 1.2,
                "var_1_type": 1,
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_inc": 0,
                "var_2_rat": 0,
                "var_2_rat_inc": 0,
                "var_2_up": 0,
                "var_2_type": 0,
                "var_3_effect": 0,
                "var_3_base": 0,
                "var_3_inc": 0,
                "var_3_rat": 0,
                "var_3_rat_inc": 0,
                "var_3_up": 0,
                "var_3_type": 0,
                "dam_times": 0,
                "img_id": "0",
                "Nextid1": 0,
                "Nextid2": 0,
                "Nextid3": 0,
                "intro": "",
                "intro2": "Đòn đánh hút máu hồi lại một phần sát thương.",
                "intro3": "",
                "quality": 5,
                "id": 60610,
                "category": 0,
                "power_var": 0,
                "power_type": 0,
                "start_rnd": 0,
                "priority": 0,
                "muti_target_time": 0,
                "type": 1,
                "cd_rnd": 0,
                "max_level": 1,
                "hit_recover_time": 0,
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id2": 0,
                "t_img_id3": 0,
                "target_point": 0,
                "target_range": 0,
                "dam_time": 0,
                "lauch_num": 0,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "max_time": 0,
                "name": "Tử Tinh lv10"
            },
            {
                "var_2_effect": 6,
                "dam_times": 2,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "0",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "0",
                "var_3_type": 0,
                "quality": 0,
                "id": 11070,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 25,
                "var_1_rat": 1,
                "dam_time": 850,
                "priority": 9,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "0",
                "var_1_base": 1,
                "max_level": 1,
                "var_3_base": 0,
                "hit_recover_time": 1200,
                "intro3": "0",
                "init_skp": 0,
                "mutidam_time": "300",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 187,
                "target_range": 0,
                "var_2_type": 0,
                "name": "0",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 1,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 0,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "0",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Ném Kunai.",
                "var_3_type": 0,
                "quality": 0,
                "id": 15319,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 10541,
                "priority": 4,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "0",
                "var_1_base": 1,
                "max_level": 1,
                "var_3_base": 0,
                "hit_recover_time": 500,
                "intro3": "0",
                "init_skp": 0,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 420,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Ném Kunai - Đệ Tứ Tiên Nhân",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 1,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 2,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21071",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Hóa thành một tia chớp tím lao vào đối thủ với tốc độ cực nhanh, gây sát thương hỗn hợp vật lý và Chakra lên toàn bộ kẻ địch, đồng thời đẩy lùi chúng. Sau khi thức tỉnh +1: Sát thương chuyển sang tính theo phần trăm.",
                "var_3_type": 0,
                "quality": 1,
                "id": 21071,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 210,
                "var_1_rat": 1,
                "dam_time": 21000,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": 10,
                "muti_target_time": 0,
                "type": 2,
                "var_1_inc": 10,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 6,
                "intro2": "Gây ${var_1} sát thương vật lý.",
                "var_1_base": 210,
                "max_level": 80,
                "var_3_base": 130,
                "hit_recover_time": 1100,
                "intro3": "10",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 187,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Shinzui",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 9,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 6,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21072",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Hóa thành lốc xoáy, phá rối đội hình địch và gây 8 đòn sát thương vật lý lên các kẻ địch ngẫu nhiên, hất tung và đẩy lùi chúng. Sau khi thức tỉnh +2: Số đòn đánh +4.",
                "var_3_type": 0,
                "quality": 2,
                "id": 21072,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 1,
                "var_2_base": 50,
                "var_1_rat": 1,
                "dam_time": 20800,
                "priority": 7,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 15,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 5,
                "var_3_effect": 39,
                "intro2": "Gây ${var_1} sát thương vật lý.",
                "var_1_base": 15,
                "max_level": 80,
                "var_3_base": 0,
                "hit_recover_time": 1300,
                "intro3": "15",
                "init_skp": 1,
                "mutidam_time": "300",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 1000,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Lốc xoáy",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 8,
                "arng": 15,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 2,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21073",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Hóa thành Quả Chakra cho 1 đồng đội ngẫu nhiên ăn, tăng mạnh năng lực của đồng đội đó. Sau khi siêu việt +1: Số mục tiêu +1.",
                "var_3_type": 0,
                "quality": 3,
                "id": 21073,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 2,
                "var_2_base": 0.105,
                "var_1_rat": 1,
                "dam_time": 20900,
                "priority": 6,
                "var_1_rat_inc": 0,
                "var_2_inc": 0.005,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0.5,
                "Nextid3": 0,
                "var_1_effect": 20,
                "cd_rnd": 5,
                "var_3_effect": 11,
                "intro2": "Hồi ${var_1} năng lượng, công Chakra +${var_2}, tốc độ +${var_3}, kéo dài ${time}s.",
                "var_1_base": 20.5,
                "max_level": 60,
                "var_3_base": 1.01,
                "hit_recover_time": 1200,
                "intro3": "0.5",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 1000,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Quả Chakra",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 11,
                "time_inc": 50,
                "time": 3050,
                "var_3_inc": 0.01,
                "max_time": 0
            },
            {
                "var_2_effect": 7,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21074",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Nhìn thấu chuyển động và dòng chảy Chakra của kẻ địch, giảm công vật lý và công Chakra của toàn bộ kẻ địch. Sau khi siêu việt +2: Hiệu quả +5% và giảm 1 tốc độ của kẻ địch.",
                "var_3_type": 0,
                "quality": 4,
                "id": 21074,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": -0.015,
                "var_1_rat": 1,
                "dam_time": 0,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": -0.005,
                "muti_target_time": 0,
                "type": 1,
                "var_1_inc": -0.005,
                "Nextid3": 0,
                "var_1_effect": 7,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "Giảm công ${var_1}.",
                "var_1_base": -0.015,
                "max_level": 40,
                "var_3_base": 0,
                "hit_recover_time": 0,
                "intro3": "0.005",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 0,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Byakugan",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 9,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 0,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21075",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 0,
                "intro": "Phóng ra nhiều vũ khí, gây 5 đòn sát thương Chakra lên toàn bộ kẻ địch. Sau khi siêu việt +3: Số đòn đánh +2 và kết liễu kẻ địch dưới 30% HP.",
                "var_3_type": 0,
                "quality": 5,
                "id": 21075,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 3,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 21000,
                "priority": 5,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0.02,
                "Nextid3": 0,
                "var_1_effect": 2,
                "cd_rnd": 5,
                "var_3_effect": 0,
                "intro2": "Gây ${var_1} sát thương Chakra.",
                "var_1_base": 1.02,
                "max_level": 40,
                "var_3_base": 0,
                "hit_recover_time": 1200,
                "intro3": "0.02",
                "init_skp": 1,
                "mutidam_time": "250",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 1000,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Ame no Habakiri",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 5,
                "arng": 15,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 2,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21071",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Hóa thành một tia chớp tím lao vào đối thủ với tốc độ cực nhanh, gây sát thương hỗn hợp vật lý và Chakra lên toàn bộ kẻ địch, đồng thời đẩy lùi chúng. Sau khi thức tỉnh +1: Sát thương chuyển sang tính theo phần trăm.",
                "var_3_type": 0,
                "quality": 1,
                "id": 31071,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 1.21,
                "var_1_rat": 1,
                "dam_time": 21000,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": 0.01,
                "muti_target_time": 0,
                "type": 2,
                "var_1_inc": 0.01,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 6,
                "intro2": "Gây ${var_1} sát thương vật lý.",
                "var_1_base": 1.21,
                "max_level": 80,
                "var_3_base": 130,
                "hit_recover_time": 1100,
                "intro3": "10",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 187,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Shinzui+",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 9,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 6,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21072",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Hóa thành lốc xoáy, phá rối đội hình địch và gây 8 đòn sát thương vật lý lên các kẻ địch ngẫu nhiên, hất tung và đẩy lùi chúng. Sau khi thức tỉnh +2: Số đòn đánh +4.",
                "var_3_type": 0,
                "quality": 2,
                "id": 31072,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 1,
                "var_2_base": 50,
                "var_1_rat": 1,
                "dam_time": 20800,
                "priority": 7,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 15,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 5,
                "var_3_effect": 39,
                "intro2": "Gây ${var_1} sát thương vật lý.",
                "var_1_base": 15,
                "max_level": 80,
                "var_3_base": 0,
                "hit_recover_time": 1300,
                "intro3": "15",
                "init_skp": 1,
                "mutidam_time": "260",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 1000,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Lốc xoáy+",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 12,
                "arng": 15,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 2,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21073",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Hóa thành Quả Chakra cho 1 đồng đội ngẫu nhiên ăn, tăng mạnh năng lực của đồng đội đó. Sau khi siêu việt +1: Số mục tiêu +1.",
                "var_3_type": 0,
                "quality": 3,
                "id": 31073,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 2,
                "var_2_base": 0.105,
                "var_1_rat": 1,
                "dam_time": 20900,
                "priority": 6,
                "var_1_rat_inc": 0,
                "var_2_inc": 0.005,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0.5,
                "Nextid3": 0,
                "var_1_effect": 20,
                "cd_rnd": 5,
                "var_3_effect": 11,
                "intro2": "Hồi ${var_1} năng lượng, công Chakra +${var_2}, tốc độ +${var_3}, kéo dài ${time}s.",
                "var_1_base": 20.5,
                "max_level": 60,
                "var_3_base": 1.01,
                "hit_recover_time": 1200,
                "intro3": "0.5",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 1000,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Quả Chakra+",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 2,
                "arng": 12,
                "time_inc": 50,
                "time": 3050,
                "var_3_inc": 0.01,
                "max_time": 0
            },
            {
                "var_2_effect": 7,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21074",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Nhìn thấu chuyển động và dòng chảy Chakra của kẻ địch, giảm công vật lý và công Chakra của toàn bộ kẻ địch. Sau khi siêu việt +2: Hiệu quả +5% và giảm 1 tốc độ của kẻ địch.",
                "var_3_type": 0,
                "quality": 4,
                "id": 31074,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": -0.065,
                "var_1_rat": 1,
                "dam_time": 0,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": -0.005,
                "muti_target_time": 0,
                "type": 1,
                "var_1_inc": -0.005,
                "Nextid3": 0,
                "var_1_effect": 7,
                "cd_rnd": 0,
                "var_3_effect": 11,
                "intro2": "Giảm công ${var_1}.",
                "var_1_base": -0.065,
                "max_level": 40,
                "var_3_base": -1,
                "hit_recover_time": 0,
                "intro3": "0.005",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 0,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Byakugan+",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 9,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 49,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "21075",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Phóng ra nhiều vũ khí, gây 5 đòn sát thương Chakra lên toàn bộ kẻ địch. Sau khi siêu việt +3: Số đòn đánh +2 và kết liễu kẻ địch dưới 30% HP.",
                "var_3_type": 0,
                "quality": 5,
                "id": 31075,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 3,
                "var_2_base": 0.35,
                "var_1_rat": 1,
                "dam_time": 21000,
                "priority": 5,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0.02,
                "Nextid3": 0,
                "var_1_effect": 2,
                "cd_rnd": 5,
                "var_3_effect": 0,
                "intro2": "Gây ${var_1} sát thương Chakra.",
                "var_1_base": 1.02,
                "max_level": 40,
                "var_3_base": 0,
                "hit_recover_time": 1200,
                "intro3": "0.02",
                "init_skp": 1,
                "mutidam_time": "250",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 1000,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Ame no Habakiri+",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 7,
                "arng": 15,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 0,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "40811",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 0,
                "intro": "Chia sẻ Chakra của Lục Đạo Tiên Nhân với đồng đội, tạo kết giới bất tử bảo vệ họ. Ưu tiên thi triển ngay đầu trận. Chỉ dùng được một lần mỗi trận.",
                "var_3_type": 0,
                "quality": 6,
                "id": 40811,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 500,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0,
                "Nextid3": 0,
                "var_1_effect": 13,
                "cd_rnd": 7,
                "var_3_effect": 0,
                "intro2": "Kéo dài ${time}s.",
                "var_1_base": 0,
                "max_level": 6,
                "var_3_base": 0,
                "hit_recover_time": 500,
                "intro3": "0.6s",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 320,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Rikudo Kekkai",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 10,
                "time_inc": 600,
                "time": 400,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 0,
                "dam_times": 0,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0.12,
                "img_id": "40812",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 0,
                "intro": "Minato Tiên Nhân sát cánh cùng Naruto trong trận chiến. Minato kế thừa chỉ số của Naruto và có thể thi triển Shisho Fuin.",
                "var_3_type": 0,
                "quality": 6,
                "id": 40812,
                "var_1_up": 0.31,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0.3,
                "var_1_rat": 1,
                "dam_time": 800,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": 0.12,
                "muti_target_time": 0,
                "type": 1,
                "var_1_inc": 1,
                "Nextid3": 0,
                "var_1_effect": 18,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "Kế thừa ${var_1} chỉ số.",
                "var_1_base": 15319,
                "max_level": 6,
                "var_3_base": 0,
                "hit_recover_time": 2000,
                "intro3": "0.12",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 320,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Sự bảo hộ của cha",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 65,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "40941",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Sasuke kế thừa Chidori của Kakashi. Ưu tiên thi triển ngay đầu trận, gây sát thương Chakra lên 3 kẻ địch ngẫu nhiên và khiến chúng bị choáng không thể giải trừ.",
                "var_3_type": 0,
                "quality": 6,
                "id": 40941,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 800,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0.15,
                "Nextid3": 0,
                "var_1_effect": 2,
                "cd_rnd": 6,
                "var_3_effect": 0,
                "intro2": "Gây ${var_1} sát thương Chakra, kéo dài ${time}s.",
                "var_1_base": 1.05,
                "max_level": 6,
                "var_3_base": 0,
                "hit_recover_time": 0,
                "intro3": "0.15",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 800,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Chidori no Keisho",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 3,
                "arng": 5,
                "time_inc": 600,
                "time": 500,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 7,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "40942",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Sasuke sử dụng Rinnegan để thao túng không gian và thời gian, giảm công vật lý, công Chakra và tốc độ của toàn bộ kẻ địch.",
                "var_3_type": 0,
                "quality": 6,
                "id": 40942,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": -0.03,
                "var_1_rat": 1,
                "dam_time": 0,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": -0.03,
                "muti_target_time": 0,
                "type": 1,
                "var_1_inc": -0.03,
                "Nextid3": 0,
                "var_1_effect": 4,
                "cd_rnd": 0,
                "var_3_effect": 11,
                "intro2": "Giảm công ${var_1}, giảm tốc độ ${var_3}.",
                "var_1_base": -0.03,
                "max_level": 6,
                "var_3_base": -0.2,
                "hit_recover_time": 0,
                "intro3": "0.05",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 0,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Amenotejikara",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": -0.2,
                "max_time": 0
            },
            {
                "var_2_effect": 24,
                "dam_times": 0,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "41071",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Sử dụng thể thuật để đánh thường. Tuy gây ít sát thương hơn, những đòn đánh này giúp tăng mạnh phòng thủ của bản thân.",
                "var_3_type": 0,
                "quality": 6,
                "id": 41071,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0.04,
                "var_1_rat": 1,
                "dam_time": 0,
                "priority": 0,
                "var_1_rat_inc": 0,
                "var_2_inc": 0.05,
                "muti_target_time": 0,
                "type": 1,
                "var_1_inc": 0.05,
                "Nextid3": 0,
                "var_1_effect": 12,
                "cd_rnd": 0,
                "var_3_effect": 3,
                "intro2": "Giảm ${var_1} sát thương, HP +${var_3}.",
                "var_1_base": 0.04,
                "max_level": 6,
                "var_3_base": 300,
                "hit_recover_time": 0,
                "intro3": "0.06",
                "init_skp": 0,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 0,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Thể thuật",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 13,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 1000,
                "max_time": 0
            },
            {
                "var_2_effect": 5,
                "dam_times": 2,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "41072",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Sử dụng vũ khí Chakra để đánh thường. Đòn đánh uy lực này gây sát thương vật lý lớn lên kẻ địch hàng trước và khiến chúng bị choáng trong chốc lát.",
                "var_3_type": 0,
                "quality": 6,
                "id": 41072,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 700,
                "priority": 8,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0.15,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "Gây ${var_1} sát thương vật lý, kéo dài ${time}s.",
                "var_1_base": 1.05,
                "max_level": 6,
                "var_3_base": 0,
                "hit_recover_time": 1200,
                "intro3": "0.15",
                "init_skp": 1,
                "mutidam_time": "500",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 187,
                "target_range": 260,
                "var_2_type": 0,
                "name": "Sóng Kamui",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 16,
                "time_inc": 300,
                "time": 300,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 5,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "20822",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Triệu hồi các đời Hokage, cùng nhau thi triển kết giới. Gây sát thương Chakra lên toàn bộ kẻ địch, trói buộc chúng và giảm 25 điểm năng lượng. Sau khi thức tỉnh +2: Thời gian hiệu lực +1 giây, lượng năng lượng bị giảm +35, đồng thời có thêm hiệu ứng phong ấn năng lượng.",
                "var_3_type": 0,
                "quality": 2,
                "id": 60991,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 2,
                "var_2_base": 1,
                "var_1_rat": 1,
                "dam_time": 1000,
                "priority": 1,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 10,
                "Nextid3": 0,
                "var_1_effect": 2,
                "cd_rnd": 5,
                "var_3_effect": 20,
                "intro2": "0",
                "var_1_base": 1000,
                "max_level": 80,
                "var_3_base": -60,
                "hit_recover_time": 1000,
                "intro3": "0",
                "init_skp": 1,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 420,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Shisekiyojin+",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 9,
                "time_inc": 0,
                "time": 5000,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 23,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "40191",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Haku dựng trận Ma Kính Băng Tinh ngay đầu trận: phóng băng châm vào 2 kẻ địch ngẫu nhiên, gây sát thương Chakra và đóng băng chúng (giải được bằng kỹ năng giải khống chế).",
                "var_3_type": 0,
                "quality": 6,
                "id": 40191,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 800,
                "priority": 1,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0.1,
                "Nextid3": 0,
                "var_1_effect": 2,
                "cd_rnd": 6,
                "var_3_effect": 0,
                "intro2": "Gây ${var_1} sát thương Chakra, đóng băng ${time}s.",
                "var_1_base": 0.8,
                "max_level": 6,
                "var_3_base": 0,
                "hit_recover_time": 900,
                "intro3": "Sát thương +10%, đóng băng +0.3s",
                "init_skp": 1,
                "mutidam_time": "",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 1000,
                "target_range": 0,
                "var_2_type": 0,
                "name": "Ma Kính Băng Phong",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 2,
                "arng": 5,
                "time_inc": 300,
                "time": 1000,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 62,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 0,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "40192",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 1,
                "intro": "Haku dựng tường gương băng che chở đồng đội như từng che chở Zabuza: ngay đầu trận toàn đội miễn mọi sát thương trong chốc lát và được giải trừ khống chế.",
                "var_3_type": 0,
                "quality": 6,
                "id": 40192,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 1,
                "var_1_rat": 1,
                "dam_time": 250,
                "priority": 1,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0,
                "Nextid3": 0,
                "var_1_effect": 13,
                "cd_rnd": 7,
                "var_3_effect": 0,
                "intro2": "Toàn đội miễn sát thương ${time}s, giải khống chế.",
                "var_1_base": 0,
                "max_level": 6,
                "var_3_base": 0,
                "hit_recover_time": 1000,
                "intro3": "+0.12s miễn sát thương",
                "init_skp": 1,
                "mutidam_time": "",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 1000,
                "target_range": 0,
                "var_2_type": 1,
                "name": "Băng Kính Hộ Chủ",
                "var_3_rat_inc": 0,
                "var_3_rat": 1,
                "lauch_num": 1,
                "arng": 10,
                "time_inc": 120,
                "time": 250,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 0,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "0",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 0,
                "intro": "0",
                "var_3_type": 0,
                "quality": 0,
                "id": 16601,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 500,
                "priority": 4,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "",
                "var_1_base": 1,
                "max_level": 1,
                "var_3_base": 0,
                "hit_recover_time": 1000,
                "intro3": "",
                "init_skp": 0,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 300,
                "target_range": 0,
                "var_2_type": 0,
                "name": "三尾",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 1,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 0,
                "dam_times": 1,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "0",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 0,
                "intro": "0",
                "var_3_type": 0,
                "quality": 0,
                "id": 16701,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 500,
                "priority": 4,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "",
                "var_1_base": 1,
                "max_level": 1,
                "var_3_base": 0,
                "hit_recover_time": 1000,
                "intro3": "",
                "init_skp": 0,
                "mutidam_time": "0",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 800,
                "target_range": 0,
                "var_2_type": 0,
                "name": "二尾",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 2,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 0,
                "dam_times": 2,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "0",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 0,
                "intro": "0",
                "var_3_type": 0,
                "quality": 0,
                "id": 16801,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 375,
                "priority": 4,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "",
                "var_1_base": 1,
                "max_level": 1,
                "var_3_base": 0,
                "hit_recover_time": 1000,
                "intro3": "",
                "init_skp": 0,
                "mutidam_time": "416",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 300,
                "target_range": 0,
                "var_2_type": 0,
                "name": "四尾",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 1,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            },
            {
                "var_2_effect": 0,
                "dam_times": 2,
                "var_3_up": 0,
                "var_1_type": 1,
                "power_var": 0,
                "Nextid2": 0,
                "var_2_up": 0,
                "img_id": "0",
                "power_type": 0,
                "Nextid1": 0,
                "var_2_rat_inc": 0,
                "var_2_rat": 0,
                "intro": "0",
                "var_3_type": 0,
                "quality": 0,
                "id": 16901,
                "var_1_up": 0,
                "category": 0,
                "start_rnd": 0,
                "var_2_base": 0,
                "var_1_rat": 1,
                "dam_time": 416,
                "priority": 4,
                "var_1_rat_inc": 0,
                "var_2_inc": 0,
                "muti_target_time": 0,
                "type": 4,
                "var_1_inc": 0,
                "Nextid3": 0,
                "var_1_effect": 1,
                "cd_rnd": 0,
                "var_3_effect": 0,
                "intro2": "",
                "var_1_base": 1,
                "max_level": 1,
                "var_3_base": 0,
                "hit_recover_time": 8000,
                "intro3": "",
                "init_skp": 0,
                "mutidam_time": "750",
                "t_img_id1": 0,
                "t_img_id3": 0,
                "t_img_id2": 0,
                "target_point": 300,
                "target_range": 150,
                "var_2_type": 0,
                "name": "一尾",
                "var_3_rat_inc": 0,
                "var_3_rat": 0,
                "lauch_num": 1,
                "arng": 3,
                "time_inc": 0,
                "time": 0,
                "var_3_inc": 0,
                "max_time": 0
            }
        ],
        "hero": [
            {
                "seal": 10,
                "dead_sound": 0,
                "sum_soul": 10,
                "hero_type": 5,
                "skill_id_6": 31071,
                "skill_id_7": 31072,
                "skill_id_4": 21074,
                "skill_id_5": 21075,
                "skill_id_2": 21072,
                "skill_id_3": 21073,
                "skill_id_1": 21071,
                "skill": 10,
                "speed": 10,
                "id": 11070,
                "skill_id_8": 31073,
                "skill_id_9": 31074,
                "phantom": 10,
                "strength": 10,
                "beast_star": 0,
                "skill_id_10": 31075,
                "skill_id_11": 41071,
                "skill_id_12": 41072,
                "vigour": 10,
                "dead_power": 30,
                "can_awake": 1,
                "type": 1,
                "smart": 10,
                "body": 10,
                "awake3_equip_ids": "0",
                "awake_equip_id": 21404,
                "awake2_equip_ids": "21404",
                "awake4_equip_ids": "0",
                "icon": "11070",
                "name": "Kinshiki",
                "awake_task_ids": "17191",
                "intro": "Người hộ vệ trung thành của gia tộc Otsutsuki. Một chiến binh hàng trước đáng tin cậy, có thể hóa thành quả để hỗ trợ đồng đội."
            },
            {
                "seal": 10,
                "dead_sound": 0,
                "sum_soul": 0,
                "hero_type": 3,
                "skill_id_6": 0,
                "skill_id_7": 0,
                "skill_id_4": 0,
                "skill_id_5": 0,
                "skill_id_2": 0,
                "skill_id_3": 0,
                "skill_id_1": 60991,
                "skill": 10,
                "speed": 10,
                "id": 15319,
                "skill_id_8": 0,
                "skill_id_9": 0,
                "phantom": 10,
                "strength": 10,
                "beast_star": 4,
                "skill_id_10": 0,
                "skill_id_11": 0,
                "skill_id_12": 0,
                "vigour": 10,
                "dead_power": 15,
                "can_awake": 0,
                "type": 3,
                "smart": 10,
                "body": 10,
                "awake3_equip_ids": "0",
                "awake_equip_id": 0,
                "awake2_equip_ids": "0",
                "awake4_equip_ids": "0",
                "icon": "10820",
                "name": "Phân Thân Hokage Đệ Tứ",
                "awake_task_ids": "0",
                "intro": "Phân Thân Hokage Đệ Tứ"
            },
            {
                "seal": 11,
                "dead_sound": 0,
                "sum_soul": 0,
                "hero_type": 1,
                "skill_id_6": 0,
                "skill_id_7": 0,
                "skill_id_4": 0,
                "skill_id_5": 0,
                "skill_id_2": 26202,
                "skill_id_3": 0,
                "skill_id_1": 26302,
                "skill": 11,
                "speed": 11,
                "id": 16601,
                "skill_id_8": 0,
                "skill_id_9": 0,
                "phantom": 11,
                "strength": 11,
                "beast_star": 0,
                "skill_id_10": 0,
                "skill_id_11": 0,
                "skill_id_12": 0,
                "vigour": 11,
                "dead_power": 30,
                "can_awake": 0,
                "type": 1,
                "smart": 11,
                "body": 11,
                "awake3_equip_ids": "0",
                "awake_equip_id": 0,
                "awake2_equip_ids": "0",
                "awake4_equip_ids": "",
                "icon": "16601",
                "name": "Lục Vĩ Saiken",
                "awake_task_ids": "0",
                "intro": "Đánh trúng Lục Vĩ sẽ dính axit: mỗi lượt mất máu và chậm dần (tối đa 5 tầng). Dồn sát thương thật nhanh, mang ninja giải trừ hiệu ứng xấu."
            },
            {
                "seal": 12,
                "dead_sound": 0,
                "sum_soul": 0,
                "hero_type": 1,
                "skill_id_6": 0,
                "skill_id_7": 0,
                "skill_id_4": 0,
                "skill_id_5": 0,
                "skill_id_2": 26501,
                "skill_id_3": 0,
                "skill_id_1": 26202,
                "skill": 12,
                "speed": 12,
                "id": 16701,
                "skill_id_8": 0,
                "skill_id_9": 0,
                "phantom": 12,
                "strength": 12,
                "beast_star": 0,
                "skill_id_10": 0,
                "skill_id_11": 0,
                "skill_id_12": 0,
                "vigour": 12,
                "dead_power": 30,
                "can_awake": 0,
                "type": 1,
                "smart": 12,
                "body": 12,
                "awake3_equip_ids": "0",
                "awake_equip_id": 0,
                "awake2_equip_ids": "0",
                "awake4_equip_ids": "",
                "icon": "16701",
                "name": "Thất Vĩ Chōmei",
                "awake_task_ids": "0",
                "intro": "Né 45% đòn đơn mục tiêu, đánh trúng ai thì người đó bị mù 2 lượt (đánh hụt thêm 30%). Dùng chiêu diện rộng và ninja giải trừ hiệu ứng xấu."
            },
            {
                "seal": 13,
                "dead_sound": 0,
                "sum_soul": 0,
                "hero_type": 1,
                "skill_id_6": 0,
                "skill_id_7": 0,
                "skill_id_4": 0,
                "skill_id_5": 0,
                "skill_id_2": 26403,
                "skill_id_3": 0,
                "skill_id_1": 26402,
                "skill": 13,
                "speed": 13,
                "id": 16801,
                "skill_id_8": 0,
                "skill_id_9": 0,
                "phantom": 13,
                "strength": 13,
                "beast_star": 0,
                "skill_id_10": 0,
                "skill_id_11": 0,
                "skill_id_12": 0,
                "vigour": 13,
                "dead_power": 30,
                "can_awake": 0,
                "type": 1,
                "smart": 13,
                "body": 13,
                "awake3_equip_ids": "0",
                "awake_equip_id": 0,
                "awake2_equip_ids": "0",
                "awake4_equip_ids": "",
                "icon": "16801",
                "name": "Bát Vĩ Gyūki",
                "awake_task_ids": "0",
                "intro": "Mỗi lượt hồi 4% máu, cần ninja giảm hồi máu. Dưới 50% máu sẽ tụ Vĩ Thú Ngọc nổ cả đội: choáng/định thân nó lúc đang tụ để hủy."
            },
            {
                "seal": 15,
                "dead_sound": 0,
                "sum_soul": 0,
                "hero_type": 1,
                "skill_id_6": 0,
                "skill_id_7": 0,
                "skill_id_4": 0,
                "skill_id_5": 0,
                "skill_id_2": 26502,
                "skill_id_3": 0,
                "skill_id_1": 26102,
                "skill": 15,
                "speed": 15,
                "id": 16901,
                "skill_id_8": 0,
                "skill_id_9": 0,
                "phantom": 15,
                "strength": 15,
                "beast_star": 0,
                "skill_id_10": 0,
                "skill_id_11": 0,
                "skill_id_12": 0,
                "vigour": 15,
                "dead_power": 30,
                "can_awake": 0,
                "type": 1,
                "smart": 15,
                "body": 15,
                "awake3_equip_ids": "0",
                "awake_equip_id": 0,
                "awake2_equip_ids": "0",
                "awake4_equip_ids": "",
                "icon": "16901",
                "name": "Cửu Vĩ Kurama",
                "awake_task_ids": "0",
                "intro": "Cứ 2 lượt bắn Vĩ Thú Ngọc trúng cả đội, đòn đánh xuyên giáp. Mang ninja tạo khiên, giảm sát thương và hồi máu để trụ."
            }
        ],
        "skill_effect": [
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "0",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 11070,
                "index": 1,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "4",
                "hurt_sound": "1001/1002/1003",
                "caster_sound": "0",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 15319,
                "index": 1,
                "caster_next_time": 0.541,
                "fly_posX": 70,
                "fly_posY": -15,
                "type": 0,
                "hurt_delay": 0,
                "fly_speed": 1200,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 1011,
                "pause_time": 1500,
                "hurt_zorder_1": 0,
                "fly_route_type": 1,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 1004,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 1,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31073",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 21071,
                "index": 2,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31072",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 21072,
                "index": 5,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31073",
                "hurt_type_1": 1,
                "hurt_type_2": 0,
                "id": 21073,
                "index": 3,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 31071,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": -20,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31074",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 21075,
                "index": 6,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31073",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 31071,
                "index": 2,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31072",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 31072,
                "index": 5,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31073",
                "hurt_type_1": 1,
                "hurt_type_2": 0,
                "id": 31073,
                "index": 3,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 31071,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": -20,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31074",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 31075,
                "index": 6,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "0",
                "hurt_type_1": 1,
                "hurt_type_2": 0,
                "id": 40811,
                "index": 3,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 30815,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "0",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 40941,
                "index": 8,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "31071",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 41072,
                "index": 4,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 2,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "30822",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 60991,
                "index": 3,
                "caster_next_time": 0.35,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 0,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 1500,
                "hurt_zorder_1": 0,
                "fly_route_type": 1,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 1,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "191",
                "hurt_sound": "0",
                "caster_sound": "0",
                "hurt_type_1": 1,
                "hurt_type_2": 0,
                "id": 40191,
                "index": 4,
                "caster_next_time": 0.25,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 5,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 1037,
                "pause_time": 1500,
                "hurt_zorder_1": 0,
                "fly_route_type": 1,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 1048,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 1,
                "caster_effect_id": 0,
                "fly_need_target": 1,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "192",
                "caster_sound": "0",
                "hurt_type_1": 1,
                "hurt_type_2": 0,
                "id": 40192,
                "index": 3,
                "caster_next_time": 0.25,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 0,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 1500,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 60,
                "hurt_id_1": 1038,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "0",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 16601,
                "index": 1,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 0,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 1206,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "0",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 16701,
                "index": 1,
                "caster_next_time": 0.458,
                "fly_posX": -30,
                "fly_posY": -65,
                "type": 3,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 1201,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 1,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 2015,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 1,
                "caster_effect_id": 0,
                "fly_need_target": 1,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "0",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 16801,
                "index": 1,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 0,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 0,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 1,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            },
            {
                "fly_sound": "0",
                "hurt_sound": "0",
                "caster_sound": "0",
                "hurt_type_1": 0,
                "hurt_type_2": 0,
                "id": 16901,
                "index": 2,
                "caster_next_time": 0,
                "fly_posX": 0,
                "fly_posY": 0,
                "type": 0,
                "hurt_delay": 0,
                "fly_speed": 0,
                "hurt_sound_delay": 0,
                "fly_sound_delay": 0,
                "fly_effect_id": 0,
                "pause_time": 0,
                "hurt_zorder_1": 0,
                "fly_route_type": 0,
                "hurt_posX_2": 0,
                "hurt_posX_1": 0,
                "hurt_id_1": 1197,
                "hurt_id_2": 0,
                "hurt_zorder_2": 0,
                "caster_posX": 0,
                "hurt_posY_1": 0,
                "caster_posY": 0,
                "fly_type": 0,
                "caster_effect_id": 0,
                "fly_need_target": 0,
                "hurt_posY_2": 0,
                "hurt_need_target_1": 0,
                "hurt_need_target_2": 0,
                "caster_sound_delay": 0
            }
        ],
        "buff_effect": [
            {
                "skill_id": 41072,
                "pos_type": 0,
                "effect_id": 2002,
                "posX": 0,
                "posY": 120,
                "type": 1,
                "id": 278
            },
            {
                "skill_id": 40811,
                "pos_type": 0,
                "effect_id": 2002,
                "posX": 0,
                "posY": 120,
                "type": 1,
                "id": 279
            },
            {
                "skill_id": 40941,
                "pos_type": 0,
                "effect_id": 2002,
                "posX": 0,
                "posY": 120,
                "type": 1,
                "id": 280
            },
            {
                "skill_id": 60991,
                "pos_type": 0,
                "effect_id": 2002,
                "posX": 0,
                "posY": 120,
                "type": 1,
                "id": 281
            },
            {
                "skill_id": 40192,
                "pos_type": 0,
                "effect_id": 2003,
                "posX": 0,
                "posY": 120,
                "type": 1,
                "id": 40192
            }
        ],
        "hero_quality": [
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20005,
                "hp": 996,
                "hp_inc": 86,
                "mp_cri": 0.06,
                "atk": 59,
                "equip_6": 20002,
                "mpdef": 211,
                "equip_4": 20003,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 59,
                "equip_1": 20001,
                "equip_2": 20001,
                "equip_3": 20003,
                "cri": 0.03,
                "quality": 1,
                "def": 141,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20003,
                "hp": 1586,
                "hp_inc": 91,
                "mp_cri": 0.06,
                "atk": 90,
                "equip_6": 20003,
                "mpdef": 222,
                "equip_4": 20101,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 90,
                "equip_1": 20001,
                "equip_2": 20102,
                "equip_3": 20002,
                "cri": 0.04,
                "quality": 2,
                "def": 148,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20302,
                "hp": 2795,
                "hp_inc": 98,
                "mp_cri": 0.06,
                "atk": 152,
                "equip_6": 20416,
                "mpdef": 247,
                "equip_4": 20303,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 152,
                "equip_1": 20305,
                "equip_2": 20102,
                "equip_3": 20102,
                "cri": 0.05,
                "quality": 3,
                "def": 165,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20302,
                "hp": 4474,
                "hp_inc": 102,
                "mp_cri": 0.06,
                "atk": 233,
                "equip_6": 20502,
                "mpdef": 279,
                "equip_4": 20303,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 233,
                "equip_1": 20305,
                "equip_2": 20502,
                "equip_3": 20101,
                "cri": 0.06,
                "quality": 4,
                "def": 186,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20501,
                "hp": 6685,
                "hp_inc": 107,
                "mp_cri": 0.06,
                "atk": 331,
                "equip_6": 20502,
                "mpdef": 316,
                "equip_4": 20601,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 331,
                "equip_1": 20416,
                "equip_2": 20416,
                "equip_3": 20101,
                "cri": 0.07,
                "quality": 5,
                "def": 211,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20501,
                "hp": 9605,
                "hp_inc": 113,
                "mp_cri": 0.06,
                "atk": 454,
                "equip_6": 20816,
                "mpdef": 364,
                "equip_4": 20601,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 454,
                "equip_1": 20605,
                "equip_2": 20702,
                "equip_3": 20502,
                "cri": 0.08,
                "quality": 6,
                "def": 243,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20501,
                "hp": 13039,
                "hp_inc": 119,
                "mp_cri": 0.06,
                "atk": 591,
                "equip_6": 20901,
                "mpdef": 417,
                "equip_4": 20601,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 591,
                "equip_1": 20605,
                "equip_2": 20702,
                "equip_3": 20502,
                "cri": 0.09,
                "quality": 7,
                "def": 278,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20601,
                "hp": 17019,
                "hp_inc": 123,
                "mp_cri": 0.06,
                "atk": 739,
                "equip_6": 20901,
                "mpdef": 475,
                "equip_4": 21003,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 739,
                "equip_1": 20816,
                "equip_2": 20816,
                "equip_3": 20502,
                "cri": 0.1,
                "quality": 8,
                "def": 317,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 20601,
                "hp": 21582,
                "hp_inc": 128,
                "mp_cri": 0.06,
                "atk": 898,
                "equip_6": 20901,
                "mpdef": 535,
                "equip_4": 21003,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 898,
                "equip_1": 21201,
                "equip_2": 21102,
                "equip_3": 20702,
                "cri": 0.11,
                "quality": 9,
                "def": 357,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 21002,
                "hp": 26762,
                "hp_inc": 135,
                "mp_cri": 0.06,
                "atk": 1074,
                "equip_6": 20603,
                "mpdef": 603,
                "equip_4": 21102,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 1074,
                "equip_1": 21201,
                "equip_2": 21201,
                "equip_3": 21102,
                "cri": 0.12,
                "quality": 10,
                "def": 402,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 21305,
                "hp": 30779,
                "hp_inc": 135,
                "mp_cri": 0.06,
                "atk": 1332,
                "equip_6": 21305,
                "mpdef": 667,
                "equip_4": 21304,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 1332,
                "equip_1": 21301,
                "equip_2": 21302,
                "equip_3": 21303,
                "cri": 0.13,
                "quality": 11,
                "def": 445,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 21306,
                "hp": 36934,
                "hp_inc": 135,
                "mp_cri": 0.06,
                "atk": 1599,
                "equip_6": 21306,
                "mpdef": 762,
                "equip_4": 21304,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 1599,
                "equip_1": 21301,
                "equip_2": 21302,
                "equip_3": 21303,
                "cri": 0.13,
                "quality": 12,
                "def": 508,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 21502,
                "hp": 42474,
                "hp_inc": 135,
                "mp_cri": 0.12,
                "atk": 1840,
                "equip_6": 21503,
                "mpdef": 847,
                "equip_4": 21501,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 1840,
                "equip_1": 21307,
                "equip_2": 21308,
                "equip_3": 21501,
                "cri": 0.19,
                "quality": 13,
                "def": 565,
                "hero_id": 11070
            },
            {
                "atk_inc": 6,
                "mpdef_inc": 6,
                "equip_5": 21504,
                "hp": 48847,
                "hp_inc": 135,
                "mp_cri": 0.12,
                "atk": 2116,
                "equip_6": 21505,
                "mpdef": 948,
                "equip_4": 21503,
                "def_inc": 6,
                "mp_inc": 6,
                "mp": 2116,
                "equip_1": 21501,
                "equip_2": 21501,
                "equip_3": 21502,
                "cri": 0.19,
                "quality": 14,
                "def": 632,
                "hero_id": 11070
            },
            {
                "atk_inc": 12,
                "mpdef_inc": 9,
                "equip_5": 21605,
                "hp": 56173,
                "hp_inc": 162,
                "mp_cri": 0.12,
                "atk": 2434,
                "equip_6": 21605,
                "mpdef": 1062,
                "equip_4": 21604,
                "def_inc": 9,
                "mp_inc": 12,
                "mp": 2434,
                "equip_1": 21601,
                "equip_2": 21602,
                "equip_3": 21603,
                "cri": 0.19,
                "quality": 15,
                "def": 708,
                "hero_id": 11070
            },
            {
                "atk_inc": 12,
                "mpdef_inc": 9,
                "equip_5": 21705,
                "hp": 63194,
                "hp_inc": 162,
                "mp_cri": 0.12,
                "atk": 2676,
                "equip_6": 21705,
                "mpdef": 1273,
                "equip_4": 21704,
                "def_inc": 9,
                "mp_inc": 12,
                "mp": 2676,
                "equip_1": 21701,
                "equip_2": 21702,
                "equip_3": 21703,
                "cri": 0.19,
                "quality": 16,
                "def": 849,
                "hero_id": 11070
            },
            {
                "atk_inc": 12,
                "mpdef_inc": 9,
                "equip_5": 0,
                "hp": 71093,
                "hp_inc": 162,
                "mp_cri": 0.12,
                "atk": 2945,
                "equip_6": 0,
                "mpdef": 1527,
                "equip_4": 0,
                "def_inc": 9,
                "mp_inc": 12,
                "mp": 2945,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.19,
                "quality": 17,
                "def": 1018,
                "hero_id": 11070
            },
            {
                "atk_inc": 20,
                "mpdef_inc": 5,
                "equip_5": 0,
                "hp": 2000,
                "hp_inc": 10,
                "mp_cri": 0,
                "atk": 200,
                "equip_6": 0,
                "mpdef": 100,
                "equip_4": 0,
                "def_inc": 5,
                "mp_inc": 20,
                "mp": 200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0,
                "quality": 1,
                "def": 100,
                "hero_id": 15319
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.1,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 1,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.11,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 2,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.12,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 3,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.13,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 4,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.14,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 5,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.15,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 6,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.16,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 7,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.17,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 8,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.18,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 9,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.19,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 10,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 82,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 33000,
                "hp_inc": 3300,
                "mp_cri": 0.2,
                "atk": 330,
                "equip_6": 0,
                "mpdef": 55,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 82,
                "mp": 1100,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 11,
                "def": 55,
                "hero_id": 16601
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.1,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 1,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.11,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 2,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.12,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 3,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.13,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 4,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.14,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 5,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.15,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 6,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.16,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 7,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.17,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 8,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.18,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 9,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.19,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 10,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 90,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 36000,
                "hp_inc": 3600,
                "mp_cri": 0.2,
                "atk": 360,
                "equip_6": 0,
                "mpdef": 60,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 90,
                "mp": 1200,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 11,
                "def": 60,
                "hero_id": 16701
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.1,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 1,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.11,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 2,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.12,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 3,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.13,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 4,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.14,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 5,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.15,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 6,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.16,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 7,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.17,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 8,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.18,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 9,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.19,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 10,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 98,
                "mpdef_inc": 6,
                "equip_5": 0,
                "hp": 39000,
                "hp_inc": 3900,
                "mp_cri": 0.2,
                "atk": 390,
                "equip_6": 0,
                "mpdef": 65,
                "equip_4": 0,
                "def_inc": 6,
                "mp_inc": 98,
                "mp": 1300,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 11,
                "def": 65,
                "hero_id": 16801
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.1,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 1,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.11,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 2,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.12,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 3,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.13,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 4,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.14,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 5,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.15,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 6,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.16,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 7,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.17,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 8,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.18,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 9,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.19,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 10,
                "def": 75,
                "hero_id": 16901
            },
            {
                "atk_inc": 112,
                "mpdef_inc": 8,
                "equip_5": 0,
                "hp": 45000,
                "hp_inc": 4500,
                "mp_cri": 0.2,
                "atk": 450,
                "equip_6": 0,
                "mpdef": 75,
                "equip_4": 0,
                "def_inc": 8,
                "mp_inc": 112,
                "mp": 1500,
                "equip_1": 0,
                "equip_2": 0,
                "equip_3": 0,
                "cri": 0.3,
                "quality": 11,
                "def": 75,
                "hero_id": 16901
            }
        ],
        "item": [
            {
                "id": 10180,
                "name": "Đá Skin",
                "desc": "Nguyên liệu nâng cấp skin mặc định và mở khóa skin Hiếm.",
                "function": "Dùng tại giao diện Skin ninja.",
                "icon_id": "1061",
                "item_type": 5,
                "quality": 4,
                "merge_id": 0,
                "sell_price": 0,
                "item_com_coin": 0,
                "add_exp": 0,
                "add_weishou_exp": 0,
                "drop_chapters": "0"
            },
            {
                "function": "Collect 10 souls to summon Kinshiki.",
                "add_weishou_exp": 0,
                "name": "Hồn Kinshiki",
                "add_exp": 0,
                "drop_chapters": "0",
                "icon_id": "11070",
                "merge_id": 11070,
                "sell_price": 1000,
                "item_type": 2,
                "item_com_coin": 0,
                "quality": 3,
                "id": 21070,
                "desc": "A loyal guardian of the Otsutsuki clan. A dependable frontline warrior who can transform into a fruit to support his allies."
            },
            {
                "function": "0",
                "add_weishou_exp": 0,
                "name": "p",
                "add_exp": 0,
                "drop_chapters": "0",
                "icon_id": "11070",
                "merge_id": 0,
                "sell_price": 0,
                "item_type": 11,
                "item_com_coin": 0,
                "quality": 2,
                "id": 91070,
                "desc": "0"
            },
            {
                "function": "0",
                "add_weishou_exp": 0,
                "name": "p",
                "add_exp": 0,
                "drop_chapters": "0",
                "icon_id": "11070",
                "merge_id": 0,
                "sell_price": 0,
                "item_type": 11,
                "item_com_coin": 0,
                "quality": 2,
                "id": 91071,
                "desc": "0"
            },
            {
                "id": 10191,
                "name": "Băng Tinh",
                "desc": "Tinh thể băng của Lễ Hội Tuyết Trắng. Thắng Huyết Nguyệt mức 5+ để nhận; đổi tại Tiệm Tất.",
                "function": "Đổi ở Tiệm Tất (Lễ Hội Tuyết Trắng).",
                "icon_id": "1060",
                "item_type": 5,
                "quality": 4,
                "merge_id": 0,
                "sell_price": 0,
                "item_com_coin": 0,
                "add_exp": 0,
                "add_weishou_exp": 0,
                "drop_chapters": "0"
            }
        ],
        "player_head": [
            {
                "scale": 1,
                "itme_id": 91070,
                "icon_id": 11070,
                "hero_id": 11070,
                "type1": 1,
                "type3": 1,
                "type2": 0
            },
            {
                "scale": 1,
                "itme_id": 91071,
                "icon_id": 11071,
                "hero_id": 11070,
                "type1": 0,
                "type3": 1,
                "type2": 1
            }
        ],
        "task": [
            {
                "cost_sp": 8,
                "box_id": 98211,
                "name": "Battle in Another Dimension ",
                "gold": 30000,
                "chapter_id": 77211,
                "limit_heros": "11070;11030",
                "weight": 0,
                "team_exp": 0,
                "lv": 5,
                "next_id": 0,
                "task_desc": "Kinshiki transports everyone to another dimension and battles the arriving Five Kage.",
                "id": 17191
            }
        ],
        "box": [
            {
                "price_type": 0,
                "open_price": 0,
                "id": 81156,
                "name": "Rương mùa 6"
            }
        ],
        "goods2": [
            {
                "reset_type": 0,
                "name": "cs3v3",
                "price_type": 2,
                "price": 100,
                "buy_count": 1,
                "value": 0,
                "need_vip_lv": 0,
                "type": 27,
                "id": 21001
            },
            {
                "reset_type": 0,
                "name": "cs3v3",
                "price_type": 2,
                "price": 100,
                "buy_count": 2,
                "value": 0,
                "need_vip_lv": 0,
                "type": 27,
                "id": 21001
            },
            {
                "reset_type": 0,
                "name": "cs3v3",
                "price_type": 2,
                "price": 100,
                "buy_count": 3,
                "value": 0,
                "need_vip_lv": 0,
                "type": 27,
                "id": 21001
            },
            {
                "reset_type": 0,
                "name": "cs3v3",
                "price_type": 2,
                "price": 100,
                "buy_count": 4,
                "value": 0,
                "need_vip_lv": 0,
                "type": 27,
                "id": 21001
            },
            {
                "reset_type": 0,
                "name": "cs3v3",
                "price_type": 2,
                "price": 100,
                "buy_count": 5,
                "value": 0,
                "need_vip_lv": 0,
                "type": 27,
                "id": 21001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新51次",
                "price_type": 2,
                "price": 250,
                "buy_count": 51,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新52次",
                "price_type": 2,
                "price": 255,
                "buy_count": 52,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新53次",
                "price_type": 2,
                "price": 255,
                "buy_count": 53,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新54次",
                "price_type": 2,
                "price": 260,
                "buy_count": 54,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新55次",
                "price_type": 2,
                "price": 260,
                "buy_count": 55,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新56次",
                "price_type": 2,
                "price": 265,
                "buy_count": 56,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新57次",
                "price_type": 2,
                "price": 265,
                "buy_count": 57,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新58次",
                "price_type": 2,
                "price": 270,
                "buy_count": 58,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新59次",
                "price_type": 2,
                "price": 270,
                "buy_count": 59,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新60次",
                "price_type": 2,
                "price": 275,
                "buy_count": 60,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新61次",
                "price_type": 2,
                "price": 275,
                "buy_count": 61,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新62次",
                "price_type": 2,
                "price": 280,
                "buy_count": 62,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新63次",
                "price_type": 2,
                "price": 280,
                "buy_count": 63,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新64次",
                "price_type": 2,
                "price": 285,
                "buy_count": 64,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新65次",
                "price_type": 2,
                "price": 285,
                "buy_count": 65,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新66次",
                "price_type": 2,
                "price": 290,
                "buy_count": 66,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新67次",
                "price_type": 2,
                "price": 290,
                "buy_count": 67,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新68次",
                "price_type": 2,
                "price": 295,
                "buy_count": 68,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新69次",
                "price_type": 2,
                "price": 295,
                "buy_count": 69,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新70次",
                "price_type": 2,
                "price": 300,
                "buy_count": 70,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新71次",
                "price_type": 2,
                "price": 300,
                "buy_count": 71,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新72次",
                "price_type": 2,
                "price": 305,
                "buy_count": 72,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新73次",
                "price_type": 2,
                "price": 305,
                "buy_count": 73,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新74次",
                "price_type": 2,
                "price": 310,
                "buy_count": 74,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新75次",
                "price_type": 2,
                "price": 310,
                "buy_count": 75,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新76次",
                "price_type": 2,
                "price": 315,
                "buy_count": 76,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新77次",
                "price_type": 2,
                "price": 315,
                "buy_count": 77,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新78次",
                "price_type": 2,
                "price": 320,
                "buy_count": 78,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新79次",
                "price_type": 2,
                "price": 320,
                "buy_count": 79,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新80次",
                "price_type": 2,
                "price": 325,
                "buy_count": 80,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新81次",
                "price_type": 2,
                "price": 325,
                "buy_count": 81,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新82次",
                "price_type": 2,
                "price": 330,
                "buy_count": 82,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新83次",
                "price_type": 2,
                "price": 330,
                "buy_count": 83,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新84次",
                "price_type": 2,
                "price": 335,
                "buy_count": 84,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新85次",
                "price_type": 2,
                "price": 335,
                "buy_count": 85,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新86次",
                "price_type": 2,
                "price": 340,
                "buy_count": 86,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新87次",
                "price_type": 2,
                "price": 340,
                "buy_count": 87,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新88次",
                "price_type": 2,
                "price": 345,
                "buy_count": 88,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新89次",
                "price_type": 2,
                "price": 345,
                "buy_count": 89,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新90次",
                "price_type": 2,
                "price": 350,
                "buy_count": 90,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新91次",
                "price_type": 2,
                "price": 350,
                "buy_count": 91,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新92次",
                "price_type": 2,
                "price": 355,
                "buy_count": 92,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新93次",
                "price_type": 2,
                "price": 355,
                "buy_count": 93,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新94次",
                "price_type": 2,
                "price": 360,
                "buy_count": 94,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新95次",
                "price_type": 2,
                "price": 360,
                "buy_count": 95,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新96次",
                "price_type": 2,
                "price": 365,
                "buy_count": 96,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新97次",
                "price_type": 2,
                "price": 365,
                "buy_count": 97,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新98次",
                "price_type": 2,
                "price": 370,
                "buy_count": 98,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新99次",
                "price_type": 2,
                "price": 370,
                "buy_count": 99,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            },
            {
                "reset_type": 0,
                "name": "六道商人-刷新100次",
                "price_type": 2,
                "price": 375,
                "buy_count": 100,
                "value": 1,
                "need_vip_lv": 0,
                "type": 6,
                "id": 6001
            }
        ],
        "chapter_npc": [
            {
                "isboss": 0,
                "chapter_id": 77211,
                "hero_level": 150,
                "wave": 1,
                "hero_quality": 11,
                "difficult": 7,
                "hero_id": 10690
            },
            {
                "isboss": 0,
                "chapter_id": 77211,
                "hero_level": 150,
                "wave": 1,
                "hero_quality": 11,
                "difficult": 7,
                "hero_id": 10720
            },
            {
                "isboss": 0,
                "chapter_id": 77211,
                "hero_level": 150,
                "wave": 1,
                "hero_quality": 11,
                "difficult": 7,
                "hero_id": 10940
            },
            {
                "isboss": 0,
                "chapter_id": 90201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 90201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10270
            },
            {
                "isboss": 0,
                "chapter_id": 90201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10300
            },
            {
                "isboss": 0,
                "chapter_id": 90201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10310
            },
            {
                "isboss": 0,
                "chapter_id": 90202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10200
            },
            {
                "isboss": 0,
                "chapter_id": 90202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10220
            },
            {
                "isboss": 0,
                "chapter_id": 90202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10210
            },
            {
                "isboss": 0,
                "chapter_id": 90202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10230
            },
            {
                "isboss": 0,
                "chapter_id": 90202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10240
            },
            {
                "isboss": 0,
                "chapter_id": 90203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10150
            },
            {
                "isboss": 0,
                "chapter_id": 90203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 90203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10170
            },
            {
                "isboss": 0,
                "chapter_id": 90203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10180
            },
            {
                "isboss": 0,
                "chapter_id": 90203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10190
            },
            {
                "isboss": 0,
                "chapter_id": 90204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 90204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 90204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 90204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10120
            },
            {
                "isboss": 0,
                "chapter_id": 90204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10140
            },
            {
                "isboss": 0,
                "chapter_id": 90205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 90205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10060
            },
            {
                "isboss": 0,
                "chapter_id": 90205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10070
            },
            {
                "isboss": 0,
                "chapter_id": 90206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 90206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 90206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 90207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 90207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 90208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 90208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 90210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10340
            },
            {
                "isboss": 0,
                "chapter_id": 90210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 90211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 90212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 90212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10200
            },
            {
                "isboss": 0,
                "chapter_id": 90213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10210
            },
            {
                "isboss": 0,
                "chapter_id": 90213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10220
            },
            {
                "isboss": 0,
                "chapter_id": 90213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10230
            },
            {
                "isboss": 0,
                "chapter_id": 90213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10240
            },
            {
                "isboss": 0,
                "chapter_id": 90214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 90214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10270
            },
            {
                "isboss": 0,
                "chapter_id": 90214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10300
            },
            {
                "isboss": 0,
                "chapter_id": 90214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10310
            },
            {
                "isboss": 0,
                "chapter_id": 90215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10200
            },
            {
                "isboss": 0,
                "chapter_id": 90215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10220
            },
            {
                "isboss": 0,
                "chapter_id": 90215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10210
            },
            {
                "isboss": 0,
                "chapter_id": 90215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10230
            },
            {
                "isboss": 0,
                "chapter_id": 90215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10240
            },
            {
                "isboss": 0,
                "chapter_id": 90216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10150
            },
            {
                "isboss": 0,
                "chapter_id": 90216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 90216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10170
            },
            {
                "isboss": 0,
                "chapter_id": 90216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10180
            },
            {
                "isboss": 0,
                "chapter_id": 90216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10190
            },
            {
                "isboss": 0,
                "chapter_id": 90217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 90217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 90217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 90217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10120
            },
            {
                "isboss": 0,
                "chapter_id": 90217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10140
            },
            {
                "isboss": 0,
                "chapter_id": 90218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 90218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10060
            },
            {
                "isboss": 0,
                "chapter_id": 90218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10070
            },
            {
                "isboss": 0,
                "chapter_id": 90219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 90219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 90219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10340
            },
            {
                "isboss": 0,
                "chapter_id": 90220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 11,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 90221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 90221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 90221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 90222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 90222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 90224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 90225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 90225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10200
            },
            {
                "isboss": 0,
                "chapter_id": 90226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10210
            },
            {
                "isboss": 0,
                "chapter_id": 90226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10220
            },
            {
                "isboss": 0,
                "chapter_id": 90226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10230
            },
            {
                "isboss": 0,
                "chapter_id": 90226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10240
            },
            {
                "isboss": 0,
                "chapter_id": 90227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 90227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10270
            },
            {
                "isboss": 0,
                "chapter_id": 90227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10300
            },
            {
                "isboss": 0,
                "chapter_id": 90227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10310
            },
            {
                "isboss": 0,
                "chapter_id": 90228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10200
            },
            {
                "isboss": 0,
                "chapter_id": 90228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10220
            },
            {
                "isboss": 0,
                "chapter_id": 90228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10210
            },
            {
                "isboss": 0,
                "chapter_id": 90228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10230
            },
            {
                "isboss": 0,
                "chapter_id": 90228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10240
            },
            {
                "isboss": 0,
                "chapter_id": 90229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10150
            },
            {
                "isboss": 0,
                "chapter_id": 90229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 90229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10170
            },
            {
                "isboss": 0,
                "chapter_id": 90229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10180
            },
            {
                "isboss": 0,
                "chapter_id": 90229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10190
            },
            {
                "isboss": 0,
                "chapter_id": 90230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10340
            },
            {
                "isboss": 0,
                "chapter_id": 90230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 90231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 90231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 90231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 90231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10120
            },
            {
                "isboss": 0,
                "chapter_id": 90231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10140
            },
            {
                "isboss": 0,
                "chapter_id": 90232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 90232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10060
            },
            {
                "isboss": 0,
                "chapter_id": 90232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10070
            },
            {
                "isboss": 0,
                "chapter_id": 90233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 90233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 90233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 90234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 90234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 90235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 90235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 90237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 90238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 90238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10200
            },
            {
                "isboss": 0,
                "chapter_id": 90239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10210
            },
            {
                "isboss": 0,
                "chapter_id": 90239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10220
            },
            {
                "isboss": 0,
                "chapter_id": 90239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10230
            },
            {
                "isboss": 0,
                "chapter_id": 90239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10240
            },
            {
                "isboss": 0,
                "chapter_id": 90240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10340
            },
            {
                "isboss": 0,
                "chapter_id": 90240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 11,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 90241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 90241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10270
            },
            {
                "isboss": 0,
                "chapter_id": 90241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10300
            },
            {
                "isboss": 0,
                "chapter_id": 90241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10310
            },
            {
                "isboss": 0,
                "chapter_id": 90242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10200
            },
            {
                "isboss": 0,
                "chapter_id": 90242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10220
            },
            {
                "isboss": 0,
                "chapter_id": 90242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10210
            },
            {
                "isboss": 0,
                "chapter_id": 90242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10230
            },
            {
                "isboss": 0,
                "chapter_id": 90242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10240
            },
            {
                "isboss": 0,
                "chapter_id": 90243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10150
            },
            {
                "isboss": 0,
                "chapter_id": 90243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 90243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10170
            },
            {
                "isboss": 0,
                "chapter_id": 90243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10180
            },
            {
                "isboss": 0,
                "chapter_id": 90243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10190
            },
            {
                "isboss": 0,
                "chapter_id": 90244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 90244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 90244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 90244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10120
            },
            {
                "isboss": 0,
                "chapter_id": 90244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10140
            },
            {
                "isboss": 0,
                "chapter_id": 90245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 90245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10060
            },
            {
                "isboss": 0,
                "chapter_id": 90245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10070
            },
            {
                "isboss": 0,
                "chapter_id": 90246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 90246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 90246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 90246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 90247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 90247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 90248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 90248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 90249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 90249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 90249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 90249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 90250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 90250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10030
            },
            {
                "isboss": 0,
                "chapter_id": 90250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10290
            },
            {
                "isboss": 0,
                "chapter_id": 90250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10340
            },
            {
                "isboss": 0,
                "chapter_id": 90250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 11,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 95201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10620
            },
            {
                "isboss": 0,
                "chapter_id": 95201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10680
            },
            {
                "isboss": 0,
                "chapter_id": 95201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10690
            },
            {
                "isboss": 0,
                "chapter_id": 95202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10550
            },
            {
                "isboss": 0,
                "chapter_id": 95202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10560
            },
            {
                "isboss": 0,
                "chapter_id": 95202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10600
            },
            {
                "isboss": 0,
                "chapter_id": 95202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10480
            },
            {
                "isboss": 0,
                "chapter_id": 95203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10500
            },
            {
                "isboss": 0,
                "chapter_id": 95203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10510
            },
            {
                "isboss": 0,
                "chapter_id": 95203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10520
            },
            {
                "isboss": 0,
                "chapter_id": 95203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10530
            },
            {
                "isboss": 0,
                "chapter_id": 95204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10420
            },
            {
                "isboss": 0,
                "chapter_id": 95204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10430
            },
            {
                "isboss": 0,
                "chapter_id": 95204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10470
            },
            {
                "isboss": 0,
                "chapter_id": 95205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 95205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10360
            },
            {
                "isboss": 0,
                "chapter_id": 95205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 95205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 95205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10410
            },
            {
                "isboss": 0,
                "chapter_id": 95206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 95206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 95206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 95210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 95212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10620
            },
            {
                "isboss": 0,
                "chapter_id": 95213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10680
            },
            {
                "isboss": 0,
                "chapter_id": 95213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10690
            },
            {
                "isboss": 0,
                "chapter_id": 95214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10550
            },
            {
                "isboss": 0,
                "chapter_id": 95214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10560
            },
            {
                "isboss": 0,
                "chapter_id": 95214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10600
            },
            {
                "isboss": 0,
                "chapter_id": 95214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10480
            },
            {
                "isboss": 0,
                "chapter_id": 95215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10500
            },
            {
                "isboss": 0,
                "chapter_id": 95215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10510
            },
            {
                "isboss": 0,
                "chapter_id": 95215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10520
            },
            {
                "isboss": 0,
                "chapter_id": 95215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10530
            },
            {
                "isboss": 0,
                "chapter_id": 95216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10420
            },
            {
                "isboss": 0,
                "chapter_id": 95216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10430
            },
            {
                "isboss": 0,
                "chapter_id": 95216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10470
            },
            {
                "isboss": 0,
                "chapter_id": 95217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 95217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10360
            },
            {
                "isboss": 0,
                "chapter_id": 95217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 95217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 95217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10410
            },
            {
                "isboss": 0,
                "chapter_id": 95218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 95218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 95218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 95220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 95224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10620
            },
            {
                "isboss": 0,
                "chapter_id": 95225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10680
            },
            {
                "isboss": 0,
                "chapter_id": 95225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10690
            },
            {
                "isboss": 0,
                "chapter_id": 95226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10550
            },
            {
                "isboss": 0,
                "chapter_id": 95226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10560
            },
            {
                "isboss": 0,
                "chapter_id": 95226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10600
            },
            {
                "isboss": 0,
                "chapter_id": 95226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10480
            },
            {
                "isboss": 0,
                "chapter_id": 95227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10500
            },
            {
                "isboss": 0,
                "chapter_id": 95227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10510
            },
            {
                "isboss": 0,
                "chapter_id": 95227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10520
            },
            {
                "isboss": 0,
                "chapter_id": 95227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10530
            },
            {
                "isboss": 0,
                "chapter_id": 95228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10420
            },
            {
                "isboss": 0,
                "chapter_id": 95228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10430
            },
            {
                "isboss": 0,
                "chapter_id": 95228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10470
            },
            {
                "isboss": 0,
                "chapter_id": 95229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 95229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10360
            },
            {
                "isboss": 0,
                "chapter_id": 95229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 95229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 95229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10410
            },
            {
                "isboss": 0,
                "chapter_id": 95230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 95230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 95231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 95231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 95236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10620
            },
            {
                "isboss": 0,
                "chapter_id": 95237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10680
            },
            {
                "isboss": 0,
                "chapter_id": 95237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10690
            },
            {
                "isboss": 0,
                "chapter_id": 95238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10550
            },
            {
                "isboss": 0,
                "chapter_id": 95238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10560
            },
            {
                "isboss": 0,
                "chapter_id": 95238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10600
            },
            {
                "isboss": 0,
                "chapter_id": 95238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10480
            },
            {
                "isboss": 0,
                "chapter_id": 95239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10500
            },
            {
                "isboss": 0,
                "chapter_id": 95239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10510
            },
            {
                "isboss": 0,
                "chapter_id": 95239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10520
            },
            {
                "isboss": 0,
                "chapter_id": 95239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10530
            },
            {
                "isboss": 0,
                "chapter_id": 95240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 95240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10420
            },
            {
                "isboss": 0,
                "chapter_id": 95241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10430
            },
            {
                "isboss": 0,
                "chapter_id": 95241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10470
            },
            {
                "isboss": 0,
                "chapter_id": 95242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 95242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10360
            },
            {
                "isboss": 0,
                "chapter_id": 95242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10370
            },
            {
                "isboss": 0,
                "chapter_id": 95242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 95242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10410
            },
            {
                "isboss": 0,
                "chapter_id": 95243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 95243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 95243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 95247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 95248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 95248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 95248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 95248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 95249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10460
            },
            {
                "isboss": 0,
                "chapter_id": 95249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10620
            },
            {
                "isboss": 0,
                "chapter_id": 95249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10680
            },
            {
                "isboss": 0,
                "chapter_id": 95249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10690
            },
            {
                "isboss": 0,
                "chapter_id": 95250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10610
            },
            {
                "isboss": 0,
                "chapter_id": 95250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 95250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 95250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 95250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 12,
                "hero_id": 10890
            },
            {
                "isboss": 0,
                "chapter_id": 100201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 100201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10380
            },
            {
                "isboss": 0,
                "chapter_id": 100201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 100201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 100202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 100202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 100203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 100203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10980
            },
            {
                "isboss": 0,
                "chapter_id": 100204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 100204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 100205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 100205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 100206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 100207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 100210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 100211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 100212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10380
            },
            {
                "isboss": 0,
                "chapter_id": 100212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 100212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 100213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 100213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 100214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 100214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10980
            },
            {
                "isboss": 0,
                "chapter_id": 100215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 100215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 100216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 100216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 100217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 100218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 100220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 100222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 100223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10380
            },
            {
                "isboss": 0,
                "chapter_id": 100223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 100223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 100224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 100224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 100225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 100225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10980
            },
            {
                "isboss": 0,
                "chapter_id": 100226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 100226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 100227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 100227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 100228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 100229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 100230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 100233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 100234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10380
            },
            {
                "isboss": 0,
                "chapter_id": 100234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 100234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 100235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 100235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 100236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 100236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10980
            },
            {
                "isboss": 0,
                "chapter_id": 100237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 100237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 100238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 100238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 100239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 100240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 100241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10440
            },
            {
                "isboss": 0,
                "chapter_id": 100244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 100244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10770
            },
            {
                "isboss": 0,
                "chapter_id": 100244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10160
            },
            {
                "isboss": 0,
                "chapter_id": 100245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10380
            },
            {
                "isboss": 0,
                "chapter_id": 100245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10570
            },
            {
                "isboss": 0,
                "chapter_id": 100245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 100245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10090
            },
            {
                "isboss": 0,
                "chapter_id": 100246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 100246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10010
            },
            {
                "isboss": 0,
                "chapter_id": 100247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10020
            },
            {
                "isboss": 0,
                "chapter_id": 100247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10980
            },
            {
                "isboss": 0,
                "chapter_id": 100248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10400
            },
            {
                "isboss": 0,
                "chapter_id": 100248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 100248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 100248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 100249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10050
            },
            {
                "isboss": 0,
                "chapter_id": 100249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10100
            },
            {
                "isboss": 0,
                "chapter_id": 100249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10700
            },
            {
                "isboss": 0,
                "chapter_id": 100249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 100250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10110
            },
            {
                "isboss": 0,
                "chapter_id": 100250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 100250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 100250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 100250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 13,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105201,
                "hero_level": 58587,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10590
            },
            {
                "isboss": 0,
                "chapter_id": 105202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105202,
                "hero_level": 60725,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10590
            },
            {
                "isboss": 0,
                "chapter_id": 105203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10670
            },
            {
                "isboss": 0,
                "chapter_id": 105203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10720
            },
            {
                "isboss": 0,
                "chapter_id": 105203,
                "hero_level": 62940,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10360
            },
            {
                "isboss": 0,
                "chapter_id": 105204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10390
            },
            {
                "isboss": 0,
                "chapter_id": 105204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10490
            },
            {
                "isboss": 0,
                "chapter_id": 105204,
                "hero_level": 65237,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105205,
                "hero_level": 67617,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 105206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 105206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 105206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 105206,
                "hero_level": 70084,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105207,
                "hero_level": 72641,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105208,
                "hero_level": 75291,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105209,
                "hero_level": 78038,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105210,
                "hero_level": 80886,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 105211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105211,
                "hero_level": 83837,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 105212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 105212,
                "hero_level": 86895,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105213,
                "hero_level": 90066,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10590
            },
            {
                "isboss": 0,
                "chapter_id": 105214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105214,
                "hero_level": 93352,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10590
            },
            {
                "isboss": 0,
                "chapter_id": 105215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10670
            },
            {
                "isboss": 0,
                "chapter_id": 105215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10720
            },
            {
                "isboss": 0,
                "chapter_id": 105215,
                "hero_level": 96758,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10360
            },
            {
                "isboss": 0,
                "chapter_id": 105216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10390
            },
            {
                "isboss": 0,
                "chapter_id": 105216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10490
            },
            {
                "isboss": 0,
                "chapter_id": 105216,
                "hero_level": 100288,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105217,
                "hero_level": 103947,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 105218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 105218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 105218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 105218,
                "hero_level": 107740,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105219,
                "hero_level": 111670,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105220,
                "hero_level": 115745,
                "wave": 1,
                "hero_quality": 15,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105221,
                "hero_level": 119968,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105222,
                "hero_level": 124345,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 105223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105223,
                "hero_level": 128881,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 105224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 105224,
                "hero_level": 133584,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105225,
                "hero_level": 138457,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10590
            },
            {
                "isboss": 0,
                "chapter_id": 105226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105226,
                "hero_level": 143509,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10590
            },
            {
                "isboss": 0,
                "chapter_id": 105227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10670
            },
            {
                "isboss": 0,
                "chapter_id": 105227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10720
            },
            {
                "isboss": 0,
                "chapter_id": 105227,
                "hero_level": 148745,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10360
            },
            {
                "isboss": 0,
                "chapter_id": 105228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10390
            },
            {
                "isboss": 0,
                "chapter_id": 105228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10490
            },
            {
                "isboss": 0,
                "chapter_id": 105228,
                "hero_level": 154172,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105229,
                "hero_level": 159797,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105230,
                "hero_level": 165627,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 105231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 105231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 105231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 105231,
                "hero_level": 171670,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105232,
                "hero_level": 177933,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105233,
                "hero_level": 184425,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105234,
                "hero_level": 191154,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 105235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105235,
                "hero_level": 198128,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 105236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 105236,
                "hero_level": 205357,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105237,
                "hero_level": 212849,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10590
            },
            {
                "isboss": 0,
                "chapter_id": 105238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105238,
                "hero_level": 220615,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10590
            },
            {
                "isboss": 0,
                "chapter_id": 105239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10670
            },
            {
                "isboss": 0,
                "chapter_id": 105239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10720
            },
            {
                "isboss": 0,
                "chapter_id": 105239,
                "hero_level": 228664,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105240,
                "hero_level": 237007,
                "wave": 1,
                "hero_quality": 16,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10360
            },
            {
                "isboss": 0,
                "chapter_id": 105241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10390
            },
            {
                "isboss": 0,
                "chapter_id": 105241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10490
            },
            {
                "isboss": 0,
                "chapter_id": 105241,
                "hero_level": 245654,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10640
            },
            {
                "isboss": 0,
                "chapter_id": 105242,
                "hero_level": 254617,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10660
            },
            {
                "isboss": 0,
                "chapter_id": 105243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10710
            },
            {
                "isboss": 0,
                "chapter_id": 105243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10760
            },
            {
                "isboss": 0,
                "chapter_id": 105243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 105243,
                "hero_level": 263907,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105244,
                "hero_level": 273535,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105245,
                "hero_level": 283515,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10990
            },
            {
                "isboss": 0,
                "chapter_id": 105246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105246,
                "hero_level": 293859,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 105247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105247,
                "hero_level": 304581,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10850
            },
            {
                "isboss": 0,
                "chapter_id": 105248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10740
            },
            {
                "isboss": 0,
                "chapter_id": 105248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10750
            },
            {
                "isboss": 0,
                "chapter_id": 105248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10780
            },
            {
                "isboss": 0,
                "chapter_id": 105248,
                "hero_level": 315694,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10800
            },
            {
                "isboss": 0,
                "chapter_id": 105249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10080
            },
            {
                "isboss": 0,
                "chapter_id": 105249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10250
            },
            {
                "isboss": 0,
                "chapter_id": 105249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105249,
                "hero_level": 327212,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10260
            },
            {
                "isboss": 0,
                "chapter_id": 105250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10450
            },
            {
                "isboss": 0,
                "chapter_id": 105250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10730
            },
            {
                "isboss": 0,
                "chapter_id": 105250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10950
            },
            {
                "isboss": 0,
                "chapter_id": 105250,
                "hero_level": 339150,
                "wave": 1,
                "hero_quality": 17,
                "difficult": 14,
                "hero_id": 10990
            }
        ],
        "global_var": [
            {
                "k": "CS_3V3_ARENA_CD_COST_STONE",
                "remark": "跨服3v3清除cd的砖石",
                "v_string": "100"
            },
            {
                "k": "CS_3V3_ARENA_OPEN_LV",
                "remark": "跨服3v3开放等级",
                "v_string": "70"
            }
        ],
        "cs_3v3arena_rank_box": [
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 70
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 70
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 70
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 70
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 70
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 70
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 70
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 70
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 70
            },
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 90
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 90
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 90
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 90
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 90
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 90
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 90
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 90
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 90
            },
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 110
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 110
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 110
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 110
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 110
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 110
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 110
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 110
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 110
            },
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 130
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 130
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 130
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 130
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 130
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 130
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 130
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 130
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 130
            },
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 150
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 150
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 150
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 150
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 150
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 150
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 150
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 150
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 150
            },
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 170
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 170
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 170
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 170
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 170
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 170
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 170
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 170
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 170
            },
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 190
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 190
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 190
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 190
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 190
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 190
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 190
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 190
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 190
            },
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 210
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 210
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 210
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 210
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 210
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 210
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 210
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 210
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 210
            },
            {
                "rank_end": 1,
                "rank_start": 1,
                "box_id": 81951,
                "level": 230
            },
            {
                "rank_end": 2,
                "rank_start": 2,
                "box_id": 81952,
                "level": 230
            },
            {
                "rank_end": 3,
                "rank_start": 3,
                "box_id": 81953,
                "level": 230
            },
            {
                "rank_end": 5,
                "rank_start": 4,
                "box_id": 81954,
                "level": 230
            },
            {
                "rank_end": 10,
                "rank_start": 6,
                "box_id": 81955,
                "level": 230
            },
            {
                "rank_end": 20,
                "rank_start": 11,
                "box_id": 81956,
                "level": 230
            },
            {
                "rank_end": 50,
                "rank_start": 21,
                "box_id": 81957,
                "level": 230
            },
            {
                "rank_end": 100,
                "rank_start": 51,
                "box_id": 81958,
                "level": 230
            },
            {
                "rank_end": 200,
                "rank_start": 101,
                "box_id": 81959,
                "level": 230
            }
        ],
        "goods": [
            {
                "category": 0,
                "name": "Thẻ Tháng Bạch Kim",
                "price_type": 3,
                "price": 80000,
                "buy_count": 0,
                "vip": 0,
                "id": 3106
            }
        ],
        "goods_drop": [
            {
                "goods_id": 3106,
                "target_id": 10430,
                "amount": 30,
                "first_buy_extra_stone": 0,
                "type": 15,
                "id": 20
            },
            {
                "goods_id": 3106,
                "target_id": 0,
                "amount": 30,
                "first_buy_extra_stone": 60000,
                "type": 18,
                "id": 21
            }
        ],
        "daily_task": [
            {
                "task_type": 24,
                "icon_id": 0,
                "name": "Thẻ Tháng Bạch Kim",
                "intro": "Mỗi ngày: 20 Chìa vàng + 2 Mật quyển + 1 Chìa sắt + 8.000 KC.",
                "target_id": 0,
                "amount": 0,
                "award_type_1": 1,
                "award_id_1": 10430,
                "award_amount_1": 20,
                "award_type_2": 1,
                "award_id_2": 10040,
                "award_amount_2": 2,
                "award_type_3": 1,
                "award_id_3": 10410,
                "award_amount_3": 1,
                "award_type_4": 5,
                "award_id_4": 0,
                "award_amount_4": 8000,
                "star": 0
            }
        ],
        "friendship": [
            {
                "atk_inc": 0,
                "name": "Bộ Giáng Sinh",
                "hp": 300,
                "hp_inc": 0,
                "atk": 0,
                "mp_cri": 0,
                "mp_def": 150,
                "def_inc": 0,
                "mp_inc": 0,
                "mp": 0,
                "heros": "100/760",
                "mp_def_inc": 0,
                "cri_inc": 0,
                "cri": 0,
                "type": 2,
                "id": 2012,
                "def": 0,
                "mp_cri_inc": 0
            },
            {
                "atk_inc": 0,
                "name": "Bộ Băng Vương",
                "hp": 0,
                "hp_inc": 0,
                "atk": 150,
                "mp_cri": 0,
                "mp_def": 0,
                "def_inc": 0,
                "mp_inc": 0,
                "mp": 0,
                "heros": "904/760",
                "mp_def_inc": 0,
                "cri_inc": 0,
                "cri": 0,
                "type": 2,
                "id": 2013,
                "def": 150,
                "mp_cri_inc": 0
            }
        ],
        "chapter": [
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 201",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90201,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 202",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90202,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 203",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90203,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 204",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90204,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 205",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90205,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 206",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90206,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 207",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90207,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 208",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90208,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 209",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90209,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 210",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90210,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 211",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90211,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 212",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90212,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 213",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90213,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 214",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90214,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 215",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90215,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 216",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90216,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 217",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90217,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 218",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90218,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 219",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90219,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 220",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90220,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 221",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90221,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 222",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90222,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 223",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90223,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 224",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90224,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 225",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90225,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 226",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90226,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 227",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90227,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 228",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90228,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 229",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90229,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 230",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90230,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 231",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90231,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 232",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90232,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 233",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90233,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 234",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90234,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 235",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90235,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 236",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90236,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 237",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90237,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 238",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90238,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 239",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90239,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 240",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90240,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 241",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90241,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 242",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90242,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 243",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90243,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 244",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90244,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 245",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90245,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 246",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90246,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 247",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90247,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 248",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90248,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 249",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90249,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 250",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 90250,
                "hero_limit": 4,
                "difficult": 11
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 201",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95201,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 202",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95202,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 203",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95203,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 204",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95204,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 205",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95205,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 206",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95206,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 207",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95207,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 208",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95208,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 209",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95209,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 210",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95210,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 211",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95211,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 212",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95212,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 213",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95213,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 214",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95214,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 215",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95215,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 216",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95216,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 217",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95217,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 218",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95218,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 219",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95219,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 220",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95220,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 221",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95221,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 222",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95222,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 223",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95223,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 224",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95224,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 225",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95225,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 226",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95226,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 227",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95227,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 228",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95228,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 229",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95229,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 230",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95230,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 231",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95231,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 232",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95232,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 233",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95233,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 234",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95234,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 235",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95235,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 236",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95236,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 237",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95237,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 238",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95238,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 239",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95239,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 240",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95240,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 241",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95241,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 242",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95242,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 243",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95243,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 244",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95244,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 245",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95245,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 246",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95246,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 247",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95247,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 248",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95248,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 249",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95249,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 250",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 95250,
                "hero_limit": 5,
                "difficult": 12
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 201",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100201,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 202",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100202,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 203",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100203,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 204",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100204,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 205",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100205,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 206",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100206,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 207",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100207,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 208",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100208,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 209",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100209,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 210",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100210,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 211",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100211,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 212",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100212,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 213",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100213,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 214",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100214,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 215",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100215,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 216",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100216,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 217",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100217,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 218",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100218,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 219",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100219,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 220",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100220,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 221",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100221,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 222",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100222,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 223",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100223,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 224",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100224,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 225",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100225,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 226",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100226,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 227",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100227,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 228",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100228,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 229",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100229,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 230",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100230,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 231",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100231,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 232",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100232,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 233",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100233,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 234",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100234,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 235",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100235,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 236",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100236,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 237",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100237,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 238",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100238,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 239",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100239,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 240",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100240,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 241",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100241,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 242",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100242,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 243",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100243,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 244",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100244,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 245",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100245,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 246",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100246,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 247",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100247,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 248",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100248,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 249",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100249,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 250",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 100250,
                "hero_limit": 6,
                "difficult": 13
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 201",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105201,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 202",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105202,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 203",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105203,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 204",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105204,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 205",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105205,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 206",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105206,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 207",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105207,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 208",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105208,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 209",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105209,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 210",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105210,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 211",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105211,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 212",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105212,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 213",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105213,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 214",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105214,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 215",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105215,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 216",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105216,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 217",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105217,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 218",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105218,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 219",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105219,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 220",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105220,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 221",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105221,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 222",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105222,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 223",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105223,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 224",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105224,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 225",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105225,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 226",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105226,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 227",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105227,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 228",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105228,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 229",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105229,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 230",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105230,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 231",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105231,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 232",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105232,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 233",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105233,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 234",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105234,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 235",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105235,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 236",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105236,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 237",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105237,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 238",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105238,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 239",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105239,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 240",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105240,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 241",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105241,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 242",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105242,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 243",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105243,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 244",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105244,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 245",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105245,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 246",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105246,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 247",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105247,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 248",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105248,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 249",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105249,
                "hero_limit": 7,
                "difficult": 14
            },
            {
                "cost_sp": 0,
                "open_weekday": "0",
                "name": "Tower 250",
                "per_day_count": 0,
                "hero_exp": 0,
                "lv_limit": 1,
                "icon_id": 0,
                "cd_time": 0,
                "team_exp": 0,
                "intro": "",
                "max_box_drop": 1,
                "min_box_drop": 1,
                "scene_id": "1001",
                "coin": 0,
                "id": 105250,
                "hero_limit": 7,
                "difficult": 14
            }
        ]
    },
    "quality_gate": {
        "30023": {
            "min_q": 15,
            "below": {
                "var_2_effect": 0,
                "var_2_base": 0,
                "var_2_type": 0
            }
        },
        "30026": {
            "min_q": 13,
            "below": {
                "var_1_type": 0,
                "var_1_base": 400,
                "var_1_inc": 19
            }
        },
        "30141": {
            "min_q": 13,
            "below": {
                "time": 4000
            }
        },
        "30142": {
            "min_q": 14,
            "below": {
                "var_1_base": 1.6,
                "var_1_inc": 0
            }
        },
        "30143": {
            "min_q": 15,
            "below": {
                "var_1_base": 1.4,
                "var_1_inc": 0,
                "time": 500
            }
        },
        "30145": {
            "min_q": 17,
            "below": {
                "var_1_base": 1.6,
                "var_1_inc": 0,
                "time": 3000
            }
        },
        "30281": {
            "min_q": 13,
            "below": {
                "var_2_base": -1500,
                "time": 7000
            }
        },
        "30282": {
            "min_q": 14,
            "below": {
                "var_1_up": 0.9,
                "var_2_base": 0.9
            }
        },
        "30283": {
            "min_q": 15,
            "below": {
                "var_1_base": 1.4,
                "var_1_inc": 0,
                "var_2_base": -10
            }
        },
        "30284": {
            "min_q": 16,
            "below": {
                "var_1_rat": 0.36
            }
        },
        "30285": {
            "min_q": 17,
            "below": {
                "var_1_base": 1.6,
                "var_1_inc": 0,
                "var_3_base": -25
            }
        },
        "30751": {
            "min_q": 13,
            "below": {
                "var_1_type": 0,
                "var_1_base": 315,
                "var_1_inc": 15
            }
        }
    },
    "row_keys": {
        "hero_quality": [
            "hero_id",
            "quality"
        ],
        "player_head": [
            "itme_id"
        ],
        "skill_effect": [
            "id",
            "index"
        ],
        "goods2": [
            "id",
            "buy_count"
        ],
        "global_var": [
            "k"
        ],
        "chapter_npc": [
            "chapter_id",
            "difficult",
            "wave",
            "hero_id"
        ],
        "cs_3v3arena_rank_box": [
            "level",
            "rank_start"
        ],
        "daily_task": [
            "task_type"
        ]
    },
    "rows_update": {
        "global_var": [
            {
                "key": {
                    "k": "HERO_LIMIT_6"
                },
                "values": {
                    "v_string": "10700,10740,10750,10760,10780,10790,10800,10810,10820,10830,10870,10850,10570,10660,10880,10910,10940,10960,10970,11000,11020,11030,11040,11070"
                }
            },
            {
                "key": {
                    "k": "HERO_LIMIT_OTHER"
                },
                "values": {
                    "v_string": "10060,10090,10170,10190,10240,10260,10430,10440,10450,10480,10490,10500,10510,10530,10600,10630,10670,10680,10690,10770,10820,10830,10930,11070"
                }
            }
        ],
        "hero": [
            {
                "key": {
                    "id": 10810
                },
                "values": {
                    "skill_id_11": 40811,
                    "skill_id_12": 40812
                }
            },
            {
                "key": {
                    "id": 10940
                },
                "values": {
                    "skill_id_11": 40941,
                    "skill_id_12": 40942
                }
            },
            {
                "key": {
                    "id": 10190
                },
                "values": {
                    "skill_id_8": 30196,
                    "skill_id_11": 40191,
                    "skill_id_12": 40192
                }
            },
            {
                "key": {
                    "id": 10790
                },
                "values": {
                    "skill_id_10": 30795
                }
            },
            {
                "key": {
                    "id": 10800
                },
                "values": {
                    "skill_id_10": 30805
                }
            }
        ]
    },
    "battle_bonds": {
        "note": "J390 duyên ra trận v2 (thay J261): mỗi nhóm một cơ chế. Cần ĐỦ nhóm cùng phía; tier=[[phẩm THẤP NHẤT nhóm (J401), giá trị]]. on: start|every|death|ult|last|hit (J401: mỗi đòn thường thứ every); kind: buff|ramp|power|heal|summon|drain|debuff|mod. cap_total = trần cộng % chỉ số/unit; mod/debuff có trần riêng trong DuyenBattle.",
        "cap_total": 0.5,
        "bonds": {
            "1001": {
                "lore": "Đội 7: một người tung tuyệt kỹ, đồng đội tiếp nộ để nối chiêu",
                "effects": [
                    {
                        "on": "ult",
                        "kind": "power",
                        "who": "others",
                        "tier": [
                            [
                                1,
                                25
                            ],
                            [
                                7,
                                30
                            ],
                            [
                                11,
                                40
                            ],
                            [
                                15,
                                50
                            ]
                        ]
                    }
                ]
            },
            "1002": {
                "lore": "Byakugan, khứu giác, côn trùng: nhìn thấu điểm yếu đối phương",
                "effects": [
                    {
                        "on": "start",
                        "kind": "debuff",
                        "stats": [
                            "def",
                            "mp_def"
                        ],
                        "tier": [
                            [
                                1,
                                0.04
                            ],
                            [
                                7,
                                0.05
                            ],
                            [
                                11,
                                0.06
                            ],
                            [
                                15,
                                0.08
                            ]
                        ]
                    }
                ]
            },
            "1003": {
                "lore": "Ino-Shika-Cho: Ảnh trói thuật kìm chân, đối phương chậm tích nộ",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 5000,
                        "while": "all_alive",
                        "kind": "drain",
                        "tier": [
                            [
                                1,
                                3
                            ],
                            [
                                7,
                                4
                            ],
                            [
                                11,
                                5
                            ],
                            [
                                15,
                                6
                            ]
                        ]
                    }
                ]
            },
            "1004": {
                "lore": "Đội Gai: càng đánh càng hăng",
                "effects": [
                    {
                        "on": "hit",
                        "every": 2,
                        "kind": "ramp",
                        "who": "self",
                        "stats": [
                            "atk"
                        ],
                        "max": 12,
                        "tier": [
                            [
                                1,
                                0.04
                            ],
                            [
                                7,
                                0.05
                            ],
                            [
                                11,
                                0.06
                            ],
                            [
                                15,
                                0.08
                            ]
                        ]
                    }
                ]
            },
            "1005": {
                "lore": "Cặp bất tử: Kakuzu vá thân Hidan, Hidan hút máu nhờ nghi lễ Jashin",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 6000,
                        "kind": "heal",
                        "src": 10330,
                        "who": [
                            10320
                        ],
                        "tier": [
                            [
                                1,
                                0.03
                            ],
                            [
                                7,
                                0.04
                            ],
                            [
                                11,
                                0.05
                            ],
                            [
                                15,
                                0.06
                            ]
                        ]
                    },
                    {
                        "on": "start",
                        "kind": "mod",
                        "who": [
                            10320
                        ],
                        "mods": [
                            "lifesteal"
                        ],
                        "tier": [
                            [
                                1,
                                0.05
                            ],
                            [
                                7,
                                0.06
                            ],
                            [
                                11,
                                0.08
                            ],
                            [
                                15,
                                0.1
                            ]
                        ]
                    }
                ]
            },
            "1006": {
                "lore": "Samehada nuốt chakra, Itachi – Kisame bền bỉ",
                "effects": [
                    {
                        "on": "start",
                        "kind": "mod",
                        "mods": [
                            "lifesteal"
                        ],
                        "tier": [
                            [
                                1,
                                0.06
                            ],
                            [
                                7,
                                0.08
                            ],
                            [
                                11,
                                0.1
                            ],
                            [
                                15,
                                0.12
                            ]
                        ]
                    }
                ]
            },
            "1007": {
                "lore": "Nghệ thuật là bùng nổ: mỗi tuyệt kỹ làm cả nhóm mạnh thêm",
                "effects": [
                    {
                        "on": "ult",
                        "kind": "buff",
                        "stats": [
                            "atk",
                            "mp"
                        ],
                        "tier": [
                            [
                                1,
                                0.05
                            ],
                            [
                                7,
                                0.06
                            ],
                            [
                                11,
                                0.08
                            ],
                            [
                                15,
                                0.1
                            ]
                        ]
                    }
                ]
            },
            "1008": {
                "lore": "Thần Đạo của Pain và giấy của Konan che chắn",
                "effects": [
                    {
                        "on": "start",
                        "kind": "mod",
                        "mods": [
                            "red"
                        ],
                        "tier": [
                            [
                                1,
                                0.08
                            ],
                            [
                                7,
                                0.1
                            ],
                            [
                                11,
                                0.12
                            ],
                            [
                                15,
                                0.15
                            ]
                        ]
                    }
                ]
            },
            "1009": {
                "lore": "Haku hi sinh, Zabuza hoá quỷ (và ngược lại)",
                "effects": [
                    {
                        "on": "last",
                        "kind": "buff",
                        "who": "survivor",
                        "stats": [
                            "atk",
                            "mp"
                        ],
                        "power": 40,
                        "tier": [
                            [
                                1,
                                0.15
                            ],
                            [
                                7,
                                0.2
                            ],
                            [
                                11,
                                0.25
                            ],
                            [
                                15,
                                0.3
                            ]
                        ]
                    }
                ]
            },
            "1010": {
                "lore": "Tsunade chữa thương cho Sannin",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 8000,
                        "src": 10130,
                        "kind": "heal",
                        "tier": [
                            [
                                1,
                                0.03
                            ],
                            [
                                7,
                                0.04
                            ],
                            [
                                11,
                                0.05
                            ],
                            [
                                15,
                                0.06
                            ]
                        ]
                    }
                ]
            },
            "1011": {
                "lore": "Vĩ thú trong người: chakra dồi dào ngay từ đầu",
                "effects": [
                    {
                        "on": "start",
                        "kind": "power",
                        "tier": [
                            [
                                1,
                                15
                            ],
                            [
                                7,
                                20
                            ],
                            [
                                11,
                                25
                            ],
                            [
                                15,
                                30
                            ]
                        ]
                    }
                ]
            },
            "1012": {
                "lore": "Phi Lôi Thần và Rasengan: cha hay con tung tuyệt kỹ, người kia tiếp chiêu",
                "effects": [
                    {
                        "on": "ult",
                        "kind": "power",
                        "who": "others",
                        "tier": [
                            [
                                1,
                                30
                            ],
                            [
                                7,
                                35
                            ],
                            [
                                11,
                                45
                            ],
                            [
                                15,
                                55
                            ]
                        ]
                    }
                ]
            },
            "1013": {
                "lore": "Giáp xương Kimimaro, thân thể bất hoại của Orochimaru",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 3000,
                        "kind": "ramp",
                        "stats": [
                            "def",
                            "mp_def"
                        ],
                        "max": 8,
                        "tier": [
                            [
                                1,
                                0.02
                            ],
                            [
                                7,
                                0.025
                            ],
                            [
                                11,
                                0.03
                            ],
                            [
                                15,
                                0.04
                            ]
                        ]
                    }
                ]
            },
            "1014": {
                "lore": "Karin cho cắn để hồi chakra",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 7000,
                        "src": 10350,
                        "kind": "heal",
                        "tier": [
                            [
                                1,
                                0.02
                            ],
                            [
                                7,
                                0.025
                            ],
                            [
                                11,
                                0.03
                            ],
                            [
                                15,
                                0.035
                            ]
                        ]
                    }
                ]
            },
            "1015": {
                "lore": "Thầy dạy đánh vào chỗ hiểm: thương khó lành",
                "effects": [
                    {
                        "on": "start",
                        "kind": "mod",
                        "mods": [
                            "antiheal"
                        ],
                        "tier": [
                            [
                                1,
                                0.25
                            ],
                            [
                                7,
                                0.3
                            ],
                            [
                                11,
                                0.35
                            ],
                            [
                                15,
                                0.4
                            ]
                        ]
                    }
                ]
            },
            "1016": {
                "lore": "Lá chắn cát, quạt gió, rối gỗ",
                "effects": [
                    {
                        "on": "start",
                        "kind": "buff",
                        "stats": [
                            "def",
                            "mp_def"
                        ],
                        "tier": [
                            [
                                1,
                                0.06
                            ],
                            [
                                7,
                                0.08
                            ],
                            [
                                11,
                                0.1
                            ],
                            [
                                15,
                                0.12
                            ]
                        ]
                    }
                ]
            },
            "1017": {
                "lore": "ANBU ám sát: một đòn chí mạng",
                "effects": [
                    {
                        "on": "start",
                        "kind": "mod",
                        "mods": [
                            "crit"
                        ],
                        "tier": [
                            [
                                1,
                                0.06
                            ],
                            [
                                7,
                                0.08
                            ],
                            [
                                11,
                                0.1
                            ],
                            [
                                15,
                                0.12
                            ]
                        ]
                    }
                ]
            },
            "1018": {
                "lore": "Ông che chở cháu, cháu kế thừa ý chí ông: ai ngã trước, người còn lại bùng nổ",
                "effects": [
                    {
                        "on": "death",
                        "of": [
                            10410,
                            10420
                        ],
                        "kind": "buff",
                        "who": "others",
                        "stats": [
                            "atk",
                            "mp"
                        ],
                        "power": 50,
                        "tier": [
                            [
                                1,
                                0.15
                            ],
                            [
                                7,
                                0.2
                            ],
                            [
                                11,
                                0.25
                            ],
                            [
                                15,
                                0.3
                            ]
                        ]
                    }
                ]
            },
            "1019": {
                "lore": "Năm Kage dốc toàn lực, bỏ phòng thủ",
                "effects": [
                    {
                        "on": "start",
                        "kind": "mod",
                        "mods": [
                            "dmg"
                        ],
                        "fixed": {
                            "vuln": 0.05
                        },
                        "tier": [
                            [
                                1,
                                0.08
                            ],
                            [
                                7,
                                0.1
                            ],
                            [
                                11,
                                0.12
                            ],
                            [
                                15,
                                0.15
                            ]
                        ]
                    }
                ]
            },
            "1020": {
                "lore": "Root của Danzo phá hoại từ bên trong",
                "effects": [
                    {
                        "on": "start",
                        "kind": "debuff",
                        "stats": [
                            "atk",
                            "mp"
                        ],
                        "tier": [
                            [
                                1,
                                0.03
                            ],
                            [
                                7,
                                0.04
                            ],
                            [
                                11,
                                0.05
                            ],
                            [
                                15,
                                0.06
                            ]
                        ]
                    }
                ]
            },
            "1021": {
                "lore": "Xích chakra của Kushina kìm Cửu Vĩ, Naruto tụ chakra",
                "effects": [
                    {
                        "on": "start",
                        "kind": "buff",
                        "who": [
                            10020
                        ],
                        "stats": [
                            "hp"
                        ],
                        "tier": [
                            [
                                1,
                                0.1
                            ],
                            [
                                7,
                                0.15
                            ],
                            [
                                11,
                                0.2
                            ],
                            [
                                15,
                                0.25
                            ]
                        ]
                    },
                    {
                        "on": "every",
                        "every_ms": 6000,
                        "src": 10490,
                        "kind": "power",
                        "who": [
                            10020
                        ],
                        "tier": [
                            [
                                1,
                                8
                            ],
                            [
                                7,
                                10
                            ],
                            [
                                11,
                                12
                            ],
                            [
                                15,
                                15
                            ]
                        ]
                    }
                ]
            },
            "1022": {
                "lore": "Cát vàng và cát sắt của hai đời Kazekage",
                "effects": [
                    {
                        "on": "start",
                        "kind": "mod",
                        "mods": [
                            "dmg"
                        ],
                        "tier": [
                            [
                                1,
                                0.05
                            ],
                            [
                                7,
                                0.06
                            ],
                            [
                                11,
                                0.08
                            ],
                            [
                                15,
                                0.1
                            ]
                        ]
                    }
                ]
            },
            "1023": {
                "lore": "Độc kỳ nhông Ibuse của Hanzo",
                "effects": [
                    {
                        "on": "hit",
                        "every": 2,
                        "kind": "debuff",
                        "who": "target",
                        "stats": [
                            "hp"
                        ],
                        "tier": [
                            [
                                1,
                                0.02
                            ],
                            [
                                7,
                                0.025
                            ],
                            [
                                11,
                                0.03
                            ],
                            [
                                15,
                                0.04
                            ]
                        ]
                    }
                ]
            },
            "1024": {
                "lore": "Itachi trao mắt và ý chí cho Sasuke",
                "effects": [
                    {
                        "on": "death",
                        "of": [
                            10120
                        ],
                        "kind": "buff",
                        "who": [
                            10030
                        ],
                        "stats": [
                            "atk",
                            "mp"
                        ],
                        "power": 50,
                        "tier": [
                            [
                                1,
                                0.15
                            ],
                            [
                                7,
                                0.2
                            ],
                            [
                                11,
                                0.25
                            ],
                            [
                                15,
                                0.3
                            ]
                        ]
                    }
                ]
            },
            "1025": {
                "lore": "Lôi giáp tăng tốc theo trận",
                "effects": [
                    {
                        "on": "hit",
                        "every": 2,
                        "kind": "drain",
                        "who": "target",
                        "tier": [
                            [
                                1,
                                10
                            ],
                            [
                                7,
                                12
                            ],
                            [
                                11,
                                14
                            ],
                            [
                                15,
                                16
                            ]
                        ]
                    }
                ]
            },
            "1026": {
                "lore": "Ấn chú nguyền: người còn lại hoá cuồng",
                "effects": [
                    {
                        "on": "last",
                        "kind": "buff",
                        "who": "survivor",
                        "stats": [
                            "def",
                            "mp_def"
                        ],
                        "power": 30,
                        "tier": [
                            [
                                1,
                                0.15
                            ],
                            [
                                7,
                                0.2
                            ],
                            [
                                11,
                                0.25
                            ],
                            [
                                15,
                                0.3
                            ]
                        ]
                    }
                ]
            },
            "1027": {
                "lore": "Dung độn axit của Mei làm mục giáp chakra",
                "effects": [
                    {
                        "on": "start",
                        "kind": "debuff",
                        "stats": [
                            "mp_def"
                        ],
                        "tier": [
                            [
                                1,
                                0.04
                            ],
                            [
                                7,
                                0.05
                            ],
                            [
                                11,
                                0.06
                            ],
                            [
                                15,
                                0.08
                            ]
                        ]
                    }
                ]
            },
            "1028": {
                "lore": "Ý chí lửa nhà Sarutobi",
                "effects": [
                    {
                        "on": "start",
                        "kind": "buff",
                        "stats": [
                            "atk",
                            "mp"
                        ],
                        "tier": [
                            [
                                1,
                                0.05
                            ],
                            [
                                7,
                                0.06
                            ],
                            [
                                11,
                                0.08
                            ],
                            [
                                15,
                                0.1
                            ]
                        ]
                    }
                ]
            },
            "1029": {
                "lore": "Kabuto gọi Zetsu trắng bằng Uế Thổ",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 5000,
                        "kind": "summon",
                        "owner": 10280,
                        "hero": 15261,
                        "quality": 1,
                        "cap": 3,
                        "no_power_gain": true,
                        "tier": [
                            [
                                1,
                                0.2
                            ],
                            [
                                4,
                                0.25
                            ],
                            [
                                7,
                                0.3
                            ],
                            [
                                10,
                                0.35
                            ],
                            [
                                11,
                                0.4
                            ],
                            [
                                13,
                                0.45
                            ],
                            [
                                15,
                                0.5
                            ]
                        ]
                    }
                ]
            },
            "1030": {
                "lore": "Trần độn của hai đời Tsuchikage",
                "effects": [
                    {
                        "on": "start",
                        "kind": "mod",
                        "mods": [
                            "dmg"
                        ],
                        "tier": [
                            [
                                1,
                                0.06
                            ],
                            [
                                7,
                                0.08
                            ],
                            [
                                11,
                                0.1
                            ],
                            [
                                15,
                                0.12
                            ]
                        ]
                    }
                ]
            },
            "1031": {
                "lore": "Mộc độn tái sinh của Hashirama",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 7000,
                        "src": 10540,
                        "kind": "heal",
                        "tier": [
                            [
                                1,
                                0.025
                            ],
                            [
                                7,
                                0.03
                            ],
                            [
                                11,
                                0.035
                            ],
                            [
                                15,
                                0.04
                            ]
                        ]
                    }
                ]
            },
            "1032": {
                "lore": "Đội Minato: thầy ra tay, trò tiếp chiêu",
                "effects": [
                    {
                        "on": "ult",
                        "of": [
                            10010
                        ],
                        "kind": "power",
                        "who": "others",
                        "tier": [
                            [
                                1,
                                25
                            ],
                            [
                                7,
                                30
                            ],
                            [
                                11,
                                40
                            ],
                            [
                                15,
                                50
                            ]
                        ]
                    }
                ]
            },
            "1033": {
                "lore": "Tế bào Hashirama trong người Obito và Madara",
                "effects": [
                    {
                        "on": "hit",
                        "every": 2,
                        "kind": "heal",
                        "who": "self",
                        "tier": [
                            [
                                1,
                                0.03
                            ],
                            [
                                7,
                                0.04
                            ],
                            [
                                11,
                                0.05
                            ],
                            [
                                15,
                                0.06
                            ]
                        ]
                    }
                ]
            },
            "1034": {
                "lore": "Kế hoạch Nguyệt Nhãn rút cạn chakra",
                "effects": [
                    {
                        "on": "hit",
                        "every": 1,
                        "kind": "power",
                        "who": "self",
                        "tier": [
                            [
                                1,
                                4
                            ],
                            [
                                7,
                                5
                            ],
                            [
                                11,
                                6
                            ],
                            [
                                15,
                                8
                            ]
                        ]
                    }
                ]
            },
            "1035": {
                "lore": "Ảo thuật mở màn",
                "effects": [
                    {
                        "on": "start",
                        "kind": "power",
                        "tier": [
                            [
                                1,
                                10
                            ],
                            [
                                7,
                                15
                            ],
                            [
                                11,
                                20
                            ],
                            [
                                15,
                                25
                            ]
                        ]
                    }
                ]
            },
            "1036": {
                "lore": "Jinchuuriki hoàn hảo hoà hợp vĩ thú",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 5000,
                        "kind": "power",
                        "who": [
                            10680,
                            10170,
                            10020
                        ],
                        "per_alive": true,
                        "v": 2
                    }
                ]
            },
            "1037": {
                "lore": "Chakra Lục Đạo dâng dần",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 2000,
                        "kind": "ramp",
                        "stats": [
                            "mp"
                        ],
                        "max": 10,
                        "tier": [
                            [
                                1,
                                0.015
                            ],
                            [
                                7,
                                0.0175
                            ],
                            [
                                11,
                                0.02
                            ],
                            [
                                15,
                                0.025
                            ]
                        ]
                    }
                ]
            },
            "1038": {
                "lore": "Bốn đời Mizukage nối tiếp",
                "effects": [
                    {
                        "on": "ult",
                        "kind": "power",
                        "who": "others",
                        "tier": [
                            [
                                1,
                                15
                            ],
                            [
                                7,
                                20
                            ],
                            [
                                11,
                                25
                            ],
                            [
                                15,
                                30
                            ]
                        ]
                    }
                ]
            },
            "1039": {
                "lore": "Thế hệ Kage mới vững vàng",
                "effects": [
                    {
                        "on": "start",
                        "kind": "buff",
                        "stats": [
                            "hp"
                        ],
                        "tier": [
                            [
                                1,
                                0.05
                            ],
                            [
                                7,
                                0.06
                            ],
                            [
                                11,
                                0.08
                            ],
                            [
                                15,
                                0.1
                            ]
                        ]
                    }
                ]
            },
            "1040": {
                "lore": "Pha lê và Tenseigan phong ấn vết thương",
                "effects": [
                    {
                        "on": "hit",
                        "every": 2,
                        "kind": "debuff",
                        "who": "target",
                        "stats": [
                            "def",
                            "mp_def"
                        ],
                        "tier": [
                            [
                                1,
                                0.03
                            ],
                            [
                                7,
                                0.04
                            ],
                            [
                                11,
                                0.05
                            ],
                            [
                                15,
                                0.06
                            ]
                        ]
                    }
                ]
            },
            "1041": {
                "lore": "Kunoichi y thuật chăm đồng đội",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 7000,
                        "kind": "heal",
                        "tier": [
                            [
                                1,
                                0.02
                            ],
                            [
                                7,
                                0.03
                            ],
                            [
                                11,
                                0.04
                            ],
                            [
                                15,
                                0.05
                            ]
                        ]
                    }
                ]
            },
            "1042": {
                "lore": "Sấm sét Kumo",
                "effects": [
                    {
                        "on": "hit",
                        "every": 4,
                        "kind": "power",
                        "who": "members",
                        "tier": [
                            [
                                1,
                                2
                            ],
                            [
                                7,
                                3
                            ],
                            [
                                11,
                                4
                            ],
                            [
                                15,
                                5
                            ]
                        ]
                    }
                ]
            },
            "1043": {
                "lore": "Sannin trẻ trưởng thành qua từng trận",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 3000,
                        "kind": "ramp",
                        "stats": [
                            "atk",
                            "mp"
                        ],
                        "max": 8,
                        "tier": [
                            [
                                1,
                                0.015
                            ],
                            [
                                7,
                                0.0175
                            ],
                            [
                                11,
                                0.02
                            ],
                            [
                                15,
                                0.025
                            ]
                        ]
                    }
                ]
            },
            "1044": {
                "lore": "Mộc độn, Kotoamatsukami, sáo ma: phá chakra địch",
                "effects": [
                    {
                        "on": "start",
                        "kind": "debuff",
                        "stats": [
                            "mp"
                        ],
                        "tier": [
                            [
                                1,
                                0.04
                            ],
                            [
                                7,
                                0.05
                            ],
                            [
                                11,
                                0.06
                            ],
                            [
                                15,
                                0.08
                            ]
                        ]
                    }
                ]
            },
            "1045": {
                "lore": "Sức mạnh Lục Đạo",
                "effects": [
                    {
                        "on": "start",
                        "kind": "mod",
                        "mods": [
                            "dmg"
                        ],
                        "tier": [
                            [
                                1,
                                0.06
                            ],
                            [
                                7,
                                0.08
                            ],
                            [
                                11,
                                0.1
                            ],
                            [
                                15,
                                0.12
                            ]
                        ]
                    }
                ]
            },
            "1046": {
                "lore": "Bách Hào của Sakura",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 7000,
                        "src": 10870,
                        "kind": "heal",
                        "tier": [
                            [
                                1,
                                0.025
                            ],
                            [
                                7,
                                0.03
                            ],
                            [
                                11,
                                0.035
                            ],
                            [
                                15,
                                0.045
                            ]
                        ]
                    }
                ]
            },
            "1047": {
                "lore": "Ashura và Indra: hai nửa chakra Lục Đạo cộng hưởng khi cùng đứng",
                "effects": [
                    {
                        "on": "every",
                        "every_ms": 4000,
                        "while": "all_alive",
                        "kind": "power",
                        "tier": [
                            [
                                1,
                                5
                            ],
                            [
                                7,
                                6
                            ],
                            [
                                11,
                                8
                            ],
                            [
                                15,
                                10
                            ]
                        ]
                    }
                ]
            }
        }
    }
};
/* BALANCE_PATCH_END */

// T158 — hàm thuần áp bản vá lên alldata vừa JSON.parse, GIỐNG HỆT work/server/balance_patch.js (ES5).
// patch.skill[id] = ghi đè trường hàng bảng `skill`; patch.hero_quality_mul[hero_id] = nhân trường của MỌI
// hàng `hero_quality` cùng hero_id. Id không tồn tại ⇒ bỏ qua + cảnh báo 1 dòng, không ném lỗi.
function applyBalancePatch(alldata, patch) {
    if (!alldata || !patch || typeof patch !== "object") return alldata;
    var skipped = [];
    var i, k, id, row, rows, byId, over, mul, seen, add;
    // skill: ghi đè trường của hàng có id tương ứng.
    if (patch.skill) {
        rows = alldata.skill || [];
        byId = {};
        for (i = 0; i < rows.length; i++) byId[String(rows[i].id)] = rows[i];
        for (id in patch.skill) {
            if (!Object.prototype.hasOwnProperty.call(patch.skill, id)) continue;
            row = byId[String(id)];
            if (!row) { skipped.push("skill " + id); continue; }
            over = patch.skill[id];
            if (!over || typeof over !== "object") continue;
            for (k in over) {
                if (Object.prototype.hasOwnProperty.call(over, k)) row[k] = over[k];
            }
        }
    }
    // hero_quality: nhân trường của MỌI hàng cùng hero_id (mọi bậc phẩm).
    if (patch.hero_quality_mul) {
        rows = alldata.hero_quality || [];
        seen = {};
        for (i = 0; i < rows.length; i++) {
            row = rows[i];
            id = String(row.hero_id);
            mul = patch.hero_quality_mul[id];
            if (!mul || typeof mul !== "object") continue;
            seen[id] = true;
            for (k in mul) {
                // Làm tròn: UI (UpgradeView.js:341) hiện thẳng số; client và server tròn giống nhau.
                if (Object.prototype.hasOwnProperty.call(mul, k)) row[k] = Math.round(Number(row[k]) * mul[k]);
            }
        }
        for (id in patch.hero_quality_mul) {
            if (Object.prototype.hasOwnProperty.call(patch.hero_quality_mul, id) && !seen[id]) skipped.push("hero_quality " + id);
        }
    }
    // J239: khóa thật theo bảng; hero_quality/skill_effect có nhiều hàng cùng hero/skill.
    var keyFields, j, parts;
    function rowKey(value) {
        if (!value || typeof value !== "object") return null;
        parts = [];
        for (j = 0; j < keyFields.length; j++) {
            if (value[keyFields[j]] === undefined) return null;
            parts.push(String(value[keyFields[j]]));
        }
        return parts.join(":");
    }
    if (patch.rows_add) {
        for (k in patch.rows_add) {
            if (!Object.prototype.hasOwnProperty.call(patch.rows_add, k)) continue;
            keyFields = (patch.row_keys && patch.row_keys[k]) || ["id"];
            rows = alldata[k] || (alldata[k] = []);
            byId = {};
            for (i = 0; i < rows.length; i++) byId[rowKey(rows[i])] = true;
            add = patch.rows_add[k] || [];
            for (i = 0; i < add.length; i++) {
                row = add[i];
                id = rowKey(row);
                if (id === null) { skipped.push(k + " (thiếu khóa)"); continue; }
                if (byId[id]) { skipped.push(k + " " + id); continue; }
                byId[id] = true;
                rows.push(row);
            }
        }
    }
    // Ghi đè có khóa tường minh, chỉ các trường được nêu (J239: thêm vào danh sách tháp gốc).
    if (patch.rows_update) {
        for (k in patch.rows_update) {
            if (!Object.prototype.hasOwnProperty.call(patch.rows_update, k)) continue;
            keyFields = (patch.row_keys && patch.row_keys[k]) || ["id"];
            rows = alldata[k] || [];
            byId = {};
            for (i = 0; i < rows.length; i++) byId[rowKey(rows[i])] = rows[i];
            add = patch.rows_update[k] || [];
            for (i = 0; i < add.length; i++) {
                id = rowKey(add[i].key);
                row = byId[id];
                if (!row) { skipped.push(k + " " + id); continue; }
                over = add[i].values;
                for (var field in over) {
                    if (Object.prototype.hasOwnProperty.call(over, field)) row[field] = over[field];
                }
            }
        }
    }
    if (skipped.length && typeof console !== "undefined" && console.log) {
        console.log("[balance_patch] bỏ qua id không có trong config: " + skipped.join(", "));
    }
    return alldata;
}

var Config = {
    responseData: null,

    maleFirstname: [],
    femaleFirstname: [],
    lastname: [],
    sensitiveWord: [],
    level: {},
    vipLevel: {},
    lvReward: {},
    hero: {},
    heroLevel: {},
    heroQuality: {},
    skill: {},
    skillLevel: {},
    chapter: {},
    dialog: {},
    dialogShop: {},
    equip: {},
    item: {},
    expItem: {},
    shop: {},
    box: {},
    friendship: {},
    box_drop: {},
    box_drop_item: {},
    chapter_box: {},
    chapter_npc: {},
    daily_task: {},
    achievement: {},
    global_var: {},
    goods: {},
    goods2: {},
    goodsDrop: {},
    goodsDropAll: {},
    pkReward: {},
    signIn: {},
    beast: {},
    buffEffect: {},
    activity: {},
    task: {},
    school: {},
    equip_level: {},
    bamen:{},
    onLoadConfigCallBack: null, //配置表加载完成回调

    init: function() {

        cc.log("正在初始化游戏配置表");

        if (cc.sys.isNative)
        {
            //配置数据读取（手机读取本地配置）
            cc.loader.loadTxt("res/ConfigData.json", function(err, txt) {
                cc.log("从本地加载数据：ConfigData.json");
                Config.initData(txt);
            });
        } else
        {
            cc.loader.loadTxt("res_" + h5_language + "/ConfigData.json", function(err, txt) {
                cc.log("从本地加载数据：ConfigData.json");
                Config.initData(txt);
            });
        }
    },

    initData: function(txt) {
        var alldata = JSON.parse(txt);

        // T158: áp bản vá cân bằng dùng chung TRƯỚC khi dựng bảng tra. Thiếu/lỗi ⇒ bỏ qua, game chạy như cũ.
        try {
            if (typeof BALANCE_PATCH !== "undefined" && BALANCE_PATCH) applyBalancePatch(alldata, BALANCE_PATCH);
        } catch (e) {
            cc.log("BALANCE_PATCH lỗi, bỏ qua: " + e);
        }

        cc.log("正在读取配置表【配置表版本：" + alldata["config_version"][0].version + "】");

        Config.maleFirstname = alldata["male_firstname"];
        Config.femaleFirstname = alldata["female_firstname"];
        Config.sensitiveWord = alldata["sensitive_word"];
        Config.lastname = alldata["lastname"];
        cc.log(">> 姓名配置及敏感字配置加载完毕...");

        Config.level = new Object();
        Config.initLevel(alldata);

        Config.vipLevel = new Object();
        Config.initVipLevel(alldata);

        Config.lvReward = [];
        Config.initLvReward(alldata);

        Config.hero = new Object();
        Config.initHeroData(alldata);

        Config.heroLevel = new Object();
        Config.initHeroLevelData(alldata);

        Config.heroQuality = new Object();
        Config.initHeroQuality(alldata);

        Config.skill = new Object();
        Config.initSkill(alldata);

        Config.skillLevel = new Object();
        Config.initSkillLevel(alldata);

        if (alldata.hasOwnProperty("skill_effect"))
        {
            Config.skillEffect = {};
            Config.initSkillEffect(alldata["skill_effect"]);
        }

        if (alldata.hasOwnProperty("buff_effect"))
        {
            Config.buffEffect = {};
            Config.initBuffEffect(alldata["buff_effect"]);
        }

        Config.chapter = new Object();
        Config.initChapter(alldata);

        Config.dialog = new Object();
        Config.initDialog(alldata);

        Config.equip = new Object();
        Config.initEquip(alldata);

        Config.item = new Object();
        Config.initItem(alldata);

        Config.shop = new Object();
        Config.initShop(alldata);

        Config.friendship = new Object();
        Config.initFriendship(alldata);

        Config.box = new Object();
        Config.initBox(alldata);

        Config.box_drop = new Object();
        Config.box_drop_item = new Object();
        Config.initBox_drop(alldata);

        Config.chapter_box = new Object();
        Config.initChapter_box(alldata);

        Config.chapter_npc = new Object();
        Config.initChapter_npc(alldata);

        Config.daily_task = new Object();
        Config.initDailyTask(alldata);

        Config.achievement = new Object();
        Config.initAchievement(alldata);

        Config.global_var = new Object();
        Config.initGlobalVar(alldata);

        Config.goods = new Object();
        Config.initGoods(alldata);

        Config.goods2 = new Object();
        Config.initGoods2(alldata);

        Config.goodsDrop = new Object();
        Config.goodsDropAll = new Object();
        Config.initGoodsDrop(alldata);

        Config.pkReward = new Object();
        Config.initPkReward(alldata);

        Config.signIn = new Object();
        Config.initSignIn(alldata);

        Config.beast = new Object();
        Config.initBeast(alldata);

        Config.activity = new Object();
        Config.initActivity(alldata);

        Config.task = new Object();
        Config.initTask(alldata);

        Config.school = new Object();
        Config.initSchool(alldata);

        Config.equip_level = new Object();
        Config.initEquipLevel(alldata);

        Config.player_head = new Object();
        Config.initPlayerHead(alldata);

        Config.hero_quality_up = new Object()
        Config.initHeroQualityUp(alldata);

        Config.bamen = new Object()
        Config.initBaMen(alldata);

        Config.ninja_tool = new Object()
        Config.initNinjaTool(alldata);


        //加载完成
        if (this.onLoadConfigCallBack)
        {
            this.onLoadConfigCallBack();
        }
    },

    initLevel: function(data) {
        for (var i = 0; i < data["level"].length; i++)
        {
            var sd = data["level"][i];
            var nd = new ConfigLevel();
            nd.level = sd.level;
            nd.upg_exp = sd.upg_exp;
            nd.init_sp = sd.init_sp;
            Config.level[nd.level] = nd;
        }
        cc.log(">> 等级配置数据加载完毕...");
    },

    initVipLevel: function(data) {
        for (var i = 0; i < data["vip_level"].length; i++)
        {
            var sd = data["vip_level"][i];
            var nd = new ConfigVipLevel();
            nd.vip = sd.vip;
            nd.upg_vip_exp = sd.upg_vip_exp;
            Config.vipLevel[nd.vip] = nd;
        }
        cc.log(">> VIP等级配置数据加载完毕...");
    },

    initLvReward: function(data) {
        for (var i = 0; i < data["lv_reward"].length; i++)
        {
            var sd = data["lv_reward"][i];
            var nd = new ConfigLvReward();
            nd.id = sd.id;
            nd.lv = sd.lv;
            nd.sp = sd.sp;
            nd.exp = sd.exp;
            nd.item_id_1 = sd.item_id_1;
            nd.item_amount_1 = sd.item_amount_1;
            nd.item_id_2 = sd.item_id_2;
            nd.item_amount_2 = sd.item_amount_2;
            Config.lvReward.push(nd);
        }
        cc.log(">> 等级礼包配置数据加载完毕...");
    },

    initHeroData: function(data) {
        for (var i = 0; i < data["hero"].length; i++)
        {
            var sd = data["hero"][i];
            var nd = new ConfigHero();
            nd.id = sd.id;
            nd.name = sd.name;
            nd.intro = sd.intro;
            nd.icon = sd.icon;
            nd.sum_soul = sd.sum_soul;
            nd.type = sd.type;
            nd.hero_type = sd.hero_type;
            nd.skill_id_1 = sd.skill_id_1;
            nd.skill_id_2 = sd.skill_id_2;
            nd.skill_id_3 = sd.skill_id_3;
            nd.skill_id_4 = sd.skill_id_4;
            nd.skill_id_5 = sd.skill_id_5;
            nd.skill_id_6 = sd.skill_id_6;
            nd.skill_id_7 = sd.skill_id_7;
            nd.skill_id_8 = sd.skill_id_8;
            nd.skill_id_9 = sd.skill_id_9;
            nd.skill_id_10 = sd.skill_id_10;
            nd.skill_id_11 = sd.skill_id_11;
            nd.skill_id_12 = sd.skill_id_12;
            nd.skill = sd.skill;
            nd.body = sd.body;
            nd.phantom = sd.phantom;
            nd.smart = sd.smart;
            nd.strength = sd.strength;
            nd.speed = sd.speed;
            nd.vigour = sd.vigour;
            nd.seal = sd.seal;
            nd.dead_sound = sd.dead_sound;
            nd.can_awake = sd.can_awake;
            nd.awake_task_ids = sd.awake_task_ids;
            nd.awake_equip_id = sd.awake_equip_id;
            nd.awake2_equip_ids = sd.awake2_equip_ids;
            nd.awake3_equip_ids = sd.awake3_equip_ids;
            nd.awake4_equip_ids = sd.awake4_equip_ids
            nd.dead_power = sd.dead_power;
            var txt = sd.intro.split(";");
            nd.intro = txt[0];
            nd.intro2 = txt[1] || "";
            Config.hero[nd.id] = nd;
        }
        cc.log(">> HERO配置数据加载完毕...");
    },

    initHeroLevelData: function(data) {
        for (var i = 0; i < data["hero_level"].length; i++)
        {
            var sd = data["hero_level"][i];
            var nd = new ConfigHeroLevel();
            nd.level = sd.level;
            nd.upg_exp = sd.upg_exp;
            Config.heroLevel[nd.level] = nd;
        }
        cc.log(">> hero等级配置数据加载完毕...");
    },

    initHeroQuality: function(data) {
        for (var i = 0; i < data["hero_quality"].length; i++)
        {
            var sd = data["hero_quality"][i];
            var nd = new ConfigHeroQuality();
            nd.hero_id = sd.hero_id;
            nd.quality = sd.quality;

            if (!Config.heroQuality[nd.quality])
            {
                Config.heroQuality[nd.quality] = new Object();
            }

            nd.hp = sd.hp;
            nd.hp_inc = sd.hp_inc;
            nd.atk = sd.atk;
            nd.atk_inc = sd.atk_inc;
            nd.def = sd.def;
            nd.def_inc = sd.def_inc;
            nd.mp = sd.mp;
            nd.mp_inc = sd.mp_inc;
            nd.mpdef = sd.mpdef;
            nd.mpdef_inc = sd.mpdef_inc;
            nd.equip_1 = sd.equip_1;
            nd.equip_2 = sd.equip_2;
            nd.equip_3 = sd.equip_3;
            nd.equip_4 = sd.equip_4;
            nd.equip_5 = sd.equip_5;
            nd.equip_6 = sd.equip_6;
            nd.cri = sd.cri;
            nd.mp_cri = sd.mp_cri;
            Config.heroQuality[nd.quality][nd.hero_id] = nd;
        }
        cc.log(">> hero品质配置数据加载完毕...");
    },

    initSkill: function(data) {
        for (var i = 0; i < data["skill"].length; i++)
        {
            var sd = data["skill"][i];
            var nd = new ConfigSkill();
            nd.setValByKey("id", sd.id);
            nd.setValByKey("name", sd.name);
            nd.setValByKey("intro", sd.intro);
            nd.setValByKey("intro2", sd.intro2);
            nd.setValByKey("intro3", sd.intro3);
            nd.setValByKey("img_id", sd.img_id);
            nd.setValByKey("max_level", sd.max_level);
            nd.setValByKey("quality", sd.quality);
            nd.setValByKey("type", sd.type);
            nd.setValByKey("priority", sd.priority);
            nd.setValByKey("category", sd.category);
            nd.setValByKey("arng", sd.arng);
            nd.setValByKey("lauch_num", sd.lauch_num);
            nd.setValByKey("init_skp", sd.init_skp);
            nd.setValByKey("var_1_rat", sd.var_1_rat);
            nd.setValByKey("var_1_rat_inc", sd.var_1_rat_inc);
            nd.setValByKey("var_1_base", sd.var_1_base);
            nd.setValByKey("var_1_inc", sd.var_1_inc);
            nd.setValByKey("var_2_rat", sd.var_2_rat);
            nd.setValByKey("var_2_rat_inc", sd.var_2_rat_inc);
            nd.setValByKey("var_2_base", sd.var_2_base);
            nd.setValByKey("var_2_inc", sd.var_2_inc);
            nd.setValByKey("var_3_rat", sd.var_3_rat);
            nd.setValByKey("var_3_rat_inc", sd.var_3_rat_inc);
            nd.setValByKey("var_3_base", sd.var_3_base);
            nd.setValByKey("var_3_inc", sd.var_3_inc);
            nd.setValByKey("time", sd.time);
            nd.setValByKey("time_inc", sd.time_inc);
            nd.setValByKey("var_1_effect", sd.var_1_effect);
            nd.setValByKey("var_1_type", sd.var_1_type);
            nd.setValByKey("var_1_up", sd.var_1_up);
            nd.setValByKey("var_2_effect", sd.var_2_effect);
            nd.setValByKey("var_2_type", sd.var_2_type);
            nd.setValByKey("var_2_up", sd.var_2_up);
            nd.setValByKey("var_3_effect", sd.var_3_effect);
            nd.setValByKey("var_3_type", sd.var_3_type);
            nd.setValByKey("var_3_up", sd.var_3_up);
            nd.setValByKey("start_rnd", sd.start_rnd);
            nd.setValByKey("cd_rnd", sd.cd_rnd);
            nd.setValByKey("t_img_id1", sd.t_img_id1);
            nd.setValByKey("Nextid1", sd.Nextid1);
            nd.setValByKey("t_img_id2", sd.t_img_id2);
            nd.setValByKey("Nextid2", sd.Nextid2);
            nd.setValByKey("t_img_id3", sd.t_img_id3);
            nd.setValByKey("Nextid3", sd.Nextid3);
            nd.setValByKey("max_time", sd.max_time);
            nd.setValByKey("dam_time", sd.dam_time);
            nd.setValByKey("mutidam_time", sd.mutidam_time);
            nd.setValByKey("target_point", sd.target_point);
            nd.setValByKey("target_range", sd.target_range);
            nd.setValByKey("power_type", sd.power_type);
            nd.setValByKey("power_var", sd.power_var);
            nd.setValByKey("dam_times", sd.dam_times);
            nd.setValByKey("hit_recover_time", sd.hit_recover_time);
            nd.setValByKey("muti_target_time", sd.muti_target_time);
            Config.skill[nd.id] = nd;
        }
        cc.log(">> skill配置数据加载完毕...");
    },

    initSkillLevel: function(data) {
        for (var i = 0; i < data["skill_level"].length; i++)
        {
            var sd = data["skill_level"][i];
            var nd = new ConfigSkillLevel();
            nd.level = sd.level;
            nd.quality = sd.quality;
            nd.price = sd.price;

            if (!Config.skillLevel[nd.level])
            {
                Config.skillLevel[nd.level] = new Object();
            }
            Config.skillLevel[nd.level][nd.quality] = nd;
        }
        cc.log(">> skill等级配置数据加载完毕...");
    },

    initSkillEffect: function(data) {

        for (var i in data)
        {
            var item = data[i];
            var effectInfo = ConfigSkillEffect.create(item);
            Config.skillEffect[effectInfo.id] = effectInfo;
        }
        cc.log(">> skillEffect技能表现配置数据加载完毕...");
    },

    initBuffEffect: function(data) {

        for (var i in data)
        {
            var item = data[i];
            var effectInfo = ConfigBuffEffect.create(item);
            Config.buffEffect[effectInfo.id] = effectInfo;
        }
        cc.log(">> buffEffect状态表现配置数据加载完毕...");
    },

    initChapter: function(data) {
        for (var i = 0; i < data["chapter"].length; i++)
        {
            var sd = data["chapter"][i];
            var nd = new ConfigChapter();
            nd.id = sd.id;
            nd.name = sd.name;
            nd.intro = sd.intro;
            nd.difficult = sd.difficult;
            nd.cost_sp = sd.cost_sp;
            nd.team_exp = sd.team_exp;
            nd.hero_exp = sd.hero_exp;
            nd.coin = sd.coin;
            nd.lv_limit = sd.lv_limit;
            nd.per_day_count = sd.per_day_count;
            nd.scene_id = sd.scene_id;
            nd.icon_id = sd.icon_id;
            nd.min_box_drop = sd.min_box_drop;
            nd.max_box_drop = sd.max_box_drop;
            nd.cd_time = sd.cd_time;
            nd.open_weekday = sd.open_weekday;
            nd.hero_limit = sd.hero_limit;
            Config.chapter[nd.id] = nd;
        }
        cc.log(">> 章节配置数据加载完毕...");
    },

    initDialog: function(data) {
        for (var i = 0; i < data["dialog"].length; i++)
        {
            var sd = data["dialog"][i];
            var nd = new ConfigDialog();
            nd.id = sd.id;
            nd.character_id = sd.character_id;
            nd.wave = sd.wave;
            nd.type = sd.type;
            nd.img_id = sd.img_id;
            nd.hero_name = sd.hero_name;
            nd.position = sd.position;
            nd.text = sd.text;

            if (nd.character_id == 0)
            {
                var index = Math.round(nd.id / 100000) % 10 + 1;
                if (!Config.dialogShop[index])
                {
                    Config.dialogShop[index] = [];
                }
                Config.dialogShop[index].push(nd);
            } else
            {
                if (!Config.dialog[nd.character_id])
                {
                    Config.dialog[nd.character_id] = new Object();
                }
                if (!Config.dialog[nd.character_id][nd.wave])
                {
                    Config.dialog[nd.character_id][nd.wave] = [];
                }
                Config.dialog[nd.character_id][nd.wave].push(nd);
            }
        }
        cc.log(">> 对话配置数据加载完毕...");
    },

    initEquip: function(data) {
        for (var i = 0; i < data["equip"].length; i++)
        {
            var sd = data["equip"][i];
            var nd = new ConfigEquip();
            nd.id = sd.id;
            nd.name = sd.name;
            nd.img_id = sd.img_id;
            nd.intro = sd.intro;
            nd.type = sd.type;
            nd.level = sd.level;
            nd.quality = sd.quality;
            nd.sell_price = sd.offer_pc;
            nd.hp = sd.hp;
            nd.atk = sd.atk;
            nd.def = sd.def;
            nd.mp = sd.mp;
            nd.mp_def = sd.mp_def;
            nd.forge_id = sd.forge_id;
            nd.forge_amount = sd.forge_amount;
            nd.forge_coin = sd.forge_coin;
            nd.cri = sd.cri;
            nd.mp_cri = sd.mp_cri;
            nd.drop_chapters = sd.drop_chapters;
            nd.skill = sd.skill;
            nd.skill_pos = sd.skill_pos;
            nd.forge_item_id = sd.forge_item_id;
            nd.forge_item_amount = sd.forge_item_amount;
            Config.equip[nd.id] = nd;
        }
        cc.log(">> 装备配置数据加载完毕...");
    },

    initItem: function(data) {
        for (var i = 0; i < data["item"].length; i++)
        {
            var sd = data["item"][i];
            var nd = new ConfigItem();
            nd.id = sd.id;
            nd.icon_id = sd.icon_id;
            nd.name = sd.name;
            nd.func = sd["function"];
            nd.quality = sd.quality;
            nd.item_type = sd.item_type;
            nd.sell_price = sd.sell_price;
            nd.merge_id = sd.merge_id;
            nd.add_exp = sd.add_exp;
            nd.item_com_coin = sd.item_com_coin;
            nd.add_weishou_exp = sd.add_weishou_exp;
            nd.drop_chapters = sd.drop_chapters;
            var txt = sd.desc.split(";");
            nd.intro = txt[0];
            nd.intro2 = txt[1] || "";

            Config.item[nd.id] = nd;
            if (sd.item_type == ITEMTYPE_EXP)
            {  // 加经验道具
                Config.expItem[nd.id] = nd;
            }
        }
        cc.log(">> 道具配置数据加载完毕...");
    },

    initShop: function(data) {
        for (var i = 0; i < data["shop"].length; i++)
        {
            var sd = data["shop"][i];
            var nd = new ConfigShop();
            nd.id = sd.id;
            nd.shop_type = sd.shop_type;
            nd.name = sd.name;
            nd.price = sd.price;
            nd.price_type = sd.price_type;
            nd.box_id = sd.box_id;
            nd.sort = sd.sort; // thứ tự hiển thị (ShopNinja sort); hàng gốc không có ⇒ undefined ⇒ theo id
            Config.shop[nd.id] = nd;
        }
        cc.log(">> 商店配置数据加载完毕...");
    },

    initFriendship: function(data) {
        for (var i = 0; i < data["friendship"].length; i++)
        {
            var sd = data["friendship"][i];
            var nd = new ConfigFriendship();
            nd.id = sd.id;
            nd.name = sd.name;
            nd.type = sd.type;
            nd.heros = sd.heros;
            nd.hp = sd.hp;
            nd.hp_inc = sd.hp_inc;
            nd.atk = sd.atk;
            nd.atk_inc = sd.atk_inc;
            nd.def = sd.def;
            nd.def_inc = sd.def_inc;
            nd.mp = sd.mp;
            nd.mp_inc = sd.mp_inc;
            nd.mp_def = sd.mp_def;
            nd.mp_def_inc = sd.mp_def_inc;
            nd.cri = sd.cri;
            nd.cri_inc = sd.cri_inc;
            nd.mp_cri = sd.mp_cri;
            nd.mp_cri_inc = sd.mp_cri_inc;
            Config.friendship[nd.id] = nd;
        }
        cc.log(">> 友情配置数据加载完毕...");
    },

    initBox: function(data) {
        for (var i = 0; i < data["box"].length; i++)
        {
            var sd = data["box"][i];
            var nd = new ConfigBox();
            nd.id = sd.id;
            nd.name = sd.name;
            nd.price_type = sd.price_type;
            nd.open_price = sd.open_price;
            Config.box[nd.id] = nd;
        }
        cc.log(">> box 配置数据加载完毕...");
    },

    initBox_drop: function(data) {
        for (var i = 0; i < data["box_drop"].length; i++)
        {
            var sd = data["box_drop"][i];
            var nd = new ConfigBoxDrop();
            nd.id = sd.id;
            nd.box_id = sd.box_id;

            if (!Config.box_drop[nd.box_id])
                Config.box_drop[nd.box_id] = new Object();

            nd.type = sd.type;
            nd.item_id = sd.item_id;
            nd.amount = sd.amount;
            nd.weight = sd.weight;
            Config.box_drop[nd.box_id][nd.id] = nd;
            Config.box_drop_item[nd.id] = nd;
        }
        cc.log(">> 掉落宝箱配置数据加载完毕...");
    },

    initChapter_box: function(data) {
        for (var i = 0; i < data["chapter_box"].length; i++)
        {
            var sd = data["chapter_box"][i];
            var nd = new ConfigChapterBox();
            nd.chapter_id = sd.chapter_id;
            nd.difficulty = sd.difficulty;
            nd.box_id = sd.box_id;

            if (!Config.chapter_box[nd.chapter_id])
                Config.chapter_box[nd.chapter_id] = new Object();

            nd.weight = sd.weight;
            Config.chapter_box[nd.chapter_id][nd.box_id] = nd;
        }
        cc.log(">> 关卡宝箱配置数据加载完毕...");
    },

    initChapter_npc: function(data) {
        for (var i = 0; i < data["chapter_npc"].length; i++)
        {
            var sd = data["chapter_npc"][i];
            var nd = new ConfigChapterNpc();
            nd.chapter_id = sd.chapter_id;
            nd.difficult = sd.difficult;
            nd.wave = sd.wave;
            nd.hero_id = sd.hero_id;
            nd.hero_quality = sd.hero_quality;
            nd.hero_level = sd.hero_level;
            nd.isboss = sd.isboss;

            if (!Config.chapter_npc[nd.chapter_id])
            {
                Config.chapter_npc[nd.chapter_id] = new Object();
            }
            if (!Config.chapter_npc[nd.chapter_id][nd.difficult])
            {
                Config.chapter_npc[nd.chapter_id][nd.difficult] = new Object();
            }
            if (!Config.chapter_npc[nd.chapter_id][nd.difficult][nd.wave])
            {
                Config.chapter_npc[nd.chapter_id][nd.difficult][nd.wave] = new Array();
            }

            Config.chapter_npc[nd.chapter_id][nd.difficult][nd.wave].push(nd);
        }
        cc.log(">> 关卡NPC配置数据加载完毕...");
    },

    initDailyTask: function(data) {
        for (var i = 0; i < data["daily_task"].length; i++)
        {
            var sd = data["daily_task"][i];
            var nd = new ConfigMission();
            nd.task_type = sd.task_type;
            nd.icon_id = sd.icon_id;
            nd.name = sd.name;
            nd.intro = sd.intro;
            nd.target_id = sd.target_id;
            nd.amount = sd.amount;
            nd.award_type_1 = sd.award_type_1;
            nd.award_id_1 = sd.award_id_1;
            nd.award_amount_1 = sd.award_amount_1;
            nd.award_type_2 = sd.award_type_2;
            nd.award_id_2 = sd.award_id_2;
            nd.award_amount_2 = sd.award_amount_2;
            nd.award_type_3 = sd.award_type_3;
            nd.award_id_3 = sd.award_id_3;
            nd.award_amount_3 = sd.award_amount_3;
            nd.award_type_4 = sd.award_type_4 || 0;
            nd.award_id_4 = sd.award_id_4 || 0;
            nd.award_amount_4 = sd.award_amount_4 || 0;
            Config.daily_task[nd.task_type] = nd;
        }
        cc.log(">> 日常活动配置数据加载完毕...");
    },

    initAchievement: function(data) {
        for (var i = 0; i < data["achievement"].length; i++)
        {
            var sd = data["achievement"][i];
            var nd = new ConfigHonor();
            nd.id = sd.id;
            nd.icon_id = sd.icon_id;
            nd.name = sd.name;
            nd.intro = sd.desc;
            nd.pre_id = sd.pre_id;
            nd.target_type = sd.target_type;
            nd.target_id = sd.target_id;
            nd.target_count = sd.target_count;
            nd.item1_type = sd.item1_type;
            nd.item1_id = sd.item1_id;
            nd.item1_count = sd.item1_count;
            nd.item2_type = sd.item2_type;
            nd.item2_id = sd.item2_id;
            nd.item2_count = sd.item2_count;
            nd.item3_type = sd.item3_type;
            nd.item3_id = sd.item3_id;
            nd.item_3_count = sd.item_3_count;
            nd.target_quality = sd.target_quality;
            Config.achievement[nd.id] = nd;
        }
        // J67: bảng "Kêu gọi bạn hữu" (target_type 4, id 40001..40026) chỉ giữ các mốc target_count
        // 5,10,...,70 (giữ nguyên id của dòng có mốc đó); mỗi mốc 50 kim cương (TaskReward type 5) +
        // 500 thể lực (type 8, xem server/state.grantTask); pre_id nối lại theo mốc kề trước.
        // CÙNG LUẬT ở server/achievement_tune.js — KHÔNG sửa ConfigData cho phần này.
        var achKeep = [];
        var achIds = Object.keys(Config.achievement);
        for (var aci0 = 0; aci0 < achIds.length; aci0++) {
            var acid = achIds[aci0];
            var acrow = Config.achievement[acid];
            if (Number(acrow.target_type) !== 4 || Number(acid) < 40001 || Number(acid) > 40026) continue;
            var accnt = Number(acrow.target_count) || 0;
            if (accnt < 5 || accnt > 70 || accnt % 5 !== 0) { delete Config.achievement[acid]; continue; }
            achKeep.push(acid);
        }
        achKeep.sort(function(a, b) { return Number(Config.achievement[a].target_count) - Number(Config.achievement[b].target_count); });
        var achPre = 0;
        for (var aci = 0; aci < achKeep.length; aci++) {
            var akrow = Config.achievement[achKeep[aci]];
            akrow.pre_id = achPre;
            akrow.item1_type = 5; akrow.item1_id = 0; akrow.item1_count = 50;
            akrow.item2_type = 8; akrow.item2_id = 0; akrow.item2_count = 500;
            akrow.item3_type = 0; akrow.item3_id = 0; akrow.item_3_count = 0;
            achPre = Number(achKeep[aci]);
        }
        cc.log(">> 日常活动配置数据加载完毕...");
    },

    initGlobalVar: function(data) {
        for (var i = 0; i < data["global_var"].length; i++)
        {
            var sd = data["global_var"][i];
            var nd = new ConfigGlobalVar();
            nd.name = sd["k"];
            nd.amounts = sd["v_string"];
            nd.remark = sd["remark"];
            Config.global_var[nd.name] = nd;

            ConfigGlobalVar[nd.name] = nd.amounts;
        }

        // J67: hồi 1 điểm thể lực mỗi 20 giây cho MỌI server. ConfigData.json nằm trong gói client
        // KHÔNG cập nhật nóng được, nên ghim lại giá trị ở đây ngay sau khi nạp global_var; server đọc
        // GV.INTERVAL_SP từ ConfigData (state.js:366) cũng là "20". Đồng hồ thể lực
        // (MainScene.js:1539-1545) đọc ConfigGlobalVar.INTERVAL_SP nên đúng nhờ dòng này.
        ConfigGlobalVar.INTERVAL_SP = "20";

        // J170: cấp ĐỘI mở ba ô đá 4/5/6 (PartnerGem.js). Cùng lý do như J67 — ConfigData.json không
        // cập nhật nóng được nên ghim ở đây; server đọc tunable `gems.slot456_open_lv` (mặc định 90).
        ConfigGlobalVar.GEM_SLOT456_OPEN_LV = "90";

        // 初值化队伍
        if(ConfigGlobalVar.HERO_LIMIT_MUYE)
        {
            Hero.heroLimit1 = [];
            var list = ConfigGlobalVar.HERO_LIMIT_MUYE.split(',');
            for(var i = 0; i < list.length; i++)
            {
                Hero.heroLimit1[i] = Number(list[i]);
            }

            Hero.heroLimit2 = [];
            list = ConfigGlobalVar.HERO_LIMIT_OTHER.split(',');
            for(var i = 0; i < list.length; i++)
            {
                Hero.heroLimit2[i] = Number(list[i]);
            }

            Hero.heroLimit3 = [];
            list = ConfigGlobalVar.HERO_LIMIT_XIAO.split(',');
            for(var i = 0; i < list.length; i++)
            {
                Hero.heroLimit3[i] = Number(list[i]);
            }

            Hero.heroLimit4 = [];
            list = ConfigGlobalVar.HERO_LIMIT_4.split(',');
            for(var i = 0; i < list.length; i++)
            {
                Hero.heroLimit4[i] = Number(list[i]);
            }

            Hero.heroLimit5 = [];
            list = ConfigGlobalVar.HERO_LIMIT_5.split(',');
            for(var i = 0; i < list.length; i++)
            {
                Hero.heroLimit5[i] = Number(list[i]);
            }

            Hero.heroLimit6 = [];
            list = ConfigGlobalVar.HERO_LIMIT_6.split(',');
            for(var i = 0; i < list.length; i++)
            {
                Hero.heroLimit6[i] = Number(list[i]);
            }

            Hero.heroLimit7 = [];
            list = ConfigGlobalVar.HERO_LIMIT_7.split(',');
            for(var i = 0; i < list.length; i++)
            {
                Hero.heroLimit7[i] = Number(list[i]);
            }
            // J371 (người dùng 22/11): Byakugo Sakura (10870) vào được CẢ Tháp mở rộng 3 (HERO_LIMIT_6, có sẵn)
            // LẪN Tháp mở rộng 4 (HERO_LIMIT_7 gốc chỉ có Sakura thường 10040). ConfigData.json không cập nhật
            // nóng được ⇒ ghim ở đây như J67/J170. Server không lọc hero_limit (chỉ NoEndEmbattleView.js:49-56).
            if (Hero.heroLimit7.indexOf(10870) < 0) Hero.heroLimit7.push(10870);
        }
        cc.log(">> global_var配置数据加载完毕...");
    },

    initGoods: function(data) {
        for (var i = 0; i < data["goods"].length; i++)
        {
            var sd = data["goods"][i];
            var nd = new ConfigGoods();
            nd.id = sd.id;
            nd.name = sd.name;
            nd.vip = sd.vip;
            nd.category = sd.category;
            nd.price = sd.price;
            nd.price_type = sd.price_type;
            nd.buy_count = sd.buy_count
            Config.goods[nd.id] = nd;
        }
        cc.log(">> goods配置数据加载完毕...");
    },

    initGoods2: function(data) {
        for (var i = 0; i < data["goods2"].length; i++)
        {
            var sd = data["goods2"][i];
            var nd = new ConfigGoods2();
            nd.id = sd.id;
            nd.name = sd.name;
            nd.type = sd.type;
            nd.value = sd.value;
            nd.buy_count = sd.buy_count;
            nd.price = sd.price;
            nd.price_type = sd.price_type;
            nd.need_vip_lv = sd.need_vip_lv;
            if (!Config.goods2[nd.id])
                Config.goods2[nd.id] = new Array();
            Config.goods2[nd.id][nd.buy_count] = nd;
        }
        cc.log(">> goods2配置数据加载完毕...");
    },

    initGoodsDrop: function(data) {
        for (var i = 0; i < data["goods_drop"].length; i++)
        {
            var sd = data["goods_drop"][i];
            var nd = new ConfigGoodsDrop();
            nd.id = sd.id;
            nd.amount = sd.amount;
            nd.goods_id = sd.goods_id;
            nd.target_id = sd.target_id;
            nd.type = sd.type;
            nd.first_buy_extra_stone = sd.first_buy_extra_stone;
            Config.goodsDrop[nd.goods_id] = nd;
            (Config.goodsDropAll[nd.goods_id] = Config.goodsDropAll[nd.goods_id] || []).push(nd); // J334: gói có nhiều dòng quà
        }
        cc.log(">> goods_drop配置数据加载完毕...");
    },

    // J147: GHI ĐÈ tên + quà của GÓI/THẺ do admin sửa (server gửi gói `GoodsOverride` ngay sau Login,
    // chỉ gói có ghi đè). Sửa THẲNG ba bảng mà màn hình shop đọc — Config.goods[id].name,
    // Config.goodsDrop[id] (ShopStoneItemRender.js:68 truyền chính `Config`; ShopStone.js:464) và
    // Config.daily_task[task_type] (quà ngày của thẻ) — nên không phải sửa màn hình nào khác và người
    // chơi không cần tải gói mới. Gọi từ Netty.executeCommand ngay khi nhận gói.
    // J310: gói/thẻ CHỈ có trong GHI ĐÈ (admin tạo mới, ConfigData không có) — nhân bản gói KC mẫu 3004
    // (category/price_type/vip/buy_count; ảnh `#pay_<id>.png` khung shop tự chọn theo id — pay.plist đã
    // có pay_3008.png) rồi gán id + tên + giá của ghi đè. Nhờ vậy màn nạp (ShopStone.js lọc Config.goods
    // theo price_type PRICE_RMB + id >= rechageStartId) hiện gói mới dù ConfigData cũ, các trường người
    // chơi thấy giống hệt gói KC khác. Máy không có gói mẫu ⇒ null ⇒ bỏ qua gói đó (không văng).
    cloneGoodsOf: function(id) {
        var tpl = Config.goods[3004] || Config.goods[3001];
        if (!tpl) return null;
        var g = new ConfigGoods();
        g.id = Number(id) || 0;
        g.name = tpl.name || "";
        g.vip = Number(tpl.vip) || 0;
        g.category = Number(tpl.category) || 0;
        g.price = Number(tpl.price) || 0;
        g.price_type = Number(tpl.price_type) || 0;
        g.buy_count = Number(tpl.buy_count) || 0;
        Config.goods[g.id] = g;
        return g;
    },

    applyGoodsOverride: function(data) {
        var list = (data && data.goods) || [];
        for (var i = 0; i < list.length; i++) {
            var ov = list[i];
            var good = Config.goods[ov.id];
            if (!good && ov.id) good = Config.cloneGoodsOf(ov.id);
            if (good && ov.name) good.name = ov.name;
            // J162: GIÁ admin đặt (cent USD) — màn nạp đọc goods.price/100 (ShopStoneItemRender.js:36,76)
            // nên hiện đúng giá; cửa sổ thanh toán lấy price_usd từ server (cùng price_cents). Thiếu
            // trường (hoặc null) ⇒ giữ giá ConfigData như trước.
            if (good && ov.price_cents !== undefined && ov.price_cents !== null) {
                good.price = Number(ov.price_cents) || 0;
            }
            var drops = ov.drops || [];
            if (drops.length) {
                // Config.goodsDrop là MỘT dòng / goods_id (initGoodsDrop gán theo goods_id) nên màn
                // hình chỉ vẽ được dòng đầu; quà trao thì server trao đủ danh sách (goods_override).
                var d0 = drops[0];
                Config.goodsDrop[ov.id] = {
                    id: (good && good.id) || ov.id, goods_id: ov.id,
                    amount: Number(d0.amount) || 0,
                    target_id: Number(d0.target_id) || 0,
                    type: Number(d0.type) || 0,
                    first_buy_extra_stone: Number(d0.first_buy_extra_stone) || 0
                };
            }
            var daily = ov.daily || [];
            if (ov.task_type !== null && ov.task_type !== undefined && daily.length) {
                var dt = Config.daily_task[ov.task_type];
                if (dt) {
                    for (var k = 1; k <= 4; k++) {
                        var r = daily[k - 1];
                        dt["award_type_" + k] = r ? Number(r.type) || 0 : 0;
                        dt["award_id_" + k] = r ? Number(r.item_id) || 0 : 0;
                        dt["award_amount_" + k] = r ? Number(r.amount) || 0 : 0;
                    }
                }
            }
        }
    },

    // J159: GHI ĐÈ QUÀ XẾP HẠNG do admin sửa (server gửi gói `RankRewardOverride` ngay sau Login và
    // đẩy lại khi admin lưu, chỉ chế độ có ghi đè). Không sửa bảng `box_drop` thật vì một hộp dùng
    // chung cho nhiều chế độ (80001 = Đấu trường hạng 1 VÀ Guild chiến hạng 1): mỗi mốc hạng được cấp
    // một `box_id` ẢO (990000+) chỉ chứa đúng quà admin đặt. Màn thưởng hạng đọc Config.pkReward
    // (modules/pk/PkExplain.js:23-26) nên chỉ cần thay dòng hạng ở đây là màn hình vẽ đúng quà.
    // Không có gói (server cũ) ⇒ không gọi hàm này ⇒ giữ nguyên ConfigData như trước.
    applyRankRewardOverride: function(data) {
        var modes = (data && data.modes) || {};
        var arena = modes["arena"];
        if (!arena || !arena.length) return;
        if (!Config.box_drop) Config.box_drop = {};
        if (!Config.box_drop_item) Config.box_drop_item = {};
        if (!Config.pkReward) Config.pkReward = {};
        // Giữ các dòng gốc KHÔNG bị ghi đè (admin chỉ sửa một số mốc hạng) — nếu không, màn thưởng
        // hạng sẽ mất quà của các hạng còn lại.
        var keep = [];
        for (var key in Config.pkReward) {
            var old = Config.pkReward[key];
            if (!old || !(Number(old.rank_end) >= 1)) continue;
            var covered = false;
            for (var c = 0; c < arena.length; c++) {
                if (Number(old.rank_start) <= Number(arena[c].rank_end) &&
                    Number(old.rank_end) >= Number(arena[c].rank_start)) { covered = true; break; }
            }
            if (!covered) keep.push(old);
        }
        var rows = keep;
        for (var i = 0; i < arena.length; i++) {
            var r = arena[i];
            var boxId = 0;
            var items = r.items || [];
            if (items.length) {
                boxId = 990000 + i;
                Config.box_drop[boxId] = {};
                for (var k = 0; k < items.length; k++) {
                    var it = items[k];
                    var nd = new ConfigBoxDrop();
                    nd.id = boxId * 100 + k + 1;
                    nd.box_id = boxId;
                    nd.type = Number(it.type) || 0;
                    nd.item_id = Number(it.item_id) || 0;
                    nd.amount = Number(it.amount) || 0;
                    nd.weight = 0;
                    Config.box_drop[boxId][nd.id] = nd;
                    Config.box_drop_item[nd.id] = nd;
                }
            }
            var row = new ConfigPkReward();
            row.rank_start = Number(r.rank_start);
            row.rank_end = Number(r.rank_end);
            row.box_id = boxId;
            rows.push(row);
        }
        rows.sort(function(a, b) { return Number(a.rank_start) - Number(b.rank_start); });
        for (var k2 in Config.pkReward) delete Config.pkReward[k2];
        for (var j = 0; j < rows.length; j++) Config.pkReward[j] = rows[j];
    },

    initPkReward: function(data) {
        for (var i = 0; i < data["arena_rank_box"].length; i++)
        {
            var sd = data["arena_rank_box"][i];
            var nd = new ConfigPkReward();
            nd.rank_start = sd.rank_start;
            nd.rank_end = sd.rank_end;
            nd.box_id = sd.box_id;
            Config.pkReward[i] = nd;
        }
        cc.log(">> PVP奖励 配置数据加载完毕...");
    },

    initSignIn: function(data) {
        for (var i = 0; i < data["sign_in"].length; i++)
        {
            var sd = data["sign_in"][i];
            var nd = new ConfigSignIn();
            nd.month = sd.month;
            nd.day = sd.day;
            nd.item_type = sd.item_type;
            nd.item_id = sd.item_id;
            nd.amount = sd.amount;
            nd.twice_drop_vip_lv = sd.twice_drop_vip_lv;
            if (!Config.signIn[nd.month])
                Config.signIn[nd.month] = new Array();
            Config.signIn[nd.month][nd.day] = nd;
        }
        cc.log(">> 签到 配置数据加载完毕...");
    },

    initBeast: function(data) {
        for (var i = 0; i < data["beast"].length; i++)
        {
            var sd = data["beast"][i];
            var nd = new ConfigBeast();
            nd.id = sd.id;
            nd.level = sd.level;
            nd.img_id = sd.img_id;
            nd.name = sd.name;
            nd.intro = sd.intro;
            nd.upg_exp = sd.upg_exp;
            nd.hp = sd.hp;
            nd.atk = sd.atk;
            nd.def = sd.def;
            nd.mp = sd.mp;
            nd.mp_def = sd.mp_def;
            nd.cri = sd.cri;
            nd.mp_cri = sd.mp_cri;
            if (!Config.beast[nd.id])
                Config.beast[nd.id] = new Array();
            Config.beast[nd.id][nd.level] = nd;
        }
        cc.log(">> 尾兽 配置数据加载完毕...");
    },

    initActivity: function(data) {
        for (var i = 0; i < data["server_activity"].length; i++)
        {
            var sd = data["server_activity"][i];
            if (sd.name.length < 2)
                continue;
            var nd = new ConfigActivity();
            nd.id = sd.id;
            nd.activity_id = sd.activity_id;
            var index = sd.name.indexOf(";");
            if (index <= 0)
                index = sd.name.length;
            nd.title = sd.name.substr(0, index);
            nd.name = sd.name.replace(/;/ig, "\n");
            nd.desc = sd.desc;
            nd.award_desc = sd.award_desc;
            nd.from_day = sd.from_day;
            nd.from_hour = sd.from_hour;
            nd.to_day = sd.to_day;
            nd.to_hour = sd.to_hour;
            nd.box_id = sd.box_id;

            nd.intro = nd.desc.replace(/;/ig, "\n");
            Config.activity[nd.activity_id] = nd;
        }
    },

    initTask: function(data) {
        for (var i = 0; i < data["task"].length; i++)
        {
            var sd = data["task"][i];
            var nd = new ConfigTask();
            nd.id = sd.id;
            nd.next_id = sd.next_id;
            nd.lv = sd.lv;
            nd.name = sd.name;
            nd.task_desc = sd.task_desc;
            nd.cost_sp = sd.cost_sp;
            nd.team_exp = sd.team_exp;
            nd.gold = sd.gold;
            nd.chapter_id = sd.chapter_id;
            nd.box_id = sd.box_id;
            nd.limit_heros = sd.limit_heros;
            nd.weight = sd.weight;
            Config.task[nd.id] = nd;
        }
        cc.log(">> 忍者任务配置数据加载完毕...");
    },

    initSchool: function(data) {
        for (var i = 0; i < data["school"].length; i++)
        {
            var sd = data["school"][i];
            var nd = new ConfigSchool();
            nd.id = sd.id;
            nd.name = sd.name;
            nd.icon = sd.icon;
            nd.training_cost = sd.training_cost;
            nd.cost_type = sd.cost_type;
            nd.chapter_id = sd.chapter_id;
            nd.quick_complete_stone = sd.quick_complete_stone;
            nd.adv_id = sd.adv_id;
            nd.adv_weight = sd.adv_weight;
            nd.need_fight = sd.need_fight;
            nd.disappear_time = sd.disappear_time;
            Config.school[nd.id] = nd;
        }
        cc.log(">> 忍者学院配置数据加载完毕...");
    },

    initEquipLevel: function(data) {
        for (var i = 0; i < data["equip_level"].length; i++)
        {
            var sd = data["equip_level"][i];
            var nd = new ConfigEquipLevel();
            nd.lv = sd.lv;
            nd.quality = sd.quality;
            nd.exp = sd.exp;
            nd.fight_value = sd.fight_value;
            if (!Config.equip_level[nd.lv])
            {
                Config.equip_level[nd.lv] = new Object();
            }
            Config.equip_level[nd.lv][nd.quality] = nd;
        }
        cc.log(">> 秘籍升级配置数据加载完毕...");
    },

    initPlayerHead: function(data)
    {
        for (var i = 0; i < data["player_head"].length; i++)
        {
            var sd = data["player_head"][i];
            var nd = new ConfigPlayerHead();
            nd.icon_id = sd.icon_id;
            nd.item_id = sd.itme_id;
            nd.hero_id = sd.hero_id;
            nd.type1 = sd.type1;
            nd.type2 = sd.type2;
            nd.type3 = sd.type3;
            nd.scale = sd.scale;
            Config.player_head[sd.icon_id] = nd;
        }
        cc.log(">> 头像配置数据加载完毕...");
    },

    initHeroQualityUp:function(data)
    {
        for (var i = 0; i < data["hero_quality_up"].length; i++)
        {
            var sd = data["hero_quality_up"][i];
            var nd = new ConfigHeroQualityUp();
            nd.quality = sd.quality;
            nd.is_open = sd.is_open;
            nd.need_soul = sd.need_soul;
            nd.need_fruit = sd.need_fruit;
            nd.fruit_level = sd.fruit_level;
            nd.need_item = sd.need_item;
            nd.new_skill = sd.new_skill;
            nd.del_skill = sd.del_skill;
            nd.type = sd.type;
            Config.hero_quality_up[sd.quality] = nd;
        }
    },

    initBaMen:function(data)
    {
        for (var i = 0; i < data["ba_men"].length; i++)
        {
            var sd = data["ba_men"][i];
            var nd = new ConfigBaMen();
            nd.level = sd.level;
            nd.soul = sd.soul;
            nd.item_id = sd.item_id;
            nd.item_count = sd.item_count;
            nd.gold = sd.gold;
            nd.stone = sd.stone;
            nd.hp = sd.hp;
            nd.atk = sd.atk;
            nd.chak = sd.chak;
            nd.def = sd.def;
            nd.chadef = sd.chadef;
            nd.speed = sd.speed;
            nd.skill = sd.skill;
            Config.bamen[sd.level] = nd;
        }
    },

    initNinjaTool:function(data)
    {
        for (var i = 0; i < data["ninja_tool"].length; i++)
        {
            var sd = data["ninja_tool"][i];
            var nd = new ConfigNinjaTool();
            nd.id = sd.id;
            nd.level = sd.level;
            nd.name = sd.name;
            nd.img_id = sd.img_id;
            nd.intro = sd.intro;
            nd.intro2 = sd.intro2;
            nd.type = sd.type;
            nd.skill = sd.skill;
            nd.quality = sd.quality;
            nd.forge_id = sd.forge_id;
            nd.forge_amount = sd.forge_amount;
            nd.forge_item = sd.forge_item;
            nd.forge_coin = sd.forge_coin;
            nd.forge_stone = sd.forge_stone;
            nd.forge_box = sd.forge_box;
            nd.fight_value = sd.fight_value;
            nd.target_item = sd.target_item;
            Config.ninja_tool[sd.id] = nd;
        }
    }
};
