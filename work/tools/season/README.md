# Bộ công cụ MÙA (Giáng sinh / Tết…) cho làng

## Hệ thống là gì
Một lớp trang trí ở làng, bật/tắt từ server, không đổi luật game:
- `client/src/modules/season/SeasonFx.js` — tuyết/cánh hoa rơi 3 lớp (xa/giữa/gần) + gió + hoa tuyết lấp lánh, ảnh phủ làng (`res/season/<tên>_overlay.png`), thay texture công trình/nền và atlas DragonBones bằng bản tuyết (`res/season/<tên>/`).
- Layer z=7 (trên nền làng, dưới HUD), không nhận chạm, tự ẩn khi có popup, tắt mùa ⇒ gỡ sạch + unschedule.

## Công tắc admin (nhóm tunables `season.*`, đi qua RuleVars)
| Khoá | Ý nghĩa |
|---|---|
| `season.theme` | 0 tắt / 1 Giáng sinh / 2 Tết |
| `season.from`, `season.to` | khung ngày `YYYYMMDD`; ngoài khung ⇒ server báo theme 0 |
| `season.density` | số hạt tối đa 0…120 (mặc định 60); chia 40% xa / 35% giữa / 25% gần |
| `season.overlay` | 0/1: ảnh phủ làng + ảnh tuyết công trình (chỉ theme 1 có bộ ảnh) |

## Thêm một mùa mới
1. Tạo thư mục `client/res/season/<tên>/` (+ `<tên>_overlay.png`), thêm vào bảng `SeasonFx.DIRS` (`{1:"xmas", 2:"tet", 3:"<tên>"}`).
2. Thêm nhánh preset hạt trong `makeParticle` (theme 2 = cánh hoa vẽ bằng code, làm mẫu); cho server nhận theme mới (RuleVars `season_theme`, kiểm 0…N ở `install`).
3. Nếu có ảnh công trình: `manifest.json` (`{"<khung gốc>":"<file>.png"}`) + `atlas_list.json` trong thư mục mùa.
4. Chạy lại 3 kịch bản test bên dưới.

## Quy trình tài nguyên (venv: `/tmp/claude-1001/venv/bin/python`, hoặc `work/venv`)
```
python work/tools/season/make_xmas_assets.py   # sheet Gemini nền magenta -> sprite tuyết vừa khít khung gốc (res/season/xmas/*.png + manifest.json)
python work/tools/season/make_xmas_atlas.py    # despill halo hồng + dán ảnh tuyết vào atlas DragonBones (texture_mainscene_*.png + json copy)
python work/tools/season/frost_atlas.py        # phủ băng tự động lên các atlas DragonBones còn lại
```
**Luật IoU ≥ 0.8**: ảnh Gemini phải khớp hình alpha của ảnh gốc (IoU mask ≥ 0.8) mới nhận. Lý do: vùng bấm, đè lớp, neo (anchor) và khung DragonBones dùng đúng kích thước gốc; ảnh lệch hình ⇒ công trình "nhảy" vị trí, hở nền, bấm trượt. Dưới 0.8 ⇒ bỏ, tạo lại bằng prompt khoá hình.

## Prompt Gemini ĐÃ DÙNG THẬT (J339–J342, 19–20/11) — gửi kèm ảnh gốc
Kinh nghiệm: Gemini KHÔNG giữ cỡ canvas (luôn ra ~1376×768/1584×672), KHÔNG giữ nền trong suốt (⇒ xin nền
#FF00FF), có dấu ✦ góc dưới phải, đôi khi TỰ VẼ THÊM công trình không có (J340: nhà tròn tháp — loại vì không
khớp gốc nào). Gửi nhiều sprite một lần được (ra 1 sheet lưới) nhưng dễ lệch hình hơn; sprite khó (cổng, cây,
tượng) gửi riêng. Cỏ phía trước (grass_1/2) luôn lệch hình (IoU 0.6–0.7) — bỏ.
- **Địa hình (nền cỏ/đất/núi)**: "Edit this exact image. It is one transparent layer of a 2D mobile game village
  background. Add a light winter snow cover only: soft white snow patches on top of the grass, the stone path, rock
  edges and cliff tops; snow caps on mountain peaks; keep some green grass visible. Keep the EXACT same canvas size,
  composition, perspective and art style (hand-painted 2D anime cartoon, bright colors). Do NOT move, add or remove
  any object; no buildings, no characters, no text, no UI. Fill everything outside the layer with ONE flat pure
  magenta #FF00FF. Output PNG."
- **Công trình (1 hoặc nhiều sprite)**: "Edit the attached images. Each one is ONE separate sprite from a 2D mobile
  game village (hand-painted anime cartoon style, bright saturated colors, soft lighting from the top-left). Make a
  cozy Christmas winter version of EACH sprite: thick, soft, rounded white snow on roofs, tops and every
  upward-facing surface, slightly overhanging the edges, with light blue shadows; small icicles under roof edges;
  thin snow on ledges, stones, steps, branches and the grass at the base; at most one small festive touch (tiny warm
  lantern OR small wreath), never covering signs, symbols or doors. STRICT: keep EACH sprite exactly the same object —
  same shape, outline, proportions, angle, colors, signs and text; do not redraw, restyle, merge, crop, zoom or
  rotate. Put all sprites into ONE image in a grid in upload order, clear space between them. No text, no logo, no
  watermark, no extra objects. Background: ONE flat pure magenta #FF00FF. Output PNG."
- **Khoá hình (sprite từng bị IoU < 0.8; thêm vào cuối, kèm 1 dòng mô tả riêng của vật)**: "STRICT SHAPE LOCK: the
  outline/silhouette must stay IDENTICAL to the input — same size, position, proportions and angle. Snow may rise
  above the top edges by only a few pixels; never widen, thicken, bend, rotate or move any part. Keep every original
  color, line, pattern and symbol visible where there is no snow." Ví dụ dòng riêng cổng Tranh Bá (lần đầu mất dây):
  "Keep the golden rope/chain with small tassels hanging between the two pillars, and keep the top beam curving
  upward at both ends exactly like the input."
- **Vật DragonBones nhiều mảnh (Cửu Vĩ…)**: KHÔNG dùng Gemini (vẽ lại làm lệch mảnh khi chuyển động) ⇒
  `frost_atlas.py --strength 1.5 --skip tongue,mandible,foot,crus` (1.5 = tuyết rõ; 0.8 trông như viền sáng).

## Giới hạn đã biết
- Đổi mùa chỉ có tác dụng ở LẦN VÀO LÀNG kế tiếp (atlas DragonBones đọc lúc dựng armature).
- Lần vào làng ĐẦU của phiên: chưa có RuleVars ⇒ dùng cờ localStorage `season_snow_atlas` của lần chơi trước để nạp atlas tuyết sớm; máy mới tinh chỉ thấy tuyết từ lần vào làng thứ 2.
- Công trình DragonBones không đổi slot được từ JS (JSB dùng C++): xử lý bằng thay atlas (`make_xmas_atlas.py`) hoặc phủ băng (`frost_atlas.py`).
- Không chạy được qua cập nhật nóng: `ConfigData.json`, file ngôn ngữ — mùa không đụng tới các file này.

## Kịch bản test (slot riêng, vd `bash work/tools/click/env.sh up 64`)
```
node work/tools/click/scenarios/j339_season_click.js   --slot 64 --shots work/tools/reports/J339/shots   # rơi/chạm/popup/tắt + FPS
node work/tools/click/scenarios/j341_snow_village.js   --slot 64 --shots work/tools/reports/J341         # tap 6 công trình bật/tắt + diff khi tắt
node work/tools/click/scenarios/j342_snow_tree_torii.js --slot 64                                        # cây/torii (atlas)
node work/tools/click/scenarios/j343_snow_perf.js      --slot 64 --shots work/tools/reports/J343         # ms/khung có/không tuyết ở density 60/90
```

## Phát hành
Port sang nhánh `rel70` (bản đang chạy), KHÔNG sửa `Game.js`; client JS/ảnh ⇒ cập nhật nóng (`tools/hotfix/make.js` + `deploy/hotfix.sh`); server tunables mới ⇒ `deploy/update.sh` TRƯỚC, rồi mới hotfix. Luôn có bản quay lại (tắt `season.theme`=0 là gỡ ngay ở lần vào làng sau).
