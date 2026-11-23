-- J396 (người dùng 23/11) — GÓI KIM CƯƠNG LẺ MỚI "20.000 Kim cương" giá $200, goods 3009.
-- Cùng đường J310 (020_j310_pack_800.sql): ConfigData không có id này (không đi qua cập nhật nóng) ⇒ nguồn
-- DUY NHẤT của tên/giá/quà = goods_override; recharge_packages chỉ để trang admin "Nạp & các gói" liệt kê.
--   drops = KC 20.000 (100 KC/$ như 3004 $500 = 50.000, 3008 $800 = 80.000)
--   first_buy_stone = 20.000 (như mọi gói KC: "Nhận ngay" lần đầu = số KC của gói)
--   price_cents = 20000 ($200,00 — giá ví thu + client hiện, wallet.priceOf) · daily = [] (gói lẻ)
-- ON CONFLICT DO NOTHING: chạy lại update.sh không ghi đè giá/quà admin đã sửa.
INSERT INTO recharge_packages (id, name, price_cents, rewards, enabled) VALUES
  (3009, '20.000 Kim cương', 20000,
   '{"category":114,"drops":[{"type":5,"target_id":0,"amount":20000,"first_buy_extra_stone":20000}]}', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO goods_override (goods_id, name, drops, first_buy_stone, daily, price_cents) VALUES
  (3009, '20.000 Kim cương', '[{"type":5,"item_id":0,"amount":20000}]'::jsonb, 20000, '[]'::jsonb, 20000)
ON CONFLICT (goods_id) DO NOTHING;
