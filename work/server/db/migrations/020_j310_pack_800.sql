-- J310 (người dùng chốt 18/11) — GÓI KIM CƯƠNG LẺ MỚI "80.000 Kim cương" giá $800, goods 3008.
--
-- Gói này KHÔNG có trong ConfigData (ConfigData.json không đi qua cập nhật nóng — CLAUDE.md mục Phát
-- hành #2), nên tạo bằng GHI ĐÈ admin. Nguồn DUY NHẤT của tên/giá/quà = bảng `goods_override` (migration
-- 016; admin "Nạp & các gói" sửa được), đúng đường J147/J162 đã có cho mọi gói khác.
--   drops           = [{type 5 (KC), item_id 0, amount 80000}]
--   first_buy_stone = 80000 (như 3001-3007: KC "Nhận ngay" lần đầu = số KC của gói)
--   price_cents     = 80000 (800,00 $ — giá THU của ví lẫn giá client hiện, wallet.priceOf)
--   daily           = [] (gói lẻ, không phải thẻ)
-- Dòng `recharge_packages` là dòng ĐỂ LIỆT KÊ trên trang admin (admin/api/recharge.js `list` đọc bảng
-- này như mọi gói khác); tên/giá/quà hiệu lực vẫn lấy từ goods_override.
-- ON CONFLICT DO NOTHING: chạy lại update.sh nhiều lần trên VPS không ghi đè dữ liệu admin đã sửa.
INSERT INTO recharge_packages (id, name, price_cents, rewards, enabled) VALUES
  (3008, '80.000 Kim cương', 80000,
   '{"category":114,"drops":[{"type":5,"target_id":0,"amount":80000,"first_buy_extra_stone":80000}]}', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO goods_override (goods_id, name, drops, first_buy_stone, daily, price_cents) VALUES
  (3008, '80.000 Kim cương', '[{"type":5,"item_id":0,"amount":80000}]'::jsonb, 80000, '[]'::jsonb, 80000)
ON CONFLICT (goods_id) DO NOTHING;
