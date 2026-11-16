# T268 — Skin ninja (sưu tầm + chỉ số): nghiên cứu & thiết kế

Trạng thái: THIẾT KẾ, chưa code. Mọi con số = tunable, chốt sau khi đo trên dữ liệu thật (ninja_test.realcopy).
Tham khảo thể loại (kiến thức chung, chưa tra web): skin/costume của Naruto Mobile, Idle Heroes, AFK Arena, Mobile Legends.
Điểm chung của các game đó: skin = (a) cộng chỉ số nhỏ để người chơi muốn sưu tầm, (b) thưởng "bộ sưu tập" theo mốc,
(c) nguồn nhiều tầng (miễn phí → làm bằng vật liệu → thành tích → danh vọng), (d) skin mạnh nhất không bán thẳng.

## 1. Khớp với code hiện có (đã đọc)
- Vĩ thú (`beastBonus`, state.js:52) là tiền lệ đúng: dữ liệu ở `owner.misc.beasts[heroId]`, chỉ số cộng vào BẢN SAO ở
  `withFriendship` (state.js:168). `withFriendship` đã được gọi ở MỌI đầu ra: đẩy `Hero` (index.js:633, zz_modes.js:713),
  `hero_snapshot.js:237` (đối thủ Đấu trường/Lôi Đài/Liên server) ⇒ skin cắm vào đây là tự đúng cho cả 2 phía + chiến lực.
- Lưu ở `misc` (JSON) ⇒ KHÔNG đổi cấu trúc DB, không cần bảo trì. Bản ghi cũ không có `misc.skins` ⇒ mọi ninja = skin mặc định.
- Nút Skin đặt cạnh Trang bị trong `modules/ninjas/` (EquipView/PartnerMain), mở popup mới `SkinView`.
- Tốc độ (`cfg.speed`) nằm ở cấu hình ninja, không ở bản ghi ⇒ cộng Tốc = sửa engine + đổi thứ tự lượt ⇒ KHÔNG làm ở pha 1.

## 2. Mô hình
Mỗi ninja có tối đa 5 ô (khớp UI): ô 1 = Skin mặc định (luôn có, mọi ninja, 0 chỉ số), ô 2–5 = skin mở khoá.
Dữ liệu skin ở `server/data/hero_skins.json` (hero_id, skin_id, name, rarity, theme, nguồn, ảnh thẻ/ảnh preview) — thêm skin = thêm dòng.

### Chỉ số (4 lớp, đều là % cộng vào hp/atk/def/mp/mp_def; cri/mp_cri là số cộng nhỏ)
1. Skin ĐANG DÙNG: theo độ hiếm và CHỦ ĐỀ — Công (atk/mp), Thủ (def/mp_def + hp), Cân bằng, Chí mạng (cri/mp_cri + atk).
   Ví dụ khởi điểm: Hiếm +2%, Sử thi +3.5%, Huyền thoại +5% (chỉ số chủ đề gấp đôi chỉ số phụ).
2. Sưu tầm theo ninja: mỗi skin ĐÃ CÓ (kể cả không dùng) +0,5% hp/atk — khuyến khích sưu tầm, không ép dùng 1 skin.
3. Trọn bộ ninja (đủ 4 skin): +2% thêm cho ninja đó + khung nhãn "Trọn bộ" ở thẻ.
4. Mốc tài khoản (tổng skin sở hữu 5/15/30/60): +1/+2/+3/+4% mọi ninja.
Trần tổng cộng 12% mỗi chỉ số (tunable `skin.cap_pct`), cri cộng tối đa +3 điểm. Lý do: tránh lấn át Duyên/Vĩ thú/ngọc đã cân.
Mỗi ninja CHỈ dùng 1 skin; chỉ số lớp 1 chỉ tính cho skin đang dùng.

### Nguồn skin (thang 4 bậc, mỗi ninja có thể đủ cả 4)
| Ô | Bậc | Nguồn | Vì sao |
|---|---|---|---|
| 2 | Tiến trình | Đạt phẩm Lục Đạo (11) hoặc Thức tỉnh (12) của chính ninja đó | miễn phí, gắn hành trình nuôi ninja; ai cũng có |
| 3 | Chế tác | Mảnh Skin (rơi từ Tranh Bá/Mật Quyển/đổi Quay) gom đủ N | sink tài nguyên, dùng được cho mọi người chơi |
| 4 | Chiến công | Thưởng mốc: Tháp, Boss Guild, Đấu Trường Giới Hạn, Battle Pass | gắn các chế độ đã có, kéo người chơi vào chế độ |
| 5 | Danh vọng | Top BXH tuần (Nạp/Lực chiến/Đấu trường) và sự kiện giới hạn | hiếm, khoe được; khớp khung/avatar động top tuần đã có |
Pha 1 chỉ cần khung cho 4 bậc; gắn nguồn cụ thể từng skin ở bước data. KHÔNG bán skin trực tiếp bằng KC (tránh pay-to-win).

## 3. UI (28 asset ở ~/Downloads/skin_ui_assets, ghép theo manifest.json source_bbox_xyxy)
Popup 1536×1024 co theo màn: tiêu đề, khung xem trước (ninja idle dựng từ skeleton CÓ SẴN của chính ninja đó), bảng mô tả
(tên skin, mô tả, "Hiệu ứng Skin:" chỉ số), hàng 5 thẻ (thẻ mặc định có nhãn Đang dùng; ô trống = ổ khoá), nút Dùng Skin / Đóng.
"Mở ninja khác ⇒ đổ dữ liệu ninja đó vào đúng ô": popup nhận `hero_id`, đọc `hero_skins` + `misc.skins` ⇒ dựng thẻ; không hardcode Itachi.
Mọi ninja luôn có thẻ "Skin mặc định" (ảnh = thân ninja đó, không cần asset mới).
Pha 1: skin chỉ đổi ảnh thẻ/preview + chỉ số; ngoại hình trong trận KHÔNG đổi (cần skeleton/texture riêng cho từng skin ⇒ pha 2).

## 4. Lệnh server (mới)
`SkinInfo{hero_id}` → danh sách + trạng thái; `SkinWear{hero_id,skin_id}`; push lại `Hero` sau khi đổi (refreshStats có sẵn).
Điều kiện mở khoá kiểm ở server (khớp luật bậc 1). Mọi thay đổi đi qua `finish` hiện có ⇒ tự lưu.

## 5. Việc phải làm / rủi ro
1. `skinBonus(owner,heroId)` trong state.js + gọi trong `withFriendship` + chữ ký trong `friendshipSignature` (đổi skin ⇒ đẩy lại Hero).
2. `hero_snapshot`: kiểm skin vào chiến lực = đúng `Hero.getPower` (cộng vào hp/atk… nên tự khớp — cần test).
3. Test ninja bản ghi CŨ (không có misc.skins) — bài học T182.
4. Chữ luật phải theo cấu hình (RuleVars/RuleText) — bài học t181.
5. Asset: ghép UI từ 28 tệp, atlas riêng, vào gói hotfix; kiểm trên máy thật (bài học T207/T96: ES5, JSB).
6. Cân bằng: đo trên realcopy trước khi bật (cờ `skin.enabled` mặc định 0 như `gems.new_enabled`).
7. Phát hành: server trước (lệnh mới) rồi hotfix client.
