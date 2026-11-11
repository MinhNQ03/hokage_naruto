# Ninja Rebirth Classic Premium — phân tích meta & đề xuất cân bằng (bản nháp 11/11/2026)

Trạng thái: **đề xuất để chốt**, chưa code. Số liệu hiện trạng lấy từ `ConfigData.json` + `docs/game_spec/*.md`;
mọi con số ĐỀ XUẤT đánh dấu ⚙ (chỉnh được), câu cần người dùng chốt đánh dấu ❓.

## 1. Hiện trạng (có nguồn)

| Hạng mục | Số liệu | Nguồn |
|---|---|---|
| Ninja | 193 (hero_type 1:98 · 2:19 · 3:47 · 4:16 · 5:13), 113 thức tỉnh được | bảng `hero` |
| Bậc | 1..16 (tên `Hero.js:1087`); bậc 12 = thức tỉnh, mở tab Thiên phú (TF) | `hero_growth.md` |
| Kỹ năng mở theo bậc | skill 2 ở 1→2, skill 3 ở 3→4, skill 4 ở 6→7, **skill 5 ở 11→12**, … skill 10 ở 16 | `hero_quality_up.new_skill` |
| Trần cấp kỹ năng | skill quality 3: lv+20 < cấp ninja; quality 4: lv+40; quality 5 không chặn | `SkillItem.js:174-182` |
| Thiên phú | 2 chọn 1, nâng 1→5 tốn 10M→50M vàng + 100→500 hồn | `TF_SKILL_UPGRADE_*` |
| Duyên | 58 nhóm, hiện CHỈ cộng chỉ số sưu tập (hp/atk… + inc theo cấp), không có hiệu ứng "ra trận" | bảng `friendship`, `FriendshipView.js` |
| Thể lực | **20 s hồi 1** (đã đúng dự tính) | `INTERVAL_SP=20`, `PER_SP_ADD=1` |
| Bí kíp | 6 ô `secret_1..6` mỗi ninja, kỹ năng chèn vào trận | `secret.md`, `Hero.initTactics` |

**Vì sao bản gốc "nạp → bí + key → 1 ninja làm bố":** sức mạnh dồn hết vào bậc ≥ 12 (skill 5 + TF + thức tỉnh)
và trần cấp kỹ năng theo bậc ⇒ 1 ninja bậc 16 > 5 ninja bậc 8. Đầu tư sâu luôn thắng đầu tư rộng, và vật liệu
lên bậc cao (hồn/key/quả) bán bằng tiền ⇒ meta = vài ninja đã thức tỉnh, phần còn lại thành "kho".

## 2. Nguyên tắc thiết kế

1. **Rộng thắng sâu**: đội 5 người phối hợp phải mạnh hơn 1 siêu ninja + 4 ninja phụ. Thưởng phối hợp > thưởng chỉ số.
2. **Trần mềm**: mỗi bậc sau tăng ít hơn bậc trước; người nạp nhanh tới trần, KHÔNG vượt trần.
3. **Khắc chế**: không ninja nào thắng mọi đội — mỗi lối chơi có lời giải.
4. **Tôn trọng thời gian**: người onl 1–2 lần/ngày đạt ~75–80% tiến độ người cày liên tục.
5. **Nạp mua tiện lợi + thẩm mỹ + tốc độ tới trần**, không mua sức mạnh vượt trần, không mua ở chế độ xếp hạng.

## 3. Cơ chế đề xuất

### 3.1 Duyên ra trận (thay đổi lớn nhất cho meta)
Như ảnh mẫu: ngoài "Sưu tập" (cộng vĩnh viễn) thêm **"Ra trận"** khi các thành viên cùng đứng đội hình.
- Kích hoạt ⚙: đủ thành viên của nhóm có trên sân (nhóm 3 người: cần cả 3; nhóm 2 người: cả 2).
- Mức ⚙ theo cỡ nhóm: nhóm 2 = +12% (Công chak / Thủ chak / Máu), nhóm 3 = +18%; nhóm "chiến thuật"
  (Jinchuuriki, Hội nghị Kage…) cho hiệu ứng lối chơi thay chỉ số (ST gây ra +12–18%, hồi chakra, giảm hồi chiêu…).
- **Trần cộng dồn ⚙ 30%** cho mỗi loại chỉ số ⇒ không có đội "xếp 3 duyên là vô địch"; buộc chọn duyên phù hợp lối chơi.
- Hệ quả: ninja cũ/rẻ (Đội 7, Làng Mưa, Konan…) có chỗ đứng vì là mảnh ghép duyên, không phải vì chỉ số.

### 3.2 Khắc chế hệ ❓
Client có 5 icon `hero_type_1..5` nhưng chưa có luật khắc chế. Đề xuất vòng 5 hệ ⚙ +15% ST lên hệ bị khắc, −10%
khi bị khắc. ❓ hero_type 1..5 là gì trong thiết kế của bạn (Phong/Hoả/Lôi/Thổ/Thuỷ? hay vai trò)? Cần chốt
trước khi gán. Lưu ý phân bố lệch (hệ 1 có 98 ninja, hệ 5 chỉ 13) ⇒ nếu là nguyên tố thì phải chia lại.

### 3.3 Cân bằng kỹ năng theo vai trò (mẫu sheet PAIN)
Gán mỗi ninja 1 vai: **Công chính / Công diện rộng / Đỡ đòn / Hỗ trợ-hồi / Khống chế**. Mỗi vai có
**ngân sách ST** ⚙ (vd skill chính công chính: LV1 ~80% → LV max ~160% chakra; diện rộng ×0,6/mục tiêu; hỗ trợ
đổi ST lấy hiệu ứng). Kỹ năng mạnh đặc biệt (hồi sinh 1–4 đồng minh như PAIN skill 4) đổi lấy hồi chiêu dài
hoặc điều kiện kích hoạt. Làm theo đợt: 10–15 ninja/đợt, đo bằng mô phỏng trận (engine `server/battle`) trước khi phát.

### 3.4 Trần mềm tăng trưởng
- Chỉ số bậc 12→16 tăng giảm dần ⚙ (vd bậc 13: +8%, 14: +6%, 15: +4%, 16: +3% thay vì tăng đều).
- **Truyền công** ⚙: ninja thứ 2 trở đi cùng hệ/vai lên bậc rẻ hơn 30–50% (dựa trên bậc cao nhất đã có) ⇒ nuôi
  rộng không bị phạt.
- Skill 5 + TF giữ ở bậc 12 nhưng TF chỉ +5% mỗi cấp ⇒ khác biệt bậc 12 vs 16 ~ 20–25%, đánh bù được bằng duyên + khắc chế.

### 3.5 Thể lực / điểm skill / online-offline
Thể lực đã là 20 s/điểm. Đề xuất cho điểm skill cùng nhịp và cơ chế offline:
- Điểm skill ⚙: 20 s hồi 1, trần kho theo cấp đội (như thể lực).
- **Kho offline** ⚙: khi offline vẫn tích 50% tốc độ (40 s/điểm), tối đa 12 h, vào game bấm nhận.
  Ví dụ onl 2 lần/ngày: nhận ~2 × 12 h × 50% + phần dùng khi onl ⇒ ~70–80% người onl liên tục.
- Điểm danh bù ⚙: bù tối đa 3 ngày/tuần, giá tăng dần (miễn phí lần 1, sau đó vàng — không kim cương) ⇒ không
  phạt người bận, không bắt nạp.
- ❓ trần thể lực tối đa theo cấp (bảng `level.init_sp`) giữ nguyên hay nâng để kho offline có chỗ chứa?

### 3.6 Đấu Trường Cấm Chọn (Giới Hạn)
- Pool ninja **meta cũ xoay vòng** theo tuần ⚙ (vd 30 ninja), mỗi trận cấm 2 / chọn 5.
- **Chuẩn hoá chỉ số**: mọi ninja trong chế độ này cùng cấp + cùng bậc ⚙ (vd cấp 60 bậc 10), bỏ bí kíp/đồ nạp
  ⇒ thắng bằng đội hình + duyên + khắc chế, không bằng tiền. Đây là chế độ "não" chính.
- Thưởng kim cương theo hạng như Đấu trường (bảng `arena_rank_box`, đã có ở `limited_arena.js`), top 1 khung avatar.

### 3.7 Nạp không P2W
| Nên bán | Không bán |
|---|---|
| Khung, skin, hiệu ứng, tên màu | Vật liệu vượt trần, ninja độc quyền mạnh hơn |
| Battle pass (thưởng ngang người cày, thêm thẩm mỹ) | Sức mạnh dùng được ở Cấm Chọn |
| Mua thể lực giới hạn lượt/ngày, tăng tốc tới trần | Bí kíp/key chỉ có qua nạp |
| Ô kho offline dài hơn (12 h → 16 h) | |

Code đầu game: chỉ thể lực / vàng / vật phẩm thường, không bí kíp, không key (đúng ý bạn).

## 4. Ràng buộc kỹ thuật (quan trọng khi triển khai)
- **Trận tính trên client theo `Config.skill`** (và engine server dùng cùng code cho PvP). Đổi số kỹ năng trong
  `ConfigData.json` ⇒ **không đi qua cập nhật nóng được** ⇒ phải build gói. Cách tránh ⚙: 1 file JS client
  "bản vá cân bằng" ghi đè `Config.skill/hero_quality/friendship` sau khi nạp config — JS client ĐI QUA được cập
  nhật nóng (chỉ máy ≥ 1.0.5), engine server nạp cùng file để PvP khớp. Máy 1.0.1–1.0.4 cần cài gói mới.
- Duyên ra trận + khắc chế hệ = sửa engine trận (client + `server/battle/vendor`) ⇒ cập nhật nóng + deploy cùng lúc.
- Kho offline, điểm danh bù, điểm skill hồi = server (deploy) + 1 màn hình nhỏ client (cập nhật nóng).

## 5. Lộ trình đề xuất
1. Chốt ❓ (hệ, vai trò, mức %) → bảng vai trò 193 ninja (tự động từ kỹ năng, người dùng duyệt).
2. Đợt 1 (server, rẻ): kho offline + điểm danh bù + điểm skill hồi.
3. Đợt 2 (cập nhật nóng + deploy): duyên ra trận (trần 30%) + file vá cân bằng; Cấm Chọn chuẩn hoá chỉ số.
4. Đợt 3: cân bằng kỹ năng theo vai, 10–15 ninja/đợt, mô phỏng trước khi phát.
5. Khắc chế hệ sau cùng (đổi meta mạnh nhất, cần dữ liệu đợt 1–3).

## 6. Cần bạn chốt
1. ❓ hero_type 1..5 nghĩa là gì; có muốn khắc chế hệ không.
2. ❓ Mức duyên ra trận (12%/18%) và trần 30% có ổn không.
3. ❓ Kho offline 50% / 12 h; điểm danh bù 3 ngày/tuần bằng vàng.
4. ❓ Cấm Chọn chuẩn hoá về cấp/bậc nào; pool bao nhiêu ninja, xoay vòng tuần hay mùa.
5. ❓ Chấp nhận máy 1.0.1–1.0.4 phải cài gói mới để có cân bằng kỹ năng (hoặc cân bằng chỉ cho ≥ 1.0.5).
