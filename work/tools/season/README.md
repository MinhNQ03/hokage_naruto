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

## Prompt Gemini đã dùng (gửi kèm ảnh gốc)
- **Địa hình**: "Edit this game village background image. Keep EXACT same composition, size, shapes, outlines, perspective and every object position. Only repaint it as a winter scene: snow-covered ground and grass, light frost on rocks and trees, cool blue shadows. Same painted anime art style, same colour saturation for non-snow parts. Do not add or remove objects, no text, no watermark. Output same aspect ratio."
- **Công trình**: "Edit this game building sprite. Keep the EXACT silhouette, outline, size and framing; do not move, rotate or crop. Add thick white snow on roofs and ledges, small icicles, frosty tint on walls, keep the same line art and colours elsewhere. Solid flat magenta (#FF00FF) background so I can cut it out. No text, no watermark."
- **Khoá hình (dùng khi IoU < 0.8)**: "The silhouette must match the reference pixel-for-pixel: same width, height, edges and empty areas. Treat the reference alpha as a mask: paint ONLY inside it and keep everything outside it pure magenta. Do not extend the snow beyond the original outline."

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
