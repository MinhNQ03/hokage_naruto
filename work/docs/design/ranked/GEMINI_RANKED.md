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

## ĐỢT 3 — màn CẤM – CHỌN + GHÉP TRẬN (04/12, thay ô vuông code tô)
Lưu vào `~/Pictures/ranked_gemini/` đúng tên, rồi `python3 -I work/tools/xmas/import_gemini.py --ranked`.
Khung có "tâm hồng #FF00FF" ⇒ script xoá thành trong suốt (ảnh ninja hiện qua).

- **draft_bg.png** — Wide 16:9 game UI background for a ninja draft / ban-pick screen, split horizontally: upper half deep crimson red lacquer with faint enemy war banners and smoke, lower half deep indigo blue lacquer with faint moonlit clouds, a glowing jagged golden lightning seam across the middle, ornate thin gold border, dark vignette, painted anime mobile game art, no text, no letters, no characters.
- **vs_emblem.png** — Game UI emblem, two crossed kunai behind a round bronze ninja seal disc with swirling fire and blue chakra on opposite sides, sparks, glossy metal, thick dark outline, centered, flat solid magenta #FF00FF background, no text, no letters, no watermark.
- **slot_enemy.png** — Game UI square hero portrait frame, red and black lacquer with gold ornate corners, small flame motifs, thick border, the INSIDE of the frame is flat solid magenta #FF00FF, outside background also flat magenta #FF00FF, front view, no text.
- **slot_ally.png** — Same square hero portrait frame but deep blue and silver with gold corners, small wave/cloud motifs, inside flat solid magenta #FF00FF, outside flat magenta #FF00FF, no text.
- **slot_empty.png** — Square empty hero slot frame, dark grey stone with faint gold edge and a small engraved plus sign in the center, dim, outside flat magenta #FF00FF background, no text.
- **ban_seal.png** — Red ink ninja seal stamp meaning "forbidden": a bold brush-stroke circle with a diagonal slash, rough ink texture, slightly transparent look, sparks of red chakra, flat solid magenta #FF00FF background, no text, no letters.
- **focus_ring.png** — Golden flame ring aura for highlighting a hero portrait, circular ring of bright gold-orange fire with small sparkles, the center of the ring is flat solid magenta #FF00FF, outside flat magenta #FF00FF, no text.
- **match_card.png** — Vertical 5:6 game card for an opponent preview, dark navy lacquer card with thick ornate gold frame, red silk banner area at the top (empty), subtle cloud pattern, darker middle area for text, mobile game style, flat solid magenta #FF00FF background, no text, no letters.
- **match_radar.png** — Circular matchmaking radar seal: concentric glowing gold rings, ninja rune circles, compass ticks, a bright sweeping light wedge, mystical, centered, flat solid magenta #FF00FF background, no text, no letters.

## ĐỢT 4 — chỗ còn code tô (04/12)
Đợt 3: file `ban_seal.png` gửi lên là hình ô trống ⇒ đã dùng làm `slot_empty`. Dấu cấm VẪN là ảnh tạm.
- **ban_seal.png** — (prompt như đợt 3, gửi lại) Red ink ninja seal stamp meaning "forbidden": a bold brush-stroke circle with a diagonal slash, rough ink texture, sparks of red chakra, flat solid magenta #FF00FF background, no text, no letters.
- **win_banner.png** — Wide 4:1 victory banner for a mobile ninja game result screen: ornate gold and crimson ribbon scroll with flame wings on both sides, glowing gold rays behind, empty center area for text, glossy, thick outline, flat solid magenta #FF00FF background, no text, no letters.
- **lose_banner.png** — Same wide 4:1 banner shape but defeat mood: cracked dark steel and faded blue ribbon, broken kunai on the sides, cold blue smoke, empty center area for text, flat solid magenta #FF00FF background, no text, no letters.
- **popup_bg.png** — Wide 16:9 dark game panel background texture: deep navy indigo lacquer with very subtle gold cloud and wave patterns, soft vignette, faint ninja village silhouette at the bottom, low contrast (text will be drawn on top), no frame, no text.
- **log_empty.png** — Square illustration for an empty battle log: a closed ninja scroll tied with red cord lying next to a kunai, soft glow, cute mobile game style, flat solid magenta #FF00FF background, no text, no people.
