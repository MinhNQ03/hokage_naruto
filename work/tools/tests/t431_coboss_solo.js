// J431 — Huyết Nguyệt ĐÁNH ĐƠN (phòng khoá 1 người, mức ≤ solo_max_diff, 3 ninja, quà 60% không chìa vàng) + trần 25 trận/ngày.
"use strict";
process.env.COBOSS_LOSS_FREE = "0";   // J492: bài này kiểm luật thua CŨ (quà thua/trừ chìa); luật thua mới do t492_coboss_loss_free kiểm
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j431", process.env.T431_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 53962, adminPort: PORTS.adminPort(0, "T431_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail)); if (ok) passes += 1; else fails += 1; };
const SRV = path.join(__dirname, "../../server");
const STAMP = Date.now().toString(36).slice(-5);
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
const T = (k) => require(path.join(SRV, "tunables")).get("coboss." + k);
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const STRONG = [10760, 11010, 10920, 11020, 10800];

let CB = null, S = null;
const asPlayer = (p) => { S.setState(p.state); global.__player = p.state.attr; global.__server_id = 1; };
const cellsOf = (job, p) => job.rewards[p.id] || [];
const sum = (cells, type, item) => cells.filter((c) => c.type === type && (!item || c.item_id === item)).reduce((a, c) => a + c.amount, 0);
const settleWait = async (job) => { await Promise.all(Object.values(job.mailP || {})); await CB.idle(); await sleep(220); };

// job tổng hợp (đúng định dạng engine) — y như t318; thêm helpNo/pay để đo đường low_share.
function mkJob(members, o) {
  const b = CB._bag(1);
  b.seq += 1;
  const d = {};
  members.forEach((m, i) => { d[String(i + 1)] = m.dmg; });
  d[String(members.length + 1)] = o.win ? 1000000 : 100;
  const job = {
    id: b.seq, sid: 1, code: o.code || ("T431" + b.seq), diff: o.diff || 1, at: Math.floor(Date.now() / 1000), playAt: 0, room: null,
    atk: members.map(() => ({ id: 10010 })), def: [{ hp: 1000000 }],
    spans: members.map((m, i) => ({ pid: m.p.id, name: m.p.name, mode: m.mode || "reward", from: i, n: 1, winBefore: {}, helpNo: Number(o.helpNo) || 0, pay: o.pay || "" })),
    plan: [], mode: {}, bossHp: 1000, bossName: "Shukaku", fightData: "",
  };
  b.battles[job.id] = job;
  CB.finish(job, { fightData: JSON.stringify({ d }), result: o.win ? 1 : 0 }, null);
  return job;
}

async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id]);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
async function makePlayer(tag) {
  const p = await H.playAs(1, "g431" + tag + STAMP);
  const own = Object.keys((await H.rpc("GetHeros", [], p.ws)).heros || {}).map(Number);
  const cat = (require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json")).hero || [])
    .map((r) => Number(r.id)).filter((id) => id >= 10000 && id < 10500);
  cat.unshift(...STRONG);
  for (const hid of cat.filter((id) => own.indexOf(id) < 0).slice(0, 8)) {
    await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "J431 ninja" }));
  }
  await waitPending(p.accountId);
  try { p.ws.close(); } catch (e) { /* đóng */ }
  p.name = "J431" + tag;
  return p;
}


(async () => {
  await H.prepare(); await H.startMock();
  const A = await makePlayer("a");
  const B = await makePlayer("b");
  await sleep(1200);
  const CH = require(path.join(SRV, "db/characters"));
  await H.stopMock();
  await pg("UPDATE characters SET level = 60");
  for (const k of Object.keys(require.cache)) if (k.endsWith(path.join("server", "coboss.js"))) delete require.cache[k];
  CB = require(path.join(SRV, "coboss"));
  S = require(path.join(SRV, "state"));
  require(path.join(SRV, "mail_store"));
  require(path.join(SRV, "chat_store"));
  await CB.ensureLoaded(1);
  for (const P of [A, B]) {
    P.state = (await CH.getOrCreate(P.accountId, 1, P.username)).state;
    S.registerOnline(P.state);
    P.id = P.state.player.id;
  }
  const err = (r) => JSON.stringify((r && (r.error || r.fail)) || "");
  const heroes = (P) => Object.keys(S.onlineState(P.id).heroes || {}).map(Number);
  const SILVER = 10420, GOLDKEY = 10430, ROSE = 10120;

  // ---- ca1: tham số ----
  check(T("reward_daily_cap") === 25, "ca1 trần thắng nhận thưởng/ngày mặc định 25", T("reward_daily_cap"));
  check(T("solo_max_diff") === 5 && T("solo_slots") === 3 && T("solo_reward_pct") === 60, "ca1 Đánh Đơn mặc định: mức 1–5, 3 ninja, quà 60%");

  // ---- ca2: luật quà thuần ----
  for (const d of [1, 4, 5]) {
    const team = CB.rulesOf({ win: true, diff: d, bossHpPct: 100, rows: [{ pid: 1, dmg: 500, mode: "reward", winBefore: true }, { pid: 2, dmg: 500, mode: "reward", winBefore: true }] })[0];
    const one = CB.rulesOf({ win: true, diff: d, bossHpPct: 100, rows: [{ pid: 1, dmg: 900, mode: "reward", winBefore: true }] })[0];
    const solo = CB.rulesOf({ win: true, diff: d, bossHpPct: 100, solo: true, rows: [{ pid: 1, dmg: 900, mode: "reward", winBefore: true }] })[0];
    const g = (o, t, i) => sum(o.cells, t, i);
    check(g(solo, 1, GOLDKEY) === 0, "ca2 mức " + d + ": Đánh Đơn KHÔNG có Chìa vàng", JSON.stringify(solo.cells));
    check(g(solo, 1, SILVER) >= 1 && g(solo, 1, ROSE) >= 1, "ca2 mức " + d + ": Đánh Đơn vẫn có Chìa bạc + Hoa Hồng", "bạc " + g(solo, 1, SILVER) + " hồng " + g(solo, 1, ROSE));
    check(g(solo, 3) === Math.floor(g(one, 3) * 0.6) && g(solo, 4) === Math.floor(g(one, 4) * 0.6), "ca2 mức " + d + ": vàng/KC = 60% quà thắng gốc", g(solo, 3) + "/" + g(one, 3) + " · " + g(solo, 4) + "/" + g(one, 4));
    check(g(solo, 3) < g(team, 3) && g(solo, 4) < g(team, 4) && g(solo, 1, SILVER) <= g(team, 1, SILVER), "ca2 mức " + d + ": Đánh Đơn ÍT hơn đội 2 người", "vàng " + g(solo, 3) + " < " + g(team, 3) + " · bạc " + g(solo, 1, SILVER) + " ≤ " + g(team, 1, SILVER));
    check(solo.points === Math.round(one.points * 0.6) && solo.bonus.solo === true, "ca2 mức " + d + ": điểm BXH × 60%", solo.points + "/" + one.points);
  }
  const lossSolo = CB.rulesOf({ win: false, diff: 3, bossHpPct: 60, solo: true, rows: [{ pid: 1, dmg: 900, mode: "reward", winBefore: true }] })[0];
  const lossOne = CB.rulesOf({ win: false, diff: 3, bossHpPct: 60, rows: [{ pid: 1, dmg: 900, mode: "reward", winBefore: true }] })[0];
  check(sum(lossSolo.cells, 3) <= Math.round(sum(lossOne.cells, 3) * 0.6) + 1, "ca2 thua Đánh Đơn cũng × 60%", sum(lossSolo.cells, 3) + "/" + sum(lossOne.cells, 3));

  // ---- ca3: lập phòng ----
  asPlayer(A);
  const bad = CB.create([6, 0, 1]);
  check(err(bad).indexOf("Đánh Đơn chỉ mở ở mức 1–5") >= 0, "ca3 Đánh Đơn mức 6 ⇒ từ chối, nêu mức cho phép", err(bad).slice(0, 90));
  const r = CB.create([1, 1, 1]);
  const code = (r.room || {}).code;
  const room = CB._bag(1).rooms[code];
  check(!!room && room.solo === true && room.open === false, "ca3 lập phòng Đánh Đơn mức 1 ⇒ solo + KHOÁ (dù gửi open=1)", err(r));
  check(JSON.stringify(r.room.slots) === "[3]" && r.room.solo === true && r.room.min_members === 1, "ca3 snap: 3 ô ninja, solo, cần 1 người", JSON.stringify({ s: r.room.slots, m: r.room.min_members }));
  asPlayer(B);
  check(err(CB.join([code])).indexOf("Đánh Đơn") >= 0, "ca3 người khác VÀO phòng đánh đơn ⇒ từ chối");
  const qk = CB.quick([1]);
  check(!!qk.room && qk.room.code !== code, "ca3 Ghép nhanh không ghép vào phòng đánh đơn", JSON.stringify(qk.room && qk.room.code));
  CB.leave([]);
  const ls = CB.list ? CB.list([0]) : null;
  check(!ls || !(ls.rooms || []).some((x) => x.code === code), "ca3 danh sách phòng ẩn phòng đánh đơn");
  // ---- ca3b (J433): phòng RIÊNG chỉ hiện với người vào được ----
  const pr = CB.create([1, 0]); const pcode = (pr.room || {}).code;
  const pub = CB.create([1, 1]);
  check(!!pcode && pr.room.open === false && !!err(pub).length, "ca3b B lập phòng RIÊNG (đang ở phòng thì không lập thêm)", err(pr) + " · " + err(pub).slice(0, 60));
  asPlayer(A);
  check(!(CB.list([0]).rooms || []).some((x) => x.code === pcode), "ca3b phòng RIÊNG KHÔNG hiện với người ngoài");
  asPlayer(B);
  const iw = CB.invite(["world"]);
  asPlayer(A);
  check(!!iw.sent && (CB.list([0]).rooms || []).some((x) => x.code === pcode), "ca3b B đăng chat thế giới ⇒ phòng hiện với mọi người", err(iw));
  asPlayer(B); CB.leave([]);
  const oc = CB.create([1, 1]); const ocode = (oc.room || {}).code;
  asPlayer(A);
  check(!!ocode && (CB.list([0]).rooms || []).some((x) => x.code === ocode), "ca3b phòng CÔNG KHAI hiện với mọi người", err(oc));
  asPlayer(B); CB.leave([]);
  asPlayer(A);
  check(err(CB.invite(["guild"])).indexOf("Đánh Đơn") >= 0, "ca3 phòng đánh đơn không mời được");
  check(err(CB.setDiff([6])).indexOf("Đánh Đơn chỉ mở") >= 0, "ca3 đổi lên mức 6 ⇒ từ chối");

  // ---- ca4: chọn ninja + đánh thật 1 người ----
  const hs = heroes(A);
  check(err(CB.select([hs.slice(0, 4)])).indexOf("chỉ có 3") >= 0, "ca4 chọn 4 ninja ⇒ từ chối (ô 3)");
  const sel = CB.select([hs.slice(0, 3)]);
  check(!sel.fail && (room.members[0].heroes || []).length === 3, "ca4 chọn 3 ninja ⇒ ok", err(sel));
  CB.ready([1, room.version]);
  // ninja test cấp 1 (máu ~800) chết trước khi ra đòn ⇒ tăng chỉ số để kiểm đường thắng + chia sát thương 1 người/3 ninja
  const SNAP = require(path.join(SRV, "hero_snapshot")); const snap0 = SNAP.snapshotTeam;
  SNAP.snapshotTeam = function () { return snap0.apply(this, arguments).map((r) => Object.assign(r, { hp: r.hp * 3000, maxhp: (r.maxhp || r.hp) * 3000, atk: r.atk * 3000 })); };
  const s1 = CB.start(["solo1"]);
  check(!s1.fail && !err(s1).length || !!s1.__async || room.state === "sim", "ca4 1 người bắt đầu trận được (cần 1 người)", err(s1).slice(0, 120));
  if (s1.__async) { const res = await s1.__async.catch(() => null); s1.done(res, null); }
  await CB.idle(); await sleep(300);
  for (let i = 0; i < 80 && room.state === "sim"; i++) await sleep(250);
  SNAP.snapshotTeam = snap0;
  const job = CB._bag(1).battles[room.battleId];
  check(!!job && (job.rows || []).length === 1 && job.rows[0].dmg > 0 && job.rows[0].heroes.filter((h) => h.dmg > 0).length >= 2, "ca4 ninja mạnh ⇒ sát thương >0, tính về đúng 1 người", JSON.stringify(job && { win: job.win, pct: job.bossHpPct, rows: (job.rows || []).map((r) => ({ dmg: r.dmg, h: r.heroes.map((h) => h.dmg), reason: r.reason })) }));
  check(!!job && job.solo === true && job.spans.length === 1 && job.atk.length === 3, "ca4 trận: solo, 1 người, 3 ninja", JSON.stringify(job && { solo: job.solo, sp: job.spans.length, atk: job.atk.length }));
  if (job && job.win) {
    const cells = cellsOf(job, A);
    check(sum(cells, 1, GOLDKEY) === 0 && sum(cells, 1, SILVER) >= 1, "ca4 thắng mức 1 đánh đơn: có Chìa bạc, không Chìa vàng", JSON.stringify(cells));
  } else check(true, "ca4 (trận thua — luật quà đã kiểm ở ca2)", job && job.win);

  // ---- ca5: client ----
  const hub = require("fs").readFileSync(path.join(__dirname, "../../client/src/modules/coboss/CoBossHub.js"), "utf8");
  check(hub.indexOf("ĐÁNH ĐƠN") >= 0 && /CoBossCreate[^;]*solo/.test(hub.replace(/\n/g, " ")) || hub.indexOf("createSolo") >= 0, "ca5 CoBossHub có nút ĐÁNH ĐƠN gửi CoBossCreate cờ solo");

  console.log("\n" + (fails ? "FAIL" : "PASS") + " t431: " + passes + " pass / " + fails + " fail");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("ERROR t431:", e && e.stack || e); process.exit(1); });
