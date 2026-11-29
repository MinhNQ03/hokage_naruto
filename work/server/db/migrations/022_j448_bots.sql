-- 022_j448_bots.sql — J448 (người dùng 29/11): BOT chơi cùng chủ ở server vắng (S3).
--
-- accounts.is_bot     true = tài khoản do dịch vụ ninja-bots (work/server/bots/runner.js) điều khiển.
--                     Chơi như người: ải, nâng cấp, PK, Huyết Nguyệt, nạp bằng ví (lệnh BotWalletTopUp
--                     chỉ nhận từ phiên bot), chat.
-- accounts.bot_owner  true = tài khoản CHỦ (người dùng) — không tính là "người lạ".
-- CHỐT AN TOÀN (leaderboard.js + runner): server có nhân vật của tài khoản KHÔNG phải bot và KHÔNG phải chủ
-- ⇒ bot tự rút khỏi BXH nạp + quà hạng (nạp/lực chiến) và thôi chat. Admin/báo cáo doanh thu loại is_bot.
-- Idempotent như 001–021.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_bot boolean NOT NULL DEFAULT false;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS bot_owner boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN accounts.is_bot IS 'J448: tài khoản bot (ninja-bots)';
COMMENT ON COLUMN accounts.bot_owner IS 'J448: tài khoản chủ — không tính là người lạ khi chốt bot';
-- Người dùng xác nhận 29/11: hai tài khoản này là của chủ.
UPDATE accounts SET bot_owner = true WHERE username IN ('testgamenaruto', 'DimSum191') AND NOT bot_owner;
