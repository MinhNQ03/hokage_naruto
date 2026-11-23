## Waydroid nhanh

Kiểm tính năng trên app native (Waydroid) bằng MỘT lệnh, không dò lại từng bước:

    bash tools/native/wd_check.sh --preset xmas            # Lễ Hội: làng + icon + 6 tab (~100s; trận đánh chưa tự động hoá)
    bash tools/native/wd_check.sh --hotfix --preset xmas   # sau khi sửa client: phát lớp đè + pm clear + đăng nhập lại
    bash tools/native/wd_check.sh --tunables k=v,k=v --tap tên:x,y[:giây] ...   # việc khác: tunable + chạm tuỳ ý

Giữ dữ liệu (mock chạy lại, KHÔNG `waydroid.sh up` vì nó xoá schema; chỉ `--fresh` mới dựng lại). Ảnh + soi logcat
(SIGSEGV = CRASH, lỗi JS = JSERR) vào `tools/reports/wd/<giờ>/`; thoát 0 sạch / 1 lỗi JS / 2 crash. Tài khoản wdtest/wdpass123.
Tắt mock sau khi xong: `bash tools/native/waydroid.sh down`.

# Bộ công cụ CLICK KIỂM (`work/tools/click/`)

Dùng cho **Verify mode** của skill `ninja-playtest`: dựng TRẠNG THÁI bằng script, MỞ THẲNG màn cần kiểm,
rồi **click thật** đúng hành vi đang kiểm. Mục tiêu: một kịch bản hồi quy giao diện chạy hết trong
~10–60 giây thay vì 20–40 phút click tay từ đăng ký + hướng dẫn tân thủ.

KHÔNG sửa code game. Kịch bản chỉ ĐỌC và click như người chơi.

## Một môi trường = một SLOT (chạy song song không đụng nhau)

```bash
bash work/tools/click/env.sh up 1      # schema c1 + mock 30100 + client 30101 + chrome 30102 + console 30103
bash work/tools/click/env.sh status 1  # in state (cổng, schema, log, pid)
bash work/tools/click/env.sh down 1    # dọn: 0 tiến trình, 0 cổng (chạy cả khi up thất bại)
bash work/tools/click/env.sh env 1     # export MOCK_PORT/CLICK_* để dùng tay
```

| Thành phần | Cổng | Ghi chú |
|---|---|---|
| mock backend | `30000 + 100·slot` | cwd `work/server`, `MOCK_TEST=1` (có `/__shutdown`), DB `ninja_test`, schema `c<slot>` |
| static client | `+1` | `work/tools/static_client.js <cổng> <mock>` |
| Chrome + player.js | `+2` | `/click /ui /shot /log /key /type /reload /eval` |
| console GM | `+3` | chỉ để `open.js admin:<trang>` |

KHÔNG bao giờ dùng 8899/8080/8095/8995/8890 (của người dùng). Log của slot nằm trong clone:
`work/tools/click/logs/<slot>/` (không ghi bằng chứng vào `/tmp`; chỉ hồ sơ Chrome tạm là ở `/tmp`).

## ★ Vòng sửa GIAO DIỆN nhanh: `ui_live.js` (12/11, T165)
Sửa UI/icon/ảnh mới KHÔNG reload, KHÔNG đăng nhập lại: dựng slot + vào làng MỘT lần, sau đó mỗi vòng ~2 s:
```bash
node work/tools/click/ui_live.js --slot 2 --file src/MainScene.js --from "var LeaderboardView" --to "(function(){" \
     --open "new LeaderboardView()" --shot /tmp/x.jpg          # nạp lại đoạn code vừa sửa + mở màn + chụp JPG nhỏ
node work/tools/click/ui_live.js --slot 2 --run "..." --shot /tmp/y.jpg   # bấm/đổi tab bằng JS rồi chụp
node work/tools/click/ui_live.js --slot 2 --reimg res/x/icon.png --file ... # ảnh vừa dựng lại: xoá cache texture
```
Lỗi JS in đủ thông điệp + dòng. Ảnh .jpg = JPEG 60 % thu 0,6 (~40 KB) ⇒ rẻ token khi model đọc ảnh.
Chỉ chụp/kiểm cuối bằng đường click thật (open.js/act.js) MỘT lần khi đã đẹp.

## Bốn lệnh dùng hằng ngày

```bash
# 1. Tài khoản theo hồ sơ (signup → WS Login → console GM → SetLastGuide), in user/pass/id
node work/tools/click/fixture.js --slot 1 --lv 30 --gold 1e6 --stone 1e4 --vip 8 \
     --items 10210:5 --heroes 10010,10020,10030,10040,10250 --arena --out work/tools/click/logs/1/acc.json

# 2. Mở màn theo TÊN (click thật ở làng khi có nhãn, không thì gọi đúng hàm mở màn của client)
node work/tools/click/open.js --slot 1 --acc work/tools/click/logs/1/acc.json --screen battlepass
node work/tools/click/open.js --slot 1 --screen arena        # = làng → CHỌN CHẾ ĐỘ → VÀO ĐẤU TRƯỜNG
node work/tools/click/open.js --slot 1 --screen shop:ninja
node work/tools/click/open.js --slot 1 --screen home         # đóng MỌI màn phủ, về làng
node work/tools/click/open.js --slot 1 --screen admin:accounts

# 3. Bấm theo NHÃN nút (bấm node nút THẬT, không phải toạ độ nhãn), chờ, chụp ảnh, đọc log
node work/tools/click/act.js --slot 1 --click "Khiêu chiến" --wait 3000 --shot work/tools/click/logs/1/a.png
node work/tools/click/act.js --slot 1 --click "Làm mới" --expect "thành công"
node work/tools/click/act.js --slot 1 --fast 12     # fast_fight: tăng tốc đồng hồ trận (CHỈ Verify mode)
node work/tools/click/act.js --slot 1 --fast 1      # trả lại tốc độ thật
node work/tools/click/act.js --member _btn_gold    # bấm nút ẢNH qua THUỘC TÍNH JS của node (thêm #n)
node work/tools/click/act.js --members             # liệt kê mọi `_btn*` đang hiện (tên, x, y, enabled)

# 4. Ba kịch bản mẫu (tự dựng tài khoản mới, in PASS/FAIL + thời gian)
bash work/tools/click/scenarios/run_all.sh 1 work/tools/reports/T12v
```

**Khoá slot:** đặt `CLICK_SLOT=<slot>` (job song song) ⇒ mọi lệnh của kit (env/fixture/open/act/run_all)
chỉ dùng ĐÚNG slot đó; `--slot` khác bị từ chối, mã thoát 2. Không đặt biến thì như cũ.

Màn `open.js` hỗ trợ: `home`, `battlepass`, `lottery`, `arena`, `shop[:ninja|mystery|gold|sp|stone|boruto]`,
`bag`, `beast`, `mail`, `treasure`, `school`, `mineral`, `admin:<trang>`.

`fixture.js --mines` dựng mỏ Cứ Điểm của chính tài khoản đã đủ 4 giờ (Làng, Cảng, Rừng — Rừng
`status 2` đã bị cướp) vào đúng key `misc.treasures`; số mỏ KHÔNG vượt `holdCap` = 2 + floor(vip/6)
(nên dùng `--vip 6` trở lên nếu cần đủ 3 mỏ). Nút thu hoạch là nút ẢNH KHÔNG NHÃN ⇒ bấm bằng
`act.js --member _btn_gold` (hoặc `--click-at 363,441`; bấm xong mỏ đó biến mất).

## Bốn kịch bản mẫu (`scenarios/`)

| File | Kiểm | Thời gian thật |
|---|---|---|
| `bp_no_undefined.js` | BATTLE PASS: tab PHẦN THƯỞNG có TÊN + SỐ LƯỢNG ô thưởng, tab NHIỆM VỤ NGÀY có danh sách, không nhãn `undefined`/`NaN` | ~7 s (+ ~20 s đăng nhập) |
| `arena_flow.js` | Đấu trường: `Đổi` đổi được đối thủ → `Khiêu chiến` → đội hình có quân → trận chạy thật → kết quả → `Lịch sử` có dòng → bấm xem lại (`GetChatFightData`) và cảnh phát lại chạy | ~50 s |
| `shop_refresh_locked.js` | Shop: tab BỊ KHOÁ chỉ báo lý do, KHÔNG đổi shop → `Làm mới` → xác nhận → `BuyGoods2 #4001` + `ShopInfo #1` (đúng shop), kim cương −10 | ~11 s |
| `mine_harvest.js` | Cứ Điểm: `--member _btn_gold` thu hoạch từng mỏ → số 3 cột trên màn == reply `ReviceTreasure` == công thức client (status 2 chia đôi, thẻ 40010 = floor(Kẹo/2)) → delta túi DB == tổng | ~8–10 s |

`_template.js` (≤ 35 dòng) là khung copy để viết kịch bản kiểm mới: prepare → open → click → kiểm → PASS/FAIL.

Xem `work/tools/reports/T12v.md` để biết kết quả lần chạy thật.

## Bẫy đã gặp khi làm kit (đọc trước khi viết kịch bản mới)

1. **Chrome vào server CUỐI danh sách** (`ServerListView.js:100-103`), không phải server 1 ⇒ fixture mặc
   định dựng nhân vật ở `lib.defaultServer()`; lệch server là Chrome tạo NHÂN VẬT MỚI cấp 1 và mọi bước
   dựng hồ sơ thành vô nghĩa.
2. **Hướng dẫn tân thủ phải tắt**: `SetLastGuide 999` (giá trị lớn ⇒ không bước nào vẽ mask); mask hướng
   dẫn nuốt mọi cú bấm.
3. **Màn phủ cũ nuốt click**: mỗi kịch bản gọi `open.js` (bên trong tự `closeAll`) để dọn. `closeAll`
   đóng theo thứ tự: nút có nhãn đóng → nút đóng theo khung hình `*close*` → node nhỏ ở góc phải trên của
   màn phủ trên cùng → các toạ độ X quen thuộc. Hộp thoại xác nhận được addChild thẳng vào SCENE (z≥100)
   cũng bị tính là màn phủ (nếu không nó nuốt click mà không ai thấy).
4. **Nút ảnh: nhãn LỆCH nút** (panel tạm dừng: nút "Thoát chiến đấu" ở y=329, nhãn ở y=405) ⇒ `act.js`
   luôn tìm NODE NÚT trong `buttons()` trước, chỉ dùng toạ độ nhãn khi không có node nút (`--by-label`).
5. **Tab shop**: chữ của tab là NHÃN RIÊNG nằm cạnh cc.MenuItemImage ⇒ bấm `--by-label` mới trúng tab.
6. **Muốn kiểm "client gửi cái gì"** (shop nào, đối thủ nào) thì `lib.hookCmds(c)` ghi `{cmd, params}`
   vào `window.__ck`; `lib.cmdsTake(c)` đọc và xoá. `screen_nav.HOOK` chỉ ghi TÊN lệnh, không đủ.
7. **Trận đấu**: `act.setTimeScale(c, N)` chỉ dùng trong Verify mode; nhớ trả lại 1 khi xong. Trận Đấu
   trường chạy thật (client mô phỏng + báo `ArenaFightReport`), màn kết quả hiện nhãn "Dữ liệu" — chờ
   NHÃN đó, đừng chờ scene đổi (scene vẫn là FightScene).
8. **Đừng chờ màn hình bằng `atHome()`**: làng vẫn "ở đó" khi có màn phủ; dùng `overlayCount()` /
   `waitDrawn(markers)`.

## Kích thước màn
Mặc định 1136x800 — ĐỦ cho mọi kiểm logic nút/lệnh/reply. Chỉ khi lỗi là BỐ CỤC theo tỉ lệ điện thoại mới cần: `PLAYER_CHROME_FLAGS='--window-size=1884,970' bash work/tools/click/env.sh up <slot>` (Chrome trừ ~143px khung ⇒ vùng vẽ 1884x827). KHÔNG ghi "chạy ở 1884x827" vào đề job click nếu không phải lỗi bố cục (J152 12/11 mất ~6M token mò cách chỉnh cửa sổ).

## Kiểm native (Waydroid)
Lỗi CHỈ có trên app (Chrome không tái hiện) thì dùng `work/tools/native/waydroid.sh` (mock + APK + adb):
1. `bash work/tools/native/waydroid.sh up` — mock nghe `0.0.0.0:32100`, schema `n21` (cần Postgres đang chạy).
2. `... build` → `... install` — dựng APK từ `work/client` rồi cài lên Waydroid (`PACK_SRC_ROOT` trỏ gói gốc).
3. `... hotfix` — phát lớp đè cho client đang sửa, KHÔNG phải build lại app.
4. `... run` — mở app; màn đăng nhập bấm "Bắt đầu ngay" (960,1033) rồi "Vào game" (960,979), đợi ~20s.
5. `... log` đọc `cc.log` từ logcat, `... shot` chụp màn hình, `... down` tắt mock.
App phải trỏ `<IP máy dev nhìn từ Waydroid>:32100` (mặc định 192.168.240.1); `adb` ở `~/.local/android/platform-tools/adb`.
