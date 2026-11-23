# Nghiên cứu "Shinobi Legends" Xmas (APK gốc) — J366
Nguồn: `/home/minhnq03/Music/ShinobiLegends.apk` -> `/home/minhnq03/Downloads/waydroid_games/apk_shinobilegends/` (assets/ giải mã; ảnh xem: `ref/`).
Giải mã: file `.js`/ảnh trong APK có header `DDS\x01` (XOR/xxHash, KHÔNG phải xxtea) -> `work/decoder/dds.py` (khoá ERROR_TMP_*) giải được 100% (638+23 file, 0 lỗi). Không có .jsc game; chỉ jsb_*.jsc của engine.
## 0. PHÁT HIỆN CHÍNH
- APK này **chính là codebase NR của mình** (comment `// NR:`, `BE/internal/game/xmasbox.go`, `skins.go`, web Admin > Sự kiện). Client Xmas (Hộp quà + Toneri + sảnh Noel + vòng quay 9004) đã có sẵn trong APK nhưng **không có trong master** (`work/client/src/modules/xmasBox/` không tồn tại, git không có lịch sử) => đây là nhánh/bản build khác, dùng được làm mẫu code gần như nguyên xi.
- Server rule (tỉ lệ rơi, trade_cost, bảng quà), bảng Config item/skin, chuỗi `LANSTR.nr_*` KHÔNG nằm trong APK (server/hot-update).
## 1. Skin / trang phục
- Client: `res_common/src/modules/ninjas/SkinView.js` (`NrSkin.LIST`, trùng BE `skins.go`). Duy nhất 1 skin:
  `{id:107101, hero:10710, model:19710, item:99710, fx:{30712:39712,30713:39713,30714:39714}, def:150, mp_def:150, icons:{20711..20715:920711.., 40711/40712:940711/2}}`.
- Chỉ số: Thủ +150, C.Thủ +150 khi đang mặc (thẻ: `"Thủ +150 · C.Thủ +150"`, SkinView.js:236). Nút "Mặc" (:252), "Chưa có" khoá (:260).
- Cách có: (a) item 99710 qua thư/gift code/Admin; (b) gom 5 mảnh Hộp quà -> `XmasBoxSkin` (nhận kèm avatar). Không có giá KC.
- Model trận: `Hero.getHeroModelId` (Hero.js:1010) = `sk.model` (thường 19710) hoặc `model+1` (thức tỉnh 19711). File: `character/skeleton_19710.json` + `texture_19710.{json,png}` (2005x2001), `_19711` thức tỉnh. Gốc: 10710/10711, 11071.
- Hiệu ứng chiêu ĐỔI theo skin: `NrSkin.beginBattle` (NumUnit.js:1776) gom map fx; `effectInfo/buffInfo` sao chép dòng skill_effect, thay `fly_effect_id/hurt_id_1/2/caster_effect_id`. File riêng: `character/{skeleton,texture}_effect_39712/39713/39714` (recolor băng, 3 chiêu 30712-30714). Cả 2 phe thấy.
- Icon: `nr_hero/head_19710.png`, `head_19711.png` (avatar thức tỉnh chỉ hiện khi tướng >= Lục Đạo+1, `NR_SKIN_AWAKE_HEADS`); icon kỹ năng băng `nr_hero/skill_920711..`, `940711/2`; item `nr_tool/item_99710.png`; thẻ `nr_tool/skin_card.png`, `skin_panel/skin_page/btn_skin.png`; sự kiện `NrSkin.EVT_CHANGED` vẽ lại icon.
- Server: `SkinInfo` -> `{own:[], wear:{heroId:skin}}`; push `Skins`; bản ghi tướng có `skin`.
## 2. Hộp quà Giáng Sinh (`modules/xmasBox/XmasBoxView.js`, 1034 dòng)
- Lệnh: `XmasBoxInfo/Task/Open/Skin/Trade`. info: `turns, active, to, dollar_per(=10), trade_cost, pieces, tasks[{id,parts}]`. Nút ở màn chính sau Top Nạp, hiện khi Admin bật.
- Rule (NR RULE, XmasBoxView.js:9-13): mỗi lượt = 1 quà ngẫu nhiên trong {Thẻ Càn Quét, sách EXP, KC, Vàng, Kẹo, Bí đỏ, Key Vàng/Bạc, Vớ Giáng Sinh, 1 mảnh skin}; 5 mảnh khác nhau, mảnh có rồi không ra lại; có skin rồi không ra mảnh; **bảo hiểm: 59 lần liền không mảnh thì lần 60 chắc ra**; lượt chưa dùng giữ tới hết sự kiện.
- Nhiệm vụ ngày (reset 0h), mỗi NV +1 lượt: Đăng nhập; Đấu trường 5 + Lôi Đài 5; Đánh hết Tranh bá (tính cả càn quét); Thí luyện 1 + Săn bắt 1 + Chinh phục 1 => tối đa 4 lượt/ngày miễn phí.
- Nạp: **mỗi 10$ "nhận được" = 1 lượt** (thư, gift code, cộng trực tiếp, tạo TK), không trần, số lẻ cộng dồn, hiện "(đang dồn x$/10$)".
- Đổi Vớ: N Vớ (`trade_cost`, server) = 1 mảnh còn thiếu (nút "Đổi 1 mảnh"). Mở x1/x10 có hiệu ứng mở hộp; bảng "Phần thưởng có thể nhận". Không có mốc/BXH/shop riêng. Thời gian: Admin (`to`), hỗ trợ "không giới hạn".
- Ảnh: `res/nr_xmasbox/` toneri.png (240x240, 5 mảnh giấy xé piece_1..5 chồng lên nhau, toạ độ `NrXmasBox.PIECES`), box_closed/open, bg.jpg, frame_snow, new_skin_txt, icon(_text).
- Tỉ lệ rơi: KHÔNG có trong client (BE xmasbox.go).
## 3. Vòng quay Giáng Sinh (id 9004, `LotteryView.js`, cờ `basic.noel_enable`)
- Dùng lại LotteryView: ảnh `event_noel/noel_wheel.png`, khung quà vuông `reward_frame_sq.png`, nút `noel_icon.png` ở MainScene.js:3048 (nhấp nháy scale 1.0-1.06). Tốn Vàng/KC như vòng quay thường (`gold_cost/stone_cost`, x10 có `disCount`); giá/limit do server. Luật `LANSTR.nr_noel_rules` tách bằng ";" + dòng thời gian UTC+7 (dưới "vĩnh viễn" nếu >2099).
## 4. UI/UX lễ hội
- Tuyết: **chỉ ở sảnh** (không phải mọi màn): `NrNoelLobby.decorate` (MainScene.js:55-175) dùng `cc.ParticleSystem` code (không plist): 2 lớp hạt `lobby_noel/snow_particle.png` (xa 150 hạt size5 speed26 alpha160; gần 90 hạt size11 speed52 alpha235) + bông 6 cánh `snowflake.png` xoay hiếm (0.55/s); vuốt sảnh -> gió nghiêng theo tốc độ cuộn (clamp ±240); chạm/kéo -> toé bông + sao `sparkle.png` (additive, tối đa 10 burst). Listener chạm ưu tiên -5, không nuốt.
- Sảnh Noel: cờ `PlayerInfo.nr_noel_lobby` (server gửi khi vòng quay 9004 đang mở; LoginLogic.js:327), KHÔNG theo ngày client. 14 khung nền thay nguyên tấm (`NrNoelLobby.FRAMES`, ảnh `res/lobby_noel/*_noel.png`: sky, mountain, land1/2, grass1/2, school, fight, mail, mission, shadow, shop, shenmi, boren), giữ cỡ nên toạ độ không đổi (`applyFrames` + trả khung gốc khi tắt). 9 toà động đổi bằng hậu tố `_lobby_noel`: main, tower, tree(forest), mine, union, god, treasure, losttower, door/cs_shadow + `tails` (`character/skeleton_mainscene_*_lobby_noel.json`).
- Khung chat "Tuyết Hoa 2" (frame 790xxxxx): chữ xanh băng + bông tuyết rơi (TopRechargeView.js:76); thông báo "Tuyết Vương <tên> đã về làng!" (MainScene.js:1863).
- Không thấy popup/banner đăng nhập Noel riêng, không có BGM Noel (BGM chỉ bộ chuẩn; có `soundeffect/31071.mp3` của hero gốc).
## 5. Tiêu KC/Vàng
- Hộp quà: không tốn KC trực tiếp; kiếm lượt bằng nạp (10$/lượt) -> áp lực nạp gián tiếp. Quà trong hộp có KC/Vàng (nguồn, không phải chi).
- Vòng quay 9004: tốn KC/Vàng theo cost server (x10 có giảm). Skin không bán KC.
## 6. Hot-update/server phải cung cấp (APK thiếu)
`LANSTR.nr_*` (nr_skin_107101, nr_skin_title/wear/locked/default, nr_fr_def, nr_fr_mp_def, nr_noel_wheel/rules/time), Config.item 99710/Vớ/Kẹo/Bí đỏ + icon item, Config skill_effect/buff cho 39712-39714, BE xmasbox.go/skins.go/events 9004, `nr_noel_lobby`. Ảnh/skeleton/code Xmas đã có đủ trong base APK.

# Nên học cho bản mình
1. (P0) Tái dùng nguyên code: `SkinView.js` + `NrSkin.fx` (đổi hiệu ứng chiêu theo skin bằng map id, không sửa Config) — khớp "Haku áo tuyết + hiệu ứng băng" của mình; chỉ thêm 1 entry LIST. Chép `XmasBoxView.js` nếu muốn thêm hộp quà.
2. (P0) Sảnh Noel bằng cờ server (`nr_noel_lobby`) + `FRAMES` map + hậu tố `_lobby_noel`: bật/tắt không cần build; ta nên gắn cờ vào lịch 14 ngày.
3. (P1) Tuyết bằng ParticleSystem code 2 lớp + gió theo cuộn + toé khi chạm: rẻ, đẹp; mở rộng cho cả HUD/các màn chính (họ chỉ làm sảnh).
4. (P1) Bảo hiểm 60 lượt cho mảnh/mốc skin + "mảnh đã có không ra lại": chống ấm ức; ta đã có mốc Chocolate 10/30/60/100/150 chắc chắn nên đã tốt hơn.
5. (P2) Nhiệm vụ "nhận lượt" đơn giản (6 NV -> 4 lượt), reset 0h, tính cả càn quét: giữ NV ngắn.
6. (P2) Chữ chat/khung có hiệu ứng tuyết rơi cho khung 904 động (đã có mẫu `snowText`).
**Ta đã tốt hơn:** lịch 14 ngày + tiền tệ Tất + shop; mốc xác định thay vì random + chỉ bảo hiểm; gói nạp/mốc nạp/BXH quay tuần (họ không có BXH, mốc, shop); Chocolate mua KC/vàng có bậc; Duyên frame set. Họ chỉ có 1 skin, không có chi KC lớn; ép nạp bằng "10$ = 1 lượt" (cân nhắc nếu muốn doanh thu, nhưng rủi ro pay-to-win).
Ảnh tham chiếu: `apk_shinobilegends/ref/` (skin_card.png, toneri_skin_texture_19710.png, xmasbox_toneri_pieces_art.png, snowflake.png, lobby_noel_main_texture.png, xmasbox_bg.jpg).
