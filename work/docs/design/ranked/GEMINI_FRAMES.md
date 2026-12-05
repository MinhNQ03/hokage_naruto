# Prompt Gemini — khung avatar động Đấu Hạng 911–914

ĐÃ DÙNG (05/12): 4 GIF Gemini ⇒ `tools/ranked/frames_gemini.py` (tách nền, khoá tâm lỗ, ×2 hình, PNG 256 màu). Làm lại khung: tạo GIF mới cùng tên rồi chạy lại script, dán dòng CFG in ra vào `LbReward.CFG` (giữ `tip`). Các bước gốc:

1. Tạo ảnh bằng prompt A bên dưới (nền + lỗ giữa magenta #FF00FF), rồi tạo chuyển động bằng prompt B.
2. Tách nền magenta theo ngưỡng màu và đưa lỗ giữa về tròn trong suốt.
3. Thay `ring()` trong `frames_ranked.py` bằng ảnh đó, resize về `W×H = 232×292`, tâm lỗ `(116,180)`, bán kính trong 64. Giữ shimmer + nhấp nhô để vẫn có chuyển động.
4. Chạy script, dán dòng CFG mới vào `LbReward.CFG`, rồi kiểm bằng web (avatar + mục quà) và Waydroid.

Quy trình (05/12): mỗi khung = prompt A (ảnh tĩnh) ⇒ "tạo video" từ ảnh bằng prompt B ⇒ GIF/MP4 lưu
`~/Pictures/ranked_gemini/khung_<id>_<tên>.gif` ⇒ tách nền magenta theo ngưỡng ⇒ cắt khung W×H 232×292 ⇒ sheet như trên.

Luật chung A (dán cuối mọi prompt ảnh):
> Mobile game UI asset: an ornate circular AVATAR FRAME for an anime ninja game. Portrait 4:5 canvas. The ring sits in the lower 75% of the canvas; a crest/emblem ornament rises above the top of the ring. The CENTER of the ring is a perfectly round EMPTY hole (about 55% of the ring's outer diameter) filled with flat solid magenta #FF00FF. The whole background is flat solid magenta #FF00FF. No magenta or pink anywhere in the artwork itself. Perfect left-right symmetry. Premium 3D metallic rendering, crisp edges, strong rim light, rich detail readable at small size (80px). No text, no letters, no numbers, no characters, no faces, no watermark.

Luật chung B (dán cuối mọi prompt chuyển động):
> Animate this exact image as a seamless 2-second loop. Keep the frame, its shape, position and the magenta #FF00FF background and hole completely static and unchanged; only add effects ON the ring and ornament. No camera movement, no zoom, no new objects entering the hole.

| tệp | A (ảnh) | B (chuyển động) |
|---|---|---|
| khung_911_truyen_thuyet.gif | A legendary blazing ring forged from molten gold and crimson lava-glass, carved with swirling wind and flame patterns, ten ruby studs evenly spaced around the band, a towering phoenix-flame crest above the ring with the silhouette of a nine-tailed fox made of fire, tiny floating embers. | Flames on the crest flicker and rise, embers drift upward, a bright golden light sweeps around the ring clockwise once per loop, rubies pulse softly in sequence. |
| khung_912_kage.gif | A commanding ring of deep lacquered vermilion red with thick polished gold trim, engraved hexagonal seal patterns, amber gemstone studs, above the ring a large Kage-style wide conical hat emblem in gold and red with two crossed kunai behind it and a flowing red cloth ribbon. | The ribbon flutters gently, a golden shine slides across the hat and kunai, amber studs glow one after another around the ring, faint red smoke wisps curl at the edges. |
| khung_913_de_nhat_nhan_gia.gif | The most luxurious frame of the set: a royal violet and gold ring with a starfield inlaid inside the band, diamond and amethyst studs, a radiant golden sunburst crest above the ring crowned with a floating three-star crown, purple lightning wisps wrapping the ring, a halo of light behind the crest. | Purple lightning crackles around the ring, stars inside the band twinkle, the floating crown bobs slightly with a sparkle on each star, the halo pulses, a brilliant white glint sweeps the gold once per loop. |
| khung_914_vo_dich_giai_tuan.gif | An icy champion ring of glacier-blue crystal and polished silver, frost crystals growing on the band, sapphire studs, above the ring a silver laurel-wreath champion emblem with two crossed katana behind it and a small trophy cup in the centre. | Snowflakes and frost sparkles drift around, a cold white shine sweeps across the silver, frost crystals shimmer, sapphires pulse softly. |

Sau khi có ảnh, so với khung 905–910 cùng cỡ ở mục quà (ảnh mini 74 px) để chắc vẫn đọc được ở cỡ nhỏ.
