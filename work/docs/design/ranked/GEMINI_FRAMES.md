# Prompt Gemini — khung avatar động Đấu Hạng 911–914

Hiện tại khung được vẽ bằng `tools/ranked/frames_ranked.py`, gồm vòng numpy và huy hiệu Gemini có sẵn trong `client/res/ranked`. Muốn đẹp hơn thì làm theo các bước sau:

1. Tạo ảnh bằng prompt bên dưới, mỗi khung một ảnh tĩnh, nền trong suốt hoặc nền đen thuần.
2. Tách nền (`rembg` hoặc ngưỡng đen) và đưa lỗ giữa về tròn trong suốt.
3. Thay `ring()` trong `frames_ranked.py` bằng ảnh đó, resize về `W×H = 232×292`, tâm lỗ `(116,180)`, bán kính trong 64. Giữ shimmer + nhấp nhô để vẫn có chuyển động.
4. Chạy script, dán dòng CFG mới vào `LbReward.CFG`, rồi kiểm bằng web (avatar + mục quà) và Waydroid.

Luật chung cho mọi prompt (dán kèm):
> Game UI asset, circular avatar frame for a ninja anime mobile game, centered, front view, the CENTER is an EMPTY perfectly round transparent hole (about 55% of the frame width), ornament only on the ring and above it, crisp metallic rendering, rim light, no text, no letters, no characters, no faces, plain pure black background, 1024x1024, symmetrical.

| id | Prompt riêng |
|---|---|
| 911 Truyền Thuyết | molten gold and crimson flame ring, carved wind-swirl patterns, ten small ruby studs evenly spaced, a blazing phoenix-flame crest with a nine-tails silhouette rising above the top of the ring, embers drifting upward |
| 912 Kage | deep lacquered vermilion red ring with gold trim, hexagonal kanji-free seal patterns, amber gem studs, a Kage hat (wide conical straw hat) emblem with crossed kunai above the top |
| 913 Đệ Nhất Nhẫn Giả | royal violet and gold ring, starfield inlay inside the band, a three-star crown floating above a radiant golden crest, purple lightning wisps, the most luxurious of the set |
| 914 Vô Địch Giải Tuần | ice-blue and silver ring, frost crystals, two crossed swords behind a laurel-wreath champion emblem at the top, cold white sparkle |

Sau khi có ảnh, so với khung 905–910 cùng cỡ ở mục quà (ảnh mini 74 px) để chắc vẫn đọc được ở cỡ nhỏ.
