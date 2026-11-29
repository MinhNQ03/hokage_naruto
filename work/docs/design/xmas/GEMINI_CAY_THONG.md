# Câu lệnh Gemini — Cây Thông Ước Nguyện (bản CHỐT 28/11, thay mục V5 trong GEMINI_PROMPTS.md)

Lưu ảnh vào: `~/Pictures/xmas_gemini/tree/` (thư mục đã tạo sẵn), đặt ĐÚNG tên file ghi ở mỗi mục.
Mỗi khối là MỘT câu lệnh hoàn chỉnh (đã gồm phần STYLE) — copy cả khối dán vào Gemini.
Gemini không ra đúng px tuyệt đối: không sao, script cắt + thu phóng theo tỉ lệ. Chỉ cần: nền hồng #FF00FF trơn, các món tách rời, không chữ.
Ra mờ/nhoè hoặc dính nhau ⇒ bảo Gemini "làm lại, các món cách xa nhau hơn, nét sắc hơn". Có thể tách một sheet thành 2 lần tạo
(đặt tên thêm `_a`, `_b`, ví dụ `tree_stages_a.png`).

Bố cục màn (tự thiết kế, không theo game khác): cây chiếm giữa-trái, mốc quà là đồ trang trí treo trên cành (sáng khi đạt),
gốc cây có bình tưới + 3 nút Tưới x1/x10/Hết, thanh Cây Làng phía trên, tab nhỏ mép phải (Vé · Mua Nước · Hái Sao · BXH · Tưới giúp).

| # | Tên file | Dùng cho | Bắt buộc |
|---|---|---|---|
| 1 | tree_stages.png | Cây 4 giai đoạn | có |
| 2 | tree_water_ui.png | Bình tưới, nút tưới, biểu tượng Nước Tuyết, giọt nước | có |
| 3 | tree_ornaments.png | 12 mốc quà treo cành (sáng/khoá) | có |
| 4 | tree_scene.png | Nền làng tuyết đêm + thanh Cây Làng + mốc làng | có |
| 5 | tree_frames.png | Khung avatar động 909 Đèn Thông, 910 Sao Ước Nguyện | có |
| 6 | tree_side_ui.png | Tab mép phải, thẻ Vé, thẻ Mua Nước (KC/vàng), popup kết quả | có |
| 7 | tree_starshop.png | Hái Sao Ước + biểu tượng Điểm Ước + thẻ đổi | có |
| 8 | tree_rank.png | BXH Người Ước Nguyện + huy hiệu top 3 | có |
| 9 | tree_fx.png | Hoạt ảnh tưới, bùng sáng mốc lớn, sao lấp lánh | nên có |

## 1. tree_stages.png
```
Art style: polished 2D mobile-game art, anime ninja fantasy, clean bold outlines, soft gradient shading, glossy highlights. Winter Christmas theme. Palette: deep navy #0B2A5B, ice blue #6FD3FF, white #FFFFFF, warm gold #F2C14E, Christmas red #D62828, pine green #2E7D32.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks. Flat solid magenta background #FF00FF (pure, no gradient, no shadow on background, no magenta inside any object). Every element separate, at least 40 px of magenta between elements, nothing touching. Crisp edges, glow kept inside the object. Front view.

Sprite sheet 2048x2048, a 2x2 grid of 1024x1024 cells, one Christmas fir tree per cell. All four trees share the SAME trunk base point (bottom center of each cell, 80 px above the cell bottom) so they can swap in place.
Cell 1 (top-left): young sapling, about 45% of cell height, light snow on the branches, standing in a small wooden bucket, no decorations.
Cell 2 (top-right): medium fir, about 65% height, thicker snow caps, one spiral string of warm yellow fairy lights, small red bow on top.
Cell 3 (bottom-left): full fir, about 82% height, two strings of glowing lights, red and gold ribbons, a few small gift boxes at the base.
Cell 4 (bottom-right): grand tree, about 95% height, lush snowy tiers, many glowing lights, a big golden five-point star on top with soft light rays, gold garland, a pile of wrapped gifts and a small snowy stone lantern at the base, faint magic sparkles.
IMPORTANT: on cells 3 and 4 leave 12 clearly EMPTY branch pockets (no baubles there), spread evenly over the tiers from bottom to top, because the game hangs its own reward ornaments in those spots. No characters.
```

## 2. tree_water_ui.png
```
Art style: polished 2D mobile-game UI art, anime ninja fantasy, clean bold outlines, soft gradient shading, glossy highlights. Winter Christmas theme: icy blue crystal with thin gold trim, snow caps, holly. Palette: deep navy #0B2A5B, ice blue #6FD3FF, white, warm gold #F2C14E, Christmas red #D62828, pine green #2E7D32.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks. Flat solid magenta background #FF00FF (pure, no gradient, no magenta inside any object). Every element separate, at least 40 px of magenta between elements. Crisp edges, glow inside the object. Front view.

Sprite sheet 1536x1024 with these separate elements:
A) Watering can about 480x340: emerald green enamel body with gold trim, holly leaves and red berries painted on it, red satin bow on the handle, snow on the lid, spout pointing LEFT.
B) The same can tilted 35 degrees with the spout pointing down-left (pouring pose), no water.
C) Round action button about 200x200: icy blue disc with a gold ring and a white water-drop symbol in the middle. Draw 3 copies side by side: normal, pressed (darker), disabled (grey-blue).
D) Pill button about 260x84: icy blue with gold edge, EMPTY center (the game writes x1 / x10 / all). 3 copies: normal, pressed, disabled.
E) "Snow Water" currency icon about 128x128: a crystal water drop made of ice with a tiny snowflake inside and a soft cyan glow.
F) Small water droplet sprite about 48x64 (light cyan, white highlight) and a flat splash ring about 128x64.
G) Wooden-and-ice water basin about 360x160 that sits at the foot of the tree, half filled with glowing cyan water, snow on the rim.
```

## 3. tree_ornaments.png
```
Art style: polished 2D mobile-game icon art, clean bold outlines, glossy highlights, winter Christmas theme. Palette: navy #0B2A5B, ice blue #6FD3FF, white, gold #F2C14E, red #D62828, pine green #2E7D32.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks. Flat solid magenta background #FF00FF (no magenta inside objects). Every icon separate with at least 32 px of magenta around it. Crisp edges.

Sprite sheet 1536x1024: TWO rows of 12 hanging ornament icons, each about 110x110 with a short gold hook and string at the top so it looks hung on a branch.
Top row (lit, reachable): red glass bauble, gold bauble, ice-blue bauble, candy cane, small red gift box, small green gift box, gingerbread star, silver bell, golden bell, snowflake crystal, tiny glowing paper lantern, small red Christmas stocking. Each has a warm inner glow.
Bottom row (locked): the SAME 12 shapes in the same order, but frosted, semi-transparent grey-blue, no glow.
```

## 4. tree_scene.png
```
Art style: polished 2D mobile-game background and UI art, anime ninja fantasy, soft painterly shading for the background, clean outlines for UI parts. Winter night Christmas theme. Palette: deep navy #0B2A5B, ice blue #6FD3FF, white, gold #F2C14E, red #D62828, pine green #2E7D32.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks. The background panel A is a full rectangle; all other elements sit on flat solid magenta #FF00FF with at least 40 px of magenta between them.

Sprite sheet 2048x1536:
A) Background panel 1600x900 (top of the sheet, full rectangle, no magenta inside): a snowy ninja village square at night, wooden houses with warm lit windows and snowy roofs on both sides, soft green-cyan aurora in the sky, falling snow, a round snowy stone plaza in the middle-left that is EMPTY (the tree stands there), no people, no text.
B) Community progress bar frame about 900x100: icy crystal rounded pill with gold filigree, snow on the top edge, a small fir sprig on the left end, EMPTY inside.
C) Bar fill about 860x52, seamless horizontally, glowing cyan-blue.
D) Village milestone marker about 72x96: a small gift on a gold pin. 3 copies: locked (grey), reachable (glowing gold), claimed (green with a check-mark symbol).
```

## 5. tree_frames.png
```
Art style: polished 2D mobile-game UI art, clean bold outlines, glossy highlights, winter Christmas theme. Palette: ice blue #6FD3FF, white, gold #F2C14E, red #D62828, pine green #2E7D32.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks. Flat solid magenta background #FF00FF, and the round hole in the CENTER of each frame must also be filled with the same flat magenta. At least 40 px of magenta between frames. Crisp edges.

Sprite sheet 1536x1024, round avatar frames about 400x400 each (the inner hole is a circle about 62% of the frame width):
Row 1, frame A "Pine Light": a ring of pine branches wrapped with tiny warm fairy lights, a red bow at the bottom, a little snow on the top branches.
Row 1, frame B "Wish Star" (the rarest frame): a golden ring with ice crystals, a big golden star at the top with light rays, small gift boxes and holly at the bottom, magic sparkles around.
Row 2: FOUR more copies of frame B side by side where ONLY the sparkles and the star's light rays change position slightly (animation frames for a 4-frame shimmer loop). Everything else identical.
```

## 6. tree_side_ui.png
```
Art style: polished 2D mobile-game UI kit, clean bold outlines, soft gradients, glossy highlights. Winter Christmas: icy blue crystal panels, thin gold filigree, snow caps, holly. Palette: navy #0B2A5B, ice blue #6FD3FF, white, gold #F2C14E, red #D62828, pine green #2E7D32.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks. Flat solid magenta background #FF00FF (no magenta inside objects). Every element separate, at least 40 px of magenta between elements. Crisp edges.

Sprite sheet 2048x1536:
A) Side tab button about 220x90: icy pill with a gold edge and an EMPTY round 64x64 socket on the left for an icon, empty space for text. 2 copies: active (warm gold glow), inactive (dim blue).
B) Five small tab icons about 64x64 each: a golden ticket with a star (pass), a stack of ice crystals with a plus sign (buy water), a hand plucking a star (wish exchange), a podium with a star (ranking), two hands sharing a water drop (help a friend).
C) Season pass card about 520x300: premium gold-and-red card with a fir tree and star emblem on the left, a ribbon corner, EMPTY right side for text. 2 copies: locked (slightly darker) and owned (bright with a shining edge).
D) Buy-water card about 420x220: icy card split in two halves, each half with an EMPTY round 72x72 socket at the top for a currency icon (the game puts diamond / gold coin icons), and an empty price ribbon at the bottom of each half.
E) Reward result popup frame about 900x620: icy crystal rounded dialog, gold filigree, snow on the top edge, a fir sprig with a small star at the top center, EMPTY inside.
F) Wide gold button about 420x120, EMPTY (the game writes the label), and a small square checkbox 56x56 in 2 copies: unchecked and checked (gold check symbol).
```

## 7. tree_starshop.png
```
Art style: polished 2D mobile-game UI kit, clean outlines, glossy highlights, winter night magic theme. Palette: navy #0B2A5B, ice blue #6FD3FF, white, gold #F2C14E, red #D62828.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks. Flat solid magenta background #FF00FF (no magenta inside objects). Every element separate, at least 40 px of magenta between elements. Crisp edges.

Sprite sheet 1536x1024:
A) Wish Point currency icon about 128x128: a glowing golden wish-star with a soft cyan halo and a tiny trailing sparkle.
B) Exchange card frame about 300x400: icy crystal rounded card, gold holly at the corners, an EMPTY 170x170 well near the top for a reward icon, an empty price ribbon at the bottom. 3 copies: available, sold out (frosted grey with a small padlock symbol), highlighted (gold glow).
C) Panel header ornament about 700x140: a night-sky arc with a few golden stars hanging on threads, EMPTY middle for a title.
D) Small "weekly limit" chip about 140x56: dark navy pill with a thin gold edge, empty.
```

## 8. tree_rank.png
```
Art style: polished 2D mobile-game UI kit, clean outlines, glossy highlights, winter Christmas. Palette: navy #0B2A5B, ice blue #6FD3FF, white, gold #F2C14E, red #D62828, pine green #2E7D32.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks. Flat solid magenta background #FF00FF (no magenta inside objects). Every element separate, at least 40 px of magenta between elements. Crisp edges.

Sprite sheet 2048x1024:
A) Tall leaderboard panel about 900x820: icy crystal rounded panel, gold filigree corners, snow on the top edge, a small golden star finial on top, EMPTY inside.
B) Header ribbon about 820x110: deep pine-green banner with gold scroll ends and light snow, EMPTY.
C) Rank row plate about 860x110: translucent icy blue with a gold hairline edge, an EMPTY round 90x90 avatar socket on the left. 2 copies: normal, and highlighted warm gold (my row).
D) Top-3 badges about 130x130 each: number one = golden star medal, number two = silver snowflake medal, number three = bronze pine-cone medal, each with a short red ribbon tail. (Medals only, no digits.)
E) Plain rank chip about 72x72: icy blue hexagon with a gold rim, EMPTY.
```

## 9. tree_fx.png (nên có — không có thì game dùng hiệu ứng hạt có sẵn)
```
Art style: polished 2D mobile-game VFX sprites, soft glow kept inside each frame, clean shapes. Colors: cyan #6FD3FF, white, gold #F2C14E.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos. Flat solid magenta background #FF00FF. Each effect is ONE horizontal row of equal-size frames, at least 24 px of magenta between frames, rows at least 60 px apart.

Sprite sheet 2048x1536:
Row 1 "pour": 6 frames of 256x256 — a stream of glowing water falling from the top edge, splashing, then settling into small droplets (plays once).
Row 2 "big wish": 8 frames of 256x256 — a small golden star appears in the center, pulses bigger, bursts into a ring of gold and cyan sparkles, then fades out (plays once).
Row 3 "star twinkle": 6 frames of 256x256 — a golden five-point star with rotating light glints and tiny sparkles, seamless loop.
Row 4 "snow puff": 5 frames of 256x256 — a clump of snow sliding off and bursting into fine powder (plays once).
```

## Sau khi có ảnh
Báo "đã có ảnh cây" ⇒ Claude chạy cắt sheet + gỡ nền hồng (`tools/xmas/import_gemini.py`), dựng khung động 909/910
(kiểu `tools/xmas/frame904.py`), ráp màn Cây Thông trong XmasHub, bấm thử Waydroid rồi mới phát gói nóng.

## Duyệt lần 1 (28/11 23:50)
- DÙNG: tree_stages1.png (cây thoáng hơn, dư chỗ treo 12 mốc), tree_water_ui.png, tree_ornaments.png, tree_frames.png,
  thanh + mốc làng của tree_scene1.png, tree_fx.png (cắt trong viền xanh; "big wish" chỉ dùng 6 khung đầu).
- LÀM LẠI: nền làng (cả 2 bản có sẵn một cây giữa quảng trường ⇒ chồng 2 cây) ⇒ tree_scene_bg.png;
  tree_side_ui / tree_starshop / tree_rank: chữ "EMPTY", "SEASON PASS CARD", "A) B)", "64x64" in VÀO trong món + nét phẳng kiểu vector
  khác hẳn bộ cây/bình tưới ⇒ làm lại (tên file thêm _v2).
