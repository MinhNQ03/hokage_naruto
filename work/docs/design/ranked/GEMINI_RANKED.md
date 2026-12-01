# J462 — Ảnh Gemini cho Đấu Hạng (thay ảnh tạm do code vẽ)

## Cách làm (3 bước)
1. Mở Gemini (chế độ tạo ảnh), dán từng prompt dưới đây. Mỗi prompt = 1 ảnh. Ảnh nào xấu ⇒ bấm tạo lại.
2. Tải ảnh về, ĐỔI TÊN đúng tên ghi ở đầu mục (vd `crest_3.png`), bỏ hết vào `~/Pictures/ranked_gemini/`.
   Thiếu ảnh nào cũng được — ảnh đó giữ bản tạm.
3. Báo Claude ⇒ chạy `python3 -I work/tools/xmas/import_gemini.py --ranked` (tự xoá nền hồng, xoá dấu ✦,
   cắt đúng cỡ vào `client/res/ranked/`), rồi kiểm web + Waydroid.

Câu chung đã gắn trong mỗi prompt: nền hồng #FF00FF phẳng (để script xoá), không chữ Latin, không nhân vật có bản quyền.

## Huy hiệu bậc (6 ảnh, vuông)
Đầu prompt chung cho cả 6 (dán kèm phần riêng):
> Game UI rank emblem icon, centered, front view, ornate ninja-themed shield badge, thick clean dark outline, glossy
> metallic shading, strong rim light, mobile game style like a premium anime RPG, high detail, square composition,
> the emblem fills 85% of the image, flat solid magenta #FF00FF background, no text, no letters, no watermark.

- **crest_0.png** — Genin: bronze shield, simple leaf-village style headband plate with a blank metal plate, two small kunai behind, warm copper tones.
- **crest_1.png** — Chunin: silver shield with green flak-vest motif, crossed scrolls behind, steel and jade tones.
- **crest_2.png** — Jonin: gold shield, crossed kunai and shuriken behind, blue cloth ribbon, gold and navy tones.
- **crest_3.png** — ANBU: dark purple-black shield, white porcelain animal mask with red markings in the center, katana behind, purple glow.
- **crest_4.png** — Kage: red-gold shield, wide Kage hat on top, flames rising behind, fiery orange glow, majestic.
- **crest_5.png** — Legend: radiant gold shield wrapped by a golden dragon, rainbow aura and light rays, small floating gems, ultimate rank, epic glow.

## bg_ranked.png (nền màn chính, ngang)
> Wide 16:9 game background, night ninja arena inside a hidden mountain village, stone circular fighting stage in the
> center (empty, no characters), lanterns and torii gates around, moonlight, purple and deep blue atmosphere, soft
> fog, cinematic, painted anime game art, darker edges, the center area kept clear and slightly lit, no text, no characters.

## mode_card.png (thẻ chế độ ở màn Chọn chế độ, dọc 3:4)
> Vertical 3:4 game mode card illustration, a glowing golden rank emblem with a dragon floating above a ninja arena at
> night, light rays behind, purple and gold color scheme, epic competitive feel, painted anime mobile game art,
> bottom 40% darker for overlay text, no text, no characters.

## pedestal.png (bệ đứng của ninja, rộng dẹt)
> Game UI asset, round stone pedestal platform seen from a low 3/4 angle, carved ninja seal runes glowing softly blue on
> the rim, wide and flat shape, mobile game style, flat solid magenta #FF00FF background, no text, no watermark.

## btn_fight.png (nút ĐẤU HẠNG, ngang dài ~3:1, KHÔNG chữ — chữ do game vẽ)
> Game UI button, wide horizontal rounded rectangle, glossy red-orange gradient with thick gold ornate border, small
> crossed kunai ornaments on both ends, flame accents, empty center for text, mobile game style, flat solid magenta
> #FF00FF background, no text, no letters, no watermark.

## Rương đường thăng bậc (3 ảnh)
Đầu prompt chung:
> Game UI icon, small ninja treasure chest, 3/4 view, chunky stylized shape, thick dark outline, mobile game style,
> flat solid magenta #FF00FF background, no text, no watermark,
- **chest.png** — closed wooden chest with gold trim and a red ninja seal tag, ready to open, subtle golden glow.
- **chest_lock.png** — closed chest in desaturated grey stone colors with a heavy iron padlock, locked, dull.
- **chest_open.png** — opened chest with bright golden light and sparkles bursting upward, gems and coins inside.

## Giữ ảnh tạm (code vẽ, đủ dùng)
panel*, bar_*, btn_gold/blue/gray, card_easy/even/hard, rays, ring, chest_light — viền/khung đơn giản, code nhuộm màu.
