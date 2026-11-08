#!/usr/bin/env bash
# Mở web admin (GM console) của VPS trên máy mình qua SSH — admin trên VPS chỉ nghe 127.0.0.1:8890, không
# mở ra Internet. Chạy rồi mở trình duyệt: http://127.0.0.1:${LOCAL_PORT:-8891}  (Ctrl+C để đóng)
#
#   NINJA_VPS=<ip> bash work/deploy/admin_tunnel.sh
#   NINJA_VPS=<ip> LOCAL_PORT=8892 bash work/deploy/admin_tunnel.sh   # nếu 8891 đang bận
#
# Cổng mặc định 8891 (không phải 8890) để không đụng admin local đang chạy trên máy dev.
# Mật khẩu tài khoản GM đầu tiên (gm1, owner) do install.sh sinh, nằm TRÊN VPS (chỉ root đọc):
#   ssh -i ~/.ssh/ninja_vps_ed25519 root@<ip> cat /opt/ninja/.config/ninja-game/admin_owner.txt
# Đăng nhập xong nên đổi mật khẩu / tạo thêm tài khoản GM ở trang "Thiết lập GM".
set -euo pipefail
HOST=${NINJA_VPS:?cần NINJA_VPS=<ip VPS>}
case "$HOST" in *@*) ;; *) HOST="root@$HOST" ;; esac
KEY=${SSH_KEY:-$HOME/.ssh/ninja_vps_ed25519}
LOCAL_PORT=${LOCAL_PORT:-8891}
if (exec 3<>"/dev/tcp/127.0.0.1/$LOCAL_PORT") 2>/dev/null; then
  echo "cổng $LOCAL_PORT trên máy này đang bận — đặt LOCAL_PORT=<cổng khác>" >&2; exit 1
fi
echo "Web admin VPS: http://127.0.0.1:$LOCAL_PORT   (Ctrl+C để đóng)"
exec ssh -i "$KEY" -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -N \
  -L "127.0.0.1:$LOCAL_PORT:127.0.0.1:8890" "$HOST"
