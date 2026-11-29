# Prompt Gemini — bộ ảnh Giáng Sinh 2026 (J364)
Cách dùng: dán STYLE (mục 0) + prompt từng ảnh. Mỗi ảnh = MỘT sprite sheet các thành phần rời, cách nhau ≥ 24 px nền #FF00FF. Sau khi có ảnh: `tools/xmas/slice_sheet.py` (đề xuất ở PLAN.md mục 7) tách theo thành phần + gỡ viền hồng. Mẫu phong cách (người dùng đã duyệt): `~/Pictures/hinh_anh_bxh/03a2c65e-…webp` (bảng 5 hạng) và `work/client/res/leaderboard/rw_frame.png` (khung băng + chuông + người tuyết). Đừng chép nguyên ảnh `hinh_goc_cua_game_ngta_tham_khao_not_copy.jpeg`.
Kích thước là KÍCH THƯỚC SHEET xuất ra; hãy yêu cầu Gemini xuất đúng tỉ lệ (nếu lệch, cắt/đặt lại bằng script, vì Gemini thường không tuân px tuyệt đối — ghi tỉ lệ và kích thước từng thành phần để script resize).

## 0. STYLE (dán đầu mọi prompt)
```
Art style: polished 2D mobile-game UI art, anime ninja fantasy, clean bold outlines, soft gradient shading, glossy highlights. Winter Christmas theme: icy blue crystal frames with gold filigree trim, snow caps on top edges, small icicles, red-gold bows and bells, tiny holly leaves, pine branches, wrapped gift boxes, subtle snowflakes. Palette: deep navy #0B2A5B, ice blue #6FD3FF, white #FFFFFF, warm gold #F2C14E, Christmas red #D62828, pine green #2E7D32. Same look as a high-end gacha game (Naruto-like mobile RPG) UI kit.
STRICT RULES: absolutely NO text, NO letters, NO numbers, NO logos, NO watermarks anywhere in the image. Flat solid magenta background #FF00FF (pure, no gradient, no shadow on background, no magenta used inside any object). Every element separate, centered in its own cell, at least 24 px of magenta between elements, nothing touching or overlapping. Crisp edges (no soft glow bleeding into the background; put glow inside the object). Front view, no perspective.
```

## 1. Hub chính "Mùa Tuyết Trắng" (khung màn sự kiện) — sheet 2048x1536
```
[STYLE] Sprite sheet 2048x1536 px, magenta #FF00FF background. Elements:
A) Main panel frame 1080x650: ornate icy-blue crystal frame with gold filigree, snow on the top edge, red bow with two golden bells on the top-left corner, crystal crown ornament at top center, small fir tree and snowman bottom corners, gift boxes bottom-right. The inside of the frame is EMPTY deep navy translucent panel with a faint snowflake pattern (no content). Left tab column area left empty.
B) Vertical tab button, 3 states side by side (normal, selected glowing gold, disabled grey-blue), each 220x72, icy bar with gold edge, empty (no icon).
C) Title ribbon banner 640x120: red satin ribbon with gold trim, curled ends, completely empty.
D) Close button 96x96: round red button with gold ring and ice crystals, an X symbol (symbol only, not a letter) — 2 states (normal, pressed darker).
E) Scrolling list row background 900x96, 3 variants: blue, gold (highlight), green (claimed); each with an empty square slot at left (88x88) and empty bar at right.
F) Divider line 800x16 ice and gold, snowflake in the middle.
```

## 2. Lịch Tuyết Rơi (Advent) — sheet 2048x1536
```
[STYLE] Sprite sheet 2048x1536, magenta bg. Advent calendar day tiles, each 160x160, EMPTY of numbers (numbers are drawn by the game):
A) 3 states in a row: locked (frosted ice, dark window, padlock-free, dull blue), available today (golden glowing frame, lit warm window, pulsing sparkle), claimed (green tint with a gold check mark symbol and a small open gift).
B) Same 3 states as a big finale tile 280x280 for day 14 (Dec 25): large golden-framed window with a glowing snowflake frame prize shining inside, ribbons and holly.
C) Small tile 160x160 'New Year' variant: navy night window with fireworks starburst, 3 states as above.
D) Calendar background strip 1000x260: snowy village rooftops at night with warm lit windows, falling snow, aurora, no characters, no text.
E) Gift icon states: closed gift box 96x96 red ribbon; open gift 96x96 with light rays.
```

## 3. Icon tiền tệ & vật phẩm — sheet 1536x1024, mỗi icon 128x128 (xuất kèm bản 64x64 nếu được)
```
[STYLE] Sprite sheet 1536x1024, magenta bg, grid of icons each fitting 128x128, thick outline, same lighting from top-left, readable at 48 px.
1 Red Christmas stocking with white fur cuff and a candy cane peeking out (currency "Tất").
2 Chocolate gift bar wrapped in red-gold foil with a small bow (ticket "Chocolate").
3 Firework rocket (red body gold tip) with spark trail (currency "Pháo").
4 Cracked golden Christmas bell shard (a jagged piece of a gold bell) — "Bell shard".
5 Whole golden bell with red bow, ice crystals (final prize preview).
6 Wrapped gift box, red with gold ribbon (event gift box, closed).
7 Wrapped gift box, blue with silver ribbon (alt).
8 Snowflake crystal medal (generic event token).
9 Santa-hat for a ninja (item icon).
10 Candy cane crossed with a kunai.
11 Small pine wreath with bow.
12 Mini frame preview square 128x128: empty icy avatar frame.
```

## 4. Tiệm Tất (Shop) — sheet 2048x1280
```
[STYLE] Sprite sheet 2048x1280, magenta bg:
A) Item card frame 220x300 with 3 states (normal, limited-sold-out greyed with frost overlay, featured golden glow), icy border, empty slot for icon (160x160) at top, empty price pill area at bottom.
B) Price pill 180x48: dark navy capsule with gold rim, empty, with a small empty circle at left for the currency icon.
C) Buy button 200x72, 3 states (green normal, pressed darker, disabled grey-blue), glossy, empty.
D) 'Sold out' frost stamp overlay 220x300 semi-transparent ice crystals only (no text), flat white-blue ice, transparent-looking via white at low density.
E) Shop background 1000x560 cozy snowy wooden shop interior, shelves with wrapped gifts and lanterns, warm light, no characters, no text.
F) Santa-ninja mascot 420x560: chibi anime ninja boy in red Santa-style ninja suit with white fur, gold headband, carrying a big sack, friendly smile, standing pose, magenta bg, clean outline (for shop NPC).
```

## 5. Hộp Quà Chuông (Gacha) — sheet 2560x1536
```
[STYLE] Sprite sheet 2560x1536, magenta bg:
A) Gift-box open animation, 10 frames in a row, each 256x256: closed red gift with gold bow -> shakes (frame 2 tilt left, 3 tilt right) -> lid pops (4-5) -> golden light burst (6-7) -> sparkles and ribbon fly out (8-9) -> empty open box with fading glow (10). Same centered position per frame.
B) Giant golden Christmas bell 600x600 hanging from a pine wreath, with ice crystals and red bow, in 3 states: broken into silhouette outline with 30 empty puzzle slots (state 1, dim), half repaired (state 2), fully repaired shining (state 3).
C) Machine/stage background 1000x560: snowy clearing at night with a decorated tree, wrapped gifts piled on the ground, aurora, no text.
D) Open-1 button 240x84 and Open-10 button 240x84 with a gift icon, empty of text, normal+pressed.
E) Rarity glow rings 192x192 (gold, purple, blue, green): empty circular halos to put behind result icons.
F) Result card frame 200x240, 4 rarity colours, empty slot.
```

## 6. Băng Vương Noel — boss chung — sheet 2560x1536
```
[STYLE] Sprite sheet 2560x1536, magenta bg:
A) Boss portrait art 640x800: "Frost King Haku" — elegant anime ninja with long dark hair, ice-mask half-broken, wearing a tattered red Santa hat, ice crystal armor with gold trim, swirling blizzard, menacing but handsome, three-quarter bust, no text.
B) Boss splash banner 1100x320 wide: same character in dynamic pose over a snowy village night, aurora, red-gold ornaments.
C) Shared progress bar: frame 900x72 (empty icy trough with gold caps), fill strip 880x48 (gradient ice blue to gold with sparkle, tileable horizontally), 
D) Milestone markers, each 96x96, 2 states: locked (dark frosted gift) and unlocked (gold glowing gift with rays), 3 variants small/medium/large (80/96/128).
E) Damage-rank row backgrounds 760x80 blue/gold/silver/bronze, empty.
F) Status icons 64x64: sword, snowflake shield, heart, ninja hat, key (iron key with ice).
G) Santa hat overlay 256x256 (red hat with white fur and pom-pom, slightly tilted) for putting on boss heads.
```

## 7. Đua Tuyết (BXH) — sheet 2560x1536
```
[STYLE] Sprite sheet 2560x1536, magenta bg:
A) Dynamic avatar frame "Santa Snow King" 560x560: crystal blue frame with gold trim, red Santa-hat sitting on the top-right corner, snowflakes, wings of ice at both sides, empty square transparent-looking centre to place an avatar (the centre must be solid magenta so the game can cut it). Bigger, richer than the existing rw_frame (same family as ~/Pictures/hinh_anh_bxh frame, add the hat).
B) Dynamic avatar frame "Midnight Bell" 560x560 (prize of the bell gacha): deep midnight blue and gold, a large golden bell with red bow at top center, stars, holly, empty centre magenta.
C) Rank medals 128x128, 5 variants (gold, silver, bronze, blue, purple) — wing-shaped medal ornaments, empty centre (number is drawn by the game).
D) Milestone gift chests 160x160 (blue, green, red, gold) closed + open (8 images).
E) Weekly header ribbon 700x110 and countdown pill 320x56, empty.
F) Row background 900x84 for 'me' (highlight) and 'normal'.
```

## 8. Nạp Mùa Lễ + Đêm Thánh — sheet 2048x1280
```
[STYLE] Sprite sheet 2048x1280, magenta bg:
A) Recharge tier card 280x380 with 4 progression looks (bronze, silver, gold, platinum ice), top empty circle for tier symbol, stacked empty slots for 3-4 rewards (80x80 each), ribbon on top (empty).
B) Progress bar 700x40 frame + fill (ice-blue gold gradient).
C) Holy Night 24/12 popup background 1000x600: moonlit snowy village, church-like temple, a sleigh pulled by reindeer silhouette crossing the moon, stars, warm lights, no text, with soft vignette.
D) Claim button 220x76 (golden, normal/pressed/disabled), empty.
```

## 9. Năm Mới (Pháo) — sheet 2048x1280
```
[STYLE] Sprite sheet 2048x1280, magenta bg:
A) Fireworks burst effect, 8 frames each 256x256: dot -> small starburst -> large peony (red/gold) -> trails falling -> fading sparks (centered, same position).
B) 3 more fireworks colour variants as single frames 256x256 (blue-white, gold, green-red).
C) Countdown clock frame 480x160 night-blue with gold, empty.
D) Rocket launch trail strip 128x512 (vertical).
```

## 10. Hiệu ứng chung
```
[STYLE] Sprite sheet 2048x1024, magenta bg. Particle/animation frames, NO background glow bleeding:
A) Snowflake particles: 12 variants 64x64 (6 crystal types, 3 sizes), pure white with soft blue core.
B) Sparkle twinkle sequence 8 frames 128x128 (4-point star grows then fades), gold and white versions.
C) Gift-claim burst 10 frames 256x256: gold ring expands, confetti (red, gold, green, blue pieces).
D) Frost-edge vignette 1280x720 (corners only: icy frost creeping in from the 4 corners, centre fully magenta).
E) Light beam / god-ray 256x512, vertical, white-gold, soft edges.
F) Falling gift-confetti strip 512x128.
G) Bell ring shockwave 6 frames 192x192 (concentric gold arcs).
```

## 11. Icon & banner phát hành
```
[STYLE] Sprite sheet 2048x1024, magenta bg:
A) Village entrance button icon 128x128: snowy Christmas tree with star and small gifts, round icy rim; also a 'new' glowing variant with sparkles.
B) Activity-list tab icons 96x96: gift box, bell, snowflake, stocking (4).
C) Teaser banner 1280x360: night snowy village, giant moon, Santa-ninja silhouette on rooftop with sack, falling snow, red-gold garlands, leaves a big EMPTY dark-blue ribbon area in the centre for the game to write a title. No text.
D) Notice chip 360x56: small ice-blue capsule with a gold snowflake at left, empty.
```

## Quy ước ghi nhận sau khi có ảnh
Đặt vào `work/client/res/xmas/<tên>.png` (cùng cây `res/season/xmas/` đã có); khung avatar: bám đúng quy trình `LbReward.CFG` (ảnh 560x560, tâm trong suốt). Chạy kiểm: không còn pixel hồng (R>200,G<80,B>200) trong ảnh đã tách. Khuyến nghị thêm vào PLAN: 2 ảnh khung + 1 hub đầu tiên (mục 1, 7A/B) trước — đúng thứ tự làm 4.1/4.5.

## v2 (22/11)
**Khung ĐỘNG "Băng Vương" 904** — "Square avatar frame 560x560 PNG, transparent center circle 360px. Theme: ice king, jagged translucent blue ice crystals forming a crown at the top, frost-white snowflakes, thin gold filigree edging, small red holly berries at the bottom corners. Anime mobile-game style, clean cel shading, crisp edges, no text. Also output 8 animation frames: light shimmer sweeping clockwise across the ice + 3 snowflakes drifting down, loop seamless, same canvas."
**Thẻ skin "Haku – Đêm Tuyết"** — "Vertical character card 512x768, anime ninja youth with long dark hair and a white-and-red winter hunter mask pushed to the side, wearing a white fur-trimmed winter haori with ice-blue patterns, ice senbon needles floating around, snowy pine forest at night with warm lantern bokeh. Dynamic 3/4 pose, mobile gacha card style, rim light cold blue, no text, no logos. Original design — do not reproduce any existing franchise character."
**Vòng Quay Giáng Sinh (nền + kim)** — "Circular prize wheel 720x720 PNG transparent outside, 10 equal segments alternating deep red and ice white with gold dividers, candy-cane outer rim with small glowing bulbs, center hub = golden bell with a ribbon. Separate PNG: pointer shaped like an icicle with a red bow. Flat anime game UI, no text in segments."
**Biểu tượng Duyên "Bộ Giáng Sinh"/"Bộ Băng Vương"** — "Two 128x128 badge icons: (a) a pair of crossed snowflake frames tied with a red ribbon, warm; (b) ice crown over two frames, cold blue with gold. Game UI icon style, thick outline, transparent bg."

## v3 (22/11) — BỘ ẢNH MÀN LỄ HỘI (thay ảnh tạm trong client/res/xmas/, GIỮ ĐÚNG TÊN FILE + KÍCH THƯỚC)
**Câu phong cách dán vào ĐẦU mọi prompt:**
"Mobile anime ninja game UI art, bright saturated cartoon style, thick clean outlines, cel shading, ornate golden swirl-cloud ornaments, Christmas winter theme (snow, holly, red ribbons, golden bells, pine), warm lantern glow against deep blue night. Original design, no logos, no text, no watermark."
Ghi chú chung: PNG nền TRONG SUỐT (trừ ảnh nền), không có chữ (chữ do game vẽ ⇒ đổi ngôn ngữ được), tạo xong gửi file, mình thu về đúng cỡ.

| # | File | Cỡ (px) | Prompt (sau câu phong cách) |
|---|---|---|---|
| 1 | `hub_bg.jpg` | 1024×576 (16:9) | "Wide background of a snowy ninja village at night: wooden houses with snow-covered roofs, red paper lanterns, a big decorated Christmas tree glowing in the right-center, falling snow, distant mountains. Left 20% of the image darker and calm (UI tabs sit there), center area softly blurred and less detailed (content panel sits there)." |
| 2 | `title_banner.png` | 640×120 | "Horizontal title banner: wide red silk ribbon with golden swirl-cloud ends on both sides, snow piled on top edge, holly leaves and two small golden bells at the ends. Empty smooth center for text." |
| 3 | `panel9.png` | 300×200 | "Rectangular content panel, deep navy blue translucent glass interior, ornate gold border 8px with small ice crystals at the four corners, subtle snowflake pattern inside. Corners decorated, edges plain and uniform (will be 9-slice stretched)." |
| 4 | `tab_on.png` / `tab_off.png` | 180×58 mỗi ảnh | ON: "Glossy red lacquer tab button, gold rim, small snow cap on top-left, soft warm glow." OFF: "Same tab shape in muted dark blue with thin silver rim, no glow." |
| 5 | `btn_red.png` / `btn_gold.png` / `btn_gray.png` | 220×64 mỗi ảnh | "Rounded game button, glossy, gold rim, tiny snow on the top edge" — bản ĐỎ (nút chính), bản VÀNG (nhận/mua, nổi bật nhất), bản XÁM (khoá). |
| 6 | `cell_lock.png` / `cell_ready.png` / `cell_done.png` | 120×140 mỗi ảnh | "Advent calendar card shaped like a small wooden window with a red ribbon header band at the top." LOCK: "closed shutters, frosted, cool grey-blue." READY: "shutters open, warm golden light spilling out, sparkles." DONE: "opened, dim, a small green check ribbon." |
| 7 | `cell_big_lock.png` / `cell_big_ready.png` / `cell_big_done.png` | 120×140 | Như #6 nhưng "grander: golden frame, big bow on top, glowing star" (ô ngày 7 và 14). |
| 8 | `showcase.png` | 360×300 | "Display pedestal for a prize: round snowy stone pedestal with gold trim, rays of golden light behind it, sparkles, empty space above the pedestal for the prize item." |
| 9 | `rays.png` | 256×256 | "Radial golden light rays burst, soft edges, transparent background (will rotate behind prizes)." |
| 10 | `mascot.png` | 300×400 | "Chibi ninja girl in a red-and-white Santa outfit with a headband, cheerful, holding a gift box, standing in snow. Original character, full body, transparent background." |
| 11 | `pack_red.png` / `pack_green.png` / `pack_blue.png` / `pack_gold.png` | 186×220 mỗi ảnh | "Vertical shop card frame for a gift pack: gift-wrap pattern background, ribbon top header area, gold border; color variant red / green / blue / gold (gold = premium, extra ornate)." |
| 12 | `icon_lang.png` | 100×100 | "Round village event icon: snow globe with a tiny Christmas tree and gift inside, red bow on top, gold rim." |
| 13 | `cur_sock.png` / `cur_choco.png` | 80×80 | "Item icon: red Christmas stocking with white fur cuff" / "Item icon: chocolate bar in festive gold-and-red wrapper." |
| 14 | `bar_bg.png` / `bar_fill.png` | 600×30 | BG: "Empty progress bar track, dark navy with gold rim." FILL: "Progress bar fill, candy-cane red and white diagonal stripes, glossy." |

Ưu tiên nếu làm từng đợt: 1 → 3 → 5 → 6/7 → 8/9 → 11 → còn lại.
Sau khi có ảnh, mình làm luôn lớp A: ô trưng bày quà đỉnh mỗi tab, tia sáng xoay, nút nháy, lịch xen kẽ quà, bớt chữ.

## V5. Cây Thông Ước Nguyện (J425, xem V5_CAY_THONG.md) — dán STYLE mục 0 trước mỗi prompt
### V5-1. Cây 4 giai đoạn — sheet 2048x2048 (4 ô 1024x1024, mỗi cây đứng giữa ô, gốc cây cùng một đường chân)
```
[STYLE] Sprite sheet 2048x2048 px, magenta #FF00FF background, 4 cells of 1024x1024 in a 2x2 grid, one Christmas fir tree per cell, all trees share the SAME trunk base position (bottom center, 80 px above cell bottom) so they can swap in place:
A) Stage 1 sapling: small young fir about 45% cell height, light snow on branches, tiny wooden bucket base, no decorations.
B) Stage 2: medium fir about 65% height, thicker snow caps, a single warm-yellow string of fairy lights spiralling, small red bow on top.
C) Stage 3: full fir about 82% height, two strings of glowing lights, red-gold bows, a few hanging glass baubles, small gift boxes at the base.
D) Stage 4 grand tree about 95% height: lush, snow-capped tiers, many glowing lights, big golden five-point star on top with soft light rays, gold ribbon garland, a pile of wrapped gifts and a small snowy lantern at the base, faint magical sparkles around it.
Leave EMPTY space on branches (no baubles) at these approximate spots on stage 3-4 for the game to hang reward icons: 12 evenly spread pockets across the tiers. No characters, no text.
```
### V5-2. Bình tưới + nút — sheet 1536x1024
```
[STYLE] Sprite sheet 1536x1024, magenta bg. Elements separated by ≥24 px:
A) Watering can 512x360, emerald green enamel with gold trim, holly and red berries on the body, red satin bow on the handle, snow on the lid, facing left (spout on the left), 2 states: normal and glowing (gold outer glow).
B) Same can tilted 35° pouring (spout down-left), for the pour animation.
C) Round action button 200x200, icy blue with gold ring and a water-drop symbol inside (symbol only), 3 states: normal, pressed (darker), disabled (grey-blue).
D) Small pill button 260x84 icy blue with gold edge, empty (game writes x1 / x10 / Max), 3 states as above.
E) Water drop sprite 48x64 light cyan with white highlight, and a soft splash ring 128x64.
```
### V5-3. Quà treo cây (icon 128x128) — sheet 1536x1024
```
[STYLE] Sprite sheet 1536x1024, magenta bg, 12 hanging ornament icons 128x128 each with a short gold hook/string at the top so they look hung on a branch: red glass bauble, gold bauble, blue ice bauble, candy cane, small gift box red, small gift box green, gingerbread star, silver bell, golden bell, snowflake crystal, tiny lantern, small red sock (Christmas stocking). Each also in a "locked" variant: same shape but frosted semi-transparent grey-blue (put locked row below the normal row).
```
### V5-4. Thanh Cây Làng + khung — sheet 2048x1024
```
[STYLE] Sprite sheet 2048x1024, magenta bg:
A) Community progress bar frame 900x110: icy crystal rounded pill frame with gold filigree, snow on top edge, small fir sprig on the left end, EMPTY inside (game draws the fill).
B) Bar fill 860x56 in 2 colors: cyan-blue glow (this server) and warm gold glow (cross-server race), seamless horizontally.
C) Milestone marker 72x96: small gift on a gold pin, 3 states: locked (grey), reachable (glowing gold), claimed (green check symbol).
D) Server badge 160x160 x3: shield with snowflake, in blue, red, green (for S1/S2/S3 race), no text.
E) Panel background 1280x720: night snowy Konoha-style village square, warm lit windows, soft aurora, empty centre for the tree, no characters.
```
### V5-5. Khung avatar — sheet 1024x512
```
[STYLE] Sprite sheet 1024x512, magenta bg, two round avatar frames 400x400 each, centre fully transparent-ready (fill the centre with magenta):
A) "Đèn Thông" frame: ring of pine branches with tiny warm fairy lights and a red bow at the bottom.
B) "Sao Ước Nguyện" (final, animated in game): golden ring with snow crystals, big golden star at top with rays, small gift boxes and holly at bottom, magical sparkles; deliver also 3 extra copies with the sparkles in different positions (for a 4-frame loop) in a row below.
```

### V5-6. BXH "Người Ước Nguyện" — sheet 2048x1024 (dán [STYLE] trước)
```
[STYLE] Sprite sheet 2048x1024, magenta bg, elements ≥24 px apart:
A) Leaderboard panel frame 980x840: tall icy-crystal rounded panel, gold filigree corners, snow on top edge, a small golden star finial centered on the top; EMPTY inside (game lists rows). A separate header ribbon 900x120 (deep pine-green banner with gold scroll ends, snow dusting) empty for a title.
B) Rank row plate 900x120, icy translucent blue with gold hairline edge, left end has an empty 96x96 round socket for an avatar; 2 variants: normal, and "my row" highlighted warm gold.
C) Top-3 rank badges 140x140 each: #1 golden star medal, #2 silver snowflake medal, #3 bronze pine-cone medal, each with a small red ribbon tail.
D) Generic rank number chip 72x72 hexagon, icy blue with gold rim, empty (game writes the number).
E) Small guild crest frame 120x120 and cross-server rank pennant 120x160 (blue/red/green trio), no text.
```
### V5-7. "Hái Sao Ước" (quầy đổi hậu-max) + tiền Điểm Ước — sheet 1536x1024
```
[STYLE] Sprite sheet 1536x1024, magenta bg:
A) Wish-Point currency icon 128x128: a glowing golden wish-star with a soft cyan halo and a tiny trailing sparkle.
B) Exchange card frame 320x420, icy-crystal rounded card, gold corner holly, a 180x180 empty well near the top for a reward icon, a small price ribbon at the bottom (empty), 3 states: available, sold-out (frosted grey + subtle lock), highlighted (gold glow).
C) "Pity / guarantee" meter 520x64: horizontal icy tube with gold ticks, fills warm gold, a star cap on the right end (empty inside for game fill).
D) Big round "Hái" (harvest) button 220x220 icy blue, gold ring, a hand-plucking-star glyph, states normal/pressed/disabled.
```
### V5-8. Trang trí cây CÁ NHÂN (bộ sưu tập, khác quà thưởng) — sheet 1536x1536
```
[STYLE] Sprite sheet 1536x1536, magenta bg, 16 collectible decoration icons 192x192, each a PREMIUM ornament the player hangs on their own tree (no hook needed, they will be placed): frosted-blue snow-crystal, aurora ribbon, golden star-dust orb, candy-swirl bauble, mini snowman charm, ice-lantern, tiny sled, holly cluster, red velvet bow, silver icicle string, glowing acorn-bell, frozen rose, paper crane (origami, Naruto nod) in white-gold, tiny Hokage-hat ornament in red-white, pine-cone light, shooting-star trail. Clean icon style, soft rim light, consistent 3/4 top-down angle. Add a thin gold selection ring version of one on the far corner as a UI example.
```
### V5-9. HOẠT ẢNH (animation frame sheets) — mỗi hiệu ứng 1 hàng frame
```
[STYLE] Each as a horizontal sprite strip, magenta bg, frames equal size, play left→right, seamless loop unless noted:
A) Tưới nước — 6 frames 256x256: water pouring from an off-frame spout, stream + splash growing then settling; cyan water, white highlights. (one-shot, not loop)
B) Mốc "Điều Ước Lớn" bùng sáng — 8 frames 512x512: a wish-star forms at center, pulses, bursts into a radial shower of gold-cyan sparkles + a soft ring wave, then fades. (one-shot)
C) Tuyết rơi khỏi cành — 5 frames 256x256: a clump of snow slides off a branch and puffs into powder at the bottom. (one-shot)
D) Đèn cây sáng dần — 4 frames 1024x256 strip of a light garland lighting up warm-yellow bulb by bulb, then a gentle glow pulse. (loop the last glow)
E) Sao trên ngọn lấp lánh — 6 frames 256x256: the top golden star twinkles with rotating ray glints + tiny sparkles. (seamless loop)
F) Nền cực quang — 4 frames 1024x512: soft green-cyan aurora waves drifting across a night sky, very subtle, seamless loop.
```
### V5-10. Chrome UI (tab, chuỗi đăng nhập, điều ước tuần, mảnh skin, popup, nút bỏ hoạt ảnh) — sheet 2048x1024
```
[STYLE] Sprite sheet 2048x1024, magenta bg, ≥24 px apart:
A) Hub tab button 300x110 "Cây Ước Nguyện": icy pill with a small fir+star glyph on the left, EMPTY for text, states: active (gold glow), inactive (dim blue).
B) Login-streak calendar strip 1400x200: 7 day-cells icy squares with gold edges, each empty 96x96 reward well + a tiny flame/streak icon; day-cells states claimed(green check)/today(gold glow)/locked(grey).
C) Weekly-wish banner 1000x180: pine-green ribbon banner with a rotating-star emblem on the left, snow dusting, empty centre for text.
D) Skin-shard icon 128x128: a glowing Noel-themed character silhouette shard (a torn glowing card piece with a snowflake + star), cyan-gold, premium feel. Plus a full "skin card" frame 360x480 empty inside for the game to show the hero art.
E) Reward result popup frame 900x620: icy-crystal rounded dialog, gold filigree, snow on top, a fir sprig + star at the top centre, EMPTY inside; plus a 420x120 gold "Nhận" button and a small square "Bỏ hoạt ảnh" checkbox (unchecked/checked) with an empty label area.
```
### Ghi chú giao Gemini (chất lượng + không chép)
- Luôn dán [STYLE] (mục 0) trước mỗi prompt; nhấn "băng-xanh pha vàng, ánh đèn ấm, viền vàng mảnh, nền magenta #FF00FF để tách nền".
- KHÔNG mô tả theo bố cục/màu của Shinobi hay Naruto Đại Chiến; đây là bộ MỚI (origami hạc giấy, nón Hokage, cực quang là nét riêng).
- Sheet lớn chia nhiều lần nếu Gemini ra mờ; xuất PNG trong suốt (đã magenta) ≥ gấp đôi kích thước dùng rồi thu nhỏ cho nét.
