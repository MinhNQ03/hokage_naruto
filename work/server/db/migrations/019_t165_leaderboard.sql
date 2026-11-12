-- J165 — BỘ ĐỆM cho màn "Bảng Xếp Hạng" (2 tab NẠP / LỰC CHIẾN).
--
-- Vì sao là CỘT ĐỆM chứ không tính lúc mở bảng: tính chiến lực cho MỌI nhân vật mỗi lần mở =
-- N lần đọc hero + bí kíp + ngọc ⇒ ★LAG. Hai cột dưới đây được server ghi MỘT LẦN khi LƯU nhân vật
-- (work/server/db/persist.js `write`, cùng transaction) và chỉ đọc lại bằng 1 câu ORDER BY.
--
--   power_top5    = TỔNG chiến lực 5 ninja MẠNH NHẤT của nhân vật (server/leaderboard.js top5Power).
--                   Chiến lực 1 ninja = server/hero_snapshot.js:148 `power` = đúng công thức client
--                   Hero.getPower (work/client/src/baseModel/Hero.js:666), cùng số server đã dùng cho
--                   thẻ đội thủ đấu trường (server/arena_ladder.js:297). 5 = số ô đội hình nhiều nhất.
--                   NULL = dòng CŨ chưa có bộ đệm ⇒ server tính bù theo lô lúc khởi động / trước lần
--                   đọc đầu tiên, không chặn Login.
--   recharge_total = TỔNG $ đã nạp = tổng sổ `data.misc.recharge.log` [{t,usd}] (nguồn
--                   server/recharge_gifts.js:88 `rechargeUsdOf`, sổ do đường nạp thật ghi ở
--                   admin/api/recharge.js:267-296). Chỉ là bản đọc nhanh: đường admin nạp cho người
--                   OFFLINE ghi thẳng characters.data nên câu SQL của bảng nạp vẫn lấy
--                   GREATEST(cột này, tổng sổ jsonb) — sổ mới là nguồn đúng.
ALTER TABLE characters ADD COLUMN IF NOT EXISTS power_top5 integer;
ALTER TABLE characters ADD COLUMN IF NOT EXISTS recharge_total bigint;

COMMENT ON COLUMN characters.power_top5 IS
  'J165: tổng chiến lực 5 ninja mạnh nhất (hero_snapshot.power × top5) — bộ đệm cho BXH LỰC CHIẾN, ghi lúc lưu nhân vật; NULL = chưa tính bù.';
COMMENT ON COLUMN characters.recharge_total IS
  'J165: tổng $ đã nạp = sum(misc.recharge.log[].usd) — bộ đệm cho BXH NẠP, ghi lúc lưu nhân vật; bảng nạp vẫn so với tổng sổ jsonb vì admin nạp offline ghi thẳng DB.';

-- Bảng xếp hạng luôn lọc theo server rồi sắp theo giá trị ⇒ index (server_id, giá trị DESC) để
-- câu ORDER BY ... LIMIT 50 không phải sort toàn bảng.
CREATE INDEX IF NOT EXISTS characters_power_top5_idx ON characters (server_id, power_top5 DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS characters_recharge_total_idx ON characters (server_id, recharge_total DESC NULLS LAST);

-- Dòng chưa có bộ đệm (dữ liệu cũ) — index bộ phận để lần tính bù tìm rẻ.
CREATE INDEX IF NOT EXISTS characters_power_top5_missing_idx ON characters (server_id) WHERE power_top5 IS NULL;
