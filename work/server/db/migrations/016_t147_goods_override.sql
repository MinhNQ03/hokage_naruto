-- J147 — GHI ĐÈ tên + quà của GÓI/THẺ bán trong shop, sửa được từ web admin (trang "Nạp & các gói").
--
-- Vì sao là bảng chứ không phải ConfigData: `ConfigData.json` KHÔNG đi qua cập nhật nóng (CLAUDE.md
-- mục Phát hành #2), nên sửa tên/quà thẻ trong đó là bắt người chơi tải lại app. Bảng này là dữ liệu
-- của admin; server gửi cho client bằng gói `GoodsOverride` ngay sau Login.
--
-- Một dòng / một gói (goods_id = id trong ConfigData `goods`/`goods_drop`).
--   drops            = danh sách quà, CÙNG ĐỊNH DẠNG `goods_drop` của ConfigData:
--                      [{type, item_id, amount}] — type theo bảng goods_drop (quy tắc trao duy nhất:
--                      server/goods_override.js applyDrops ← wallet.grantToState cũ).
--   first_buy_stone  = `first_buy_extra_stone` của dòng goods_drop (kim cương kèm khi nạp lần đầu);
--                      để riêng một số vì mỗi gói chỉ có một dòng như vậy (client đọc trên dòng 1).
--   daily            = quà NGÀY của thẻ, CÙNG ĐỊNH DẠNG `award_type_*/award_id_*/award_amount_*` của
--                      ConfigData `daily_task` (numbering TaskReward): [{type, item_id, amount}] tối đa 3.
--                      Rỗng = thẻ không có quà ngày (giữ nguyên hành vi cũ).
CREATE TABLE IF NOT EXISTS goods_override (
  goods_id        integer PRIMARY KEY,
  name            text NOT NULL,
  drops           jsonb NOT NULL DEFAULT '[]'::jsonb,
  first_buy_stone integer NOT NULL DEFAULT 0,
  daily           jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  updated_by      bigint REFERENCES admin_users(id) ON DELETE SET NULL
);
