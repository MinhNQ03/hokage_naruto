// J448g — KIỂM TRA BOT S3 MỖI NGÀY (người dùng 30/11: "mỗi ngày tự động hết, đừng để tao phàn nàn").
// systemd timer ninja-bots-check chạy 04:50 giờ VN = cuối ngày server (reset_hour 5h). Node thuần, không AI.
// · Dịch vụ ninja-bots chết ⇒ tự bật lại.
// · Từng bot trong ngày server vừa qua: số phiên, có chép mẫu (lên ngày), đã mua đủ gói người thật mình theo mua
//   hôm trước chưa, số lỗi mua — so với DB (CHỈ ĐỌC, BEGIN READ ONLY) + journal.
// · Ghi /var/lib/ninja-bots/daily_report.txt (giữ 400 dòng cuối) + journal; có vấn đề ⇒ dòng "CẢNH BÁO".
// Trần cứng: 90 s (tự thoát), systemd TimeoutStartSec=120.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { pool } = require("../db/config");

const STATE_DIR = process.env.BOTS_STATE_DIR || "/var/lib/ninja-bots";
const ACC_FILE = path.join(STATE_DIR, "bots_accounts.json");
const REPORT = path.join(STATE_DIR, "daily_report.txt");
const EVENTS_FILE = process.env.GAME_EVENTS_FILE || path.join(__dirname, "../data/events.json");
const DRY = process.argv.includes("--dry");   // thử: không bật lại dịch vụ, không ghi file
setTimeout(() => { console.error("[bots-check] quá 90 s — thoát"); process.exit(2); }, 90e3).unref();

function resetHour() {
  try { return Number(JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8")).reset_hour) || 0; } catch (_) { return 0; }
}
const sh = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: "utf8", timeout: 20e3 }); } catch (e) { return String(e.stdout || ""); } };

async function main() {
  const RH = resetHour();
  const lines = [], warn = [];
  // Ngày server vừa qua: [hôm qua RH:00, hôm nay RH:00) giờ VN. Chạy trước RH giờ ⇒ ngày đang kết thúc.
  const vnNow = new Date(Date.now() + 7 * 3600e3);
  let endMs = Date.UTC(vnNow.getUTCFullYear(), vnNow.getUTCMonth(), vnNow.getUTCDate(), RH) - 7 * 3600e3;
  if (endMs <= Date.now()) endMs += 86400e3;                           // đã qua RH ⇒ ngày server hiện tại (chạy tay)
  const end = new Date(endMs);
  const start = new Date(end.getTime() - 86400e3);
  const label = new Date(start.getTime() + 7 * 3600e3).toISOString().slice(0, 10);

  // 1) Dịch vụ còn sống?
  const active = sh("systemctl", ["is-active", "ninja-bots"]).trim();
  if (active !== "active") {
    warn.push(`dịch vụ ninja-bots = ${active || "?"}` + (DRY ? "" : " ⇒ đã bật lại"));
    if (!DRY) sh("systemctl", ["restart", "ninja-bots"]);
  }

  // 1b) Trích bản chụp ngày mới của người thật bot theo (sao lưu chỉ giữ 14 ngày ⇒ chép ra trước khi bị xoá).
  const R = require("./runner");
  const follows = R.PROFILES.map((p) => p.follow).filter(Boolean);
  if (!DRY && follows.length) {
    const outx = sh("python3", [path.join(__dirname, "snap_extract.py"), follows.join(","), "--state", STATE_DIR]);
    sh("chown", ["-R", "ninja:ninja", path.join(STATE_DIR, "snap")]);
    const made = /ghi (\d+) file/.exec(outx);
    if (!made) warn.push("trích bản chụp lỗi: " + outx.trim().split("\n").pop());
    else lines.push(`  bản chụp mới: ${made[1]} file`);
  }

  // 1c) J448n3 (người dùng 1/12): người theo phải CÒN chơi — nghỉ ⇒ bot đứng yên (b5/#173 đứng lv11 từ 29/11). Báo ngay.
  {
    const ids = R.PROFILES.filter((p) => p.follow);
    if (new Set(ids.map((p) => p.follow)).size !== ids.length) warn.push("hai bot theo CÙNG một người — sửa profiles.js");
    // Đo bằng SỐ LỆNH ledger 48 giờ (last_seen không đủ: #41 vẫn "online" nhưng 1–19 lệnh/ngày, đứng lv55 từ 20/11).
    const { rows } = await pool.query(`SELECT c.id, c.name, c.server_id,
        (SELECT count(*) FROM ledger l WHERE l.character_id = c.id AND l.ts > now() - interval '48 hours') AS n
      FROM characters c WHERE c.id = ANY($1::int[])`, [ids.map((p) => p.follow)]);
    for (const p of ids) {
      const r = rows.find((x) => Number(x.id) === Number(p.follow));
      const n = r ? Number(r.n) : 0;
      if (n < 100) warn.push(`${p.key}: người theo #${p.follow}${r ? " " + r.name + " S" + r.server_id : " (mất nhân vật)"} chỉ ${n} lệnh/48 giờ (đã nghỉ?) ⇒ bot sẽ đứng yên — đổi người theo còn chơi ở S1/S2 (profiles.js + snap_extract)`);
    }
  }

  // 2) Journal của ngày server đó.
  const fmt = (d) => new Date(d.getTime()).toISOString().replace("T", " ").slice(0, 19) + " UTC";
  const jr = sh("journalctl", ["-u", "ninja-bots", "--since", fmt(start), "--until", fmt(end), "--no-pager", "-o", "cat"]);
  const accs = JSON.parse(fs.readFileSync(ACC_FILE, "utf8"));
  const keys = Object.keys(accs).sort();

  const c = await pool.connect();
  try {
    await c.query("BEGIN READ ONLY");
    for (const k of keys) {
      const a = accs[k];
      const esc = k.replace(/[^a-z0-9]/gi, "");
      const sessions = (jr.match(new RegExp(`phiên ${esc} xong`, "g")) || []).length;
      const grow = (jr.match(new RegExp(`${esc} ngày \\d+: theo người thật[^\\n]*`, "g")) || []).pop() || "";
      const buyFail = (jr.match(new RegExp(`${esc} còn \\d+ gói chưa mua được`, "g")) || []).length;
      const { rows: me } = await c.query(`
        SELECT c.power_top5::bigint AS power,
               COALESCE(SUM(COALESCE((o.raw->>'usd')::numeric,0)) FILTER (WHERE o.paid_at >= $2 AND o.paid_at < $3), 0)::float AS usd_day,
               COUNT(o.id) FILTER (WHERE o.paid_at >= $2 AND o.paid_at < $3)::int AS n_day,
               COALESCE(SUM(COALESCE((o.raw->>'usd')::numeric,0)), 0)::float AS usd_all
          FROM accounts ac JOIN characters c ON c.account_id = ac.id
          LEFT JOIN recharge_orders o ON o.account_id = ac.id AND o.status = 'paid'
         WHERE ac.username = $1 GROUP BY c.power_top5`, [a.username, start, end]);
      const m = me[0] || { power: 0, usd_day: 0, n_day: 0, usd_all: 0 };
      // Người thật bot theo: số gói họ mua trong ngày D của họ (bot ngày D phải mua đúng chừng đó).
      const prof = R.PROFILES.find((x) => x.key === k) || {};
      const D = Math.round((Date.parse(label) - Date.parse(new Date(Number(a.created) + 7 * 3600e3).toISOString().slice(0, 10))) / 86400e3) + 1;
      const want = (await R.followOrders(prof, a, D)).length;
      const growTxt = grow ? grow.replace(/^.*?ngày/, "ngày") : "không chép mẫu";
      lines.push(`  ${k} ${a.username}: ${sessions} phiên | lực chiến ${m.power} | nạp hôm nay $${m.usd_day} (${m.n_day}/${want} gói như #${prof.follow} ngày ${D}), tổng $${m.usd_all} | ${growTxt}`);
      if (!sessions) warn.push(`${k}: không vào game phiên nào`);
      if (m.n_day < want) warn.push(`${k}: mới mua ${m.n_day}/${want} gói như người thật #${prof.follow} ngày ${D}` + (buyFail ? ` (${buyFail} lần mua hỏng)` : ""));
      // J448k10: hạng PK cuối ngày so với người thật bot theo ở ngày D (bot leo top phải sát hạng họ; DimSum chặn ⇒ ±3).
      const { rows: rk } = await c.query(`
        SELECT (SELECT s.data->'cards'->(c.id::text)->>'rank' FROM server_state s WHERE s.name='arena' AND s.server_id=c.server_id)::int AS dt,
               (c.data#>>'{misc,limitedArena,rank}')::int AS gh, (c.data#>>'{misc,darkArena,rank}')::int AS ld
          FROM accounts ac JOIN characters c ON c.account_id = ac.id WHERE ac.username = $1 LIMIT 1`, [a.username]);
      const r0 = rk[0] || {};
      const g = { dt: await R.arenaRankGoal(prof, a, D), gh: await R.limitedRankGoal(prof, a, D), ld: await R.darkRankGoal(prof, a, D) };
      lines.push(`     hạng: Đấu trường ${r0.dt || "-"} (người thật ${g.dt || "-"}) | Giới Hạn ${r0.gh || "-"} (${g.gh || "-"}) | Lôi Đài ${r0.ld || "-"} (${g.ld || "-"})`);
      if (prof.climb) for (const [kk, name] of [["dt", "Đấu trường"], ["gh", "Giới Hạn"], ["ld", "Lôi Đài"]]) {
        // hạng ≥ 2000 = chỗ bốc NGẪU NHIÊN lúc mới vào bảng (arena_ladder START 2000–4000), người thật chưa leo ⇒ không so
        if (g[kk] && g[kk] < 2000 && (!r0[kk] || r0[kk] > g[kk] + 3)) warn.push(`${k}: ${name} hạng ${r0[kk] || "chưa có"}, người thật #${prof.follow} ngày ${D} hạng ${g[kk]}`);
      }
      if (sessions && !grow) warn.push(`${k}: có vào nhưng không chép mẫu (mẫu không mạnh hơn hoặc lỗi BotGrow)`);
    }
    await c.query("ROLLBACK");
  } finally { c.release(); }

  // J448u (người dùng 1/12: "nhớ tự động update PK mỗi ngày"): tổng kết PK trong ngày từ journal — Lôi Đài đánh chủ server
  // (thắng/thua), Liên server đánh người thật (số trận/thắng), số lần nghiên cứu đội, leo top 5.
  {
    const byBot = {};
    const add = (k, f, n = 1) => { const x = byBot[k] = byBot[k] || {}; x[f] = (x[f] || 0) + n; };
    for (const line of jr.split("\n")) {
      let m;
      if ((m = /\] (b\d) (Đấu trường|Giới Hạn|Lôi Đài) đánh chủ server .*: (THẮNG|thua)/.exec(line))) add(m[1], { "Đấu trường": "dt", "Giới Hạn": "gh", "Lôi Đài": "ds" }[m[2]] + (m[3] === "THẮNG" ? "Win" : "Lose"));
      if ((m = /phiên (b\d) xong:.*người thật (\d+), thắng (\d+)/.exec(line))) { add(m[1], "real", Number(m[2])); add(m[1], "realWin", Number(m[3])); }
      if ((m = /\] (b\d) (?:Lôi Đài |Đấu trường |Giới Hạn )?nghiên cứu đội/.exec(line))) add(m[1], "research");
      if ((m = /\] (b\d) Đấu trường: đứng trên chủ server/.exec(line))) add(m[1], "top5");
    }
    const ks = Object.keys(byBot).sort();
    if (ks.length) {
      lines.push("  PK trong ngày:");
      for (const k of ks) {
        const x = byBot[k];
        lines.push(`     ${k}: vs chủ server — Đấu trường ${x.dtWin || 0}T/${x.dtLose || 0}B, Giới Hạn ${x.ghWin || 0}T/${x.ghLose || 0}B, Lôi Đài ${x.dsWin || 0}T/${x.dsLose || 0}B | Liên server người thật ${x.real || 0} trận, thắng ${x.realWin || 0} | nghiên cứu đội ${x.research || 0} lần${x.top5 ? " | leo top 5 Đấu trường" : ""}`);
      }
    } else lines.push("  PK trong ngày: không có trận vs chủ server / người thật liên server");
  }

  // J448v (người dùng 1/12: "thấy DimSum lên top là đấm lại… mỗi ngày đều check auto"): chủ server còn đứng TOP 1 ở bảng
  // nào ⇒ CẢNH BÁO (bot đã đấm 2–3 trận/chế độ mà vẫn thua ⇒ cần xem đội/lực chiến bot).
  for (const [kind, name] of [["arena", "Đấu trường"], ["limited", "Giới Hạn"], ["dark", "Lôi Đài"]]) {
    try { const own = await R.ownerRank(kind); if (own === 1) warn.push(`chủ server (DimSum) đang TOP 1 ${name} — bot chưa vượt được`); }
    catch (e) { warn.push(`đọc BXH ${name} lỗi: ${e.message}`); }
  }

  // J448p (người dùng 1/12: "làm sao bao quát mọi thứ như user thật, không lẽ đi nhắc từng cái"): SO TOÀN DIỆN bot vs
  // bản chụp người theo đang chép — cấp, lực chiến, số ninja, tổng nạp, VIP, avatar, và MỌI mục misc người thật có
  // dữ liệu mà bot trống (tự lộ tính năng bot chưa làm: cây thông, khoáng mạch, tháp, thành tích…).
  try { await parity(R, lines, warn); } catch (e) { warn.push("so với người thật lỗi: " + e.message); }

  const errs = (jr.match(/lỗi:|vòng lỗi|không được:/g) || []).length;
  if (errs > 10) warn.push(`${errs} dòng lỗi trong journal ngày ${label}`);
  const head = `[bots-check] ${label} (ngày server ${RH}h→${RH}h) — ${warn.length ? "CẢNH BÁO: " + warn.join("; ") : "OK"}`;
  const out = [head, ...lines].join("\n");
  console.log(out);
  if (!DRY) {
    let old = ""; try { old = fs.readFileSync(REPORT, "utf8"); } catch (_) {}
    const all = (old + out + "\n").split("\n").slice(-400).join("\n");
    fs.writeFileSync(REPORT, all, { mode: 0o640 });
  }
}

// Mục misc chỉ là bộ đếm/bộ nhớ đệm nội bộ — không phải hành vi người khác thấy.
const MISC_SKIP = new Set(["arenaFoes", "arenaLast", "arenaPending", "darkArenaFoes", "darkArenaLast", "darkArenaPending", "cardsMigrated",
  "chargesCd", "chargesCounters", "dialog", "secretSeq", "j421bComp", "wheelShardsConverted", "packBuysV", "shopRoll", "shopSlot", "shopSold", "evCycle"]);
const filled = (v) => v != null && v !== 0 && v !== "" && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length);
async function parity(R, lines, warn) {
  const accs = JSON.parse(fs.readFileSync(ACC_FILE, "utf8"));
  lines.push("  so với người thật (bản chụp đang chép):");
  const missAll = {};
  for (const p of R.PROFILES.filter((x) => x.follow)) {
    const acc = accs[p.key]; if (!acc) continue;
    const tpl = await R.templateFor(p, acc);
    if (!tpl) { warn.push(`${p.key}: không có bản chụp người theo #${p.follow}`); continue; }
    const snap = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "snap", String(p.follow), tpl.snap + ".json"), "utf8"));
    let sd = snap.row.data; if (typeof sd === "string") sd = JSON.parse(sd);
    const { rows } = await pool.query(`SELECT c.level, c.power_top5, c.recharge_total, c.data, (SELECT count(*) FROM character_heroes h WHERE h.character_id = c.id) AS nh
      FROM characters c JOIN accounts a ON a.id = c.account_id WHERE a.username = $1 AND c.server_id = 3 ORDER BY c.id LIMIT 1`, [acc.username]);
    if (!rows.length) { warn.push(`${p.key}: không thấy nhân vật`); continue; }
    const b = rows[0]; let bd = b.data; if (typeof bd === "string") bd = JSON.parse(bd);
    const rp = snap.row, ba = bd.attr || {}, sa = sd.attr || {};
    const diff = [];
    const lvB = Number(b.level), lvP = Number(rp.level), pwB = Number(b.power_top5), pwP = Number(rp.power_top5);
    if (Math.abs(lvB - lvP) > 1) diff.push(`cấp ${lvB}/${lvP}`);
    if (pwP && Math.abs(pwB - pwP) / pwP > 0.1) diff.push(`lực chiến ${pwB}/${pwP}`);
    if (Number(b.nh) < snap.heroes.length - 1) diff.push(`ninja ${b.nh}/${snap.heroes.length}`);
    const nB = Number(b.recharge_total) || 0, nP = Number(rp.recharge_total) || 0;
    if (nP && nB < nP * 0.9) diff.push(`tổng nạp $${nB}/$${nP}`);
    if ((Number(ba.vip_lv) || 0) < (Number(sa.vip_lv) || 0)) diff.push(`VIP ${ba.vip_lv || 0}/${sa.vip_lv}`);
    if ((Number(ba.icon) || 0) % 100000 !== (Number(sa.icon) || 0) % 100000) diff.push(`avatar ${(Number(ba.icon) || 0) % 100000}/${(Number(sa.icon) || 0) % 100000}`);
    const bm = bd.misc || {}, pm = sd.misc || {};
    const miss = Object.keys(pm).filter((k) => !MISC_SKIP.has(k) && filled(pm[k]) && !filled(bm[k]));
    for (const k of miss) (missAll[k] = missAll[k] || []).push(p.key);
    lines.push(`     ${p.key}↔#${p.follow} ngày ${tpl.n}: ${diff.length ? diff.join(", ") : "khớp cấp/lực/ninja/nạp/VIP/avatar"}${miss.length ? " | bot trống: " + miss.join(",") : ""}`);
    if (diff.length) warn.push(`${p.key} lệch người theo #${p.follow}: ${diff.join(", ")}`);
  }
  const ks = Object.keys(missAll);
  if (ks.length) warn.push("hành vi người thật có mà bot chưa làm: " + ks.map((k) => `${k}(${missAll[k].join("")})`).join(", "));
}

main().then(() => pool.end()).then(() => process.exit(0)).catch((e) => { console.error("[bots-check] lỗi:", e.message); process.exit(1); });
