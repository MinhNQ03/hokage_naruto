# Báo cáo QA — bản test local Shinobi Saga

Phạm vi: client web (cocos2d-html5 3.12) + mock backend trong `work/`. Một server local, mọi tài khoản dùng chung hồ sơ Admin.

## Cách đã kiểm tra

| Kiểm tra | Công cụ | Kết quả |
|---|---|---|
| Lệnh client gửi và trường dữ liệu đọc | `tools/scan_commands.py`, `check_paths.js` | 239/239 lệnh có handler; còn thiếu trường chỉ ở các lệnh cần replay trận |
| Lệnh gửi qua `this.request(...)` (ngoài `Command.js`) | grep | 6 lệnh tùy biến, đã có handler (Battle Pass, Guild) |
| Mọi handler chịu tham số rỗng/sai | gọi 248 handler với `undefined`, `[]`, `[1]`, `[1,1]` | 1 handler lỗi, đã sửa; `index.js` bắt lỗi, không sập server |
| Bấm từng nút main scene + nút trong popup | `tools/sweep_deep.js` | 20 nút chính, 78 nút popup, 0 lỗi JS |
| Luồng theo nhóm qua WebSocket | scenario test | shop, hero/túi đồ, chat, nhóm, xếp hạng |

## Lỗi đã sửa

| Lỗi | Nguyên nhân | Sửa |
|---|---|---|
| "Mua thất bại" ở Thiên đường | Không có handler `BuyBox` | Rút thưởng từ `box_drop`, trừ vàng |
| Mua shop luôn "thành công", không trừ tiền | Handler trả `{}` | `BuyShopGoods`, `BuyGoods2` trừ tiền theo config, báo lỗi khi thiếu |
| Mọi lỗi server bị coi là thành công | Lỗi nằm trong `data` thay vì `pkg.error` | `index.js` đưa lỗi lên `pkg.error` (và `pkg.msg`) |
| Handler nhận sai tham số | Mock gọi `fn()` không truyền `params` | `fn(pkg.params)` |
| Shop, túi đồ, hero trống | Không seed dữ liệu | Seed từ `ConfigData.json`: 30 hero, 40 vật phẩm, 60 trang bị, shop 6 món |
| Dùng vật phẩm không trừ | `UseItem` trả rỗng | Trừ số lượng trong túi |
| Battle Pass lỗi `xpPerLevel` | Thiếu lệnh tùy biến | Info/Claim/Redeem trả đủ trạng thái, cộng thưởng |
| RAID BOSS crash | Engine 3.12 thiếu `setIgnoreAnchorPointForPosition` | Polyfill trong `main.js` |
| RAID BOSS không có dữ liệu | Thiếu lệnh tùy biến | Tạo/vào phòng, chọn ninja |
| Chat thế giới trống, gửi không được | Thiếu `LsvChatHistory`/`LsvChatSend` | Lưu và trả lịch sử chat |
| Chữ gợi ý ô đăng nhập chồng nhau | Ô `<input>` của panel đăng ký (ẩn) vẫn hiện | Đồng bộ hiển thị DOM của EditBox theo panel cha |
| Nhãn "账号 / 密码" | Vẽ sẵn trong ảnh | Vẽ lại "Tài khoản / Mật khẩu" |
| Màn đen khi chạy headless | Không có WebGL; shader xám làm hỏng scene | Bọc shader trong `try/catch` |

## Đợt sửa 2 (sau báo lỗi "Nhấp Ải thứ 1")

| Lỗi | Nguyên nhân | Sửa |
|---|---|---|
| Bấm ải không ăn, màn hình như đơ | Tutorial chạy lại mỗi lần đăng nhập (server trả bước 0) và mask chặn chạm, nhắm sai vùng sau khi map tự sang map 2 | Server lưu bước tutorial; Admin mặc định đã hoàn thành (bước 12) |
| Bấm bắt đầu ải không có gì xảy ra | `BeforeFight` không trả `sign` | Luồng trận PvE đầy đủ: sign, seed, đồ rơi, thưởng, mở ải tiếp, càn quét |
| 2462 file asset còn mã hóa được phục vụ | Bản sao `client/res_vn/res` lấy từ ipa | Thay bằng liên kết tới cây đã giải mã; 6126/6126 file đã giải mã |
| Đấu trường không có đối thủ | `MatchFighters` sai cấu trúc | 5 đối thủ NPC, bảng xếp hạng, đội hình phòng thủ |
| Chiến dịch ninja crash | `fightWaves` rỗng | Đợt, rương, reset, độ khó |
| Điểm danh, sự kiện, vòng quay, thư, nhiệm vụ ngày trống | Chưa seed | Dữ liệu từ config, nhận thưởng có trạng thái, chống nhận 2 lần |
| Học viện, tháp, tháp vô tận, kho báu trống | Chưa seed | Tiến độ tăng khi thắng, rương mở một lần |
| Shop linh hồn, Beast sai cấu trúc | Thiếu trường | Đúng cấu trúc client đọc |

Công cụ mới: `sweep_touch.js` (chạm thật, phát hiện chạm chết), `scan_helpers*.py`, `scan_guards.py`, `check_helpers.js`, `check_guards.js`.

## Đợt sửa 3 (T1c — HUD tiền tệ + mua/bán/nhận thưởng không trao)

| Lỗi | Nguyên nhân | Sửa |
|---|---|---|
| HUD vàng/kim cương/cấp đứng yên; đôi khi crash `TeamLevelUpView` (`init_sp` of undefined) | mock đẩy `PlayerAttr` trước reply `PlayerInfo` (client chưa có `_last_lv`) | `index.js`: chỉ đẩy `PlayerAttr` sau khi trả lời `PlayerInfo`; test `tests/t1c_push_order.js` |
| Mua vàng/thể lực bằng kim cương: KC trừ, vàng/thể lực không tăng, lượt mua không tăng | `BuyGoods2` chỉ `charge()` | `zzz_shop.js`: trao theo `goods2.value/type`, tăng lượt mua, `DailyGet PLAYER_GOODS2_COUNT_ID_*` trả số thật |
| Mua vật phẩm shop: trừ tiền, không nhận gì; danh sách shop không có phần thưởng | `ShopInfo` trả key là id dòng, `ShopItem` cần `"<rowId>_<boxDropId>"`; `BuyShopGoods` không grant | `zzz_shop.js`: key đúng dạng, trao đúng dòng `box_drop`, đánh dấu đã bán, làm mới shop reset |
| Bán vật phẩm/trang bị không mất đồ, không cộng vàng | `SellItem/SellEquip/SellManyItems` là stub | `zzz_shop.js`: trừ túi + cộng `sell_price`/`offer_pc` |
| Quét học viện / mở rương tháp / 5 sao / mỏ kho báu: thưởng hiện popup nhưng túi không có | reply trả danh sách drop mà không `grant` | `zz_modes.js`: `grantAll()` cộng thật vào túi/attr |
| `TaskSweep` trả thưởng giả | không có dữ liệu nhiệm vụ | trả lỗi "Chưa có nhiệm vụ để quét" |

Công cụ mới: `tools/delta_audit.js` (bắt charge-only / no-op / sai lượng trên mọi lệnh mua–bán–dùng–
nâng cấp–nhận thưởng; có danh sách ngoại lệ kèm lý do), `tests/t1c_push_order.js`; `regress.sh` chạy
`delta_audit` + toàn bộ `tests/*.js`. Báo cáo: `tools/reports/T1c.md`.

## Không phải lỗi (khóa đúng như game gốc)

- Tab 1 shop kim cương bị khóa cứng trong code client.
- Ải Vĩ thú mở theo thứ trong tuần (config `open_weekday`); ô 6–9 không có trong config.
- Một số tính năng báo "Tạm chưa mở" theo cấp độ hoặc lịch.

## Chưa chơi được (giới hạn bản local)

- Trận đấu cần replay thật: đấu nhóm, đấu trường bóng tối, các chế độ liên server, bắt đầu trận RAID BOSS. Báo lỗi rõ ràng, không crash.
- Chế độ liên server đóng có chủ ý (chỉ một server).
- Danh sách xếp hạng, bang hội, bạn bè trống vì không có người chơi khác.
- Dữ liệu không lưu khi restart mock server.
- File thiếu từ bản build gốc: `res/biantai.*`, `res/exp_top.png`, `res/exp_bottom.png`.

## Chưa kiểm tra

- Sweep tự động chỉ bấm nút ở main scene và một cấp popup; các màn sâu hơn (ví dụ trong một ải, nâng cấp hero chi tiết) cần chơi tay.
- Hiệu năng/lag: chưa đo trên máy thật có GPU.
