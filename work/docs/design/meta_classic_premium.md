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

### 3.2 Khắc chế hệ — PHÂN TÍCH (chưa làm; khuyến nghị: KHÔNG bật toàn game)
**Hệ = `hero_type`** (suy từ tên ninja, người dùng xác nhận hướng 11/11): 1 Thổ (Gaara, Oonoki, Kurotsuchi, Mu,
Deidara…), 2 Phong (Naruto, Temari, Asuma, Danzo…), 3 Hỏa (Sasuke, Itachi, Madara, Jiraiya…), 4 Thủy (Kisame,
Zabuza, Mei, Suigetsu + nhóm hồi máu Sakura/Tsunade/Ino/Chiyo), 5 Thể (Gai, Lee, Neji, Hinata, Raikage).
Code trận gốc KHÔNG có khắc chế (hero_type chỉ vẽ icon) ⇒ đây là cơ chế MỚI trong engine.

Ninja người chơi có được (có hồn) = 105: Thổ 24 · Phong 19 · **Hỏa 33** · Thủy 16 · Thể 13.
Hỏa chứa gần hết ninja đỉnh (6P Naruto/Madara/Obito, Kaguya, Hagoromo, Indra, Ashura, Hashirama, Minato…).

Vòng đề xuất (ảnh mẫu): Hỏa → Phong → Thổ → Thủy → Hỏa, +10% ST gây ra / −8% ST nhận; Thể trung lập.
Chênh lệch thực khi khắc: 1,10 / 0,92 ≈ **+20% lợi thế** — bằng ~2 bậc tăng trưởng ⇒ ảnh hưởng LỚN.

| Lợi | Hại / hệ luỵ |
|---|---|
| Thủy (16, yếu) khắc Hỏa (mạnh nhất) ⇒ ninja Thủy có giá trị | **Đấu trường thủ bất đồng bộ**: người đánh thấy đội thủ rồi chọn đội khắc, người thủ không phản ứng được ⇒ ai sở hữu NHIỀU hệ (người nạp) lợi nhất ⇒ **khuếch đại P2W**, trái mục tiêu |
| Thêm lớp chiến thuật khi xếp đội | Đội 5 người trộn hệ ⇒ hiệu ứng bị pha loãng; muốn có lợi phải xếp đội 1 hệ ⇒ **xung đột duyên** (Đội 7 = Phong + Hỏa + Thủy) và GIẢM đa dạng |
| Boss Raid/Vĩ thú trung lập: không ảnh hưởng PvE boss | Thể trung lập: không bao giờ bị khắc ⇒ thành lựa chọn "an toàn" mặc định, hoặc vô dụng — phải cân riêng |
| | PvE (ải, tháp): NPC hệ cố định ⇒ ép nuôi nhiều đội ⇒ cày nặng hơn |
| | Kỹ thuật: sửa công thức ST ở client + engine server (PvP kiểm kết quả). Máy 1.0.1–1.0.4 tính khác ⇒ PvP lệch/bị báo gian lận ⇒ phải BẮT cập nhật. **Replay cũ** tính lại theo công thức mới ⇒ ra kết quả khác (cần cờ phiên bản) |
| | Phải định nghĩa: áp cho hồi máu? khiên? sát thương theo % máu? DOT? phản đòn? — mỗi chỗ là một nguồn lỗi |

**Khuyến nghị:**
1. KHÔNG bật khắc chế toàn game (Đấu trường thường, ải, tháp) — hại > lợi, và làm P2W nặng hơn.
2. Nếu muốn lớp chiến thuật hệ: CHỈ ở **Cấm Chọn** (hai bên chọn từ CÙNG pool, cấm/chọn công khai, chỉ số chuẩn hoá
   ⇒ thông tin đối xứng, không phụ thuộc kho ninja), mức nhẹ ⚙ +6% / −5%, chỉ áp cho ST kỹ năng trực tiếp
   (không hồi máu/khiên/DOT/% máu), Thể trung lập nhưng +3% máu để không vô dụng.
3. Làm SAU duyên ra trận + trần mềm, khi đã có số liệu trận thật; bật thử 1 mùa Cấm Chọn rồi quyết.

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

## 7. Phân tích chi tiết từng đề xuất (11/11 — thay thế các con số ⚙ ở mục 3 nếu khác)

### 7.1 Duyên ra trận
**Hiện trạng (nguồn):** bảng `friendship` 58 nhóm (type 1 = 47 nhóm ninja, type 2 = 11 nhóm khung avatar);
cỡ nhóm 1:6 · 2:20 · 3:24 · 4:8. Chỉ số: hp, mp_def, def, mp, atk (+_inc theo cấp), không có % hay hiệu ứng.
Cấp duyên = **bậc thấp nhất** trong các thành viên đã sở hữu đủ; cấp > 10 thưởng ×2 (`FriendshipView.js:107-158`).
25/105 ninja người chơi có được KHÔNG thuộc nhóm nào. Naruto 5 nhóm; Gaara, 6P-Obito 4; Sasuke, Madara, Tsunade… 3.
**⚠ LỖI HIỆN CÓ:** thưởng "Sưu tập" chỉ VẼ trên màn Duyên — không chỗ nào cộng vào chỉ số (grep client
Hero/Player/battle + toàn bộ server: 0 chỗ dùng). Game gốc: server tính chỉ số ninja rồi gửi xuống
(`Hero.updateQuality` đọc atk/hp từ server) ⇒ server gốc cộng duyên; mock chưa làm. Màn hứa +2880 Máu, nhận 0.

| Lợi | Hại / hệ luỵ |
|---|---|
| Ninja cũ/rẻ có lý do ra sân (mảnh ghép) | Ninja thuộc nhiều nhóm (Naruto 5) lợi gấp bội ⇒ meta mới xoay quanh vài "ninja nối duyên" |
| Đội hình đa dạng, có chiều sâu xếp đội | 25 ninja không có nhóm nào ⇒ thành vô dụng hơn hiện nay (cần thêm nhóm) |
| Thưởng rõ ràng, dễ hiểu, dễ hiện trên UI | % theo chỉ số cộng dồn với bậc cao ⇒ người nạp bậc 16 được +18% của số lớn ⇒ khoảng cách TĂNG |
| | Kỹ thuật: phải cộng trong engine trận (client + server PvP) ⇒ cập nhật nóng + deploy cùng lúc; máy < 1.0.5 tính lệch |

**Khuyến nghị (giảm rủi ro):**
1. **Bước 0 bắt buộc:** sửa lỗi "Sưu tập không cộng" ở SERVER (cộng vào chỉ số ninja server gửi xuống) — chỉ deploy,
   mọi máy nhận, không đụng engine. Đây là lỗi hứa ≠ nhận, làm trước mọi thứ.
2. Ra trận: thưởng **phẳng theo cấp duyên** (không %) để không phóng đại chênh lệch bậc; mỗi ninja chỉ tính
   **tối đa 2 nhóm** ra trận (chặn Naruto ×5); trần tổng ⚙ +20%.
3. Bổ sung nhóm cho 25 ninja lẻ trước khi bật ra trận.
4. Thử trước ở Cấm Chọn (server mô phỏng ⇒ chỉ server), rồi mới bật toàn game.
❓ Chốt: thưởng ra trận phẳng hay %; trần 2 nhóm/ninja; ai thiết kế nhóm mới cho 25 ninja lẻ.

### 7.2 Trần mềm
**Hiện trạng (nguồn):** Naruto `hero_quality`: máu bậc 8 = 8.295 → 12 = 18.002 → 16 = 30.801 (12→16 ×1,71,
mỗi bậc +12–15%, KHÔNG giảm dần). Lên bậc 1–9: 0 hồn; 10–12: 100/200/300 hồn; 13–16: 400–800 hồn **+ Huy Hiệu
Kage 21401–21405**. Huy Hiệu chỉ có trong box 82020 = thưởng hạng 6–10 Tháp vô hạn (bảng `tower`), không có
trong shop/sự kiện config ⇒ thực tế chỉ đến từ **sự kiện nạp** (`set_recharge_tiers.py`) hoặc GM.
**Kết luận:** "key" của bản gốc = Huy Hiệu Kage + hồn ⇒ bậc 13+ gần như CHỈ người nạp có. Đây là đòn bẩy P2W chính.

| Lợi của trần mềm | Hại / hệ luỵ |
|---|---|
| Khoảng cách nạp/cày thu hẹp (bậc 16 hơn 12 ~20% thay vì 71%) | Đổi `hero_quality` = ConfigData ⇒ không cập nhật nóng được; cần file vá JS (≥1.0.5) + server; máy cũ lệch |
| Người cày đuổi kịp, giữ chân | Người ĐÃ nạp lên bậc 16 thấy bị "nerf" ⇒ phản ứng, cần bù (quà/hoàn) |
| | Đổi chỉ số giữa mùa làm lệch BXH, replay cũ |

**Khuyến nghị (rủi ro thấp nhất trước):**
1. KHÔNG sửa bảng chỉ số. Thay vào đó **mở nguồn Huy Hiệu cho người cày** (tháp, Cấm Chọn, điểm danh tuần) với
   giới hạn tuần — server only, chỉ deploy, không nerf ai. Người nạp vẫn nhanh hơn nhưng có trần thời gian.
2. Sự kiện nạp: không thưởng Huy Hiệu/hồn vượt mức tuần của người cày quá ⚙ 2×.
3. Chỉ nghĩ tới sửa đường cong chỉ số khi ra **server mới / mùa mới** (không nerf giữa chừng).
❓ Chốt: nguồn Huy Hiệu cho người cày ở đâu, bao nhiêu/tuần; trần thưởng sự kiện nạp.

### 7.3 Kho offline (thể lực)
**Hiện trạng (nguồn):** 20 s/điểm (`INTERVAL_SP`; server `TUNE stamina.regen_seconds/regen_per/cap_bonus`, chỉnh
được KHÔNG cần deploy code). Offline đã hồi đủ tốc độ nhưng **dừng ở trần** = `level.init_sp` (cấp 1: 60 …
cấp 81: 220 … cấp 261: 580) + cap_bonus. Ải tốn 8 thể lực (337/337 ải). Cấp 81: đầy sau ~73 phút.
⇒ Người onl liên tục: ~4.320 thể lực/ngày (540 trận); người onl 2 lần/ngày: ~2×220 + phần hồi lúc chơi
≈ 600–800 (75–100 trận) ⇒ chỉ ~15–20%. **Vấn đề là TRẦN, không phải tốc độ hồi.**

| Lợi kho offline | Hại / hệ luỵ |
|---|---|
| Người bận đuổi kịp (mục tiêu 70–80%) | Tổng thể lực/ngày của MỌI người tăng ⇒ tiến độ cả server nhanh hơn ⇒ hết nội dung sớm |
| Không cần đổi client nếu nhận tự động | 4.320/ngày của người cày cũng quá cao nếu nội dung ít — cân cả hai đầu |
| | Bán thể lực bằng kim cương mất giá |

**Khuyến nghị:**
1. Kho tràn: thể lực vượt trần khi offline chảy vào "kho dự trữ" ⚙ 50% tốc độ, tối đa ⚙ 400, rút ra khi vào game
   (server; hiển thị bằng popup/thư — dùng Thư có sẵn ⇒ KHÔNG cần client mới).
2. Kèm giảm nhẹ trần trên của người cày (vd ải ngày có lượt) nếu thấy tiến độ quá nhanh — theo dõi số liệu 1 tuần.
3. Điểm danh bù: dùng bảng `sign_in` có sẵn, bù 3 ngày/tuần bằng vàng (server + màn điểm danh — kiểm client có nút bù chưa).
4. Điểm skill hồi theo thời gian: ❓ client hiện có khái niệm điểm skill hồi không — CHƯA kiểm, phải kiểm trước khi hứa.
Toàn bộ là server + Thư ⇒ rủi ro thấp nhất trong 5 mục, làm ĐẦU TIÊN được.

### 7.4 Cấm Chọn chuẩn hoá
**Hiện trạng (nguồn):** `limited_arena.js` (J120–J131): danh sách tướng theo kỳ do admin cấu hình, mỗi đội tối đa 5
tướng **sở hữu**, giữ nguyên cấp/bậc/bí kíp của người chơi ⇒ người nạp vẫn mạnh hơn. Trận do engine server mô
phỏng (`battle/pool`), quà ngày qua Thư theo tỉ lệ kim cương Đấu trường.

| Lợi chuẩn hoá | Hại / hệ luỵ |
|---|---|
| Thắng bằng đội hình/duyên → "chế độ não" thật sự, đúng tinh thần Classic | Người nạp mất lợi thế ở chế độ này ⇒ chấp nhận (đó là mục tiêu) |
| Server mô phỏng ⇒ chuẩn hoá CHỈ cần server (đưa bản ghi tướng đã chuẩn hoá vào engine) | Màn đội hình client vẫn hiện chỉ số THẬT của người chơi ⇒ lệch hiển thị (cần ghi chú "chỉ số chuẩn hoá") |
| Không đụng chế độ khác | Phải cấm cả bí kíp/ngọc/đồ ⇒ đội chuẩn = skill + duyên; cần quyết cấp kỹ năng chuẩn |

**Khuyến nghị:** chuẩn hoá ở server: cấp ⚙ 80, bậc ⚙ 10, kỹ năng theo bậc đó, bỏ bí kíp/ngọc/nhẫn cụ; vẫn cần
SỞ HỮU tướng (giữ động lực sưu tập) hoặc ❓ cho dùng mọi tướng trong pool (công bằng tuyệt đối). Ghi chú trên màn
bằng Thông báo admin, không cần client. Thử 1 kỳ, xem tỉ lệ thắng theo tướng rồi chỉnh pool.
❓ Chốt: cần sở hữu tướng hay không; cấp/bậc chuẩn.

### 7.5 Nạp không P2W
**Hiện trạng (nguồn):** shop kim cương (price_type 2) chỉ bán rương 70014–70036 (Ninja/Thần bí/Lục Đạo, 100–1.000 KC);
không bán trực tiếp hồn. Đòn bẩy P2W thật = **sự kiện nạp tích luỹ** (memory recharge-tier events, admin cấu
hình) + Huy Hiệu Kage chỉ có qua đó (mục 7.2).

| Lợi | Hại |
|---|---|
| Bán thẩm mỹ/tiện lợi không làm hỏng cân bằng | Doanh thu thấp hơn bán sức mạnh — cần battle pass + gói tháng hấp dẫn bù |
| Người cày ở lại ⇒ server đông ⇒ người nạp có người để thắng | Phải kỷ luật khi cấu hình sự kiện nạp (dễ nới tay) |

**Khuyến nghị:** quy tắc cứng cho sự kiện nạp (kiểm trong `set_recharge_tiers.py`): vật phẩm sức mạnh mỗi mốc ≤ ⚙ 2×
lượng người cày nhận/tuần; còn lại thẩm mỹ, thể lực, vàng. Đây là thay đổi QUY TRÌNH + script, không đụng game.

## 8. Thứ tự làm đề xuất (rủi ro thấp → cao)
1. **Sửa lỗi "Sưu tập duyên không cộng"** (server, deploy) — lỗi hứa ≠ nhận.
2. Kho offline + điểm danh bù (server + Thư).
3. Nguồn Huy Hiệu cho người cày + trần sự kiện nạp (server + script).
4. Cấm Chọn chuẩn hoá (server, thử 1 kỳ).
5. Duyên ra trận (engine: cập nhật nóng + deploy), thử ở Cấm Chọn trước.
6. Khắc chế hệ: chỉ Cấm Chọn, sau cùng, nếu số liệu ủng hộ.
Không sửa bảng chỉ số giữa mùa.
