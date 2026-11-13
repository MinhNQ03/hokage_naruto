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
  **ĐÃ LÀM T174 (13/11, người dùng giao chốt theo kiểu lịch tháng game mobile):** chỉ bù ngày lỡ của THÁNG NÀY từ
  ngày tạo nhân vật; phải điểm danh hôm nay trước; 3 lần/tuần (thứ Hai 00:00); lần 1 miễn phí, rồi 50.000 → 100.000 vàng
  (×2, tunable `signin.makeup_per_week` / `signin.makeup_gold`); mỗi lần bù = 1 lần điểm danh (dòng count+1, nhân đôi VIP).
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

**Ràng buộc client (nguồn):** client tự đếm ngược + tự cộng thể lực theo `ConfigGlobalVar.INTERVAL_SP` = 20 s
(MainScene.js:1538-1545, ConfigData ⇒ KHÔNG cập nhật nóng được) ⇒ **không được đổi tốc độ hồi** (màn sẽ nhảy số).
Thể lực vượt trần hiển thị bình thường (màu xanh, ẩn đồng hồ — MainScene.js:1321-1342). Điểm skill: 1 điểm/60 s,
trần = 45 + VIP (SkillView.js:9,38), điểm vượt trần hợp lệ (#160).

**Mô phỏng** (cấp 81 trần 220, 180 điểm/giờ, tiêu hết khi onl, đo khi ổn định; % so với người cày 16 h):

| Kiểu người chơi | Hiện tại | kho 50%·400 | **kho 50%·48 h (4.320)** | kho 35%·48 h | kho 40%·40 h |
|---|---|---|---|---|---|
| Cày 16 h/ngày | 3.097 (100%) | 3.497 | **3.706 (100%)** | 3.523 | 3.584 |
| Onl 8 h | 54% | 59% | **81%** | 73% | 76% |
| 2 lần × 30 phút | 20% | 40% | **66%** | 54% | 58% |
| Chỉ tối 3 h / chỉ đêm 3 h | 24% | 33% | **68%** | 57% | 61% |
| Cách 1 ngày, 3 lần × 30 phút | 15% | 30% | **64%** | 51% | 56% |
| Cách 2 ngày, 2 lần × 30 phút | 7% | 13% | **51%** | 47% | 45% |

Kết luận: kho 400 (đề xuất cũ) QUÁ NHỎ — người bận vẫn chỉ 30–40%. Kho theo THỜI GIAN 48 h ở 50% tốc độ:
onl nhiều luôn hơn (đơn điệu), người bận đạt ~2/3, vắng 2 ngày vẫn ~1/2 ⇒ "không ai bị bỏ xa, cày nhiều vẫn lợi".

**Luật đề xuất (chống thiệt cho người onl nhiều):**
1. Kho tích **mỗi khi thể lực ≥ trần — cả lúc ONLINE lẫn offline** (người treo máy đầy thể lực không thiệt hơn người thoát).
2. Tốc độ kho = 50% tốc độ hồi; trần kho = 48 h × 50% (= 4.320 thể lực, không phụ thuộc cấp).
3. Khi đăng nhập: cộng TOÀN BỘ kho vào thể lực (được vượt trần như dùng bình) + 1 thư báo "Kho dự trữ: +X" (không
   đính kèm ⇒ không tích trữ vô hạn qua thư). Không cần client mới.
4. Điểm skill: cùng luật — kho 50% (30 điểm/giờ), trần 48 h (1.440 điểm), cộng vào leftCount khi đăng nhập.
5. Hai núm `TUNE` (server, chỉnh không cần deploy): tỉ lệ kho và số giờ trần kho ⇒ đặt tỉ lệ = 0 là tắt ngay.

**Rủi ro & cách chặn:** cộng hai lần khi mất kết nối/khởi động lại server ⇒ tính từ mốc thời gian đã lưu, cộng xong
dời mốc (idempotent, có test); tổng thể lực người bận tăng ~4× ⇒ tiến độ nhanh hơn, xem số liệu 1 tuần rồi chỉnh
TUNE; doanh thu bán thể lực bằng KC giảm ⇒ chấp nhận (đúng định hướng không P2W); đồng hồ máy khách không ảnh hưởng (chỉ giờ server).
❓ Chốt: tỉ lệ 50% + trần 48 h (khuyến nghị) hay 40%·40 h (người cày lợi hơn chút).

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

## 9. Đợt 2 — khởi đầu, chiều sâu đội hình, cân bằng, hậu kỳ (11/11, dữ kiện do haiku tra, Opus phân tích)

### 9.0 Ràng buộc kỹ thuật quyết định mọi đề xuất
- Chỉ số tướng (`hero_quality`), skill (`skill.var_*`), nhóm duyên (`friendship`) nằm trong ConfigData / `Config*.js` ⇒ **KHÔNG đi qua cập nhật nóng**. Sửa thẳng = build gói mới.
- Đòn bẩy KHÔNG cần build: (1) chỉ số server push trong `Hero` (đã chứng minh qua #163 `withFriendship`); (2) phần thưởng/bể rương/sự kiện (server); (3) client JS qua cập nhật nóng (chỉ máy ≥1.0.5).
- Công thức trận (chí mạng, độc) chạy ở CẢ client `BattleActionGenerater.js` lẫn bản sao server `server/battle/vendor` ⇒ đổi công thức phải đổi cả 2, máy 1.0.1–1.0.4 không nhận ⇒ lệch kết quả trận. **Không đổi công thức trận** cho tới khi bỏ hỗ trợ máy cũ.

### 9.1 Khởi đầu game
Dữ kiện: người mới chỉ có Rock Lee 10070 (`starter.json`), 2 rương hướng dẫn ra Tenten/Naruto; mở tính năng dày ở cấp 30 (đấu nhóm, Lục Đạo, Ninja Fight, kho báu) rồi 52, 60, 70 (`global_var *_OPEN_LV`).
Vấn đề: 3 tướng đầu không tạo thành nhóm duyên nào ⇒ người mới không biết duyên tồn tại; cấp 30 mở 4 tính năng một lúc (ngợp).
Đề xuất (server, không build):
1. **Lộ trình 7 ngày "Đội 7"**: ngày 1–3 tặng Sasuke, Sakura qua thư đăng nhập ⇒ đủ Đội 7 (Naruto/Sasuke/Sakura, id duyên 1001) trong tuần đầu ⇒ người mới thấy ngay "có duyên = mạnh hơn", dạy cơ chế bằng trải nghiệm. Tướng phổ thông, không phải tướng meta ⇒ không lệch cân bằng.
2. **Không tặng tướng key** ở khởi đầu (tránh lạm phát, giữ giá trị chiêu mộ).
3. Không đổi cấp mở tính năng (nằm trong ConfigData); thay vào đó thư hướng dẫn 1 dòng khi lên cấp 30/52/60 chỉ "việc nên làm đầu tiên".
Hệ luỵ: tài khoản phụ farm quà tân thủ — quà chỉ là tướng phổ thông, không giao dịch được ⇒ chấp nhận được.

### 9.2 Tránh "chỉ săn tướng key" — chiều sâu đội hình
Dữ kiện: 193 tướng, **113 tướng (59%) không có nhóm duyên nào**; 47 nhóm duyên tướng, thưởng nhỏ (hp ≤150, atk ≤15 ở bậc 1; bậc >10 ×2). Đội trận tối đa 5.
Gốc vấn đề: sức mạnh = 5 tướng ra trận; tướng thứ 6 trở đi gần như vô giá trị ⇒ dồn hết tài nguyên vào 5 tướng key là tối ưu.
Các cơ chế, xếp theo hiệu quả / rủi ro:
1. **Duyên ra trận** (đã nằm trong thứ tự làm mục 8): nhóm duyên có đủ thành viên CÙNG ra trận ⇒ thưởng ×2. Khiến chọn đội theo nhóm, không chỉ theo tướng mạnh nhất. Server push được, hiển thị cần hotfix màn đội hình.
2. **Cấm Chọn** (đã có): tướng key bị cấm ⇒ ai có kho tướng sâu thắng. Đây là chế độ thưởng chiều sâu tự nhiên nhất, nên tăng phần thưởng của nó thay vì thêm hệ mới.
3. **Chế độ chủ đề luân phiên tuần** (dùng lại khung Đấu trường giới hạn): tuần chỉ hệ X / chỉ tướng chưa thức tỉnh / chỉ tướng thuộc nhóm duyên Y. Server, không build.
4. **Nhóm duyên mới cho 113 tướng lẻ**: hiệu quả nhất nhưng đắt nhất — bảng `friendship` trong ConfigData ⇒ phải đặt bảng bổ sung ở server + hotfix `FriendshipView.js` gộp 2 nguồn. Làm SAU khi 1–3 chạy ổn.
Không khuyến nghị: "đổi mảnh tướng key thành mảnh vạn năng" (làm tướng key còn đáng săn hơn), thưởng % chỉ số theo số tướng sở hữu (thành P2W theo kho).

### 9.3 Cân bằng tướng (Hokage lỗi thời, medal/doll/stamp)
Dữ kiện: 6 tướng Hokage. Hokage II 10460 tăng mạnh nhất game (atk_inc 17, hp_inc 215 ở bậc 17) — KHÔNG yếu. Yếu là **Hokage IV 10010 (atk_inc 14, hp_inc 97)**, **Kakashi Hokage 10750 (atk_inc 5, hp_inc 140)**, **Naruto Hokage 10960 (13/139)**. Yếu do con số tăng trưởng, không do cơ chế.
Đề xuất: **bảng hệ số chỉ số theo tướng ở server** (`tunables`, ví dụ `hero_scale.10750 = {atk:1.6}`), áp ở cùng chỗ `withFriendship` (bản sao, không ghi DB), PvE + PvP như nhau. Điều chỉnh từng đợt ≤ +30%/lần, đo tỉ lệ thắng Đấu trường 2 tuần rồi mới chỉnh tiếp. Không build, quay lại = đặt 1.0.
Giới hạn: màn thông tin tướng của client tự tính chỉ số từ ConfigData ⇒ sẽ lệch con số hiển thị so với chỉ số thật, trừ khi hotfix màn đó đọc chỉ số push. **Phải làm cùng hotfix**, không thì người chơi thấy "chỉ số ảo".
Skill (sát thương, hiệu ứng): nằm trong `skill.var_*` ⇒ chỉ đổi được khi build gói mới. Gom vào đợt build kế tiếp, không làm lẻ.
**Medal / doll / stamp: KHÔNG có trong dữ liệu bản này** (không bảng nào trong ConfigData, `Config*.js`, client modules). Chưa xác định — cần bạn mô tả 3 hệ này ở bản gốc (cho chỉ số gì, nguồn ở đâu) trước khi phân tích.

### 9.4 Hậu kỳ — thay "vượt giới hạn 4"
Dữ kiện: cấp tối đa 270 (`level`, `hero_level`); thức tỉnh = bậc 11 (type 1) và 12 (type 2, cần `awake2_equip_ids`); bậc 17–20 có dòng nhưng `is_open=0`. "Gate lv 200→500" không có trong dữ liệu.
Đồng ý với bạn: thêm bậc chỉ số (VQ4, nâng trần 500) = lạm phát sức mạnh, nội dung cũ thành vô nghĩa, cách biệt người cũ/người mới tăng — đúng thứ Classic Premium muốn tránh.
Đề xuất **"Bí truyền" (bậc ngang, không thêm chỉ số thô)**: mỗi tướng đã max bậc mở 1 ô bí truyền, chọn 1 trong 2–3 nét đặc trưng thay đổi CÁCH chơi, ví dụ Hanzo "độc tích tối đa +2 tầng", tướng chí mạng "chí mạng hồi 5% chakra". Giá trị nằm ở lựa chọn, không ở con số ⇒ tướng max bậc vẫn ngang sức, khác lối đánh.
Giới hạn: nét đặc trưng chạm công thức trận ⇒ vướng 9.0 (cả client + server vendor, máy cũ lệch). ⇒ Làm SAU KHI quyết định bỏ hỗ trợ 1.0.1–1.0.4 (cần bạn chốt). Trước đó chỉ làm được dạng chỉ số % nhỏ qua server (kém hay hơn).

### 9.5 Chí mạng
Dữ kiện: ĐÃ CÓ. Tỉ lệ = `cri` (vật lý) / `mp_cri` (chakra) từ `hero_quality` (vd Hokage IV 0.07/0.10), trúng ⇒ sát thương ×2 cố định (`BattleActionGenerater.js:1130,1180-1183,1815,1870`). Không có kháng chí mạng, không có hệ số sát thương chí mạng riêng. Duyên không cộng cri (client không tính).
Đề xuất: giữ ×2 cố định (đơn giản, dễ đọc). Nếu cần làm chí mạng thành lối build: cộng `cri` qua bảng hệ số 9.3 cho đúng nhóm tướng sát thủ — không đổi công thức. Không thêm kháng chí mạng (phải đổi công thức, vướng 9.0).

### 9.6 Độc của Hanzo
Dữ kiện (sửa hiểu lầm): "độc" trong code là buff **LETHAL (effect 61)**, mỗi đòn 20482/20483 cộng 1 tầng (`BattleActionGenerater.js:3964-3967`); 20481 "bộc phát" nhân sát thương chakra ×(1 + tầng/2) rồi xoá độc (`:1782-1786`). **Không có sát thương theo giây**; "10 giây" chỉ có trong mô tả skill. 22 skill nhắc "độc" ở 6 tướng (Hanzo, Karin, Kashin Koji, Mu, Sasori…); 59 skill giải trừ/miễn ở 19 tướng.
Nhận định: cơ chế tích tầng → bộc phát rất hay nhưng chỉ khép kín trong Hanzo; tướng độc khác không cộng tầng cho Hanzo.
Đề xuất theo 2 nấc:
- **Nấc 1 (server, không build): nhóm "Độc sư"** Hanzo + Sasori + Kashin Koji (+ Mu) với thưởng duyên ra trận ⇒ khuyến khích đội độc. Cần bảng duyên bổ sung (9.2 mục 4).
- **Nấc 2 (đổi công thức, sau khi bỏ máy cũ):** skill độc của tướng khác cũng cộng tầng LETHAL ⇒ Hanzo thành "người kích nổ" cho cả đội độc; khắc chế tự nhiên = 19 tướng giải trừ (đã có sẵn, không cần thêm). Kiểm tầng tối đa để không thành 1 đòn chết ngay.

### 9.7 Thứ tự đề xuất đợt 2 (rủi ro thấp → cao)
1. Lộ trình 7 ngày Đội 7 (server, 1 job nhỏ).
2. Chế độ chủ đề tuần trên khung Đấu trường giới hạn (server).
3. Bảng hệ số chỉ số theo tướng + hotfix màn thông tin tướng (Hokage IV, Kakashi, Naruto Hokage trước).
4. Duyên ra trận (đã có trong mục 8) → bảng duyên bổ sung (Độc sư, nhóm cho tướng lẻ).
5. Chờ bạn chốt bỏ hỗ trợ 1.0.1–1.0.4 ⇒ mới mở: Bí truyền, độc liên tướng, gom skill vào lần build sau.

### 9.8 Cần bạn chốt
- (a) Medal / doll / stamp ở bản gốc là gì? (bản này không có).
- (b) Có bỏ hỗ trợ máy 1.0.1–1.0.4 không (điều kiện cho 9.4, 9.6 nấc 2)?
- (c) Đồng ý thứ tự 9.7? Mặc định làm mục 1 trước.

## 10. Đợt 3 — 6 đề xuất của Claude, phân tích sâu (11/11)
Dữ kiện: haiku tra code master + ConfigData (nguồn ghi trong ngoặc). Điều kiện gốc: 10–20 người/ngày hiện tại, phải chạy đúng ở 100–300 (mục tiêu VPS) và 1000+ (liên server). Mỗi mục: cách chạy · đụng hệ cũ · ảnh hưởng nặng nhất · hạn chế → khắc phục · lợi dụng · lạm phát · co giãn/hiệu năng · UI/asset.

### 10.0 Điều kiện tiên quyết: kiểm Rock Lee 10070 (Baryon 11060 GIỮ NGUYÊN — người dùng chốt 11/11)
Sim: đội có Baryon thắng ~97–100% đội không có; giảm 30% atk/hp/def Baryon chỉ đổi 4–9 điểm ⇒ không do chỉ số; nghi skill 41062 giảm tốc độ đánh tới −190% (âm). Đội có Lee thua 100% (cả đội, không riêng Lee) — Lee là tướng khởi đầu của MỌI người mới. J138 đang chẩn đoán. Baryon giữ nguyên theo quyết định người dùng ⇒ mọi đo sim của cơ chế mới dùng đội gốc CÓ Baryon; cơ chế chiều sâu đánh giá ở 4 slot còn lại + PvE (boss, tháp) nơi Baryon không quyết định.

### 10.1 Cộng hưởng cấp
**Cách chạy:** cấp hiệu lực của ninja ngoài top 5 = cấp ninja thứ 5 (theo cấp đã lưu). Top 5 vẫn nuôi bằng sách kinh nghiệm như cũ.
**Đụng hệ cũ (đọc `h.lv`):** chặn cấp ninja ≤ cấp đội (state.js:644-657); nâng thiên phú cần lv 30–70 (zzz_hero_growth.js:62-70); mặc trang bị cần `cfgE.level <= h.lv` (zz_hero.js:63-64); trần cấp skill = lv−20 / lv−40 (skill_rules.js:19); lính thuê (zzz_guild_hires.js:108); chỉ số qua refreshStats. Thành tựu/nhiệm vụ KHÔNG đọc cấp ninja (achievement_rules.js) ⇒ không có thưởng tự nhảy.
**Ảnh hưởng nặng nhất:** nếu chỉ sửa chỉ số mà quên 4 luật trên ⇒ ninja hiện lv 200 nhưng không nâng được skill / mặc đồ / thiên phú ⇒ người chơi thấy "bug". ⇒ BẮT BUỘC một hàm `effLv(h, owner)` duy nhất, thay MỌI chỗ đọc `h.lv` (t_stat_paths mở rộng chặn chỗ đọc `h.lv` mới), và push `lv` hiệu lực xuống client để nút nâng cấp phía client cũng mở đúng.
**Hạn chế → khắc phục:**
- Mất cảm giác "nuôi tướng mới" ⇒ bậc (quality), skill, thiên phú, bí kíp vẫn nuôi riêng từng tướng; cộng hưởng chỉ bỏ phần cày cấp.
- Sách kinh nghiệm + hero_exp sau trận (z_seed_fight.js:126-133) mất chỗ tiêu ⇒ tiêu vẫn còn ở top 5 (cấp 270 cần 160000 exp/cấp); dùng sách cho ninja cộng hưởng ⇒ server từ chối + báo "đang cộng hưởng".
- Ninja đang có cấp lưu CAO hơn ninja thứ 5 thì chính nó nằm trong top 5 ⇒ không ai bị tụt cấp. Rời top 5 (bị ninja khác vượt) ⇒ cấp hiệu lực = max(cấp lưu, cấp thứ 5), không bao giờ tụt.
**Lợi dụng:** đổi top 5 liên tục để "mượn cấp" ⇒ vô hại (công thức theo cấp lưu, không theo đội ra trận). Người mới có 6 ninja hưởng ngay ⇒ đúng mục đích.
**Lạm phát:** không thêm sức mạnh tối đa (trần vẫn là top 5), chỉ đưa sức mạnh trung bình kho tướng lên ⇒ PvP: người có kho rộng mạnh hơn trong Cấm Chọn — đó chính là mục tiêu.
**Co giãn/hiệu năng:** tính cấp thứ 5 O(số ninja) mỗi khi cấp đổi, cache trong state ⇒ không phụ thuộc số người chơi.
**UI/asset:** không cần màn mới. Thêm biểu tượng nhỏ "cộng hưởng" trên ô ninja (hotfix JS + 1 icon — dùng lại icon liên kết có sẵn trong res, duyệt ảnh trước).

### 10.2 Boss tuần có điểm yếu
**Cách chạy:** Boss liên server (cs_boss.js: hạng theo tổng sát thương ngày, 5 trận/ngày, server mô phỏng bằng engine) mỗi tuần công bố danh sách 20–25 ninja "điểm yếu": ninja trong danh sách +30–50% công khi đánh boss.
**Đụng hệ cũ:** thưởng hạng cs_world_boss_rank_box giữ nguyên; chỉ đổi thứ tự hạng. Hệ số đặt vào ảnh chụp đội gửi engine ⇒ server và client phát lại cùng số liệu (đường chỉ số mục 2 stat_pipeline).
**Ảnh hưởng nặng nhất:** người không có ninja nào trong danh sách ⇒ tụt hạng, thấy bị phạt. ⇒ danh sách luôn gồm ≥ 8 ninja phổ thông (chiêu mộ dễ / tân thủ), không bao giờ gồm tướng meta (Baryon), luân phiên để mỗi ninja xuất hiện ít nhất 1 lần / 8 tuần.
**Hạn chế → khắc phục:** chia theo hero_type thì lệch (type 1 có 98 tướng, type 5 chỉ 13) ⇒ dùng danh sách tay, không theo hệ. Hệ số quá cao ⇒ boss chỉ còn là "ai có danh sách"; đo bằng sim: chọn hệ số để đội có 2 ninja điểm yếu ngang đội meta không điểm yếu.
**Lợi dụng:** không (server mô phỏng, client không tự báo sát thương).
**Lạm phát:** 0 — tổng thưởng không đổi.
**Co giãn:** hạng theo dải cấp 9 nhóm; đông người không thay đổi gì. Hiệu năng: 1 phép nhân trên ảnh chụp.
**UI/asset:** danh sách tuần hiện qua thư hệ thống + chữ trong màn boss (hotfix). Không cần ảnh mới.

### 10.3 Huân Chương / Búp bê / Tem thành tiền của người cày
**Hiện trạng:** cả 3 là item_type 5. Nguồn: Huân Chương rương 101001–101007 (50–7500), Búp bê/Tem rương 70082–70086 (2–8) + điểm danh 36 dòng mỗi loại. Chỗ tiêu: CHỈ vòng quay ô 3 tiêu Huân Chương (zz_events.js:335). **Búp bê và Tem hiện không có chỗ tiêu nào** ⇒ người chơi đang tích mà không dùng được (lỗi trải nghiệm có sẵn).
**Cách chạy (sửa 11/11 theo người dùng):** KHÔNG mở shop mới — dùng sự kiện **Đổi thưởng type 15** đã có (events_schema.js:45 `exchange: true`, lượt; VIP; vật phẩm cần; cấu hình qua admin, mẫu events.json:350 "Equip Exchange") với Búp bê/Tem làm vật phẩm cần. Nội dung đổi xoay vòng tuần: 4–6 ô (mảnh ninja, trong đó 1 ô ninja mạnh), giá tính để người chơi không nạp cày 4–6 tuần ra 1 ninja mạnh; giới hạn mua mỗi ô/mùa.
**Ảnh hưởng nặng nhất:** người chơi đang giữ sẵn Búp bê/Tem từ điểm danh ⇒ ngày mở shop có thể mua ngay hàng loạt ⇒ cần đo tồn kho thật trước khi đặt giá (SQL chỉ đọc trên VPS, Claude viết).
**Hạn chế → khắc phục:** không cần màn mới, không hotfix (màn Đổi thưởng có sẵn). Ninja mạnh vào shop làm giảm giá trị chiêu mộ ⇒ shop chỉ có MẢNH, đủ ninja cần nhiều tuần; bảo hiểm chiêu mộ công khai giữ giá trị chiêu mộ.
**Lợi dụng:** tài khoản phụ cày tiền rồi… không chuyển được (không giao dịch) ⇒ an toàn. Vòng quay ô 3 + shop cùng tiêu Huân Chương ⇒ tách: vòng quay giữ Huân Chương, shop dùng Búp bê + Tem.
**Lạm phát:** đặt NGÂN SÁCH tuần: thu nhập tối đa mỗi loại / người / tuần (điểm danh + boss + mùa) ⇒ giá = ngân sách × số tuần mục tiêu. Mọi nguồn mới phải cộng vào bảng ngân sách trước khi thêm.
**Co giãn:** không phụ thuộc số người. **UI/asset:** màn Đổi thưởng của sự kiện có sẵn; icon 3 vật phẩm đã có ⇒ 0 asset mới, chỉ cấu hình admin.

### 10.4 Mùa giải theo bậc
**Hiện trạng:** Đấu trường 10000 hạng, hạng trống là NPC cố định, vào lần đầu ngẫu nhiên hạng 2000–4000, thưởng ngày theo hạng 1–200 (arena_rank_box, thư 20:00), không reset. Đấu trường giới hạn ĐÃ có mùa (tuần/tháng, reset hạng — limited_arena.js:101-102).
**Cách chạy:** KHÔNG reset Đấu trường (giữ thưởng ngày người chơi quen). Thêm điểm mùa song song: thắng người thật +điểm, thắng NPC ít điểm hơn; bậc Đồng→Kage theo ngưỡng điểm; hết mùa nhận khung/danh hiệu (khung 801–811 có sẵn) + tụt 1 bậc. Dùng lại khung mùa của Đấu trường giới hạn.
**Ảnh hưởng nặng nhất:** ít người ⇒ chỉ đánh NPC ⇒ bậc vô nghĩa, hoặc 2 người quen nhau đánh qua lại để cày điểm.
**Khắc phục:** điểm từ cùng 1 đối thủ giảm dần (tối đa 2 lần/ngày/đối thủ), NPC trần điểm/ngày; ngưỡng bậc cố định khi < 100 người, chuyển sang phân vị (top 1% Kage, 10% Vàng…) khi ≥ 100.
**Lạm phát:** thưởng mùa chỉ là thẩm mỹ + lượng nhỏ tiền ở 10.3 (nằm trong ngân sách tuần).
**Co giãn:** ≥ 1000 người ⇒ chuyển điểm mùa sang Đấu trường liên server (cross_arena.js đã có thật + NPC lấp). Hiệu năng: cộng điểm O(1)/trận; tính phân vị 1 lần/ngày.
**UI/asset:** cần màn bậc mùa + 5 huy hiệu bậc ⇒ ASSET MỚI phải đẹp: dùng lại khung 801–811 làm thưởng; huy hiệu bậc vẽ theo phong cách gốc, duyệt ảnh trước. Gom vào bản 1.0.6.

### 10.5 Gói 15 phút mỗi ngày
**Hiện trạng:** quét ải CÓ (z_seed_fight.js:65-88, vé 40010, VIP 5; INIT_VIP = 8 ⇒ ai cũng quét được). SchoolSweep là stub, TaskSweep trả "thiếu nhiệm vụ" (g4.js:23,42-44) ⇒ 2 lỗi có sẵn. 22 nhiệm vụ ngày.
**Cách chạy:** sửa 2 quét còn thiếu; nút "nhận tất cả" thưởng nhiệm vụ ngày; lịch sự kiện cố định theo thứ trong tuần.
**Ảnh hưởng nặng nhất:** nhận tất cả gửi nhiều lệnh ⇒ nhận 2 lần nếu không chặn. ⇒ server một lệnh duy nhất, đánh dấu từng nhiệm vụ đã nhận trong cùng giao dịch.
**Lạm phát:** 0 (không thêm thưởng, chỉ bớt thao tác). **UI:** 1 nút (hotfix, dùng lại nút có sẵn).

### 10.6 Thẻ mùa (battle pass)
**Đánh giá lại:** VIP khởi đầu 8 đã cho phần lớn tiện lợi (quét ×10…) ⇒ bản trả tiền chỉ còn thẩm mỹ; cần màn mới + asset nhiều; 10–20 người ⇒ doanh thu nhỏ. **Hoãn tới khi ≥ 100 người/ngày.**

### 10.7 Các cơ chế bổ trợ nhau (vòng khép kín)
Cộng hưởng (đổi tướng miễn phí) → Boss điểm yếu + Cấm Chọn + chủ đề tuần (thưởng kho tướng rộng) → Búp bê/Tem từ các chế độ đó → shop mảnh ninja → kho tướng rộng hơn. Mùa giải cho mục tiêu dài hạn bằng thẩm mỹ. Không cơ chế nào thay thế thưởng cũ (thưởng ngày Đấu trường, thưởng boss giữ nguyên) ⇒ không làm lu mờ hệ cũ.

### 10.8 Thứ tự + cổng kiểm
0. Kiểm Rock Lee (sau J138; Baryon giữ nguyên) → 1. Gói 15 phút (sửa 2 quét lỗi) → 2. Cộng hưởng → 3. Boss điểm yếu → 4. Shop Búp bê/Tem (sau khi đo tồn kho) → 5. Mùa giải (bản 1.0.6) → 6. Thẻ mùa (hoãn).
Mỗi bước: sim cân bằng trước/sau · t_stat_paths · regress · click kiểm như điện thoại · bảng ngân sách tiền tệ · cách tắt bằng TUNE.

## 11. Chơi chung (góp ý nhóm người chơi 11/11: "guild bị bỏ quên", "chơi chung chỉ có săn boss")
Dữ kiện (haiku tra code master):
- **Raid Boss: có màn client, server là stub.** RaidStart luôn trả "cần máy chủ thật" (z_seed_raid.js:77-81); RaidJoin không thêm thành viên (:66-70) ⇒ phòng mãi 1 người; boss cứng 4 mức Dễ→Ác Mộng, heroId 17001 Kaguya (:10-15 — giải thích Kaguya 5 triệu máu trong bảng chỉ số: là boss raid); thưởng Kẹo 10210; 10 chìa không bao giờ trừ. Client: phòng tối đa 5 (MainScene.js:3634), cần ≥ 2 người + mỗi người có chìa (:3649), chờ RaidStart 125 s, phát lại `fightData` (RaidTeam.play :3447).
- **Boss bang máu chung: không có.** Chiến bang: chỉ đăng ký được, trận "unsupported" (g2.js:11,19; g3.js:70).
- **Điểm bang (currency 12 group_point):** nguồn chỉ là thưởng loại 9 (ít); shop bang (shop_type 6) bán mảnh hồn 8 ninja cũ (Kakashi, Zabuza, Kimimaro, Haku, Kabuto, Deidara, Gai, Hanzo) ×5/×10, giá 500/1000 ⇒ đúng là "thưởng không ai để ý".
- **Engine server đánh được N đấu N** (engine_node buildBm, cs_boss dùng) ⇒ mô phỏng trận nhiều người là khả thi; boss liên server hiện mỗi người đánh bản sao riêng, không máu chung.

### 11.1 Đề xuất: làm Raid chạy thật (không trùng, vì Raid hiện HỎNG) + "Duyên liên kết"
**Cách chạy:** dùng nguyên màn Raid client. 2–5 người vào phòng bằng mã, mỗi người chọn 1 ninja (RaidSelect), chủ phòng bấm bắt đầu ⇒ server ghép 5 ninja của nhiều người thành 1 đội, mô phỏng bằng engine_node với đội Kaguya theo mức, trả `fightData` cho mọi người cùng xem.
**Điểm mới — Duyên liên kết:** ninja của NHIỀU người trong cùng phòng ghép đủ một nhóm duyên (vd A mang Naruto, B Sasuke, C Sakura ⇒ Đội 7) ⇒ cả đội raid nhận thưởng duyên đó trong trận. Khuyến khích rủ nhau, phối hợp chọn ninja, và cho ninja cũ có đất diễn (nhóm duyên phần lớn là ninja cũ). Cộng vào BẢN SAO đầu vào trận (stat_pipeline), không ghi DB.
**Đụng hệ cũ:** RaidSelect/RaidStart/RaidInfo/RaidReplay (đổi stub ⇒ thật), chìa raid (trừ khi bắt đầu), Kẹo + điểm bang (thưởng), shop bang (chỗ tiêu), engine_node (worker như Đấu trường).
**Ảnh hưởng nặng nhất:** 10–20 người/ngày ⇒ khó đủ người cùng lúc. ⇒ tối thiểu 2 (client đã cho), Dễ/Thường đánh được 2 người; mức khó cần đông hơn; mã phòng dán vào chat bang/thế giới (chat có sẵn).
**Hạn chế → khắc phục:**
- Client chờ tối đa 125 s ⇒ mô phỏng phải chạy worker, trả nhanh (Đấu trường đã ~vài trăm ms).
- Người rời phòng giữa chừng ⇒ khoá đội lúc bắt đầu; ai thoát vẫn nhận kết quả (giống luật "thoát chỉ bỏ phần xem").
- Phân quà nhiều người ⇒ mỗi người tiêu chìa của mình, nhận quà của mình; không chia nhỏ.
**Lợi dụng:** 2 tài khoản của 1 người cày Kẹo ⇒ chìa/ngày giới hạn, thưởng lần đầu hạ mỗi mức chỉ 1 lần/tuần; quà theo mức, không theo số trận.
**Lạm phát:** Kẹo/điểm bang vào bảng ngân sách tuần (10.3); shop bang mở rộng xoay vòng mảnh ninja cũ + 1 ô hiếm.
**Co giãn/hiệu năng:** 1 mô phỏng/trận raid, worker thread; phòng lưu live_state (đã có), quét TTL. Đông người không đổi gì.
**UI/asset:** 0 màn mới (màn Raid có sẵn). Thông báo Duyên liên kết qua chữ trong trận/thư — không cần ảnh mới.

### 11.2 Boss bang máu chung tuần (sau 11.1)
Mỗi bang 1 boss/tuần, máu lưu theo bang, mỗi người vài lượt/ngày, hạ boss ⇒ mọi người có góp nhận quà. Cần màn mới (chưa có) ⇒ gom vào bản 1.0.6; engine cần đặt máu boss hiện tại vào trận (chưa kiểm được).

### 11.3 Chiến bang
Đã có đăng ký, chưa có trận. Lớn nhất, cần đông người ⇒ hoãn tới ≥ 100 người/ngày.

### 11.4 Cần người dùng chốt (không tự chế luật)
- (a) Bản gốc: chìa raid mỗi ngày bao nhiêu, hồi lúc nào? Phòng raid chỉ trong bang hay ai có mã cũng vào?
- (b) Quà raid bản gốc ngoài Kẹo còn gì? Kẹo dùng để làm gì?
- (c) Đồng ý thứ tự: Raid chạy thật + Duyên liên kết → shop bang xoay vòng → boss bang tuần (1.0.6) → chiến bang (hoãn)?
