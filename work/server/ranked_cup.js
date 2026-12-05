// J462 v4 đợt D — GIẢI ĐẤU HẠNG CUỐI TUẦN + DỰ ĐOÁN (thiết kế: docs/design/ranked/RANKED_V4.md §5).
//
// LUẬT
//  · Thứ 7 (D.cup.day) lúc D.cup.lock: chốt TOP 16 liên server theo RP (đủ trận + đủ thắng người thật như top mùa).
//    Đội thủ (kho 7) + Ấn Phong Thủ + lá thủ CHỤP lúc chốt ⇒ không ai sửa đội giữa giải. Thiếu người ⇒ suất trống = đi thẳng.
//  · 4 vòng giờ cố định (D.cup.rounds): 1/8, tứ kết, bán kết, chung kết. Mỗi trận LOẠT Bo3 engine tự đánh, fearless như
//    Đấu Hạng (ninja bên thắng ván trước nghỉ, thiếu ⇒ con yếu nhất trở lại), đổi bên công/thủ mỗi ván, có chiến thuật.
//    Seed mỗi ván = băm(muối bí mật lúc chốt, tuần, trận, ván) ⇒ không đoán trước, không can thiệp được.
//  · DỰ ĐOÁN bằng PHIẾU (không KC — không cờ bạc tiền thật): free D.cup.tickets.free/tuần + 1 mỗi D.cup.tickets.per loạt Đấu
//    Hạng đánh xong trong tuần (trần max). 1 phiếu = đoán 1 trận, không đổi được; đóng trước giờ vòng D.cup.vote_close_s giây;
//    người trong trận không đoán trận của mình. Đúng ⇒ quà CỐ ĐỊNH theo vòng (không theo tỉ lệ cửa, không ai "làm cái").
//  · Quà gửi THƯ (người offline vẫn nhận), kind duy nhất theo (tuần, người) ⇒ sập giữa lô gửi lại vô hại.
//
// TRẠNG THÁI server_state(0,'ranked_cup') = { week, salt, seeds:[pid|0 ×16], snap:{pid:{…}}, m:{ "r-i": trận }, votes:{ "r-i": {pid: "a"|"b"} },
//   done:{r:1}, q:[thư chờ gửi], paid:1 }  · biên bản từng ván: bảng ranked_cup_rec (key "tuần:r-i:g").
"use strict";
const S = require("./state");
const { E } = require("./errors");
const SIM = require("./battle/pool");
const REPLAY = require("./arena_replay");
const dbcfg = require("./db/config");
const mailStore = require("./mail_store");
const R = require("./ranked");
const LOG = require("./ranked_log");
require("./vn_time");

const NAME = "ranked_cup", RECT = "ranked_cup_rec";
const num = (x) => Number(x) || 0;
const C = () => R.D.cup || {};
const ROUND_N = [8, 4, 2, 1];
const ROUND_NAME = ["Vòng 1/8", "Tứ kết", "Bán kết", "Chung kết"];
// cặp 1/8 theo hạt giống chuẩn: 1–16, 8–9, 5–12, 4–13, 3–14, 6–11, 7–10, 2–15 (1 và 2 chỉ gặp ở chung kết)
const PAIRS = [[1, 16], [8, 9], [5, 12], [4, 13], [3, 14], [6, 11], [7, 10], [2, 15]];
const on = () => R.T("ranked.cup_on", 1) === 1 && !!C().rounds;

let cup = null, loading = null, saveChain = Promise.resolve(), busy = false;

// ---------------------------------------------------------------- giờ
// "HH:MM" của ngày giải (khoá tuần "YYYY-MM-DD") ⇒ ms giờ VN
function at(week, hm) {
  const q = String(week).split("-").map(Number), t = String(hm || "0:0").split(":").map(Number);
  return new Date(q[0], q[1] - 1, q[2], t[0] || 0, t[1] || 0, 0, 0).getTime();
}
const lockMs = (wk) => at(wk, C().lock || "19:00");
// cup.rt chỉ có khi test (RankedCupDev seed) dời giờ vòng ra sau "bây giờ"
const roundMs = (wk, r) => (cup && cup.rt && cup.week === wk ? num(cup.rt[r - 1]) : at(wk, (C().rounds || [])[r - 1]));

// ---------------------------------------------------------------- lưu / nạp
function load() {
  if (cup) return Promise.resolve(cup);
  if (loading) return loading;
  const q = (sql, a) => dbcfg.pool.query(sql, a);
  loading = q("CREATE TABLE IF NOT EXISTS " + RECT + " (key text PRIMARY KEY, week text NOT NULL, data text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())", [])
    .catch((e) => console.log("[ranked_cup] tạo bảng biên bản lỗi: " + e.message))
    .then(() => q("SELECT data FROM server_state WHERE server_id = 0 AND name = $1", [NAME]))
    .then((r) => { const d = r.rows[0] && r.rows[0].data; cup = d && typeof d === "object" && d.week ? d : { week: "" }; return cup; })
    .finally(() => { loading = null; });
  return loading;
}
function save() {
  const data = JSON.stringify(cup);
  saveChain = saveChain.then(() => dbcfg.pool.query(`INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, $1, $2, now())
    ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [NAME, data]))
    .catch((e) => console.log("[ranked_cup] lưu lỗi: " + e.message));
  return saveChain;
}

// ---------------------------------------------------------------- chốt danh sách
// relax: CHỈ lệnh test (MOCK) — bỏ điều kiện số trận để dựng giải ít người
const eligible = (relax) => Object.values(R.board().entries).filter((e) => e && num(e.pid) && Array.isArray(e.def) && e.def.length &&
  (relax || (num(e.w) + num(e.l) >= R.minFights() && num(e.rw) >= R.topMinReal()))).sort((a, b) => R.safeRp(b) - R.safeRp(a) || R.cmpEntry(a, b));
function snapOf(e) {
  return { pid: num(e.pid), name: String(e.name || ""), sid: num(e.sid), icon: num(e.icon), frame: num(e.frame), lv: num(e.lv), rp: num(e.rp),
    def: e.def.slice(0, num((R.D.draft || {}).pool) || 7), seal: num(e.seal), card: R.cardId(e.card) || R.dailyCard(e.pid) };
}
function seed(wk, minN, relax, prefer) {
  let list = eligible(relax);
  if (prefer && prefer.length) { const pr = prefer.map(num); list = list.filter((e) => pr.includes(num(e.pid))).concat(list.filter((e) => !pr.includes(num(e.pid)))); }   // chỉ dev/test
  list = list.slice(0, 16);
  const c = { week: wk, salt: Math.floor(Math.random() * 2147483647) || 7, seeds: [], snap: {}, m: {}, votes: {}, done: {}, q: [], paid: 0 };
  if (list.length < Math.max(2, num(minN) || num(C().min_players) || 4)) { c.cancel = 1; c.n = list.length; cup = c; LOG.log("cup-seed", 0, { week: wk, cancel: 1, n: list.length }); return c; }
  for (let i = 0; i < 16; i++) { const e = list[i]; c.seeds.push(e ? num(e.pid) : 0); if (e) c.snap[e.pid] = snapOf(e); }
  PAIRS.forEach((p, i) => { c.m["1-" + i] = { a: c.seeds[p[0] - 1], b: c.seeds[p[1] - 1], w: "", s: [0, 0], g: [] }; });
  for (let r = 2; r <= 4; r++) for (let i = 0; i < ROUND_N[r - 1]; i++) c.m[r + "-" + i] = { a: 0, b: 0, w: "", s: [0, 0], g: [] };
  cup = c;
  LOG.log("cup-seed", 0, { week: wk, seeds: c.seeds, rp: c.seeds.map((p) => (c.snap[p] ? c.snap[p].rp : 0)), safe: list.map((e) => R.safeRp(e)), relax: relax ? 1 : 0 });
  cascade(1);
  // biên bản > 3 tuần ⇒ xoá (bảng không phình)
  dbcfg.pool.query("DELETE FROM " + RECT + " WHERE created_at < now() - interval '21 days'", []).catch(() => null);
  return c;
}
// suất trống DỒN LÊN mọi vòng ngay (ai gặp ai lộ sớm nhất ⇒ đoán sớm được)
function cascade(from) { for (let r = from; r <= 4; r++) byes(r); }
// suất trống: người còn lại đi thẳng (không có ván, không nhận dự đoán)
function byes(r) {
  for (let i = 0; i < ROUND_N[r - 1]; i++) {
    const x = cup.m[r + "-" + i];
    if (x.w || (x.a && x.b)) continue;
    if (prevDone(r, i)) { x.w = x.a ? "a" : (x.b ? "b" : "-"); x.bye = 1; advance(r, i); }
  }
}
// cả hai trận nguồn của (r,i) đã xong (vòng 1 luôn xong)
const prevDone = (r, i) => r === 1 || (cup.m[(r - 1) + "-" + 2 * i].w && cup.m[(r - 1) + "-" + (2 * i + 1)].w);
const winnerOf = (x) => (x.w === "a" ? x.a : x.w === "b" ? x.b : 0);
function advance(r, i) {
  if (r >= 4) return;
  const nx = cup.m[(r + 1) + "-" + Math.floor(i / 2)];
  if (i % 2 === 0) nx.a = winnerOf(cup.m[r + "-" + i]); else nx.b = winnerOf(cup.m[r + "-" + i]);
}

// ---------------------------------------------------------------- đánh 1 trận Bo3 (engine thật, không người)
// Ấn Phong Thủ của đối phương cấm 1 con trong kho mình nếu vẫn còn ≥5
function sealPool(pool, seal) {
  if (!seal) return pool;
  const out = pool.filter((h) => R.baseId(h.hero_id) !== R.baseId(seal));
  return out.length >= 5 ? out : pool;
}
async function playMatch(key, x) {
  const A = cup.snap[x.a], B = cup.snap[x.b];
  const poolA = sealPool(A.def, B.seal), poolB = sealPool(B.def, A.seal);
  let lockA = [], lockB = [];
  const wk = String(cup.week).replace(/-/g, "");
  for (let g = 0; x.s[0] < 2 && x.s[1] < 2 && g < 3; g++) {
    const teamA = R.foeTeam(poolA, [], lockA), teamB = R.foeTeam(poolB, [], lockB);
    const aAtk = g % 2 === 0;   // đổi bên công mỗi ván (ván 1 & 3: hạt giống cao công)
    const t = R.tactics(aAtk ? teamA : teamB, aAtk ? teamB : teamA, aAtk ? A.card : B.card, aAtk ? B.card : A.card);
    const seed = (R.hash(num(cup.salt) ^ R.hash(num(wk) * 31 + key.charCodeAt(0) * 7 + num(key.slice(2)) * 13 + g)) % 2000000000) + 1;
    let sim = null;
    for (let k = 0; k < 2 && !sim; k++) {
      try { sim = await SIM.simulate({ atk: t.atk, def: t.def, seed }, {}); } catch (e) { sim = null; console.log("[ranked_cup] engine lỗi " + key + ":" + g + " " + e.message); }
    }
    // engine hỏng cả 2 lần: xử theo lực SAU chiến thuật (giải không được treo — người xem chờ giờ cố định)
    const atkWin = sim ? !!(sim.result === true || Number(sim.result) === 1) : R.teamPower(t.atk) >= R.teamPower(t.def);
    const aWin = aAtk ? atkWin : !atkWin;
    let rec = "";
    if (sim) { try { rec = REPLAY.validRecord(sim.fightData, seed, atkWin) || ""; } catch (e) { rec = ""; } }
    if (rec) { try { rec = REPLAY.pack(rec); } catch (e) { /* lưu thô */ } }   // lưu + gửi dạng nén "Z1:" (~25× nhỏ)
    const rk = cup.week + ":" + key + ":" + g;
    if (rec) await dbcfg.pool.query("INSERT INTO " + RECT + " (key, week, data) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data", [rk, cup.week, rec]).catch(() => { rec = ""; });
    x.g.push({ w: aWin ? "a" : "b", atk: aAtk ? "a" : "b", rec: rec ? 1 : 0, fb: sim ? 0 : 1, ta: teamA.map((h) => num(h.hero_id)), tb: teamB.map((h) => num(h.hero_id)) });
    if (aWin) { x.s[0] += 1; lockA = teamA.map((h) => num(h.hero_id)); lockB = []; }
    else { x.s[1] += 1; lockB = teamB.map((h) => num(h.hero_id)); lockA = []; }
  }
  x.w = x.s[0] > x.s[1] ? "a" : "b";
  LOG.log("cup-match", 0, { week: cup.week, key, a: num(x.a), b: num(x.b), s: x.s, w: x.w, g: x.g.map((q) => [q.w, q.atk, q.rec, q.fb, q.ta, q.tb]) });
}
async function playRound(r) {
  cascade(r);
  for (let i = 0; i < ROUND_N[r - 1]; i++) {
    const key = r + "-" + i, x = cup.m[key];
    if (x.w) continue;
    if (!x.a || !x.b) { x.w = x.a ? "a" : (x.b ? "b" : "-"); x.bye = 1; advance(r, i); continue; }
    await playMatch(key, x);
    advance(r, i);
    await save();   // từng trận: sập giữa vòng không đánh lại trận đã xong
  }
  cup.done[r] = 1;
  cascade(r + 1);
  await save();
}

// ---------------------------------------------------------------- quà (thư)
function addItems(out, list) {
  for (const r of list || []) {
    const hit = out.find((x) => x.type === r[0] && x.item_id === r[1]);
    if (hit) hit.amount += r[2]; else out.push({ type: r[0], item_id: r[1], amount: r[2] });
  }
  return out;
}
// Hết chung kết: xếp hạng 16 người + gom quà dự đoán đúng theo người (1 thư/người/tuần cho mỗi loại).
function queueMail() {
  const place = {};   // pid → vòng bị loại (4 = vô địch… dùng D.cup.prize theo nhãn)
  for (let r = 1; r <= 4; r++) for (let i = 0; i < ROUND_N[r - 1]; i++) {
    const x = cup.m[r + "-" + i];
    if (r === 4 && winnerOf(x)) place[winnerOf(x)] = "champ";   // kể cả chung kết đi thẳng (đối thủ trống)
    if (x.bye && !(x.a && x.b)) continue;
    const loser = x.w === "a" ? x.b : x.a;
    if (loser) place[loser] = ["r16", "qf", "sf", "final"][r - 1];
  }
  const RW = require("./ranked_rewards"), P = RW.prize() || {};
  for (const pid of Object.keys(place)) {
    const items = addItems([], P[place[pid]]);
    if (items.length) cup.q.push({ pid: num(pid), kind: "rcup_" + cup.week + "_p", items, intro: "Giải Đấu Hạng tuần " + cup.week + ": " + (C().place_name || {})[place[pid]] + "!" });
  }
  const V = RW.vote() || [], won = {};
  for (const key of Object.keys(cup.votes || {})) {
    const x = cup.m[key], r = num(key.split("-")[0]);
    if (!x || !x.w || x.bye) continue;
    for (const [pid, side] of Object.entries(cup.votes[key])) if (side === x.w) { (won[pid] = won[pid] || { n: 0, items: [] }).n += 1; addItems(won[pid].items, V[r - 1]); }
  }
  for (const pid of Object.keys(won)) cup.q.push({ pid: num(pid), kind: "rcup_" + cup.week + "_v", items: won[pid].items, intro: "Dự đoán đúng " + won[pid].n + " trận Giải Đấu Hạng tuần " + cup.week + "!" });
  cup.paid = 1;
}
async function sendQueue() {
  let n = 0;
  while (cup.q && cup.q.length && n < 30) {
    const m = cup.q[0];
    const RW = require("./ranked_rewards"), sp = RW.splitMail(m.items);
    const usd = sp.cents > 0 && !(await R.isBot(m.pid)) ? sp.cents : 0;   // ví $ + khung động không đi thư; bot không nhận tiền
    try {
      if (usd || sp.dyn.length) R.grantUsd(m.pid, usd, m.kind, m.intro, sp.dyn);   // khoá = kind thư ⇒ gửi lặp không áp 2 lần
      if (sp.items.length) await mailStore.sendSystem(m.pid, { message_type: 3, box_id: 0, attachments: sp.items, send_name: "Giải Đấu Hạng",
        params: { kind: m.kind, intro: m.intro + (usd ? " +" + RW.usdText(usd) + " đã cộng vào Ví." : "") + (sp.dyn.length ? " Đã mở vĩnh viễn: " + R.dynText(sp.dyn) + "." : "") }, title: "", body: "", source: "ranked_cup" });
      if (sp.items.length) await R.mailPing(m.pid);   // người đang online thấy thư ngay
    } catch (e) { console.log("[ranked_cup] thư lỗi " + m.pid + ": " + e.message); break; }
    LOG.log("cup-mail", m.pid, { kind: m.kind, items: m.items });
    cup.q.shift(); n += 1;
  }
  if (n) await save();
}

// ---------------------------------------------------------------- nhịp phút (ranked.tick)
async function tick(nowMs) {
  if (!on() || busy) return;
  busy = true;
  try {
    await load();
    const now = nowMs || Date.now(), wk = R.cupWeek(now);
    if (cup.week !== wk) {
      if (now < lockMs(wk)) return;
      seed(wk);   // máy chủ tắt lúc chốt ⇒ chốt khi lên lại (các vòng đã qua giờ đánh ngay)
      await save();
    }
    if (cup.cancel) return;
    for (let r = 1; r <= 4; r++) if (!cup.done[r] && now >= roundMs(wk, r)) await playRound(r);
    if (cup.done[4] && !cup.paid) { queueMail(); await save(); }
    await sendQueue();
  } catch (e) { console.log("[ranked_cup] nhịp lỗi: " + e.stack); }
  finally { busy = false; }
}

// ---------------------------------------------------------------- phiếu dự đoán (trong state người chơi)
function tickets(b) {
  const wk = R.cupWeek(), T = C().tickets || {};
  const played = b.cupS && b.cupS.w === wk ? num(b.cupS.n) : 0;
  const used = b.cupV && b.cupV.w === wk ? num(b.cupV.used) : 0;
  const earned = Math.min(num(T.max) || 8, (num(T.free) || 3) + Math.floor(played / Math.max(1, num(T.per) || 5)));
  return { left: Math.max(0, earned - used), used, earned, played, per: num(T.per) || 5, max: num(T.max) || 8 };
}
// RankedCupVote [key "r-i", side "a"|"b"]
function vote(key, side) {
  const bad = R.gate(); if (bad) return bad;
  if (!on()) return E.invalid("Giải Đấu Hạng đang tạm đóng");
  key = String(key || ""); side = side === "b" ? "b" : side === "a" ? "a" : "";
  const now = Date.now(), wk = R.cupWeek(now);
  if (!cup || cup.week !== wk || cup.cancel) return E.invalid("Giải tuần này chưa chốt danh sách");
  const x = cup.m[key];
  if (!x || !side) return E.invalid("Trận không hợp lệ");
  if (x.w) return E.invalid("Trận đã có kết quả");
  if (!x.a || !x.b) return E.invalid("Trận chưa đủ hai người — chờ vòng trước");
  const r = num(key.split("-")[0]);
  if (now >= roundMs(wk, r) - (num(C().vote_close_s) || 60) * 1000) return E.invalid("Đã khoá dự đoán trận này");
  const me = R.myPid();
  if (me === num(x.a) || me === num(x.b)) return E.invalid("Không được dự đoán trận của chính mình");
  const v = cup.votes[key] || (cup.votes[key] = {});
  if (v[me]) return E.invalid("Bạn đã dự đoán trận này");
  const b = R.bag(), tk = tickets(b);
  if (tk.left <= 0) return E.invalid("Hết Phiếu Dự Đoán — đánh thêm " + tk.per + " loạt Đấu Hạng để có phiếu mới");
  if (!b.cupV || b.cupV.w !== wk) b.cupV = { w: wk, used: 0 };
  b.cupV.used = num(b.cupV.used) + 1;
  v[me] = side;
  LOG.log("cup-vote", me, { week: wk, key, side, used: b.cupV.used, earned: tk.earned });
  save();
  return view();
}

// ---------------------------------------------------------------- xem
function brief(pid) {
  const s = cup && cup.snap[pid];
  if (!s) return null;
  return { pid: s.pid, name: s.name, sid: s.sid, icon: s.icon, frame: s.frame, lv: s.lv, rp: s.rp, tier: R.tierLabel(s.rp), seal: s.seal,
    power: R.teamPower(s.def.slice(0, 5)), team: s.def.slice(0, 7).map(R.heroBrief) };
}
function view() {
  const bad = R.gate(); if (bad) return bad;
  const now = Date.now(), wk = R.cupWeek(now), me = R.myPid();
  const out = { on: on() ? 1 : 0, week: wk, now: Math.floor(now / 1000), lock: Math.floor(lockMs(wk) / 1000),
    rounds: [1, 2, 3, 4].map((r) => Math.floor(roundMs(wk, r) / 1000)), round_name: ROUND_NAME, close_s: num(C().vote_close_s) || 60,
    vote_reward: require("./ranked_rewards").vote(), prize: require("./ranked_rewards").prize(), rw_names: R.rwNames ? R.rwNames() : {}, place_name: C().place_name || {}, tickets: tickets(R.bag()) };
  const c = cup && cup.week ? cup : null;
  out.live = c && c.week === wk ? 1 : 0;   // 0 ⇒ đang hiện giải tuần trước (hoặc chưa có) + danh sách dự kiến
  if (!out.live) out.proj = eligible().slice(0, 16).map((e) => ({ pid: num(e.pid), name: e.name, sid: num(e.sid), icon: num(e.icon), rp: num(e.rp) }));
  if (c) {
    out.cup = { week: c.week, cancel: c.cancel ? 1 : 0, seeds: c.seeds || [], players: {}, m: {}, done: [1, 2, 3, 4].map((r) => ((c.done || {})[r] ? 1 : 0)) };
    for (const pid of c.seeds || []) if (pid) out.cup.players[pid] = brief(pid);
    for (const key of Object.keys(c.m || {})) {
      const x = c.m[key], v = (c.votes || {})[key] || {};
      let na = 0, nb = 0;
      for (const s of Object.values(v)) { if (s === "a") na++; else if (s === "b") nb++; }
      out.cup.m[key] = { a: num(x.a), b: num(x.b), w: x.w || "", s: x.s, bye: x.bye ? 1 : 0, vote: [na, nb], my: v[me] || "",
        g: (x.g || []).map((g) => ({ w: g.w, atk: g.atk, rec: g.rec, ta: g.ta, tb: g.tb })) };
    }
  }
  return out;
}
// RankedCupReplay [key, ván] → biên bản (bảng riêng; ai cũng xem được — giải công khai)
function replay(key, g) {
  if (!cup || !cup.week) return E.invalid("Chưa có giải");
  const rk = cup.week + ":" + String(key || "") + ":" + num(g);
  return { __async: dbcfg.pool.query("SELECT data FROM " + RECT + " WHERE key = $1", [rk]).then((r) => (r.rows[0] ? r.rows[0].data : "")).catch(() => ""),
    done: (data) => (data ? { fight_data: REPLAY.pack(data), key: String(key), g: num(g) } : E.invalid("Ván này không còn biên bản")) };
}
// RankedCupDev — CHỈ MOCK_TEST: "seed" [min | {min, prefer:[pid…]}] chốt ngay (prefer = các pid này lên đầu hạt giống, còn lại theo RP) (giờ vòng dời +1h…), "play" [r] đánh vòng r ngay, "mail" chốt quà + gửi.
async function dev(act, arg) {
  if (process.env.MOCK_TEST !== "1") return E.invalid("Không hỗ trợ");
  if (act === "audit") return { ok: 1, bad: R._audit() };
  if (act === "fill") return R._fill();
  if (act === "sweep") return { ok: 1, n: R.serSweep(Date.now(), num(arg) === 1) };   // quét loạt treo ngay (khỏi chờ nhịp phút)
  await load();
  const now = Date.now(), wk = R.cupWeek(now);
  if (act === "seed") { const o = arg && typeof arg === "object" ? arg : { min: arg }; seed(wk, o.min, 1, o.prefer); cup.rt = [1, 2, 3, 4].map((r) => now + 3600000 * r); await save(); return { ok: 1, cancel: cup.cancel ? 1 : 0, seeds: cup.seeds }; }
  if (!cup || cup.week !== wk) return E.invalid("chưa seed");
  if (act === "play") { await playRound(num(arg)); return { ok: 1 }; }
  if (act === "mail") { if (!cup.paid) queueMail(); await sendQueue(); return { ok: 1, q: cup.q.length }; }
  return E.invalid("act lạ");
}
const ready = (fn) => (...a) => (cup ? fn(...a) : { __async: load().catch(() => null), done: () => (cup ? fn(...a) : E.invalid("Giải đang khởi động — thử lại sau")) });

module.exports = {
  tick, dev: (a, b) => ({ __async: dev(a, b).then((r) => ({ r }), (e) => ({ r: E.invalid(e.message) })), done: (o) => o.r }), view: R.whenReady(ready(view)), vote: R.whenReady(ready(vote)), replay: ready(replay),
  _state: () => cup, _set: (c) => { cup = c; }, _seed: seed, _playRound: playRound, _queueMail: queueMail, _sendQueue: sendQueue, tickets, at, PAIRS,
};
