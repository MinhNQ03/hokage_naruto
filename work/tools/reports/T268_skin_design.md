# T268 — Skin ninja v2 (sưu tầm + chỉ số): nghiên cứu & thiết kế

Trạng thái: THIẾT KẾ đã chốt hướng (người dùng giao Claude tự quyết 16/11). Số = tunable `skin.*`, cờ `skin.enabled` mặc định 0,
bật sau khi đo trên dữ liệu thật (ninja_test.realcopy).

## 0. Học từ game khác (tra web 16/11)
| Game | Cách làm | Bài học cho mình |
|---|---|---|
| AFK Arena | Skin từng cộng +2% chỉ số (vd Brutus +2% HP), sau đó BỎ chỉ số vì cộng đồng phản đối | Skin có chỉ số mà phải nạp mới có ⇒ bị ghét. Chỉ số nhỏ, kiếm được bằng chơi |
| Hero Wars | MỌI hero có skin mặc định cộng chỉ số chính; skin khác cộng chỉ số phụ; MỌI skin đã có đều cộng dồn, KHÔNG phụ thuộc skin đang mặc; nâng cấp bằng Đá Skin (1 loại tiền chung), mở skin = 5000 đá | Chỉ số theo SỞ HỮU ⇒ mặc skin nào là chuyện ngoại hình. Skin mặc định có cấp ⇒ ninja nào cũng có thứ để nuôi ngay |
| AION 2 | Mỗi skin cho điểm sưu tầm theo độ hiếm (1–5 điểm), mỗi điểm +0,1% chỉ số; bản trùng không tính; có trần | Thưởng sưu tầm tính theo ĐIỂM, có trần. Mình đổi: bản trùng ⇒ quy ra Đá Skin (không phí) |
| Mobile Legends | "Collection": sưu tầm skin lên hạng, có thưởng khoe; doanh thu +25%/tuần (Liquid & Grit, kèm sự kiện) | Hạng sưu tầm + BXH sưu tầm tạo động lực dài hạn |

## 1. Khớp code hiện có (đã đọc)
- Tiền lệ Vĩ thú: `beastBonus` (state.js:52) lưu `owner.misc.beasts[heroId]`, cộng vào BẢN SAO ở `withFriendship` (state.js:168).
  `withFriendship` có ở mọi đầu ra: đẩy Hero (index.js:633, zz_modes.js:713), `hero_snapshot.js:237` (đối thủ PvP) ⇒ skin cắm vào đây.
- Lưu `misc.skins` (JSON) ⇒ không đổi cấu trúc DB, không bảo trì. Bản ghi cũ không có ⇒ skin mặc định cấp 0.
- `hero_type` = ngũ hành (ConfigHero.js:15: 1 Thổ, 2 Phong, 3 Hỏa, 4 Thủy, 5 Thể). Chỉ số chính = atk hay mp lớn hơn ở hero_quality.
- Tốc (`cfg.speed`) ở cấu hình ninja ⇒ không cộng ở pha này.

## 2. Luật
### 2.1 Chỉ số đến từ SỞ HỮU, mặc skin chỉ là ngoại hình
- Skin Mặc định (MỌI ninja, ô 1): cấp 0–10, nâng bằng Đá Skin. Mỗi cấp: +0,3% chỉ số tấn công chính (atk hoặc mp) và +0,3% HP
  (cấp 10 = +3%/+3%). Chi phí đá tăng dần (tunable `skin.default_cost[1..10]`).
- Skin mở khoá (ô 2–5) — người dùng 16/11: chỉ số KHÁC NHAU theo từng skin + độ hiếm, LUÔN mạnh hơn Skin Mặc định cấp tối đa.
  Mỗi dòng `hero_skins.json` ghi `bonus` riêng {hp, atk, def, mp, mp_def (%), cri, mp_cri (điểm)}; "atk" = công CHÍNH của ninja
  (vật lý hoặc chakra, cái cao hơn). Tổng % của skin phải nằm trong NGÂN SÁCH theo độ hiếm (test kiểm):
  | Độ hiếm | Ngân sách tổng % (1 sao) | Ví dụ chia | Nguồn |
  |---|---|---|---|
  | Mặc định cấp 10 (để so) | 6 | 3 công + 3 HP | Đá Skin |
  | Hiếm | 8–9 | Thủ: 3 thủ VL + 3 thủ chakra + 2 HP | mở bằng Đá Skin |
  | Sử thi | 11–12 | Công: 6 công + 3 HP + 1 điểm chí mạng | thưởng chế độ (Boss Guild, Đấu Trường Giới Hạn, mốc Tháp) |
  | Huyền thoại | 14–15 | Sát thủ: 7 công + 4 HP + 2 điểm chí mạng | top BXH tuần |
  | Giới hạn (Sự kiện) | 15–16 + khung thẻ/hào quang riêng + danh hiệu | theo chủ đề sự kiện (Tết, Halloween, kỷ niệm) | chỉ trong sự kiện, hết sự kiện không mở lại; KHÔNG chế tạo bằng đá |
  Chủ đề gợi ý: Công · Thủ · Sinh lực · Chí mạng · Cân bằng (chia đều) — mỗi skin một kiểu nên có lý do sưu tầm nhiều skin.
- SAO skin (học Hero Wars "Skin+"): nhận trùng ⇒ +1 sao (tối đa 3 sao); mỗi sao +20% bonus của skin đó (3 sao = ×1,4). Trùng khi đã 3 sao ⇒
  đổi ra Đá Skin (Hiếm 50, Sử thi 150, Huyền thoại 400, Giới hạn 600 — tunable).
- Mọi skin đã có của ninja đều cộng dồn (không phụ thuộc skin đang mặc).
### 2.2 Điểm Sưu Tầm (cả tài khoản)
- Điểm: mỗi cấp skin mặc định 1, Hiếm 10, Sử thi 25, Huyền thoại 60.
- Hạng: Đồng 50 / Bạc 200 / Vàng 600 / Bạch Kim 1500 / Kim Cương 3500 ⇒ +0,5/1/1,5/2/3% HP, atk, mp cho MỌI ninja.
- BXH Sưu Tầm (bảng xếp hạng có sẵn), top tuần nhận Đá Skin (giai đoạn 2: khung riêng).
### 2.3 Trần
Tổng % do skin (mọi lớp) ≤ `skin.cap_pct` = 25% mỗi chỉ số; cri ≤ +5 điểm (chỉnh sau mô phỏng realcopy). Áp ở MỘT hàm `skinBonus`.
### 2.4 Nguồn
| Thứ | Nguồn | Ghi chú |
|---|---|---|
| Đá Skin | Shop Tranh Bá (ô đầu), thưởng Boss Guild, mốc Tháp, Battle Pass, BXH Sưu Tầm, quy đổi bản trùng | Pha 1: shop Tranh Bá + admin phát; các nguồn khác gắn sau đo |
| Skin Hiếm | Mở bằng Đá Skin | ai chơi đều đủ |
| Skin Sử thi | Phần thưởng chế độ (Boss Guild, Đấu Trường Giới Hạn, mốc Tháp) | độc quyền chế độ |
| Skin Huyền thoại | Top BXH tuần, sự kiện giới hạn | danh vọng |
KHÔNG bán skin có chỉ số trực tiếp bằng KC (bài học AFK Arena).

## 3. Nội dung pha 1
- Mọi ninja: Skin Mặc định có cấp (không cần ảnh mới: thẻ + preview dùng ảnh/skeleton có sẵn của ninja).
- Skin mở khoá: bảng `server/data/hero_skins.json` (thêm skin = thêm dòng). Pha 1 chỉ có dòng mẫu, `enabled:false`
  cho tới khi có ảnh riêng. Ô chưa có skin hiện ổ khoá + "Sắp ra mắt".
- Ngoại hình trong trận không đổi (cần skeleton/texture riêng mỗi skin ⇒ pha 2).

## 4. API (hợp đồng giữa server J268 và client J269)
- `SkinInfo {hero_id}` → `{hero_id, wear, default_lv, default_max, next_cost, stone, owned:[skin_id], slots:[{skin_id, name, rarity, theme,
  bonus:{k:v}, owned, source_text, card, preview}], bonus:{hp,atk,def,mp,mp_def,cri,mp_cri} (tổng skin của ninja này, %/điểm),
  collect:{score, rank, next_rank_score, rank_bonus}}`
- `SkinUpgrade {hero_id}` → nâng skin mặc định 1 cấp (trừ Đá Skin) ⇒ trả SkinInfo + push `Hero` + `Item`.
- `SkinUnlock {hero_id, skin_id}` → mở skin Hiếm bằng đá ⇒ như trên.
- `SkinWear {hero_id, skin_id}` (0 = mặc định) → chỉ đổi ngoại hình; trả SkinInfo.
- Lỗi đi `pkg.error` như mọi lệnh. Mọi chữ luật lấy từ RuleVars (t181).

## 5. Rủi ro / test bắt buộc
Bản ghi cũ không có misc.skins (T182) · PvP: đối thủ có skin ⇒ snapshot + chiến lực khớp `Hero.getPower` · đổi skin ⇒ đẩy lại Hero
(chữ ký) · trần 10% · cờ tắt ⇒ 0 chỉ số và nút ẩn · id item/shop mới không trùng mọi gói (t241) · client ES5 + JSB (T96/T207).
