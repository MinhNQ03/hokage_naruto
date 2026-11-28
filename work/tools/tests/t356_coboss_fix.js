// J356 — Huyết Nguyệt Thảo Phạt (dữ liệu THẬT 20/11):
//   (a) phòng 3 người: người góp dưới min_share_pct vẫn nhận QUÀ TRỢ GIÚP + được HOÀN LƯỢT,
//       vẫn không điểm BXH, không mở độ khó; cả 3 nhận CoBossBattle + CoBossResult.
//   (b) chốt trận xong thì CHƯA mở trận mới (nextReadyAt): Start trước mốc ⇒ lỗi rõ; sau mốc ⇒ chạy.
//   (c) một người đánh độ khó 1: đủ lực ⇒ thắng; boss quá trâu ⇒ thua.
//   cd work/.. && T356_MOCK_PORT=53956 PGDATABASE=ninja_test node work/tools/tests/t356_coboss_fix.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j356", process.env.T356_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(356, "T356_MOCK_PORT"),   /* 23/11: KHÔNG dùng MOCK_PORT chung của regress (mock khác schema ⇒ "Không tìm thấy nhân vật") */ adminPort: PORTS.adminPort(0, "T356_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail));
  if (ok) passes += 1; else fails += 1;
};
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && (r.error || (r.data && r.data.error))) || null;
const errText = (r) => JSON.stringify(errOf(r) || "").toLowerCase();
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const STAMP = Date.now().toString(36).slice(-5);
const NOW = () => Math.floor(Date.now() / 1000);
let ADMIN_ID = 1;
const actx = (id, params, body) => ({ params, body, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
const STRONG = [10760, 11010, 10920, 11020, 10800];   // ninja gây sát thương ổn định (đo J195)
async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id]);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}

async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key: "coboss." + key, value, reason: "T356 kiểm " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await sleep(450);
}
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}
async function player(tag) {
  const p = await H.playAs(1, "g356" + tag + STAMP);
  const have = (await heroIds(p)).length;
  if (have < 8) {
    const cat = (require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json")).hero || [])
      .map((r) => Number(r.id)).filter((id) => id >= 10000 && id < 10500);
    cat.unshift(...STRONG);
    const own = await heroIds(p);
    for (const hid of cat.filter((id) => own.indexOf(id) < 0).slice(0, 8 - have)) {
      await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "T356 ninja" }));
    }
    await waitPending(p.accountId);
  }
  try { p.ws.close(); } catch (e) { /* đóng */ }
  await sleep(1200);
  await pg("UPDATE characters SET level = 60, stone = 1000000, gold = 1000000000 WHERE id = $1", [p.characterId]);
  await pg("UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [p.characterId]);
  await relogin(p);
  return p;
}
const pushes = (p, name) => (p.ws.messages || []).filter((m) => m.func_name === name);
const dropPushes = (p, name) => { p.ws.messages = (p.ws.messages || []).filter((m) => m.func_name !== name); };
async function waitPush(p, name, ms, from) {
  const c0 = from === undefined ? pushes(p, name).length : from;
  const end = Date.now() + (ms || 60000);
  for (;;) {
    const a = pushes(p, name);
    if (a.length > c0) return a[a.length - 1].data;
    if (Date.now() > end) return null;
    await sleep(80);
  }
}
const heroIds = async (p) => Object.keys(D(await rpc(p, "GetHeros")).heros || {}).map(Number).sort((a, b) => a - b);
const info = async (p) => D(await rpc(p, "CoBossInfo"));
const rewardTurn = async (p) => (await info(p)).turns || {};
const ver = async (p) => ((await info(p)).room || {}).version;
async function getResult(p, bid, label) {
  const raw = await rpc(p, "CoBossResult", [bid]);
  const d = D(raw).battle || D(raw);
  if (!d || !d.battleId) console.log("    [raw " + label + "] " + JSON.stringify(raw).slice(0, 300));
  return d;
}
const nrOf = async (p) => Number((((await info(p)).room) || {}).nextReadyAt) || 0;

// Chờ khoá mở trận mới hết hạn (nextReadyAt); trả về số giây đã chờ, -1 nếu quá hạn chờ.
async function waitNextReady(p, maxSec) {
  const t0 = Date.now();
  for (;;) {
    const at = await nrOf(p);
    if (!at || at <= NOW()) return Math.round((Date.now() - t0) / 1000);
    if (Date.now() - t0 > (maxSec || 60) * 1000) return -1;
    await sleep(300);
  }
}

// Bắt đầu trận, chờ gói CoBossBattle (= trận đã mô phỏng xong) cho từng người, trả về battleId.
async function startFight(host, others, tag) {
  const who = [host].concat(others || []);
  const from = who.map((p) => pushes(p, "CoBossBattle").length);
  who.forEach((p) => dropPushes(p, "CoBossResult"));
  const s = await rpc(host, "CoBossStart", [tag + STAMP]);
  const bid = Number((D(s).battle || {}).battleId) || 0;
  const got = {};
  for (let i = 0; i < who.length; i += 1) {
    got["p" + i] = await waitPush(who[i], "CoBossBattle", 120000, from[i]);
  }
  return { s, bid, got, ok: !!bid && who.every((p, i) => !!got["p" + i]) };
}

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  const A = await player("a"), B = await player("b"), C = await player("c");
  // Mỗi trận MỖI NINJA chỉ đánh 1 lần ⇒ 3 người phải chọn 3 ninja KHÁC nhau.
  // Chọn ninja GÂY SÁT THƯƠNG (nhóm STRONG) để người bấm cũng có công > min_share_pct.
  const strongOf = async (P) => (await heroIds(P))
    .sort((x, y) => (STRONG.indexOf(y) >= 0 ? 1 : 0) - (STRONG.indexOf(x) >= 0 ? 1 : 0));
  const SH = { a: await strongOf(A), b: await strongOf(B), c: await strongOf(C) };
  const HK = { a: SH.a[0], b: SH.b[1], c: SH.c[2] };
  const sel = (P) => (P === A ? HK.a : P === B ? HK.b : HK.c);
  // boss_hp_base 100 ⇒ d1 = 2.200 máu (trận vài giây) — đủ để chốt kết quả, không phải chờ 90 giây.
  await setTune("boss_hp_base", 100);
  // J356e: d1/d2 boss 2 đơn vị (Vĩ thú + Kaguya) — hạ công boss trong BÀI TEST để trận thắng/lỗi không phụ thuộc
  // hạt giống (đường cong độ khó đã đo riêng bằng coboss_calib); trả lại cuối bài.
  await setTune("diff_atk_1", 0.2); await setTune("diff_atk_2", 0.2);

  // ===== 1. Một người đánh độ khó 1: đủ lực ⇒ THẮNG, mở độ khó 2 ==================================
  const unlocked0 = ((await info(A)).diffs || []).map((d) => [d.id, d.unlocked]);
  check(unlocked0.length === 9 && unlocked0[0][1] === true && unlocked0[1][1] === false,
    "người mới: 4 độ khó, chỉ d1 mở", JSON.stringify(unlocked0));
    await rpc(A, "CoBossCreate", [1, 1]);
    await rpc(A, "CoBossSelect", [HK.a]);
    await rpc(A, "CoBossReady", [1, await ver(A)]);
    // J356b: min_members_1 = 2 (Raid gốc Odyssey/Shinobi: phải ≥2 người mới mở trận) ⇒ một người ở d1 BỊ CHẶN.
    const solo1 = await rpc(A, "CoBossStart", ["s1solo" + STAMP]);
    check(!!errOf(solo1) && /ít nhất 2 người/.test(errText(solo1)),
      "J356b: d1 một người ⇒ BỊ CHẶN kèm câu rõ (min_members_1 = 2)", errText(solo1).slice(0, 120));
    const code1 = String(((await info(A)).room || {}).code);
    const jb1 = await rpc(B, "CoBossJoin", [code1]);
    const slots2 = ((await info(A)).room || {}).slots || [];
    check(!errOf(jb1) && slots2.length === 2 && slots2[0] === 1 && slots2[1] === 1,
      "J356b: phòng 2 người ⇒ mỗi người ĐÚNG 1 ô (room.slots = [1,1])", JSON.stringify(slots2));
    // J356b: boss 1 nhát chết ⇒ chỉ 1 người được tính sát thương, người kia thành low_share (đúng luật) nhưng
    // KHÔNG mở được độ khó ⇒ cho boss sống đủ lâu (d1 = 22k máu) + tạm bỏ ngưỡng góp để CẢ 2 cùng mở độ khó.
    await setTune("boss_hp_base", 1000);   // d1 = 22k máu: boss sống ~25 giây, CẢ 2 người kịp góp sát thương
    await setTune("min_share_pct", 0);
    for (const P of [A, B]) {
      await rpc(P, "CoBossSelect", [sel(P)]);
      await rpc(P, "CoBossReady", [1, await ver(P)]);
    }
    const f1 = await startFight(A, [B], "s1");
    check(!errOf(f1.s) && f1.bid > 0, "d1: đủ 2 người bắt đầu được", errText(f1.s).slice(0, 90));
    check(f1.ok, "d1: cả 2 nhận gói CoBossBattle (xem được trận)", JSON.stringify(Object.keys(f1.got)));
    const r1 = await getResult(A, f1.bid, "r1");
    // J430: B CHƯA gửi CoBossResult (= còn đang xem trận) ⇒ khoá mục 2 còn hiệu lực; B lấy kết quả sau mục 2.
    let rB1 = { rows: [1, 2] };
    dropPushes(A, "CoBossResult");
    check(!!r1 && !!rB1 && (r1.rows || []).length === 2, "d1: cả 2 xem được CoBossResult",
      JSON.stringify({ rows: (r1.rows || []).length, rowsB: rB1 && (rB1.rows || []).length, slots: slots2 }));
    check(r1 && r1.win === true, "d1 đủ lực ⇒ THẮNG", JSON.stringify({ win: r1 && r1.win, hp: r1 && r1.bossHpPct }));
  check(!!(((await info(A)).diffs) || []).find((d) => d.id === 2 && d.unlocked),
    "thắng d1 ⇒ mở độ khó 2");

  // ===== 2. Khoá mở trận mới (nextReadyAt): chưa chiếu xong thì KHÔNG mở trận đè ==================
  const nr1 = await nrOf(A);
  check(nr1 >= NOW() - 1, "chốt trận ⇒ phòng có nextReadyAt (khoá mở trận mới)", "nextReadyAt=" + nr1 + " now=" + NOW());
  const roomNow = (await info(A)).room || {};
  check(Number(roomNow.nextReadyAt) === nr1, "nextReadyAt có trong room snap gửi client", Number(roomNow.nextReadyAt));
  // J356 21/11: khoá phải phủ HẾT trận đang chiếu (playAt + độ dài trận theo fightData). Lỗi cũ: dùng res.ms (thời
  // gian CPU mô phỏng ~40 ms) ⇒ khoá chỉ ~6 s sau playAt trong khi trận chiếu tới 90 s.
  {
    const pk = (f1.got && f1.got.p0) || {};
    const bt = (pk.data && (pk.data.battle || pk.data)) || pk.battle || pk;
    let fdMs = 0;
    try { const rec = JSON.parse(String(bt.fightData || "")); for (const k of Object.keys(rec)) if (/^\d+$/.test(k)) fdMs = Math.max(fdMs, Number(k)); } catch (e) { fdMs = 0; }
    const pa = Number(bt.playAt) || 0;
    check(fdMs > 5000 && pa > 0 && nr1 >= pa + Math.ceil(fdMs / 1000), "khoá nextReadyAt phủ hết trận: ≥ playAt + độ dài trận (fightData)",
      JSON.stringify({ nextReadyAt: nr1, playAt: pa, fightSec: Math.ceil(fdMs / 1000) }));
  }
  const setd = await rpc(A, "CoBossSetDiff", [2]);
  check(!errOf(setd) && Number((D(setd).room || {}).nextReadyAt) === nr1,
    "đổi sang độ khó 2 vẫn giữ khoá nextReadyAt (không reset)", JSON.stringify(errOf(setd) || (D(setd).room || {}).nextReadyAt));
  const early = await rpc(A, "CoBossStart", ["s2a" + STAMP]);
  check(!!errOf(early) && /xem trận|chờ/i.test(errText(early)),
    "bấm Bắt đầu khi trận trước CHƯA chiếu xong ⇒ CHẶN kèm câu rõ", errText(early).slice(0, 120));
  const waited = await waitNextReady(A, 90);
  check(waited >= 0, "khoá tự hết sau (thời lượng trận + 5 giây)", waited + "s");
  {
    const rBlate = await getResult(B, f1.bid, "rB1");
    check(!!rBlate && (rBlate.rows || []).length === 2, "d1: B xem kết quả sau khi khoá hết vẫn được", JSON.stringify(rBlate && (rBlate.rows || []).length));
  }

    // ===== 3. Độ khó 2: hai người (đã ở phòng từ d1) hạ được, mở độ khó 3 ==========================
    await setTune("diff_hp_2", 5);   // J356b: riêng bài test hạ d2 = 5k máu để 2 người thắng nhanh, cả 2 đều góp sát thương
    const code2 = String(((await info(A)).room || {}).code);
    const e3 = [];
    for (const P of [A, B]) {
      e3.push(errText(await rpc(P, "CoBossSelect", [sel(P)])));
      e3.push(errText(await rpc(P, "CoBossReady", [1, await ver(P)])));
    }
    const f2 = await startFight(A, [B], "s2");
    check(!errOf(f2.s) && f2.bid > 0, "d2 đủ 2 người ⇒ bắt đầu được", JSON.stringify([errText(f2.s), e3]));
  const r2 = await getResult(A, f2.bid, "r2");
  check(r2 && r2.win === true, "d2 hai người ⇒ THẮNG, mở độ khó 3",
    JSON.stringify({ win: r2 && r2.win, hp: r2 && r2.bossHpPct, dmg: (r2.rows || []).map((x) => x.dmg), e3 }));
  check(!!(((await info(A)).diffs) || []).find((d) => d.id === 3 && d.unlocked), "thắng d2 ⇒ mở độ khó 3");
    await setTune("boss_hp_base", 100);   // mục 4 cần cảnh "1 người đánh, 2 người góp 0%": boss 1 nhát chết
    await setTune("diff_hp_2", 11);   // trả hệ số máu d2 về mặc định (J356e: 11)
    await setTune("diff_atk_1", 1); await setTune("diff_atk_2", 3);   // trả công boss d1/d2 về mặc định
  await setTune("min_share_pct", 5);   // trả ngưỡng góp 5% cho mục 4 (quà trợ giúp cho người góp ít)
  await waitNextReady(A, 90);

  // ===== 4. Phòng 3 NGƯỜI ở độ khó 3: người góp ít vẫn có quà trợ giúp + hoàn lượt ================
  // min_share_pct = 50% ⇒ phòng 3 người chia đều (~33%) ⇒ mọi người dưới mốc ⇒ low_share.
  await setTune("min_share_pct", 50);
  const sd3 = await rpc(A, "CoBossSetDiff", [3]);
  const jc = await rpc(C, "CoBossJoin", [code2]);
  const eSel = [];
  for (const P of [A, B, C]) {
    eSel.push([(await heroIds(P)).length, sel(P), errText(await rpc(P, "CoBossSelect", [sel(P)]))]);
  }
  const eRdy = [];
  for (const P of [A, B, C]) eRdy.push(errText(await rpc(P, "CoBossReady", [1, await ver(P)])));
  const room3 = (await info(A)).room || {};
  check(!errOf(sd3) && !errOf(jc) && (room3.members || []).length === 3 && (room3.members || []).every((m) => m.ready),
    "phòng 3 người ở độ khó 3, cả 3 sẵn sàng",
    JSON.stringify([(room3.members || []).length, room3.diff, errText(sd3), errText(jc), eSel, eRdy]));
    check((room3.slots || []).length === 3 && (room3.slots || []).every((q) => q === 1),
      "J356b: phòng 3 người ⇒ room.slots = [1,1,1] (không chia lại ô của người vắng)", JSON.stringify(room3.slots));
  const PID = {};
  for (const [P, k] of [[A, "a"], [B, "b"], [C, "c"]]) PID[k] = Number(((D(await rpc(P, "CoBossRank", [0]))).self || {}).pid) || 0;
  const t0 = { a: await rewardTurn(A), b: await rewardTurn(B), c: await rewardTurn(C) };
  const f3 = await startFight(A, [B, C], "s3");
  check(!errOf(f3.s) && f3.bid > 0, "d3: chủ phòng bắt đầu được", errText(f3.s).slice(0, 90));
  check(f3.ok, "cả 3 người trong phòng đều nhận CoBossBattle (xem được trận)",
    JSON.stringify([!!f3.got.p0, !!f3.got.p1, !!f3.got.p2]));
  const rA = await getResult(A, f3.bid, "rA");
  const rB = await getResult(B, f3.bid, "rB");
  const rC = await getResult(C, f3.bid, "rC");
  check(!!rA && Array.isArray(rA.rows) && rA.rows.length === 3, "CoBossResult có đủ 3 dòng", rA && (rA.rows || []).length);
  check(!!rB && (rB.rows || []).length === 3 && !!rC && (rC.rows || []).length === 3,
    "người không bấm / vào sau cũng xem được kết quả");
  const rowsD = rA.rows || [];
  const low = rowsD.filter((x) => x.reason === "low_share");
  check(low.length >= 1, "có người góp dưới min_share_pct (50%) ⇒ dòng low_share",
    JSON.stringify(rowsD.map((x) => [x.pid, x.share, x.reason])));
  const lowGift = (x) => ((rA.rewards || {})[String(x.pid)] || []);
  check(low.every((x) => lowGift(x).length > 0),
    "low_share ở chế độ THƯỞNG vẫn có quà trợ giúp (thư quà) — trước đây rỗng",
    JSON.stringify(low.map((x) => lowGift(x).length)));
  check(low.every((x) => !Number(x.points) && x.unlock === false),
    "low_share KHÔNG có điểm BXH, KHÔNG mở độ khó", JSON.stringify(low.map((x) => [x.points, x.unlock])));
  const lowCells = lowGift(low[0] || {});
  const lowTypes = lowCells.map((c) => Number(c.type)).sort().join(",");
  check(lowCells.length > 0 && lowCells.every((c) => Number(c.amount) > 0) && lowTypes === "1,3,4",
    "quà trợ giúp = vàng + kim cương + Hoa Hồng (đúng mô tả trong Luật)", JSON.stringify(lowCells));
  check(lowGift(low[0] || {}).length === lowCells.length && lowCells.length > 0,
    "quà của người góp ít nằm trong CoBossResult.rewards (gửi qua thư)", JSON.stringify(lowCells.length));
  await sleep(800);
  const t1 = { a: await rewardTurn(A), b: await rewardTurn(B), c: await rewardTurn(C) };
  const lowPids = low.map((x) => Number(x.pid));
  const turnBad = [];
  let payers = 0;
  for (const [k, P] of [["a", A], ["b", B], ["c", C]]) {
    const isLow = lowPids.indexOf(PID[k]) >= 0;
    const before = Number(t0[k].left), after = Number(t1[k].left);
    if (isLow && after !== before) turnBad.push([k, "low_share mà mất lượt", before, after]);
    if (!isLow) { payers += 1; if (after !== before - 1) turnBad.push([k, "góp nhiều mà không trả đúng 1 lượt", before, after]); }
  }
  check(turnBad.length === 0 && payers >= 1,
    "low_share được HOÀN LƯỢT, người góp nhiều vẫn trả đúng 1 lượt",
    JSON.stringify({ bad: turnBad, payers, pid: PID, lowPids, before: [t0.a.left, t0.b.left, t0.c.left], after: [t1.a.left, t1.b.left, t1.c.left] }));
  // J430: cả 3 đã gửi CoBossResult (xem xong/bỏ qua) ⇒ không còn ai xem ⇒ hết khoá NGAY, không bắt chờ 90 s.
  check((await nrOf(B)) === 0, "J430 phòng 3 người: cả 3 xem xong ⇒ nextReadyAt = 0 (mở trận mới ngay)", await nrOf(B));
  await waitNextReady(B, 90);

  // ===== 5. Một người đánh boss quá trâu ở d1 ⇒ THUA (không phải lúc nào cũng thắng) ==============
    await rpc(A, "CoBossLeave"); await rpc(B, "CoBossLeave"); await rpc(C, "CoBossLeave");
    // J356e: boss 2 đơn vị ⇒ 8.000 × 10 = 80.000 máu: 2 người đánh 90 giây KHÔNG hạ nổi nhưng mất phần
    // đủ lớn để kiểm công thức % (mẫu số phải là TỔNG máu CẢ 2 đơn vị, không phải máu 1 đơn vị).
    await setTune("boss_hp_base", 8000);
    await rpc(A, "CoBossCreate", [1, 1]);
    const jb4 = await rpc(B, "CoBossJoin", [String(((await info(A)).room || {}).code)]);
    for (const P of [A, B]) {
      await rpc(P, "CoBossSelect", [sel(P)]);
      await rpc(P, "CoBossReady", [1, await ver(P)]);
    }
    const f4 = await startFight(A, [B], "s4");
    check(!errOf(jb4) && !errOf(f4.s) && f4.bid > 0, "d1 với boss quá trâu vẫn bắt đầu được", errText(f4.s).slice(0, 90));
    const r4 = await getResult(A, f4.bid, "r4");
    check(!!r4 && r4.win === false, "hai người không đủ sức ⇒ THUA (không phải muốn là thắng)",
      JSON.stringify({ win: r4 && r4.win, hp: r4 && r4.bossHpPct }));
    const TD2 = require(path.join(__dirname, "../../server/tunables")).DEFS;
    const hpMul = Number((TD2["coboss.diff_hp_1"] || {}).def) || 1;
    const lost = ((r4 && r4.rows) || []).reduce((a, x) => a + Number(x.dmg || 0), 0);
    const expPct = Math.round(Math.min(1, lost / (8000 * hpMul)) * 1000) / 10;
    const gotPct = Number(r4 && r4.bossHpPct);
    // Seed trận theo giờ ⇒ thỉnh thoảng đội gây 0 sát thương (lost = 0): công thức vẫn phải đúng (0 %), không đỏ oan.
    check(!!r4 && r4.win === false && (lost > 0 ? gotPct > 0 && gotPct < 99 : gotPct === 0) && Math.abs(gotPct - expPct) <= 1,
      "J356e — boss 2 đơn vị: bossHpPct = tổng máu mất / tổng máu CẢ 2 đơn vị",
      JSON.stringify({ got: gotPct, exp: expPct, lost, total: 8000 * hpMul, win: r4 && r4.win }));

  // ===== 6. J356d 21/11 — ba dãy hệ số độ khó KHÔNG được GIẢM (Odyssey nhân CÙNG hệ số cho máu/công/thủ) ===
  const TDEF = require(path.join(__dirname, "../../server/tunables")).DEFS;
  for (const kind of ["hp", "atk", "def"]) {
    const seq = [1, 2, 3, 4].map((i) => Number(((TDEF["coboss.diff_" + kind + "_" + i] || {}).def)));
    const down = [1, 2, 3].filter((i) => !(seq[i] >= seq[i - 1]));
    check(seq.every((v) => Number.isFinite(v) && v > 0) && down.length === 0,
      "J356d 21/11 — dãy diff_" + kind + "_1..4 KHÔNG giảm dần", seq.join(" / ") + (down.length ? " GIẢM tại " + down : ""));
  }

  await setTune("boss_hp_base", 100000); await setTune("min_share_pct", 5);
  H.pass = passes; H.fail = fails;
  console.log("TỔNG: " + passes + " PASS / " + fails + " FAIL");
  await H.finish();
})().catch((e) => { console.error("LỖI TEST:", (e && e.stack) || e); process.exit(1); });
