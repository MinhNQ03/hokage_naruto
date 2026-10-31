#!/usr/bin/env bash
# TLS TUỲ CHỌN — chỉ chạy khi đã có TÊN MIỀN trỏ về IP của VPS (bản chạy bằng IP thì bỏ qua file này).
#
#   sudo bash /opt/ninja/work/deploy/tls.sh game.example.com you@example.com
#
# Việc nó làm:
#   • cài Caddy (reverse proxy tự lo Let's Encrypt, tự gia hạn) và dựng proxy https + wss cho cổng game;
#   • đổi cổng game về 127.0.0.1 (drop-in systemd) để dân mạng chỉ vào được qua Caddy (443/80);
#   • ufw: mở 80/443, ĐÓNG cổng game trực tiếp (không còn ai nối thẳng IP:cổng được nữa);
#   • kiểm bằng chính https://<tên miền>/… rồi in ra địa chỉ client phải dùng.
#
# Sau khi chạy: client (work/client/src/mainCtrl/Game.js) và bản đóng gói T8b phải trỏ
#   https://<tên miền>/   (auth HTTP)   và   wss://<tên miền>/   (WebSocket)  — KHÔNG dùng IP:cổng nữa.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=./common.sh
. "$HERE/common.sh"

DOMAIN=""
EMAIL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --email) EMAIL=${2:-}; shift ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    -*) die "tham số lạ: $1 (xem --help)" ;;
    *) if [ -z "$DOMAIN" ]; then DOMAIN=$1; elif [ -z "$EMAIL" ]; then EMAIL=$1; else die "quá nhiều tham số: $1"; fi ;;
  esac
  shift
done
[ -n "$DOMAIN" ] || die "cách dùng: sudo bash $0 <tên-miền> [email]   (--dry-run để xem trước)"
case "$DOMAIN" in *.*) ;; *) die "'$DOMAIN' không giống tên miền (phải có dấu chấm, vd game.example.com)" ;; esac
# --dry-run chạy được trên máy dev (không root) để kiểm script mà không cần VPS/tên miền.
[ "$DRY" = 1 ] || need_root
load_deploy_env
MOCK_PORT=${MOCK_PORT:-$GAME_PORT}
GAME_PORT=$MOCK_PORT

step "1/6 Kiểm tra tên miền đã trỏ về VPS này"
if [ "$DRY" = 1 ]; then
  log "  (dry-run) sẽ so IP công khai của VPS với bản ghi DNS của $DOMAIN"
else
  PUB_IP=$(curl -fsS -m 10 https://api.ipify.org 2>/dev/null || curl -fsS -m 10 https://ifconfig.me 2>/dev/null || echo "")
  RESOLVED=$(getent hosts "$DOMAIN" | awk '{print $1; exit}' || true)
  log "IP công khai của VPS: ${PUB_IP:-?} | $DOMAIN trỏ tới: ${RESOLVED:-chưa phân giải}"
  if [ -n "$PUB_IP" ] && [ -n "${RESOLVED:-}" ] && [ "$PUB_IP" != "$RESOLVED" ]; then
    warn "$DOMAIN chưa trỏ đúng về $PUB_IP — Let's Encrypt sẽ không cấp được chứng chỉ. Sửa DNS rồi chạy lại."
  fi
fi

step "2/6 Cài Caddy"
if command -v caddy >/dev/null 2>&1; then
  log "  đã có $(caddy version)"
else
  run apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https curl gnupg
  run_sh "curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg"
  run_sh "curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list"
  run apt-get update -qq
  run apt-get install -y -qq caddy
fi

step "3/6 Cấu hình Caddy: https (auth HTTP) + wss (WebSocket) cho cổng game"
# Caddy tự xử lý WebSocket (Upgrade) nên chỉ cần một reverse_proxy: client dùng https:// cho /auth và
# wss:// cho socket — cả hai đi chung cổng 443 tới 127.0.0.1:$GAME_PORT.
CADDY_EMAIL_LINE=""
[ -n "$EMAIL" ] && CADDY_EMAIL_LINE="	email $EMAIL"
CHANGED=0
write_file /etc/caddy/Caddyfile 644 root:root <<EOF
# Sinh bởi work/deploy/tls.sh (chạy lại sẽ giữ nếu nội dung không đổi).
{
$CADDY_EMAIL_LINE
	# Máy nhỏ: đừng giữ log truy cập quá lâu.
	log default {
		output file /var/log/caddy/ninja-access.log {
			roll_size 20MiB
			roll_keep 5
		}
	}
}

$DOMAIN {
	encode zstd gzip

	# /auth (đăng ký/đăng nhập), /static/..., /rpc (WebSocket) — đều nằm trong 127.0.0.1:$GAME_PORT.
	reverse_proxy 127.0.0.1:$GAME_PORT {
		header_up X-Real-IP {remote_host}
		# WebSocket cần giữ kết nối lâu: game giữ socket suốt phiên chơi.
		transport http {
			read_timeout 1h
			write_timeout 1h
		}
	}

	header {
		-Server
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options "nosniff"
	}
}
EOF
run install -d -m 755 -o caddy -g caddy /var/log/caddy
run caddy validate --config /etc/caddy/Caddyfile
run systemctl enable caddy
run systemctl restart caddy

step "4/6 Đưa cổng game về loopback (chỉ Caddy được vào)"
CHANGED=0
run install -d -m 755 /etc/systemd/system/ninja-game.service.d
write_file /etc/systemd/system/ninja-game.service.d/tls.conf 644 root:root <<'EOF'
# tls.sh: có tên miền + Caddy → game KHÔNG nghe ra ngoài nữa, mọi thứ đi qua https/wss của Caddy.
[Service]
Environment=MOCK_HOST=127.0.0.1
EOF
run systemctl daemon-reload
run systemctl restart ninja-game

step "5/6 ufw: mở 80/443, đóng cổng game trực tiếp"
run ufw allow 80/tcp comment "Caddy: ACME + chuyển hướng https"
run ufw allow 443/tcp comment "Caddy: https + wss"
# Không để dân mạng nối thẳng IP:cổng (bỏ qua TLS) — đường vào duy nhất là https/wss.
if ufw status | grep -q "^${GAME_PORT}/tcp"; then
  run ufw delete allow "${GAME_PORT}/tcp" || warn "không xoá được luật ${GAME_PORT}/tcp (xoá tay: ufw delete allow ${GAME_PORT}/tcp)"
fi
run ufw --force reload

step "6/6 Kiểm chứng https + wss"
if [ "$DRY" = 1 ]; then
  log "(dry-run) bỏ qua kiểm chứng mạng"
  exit 0
fi
OK=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS -m 10 -o /dev/null "https://$DOMAIN/static/clientConfigData.json"; then OK=1; break; fi
  log "  chờ chứng chỉ/Let's Encrypt… ($i/10)"; sleep 6
done
[ "$OK" = 1 ] || die "https://$DOMAIN chưa trả lời — kiểm: journalctl -u caddy -n 50 (DNS đã trỏ đúng chưa?)"
log "OK   https://$DOMAIN/static/clientConfigData.json"
# wss: bắt tay WebSocket qua TLS (101 Switching Protocols). Không cần đăng nhập: chỉ kiểm đường nối.
WSS_CODE=$(curl -s -m 10 -o /dev/null -w '%{http_code}' \
  -H "Connection: Upgrade" -H "Upgrade: websocket" -H "Sec-WebSocket-Version: 13" \
  -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" "https://$DOMAIN/rpc" || echo 000)
if [ "$WSS_CODE" = 101 ]; then
  log "OK   wss://$DOMAIN/rpc bắt tay được (101)"
else
  warn "wss://$DOMAIN/rpc trả $WSS_CODE (cần 101) — kiểm: journalctl -u caddy -n 50; game có nghe 127.0.0.1:$GAME_PORT?"
fi

cat <<EOF

$(printf '%s' "$C_OK")XONG (tls.sh)$(printf '%s' "$C_OFF")
  https/wss : https://$DOMAIN/   và   wss://$DOMAIN/     (Caddy → 127.0.0.1:$GAME_PORT)
  chứng chỉ : tự gia hạn (Caddy); log /var/log/caddy/ninja-access.log, journalctl -u caddy
  client    : trỏ về https://$DOMAIN/ + wss://$DOMAIN/ (work/client/src/mainCtrl/Game.js, và T8b khi đóng gói)
  admin     : KHÔNG đổi — vẫn 127.0.0.1:${ADMIN_PORT} qua `ssh -L ${ADMIN_PORT}:127.0.0.1:${ADMIN_PORT}`
EOF
