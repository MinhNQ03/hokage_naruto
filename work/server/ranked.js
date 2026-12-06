// J462 — ĐẤU HẠNG NHẪN GIẢ (Ranked theo mùa, LIÊN SERVER). Thiết kế + số liệu: docs/design/ranked/RANKED.md.
//
// TRẠNG THÁI
//  · BẢNG CHUNG (một tiến trình phục vụ mọi server): server_state(0, 'ranked') =
//      { season, entries: { pid: entry }, payout: {season, queue:[pid…]} | null, seq }
//    entry = { pid, sid, name, lv, icon, rp, peak, streak, w, l, def:[recs], fv, claimed:[tier],
//              dd: "YYYY-MM-DD", dl: mất-thủ-hôm-nay, dg: được-thủ-hôm-nay, seen }
//    RP + bậc + quà bậc đã nhận nằm Ở ĐÂY (không ở misc) ⇒ bên thủ offline đổi RP được, chốt mùa đọc được.
//  · TÚI người chơi S.misc.ranked = { season, day, free, paid, buys, refresh, foes:[…], hit:{pid:n}, hist:[…],
//      atk:[ids], def:[ids], fseq }
//
// LUẬT CHỐNG LỖ HỔNG (RANKED.md §10): chỉ đánh đối thủ trong `foes` server vừa bốc; ≤2 lần/đối thủ/ngày;
// trần thủ −60/+40 RP mỗi ngày; sàn bậc; trừ lượt ngay khi bắt đầu trận (trận song song không lách được);
// chốt mùa một lần, thư unique theo kind.
"use strict";
const S = require("./state");
const { E } = require("./errors");
const TUNE = require("./tunables");
const SNAP = require("./hero_snapshot");
const REPLAY = require("./arena_replay");
const SIM = require("./battle/pool");
const LADDER = require("./arena_ladder");
const dbcfg = require("./db/config");
const mailStore = require("./mail_store");
const D = require("./data/ranked.json");
require("./vn_time");

const NAME = "ranked";
const BAG = "ranked";
const TEAM = 5;
const HIST_MAX = 30;
const TOP_ROWS = 50;
const PH_BASE = 700000000;        // fighter_id Ảnh Phân Thân (≠ NPC Đấu trường 900001+, ≠ pid thật)
const NOTE_BASE = 1600000000;     // id dòng nhật ký/biên bản (Giới Hạn dùng 1.5e9, Đấu trường < 1e8)
const DAY_MS = 86400000;

// ---------------------------------------------------------------- tiện ích
const LOG = require("./ranked_log");
const RW = require("./ranked_rewards");   // bảng quà (mặc định ranked.json + admin ghi đè)
const LB_IDS = require("./lb_ids");   // id khung/avatar động (không đi thư)
const WALLET = require("./wallet");
const num = (v) => Number(v) || 0;
const pad = (n) => (n < 10 ? "0" + n : "" + n);
const dayKey = (ms) => { const d = new Date(ms || Date.now()); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const dayIndex = (key) => { const q = String(key).split("-").map(Number); return Math.round(new Date(q[0], q[1] - 1, q[2]).getTime() / DAY_MS); };
const T = (k, d) => { const v = TUNE.get(k); return v === undefined || v === null || Number.isNaN(Number(v)) ? d : Number(v); };
const myPid = () => num(S.currentPlayerId());
const mySid = () => num(global.__server_id || S.server_id) || 1;
const me = () => global.__player || {};
// Tuần Giải Đấu Hạng (đợt D) = ngày diễn ra giải (mặc định thứ 7) của tuần chứa ms: CN 00:00 … T7 23:59 ⇒ cùng một khoá.
const cupDay = () => { const d = (D.cup || {}).day; return d >= 0 && d <= 6 ? num(d) : 6; };
function cupWeek(ms) { const d = new Date(ms || Date.now()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + (cupDay() - d.getDay() + 7) % 7); return dayKey(d.getTime()); }
function hash(n) { let x = (Number(n) * 2654435761) >>> 0; x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; x ^= x >>> 16; return x >>> 0; }
let noteLast = 0;
function nextNoteId() { noteLast = Math.max(noteLast + 1, NOTE_BASE + (Date.now() % 400000000)); return noteLast; }

// ---------------------------------------------------------------- mùa
function seasonStartMs() {
  const v = String(T("ranked.season_start", 20261206));
  if (!/^\d{8}$/.test(v)) return 0;
  return new Date(Number(v.slice(0, 4)), Number(v.slice(4, 6)) - 1, Number(v.slice(6, 8))).getTime();
}
const seasonLenMs = () => Math.max(1, T("ranked.season_days", 21)) * DAY_MS;
// 0 = chưa mở; n ≥ 1 = mùa đang chạy.
function seasonAt(ms) {
  const st = seasonStartMs();
  if (!st || ms < st) return 0;
  return Math.floor((ms - st) / seasonLenMs()) + 1;
}
const seasonEndMs = (n) => seasonStartMs() + n * seasonLenMs();
const enabled = () => T("ranked.enabled", 1) === 1;

// ---------------------------------------------------------------- bậc
const TIERS = D.tiers;
function tierOf(rp) { let t = 0; for (let i = 0; i < TIERS.length; i++) if (rp >= TIERS[i].divs[0]) t = i; return t; }
function divOf(rp) { const t = TIERS[tierOf(rp)]; let d = 0; for (let i = 0; i < t.divs.length; i++) if (rp >= t.divs[i]) d = i; return d; }
// Mốc kế tiếp (bậc nhỏ hoặc bậc lớn kế); null = đỉnh (Truyền Thuyết).
function nextMark(rp) {
  const all = [];
  TIERS.forEach((t) => t.divs.forEach((v) => all.push(v)));
  for (const v of all) if (v > rp) return v;
  return null;
}
function prevMark(rp) { let p = 0; TIERS.forEach((t) => t.divs.forEach((v) => { if (v <= rp) p = v; })); return p; }
function tierLabel(rp) {
  const t = tierOf(rp), tier = TIERS[t];
  if (tier.divs.length === 1) return tier.name;
  return tier.name + " " + ["III", "II", "I"][divOf(rp)];
}
const floorOf = (peak) => TIERS[tierOf(peak)].floor;

// ---------------------------------------------------------------- bảng chung
let board = null;          // bộ nhớ; null = chưa nạp
let loading = null;
let saveTimer = null;
let saveChain = Promise.resolve();
// GHI THEO DÒNG (23_j462): chỉ thẻ đã đổi. dirtyAll = cả bảng (chốt mùa / chuyển dữ liệu cũ); metaDirty = ô server_state.
const dirty = new Set();
let dirtyAll = false, metaDirty = false;
const TABLE = "ranked_entries";
const touch = (pid) => { pid = num(pid); if (pid) dirty.add(pid); };
const metaOf = () => ({ v: 2, season: num(board.season), payout: board.payout || null, focus: board.focus || null, meta: board.meta || null, titles: board.titles || null, dh: board.dh || null });
function blank() { return { season: 0, entries: {}, payout: null, focus: null, meta: null, titles: null, dh: null }; }
function ensureLoaded() {
  if (board) return Promise.resolve(board);
  RW.load();   // bảng quà admin — nạp song song lần đầu
  if (loading) return loading;
  const q = (sql, a) => dbcfg.pool.query(sql, a);
  // Lưới an toàn: migration 023 bị sót (môi trường test / deploy lỗi) ⇒ tự tạo bảng, không chết cả tính năng.
  loading = q("CREATE TABLE IF NOT EXISTS " + TABLE + " (pid bigint PRIMARY KEY, sid integer, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())", [])
    .then(() => q("CREATE INDEX IF NOT EXISTS " + TABLE + "_sid ON " + TABLE + " (sid)", []))
    .catch((e) => console.log("[ranked] tự tạo bảng " + TABLE + " lỗi: " + e.message))
    .then(() => Promise.all([
    q("SELECT data FROM server_state WHERE server_id = 0 AND name = $1", [NAME]),
    q("SELECT pid, data FROM " + TABLE, []),
  ]).then(([m, r]) => {
    const d = m.rows[0] && m.rows[0].data;
    const nb = blank();
    if (d && typeof d === "object") { nb.season = num(d.season); nb.payout = d.payout || null; nb.focus = d.focus || null; nb.meta = d.meta || null; nb.titles = d.titles || null; nb.dh = d.dh || null; }
    // Dữ liệu kiểu cũ (entries trong server_state) ⇒ chuyển sang bảng dòng một lần.
    if (d && d.entries && typeof d.entries === "object" && Object.keys(d.entries).length) {
      for (const [pid, e] of Object.entries(d.entries)) if (e && num(pid)) nb.entries[num(pid)] = e;
      dirtyAll = true; metaDirty = true;
      console.log("[ranked] chuyển " + Object.keys(nb.entries).length + " thẻ từ server_state sang " + TABLE);
    }
    for (const row of r.rows) if (row.data && typeof row.data === "object") nb.entries[num(row.pid)] = row.data;
    board = nb;
    if (dirtyAll) saveNow();
    return board;
  }))
    .catch((e) => {
      // Nạp lỗi ⇒ KHÔNG dựng bảng rỗng (bảng rỗng + ghi đè = mất RP mọi người). Lệnh sau sẽ thử nạp lại.
      console.log("[ranked] nạp bảng lỗi: " + e.message);
      throw e;
    })
    .finally(() => { loading = null; });
  return loading;
}
const ready = () => !!board;
function saveNow() {
  if (!board) return saveChain;
  const pids = dirtyAll ? Object.keys(board.entries).map(Number) : Array.from(dirty);
  dirty.clear(); dirtyAll = false;
  const up = [], del = [];
  for (const pid of pids) { const e = board.entries[pid]; if (e) up.push([pid, num(e.sid), JSON.stringify(e)]); else del.push(pid); }
  const meta = metaDirty ? JSON.stringify(metaOf()) : null;
  metaDirty = false;
  if (!up.length && !del.length && !meta) return saveChain;
  const q = (sql, a) => dbcfg.pool.query(sql, a);
  saveChain = saveChain.then(async () => {
    for (let i = 0; i < up.length; i += 200) {
      const c = up.slice(i, i + 200);
      await q("INSERT INTO " + TABLE + " (pid, sid, data, updated_at) SELECT p, s, d::jsonb, now() FROM unnest($1::bigint[], $2::int[], $3::text[]) AS t(p, s, d) " +
        "ON CONFLICT (pid) DO UPDATE SET sid = EXCLUDED.sid, data = EXCLUDED.data, updated_at = now()", [c.map((x) => x[0]), c.map((x) => x[1]), c.map((x) => x[2])]);
    }
    if (del.length) await q("DELETE FROM " + TABLE + " WHERE pid = ANY($1::bigint[])", [del]);
    if (meta) {
      await q(`INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, $1, $2, now())
        ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [NAME, meta]);
    }
  }).catch((e) => {
    // DB chập chờn: đánh dấu lại để lần ghi sau thử tiếp (bộ nhớ vẫn là bản mới nhất).
    console.log("[ranked] lưu bảng lỗi (" + (up.length + del.length) + " dòng): " + e.message);
    for (const x of up) dirty.add(x[0]);
    for (const pid of del) dirty.add(pid);
    if (meta) metaDirty = true;
    schedule();
  });
  return saveChain;
}
// Gộp ghi trong 1,5 s. save() trong lệnh của người chơi ⇒ ghi kèm thẻ của chính họ.
function schedule() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 1500);
  if (saveTimer.unref) saveTimer.unref();
}
function save() { touch(myPid()); schedule(); }
function flush() { touch(myPid()); if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; } return saveNow(); }

// Sang mùa mới: xếp hàng phát quà mùa cũ (async, bền qua restart) + reset mềm RP. Gọi trong mọi lệnh + nhịp phút.
function rollover(nowMs) {
  if (!board) return;
  const cur = seasonAt(nowMs || Date.now());
  if (!cur || cur <= num(board.season)) return;   // chỉ TIẾN (admin lùi ngày bắt đầu không reset bảng)
  const old = num(board.season);
  if (old > 0 && old < cur) {
    serSweep(nowMs, true);   // loạt dở khi hết mùa ⇒ thua phần còn lại TRƯỚC khi chụp BXH phát quà
    const ranked = Object.values(board.entries).filter((e) => e && num(e.pid)).sort(cmpEntry);
    board.payout = { season: old, queue: ranked.map((e) => num(e.pid)), top: ranked.slice(0, 3).map((e) => num(e.pid)),
      snap: Object.fromEntries(ranked.map((e) => [e.pid, { rp: num(e.rp), peak: num(e.peak), claimed: (e.claimed || []).slice(), sid: num(e.sid), n: num(e.w) + num(e.l) }])) };
    // Top 3 chỉ tính người ĐÃ ĐÁNH đủ số trận tối thiểu (người treo không chiếm suất top).
    // + phải THẮNG đủ người thật (T ranked.top_min_real): không leo top chỉ bằng Ảnh Phân Thân.
    board.payout.top = ranked.filter((e) => num(e.w) + num(e.l) >= minFights() && num(e.rw) >= topMinReal()).slice(0, 3).map((e) => num(e.pid));
    // Danh hiệu mùa (hiện trên BXH suốt mùa sau). Hoà ⇒ người đứng trên BXH (ranked đã sắp).
    const tl = {};
    const give = (pid, id) => { if (pid) (tl[pid] = tl[pid] || []).push(id); };
    const best = (f, min) => { let w = null; for (const e of ranked) if (f(e) >= min && (!w || f(e) > f(w))) w = e; return w ? num(w.pid) : 0; };
    give(board.payout.top[0], 1);
    give(best((e) => Math.max(num(e.ms), num(e.streak)), T("ranked.title_streak", 8)), 2);
    give(best((e) => num(e.bk), T("ranked.title_bounty", 3)), 3);
    give(best((e) => num(e.dw), T("ranked.title_wall", 10)), 4);
    give(best((e) => num(e.up), T("ranked.title_upset", 5)), 5);
    give(best((e) => num(e.dh), T("ranked.title_dh", 10)), 6);
    board.titles = { season: old, list: tl };
    board.meta = null;
    const mul = D.reset.mul, cap = D.reset.cap;
    // J490: lịch sử mùa của từng người (giữ qua reset; hiện ở màn Đấu Hạng + thẻ đối thủ). Hạng = vị trí trong số người
    // đã đánh đủ số trận tối thiểu (như BXH phát quà); chưa đủ ⇒ 0 (không xếp hạng).
    const placed = ranked.filter((e) => num(e.w) + num(e.l) >= minFights() && num(e.rw) >= topMinReal());   // J490b: CÙNG điều kiện suất top ⇒ "#1" trong lịch sử = người nhận quà top 1
    for (const e of ranked) {
      if (num(e.w) + num(e.l) <= 0) continue;
      const pk = Math.max(num(e.peak), num(e.rp));
      e.hs = (Array.isArray(e.hs) ? e.hs : []).filter((h) => num(h && h.s) !== old).concat([{
        s: old, t: tierOf(pk), tn: tierLabel(pk), pk, rp: num(e.rp), pos: placed.indexOf(e) + 1, w: num(e.w), l: num(e.l),
        ms: Math.max(num(e.ms), num(e.streak)), tl: (tl[e.pid] || []).slice() }]).slice(-12);
    }
    for (const e of ranked) {
      e.bk = 0; e.up = 0; e.dw = 0; e.dn = 0; e.dh = 0;
      e.rp = Math.min(cap, Math.round(num(e.rp) * mul));
      e.peak = e.rp; e.streak = 0; e.ms = 0; e.w = 0; e.l = 0; e.rw = 0; e.dd = ""; e.dl = 0; e.dg = 0;
      // Bậc MANG SANG từ reset coi như đã nhận quà (không cho nhận lại quà bậc mà không đánh trận nào).
      e.claimed = []; for (let t = 1; t <= tierOf(e.rp); t++) e.claimed.push(t);
    }
    console.log("[ranked] chốt mùa " + old + ": " + ranked.length + " người, sang mùa " + cur);
    LOG.log("season", 0, { old, cur, n: ranked.length, top: board.payout.top, titles: tl });
  }
  board.season = cur;
  dirtyAll = true; metaDirty = true;
  // Lưu bảng đã reset TRƯỚC rồi mới phát quà (sập giữa chừng ⇒ hàng đợi nằm trong meta, nhịp phút phát tiếp).
  saveNow().then(() => payout()).catch((e) => console.log("[ranked] phát quà sau chốt mùa: " + e.message));
}
// RP "chắc chắn" khi CHỤP BXH giữa mùa (Giải T7): đang dở loạt ⇒ tính như đã thua loạt đó (treo loạt lúc chốt không có lợi).
const safeRp = (e) => {
  const rp = num(e && e.rp), m = e && e.ser;
  return m ? rp - Math.min(lossCost(rp, num(m.foe && m.foe.rp)), Math.max(0, rp - floorOf(num(e.peak)))) : rp;
};
const cmpEntry = (a, b) => num(b.rp) - num(a.rp) || num(b.w) - num(a.w) || num(a.pid) - num(b.pid);

// Phát quà mùa: mỗi lượt ≤ 20 người, xoá khỏi hàng SAU khi gửi (thư unique theo kind ⇒ gửi lặp vô hại).
let paying = false;
async function payout() {
  if (!board || !board.payout || paying) return 0;
  paying = true;
  let sent = 0;
  try {
    const p = board.payout;
    while (p.queue.length && sent < 20) {
      const pid = p.queue[0];
      const s = p.snap[pid] || { rp: 0, peak: 0, claimed: [] };
      const all = seasonItems(p, pid, s), { items, cents, dyn } = RW.splitMail(all);
      const usd = cents > 0 && !(await isBot(pid)) ? cents : 0;   // bot không bao giờ nhận tiền thật
      LOG.log("smail", pid, { season: p.season, rp: num(s.rp), peak: num(s.peak), n: num(s.n), top: (p.top || []).indexOf(num(pid)) + 1, items, usd, dyn });
      if (usd || dyn.length) grantUsd(pid, usd, "s" + p.season, "Top Mùa " + p.season, dyn);
      if (items.length) {
        await mailStore.sendSystem(pid, {
          message_type: 3, box_id: 0, attachments: items, send_name: "Đấu Hạng",
          params: { kind: "ranked_s" + p.season, intro: seasonIntro(p, pid, s) + (usd ? " +" + RW.usdText(usd) + " đã cộng vào Ví." : "") +
            (dyn.length ? " Đã mở vĩnh viễn: " + dynText(dyn) + "." : "") },
          title: "", body: "", source: "ranked_season",
        });
        await mailPing(pid);
      }
      p.queue.shift();
      sent += 1;
    }
    // thư unique theo kind ⇒ sập giữa lô thì gửi lại vô hại; lưu hàng đợi sau mỗi lô (không sau từng người)
    if (!p.queue.length) board.payout = null;
    metaDirty = true;
    await saveNow();
  } catch (e) { console.log("[ranked] phát quà mùa lỗi: " + e.message); }
  finally { paying = false; }
  return sent;
}
// tên hiển thị các món trong bảng quà (client đọc thẳng, không phải tra Config.equip/khung động)
function rwNames() {
  const out = {}, c = RW.cur();
  const add = (l) => (l || []).forEach((r) => { const k = r[0] + ":" + r[1]; if (!(k in out) && (r[0] === 1 || r[0] === 2)) out[k] = RW.nameOf(r[0], r[1]); });
  c.up.forEach(add); c.season.forEach(add); c.top.forEach((x) => add(x.reward)); Object.values(c.prize).forEach(add); c.vote.forEach(add);
  return out;
}
// VÍ $ (loại 99): không gửi thư được ⇒ pending_edits "rankusd" (online áp ngay, offline lúc Login).
// key duy nhất (vd "s3", "c2026-12-05_p") ⇒ gửi lặp (sập giữa lô) chỉ cộng MỘT lần — sổ misc.rankedUsd.
// Quà KHÔNG đi thư được: ví $ (cent) + khung/avatar động (dyn — xem RW.splitMail). Đi pending_edits "rankusd"
// (online áp ngay, offline lúc Login), MỘT lần theo key (misc.rankedUsd) ⇒ gửi lặp / sập giữa lô vô hại.
function grantUsd(pid, cents, key, why, dyn) {
  const d = (dyn || []).map(num).filter((x) => LB_IDS.cfg(x));
  if (!(num(cents) > 0) && !d.length) return;
  LOG.log("usd", pid, { key, cents: num(cents), dyn: d, why });
  try { require("./pending_edits").push(num(pid), { type: "rankusd", key: String(key), cents: num(cents), dyn: d, why: String(why || "") }, "RankedUsd"); }
  catch (e) { console.log("[ranked] cộng ví/mở khung lỗi " + pid + ": " + e.message); }
}
function applyUsd(st, e) {
  const m = st.misc || (st.misc = {});
  const done = m.rankedUsd || (m.rankedUsd = {});
  if (done[e.key]) return true;   // đã áp — không áp lại
  done[e.key] = Math.floor(Date.now() / 1000);
  if (num(e.cents) > 0) WALLET.setCents(st, WALLET.centsOf(st) + num(e.cents), { kind: "ranked", usd: num(e.cents) / 100 });
  let opened = 0;
  for (const id of e.dyn || []) {   // mở quyền vĩnh viễn trên ĐÚNG state người nhận (không dùng S.current)
    const k = LB_IDS.ownedKey(num(id)); if (!k) continue;
    if (!Array.isArray(m[k])) m[k] = [];
    if (!m[k].includes(num(id))) { m[k].push(num(id)); opened += 1; }
  }
  if (opened) S.syncFrameIds(st);
  return true;
}
// "Khung động X, Khung động Y" cho lời thư
// Hộp thư nằm trong state lúc Login (st.mails) ⇒ người ĐANG ONLINE không thấy thư mới cho tới khi đăng nhập lại.
// Cùng đường thư GM: nạp lại hòm thư + đẩy MessageInfo (chấm đỏ ngay); offline ⇒ no-op (Login sau tự nạp).
async function mailPing(pid) {
  try { await require("./admin_notify").onMailNew({ character_id: num(pid) }); }
  catch (e) { console.log("[ranked] nạp lại hòm thư lỗi " + pid + ": " + e.message); }
}
// tên ngắn ("Khung Truyền Thuyết", không thêm "Khung động") — lời thư ngắn ⇒ không bị ngắt giữa chữ
const dynText = (dyn) => (dyn || []).map((id) => (LB_IDS.cfg(id) || {}).name || RW.nameOf(1, id)).filter(Boolean).join(", ");
const botCache = new Map();
async function isBot(pid) {
  if (botCache.has(pid)) return botCache.get(pid);
  let v = false;
  try { const r = await dbcfg.pool.query("SELECT a.is_bot FROM characters c JOIN accounts a ON a.id = c.account_id WHERE c.id = $1", [num(pid)]); v = !!(r.rows[0] && r.rows[0].is_bot); }
  catch (e) { v = false; }
  botCache.set(pid, v); return v;
}
function addItems(out, list) {
  for (const r of list || []) {
    const hit = out.find((x) => x.type === r[0] && x.item_id === r[1]);
    if (hit) hit.amount += r[2]; else out.push({ type: r[0], item_id: r[1], amount: r[2] });
  }
  return out;
}
const minFights = () => num(D.season_min_fights) || 5;
const topMinReal = () => Math.max(0, T("ranked.top_min_real", 5));
function seasonItems(p, pid, s) {
  if (num(s.n) < minFights()) return [];   // không đánh đủ trận trong mùa ⇒ không quà mùa (chặn treo nhận quà)
  const peakT = tierOf(num(s.peak));
  const out = addItems([], RW.season(peakT));
  for (let t = 1; t <= peakT; t++) if ((s.claimed || []).indexOf(t) < 0) addItems(out, RW.up(t));   // quà bậc chưa nhận
  const top = topOf(p, pid, s);
  if (top) addItems(out, top.reward);
  return out;
}
// mốc top liên server người này đạt (đủ bậc tối thiểu theo RP CUỐI mùa) hoặc null
function topOf(p, pid, s) {
  const at = (p.top || []).indexOf(num(pid));
  const top = at >= 0 ? RW.top().find((x) => x.rank === at + 1) : null;
  return top && tierOf(num(s.rp)) >= top.min_tier ? top : null;
}
function seasonIntro(p, pid, s) {
  const at = (p.top || []).indexOf(num(pid));
  let t = "Quà Mùa " + p.season + " Đấu Hạng Nhẫn Giả — bậc cao nhất: " + tierLabel(num(s.peak)) + ".";
  if (topOf(p, pid, s)) t += " Hạng " + (at + 1) + " liên server!";
  return t;
}

// ---------------------------------------------------------------- túi người chơi
function bag() {
  const b = S.miscGet(BAG, () => ({}));
  const season = seasonAt(Date.now());
  const today = dayKey();
  if (b.season !== season) {
    // loạt dở của mùa cũ ĐÃ bị xử thua lúc chốt mùa (serSweep trong rollover) ⇒ chỉ gỡ, KHÔNG hoàn lượt (chống treo né thua)
    b.season = season; b.ser = null; b.foes = []; b.hit = {}; b.hist = Array.isArray(b.hist) ? b.hist : []; b.revenged = {}; b.sw = {}; b.hu = {}; }
  if (b.day !== today) {
    const gap = b.day ? Math.max(1, dayIndex(today) - dayIndex(b.day)) : 1;
    const base = b.day ? num(b.free) : 0;
    b.free = Math.min(D.fights.stock_max, base + D.fights.daily * gap);
    b.day = today; b.buys = 0; b.refresh = 0; b.hit = {};
  }
  if (!Array.isArray(b.foes)) b.foes = [];
  if (!Array.isArray(b.hist)) b.hist = [];
  if (!Array.isArray(b.atk)) b.atk = [];
  if (!Array.isArray(b.def)) b.def = [];
  if (!b.hit || typeof b.hit !== "object") b.hit = {};
  if (!b.revenged || typeof b.revenged !== "object") b.revenged = {};
  if (!b.sw || typeof b.sw !== "object") b.sw = {};
  if (!b.hu || typeof b.hu !== "object") b.hu = {};
  b.paid = num(b.paid);
  return b;
}
const fightsLeft = (b) => num(b.free) + num(b.paid);

// ---------------------------------------------------------------- đội hình
const ownIds = (ids, max) => {
  const out = [];
  for (const raw of ids || []) { const id = num(raw); if (id && S.heroes[id] && out.indexOf(id) < 0) out.push(id); }
  return out.slice(0, max || TEAM);
};
const DR = () => D.draft || { pool: 7, ban_foe: 2, ban_me: 2, focus_n: 3, focus_mul: 1.2 };
const snapTeam = (ids) => SNAP.snapshotTeam(ids.map((id) => S.heroes[id]).filter(Boolean), (S.misc && S.misc.secrets) || [], S.getState());
const teamPower = (recs) => Math.round((recs || []).reduce((s, h) => s + SNAP.heroPower(h), 0));
function rankedIds() {   // mọi ninja sở hữu, mạnh → yếu
  const all = Object.keys(S.heroes || {}).map(Number).filter((id) => S.heroes[id]);
  return snapTeam(all).map((r) => ({ id: num(r.hero_id), p: SNAP.heroPower(r) })).sort((a, b) => b.p - a.p).map((x) => x.id);
}
function bestIds(n) { return rankedIds().slice(0, n || TEAM); }
function atkIds(b) { const ids = ownIds(b.atk); return ids.length ? ids : bestIds(); }
// Đội thủ = KHO 7 ninja (thứ tự = ưu tiên ra trận). Thiếu ⇒ tự lấp bằng ninja mạnh nhất còn lại.
function defIds(b) {
  const n = num(DR().pool) || 7;
  const ids = ownIds(b.def, n);
  if (!ids.length) for (const id of ownIds(b.atk)) if (ids.indexOf(id) < 0) ids.push(id);
  if (ids.length < n) for (const id of rankedIds()) { if (ids.length >= n) break; if (ids.indexOf(id) < 0) ids.push(id); }
  return ids.slice(0, n);
}

// ---------------------------------------------------------------- thẻ của mình trong bảng
function myEntry(create) {
  const pid = myPid();
  let e = board.entries[pid];
  if (!e && !create) return null;
  const b = bag();
  if (!e) e = board.entries[pid] = { pid, rp: 0, peak: 0, streak: 0, w: 0, l: 0, claimed: [], dd: "", dl: 0, dg: 0 };
  const a = me();
  e.sid = mySid(); e.name = String(a.team_name || e.name || ""); e.lv = num(a.team_lv) || num(e.lv) || 1;
  e.icon = num(a.icon) || num(e.icon) || 10010; e.frame = num(a.frame) || 0;
  const def = snapTeam(defIds(b));
  if (def.length) { e.def = def; e.fv = teamPower(def.slice(0, TEAM)); }   // kho 7, lực = 5 ninja ra trận đầu
  e.bp = myBestPower();   // J490: lực THẬT (5 ninja mạnh nhất) — kho thủ có thể để yếu, số này không tự hạ được
  e.card = cardId(b.dcard);
  e.seal = num(b.seal);   // Ấn Phong Thủ: CÔNG KHAI (bên công thấy ở Cấm – Chọn)   // 0 = chưa chọn ⇒ lá ẩn đổi mỗi ngày (dailyCard)
  return e;
}
function dailyDef(e) { const d = dayKey(); if (e.dd !== d) { e.dd = d; e.dl = 0; e.dg = 0; } }

// ---------------------------------------------------------------- RP
function expect(myRp, foeRp) { return 1 / (1 + Math.pow(10, (foeRp - myRp) / 400)); }
function winGain(myRp, foeRp) {
  const x = D.elo;
  return Math.max(x.win_min, Math.min(x.win_max, Math.round(x.k * (1 - expect(myRp, foeRp)))));
}
function lossCost(myRp, foeRp) { return Math.max(1, Math.round(D.elo.k * expect(myRp, foeRp) * TIERS[tierOf(myRp)].loss)); }
// TRUY NÃ: chuỗi thắng ≥ bounty.min ⇒ ai hạ được người này nhận thêm step·chuỗi RP (trần max) và CẮT chuỗi của họ.
const bountyOf = (x) => { const k = D.bounty || {}, s = num(x && x.streak); return s >= num(k.min || 5) ? Math.min(num(k.max || 40), num(k.step || 4) * s) : 0; };
const streakBonus = (streakBefore) => Math.min(D.elo.streak_max, D.elo.streak_step * Math.max(0, streakBefore));   // thắng trận thứ (streak+1)

// ---------------------------------------------------------------- Cấm – Chọn + Ninja Tâm Điểm
// Số được cấm: chỉ cấm khi bên bị cấm vẫn còn ≥ 5 (người ít ninja không bị thiệt).
const banCount = (have, want) => Math.max(0, Math.min(num(want), have - TEAM));
// Ninja Tâm Điểm hôm nay: bốc XÁC ĐỊNH theo ngày từ các ninja đang có trong đội thủ của bảng (meta thật),
// thiếu thì lấy từ đội NPC. Cả hai bên đều được ×focus_mul chỉ số trong Đấu Hạng.
let focusCache = { day: "", ids: [] };
function focusIds() {
  const day = dayKey();
  if (focusCache.day === day && focusCache.ids.length) return focusCache.ids;
  // đã chốt hôm nay (lưu trong meta) ⇒ giữ nguyên dù server khởi động lại giữa ngày
  if (board && board.focus && board.focus.day === day && Array.isArray(board.focus.ids) && board.focus.ids.length) {
    focusCache = { day, ids: board.focus.ids.map(num) };
    return focusCache.ids;
  }
  const cnt = {};
  for (const x of Object.values((board && board.entries) || {})) for (const h of (x && x.def) || []) { const id = num(h.hero_id); if (id) cnt[id] = (cnt[id] || 0) + 1; }
  // 06/12: bốc từ ninja ÍT dùng (có trong kho ≥2 người — ninja thật sự nuôi, không phải hàng bỏ) ⇒ mọi ninja có ngày toả sáng
  let pool = Object.keys(cnt).map(Number).filter((id) => cnt[id] >= 2).sort((a, b) => cnt[a] - cnt[b] || a - b).slice(0, 24);
  if (pool.length < 8) for (const r of [1, 50, 400, 3000]) for (const h of LADDER.npcTeam(r)) if (pool.indexOf(num(h.hero_id)) < 0) pool.push(num(h.hero_id));
  pool.sort((a, b) => a - b);
  const ids = [], seed = dayIndex(day) * 7919;
  for (let i = 0; ids.length < num(DR().focus_n) && i < pool.length * 3; i++) { const id = pool[hash(seed + i) % pool.length]; if (ids.indexOf(id) < 0) ids.push(id); }
  focusCache = { day, ids };
  if (board) { board.focus = { day, ids }; metaDirty = true; schedule(); }
  return ids;
}
const applyFocus = (recs) => { const f = focusIds(), m = num(DR().focus_mul) || 1; return recs.map((r) => (f.indexOf(num(r.hero_id)) >= 0 ? scaleRecs([r], m)[0] : r)); };
const heroBrief = (r) => ({ hero_id: num(r.hero_id), quality: num(r.quality), lv: num(r.lv), power: Math.round(SNAP.heroPower(r)), el: elOf(r.hero_id), pos: posOf(r.hero_id) });

// ---------------------------------------------------------------- CHIẾN THUẬT (04/12): Ngũ Hành + Cộng hưởng + Bí Thuật
// Hệ = ConfigData hero.hero_type (engine ConfigHero.js: 1 Thổ, 2 Phong, 3 Hỏa, 4 Thủy, 5 Thể); vị trí = hero.type
// (1 hàng trước, 2 giữa, 3 sau). Mọi hiệu ứng là NHÂN CHỈ SỐ trước trận (như Tâm Điểm) ⇒ engine, biên bản, xem lại
// không đổi; server tính, client chỉ hiển thị cùng công thức (tacRules gửi số cho client).
// 06/12: vòng gốc truyện Hỏa > Phong > LÔI > Thổ > Thủy > Hỏa. Lôi (6) CHỈ trong Đấu Hạng (ranked.json tac.lightning);
// Thể (5) ra ngoài vòng: không khắc, không bị khắc, cộng hưởng cao hơn (ranked.res_the).
const EL_BEATS = { 3: 2, 2: 6, 6: 1, 1: 4, 4: 3 };
const EL_RING = [3, 2, 6, 1, 4];
const TAC = () => D.tac || {};
const CARDS = {
  1: { name: "Thiết Bích", pos: [1, 2], keys: ["hp", "def", "mp_def"], tun: "ranked.card_def", def: 0.12 },   // hàng trước + giữa: máu/thủ
  2: { name: "Ám Sát", pos: [3], keys: ["atk", "mp"], tun: "ranked.card_atk", def: 0.15 },                  // hàng sau: công
  3: { name: "Bão Táp", pos: [], keys: ["atk", "mp"], tun: "ranked.card_all", def: 0.06 },                  // cả đội: công
  // 06/12: thẻ chỉ là GIA VỊ (người dùng: build đội hình là chính) ⇒ hạ ~½
};
const ACARD0 = 2;   // lá công mặc định Ám Sát
// Thủ CHƯA tự chọn lá ⇒ lá ẩn đổi mỗi ngày theo (người, ngày): không có "mặc định" để bắt bài.
const dailyCard = (pid) => 1 + (hash(dayIndex(dayKey()) * 31 + num(pid)) % 3);
const CARD_BEATS = { 2: 1, 1: 3, 3: 2 };   // Ám Sát > Thiết Bích > Bão Táp > Ám Sát
const TITLES = { 1: "Nhẫn Giả Tối Thượng", 2: "Bất Bại", 3: "Thợ Săn Tiền Thưởng", 4: "Bức Tường Thép", 5: "Lấy Yếu Thắng Mạnh", 6: "Ngựa Ô" };
let heroIdx = null;   // ConfigData.hero là MẢNG ⇒ dựng chỉ mục theo id một lần
function heroCfg(id) {
  if (!heroIdx) { heroIdx = {}; const H = (S.CONFIG && S.CONFIG.hero) || []; for (const h of (Array.isArray(H) ? H : Object.values(H))) if (h && h.id) heroIdx[num(h.id)] = h; }
  id = num(id);
  return heroIdx[id] || heroIdx[Math.floor(id / 10) * 10] || null;   // id thức tỉnh (…1) ⇒ ninja gốc
}
const baseId = (id) => Math.floor(num(id) / 10) * 10;
let lightSet = null;
function elOf(id) {
  if (!lightSet) lightSet = new Set((TAC().lightning || []).map(num));
  if (lightSet.has(num(id)) || lightSet.has(baseId(id))) return 6;
  return num((heroCfg(id) || {}).hero_type);
}
// Ninja thuộc nhóm nhân vật (mảng id, gồm các bản biến thể)? id thức tỉnh quy về gốc.
const inGroup = (g, id) => g.indexOf(num(id)) >= 0 || g.indexOf(baseId(id)) >= 0;
function posOf(id) { return num((heroCfg(id) || {}).type) || 2; }
const cardId = (c) => (CARDS[num(c)] ? num(c) : 0);
const tacOn = () => T("ranked.tac_on", 1) === 1;
// Thể thức NGÀY (xoay vòng, cả 3 server như nhau): đổi meta mỗi ngày mà vẫn dưới trần tổng.
function dayRule() { const L = TAC().days || []; return L.length ? L[((dayIndex(dayKey()) % L.length) + L.length) % L.length] : null; }
function tacRules() {
  const R0 = tacRules0(), dr = dayRule();
  if (!dr) return R0;
  R0.day = { id: dr.id, name: dr.name, desc: dr.desc, el: dr.el || {} };
  if (dr.id === "duyen") { R0.bond2 *= 1.5; R0.bond3 *= 1.5; R0.bond_cap *= 1.5; }
  if (dr.id === "kinh") R0.rival *= 2;
  if (dr.id === "ngu") { R0.el_step *= 1.5; R0.el_cap *= 1.5; }
  if (dr.id === "dh") R0.dh_pct *= 2;
  return R0;
}
function tacRules0() {
  return { on: tacOn() ? 1 : 0, beats: EL_BEATS, el_step: T("ranked.el_step", 0.03), el_cap: T("ranked.el_cap", 0.18),
    res: [0, 0, 0, T("ranked.res3", 0.05), T("ranked.res4", 0.09), T("ranked.res5", 0.13)], ngu: 0.5,
    cards: Object.keys(CARDS).map((k) => ({ id: num(k), name: CARDS[k].name, pos: CARDS[k].pos, keys: CARDS[k].keys, pct: T(CARDS[k].tun, CARDS[k].def) })),
    card_beats: CARD_BEATS, card_win: T("ranked.card_win", 1.5), titles: TITLES,
    need: { 2: T("ranked.title_streak", 8), 3: T("ranked.title_bounty", 3), 4: T("ranked.title_wall", 10), 5: T("ranked.title_upset", 5), 6: T("ranked.title_dh", 10) },
    lightning: TAC().lightning || [], bonds: allBonds(), rivals: (TAC().rivals || []).map((r) => ({ id: r.id, name: r.name, a: fam(r.a), b: fam(r.b) })), res_the: T("ranked.res_the", 0.03),
    bond2: T("ranked.bond2", 0.1), bond3: T("ranked.bond3", 0.12), bond_cap: T("ranked.bond_cap", 0.18), rival: T("ranked.rival", 0.1),
    dh: dhIds(), dh_pct: T("ranked.dh_pct", 0.05), cap: T("ranked.tac_cap", 0.35) };
}
// Cộng hưởng: nhiều ninja cùng hệ ⇒ +% cả đội; đủ 5 hệ khác nhau (NGŨ HÀNH) ⇒ bị khắc chỉ thiệt một nửa.
function resonance(els) {
  const c = {}; let same = 0, el = 0;
  for (const x of els) { c[x] = (c[x] || 0) + 1; if (c[x] > same) { same = c[x]; el = x; } }
  const R0 = tacRules(), r = R0.res;
  let pct = r[Math.min(5, same)] || 0;
  if (el === 5 && pct) pct += R0.res_the;   // Thể đứng ngoài vòng khắc ⇒ cộng hưởng mạnh hơn
  return { same, el, pct, ngu: EL_RING.every((x) => c[x]) ? 1 : 0 };   // đủ 5 hệ của vòng ⇒ NGŨ HÀNH
}
// Duyên Đấu Hạng = DUYÊN GỐC của game (ConfigData.friendship type 1 — ngoài rank là duyên SƯU TẦM cộng phẳng) + vài duyên truyện
// bảng gốc thiếu (ranked.json tac.bonds). Trong rank: các ninja của duyên ĐỨNG CHUNG ĐỘI ⇒ +% đúng LOẠI chỉ số của duyên
// (Đội 3 công, Đội 8 kháng phép…) ⇒ mỗi duyên một màu chiến thuật. Biến thể cùng nhân vật (6P/Hokage Naruto…) tính như nhau.
// Kình địch (tac.rivals): A ở đội này, B ở đội kia ⇒ CẢ HAI ninja +rival (định mệnh đối đầu, đối xứng — không lệch bên nào).
function famOf(id) {
  const v = TAC().variants || {}; id = num(id);
  // id GỐC ⇒ mọi biến thể; id biến thể (6P Naruto trong "Sannin mới"…) ⇒ chỉ đúng biến thể đó
  if (v[id]) return [id].concat(v[id].map(num));
  return [id];
}
const fam = (ids) => { const o = []; for (const id of ids || []) for (const x of famOf(id)) if (o.indexOf(x) < 0) o.push(x); return o; };
const FS_KEY = { hp: "hp", atk: "atk", def: "def", mp: "mp", mp_def: "mp_def", cri: "atk", mp_cri: "mp" };
let bondCache = null;
function allBonds() {
  if (bondCache) return bondCache;
  const out = [];
  for (const f of (S.CONFIG && S.CONFIG.friendship) || []) {
    if (num(f.type) !== 1) continue;
    const ids = String(f.heros || "").split("/").map(num).filter(Boolean);
    if (ids.length < 2) continue;
    const keys = [];
    for (const k of Object.keys(FS_KEY)) if (num(f[k]) > 0 && keys.indexOf(FS_KEY[k]) < 0) keys.push(FS_KEY[k]);
    out.push({ id: "f" + f.id, name: String(f.name || ""), need: ids.length <= 3 ? ids.length : 3, chars: ids.map(famOf), keys: keys.length ? keys : ["hp", "atk"] });
  }
  for (const bd of TAC().bonds || []) out.push({ id: bd.id, name: bd.name, need: num(bd.need) || 2, chars: (bd.chars || []).map(fam), keys: bd.keys || ["hp", "atk"] });
  return (bondCache = out);
}
function bondsOf(recs, foeRecs, R0) {
  const per = {}, list = [], riv = [];
  const add = (id, keys, v) => { const m = per[id] || (per[id] = {}); for (const k of keys) m[k] = Math.min(R0.bond_cap, (m[k] || 0) + v); };
  for (const bd of R0.bonds) {
    const hit = [];
    for (const g of bd.chars || []) { const r = recs.find((x) => inGroup(g, x.hero_id)); if (r && hit.indexOf(num(r.hero_id)) < 0) hit.push(num(r.hero_id)); }
    if (hit.length >= num(bd.need || 2)) {
      const v = (hit.length >= 3 ? R0.bond3 : R0.bond2) * (bd.keys.length === 1 ? 1.5 : 1);   // duyên 1 chỉ số ⇒ dồn mạnh hơn
      for (const id of hit) add(id, bd.keys, v);
      list.push(bd.id);
    }
  }
  for (const rv of R0.rivals) for (const [x, y] of [[rv.a, rv.b], [rv.b, rv.a]]) {
    const me = recs.find((r) => inGroup(x || [], r.hero_id)), him = (foeRecs || []).find((r) => inGroup(y || [], r.hero_id));
    if (me && him) { const m = per[num(me.hero_id)] || (per[num(me.hero_id)] = {}); for (const k of STAT_KEYS) m[k] = (m[k] || 0) + R0.rival; riv.push(rv.id); }
  }
  return { per, list, riv };
}
// Ngựa Ô (tuần): ninja nhiều người nuôi (kho ≥3 người) nhưng ít được chọn đánh mùa này ⇒ +dh_pct trong Đấu Hạng cả tuần.
let dhCache = { wk: -1, ids: [] };
function dhIds() {
  const wk = Math.floor(dayIndex(dayKey()) / 7);
  if (dhCache.wk === wk) return dhCache.ids;
  if (board && board.dh && num(board.dh.wk) === wk && Array.isArray(board.dh.ids)) return (dhCache = { wk, ids: board.dh.ids.map(num) }).ids;
  const own = {}, m = (board && board.meta) || { n: 0, pick: {} };
  for (const x of Object.values((board && board.entries) || {})) for (const h of (x && x.def) || []) { const id = num(h.hero_id); if (id) own[id] = (own[id] || 0) + 1; }
  let ids = [];
  if (num(m.n) >= T("ranked.meta_min", 20)) {
    const c = Object.keys(own).map(Number).filter((id) => own[id] >= 3);
    c.sort((a, b) => num(m.pick[a]) / own[a] - num(m.pick[b]) / own[b] || a - b);
    ids = c.slice(0, Math.min(num(T("ranked.dh_n", 8)), Math.floor(c.length / 3)));
  }
  dhCache = { wk, ids };
  if (board) { board.dh = { wk, ids }; metaDirty = true; schedule(); }
  return ids;
}
// Ưu thế hệ: mọi cặp (ninja mình, ninja địch): mình khắc +1, bị khắc −1.
function elemNet(a, d) { let n = 0; for (const x of a) for (const y of d) { if (EL_BEATS[x] === y) n++; else if (EL_BEATS[y] === x) n--; } return n; }
function tactics(atkRecs, defRecs, ac, dc) {
  const R0 = tacRules();
  const ae = atkRecs.map((r) => elOf(r.hero_id)).filter(Boolean), de = defRecs.map((r) => elOf(r.hero_id)).filter(Boolean);
  const ar = resonance(ae), dr = resonance(de);
  const net = elemNet(ae, de);
  let aEl = net > 0 ? Math.min(R0.el_cap, R0.el_step * net) : 0, dEl = net < 0 ? Math.min(R0.el_cap, R0.el_step * -net) : 0;
  if (aEl && dr.ngu) aEl *= R0.ngu;
  if (dEl && ar.ngu) dEl *= R0.ngu;
  ac = cardId(ac); dc = cardId(dc);
  const win = ac && dc && CARD_BEATS[ac] === dc ? "atk" : (ac && dc && CARD_BEATS[dc] === ac ? "def" : "");
  const aMul = !ac || win === "def" ? 0 : (win === "atk" ? R0.card_win : 1), dMul = !dc || win === "atk" ? 0 : (win === "def" ? R0.card_win : 1);
  const ab = bondsOf(atkRecs, defRecs, R0), db = bondsOf(defRecs, atkRecs, R0), dh = R0.dh;
  const apply = (recs, base, card, cm, bd) => recs.map((r) => {
    const o = Object.assign({}, r), m = {}, id = num(r.hero_id);
    const dayEl = num(((R0.day || {}).el || {})[elOf(id)]);   // thể thức ngày theo hệ
    const add = base + dayEl + (dh.indexOf(id) >= 0 || dh.indexOf(baseId(id)) >= 0 ? R0.dh_pct : 0), bk = bd.per[id] || {};
    for (const k of STAT_KEYS) m[k] = 1 + add + (bk[k] || 0);
    const c = CARDS[card];
    if (c && cm && (!c.pos.length || c.pos.indexOf(posOf(r.hero_id)) >= 0)) for (const k of c.keys) m[k] += T(c.tun, c.def) * cm;
    // TRẦN TỔNG: chiến thuật không bao giờ cộng quá `cap` mỗi chỉ số ⇒ lực chiến vẫn là gốc
    for (const k of STAT_KEYS) if (o[k] !== undefined) o[k] = capStat(num(o[k]) * Math.min(1 + R0.cap, m[k]));
    return o;
  });
  const pc = (x) => Math.round(x * 100);
  const nDh = (recs) => recs.filter((r) => dh.indexOf(num(r.hero_id)) >= 0 || dh.indexOf(baseId(r.hero_id)) >= 0).length;
  return {
    atk: apply(atkRecs, ar.pct + aEl, ac, aMul, ab), def: apply(defRecs, dr.pct + dEl, dc, dMul, db),
    info: { net, win, riv: ab.riv,
      atk: { el: pc(aEl), res: pc(ar.pct), same: ar.same, res_el: ar.el, ngu: ar.ngu, card: ac, card_mul: aMul, bonds: ab.list, dh: nDh(atkRecs) },
      def: { el: pc(dEl), res: pc(dr.pct), same: dr.same, res_el: dr.el, ngu: dr.ngu, card: dc, card_mul: dMul, bonds: db.list, dh: nDh(defRecs) } },
  };
}
// Lá bài: RankedCard ["atk"|"def", 1..3]. Lá thủ nằm trên thẻ bảng (e.card) — bên công KHÔNG thấy trước trận.
function setCard(side, c) {
  const bad = gate(); if (bad) return bad;
  c = cardId(c);
  if (!c) return E.invalid("Bí Thuật không hợp lệ");
  const b = bag();
  if (side === "def") { b.dcard = c; myEntry(true); } else b.acard = c;
  save();
  return { acard: cardId(b.acard) || ACARD0, dcard: cardId(b.dcard) };
}
// Kho đối thủ (tối đa 7): người thật = x.def; Ảnh Phân Thân = đội mẫu + ninja NPC co về cùng mức lực/người.
function foePool(foe) {
  if (foe.real) { const x = board.entries[foe.fid]; return x && Array.isArray(x.def) ? x.def.slice(0, num(DR().pool) || 7) : []; }
  return phantomPool(phantomRecs(foe.ph), foe.ph.npc);
}
// Kho Ảnh Phân Thân từ đội gốc (đã co giãn): lấp tới 7 bằng ninja NPC cùng mức lực/người. Thuần (bot dùng lại).
function phantomPool(base, npc) {
  const n = num(DR().pool) || 7, out = base.slice(0, n);
  const avg = teamPower(base) / Math.max(1, base.length);
  for (const r of [num(npc) || 1, 20, 200, 1500]) {
    for (const h of LADDER.npcTeam(r)) {
      if (out.length >= n) break;
      if (out.some((o) => num(o.hero_id) === num(h.hero_id))) continue;
      const p = SNAP.heroPower(h) || 1;
      out.push(scaleRecs([h], Math.max(0.05, Math.min(80, avg / p)))[0]);
    }
  }
  return out;
}
// Bên công bị cấm = các ninja MẠNH NHẤT của mình.
// Bên công bị cấm: ban_me ninja MẠNH NHẤT + ẤN PHONG THỦ của bên thủ (1 nhân vật họ chọn sẵn, công khai) nếu bên công
// có ninja đó (cả bản thức tỉnh/biến thể cùng gốc) và vẫn còn ≥5 ninja để ra trận.
// J482 thuần: bốc n con trong `top` con đầu của `all` (mạnh → yếu) theo hạt; giữ thứ tự mạnh → yếu.
function banPick(all, n, top, seed) {
  const cand = all.slice(0, Math.max(n, top)), out = [];
  let h = hash(seed);
  while (out.length < n && cand.length) { out.push(cand.splice(h % cand.length, 1)[0]); h = hash(h + 1); }
  return out.sort((a, b) => all.indexOf(a) - all.indexOf(b));
}
// J482 thuần: kho bốc đối thủ của một lượt — truy nã chỉ chiếm `prob` lượt; tránh người vừa hiện nếu còn người khác.
function foeDrawPool(cands, wanted, avoid, seed, prob) {
  const fresh = (list) => { const f = list.filter((c) => !avoid.has(num(c.pid))); return f.length ? f : list; };
  const useWanted = wanted.length && (hash(seed) % 1000) < 1000 * Math.min(1, Math.max(0, prob));
  return fresh(useWanted ? wanted : cands);
}
// J482 (06/12): trước đây LUÔN cấm đúng 2 con mạnh nhất ⇒ trận nào cũng mất cùng 2 con (Kaiser id157: Koji + Asura),
// không bao giờ được dùng chủ lực. Nay bốc `ban_me` con trong `ban_top` (4) con mạnh nhất, đổi sau MỖI TRẬN đã đánh.
function myBans(seal, foeId) {
  const all = rankedIds(), n = banCount(all.length, DR().ban_me);
  const top = Math.min(all.length - TEAM, Math.max(n, num(DR().ban_top) || 4));
  // Hạt = (người, số thứ tự trận b.bseq) — KHÔNG theo đối thủ/lượt đổi ⇒ đổi đối thủ (50 KC) không "săn" được lệnh cấm
  // có lợi; chỉ đổi sau khi thật sự vào đánh. Trong loạt Bo3/Bo5 dùng đúng lệnh cấm đã lưu ở ván 1 (s.bn).
  const b = bag(), sr = serOf(b);
  if (sr && num(sr.foe && sr.foe.fid) === num(foeId) && Array.isArray(sr.bn)) return sr.bn.map(num);
  const out = banPick(all, n, top, myPid() * 7919 + num(b.bseq) * 104729);
  seal = num(seal);
  if (seal && T("ranked.seal_on", 1) === 1) {
    const hit = all.find((id) => baseId(id) === baseId(seal) && out.indexOf(id) < 0);
    if (hit && all.length - out.length - 1 >= TEAM) out.push(hit);
  }
  return out;
}
const sealOf = (foe) => (foe && foe.real ? num((board.entries[foe.fid] || {}).seal) : 0);
// RankedSeal [heroId] — bên thủ đặt Ấn Phong Thủ (0 = bỏ). Chỉ ninja chơi được (có trong ConfigData.hero, id < 15000).
function setSeal(id) {
  const bad = gate(); if (bad) return bad;
  id = num(id);
  if (id && (!heroCfg(id) || id >= 15000)) return E.invalid("Ninja không hợp lệ");
  const b = bag(); b.seal = id ? baseId(id) : 0;
  myEntry(true); save();
  return { seal: num(b.seal) };
}

// ---------------------------------------------------------------- Ảnh Phân Thân
// Mức lực chuẩn theo RP: p0·(p1/p0)^(rp/1800), trần 2·p1.
function powerAt(rp) {
  const p0 = Math.max(1000, T("ranked.npc_p0", 4000)), p1 = Math.max(p0 + 1, T("ranked.npc_p1", 900000));
  return Math.min(2 * p1, p0 * Math.pow(p1 / p0, Math.max(0, rp) / 1800));
}
// Kho mẫu = thẻ đội thủ Đấu trường của MỌI server (đội thật). Làm mới mỗi 10 phút.
let poolCache = { at: 0, list: [] };
function templates() {
  if (Date.now() - poolCache.at < 600000 && poolCache.list.length) return poolCache.list;
  const list = [];
  const sids = new Set([mySid()]);
  for (const e of Object.values((board && board.entries) || {})) if (num(e && e.sid)) sids.add(num(e.sid));
  for (const sid of sids) {
    let cards = {};
    try { cards = (LADDER.bag(sid) || {}).cards || {}; } catch (e) { cards = {}; }
    for (const [pid, c] of Object.entries(cards)) {
      const recs = (c && Array.isArray(c.def_recs) ? c.def_recs : []).filter((h) => h && num(h.hero_id));
      if (recs.length < 3) continue;
      const p = teamPower(recs);
      if (p > 0) list.push({ pid: num(pid), sid, p });
    }
  }
  list.sort((a, b) => a.p - b.p);
  poolCache = { at: Date.now(), list };
  return list;
}
function templateRecs(t) {
  let c = null;
  try { c = LADDER.bag(t.sid).cards[t.pid]; } catch (e) { c = null; }
  return (c && Array.isArray(c.def_recs) ? c.def_recs : []).filter((h) => h && num(h.hero_id)).slice(0, TEAM);
}
const STAT_KEYS = ["hp", "atk", "def", "mp", "mp_def"];
// Trần mọi chỉ số sau nhân (J480: máu > 2^31 bị client đọc thành số âm ⇒ mất hình / trận sai).
const STAT_CAP = 2000000000;
const capStat = (v) => Math.min(STAT_CAP, Math.round(v));
function scaleRecs(recs, s) {
  return recs.map((r) => {
    const o = Object.assign({}, r);
    for (const k of STAT_KEYS) if (o[k] !== undefined) o[k] = capStat(num(o[k]) * s);
    if (o.fight_value !== undefined) o.fight_value = capStat(num(o.fight_value) * s);
    return o;
  });
}
// Dựng đội Ảnh Phân Thân XÁC ĐỊNH từ spec {tpl, tsid, s} (spec lưu trong túi, không lưu đội).
function phantomRecs(spec) {
  const recs = templateRecs({ pid: spec.tpl, sid: spec.tsid });
  if (recs.length) return scaleRecs(recs, spec.s);
  // Không dùng mẫu thật: đội NPC Đấu trường hạng spec.npc (mặc định 1 cho spec cũ) co giãn.
  return scaleRecs(LADDER.npcTeam(num(spec.npc) || 1), spec.s);
}
const NPC_RANKS = [10000, 5000, 3000, 1500, 800, 400, 200, 100, 50, 20, 10, 5, 1];
let npcPow = null;
function npcNearest(want) {
  if (!npcPow) npcPow = NPC_RANKS.map((rank) => ({ rank, p: teamPower(LADDER.npcTeam(rank)) || 1 }));
  return npcPow.slice().sort((a, b) => Math.abs(Math.log(a.p / want)) - Math.abs(Math.log(b.p / want)))[0];
}
// k(RP): bậc thấp 0.6 (leo nhanh, cảm giác mạnh), tới mốc ranked.ph_me_rp (Kage) 0.95 (cân sức).
function phantomWant(rp, mul, myPow) {
  const lo = T("ranked.ph_me_lo", 0.6), hi = T("ranked.ph_me_hi", 0.95), at = Math.max(1, T("ranked.ph_me_rp", 1200));
  const k = lo + (hi - lo) * Math.min(1, Math.max(0, rp) / at);
  return Math.max(powerAt(rp) * (mul || 1), num(myPow) * k);
}
// Lực đội công THẬT của người đánh: 5 ninja mạnh nhất SAU khi bị cấm 2 ninja mạnh nhất (luật Cấm – Chọn).
// J490: mùa gần nhất đã chốt của một người (thẻ đối thủ / màn chính) — null nếu chưa có.
function lastSeason(x) { const h = x && Array.isArray(x.hs) && x.hs.length ? x.hs[x.hs.length - 1] : null; return h ? { s: num(h.s), t: num(h.t), tn: String(h.tn || ""), pos: num(h.pos) } : null; }
// J490: lực thật để ghép trận = 5 ninja mạnh nhất (không bỏ con bị cấm, không theo kho tự chọn ⇒ không hạ lực giả được).
function myBestPower() { return teamPower(snapTeam(bestIds())); }
const truePow = (x) => Math.max(num(x && x.bp), num(x && x.fv));
// Cặp lực có công bằng không: lệch ≤ ×R (ranked.match_pow_ratio; 0 = tắt). Thiếu số lực ⇒ coi là được (dữ liệu cũ).
function powFair(myPow, x) {
  const R = T("ranked.match_pow_ratio", 1.3), p = truePow(x);
  if (!(R > 1) || !(myPow > 0) || !(p > 0)) return true;
  return p <= myPow * R && p * R >= myPow;
}
function myEffPower() {
  const all = rankedIds(), nb = banCount(all.length, DR().ban_me);
  return teamPower(snapTeam(all.slice(nb, nb + TEAM)));
}
function makePhantom(rp, mul, seed, myPow) {
  const want = phantomWant(rp, mul, myPow);
  const pool = templates().filter((t) => t.pid !== myPid());
  let spec;
  const near = pool.map((t) => ({ t, d: Math.abs(Math.log(t.p / want)) })).sort((a, b) => a.d - b.d).slice(0, 4);
  const pick = near.length ? near[hash(seed) % near.length].t : null;
  // Mẫu thật phải co < ×0.25 (người mới, kho toàn đội mạnh) ⇒ dùng đội NPC Đấu trường: yếu tự nhiên, lực vẫn đúng
  // thang (01/12: kẹp ×0.5 rồi ×0.1 làm ô DỄ = CÂN SỨC cùng lực).
  if (pick && want / pick.p >= 0.25) {
    spec = { tpl: pick.pid, tsid: pick.sid, s: Math.min(5, want / pick.p) };
  } else {
    // Chọn hạng NPC có lực GẦN mức cần nhất (NPC hạng 1 trên prod ~110k ⇒ co ×0.1 vẫn 11k, 3 ô cùng lực —
    // Waydroid 02/12), rồi co giãn nhẹ.
    const n = npcNearest(want);
    spec = { tpl: 0, tsid: 0, npc: n.rank, s: Math.max(0.1, Math.min(60, want / n.p)) };
  }
  const recs = phantomRecs(spec);
  return { spec, recs, fv: teamPower(recs) };
}
function phantomName(seed) {
  try { return LADDER.npcName(1 + (hash(seed) % 9000)); } catch (e) { return "Ảnh Phân Thân"; }
}

// ---------------------------------------------------------------- bốc đối thủ
function pickFoes(b, e, seed, avoidIds) {
  const avoid = new Set((avoidIds || []).map(num));
  const myRp = num(e.rp);
  const used = new Set();
  const cap = D.match.same_foe_per_day;
  let myPow;   // chỉ tính khi cần Ảnh Phân Thân
  const bestPow = myBestPower();   // J490: chỉ ghép người thật cùng tầm lực (người yếu không bị đội gấp 5–8 lần lực "nuôi" RP)
  const out = [];
  D.match.slots.forEach((slot, i) => {
    // o.pow = 0 bỏ lọc lực, o.cap = 0 bỏ trần gặp cùng người/ngày (J490b dùng để xác định Ảnh Phân Thân "pf")
    const within = (lo, hi, o) => Object.values(board.entries).filter((x) => x && num(x.pid) !== myPid() && !used.has(num(x.pid)) &&
      Array.isArray(x.def) && x.def.length && num(x.rp) >= myRp + lo && num(x.rp) <= myRp + hi && (o && o.cap === 0 || num(b.hit[x.pid]) < cap) &&
      (o && o.pow === 0 || powFair(bestPow, x)));
    let cands = within(slot.lo, slot.hi);
    if (!cands.length && slot.lo2 !== undefined) cands = within(slot.lo2, slot.hi2);   // ghép trận: nới khoảng trước khi dùng Ảnh Phân Thân
    // J490b: có người thật trong khoảng RP nhưng TẤT CẢ lệch lực ⇒ Ảnh Phân Thân đánh dấu pf: thắng vẫn ×ph_win_mul RP
    // nhưng được tính vào "thắng người thật" (top_min_real) — người mạnh/yếu vượt hẳn server không bị khoá suất top oan.
    let pf = 0;
    if (!cands.length && T("ranked.match_pow_ratio", 1.3) > 1) {
      const lo = slot.lo2 !== undefined ? slot.lo2 : slot.lo, hi = slot.hi2 !== undefined ? slot.hi2 : slot.hi;
      // có người thật trong khoảng RP (đủ lượt gặp) nhưng lệch lực, VÀ không có ai vừa sức kể cả người đã hết lượt gặp hôm nay
      pf = within(lo, hi, { pow: 0 }).length && !within(lo, hi, { cap: 0 }).length ? 1 : 0;
    }
    if (cands.length) {
      // người bị truy nã luôn được đưa lên làm mục tiêu — tầm săn RỘNG (khoảng nới), không chỉ khoảng thường
      // J482 (06/12): trước đây có người bị truy nã ⇒ CHỈ bốc trong họ ⇒ bảng ít người thì đổi bao nhiêu lần vẫn
      // ra đúng top 2/top 3 (Kaiser id157 vs 38/19 chuỗi 6/5). Nay truy nã chỉ là MỘT PHẦN cơ hội (bounty_pick),
      // và đổi đối thủ tránh lại người vừa hiện nếu còn người khác.
      const wanted = (slot.lo2 !== undefined ? within(slot.lo2, slot.hi2) : cands).filter((c) => bountyOf(c) > 0);
      const pool = foeDrawPool(cands, wanted, avoid, seed + i * 131, T("ranked.bounty_pick", 0.34));
      const x = pool[hash(seed + i * 977) % pool.length];
      used.add(num(x.pid));
      out.push({ slot: i, fid: num(x.pid), real: 1, rp: num(x.rp) });
      return;
    }
    const rp = Math.max(0, myRp + slot.target);
    const mul = slot.npc_mul_low && myRp + slot.target < 0 ? slot.npc_mul_low : 1;
    if (myPow === undefined) myPow = myEffPower();
    const ph = makePhantom(rp, mul, seed + i * 31, myPow);
    out.push({ slot: i, fid: PH_BASE + (hash(seed + i) % 90000000), real: 0, rp, ph: ph.spec, name: phantomName(seed + i * 7), pf });
  });
  return out;
}
// Hệ số RP khi THẮNG (không áp cho thưởng chuỗi/truy nã): Ảnh Phân Thân ×ph_win_mul; cùng một người thật
// trong mùa: lần 1–3 ×1, 4–6 ×0.5, từ 7 ×0.25 (acc phụ nuôi nhau không leo top được).
function gainMul(b, foe) {
  if (!foe.real) return Math.min(1, Math.max(0, T("ranked.ph_win_mul", 0.75)));
  if (foe.revenge) return 1;
  const n = num(b && b.sw && b.sw[foe.fid]);
  return n >= 6 ? 0.25 : n >= 3 ? 0.5 : 1;
}
function foeCard(f, myRp, e) {
  const slot = D.match.slots[f.slot] || {};
  let name, lv, icon, sid, fv, heroes, frame = 0;
  if (f.real) {
    const x = board.entries[f.fid] || {};
    name = x.name || "Nhẫn giả"; lv = num(x.lv) || 1; icon = num(x.icon) || 10010; sid = num(x.sid); fv = num(x.fv); frame = num(x.frame);
    heroes = (x.def || []).map((h) => ({ hero_id: num(h.hero_id), quality: num(h.quality), lv: num(h.lv) }));
  } else {
    const recs = phantomRecs(f.ph);
    name = f.name || "Ảnh Phân Thân"; lv = Math.max(1, ...recs.map((h) => num(h.lv))); icon = num(recs[0] && recs[0].hero_id) || 10010;
    sid = 0; fv = teamPower(recs); heroes = recs.map((h) => ({ hero_id: num(h.hero_id), quality: num(h.quality), lv: num(h.lv) }));
  }
  const streak = num(e && e.streak);
  const bounty = f.real ? bountyOf(board.entries[f.fid]) : 0;
  return {
    fighter_id: f.fid, slot: f.slot, slot_key: slot.key, slot_name: slot.name, real: f.real ? 1 : 0,
    player_name: name, player_lv: lv, icon, frame, server_id: sid, fight_value: fv, rp: f.rp,
    tier: tierOf(f.rp), tier_name: tierLabel(f.rp), heroes,
    bounty, foe_streak: f.real ? num((board.entries[f.fid] || {}).streak) : 0, last: f.real ? lastSeason(board.entries[f.fid]) : null,
    win_rp: Math.max(1, Math.round(winGain(myRp, f.rp) * gainMul(bag(), f))) + streakBonus(streak) + bounty, lose_rp: Math.min(lossCost(myRp, f.rp), Math.max(0, myRp - floorOf(num(e && e.peak)))),
  };
}

// ---------------------------------------------------------------- kiểm cổng
function gate() {
  if (!enabled()) return E.invalid("Đấu Hạng đang tạm đóng");
  const lv = num(me().team_lv);
  if (lv < T("ranked.min_lv", 30)) return E.invalid("Cần cấp đội " + T("ranked.min_lv", 30) + " để vào Đấu Hạng");
  if (!seasonAt(Date.now())) return E.invalid("Mùa Đấu Hạng chưa mở");
  return null;
}

// J484 bot S3: dựng chỉ số ván ĐÚNG như startFight (Tâm Điểm + chiến thuật) ở tiến trình KHÁC (ninja-bots, không có bảng):
// ctx {focus, dh} lấy từ RankedDraft/RankedInfo. Không ghi bảng, không đổi cache khi tiến trình có bảng (ninja-game).
function simPrep(atkRecs, defRecs, ac, dc, ctx) {
  ctx = ctx || {};
  const own = !board, fs = focusCache, ds = dhCache;
  if (own && Array.isArray(ctx.focus)) focusCache = { day: dayKey(), ids: ctx.focus.map(num) };
  if (own && Array.isArray(ctx.dh)) dhCache = { wk: Math.floor(dayIndex(dayKey()) / 7), ids: ctx.dh.map(num) };
  try {
    const a = applyFocus(atkRecs), d = applyFocus(defRecs);
    return tacOn() ? tactics(a, d, ac, dc) : { atk: a, def: d, info: null };
  } finally { if (own) { focusCache = fs; dhCache = ds; } }
}

// ---------------------------------------------------------------- lệnh: Info
function info() {
  rollover();
  const now = Date.now();
  const season = seasonAt(now);
  const lv = num(me().team_lv), minLv = T("ranked.min_lv", 30);
  const base = {
    enabled: enabled() ? 1 : 0, season, now: Math.floor(now / 1000), min_lv: minLv, locked: lv < minLv ? 1 : 0,
    start: Math.floor(seasonStartMs() / 1000), end: season ? Math.floor(seasonEndMs(season) / 1000) : Math.floor(seasonStartMs() / 1000),
    tiers: TIERS.map((t, i) => ({ idx: i, key: t.key, name: t.name, divs: t.divs, up: RW.up(i), season: RW.season(i) })),
    top_reward: RW.top(), rw_names: rwNames(),
  };
  if (!season || !enabled() || lv < minLv) return base;
  serTick();
  const b = bag();
  const e = myEntry(true);
  const rp = num(e.rp), peak = num(e.peak);
  save();
  return Object.assign(base, {
    rp, peak, tier: tierOf(rp), div: divOf(rp), tier_name: tierLabel(rp), peak_tier: tierOf(peak),
    mark_lo: prevMark(rp), mark_hi: nextMark(rp), floor: floorOf(peak),
    streak: num(e.streak), ms: Math.max(num(e.ms), num(e.streak)), bounty: bountyOf(e), w: num(e.w), l: num(e.l), rank: rankOf(e.pid, 0), rank_sv: rankOf(e.pid, e.sid),
    claimed: (e.claimed || []).slice(), seasons: Array.isArray(e.hs) ? e.hs.slice(-12) : [], min_fights: minFights(),
    free: num(b.free), paid: num(b.paid), stock_max: D.fights.stock_max, daily: D.fights.daily,
    buys: num(b.buys), buy_max: D.fights.buy_max, buy_price: buyPrice(b),
    refresh_left: Math.max(0, D.match.free_refresh - num(b.refresh)), refresh_kc: D.match.refresh_kc,
    atk: atkIds(b), def: defIds(b), atk_power: teamPower(snapTeam(atkIds(b))), def_power: num(e.fv),
    def_new: (b.hist || []).filter((h) => h.as_def && !h.seen).length,
    win_gold: RW.gold(true), lose_gold: RW.gold(false),
    focus: focusIds(), focus_mul: num(DR().focus_mul), def_max: num(DR().pool) || 7,
    ph_win_mul: gainMul(null, { real: 0 }), top_min_real: topMinReal(),
    tac: tacRules(), acard: cardId(b.acard) || ACARD0, dcard: cardId(b.dcard), seal: num(b.seal), hot: hotIds(), titles: titlesOf(myPid()), ser: serView(serOf(b)), bo: serN(num(e.rp)), bo_t: [T("ranked.bo3_tier", 4), T("ranked.bo5_tier", 5)], ser_ttl: T("ranked.ser_ttl", 3600), ser_end: T("ranked.ser_end_lock", 7200),
  });
}
// Hạng = 1 + số người đứng TRÊN (O(N), không cấp phát mảng + sắp cả BXH mỗi lần mở màn). 0 = không có thẻ.
function rankOf(pid, sid) {
  const me = board.entries[num(pid)];
  if (!me || (sid && num(me.sid) !== sid)) return 0;
  let n = 1;
  for (const k in board.entries) { const x = board.entries[k]; if (x && x !== me && (!sid || num(x.sid) === sid) && cmpEntry(x, me) < 0) n++; }
  return n;
}
const buyPrice = (b) => (num(b.buys) >= D.fights.buy_max ? 0 : T("ranked.buy_base", 200) * (num(b.buys) + 1));

// ---------------------------------------------------------------- lệnh: đối thủ
function opponents(refresh) {
  rollover();
  const bad = gate(); if (bad) return bad;
  const b = bag();
  const e = myEntry(true);
  if (refresh || !b.foes.length) {
    if (refresh && b.foes.length) {
      if (num(b.refresh) >= D.match.free_refresh) {
        const err = S.charge(2, D.match.refresh_kc);
        if (err) return err;
      }
      b.refresh = num(b.refresh) + 1;
    }
    b.fseq = num(b.fseq) + 1;
    const prev = (b.foes || []).filter((f) => f && f.real).map((f) => num(f.fid));
    b.foes = pickFoes(b, e, hash(myPid() * 131 + b.fseq) + Date.now() % 1000, prev);
  }
  save();
  return { fighters: b.foes.map((f) => foeCard(f, num(e.rp), e)), refresh_left: Math.max(0, D.match.free_refresh - num(b.refresh)), refresh_kc: D.match.refresh_kc };
}

// ---------------------------------------------------------------- lệnh: Cấm – Chọn (xem kho đối thủ + bị cấm gì)
function findFoe(b, fid, slot, revengeId) {
  const sr = serOf(b);
  if (sr) {   // đang loạt: chỉ được đánh tiếp đúng đối thủ của loạt
    if ((revengeId && num(revengeId) === num(sr.foe.revenge)) || (!revengeId && num(fid) === num(sr.foe.fid))) return { foe: sr.foe };
    return { fail: E.invalid("Đang đấu loạt Bo" + sr.n + " với " + ((sr.nf && sr.nf.name) || "đối thủ") + " (" + num(sr.w) + "–" + num(sr.l) + ") — đánh tiếp hoặc bỏ loạt") };
  }
  if (revengeId) {
    const h = b.hist.find((x) => num(x.id) === num(revengeId));
    if (!h || !h.as_def || h.win || b.revenged[h.id] || !h.foe || !h.foe.real) return { fail: E.invalid("Không thể phục thù trận này") };
    const x = board.entries[h.foe.pid];
    if (!x || !Array.isArray(x.def) || !x.def.length) return { fail: E.invalid("Đối thủ không còn trong Đấu Hạng") };
    return { foe: { slot: 0, fid: num(x.pid), real: 1, rp: num(x.rp), revenge: num(h.id) } };
  }
  const foe = b.foes.find((f) => num(f.fid) === num(fid) && (slot === undefined || slot === null || slot === "" || num(f.slot) === num(slot)));
  return foe ? { foe } : { fail: E.invalid("Đối thủ đã đổi — hãy tải lại danh sách") };
}
function draft(fid, slot, revengeId) {
  rollover();
  const bad = gate(); if (bad) return bad;
  serTick();
  const b = bag();
  const e = myEntry(true);
  const r = findFoe(b, fid, slot, revengeId);
  if (r.fail) return r.fail;
  const pool = applyFocus(foePool(r.foe));
  const banned = myBans(sealOf(r.foe), r.foe.fid), sr = serOf(b);
  return {
    foe: foeCard(r.foe, num(e.rp), e), pool: pool.map(heroBrief), ban_foe: banCount(pool.length, DR().ban_foe),
    my_banned: banned, seal: sealOf(r.foe), ser: sr ? serView(sr, myLock(sr, banned)) : null, bo: sr ? num(sr.n) : serN(num(e.rp)), pick_max: TEAM, focus: focusIds(), focus_mul: num(DR().focus_mul), atk: atkIds(b),
    tac: tacRules(), acard: cardId(b.acard) || ACARD0,
  };
}

// ---------------------------------------------------------------- lệnh: đội hình
function lineup(side, raw) {
  const bad = gate(); if (bad) return bad;
  const b = bag();
  const ids = ownIds(String(raw == null ? "" : raw).split(","), side === "def" ? num(DR().pool) || 7 : TEAM);
  if (!ids.length) return E.invalid("Đội hình cần ít nhất 1 ninja");
  if (side === "def") b.def = ids; else b.atk = ids;
  myEntry(true);
  save();
  return info();
}

// ---------------------------------------------------------------- lệnh: mua lượt
function buy() {
  const bad = gate(); if (bad) return bad;
  const b = bag();
  const price = buyPrice(b);
  if (!price) return E.invalid("Hôm nay đã mua tối đa " + D.fights.buy_max + " lượt");
  const err = S.charge(2, price);
  if (err) return err;
  b.buys = num(b.buys) + 1; b.paid = num(b.paid) + 1;
  LOG.log("buy", myPid(), { kc: price, buys: b.buys, left: fightsLeft(b) });
  return info();
}

// ---------------------------------------------------------------- lệnh: nhận quà bậc
function claim(tier) {
  const bad = gate(); if (bad) return bad;
  const t = num(tier);
  const e = myEntry(true);
  if (t < 1 || t >= TIERS.length) return E.invalid("Bậc không hợp lệ");
  if (tierOf(num(e.peak)) < t) return E.invalid("Chưa đạt bậc " + TIERS[t].name);
  if ((e.claimed || []).indexOf(t) >= 0) return E.invalid("Đã nhận quà bậc này");
  e.claimed = (e.claimed || []).concat([t]);
  const all = RW.up(t).map((r) => ({ type: r[0], item_id: r[1], amount: r[2] })), { items: got, cents } = RW.splitUsd(all);
  LOG.log("claim", myPid(), { tier: t, peak: num(e.peak), items: got, usd: cents });
  S.grantActive(got);
  if (cents > 0) applyUsd(S.getState(), { key: "u" + num(board.season) + "_" + t, cents });   // đang online, chính chủ ⇒ cộng thẳng
  flush();
  return Object.assign(info(), { got });
}

// ---------------------------------------------------------------- lệnh: BXH
function rowOf(x, rank) {
  return { rank, pid: num(x.pid), name: x.name || "Nhẫn giả", lv: num(x.lv), icon: num(x.icon) || 10010, frame: num(x.frame),
    server_id: num(x.sid), rp: num(x.rp), tier: tierOf(num(x.rp)), tier_name: tierLabel(num(x.rp)), w: num(x.w), l: num(x.l), fv: num(x.fv),
    streak: num(x.streak), ms: Math.max(num(x.ms), num(x.streak)), bounty: bountyOf(x), titles: titlesOf(x.pid) };
}
function boardInfo(scope) {
  rollover();
  const sid = scope === "server" ? mySid() : 0;
  // "streak": BXH chuỗi thắng cao nhất mùa (liên server); hoà ⇒ RP cao hơn đứng trên.
  const ms = (x) => Math.max(num(x.ms), num(x.streak));
  const sorter = scope === "streak" ? (a, b) => ms(b) - ms(a) || cmpEntry(a, b) : cmpEntry;
  const list = Object.values(board.entries).filter((x) => x && (!sid || num(x.sid) === sid) && (scope !== "streak" || ms(x) > 0)).sort(sorter);
  const rows = list.slice(0, TOP_ROWS).map((x, i) => rowOf(x, i + 1));
  const at = list.findIndex((x) => num(x.pid) === myPid());
  return { scope: scope === "streak" ? "streak" : sid ? "server" : "all", rows, mine: at >= 0 ? rowOf(list[at], at + 1) : null, total: list.length };
}

// Xem đội thủ 1 người trên BXH (chạm dòng ⇒ khung ĐỘI THỦ). Chỉ 5 ninja ra trận đầu — không lộ cả kho 7 (Cấm – Chọn).
function peek(pid) {
  rollover();
  const x = board.entries[num(pid)];
  if (!x) return E.invalid("Người chơi không còn trong Đấu Hạng mùa này");
  const def = Array.isArray(x.def) ? x.def.slice(0, TEAM) : [];
  return { pid: num(x.pid), name: x.name || "Nhẫn giả", icon: num(x.icon) || 10010, server_id: num(x.sid), fv: num(x.fv),
    heroes: def.map((h) => ({ hero_id: num(h.hero_id), quality: num(h.quality), lv: num(h.lv), el: elOf(h.hero_id) })), titles: titlesOf(x.pid) };
}

// ---------------------------------------------------------------- lệnh: nhật ký
function history() {
  const b = bag();
  const rows = b.hist.slice(0, HIST_MAX).map((h) => Object.assign({}, h, { can_revenge: h.as_def && !h.win && !b.revenged[h.id] && h.foe && h.foe.real && board.entries[h.foe.pid] ? 1 : 0 }));
  for (const h of b.hist) h.seen = 1;
  return { history: rows };
}
function replay(noteId) {
  const data = REPLAY.ownData(num(noteId));
  if (!data) return E.invalid("Trận này không còn biên bản xem lại");
  return { fight_data: REPLAY.pack(data) };   // kho trả JSON đã giải ⇒ nén lại cho đường truyền
}

// ---------------------------------------------------------------- đánh
function simJob(atk, def, seed, force) {
  if (force === "FAIL") return Promise.resolve(null);   // chỉ MOCK_TEST (startFight lọc force): giả engine hỏng ⇒ hoàn lượt
  if (!SIM.usable || SIM.usable()) {
    try {
      let sim = SIM.simulate({ atk, def, seed }, {});
      if (force === "WIN" || force === "LOSE") {
        const want = force === "WIN";
        const boost = (recs) => scaleRecs(recs, 1000);
        sim = sim.then(async (r) => {
          if (!!r.result === want) return r;
          for (let k = 1; k < 10; k++) {
            const r2 = await SIM.simulate(want ? { atk: boost(atk), def, seed: seed + k } : { atk, def: boost(def), seed: seed + k }, {});
            if (!!r2.result === want) { r2.seed = seed + k; return r2; }
          }
          return r;
        });
      }
      return sim;
    } catch (e) { console.log("[ranked] engine ném lỗi đồng bộ: " + e.message); return Promise.resolve(null); }
  }
  // Engine đang hỏng/khởi động ⇒ KHÔNG xử thắng thua bằng so lực (thua oan không biết vì sao): trả null ⇒ hoàn lượt.
  // Chỉ máy dev tắt hẳn engine (BATTLE_SERVER=0) mới so lực.
  if (process.env.BATTLE_SERVER === "0") return Promise.resolve({ result: teamPower(atk) >= teamPower(def) ? 1 : 0, fightData: "", fallback: true });
  console.log("[ranked] engine không dùng được (" + (SIM.status ? SIM.status() : "?") + ") ⇒ hoàn lượt");
  return Promise.resolve(null);
}
// ---------------------------------------------------------------- LOẠT Bo3 / Bo5 (v4 đợt C, RANKED_V4.md §4)
// Mọi trận là một LOẠT: bậc thường n=1 (Bo1 như cũ), Kage Bo3, Truyền Thuyết Bo5 (bậc LÚC BẮT ĐẦU loạt, không đổi giữa loạt).
// · Lượt + lần/đối thủ + phục thù chỉ tính ở VÁN 1. Mỗi ván vẫn qua RankedFight (chống clone, barrier, hoàn lượt khi engine lỗi).
// · Fearless nhẹ: ninja của BÊN THẮNG ván trước nghỉ ván sau; thiếu người (<5) ⇒ con bị khoá YẾU NHẤT được trở lại.
// · RP/vàng/truy nã/thủ chỉ chốt khi loạt phân thắng bại (thắng trắng ×(1+ranked.ser_sweep)). Mỗi ván có dòng lịch sử + biên bản.
// · Bỏ loạt (RankedSerQuit) hoặc treo quá ranked.ser_ttl giây ⇒ các ván còn lại xử THUA (chống "treo loạt né thua").
// b.ser = { id, n, g, w, l, lm:[id mình nghỉ], lf:[id địch nghỉ], foe, nf, season, at, busy } — chỉ lưu khi n>1.
const SER_BUSY_MS = 180000;   // ván đang chạy engine (barrier) — quá hạn coi như kẹt (máy chủ khởi động lại)
// Cuối mùa (ranked.ser_end_lock giây) chỉ đánh Bo1: không mở loạt có thể dở dang lúc chốt mùa.
const serEndLock = (ms) => { const now = ms || Date.now(), n = seasonAt(now); return n > 0 && seasonEndMs(n) - now < T("ranked.ser_end_lock", 7200) * 1000; };
const serN = (rp) => { if (serEndLock()) return 1; const t = tierOf(rp); return t >= T("ranked.bo5_tier", 5) ? 5 : t >= T("ranked.bo3_tier", 4) ? 3 : 1; };
const serNeed = (n) => Math.floor(num(n) / 2) + 1;
function serOf(b) {
  const s = b.ser;
  // Thẻ bảng (e.ser) là nguồn sự thật: quét toàn cục đã xử loạt ⇒ gỡ ngay (dòng lịch sử tới sau qua pending_edits)
  const m = board && board.entries[myPid()] && board.entries[myPid()].ser;
  if (!s || typeof s !== "object" || num(s.n) < 2 || num(s.season) !== num(b.season) || !s.foe || !m || num(m.id) !== num(s.id)) { if (b.ser) b.ser = null; return null; }
  return s;
}
// Gương loạt trên thẻ bảng người công — để tick quét được cả người OFFLINE (treo loạt rồi thoát game).
function serMirror(s) {
  const e = board.entries[myPid()];
  if (!e) return;
  e.ser = s && num(s.n) > 1 ? { id: num(s.id), n: num(s.n), g: num(s.g), w: num(s.w), l: num(s.l), at: num(s.at), busy: num(s.busy),
    season: num(s.season), foe: s.foe, nf: s.nf } : null;
  touch(e.pid);
}
// Quét toàn bảng (tick + chốt mùa): loạt treo quá ranked.ser_ttl (all=true: MỌI loạt dở) ⇒ xử THUA phần còn lại ngay trên
// bảng, không chờ người công quay lại. Dòng lịch sử + gỡ b.ser về túi người công qua pending_edits (online áp ngay, offline lúc Login).
function serSweep(nowMs, all) {
  if (!board) return 0;
  const now = nowMs || Date.now(), ttl = T("ranked.ser_ttl", 3600) * 1000;
  let n = 0;
  for (const e of Object.values(board.entries)) {
    const m = e && e.ser;
    if (!m || typeof m !== "object") continue;
    if (!all && (now - num(m.at) <= ttl || (num(m.busy) && now - num(m.busy) < SER_BUSY_MS))) continue;
    LOG.log("sweep", num(e.pid), { sid: num(m.id), w: num(m.w), l: num(m.l), all: all ? 1 : 0, idle_s: Math.round((now - num(m.at)) / 1000), busy: num(m.busy) ? 1 : 0 });
    const need = serNeed(m.n), s = Object.assign({}, m, { g: num(m.g) + Math.max(0, need - num(m.l)), l: need });
    const r = settleBoard(e, s, 1, "", null, 1);
    const row = { id: nextNoteId(), t: Math.floor(now / 1000), as_def: 0, win: 0, delta: r.delta, rp: num(e.rp), foe: m.nf || null,
      revenge: m.foe && m.foe.revenge ? 1 : 0, bounty: 0, rec: 0, seen: 0, ser: [num(s.n), num(s.g), num(s.w), num(s.l)], sid: num(m.id), ff: 1 };
    try { require("./pending_edits").push(num(e.pid), { type: "rankdef", season: num(m.season), ser_id: num(m.id), row }, "RankedSerSweep"); } catch (err) { /* bỏ */ }
    n += 1;
  }
  if (n) { console.log("[ranked] xử thua " + n + " loạt treo" + (all ? " (chốt mùa)" : "")); schedule(); }
  return n;
}
const serBusy = (s) => !!(s && num(s.busy) && Date.now() - num(s.busy) < SER_BUSY_MS);
// Ninja mình phải nghỉ ván này (đã trừ con được trở lại vì thiếu người). banned = cấm thường + Ấn Phong Thủ.
function myLock(s, banned) {
  const lock = s && Array.isArray(s.lm) ? s.lm.map(num) : [];
  if (!lock.length) return { lock: [], reuse: [] };
  const avail = rankedIds().filter((id) => banned.indexOf(id) < 0);   // mạnh → yếu
  const need = Math.max(0, TEAM - avail.filter((id) => lock.indexOf(id) < 0).length);
  const reuse = need ? avail.filter((id) => lock.indexOf(id) >= 0).slice(-need) : [];
  return { lock: lock.filter((id) => reuse.indexOf(id) < 0), reuse };
}
// Đội thủ ván này: bỏ con bị cấm; ưu tiên con không nghỉ (giữ thứ tự đội thủ), thiếu ⇒ con nghỉ yếu nhất trở lại.
function foeTeam(pool, bans, lock) {
  const left = pool.filter((h) => bans.indexOf(num(h.hero_id)) < 0);
  if (!lock || !lock.length) return left.slice(0, TEAM);
  // lực làm tròn như heroBrief (client sắp giống hệt, sort ổn định giữ thứ tự kho khi bằng nhau)
  const rest = left.filter((h) => lock.indexOf(num(h.hero_id)) >= 0).sort((a, c) => Math.round(SNAP.heroPower(a) || 0) - Math.round(SNAP.heroPower(c) || 0));
  return left.filter((h) => lock.indexOf(num(h.hero_id)) < 0).concat(rest).slice(0, TEAM);
}
function serView(s, ml) {
  if (!s) return null;
  return { id: num(s.id), n: num(s.n), g: num(s.g), w: num(s.w), l: num(s.l), need: serNeed(s.n), fid: num(s.foe.fid), slot: num(s.foe.slot), revenge: num(s.foe.revenge),
    foe: s.nf || null, lock_me: ml ? ml.lock : (s.lm || []), reuse: ml ? ml.reuse : [], lock_foe: (s.lf || []).slice(),
    ttl: Math.max(0, Math.round((num(s.at) + T("ranked.ser_ttl", 3600) * 1000 - Date.now()) / 1000)) };
}
// Treo quá hạn ⇒ xử thua phần còn lại. Gọi đầu mọi lệnh của người công (info/draft/fight/quit).
function serTick() {
  const b = bag(), s = serOf(b);
  if (!s || serBusy(s)) return null;
  if (Date.now() - num(s.at) <= T("ranked.ser_ttl", 3600) * 1000) return null;
  LOG.log("ttl", myPid(), { sid: num(s.id), w: num(s.w), l: num(s.l), idle_s: Math.round((Date.now() - num(s.at)) / 1000) });
  return serForfeit(b, s);
}
function serForfeit(b, s) {
  const need = serNeed(s.n);
  s.g = num(s.g) + Math.max(0, need - num(s.l)); s.l = need; s.busy = 0;
  return settle(b, myEntry(true), s, null, "", null);
}
// RankedSerQuit — bỏ loạt: các ván còn lại tính thua (thua cả loạt, RP như thua 1 trận).
function serQuit() {
  const bad = gate(); if (bad) return bad;
  const b = bag(), s = serOf(b);
  if (!s) return E.invalid("Không có loạt nào đang đánh");
  if (serBusy(s)) return E.invalid("Ván đang diễn ra — chờ kết thúc");
  LOG.log("quit", myPid(), { sid: num(s.id), w: num(s.w), l: num(s.l) });
  const r = serForfeit(b, s);
  return Object.assign(info(), { quit: { delta: r.delta, rp_after: num(myEntry(true).rp), w: num(s.w), l: num(s.l), n: num(s.n) } });
}

// Phần ĐỒNG BỘ: kiểm + TRỪ LƯỢT (ván 1) + đánh dấu đối thủ. Trả {fail} hoặc st để chờ engine.
function startFight(fid, slot, revengeId, force, banRaw, pickRaw, cardRaw, tokRaw) {
  rollover();
  const bad = gate(); if (bad) return { fail: bad };
  serTick();
  const b = bag();
  const s0 = serOf(b);
  if (serBusy(s0)) return { fail: E.invalid("Ván trước của loạt đang diễn ra — chờ kết thúc") };
  // Mã ván client gửi kèm (từ Cấm – Chọn): bấm đúp / 2 tab ⇒ lệnh thứ hai thấy trạng thái đã khác ⇒ từ chối, KHÔNG trừ lượt
  // (16:00 05/12 fuzz: bấm đúp ván quyết định ⇒ lệnh 2 mở loạt MỚI cùng đối thủ). Client cũ không gửi ⇒ bỏ qua.
  if (tokRaw !== undefined && tokRaw !== null && tokRaw !== "") {
    const want = s0 ? num(s0.id) + ":" + (num(s0.g) + 1) : "0";
    if (String(tokRaw) !== want) return { fail: E.invalid(s0 ? "Loạt đã sang ván khác — mở lại Cấm – Chọn" : "Loạt đã kết thúc — trận này chưa bắt đầu") };
  }
  if (!s0 && fightsLeft(b) <= 0) return { fail: E.invalid("Hết lượt Đấu Hạng — mua thêm hoặc chờ 00:00") };
  const e = myEntry(true);
  const fr = findFoe(b, fid, slot, revengeId);
  if (fr.fail) return { fail: fr.fail };
  const foe = fr.foe;
  if (foe.real) {
    const x = board.entries[foe.fid];
    if (s0 && !x) {   // bên thủ rời Đấu Hạng giữa loạt ⇒ xử bên công thắng các ván còn lại (không để treo rồi thua oan)
      LOG.log("foegone", myPid(), { sid: num(s0.id), fid: num(foe.fid), w: num(s0.w), l: num(s0.l) });
      s0.g = num(s0.g) + Math.max(0, serNeed(s0.n) - num(s0.w)); s0.w = serNeed(s0.n);
      settle(b, myEntry(true), s0, null, "", null, 2);
      return { fail: E.invalid("Đối thủ đã rời Đấu Hạng — loạt xử bạn thắng") };
    }
    if (!x || num(x.pid) === myPid()) return { fail: E.invalid("Đối thủ không còn trong Đấu Hạng") };
    if (!s0 && !foe.revenge && num(b.hit[foe.fid]) >= D.match.same_foe_per_day) return { fail: E.invalid("Hôm nay đã khiêu chiến người này đủ " + D.match.same_foe_per_day + " lần") };
    foe.rp = num(x.rp);
  }
  // Cấm – Chọn: bên công cấm đúng ban_foe ninja trong kho đối thủ; bị cấm các ninja mạnh nhất (+ Ấn Phong Thủ); tự chọn ≤5.
  // Trong loạt: thêm khoá fearless hai bên (myLock / foeTeam).
  const pool = foePool(foe);
  const nBan = banCount(pool.length, DR().ban_foe);
  const poolIds = pool.map((h) => num(h.hero_id));
  const bans = String(banRaw == null ? "" : banRaw).split(",").map(num).filter((id) => id && poolIds.indexOf(id) >= 0)
    .filter((id, i, a) => a.indexOf(id) === i);
  if (banRaw !== undefined && banRaw !== null && banRaw !== "" && bans.length !== nBan) return { fail: E.invalid("Cần cấm đúng " + nBan + " ninja của đối thủ") };
  let defRecs = foeTeam(applyFocus(pool), bans, s0 ? (s0.lf || []).map(num) : []);   // Tâm Điểm trước ⇒ thứ tự = lực client thấy
  const banned = myBans(sealOf(foe), foe.fid);
  const ml = myLock(s0, banned), block = banned.concat(ml.lock);
  let ids;
  if (pickRaw !== undefined && pickRaw !== null && pickRaw !== "") {
    ids = ownIds(String(pickRaw).split(","));
    if (ids.some((id) => banned.indexOf(id) >= 0)) return { fail: E.invalid("Có ninja đang bị đối thủ cấm") };
    if (ids.some((id) => ml.lock.indexOf(id) >= 0)) return { fail: E.invalid("Ninja thắng ván trước phải nghỉ ván này") };
  } else {   // client cũ / không gửi: đội công bỏ ninja bị cấm/nghỉ, lấp bằng ninja mạnh kế tiếp
    ids = atkIds(b).filter((id) => block.indexOf(id) < 0);
    for (const id of rankedIds()) { if (ids.length >= TEAM) break; if (block.indexOf(id) < 0 && ids.indexOf(id) < 0) ids.push(id); }
  }
  let atkRecs = applyFocus(snapTeam(ids));
  if (!atkRecs.length || !defRecs.length) return { fail: E.invalid("Đội hình không hợp lệ") };
  const defIds = defRecs.map((h) => num(h.hero_id));
  // Chiến thuật: lá công (gửi kèm hoặc lá đã lưu), lá thủ (người thật = lá trên thẻ; Ảnh Phân Thân = bốc theo đối thủ).
  const pa = teamPower(atkRecs), pd = teamPower(defRecs);
  let tac = null;
  if (tacOn()) {
    const ac = cardId(cardRaw) || cardId(b.acard) || ACARD0;
    if (cardId(cardRaw)) b.acard = ac;
    const xd = foe.real ? board.entries[foe.fid] : null;
    const dc = xd ? (cardId(xd.card) || dailyCard(foe.fid)) : 1 + (hash(num(foe.fid) * 7 + myPid() + num(b.fseq)) % 3);
    const t = tactics(atkRecs, defRecs, ac, dc);
    atkRecs = t.atk; defRecs = t.def; tac = t.info;
  }
  const card = foeCard(foe, num(e.rp), e);
  let s = s0;
  if (!s) {   // ván 1 = mở loạt: trừ lượt + đánh dấu đối thủ đúng như Bo1 cũ
    if (num(b.free) > 0) b.free -= 1; else b.paid = Math.max(0, num(b.paid) - 1);
    if (foe.real) b.hit[foe.fid] = num(b.hit[foe.fid]) + 1;
    if (foe.revenge) b.revenged[foe.revenge] = 1;
    b.bseq = num(b.bseq) + 1;   // J482: trận sau bốc lệnh cấm mới
    b.foes = b.foes.filter((f) => f !== foe);   // đánh xong ô đó biến mất (chống đánh lại ngay)
    s = { id: Date.now() * 10 + (hash(myPid() + num(b.fseq)) % 10), n: serN(num(e.rp)), g: 0, w: 0, l: 0, lm: [], lf: [],
      foe: Object.assign({}, foe), nf: noteFoe(card, foe.real), season: seasonAt(Date.now()), at: Date.now(), busy: 0, bn: banned.slice() };
    if (s.n > 1) b.ser = s;
  }
  s.busy = Date.now();
  if (s.n > 1) serMirror(s);
  const seed = (Math.floor(Math.random() * 1e9) || 1) + 1;
  save();
  card.bans = bans; card.my_banned = banned; card.tac = tac;
  LOG.log("start", myPid(), { sid: num(s.id), n: s.n, g: num(s.g) + 1, w: num(s.w), l: num(s.l), charged: s0 ? 0 : 1, left: fightsLeft(b), rp: num(e.rp),
    foe: { fid: num(foe.fid), real: foe.real ? 1 : 0, rp: num(foe.rp), rev: num(foe.revenge) }, ban: bans, banned, lock: ml.lock, ids, def: defIds,
    pa, pd, ac: tac ? tac.atk.card : 0, dc: tac ? tac.def.card : 0, seed });
  if (s.n > 1) card.ser = { n: s.n, g: num(s.g) + 1, w: num(s.w), l: num(s.l), lock_me: ml.lock, lock_foe: (s.lf || []).slice() };
  return { seed, foe: s.foe, card, atkRecs, defRecs, ids, defIds, pa, pd, season: seasonAt(Date.now()),
    charged: !s0, sid: s.id, g: num(s.g) + 1, n: s.n, s1: s.n > 1 ? null : s,
    sim: simJob(atkRecs, defRecs, seed, process.env.MOCK_TEST === "1" ? String(force || "") : "") };
}
function noteFoe(card, real) {
  return { pid: num(card.fighter_id), real: real ? 1 : 0, name: card.player_name, lv: num(card.player_lv), icon: num(card.icon),
    frame: num(card.frame), server_id: num(card.server_id), rp: num(card.rp) };
}
// Hoàn khi ván không tính (engine lỗi / sang mùa giữa trận). Ván 1: trả lượt về ô miễn phí + huỷ loạt; ván sau: chỉ mở khoá ván.
function refund(st, why) {
  const b = bag();
  LOG.log("refund", myPid(), { why: why || "engine", sid: num(st && st.sid), g: num(st && st.g), charged: st && st.charged === false ? 0 : 1, left: fightsLeft(b) });
  const s = b.ser && st && num(b.ser.id) === num(st.sid) ? b.ser : null;
  if (!st || st.charged !== false) {
    b.free = num(b.free) + 1;
    if (st && st.foe && st.foe.real && num(b.hit[st.foe.fid]) > 0) b.hit[st.foe.fid] -= 1;
    if (st && st.foe && st.foe.revenge) delete b.revenged[st.foe.revenge];
    if (s) { b.ser = null; serMirror(null); }
  } else if (s) { s.busy = 0; serMirror(s); }
  save();
}
// Phần chốt ván (trong state người công): dòng lịch sử + biên bản + thống kê; loạt phân thắng bại ⇒ settle().
function applyFight(st, sim) {
  if (st.fail) return st.fail;
  const b = bag();
  const e = myEntry(true);
  if (num(st.season) !== seasonAt(Date.now())) { refund(st, "season"); return E.invalid("Mùa đã chốt trong lúc đánh — đã hoàn lượt"); }
  const s = num(st.n) > 1 ? serOf(b) : st.s1;
  if (!s || num(s.id) !== num(st.sid) || num(s.g) !== num(st.g) - 1) {
    LOG.log("drop", myPid(), { why: "ser-gone", sid: num(st.sid), g: num(st.g), cur: s ? [num(s.id), num(s.g)] : null });
    return E.invalid("Loạt đấu đã kết thúc trước khi ván này xong");
  }
  const isWin = !!(sim && (sim.result === true || Number(sim.result) === 1));
  const seed = num(sim && sim.seed) || st.seed;
  let rec = "";
  try { rec = REPLAY.validRecord(sim && sim.fightData, seed, isWin) || ""; } catch (err) { rec = ""; }
  // Biên bản ~0,8–1,2 MB JSON ⇒ nén 1 LẦN (deflate+base64 "Z1:", ~25× nhỏ hơn): cùng chuỗi cho kho bên công, kho bên thủ
  // và gói gửi client (Ranked.playReplay giải). App native không xin nén WebSocket (ext=-) ⇒ không nén là tải nguyên 1 MB/ván.
  if (rec) { try { rec = REPLAY.pack(rec); } catch (err) { /* nén lỗi ⇒ gửi JSON thô, client vẫn đọc được */ } }
  s.g = num(st.g); s.busy = 0; s.at = Date.now();
  if (isWin) { s.w = num(s.w) + 1; s.lm = (st.ids || []).slice(); s.lf = []; }
  else { s.l = num(s.l) + 1; s.lf = (st.defIds || []).slice(); s.lm = []; }
  noteStats(st, e, b, isWin);
  const id = nextNoteId();
  const row = { id, t: Math.floor(Date.now() / 1000), as_def: 0, win: isWin ? 1 : 0, delta: 0, rp: num(e.rp), foe: noteFoe(st.card, st.foe.real),
    revenge: st.foe.revenge ? 1 : 0, bounty: 0, rec: rec ? 1 : 0, seen: 1 };
  if (s.n > 1) { row.ser = [num(s.n), num(s.g), num(s.w), num(s.l)]; row.sid = num(s.id); }   // sid: nhật ký biết loạt đã chốt chưa
  b.hist.unshift(row);
  if (b.hist.length > HIST_MAX) b.hist.length = HIST_MAX;
  if (rec) { try { REPLAY.put(id, { atk_id: myPid(), def_id: st.foe.real ? st.foe.fid : 0 }, rec); } catch (err) { /* biên bản lỗi không mất trận */ } }
  const need = serNeed(s.n), done = num(s.w) >= need || num(s.l) >= need;
  LOG.log("game", myPid(), { sid: num(s.id), n: s.n, g: num(s.g), win: isWin ? 1 : 0, w: num(s.w), l: num(s.l), done: done ? 1 : 0, note: id, rec: rec ? 1 : 0,
    fb: sim && sim.fallback ? 1 : 0, seed });
  const rp0 = num(e.rp), tier0 = tierOf(rp0);
  const fin = done ? settle(b, e, s, row, rec, st.card && st.card.tac) : null;
  if (!done) { serMirror(s); save(); }
  const tier1 = tierOf(e.rp);
  const out = {
    isWin: isWin ? 1 : 0, fight_data: rec, seed, note_id: id, delta: fin ? fin.delta : 0, rp_before: rp0, rp_after: num(e.rp),
    tier_before: tier0, tier_after: tier1, tier_name: tierLabel(e.rp), tier_name_before: tierLabel(rp0),
    tier_up: fin && tier1 > tierOf(fin.peak0) ? 1 : 0, div_up: fin && fin.win && (tierLabel(e.rp) !== tierLabel(rp0)) ? 1 : 0,
    streak: num(e.streak), gold: fin ? fin.gold : 0, foe: st.card, def_delta: fin ? fin.defDelta : 0, bounty: fin ? fin.bounty : 0, ms: num(e.ms),
  };
  if (s.n > 1) out.ser = Object.assign(serView(s), { done: done ? 1 : 0, win: fin && fin.win ? 1 : 0, sweep: fin ? fin.sweep : 0 });
  return out;
}
// Chốt LOẠT (Bo1 = loạt 1 ván): RP hai bên, chuỗi, truy nã, vàng, dòng thủ, bốc đối thủ mới. row = dòng lịch sử ván cuối
// (null khi bỏ/treo loạt ⇒ thêm dòng ff=1 "bỏ loạt"; ff=2 = bên thủ rời Đấu Hạng, xử bên công thắng). Thắng loạt = thắng đủ need ván.
function settle(b, e, s, row, rec, tc, ff) {
  const r = settleBoard(e, s, gainMul(b, s.foe), rec, tc, row ? 0 : (ff || 1));
  if (r.win && s.foe.real && !s.foe.revenge) b.sw[s.foe.fid] = num(b.sw[s.foe.fid]) + 1;
  // vàng: thắng / thua đánh xong; BỎ loạt (ff=1) không có vàng an ủi (giống người bị quét khi offline)
  const gold = r.win ? RW.gold(true) : (row ? RW.gold(false) : 0);
  if (gold > 0) S.grantActive([{ type: 3, item_id: 0, amount: gold }]);
  const sr = s.n > 1 ? [num(s.n), num(s.g), num(s.w), num(s.l)] : null;
  if (row) { row.delta = r.delta; row.rp = e.rp; row.bounty = r.bounty; }
  else {   // bỏ / treo loạt / địch rời: một dòng chốt không biên bản
    b.hist.unshift({ id: nextNoteId(), t: Math.floor(Date.now() / 1000), as_def: 0, win: r.win, delta: r.delta, rp: e.rp, foe: s.nf,
      revenge: s.foe.revenge ? 1 : 0, bounty: r.bounty, rec: 0, seen: 0, ser: sr, sid: num(s.id), ff: ff || 1 });
    if (b.hist.length > HIST_MAX) b.hist.length = HIST_MAX;
  }
  if (b.ser && num(b.ser.id) === num(s.id)) b.ser = null;
  if (row) {   // phiếu Dự Đoán: đếm loạt ĐÁNH XONG trong tuần giải (bỏ/treo loạt không tính ⇒ không cày phiếu bằng bỏ loạt)
    const wk = cupWeek();
    if (!b.cupS || b.cupS.w !== wk) b.cupS = { w: wk, n: 0 };
    b.cupS.n = num(b.cupS.n) + 1;
  }
  b.fseq = num(b.fseq) + 1;
  b.foes = pickFoes(b, e, hash(myPid() * 131 + b.fseq) + Date.now() % 1000);
  flush();
  return Object.assign(r, { gold });
}
// Phần chốt trên BẢNG (không đụng túi/state người chơi ⇒ dùng được cả từ tick cho người offline):
// RP + chuỗi + truy nã bên công, RP/thống kê bên thủ + dòng "bị đánh" gửi bên thủ. gm = hệ số gainMul (chỉ dùng khi thắng).
function settleBoard(e, s, gm, rec, tc, ff) {
  const foe = s.foe, isWin = num(s.w) > num(s.l), sweep = isWin && s.n > 1 && num(s.l) === 0 ? 1 : 0;
  const rp0 = num(e.rp), peak0 = num(e.peak), foeRp = num(foe.rp);
  const x = foe.real ? board.entries[foe.fid] : null;
  const bounty = isWin && x ? bountyOf(x) : 0;   // tính TRƯỚC khi cắt chuỗi bên thủ
  let delta;
  if (isWin) {
    const bonus = streakBonus(num(e.streak));
    const mul = (foe.revenge ? D.elo.revenge_mul : 1) * num(gm) * (sweep ? 1 + Math.max(0, T("ranked.ser_sweep", 0.2)) : 1);
    delta = Math.max(1, Math.round(winGain(rp0, foeRp) * mul)) + bonus + bounty;
    e.streak = num(e.streak) + 1; e.w = num(e.w) + 1; e.ms = Math.max(num(e.ms), e.streak);
    if (bounty) e.bk = num(e.bk) + 1;
    if (foe.real || foe.pf) e.rw = num(e.rw) + 1;   // J490b: pf = Ảnh Phân Thân thay người thật vì cả khoảng RP lệch lực
  } else {
    delta = -Math.min(lossCost(rp0, foeRp), Math.max(0, rp0 - floorOf(peak0)));
    e.streak = 0; e.l = num(e.l) + 1;
  }
  e.rp = Math.max(floorOf(peak0), rp0 + delta);
  delta = e.rp - rp0;
  e.peak = Math.max(peak0, e.rp);
  e.ser = null;
  touch(e.pid);
  // Bên thủ người thật: ½ phần RP, trần ngày, sàn bậc.
  let defDelta = 0;
  if (x) {
    dailyDef(x);
    const xr = num(x.rp);
    if (isWin) {
      const want = Math.round(Math.abs(winGain(rp0, foeRp)) * D.elo.def_share);
      defDelta = -Math.min(want, Math.max(0, D.elo.def_loss_cap - num(x.dl)), Math.max(0, xr - floorOf(num(x.peak))));
      x.dl = num(x.dl) - defDelta;
    } else {
      const want = Math.round(lossCost(rp0, foeRp) * D.elo.def_share);
      defDelta = Math.min(want, Math.max(0, D.elo.def_gain_cap - num(x.dg)));
      x.dg = num(x.dg) + defDelta;
    }
    x.rp = xr + defDelta;
    if (isWin && bounty) x.streak = 0;   // bị hạ ⇒ mất lệnh truy nã
    x.dn = num(x.dn) + 1; if (!isWin) x.dw = num(x.dw) + 1;   // thống kê thủ (danh hiệu Bức Tường Thép)
    x.peak = Math.max(num(x.peak), x.rp);
    touch(x.pid);
    const sr = s.n > 1 ? [num(s.n), num(s.g), num(s.w), num(s.l)] : null;
    const meFoe = { pid: num(e.pid), real: 1, name: e.name, lv: num(e.lv), icon: num(e.icon), frame: num(e.frame), server_id: num(e.sid), rp: rp0 };
    const did = nextNoteId();
    const drow = { id: did, t: Math.floor(Date.now() / 1000), as_def: 1, win: isWin ? 0 : 1, delta: defDelta, rp: x.rp, foe: meFoe, bounty, rec: rec ? 1 : 0, seen: 0,
      ac: tc ? num(tc.atk.card) : 0, dc: tc ? num(tc.def.card) : 0 };   // bên thủ biết bị lật bài gì ⇒ đổi thẻ
    if (sr) { drow.ser = [sr[0], sr[1], sr[3], sr[2]]; if (ff) drow.ff = ff; }   // tỉ số theo góc bên thủ
    if (rec) {   // biên bản nằm ở kho replay của SERVER bên thủ (liên server) để họ "Xem lại" được
      const prevSid = global.__server_id;
      try { global.__server_id = num(x.sid) || prevSid; REPLAY.put(did, { atk_id: num(e.pid), def_id: num(x.pid) }, rec); } catch (err) { /* bỏ */ }
      finally { global.__server_id = prevSid; }
    }
    try { require("./pending_edits").push(num(x.pid), { type: "rankdef", season: num(s.season), row: drow }, "RankedFight"); } catch (err) { /* bỏ */ }
  }
  LOG.log("settle", num(e.pid), { sid: num(s.id), n: num(s.n), g: num(s.g), w: num(s.w), l: num(s.l), win: isWin ? 1 : 0, sweep, ff: num(ff),
    rp0, rp: num(e.rp), d: delta, peak: num(e.peak), streak: num(e.streak), bounty, gm: isWin ? num(gm) : 0,
    foe: { fid: num(foe.fid), real: foe.real ? 1 : 0, rp: foeRp, rev: num(foe.revenge) }, def: x ? { pid: num(x.pid), rp: num(x.rp), d: defDelta, dl: num(x.dl), dg: num(x.dg) } : null });
  return { win: isWin ? 1 : 0, sweep, delta, defDelta, bounty, rp0, peak0 };
}

// Thống kê mùa: cá nhân (ninja tủ, săn truy nã, lấy yếu thắng mạnh) + META toàn bảng (cấm / chọn / thắng theo ninja).
function noteStats(st, e, b, isWin) {
  if (isWin && num(st.pd) > num(st.pa) * 1.1) e.up = num(e.up) + 1;
  const m = board.meta && num(board.meta.season) === num(board.season) ? board.meta : (board.meta = { season: num(board.season), n: 0, pick: {}, ban: {}, win: {} });
  m.n = num(m.n) + 1;
  for (const id of st.ids || []) {
    m.pick[id] = num(m.pick[id]) + 1; if (isWin) m.win[id] = num(m.win[id]) + 1;
    const u = Array.isArray(b.hu[id]) ? b.hu[id] : (b.hu[id] = [0, 0]); u[0] += 1; if (isWin) u[1] += 1;
  }
  for (const id of (st.card && st.card.bans) || []) m.ban[id] = num(m.ban[id]) + 1;
  const tc = st.card && st.card.tac;
  if (tc) {
    const dk = dayKey();
    if (!m.dc || m.dc.day !== dk) { m.dcy = m.dc ? m.dc.cnt : (m.dcy || {}); m.dc = { day: dk, cnt: {} }; }
    if (tc.def.card) m.dc.cnt[tc.def.card] = num(m.dc.cnt[tc.def.card]) + 1;
    m.bond = m.bond || {};
    for (const id of tc.atk.bonds || []) { const u = m.bond[id] || (m.bond[id] = [0, 0]); u[0] += 1; if (isWin) u[1] += 1; }
    for (const id of tc.def.bonds || []) { const u = m.bond[id] || (m.bond[id] = [0, 0]); u[0] += 1; if (!isWin) u[1] += 1; }
    if (isWin && num(tc.atk.dh) >= 2) e.dh = num(e.dh) + 1;   // danh hiệu Ngựa Ô: thắng với ≥2 ninja Ngựa Ô
  }
  metaDirty = true;
}
// Ninja "nóng" (được chọn nhiều nhất mùa) để chọn Ấn Phong Thủ; thiếu số liệu ⇒ thêm mọi ninja chơi được.
function hotIds() {
  const m = board.meta && num(board.meta.season) === num(board.season) ? board.meta : { pick: {} }, seen = {}, out = [];
  const push = (id) => { id = baseId(id); if (id && !seen[id] && heroCfg(id)) { seen[id] = 1; out.push(id); } };
  Object.keys(m.pick).sort((a, c) => num(m.pick[c]) - num(m.pick[a])).forEach(push);
  for (const h of (Array.isArray(S.CONFIG.hero) ? S.CONFIG.hero : Object.values(S.CONFIG.hero || {}))) if (num(h.id) >= 10010 && num(h.id) < 15000) push(h.id);
  return out.slice(0, 63);
}
function titlesOf(pid) { const t = board && board.titles; return (t && t.list && t.list[num(pid)]) || []; }
// RankedMeta: báo cáo meta liên server + hồ sơ của tôi + danh hiệu mùa trước.
function metaInfo() {
  rollover();
  const m = board.meta && num(board.meta.season) === num(board.season) ? board.meta : { n: 0, pick: {}, ban: {}, win: {} };
  const minN = T("ranked.meta_min", 20), n = Math.max(1, num(m.n));
  const top = (score, k) => Object.keys(m.pick).concat(Object.keys(m.ban)).filter((id, i, a) => a.indexOf(id) === i)
    .map((id) => ({ id, v: score(id) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v || num(a.id) - num(b.id)).slice(0, k);
  const b = bag();
  const e = myEntry(true);
  const fav = Object.keys(b.hu).map((id) => ({ hero_id: num(id), n: num(b.hu[id][0]), w: num(b.hu[id][1]) })).sort((a, c) => c.n - a.n || c.w - a.w).slice(0, 3);
  const t = board.titles;
  const holders = [];
  if (t && t.list) for (const pid of Object.keys(t.list)) for (const id of t.list[pid]) {
    const x = board.entries[pid];
    holders.push({ t: id, name: TITLES[id], pid: num(pid), who: x ? x.name || "Nhẫn giả" : "Nhẫn giả", server_id: x ? num(x.sid) : 0 });
  }
  holders.sort((a, c) => a.t - c.t);
  return {
    n: num(m.n), min_n: minN,
    ban: top((id) => num(m.ban[id]), 5).map((x) => ({ hero_id: num(x.id), n: x.v, pct: Math.round(x.v * 100 / n) })),
    pick: top((id) => num(m.pick[id]), 5).map((x) => ({ hero_id: num(x.id), n: x.v, pct: Math.round(x.v * 100 / n) })),
    win: top((id) => (num(m.pick[id]) >= minN ? num(m.win[id]) / num(m.pick[id]) : 0), 5).map((x) => ({ hero_id: num(x.id), n: num(m.pick[x.id]), pct: Math.round(x.v * 100) })),
    me: { w: num(e.w), l: num(e.l), dw: num(e.dw), dn: num(e.dn), bk: num(e.bk), up: num(e.up), dh: num(e.dh), ms: Math.max(num(e.ms), num(e.streak)), fav },
    // % lá thủ của HÔM QUA, gộp cả server (không bao giờ theo từng người)
    dcard: (() => { const c = (m.dc && m.dc.day !== dayKey() ? m.dc.cnt : m.dcy) || {}; const t = [1, 2, 3].reduce((s, k) => s + num(c[k]), 0);
      return t ? [1, 2, 3].map((k) => ({ id: k, pct: Math.round(num(c[k]) * 100 / t) })) : []; })(),
    bonds: Object.keys(m.bond || {}).map((id) => ({ id, n: m.bond[id][0], pct: Math.round(m.bond[id][1] * 100 / Math.max(1, m.bond[id][0])) }))
      .filter((x) => x.n >= 5).sort((a, c) => c.pct - a.pct || c.n - a.n).slice(0, 5),
    dh: dhIds(), focus: focusIds(),
    titles: { season: t ? num(t.season) : 0, holders, mine: titlesOf(myPid()), names: TITLES },
  };
}

// ---------------------------------------------------------------- nhịp phút
async function tick(nowMs) {
  await ensureLoaded();
  await RW.load();   // bảng quà admin (cache 60 s; admin lưu ⇒ NOTIFY nạp ngay)
  rollover(nowMs);
  LOG.prune(nowMs);
  serSweep(nowMs);   // loạt treo quá hạn của người đã thoát game ⇒ xử thua ngay (không chờ họ quay lại)
  await payout();
  try { await require("./ranked_cup").tick(nowMs); } catch (e) { console.log("[ranked_cup] nhịp lỗi: " + e.message); }
}
// Bên thủ (pending_edits "rankdef"): online áp ngay, offline áp lúc Login. Chỉ giữ nếu cùng mùa.
function applyDefNote(st, e) {
  const m = st.misc || (st.misc = {});
  const b = m[BAG] || (m[BAG] = {});
  if (e.ser_id && b.ser && num(b.ser.id) === num(e.ser_id)) b.ser = null;   // loạt đã bị quét xử thua (serSweep)
  if (num(b.season) && num(b.season) !== num(e.season)) return true;
  if (!Array.isArray(b.hist)) b.hist = [];
  b.hist.unshift(e.row);
  if (b.hist.length > HIST_MAX) b.hist.length = HIST_MAX;
  return true;
}

// Login (index.js, trong state người chơi, TRƯỚC mọi await): làm mới tên/avatar/đội thủ trên bảng nếu đã có thẻ.
function onLogin() {
  if (!board) return false;
  const pid = myPid(), e = board.entries[pid];
  if (!e) return false;
  const sig = (x) => JSON.stringify(x.def || []) + "|" + x.name + "|" + x.icon + "|" + x.lv + "|" + x.frame + "|" + x.bp;
  const before = sig(e);
  const a = me();
  e.name = String(a.team_name || e.name || ""); e.lv = num(a.team_lv) || num(e.lv) || 1;
  e.icon = num(a.icon) || num(e.icon) || 10010; e.frame = num(a.frame) || 0;
  const def = snapTeam(defIds(bag()));
  if (def.length) { e.def = def; e.fv = teamPower(def.slice(0, TEAM)); }
  e.bp = myBestPower();   // J490b: lực thật mới mỗi lần vào game — không để bp cũ (nuôi mạnh nhưng chưa mở Đấu Hạng) làm "trông yếu" khi bị ghép làm đội thủ
  if (sig(e) === before) return false;
  touch(pid); schedule();
  return true;
}

// Xoá nhân vật (account_delete.purgeLocal) / reset một server (admin_notify): gỡ khỏi bảng chung.
function purge(pid) {
  if (!board || !board.entries[num(pid)]) return false;
  delete board.entries[num(pid)];
  touch(pid);
  saveNow();
  return true;
}
function purgeServer(sid) {
  if (!board) return 0;
  let n = 0;
  for (const [pid, e] of Object.entries(board.entries)) if (num(e && e.sid) === num(sid)) { delete board.entries[pid]; touch(pid); n += 1; }
  if (n) saveNow();
  return n;
}

// MOCK_TEST (t462_fuzz): bất biến toàn bảng + túi người ONLINE. Trả danh sách vi phạm (rỗng = sạch).
function audit() {
  const bad = [];
  if (!board) return ["bảng chưa nạp"];
  for (const e of Object.values(board.entries)) {
    if (!e || !num(e.pid)) continue;
    const id = e.pid, rp = e.rp, pk = num(e.peak);
    if (!Number.isInteger(rp) || rp < 0) bad.push(id + ": rp lạ " + rp);
    else if (rp < floorOf(pk)) bad.push(id + ": rp " + rp + " < sàn " + floorOf(pk));
    if (pk < num(rp)) bad.push(id + ": peak " + pk + " < rp " + rp);
    for (const k of ["w", "l", "rw", "streak", "ms", "dl", "dg", "dn", "dw", "bk"]) if (num(e[k]) < 0) bad.push(id + ": " + k + " âm");
    if (num(e.dl) > D.elo.def_loss_cap || num(e.dg) > D.elo.def_gain_cap) bad.push(id + ": vượt trần thủ/ngày " + e.dl + "/" + e.dg);
    if (num(e.rw) > num(e.w)) bad.push(id + ": rw > w");
    const m = e.ser;
    if (m && (num(m.n) < 2 || num(m.w) >= serNeed(m.n) || num(m.l) >= serNeed(m.n) || num(m.season) !== num(board.season))) bad.push(id + ": gương loạt lạ " + JSON.stringify(m));
    const st = S.onlineState(id), b = st && st.misc && st.misc[BAG];
    if (!b) continue;
    const bs = b.ser && num(b.ser.n) > 1 && num(b.season) === num(board.season) ? b.ser : null;
    if (!!bs !== !!m || (bs && num(bs.id) !== num(m.id))) bad.push(id + ": loạt lệch túi/bảng " + (bs ? bs.id : "-") + " vs " + (m ? m.id : "-"));
    else if (bs && (num(bs.w) !== num(m.w) || num(bs.l) !== num(m.l) || num(bs.g) !== num(m.g))) bad.push(id + ": tỉ số lệch túi/bảng");
    if (num(b.free) < 0 || num(b.paid) < 0) bad.push(id + ": lượt âm " + b.free + "/" + b.paid);
  }
  return bad;
}
// MOCK_TEST: nạp đầy lượt người đang gọi (fuzz chạy dài).
function devFill() { const b = bag(); b.free = D.fights.stock_max; save(); return { ok: 1, free: b.free }; }

// Bọc lệnh: chờ nạp bảng lần đầu.
const whenReady = (fn) => (...a) => (ready() ? fn(...a)
  : { __async: ensureLoaded().catch(() => null), done: () => (ready() ? fn(...a) : E.invalid("Đấu Hạng đang khởi động — thử lại sau vài giây")) });

module.exports = {
  D, TIERS, PH_BASE, tierOf, divOf, tierLabel, floorOf, nextMark, prevMark, winGain, lossCost, expect, streakBonus, bountyOf, powerAt,
  seasonAt, seasonEndMs, seasonStartMs, ensureLoaded, flush, rollover, payout, tick, applyDefNote, applyUsd, grantUsd, dynText, mailPing, isBot, rwNames, seasonItems,
  board: () => board, _reset: () => { board = null; poolCache = { at: 0, list: [] }; },
  info: whenReady(info), opponents: whenReady(opponents), lineup: whenReady(lineup), buy: whenReady(buy), claim: whenReady(claim),
  boardInfo: whenReady(boardInfo), peek: whenReady(peek), history: whenReady(history), replay, draft: whenReady(draft), focusIds, foePool, myBans, banCount, banPick, foeDrawPool,
  startFight, applyFight, refund, ready, simPrep, phantomPool, scaleRecs, foeTeam, elOf, posOf, cardId, CARD_BEATS, purge, purgeServer, onLogin, phantomWant, gainMul, powFair, truePow, lastSeason,
  setCard: whenReady(setCard), metaInfo: whenReady(metaInfo), tactics, tacRules, elOf, posOf, resonance, elemNet, dailyCard, bondsOf, setSeal: whenReady(setSeal), dayRule,
  serQuit: whenReady(serQuit), serTick, serSweep, serN, myLock, foeTeam,
  // cho ranked_cup.js (Giải Đấu Hạng cuối tuần)
  cupWeek, gate, cardId, baseId, teamPower, heroBrief, cmpEntry, safeRp, minFights, topMinReal, hash, myPid, bag, T, whenReady,
  // dừng máy chủ (index.js shutdown): ghi ngay mọi thẻ đang chờ gộp 1,5 s ⇒ deploy không mất RP vừa chốt
  stop: () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; } return Promise.all([saveNow(), LOG.flush()]); },
  _touch: touch,   // test tải
  _audit: audit, _fill: devFill, _rankOf: rankOf,
};
