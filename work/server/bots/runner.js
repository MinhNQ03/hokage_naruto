// J448 (người dùng 29/11) — DỊCH VỤ BOT chơi cùng chủ ở server vắng (mặc định S3).
// Chạy như một client thật: /auth signin + WebSocket, gửi đúng lệnh client gửi; KHÔNG ghi state trực tiếp.
//   node bots/runner.js            # dịch vụ (systemd ninja-bots): vòng 60 s, tự lên lịch phiên theo giờ online thật
//   node bots/runner.js --once b1  # chạy NGAY một phiên của bot b1 rồi thoát (test)
// Không dùng AI ⇒ không tốn token. Trần cứng: phiên ≤ 60 phút, ≤ 900 lệnh, 25 lỗi liên tiếp ⇒ dừng phiên;
// tunable bots.enabled = 0 ⇒ mọi phiên dừng sau lệnh đang chạy; trần nạp ví/ngày ở server (bots.daily_usd_cap).
// CHỐT AN TOÀN: server có "người lạ" (không bot, không chủ) ⇒ bot thôi chat (BXH nạp/quà do leaderboard.js lo).
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const WebSocket = require("ws");
const { pool } = require("../db/config");
const BOTS = require("../bots");
const { HOUR_W, PROFILES, CHAT } = require("./profiles");

const PORT = Number(process.env.MOCK_PORT) || 8899;
const SERVER_ID = Number(process.env.BOTS_SERVER) || 3;
const STATE_DIR = process.env.STATE_DIRECTORY || process.env.BOTS_STATE_DIR || path.join(__dirname, "../data");
const ACC_FILE = path.join(STATE_DIR, "bots_accounts.json");   // mật khẩu bot — KHÔNG nằm trong repo
const CAP = { sessionMs: 5 * 60e3, cmds: 120, errStreak: 25, chatPerSession: 3, chatGapMs: 6 * 60e3 };
const VN = 7 * 3600e3;
const CHAT_ON = false;   // người dùng 29/11: chat thật luôn có ngữ cảnh (đọc kho chat prod); câu mẫu ngẫu nhiên lặp lại = lộ bot ⇒ TẮT

const log = (...a) => console.log("[bots]", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const pickW = (rows) => { let t = rows.reduce((s, r) => s + r.w, 0) * Math.random(); for (const r of rows) if ((t -= r.w) <= 0) return r; return rows[rows.length - 1]; };
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const vnDay = (ms = Date.now()) => Math.floor((ms + VN) / 86400e3);
// NGÀY SERVER cho việc nạp: gói KC mua 1 lần/ngày tính theo reset_hour (data/events.json, prod = 5h), không phải 0h.
// 30/11: b1 mua 3008 lúc 23:54, 01:12 mua lại bị "hôm nay đã mua" mà vẫn ghi paidDay ⇒ mất lượt nạp cả ngày.
const EVENTS_FILE = process.env.GAME_EVENTS_FILE || path.join(__dirname, "../data/events.json");
function resetHour() {
  try { return Number(JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8")).reset_hour) || 0; } catch (_) { return 0; }
}
const srvDay = (ms = Date.now()) => Math.floor((ms + VN - resetHour() * 3600e3) / 86400e3);


// ---------------- tài khoản bot (mật khẩu lưu ở STATE_DIR, quyền 600)
function loadAccounts() { try { return JSON.parse(fs.readFileSync(ACC_FILE, "utf8")); } catch (e) { return {}; } }
function saveAccounts(a) { fs.mkdirSync(STATE_DIR, { recursive: true }); fs.writeFileSync(ACC_FILE, JSON.stringify(a, null, 1), { mode: 0o600 }); }
const auth = (api, body) => fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());

async function ensureAccount(p, accs) {
  if (accs[p.key]) return accs[p.key];
  // Tên đăng nhập kiểu người thật (không ai khác thấy, chỉ admin): tên + 3 số.
  const username = p.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").replace(/[^A-Za-z0-9]/g, "").slice(0, 12) + (100 + crypto.randomInt(900));
  const password = crypto.randomBytes(12).toString("hex");
  const r = await auth("signup", [username, password]);
  if (!Array.isArray(r) || !r[0]) throw new Error("signup " + username + " lỗi: " + JSON.stringify(r).slice(0, 120));
  await pool.query("UPDATE accounts SET is_bot = true WHERE username = $1", [username]);
  accs[p.key] = { username, password, created: Date.now(), named: false };
  saveAccounts(accs);
  log("tạo tài khoản bot", p.key, username);
  return accs[p.key];
}

// ---------------- client WebSocket: reply khớp theo func_name (FIFO), push bỏ qua
function connect() {
  return new Promise((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
    const waiting = new Map();
    ws.on("message", (raw) => {
      let pkg; try { pkg = JSON.parse(raw.toString()); } catch (e) { return; }
      const q = waiting.get(pkg.func_name);
      if (!q || !q.length || pkg.push) return;
      q.shift()(pkg);
    });
    ws.on("open", () => res({
      ask(cmd, params = [], ms = 15000) {
        return new Promise((done) => {
          if (ws.readyState !== 1) return done({ closed: true });
          const q = waiting.get(cmd) || []; waiting.set(cmd, q);
          const t = setTimeout(() => { const i = q.indexOf(fn); if (i >= 0) q.splice(i, 1); done({ timeout: true }); }, ms);
          const fn = (pkg) => { clearTimeout(t); done(pkg); };
          q.push(fn);
          ws.send(JSON.stringify({ func_name: cmd, params }));
        });
      },
      close() { try { ws.close(); } catch (e) { /* đã đóng */ } },
      get open() { return ws.readyState === 1; },
    }));
    ws.on("error", rej);
  });
}

// ---------------- nút bật/tắt + chốt người lạ (đọc DB, chỉ SELECT)
async function enabled() {
  const r = await pool.query("SELECT value FROM server_tunables WHERE server_id = 0 AND key = 'bots.enabled'").catch(() => ({ rows: [] }));
  return r.rows[0] ? Number(r.rows[0].value) === 1 : false;
}
async function outsider() {
  const r = await pool.query("SELECT " + BOTS.OUTSIDER_SQL + " AS x", [SERVER_ID]);
  return !!r.rows[0].x;
}
async function ownerCharIds() {
  const r = await pool.query(`SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id
    WHERE c.server_id = $1 AND a.bot_owner`, [SERVER_ID]);
  return new Set(r.rows.map((x) => Number(x.id)));
}

// ---------------- MỘT PHIÊN chơi
async function session(p, acc, opt = {}) {
  const st = { cmds: 0, err: 0, streak: 0, chat: 0, lastChat: 0, usd: 0, pk: 0, pkReadyAt: 0 };
  const t0 = Date.now();
  const endAt = t0 + CAP.sessionMs;   // lượt ngắn: trần cứng 5 phút
  const r = await auth("signin", [acc.username, acc.password]);
  if (!Array.isArray(r) || !r[0]) throw new Error("signin " + acc.username + " lỗi " + JSON.stringify(r).slice(0, 100));
  const c = await connect();
  const call = async (cmd, params = []) => {
    st.cmds++;
    const pkg = await c.ask(cmd, params);
    if (pkg.error || pkg.timeout || pkg.closed) {
      st.err++; st.streak++;
      (st.errs = st.errs || {})[cmd] = (st.errs[cmd] || 0) + 1;
      if (process.env.BOTS_DEBUG) log(p.key, cmd, JSON.stringify(params).slice(0, 60), "=>", JSON.stringify(pkg.error || pkg).slice(0, 120));
    } else st.streak = 0;
    return pkg;
  };
  const alive = () => c.open && Date.now() < endAt && st.cmds < CAP.cmds && st.streak < CAP.errStreak && !stopping && (botsOn || opt.force);
  const think = (a = 1200, b = 4500) => sleep(rnd(a, b));
  try {
    const login = await call("Login", [r[0], r[1], SERVER_ID]);
    if (!login.data || !login.data.player_id) throw new Error("Login lỗi " + JSON.stringify(login.error || login).slice(0, 100));
    if (!acc.named) {
      let cr = await call("CreateRole", [p.name]);
      for (let i = 0; cr.error && i < 3; i++) cr = await call("CreateRole", [p.name + pick(["", "", "x"]) + Math.floor(rnd(1, 999))]);   // tên trùng: thêm số như người thật
      if (!cr.error) { acc.named = true; const a = loadAccounts(); a[p.key] = acc; saveAccounts(a); }
    }
    const quiet = await outsider();          // có người lạ ⇒ không chat
    const owners = await ownerCharIds();
    const say = async (kind) => {
      if (!CHAT_ON || quiet || st.chat >= CAP.chatPerSession || Date.now() - st.lastChat < CAP.chatGapMs) return;
      if (Math.random() > 0.5) return;
      await think(3000, 9000);
      await call("Chat", [0, "", 0, pick(CHAT[kind])]);
      st.chat++; st.lastChat = Date.now();
    };
    // Người dùng 29/11: KHÔNG treo online/điểm danh/thư (người khác không thấy, tốn tài nguyên). Lượt vào chỉ
    // làm việc người khác thấy rồi thoát: nạp (BXH nạp), chép mẫu (lực chiến/BXH), đội thủ, vài trận PK, chat.
    // Nạp: lượt đầu ngày mua ĐÚNG các gói người nạp thật mà bot đi theo đã mua hôm qua (mirrorOrders).
    if (opt.pay && opt.pay.length) {
      const failed = [];
      for (const g of opt.pay) {
        if (!alive()) { failed.push(g); continue; }
        const ok = await buy(call, g, st);
        if (ok === true) await say("paid"); else if (!ok) failed.push(g);
        await think(800, 2500);
      }
      // Gói mua hỏng ⇒ ghi xuống file để phiên sau trong cùng ngày server thử lại (tối đa 3 lần/ngày).
      const a = loadAccounts();
      if (a[p.key]) {
        const prev = a[p.key].retry && a[p.key].retry.day === opt.payDay ? a[p.key].retry.tries : 0;
        if (failed.length) a[p.key].retry = { day: opt.payDay, goods: failed, tries: prev };
        else delete a[p.key].retry;
        saveAccounts(a);
        if (failed.length) log(`${p.key} còn ${failed.length} gói chưa mua được: ${failed.join(",")} — phiên sau thử lại`);
      }
    }
    // Việc CHỈ bot thấy (ải, càn quét, tháp, tranh bá, nâng cấp…) KHÔNG mô phỏng — người dùng 29/11: tốn tài
    // nguyên vô ích. Phiên đầu ngày cộng thẳng theo mẫu người thật cùng số ngày chơi + cùng kiểu nạp (BotGrow).
    if (opt.firstOfDay !== false) {
      const tpl = await templateFor(p, acc);
      if (tpl) {
        const g = await call("BotGrow", [tpl.id]);
        if (g.data && g.data.grown) { log(`${p.key} ngày ${tpl.day}: theo mẫu #${tpl.id} (${tpl.days} ngày chơi, nạp $${tpl.usd} trong ${tpl.day} ngày đầu ~ bot $${tpl.my_usd}) — cấp ${g.data.team_lv}, lực chiến ${g.data.power_before} → ${g.data.power}`); await say("levelup"); }
      }
    }
    const heroes = ((await call("GetHeros")).data || {}).heros || {};
    const best = opt.firstOfDay !== false && !process.env.BOTS_NO_TRAIN ? await trainLineup(p, Number(login.data.player_id)) : null;
    await setLineup(call, heroes, best);
    // PK 1–3 trận (ưu tiên chủ); gặp thời gian hồi thì thôi, lượt sau đánh tiếp. Thỉnh thoảng một câu chat.
    const nPk = Math.round(rnd(1, 3));
    for (let i = 0; i < nPk && alive() && Date.now() >= st.pkReadyAt; i++) {
      const res = await pk(call, owners, st, p);
      if (res === "win") await say("pk_win"); else if (res === "lose") await say("pk_lose");
    }
    if (alive() && Math.random() < p.chat_w / 20) await say("idle");
  } finally {
    c.close();
  }
  log(`phiên ${p.key} xong: ${Math.round((Date.now() - t0) / 60e3)}p, ${st.cmds} lệnh, ${st.err} lỗi, ${st.pk} PK, ${st.chat} chat, nạp $${st.usd}` + (st.err ? " | lỗi theo lệnh " + JSON.stringify(st.errs) : ""));
  return st;
}

// Mẫu người thật cho bot (người dùng 29/11: "cộng tài nguyên/cấp cho giống"). Chỉ SELECT.
// Người dùng 30/11: chép theo ĐÚNG MỨC NẠP của bot, không theo nhãn style. DB không lưu lực chiến theo ngày, nên:
//  · Ngày chơi của bot D = số ngày LỊCH (giờ VN) từ lúc tạo tài khoản (trước tính theo 24 h ⇒ bot tạo 23:54 thì
//    sáng hôm sau vẫn "ngày 1", chép lại mẫu cũ).
//  · Ứng viên: tài khoản thường S1/S2 (không bot/chủ/tester), mỗi tài khoản lấy nhân vật MẠNH NHẤT (người nạp có nick
//    phụ 185–800 lực chiến), bỏ người chơi < 1 giờ rồi bỏ (prod 30/11: cả 135 người "1 ngày" là vậy, 185 = đội đầu).
//  · Bot đã nạp U$ (đơn bot_wallet, gồm gói vừa mua phiên này) ⇒ người thật đã nạp gần U$ TRONG D NGÀY ĐẦU của họ
//    (±25%, tối thiểu ±50$, chỉ người chơi ≤ D+4 ngày; nhiều người ⇒ người ít ngày chơi nhất).
//  · Không ai khớp / bot chưa nạp ⇒ người chưa nạp trong D ngày đầu, đã chơi D..D+1 ngày (thiếu thì gần D nhất):
//    bot đã nạp lấy người mạnh nhất nhóm, chưa nạp lấy trung vị lực chiến.
// growFrom CHỈ TĂNG nên mẫu yếu hơn bot thì không làm gì. Mỗi bot một mẫu khác nhau trong ngày.
const usedToday = new Map();   // day → Set(id)
async function templateFor(p, acc) {
  const day = vnDay() - vnDay(Number(acc.created) || Date.now()) + 1;
  const { rows } = await pool.query(`
    SELECT DISTINCT ON (a.id) c.id, c.power_top5::float AS power,
           COALESCE((SELECT SUM(COALESCE((o.raw->>'usd')::numeric, 0)) FROM recharge_orders o
                      WHERE o.account_id = a.id AND o.status = 'paid' AND o.paid_at < c.created_at + $2 * interval '1 day'), 0)::float AS usd,
           ((COALESCE(c.last_seen_at, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
             - (c.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1)::int AS days
      FROM characters c JOIN accounts a ON a.id = c.account_id
     WHERE c.server_id <> $1 AND NOT a.is_bot AND NOT a.bot_owner AND NOT a.is_tester AND a.deleted_at IS NULL
       AND COALESCE(c.power_top5, 0) > 0
       AND COALESCE(c.last_seen_at, now()) - c.created_at > interval '1 hour'
     ORDER BY a.id, c.power_top5 DESC`, [SERVER_ID, day]);
  const { rows: me } = await pool.query(`SELECT COALESCE(SUM(COALESCE((o.raw->>'usd')::numeric, 0)), 0)::float AS usd
      FROM recharge_orders o JOIN accounts a ON a.id = o.account_id WHERE a.username = $1 AND o.status = 'paid'`, [acc.username]);
  const myUsd = Number(me[0] && me[0].usd) || 0;
  const used = usedToday.get(vnDay()) || new Set(); usedToday.clear(); usedToday.set(vnDay(), used);
  const free = rows.filter((r) => !used.has(Number(r.id)));
  if (!free.length) return null;
  let r = null;
  if (myUsd > 0) {
    // Chỉ người chơi ≤ D+4 ngày: trạng thái hiện tại của người chơi 19 ngày gồm 17 ngày cày thêm (chạy thử 30/11:
    // bot $148 ngày 2 chép phải 937k lực chiến).
    const payers = free.filter((x) => x.usd > 0 && x.days <= day + 4);
    const tol = Math.max(50, 0.25 * myUsd);
    const near = payers.filter((x) => Math.abs(x.usd - myUsd) <= tol)
      .sort((a, b) => a.days - b.days || b.power - a.power);
    // Không ai trong ±25% ⇒ người nạp có số tiền gần nhất (vẫn trong ≤ D+4 ngày). 30/11: bot $1600 ngày 2 không có ai
    // khớp, rơi về người KHÔNG nạp #34 thay vì #176 ($800 trong 2 ngày đầu).
    r = near[0] || payers.sort((a, b) => Math.abs(a.usd - myUsd) - Math.abs(b.usd - myUsd) || a.days - b.days)[0] || null;
  }
  if (!r) {
    const free0 = free.filter((x) => x.usd === 0);
    const src = free0.length ? free0 : free;
    let pool1 = src.filter((x) => x.days >= day && x.days <= day + 1);
    if (!pool1.length) { const ge = src.filter((x) => x.days >= day); const m = Math.min(...ge.map((x) => x.days)); pool1 = ge.filter((x) => x.days === m); }
    if (!pool1.length) { const le = src.filter((x) => x.days <= day); const m = Math.max(...le.map((x) => x.days)); pool1 = le.filter((x) => x.days === m); }
    if (!pool1.length) return null;
    pool1.sort((a, b) => a.power - b.power);
    // Đã nạp mà không có người nạp khớp ⇒ người mạnh nhất nhóm cùng ngày; chưa nạp ⇒ trung vị.
    r = myUsd > 0 ? pool1[pool1.length - 1] : pool1[Math.floor((pool1.length - 1) / 2)];
  }
  used.add(Number(r.id));
  return { id: Number(r.id), days: r.days, power: r.power, usd: r.usd, my_usd: myUsd, day };
}

// NẠP THEO NGƯỜI THẬT (người dùng 29/11): mỗi bot đi theo CỐ ĐỊNH một tài khoản nạp thật (không bot/chủ/tester),
// chọn theo xếp hạng $ nạp 14 ngày: nạp nhiều = người đứng đầu, nạp vừa = phân vị 50%, nạp ít = phân vị 85%; mỗi bot
// một người. Người đó 14 ngày không nạp ⇒ chọn lại. Lượt đầu ngày bot mua ĐÚNG các gói người đó mua HÔM QUA (giờ VN).
// Chỉ SELECT. Trần $/ngày vẫn ở server (bots.daily_usd_cap).
const PAID_REAL = `FROM recharge_orders o JOIN accounts a ON a.id = o.account_id
   WHERE o.status = 'paid' AND NOT a.is_bot AND NOT a.bot_owner AND NOT a.is_tester AND a.deleted_at IS NULL
     AND COALESCE(o.raw->>'source', '') <> 'bot_wallet'`;
async function mirrorOf(p, acc, accs) {
  if (acc.mirror) {
    const { rows } = await pool.query(`SELECT 1 ${PAID_REAL} AND a.id = $1 AND o.paid_at > now() - interval '14 days' LIMIT 1`, [acc.mirror]);
    if (rows.length) return acc.mirror;
  }
  const { rows } = await pool.query(`SELECT a.id, SUM(COALESCE((o.raw->>'usd')::numeric, 0)) AS usd ${PAID_REAL}
       AND o.paid_at > now() - interval '14 days' GROUP BY a.id ORDER BY usd DESC`);
  const taken = new Set(Object.entries(accs).filter(([k]) => k !== p.key).map(([, a]) => Number(a.mirror)).filter(Boolean));
  const free = rows.filter((r) => !taken.has(Number(r.id)));
  if (!free.length) return null;
  const q = p.style === "whale" ? 0 : p.style === "dolphin" ? 0.5 : 0.85;
  const id = Number(free[Math.min(free.length - 1, Math.floor(q * (free.length - 1) + 0.5))].id);
  acc.mirror = id; const a = loadAccounts(); if (a[p.key]) { a[p.key].mirror = id; saveAccounts(a); }
  log(`${p.key} đi theo người nạp thật #${id}`);
  return id;
}
async function mirrorOrders(p, acc, accs) {
  const id = await mirrorOf(p, acc, accs);
  if (!id) return [];
  const { rows } = await pool.query(`SELECT COALESCE((o.raw->>'goods_id')::int, o.package_id) AS g ${PAID_REAL} AND a.id = $1
       AND ((o.paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh') - $2 * interval '1 hour')::date
         = ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh') - $2 * interval '1 hour')::date - 1
     ORDER BY o.paid_at`, [id, resetHour()]);
  return rows.map((r) => Number(r.g)).filter(Boolean);
}

// Đội Đấu trường = 5 ninja mạnh nhất (đội công + đội thủ).
// Client gửi MỘT chuỗi id (Command.js: "@heros 上阵的英雄id，用，分隔"); server chỉ đọc cột đầu (zz_arena lineupOf).
async function setLineup(call, heroes, best) {
  const have = new Set(Object.values(heroes).map((h) => Number(h.hero_id)));
  const ok = best && best.length && best.every((id) => have.has(Number(id)));
  const top = ok ? best : Object.values(heroes).sort((a, b) => (b.lv || 0) - (a.lv || 0) || (b.quality || 0) - (a.quality || 0)).slice(0, 5).map((h) => h.hero_id);
  if (!top.length) return;
  await call("SetArenaLineup", [1, top.join(",")]);
  await call("SetArenaLineup", [2, top.join(",")]);
}

// LUYỆN ĐỘI HÌNH (người dùng 29/11): mỗi ngày một lần, thử ≤ 8 đội (5 trong 8 ninja mạnh nhất, đủ thứ tự vị trí)
// đánh với ĐỘI THỦ thật của acc chủ (ưu tiên DimSum191: thẻ đội thủ ở server_state 'arena', như người khiêu chiến
// thấy) bằng ENGINE TRẬN THẬT (battle/pool, worker riêng trong tiến trình bot — không chiếm engine của game server),
// 2 hạt giống/đội ⇒ chọn đội thắng nhiều nhất. VPS (CPUQuota 25%) 1 trận 5v5 có thể > 10 s ⇒ trần/trận 30 s, trần tổng 120 s; xong tắt engine để trả RAM. Chỉ SELECT.
async function trainLineup(p, botCharId) {
  const SNAP = require("../hero_snapshot"), SIM = require("../battle/pool"), C = require("../db/characters");
  const t0 = Date.now();
  await sleep(2000);   // chờ persist ghi xong BotGrow vừa chạy (đọc DB chỉ-đọc)
  try {
    const own = await pool.query(`SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id
       WHERE a.bot_owner AND c.server_id = $1 ORDER BY (a.username = 'DimSum191') DESC, c.power_top5 DESC NULLS LAST LIMIT 1`, [SERVER_ID]);
    if (!own.rows.length) return null;
    const ownerId = Number(own.rows[0].id);
    const card = await pool.query("SELECT data->'cards'->$2 AS c FROM server_state WHERE server_id = $1 AND name = 'arena'", [SERVER_ID, String(ownerId)]);
    const [bot, owner] = await C.loadManyReadOnly([botCharId, ownerId]);
    if (!bot || !owner) return null;
    let def = card.rows[0] && card.rows[0].c && card.rows[0].c.def_recs ? SNAP.snapshotTeam(card.rows[0].c.def_recs, null) : [];
    if (!def.length) def = SNAP.snapshotTeam(Object.values(owner.heroes).sort((a, b) => SNAP.heroPower(b, owner) - SNAP.heroPower(a, owner)).slice(0, 5), owner.misc.secrets || [], owner);
    const pool8 = Object.values(bot.heroes).sort((a, b) => SNAP.heroPower(b, bot) - SNAP.heroPower(a, bot)).slice(0, 8).map((h) => Number(h.hero_id));
    if (!pool8.length || !def.length) return null;
    const cands = new Map([[pool8.slice(0, 5).join(","), pool8.slice(0, 5)]]);
    for (let i = 0; cands.size < 8 && i < 200; i++) {
      const c = pool8.slice().sort(() => Math.random() - 0.5).slice(0, Math.min(5, pool8.length));
      cands.set(c.join(","), c);
    }
    let best = null;
    for (const ids of cands.values()) {
      if (Date.now() - t0 > 120e3 || stopping) break;
      const atk = SNAP.snapshotTeam(ids.map((id) => bot.heroes[id]), bot.misc.secrets || [], bot);
      let win = 0;
      let ran = 0;
      for (let k = 0; k < 2; k++) {
        try { const r = await SIM.simulate({ atk, def, seed: 1 + Math.floor(Math.random() * 2147483646) }, { timeoutMs: 30e3, kind: "bot_train" }); ran++; if (r && r.result) win++; }
        catch (e) { log(p.key, "luyện: bỏ 1 trận:", e.message); }
      }
      if (!ran) continue;
      if (!best || win > best.win) best = { ids, win };
      if (win === 2) break;
    }
    if (best) log(`${p.key} luyện đội với đội thủ #${ownerId}: ${cands.size} đội thử, tốt nhất thắng ${best.win}/2 [${best.ids}] (${Math.round((Date.now() - t0) / 1000)} s)`);
    return best && best.ids;
  } catch (e) { log(p.key, "luyện đội lỗi:", e.message); return null; }
  finally { await SIM.shutdown().catch(() => {}); }
}

// PK: ưu tiên nhân vật của chủ nếu có trong danh sách khiêu chiến; server tự mô phỏng trận (engine thật).
async function pk(call, owners, st, p) {
  const mf = await call("MatchFighters");
  const foes = Object.values(mf.data || {}).filter((x) => x && Number(x.fighter_id));
  if (!foes.length) return null;
  const mine = foes.filter((f) => owners.has(Number(f.player_id)) || owners.has(Number(f.fighter_id)));
  const foe = mine.length && Math.random() < 0.7 ? pick(mine) : pick(foes);
  await sleep(rnd(2e3, 6e3));
  const r = await call("ArenaFight", [Number(foe.fighter_id)]);
  if (!r.data) {
    // Đang hồi giữa hai trận (20005 "còn N giây"): người nạp nhiều hay trả KC xoá chờ (ledger: ClearArenaFightCD),
    // còn lại thì đợi đúng N giây rồi mới khiêu chiến tiếp — không bấm lặp.
    const m = /còn (\d+) giây/.exec(String((r.error && r.error.msg) || ""));
    if (m) {
      if (p && p.style !== "minnow" && Math.random() < 0.5) { const cl = await call("ClearArenaFightCD"); if (!cl.error) return null; }
      st.pkReadyAt = Date.now() + (Number(m[1]) + rnd(5, 60)) * 1e3;
    } else st.pkReadyAt = Date.now() + 10 * 60e3;   // hết lượt/lỗi khác: thôi PK một lúc
    return null;
  }
  st.pk++;
  await sleep(rnd(2e3, 5e3));                       // server đã chốt trận, không cần "xem"
  if (r.data.settled) return Number(r.data.isWin) === 1 ? "win" : "lose";
  return null;                                      // dự phòng local_fight: server chốt nền (bg_settle)
}

// Mua gói bằng ví: thiếu tiền ⇒ BotWalletTopUp đúng phần thiếu (trần/ngày ở server) ⇒ CreateOrder lại.
async function buy(call, goodsId, st) {
  let r = await call("CreateOrder", [goodsId]);
  if (r.data && Number(r.data.paid) === 0 && Number(r.data.price_usd) > 0) {
    const need = Math.max(0, Number(r.data.price_usd) - Number(r.data.balance || 0));
    const t = await call("BotWalletTopUp", [Math.ceil(need * 100) / 100]);
    if (t.error) { log("nạp ví bị chặn", goodsId, JSON.stringify(t.error).slice(0, 80)); return false; }
    r = await call("CreateOrder", [goodsId]);
  }
  if (r.data && Number(r.data.paid) === 1) { st.usd += Number(r.data.price_usd) || 0; return true; }
  // Lỗi thì ghi lý do vào log (trước đây im lặng ⇒ 30/11 phải đọc sổ ví mới biết "hôm nay đã mua").
  const why = JSON.stringify(r.error || r.data || r).slice(0, 120);
  log(`mua ${goodsId} không được: ${why}`);
  // "đã mua hôm nay" / thẻ còn hạn ⇒ coi như xong, không thử lại.
  if (/đã mua|đã kích hoạt|còn hạn|còn \d+ ngày/.test(why)) return "done";
  return false;
}

// ---------------- LỊCH theo ngày (giờ VN): số phiên + giờ bắt đầu theo phân bố online thật
function planDay(p, day) {
  const n = Math.round(rnd(p.sessions[0], p.sessions[1]));
  const hours = HOUR_W.map((w, h) => ({ w, h }));
  const starts = [];
  for (let i = 0; i < n; i++) starts.push((pickW(hours).h * 60 + Math.floor(rnd(0, 60))));
  starts.sort((a, b) => a - b);
  // Chỉ để TEST vòng dịch vụ: mọi phiên bắt đầu từ phút hiện tại (không dùng trên prod).
  if (process.env.BOTS_PLAN_NOW) { const m = Math.floor(((Date.now() + VN) % 86400e3) / 60e3); for (let i = 0; i < starts.length; i++) starts[i] = m; }
  return { day, starts, done: 0, firstPaid: false };
}

let stopping = false;
let botsOn = true;   // vòng dịch vụ cập nhật mỗi 60 s từ tunable bots.enabled; phiên đang chạy đọc cờ này
async function service() {
  log(`dịch vụ bot: S${SERVER_ID}, cổng ${PORT}, ${PROFILES.length} bot, tài khoản ở ${ACC_FILE}`);
  const plans = {}, running = new Set();
  let beat = 0;
  for (;;) {
    try {
      botsOn = await enabled();
      if (!botsOn && running.size) log("bots.enabled=0 — các phiên đang chạy sẽ thoát");
      if (botsOn) {
        const accs = loadAccounts();
        const now = Date.now(), day = vnDay(now), minute = Math.floor(((now + VN) % 86400e3) / 60e3);
        const only = process.env.BOTS_ONLY ? process.env.BOTS_ONLY.split(",") : null;   // test: chỉ vài bot
        for (const p of PROFILES.filter((x) => !only || only.includes(x.key))) {
          if (!plans[p.key] || plans[p.key].day !== day) plans[p.key] = planDay(p, day);
          const plan = plans[p.key];
          if (running.has(p.key) || plan.done >= plan.starts.length || minute < plan.starts[plan.done]) continue;
          const acc = accs[p.key] || await ensureAccount(p, accs);
          plan.done++;
          // Thẻ ngày đầu (lần đầu chơi) + gói theo ngày, chỉ ở phiên đầu tiên có nạp của ngày.
          let pay = [];
          // Ngày đã nạp ghi xuống file (không chỉ RAM): dịch vụ khởi động lại (deploy, RuntimeMaxSec=1d) không mua lại.
          // Theo NGÀY SERVER (srvDay): phiên 0h–5h vẫn là ngày server hôm trước ⇒ chưa nạp, để phiên sau 5h nạp.
          const sd = srvDay(now);
          if (!plan.firstPaid && Number(acc.paidDay) !== sd) {
            plan.firstPaid = true;
            {
              const a = loadAccounts(); if (a[p.key]) { a[p.key].paidDay = sd; saveAccounts(a); } acc.paidDay = sd;
            try { pay = await mirrorOrders(p, acc, accs); } catch (e) { log(p.key, "đọc đơn người thật lỗi:", e.message); }
            if (pay.length) log(`${p.key} mua theo #${acc.mirror} hôm qua: ${pay.join(",")}`);
            }
          } else if (Number(acc.paidDay) === sd) {
            // Thử lại gói hỏng của hôm nay (đọc file mới nhất — phiên trước có thể vừa ghi).
            const a = loadAccounts(), rt = a[p.key] && a[p.key].retry;
            if (rt && rt.day === sd && rt.tries < 3 && rt.goods && rt.goods.length) {
              rt.tries++; saveAccounts(a);
              pay = rt.goods.slice();
              log(`${p.key} thử lại lần ${rt.tries}: ${pay.join(",")}`);
            }
          }
          running.add(p.key);
          // Chép mẫu ở phiên đầu ngày VÀ phiên có nạp (nạp sau 5h ⇒ mẫu theo tổng nạp mới).
          session(p, acc, { pay, payDay: sd, firstOfDay: plan.done === 1 || pay.length > 0 }).catch((e) => log("phiên", p.key, "lỗi:", e.message)).finally(() => running.delete(p.key));
          await sleep(rnd(5e3, 30e3));              // không vào cùng lúc
        }
      }
      if (++beat % 10 === 0) log(`nhịp: đang chơi ${[...running].join(",") || "không ai"}`);
    } catch (e) { log("vòng lỗi:", e.message); }
    await sleep(60e3);
  }
}

if (require.main === module) {
  process.on("SIGTERM", () => { stopping = true; log("SIGTERM — dừng sau lệnh đang chạy"); setTimeout(() => process.exit(0), 20e3).unref(); });
  const i = process.argv.indexOf("--once");
  if (i >= 0) {
    const p = PROFILES.find((x) => x.key === process.argv[i + 1]) || PROFILES[0];
    const minutes = Number(process.env.BOTS_ONCE_MIN) || 3;
    (async () => {
      const accs = loadAccounts();
      const acc = accs[p.key] || await ensureAccount(p, accs);
      const pay = process.env.BOTS_ONCE_PAY ? process.env.BOTS_ONCE_PAY.split(",").map(Number) : [];
      const st = await session(p, acc, { minutes, pay, force: true });
      console.log(JSON.stringify(st));
      await pool.end();
    })().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
  } else service();
}

module.exports = { planDay, PROFILES, templateFor, mirrorOrders, srvDay, vnDay };
