# Sự kiện nạp theo mốc — LUẬT DÙNG LẠI (người dùng chốt 2026-11-10)

Mọi sự kiện "nạp tích luỹ $X" (3 Days Recharge, các sự kiện nạp khác) làm CÙNG một cách, không viết code mới:
1. Admin → Chu kỳ: tạo khung sự kiện (kind, thời gian from/to, chu kỳ). Script giữ nguyên các trường này.
2. Viết `<tên>.json` theo mẫu `3days_recharge.json`: `kind`, `base_id` (id mốc 1), `menu`, `tiers[{usd, rewards[{item_id, amount}]}]`.
   Id vật phẩm tra ConfigData bảng `item` theo TÊN (python -I), không đoán; tên mơ hồ ⇒ hỏi người dùng.
   TIỀN TỆ không phải vật phẩm: vàng = type 3, kim cương = type 4, THỂ LỰC (ramen) = type 5, không item_id (events_schema.js REWARD_TYPES).
   Bài học 10/11: item 270 "Ramen" là KHUNG AVATAR, không phải thể lực — khung trùng tên đồ thật (id 10–300).
3. Chạy thử rồi ghi trên VPS (người dùng chạy): `python3 -I set_recharge_tiers.py <tên>.json --dry-run`, rồi bỏ `--dry-run`.
   Game tự nạp lại events.json khi file đổi; script sao lưu `events.json.bak-<giờ>` trước khi ghi.
Quy ước: mỗi mốc = 1 dòng `types 1`, `conditions "<usd>" (12/11: trước là "1,<usd>" ⇒ client hiện "400/1"; server activity_store.eventsForClient tự chuẩn hoá dữ liệu cũ)`, tiêu đề `<menu>;Accumulated $<usd>`.
Tiến độ = tổng $ nguyên đã nạp (admin cấp gói) trong [from,to] — job J134 (T82). Trước khi J134 lên VPS, mốc hiện nhưng chưa nhận được.

## Sự kiện đếm số lần khác (12/11) — cùng script
Spec thêm `types`, `cond_fmt`, `label_fmt`; mốc dùng `"value"` thay `"usd"` (`{v}` = giá trị, `{s}` = "s" khi v>1).
Mẫu: `free_stamina.json` — mua thể lực (types 16, điều kiện `"<số lần>"`, server đọc mốc ở conditions[0], `zz_events.js:307`; đếm bằng `BuyGoods2 1001`, `side_effects.js:75`).
- `only_types`: chỉ thay dòng cùng types trong kind (Daily 1000 có nhiều loại). `{vf}` = số có dấu chấm. Script từ chối khi id mốc trùng dòng khác.
- Phúc Lợi Ngày (12/11): `daily_spin` (types 19, cả 3 vòng quay Medal/Vàng/KC = sự kiện types 101 — T156b; thay TOÀN BỘ Daily kind 1000), `gold_spent` (6), `diamond_spent` (5), `arena_battle` (12), `ninjutsu_training` (21), `shadow_arena` (18 — đếm DarkArenaFight, T156), `free_stamina` (16). base_id = kind×1000+101 (id MỚI: không dính cờ "đã nhận" của mốc cũ cùng tuần).
- Đổi Thưởng (12/11): `stamp_exchange` (kind 140, trả Tem), `doll_exchange` (150, Búp bê), `medal_exchange` (170, Huân Chương) — types 15, `cond_fmt` "99999;0;1,<id>,{v}" = 99999 lượt, giá {v}.
- `spin_exchange` (kind 220, 58 mục): 54 mục cũ + 4 mục Kinshiki→Gaara / Gaara→Jigen ×10/×50 (J248). `mode: "append"` chỉ thêm ID còn thiếu, giữ nguyên mọi dòng đang sống (kể cả admin đã sửa), không thay cả kind; chạy lại không thêm trùng. Bốn mục mới dùng ID tường minh 220097–220100: client (ActiveView.js:160-166) sắp mục trong kind theo ID tăng nên ID nhỏ hơn 220101 = đứng đầu UI, và không dịch ID/bộ đếm mục cũ (220101–220154).
  Trên VPS, tại thư mục chứa script và spec: `python3 -I set_recharge_tiers.py spin_exchange.json --dry-run`, rồi `python3 -I set_recharge_tiers.py spin_exchange.json`. Không chép đè events.json từ repo; mặc định script cập nhật `/opt/ninja/work/server/data/events.json`, tự sao lưu. Thử bản sao: thêm `--file=/đường/dẫn/bản-sao/data/events.json` (đặt bản sao events_schema.js cạnh thư mục data để kiểm luật).
- `candy_exchange` (kind 180, 26 mục, trả Kẹo): mỗi ninja 15→10 + 75→50, Tayuya/Asuma 10→10 + 50→50, 50→500 HC, 10→100 HC.
- `pumpkin_exchange` (kind 190, 31 mục, trả Bí đỏ; 2 mục Rose = Hoa hồng 10120).
- `soul_exchange` (kind 110, 14 mục 1/12): 10 hồn → 10 Bí đỏ 10140, 99999 lượt. Kind 110 = ô trống duy nhất nhóm Đổi Thưởng; tạo khung kind 110 trong Chu kỳ trước.
- `key_exchange` (kind 200, 52 mục): 12 hồn ↔ Chìa vàng 10↔10/50↔50 hai chiều, chìa vàng → Bí đỏ, Chìa bạc → chìa vàng.
- `avatar_exchange` (kind 160, 24 mục 13/11): 2 AVATAR (item_type 11: 86201 Nhị Vĩ Matatabi, 86101 Shukaku — 100 Kẹo) + 22 KHUNG avatar (item_type 10, 50 Kẹo), trả Kẹo 10210, **1 lần/món**. 'Avatar' trong lời người dùng = item_type 11 (dải 85xxx–9xxxx), KHÔNG phải khung id 10–811.
- Tham số file: `--file=<đường dẫn>` (CÓ dấu =). `--file <đường dẫn>` ⇒ script mở nhầm fd 1 (OSError Bad file descriptor).

## Single Recharge (kind 1830) — J296: mua đơn mới là mốc mở lại ngay
Mốc `pack_usd` mở khi có ĐƠN mua gói KC lẻ (goods 3001-3007, sổ ví) ≥ giá mốc, trong khung sự kiện.
Người dùng chốt 17/11: **bỏ khoá 30 ngày** (`pack_days` giữ trong file nhưng không còn tác dụng) — mỗi đơn
mua cho nhận lại các mốc; gói KC đã bị J282 giới hạn 1 lần/ngày nên không cày được trong ngày.

## Bẫy 17/11: lưu Chu kỳ xoá khoá phụ của dòng (J294)
Console cũ (`cycNormalize` trước J294) dựng lại dòng chỉ với các khoá UI biết ⇒ mỗi lần "Lưu lịch sự kiện" là mất `pack_usd`/`pack_days` của Single Recharge (kind 1830) và mốc hiện 0/1 mãi. Đã sửa ở console + `admin/api/cycle.js` (PRESERVED_KEYS). Nếu file trên VPS đã mất khoá (kiểm `grep -c pack_usd events.json` phải = 7): chạy lại `python3 -I set_recharge_tiers.py single_recharge.json` (script tự sao lưu), game tự nạp lại.
