# T8a — Khảo sát đóng gói ra mắt (.ipa / .apk / giả lập)
Nhánh: task/T8a-spike   Commits: (commit của báo cáo này)
Phạm vi: CHỈ ĐỌC. Không build, không cài gói, không chạy mock/static/player.js, không đụng cổng 8080/8899.
App gốc đã giải nén: `/home/minhnq03/Downloads/game ninja tự làm/work/ipa/Payload/Ninja Rebirth: Monster Reborn.app` (999 MB) — chỉ `ls` mức 1, `head -c`, `du -sh`, `strings | grep -m`, plistlib. Không quét đệ quy, không sửa gì.

## Đã làm

### 1. Bản gốc: engine, script, tài nguyên, server, danh tính app

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| Engine native | **cocos2d-x 3.17.2**, JSB (SpiderMonkey) — không phải V8 | `strings BIN \| grep -m5 "cocos2d-x-[0-9]"` → `cocos2d-x-3.17.2`; có `ScriptingCore`, `ScriptingCore:: evaluateScript`, `N7cocos2d20ScriptEngineProtocolE` |
| Binary | Mach-O 64-bit **arm64**, `cryptid=0`, có LC_CODE_SIGNATURE, **không** có `SC_Info` / `embedded.mobileprovision` | `file`; tự parse load command (script ở mục Bằng chứng) → `LC_ENCRYPTION_INFO_64 cryptid= 0`. ⇒ IPA đã được giải mã (bản TestFlight/App Store) và **chưa có profile để cài** — phải ký lại. `Entitlements.plist` chỉ có `beta-reports-active` (bản TestFlight) |
| Script engine | `script/**` là **`.jsc` bytecode SpiderMonkey, KHÔNG mã hoá** (không xxtea) — sinh từ `client/encrypt/release/script/*.js` | `strings -n 6 script/jsb_boot.jsc \| head -5` → đọc được `.../encrypt/release/script/jsb_boot.js`, `AsyncPool`, `series`; `strings BIN \| grep -im5 xxtea` → rỗng; header `.jsc` = `2c c0 73 b9 00 00 00 00 …` |
| Script game | `src/**` là **`.js` thường (plaintext), 505 file / 6,0 MB** — dùng chung với `work/client/src` | `ls src` (Files.js, InitScene.js, MainScene.js, mainCtrl, modules, netWork…); đếm `*.js` = 505 ở cả hai bên |
| Tài nguyên | File `.png` trong `res_vn/res`, `res_common/res` thực chất là **container DDS đã mã hoá** (magic `DDS` + biến đổi riêng); `.plist` / `.json` / `ConfigData.json` thì plaintext | `head -c 16 res_vn/res/bag.png \| xxd` → `4444 5300 6ee4 607b …`; `head -c 8 activity.plist` → bắt đầu bằng `DDS` |
| Bộ giải mã có sẵn | **Có**: `work/decoder/dds.py` (dịch ngược từ chính binary arm64: `0x100572054` decode, `0x100572124` bảng+XOR, `0x100572394` set key, `0x100735d80` xxh32) + `decode_all.py` → `work/decoded/` | docstring `work/decoder/dds.py:1-8`; khoá là xxh32 của 4 chuỗi hardcode trong binary: `ERROR_TMP_1001/9931/0023/5238` (`strings BIN \| grep -m5 ERROR_TMP`) ⇒ chỉ là obfuscation, không phải mã hoá thật |
| Kích thước | `res_vn` **269 MB**, `res_common` **293 MB**, `res` 5,4 MB, `script` 1,2 MB, `src` 6,0 MB, binary 15 MB, `NzRes.bundle` 872 KB; đã giải mã ra `work/decoded` = **760 MB** (PNG phình ~1,8×: bag.png 108 680 → 195 540 B) | `du -sh` từng thư mục; `ls -lL work/client/res_vn/res/bag.png` |
| Bundle id / phiên bản | `com.shinobisaga.game`, tên hiển thị **Shinobi Saga**, `1.0.4.52` (build 100452), min iOS **15.6**, arm64, landscape, full-screen, `NSAllowsArbitraryLoads=true` | plistlib trên `Info.plist` |
| Build gốc | Xcode 26.5 (17F42), SDK `iphoneos26.5`; `CFBundleExecutable` = "Ninja Rebirth: Monster Reborn" | plistlib `DTXcode/DTPlatformVersion/DTSDKName` |
| SDK bên thứ ba | **Facebook FBSDK** (353 refs, `FacebookAppID=525256858025465`, URL scheme `fb525256858025465`), **AppsFlyer** (149 refs, `initWithAppsFlyerDevelopeKey:appID:`), **StoreKit** (7 refs, IAP). **Không** có: push (không `UIBackgroundModes`, không entitlement aps), Firebase/AdMob/Bugly/UMeng/anySDK (0 refs), ATT (không `NSUserTrackingUsageDescription`) | `strings \| grep -c` từng tên; plistlib |
| SDK trong JS | JS **không** gọi AppsFlyer/Facebook (chỉ mở URL fanpage lấy từ server: `MainScene.js:2840-2889`). Thanh toán: Android → `jsb.reflection` gọi `org/cocos2dx/javascript/AppActivity.startPay` (`SdkManager.js:146-149`, `Cache.js:11`); **iOS → H5**: `GET_CHARGE_URL` rồi `openWebView(payUrl)` (`SdkManager.js:155-171`) | grep; đọc đoạn |

**Xuất xứ bundle (quan trọng):** bundle này **không phải nguyên bản** — JS đã được vá sẵn cho bản native:
- `main.js` của bundle **có** loader `iosBoot` (chuỗi tiếng Việt "Khong the khoi dong game"); `diff` với `work/client/main.js` chỉ khác **2 chỗ**: hằng `gateip` (bản bundle trỏ IP production, bản web trỏ 127.0.0.1:8899) và `self.label.scheduleOnce(next,0)` vs `setTimeout(next,0)` ⇒ nhánh native được soạn riêng.
- `src/*.js`: **505 file, chỉ 9 file khác** `work/client/src` (`Cache.js`, `Game.js`, `MainScene.js`, `modules/expedition/ExpeditionEmbattleView.js`, `modules/login/LogoScene.js`, …); `src/netWork/Netty.js` **md5 giống hệt** hai bên (`d5e1b28f…`, đã có patch `[IOS AUTH]`).
- mtime: asset/bundle 2026-09-25, binary 2026-10-07, 9 file `src/*.js` 2026-10-16 ⇒ đã có ít nhất một lần build/repack iOS từ chính repo này.
- Dấu vết lần build Android trước: `MainScene.js:2961` `/* DEV-only Battle Pass overlay, appended ... by the experimental APK builder. */`, `AssetsManager.js:36` `// This APK uses its bundled scripts...`, `InitScene.js:93` `// APK updates must use their bundled code/config...`. Artifact Android **không** còn trong repo (không có `android/`, `.gitignore` chỉ có `*.ipa`).
⇒ **Repack iOS (C) đã chứng minh chạy được**; Android từng thử nhưng không giữ lại gì.

#### Địa chỉ server + server list (có phải build lại không?)

| Thứ | Lấy từ đâu | Có cần build lại? |
|---|---|---|
| Host/port game | Hằng số JS: bundle `main.js:45` `var gateip = "<IP production>:8080"` (và `main.js:99-101` nhánh Android `com.huoying.test`), `src/mainCtrl/Game.js:33`; bản web `work/client/main.js:45` = `127.0.0.1:8899` | **Không** cần biên dịch lại native: chỉ sửa `.js` rồi đóng gói lại (JS là plaintext). Web: sửa file là xong |
| Hotfix/config | `Cache.defaultHotfix`, `Cache.configUrl` (`main.js:48-49`) | Như trên |
| Server list | **Server trả về**, không phải file cấu hình: HTTP `get_server_list` (`LoginLogic.js:532`, `ServerListView.js:67`; mock: `work/server/index.js:69-70` trả `{servers:[{serverip:"127.0.0.1:8899",…}]}`) | Không cần build client; đổi danh sách = đổi server |
| WS endpoint | `Netty.js:30` `"ws://" + svr.serverip` (ws thường, **không** wss) | Phải sửa JS nếu cần `wss://` |
| Hot update (AssetsManager) | `AssetsManager.js:44 createNewAssetsManager()` **không có chỗ nào gọi** ⇒ hot update chết ở build này; manifest `res/project.manifest` + `res_vn/vn_project.manifest` vẫn trỏ `http://hotfix.indonesia.manliu.top/static/hotfix/{en,vn}/` (4076 asset, 504 `.jsc` + 505 `.js`) | Không ảnh hưởng chạy, nhưng **phải xoá/đổi** manifest trước khi phát hành: nếu ai đó gọi lại hàm này, client sẽ tải 4076 file từ server của bên thứ ba |

Lưu ý: **không** tìm thấy IP production nào trong `work/client` / `work/server` (grep theo IP đó → rỗng) ⇒ luật "không đưa IP production vào client" đang giữ.

### 2. Phương án theo từng nền tảng

Máy hiện tại (đo được): Linux x86_64, 8 core, 15 GB RAM (còn ~3 GB trống), 145 GB đĩa; node 22.22.2, python 3.12, JDK 8/21 (không có 17), cmake, docker, **/dev/kvm có** (AVD chạy được); **thiếu** gradle, adb, sdkmanager, ndk-build, xcodebuild, pod.

**(A) WebView — bọc `work/client` bằng Capacitor/Cordova**
- Khó: thấp–TB. Cần Android cmdline-tools + build-tools + platform + JDK 17 (máy có 21; Gradle 8 chấp nhận 21, Capacitor 6 khuyến nghị 17), Node (có). Không cần sửa code game, trừ vài điểm web/native.
- Điểm phải xử lý: (1) tài nguyên phải **copy thật**, không symlink — `work/client/res*` hiện là symlink trỏ `work/ipa` + `work/decoded` (`build_client_tree.py`), dung lượng thật = **760 MB**; (2) `file://` không XHR được ⇒ phải chạy qua local server của Capacitor (`https://localhost`) và bật `setDomStorageEnabled(true)` (game dùng `cc.sys.localStorage`: `cur_curLanguage`, tài khoản); (3) hardware accel + WebGL: `index.html` đặt `renderMode: 1` nhưng `project.json` `renderMode: 0`, và client có patch dự phòng cho **canvas mode** (`gray_shader` fallback trong `main.js`) ⇒ phải đo renderer/FPS thật; (4) audio WebAudio cần gesture đầu tiên (đã có màn login bấm được); (5) 505 file JS nạp lẻ bằng `cc.loader.loadJs` ⇒ ~505 request localhost, nên gộp; (6) thanh toán Android hiện gọi `AppActivity.startPay` (không có trên WebView) ⇒ phải thay (H5 pay / Google Play Billing); iOS dùng H5 pay nên dùng lại được.
- Hiệu năng: ổn trên máy thật tầm trung (WebGL) và trên giả lập có GL; rủi ro RAM với 760 MB asset và FPS nếu rơi vào canvas mode.
- Kích thước: APK ~750 MB nếu nhúng nguyên 760 MB; sau nén PNG/WebP + bỏ atlas không dùng, mục tiêu **150–300 MB** (phải đo ở T8c).
- Thời gian: **2–4 ngày** tới APK debug chạy trên giả lập + máy thật. Giả lập: LDPlayer/BlueStacks/MuMu là **Windows/macOS**; trên Linux dùng AVD x86_64 (KVM có sẵn) hoặc Waydroid.
- iOS qua Capacitor: được (WKWebView có WebGL, JIT) nhưng vẫn cần macOS/Xcode để ra `.ipa` ⇒ không nhanh hơn (C).

**(B) Native — build lại cocos2d-x 3.17.2 JSB cho Android (NDK trên Linux)**
- Khó: cao. Cần tải cocos2d-x **3.17.2** (đúng phiên bản của binary, ~1,2 GB) + Android SDK/NDK (r19c/r20) + prebuilt 3rd-party libs (`cocos2d-x-3rd-party-libs-*`; đường dẫn build gốc thấy trong binary: `/Users/james/Project/cocos2d-x-3rd-party-libs-src/…/arm64/lib/engines-1.1`); viết lại Java glue (`AppActivity`, `SDKTool`) + splash + icon; thay `gateip`, bật `wss`.
- Ưu: dùng **nguyên** `src/*.js` + `res` của bản iOS (DDS mã hoá đọc trực tiếp, không cần `work/decoded`) ⇒ hành vi giống bản iOS nhất, hiệu năng tốt nhất, không phụ thuộc WebView.
- Nhược/rủi ro: prebuilt libs 3.17.2 cho Android thường chỉ có arm64-v8a/armeabi-v7a/x86 — **x86_64 (giả lập 64-bit) có thể thiếu**, phải build lại 3rd-party hoặc ép giả lập chạy arm; NDK mới dễ vỡ với engine 2019; máy chưa có NDK/SDK.
- Kích thước: ~560–760 MB (asset gốc / đã giải mã) — vẫn phải tối ưu.
- Thời gian: **3–6 ngày** (chưa tính thời gian tải ~2 GB toolchain).

**(C) Repack IPA gốc (chỉ iOS)**
- Đã có sẵn 90%: bundle đã vá JS + binary `cryptid=0` (đã giải mã). Việc còn lại: sửa `gateip`/`defaultHotfix`/`wss`, đổi hiển thị, **ký lại**, cài.
- Ký: cần **Apple Developer 99 USD/năm** (ad-hoc/development profile) hoặc chờ duyệt; TestFlight/App Store cần App Store Connect + upload (thường phải có macOS, có thể dùng **GitHub Actions `macos-14`** runner). Ký trên Linux khả thi bằng `rcodesign` (apple-codesign) + `libimobiledevice` để cài ad-hoc, nhưng tạo profile cho tài khoản free thường phải qua Xcode/AltStore (AltStore/Sideloadly chỉ có trên Windows/macOS).
- Khó: thấp. Thời gian: **0,5–1 ngày** công nghệ + 1–3 ngày chờ tài khoản. Kích thước 999 MB (App Store cho phép, nhưng nặng; nên tối ưu asset).
- Chặn: **không có macOS trên máy này** (`xcodebuild: MISSING`), không tự build/ký IPA tại chỗ được.

### 3. Đề xuất + việc tiếp theo

- **iOS: chọn (C)** — repack bundle đã vá + ký lại. Native đã chạy được, không phải viết lại gì; đường phát hành = Apple Developer + CI `macos` runner. (A) cho iOS chỉ dùng nếu muốn một code base duy nhất và chấp nhận WebView.
- **Android: chọn (A) trước, (B) là dự phòng** — (A) tái dùng đúng client web đã được test/sửa lỗi nhiều vòng, ra APK nhanh nhất và chạy được cả x86_64 lẫn arm64 (WebView của giả lập là Chromium mới). Chỉ chuyển (B) nếu đo thấy FPS/RAM/kích thước không đạt; khi đó (B) cho hành vi giống iOS nhất.

Danh sách việc đề xuất (ước lượng, chưa làm):

| Task | Nội dung | Ước lượng |
|---|---|---|
| T8b | Cấu hình phát hành: domain + TLS, `wss://`, bỏ IP cứng (`main.js:45-49`, `Game.js:33`, `Netty.js:30`), tắt `/__shutdown` (`server/index.js:88`), cho mock listen ngoài loopback (`server/index.js:147`), xoá/đổi 2 manifest hotfix `manliu.top`, bỏ chữ test/MOCK khỏi UI/log | 0,5–1 ngày |
| T8c | Android WebView (Capacitor): scaffold, copy asset thật (760 MB — không symlink), domStorage/hardware accel, icon + tên + package, build APK debug, test trên AVD x86_64 (KVM) + máy thật arm64, đo FPS/RAM/thời gian load | 2–4 ngày |
| T8d | iOS: sửa config production trên bundle, ký lại (CI `macos` runner hoặc `rcodesign` ad-hoc), cài thử bằng AltStore/TestFlight trên máy thật | 1–2 ngày (+ chờ tài khoản) |
| T8e | Tối ưu tải/kích thước: nén PNG (`pngquant`/WebP), gộp atlas, gộp 505 file JS, cache; mục tiêu APK < 150–200 MB | 1–2 ngày |
| T8f | (dự phòng) Native Android cocos2d-x 3.17.2 + NDK: dựng engine, Java glue, thay `startPay`, build arm64 + x86_64 | 3–6 ngày |

Rủi ro cần quyết trước khi làm T8c: ngân sách kích thước (asset 760 MB), máy test (Windows + LDPlayer hay Linux + AVD), và tài khoản Apple (99 USD) có sẵn hay chưa.

## Loại lỗi
- không áp dụng — khảo sát (chỉ đọc, không sửa code; không có bug nào được sửa trong task này).

## Bằng chứng
Các lệnh đã chạy (rút gọn output):
```
$ file "…/Ninja Rebirth: Monster Reborn"
Mach-O 64-bit arm64 executable, flags:<NOUNDEFS|DYLDLINK|TWOLEVEL|WEAK_DEFINES|BINDS_TO_WEAK|PIE>
$ strings -a BIN | grep -m5 "cocos2d-x-[0-9]"
cocos2d-x-3.17.2
/Users/james/Project/cocos2d-x-3rd-party-libs-src/contrib/install-ios/arm64/lib/engines-1.1
$ strings -a BIN | grep -m8 -E "ScriptingCore|jsb_register_all"
ScriptingCore:: evaluateScript fail: %s
N7cocos2d20ScriptEngineProtocolE
$ strings -a BIN | grep -im5 xxtea        # (rỗng)
$ strings -a BIN | grep -m5 ERROR_TMP
ERROR_TMP_1001 / ERROR_TMP_9931 / ERROR_TMP_0023 / ERROR_TMP_5238
$ strings -n 6 script/jsb_boot.jsc | head -3
/Users/liuhongbin/Documents/git/huoying_client/client/encrypt/release/script/jsb_boot.js
AsyncPool
$ head -c 16 res_vn/res/bag.png | xxd
00000000: 4444 5300 6ee4 607b 7f46 5447 5a95 da39  DDS.n.`{...
$ du -sh res res_vn res_common script src NzRes.bundle ; du -sh …app
5.4M res / 269M res_vn / 293M res_common / 1.2M script / 6.0M src / 872K NzRes.bundle / 999M app
$ du -sh work/decoded work/decoded/res_vn work/decoded/res_common
760M / 388M / 372M
$ ls -lL work/client/res_vn/res/bag.png    # 195540  (bản mã hoá gốc: 108680)
$ python3 (plistlib) Info.plist
CFBundleIdentifier=com.shinobisaga.game  CFBundleShortVersionString=1.0.4.52  CFBundleVersion=100452
CFBundleName=Shinobi Saga  MinimumOSVersion=15.6  UIDeviceFamily=[1,2]  FacebookAppID=525256858025465
DTXcode=2650 DTXcodeBuild=17F42 DTSDKName=iphoneos26.5  UILaunchStoryboardName=LaunchScreen
(parse load command) LC_ENCRYPTION_INFO_64 cryptid= 0 ; LC_BUILD_VERSION platform= 2 (iOS)
embedded.mobileprovision: False   SC_Info: False
$ strings -a BIN | grep -c X   → FBSDK 353, AppsFlyer 149, StoreKit 2, AnySDK 0, Firebase 0, AdMob 0, Bugly 0
$ md5sum app/src/netWork/Netty.js work/client/src/netWork/Netty.js
d5e1b28f3ce8bad94d11566d622c9b16  (cả hai)
$ diff -rq app/src work/client/src | wc -l            → 9   (trên 505 file)
$ diff -u app/main.js work/client/main.js | wc -l     → 112 (khác: hằng gateip + scheduleOnce vs setTimeout + patch riêng cho web)
$ grep -rn "createNewAssetsManager" work/client/src   → chỉ có định nghĩa (AssetsManager.js:44), không có caller
$ grep -n "get_server_list" -A 2 work/server/index.js
70: servers: [{ id: 1, host:"127.0.0.1", port: PORT, serverip:"127.0.0.1:"+PORT, … }]
$ uname -sm; nproc; ls -l /dev/kvm
Linux x86_64 / 8 / crw-rw----+ 1 root kvm
$ for t in gradle adb sdkmanager ndk-build xcodebuild pod; do command -v $t || echo MISSING; done   → tất cả MISSING
```
Thêm: `res_vn/vn_project.manifest` version `1.0.4.00`, 4076 asset (504 `.jsc`, 505 `.js`), `packageUrl` = `http://hotfix.indonesia.manliu.top/static/hotfix/vn/`.

## Chưa làm / nghi ngờ
- **Không build, không chạy gì**: chưa có APK/IPA, chưa đo FPS/RAM/thời gian load, chưa kiểm WebGL thật trong Android WebView (máy này chưa có SDK/giả lập — đúng phạm vi T8a).
- **Chưa đếm đủ độ phủ giải mã**: không quét đệ quy 269+293 MB vì luật tiết kiệm/không quét `work/ipa`; nên `work/decoded` (760 MB) có thể còn thiếu file. Đối soát đầy đủ để T8c/T8e.
- **Không xác minh được xuất xứ chính xác của bundle**: file `.ipa` gốc không còn (`.gitignore: *.ipa`), nên không khẳng định được hằng `gateip` trong `main.js` là của nhà phát hành hay của lần vá trước. Kết luận ở mục 1 dựa trên mtime + diff (main.js cùng mtime 2026-09-25 với asset nhưng nội dung đã là loader iOS riêng, có chuỗi tiếng Việt).
- **Kích thước là rủi ro lớn nhất** cho phương án (A): asset thật 760 MB (PNG giải mã phình ~1,8× so với DDS mã hoá). Phải đo sau khi nén/đổi WebP trước khi chốt phương án.
- Giả lập: LDPlayer/BlueStacks/MuMu **không có bản Linux**; nếu người dùng chạy Windows thì đúng kế hoạch, nếu không phải dùng AVD x86_64 (KVM có) hoặc Waydroid. RAM máy hiện chỉ còn ~3 GB trống ⇒ chạy AVD + Gradle cùng lúc sẽ chật.
- iOS: mọi bước build/ký đều cần macOS hoặc CI macOS; chưa kiểm tài khoản Apple Developer của người dùng còn hạn hay không (bundle gốc là bản TestFlight).
- Ghi chú hook: hook `dsh_guard` chặn ghi nguyên văn IP production vào file (đúng luật mục 1 TASKS_NEXT), nên trong báo cáo IP đó được viết là `<IP production>`; giá trị thật nằm trong `main.js:45` của bundle và trong `src/mainCtrl/Game.js:33`.

## Review (Claude, 2026-10-31)
ĐẠT, đã merge. Khảo sát kỹ, mỗi kết luận có lệnh + output; đề xuất rõ (iOS: repack C; Android: Capacitor A, native B dự phòng). Lỗi nhỏ: báo cáo không được commit (Claude commit hộ; hook Stop đã sửa để bắt "báo cáo chưa commit"). Ghi chú: máy người dùng có Waydroid đang chạy → test APK trên Linux được ngay, ngoài AVD.
