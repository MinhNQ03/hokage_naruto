#!/usr/bin/env bash
# J462 — truy vết Đấu Hạng trên prod, CHỈ ĐỌC (journal mặc định; --db đọc bảng ranked_log 45 ngày, phiên READ ONLY).
#   bash work/tools/dsh/ranked_trace.sh --pid 25                      # 24 giờ gần nhất của người 25 (công + thủ)
#   bash work/tools/dsh/ranked_trace.sh --pid 25 --db --days 7        # 7 ngày từ DB (journal đã xoay vòng)
#   bash work/tools/dsh/ranked_trace.sh --ev settle,sweep --since -3h # lọc sự kiện, mọi người
#   bash work/tools/dsh/ranked_trace.sh --pid 25 --raw                # nguyên JSON (seed + đội ⇒ tái hiện trận)
#   bash work/tools/dsh/ranked_trace.sh --file journal.txt --pid 25    # đọc file log có sẵn (không ssh)
# Sự kiện: start game settle refund drop rej quit ttl sweep foegone buy claim season smail cup-seed cup-match cup-vote cup-mail
# Người thủ: dòng settle có def.pid ⇒ --pid khớp cả khi họ là BÊN BỊ ĐÁNH.
set -euo pipefail
SINCE="-24h"; PID=""; EV=""; RAW=0; DBM=0; DAYS=3; FILE=""
while [ $# -gt 0 ]; do case "$1" in
  --since) SINCE="$2"; shift ;; --pid) PID="$2"; shift ;; --ev) EV="$2"; shift ;; --raw) RAW=1 ;; --db) DBM=1 ;; --days) DAYS="$2"; shift ;; --file) FILE="$2"; shift ;;
  *) echo "tham số lạ: $1"; exit 2 ;; esac; shift; done
[[ -z "$PID" || "$PID" =~ ^[0-9]+$ ]] || { echo "--pid phải là số"; exit 2; }
[[ "$DAYS" =~ ^[0-9]+$ ]] || { echo "--days phải là số"; exit 2; }
if [ -n "$FILE" ]; then SRC=(grep -F "[rank] {" "$FILE"); else
HOST="root@${NINJA_VPS:?cần NINJA_VPS=<ip>}"
SSH=(ssh -i ~/.ssh/ninja_vps_ed25519 -o ConnectTimeout=10 "$HOST"); fi
if [ -n "$FILE" ]; then "${SRC[@]}"
elif [ "$DBM" = 1 ]; then
  W="t > now() - interval '$DAYS days'"
  [ -n "$PID" ] && W="$W AND (pid = $PID OR (d->'def'->>'pid')::bigint = $PID)"
  # phiên chỉ đọc: không thể ghi dù câu lệnh sai
  "${SSH[@]}" "PGOPTIONS='-c default_transaction_read_only=on' sudo -u postgres psql ninja -AtX -c \"SELECT to_char(t, 'YYYY-MM-DD\\\"T\\\"HH24:MI:SS') || ' [rank] ' || jsonb_build_object('ev', ev, 'pid', pid) || d FROM ranked_log WHERE $W ORDER BY id\""
else
  "${SSH[@]}" "journalctl -u ninja-game --since '$SINCE' --no-pager -o short-iso | grep -F '[rank] {'"
fi | PID="$PID" EV="$EV" RAW="$RAW" node -e '
const rl = require("readline").createInterface({ input: process.stdin });
const want = process.env.PID ? Number(process.env.PID) : 0, evs = process.env.EV ? process.env.EV.split(",") : null;
const sc = (s) => (s ? s.w + "–" + s.l : "");
let n = 0;
rl.on("line", (l) => {
  const m = l.match(/^(\S+ )?.*?\[rank\] (\{.*\})$/); if (!m) return; m[1] = m[1] && /^\d{4}-/.test(m[1]) ? m[1].trim() : "----------T--:--:--";
  let j; try { j = JSON.parse(m[2]); } catch (e) { return; }
  const def = j.def && j.def.pid;
  if (want && j.pid !== want && def !== want && !(j.seeds || []).includes(want) && j.a !== want && j.b !== want) return;
  if (evs && evs.indexOf(j.ev) < 0) return;
  n++;
  if (process.env.RAW === "1") return console.log(m[1] + " " + m[2]);
  const t = m[1].slice(5, 19).replace("T", " "), who = "pid" + j.pid, f = j.foe || {};
  const foe = f.fid ? (f.real ? "vs " + f.fid : "vs Ảnh" ) + (f.rev ? " (phục thù)" : "") + " rp" + f.rp : "";
  let s;
  switch (j.ev) {
    case "start": s = ["VÀO VÁN", who, "loạt " + j.sid + " Bo" + j.n + " ván " + j.g + " (" + j.w + "–" + j.l + ")", foe, j.charged ? "trừ 1 lượt → còn " + j.left : "không trừ lượt",
      "cấm " + j.ban, "bị cấm " + j.banned, j.lock && j.lock.length ? "nghỉ " + j.lock : "", "đội " + j.ids, "thủ " + j.def, "lực " + j.pa + "/" + j.pd, "lá " + j.ac + "/" + j.dc, "seed " + j.seed]; break;
    case "game": s = ["KẾT QUẢ VÁN", who, "loạt " + j.sid + " ván " + j.g, j.win ? "THẮNG" : "thua", "tỉ số " + j.w + "–" + j.l, j.done ? "HẾT LOẠT" : "", j.rec ? "" : "⚑ không biên bản", j.fb ? "⚑ so lực (engine tắt)" : ""]; break;
    case "settle": s = ["CHỐT RP", who, "loạt " + j.sid + " Bo" + j.n + " " + j.w + "–" + j.l, j.win ? "THẮNG" + (j.sweep ? " trắng" : "") : "THUA", j.ff === 1 ? "⚑ bỏ/treo loạt" : j.ff === 2 ? "⚑ địch rời" : "",
      "RP " + j.rp0 + "→" + j.rp + " (" + (j.d >= 0 ? "+" : "") + j.d + ")", j.bounty ? "truy nã +" + j.bounty : "", j.gm && j.gm !== 1 ? "×" + j.gm : "", foe,
      j.def ? "thủ pid" + j.def.pid + " " + (j.def.d >= 0 ? "+" : "") + j.def.d + " → " + j.def.rp + " (ngày −" + j.def.dl + "/+" + j.def.dg + ")" : ""]; break;
    case "refund": s = ["HOÀN", who, j.why, "loạt " + j.sid + " ván " + j.g, j.charged ? "trả 1 lượt" : "không trừ nên không trả", "còn " + j.left]; break;
    case "drop": s = ["⚑ BỎ KẾT QUẢ VÁN", who, j.why, "loạt " + j.sid + " ván " + j.g, "hiện tại " + JSON.stringify(j.cur)]; break;
    case "rej": s = ["TỪ CHỐI", who, j.m, j.fid ? "đối thủ " + j.fid : "", j.rev ? "phục thù " + j.rev : "", j.tok ? "mã " + j.tok : ""]; break;
    case "quit": case "ttl": case "sweep": case "foegone":
      s = [{ quit: "BỎ LOẠT", ttl: "TREO QUÁ HẠN", sweep: "MÁY CHỦ QUÉT" + (j.all ? " (chốt mùa)" : ""), foegone: "ĐỊCH RỜI" }[j.ev], who, "loạt " + j.sid, sc(j), j.idle_s ? "treo " + Math.round(j.idle_s / 60) + " phút" : ""]; break;
    case "buy": s = ["MUA LƯỢT", who, j.kc + " KC", "lần " + j.buys, "còn " + j.left]; break;
    case "claim": s = ["NHẬN QUÀ BẬC", who, "bậc " + j.tier, JSON.stringify(j.items)]; break;
    case "season": s = ["CHỐT MÙA " + j.old + "→" + j.cur, j.n + " người", "top " + j.top]; break;
    case "smail": s = ["THƯ MÙA " + j.season, who, "rp " + j.rp + " đỉnh " + j.peak, j.n + " loạt", j.top ? "TOP " + j.top : "", j.items.length ? JSON.stringify(j.items) : "(không quà: < 5 loạt)"]; break;
    case "cup-seed": s = ["GIẢI " + j.week + " CHỐT", j.cancel ? "HUỶ (" + j.n + " người)" : "hạt giống " + j.seeds.join(",")]; break;
    case "cup-match": s = ["GIẢI " + j.week + " TRẬN " + j.key, j.a + " vs " + j.b, j.s.join("–"), "thắng " + (j.w === "a" ? j.a : j.b), j.g.some((g) => g[3]) ? "⚑ có ván so lực (engine lỗi)" : ""]; break;
    case "cup-vote": s = ["DỰ ĐOÁN", who, j.week + " " + j.key + " → " + j.side, "phiếu " + j.used + "/" + j.earned]; break;
    case "cup-mail": s = ["THƯ GIẢI", who, j.kind, JSON.stringify(j.items)]; break;
    default: s = [j.ev, who, m[2]];
  }
  console.log(t + " | " + s.filter(Boolean).join(" | "));
});
rl.on("close", () => console.log("— " + n + " dòng"));'
