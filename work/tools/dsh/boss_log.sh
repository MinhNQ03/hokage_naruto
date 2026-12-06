#!/usr/bin/env bash
# J476 — tra log trận Boss Guild ([gboss]) + Huyết Nguyệt ([coboss-fight]) trên prod, CHỈ ĐỌC journalctl.
#   bash work/tools/dsh/boss_log.sh                    # 6 giờ gần nhất, mọi trận
#   bash work/tools/dsh/boss_log.sh --since "2026-12-04 10:00" --pid 25
#   bash work/tools/dsh/boss_log.sh --flag             # chỉ trận có cờ (ratio/big/cut/nodef/simerr/left)
#   bash work/tools/dsh/boss_log.sh --raw              # in nguyên dòng JSON (để tái hiện: seed + ids + hp0)
#   bash work/tools/dsh/boss_log.sh --pid 38 --team    # J490: đội lúc đánh (tên ninja, chỉ số, bí kíp) + sát thương từng ninja (từ snap)
#   bash work/tools/dsh/boss_log.sh --pid 38 --replay  # J490: chạy lại ĐÚNG từng trận bằng engine, so với log (khớp 100%?)
# Cờ: ratio = thua mà máu thực mất > 3× số trên màn · big = thua mà trừ > 30% máu lúc vào · cut = có hiệu ứng cắt máu tối đa.
set -euo pipefail
SINCE="-6h"; PID=""; ONLYFLAG=0; RAW=0; POST=""
while [ $# -gt 0 ]; do case "$1" in
  --since) SINCE="$2"; shift ;; --pid) PID="$2"; shift ;; --flag) ONLYFLAG=1 ;; --raw) RAW=1 ;; --team) RAW=1; POST="--team-only" ;; --replay) RAW=1; POST="--replay" ;; *) echo "tham số lạ: $1"; exit 2 ;; esac; shift; done
HOST="root@${NINJA_VPS:?cần NINJA_VPS=<ip>}"
ssh -i ~/.ssh/ninja_vps_ed25519 -o ConnectTimeout=10 "$HOST" "journalctl -u ninja-game --since '$SINCE' --no-pager -o short-iso | grep -E '\[(gboss|coboss-fight|csboss)\] \{'" \
| PID="$PID" ONLYFLAG="$ONLYFLAG" RAW="$RAW" node -e '
const rl = require("readline").createInterface({ input: process.stdin }); const f = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + "tỷ" : n >= 1e6 ? (n / 1e6).toFixed(1) + "tr" : String(n));
let n = 0;
rl.on("line", (l) => {
  const m = l.match(/^(\S+) .*?\[(gboss|coboss-fight|csboss)\] (\{.*\})$/); if (!m) return;
  let j; try { j = JSON.parse(m[3]); } catch (e) { return; }
  const pids = m[2] !== "coboss-fight" ? [j.pid] : (j.team || []).map((t) => t.pid);
  if (process.env.PID && pids.indexOf(Number(process.env.PID)) < 0) return;
  if (process.env.ONLYFLAG === "1" && !j.flag) return;
  n++;
  if (process.env.RAW === "1") return console.log(m[1] + " [" + m[2] + "] " + m[3]);
  const t = m[1].slice(11, 19);
  if (m[2] === "csboss") return console.log([t, "LSV s" + j.sid + " pid" + j.pid, "bậc" + j.tier, "màn(tính) " + f(j.recD), "mất thật " + f(j.defLost), "cắt " + f(j.cut), "tổng " + f(j.total)].join(" | "));
  if (m[2] === "gboss") console.log([t, "GUILD s" + j.sid + " g" + j.gid + " pid" + j.pid, "bậc" + j.tier, j.win ? "THẮNG" : "thua", "màn " + f(j.recD), "mất " + f(j.defLost), "cắt " + f(j.cut), "×" + j.mul, "trừ " + f(j.dealt), "còn " + f(j.hp1), j.hd ? "từng ninja " + j.hd.map((x) => x[0] + ":" + f(x[1])).join(" ") : "", j.flag ? "⚑ " + j.flag : ""].join(" | "));
  else console.log([t, "HUYẾT NGUYỆT s" + j.sid + " " + j.room + " d" + j.diff, "pid " + pids.join(","), j.win ? "THẮNG" : "thua", "màn " + f(j.recD), "mất " + f(j.defLost), "cắt " + f(j.cut), j.pct + "%", j.flag ? "⚑ " + j.flag : ""].join(" | "));
});
rl.on("close", () => { if (process.env.RAW !== "1") console.log("— " + n + " trận"); });' \
| if [ -n "$POST" ]; then node "$(dirname "$0")/../sim/boss_replay.js" $([ "$POST" = "--team-only" ] && echo --team-only); else cat; fi
