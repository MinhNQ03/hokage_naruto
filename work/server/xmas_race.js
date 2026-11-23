// J366 Đua Tuyết — BXH TUẦN của Lễ Hội Tuyết Trắng. ĐIỂM = số lượt quay vòng Giáng sinh trong tuần (T2→CN theo
// lb_period.js; bộ đếm theo người ở xmas.js misc.xmas.race[idx] = {n, at}). Hòa: ai đạt số lượt đó TRƯỚC (at nhỏ hơn).
// Tối thiểu data.race.min_spins (30) lượt mới có hạng. Quà hạng sửa ở admin (rank_rewards key `xmas_race`);
// hạng 1–3 thêm khung động 904 VĨNH VIỄN (misc.framesOwned, cùng đường lb_reward.mutateChar).
// Chốt quà: sổ server_state 'xmas_race' {paid:{idx:ts}} ghi TRƯỚC khi gửi thư (khởi động lại/tick chồng không phát hai lần);
// thư có khoá (character, params.kind) duy nhất làm lớp chặn thứ hai.
const S = require("./state");
const X = require("./xmas");
const PERIOD = require("./lb_period");
const RANKR = require("./rank_rewards");

const NAME = "xmas_race", MAIL_TYPE = 3, TTL_MS = 15000;
const num = (v) => Number(v) || 0;
const path = (idx, f) => ["misc", "xmas", "race", String(idx), f];
const SQL = `
  SELECT c.id, c.name, COALESCE((c.data#>>$2::text[])::int, 0) AS n, COALESCE((c.data#>>$3::text[])::bigint, 0) AS at
    FROM characters c
   WHERE c.server_id = $1 AND COALESCE((c.data#>>$2::text[])::int, 0) >= $4
   ORDER BY n DESC, at ASC, c.id ASC LIMIT 500`;

// Phần phụ thuộc ngoài (DB/thư/trao khung) gom một chỗ để test thay thế mà không cần DB.
const deps = {
  async board(serverId, idx) {
    const { pool } = require("./db/config");
    const toPg = (a) => "{" + a.join(",") + "}";
    const r = await pool.query(SQL, [serverId, toPg(path(idx, "n")), toPg(path(idx, "at")), X.raceMin()]);
    return r.rows.map((x) => ({ id: num(x.id), name: x.name || "", n: num(x.n), at: num(x.at) }));
  },
  async readPaid(serverId) {
    const { pool } = require("./db/config");
    const r = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [serverId, NAME]);
    return (r.rows[0] && r.rows[0].data && r.rows[0].data.paid) || {};
  },
  async writePaid(serverId, paid) {
    const { pool } = require("./db/config");
    await pool.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [serverId, NAME, JSON.stringify({ paid })]);
  },
  async mail(pid, kind, intro, attachments) {
    const MAIL = require("./mail_store");
    await MAIL.sendSystem(pid, { message_type: MAIL_TYPE, box_id: 0, attachments, params: { kind, intro }, title: "",
      body: "", send_name: "Hệ thống", source: "xmas_race" });
    const st = S.onlineState(pid);
    if (st) await MAIL.refresh(st).catch(() => {});
  },
  async grantFrame(pid, id) {
    return require("./lb_reward").mutateChar(pid, (o) => {
      o.misc = o.misc || {};
      if (!Array.isArray(o.misc.framesOwned)) o.misc.framesOwned = [];
      if (o.misc.framesOwned.indexOf(id) >= 0) return false;
      o.misc.framesOwned.push(id);
      return true;
    });
  },
  async loadRewards() { await RANKR.load().catch(() => null); },
};

// Quà hạng (ActiveItem cho thư/hiển thị: 1 vật phẩm, 3 vàng, 4 KC): bảng admin sửa ưu tiên, không có thì mặc định.
function rewardOf(rank) {
  let list = RANKR.rewardFor("xmas_race", rank);
  if (!list) { const row = RANKR.defaults("xmas_race").find((r) => rank >= r.rank_start && rank <= r.rank_end); list = row ? row.items : []; }
  return RANKR.mailItems(list);
}
function rewardTable() {
  const rows = RANKR.defaults("xmas_race").map((r) => ({ rank_start: r.rank_start, rank_end: r.rank_end }));
  const adm = RANKR.cfgNow().xmas_race;
  const src = Array.isArray(adm) && adm.length ? adm : rows;
  return src.map((r) => ({ rank_start: r.rank_start, rank_end: r.rank_end, items: rewardOf(r.rank_start) }));
}
const topN = () => num((X.DATA.race || {}).top_n) || 10;
const frameRanks = () => num((X.DATA.race || {}).frame_ranks) || 3;

// Xếp hạng (đã sắp bởi SQL; hàm thuần để test thứ tự/hòa/min): n lượt giảm dần, hòa ⇒ at nhỏ trước, rồi id.
function rankRows(rows, min) {
  return rows.filter((r) => num(r.n) >= (min === undefined ? X.raceMin() : min))
    .sort((a, b) => b.n - a.n || a.at - b.at || a.id - b.id).map((r, i) => Object.assign({ rank: i + 1 }, r));
}

const cache = new Map();
async function boardOf(serverId, idx, fresh) {
  const k = serverId + ":" + idx, hit = cache.get(k);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.rows;
  const rows = rankRows(await deps.board(serverId, idx));
  cache.set(k, { at: Date.now(), rows });
  return rows;
}
// Tuần hiển thị: tuần đang chạy; trước mùa ⇒ tuần đầu; sau mùa ⇒ tuần cuối.
function shownWeek() {
  const ws = X.raceWeeks(), cur = X.raceWeek();
  if (!ws.length) return null;
  if (cur) return cur;
  return Date.now() / 1000 < ws[0].start ? ws[0] : ws[ws.length - 1];
}
// Lệnh ĐỌC (không ghi state). Trả promise {…}; phase off ⇒ {phase:"off"}.
async function view(st) {
  const ph = X.phase();
  if (ph === "off") return { phase: "off" };
  const w = shownWeek();
  if (!w) return { phase: ph, weeks: [] };
  const x = X.bag(st, true), sid = num(st.server_id) || 1, pid = num(st.player && st.player.id);
  const rows = await boardOf(sid, w.idx);
  const mine = X.raceN(x, w.idx), hit = rows.find((r) => r.id === pid);
  return { phase: ph, now: Math.floor(Date.now() / 1000), idx: w.idx, key: w.key, start: w.start, end: w.end, min: X.raceMin(),
    rows: rows.slice(0, topN()).map((r) => ({ rank: r.rank, id: r.id, name: r.name, spins: r.n })),
    me: { spins: mine, rank: mine >= X.raceMin() ? (hit ? hit.rank : rows.filter((r) => r.n > mine).length + 1) : 0 },
    rewards: rewardTable(), frame_id: num((X.DATA.race || {}).frame_id), frame_ranks: frameRanks() };
}

// Chốt tuần đã hết (end ≤ now) chưa trả. Idempotent: sổ `paid` ghi TRƯỚC khi gửi thư.
const settling = new Map(), knownPaid = new Map();
async function settleServer(serverId, nowSecArg) {
  if (settling.has(serverId)) return settling.get(serverId);
  const p = (async () => {
    const now = nowSecArg === undefined ? Math.floor(Date.now() / 1000) : nowSecArg, done = [];
    const due = X.raceWeeks().filter((w) => w.end <= now);
    if (!due.length || X.phase() === "off") return done;
    const known = knownPaid.get(serverId);
    if (known && due.every((w) => known[w.idx])) return done;   // đã biết xong hết ⇒ khỏi đọc DB mỗi lần due
    let paid = await deps.readPaid(serverId);
    for (const w of due) {
      if (paid[w.idx]) continue;
      await deps.loadRewards();
      const top = (await boardOf(serverId, w.idx, true)).slice(0, topN());
      paid = Object.assign({}, paid, { [w.idx]: now });
      await deps.writePaid(serverId, paid);          // ghi sổ TRƯỚC (tick chồng/khởi động lại không phát hai lần)
      for (const r of top) {
        if (r.rank <= frameRanks()) await deps.grantFrame(r.id, num(X.DATA.race.frame_id));
        await deps.mail(r.id, "xmas_race_" + w.idx, "Chúc mừng! Bạn đạt TOP " + r.rank + " Đua Tuyết tuần " + w.key + " (" + r.n + " lượt quay)" +
          (r.rank <= frameRanks() ? " — kèm khung Băng Vương vĩnh viễn (vào Đổi khung để dùng)." : "."), rewardOf(r.rank));
      }
      done.push({ idx: w.idx, top: top.map((r) => r.id) });
    }
    knownPaid.set(serverId, paid);
    return done;
  })().finally(() => settling.delete(serverId));
  settling.set(serverId, p);
  return p;
}
async function due(st, nowSecArg) { return settleServer(num(st.server_id) || 1, nowSecArg ? Number(nowSecArg) : undefined); }

module.exports = { deps, knownPaid, rankRows, rewardOf, rewardTable, view, settleServer, due, boardOf, cache };
