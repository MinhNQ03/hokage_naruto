// J448 (người dùng 29/11) — DỊCH VỤ BOT chơi cùng chủ ở server vắng (mặc định S3).
// Chạy như một client thật: /auth signin + WebSocket, gửi đúng lệnh client gửi; KHÔNG ghi state trực tiếp.
//   node bots/runner.js            # dịch vụ (systemd ninja-bots): vòng 60 s, tự lên lịch phiên theo giờ online thật
//   node bots/runner.js --once b1  # chạy NGAY một phiên của bot b1 rồi thoát (test)
// Không dùng AI ⇒ không tốn token. Trần cứng: phiên ≤ 60 phút, ≤ 900 lệnh, 25 lỗi liên tiếp ⇒ dừng phiên;
// tunable bots.enabled = 0 ⇒ mọi phiên dừng sau lệnh đang chạy; trần nạp ví/ngày ở server (bots.daily_usd_cap).
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const WebSocket = require("ws");
const { pool } = require("../db/config");
const { HOUR_W, PROFILES, CHAT } = require("./profiles");

const PORT = Number(process.env.MOCK_PORT) || 8899;
const SERVER_ID = Number(process.env.BOTS_SERVER) || 3;
// Chạy tay ngoài systemd (--once) không có STATE_DIRECTORY ⇒ vẫn phải dùng file trạng thái THẬT của prod, nếu không sẽ
// tạo tài khoản bot mới (30/11 lỡ tạo #383) + đọc sai thư mục bản chụp.
const STATE_DIR = process.env.STATE_DIRECTORY || process.env.BOTS_STATE_DIR ||
  (fs.existsSync("/var/lib/ninja-bots/bots_accounts.json") ? "/var/lib/ninja-bots" : path.join(__dirname, "../data"));
const ACC_FILE = path.join(STATE_DIR, "bots_accounts.json");   // mật khẩu bot — KHÔNG nằm trong repo
// J458b: nhiều bot dùng CHUNG một engine trong tiến trình ⇒ chỉ tắt (trả RAM) khi không còn ai đang mô phỏng.
let simUsers = 0;
function simUse() { simUsers++; }
async function simDone(SIM) { simUsers = Math.max(0, simUsers - 1); if (!simUsers && !SIM.queueLength()) await SIM.shutdown().catch(() => {}); }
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

// ---------------- nút bật/tắt (đọc DB, chỉ SELECT)
async function enabled() {
  const r = await pool.query("SELECT value FROM server_tunables WHERE server_id = 0 AND key = 'bots.enabled'").catch(() => ({ rows: [] }));
  return r.rows[0] ? Number(r.rows[0].value) === 1 : false;
}
async function ownerCharIds() {
  const r = await pool.query(`SELECT c.id FROM characters c JOIN accounts a ON a.id = c.account_id
    WHERE c.server_id = $1 AND a.bot_owner`, [SERVER_ID]);
  return new Set(r.rows.map((x) => Number(x.id)));
}

// J448t (người dùng 1/12): "nếu bot đang hơn hạng DimSum đến nỗi không thể tìm thấy để đánh thì cứ cố gắng đánh top
// 1 2 3 4 5 ở Đấu trường, Giới Hạn, Lôi Đài". Hạng chủ server (acc bot_owner, ưu tiên DimSum) đọc từ server_state
// <board>.byRank (rank → id). Bot đứng TRÊN chủ (hoặc chủ không có trong bảng) ⇒ mục tiêu = top 5 (giữ nếu mục tiêu
// người theo đã cao hơn). Chỉ SELECT.
const BOARD = { arena: "arena", limited: "limitedArenaBoard", dark: "dark_arena" };
async function ownerRank(kind) {
  const owners = await ownerCharIds();
  const r = await pool.query("SELECT data->'byRank' AS b FROM server_state WHERE server_id = $1 AND name = $2", [SERVER_ID, BOARD[kind]]);
  const by = (r.rows[0] && r.rows[0].b) || {};
  let best = 0;
  for (const [rank, v] of Object.entries(by)) {
    const id = v && typeof v === "object" ? v.pid : v;   // limitedArenaBoard: dòng là {pid, def, fv…}, không phải id
    if (owners.has(Number(id)) && (!best || Number(rank) < best)) best = Number(rank);
  }
  return best;   // 0 = chủ không có trong bảng
}
async function top5Goal(kind, myRank, goal) {
  if (!myRank || myRank >= 1e9) return goal;
  const own = await ownerRank(kind).catch(() => -1);
  if (own < 0) return goal;
  const aboveOwner = !own || myRank < own;
  if (aboveOwner) return goal ? Math.min(goal, 5) : 5;
  // J448v (người dùng 1/12: "thấy DimSum lên top là đổi đội hình đấm lại 2–3 trận tìm team để win"): chủ server đứng
  // top 5 và bot đang trong top 20 ⇒ mục tiêu = hạng của chủ (phải vượt chủ), không dừng ở hạng người theo.
  if (own <= 5 && myRank <= 20) return goal ? Math.min(goal, own) : own;
  return goal;
}
// Số lần đấm chủ server còn lại HÔM NAY theo từng chế độ (arena/lim/dark): 2–3 trận/ngày/chế độ, sang ngày mới đánh lại
// (không dùng pkResting "thua 3 ⇒ nghỉ tới lực ×1.1" — chủ server phải bị thử lại mỗi ngày).
function ownerLeft(p, mode = "arena") {
  const x = (loadAccounts()[p.key] || {}).ownerTry || {};
  if (x.day !== vnDay()) return 2 + (p.key.charCodeAt(1) % 2);   // 2 hoặc 3 theo bot, cố định
  return (Number(x.want) || 3) - (Number(x[mode]) || 0);
}
function ownerHit(p, mode = "arena") {
  const a = loadAccounts(); const acc = a[p.key]; if (!acc) return;
  if (!acc.ownerTry || acc.ownerTry.day !== vnDay()) acc.ownerTry = { day: vnDay(), want: 2 + (p.key.charCodeAt(1) % 2) };
  acc.ownerTry[mode] = (Number(acc.ownerTry[mode]) || 0) + 1; saveAccounts(a);
}
// Nghiên cứu đội 5 người vs ĐỘI THỦ THẬT của chủ (def recs) bằng engine: ≤ n đội (5 trong 8 ninja mạnh nhất thuộc poolIds,
// xáo thứ tự) × 2 hạt giống ⇒ danh sách xếp theo số thắng giảm dần. Đấm thua ⇒ lấy đội kế tiếp (đổi đội hình).
const teamCache = new Map();   // `${p.key}:${mode}:${vnDay()}` → [{ids, win}]
async function researchTeams(p, botCharId, defRaw, poolIds, mode, n = 6) {
  const key = `${p.key}:${mode}:${vnDay()}`;
  if (teamCache.has(key) && teamCache.get(key).length) return teamCache.get(key);
  const SNAP = require("../hero_snapshot"), SIM = require("../battle/pool"), C = require("../db/characters");
  const t0 = Date.now(), out = [];
  simUse();
  try {
    const def = SNAP.snapshotTeam(defRaw || [], null);
    const [bot] = await C.loadManyReadOnly([botCharId]);
    if (!bot || !def.length) return [];
    const okId = poolIds ? new Set(poolIds.map(Number)) : null;
    const pool8 = Object.values(bot.heroes).filter((h) => !okId || okId.has(Number(h.hero_id)))
      .sort((a, b) => SNAP.heroPower(b, bot) - SNAP.heroPower(a, bot)).slice(0, 8).map((h) => Number(h.hero_id));
    if (!pool8.length) return [];
    const cands = new Map([[pool8.slice(0, 5).join(","), pool8.slice(0, 5)]]);
    for (let i = 0; cands.size < n && i < 200; i++) { const c = pool8.slice().sort(() => Math.random() - 0.5).slice(0, Math.min(5, pool8.length)); cands.set(c.join(","), c); }
    for (const ids of cands.values()) {
      if (Date.now() - t0 > 75e3 || stopping) break;
      const atk = SNAP.snapshotTeam(ids.map((id) => bot.heroes[id]), bot.misc.secrets || [], bot);
      let win = 0, ran = 0;
      for (let k = 0; k < 2; k++) {
        try { const r = await SIM.simulate({ atk, def, seed: 1 + Math.floor(Math.random() * 2147483646) }, { timeoutMs: 30e3, kind: "bot_" + mode }); ran++; if (r && r.result) win++; } catch (_) {}
      }
      if (ran) out.push({ ids, win });
    }
    out.sort((a, b) => b.win - a.win);
    log(`${p.key} ${MODE_NAME[mode]} nghiên cứu đội vs chủ server: ${out.length} đội thử, tốt nhất thắng ${out[0] ? out[0].win : 0}/2 (${Math.round((Date.now() - t0) / 1000)} s)`);
    teamCache.set(key, out);
    return out;
  } catch (e) { log(p.key, "nghiên cứu đội lỗi:", e.message); return out; }
  finally { await simDone(SIM); }
}
const MODE_NAME = { arena: "Đấu trường", lim: "Giới Hạn", dark: "Lôi Đài" };
// Đội thủ thật của chủ (như người khiêu chiến thấy): Đấu trường = thẻ arena.def_recs; Giới Hạn = dòng limitedArenaBoard.def.
async function ownerDef(kind, ownerId) {
  if (kind === "arena") {
    const r = await pool.query("SELECT data->'cards'->$2->'def_recs' AS d FROM server_state WHERE server_id = $1 AND name = 'arena'", [SERVER_ID, String(ownerId)]);
    return (r.rows[0] && r.rows[0].d) || [];
  }
  const r = await pool.query("SELECT e.value->'def' AS d FROM server_state s, jsonb_each(s.data->'byRank') e WHERE s.server_id = $1 AND s.name = 'limitedArenaBoard' AND (e.value->>'pid')::bigint = $2 LIMIT 1", [SERVER_ID, ownerId]);
  return (r.rows[0] && r.rows[0].d) || [];
}
// Đội kế tiếp chưa dùng hôm nay (đổi đội hình sau mỗi trận thua chủ server).
function nextTeam(p, mode, list) {
  const a = loadAccounts(); const acc = a[p.key] || {};
  const t = acc.ownerTry && acc.ownerTry.day === vnDay() ? acc.ownerTry : null;
  const i = t ? Number(t[mode + "Idx"]) || 0 : 0;
  return list[i % Math.max(1, list.length)];
}
function teamUsed(p, mode, win) {
  const a = loadAccounts(); const acc = a[p.key]; if (!acc || !acc.ownerTry) return;
  if (!win) acc.ownerTry[mode + "Idx"] = (Number(acc.ownerTry[mode + "Idx"]) || 0) + 1;   // thua ⇒ lần sau đội khác
  saveAccounts(a);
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
    const owners = await ownerCharIds();
    const say = async (kind) => {
      if (!CHAT_ON || st.chat >= CAP.chatPerSession || Date.now() - st.lastChat < CAP.chatGapMs) return;
      if (Math.random() > 0.5) return;
      await think(3000, 9000);
      await call("Chat", [0, "", 0, pick(CHAT[kind])]);
      st.chat++; st.lastChat = Date.now();
    };
    // Người dùng 29/11: KHÔNG treo online/điểm danh/thư (người khác không thấy, tốn tài nguyên). Lượt vào chỉ
    // làm việc người khác thấy rồi thoát: nạp (BXH nạp), chép mẫu (lực chiến/BXH), đội thủ, vài trận PK, chat.
    // Nạp: lượt nạp của ngày D mua ĐÚNG các gói người thật bot theo đã mua trong ngày D của họ (followOrders).
    if (opt.pay && opt.pay.length) {
      const failed = [], blocked = [];
      for (const g of opt.pay) {
        if (!alive()) { failed.push(g); continue; }
        const ok = await buy(call, g, st);
        if (ok === true) await say("paid"); else if (ok === "done") blocked.push(g); else if (!ok) failed.push(g);
        await think(800, 2500);
      }
      // Gói mua hỏng ⇒ ghi xuống file để phiên sau trong cùng ngày server thử lại (tối đa 3 lần/ngày).
      const a = loadAccounts();
      // J448p2: "hôm nay đã mua" (gói 1 lần/ngày) / "thẻ còn hạn" ⇒ ngày server này KHÔNG thử lại (1/12: 16 lần 3001 hỏng).
      if (a[p.key] && blocked.length) {
        const db = a[p.key].dayBlocked && a[p.key].dayBlocked.day === opt.payDay ? a[p.key].dayBlocked.goods : [];
        a[p.key].dayBlocked = { day: opt.payDay, goods: [...new Set([...db, ...blocked])] };
      }
      if (a[p.key]) {
        const prev = a[p.key].retry && a[p.key].retry.day === opt.payDay ? a[p.key].retry.tries : 0;
        if (failed.length) a[p.key].retry = { day: opt.payDay, goods: failed, tries: prev };
        else delete a[p.key].retry;
        saveAccounts(a);
        if (failed.length) log(`${p.key} còn ${failed.length} gói chưa mua được: ${failed.join(",")} — phiên sau thử lại`);
      }
    }
    // Việc CHỈ bot thấy (ải, càn quét, tháp, tranh bá, nâng cấp…) KHÔNG mô phỏng — người dùng 29/11: tốn tài
    // nguyên vô ích. Phiên đầu ngày chép bản chụp ngày D của người thật bot theo (BotGrow).
    if (opt.firstOfDay !== false) {
      const tpl = await templateFor(p, acc);
      if (tpl) {
        const g = await call("BotGrow", [tpl.id, tpl.snap]);
        if (g.data && g.data.grown) { log(`${p.key} ngày ${tpl.day}: theo người thật #${tpl.id} (bản chụp ngày ${tpl.n} = ${tpl.snap}) — cấp ${g.data.team_lv}, lực chiến ${g.data.power_before} → ${g.data.power}`); await say("levelup"); }
      }
    }
    if (login.data && Number(login.data.player_id)) acc.charId = Number(login.data.player_id);   // J448u: nghiên cứu đội đọc DB theo id nhân vật
    st.charId = Number(acc.charId) || 0;
    const heroes = ((await call("GetHeros")).data || {}).heros || {};
    // J474: phiên CANH GIỜ tổng kết (opt.snipe = "1v1" | "7v7,3v3") ⇒ chỉ đánh Liên server, bỏ mọi việc khác (ít lệnh, ít CPU).
    if (opt.snipe) {
      const ai = (await call("ArenaInfo")).data || {};
      st.teamLv = Number((ai.rank || {}).player_lv) || 0; st.myPow = Number((ai.rank || {}).fight_value) || 0;
      if (st.teamLv >= 70) { try { await crossArena(call, p, st, heroes, alive, acc, Number(login.data.player_id), opt.snipe.split(",")); } catch (e) { log(p.key, "liên server (canh giờ) lỗi:", e.message); } }
      log(`phiên ${p.key} canh giờ ${opt.snipe} xong: ${Math.round((Date.now() - t0) / 1000)}s, ${st.cmds} lệnh, liên server ${st.cross || 0} trận${st.crossWin ? " (thắng " + st.crossWin + ")" : ""}`);
      return st;
    }
    if (opt.firstOfDay !== false) { try { await dressUp(call, p, acc, heroes); } catch (e) { log(p.key, "đổi avatar/khung lỗi:", e.message); } }
    const best = opt.firstOfDay !== false && !process.env.BOTS_NO_TRAIN ? await trainLineup(p, Number(login.data.player_id)) : null;
    await setLineup(call, heroes, best);
    // Đấu trường: dùng HẾT lượt/ngày như người thật bot theo (họ đứng top 1–27 ngày 2), leo hạng bằng cách đánh
    // đối thủ hạng CAO NHẤT mà mình ngang sức; đang hồi ⇒ hẹn lượt vào sau (st.pvpLeft).
    if (alive()) {
      const ai = (await call("ArenaInfo")).data || {};
      const myPow = Number((ai.rank || {}).fight_value) || 0;
      st.myPow = myPow;
      st.myRank = Number((ai.rank || {}).rank) || 0;
      st.teamLv = Number((ai.rank || {}).player_lv) || 0;
      if (st.teamLv && Number(acc.teamLv) !== st.teamLv) { acc.teamLv = st.teamLv; const a = loadAccounts(); a[p.key] = Object.assign(a[p.key] || {}, { teamLv: st.teamLv }); saveAccounts(a); }
      const daily = Number(ai.dailyFights) || 5;     // tunable arena.daily_fights (mặc định 5, PkView DAILY_FIGHTS)
      let used = Number(ai.fightCount) || 0, skips = 0, buys = 0, stuckA = false;
      let goal = p.climb ? await arenaRankGoal(p, acc) : 0;    // bot leo top: hạng người theo ở ngày D
      if (p.climb) { const g5 = await top5Goal("arena", st.myRank, goal); if (g5 !== goal) { log(`${p.key} Đấu trường: đứng trên chủ server ⇒ leo top 5 (hạng ${st.myRank})`); goal = g5; } }
      const needUp = () => goal > 0 && st.myRank > goal;
      for (;;) {
        // Hết lượt mà chưa tới hạng người theo ⇒ MUA lượt như người nạp (goods2 3001: +5 lượt, 50 KC, cần VIP; ≤6 lần/ngày).
        if (goal && st.myRank && st.myRank <= goal) break;   // tới đúng hạng người theo ngày D ⇒ dừng (không vượt)
        if (used >= daily && needUp() && p.buy && buys < 6 && alive()) {
          buys++;
          const b = await call("BuyGoods2", [3001]);
          if (b.error) break;
          used = Number(((await call("ArenaInfo")).data || {}).fightCount) || 0;
          continue;
        }
        if (!(alive() && used < daily && Date.now() >= st.pkReadyAt)) break;
        const res = await pk(call, owners, st, p, myPow, needUp() && used >= Number(ai.fightCount || 0) && buys > 0);
        if (res === "stuck") { stuckA = true; break; }   // không còn ai hạng cao hơn đánh được (vd DimSum) ⇒ đứng đây, KHÔNG hẹn lại
        if (res === "skip") { if (++skips <= 3) continue; break; }   // vừa trả KC xoá chờ ⇒ đánh tiếp (≤3 lần/phiên)
        if (!res) break;
        used++;
        { const a2 = (await call("ArenaInfo")).data; if (a2 && a2.rank) st.myRank = Number(a2.rank.rank) || st.myRank; }   // trận chốt nền ⇒ luôn đọc lại hạng
        if (res === "win") await say("pk_win"); else if (res === "lose") await say("pk_lose");
      }
      const atGoal = goal && st.myRank && st.myRank <= goal;
      if (used < daily && !atGoal && !stuckA) st.pvpLeft = (st.pvpLeft || 0) + (daily - used);
      if (buys) log(`${p.key} Đấu trường: mua ${buys} lần lượt, hạng ${st.myRank} (mục tiêu ${goal})`);
    }
    // J484: Đấu Hạng (liên server, có trần thời gian/lệnh RIÊNG ⇒ không bị trần phiên 5 phút/120 lệnh ăn mất).
    try { await rankedDay(call, p, acc, st, (own) => c.open && !stopping && (botsOn || opt.force) && st.streak < CAP.errStreak && (own || alive())); } catch (e) { log(p.key, "Đấu Hạng lỗi:", e.message); }
    // J448m: chạy TRƯỚC Giới Hạn/Lôi Đài/Liên server (ít lệnh, không để trần 120 lệnh/phiên ăn mất).
    // J448m (người dùng 30/11): bang hội như người theo ngày D — vào bang/lập bang, cho thuê lính, Boss Guild, lễ bái, quyên góp.
    if (alive()) { try { await guildDay(call, p, acc, st, heroes, alive, login.data.player_id); } catch (e) { log(p.key, "bang lỗi:", e.message); } }
    if (alive()) { try { await crossBossDay(call, p, acc, st, heroes, alive); } catch (e) { log(p.key, "boss liên server lỗi:", e.message); } }
    // J448k: Đấu Trường Giới Hạn (cấm chọn) + Lôi Đài như người thật bot theo (người dùng 30/11).
    if (alive()) { try { await limitedArena(call, p, acc, st, heroes, alive, owners); } catch (e) { log(p.key, "giới hạn lỗi:", e.message); } }
    if (alive()) { try { await darkArena(call, p, acc, st, heroes, owners, alive); } catch (e) { log(p.key, "lôi đài lỗi:", e.message); } }
    // J448L (người dùng 30/11): bot lên cấp 70 ⇒ đánh luôn 3 chế độ Liên server (1v1, 7v7, 3v3) như người chơi.
    if (alive() && st.teamLv >= 70) { try { await crossArena(call, p, st, heroes, alive, acc, Number(login.data.player_id)); } catch (e) { log(p.key, "liên server lỗi:", e.message); } }
    if (alive() && Math.random() < p.chat_w / 20) await say("idle");
  } finally {
    c.close();
  }
  log(`phiên ${p.key} xong: ${Math.round((Date.now() - t0) / 60e3)}p, ${st.cmds} lệnh, ${st.err} lỗi, ${st.pk} PK` +
    `, đấu hạng ${st.ranked || 0}, giới hạn ${st.la || 0}, lôi đài ${st.dark || 0}, liên server ${st.cross || 0}${st.guild ? ", " + st.guild + " boss " + (st.gboss || 0) + " lính " + (st.hires || 0) : ""}${st.crossReal ? " (người thật " + st.crossReal + ", thắng " + (st.crossWin || 0) + ")" : ""}${st.crossBuy ? " (mua lượt lsv " + st.crossBuy + ")" : ""}${st.csboss ? ", boss lsv " + st.csboss : ""}${st.pvpLeft ? " (còn " + st.pvpLeft + " trận, quay lại sau)" : ""}, ${st.chat} chat, nạp $${st.usd}` +
    (st.err ? " | lỗi theo lệnh " + JSON.stringify(st.errs) : ""));
  return st;
}

// ---------------- J448k: PK Đấu Trường Giới Hạn (cấm chọn) + Lôi Đài — người dùng 30/11: "acc chủ thấy được mà sao bot
// không làm". Đánh như người thật bot theo ở NGÀY D của họ (bản chụp sao lưu, xem templateFor):
//  · Giới hạn: số trận = số trận người đó TỰ đánh (atk_id = họ) có day = ngày D của họ, gộp history mọi bản chụp
//    (mỗi bản giữ 20 dòng). Hết 5 lượt miễn phí ⇒ mua lượt như họ (LimitedArenaBuyFights). Đang hồi 10 phút ⇒ phiên sau.
//  · Lôi Đài: người đó có hạng + điểm ở bản chụp ngày D ⇒ dùng hết lượt miễn phí trong ngày (sau 8h, đủ cấp/ninja
//    — server tự chặn như với người thật). Ưu tiên đối thủ là nhân vật của chủ.
//  · st.pvpLeft > 0 ⇒ vòng dịch vụ hẹn thêm một lượt vào sau 10–11 phút (người thật cũng quay lại khi hết hồi).
function followSnaps(p) {
  const dir = path.join(STATE_DIR, "snap", String(p.follow));
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort(); } catch (_) {}
  return { dir, files };
}
const snapCache = new Map();   // "id/date" → misc (đọc 1 lần)
function snapMisc(dir, f) {
  const k = dir + "/" + f;
  if (!snapCache.has(k)) {
    let m = {};
    try { m = (JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).row.data || {}).misc || {}; } catch (_) {}
    snapCache.set(k, { limitedArena: m.limitedArena || {}, darkArena: m.darkArena || {}, guild: m.guild || null, guildBoss: m.guildBoss || null });
  }
  return snapCache.get(k);
}
async function followDayDate(p, acc, day = botDay(acc)) {
  const info = await followInfo(p.follow);
  if (!info) return null;
  const born = vnDate(info.created);
  const date = new Date(Date.parse(born) + (day - 1) * 86400e3).toISOString().slice(0, 10);
  // J448u3: thiếu sao lưu ngày đầu (người theo tạo trước khi có sao lưu 14 ngày, vd #25/#29 tạo 12/11) ⇒ ngày = ngày cuối
  // của bản chụp SỚM NHẤT (cùng bản templateFor chép) — trước đây Lôi Đài/Giới Hạn/Boss Guild của b4/b5 bị coi là "không chơi".
  const first = followSnaps(p).files[0];
  const minDate = first ? new Date(Date.parse(first.slice(0, 10)) - 86400e3).toISOString().slice(0, 10) : null;
  return minDate && date < minDate ? minDate : date;
}
async function limitedTarget(p, acc) {
  if (!p.follow) return 0;
  const date = await followDayDate(p, acc);
  if (!date) return 0;
  const { dir, files } = followSnaps(p);
  const seen = new Set();
  for (const f of files) {
    for (const h of snapMisc(dir, f).limitedArena.history || []) {
      if (h && Number(h.atk_id) === p.follow && h.day === date) seen.add(String(h.id));
    }
  }
  return seen.size;
}
async function darkOn(p, acc) {
  if (!p.follow) return false;
  const { dir, files } = followSnaps(p);
  const date = await followDayDate(p, acc);
  if (!date) return false;
  // bản chụp ngày D = file có ngày dump = ngày D + 1 (cuối ngày D); chưa có ⇒ bản gần nhất trước đó
  const want = new Date(Date.parse(date) + 86400e3).toISOString().slice(0, 10);
  const f = files.filter((x) => x.slice(0, 10) <= want).pop();
  if (!f) return false;
  const d = snapMisc(dir, f).darkArena;
  return Number(d.rank) > 0;                         // có hạng = đã vào Lôi Đài (#176 ngày 2: hạng 3, 0 điểm)
}
// Hạng Giới Hạn của người theo ở bản chụp ngày D (0 = không có).
async function limitedRankGoal(p, acc, day) {
  const { dir, files } = followSnaps(p);
  const want = await followWant(p, acc, day);
  if (!want) return 0;
  const f = files.filter((x) => x.slice(0, 10) <= want).pop();
  return f ? Number(snapMisc(dir, f).limitedArena.rank) || 0 : 0;
}
// ---------------- Liên server (cấp 70, server cross_arena.js): 5 lượt/ngày/chế độ, chờ 10 phút, đóng 00:00–08:00.
// Đội: ninja mạnh nhất chia đội 5 người (3v3 chỉ ninja đã thức tỉnh quality ≥ 12). Đối thủ: climbPick (leo hạng).
// Đang chờ: bot theo người nạp (buy) trả KC xoá chờ; còn lại hẹn quay lại sau 10–11 phút (st.pvpLeft).
const CROSS_MODES = [
  { id: "1v1", info: "CrossArenaInfo", match: "CrossMatchArenaFighters", lineup: "CrossSetArenaLineup", fight: "CrossArenaFight", clear: "CrossClearArenaFightCD", teams: 1, goods: 18001 },
  { id: "7v7", info: "CrossDarkArenaInfo", match: "CrossMatcDarkhFighters", lineup: "CrossSetDarkArenaLineup", fight: "CrossDarkArenaFight", clear: "CrossClearDarkArenaFightCD", teams: 7, goods: 15001 },
  { id: "3v3", info: "Cross3v3ArenaInfo", match: "CrossMatch3v3ArenaFighters", lineup: "CrossSet3v3ArenaLineup", fight: "Cross3v3ArenaFight", clear: "CrossClear3v3ArenaFightCD", teams: 3, awake: true },
];
// J448s (người dùng 1/12: "lsv thì ráng đấm các user ở s1 s2 ở 1vs1 và 7vs7, nghiên cứu đội hình để ráng PK win, đánh tầm 3
// lần không win thì đợi mạnh lên rồi đánh tiếp"): mỗi trận Liên server 1v1/7v7
//  · ghép lại ≤ 3 lần để tìm NGƯỜI THẬT (không phải NPC) server khác, hạng cao hơn mình;
//  · đối thủ đã thua 3 lần ⇒ nghỉ tới khi lực chiến mình ≥ lúc thua lần 3 ×1.1;
//  · 1v1: mô phỏng engine thật ≤ 8 đội (8 ninja mạnh nhất, trừ ninja đối thủ CẤM) × 2 trận với đội thủ thật của họ
//    (def_heros_1 trong kết quả ghép) ⇒ đặt đội thắng nhiều nhất; 0/2 ⇒ không đánh người đó (đánh NPC/leo như cũ);
//  · thắng/thua đọc từ win_count trước/sau trận, lưu <acc>.pkFoes.
const PK_REST = 1.1, PK_MAX_LOSS = 3;
const CROSS_TOP = 10, CROSS_BUYS = 3;
function crossBuyLeft(p, mode) { const a = loadAccounts(), x = ((a[p.key] || {}).crossBuy || {})[mode]; return x && x.day === vnDay() ? CROSS_BUYS - x.n : CROSS_BUYS; }
function crossBuyUse(p, mode, setTo) {
  const a = loadAccounts(); if (!a[p.key]) return;
  const m = a[p.key].crossBuy = a[p.key].crossBuy || {};
  const n0 = m[mode] && m[mode].day === vnDay() ? m[mode].n : 0;
  m[mode] = { day: vnDay(), n: setTo || n0 + 1 };
  saveAccounts(a);
}
function pkFoeState(p) { const a = loadAccounts(); return (a[p.key] && a[p.key].pkFoes) || {}; }
function pkFoeSave(p, key, win, myPow) {
  const a = loadAccounts(); if (!a[p.key]) return;
  const m = a[p.key].pkFoes = a[p.key].pkFoes || {};
  const x = m[key] = m[key] || { lost: 0, pow: 0, won: 0 };
  if (win) { x.won++; x.lost = 0; } else { x.lost++; x.pow = myPow; }
  x.at = Date.now(); saveAccounts(a);
}
const pkResting = (x, myPow) => x && x.lost >= PK_MAX_LOSS && myPow < (Number(x.pow) || 0) * PK_REST;
async function pickRealFoe(call, m, p, myRank, myPow, alive, skip = new Set()) {
  const rest = pkFoeState(p), LADDER = require("../arena_ladder");
  let fallback = null;
  for (let i = 0; i < 3 && alive(); i++) {
    const mf = (await call(m.match)).data || {};
    const foes = Object.entries(mf).filter(([, x]) => x && Number(x.fighter_id || x.player_id))
      .map(([k, x]) => ({ ...x, rank: Number(x.rank) || Number(k), fid: Number(x.fighter_id || x.player_id) }));
    if (!fallback) fallback = foes;
    const real = foes.filter((x) => !LADDER.isNpcId(x.fid) && Number(x.server_id) !== SERVER_ID && (!myRank || x.rank < myRank)
      && !skip.has(x.fid) && !pkResting(rest[m.id + ":" + x.fid], myPow)).sort((a, b) => a.rank - b.rank);
    if (real.length) return { foe: real[0], real: true, list: foes };
    await sleep(rnd(1500, 4000));
  }
  return { foe: null, real: false, list: fallback || [] };
}
async function researchLineup(p, botCharId, foe) {
  const SNAP = require("../hero_snapshot"), SIM = require("../battle/pool"), C = require("../db/characters");
  let def = [];
  try { def = JSON.parse(foe.def_heros_1 || "[]"); } catch (_) { def = []; }
  if (!def.length || !botCharId) return null;
  const ban = new Set(String(foe.def_heros_2 || "").split(",").map(Number).filter(Boolean));
  const t0 = Date.now();
  simUse();
  try {
    const [bot] = await C.loadManyReadOnly([botCharId]);
    if (!bot) return null;
    const pool8 = Object.values(bot.heroes).filter((h) => !ban.has(Number(h.hero_id)))
      .sort((a, b) => SNAP.heroPower(b, bot) - SNAP.heroPower(a, bot)).slice(0, 8).map((h) => Number(h.hero_id));
    if (!pool8.length) return null;
    const cands = new Map([[pool8.slice(0, 5).join(","), pool8.slice(0, 5)]]);
    for (let i = 0; cands.size < 8 && i < 200; i++) { const c = pool8.slice().sort(() => Math.random() - 0.5).slice(0, Math.min(5, pool8.length)); cands.set(c.join(","), c); }
    let best = null;
    for (const ids of cands.values()) {
      if (Date.now() - t0 > 60e3 || stopping) break;
      const atk = SNAP.snapshotTeam(ids.map((id) => bot.heroes[id]), bot.misc.secrets || [], bot);
      let win = 0, ran = 0;
      for (let k = 0; k < 2; k++) {
        try { const r = await SIM.simulate({ atk, def, seed: 1 + Math.floor(Math.random() * 2147483646) }, { timeoutMs: 30e3, kind: "bot_pk_research" }); ran++; if (r && r.result) win++; } catch (_) {}
      }
      if (ran && (!best || win > best.win)) best = { ids, win, ran };
      if (best && best.win === 2) break;
    }
    if (best) log(`${p.key} nghiên cứu đội vs ${foe.player_name || foe.fid} (S${foe.server_id}, hạng ${foe.rank}): ${cands.size} đội, tốt nhất thắng ${best.win}/${best.ran} [${best.ids}] (${Math.round((Date.now() - t0) / 1000)} s)`);
    return best;
  } catch (e) { log(p.key, "nghiên cứu đội lỗi:", e.message); return null; }
  finally { await simDone(SIM); }
}
// ---------------- J484 ĐẤU HẠNG (người dùng 06/12: "5 bot tham gia đấu rank nhiệt nhất, phân tích chuẩn nhất, cố top 1–6").
// Bộ não: bots/ranked_bot.js (lọc chiến thuật đúng như server + mô phỏng engine). Ở đây: lệnh client thật.
//  · Mỗi ngày (hoặc khi đổi ninja): đội thủ 7 (planDef) + Ấn Phong Thủ (pickSeal, đối thủ quanh RP mình) + lá thủ (pickDefCard).
//  · Mỗi lượt: phân tích đối thủ hiện tại + tối đa 2 phục thù ⇒ đánh cái EV cao nhất; EV < 0 ⇒ đổi đối thủ (miễn phí, rồi
//    ≤ RK_KC_REFRESH lần 50 KC) hoặc GIỮ lượt (kho 10, phiên sau). Loạt Bo3/Bo5 đánh liền tới hết (treo = xử thua).
//  · Hết lượt + EV dương ⇒ mua lượt (giá server 200·n KC, ≤ buy_max). Trần: RK_SIM_MS mô phỏng/đối thủ, RK_MIN phút/phiên.
const RK_KC_REFRESH = 3, RK_SIM_MS = 40e3, RK_MIN = Number(process.env.BOTS_RK_MIN) || 20, RK_CMDS = 160;
async function rankedFoePool(foe, botCharId) {
  const R = require("../ranked"), LADDER = require("../arena_ladder");
  if (foe.real) {
    const r = await pool.query("SELECT data->'def' AS d FROM ranked_entries WHERE pid = $1", [Number(foe.fighter_id)]);
    return ((r.rows[0] && r.rows[0].d) || []).slice(0, 7);
  }
  // Ảnh Phân Thân: spec nằm trong túi bot (persist ghi sau lệnh ⇒ chờ 1,5 s) ⇒ đội mẫu Đấu trường co giãn + lấp NPC.
  await sleep(1500);
  const r = await pool.query("SELECT data->'misc'->'ranked'->'foes' AS f FROM characters WHERE id = $1", [botCharId]);
  const f = ((r.rows[0] && r.rows[0].f) || []).find((x) => Number(x.fid) === Number(foe.fighter_id));
  if (!f || !f.ph) return [];
  let base = [];
  if (f.ph.tpl) {
    const q = await pool.query("SELECT data->'cards'->$2->'def_recs' AS d FROM server_state WHERE server_id = $1 AND name = 'arena'", [Number(f.ph.tsid) || SERVER_ID, String(f.ph.tpl)]);
    base = ((q.rows[0] && q.rows[0].d) || []).filter((h) => h && Number(h.hero_id)).slice(0, 5);
  }
  if (!base.length) base = LADDER.npcTeam(Number(f.ph.npc) || 1);
  return R.phantomPool(R.scaleRecs(base, Number(f.ph.s) || 1), f.ph.npc);
}
async function rankedMine(botCharId) {
  const SNAP = require("../hero_snapshot"), C = require("../db/characters");
  const [bot] = await C.loadManyReadOnly([botCharId]);
  if (!bot) return null;
  const ids = Object.keys(bot.heroes).map(Number);
  const team = (sel) => SNAP.snapshotTeam(sel.map((id) => bot.heroes[id]).filter(Boolean), bot.misc.secrets || [], bot);
  const mine = {};
  for (const r of team(ids)) mine[Number(r.hero_id)] = r;
  return { mine, team };
}
// Phân tích 1 lựa chọn (đối thủ hiện tại / phục thù / ván kế của loạt) ⇒ {p, ev, plan} hoặc null.
async function rankedAnalyse(call, p, M, botCharId, target, ser) {
  const RB = require("./ranked_bot"), SIM = require("../battle/pool");
  const d = target.revenge ? await call("RankedDraft", [0, null, target.revenge]) : await call("RankedDraft", [target.fid, target.slot]);
  if (d.error || !d.data) { log(`${p.key} Đấu Hạng: Cấm–Chọn lỗi ${JSON.stringify(d.error || d).slice(0, 120)}`); return null; }
  const dr = d.data, foe = dr.foe || {};
  const poolRecs = await rankedFoePool(foe, botCharId);
  if (poolRecs.length < 1) { log(`${p.key} Đấu Hạng: không đọc được kho đối thủ ${foe.player_name} (thật ${foe.real}, id ${foe.fighter_id})`); return null; }
  const sv = dr.ser || ser || null;
  const block = new Set([...(dr.my_banned || []), ...((sv && sv.lock_me) || [])].map(Number));
  const avail = Object.keys(M.mine).map(Number).filter((id) => !block.has(id));
  const o = { mine: M.mine, avail, pool: poolRecs, nBan: Number(dr.ban_foe) || 0, lockFoe: ((sv && sv.lock_foe) || []).map(Number),
    ctx: { focus: dr.focus || [], dh: (dr.tac && dr.tac.dh) || [] }, dcs: [1, 2, 3] };
  const cands = RB.planFight(o);
  if (!cands.length) { log(`${p.key} Đấu Hạng: không có cách xếp (ninja được ra ${avail.length}, kho đối thủ ${poolRecs.length})`); return null; }
  let best = cands[0], pWin = RB.pFromH(best.h), ran = 0;
  simUse();
  try {
    const sim = async (atk, def) => { const r = await SIM.simulate({ atk, def, seed: 1 + Math.floor(Math.random() * 2147483646) }, { timeoutMs: 30e3, kind: "bot_ranked" }); return !!(r && r.result); };
    const ver = await RB.simVerify(cands, o, M.team, sim, 3, 3, Date.now() + RK_SIM_MS);
    if (ver.length) { best = ver[0]; pWin = ver[0].p; ran = ver.reduce((s, v) => s + v.ran, 0); }
  } catch (e) { log(p.key, "Đấu Hạng mô phỏng lỗi:", e.message); }
  finally { await simDone(SIM); }
  const win = Number(foe.win_rp) || 10, lose = Number(foe.lose_rp) || 0;
  return { target, foe, dr, plan: best, p: pWin, ran, ev: pWin * win - (1 - pWin) * lose };
}
async function rankedDefense(call, p, acc, M, info) {
  const RB = require("./ranked_bot");
  const a = loadAccounts(), me = a[p.key] || {};
  const sig = vnDay() + ":" + Object.keys(M.mine).length;
  if (me.rankDef === sig) return;
  const ctx = { focus: info.focus || [], dh: (info.tac && info.tac.dh) || [] };
  const def7 = RB.planDef(M.mine, ctx);
  const atk5 = Object.keys(M.mine).map(Number).sort((x, y) => require("../hero_snapshot").heroPower(M.mine[y]) - require("../hero_snapshot").heroPower(M.mine[x])).slice(0, 5);
  await call("RankedLineup", ["def", def7.join(",")]);
  await call("RankedLineup", ["atk", atk5.join(",")]);
  const myRp = Number(info.rp) || 0;
  const r = await pool.query("SELECT data->'def' AS d FROM ranked_entries WHERE pid <> $1 AND abs(coalesce((data->>'rp')::int, 0) - $2) <= 400", [Number(acc.charId) || 0, myRp]);
  const seal = RB.pickSeal(r.rows.map((x) => ({ def: x.d || [] })));
  if (seal) await call("RankedSeal", [seal]);
  const dc = RB.pickDefCard(M.mine, def7, ctx, vnDay() * 31 + p.key.charCodeAt(1));
  await call("RankedCard", ["def", dc]);
  a[p.key] = Object.assign(a[p.key] || {}, { rankDef: sig }); saveAccounts(a);
  log(`${p.key} Đấu Hạng đội thủ: [${def7}] ấn ${seal || "-"} lá thủ ${dc} (đối thủ quanh RP ${myRp}: ${r.rows.length})`);
}
async function rankedDay(call, p, acc, st, aliveBase) {
  const t0 = Date.now(), cmd0 = st.cmds;
  const alive = () => aliveBase(true) && Date.now() - t0 < RK_MIN * 60e3 && st.cmds - cmd0 < RK_CMDS;
  let info = (await call("RankedInfo")).data;
  if (!info || !info.season || !info.enabled || info.locked) return;
  const botCharId = Number(acc.charId) || 0;
  const M = await rankedMine(botCharId);
  if (!M) return;
  await rankedDefense(call, p, acc, M, info);
  const a0 = loadAccounts(), rk = (a0[p.key] && a0[p.key].rk && a0[p.key].rk.day === vnDay()) ? a0[p.key].rk : { day: vnDay(), kcRef: 0, w: 0, l: 0 };
  const saveRk = () => { const a = loadAccounts(); a[p.key] = Object.assign(a[p.key] || {}, { rk }); saveAccounts(a); };
  const rp0 = Number(info.rp) || 0;
  let games = 0, skips = 0, lastFight = 0;
  while (alive()) {
    const ser = info.ser;
    const left = (Number(info.free) || 0) + (Number(info.paid) || 0);
    let pick = null;
    if (ser) pick = await rankedAnalyse(call, p, M, botCharId, ser.revenge ? { revenge: ser.revenge } : { fid: ser.fid, slot: ser.slot }, ser);
    else {
      const ops = await call("RankedOpponents", [0]);
      const list = [];
      for (const f of ((ops.data && ops.data.fighters) || []).slice(0, 1)) list.push({ fid: f.fighter_id, slot: f.slot });
      const h = await call("RankedHistory");
      for (const x of ((h.data && h.data.history) || []).filter((x) => x.can_revenge).slice(0, 2)) list.push({ revenge: x.id });
      for (const t of list) {
        if (!alive() || (pick && pick.p >= 0.7)) break;   // đối thủ hiện tại đã ngon ⇒ không tốn CPU phân tích phục thù
        const r = await rankedAnalyse(call, p, M, botCharId, t, null);
        if (r && (!pick || r.ev > pick.ev)) pick = r;
      }
    }
    if (!pick) { log(`${p.key} Đấu Hạng: không phân tích được đối thủ nào — dừng`); break; }
    const name = (pick.foe && pick.foe.player_name) || "?";
    if (!ser && pick.ev < 0) {   // bất lợi: đổi đối thủ (miễn phí ⇒ rồi KC) hoặc giữ lượt
      const free = Number(info.refresh_left) > 0;
      if (skips < 2 + RK_KC_REFRESH && (free || rk.kcRef < RK_KC_REFRESH)) {
        const r = await call("RankedOpponents", [1]);
        if (!r.error) { if (!free) rk.kcRef++; skips++; saveRk(); log(`${p.key} Đấu Hạng: né ${name} (p ${pick.p.toFixed(2)}, EV ${pick.ev.toFixed(1)}) ⇒ đổi đối thủ${free ? "" : " (50 KC)"}`); info = (await call("RankedInfo")).data || info; continue; }
      }
      log(`${p.key} Đấu Hạng: giữ ${left} lượt — đối thủ ${name} bất lợi (p ${pick.p.toFixed(2)}, EV ${pick.ev.toFixed(1)})`);
      break;   // giữ lượt tới phiên kế (không hẹn quay lại 10 phút: đối thủ chưa đổi)
    }
    if (!ser && left <= 0) {   // hết lượt nhưng có lợi ⇒ mua
      if (!(Number(info.buy_price) > 0) || pick.p < 0.55) break;
      const b = await call("RankedBuy");
      if (b.error) break;
      log(`${p.key} Đấu Hạng: mua lượt ${info.buy_price} KC (p ${pick.p.toFixed(2)} vs ${name})`);
      info = b.data || info;
    }
    // Nhịp NGƯỜI (prod 06/12: người thật cách 2 trận rank trung vị 32–103 s, nhanh nhất ~21 s — xem trận + Cấm–Chọn):
    // bot cách trận trước 35–110 s (tính cả thời gian phân tích) ⇒ dòng "bị đánh" bên thủ không dồn từng vài giây.
    if (lastFight) { const wait = lastFight + rnd(35e3, 110e3) - Date.now(); if (wait > 0) await sleep(wait); }
    if (!aliveBase(true)) break;
    const pl = pick.plan, tok = ser ? `${ser.id}:${Number(ser.g) + 1}` : "0";
    const fr = pick.target.revenge
      ? await call("RankedRevenge", [pick.target.revenge, 0, pl.bans.join(","), pl.picks.join(","), pl.ac, tok])
      : await call("RankedFight", [pick.target.fid, pick.target.slot, 0, pl.bans.join(","), pl.picks.join(","), pl.ac, tok]);
    if (fr.error) { log(`${p.key} Đấu Hạng: lỗi đánh ${name}: ${JSON.stringify(fr.error).slice(0, 120)}`); break; }
    games++;
    const nx = (await call("RankedInfo")).data || info;
    const won = Number(fr.data && fr.data.isWin) === 1;   // ván này (loạt: thắng/thua cả loạt ở fr.data.ser)
    if (won) rk.w++; else rk.l++;
    saveRk();
    log(`${p.key} Đấu Hạng ${pick.target.revenge ? "phục thù " : ""}${ser ? "loạt Bo" + ser.n + " ván " + (Number(ser.g) + 1) + " " : ""}vs ${name}${pick.foe.real ? "" : " (Ảnh)"}: cấm [${pl.bans}] chọn [${pl.picks}] lá ${pl.ac}, p ${pick.p.toFixed(2)} (${pick.ran} ván mô phỏng) ⇒ ${won ? "THẮNG" : "thua"} — RP ${info.rp} → ${nx.rp}, hạng ${nx.rank}`);
    info = nx;
    lastFight = Date.now();
  }
  st.ranked = games;
  if (games) log(`${p.key} Đấu Hạng phiên: ${games} ván, RP ${rp0} → ${info.rp} (hạng ${info.rank}), hôm nay ${rk.w}T–${rk.l}B, ${Math.round((Date.now() - t0) / 1000)}s`);
  if (alive() === false && ((Number(info.free) || 0) + (Number(info.paid) || 0)) > 0 && !st.rankLeft) st.rankLeft = (Number(info.free) || 0) + (Number(info.paid) || 0);
}

// J474 (người dùng 4/12: "7vs7 thắng 4 trận là được, tối ưu CPU nhất, canh đánh lúc gần tổng kết"):
//  · Giờ tổng kết (cross_arena.js MAIL_HOUR / MAIL_HOUR_7V7): 1v1 20:00, 7v7 + 3v3 22:00. Bot GIỮ CROSS_RESERVE lượt
//    tới khung [tổng kết − 16', tổng kết − 1') rồi mới đánh nốt + mua lượt ⇒ người khác không kịp đánh tụt bot trước giờ chốt.
//    planDay thêm 1 phiên canh giờ cho mỗi khung (chỉ bot cấp ≥ 70, acc.teamLv).
//  · 7v7/3v3 (đội i đấu đội thủ i, thắng ⌊n/2⌋+1 ván — cross_arena.js fight): xếp đội kiểu ĐIỀN KỴ bằng SỐ HỌC (không mô
//    phỏng): dồn ninja mạnh vào `need` đội đánh `need` vị trí thủ YẾU nhất, các vị trí còn lại mỗi đội ≥1 ninja (chấp thua).
//    Số học chỉ để LỌC (đo prod 4/12: trội 1.65× theo chỉ số mà mô phỏng thua ván đầu — kỹ năng/thức tỉnh quyết định) ⇒
//    đối thủ hạng cao nhất có trội ≥ CROSS_TRY được MÔ PHỎNG ĐÚNG `need` ván then chốt, dừng ở ván thua đầu; ≤ 2 đối thủ/trận,
//    kết quả nhớ theo ngày (st/acc) ⇒ ≤ 8 ván mô phỏng cho 1 trận thật thay vì 7 ván × nhiều cách xếp.
const CROSS_RESERVE = 2, CROSS_TRY = 0.9;
const crossSeen = new Map();   // "bot:mode:foe:day" → true thắng đủ / false (không thử lại trong ngày)
const CROSS_SETTLE = { "1v1": 20 * 60, "7v7": 22 * 60, "3v3": 22 * 60 };
const vnMinute = (t = Date.now()) => Math.floor(((t + VN) % 86400e3) / 60e3);
const inSnipeWindow = (mode, m = vnMinute()) => m >= CROSS_SETTLE[mode] - 16 && m < CROSS_SETTLE[mode] - 1;
function crossPowers(SNAP, bot, ids) {
  const secrets = (bot.misc && bot.misc.secrets) || [], out = new Map();
  for (const id of ids) { const h = bot.heroes[id]; if (!h) continue; const r = SNAP.snapshotTeam([h], secrets, bot)[0]; out.set(id, r ? SNAP.power(r) : 0); }   // CÙNG thang chỉ số với đội thủ (fight_value của bot to hơn hẳn ⇒ lệch)
  return out;
}
// → { cols: [[id..] × teams theo vị trí], minMargin, targets: [vị trí chủ lực] } | null
function crossPlan(SNAP, pw, poolIds, foe, teams, force) {
  const need = Math.floor(teams / 2) + 1;
  const dp = [];
  for (let i = 0; i < teams; i++) { let r = []; try { r = JSON.parse(foe["def_heros_" + (i + 1)] || "[]"); } catch (_) {} dp.push(SNAP.snapshotTeam(r, null).reduce((t, h) => t + SNAP.power(h), 0)); }
  const ids = poolIds.filter((id) => pw.has(id)).sort((a, b) => pw.get(b) - pw.get(a));
  if (ids.length < teams) return null;
  const order = dp.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const tg = force ? order.filter((t) => force.includes(t.i)) : order.slice(0, need);
  const T = tg.map((t) => ({ pos: t.i, foe: t.v, ids: [], pow: 0 }));
  const fodder = order.filter((t) => !tg.includes(t)).map((t) => ({ pos: t.i, ids: [] }));
  const strongN = Math.min(need * 5, ids.length - fodder.length);
  // Tham lam: ninja mạnh nhất vào đội chủ lực đang có tỉ lệ (lực mình / lực thủ) THẤP nhất ⇒ nâng đội yếu nhất trước.
  for (const id of ids.slice(0, strongN)) {
    const open = T.filter((t) => t.ids.length < 5);
    if (!open.length) break;
    open.sort((a, b) => a.pow / (a.foe || 1) - b.pow / (b.foe || 1));
    open[0].ids.push(id); open[0].pow += pw.get(id);
  }
  const rest = ids.filter((id) => !T.some((t) => t.ids.includes(id)));
  rest.forEach((id, i) => { const f = fodder.filter((x) => x.ids.length < 5); if (f.length) f[i % f.length].ids.push(id); });
  if (fodder.some((f) => !f.ids.length) || T.some((t) => !t.ids.length)) return null;
  const cols = Array.from({ length: teams }, () => []);
  for (const t of T) cols[t.pos] = t.ids;
  for (const f of fodder) cols[f.pos] = f.ids;
  const minMargin = Math.min(...T.map((t) => (t.foe ? t.pow / t.foe : 99)));
  return { cols, minMargin, targets: T.map((t) => t.pos), need, weak: order.slice(0, need + 1).map((t) => t.i) };
}
// Các cách xếp thay thế: chọn `need` vị trí chủ lực trong `need+1` vị trí thủ yếu nhất (7v7: 5 tổ hợp, 3v3: 3).
function crossAlts(SNAP, pw, poolIds, foe, teams, base) {
  const out = [base], w = base.weak;
  for (let skip = w.length - 1; skip >= 0; skip--) {
    const f = w.filter((_, i) => i !== skip);
    if (JSON.stringify(f.slice().sort()) === JSON.stringify(base.targets.slice().sort())) continue;
    const pl = crossPlan(SNAP, pw, poolIds, foe, teams, f);
    if (pl) out.push(pl);
  }
  return out;
}
async function crossVerify(SNAP, SIM, bot, plan, foe) {
  let wins = 0;
  for (const i of plan.targets) {
    let r = []; try { r = JSON.parse(foe["def_heros_" + (i + 1)] || "[]"); } catch (_) {}
    const atk = SNAP.snapshotTeam(plan.cols[i].map((id) => bot.heroes[id]), (bot.misc && bot.misc.secrets) || [], bot);
    try { const x = await SIM.simulate({ atk, def: SNAP.snapshotTeam(r, null), seed: 1 + Math.floor(Math.random() * 2147483646) }, { timeoutMs: 30e3, kind: "bot_cross_plan" }); if (x && x.result) wins++; else return wins; } catch (_) { return wins; }
  }
  return wins;
}
async function crossArena(call, p, st, heroes, alive, acc, botCharId, onlyModes) {
  const hour = new Date(Date.now() + VN).getUTCHours();
  if (hour < 8) return;
  const SNAP = require("../hero_snapshot"), C = require("../db/characters");
  let bot = null, pw = null;
  try { [bot] = await C.loadManyReadOnly([botCharId]); } catch (_) {}
  if (bot) pw = crossPowers(SNAP, bot, Object.keys(bot.heroes).map(Number));
  const powSort = (a, b) => (pw ? (pw.get(Number(b.hero_id)) || 0) - (pw.get(Number(a.hero_id)) || 0) : 0) || (b.lv || 0) - (a.lv || 0) || (b.quality || 0) - (a.quality || 0);
  const byPow = Object.values(heroes).sort(powSort);
  for (const m of CROSS_MODES) {
    if (!alive()) return;
    if (onlyModes && !onlyModes.includes(m.id)) continue;
    const win = inSnipeWindow(m.id), after = vnMinute() >= CROSS_SETTLE[m.id];
    const freeCap = win || after ? 5 : 5 - CROSS_RESERVE;   // giữ lượt cho khung canh giờ
    const pool = (m.awake ? byPow.filter((h) => Number(h.quality) >= 12) : byPow).map((h) => Number(h.hero_id));
    // Điều kiện server: mỗi đội ≥ 1 ninja (7v7: ≥ 7 ninja); 3v3 cần 15 ninja đã thức tỉnh — thiếu thì không gọi lệnh.
    if (pool.length < (m.awake ? 15 : m.teams)) continue;
    let info = (await call(m.info)).data;
    if (!info || !info.rank) continue;                   // chưa đủ điều kiện khác ⇒ bỏ chế độ này
    const teams = Number(info.team_num) || m.teams;
    if (pool.length < teams) continue;
    // J474: đội THỦ chia rắn (1→n, n→1) theo LỰC CHIẾN thật ⇒ các đội đều nhau, kẻ địch khó chọn 4 vị trí yếu để Điền Kỵ.
    const groups = Array.from({ length: teams }, () => []);
    pool.slice(0, teams * 5).forEach((id, i) => { const r = Math.floor(i / teams), c = i % teams; groups[r % 2 ? teams - 1 - c : c].push(id); });
    const cols = groups.map((g) => g.join(","));
    if (!st["xl_" + m.id]) {                             // xếp đội công + thủ một lần mỗi phiên
      await call(m.lineup, [1, ...cols]);
      await call(m.lineup, [2, ...cols]);
      st["xl_" + m.id] = 1;
    }
    let clr = 0;
    for (;;) {
      if (!alive()) break;
      // J460 (người dùng 1/12 "bot lv70 không thấy đánh vào top lsv"): 5 trận/ngày từ hạng ~1400 chỉ lên ~80–170, dải ghép
      // ở đó toàn NPC ⇒ không bao giờ gặp người thật S1/S2 (J448s không chạy). Bot mua lượt (buy) hết lượt mà chưa vào
      // top CROSS_TOP ⇒ mua goods2 (1v1 18001 / 7v7 15001, +3 lượt) như người nạp, ≤ CROSS_BUYS lần/chế độ/ngày VN.
      if ((Number(info.fightCount) || 0) >= freeCap && freeCap < 5) break;   // J474: phần còn lại để dành khung canh giờ
      if ((Number(info.fightCount) || 0) >= 5) {
        const rk = Number((info.rank || {}).rank) || 0;
        if (!(win || after)) break;                         // J474: mua lượt chỉ trong/sau khung canh giờ (đánh dồn trước giờ chốt)
        if (!(p.buy && m.goods && rk > CROSS_TOP && crossBuyLeft(p, m.id) > 0)) break;
        const b = await call("BuyGoods2", [m.goods]);
        if (b.error) { log(p.key, "Liên server " + m.id + " mua lượt lỗi:", JSON.stringify(b.error).slice(0, 100)); crossBuyUse(p, m.id, CROSS_BUYS); break; }   // hết lượt mua/thiếu VIP ⇒ thôi tới hết ngày
        crossBuyUse(p, m.id); st.crossBuy = (st.crossBuy || 0) + 1;
        info = (await call(m.info)).data || info;
        if ((Number(info.fightCount) || 0) >= 5) break;
        continue;
      }
      const myPow = Number((info.rank || {}).fight_value) || 0, myRank = Number((info.rank || {}).rank) || 0;
      let foe = null, real = false;
      if (m.teams > 1 && bot && pw) {
        // J474: Điền Kỵ — số học trước, mô phỏng chỉ khi sát nút.
        const mf = (await call(m.match)).data || {};
        const foes = Object.entries(mf).filter(([, x]) => x && Number(x.fighter_id || x.player_id))
          .map(([k, x]) => ({ ...x, rank: Number(x.rank) || Number(k), fid: Number(x.fighter_id || x.player_id) }))
          .filter((x) => !myRank || x.rank < myRank).sort((a, b) => a.rank - b.rank);
        const plans = foes.map((f) => ({ f, pl: crossPlan(SNAP, pw, pool, f, teams) })).filter((x) => x.pl);
        const ck = (x) => `${p.key}:${m.id}:${x.f.fid}:${vnDay()}`;
        if (crossSeen.size > 500) crossSeen.clear();
        let pick = null;
        for (const x of plans) { const v = crossSeen.get(ck(x)); if (v) { pick = { f: x.f, pl: v }; break; } }
        if (!pick) {
          const SIM = require("../battle/pool");
          const close = plans.filter((x) => x.pl.minMargin >= CROSS_TRY && !crossSeen.has(ck(x))).slice(0, 2);
          if (close.length) {
            simUse();
            try {
              let budget = 16;                                // trần ván mô phỏng cho MỘT trận thật
              for (const x of close) {
                let best = 0, ok = null, tried = 0;
                for (const pl of crossAlts(SNAP, pw, pool, x.f, teams, x.pl)) {
                  if (budget <= 0 || !alive()) break;
                  const w = await crossVerify(SNAP, SIM, bot, pl, x.f);
                  budget -= Math.min(pl.need, w + 1); tried++; best = Math.max(best, w);
                  if (w >= pl.need) { ok = pl; break; }
                }
                log(`${p.key} ${m.id} thử Điền Kỵ vs ${x.f.player_name || x.f.fid} (hạng ${x.f.rank}): trội ${x.pl.minMargin.toFixed(2)}× theo chỉ số, ${tried} cách xếp, tốt nhất ${ok ? x.pl.need : best}/${x.pl.need} ván then chốt`);
                crossSeen.set(ck(x), ok ? ok : false);
                if (ok) { pick = { f: x.f, pl: ok }; break; }
              }
            } finally { await simDone(SIM); }
          }
        }
        if (!pick) break;                                    // không ai hạng trên thắng chắc ⇒ giữ hạng, không phí lượt
        await call(m.lineup, [1, ...pick.pl.cols.map((c) => c.join(","))]);
        foe = pick.f; real = !require("../arena_ladder").isNpcId(pick.f.fid);
        log(`${p.key} ${m.id} Điền Kỵ vs ${foe.player_name || foe.fid} (S${foe.server_id || "?"}, hạng ${foe.rank}, mình ${myRank}): chủ lực ở vị trí ${pick.pl.targets.map((i) => i + 1)}, trội ≥ ${pick.pl.minMargin.toFixed(2)}×`);
      } else if (m.id !== "3v3") {
        const skip = st.pkSkip = st.pkSkip || new Set();   // trong phiên: người vừa mô phỏng thua ⇒ không mô phỏng lại
        const pick = await pickRealFoe(call, m, p, myRank, myPow, alive, skip);
        if (pick.foe && m.id === "1v1") {
          const best = await researchLineup(p, botCharId, pick.foe);
          if (best && best.win > 0) { await call(m.lineup, [1, best.ids.join(",")]); foe = pick.foe; real = true; }
          else { pkFoeSave(p, m.id + ":" + pick.foe.fid, false, myPow); skip.add(pick.foe.fid); }   // mô phỏng thua hết ⇒ 1 lần thua, tìm người khác
        } else if (pick.foe) { foe = pick.foe; real = true; }
        if (!foe) foe = climbPick(pick.list, myPow);
      } else {
        const mf = (await call(m.match)).data || {};
        const foes = Object.entries(mf).filter(([, x]) => x && Number(x.fighter_id || x.player_id))
          .map(([k, x]) => ({ ...x, rank: Number(x.rank) || Number(k) }));
        foe = climbPick(foes, myPow);
      }
      if (!foe) break;
      const winBefore = Number((info.rank || {}).win_count) || 0;
      await sleep(rnd(2e3, 6e3));
      const r = await call(m.fight, [Number(foe.fighter_id || foe.player_id)]);
      if (r.error || !r.data) {
        const msg = String((r.error && r.error.msg) || "");
        if (/giây|chờ/i.test(msg)) {
          if (p.buy && clr++ < 5) { const c = await call(m.clear); if (!c.error) continue; }
          st.pvpLeft = (st.pvpLeft || 0) + (5 - (Number(info.fightCount) || 0));
        }
        break;
      }
      st.cross = (st.cross || 0) + 1;
      await sleep(rnd(3e3, 8e3));
      info = (await call(m.info)).data || info;
      if (real) {
        const win = (Number((info.rank || {}).win_count) || 0) > winBefore;
        pkFoeSave(p, m.id + ":" + Number(foe.fighter_id || foe.player_id), win, myPow);
        st.crossReal = (st.crossReal || 0) + 1; if (win) st.crossWin = (st.crossWin || 0) + 1;
      }
    }
  }
}
// Hạng Đấu trường / Lôi Đài của người theo ở cuối ngày D (bản chụp dump ngày D+1; chưa có ⇒ gần nhất trước đó).
async function followWant(p, acc, day) {
  const date = await followDayDate(p, acc, day);
  if (!date) return null;
  const want = new Date(Date.parse(date) + 86400e3).toISOString().slice(0, 10);
  const first = followSnaps(p).files[0];   // J448n3: thiếu sao lưu ngày đầu (#29 tạo 12/11) ⇒ hạng theo bản chụp sớm nhất
  return first && want < first.slice(0, 10) ? first.slice(0, 10) : want;
}
async function arenaRankGoal(p, acc, day) {
  const want = await followWant(p, acc, day);
  if (!want) return 0;
  let m = {};
  try { m = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "snap", String(p.follow), "arena_rank.json"), "utf8")); } catch (_) {}
  const k = Object.keys(m).filter((d) => d <= want && Number(m[d]) > 0).sort().pop();
  return k ? Number(m[k]) : 0;
}
async function darkRankGoal(p, acc, day) {
  const want = await followWant(p, acc, day);
  if (!want) return 0;
  const { dir, files } = followSnaps(p);
  const f = files.filter((x) => x.slice(0, 10) <= want).pop();
  return f ? Number(snapMisc(dir, f).darkArena.rank) || 0 : 0;
}
// Leo hạng như người thật: đối thủ hạng CAO NHẤT (số nhỏ nhất) có lực ≤ mình ×1.1; không có ⇒ người yếu nhất.
// ---------------- J448m: BANG HỘI — người dùng 30/11 "bot có vào guild, cho thuê lính, đánh boss guild không?".
// Nguồn = người theo ngày D: <snap>/<id>/guild.json (snap_extract: gid/role/lead/hires từ server_state 'guild' của
// bản sao lưu) + misc.guild/misc.guildBoss của bản chụp. Ánh xạ: người theo là CHỦ BANG ⇒ bot lập bang (lưu
// acc.guildId); thành viên ⇒ xin vào bang của bot theo chủ bang đó (không có ⇒ bang đông nhất S3); chủ bang bot
// duyệt đơn + đặt chức vụ cho bot khác như ở S2. Mỗi ngày: phái đúng các ninja người theo đang cho thuê, lễ bái/
// quyên góp theo số lần họ làm, Boss Guild đúng số trận họ đánh (5 ninja mạnh nhất chưa đánh + thuê lính như họ).
async function followGuild(p, acc, day) {
  const want = await followWant(p, acc, day);
  if (!want) return null;
  let m = {};
  try { m = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "snap", String(p.follow), "guild.json"), "utf8")); } catch (_) {}
  const k = Object.keys(m).filter((d) => d <= want).sort().pop();
  return k ? m[k] : null;
}
async function followGuildMisc(p, acc) {
  const date = await followDayDate(p, acc), want = await followWant(p, acc);
  if (!date) return { date: null, guild: null, gb: null };
  const { dir, files } = followSnaps(p);
  const f = files.filter((x) => x.slice(0, 10) <= want).pop();
  const sm = f ? snapMisc(dir, f) : {};
  // J464: sao lưu chụp ~10:30 VN ⇒ guildBoss.day của bản `want` thường là want (sáng hôm sau), không phải `date`
  // (prod 1/12: b2/b5 "boss 0" cả ngày dù #176/#29 đánh 3 trận/ngày). Lấy bản có day === date (fights lớn nhất);
  // không có ⇒ dùng số trận của ngày kế (người theo vẫn đánh mỗi ngày).
  let gb = null, near = null;
  for (const x of files.filter((y) => y.slice(0, 10) >= date).slice(0, 3)) {
    const g = snapMisc(dir, x).guildBoss;
    if (!g || !Number(g.fights)) continue;
    if (g.day === date) { if (!gb || Number(g.fights) > Number(gb.fights)) gb = g; }
    else if (!near && g.day > date) near = g;
  }
  return { date, guild: sm.guild, gb: gb || near };
}
// J448o (người dùng 1/12: "bot đổi khung đổi avatar khác nhau"): mặc ĐÚNG avatar + khung người theo ngày D
// (attr.icon = khung*100000 + avatar, Player.js:649). Server từ chối (khung quà Top 1 BXH 9xx chỉ chủ quà, avatar
// thức tỉnh chưa đủ bậc…) ⇒ thay bằng thứ gần nhất bot TỰ có: avatar ninja mạnh nhất của mình (thức tỉnh nếu được),
// khung VIP cao cấp 20 / VIP 10 (mở theo VIP 0). Chỉ gửi khi khác hiện tại.
async function dressUp(call, p, acc, heroes) {
  const want = await followWant(p, acc);
  if (!want) return;
  const { dir, files } = followSnaps(p);
  const f = files.filter((x) => x.slice(0, 10) <= want).pop() || files[0];
  if (!f) return;
  let icon = 0;
  try { const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); let data = d.row && d.row.data; if (typeof data === "string") data = JSON.parse(data); icon = Number(data && data.attr && data.attr.icon) || 0; } catch (_) { return; }
  if (!icon) return;
  const pi = (await call("GetPlayerInfo")).data || {};
  const cur = Number((pi.player || pi.player_attr || {}).icon) || 0;
  const head = icon % 100000;
  // J448o2 (người dùng 1/12, ảnh b5): khung QUÀ XẾP HẠNG (808 = Top 1 Đấu Trường Giới Hạn limited_arena.js:757, 30/40 Quán
  // quân Đấu Trường/Lôi Đài, 901–999 Top 1 BXH lb_ids.js) chỉ người đạt hạng mới có — bot có trong túi chỉ vì BotGrow chép
  // vật phẩm ⇒ KHÔNG BAO GIỜ đeo (người chơi thấy sẽ nghi). Thay bằng khung SVIP theo VIP của chính bot, rồi VIP 20/10.
  const isRankFrame = (x) => x === 30 || x === 40 || x === 808 || (x >= 901 && x <= 999);
  const vip = Number((pi.player || pi.player_attr || {}).vip_lv) || 0;
  const svip = [25, 24, 23, 22, 21].filter((x) => vip >= x - 5);
  const wantFrame = Math.floor(icon / 100000);
  const frame = p.plainFrame && isRankFrame(wantFrame) ? (svip[0] || 20) : wantFrame;   // chỉ bot có cờ plainFrame (người dùng: "mỗi tũn béo thôi")
  let gotHead = cur % 100000, gotFrame = Math.floor(cur / 100000);
  if (gotHead !== head) {
    const mine = Object.values(heroes).sort((a, b) => (b.quality || 0) - (a.quality || 0) || (b.lv || 0) - (a.lv || 0)).slice(0, 3)
      .flatMap((h) => (Number(h.quality) >= 12 ? [Number(h.hero_id) + 1, Number(h.hero_id)] : [Number(h.hero_id)]));
    for (const h of [head, ...mine]) { if (h === gotHead) break; const r = await call("ChangeIcon", [h, 1]); if (!r.error) { gotHead = h; break; } }
  }
  if (gotFrame !== frame) {
    for (const fr of [frame, ...svip, 20, 10]) { if (fr === gotFrame) break; const r = await call("ChangeFrame", [fr]); if (!r.error) { gotFrame = fr; break; } }
  }
  if (gotFrame * 100000 + gotHead !== cur) log(`${p.key} avatar ${gotHead} khung ${gotFrame} (người theo #${p.follow}: ${head} / ${frame})`);
}
// Mục misc của người theo trong BẢN CHỤP ĐANG CHÉP (cùng bản templateFor chọn — kể cả bản sớm nhất khi thiếu ngày đầu).
// Bản chụp = sao lưu ~10:30 sáng ngày dump ⇒ hoạt động "trong ngày" của họ ghi day = ngày dump hoặc ngày trước đó.
async function followMisc(p, acc, key) {
  const tpl = await templateFor(p, acc);
  if (!tpl) return null;
  let d;
  try { d = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "snap", String(p.follow), tpl.snap + ".json"), "utf8")); } catch (_) { return null; }
  let data = d.row && d.row.data; if (typeof data === "string") data = JSON.parse(data);
  const v = data && data.misc && data.misc[key];
  if (!v) return null;
  const prev = new Date(Date.parse(tpl.snap) - 86400e3).toISOString().slice(0, 10);
  return !v.day || v.day >= prev ? v : null;
}
// J448r (người dùng 1/12: "đánh boss lsv … cái nào có BXH thì làm mỗi ngày như user"): Boss liên server — BXH sát thương
// trong ngày (CrossBossRank). Đánh ĐÚNG số trận người theo đánh (misc.csBoss.fights), 5 ninja mạnh nhất chưa đánh hôm nay.
// Mở 08:00–21:30 VN (cs_boss.startFight); ngoài giờ ⇒ phiên sau.
async function crossBossDay(call, p, acc, st, heroes, alive) {
  if (!p.follow) return;
  const cb = await followMisc(p, acc, "csBoss");
  const want = Number(cb && cb.fights) || 0;
  if (!want) return;
  const vnMin = Math.floor(((Date.now() + VN) % 86400e3) / 60e3);
  if (vnMin < 8 * 60 || vnMin >= 21 * 60 + 30) return;   // planDay luôn có ≥1 phiên 08:00–21:30
  const info = (await call("CrossBossInfo")).data || {};
  let done = Number(info.fightCount) || 0;
  const used = new Set(String(info.join_hero_ids || "").split(",").map(Number).filter((x) => x > 0));
  while (alive() && done < want) {
    const team = Object.values(heroes).filter((h) => !used.has(Number(h.hero_id))).sort((a, b) => powOf(b) - powOf(a)).slice(0, 5).map((h) => Number(h.hero_id));
    if (!team.length) break;
    await sleep(rnd(3e3, 8e3));
    const r = await call("CrossBossFight", [team.join(","), 0]);
    if (r.error) { log(p.key, "Boss liên server:", JSON.stringify(r.error).slice(0, 100)); break; }
    team.forEach((id) => used.add(id)); done++; st.csboss = (st.csboss || 0) + 1;
  }
}
const powOf = (h) => Number(h.fight_value || h.power) || ((Number(h.lv) || 0) * 1000 + (Number(h.quality) || 0) * 100 + (Number(h.star) || 0));
async function guildDay(call, p, acc, st, heroes, alive, myId) {
  if (!p.follow) return;
  const fg = p.guildTo ? { lead: 0, role: 0 } : await followGuild(p, acc);
  if (!fg) return;                                   // người theo ngày D chưa vào bang ⇒ bot cũng chưa
  const accs = loadAccounts();
  if (Number(acc.charId) !== Number(myId)) { acc.charId = Number(myId); accs[p.key] = Object.assign(accs[p.key] || {}, { charId: acc.charId }); saveAccounts(accs); }
  let info = await call("PlayerGroupInfo");
  let pg = info.data && info.data.playerGroup;
  // J448o (người dùng 1/12): p.guildTo = bang chủ server chỉ định ⇒ rời bang hiện tại (không phải chủ bang — chủ rời = giải tán)
  // rồi xin vào. Các bot KHÔNG chuyển cùng lúc: cách bot chuyển trước ≥ 2–5 giờ (người thật bỏ bang lẻ tẻ).
  if (p.guildTo && pg && Number(pg.group_id) !== Number(p.guildTo)) {
    const others = Object.entries(loadAccounts()).filter(([k]) => k !== p.key).map(([, x]) => Number(x.guildMovedAt) || 0);
    const gap = (acc.guildGapH || (acc.guildGapH = Math.round(rnd(2, 5) * 10) / 10)) * 3600e3;
    // J467: guildNow (người dùng ra lệnh chuyển ngay) ⇒ không giãn giờ; chủ bang chỉ rời (= giải tán) khi bang chỉ còn mình
    // hoặc các bot khác đã chuyển xong, để bot thành viên tự rời trước (giữ nhật ký bang tự nhiên).
    if (Number(pg.role) === 1 && !p.guildNow) return;
    if (Number(pg.role) === 1 && Number(pg.group_id) && Object.entries(loadAccounts()).some(([k, x]) => k !== p.key && Number(x.guildId) === Number(pg.group_id) && !Number(x.guildMovedAt))) return;
    if (!p.guildNow && others.some((t) => Date.now() - t < gap)) return;   // chưa tới lượt ⇒ phiên sau
    const r = await call("ExitGroup", []);
    if (r.error) { log(p.key, "rời bang lỗi:", JSON.stringify(r.error).slice(0, 100)); return; }
    const a = loadAccounts(); a[p.key] = Object.assign(a[p.key] || {}, { guildMovedAt: Date.now(), guildId: 0, guildApplied: 0, roleSet: 0 }); saveAccounts(a);
    Object.assign(acc, { guildMovedAt: Date.now(), guildId: 0, guildApplied: 0, roleSet: 0 });
    log(`${p.key} rời bang #${pg.group_id} ⇒ xin vào bang #${p.guildTo}`);
    pg = null;
    await sleep(rnd(20e3, 90e3));                    // người thật: rời xong lướt danh sách rồi mới xin
  }
  const lead = !p.guildTo && Number(fg.lead) === Number(p.follow);
  if (!pg) {
    if (lead) {
      for (let i = 0; i < 3 && !pg; i++) {
        const r = await call("CreateGroup", [(p.guildName || p.name) + (i ? Math.floor(rnd(1, 99)) : ""), 1]);
        if (r.error) { if (!/trùng|tồn tại|taken/i.test(JSON.stringify(r.error))) { log(p.key, "lập bang lỗi:", JSON.stringify(r.error).slice(0, 100)); return; } continue; }
        info = await call("PlayerGroupInfo"); pg = info.data && info.data.playerGroup;
      }
      if (pg) log(p.key, "lập bang #" + pg.group_id + " (người theo là chủ bang)");
    } else {
      const lp = p.guildTo ? null : Object.values(PROFILES).find((q) => Number(q.follow) === Number(fg.lead));
      let gid = p.guildTo ? Number(p.guildTo) : lp && accs[lp.key] && Number(accs[lp.key].guildId);
      if (!gid && !lp) {
        const list = await call("BestMatchGroups");
        const gs = ((list.data && list.data.groups) || []).filter((g) => (g.size || 0) < (g.capacity || 30)).sort((a, b) => (b.size || 0) - (a.size || 0));
        gid = gs[0] && Number(gs[0].id);
      }
      if (!gid) return;                              // chủ bang (bot) chưa lập ⇒ phiên sau
      if (acc.guildApplied !== gid) {
        const r = await call("ApplyGroup", [gid]);
        if (!r.error) { acc.guildApplied = gid; const a = loadAccounts(); a[p.key] = Object.assign(a[p.key] || {}, { guildApplied: gid }); saveAccounts(a); log(p.key, "xin vào bang #" + gid); }
      }
      info = await call("PlayerGroupInfo"); pg = info.data && info.data.playerGroup;
      if (!pg) return;
    }
  }
  if (!pg) return;
  if (Number(acc.guildId) !== Number(pg.group_id)) { acc.guildId = Number(pg.group_id); const a = loadAccounts(); a[p.key] = Object.assign(a[p.key] || {}, { guildId: acc.guildId }); saveAccounts(a); }
  st.guild = "bang #" + pg.group_id;
  // chủ bang: duyệt mọi đơn (người thật ở S2 cũng nhận cả acc chủ), đặt chức cho bot theo đúng chức người theo
  if (Number(pg.role) === 1) {
    const logs = await call("GroupApplyLogList", [pg.group_id]);
    for (const a of (logs.data && logs.data.logs) || []) { if (!alive()) break; await call("AduitGroupApplyLog", [Number(a.player_id), 1]); await sleep(rnd(800, 2000)); }
    for (const q of Object.values(PROFILES)) {
      const qa = accs[q.key], qg = q.follow && q !== p ? await followGuild(q, qa || {}) : null;
      if (!qa || !qa.charId || !qg || !(qg.role >= 2 && qg.role <= 4) || Number(qa.guildId) !== Number(pg.group_id) || qa.roleSet === qg.role) continue;
      const r = await call("SetGroupRole", [Number(qa.charId), Number(qg.role)]);
      if (!r.error) { const a = loadAccounts(); a[q.key] = Object.assign(a[q.key] || {}, { roleSet: qg.role }); saveAccounts(a); }
    }
  }
  const { date, guild: mg, gb } = await followGuildMisc(p, acc);
  const dk = date || "";
  const gs = acc.guildDay === dk ? (acc.guildSt || {}) : {};
  const keep = () => { const a = loadAccounts(); a[p.key] = Object.assign(a[p.key] || {}, { guildDay: dk, guildSt: gs }); saveAccounts(a); acc.guildDay = dk; acc.guildSt = gs; };
  // cho thuê lính: đúng các ninja người theo đang phái (bot có cùng ninja do BotGrow chép)
  if (!gs.hire && (fg.hires || []).length) {
    const mine = await call("GetPlayerHires");
    const have = new Set(((mine.data && mine.data.hires) || []).map((h) => Number(h.hero_id)));
    for (const hid of fg.hires) { if (alive() && !have.has(Number(hid)) && Object.values(heroes).some((h) => Number(h.hero_id) === Number(hid))) { const r = await call("SetHire", [Number(hid)]); if (!r.error) st.hires = (st.hires || 0) + 1; await sleep(rnd(800, 2000)); } }
    gs.hire = 1; keep();
  }
  // lễ bái (miễn phí) + quyên góp vàng theo số lần người theo làm ngày D
  const wantWorship = Number(mg && mg.worship) || 0;
  if ((gs.worship || 0) < wantWorship) {
    const mem = await call("GroupMembers", [pg.group_id]);
    const myLv = st.teamLv || 1;
    const t = ((mem.data && (mem.data.members || mem.data.list)) || []).filter((m) => Number(m.player_id) !== Number(myId) && (Number(m.team_lv) || 0) >= myLv + 3).sort((a, b) => (b.team_lv || 0) - (a.team_lv || 0))[0];
    if (t) { const r = await call("Worship", [Number(t.player_id), 1]); if (!r.error) gs.worship = (gs.worship || 0) + 1; }
    gs.worship = Math.max(gs.worship || 0, wantWorship); keep();
  }
  const usedGold = Number(mg && mg.used && mg.used.gold) || 0, usedKC = Number(mg && mg.used && mg.used.diamond) || 0;
  for (const [kind, n] of [["gold", usedGold], ["diamond", usedKC]]) {
    while (alive() && (gs["d_" + kind] || 0) < n) { const r = await call("GuildDonate", [kind]); gs["d_" + kind] = (gs["d_" + kind] || 0) + 1; if (r.error) { gs["d_" + kind] = n; break; } await sleep(rnd(600, 1500)); }
  }
  // bang bot mới lập ở cấp 1 (bang người theo đã lên cấp mở Boss Guild) ⇒ chủ bang góp KC tới hết lượt ngày cho bang lên cấp
  const gv = info.data && info.data.group;
  if (lead && gv && Number(gv.level) < 2 && !gs.lvUp) {
    for (let i = 0; i < 5 && alive(); i++) {
      const r = await call("GuildDonate", ["diamond"]);
      if (r.error) { if (/lượt|hết/i.test(JSON.stringify(r.error))) gs.lvUp = 1; break; }   // thiếu KC ⇒ thử lại phiên sau
      if (r.data && Number(r.data.level) >= 2) { gs.lvUp = 1; break; }
    }
  }
  keep();
  // Boss Guild: đúng số trận người theo đánh ngày D; 5 ninja mạnh nhất chưa đánh hôm nay; thuê lính nếu họ thuê
  const wantFights = Number(gb && gb.fights) || 0, wantHires = (gb && gb.usedHires || []).length;
  if (!wantFights) return;
  const bi = await call("GuildBossInfo");
  if (bi.error || !bi.data) { log(p.key, "Boss Guild chưa mở:", JSON.stringify(bi.error || "").slice(0, 80)); return; }
  const d = bi.data;                                 // guild_boss.info(): fights_left, join_hero_ids "a,b", used_hires []
  let fights = Math.max(0, (Number(d.rules && d.rules.daily_fights) || 3) - (Number(d.fights_left) || 0));
  const used = new Set(String(d.join_hero_ids || "").split(",").map(Number).filter((x) => x > 0));
  const usedH = new Set((d.used_hires || []).map(String));
  let hireRows = null;
  while (alive() && fights < wantFights) {
    const free = Object.values(heroes).filter((h) => !used.has(Number(h.hero_id))).sort((a, b) => powOf(b) - powOf(a));
    if (!free.length) break;
    let hk = "";
    if (usedH.size < wantHires) {
      if (!hireRows) { const hr = await call("GetGroupHires"); hireRows = (hr.data && hr.data.hires) || []; }
      const h = hireRows.find((x) => !usedH.has(x.player_id + "_" + x.hero_id));
      if (h) hk = h.player_id + "_" + h.hero_id;
    }
    const team = free.slice(0, hk ? 4 : 5).map((h) => Number(h.hero_id));
    const r = await call("GuildBossFight", [team.join(","), hk]);
    if (r.error) { log(p.key, "Boss Guild lỗi:", JSON.stringify(r.error).slice(0, 100)); break; }
    team.forEach((id) => used.add(id)); if (hk) usedH.add(hk);
    fights++; st.gboss = (st.gboss || 0) + 1;
    await sleep(rnd(3000, 8000));
  }
}
function climbPick(foes, myPow) {
  const list = (foes || []).map((f) => ({ ...f, rank: Number(f.rank) || 1e9 })).sort((a, b) => a.rank - b.rank);
  if (!list.length) return null;
  const ok = list.filter((f) => !myPow || (Number(f.fight_value) || 0) <= myPow * 1.1);
  return ok[0] || list.slice().sort((a, b) => (Number(a.fight_value) || 0) - (Number(b.fight_value) || 0))[0];
}
// 5 tướng mạnh nhất trong danh sách được phép của kỳ (heroIds) mà bot sở hữu.
function topAllowed(heroes, allowedIds) {
  const ok = new Set((allowedIds || []).map(Number));
  return Object.values(heroes).filter((h) => ok.has(Number(h.hero_id)))
    .sort((a, b) => (b.lv || 0) - (a.lv || 0) || (b.quality || 0) - (a.quality || 0) || (b.star || 0) - (a.star || 0))
    .slice(0, 5).map((h) => Number(h.hero_id));
}
async function limitedArena(call, p, acc, st, heroes, alive, owners = new Set()) {
  const target = await limitedTarget(p, acc);
  const goal0 = p.climb ? await limitedRankGoal(p, acc) : 0;   // người theo CÓ hạng ở ngày D ⇒ bot cũng phải vào bảng
  if (!target && !goal0) return;
  let info = (await call("LimitedArenaInfo")).data;
  if (!info) return;
  if (!(info.attack || []).length || !(info.defense || []).length) {
    const team = topAllowed(heroes, info.heroIds);
    if (!team.length) return;
    await call("LimitedArenaLineup", ["defense", team.join(","), info.day, info.revision]);
    const r = await call("LimitedArenaLineup", ["attack", team.join(","), info.day, info.revision]);
    if (r.data) info = r.data;
  }
  const myRank = () => Number(((info.rank && typeof info.rank === "object") ? info.rank.rank : info.rank)) || 1e9;
  const goal = p.climb ? await top5Goal("limited", myRank(), goal0) : goal0;   // người theo ngày D; trên chủ server ⇒ top 5
  let buys = 0, stuck = false;   // stuck: hết người hạng cao hơn đánh được / mua lỗi ⇒ đứng hạng này, KHÔNG hẹn quay lại
  while (alive() && (Number(info.fightCount) < target || (goal && myRank() > goal && (p.buy || Number(info.fightCount) < Number(info.freeFights)) && buys <= 10))) {
    const used = Number(info.fightCount) || 0;
    if (used >= Number(info.dailyFights)) {             // hết lượt ⇒ mua như người thật (nếu được)
      // chỉ bot theo người NẠP mới mua lượt; hết lượt mà không mua được ⇒ đứng (J464: prod 1/12 b2/b4 quay lại mỗi 10' cả ngày, 0 trận)
      if (!info.buyAvailable || !p.buy) { stuck = true; break; }
      if (++buys > 10) break;                             // trần 10 lần mua/ngày
      const b = await call("LimitedArenaBuyFights", [info.day, info.revision]);
      if (b.error || !b.data) { stuck = true; break; }
      info = b.data;
      continue;
    }
    const cdLeft = used < Number(info.freeFights) && Number(info.lastFightTime) ? Number(info.cooldown) - (Math.floor(Date.now() / 1000) - Number(info.lastFightTime)) : 0;
    if (cdLeft > 0) break;                              // đang hồi ⇒ phiên sau
    const foes = ((await call("LimitedArenaOpponents")).data || {}).fighters || [];
    const myPow = Number(((info.rank && typeof info.rank === "object") ? info.rank : info).fight_value) || st.myPow || 0;
    let foe = climbPick(foes.filter((f) => f && Number(f.fighter_id || f.player_id)), myPow);
    // J448v: chủ server (DimSum) có trong danh sách và đứng TRÊN bot ⇒ đấm 2–3 trận/ngày bằng đội nghiên cứu engine vs
    // đúng đội thủ Giới Hạn của chủ (chỉ ninja được phép kỳ này); thua ⇒ đổi sang đội kế tiếp.
    const own = foes.find((f) => f && owners.has(Number(f.fighter_id || f.player_id)) && Number(f.rank) < myRank());
    let ownTeam = null;
    if (own && p.climb && st.charId && ownerLeft(p, "lim") > 0) {
      const oid = Number(own.fighter_id || own.player_id);
      const list = await researchTeams(p, st.charId, await ownerDef("lim", oid), info.heroIds, "lim");
      ownTeam = list.length ? nextTeam(p, "lim", list) : null;
      if (ownTeam) {
        const lr = await call("LimitedArenaLineup", ["attack", ownTeam.ids.join(","), info.day, info.revision]);
        if (lr.data) info = lr.data;
        foe = own;
      }
    }
    // J448n: hết người đánh được, hoặc lượt (mua/vượt mục tiêu) mà đối thủ không cao hạng hơn ⇒ đứng (như Lôi Đài).
    if (!foe || (Number(info.fightCount) >= target && goal && Number(foe.rank) >= myRank())) { stuck = true; break; }
    await sleep(rnd(2e3, 6e3));
    const r = await call("LimitedArenaFight", [Number(foe.fighter_id || foe.player_id), info.day, info.revision]);
    if (r.error || !r.data) break;           // gói lỗi vẫn có data ⇒ phải xét error trước
    if (ownTeam && foe === own) {
      const win = Number(r.data.isWin) === 1;
      ownerHit(p, "lim"); teamUsed(p, "lim", win);
      log(`${p.key} Giới Hạn đánh chủ server ${own.player_name || own.name || ""}: ${win ? "THẮNG" : "thua"} [${ownTeam.ids}]`);
    }
    st.la = (st.la || 0) + 1;
    await sleep(rnd(3e3, 8e3));
    info = (await call("LimitedArenaInfo")).data || info;
  }
  const canMore = p.buy || Number(info.fightCount) < Number(info.freeFights);
  const left = stuck ? 0 : Math.max(target - (Number(info.fightCount) || 0), goal && myRank() > goal && canMore && buys <= 10 ? 1 : 0);
  if (left > 0) st.pvpLeft = (st.pvpLeft || 0) + left;
}
// J448u (người dùng 1/12: "các bot đấm DimSum ở Lôi Đài, sao để nằm top 1"): chủ server có trong danh sách ghép ⇒ MÔ PHỎNG
// engine thật 3 ván với ĐÚNG đội thủ 3 đội của chủ (server_state dark_arena.cards[id].def_recs3) — thử ≤ 12 cách xếp 15
// ninja mạnh nhất (hoán vị nhóm mạnh/vừa/yếu: chịu thua 1 ván để thắng 2 ván kia + xáo), chọn cách thắng nhiều ván nhất.
// ≥ 2/3 ván ⇒ đặt đội công và đánh. Thua thật 3 lần ⇒ nghỉ tới khi lực chiến ×1.1 (pkFoes "dark:<id>").
async function researchDark(p, botCharId, ownerId) {
  const SNAP = require("../hero_snapshot"), SIM = require("../battle/pool"), C = require("../db/characters");
  const t0 = Date.now();
  const ck = teamCache.get(`${p.key}:dark:${vnDay()}`);
  if (ck && ck.length) return ck;
  simUse();
  try {
    const r = await pool.query("SELECT data->'cards'->$2->'def_recs3' AS d FROM server_state WHERE server_id = $1 AND name = 'dark_arena'", [SERVER_ID, String(ownerId)]);
    const raw = r.rows[0] && r.rows[0].d;
    if (!Array.isArray(raw) || raw.length < 3) return null;
    const def = raw.map((t) => SNAP.snapshotTeam(t || [], null));
    const [bot] = await C.loadManyReadOnly([botCharId]);
    if (!bot) return null;
    const top = Object.values(bot.heroes).sort((a, b) => SNAP.heroPower(b, bot) - SNAP.heroPower(a, bot)).slice(0, 15).map((h) => Number(h.hero_id));
    if (top.length < 15) return null;
    const G = [top.slice(0, 5), top.slice(5, 10), top.slice(10, 15)];
    const cands = new Map();
    for (const o of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) { const c = o.map((i) => G[i]); cands.set(JSON.stringify(c), c); }
    for (let i = 0; cands.size < 12 && i < 200; i++) {
      const sh = top.slice().sort(() => Math.random() - 0.5); const c = [sh.slice(0, 5), sh.slice(5, 10), sh.slice(10, 15)];
      cands.set(JSON.stringify(c), c);
    }
    const all = [];
    for (const teams of cands.values()) {
      if (Date.now() - t0 > 120e3 || stopping) break;
      let wins = 0;
      for (let k = 0; k < 3; k++) {
        const atk = SNAP.snapshotTeam(teams[k].map((id) => bot.heroes[id]), bot.misc.secrets || [], bot);
        try { const x = await SIM.simulate({ atk, def: def[k], seed: 1 + Math.floor(Math.random() * 2147483646) }, { timeoutMs: 30e3, kind: "bot_dark_research" }); if (x && x.result) wins++; } catch (_) {}
      }
      all.push({ teams, wins });
      if (wins === 3) break;
    }
    all.sort((a, b) => b.wins - a.wins);
    if (all.length) log(`${p.key} Lôi Đài nghiên cứu đội vs chủ server #${ownerId}: ${all.length} cách xếp, tốt nhất thắng ${all[0].wins}/3 ván (${Math.round((Date.now() - t0) / 1000)} s)`);
    teamCache.set(`${p.key}:dark:${vnDay()}`, all);
    return all;
  } catch (e) { log(p.key, "Lôi Đài nghiên cứu lỗi:", e.message); return null; }
  finally { await simDone(SIM); }
}
async function darkArena(call, p, acc, st, heroes, owners, alive) {
  if (!(await darkOn(p, acc))) return;
  const owned = Object.values(heroes);
  if (owned.length < 15) return;
  let info = (await call("DarkArenaInfo")).data;
  if (!info || !info.rank) return;
  const daily = 5;   // tunable dark_arena.daily_fights (mặc định 5); server vẫn tự chặn khi hết lượt
  if (!info.rank.atk_heros_1 || !String(info.rank.atk_heros_1).length || info.rank.atk_heros_1 === "[]") {
    const top = owned.sort((a, b) => (b.lv || 0) - (a.lv || 0) || (b.quality || 0) - (a.quality || 0)).slice(0, 15).map((h) => Number(h.hero_id));
    const cols = [top.slice(0, 5).join(","), top.slice(5, 10).join(","), top.slice(10, 15).join(",")];
    await call("SetDarkArenaLineup", [2, ...cols]);
    await call("SetDarkArenaLineup", [1, ...cols]);
  }
  let dGoal = p.climb ? await darkRankGoal(p, acc) : 0;
  if (p.climb) dGoal = await top5Goal("dark", Number((info.rank || {}).rank) || 0, dGoal);   // trên chủ server ⇒ top 5
  const dRank = () => Number((info.rank || {}).rank) || 1e9;
  let dBuys = 0;
  for (;;) {
    // Hết lượt mà chưa tới hạng Lôi Đài người theo ⇒ mua lượt (goods2 12001: +3 lượt, 100 KC, cần VIP; ≤5 lần/ngày).
    if (dGoal && dRank() <= dGoal) break;               // tới đúng hạng Lôi Đài người theo ⇒ dừng
    if ((Number(info.fightCount) || 0) >= daily && dGoal && dRank() > dGoal && p.buy && dBuys < 5 && alive()) {
      dBuys++;
      const b = await call("BuyGoods2", [12001]);
      if (b.error) break;
      info = (await call("DarkArenaInfo")).data || info;
      continue;
    }
    if (!(alive() && (Number(info.fightCount) || 0) < daily)) break;
    const mf = (await call("MatcDarkhFighters")).data || {};
    const foes = Object.values(mf).filter((x) => x && Number(x.player_id || x.fighter_id));
    if (!foes.length) break;
    let foe = null, vsOwner = false;
    const myDPow = Number((info.rank || {}).fight_value) || 0;
    const own = foes.find((x) => owners && owners.has(Number(x.player_id || x.fighter_id)));
    // J448v (người dùng 1/12): chủ đứng trên ⇒ đấm 2–3 trận/ngày dù mô phỏng chưa chắc thắng; mỗi trận thua đổi sang cách
    // xếp kế tiếp (danh sách nghiên cứu xếp theo số ván thắng); sang ngày mới thử lại từ đầu.
    let darkTeam = null;
    if (own && !st.darkOwnerNo && ownerLeft(p, "dark") > 0 && (!own.rank || Number(own.rank) < dRank())) {
      const oid = Number(own.player_id || own.fighter_id);
      const list = await researchDark(p, Number(acc.charId) || 0, oid);
      darkTeam = list && list.length ? nextTeam(p, "dark", list) : null;
      if (darkTeam) {
        await call("SetDarkArenaLineup", [1, ...darkTeam.teams.map((t) => t.join(","))]);
        foe = own; vsOwner = true;
      } else st.darkOwnerNo = 1;
    }
    if (!foe) foe = climbPick(foes, myDPow || st.myPow * 3 || 0);
    if (dBuys && !vsOwner && (!foe || Number(foe.rank) >= dRank())) break;   // lượt mua chỉ để leo; hết người cao hơn đánh được ⇒ đứng
    await sleep(rnd(3e3, 8e3));
    const r = await call("DarkArenaFight", [Number(foe.player_id || foe.fighter_id)]);
    if (r.error || !r.data) {
      const msg = String((r.error && (r.error.msg || r.error.message)) || "");
      if (p.climb && /giây|hồi|chờ|CD/i.test(msg) && !(st.darkClr = (st.darkClr || 0) + 1, st.darkClr > 5)) {
        const cl = await call("ClearDarkArenaFightCD");             // bot leo top trả KC xoá chờ như người nạp
        if (!cl.error) { info = (await call("DarkArenaInfo")).data || info; continue; }
      }
      if (/giây|hồi|chờ|CD/i.test(msg)) st.pvpLeft = (st.pvpLeft || 0) + (daily - (Number(info.fightCount) || 0));
      break;                                            // 0h–8h đóng / thiếu cấp / hết lượt / đang hồi
    }
    st.dark = (st.dark || 0) + 1;
    if (vsOwner) {
      const before = dRank();
      const i2 = (await call("DarkArenaInfo")).data;
      const win = i2 && i2.rank && Number(i2.rank.rank) < before;
      ownerHit(p, "dark"); teamUsed(p, "dark", !!win);
      log(`${p.key} Lôi Đài đánh chủ server ${foe.player_name || ""}: ${win ? "THẮNG" : "thua"} (hạng ${before} → ${i2 && i2.rank ? i2.rank.rank : "?"}, mô phỏng ${darkTeam ? darkTeam.wins : "?"}/3)`);
    }
    await sleep(rnd(3e3, 8e3));
    info = (await call("DarkArenaInfo")).data || info;
  }
}

// THEO MỘT NGƯỜI THẬT (người dùng 30/11: "bot ngày 2 phải giống đúng người nó học theo ở ngày 2 của họ").
// Mỗi bot theo CỐ ĐỊNH một nhân vật bắt đầu mới ở S2 (S2 mở 22–25/11 — giống S3 bây giờ), p.follow ở profiles.js.
// · Đội hình: bot ngày D (lịch VN) chép BẢN CHỤP ngày D của người đó (<STATE_DIR>/snap/<id>/<ngày dump>.json do
//   snap_extract.py trích từ sao lưu DB hằng ngày; dump ~10:30 VN = cuối ngày hôm trước ⇒ N = ngày dump − ngày tạo).
//   Chưa có ngày D ⇒ bản gần nhất trước đó. BotGrow CHỈ TĂNG.
// · Nạp: lượt nạp của ngày D mua ĐÚNG các gói tài khoản đó đã mua trong NGÀY SERVER thứ D của họ (reset_hour).
// Chỉ SELECT DB.
const vnDate = (ts) => new Date(Date.parse(ts) + VN).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400e3);
const followCache = new Map();   // char id → {account_id, created}
async function followInfo(id) {
  if (followCache.has(id)) return followCache.get(id);
  const { rows } = await pool.query("SELECT account_id, created_at FROM characters WHERE id = $1", [id]);
  if (!rows.length) return null;
  const info = { account_id: Number(rows[0].account_id), created: new Date(rows[0].created_at).toISOString() };
  followCache.set(id, info);
  return info;
}
const botDay = (acc) => vnDay() - vnDay(Number(acc.created) || Date.now()) + 1;

async function templateFor(p, acc) {
  if (!p.follow) return null;
  const info = await followInfo(p.follow);
  if (!info) return null;
  const day = botDay(acc), born = vnDate(info.created);
  let files = [];
  try { files = fs.readdirSync(path.join(STATE_DIR, "snap", String(p.follow))).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)); } catch (_) {}
  const snaps = files.map((f) => ({ date: f.slice(0, 10), n: dayDiff(f.slice(0, 10), born) })).filter((s) => s.n >= 1 && s.n <= day)
    .sort((a, b) => b.n - a.n);
  if (!snaps.length) {
    // J448n3: người theo tạo trước khi có sao lưu (giữ 14 ngày) ⇒ thiếu ngày đầu ⇒ lấy bản chụp SỚM NHẤT có (không để bot đứng im).
    const all = files.map((f) => ({ date: f.slice(0, 10), n: dayDiff(f.slice(0, 10), born) })).filter((s) => s.n >= 1).sort((a, b) => a.n - b.n);
    if (!all.length) return null;
    return { id: p.follow, snap: all[0].date, n: all[0].n, day };
  }
  return { id: p.follow, snap: snaps[0].date, n: snaps[0].n, day };
}

// Gói người theo đã mua tới hết ngày server upTo của họ, trừ gói bot đã mua (đếm theo từng gói) ⇒ danh sách còn thiếu.
async function missingOrders(p, acc, tplN) {
  if (!p.follow || !acc.username) return [];
  const info = await followInfo(p.follow);
  if (!info) return [];
  const upTo = Math.max(botDay(acc), Number(tplN) || 0), RH = resetHour();
  const { rows: want } = await pool.query(`SELECT COALESCE((o.raw->>'goods_id')::int, o.package_id) AS g FROM recharge_orders o
     WHERE o.account_id = $1 AND o.status = 'paid' AND COALESCE(o.raw->>'source', '') <> 'bot_wallet'
       AND ((o.paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh') - $2 * interval '1 hour')::date
         - (($3::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh') - $2 * interval '1 hour')::date + 1 <= $4
     ORDER BY o.paid_at`, [info.account_id, RH, info.created, upTo]);
  const { rows: have } = await pool.query(`SELECT COALESCE((o.raw->>'goods_id')::int, o.package_id) AS g FROM recharge_orders o
     JOIN accounts a ON a.id = o.account_id WHERE a.username = $1 AND o.status = 'paid'`, [acc.username]);
  const left = {};
  for (const r of have) left[Number(r.g)] = (left[Number(r.g)] || 0) + 1;
  const out = [];
  for (const r of want) { const g = Number(r.g); if (!g) continue; if (left[g] > 0) left[g]--; else out.push(g); }
  return out;
}

async function followOrders(p, acc, day = botDay(acc)) {
  if (!p.follow) return [];
  const info = await followInfo(p.follow);
  if (!info) return [];
  const RH = resetHour();
  const { rows } = await pool.query(`SELECT COALESCE((o.raw->>'goods_id')::int, o.package_id) AS g FROM recharge_orders o
     WHERE o.account_id = $1 AND o.status = 'paid' AND COALESCE(o.raw->>'source', '') <> 'bot_wallet'
       AND ((o.paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh') - $2 * interval '1 hour')::date
         - (($3::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh') - $2 * interval '1 hour')::date + 1 = $4
     ORDER BY o.paid_at`, [info.account_id, RH, info.created, day]);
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
  simUse();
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
  finally { await simDone(SIM); }
}

// PK: đối thủ hạng cao nhất (khoá MatchFighters = hạng) có lực chiến ≤ mình ×1.1 — leo hạng như người thật; không có
// thì người yếu nhất. Server tự mô phỏng trận (engine thật). Gói lỗi VẪN có data ⇒ xét r.error trước.
async function pk(call, owners, st, p, myPow = 0, onlyUp = false) {
  const mf = await call("MatchFighters");
  const foes = Object.entries(mf.data || {}).filter(([, x]) => x && Number(x.fighter_id))
    .map(([k, x]) => ({ ...x, rank: Number(x.rank) || Number(k) })).sort((a, b) => a.rank - b.rank);
  if (!foes.length) return null;
  // Gặp nhân vật của chủ (DimSum) ⇒ đấm 1–2 trận/ngày bằng đội đã luyện (trainLineup), còn lại leo hạng.
  const own = foes.find((f) => owners.has(Number(f.player_id)) || owners.has(Number(f.fighter_id)));
  const hitOwner = own && ownerLeft(p, "arena") > 0;
  // J448v: đấm chủ ⇒ đội nghiên cứu riêng vs đội thủ thật của chủ; thua lần trước ⇒ đội kế tiếp (đổi đội hình).
  let ownTeam = null;
  if (hitOwner && st.charId) {
    const list = await researchTeams(p, st.charId, await ownerDef("arena", Number(own.fighter_id || own.player_id)), null, "arena");
    ownTeam = list.length ? nextTeam(p, "arena", list) : null;
    if (ownTeam) await call("SetArenaLineup", [1, ownTeam.ids.join(",")]);
  }
  let foe = hitOwner ? own : climbPick(foes, myPow);
  // Bấm "Đổi" (gọi lại MatchFighters, server bốc 5 hạng mới trong dải [hạng/2, hạng)) tối đa 3 lần cho tới khi
  // có đối thủ đánh được ở sát đầu dải — thắng ⇒ nhảy gần gấp đôi hạng, như người thật săn top. ArenaFight chỉ
  // nhận đối thủ của danh sách ĐANG HIỆN ⇒ luôn chọn từ danh sách mới nhất.
  const good = (f) => f && st.myRank > 4 && f.rank <= Math.floor(st.myRank / 2) + Math.max(2, Math.floor(st.myRank / 20));
  for (let i = 0; !hitOwner && st.myRank > 4 && !good(foe) && i < 3; i++) {
    await sleep(rnd(800, 2500));
    const more = Object.entries((await call("MatchFighters")).data || {}).filter(([, x]) => x && Number(x.fighter_id))
      .map(([k, x]) => ({ ...x, rank: Number(x.rank) || Number(k) }));
    if (!more.length) break;
    foe = climbPick(more, myPow);
  }
  // Lượt MUA chỉ dùng để leo: đối thủ tốt nhất không cao hạng hơn mình (hoặc mạnh hơn hẳn) ⇒ thôi, không phí KC.
  if (onlyUp && !hitOwner && (!foe || foe.rank >= st.myRank || (myPow && Number(foe.fight_value) > myPow * 1.1))) return "stuck";
  await sleep(rnd(2e3, 6e3));
  const r = await call("ArenaFight", [Number(foe.fighter_id)]);
  if (hitOwner && !r.error && r.data) {
    ownerHit(p, "arena");
    const win = r.data.settled ? Number(r.data.isWin) === 1 : null;
    if (win !== null) { teamUsed(p, "arena", win); log(`${p.key} Đấu trường đánh chủ server ${own.player_name || own.name || ""}: ${win ? "THẮNG" : "thua"}${ownTeam ? " [" + ownTeam.ids + "]" : ""}`); }
  }
  if (r.error || !r.data) {
    // Đang hồi giữa hai trận (20005 "còn N giây"): người nạp nhiều hay trả KC xoá chờ (ledger: ClearArenaFightCD),
    // còn lại thì đợi đúng N giây rồi mới khiêu chiến tiếp — không bấm lặp.
    const m = /còn (\d+) giây/.exec(String((r.error && r.error.msg) || ""));
    if (m) {
      if (p && (p.climb || (p.style !== "minnow" && Math.random() < 0.5))) { const cl = await call("ClearArenaFightCD"); if (!cl.error) return "skip"; }
      st.pkReadyAt = Date.now() + (Number(m[1]) + rnd(5, 60)) * 1e3;
    } else st.pkReadyAt = Date.now() + 10 * 60e3;   // hết lượt/lỗi khác: thôi PK một lúc
    return null;
  }
  st.pk++;
  await sleep(rnd(2e3, 5e3));                       // server đã chốt trận, không cần "xem"
  if (r.data.settled) return Number(r.data.isWin) === 1 ? "win" : "lose";
  return "done";                                    // dự phòng local_fight: server chốt nền (bg_settle)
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
function planDay(p, day, acc) {
  const n = Math.round(rnd(p.sessions[0], p.sessions[1]));
  const hours = HOUR_W.map((w, h) => ({ w, h }));
  const starts = [];
  for (let i = 0; i < n; i++) starts.push((pickW(hours).h * 60 + Math.floor(rnd(0, 60))));
  // J448n (người dùng 1/12): bot ngày D phải khớp NGAY người theo ngày D (cấp/lực chiến/đội hình/thú) — chép mẫu ở phiên
  // đầu ngày ⇒ phiên đầu luôn trong 05:00–06:30 VN (sau reset 5h), không để lịch ngẫu nhiên kéo tới chiều (b1/b5 1/12).
  if (!starts.length || Math.min(...starts) > 390) starts.push(300 + Math.floor(rnd(0, 90)));
  // J448r: hoạt động có giờ mở (Liên server/Boss lsv 08:00–21:30) ⇒ luôn có ≥1 phiên trong khung đó.
  if (!starts.some((m) => m >= 480 && m < 1290)) starts.push(480 + Math.floor(rnd(0, 780)));
  // J474: bot cấp ≥ 70 ⇒ thêm phiên CANH GIỜ trước tổng kết Liên server (1v1 20:00, 7v7 + 3v3 22:00), vào lúc −15…−13'.
  const snipe = {};
  if (acc && Number(acc.teamLv) >= 70) {
    const a = CROSS_SETTLE["1v1"] - 15 + Math.floor(rnd(0, 3)), b = CROSS_SETTLE["7v7"] - 15 + Math.floor(rnd(0, 3));
    snipe[a] = "1v1"; snipe[b] = "7v7,3v3"; starts.push(a, b);
  }
  starts.sort((a, b) => a - b);
  // Chỉ để TEST vòng dịch vụ: mọi phiên bắt đầu từ phút hiện tại (không dùng trên prod).
  if (process.env.BOTS_PLAN_NOW) { const m = Math.floor(((Date.now() + VN) % 86400e3) / 60e3); for (let i = 0; i < starts.length; i++) starts[i] = m; }
  return { day, starts, done: 0, firstPaid: false, snipe };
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
          if (!plans[p.key] || plans[p.key].day !== day) {
            plans[p.key] = planDay(p, day, accs[p.key]);
            // J448n: ghi lịch vào game trong ngày ⇒ trả lời "bot đã vào chưa / khi nào vào" bằng journal, không đoán.
            log(`${p.key} lịch ${new Date(day * 86400e3).toISOString().slice(0, 10)}: ${plans[p.key].starts.map((m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0")).join(", ")} (giờ VN)`);
          }
          const plan = plans[p.key];
          if (running.has(p.key) || plan.done >= plan.starts.length || minute < plan.starts[plan.done]) continue;
          const acc = accs[p.key] || await ensureAccount(p, accs);
          const snipeMode = plan.snipe && plan.snipe[plan.starts[plan.done]];   // J474: phiên canh giờ tổng kết
          plan.done++;
          // J448p (người dùng 1/12: "mạnh lên mà không nạp, không có trên BXH nạp thì giống người chỗ nào"):
          // NẠP BÙ ĐỦ — tổng gói người theo đã mua tới ngày đang chép (≥ ngày D; bản chụp sớm nhất có thể là ngày 6)
          // TRỪ tổng gói bot đã mua (đếm DB) = gói còn thiếu ⇒ mua ngay phiên này (≤ 12 gói/phiên). Gói mua hỏng hôm nay
          // không thử lại trong ngày; hỏng 3 ngày ⇒ bỏ (vd thẻ đang hiệu lực). Không còn cờ "đã nạp hôm nay": so DB tự khớp.
          let pay = [];
          const sd = srvDay(now);
          try {
            const tpl = await templateFor(p, acc);
            const miss = await missingOrders(p, acc, tpl ? tpl.n : 0);
            const a = loadAccounts(), me = a[p.key] || {}, rt = me.retry;
            if (rt && rt.day !== sd && !rt.counted) {
              me.failDays = me.failDays || {};
              for (const g of rt.goods || []) me.failDays[g] = (me.failDays[g] || 0) + 1;
              rt.counted = true; a[p.key] = me; saveAccounts(a);
            }
            const today = rt && rt.day === sd ? (rt.goods || []).slice() : [];
            const blockedToday = new Set(me.dayBlocked && me.dayBlocked.day === sd ? me.dayBlocked.goods.map(Number) : []);
            for (const g of miss) {
              if (blockedToday.has(Number(g)) || pay.includes(g)) continue;   // mỗi gói ≤1 lần/phiên (server: gói KC 1 lần/ngày)
              const i = today.indexOf(g);
              if (i >= 0) { today.splice(i, 1); continue; }
              if ((me.failDays || {})[g] >= 3) continue;
              pay.push(g);
            }
            pay = pay.slice(0, 12);
            if (pay.length) log(`${p.key} ngày ${botDay(acc)} nạp bù như #${p.follow} tới ngày ${Math.max(botDay(acc), tpl ? tpl.n : 0)} của họ: ${pay.join(",")}${miss.length > pay.length ? " (còn " + (miss.length - pay.length) + " gói phiên sau)" : ""}`);
          } catch (e) { log(p.key, "đọc đơn người thật lỗi:", e.message); }
          running.add(p.key);
          // Chép mẫu ở phiên đầu ngày VÀ phiên có nạp (nạp sau 5h ⇒ mẫu theo tổng nạp mới).
          session(p, acc, snipeMode ? { snipe: snipeMode, firstOfDay: false } : { pay, payDay: sd, firstOfDay: plan.done === 1 || pay.length > 0 })
            .then((st) => {
              // J448k: còn trận mà đang hồi (10 phút) ⇒ quay lại ĐÚNG 10–11 phút sau (người dùng 30/11: "nghiêm cấm lâu hơn"),
              // ≤ 40 lượt thêm/ngày.
              if (!st || !(st.pvpLeft || st.rankLeft) || plan.day !== vnDay() || (plan.extra || 0) >= 40) return;
              const m = Math.floor(((Date.now() + VN) % 86400e3) / 60e3) + 10;   // vòng kiểm 60 s ⇒ thực tế vào lại sau 10–11 phút
              if (m >= 1440) return;
              plan.extra = (plan.extra || 0) + 1;
              plan.starts.splice(plan.done, 0, m);
              plan.starts = plan.starts.slice(0, plan.done).concat(plan.starts.slice(plan.done).sort((a, b) => a - b));
            })
            .catch((e) => log("phiên", p.key, "lỗi:", e.message)).finally(() => running.delete(p.key));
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

module.exports = { rankedDay, rankedAnalyse, crossAlts, crossPlan, crossPowers, crossVerify, inSnipeWindow, CROSS_SETTLE, darkOn, limitedTarget, followDayDate, researchDark, top5Goal, ownerRank, researchLineup, crossArena, pickRealFoe, pkResting, crossBossDay, followMisc, missingOrders, dressUp, guildDay, followGuildMisc, limitedArena, planDay, PROFILES, templateFor, followOrders, srvDay, vnDay, botDay, limitedTarget, darkOn, arenaRankGoal, darkRankGoal, limitedRankGoal };
