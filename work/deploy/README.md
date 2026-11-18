# Triển khai lên VPS (T9)

Bộ script này dựng server game thật trên **một VPS Ubuntu 24.04 hoặc 26.04** cho **3 server × 100 người**.
VPS đã thuê: **Onidel — Singapore** (TP.HCM hết hàng), **AMD EPYC Global 1 vCPU / 2 GB RAM / 20 GB SSD**,
Ubuntu 24.04 (nếu nhà cung cấp giao 26.04 thì script vẫn chạy: nó đọc `/etc/os-release` và tự thêm kho
PGDG/NodeSource khi bản Ubuntu chưa có Postgres 16/Node LTS). Gồm:

| Thành phần | Chạy ở đâu | Ghi chú |
|---|---|---|
| `ninja-game.service` — backend game (auth HTTP + WebSocket, `work/server/index.js`) | `/opt/ninja/work/server`, user `ninja` | nghe `0.0.0.0:8899`, ufw mở đúng cổng này |
| `ninja-admin.service` — GM console (`work/admin/server.js`) | `/opt/ninja/work/admin` | **chỉ** `127.0.0.1:8890`, vào bằng `ssh -L` |
| PostgreSQL 16 | cùng máy, chỉ `localhost:5432` | tham số cho **1 vCPU / 2 GB** (`shared_buffers 256MB`, `max_connections 40`, `work_mem 2MB`, tắt parallel workers), DB `ninja` (+ `ninja_test`) |
| `ninja-backup.timer` | hằng ngày 03:30 | `pg_dump` → `/var/backups/ninja-game`, giữ 14 bản |
| `ninja-purge.timer` | hằng ngày 04:00 (**sau** sao lưu) | tự xoá vĩnh viễn tài khoản đã xoá mềm quá 30 ngày (`purge.sh` → `work/admin/purge.js`, audit `actor=system`); từ chối chạy nếu hôm nay chưa có marker sao lưu `.last-ok` |
| Caddy (tuỳ chọn, `tls.sh`) | khi có tên miền | https + wss, tự lo Let's Encrypt |

Không có bí mật nào trong repo: mật khẩu Postgres sinh **trên VPS**, nằm trong
`/opt/ninja/.config/ninja-game/db.env` (mode 600, user `ninja`), không in ra log/màn hình.
Địa chỉ IP của VPS cũng **không** ghi vào repo — mọi lệnh đọc từ biến `NINJA_VPS`.

## Chuẩn bị một lần trên máy dev (đặt biến cho cả phiên làm việc)

```bash
export NINJA_VPS=<ip-VPS>                      # IP của VPS Onidel (dán vào ô này, KHÔNG ghi vào file nào trong repo)
export SSH_KEY=~/.ssh/ninja_vps_ed25519        # khoá triển khai của dự án, đã có trên máy này
ssh-keygen -l -f "$SSH_KEY.pub"                # kiểm: ... ninja-game-deploy (ED25519)
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'uname -a' # vào được là xong
```

Khoá `~/.ssh/ninja_vps_ed25519` (comment `ninja-game-deploy`) đã được đưa người dùng dán vào VPS lúc
đặt mua, nên **không cần tạo khoá mới**. `update.sh` tự dùng khoá này nếu có (`--identity <file>` để đổi).

## Việc người dùng phải làm

### 1. Đăng nhập VPS bằng khoá (một lần — xem "Chuẩn bị" ở trên)

Nếu Onidel chưa có khoá công khai (ví dụ bạn vừa cài lại máy dev), dán khoá này vào panel của Onidel
hoặc `ssh-copy-id`:

```bash
ssh-copy-id -i "$SSH_KEY.pub" "root@$NINJA_VPS"      # hoặc dán nội dung $SSH_KEY.pub vào panel Onidel
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'uname -a'       # vào được là xong
```

### 2. Chạy MỘT lệnh từ máy này (trong clone dự án)

```bash
cd ~/Downloads/ninja-worktrees/<clone>
NINJA_VPS=<ip-VPS> bash work/deploy/update.sh --admin-user hokage_gm
```

Lần đầu, lệnh này tự: đẩy code đã review (commit `master`) → cài Node LTS + Postgres 16 → tạo user
`ninja` + `/opt/ninja` → sinh `db.env` → `citext` + migrate → systemd → ufw (chỉ SSH + 8899) →
**tắt đăng nhập SSH bằng mật khẩu (chỉ còn khoá)** → swap 2 GB → bật sao lưu hằng ngày. Các lần sau
chỉ: đẩy code → `npm ci` → migrate → **dừng game chờ ghi xong** → khởi động lại → health check.

Đăng nhập VPS: lần đầu bằng **root + khoá** (Onidel cấp). `install.sh` tạo user hệ thống `ninja`
(shell `nologin`, không vào SSH được) và tắt đăng nhập root bằng mật khẩu nhưng **giữ** đăng nhập root
bằng khoá — nhờ vậy `update.sh` vẫn chạy được mà không ai dò được mật khẩu. `install.sh` có chốt an
toàn: chỉ tắt mật khẩu khi `/root/.ssh/authorized_keys` đã có khoá, và `sshd -t` sai thì bỏ file vừa
ghi (không tự khoá mình ra ngoài).

Muốn xem trước sẽ đẩy file gì (không cần VPS, không gọi mạng):

```bash
bash work/deploy/update.sh --dry-run
```

### 3. Kiểm sau khi cài

```bash
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'systemctl --no-pager status ninja-game ninja-admin | head -20'
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'journalctl -u ninja-game -n 30 --no-pager'
curl -s http://$NINJA_VPS:8899/static/clientConfigData.json          # phải trả {"hotfix":[]}
```

### 3b. Kiểm đầy đủ bằng một lệnh: `verify.sh` (chạy từ máy dev)

```bash
NINJA_VPS=<ip> bash work/deploy/verify.sh            # journey + multi + tải 100 bot × 3 server × 3 phút
NINJA_VPS=<ip> bash work/deploy/verify.sh --quick    # 20 s tải (thử nhanh sau mỗi lần cập nhật)
bash work/deploy/verify.sh --dry-run                 # in ra sẽ chạy gì (không đụng mạng)
```

`verify.sh` mở **SSH tunnel** tới cổng game (và cổng Postgres) của VPS rồi chạy đúng các công cụ của
regress trên máy dev: `journey.js` (hành trình người chơi mới, đối chiếu đặc tả), `multi.js` (5 người
chơi song song + đối chiếu ledger Postgres **thật** của VPS), `load_test.js`
(`LOAD_BOTS=100 LOAD_SERVERS=3`, 3 phút, không restart/không ngắt socket server thật). Trong lúc chạy
tải, nó lấy **RSS + CPU + load average + RAM trống của VPS qua ssh** và in bảng cuối:

```
PASS  tải 100×3 hợp lệ: p95 42.1 ms, lỗi bất thường 0
PASS  p95 42.1 ms < 200 ms
PASS  RSS tiến trình game đỉnh 210 MB < 900 MB (MemoryMax=1G)
[verify.sh] load average 1 phút cao nhất: 0.81 · RAM trống thấp nhất: 940 MB
TỔNG: 12 kiểm tra, 0 FAIL — PASS
```

Ngưỡng (exit 1 nếu vi phạm): **p95 < 200 ms**, **0 lỗi bất thường**, **RSS game < 900 MB**. Log từng
bước ở `work/tools/reports/T9/verify/`. Lưu ý: `multi.js` tạo 5 tài khoản test trên DB thật của VPS
(xoá được trong trang Tài khoản của GM console); muốn bỏ qua bước nào thì `--skip-journey` / `--skip-load`.

### 4. Mở GM console (admin) — luôn qua SSH tunnel

```bash
ssh -i "$SSH_KEY" -L 8890:127.0.0.1:8890 "root@$NINJA_VPS"
# để cửa sổ đó mở, rồi trên máy mình vào:  http://127.0.0.1:8890
```

Cổng 8890 **không** mở trên ufw và service chỉ bind loopback, nên không ai ngoài đường tunnel vào được.

Cách nhanh: `NINJA_VPS=<ip> bash work/deploy/admin_tunnel.sh` rồi mở **http://127.0.0.1:8891** (cổng 8891 để
không đụng admin local 8890; đổi bằng `LOCAL_PORT=`). Tên GM phải ≥ 4 ký tự.

- Tài khoản GM đầu tiên: tạo bằng `--admin-user <tên>` ở bước 2. Mật khẩu sinh ngẫu nhiên, **không in
  ra màn hình** — đọc khi cần: `ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'cat /opt/ninja/.config/ninja-game/admin_owner.txt'`
  (file 600). Đổi mật khẩu: tạo lại tài khoản khác bằng
  `sudo bash /opt/ninja/work/deploy/install.sh --admin-user hokage_gm2` (trên VPS) rồi xoá tài khoản cũ trong trang Thiết lập GM.

## Cập nhật code về sau

```bash
# 1. trên nhánh master đã review + merge xong, ở clone này:
git fetch main && git log --oneline -3 main/master
# 2. đẩy lên VPS:
NINJA_VPS=<ip-VPS> bash work/deploy/update.sh
```

Điều gì xảy ra trên VPS (`activate.sh`): kiểm cú pháp + nạp thử bảng handler (sai thì **không** restart)
→ chụp bản code cũ (lùi được) → `npm ci --omit=dev` → `node db/migrate.js` → `systemctl stop ninja-game`
(systemd gửi SIGTERM, `index.js` **chờ mọi lần ghi Postgres xong** rồi mới thoát) → `start` → health
check. Nhờ vậy cập nhật giữa giờ chơi không mất lệnh nào người chơi đã thấy thành công, tối đa chờ 15 s
(`STOP_GRACE_MS`) / 30 s (`TimeoutStopSec`).

Lùi về bản code trước (khi bản mới chạy sai):

```bash
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'ls -1t /var/backups/ninja-game/code-*.tar.gz | head -3'
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'tar xzf /var/backups/ninja-game/code-<ts>.tar.gz -C /opt/ninja && systemctl restart ninja-game ninja-admin'
```

## Sao lưu và kiểm khôi phục

```bash
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'systemctl list-timers ninja-backup.timer'          # nhịp 03:30 hằng ngày
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sudo bash /opt/ninja/work/deploy/backup.sh'        # sao lưu ngay (không cần chờ)
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sudo bash /opt/ninja/work/deploy/restore.sh --list'
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sudo bash /opt/ninja/work/deploy/restore.sh --check'   # KIỂM bản mới nhất
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sudo bash /opt/ninja/work/deploy/backup.sh --check'    # kiểm đọc lại MỌI bản
# Tự xoá vĩnh viễn tài khoản đã xoá mềm quá 30 ngày (chạy 04:00, sau sao lưu; cần marker .last-ok hôm nay)
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'systemctl list-timers ninja-purge.timer'
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sudo bash /opt/ninja/work/deploy/purge.sh --dry-run'   # in danh sách sẽ xoá
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'journalctl -u ninja-purge -n 30'                       # nhật ký lần chạy
```

`restore.sh --check` khôi phục bản dump vào **chỗ tạm** (database tạm, hoặc schema tạm nếu không có
quyền tạo database), so số dòng các bảng cốt lõi (`accounts`, `characters`, `ledger`, …) với DB đang
chạy, in `PASS`/`FAIL` rồi xoá chỗ tạm — không đụng dữ liệu thật. Khôi phục thật (mất dữ liệu sau
thời điểm sao lưu, dịch vụ bị dừng trong lúc làm):

```bash
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sudo bash /opt/ninja/work/deploy/restore.sh --to ninja --file /var/backups/ninja-game/ninja-<ts>.dump --force'
```

Bản sao lưu nằm trong `/var/backups/ninja-game` (chỉ root đọc). Nên **kéo về máy khác** định kỳ:
`rsync -av -e "ssh -i $SSH_KEY" "root@$NINJA_VPS":/var/backups/ninja-game/ ~/backup-ninja/`.

## Tuỳ chọn: tên miền + TLS (https/wss)

Chỉ làm khi đã trỏ tên miền về IP VPS:

```bash
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sudo bash /opt/ninja/work/deploy/tls.sh game.example.com you@example.com'
```

`tls.sh` cài Caddy làm reverse proxy, đổi game về `127.0.0.1:8899` (dân mạng chỉ vào qua 443), ufw mở
80/443 và **đóng** cổng 8899. Sau đó client phải trỏ `https://game.example.com/` + `wss://game.example.com/`
(`work/client/src/mainCtrl/Game.js`, và bản đóng gói ở T8b) — không dùng `IP:cổng` nữa.

## Đổi cổng / xem log / xử lý sự cố

```bash
# đổi cổng game (ví dụ 9000): sửa /etc/ninja-game/deploy.env rồi
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sed -i "s/^MOCK_PORT=.*/MOCK_PORT=9000/" /etc/ninja-game/deploy.env \
  && ufw allow 9000/tcp && ufw delete allow 8899/tcp && systemctl restart ninja-game'
# log
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'journalctl -u ninja-game -f'        # game
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'journalctl -u ninja-admin -f'       # GM console
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'journalctl -u ninja-backup -n 20'   # sao lưu
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'sudo -u postgres psql -d ninja -c "select count(*) from characters"'
# xem TỪNG lệnh người chơi gửi (chỉ để debug, log rất nhiều):
ssh -i "$SSH_KEY" "root@$NINJA_VPS" 'mkdir -p /etc/systemd/system/ninja-game.service.d \
  && printf "[Service]\nEnvironment=MOCK_LOG_CMDS=1\n" > /etc/systemd/system/ninja-game.service.d/debug.conf \
  && systemctl daemon-reload && systemctl restart ninja-game'
# tắt lại: rm file debug.conf rồi daemon-reload + restart
# ổ đĩa đầy: journald đã giới hạn 400 MB; kiểm: journalctl --disk-usage; df -h; du -sh /var/backups/ninja-game
```

Sự cố thường gặp:

| Hiện tượng | Kiểm / sửa |
|---|---|
| `update.sh` báo không SSH được | thêm khoá công khai vào `~/.ssh/authorized_keys` của VPS; thử `ssh -i "$SSH_KEY" "root@$NINJA_VPS"` |
| game không lên sau cập nhật | `journalctl -u ninja-game -n 80`; lùi code (mục "Cập nhật code") |
| "Không kết nối được máy chủ" trên client | `curl http://IP:8899/static/clientConfigData.json`; ufw `status`; cổng trong `/etc/ninja-game/deploy.env` |
| Postgres từ chối kết nối | `systemctl status postgresql`; `sudo -u ninja env HOME=/opt/ninja psql -c 'select 1'` |
| máy hết RAM (OOM) | `free -m`, `journalctl -k | grep -i oom`; `MemoryMax` của 2 service; giảm số server |

## Các file trong thư mục này

| File | Chạy ở đâu | Việc |
|---|---|---|
| `install.sh` | VPS (root, chạy lại được) | cài toàn bộ hệ thống, sinh `db.env`, migrate, systemd, ufw, swap, `--dry-run` để xem trước |
| `update.sh` | máy dev | đẩy đúng commit `master` lên VPS rồi chạy `activate.sh`/`install.sh`; `--dry-run` in danh sách file |
| `activate.sh` | VPS (root) | `npm ci --omit=dev`, migrate, dừng chờ ghi xong, restart, health check, chụp bản code cũ |
| `backup.sh` | VPS (root / systemd timer) | `pg_dump -Fc`, kiểm đọc lại, giữ 14 bản; ghi marker ngày `.last-ok`; `--check` kiểm mọi bản |
| `purge.sh` | VPS (root / systemd timer) | gọi `work/admin/purge.js` (cùng lõi xoá vĩnh viễn với web admin) sau khi có marker sao lưu hôm nay; `--dry-run` in danh sách |
| `restore.sh` | VPS (root) | `--list`, `--check` (kiểm khôi phục), `--to <db> --force` (khôi phục thật) |
| `verify.sh` | máy dev | kiểm sau triển khai: journey + multi + tải 100×3, in p95/lỗi/RSS/CPU của VPS, FAIL nếu p95 ≥ 200 ms |
| `tls.sh` | VPS (root, tuỳ chọn) | Caddy https + wss khi có tên miền |
| `hotfix.sh` | máy dev | **T14**: phát hành/lùi bản CẬP NHẬT NÓNG (activate nguyên tử); `--dry-run`, `--rollback [--to v] [--base <gói>]`, `--status` |
| `hotfix_remote.sh` | VPS (do `hotfix.sh` đẩy lên) | giải nén bản cập nhật, kiểm md5/manifest, đổi `current`, ghi history; lệnh `rollback` kiểu cũ **bị bỏ** (báo lỗi, chỉ sang roll-forward) |
| `hotfix_verify.js` | máy dev + VPS | kiểm version/md5/size của bộ cập nhật, chặn tệp lạ trước khi đẩy |
| `common.sh` | được `source` | hằng số + hàm dùng chung (không chứa bí mật) |
| `systemd/*` | được `install.sh` cài | unit của game/admin/sao lưu + hẹn giờ |

`update.sh` chỉ đẩy `work/server`, `work/admin`, `work/deploy` và
`work/decoded/res_vn/res/ConfigData.json` (config thật mà server dùng) — **không** đẩy `work/ipa`,
`work/client`, `work/decoded` khác, `node_modules`, `*.log`, `*.ipa`, `*.apk`; tổng phải dưới 50 MB
(`update.sh` chặn ngay trên máy dev). Dung lượng hiện tại ~8,4 MB / 107 file.

## Cập nhật nóng (T14/J58) — sửa client mà người chơi KHÔNG phải tải gói mới

Bộ phát là **LỚP ĐÈ**: `project.manifest` phát đi chỉ chứa khoá có nội dung KHÁC gói gốc (kèm md5, size) và
`"overlay": true`, không chứa toàn bộ gói — nên cùng một bộ dùng được cho cả Android lẫn iOS (iPhone thiếu
615 khoá `res/BGM/*.mp3` của APK, trước đây bị đòi tải ⇒ 404). Đường phát: `work/tools/hotfix/make.js` sinh
bộ tệp lớp đè + manifest; `work/deploy/hotfix.sh` đẩy lên
`/var/lib/ninja/hotfix` trên VPS và đổi symlink `current` NGUYÊN TỬ. Máy chủ game (`hotfix_store.js`) phát
thư mục đó ở `/static/hotfix/<lang>/...`; app native tự tải khi mở.

```bash
# 1. Sinh bộ cập nhật: so client hiện tại với GÓI GỐC (lớp đè của bản này, không cần bản trước)
# ĐỊA CHỈ PHẢI LÀ ĐỊA CHỈ CÔNG KHAI (client tải manifest/assets từ đây) — KHÔNG dùng IP:8899 nội bộ:
node work/tools/hotfix/make.js --base dist/hokage-naruto-1.0.5.apk --version 1.0.5.1 --server https://hokage-naruto.duckdns.org
node work/tools/hotfix/make.js --base dist/hokage-naruto-1.0.5.apk --version 1.0.5.2 --server https://hokage-naruto.duckdns.org
# 2. Xem trước rồi phát hành (đẩy + kiểm md5/manifest trên VPS + đổi symlink)
NINJA_VPS=<ip> bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.5.2 --dry-run
NINJA_VPS=<ip> bash work/deploy/hotfix.sh --dir work/hotfix-out/vn/1.0.5.2
# ★ J297 (17/11): bản 1.0.7.60 đóng bằng "--server <ip>:8899" ⇒ manifest phát ra trỏ
# http://<ip>:8899 (cổng không mở) ⇒ Android kẹt "Đang load.../Có lỗi khi hiển thị dữ liệu" trong khi
# iOS (đã có sẵn bản nóng) vẫn vào. Kiểm trước khi phát: version.manifest phải có
# "packageUrl":"https://hokage-naruto.duckdns.org/static/hotfix/vn/" (công cụ đã tự dùng https cho host
# công khai, nhưng vẫn phải truyền ĐÚNG domain).
# 3. LÙI BẢN = phát bản MỚI có lớp đè của bản đích (không trỏ symlink về bản cũ, không cần gói gốc)
NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --to 1.0.5.1
NINJA_VPS=<ip> bash work/deploy/hotfix.sh --rollback --to pkg   # bản ĐẦU TIÊN hỏng (history không có bản trước ⇒ mặc định): bản rỗng ⇒ máy xoá hết tệp đè, chạy code gói
NINJA_VPS=<ip> bash work/deploy/hotfix.sh --status
```

- Version hotfix = `<version app>.<n>`; 3 phần đầu phải trùng version gói, và app cũ hơn thì client **bỏ qua**
  bản cập nhật của bản app khác (vẫn chơi code trong gói). **Version chỉ TĂNG** (client không nhận bản ≤
  version trong máy) và phải lớn hơn mọi bản đã phát (`make.js`/`rollback.js` chặn nếu không).
- Bộ phát hành = **lớp đè của bản đó**: tệp đổi của client (JS trong `work/client/src`, ảnh/config đã Việt
  hoá trong `work/decoded` có cặp `.orig.*`, tệp thương hiệu) mà nội dung KHÁC gói gốc; nội dung luôn lấy
  từ client nguồn (không lấy từ gói) — `make.js` từ chối phát tệp không có trong client nguồn. `res/ConfigData.json`,
  `res/language/*`, `src/Config*.js` **không bao giờ** vào lớp đè. Không cần `--prev`: máy ở bản nào cũng về
  đúng bản đích vì khoá rời lớp đè thì client xoá tệp đè và engine đọc lại tệp trong gói.
- **Lùi bản = ROLL-FORWARD** (`work/tools/hotfix/rollback.js`): đọc `history` + `releases/` trên VPS (chỉ
  đọc), sinh bản MỚI có version cao hơn mọi version đã từng phát, **lớp đè = lớp đè của bản đích V** với tệp
  lấy từ bộ V trên VPS (không cần gói gốc), chạy `hotfix_verify` rồi activate nguyên tử. Không có đường lùi
  bằng symlink nữa (nó không tới được máy đã nhận bản mới).
- **GIỚI HẠN:** bản cập nhật **làm hỏng chính bước khởi động** (`AssetsManager.js`, `InitScene.js`,
  `Files.js`, `main.js`) thì app chết TRƯỚC khi `AssetsManager` chạy ⇒ máy đã nhận **không tự cứu được**
  (roll-forward cũng không tới). `make.js`/`hotfix.sh` in **CẢNH BÁO RÕ** khi bộ đụng 4 tệp này
  (`changes.json` có `bootCritical`): phải kiểm trên máy thật trước khi phát hành, hoặc chuẩn bị gói mới.
  `main.js` không sửa được qua hotfix (chạy trước AssetsManager).
- **Bắt buộc một lần build gói mới** cho bản phát hành đầu tiên có bật cơ chế này (gói 1.0.5x): các gói
  đã phát hành trước đây (1.0.1–1.0.4) không gọi AssetsManager và loại thư mục writable khỏi search path.
- Dữ liệu phát hành nằm ngoài git (`work/hotfix-out/` trên máy dev, `/var/lib/ninja/hotfix` trên VPS).
  Lùi bản không xoá bản nào (bản cũ vẫn nằm trong `releases/`), nên phát hành/lùi tiếp được ngay.

## Giới hạn đã biết

- Cấu hình này chạy **1 tiến trình game + 1 admin + Postgres trên cùng máy**, mục tiêu **3 server × 100
  người** trên 1 vCPU / 2 GB. Đo thật bằng `verify.sh` (tải 100 bot/server); nếu p95 ≥ 200 ms hoặc RSS
  chạm 900 MB thì giảm số server/người hoặc nâng gói (2 vCPU / 4 GB). Đông hơn nữa: tách Postgres sang
  máy riêng.
- `verify.sh` chạy `multi.js` nên **tạo 5 tài khoản test** trên DB thật của VPS (xoá trong GM console →
  Tài khoản). `load_test.js` được đặt `LOAD_RESTART=0 LOAD_KILL_PCT=0` để không restart/ngắt socket
  người chơi thật.
- `update.sh` giải nén **đè**; file nào bị xoá khỏi git thì vẫn còn trên VPS (hiếm) — xoá tay nếu cần.
- Trạng thái chung của server (chat thế giới, cấp bang, bộ đếm phòng raid) nằm trong RAM nên mất khi
  restart như trước (state nhân vật đã lưu Postgres và không mất).
- `work/server/node_modules` đang được git theo dõi (chưa ignore) nên `git archive` có mang theo, nhưng
  `update.sh` **không** giải nén nó và VPS luôn chạy `npm ci --omit=dev` để có bản cài đúng.

- **T31/J107 — bảo trì toàn bộ:** trước khi chạy `update.sh` khi thay đổi lớn (migration, đổi cấu trúc
  DB), vào GM console → **Đóng / mở server** → **Bảo trì tất cả server** (đếm ngược N phút, 0 = ngay):
  người online nhận câu thông báo, dữ liệu vừa đổi ghi xong mới bị ngắt (Login mã 7); xong bấm **Mở lại tất cả**.

## Bản web (https://hokage-naruto.duckdns.org) — 12/11/2026
Caddy trên VPS (`/etc/caddy/Caddyfile` = `work/tools/web/Caddyfile`) phát `/var/www/hokage-web` + chuyển `/auth`,
`/rpc` (WebSocket), `/static/*` vào server game 127.0.0.1:8899; `/__*` không mở ra ngoài. SSL Let's Encrypt, Caddy
tự gia hạn. Chạy hoàn toàn trên VPS (tắt máy dev vẫn chạy). Cập nhật bản web sau khi sửa game:
```bash
cd ~/Downloads/ninja-worktrees/master
WEB_HOST=hokage-naruto.duckdns.org bash work/tools/web/build_web.sh
rsync -az --delete -e "ssh -i ~/.ssh/ninja_vps_ed25519" work/web-out/ root@192.206.117.29:/var/www/hokage-web/
```
Phát hành bình thường vẫn là: `NINJA_VPS=<ip> bash work/deploy/update.sh` (server/admin) + `hotfix.sh --dir
work/hotfix-out/vn/<bản>` (app) → rồi build + rsync bản web nếu có sửa client.
