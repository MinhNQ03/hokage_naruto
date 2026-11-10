-- Luật (người dùng 2026-11-10): nạp ví nhiều lần cùng nội dung + số tiền hợp lệ; chỉ chặn trùng ẢNH (sha256).
DROP INDEX IF EXISTS recharge_photos_content_amount_idx;
