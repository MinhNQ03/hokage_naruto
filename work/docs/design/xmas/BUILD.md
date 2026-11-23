# Thi công Lễ Hội Tuyết Trắng (J366+) — cổng chất lượng + lộ trình

## Bài học Huyết Nguyệt (bugs.md dòng 315, STATUS_LOG J279*) ⇒ luật cứng của mùa này
| Lỗi Huyết Nguyệt | Luật J366 |
|---|---|
| Bật trên LIVE trước khi người dùng chơi thử ⇒ "RẤT NHIỀU lỗi, chữ/hình không nhìn được" | `xmas.enabled=0` mặc định. Chỉ bật trên LIVE sau khi người dùng tự chơi bản test (Waydroid/điện thoại) và gật. |
| Chrome xanh nhưng máy thật vỡ (`cc.Menu` trong board scale chết trên JSB, Invalid Native Object) | Không dùng `cc.Menu` cho nút/tab: dùng mẫu nút đã chạy được của CoBossHub (LayerColor + touch listener). Mỗi màn chụp trên WAYDROID ngay khi dựng, không đợi xong hết. |
| Dựng 4 tab một lúc rồi mới test ⇒ lỗi dồn | Mỗi tab xong ⇒ chụp 2 tỉ lệ màn (16:9, 19.5:9) + Waydroid + click kịch bản ⇒ mới làm tab sau. |
| WIP mất vì clone bị xoá trước khi gộp | Commit nhỏ sau mỗi bước, `wt.sh` giữ worktree chưa gộp + chặn trùng mã job. |
| Chữ tràn, ảnh lệch | Mọi nhãn qua hàm co chữ chung (popup kỹ năng J307); nội dung dài thì cuộn; kiểm chữ dài nhất trong dữ liệu. |
| Đầu ninja/ảnh rỗng do sai tên sprite | Hàm ảnh có dự phòng (`#id`, `head_<icon>`, ô trống có viền) + test quét "sprite rỗng". |

## Kiến trúc
- Server: `xmas.js` (logic duy nhất) + `handlers/zzz_xmas.js` + `data/xmas_2026.json` (nội dung) + tunables `xmas.*` (ngày/giá/bật). Lệnh: `XmasInfo` (đọc, một gói đủ vẽ cả Hub), `XmasClaimDay`, `XmasClaimTask`, `XmasShopBuy`, `XmasBuyChoco`, `XmasClaimSpin`; lệnh ghi trả lại toàn bộ info + `got` ⇒ Hub vẽ lại một lần.
- Vòng quay: dùng màn `LotteryView` sẵn có (đã chạy trên máy thật) với `LuckyInfo [4006001]` ⇒ chỉ tab Chocolate. Không chiếm icon vòng quay ở làng.
- Client: `modules/xmas/XmasHub.js` (MỘT màn, 5 tab: Lịch Tuyết · Nhiệm Vụ · Tiệm Tất · Vòng Quay · Bộ Sưu Tập/Duyên), icon vào ở làng chỉ khi `phase != off`. Ảnh `res/xmas/`.

## Lộ trình
| Mốc | Nội dung | Xong khi |
|---|---|---|
| M1 ✅ (e562a547) | Lõi server | t366 48/48, audit không thêm đỏ |
| M2 ✅ | `tools/xmas/sim_economy.py`: 26 người × 23 ngày, 3 kiểu (miễn phí / nạp vừa / cá voi) ⇒ chốt giá Tiệm, tỉ lệ ô, mốc | Người miễn phí chăm đủ Bộ Giáng Sinh ngày ~20; cá voi không lấy hết trong 7 ngày; Tất dư cuối mùa < 15% |
| M3 | Hub client tab Lịch + Nhiệm vụ (ảnh tạm), Waydroid từng tab | click 2 tỉ lệ + Waydroid PASS |
| M4 | Tab Tiệm + Vòng quay + Bộ sưu tập; Duyên 2 bộ (`rows_add friendship`), khung 904 động (ảnh từ Gemini) | như trên + t366 mở rộng |
| M5 | Ảnh thật (Gemini theo GEMINI_PROMPTS.md) thay ảnh tạm, hiệu ứng mở ô/quà | người dùng duyệt ảnh |
| M6 | Đua Tuyết (BXH Tất đã kiếm/tuần, quà thư T2, top ⇒ 904) | t366b |
| M7 | Boss chung Băng Vương (trên nền Huyết Nguyệt đã ổn) — chỉ khi M3–M6 sạch | cổng P3 PLAN |
| Phát hành | hotfix + server, `xmas.enabled=0`; người dùng chơi thử ⇒ bật 12/12 | |

## Kết quả M2 (sim 500 lần/kiểu, số liệu xmas_2026.json bản đầu)
| Kiểu | Đủ Bộ Giáng Sinh | Ngày TB | Lượt quay | Skin (150) | Tất chưa tiêu* | KC tiêu |
|---|---|---|---|---|---|---|
| Miễn phí chăm (95% ngày) | 100% | 14,8 | 32 | 0% | 1.296 | 0 |
| Miễn phí lười (70% ngày) | 89% | 19,1 | 21 | 0% | 571 | 0 |
| Nạp vừa (3 Chocolate KC/ngày) | 100% | 14,7 | 113 | 0% | 1.588 | 3.275 |
| Cá voi | 100% | 14,0 | 398 | 100% (ngày ~9) | 4.330 | 3.450 |
*Tất chưa tiêu = sau khi đổi khung 760 + Chocolate; còn lại để tiêu vào chìa/hồn/đá/Mật Quyển (tổng trần tiệm ≈ 4.300 Tất) ⇒ người miễn phí PHẢI CHỌN món, cá voi gần mua hết — đúng ý đồ.
Nhận xét: Bộ GS bị chặn bởi ô lịch 14 (ngày đăng nhập thứ 14) chứ không bởi Tất ⇒ đúng mục tiêu "chăm là có". Nạp vừa dừng ở ~113–136 lượt (nếu đổi thêm Chocolate bằng Tất) ⇒ sát mốc 150 = động lực nạp thêm nhẹ, không ép. Giữ số liệu bản đầu; xem lại sau khi có dữ liệu VPS thật (thu nhập Tất từ nhiệm vụ phụ thuộc người chơi đánh Đấu trường/Tháp thật).

## Skin Haku Giáng sinh (22/11)
- Trong trận: mô hình RIÊNG `10190s1`/`10191s1` (tools/xmas/skin_recolor.py: đổi màu mảnh QUẦN ÁO xanh→TRẮNG tuyết, đai+nơ tóc→đỏ (khớp ảnh thẻ Gemini; người dùng 22/11 chê áo đỏ) từ bộ hình gốc; skeleton+texture tên riêng ⇒ cache DragonBones không lẫn). Ảnh kiểm: skin_haku_models.jpg.
- Server gửi `skin` (đang mặc) trong hero view khi `skin.enabled=1` (state.withFriendship); client `Hero.getModelId` chỉ dùng ở BaseCharacter + NumUnit (nạp trận) + SkinView. KHÔNG đổi getHeroAwakenIconId (icon đầu >80 chỗ).
- hero_skins.json: Haku skin_id 1 "Haku — Đêm Tuyết", Giới hạn (rarity 4), hp5 atk4 def2 mp_def3 cri1 (=15, ngân sách 15–16).
- Hiệu ứng chiêu: GIỮ băng gốc (đã đúng chủ đề tuyết). Ảnh thẻ/toàn thân/avatar: Gemini đợt 3 (GEMINI_DOT3.txt).
- PHÁT HÀNH 12/12: bật `skin.enabled=1` CÙNG `xmas.enabled=1` (quyết định 22/11: bật hệ thống Skin cho mùa lễ). Trước đó: kiểm số liệu chỉ số skin mặc định trên bản sao DB + Waydroid trận có Haku skin.
