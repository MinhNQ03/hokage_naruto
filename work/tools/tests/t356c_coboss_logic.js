// J356c — 2 LỖI LOGIC Huyết Nguyệt (CoBoss) người dùng phát hiện khi soát J356:
//   (1) chế độ THƯỞNG mà góp dưới min_share_pct / 0 sát thương: mỗi trận đều được quà trợ giúp ⇒ 15 trận/ngày
//       là 15 lần quà, vượt hạn coboss.help_daily (bug: quà trợ giúp vô hạn).
//   (2) tự bắt đầu (sweep → prepare) không tôn trọng nextReadyAt như start() ⇒ mở trận mới đè trận đang chiếu.
//   MOCK_PORT=53957 PGDATABASE=ninja_test node work/tools/tests/t356c_coboss_logic.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j356c", process.env.T356C_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 53957, adminPort: PORTS.adminPort(0, "T356C_ADMIN_PORT") });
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
    id: b.seq, sid: 1, code: o.code || ("T356C" + b.seq), diff: o.diff || 1, at: Math.floor(Date.now() / 1000), playAt: 0, room: null,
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
  const p = await H.playAs(1, "g356c" + tag + STAMP);
  const own = Object.keys((await H.rpc("GetHeros", [], p.ws)).heros || {}).map(Number);
  const cat = (require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json")).hero || [])
    .map((r) => Number(r.id)).filter((id) => id >= 10000 && id < 10500);
  cat.unshift(...STRONG);
  for (const hid of cat.filter((id) => own.indexOf(id) < 0).slice(0, 8)) {
    await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "J356c ninja" }));
  }
  await waitPending(p.accountId);
  try { p.ws.close(); } catch (e) { /* đóng */ }
  p.name = "J356C" + tag;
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

  // ================= ca1: quà trợ giúp ở chế độ THƯỞNG phải có HẠN (help_daily), không vô hạn =================
  const helpDaily = Math.max(1, Math.round(T("help_daily")));
  const keyEvery = Math.max(1, Math.round(T("key_help_every")));
  const helpCount = () => Number((((S.onlineState(A.id).misc || {}).dayCounts) || {}).coboss_help) || 0;
  const rewardCount = () => Number((((S.onlineState(A.id).misc || {}).dayCounts) || {}).coboss_reward) || 0;
  const setReward = (n) => { S.onlineState(A.id).misc.dayCounts.coboss_reward = n; };
  let withGift = 0, noGift = 0, refunded = 0, asHelpOk = 0, keys = 0, keyGiftBattles = [], lastRows = [];
  for (let i = 1; i <= helpDaily + 5; i += 1) {
    const before = helpCount();
    setReward(1);
    const job = mkJob([{ p: A, dmg: 0 }, { p: B, dmg: 1000 }], { win: true, diff: 1, helpNo: before, pay: i === 1 ? "bag" : "" });
    await settleWait(job);
    const row = job.rows[0], cells = cellsOf(job, A);
    if (i === 1) check(row.reason === "low_share" && row.as_help === true, "ca1 trận 1: góp 0% ở chế độ thưởng ⇒ low_share + as_help (tính là lượt trợ giúp)", "reason=" + row.reason);
    if (cells.length) {
      withGift += 1;
      if (row.as_help === true) asHelpOk += 1;
      const k = sum(cells, 1, 10410);
      if (k) { keys += k; keyGiftBattles.push(i); }
    } else { noGift += 1; lastRows.push(row); }
    if (rewardCount() === 0) refunded += 1;
    if (helpCount() !== Math.min(helpDaily, before + (cells.length ? 1 : 0))) {
      check(false, "ca1 trận " + i + ": coboss_help phải tăng đúng 1 khi có quà", "before=" + before + " after=" + helpCount());
    }
  }
  check(withGift === helpDaily, "ca1 15 trận góp 0% ⇒ ĐÚNG " + helpDaily + " trận có quà trợ giúp (hết là thôi)", "withGift=" + withGift);
  check(noGift === 5, "ca1 " + (helpDaily + 5) + " trận ⇒ 5 trận sau khi hết lượt KHÔNG có quà", "noGift=" + noGift);
  check(helpCount() === helpDaily, "ca1 DB coboss_help = " + helpDaily + " (KHÔNG phải " + (helpDaily + 5) + ")", "help=" + helpCount());
  check(refunded === helpDaily + 5, "ca1 cả " + (helpDaily + 5) + " trận đều HOÀN lượt thưởng (coboss_reward 1→0)", "refunded=" + refunded);
  check(asHelpOk === withGift, "ca1 mọi trận có quà đều đánh dấu as_help (ô kết quả/màn hình)", "asHelp=" + asHelpOk + "/" + withGift);
  check(keys === Math.floor(helpDaily / keyEvery) && keyGiftBattles.join(",") === [keyEvery, keyEvery * 2, keyEvery * 3].join(","),
    "ca1 +1 Chìa sắt mỗi " + keyEvery + " lượt trợ giúp (mốc " + keyGiftBattles.join("/") + ")", "keys=" + keys);
  await sleep(400);
  const intros = (await pg("SELECT params->>'intro' AS i FROM mail WHERE character_id = $1 AND params->>'intro' LIKE '%Góp dưới%'", [A.id])).map((r) => r.i);
  check(intros.some((x) => x && x.indexOf("tính là lượt trợ giúp") >= 0), "ca1 thư quà nói rõ 'tính là lượt trợ giúp'", String(intros.length) + " thư");
  check(noGift === 5 && lastRows.every((r) => r.as_help === false), "ca1 5 trận hết lượt: as_help=false (màn kết quả báo 'đã hết lượt trợ giúp hôm nay')", JSON.stringify(lastRows.map((r) => [r.reason, r.as_help])));
  // màn kết quả lấy chữ từ client: CoBossHub.reasonText phải nêu đúng cả 2 nhánh.
  const hubSrc = require("fs").readFileSync(path.join(__dirname, "../../client/src/modules/coboss/CoBossHub.js"), "utf8");
  check(hubSrc.indexOf("đã hết lượt trợ giúp hôm nay") >= 0 && hubSrc.indexOf("tính là lượt trợ giúp") >= 0, "ca1 CoBossHub.reasonText nêu rõ 2 nhánh (tính là lượt trợ giúp / đã hết lượt trợ giúp hôm nay)");
  const refundMail = await pg("SELECT count(*)::int AS n FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'coboss_refund_%'", [A.id]);
  check(Number((refundMail[0] || {}).n) === 1, "ca1 trả bằng túi ⇒ vẫn có thư hoàn 1 Chìa sắt (đúng 1 lần)", JSON.stringify(refundMail[0]));

  // ================= ca2: tự bắt đầu KHÔNG được đè trận đang chiếu (nextReadyAt) =================
  const now = () => Math.floor(Date.now() / 1000);
  asPlayer(A);
  const created = CB.create([1, 1]);
  const code = created.room && created.room.code;
  asPlayer(B);
  CB.join([code]);
  const room = CB._bag(1).rooms[code];
  const hid = Object.keys(S.onlineState(A.id).heroes || {}).map(Number).concat(Object.keys(S.onlineState(B.id).heroes || {}).map(Number));
  room.members.forEach((m, i) => { m.heroes = [hid[i]]; m.ready = true; });
  const lockAt = now() + 8;
  room.state = "wait"; room.nextReadyAt = lockAt; room.touchedAt = now(); room.autoAt = 0;

  // giả lập phòng ĐỦ người (capOf = 5) chỉ để đo reschedule; 3 người giả không tham gia trận nào.
  // J430: khoá chỉ còn hiệu lực khi CÒN người đang xem thật ⇒ người giả x1 đang xem trận.
  const fakes = [1, 2, 3].map((i) => ({ pid: 90000 + i, name: "x" + i, ready: true, heroes: [10760 + i], watching: i === 1 }));
  room.members.push(...fakes);
  asPlayer(A);
  CB.ready([1, 0]);
  check(Number(room.autoAt) >= lockAt, "ca2 reschedule: autoAt (" + room.autoAt + ") >= nextReadyAt (" + lockAt + ") — không hẹn giờ đè trận đang chiếu");
  const s1 = CB.start([]);
  const s1txt = JSON.stringify(s1);
  check(s1txt.indexOf("Đồng đội đang xem trận") >= 0 && !s1.battle, "ca2 start() khi đang chiếu trận ⇒ báo chờ (khoá nằm ở prepare)", s1txt.slice(0, 120));
  // autoAt bị ép về hiện tại (như code TRƯỚC fix): sweep gọi prepare ⇒ phải bị chặn, không tạo trận mới.
  const nb = Object.keys(CB._bag(1).battles).length;
  room.autoAt = now(); room.touchedAt = now();
  CB.sweep(1, now() + 1);
  check(room.state === "wait" && Object.keys(CB._bag(1).battles).length === nb && !room.battleId, "ca2 sweep (tự bắt đầu) khi đang chiếu trận ⇒ KHÔNG mở trận mới", "state=" + room.state);
  check(Number(room.autoAt) === 0, "ca2 sweep bị chặn ⇒ autoAt về 0 (không đè tiếp)");
  // qua mốc: bỏ người giả, hết khoá ⇒ tự bắt đầu chạy như cũ.
  room.members.splice(2, 3);
  room.nextReadyAt = now() - 1; room.autoAt = now(); room.touchedAt = now();
  CB.sweep(1, now() + 1);
  check(room.state === "sim" && !!CB._bag(1).battles[room.battleId], "ca2 sau mốc nextReadyAt ⇒ tự bắt đầu chạy lại bình thường", "state=" + room.state);

  console.log("\n" + (fails ? "FAIL" : "PASS") + " t356c: " + passes + " pass / " + fails + " fail");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("ERROR t356c:", e && e.stack || e); process.exit(1); });
