-- J162 — GHI ĐÈ GIÁ của GÓI/THẺ bán trong shop, sửa được từ web admin (trang "Nạp & các gói").
--
-- Vì sao là bảng chứ không phải ConfigData: `ConfigData.json` KHÔNG đi qua cập nhật nóng (CLAUDE.md
-- mục Phát hành #2), nên sửa giá trong đó là bắt người chơi tải lại app. Bảng này là dữ liệu của
-- admin; server gửi cho client bằng gói `GoodsOverride` ngay sau Login nên màn nạp hiện đúng giá.
--
--   price_cents = giá admin đặt, đơn vị CENT USD (5990 = $59.90) — một con số dùng cho CẢ HAI:
--                 · giá THU khi mua bằng ví (server/wallet.priceOf ⇒ usd = price_cents/100,
--                   need_vnd = ceil(usd × 1000 / 4) — cùng công thức với giá mặc định);
--                 · giá HIỂN THỊ của client (client/src/mainCtrl/Config.js applyGoodsOverride gán
--                   Config.goods[id].price = price_cents; màn nạp đọc goods.price/100).
--                 NULL = KHÔNG sửa giá: thẻ giữ CARD_VND của ví, gói lẻ giữ `goods.price` ConfigData.
--                 Dòng chỉ sửa giá vẫn phải giữ name (NOT NULL) — "không sửa tên/quà" = giữ nguyên
--                 giá trị đang có của dòng đó, không ghi NULL vào name/drops.
ALTER TABLE goods_override ADD COLUMN IF NOT EXISTS price_cents integer;

COMMENT ON COLUMN goods_override.price_cents IS
  'J162: giá admin đặt cho gói/thẻ, CENT USD (5990 = $59.90). NULL = không sửa giá (thẻ: CARD_VND, gói lẻ: goods.price ConfigData). Dùng cho cả giá thu (wallet.priceOf) lẫn giá client hiện (Config.applyGoodsOverride).';
