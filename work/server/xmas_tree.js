// J425/J425b Cây Thông Ước Nguyện (V5) — logic DUY NHẤT của cây; handlers/zzz_xmas_tree.js chỉ gọi vào đây.
// Thiết kế: docs/design/xmas/V5_CAY_THONG.md §3 + §7 (chốt lần 2, đọc kinh tế prod 28/11). Nội dung: data/xmas_tree_2026.json.
// Trạng thái: misc.xmasTree (gắn mã mùa ⇒ mùa sau tự làm mới). Nước = bộ đếm server, không phải vật phẩm.
//
// Hai loại Nước (§7.2 mục 4):
//   · HOẠT ĐỘNG (login/quest/stamina/battle/help) — có trần/nguồn/ngày; cộng vào `active` ⇒ BXH + ngưỡng cộng đồng.
//   · MUA (kc/gold thang giá, pass = Vé Cây Thông) — chỉ đẩy cây cá nhân + Điểm Ước; KHÔNG vào BXH (ví to không leo top).
// Nguồn hoạt động được SUY RA từ bộ đếm ngày có sẵn (sync) thay vì móc vào từng lệnh ⇒ không cộng đôi, không sót:
//   login = có vào cây hôm nay · quest = số nhiệm vụ Mùa Đông đã nhận (misc.xmas.task.got) · stamina = dayCounts.sp_spent
//   (side_effects.advance ghi) · battle = Đấu trường + Tháp vô tận + Tranh bá + Cứ điểm (daily) + thắng/trợ giúp Huyết Nguyệt + Boss Guild.
const S = require("./state");
const T = require("./tunables");
const X = require("./xmas");
const DATA = require("./data/xmas_tree_2026.json");
const COMM = require("./xmas_comm");   // kho điểm chung server (server_state "xmas_comm"): khoá "tree" = Cây Làng, "help:<pid>:<ngày>" = lượt được tưới giúp

const num = (v) => Number(v) || 0;
const SEASON = DATA.season;
const ACTIVE = ["login", "quest", "stamina", "battle", "help", "helped"];   // help = mình tưới giúp, helped = được tưới giúp
const SOURCES = ACTIVE.concat(["pass"]);
const WATER_PER_TURN = 10;   // 1 lượt tưới = 10 Nước
const EXP_PER_TURN = 10;     // 1 lượt tưới = 10 EXP cây (trước cấp max)
const MAX_LV = () => Math.max(2, Math.floor(num(T.get("xmas_tree.level_max")) || 60));
const PITY = () => Math.max(2, Math.floor(num(T.get("xmas_tree.pity")) || 25));
const BASE = () => num(DATA.level_cost_base);

// Tổng EXP để đạt cấp L: cum(L) = Σ_{i=1}^{L-1} (base + i). base 1 ⇒ cấp 60 = 1.829 EXP (§7.2 mục 7).
const cum = (L) => (L - 1) * BASE() + ((L - 1) * L) / 2;
function level(xp) {
  let L = 1;
  while (L < MAX_LV() && num(xp) >= cum(L + 1)) L++;
  return L;
}
function stageOf(lv) {
  const ss = DATA.stages || [];
  return ss.find((s) => lv >= num(s.from) && lv <= num(s.to)) || ss[ss.length - 1] || { n: 1, name: "" };
}
// Bể quà theo giai đoạn — DÙNG CHUNG cho hiển thị và lúc quay (hiển thị == nhận).
const giftPool = (lv) => ((DATA.gift_pool || {})[String(stageOf(lv).n)] || []).filter((e) => !e.todo);

// Pha: off · teaser (trước ngày mở) · open · closed (sau xmas_tree.to). Ngày theo gameDay (05:00).
function phase(ms) {
  if (!num(T.get("xmas_tree.enabled"))) return "off";
  const from = num(T.get("xmas_tree.from")), to = num(T.get("xmas_tree.to"));
  if (!from || !to) return "off";
  const d = X.gameDay(ms);
  return d < from ? "teaser" : d <= to ? "open" : "closed";
}
const minLv = () => Math.max(0, Math.floor(num(T.get("xmas_tree.min_lv"))));
const lvOf = (st) => num(((st || {}).attr || {}).team_lv);
function lvLock(st) { const m = minLv(); return m > 0 && lvOf(st) < m ? m : 0; }
function denyOf(st) {
  const p = phase();
  if (p === "off" || p === "teaser") return "Cây Thông Ước Nguyện chưa mở";
  if (p === "closed") return "Cây Thông Ước Nguyện đã kết thúc";
  const m = lvLock(st);
  return m ? "Đạt cấp " + m + " để tham gia Cây Thông Ước Nguyện" : "";
}

const fresh = () => ({ season: SEASON, xp: 0, water: 0, wishPts: 0, active: 0, bought: 0, earnedDay: { d: 0, n: {} },
  buyDay: { d: 0, kc: 0, gold: 0 }, pass: 0, pity: 0, claimed: { ms: {}, pass: {}, village: {} }, helped: { d: 0, list: [] }, star: { w: "", n: {} }, flushed: 0, _lastReq: null });
function view(st) {
  const x = st && st.misc && st.misc.xmasTree;
  return x && x.season === SEASON ? x : fresh();
}
function bag(st) {
  st = st || S.getState();
  st.misc = st.misc || {};
  if (!st.misc.xmasTree || st.misc.xmasTree.season !== SEASON) st.misc.xmasTree = fresh();
  const x = st.misc.xmasTree;
  if (!x.claimed.pass) x.claimed.pass = {};
  if (!x.claimed.village) x.claimed.village = {};
  if (!x.buyDay) x.buyDay = { d: 0, kc: 0, gold: 0 };
  if (!x.star) x.star = { w: "", n: {} };
  x.active = num(x.active); x.bought = num(x.bought);
  return x;
}

const toRows = (rows) => (rows || []).map((r) => ({ type: num(r[0]), item_id: num(r[1]), amount: num(r[2]) }));
const isTodo = (rows) => (rows || []).some((r) => num(r[0]) === 1 && num(r[1]) === 0);
const tk = (k) => (k === "helped" ? "help" : k);   // được tưới giúp dùng chung hệ số/trần với tưới giúp (mỗi chiều trần riêng)
const capOf = (k) => (k === "pass" ? num(T.get("xmas_tree.pass_daily")) : num(T.get("xmas_tree.cap_" + tk(k))));
const wOf = (k) => (k === "pass" ? 1 : num(T.get("xmas_tree.w_" + tk(k))));
const sidOf = (st) => num((st && st.server_id) || ((st || {}).player || {}).server_id || global.__server_id) || 1;
function today(x) {
  const d = X.gameDay();
  if (x.earnedDay.d !== d) x.earnedDay = { d, n: {} };
  return x.earnedDay.n;
}

// Cộng Nước của một nguồn: n đơn vị × w, kẹp trần/nguồn/ngày. Trả số Nước thực cộng. Nguồn hoạt động ⇒ +active.
function addWater(st, source, n) {
  st = st || S.getState();
  n = Math.floor(num(n));
  if (n <= 0 || !SOURCES.includes(source)) return 0;
  if (phase() !== "open" || lvLock(st)) return 0;
  const w = wOf(source);
  if (w <= 0) return 0;
  const x = bag(st), got = today(x);
  const cap = capOf(source), used = num(got[source]);
  const room = cap < 0 ? Infinity : Math.max(0, cap - used);
  const units = Math.min(n, Math.floor(room / w));
  if (units <= 0) return 0;
  const add = units * w;
  x.water += add;
  got[source] = used + add;
  if (ACTIVE.includes(source)) { x.active += add; COMM.add("tree", add); }   // Cây Làng chỉ tính Nước hoạt động
  return add;
}

// Đơn vị hôm nay của các nguồn suy ra (đọc bộ đếm ngày có sẵn — xem đầu file).
function dayCount(st, key) {
  const sd = st.misc && st.misc.sideDaily;
  const ds = X.gameDay(), dstr = String(ds).slice(0, 4) + "-" + String(ds).slice(4, 6) + "-" + String(ds).slice(6, 8);
  return sd && sd.day === dstr ? num(((st.misc || {}).dayCounts || {})[key]) : 0;
}
function dailyProg(st, key) {
  const sd = st.misc && st.misc.sideDaily;
  const ds = X.gameDay(), dstr = String(ds).slice(0, 4) + "-" + String(ds).slice(4, 6) + "-" + String(ds).slice(6, 8);
  return sd && sd.day === dstr ? num((sd.progress || {})[key]) : 0;
}
function derivedUnits(st) {
  const xm = (st.misc || {}).xmas, d = X.gameDay();
  const quest = xm && xm.task && num(xm.task.day) === d ? (xm.task.got || []).length : 0;
  const bossWin = xm && xm.bossWin && num(xm.bossWin.day) === d ? num(xm.bossWin.n) : 0;
  const g = (st.misc || {}).guildBoss;
  const ds = String(d).slice(0, 4) + "-" + String(d).slice(4, 6) + "-" + String(d).slice(6, 8);
  const guild = g && g.day === ds ? num(g.fights) : 0;
  const battle = dailyProg(st, "8") + dailyProg(st, "20") + dailyProg(st, "11") + dailyProg(st, "16") + bossWin + dayCount(st, "coboss_help") + guild;
  const spPer = Math.max(1, num(T.get("xmas_tree.sp_per_water")) || 6);
  const helped = COMM.total("help:" + num((st.player || {}).id) + ":" + d);
  return { login: 1, quest, stamina: Math.floor(dayCount(st, "sp_spent") / spPer), battle, helped };
}
// Đồng bộ Nước suy ra + Nước Vé ngày + tự tưới cuối mùa. Gọi ở MỌI lệnh cây (kể cả Info). Idempotent trong ngày:
// mỗi nguồn chỉ cộng phần CHÊNH so với đã cộng (got[nguồn]) ⇒ gọi lại không cộng đôi.
function sync(st) {
  st = st || S.getState();
  const p = phase();
  if (p === "closed") return flushEnd(st);
  if (p !== "open" || lvLock(st)) return;
  const x = bag(st), got = today(x), u = derivedUnits(st);
  for (const k of Object.keys(u)) {
    const w = wOf(k);
    if (w <= 0) continue;
    const want = Math.floor(num(u[k])) * w;
    const owed = Math.floor((Math.min(want, capOf(k) < 0 ? Infinity : capOf(k)) - num(got[k])) / w);
    if (owed > 0) addWater(st, k, owed);
  }
  if (x.pass && num(got.pass) < capOf("pass")) addWater(st, "pass", capOf("pass") - num(got.pass));
}
// Hết mùa (§7.2 mục 8 + §6.4 mục 7): một lần/người — tự tưới hết Nước tồn, rồi tự nhận MỌI mốc đã đạt mà chưa bấm
// (mốc thường, nhánh Vé, Cây Làng; mốc chọn quà ⇒ phương án đầu). Không để người chơi mất quà vì quên bấm.
function flushEnd(st) {
  const x = st && st.misc && st.misc.xmasTree;
  if (!x || x.season !== SEASON || x.flushed) return;
  const pid = (st.player || {}).id, out = [];
  if (num(x.water) >= WATER_PER_TURN) {
    const turns = Math.floor(x.water / WATER_PER_TURN);
    const r = doWater(st, x, turns);
    out.push("tưới " + turns + " lượt");
    out.push(JSON.stringify(r.got).slice(0, 160));
  }
  const lv = level(x.xp), auto = [];
  const take = (list, book, isPass) => {
    if (isPass && !x.pass) return;
    for (const m of list) {
      if (lv < num(m.lv) || book[m.lv]) continue;
      const rows = m.choose ? m.choose[0].rows : (m.rewards || []);
      if (isTodo(rows)) continue;
      book[m.lv] = 1;
      S.grantActive(toRows(rows).filter((r) => r.amount > 0));
      grantFrame(st, m.frame);
      auto.push((isPass ? "vé" : "mốc") + m.lv);
    }
  };
  if (!x.claimed.pass) x.claimed.pass = {};
  if (!x.claimed.village) x.claimed.village = {};
  take(DATA.milestones || [], x.claimed.ms, false);
  take(DATA.pass_track || [], x.claimed.pass, true);
  const total = COMM.total("tree");
  if (!x.claimed.village) x.claimed.village = {};
  villageList().forEach((m, i) => {
    if (x.claimed.village[i + 1] || total < num(m.target) || num(x.active) < num(m.min_active)) return;
    x.claimed.village[i + 1] = 1;
    S.grantActive(toRows(m.rewards).filter((r) => r.amount > 0));
    auto.push("làng" + (i + 1));
  });
  x.flushed = 1;
  console.log("[xmastree] cuối mùa pid=" + pid + " " + out.join(" ") + " tự nhận: " + (auto.join(",") || "-"));
  settleRank(sidOf(st));
}

// Quà BXH cuối mùa (top theo Nước HOẠT ĐỘNG) gửi THƯ một lần/server. Sổ "rankpaid" (COMM) ghi TRƯỚC khi gửi.
const settling = new Map();
function rankReward(rank) {
  const row = ((DATA.rank || {}).rewards || []).find((r) => rank >= num(r.from) && rank <= num(r.to));
  return row || null;
}
async function topActive(sid) {
  const { pool } = require("./db/config");
  const r = await pool.query(
    "SELECT id, name, COALESCE((data->'misc'->'xmasTree'->>'active')::int,0) AS a FROM characters " +
    "WHERE server_id = $1 AND data->'misc'->'xmasTree'->>'season' = $2 ORDER BY a DESC, id ASC LIMIT 100", [sid, SEASON]);
  const rows = r.rows.map((q) => ({ pid: num(q.id), name: q.name, active: num(q.a) }));
  for (const q of rows) { const on = S.onlineState && S.onlineState(q.pid); if (on) q.active = view(on).active; }
  return rows.filter((q) => q.active >= num((DATA.rank || {}).min_active)).sort((a, b) => b.active - a.active || a.pid - b.pid);
}
const deps = { topActive, async mail(pid, intro, rows) {
  const MAIL = require("./mail_store"), RANKR = require("./rank_rewards");
  await MAIL.sendSystem(pid, { message_type: 1, box_id: 0, attachments: RANKR.mailItems(rows.map((r) => ({ type: r[0], item_id: r[1], amount: r[2] }))),
    params: { kind: "xmas_tree_rank", intro }, title: "", body: "", send_name: "Hệ thống", source: "xmas_tree" });
  const on = S.onlineState && S.onlineState(pid);
  if (on) await MAIL.refresh(on).catch(() => {});
}, async frame(pid, id) {
  return require("./lb_reward").mutateChar(pid, (o) => {
    o.misc = o.misc || {};
    if (!Array.isArray(o.misc.framesOwned)) o.misc.framesOwned = [];
    if (o.misc.framesOwned.indexOf(id) >= 0) return false;
    o.misc.framesOwned.push(id); return true;
  });
} };
function settleRank(sid) {
  if (phase() !== "closed" || settling.has(sid)) return settling.get(sid) || null;
  const p = (async () => {
    await COMM.ensureLoaded(sid);
    if (COMM.total("rankpaid") > 0) return [];
    COMM.add("rankpaid", 1);
    await COMM.idle();
    const top = (await deps.topActive(sid)).slice(0, num((DATA.rank || {}).top_n) || 10);
    const paid = [];
    for (let i = 0; i < top.length; i++) {
      const rk = i + 1, rw = rankReward(rk);
      if (!rw) continue;
      if (rw.frame) await deps.frame(top[i].pid, num(rw.frame)).catch((e) => console.log("[xmastree] khung BXH lỗi " + e.message));
      await deps.mail(top[i].pid, "Chúc mừng! Bạn đạt TOP " + rk + " Người Ước Nguyện (Cây Thông, " + top[i].active + " Nước góp)" +
        (rw.frame ? " — kèm khung động vĩnh viễn." : "."), rw.rows || []);
      paid.push(top[i].pid);
    }
    console.log("[xmastree] trả quà BXH server " + sid + ": " + paid.join(","));
    return paid;
  })().catch((e) => { console.log("[xmastree] trả quà BXH lỗi: " + (e && e.message)); return []; }).finally(() => settling.delete(sid));
  settling.set(sid, p);
  return p;
}

// Quay một lượt bể quà. forced = bảo hiểm.
function drawGift(lv, forced) {
  const pool = giftPool(lv);
  const cand = forced ? pool.filter((e) => e.rare) : pool;
  const list = cand.length ? cand : pool;
  const total = list.reduce((a, e) => a + num(e.w), 0);
  if (!list.length || total <= 0) return null;
  let r = Math.random() * total;
  for (const e of list) { r -= num(e.w); if (r < 0) return e; }
  return list[list.length - 1];
}
function doWater(st, x, want) {
  const lvBefore = level(x.xp);
  x.water -= want * WATER_PER_TURN;
  const picked = {};
  for (let i = 0; i < want; i++) {
    if (level(x.xp) < MAX_LV()) x.xp += EXP_PER_TURN;
    else x.wishPts += 1;   // sau cấp max: 1 lượt = 1 Điểm Ước (đổi ở Hái Sao)
    const e = drawGift(level(x.xp), x.pity + 1 >= PITY());
    if (!e) continue;
    x.pity = e.rare ? 0 : x.pity + 1;
    const key = e.type + ":" + e.id;
    picked[key] = picked[key] || { type: e.type, id: e.id, amount: 0 };
    picked[key].amount += num(e.amount);
  }
  const got = toRows(Object.values(picked).map((p) => [p.type, p.id, p.amount])).filter((r) => r.amount > 0);
  S.grantActive(got);
  return { got, levelUps: level(x.xp) - lvBefore, lv: level(x.xp), spent: want * WATER_PER_TURN };
}

// Tưới count lượt ("max"/-1 = theo Nước hiện có). reqId: gửi lại cùng reqId ⇒ trả kết quả cũ, không trừ lần 2.
function water(st, count, reqId) {
  st = st || S.getState();
  const deny = denyOf(st);
  if (deny) return { err: deny };
  sync(st);
  const x = bag(st);
  const rid = reqId === undefined || reqId === null || reqId === "" ? "" : String(reqId);
  if (rid && x._lastReq && x._lastReq.id === rid) return JSON.parse(JSON.stringify(x._lastReq.res));
  const want = (count === "max" || num(count) === -1) ? Math.floor(x.water / WATER_PER_TURN) : Math.floor(num(count));
  if (want < 1) return { err: "Chưa đủ Nước Tuyết để tưới" };
  if (want > 100) return { err: "Tối đa 100 lượt mỗi lần tưới" };
  if (x.water < want * WATER_PER_TURN) return { err: "Không đủ Nước Tuyết (cần " + want * WATER_PER_TURN + ")" };
  const res = doWater(st, x, want);
  if (rid) x._lastReq = { id: rid, res: JSON.parse(JSON.stringify(res)) };
  console.log("[xmastree] tưới pid=" + ((st.player || {}).id) + " lượt=" + want + " cấp=" + res.lv + " nước còn=" + x.water);
  return res;
}

// Mua Nước bằng KC (kind "kc", trừ attr.stone) hoặc vàng ("gold", attr.gold): giá lượt thứ i trong ngày = ladder[i].
function ladderOf(kind) { return (DATA[kind === "gold" ? "gold_ladder" : "kc_ladder"] || []).map(num); }
function buyCost(kind, used, n) {
  const L = ladderOf(kind);
  let c = 0;
  for (let i = used; i < used + n; i++) c += L[i];
  return c;
}
function buyWater(st, kind, count) {
  st = st || S.getState();
  const deny = denyOf(st);
  if (deny) return { err: deny };
  if (!num(T.get("xmas_tree.buy_enabled"))) return { err: "Chưa mở mua Nước" };
  if (kind !== "kc" && kind !== "gold") return { err: "Loại mua không hợp lệ" };
  sync(st);
  const x = bag(st), d = X.gameDay();
  if (x.buyDay.d !== d) x.buyDay = { d, kc: 0, gold: 0 };
  const L = ladderOf(kind), used = num(x.buyDay[kind]);
  const n = Math.floor(num(count)) || 1;
  if (n < 1) return { err: "Số lượt không hợp lệ" };
  if (used + n > L.length) return { err: "Hôm nay đã mua tối đa " + L.length + " lượt bằng " + (kind === "kc" ? "KC" : "vàng") + " (còn " + Math.max(0, L.length - used) + ")" };
  const cost = buyCost(kind, used, n);
  const field = kind === "kc" ? "stone" : "gold";
  if (num(st.attr[field]) < cost) return { err: "Không đủ " + (kind === "kc" ? "Kim cương" : "Vàng") + " (cần " + cost.toLocaleString("vi-VN") + ")" };
  st.attr[field] = num(st.attr[field]) - cost;
  x.buyDay[kind] = used + n;
  x.water += n * WATER_PER_TURN;
  x.bought += n * WATER_PER_TURN;
  console.log("[xmastree] mua pid=" + ((st.player || {}).id) + " " + kind + " lượt=" + n + " giá=" + cost + " (lượt " + (used + 1) + "-" + (used + n) + " hôm nay)");
  return { got: [], spentKind: kind, spent: cost };
}

// Vé Cây Thông: gọi từ xmas.notePack khi đơn gói tree_pass thành công (đã trừ ví ở wallet.js).
function grantPass(st) {
  st = st || S.getState();
  const x = bag(st);
  if (x.pass) return false;
  x.pass = 1;
  console.log("[xmastree] Vé Cây Thông pid=" + ((st.player || {}).id));
  sync(st);
  return true;
}
const passDeny = (st) => (x0 => (x0.pass ? "Đã có Vé Cây Thông" : ""))(view(st)) || denyOf(st);

// Nhận mốc: kind "ms" (mốc thường) hoặc "pass" (nhánh Vé, truy lĩnh mọi mốc đã qua).
function claimMilestone(st, lv, choice, kind) {
  st = st || S.getState();
  const deny = denyOf(st);
  if (deny) return { err: deny };
  sync(st);
  const x = bag(st), isPass = kind === "pass";
  if (kind === "village") return claimVillage(st, x, lv);
  const list = isPass ? DATA.pass_track || [] : DATA.milestones || [];
  const m = list.find((q) => num(q.lv) === num(lv));
  if (!m) return { err: "Không có mốc " + num(lv) };
  if (isPass && !x.pass) return { err: "Cần Vé Cây Thông để nhận nhánh này" };
  if (level(x.xp) < num(m.lv)) return { err: "Chưa đạt cấp " + m.lv };
  const book = isPass ? x.claimed.pass : x.claimed.ms;
  if (book[m.lv]) return { err: "Mốc " + m.lv + " đã nhận" };
  let rows = m.rewards || [];
  if (m.choose) {
    const i = choice === undefined || choice === null || choice === "" ? -1 : Math.floor(num(choice));
    if (i < 0 || i >= m.choose.length) return { err: "Chọn 1 trong " + m.choose.length + " phần quà" };
    rows = m.choose[i].rows;
  }
  if (isTodo(rows)) return { err: "Mốc " + m.lv + " chưa cấu hình vật phẩm" };
  book[m.lv] = 1;
  const got = toRows(rows).filter((r) => r.amount > 0);
  S.grantActive(got);
  const fr = grantFrame(st, m.frame);
  console.log("[xmastree] nhận " + (isPass ? "vé" : "mốc") + " " + m.lv + " pid=" + ((st.player || {}).id) + (fr ? " khung " + fr : ""));
  return { got, frame: fr };
}
// Khung động vĩnh viễn (misc.framesOwned, cùng kho lb_reward/xmas_race). Client chỉ vẽ khung có trong LbReward.CFG ⇒
// cấp trước khi có ảnh là an toàn (chưa hiện, không lỗi). Trả id nếu vừa cấp.
function grantFrame(st, id) {
  id = num(id);
  if (!id) return 0;
  st.misc = st.misc || {};
  if (!Array.isArray(st.misc.framesOwned)) st.misc.framesOwned = [];
  if (st.misc.framesOwned.indexOf(id) >= 0) return 0;
  st.misc.framesOwned.push(id);
  if (S.syncFrameIds) S.syncFrameIds(st);
  return id;
}

// ---------------- Cây Làng (cộng đồng theo server) ----------------
// Tổng Nước HOẠT ĐỘNG cả server (COMM "tree") ⇒ mốc; nhận mốc cần chính mình đã góp ≥ min_active (chống ăn theo).
const villageList = () => ((DATA.village || {}).milestones || []);
function villageRow(x, i, total) {
  const m = villageList()[i];
  const mine = num(x.active), ok = total >= num(m.target) && mine >= num(m.min_active);
  return { idx: i + 1, target: num(m.target), min_active: num(m.min_active), rewards: toRows(m.rewards),
    claimed: !!(x.claimed.village || {})[i + 1], reached: total >= num(m.target), can: ok && !(x.claimed.village || {})[i + 1] };
}
function claimVillage(st, x, idx) {
  const i = Math.floor(num(idx)) - 1, list = villageList();
  if (i < 0 || i >= list.length) return { err: "Không có mốc Cây Làng " + num(idx) };
  if (!x.claimed.village) x.claimed.village = {};
  if (x.claimed.village[i + 1]) return { err: "Mốc Cây Làng " + (i + 1) + " đã nhận" };
  const total = COMM.total("tree"), m = list[i];
  if (total < num(m.target)) return { err: "Cả server chưa đạt mốc (" + total + "/" + m.target + " Nước)" };
  if (num(x.active) < num(m.min_active)) return { err: "Cần tự góp ít nhất " + m.min_active + " Nước hoạt động (bạn mới góp " + num(x.active) + ")" };
  x.claimed.village[i + 1] = 1;
  const got = toRows(m.rewards).filter((r) => r.amount > 0);
  S.grantActive(got);
  console.log("[xmastree] Cây Làng mốc " + (i + 1) + " pid=" + ((st.player || {}).id) + " tổng=" + total);
  return { got };
}

// ---------------- Tưới giúp (cùng bang; game CHƯA có hệ bạn bè) ----------------
// Mình +1 (help, trần cap_help) và người kia +1 (helped, cộng qua COMM ⇒ offline vẫn nhận khi mở cây). Mỗi cặp 1 lần/ngày.
function guildMates(st) {
  let G = null; try { G = require("./guild_store"); } catch (e) { return null; }
  const me = num((st.player || {}).id), ent = G.entryOf(me);
  if (!ent || !ent.guild) return null;
  return { G, guild: ent.guild, me };
}
// J439: lịch sử "ai đã tưới giúp mình" — COMM khoá hb:<nhận>:<ngày>:<người tưới>, giữ HB_DAYS ngày gần nhất (người nhận offline vẫn thấy).
const HB_DAYS = 7, HB_MAX = 60;
const dayShift = (d, n) => { const t = new Date(Math.floor(d / 10000), Math.floor(d / 100) % 100 - 1, d % 100 + n); return t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate(); };
function helpedBy(st, gm) {
  const me = num((st.player || {}).id), mems = (gm && gm.guild.members) || {};
  return COMM.keys("hb:" + me + ":").map((k) => { const a = k.split(":"); return { d: num(a[2]), pid: num(a[3]) }; })
    .filter((r) => r.d && r.pid).sort((a, b) => b.d - a.d || a.pid - b.pid).slice(0, HB_MAX).map((r) => {
      const on = S.onlineState && S.onlineState(r.pid), m = mems[r.pid] || {};
      return { pid: r.pid, d: r.d, name: m.name || (on && on.attr && on.attr.team_name) || COMM.nameOf(r.pid) || ("Ninja #" + r.pid) };
    });
}
function helpView(st) {
  const gm = guildMates(st);
  if (!gm) return { guild: 0, list: [], by: helpedBy(st, null), today: X.gameDay() };
  const x = view(st), d = X.gameDay(), done = x.helped && x.helped.d === d ? x.helped.list : [];
  const list = Object.keys(gm.guild.members || {}).map(Number).filter((id) => id !== gm.me).map((id) => {
    const m = gm.guild.members[id] || {};
    return { pid: id, name: m.name || ("#" + id), lv: num(m.level), helped: done.indexOf(id) >= 0, ok: num(m.level) >= minLv() };
  });
  return { guild: num(gm.guild.id), list, by: helpedBy(st, gm), today: d };
}
function help(st, target) {
  st = st || S.getState();
  const deny = denyOf(st);
  if (deny) return { err: deny };
  sync(st);
  const t = num(target), gm = guildMates(st);
  if (!gm) return { err: "Vào bang hội để tưới giúp thành viên cùng bang" };
  if (!t || t === gm.me) return { err: "Chọn một thành viên khác để tưới giúp" };
  const mem = (gm.guild.members || {})[t];
  if (!mem) return { err: "Chỉ tưới giúp được thành viên CÙNG bang" };
  const on = S.onlineState && S.onlineState(t);
  const tLv = on ? lvOf(on) : num(mem.level);
  if (minLv() && tLv < minLv()) return { err: "Thành viên này chưa đạt cấp " + minLv() };
  const x = bag(st), d = X.gameDay();
  if (!x.helped || x.helped.d !== d) x.helped = { d, list: [] };
  if (x.helped.list.indexOf(t) >= 0) return { err: "Hôm nay bạn đã tưới giúp " + (mem.name || "người này") + " rồi" };
  const got = addWater(st, "help", 1);
  if (got <= 0) return { err: "Hôm nay đã tưới giúp đủ " + capOf("help") + " lượt" };
  x.helped.list.push(t);
  COMM.add("help:" + t + ":" + d, 1);
  COMM.add("hb:" + t + ":" + d + ":" + gm.me, 1);
  COMM.setName(gm.me, ((gm.guild.members || {})[gm.me] || {}).name || ((st.attr || {}).team_name));
  const cut = dayShift(d, -HB_DAYS);
  COMM.drop((k) => k.indexOf("hb:") === 0 && num(k.split(":")[2]) < cut);
  if (on && on !== st) { try { sync(on); } catch (e) { /* người kia nhận ở lần mở cây kế */ } }
  console.log("[xmastree] tưới giúp " + gm.me + " → " + t + " ngày " + d);
  return { got: [], helpedName: mem.name || "" };
}

// Hái Sao Ước: đổi Điểm Ước, trần mỗi món theo TUẦN game (X.weekKey).
function starLeft(x, it) {
  const w = String(X.weekKey());
  const n = x.star && x.star.w === w ? num(x.star.n[it.id]) : 0;
  return Math.max(0, num(it.week) - n);
}
function exchange(st, id, count) {
  st = st || S.getState();
  const deny = denyOf(st);
  if (deny) return { err: deny };
  sync(st);
  const x = bag(st), it = (DATA.star_shop || []).find((r) => num(r.id) === num(id));
  if (!it) return { err: "Món đổi không tồn tại" };
  const n = Math.max(1, Math.floor(num(count)) || 1);
  if (starLeft(x, it) < n) return { err: "Tuần này chỉ còn đổi được " + starLeft(x, it) + " lần " + it.name };
  const cost = num(it.cost) * n;
  if (x.wishPts < cost) return { err: "Không đủ Điểm Ước (cần " + cost + ")" };
  const w = String(X.weekKey());
  if (x.star.w !== w) x.star = { w, n: {} };
  x.wishPts -= cost;
  x.star.n[it.id] = num(x.star.n[it.id]) + n;
  const got = toRows(it.rows.map((r) => [r[0], r[1], num(r[2]) * n]));
  S.grantActive(got);
  console.log("[xmastree] hái sao pid=" + ((st.player || {}).id) + " món=" + it.id + " x" + n + " điểm còn=" + x.wishPts);
  return { got };
}

// Trạng thái để client vẽ.
function info(st) {
  st = st || S.getState();
  sync(st);
  const x = view(st), lv = level(x.xp), mx = MAX_LV(), d = X.gameDay();
  const got = x.earnedDay && x.earnedDay.d === d ? x.earnedDay.n : {};
  const bd = x.buyDay && x.buyDay.d === d ? x.buyDay : { kc: 0, gold: 0 };
  const sg = stageOf(lv);
  const msView = (list, book) => list.map((m) => ({
    lv: m.lv, name: m.name || "", reached: lv >= num(m.lv), claimed: !!(book || {})[m.lv], cosmetic: m.cosmetic || "",
    rewards: toRows(m.rewards), choose: m.choose ? m.choose.map((o) => ({ name: o.name, rewards: toRows(o.rows) })) : null,
  }));
  const buyView = (kind) => { const L = ladderOf(kind), u = num(bd[kind]); return { used: u, max: L.length, next: u < L.length ? L[u] : 0, ladder: L }; };
  return {
    phase: phase(), from: num(T.get("xmas_tree.from")), to: num(T.get("xmas_tree.to")),
    deny: denyOf(st), lvLock: lvLock(st),
    level: lv, maxLevel: mx, xp: x.xp, xpCum: cum(lv), xpNext: lv < mx ? cum(lv + 1) - x.xp : 0,
    stage: sg.n, stageName: sg.name, stages: DATA.stages,
    water: x.water, waterPerTurn: WATER_PER_TURN, wishPts: x.wishPts, active: x.active, pity: x.pity, pityMax: PITY(),
    pass: !!x.pass, passGoods: num(DATA.pass_goods_id), passDaily: capOf("pass"),
    milestones: msView(DATA.milestones || [], x.claimed.ms),
    passTrack: msView(DATA.pass_track || [], x.claimed.pass),
    giftPool: giftPool(lv).map((e) => ({ type: num(e.type), item_id: num(e.id), amount: num(e.amount), w: num(e.w), rare: !!e.rare, name: e.name || "" })),
    sources: SOURCES.map((k) => ({ key: k, w: wOf(k), cap: capOf(k), got: num(got[k]), active: ACTIVE.includes(k) })),
    buy: { enabled: !!num(T.get("xmas_tree.buy_enabled")), kc: buyView("kc"), gold: buyView("gold") },
    village: { total: COMM.total("tree"), mine: x.active, milestones: villageList().map((m, i) => villageRow(x, i, COMM.total("tree"))) },
    help: Object.assign({ cap: capOf("help"), given: num(got.help), received: num(got.helped) }, helpView(st)),
    rankRewards: ((DATA.rank || {}).rewards || []).map((r) => ({ from: num(r.from), to: num(r.to), rewards: toRows(r.rows), frame: num(r.frame) })),
    starShop: (DATA.star_shop || []).map((it) => ({ id: it.id, name: it.name, cost: num(it.cost), week: num(it.week), left: starLeft(x, it), rewards: toRows(it.rows) })),
  };
}

// J425d: chấm đỏ tab CÂY THÔNG ở Hub (XmasInfo.tree_red) — có việc làm ngay: đủ Nước tưới, mốc/nhánh Vé/Cây Làng nhận được.
function redOf(st) {
  try {
    st = st || S.getState();
    if (phase() !== "open" || denyOf(st)) return false;
    sync(st);
    const x = view(st), lv = level(x.xp);
    if (x.water >= WATER_PER_TURN) return true;
    const ms = x.claimed.ms || {}, ps = x.claimed.pass || {};
    if ((DATA.milestones || []).some((m) => lv >= num(m.lv) && !ms[m.lv])) return true;
    if (x.pass && (DATA.pass_track || []).some((m) => lv >= num(m.lv) && !ps[m.lv])) return true;
    const tot = COMM.total("tree");
    return villageList().some((m, i) => villageRow(x, i, tot).can);
  } catch (e) { return false; }
}

// BXH Nước HOẠT ĐỘNG trong server (đọc DB; online thì lấy state RAM mới nhất). Trả {__async}.
function rank(st) {
  st = st || S.getState();
  sync(st);
  const sid = num((st.player || {}).server_id) || num(global.__server_id) || 1;
  const me = num((st.player || {}).id);
  const myActive = view(st).active;
  return { __async: (async () => {
    let rows = [];
    try {
      const { pool } = require("./db/config");
      const r = await pool.query(
        "SELECT id, name, level, COALESCE((data->'misc'->'xmasTree'->>'active')::int,0) AS a FROM characters " +
        "WHERE server_id = $1 AND data->'misc'->'xmasTree'->>'season' = $2 ORDER BY a DESC LIMIT 50", [sid, SEASON]);
      rows = r.rows.map((q) => ({ pid: num(q.id), name: q.name, lv: num(q.level), active: num(q.a) }));
    } catch (e) { console.log("[xmastree] rank lỗi DB: " + (e && e.message)); }
    for (const q of rows) { const on = S.onlineState && S.onlineState(q.pid); if (on) q.active = view(on).active; }
    if (me && !rows.some((q) => q.pid === me) && myActive > 0) rows.push({ pid: me, name: (st.player || {}).name || "", lv: lvOf(st), active: myActive });
    rows.sort((a, b) => b.active - a.active || a.pid - b.pid);
    const list = rows.filter((q) => q.active > 0).map((q, i) => Object.assign(q, { rank: i + 1 }));
    const mine = list.find((q) => q.pid === me);
    return { list: list.slice(0, 50), mine: mine ? mine.rank : 0, myActive };
  })() };
}

module.exports = { SEASON, phase, info, redOf, bag, view, level, cum, stageOf, giftPool, addWater, sync, water, buyWater, buyCost, ladderOf,
  grantPass, passDeny, claimMilestone, exchange, rank, help, helpView, settleRank, grantFrame, deps, settling, drawGift, lvLock, flushEnd, derivedUnits,
  MAX_LV, PITY, WATER_PER_TURN, EXP_PER_TURN, SOURCES, ACTIVE };
