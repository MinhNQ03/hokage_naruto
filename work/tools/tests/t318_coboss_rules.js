// J318 — Huyết Nguyệt (CoBoss) luật công bằng + bền: mỗi lỗ hổng phải bị CHẶN bằng test.
//   PGDATABASE=ninja_test MOCK_PORT=54180 node work/tools/tests/t318_coboss_rules.js
// Tạo nhân vật qua mock thật, rồi tắt mock và chạy coboss.js TRONG TIẾN TRÌNH này (nhân vật = offline hoặc
// online giả qua S.registerOnline) với job tổng hợp (biên bản `fightData.d` dựng tay, đúng định dạng engine).
"use strict";
process.env.COBOSS_LOSS_FREE = "0";   // J492: bài này kiểm luật thua CŨ (quà thua/trừ chìa); luật thua mới do t492_coboss_loss_free kiểm
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j318", process.env.T318_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 54180, adminPort: PORTS.adminPort(0, "T318_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail)); if (ok) passes += 1; else fails += 1; };
const SRV = path.join(__dirname, "../../server");
const STAMP = Date.now().toString(36).slice(-5);

let CB = null, S = null, MAIL = null, CHAT = null, STORE = null;
function loadMods() {
  for (const k of Object.keys(require.cache)) if (k.endsWith(path.join("server", "coboss.js"))) delete require.cache[k];
  CB = require(path.join(SRV, "coboss"));
}
const asPlayer = (p) => { S.setState(p.state); global.__player = p.state.attr; global.__server_id = 1; };
const kindsOf = async (pid) => (await pg("SELECT params->>'kind' AS k, claimed_at FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'coboss%' ORDER BY id", [pid]));
const winsOf = async (pid) => ((await pg("SELECT data->'misc'->'coboss'->'win' AS w FROM characters WHERE id = $1", [pid]))[0] || {}).w || {};

// job tổng hợp: members = [{p, dmg, mode?}] ; mỗi người 1 đơn vị. lost = % máu boss đã mất khi thua.
function mkJob(members, o) {
  const sid = 1;
  const b = CB._bag(sid);
  b.seq += 1;
  const n = members.length;
  const d = {};
  members.forEach((m, i) => { d[String(i + 1)] = m.dmg; });
  d[String(n + 1)] = o.win ? 1000000 : Math.round(1000000 * (o.lost || 0) / 100);
  const job = {
    id: b.seq, sid, code: "T318", diff: o.diff || 1, at: Math.floor(Date.now() / 1000), playAt: 0, room: null,
    atk: members.map((m) => ({ id: 10010 })), def: [{ hp: 1000000 }],
    spans: members.map((m, i) => ({ pid: m.p.id, name: m.p.name, mode: m.mode || "reward", from: i, n: 1, winBefore: m.winBefore || {}, helpNo: 0, pay: "" })),
    plan: [], mode: {}, bossHp: 1000, bossName: "Shukaku", fightData: "",
  };
  b.battles[job.id] = job;
  const out = CB.finish(job, { fightData: JSON.stringify({ d }), result: o.win ? 1 : 0 }, null);
  return { job, out };
}
const settleWait = async (job) => { await Promise.all(Object.values(job.mailP || {})); await CB.idle(); await sleep(250); };
const cellsOf = (job, p) => job.rewards[p.id] || [];
const sum = (cells, type, item) => cells.filter((c) => c.type === type && (!item || c.item_id === item)).reduce((a, c) => a + c.amount, 0);

(async () => {
  await H.prepare(); await H.startMock();
  const P = [];
  for (const t of ["a", "b", "c", "d", "e", "f", "g"]) {
    const p = await H.playAs(1, "j318" + t + STAMP);
    try { p.ws.close(); } catch (e) { /* đóng */ }
    P.push({ id: p.characterId, accountId: p.accountId, username: p.username, name: "J318" + t });
  }
  await sleep(1200);
  await H.stopMock();
  await pg("UPDATE characters SET level = 60");
  loadMods();
  S = require(path.join(SRV, "state"));
  MAIL = require(path.join(SRV, "mail_store"));
  CHAT = require(path.join(SRV, "chat_store"));
  STORE = require(path.join(SRV, "server_store"));
  const CH = require(path.join(SRV, "db/characters"));
  await CB.ensureLoaded(1);
  await CHAT.ensureLoaded(1);
  const [A, B, C, D, E, F, G] = P;

  // ---- a) AFK trong phòng 3 người thắng
  let r = mkJob([{ p: A, dmg: 0 }, { p: B, dmg: 600 }, { p: C, dmg: 400 }], { win: true, diff: 1 });
  await settleWait(r.job);
  let ra = r.job.rows[0];
  // J356 người dùng 20/11: góp 0% / dưới min_share_pct ở chế độ THƯỞNG vẫn được quà TRỢ GIÚP + hoàn lượt
  // (trước đây không có gì mà vẫn mất lượt); vẫn KHÔNG điểm BXH, KHÔNG mở độ khó.
  check(ra.reason === "low_share" && cellsOf(r.job, A).length > 0 && ra.points === 0 && !ra.unlock, "a) AFK 0%: có quà trợ giúp (J356), không điểm/không mở độ khó");
  check((await kindsOf(A.id)).length === 1 && !(await winsOf(A.id))["1"], "a) AFK 0%: có thư quà trợ giúp, không mở độ khó (DB)");
  r = mkJob([{ p: A, dmg: 40 }, { p: B, dmg: 560 }, { p: C, dmg: 400 }], { win: true, diff: 1 });
  await settleWait(r.job);
  check(r.job.rows[0].reason === "" && cellsOf(r.job, A).length > 0 && r.job.rows[0].points > 0, "a) J371 thắng 4%: quà cố định đầy đủ, có điểm (không còn cắt min_share_pct)", "share=" + r.job.rows[0].share);
  const kKinds = (await kindsOf(A.id)).length;
  r = mkJob([{ p: A, dmg: 60 }, { p: B, dmg: 540 }, { p: C, dmg: 400 }], { win: true, diff: 1 });
  await settleWait(r.job);
  check(r.job.rows[0].reason === "" && cellsOf(r.job, A).length > 0 && r.job.rows[0].points > 0 && r.job.rows[0].unlock, "a) 6%: có thưởng + điểm + mở độ khó");
  check((await winsOf(A.id))["1"] === 1 && (await kindsOf(A.id)).length === kKinds + 1, "a) 6%: DB có unlock + đúng 1 thư của trận này");

  // ---- b) người thấp vào phòng độ khó 4
  r = mkJob([{ p: D, dmg: 300 }, { p: B, dmg: 700 }], { win: true, diff: 4 });
  await settleWait(r.job);
  check((await winsOf(D.id))["4"] === 1, "b) share 30% thắng độ khó 4 ⇒ mở độ khó 4 (theo luật)");
  r = mkJob([{ p: E, dmg: 20 }, { p: B, dmg: 980 }], { win: true, diff: 4 });
  await settleWait(r.job);
  check((await winsOf(E.id))["4"] === 1 && r.job.rows[0].reason === "", "b) J371 share 2% thắng ⇒ vẫn mở độ khó 4 (thưởng cố định)");

  // ---- c) trợ giúp
  r = mkJob([{ p: F, dmg: 0, mode: "help" }, { p: B, dmg: 1000 }], { win: true, diff: 1 });
  await settleWait(r.job);
  check(!cellsOf(r.job, F).length && r.job.rows[0].points === 0, "c) help dmg 0 ⇒ không có gì");
  r = mkJob([{ p: F, dmg: 300, mode: "help" }, { p: B, dmg: 700 }], { win: true, diff: 1 });
  await settleWait(r.job);
  const hc = cellsOf(r.job, F);
  check(hc.length >= 2 && sum(hc, 3) === Math.round(CB_T("help_reward_gold")) && r.job.rows[0].points === 0 && !r.job.rows[0].unlock && !(await winsOf(F.id))["1"], "c) help share 30% ⇒ thưởng cố định, 0 điểm, không mở độ khó");

  // ---- c2) J328b: lượt trợ giúp chỉ tính khi nhận quà (phòng 2 người). editOther chỉ chạm người ONLINE ⇒ F đăng ký online giả.
  const fState = (await CH.getOrCreate(F.accountId, 1, F.username)).state;
  S.registerOnline(fState);
  const setHelpCount = (n) => { S.onlineState(F.id).misc.dayCounts.coboss_help = n; };
  const helpCount = () => Number(S.onlineState(F.id).misc.dayCounts.coboss_help) || 0;
  setHelpCount(1);                                   // = đã trừ 1 lượt lúc chuẩn bị trận
  r = mkJob([{ p: F, dmg: 20, mode: "help" }, { p: B, dmg: 980 }], { win: true, diff: 1 });
  await settleWait(r.job);
  check(r.job.rows[0].reason === "low_share" && !cellsOf(r.job, F).length && helpCount() === 1 - 1, "t318 help share 2% (2 người) ⇒ không nhận quà, lượt trợ giúp được hoàn (không bị đốt)", "count=" + helpCount());
  setHelpCount(1);
  r = mkJob([{ p: F, dmg: 300, mode: "help" }, { p: B, dmg: 700 }], { win: true, diff: 1 });
  await settleWait(r.job);
  check(cellsOf(r.job, F).length > 0 && helpCount() === 1, "t318 help share 30% (2 người) ⇒ có quà, lượt trợ giúp giữ nguyên (đã +1 lúc chuẩn bị)", "count=" + helpCount());

  // ---- c3) J328b: help 2% và NGƯỜI ĐÓ OFFLINE lúc chốt ⇒ vẫn hoàn lượt (DB), một luật cho online + offline
  S.releaseOnline(fState);
  await pg("UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc,dayCounts,coboss_help}', '1'::jsonb, true) WHERE id = $1", [F.id]);
  r = mkJob([{ p: F, dmg: 20, mode: "help" }, { p: B, dmg: 980 }], { win: true, diff: 1 });
  await settleWait(r.job);
  await sleep(300);
  const dbHelp = Number((((await pg("SELECT data->'misc'->'dayCounts'->'coboss_help' AS h FROM characters WHERE id = $1", [F.id]))[0] || {}).h) || 0);
  check(r.job.rows[0].reason === "low_share" && dbHelp === 0, "t318 help 2% offline lúc chốt ⇒ DB coboss_help 1→0 (hoàn lượt)", "db=" + dbHelp);

  // ---- c4) J328b: lỗi mô phỏng, người OFFLINE ⇒ vẫn hoàn đúng lượt (DB) + Chìa sắt bằng thư
  await pg("UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc,dayCounts,coboss_reward}', '1'::jsonb, true) WHERE id = $1", [F.id]);
  {
    const bgE = CB._bag(1); bgE.seq += 1;
    const jobE = { id: bgE.seq, sid: 1, code: "T318E", diff: 1, at: Math.floor(Date.now() / 1000), playAt: 0, room: null, atk: [{ id: 10010 }], def: [{ hp: 1000 }],
      spans: [], plan: [{ m: { pid: F.id, name: "J318f" }, mode: "reward", pay: "bag" }], mode: {}, bossHp: 1000, bossName: "Shukaku", fightData: "", reqId: 0, seed: 1 };
    bgE.battles[jobE.id] = jobE;
    CB.finish(jobE, null, new Error("boom"));
    await sleep(800);
    const dbR = Number((((await pg("SELECT data->'misc'->'dayCounts'->'coboss_reward' AS h FROM characters WHERE id = $1", [F.id]))[0] || {}).h) || 0);
    const kr = "coboss_refund_" + jobE.id + "_" + F.id;
    const mrow = (await pg("SELECT attachments FROM mail WHERE character_id = $1 AND params->>'kind' = $2", [F.id, kr]))[0];
    check(dbR === 0, "t318 lỗi mô phỏng, offline ⇒ DB coboss_reward 1→0 (hoàn lượt)", "db=" + dbR);
    check(!!mrow && JSON.stringify(mrow.attachments).indexOf("10410") > 0, "t318 lỗi mô phỏng, offline ⇒ thư hoàn 1 Chìa sắt 10410 (đúng 1 lần)");
  }

  // ---- d) 10 trận thắng 1 ngày ⇒ chỉ 3 tốt nhất; ngày sau tính lại
  const board = { scores: {}, days: {} };
  const pts = [5, 50, 20, 100, 1, 70, 30, 2, 60, 10];
  for (const x of pts) CB.addPoints(board, 777, "X", 100, x, 1);
  check(board.scores[777].score === 100 + 70 + 60, "d) 10 thắng/ngày ⇒ chỉ top-3 (230)", String(board.scores[777].score));
  CB.addPoints(board, 777, "X", 101, 40, 1);
  check(board.scores[777].score === 270, "d) ngày kế tiếp tính lại (+40)", String(board.scores[777].score));

  // ---- e) thua
  const base1 = [{ type: 3, amount: Math.round(CB_T("reward_gold_base")) }];
  let rl = CB.rulesOf({ win: false, diff: 1, bossHpPct: 50, rows: [{ pid: 1, dmg: 100, mode: "reward", winBefore: false, helpNo: 0 }] })[0];
  check(sum(rl.cells, 3) === Math.round(CB_T("reward_gold_base") * 0.2 * 0.5) && !rl.cells.some((c) => c.item_id === 10430 || c.item_id === 10410) && !rl.unlock && rl.points === 0, "e) thua 50% máu ⇒ 20%×50% thưởng gốc, không chìa, không mở, không điểm", String(sum(rl.cells, 3)));
  // thua: nhân thêm hệ số cống hiến (clamp 0.25–1.5), vẫn không MVP/đội/chìa; AFK không nhận gì
  const l2 = CB.rulesOf({ win: false, diff: 1, bossHpPct: 50, rows: [{ pid: 1, dmg: 300, mode: "reward", winBefore: false, helpNo: 0 }, { pid: 2, dmg: 700, mode: "reward", winBefore: false, helpNo: 0 }, { pid: 3, dmg: 0, mode: "reward", winBefore: false, helpNo: 0 }] });
  const g0 = CB_T("reward_gold_base");
  check(l2[0].cells.length > 0 && sum(l2[0].cells, 3) === Math.round(g0 * 0.2 * 0.5 * Math.max(0.25, 0.3 * 3)) && sum(l2[1].cells, 3) === Math.round(g0 * 0.2 * 0.5 * Math.min(1.5, 0.7 * 3)) && l2[2].cells.length > 0 && l2[2].reason === "low_share" && !l2[1].mvp, "e) thua: thưởng × cống hiến (0.9 / 1.5), AFK chỉ có quà trợ giúp (J356), không MVP", sum(l2[0].cells, 3) + "/" + sum(l2[1].cells, 3));
  rl = CB.rulesOf({ win: false, diff: 1, bossHpPct: 5, rows: [{ pid: 1, dmg: 100, mode: "reward", winBefore: false, helpNo: 0 }] })[0];
  check(rl.cells.length === 0, "e) thua 5% máu ⇒ 0");

  // ---- 5) overkill: tính đủ, % máu boss mất kẹp 100
  r = mkJob([{ p: A, dmg: 4000 }, { p: B, dmg: 1000 }], { win: true, diff: 1 });
  await settleWait(r.job);
  check(r.job.bossHpPct === 100 && r.job.rows[0].share === 80 && r.job.rows[1].share === 20 && r.job.rows[0].mvp, "5) thắng overkill 5000 > máu 1000: máu mất = 100, share tính đủ (80/20)");
  r = mkJob([{ p: A, dmg: 1200 }, { p: B, dmg: 300 }], { win: false, diff: 1 });
  await settleWait(r.job);
  check(r.job.bossHpPct === 100 && r.job.rows[0].reason === "" && cellsOf(r.job, A).length > 0, "5) thua mà tổng sát thương 1500 > máu 1000: kẹp 100%, có thưởng thua");

  // ---- h) phòng 5 người
  check(JSON.stringify(CB.quotasOf(1)) === "[1]" && JSON.stringify(CB.quotasOf(2)) === "[1,1]" && JSON.stringify(CB.quotasOf(3)) === "[1,1,1]" && JSON.stringify(CB.quotasOf(4)) === "[1,1,1,1]" && JSON.stringify(CB.quotasOf(5)) === "[1,1,1,1,1]", "h) J356b 21/11: MỖI NGƯỜI 1 ô (1/1+1/1+1+1/…), không chia 5/3+2/2+2+1 nữa");
  const five = [1, 2, 3, 4, 5].map((i) => ({ pid: i, dmg: 200, mode: "reward", winBefore: true, helpNo: 0 }));
  const o5 = CB.rulesOf({ win: true, diff: 1, bossHpPct: 100, rows: five });
  // J371: thắng ⇒ quà cố định (k = 1, không × cống hiến/MVP); chỉ còn team + full-room.
  check(o5.every((x) => x.bonus.full_room && x.bonus.team_pct === CB_T("team_bonus_pct") * 4) && sum(o5[0].cells, 3) === Math.round(CB_T("reward_gold_base") * (1 + (CB_T("team_bonus_pct") * 4 + CB_T("full_room_bonus_pct")) / 100)), "h) 5 người: thưởng đội + phòng đầy áp đúng", String(sum(o5[0].cells, 3)));
  const o5b = CB.rulesOf({ win: true, diff: 1, bossHpPct: 100, rows: [1, 2, 3, 4, 5].map((i) => ({ pid: i, dmg: i === 5 ? 0 : 250, mode: "reward", winBefore: true, helpNo: 0 })) });
  check(!o5b[0].bonus.full_room, "h) J371: có người sát thương 0 khi thắng ⇒ không có thưởng phòng đầy");
  // 6 người không vào được
  const players = [];
  for (const q of [A, B, C, D, E, F]) {
    const { state } = await CH.getOrCreate(q.accountId, 1, q.username);
    S.registerOnline(state);
    players.push({ id: q.id, name: q.name, state, q });
  }
  asPlayer(players[0]);
  const cr = CB.create([1, 1]);
  check(cr && cr.room && cr.room.code, "h) tạo phòng", JSON.stringify(cr).slice(0, 120));
  const code = cr.room.code;
  const joins = [];
  for (let i = 1; i < 6; i += 1) { asPlayer(players[i]); joins.push(CB.join([code])); }
  check(joins.slice(0, 4).every((j) => j && j.room) && !(joins[4] && joins[4].room), "h) 5 người vào được, người thứ 6 bị từ chối");

  // ---- i) kênh mời
  asPlayer(players[4]); CB.leave();
  asPlayer(players[0]);
  const w = CB.invite(["world"]);
  const wh = (CHAT.history(0) || []).filter((c) => String(c.msg).indexOf(code) >= 0);
  check(w && w.sent === 1 && wh.length === 1 && wh[0].coboss_room === code && wh[0].type === 0, "i) mời 'world' ⇒ đăng chat thế giới có coboss_room");
  for (const bad of ["lsv", "private", "horn", "cross", "-4"]) {
    const x = CB.invite([bad]);
    check(!(x && x.sent), "i) kênh '" + bad + "' bị từ chối");
  }
  // rời phòng để các test sau dùng phòng sạch
  for (const pl of players) { asPlayer(pl); CB.leave(); }

  // ---- f) khởi động lại: BXH + thư còn, nhận 1 lần
  const mine = players[0];                      // A online giả
  asPlayer(mine);
  await MAIL.refresh(mine.state);
  const goldOf = () => Number(mine.state.attr.gold) || 0;
  const stoneOf = () => Number(mine.state.attr.stone) || 0;
  const roseOf = () => Number((mine.state.items || {})[10120]) || 0;
  const EV = require(path.join(SRV, "handlers/zz_events"));
  const bagSnap = () => ({ g: goldOf(), s: stoneOf(), r: roseOf(), k: Number((mine.state.items || {})[10410]) || 0, kk: Number((mine.state.items || {})[10430]) || 0 });
  const delta = (a, b2) => ({ g: b2.g - a.g, s: b2.s - a.s, r: b2.r - a.r, k: b2.k - a.k, kk: b2.kk - a.kk });
  const promised = (cells) => ({ g: sum(cells, 3), s: sum(cells, 4), r: sum(cells, 1, 10120), k: sum(cells, 1, 10410), kk: sum(cells, 1, 10430) });
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

  // thắng (j) + nhận ở màn kết quả
  asPlayer(mine);
  r = mkJob([{ p: { id: mine.id, name: mine.name }, dmg: 500 }, { p: B, dmg: 500 }], { win: true, diff: 4 });
  await settleWait(r.job);
  await MAIL.refresh(mine.state);
  let s0 = bagSnap();
  const res1 = CB.result([r.job.id]);
  const d1 = delta(s0, bagSnap());
  check(same(d1, promised(cellsOf(r.job, mine))) && d1.g > 0 && res1.self.claimed === true, "j) thắng: quà hiện = túi tăng", JSON.stringify(d1));
  s0 = bagSnap();
  const res1b = CB.result([r.job.id]);
  check(same(delta(s0, bagSnap()), { g: 0, s: 0, r: 0, k: 0, kk: 0 }) && res1b.self.claimed === false, "f) gọi lại màn kết quả ⇒ không trao thêm");
  await Promise.all(Object.values(r.job.claimP || {}));
  const mailRows = await kindsOf(mine.id);
  const kindWin = "coboss_" + r.job.id + "_" + mine.id;
  const mw = mailRows.find((x) => x.k === kindWin);
  check(!!mw && !!mw.claimed_at, "f) thư cùng trận có trong DB và đã đánh dấu nhận (không nhận lại bằng Thư)");
  await MAIL.refresh(mine.state);
  check(!(mine.state.mails || []).some((m) => JSON.stringify(m.params).indexOf(kindWin) >= 0), "f) thư đã nhận không còn trong hộp thư");

  // thua (j)
  r = mkJob([{ p: { id: mine.id, name: mine.name }, dmg: 300 }, { p: B, dmg: 300 }], { win: false, diff: 1, lost: 50 });
  await settleWait(r.job);
  await MAIL.refresh(mine.state);
  s0 = bagSnap();
  CB.result([r.job.id]);
  check(same(delta(s0, bagSnap()), promised(cellsOf(r.job, mine))) && promised(cellsOf(r.job, mine)).g > 0, "j) thua: quà hiện = túi tăng", JSON.stringify(delta(s0, bagSnap())));
  // help (j) — nhận bằng đường THƯ trước, rồi màn kết quả không trao lại
  r = mkJob([{ p: { id: mine.id, name: mine.name }, dmg: 400, mode: "help" }, { p: B, dmg: 600 }], { win: true, diff: 1 });
  await settleWait(r.job);
  await MAIL.refresh(mine.state);
  const mailId = (mine.state.mails || []).find((m) => JSON.stringify(m.params).indexOf("coboss_" + r.job.id + "_" + mine.id) >= 0);
  check(!!mailId, "f) thư help có trong hộp thư");
  s0 = bagSnap();
  EV.ReadMessage([mailId.id]);
  await sleep(300);
  check(same(delta(s0, bagSnap()), promised(cellsOf(r.job, mine))) && promised(cellsOf(r.job, mine)).g > 0, "j) help: quà hiện = túi tăng (đường Thư)", JSON.stringify(delta(s0, bagSnap())));
  s0 = bagSnap();
  const res3 = CB.result([r.job.id]);
  check(same(delta(s0, bagSnap()), { g: 0, s: 0, r: 0, k: 0, kk: 0 }) && res3.self.claimed === false, "f) nhận Thư rồi → màn kết quả KHÔNG trao lần hai");

  // đua: result() TRƯỚC khi thư kịp ghi (làm chậm lần ghi 400 ms) ⇒ thư vẫn phải thành "đã nhận", Thư không trao lại
  process.env.COBOSS_TEST_MAIL_DELAY_MS = "400";
  r = mkJob([{ p: { id: mine.id, name: mine.name }, dmg: 500 }, { p: B, dmg: 500 }], { win: true, diff: 2 });
  delete process.env.COBOSS_TEST_MAIL_DELAY_MS;
  await CB.idle(); await sleep(50);
  s0 = bagSnap();
  const resR = CB.result([r.job.id]);
  check(resR.self.claimed === true && same(delta(s0, bagSnap()), promised(cellsOf(r.job, mine))), "f) đua: result trước khi thư ghi ⇒ trao đúng 1 lần");
  await Promise.all(Object.values(r.job.mailP || {})); await Promise.all(Object.values(r.job.claimP || {}));
  const kRace = "coboss_" + r.job.id + "_" + mine.id;
  const mr = (await kindsOf(mine.id)).find((x) => x.k === kRace);
  check(!!mr && !!mr.claimed_at, "f) đua: thư ghi muộn được đánh dấu đã nhận");
  await MAIL.refresh(mine.state);
  const lateMail = (mine.state.mails || []).find((m) => JSON.stringify(m.params).indexOf(kRace) >= 0);
  s0 = bagSnap();
  if (lateMail) { EV.ReadMessage([lateMail.id]); await sleep(300); }
  check(!lateMail && same(delta(s0, bagSnap()), { g: 0, s: 0, r: 0, k: 0, kk: 0 }), "f) đua: ReadMessage trao 0 (không nhận đúp)");

  // đua 2: INSERT thấy job đã nhận ⇒ thư vào DB đã nhận sẵn (claimed_at ngay từ INSERT)
  process.env.COBOSS_TEST_MAIL_DELAY_MS = "400";
  r = mkJob([{ p: { id: mine.id, name: mine.name }, dmg: 500 }, { p: B, dmg: 500 }], { win: true, diff: 3 });
  delete process.env.COBOSS_TEST_MAIL_DELAY_MS;
  await CB.idle(); await sleep(50);
  CB.result([r.job.id]);
  const kR2 = "coboss_" + r.job.id + "_" + mine.id;
  const id2 = await MAIL.sendSystem(mine.id, { claimed: true, message_type: 3, attachments: [], params: { kind: "probe_" + kR2 }, source: "t318" });
  const pr = (await pg("SELECT claimed_at, read_at FROM mail WHERE id = $1", [id2]))[0];
  check(!!pr && !!pr.claimed_at && !!pr.read_at, "f) sendSystem claimed:true chèn thư đã nhận trong cùng INSERT");
  await Promise.all(Object.values(r.job.mailP || {}));
  const m2 = (await kindsOf(mine.id)).find((x) => x.k === kR2);
  check(!!m2 && !!m2.claimed_at, "f) đua 2: result trước ⇒ thư chèn ra đã nhận");
  // thứ tự ngược: Thư nhận trước ⇒ result trao 0
  r = mkJob([{ p: { id: mine.id, name: mine.name }, dmg: 500 }, { p: B, dmg: 500 }], { win: true, diff: 3 });
  await settleWait(r.job);
  await MAIL.refresh(mine.state);
  const mm = (mine.state.mails || []).find((m) => JSON.stringify(m.params).indexOf("coboss_" + r.job.id + "_" + mine.id) >= 0);
  s0 = bagSnap();
  EV.ReadMessage([mm.id]); await sleep(300);
  const got = delta(s0, bagSnap());
  s0 = bagSnap();
  const resO = CB.result([r.job.id]);
  check(got.g > 0 && resO.self.claimed === false && same(delta(s0, bagSnap()), { g: 0, s: 0, r: 0, k: 0, kk: 0 }), "f) Thư trước ⇒ result trao 0");

  // khe refresh: thư hiện trong hộp (DB chưa đánh dấu), job đã nhận ở result ⇒ ReadMessage trao 0
  r = mkJob([{ p: { id: mine.id, name: mine.name }, dmg: 500 }, { p: B, dmg: 500 }], { win: true, diff: 3 });
  await settleWait(r.job);
  await MAIL.refresh(mine.state);
  const kG = "coboss_" + r.job.id + "_" + mine.id;
  const mg = (mine.state.mails || []).find((m) => JSON.stringify(m.params).indexOf(kG) >= 0);
  CB.result([r.job.id]);
  await Promise.all(Object.values(r.job.claimP || {}));
  await pg("UPDATE mail SET claimed_at = NULL, read_at = NULL WHERE character_id = $1 AND params->>'kind' = $2", [mine.id, kG]);
  mine.state.mails.push(Object.assign({}, mg, { has_read: 0 }));
  s0 = bagSnap();
  EV.ReadMessage([mg.id]); await sleep(300);
  check(same(delta(s0, bagSnap()), { g: 0, s: 0, r: 0, k: 0, kk: 0 }), "f) khe refresh: ReadMessage thư đã nhận ở result ⇒ trao 0");
  check(!!(await kindsOf(mine.id)).find((x) => x.k === kG && x.claimed_at), "f) khe refresh: thư được đánh dấu đã nhận");

  // khởi động lại: BXH còn + thư còn
  const canon = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, Object.keys(o[k]).sort().map((f) => [f, o[k][f]])]));
  const bossBefore = canon(CB._bag(1).board.scores);
  const prevSeq = CB._bag(1).seq;
  await CB.idle();
  STORE.forget(1);
  loadMods();
  await CB.ensureLoaded(1);
  const afterBoard = CB._bag(1).board;
  check(afterBoard && canon(afterBoard.scores) === bossBefore && Object.keys(afterBoard.scores).length > 0, "f) khởi động lại: BXH tuần còn nguyên", bossBefore.slice(0, 80));
  check(CB._bag(1).seq >= prevSeq, "f) số trận (seq) không lùi ⇒ không trùng kind thư", prevSeq + " -> " + CB._bag(1).seq);
  check((await kindsOf(mine.id)).some((x) => x.k === kindWin), "f) khởi động lại: thư quà vẫn còn");

  // ---- g) khởi động lại giữa prepare và chốt: hoàn ĐÚNG thứ đã trừ, đúng 1 lần
  const today = Math.floor(Date.now() / 1000);
  for (const pl of [G, F, E]) await pg("UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc,dayCounts}', '{\"coboss_reward\": 2, \"coboss_help\": 1}'::jsonb, true) WHERE id = $1", [pl.id]);
  await pg("UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc,dayCounts}', '{\"coboss_reward\": 2}'::jsonb, true) WHERE id = $1", [D.id]);
  const bg = CB._bag(1);
  bg.seq += 1;
  const fid = bg.seq;
  bg.inflight[fid] = { id: fid, at: today, code: "X", keys: [
    { pid: G.id, mode: "reward", pay: "free", cost: 1 },     // lượt miễn phí cùng ngày ⇒ trả lượt
    { pid: F.id, mode: "help", pay: "", cost: 0 },           // trợ giúp cùng ngày ⇒ trả lượt trợ giúp
    { pid: E.id, mode: "reward", pay: "bag", cost: 1 },      // chìa túi ⇒ thư chìa
  ] };
  bg.seq += 1;
  const fid2 = bg.seq;
  bg.inflight[fid2] = { id: fid2, at: today - 3 * 86400, code: "Y", keys: [{ pid: D.id, mode: "reward", pay: "free", cost: 1 }] };   // lượt miễn phí qua ngày ⇒ thư chìa
  await CB.dirty(1);
  for (let i = 0; i < 2; i += 1) {
    STORE.forget(1);
    loadMods();
    await CB.initAll();
    await CB.idle();
  }
  const dcOf = async (pl) => ((await pg("SELECT data->'misc'->'dayCounts' AS d FROM characters WHERE id = $1", [pl.id]))[0] || {}).d || {};
  const mk = async (pl, id) => (await kindsOf(pl.id)).filter((x) => x.k === "coboss_refund_" + id + "_" + pl.id).length;
  check((await dcOf(G)).coboss_reward === 1 && (await mk(G, fid)) === 0, "g) lượt miễn phí cùng ngày ⇒ trả lại lượt (2→1), không thư; chạy lại 2 lần vẫn 1 lần");
  check((await dcOf(F)).coboss_help === 0 && (await mk(F, fid)) === 0, "g) lượt trợ giúp cùng ngày ⇒ trả lại (1→0)");
  check((await mk(E, fid)) === 1 && (await dcOf(E)).coboss_reward === 2, "g) chìa trong túi ⇒ đúng 1 thư Chìa sắt, không đụng lượt");
  check((await mk(D, fid2)) === 1 && (await dcOf(D)).coboss_reward === 2, "g) lượt miễn phí qua ngày ⇒ thư 1 Chìa sắt");
  const arow = (await pg("SELECT attachments FROM mail WHERE character_id = $1 AND params->>'kind' = $2", [E.id, "coboss_refund_" + fid + "_" + E.id]))[0];
  check(arow && JSON.stringify(arow.attachments).indexOf("10410") > 0 && !Object.keys(CB._bag(1).inflight).length, "g) thư hoàn là Chìa sắt 10410; danh sách trận dở dang trống");

  // J321 — số người TỐI THIỂU theo độ khó (min_members_1..4 = 1/2/3/3): prepare từ chối phòng thiếu người.
  const mem = (n) => Array.from({ length: n }, (_, i) => ({ pid: 900000 + i, name: "x" + i, heroes: [1], ready: true }));
  const tryPrep = (n, diff) => { try { const r = CB._prepare({ sid: 1, code: "ZZ", diff, members: mem(n), version: 0 }, "t321"); return r && r.fail ? JSON.stringify(r.fail) : "OK"; } catch (e) { return "EXC " + e.message; } };
  check([1, 2, 3, 4].map((d) => CB.minMembers(d)).join("/") === "2/2/3/3", "J356b 21/11: min_members mặc định 2/2/3/3", [1, 2, 3, 4].map((d) => CB.minMembers(d)).join("/"));
  check(/cần ít nhất 3 người/.test(tryPrep(2, 3)) && /cần ít nhất 3 người/.test(tryPrep(2, 4)), "J321) độ khó 3/4 với 2 người ⇒ bị từ chối, nêu rõ số người", tryPrep(2, 3));
  check(!/cần ít nhất/.test(tryPrep(3, 3)) && !/cần ít nhất/.test(tryPrep(3, 4)), "J321) độ khó 3/4 với 3 người ⇒ qua cổng số người", tryPrep(3, 3).slice(0, 80));
  check(/cần ít nhất 2 người/.test(tryPrep(1, 1)) && !/cần ít nhất/.test(tryPrep(2, 1)) && !/cần ít nhất/.test(tryPrep(2, 2)), "J356b 21/11: độ khó 1 cần ≥2 người (như Raid gốc), đủ 2 thì mở", JSON.stringify({ d1_1: tryPrep(1, 1).slice(0, 70), d1_2: tryPrep(2, 1).slice(0, 70), d2_2: tryPrep(2, 2).slice(0, 70) }));

  // ---- J335) quà Hoa Hồng 8×d + Chìa bạc theo độ khó; promised = received
  {
    const one = (win, diff, first, extra) => CB.rulesOf({ win, diff, bossHpPct: win ? 100 : 50, rows: [Object.assign({ pid: 1, dmg: 100, mode: "reward", winBefore: !first, helpNo: 0 }, extra || {})] })[0];
    const SK = [0, 1, 2, 3, 5];
    for (const dd of [1, 4]) {
      const w = one(true, dd, false), ck = Math.min(1.5, Math.max(0.25, 1));
      check(sum(w.cells, 1, 10120) === Math.round(8 * dd * ck) && sum(w.cells, 1, 10420) === SK[dd] && sum(w.cells, 3) === Math.round(CB_T("reward_gold_base") * dd * ck), "J335) thắng độ khó " + dd + ": Hoa Hồng 8×d, Chìa bạc " + SK[dd], JSON.stringify(w.cells));
    }
    const f = one(true, 4, true);
    check(sum(f.cells, 1, 10420) === Math.floor(5 * 1.5) + 4 && sum(f.cells, 1, 10410) === 0 && f.cells.filter((c) => c.item_id === 10420).length === 1, "J335) thắng lần đầu độ khó 4: Chìa bạc ⌊5×1.5⌋ + 4, KHÔNG có Chìa sắt (J336)", JSON.stringify(f.cells));
    const lo = one(false, 4, false);
    check(sum(lo.cells, 1, 10420) === 0 && sum(lo.cells, 1, 10120) > 0, "J335) thua: không Chìa bạc, vẫn có Hoa Hồng theo công thức thua", JSON.stringify(lo.cells));
    const h = one(true, 1, false, { mode: "help" });
    check(sum(h.cells, 3) === 200000 && sum(h.cells, 4) === 20 && sum(h.cells, 1, 10120) === 1 && !sum(h.cells, 1, 10420), "J335) trợ giúp: 200k + 20 KC + 1 Hoa Hồng, không Chìa bạc", JSON.stringify(h.cells));
    const sm = CB.rulesOf({ win: true, diff: 1, bossHpPct: 100, rows: [{ pid: 1, dmg: 20, mode: "reward", winBefore: true, helpNo: 0 }, { pid: 2, dmg: 80, mode: "reward", winBefore: true, helpNo: 0 }] });
    check(sum(sm[0].cells, 1, 10420) >= 1 && Number.isInteger(sum(sm[0].cells, 1, 10420)), "J335) hệ số nhỏ vẫn tối thiểu 1 Chìa bạc", JSON.stringify(sm[0].cells));
    const TB = { 1: [5000000, 600, 200, 50], 2: [4000000, 450, 150, 40], 3: [3000000, 350, 120, 30], 5: [1500000, 200, 60, 15], 20: [600000, 80, 25, 5] };
    for (const rk of [1, 2, 3, 5, 20]) {
      const rc = CB.rankCells(rk), e = TB[rk];
      check(sum(rc, 3) === e[0] && sum(rc, 4) === e[1] && sum(rc, 1, 10120) === e[2] && sum(rc, 1, 10420) === e[3] && sum(rc, 1, 10410) === 0 && rc.length === 4, "J336) BXH hạng " + rk + " đúng bảng " + e.join("/") + ", không Chìa sắt", JSON.stringify(rc));
    }
    const r1 = CB.rankCells(1);
    check(CB.rankCells(51).length === 0, "J336) hạng 51 không có quà");
    const items = require(path.join(SRV, "rank_rewards")).mailItems ? 1 : 0;
    check(items === 1 && r1.every((c) => c.type && c.amount > 0), "J335) ô BXH hợp lệ để gửi thư (type + amount > 0)");
  }

  console.log("TỔNG: " + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("LỖI: " + (e && e.stack || e)); process.exit(2); });

function CB_T(k) { return Number(require(path.join(SRV, "tunables")).get("coboss." + k)); }
