// J430 — Huyết Nguyệt: khoá đang xem, vào phòng đóng qua lời mời/mời bang, tự sẵn sàng.
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j430", process.env.T430_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 53961, adminPort: PORTS.adminPort(0, "T430_ADMIN_PORT") });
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
    id: b.seq, sid: 1, code: o.code || ("T430" + b.seq), diff: o.diff || 1, at: Math.floor(Date.now() / 1000), playAt: 0, room: null,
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
  const p = await H.playAs(1, "g430" + tag + STAMP);
  const own = Object.keys((await H.rpc("GetHeros", [], p.ws)).heros || {}).map(Number);
  const cat = (require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json")).hero || [])
    .map((r) => Number(r.id)).filter((id) => id >= 10000 && id < 10500);
  cat.unshift(...STRONG);
  for (const hid of cat.filter((id) => own.indexOf(id) < 0).slice(0, 8)) {
    await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "J430 ninja" }));
  }
  await waitPending(p.accountId);
  try { p.ws.close(); } catch (e) { /* đóng */ }
  p.name = "J430" + tag;
  return p;
}


(async () => {
  await H.prepare(); await H.startMock();
  const A = await makePlayer("a");
  const B = await makePlayer("b");
  const C = await makePlayer("c");
  await sleep(1200);
  const CH = require(path.join(SRV, "db/characters"));
  await H.stopMock();
  await pg("UPDATE characters SET level = 60");
  for (const k of Object.keys(require.cache)) if (k.endsWith(path.join("server", "coboss.js"))) delete require.cache[k];
  CB = require(path.join(SRV, "coboss"));
  S = require(path.join(SRV, "state"));
  require(path.join(SRV, "mail_store"));
  require(path.join(SRV, "chat_store"));
  const G = require(path.join(SRV, "guild_store"));
  await CB.ensureLoaded(1);
  for (const P of [A, B, C]) {
    P.state = (await CH.getOrCreate(P.accountId, 1, P.username)).state;
    S.registerOnline(P.state);
    P.id = P.state.player.id;
  }
  const now = () => Math.floor(Date.now() / 1000);
  const err = (r) => JSON.stringify((r && (r.error || r.fail)) || "");
  const heroOf = (P, i) => Object.keys(S.onlineState(P.id).heroes || {}).map(Number)[i || 0];

  // ---- dựng phòng ĐÓNG 2 người (A chủ, B mời riêng) ----
  asPlayer(A);
  const code = (CB.create([1, 0]).room || {}).code;
  const room = CB._bag(1).rooms[code];
  room.open = false; room.linkOpen = false;
  asPlayer(C);
  const j0 = CB.join([code]);
  check(err(j0).indexOf("Phòng đang đóng") >= 0, "ca1 phòng đóng, không mời ⇒ C bị từ chối (đối chứng)", err(j0).slice(0, 90));
  // mời riêng (lời mời còn hạn) ⇒ vào được
  CB._bag(1).invites[B.id] = [{ code, from: A.id, expireAt: now() + 120 }];
  asPlayer(B);
  const j1 = CB.join([code]);
  check(!!(j1.room) && room.members.some((m) => m.pid === B.id), "ca1 có lời mời riêng ⇒ B vào phòng đóng được", err(j1));
  // mời bang: room.guildLink = bang của C ⇒ C vào được (tin "bấm để vào" ở chat bang)
  const origEntry = G.entryOf;
  G.entryOf = (pid) => (Number(pid) === C.id ? { guild: { id: 777 } } : origEntry(pid));
  room.guildLink = 777;
  asPlayer(C);
  const j2 = CB.join([code]);
  check(!!(j2.room) && room.members.some((m) => m.pid === C.id), "ca1 phòng đóng + chủ đã MỜI BANG ⇒ người cùng bang bấm vào được", err(j2));
  room.guildLink = 778;
  asPlayer(C); CB.leave([]);
  const j3 = CB.join([code]);
  check(err(j3).indexOf("Phòng đang đóng") >= 0, "ca1 khác bang ⇒ vẫn bị từ chối", err(j3).slice(0, 90));
  G.entryOf = origEntry;

  // ---- ca2: khoá "đang xem trận" chỉ giữ khi CÒN người xem ----
  room.members.forEach((m, i) => { m.heroes = [heroOf(i === 0 ? A : B, 0)]; });
  // giả chốt trận: state result, mọi người đang xem, khoá 60 s
  room.state = "result"; room.battleId = 0; room.nextReadyAt = now() + 60;
  room.members.forEach((m) => { m.ready = false; m.watching = true; });
  asPlayer(A);
  const r1 = CB.ready([1, room.version]);
  check(!r1.error && !r1.fail && room.state === "wait", "ca2 phòng 'result': A bấm sẵn sàng ⇒ ĐƯỢC (prod 27/11 pid 32 bị chặn 3 lần)", err(r1));
  const s1 = CB.start([]);
  check(err(s1).indexOf("Đồng đội đang xem trận") >= 0, "ca2 B còn xem ⇒ A bắt đầu bị chặn, nêu tên người đang xem", err(s1).slice(0, 120));
  asPlayer(B);
  const r2 = CB.ready([1, room.version]);
  check(!r2.error && !r2.fail, "ca2 B xem xong rồi sẵn sàng ⇒ ok", err(r2));
  check(!room.members.some((m) => m.watching) && !room.nextReadyAt, "ca2 không còn ai xem ⇒ nextReadyAt xoá (hết khoá ngay, không chờ 60 s)", JSON.stringify({ nr: room.nextReadyAt }));
  asPlayer(A);
  const s2 = CB.start([]);
  check(!!(s2.battle) || room.state === "sim", "ca2 cả đội sẵn sàng + không ai xem ⇒ bắt đầu được ngay", err(s2).slice(0, 120));
  await CB.idle(); await sleep(300);
  for (let i = 0; i < 60 && room.state === "sim"; i++) await sleep(250);

  // ---- ca3: tự sẵn sàng ----
  room.state = "result"; room.nextReadyAt = now() + 60;
  room.members.forEach((m) => { m.ready = false; m.watching = true; });
  asPlayer(B);
  const a1 = CB.autoReady([1]);
  check(Number(a1.auto_ready) === 1 && S.onlineState(B.id).misc.coboss.autoReady === true, "ca3 CoBossAutoReady 1 ⇒ lưu misc.coboss.autoReady", JSON.stringify(a1).slice(0, 80));
  const mB = room.members.find((m) => m.pid === B.id);
  check(!mB.ready, "ca3 B còn đang xem ⇒ CHƯA tự sẵn sàng", JSON.stringify({ ready: mB.ready, watching: mB.watching }));
  // B xem xong (CoBossResult). battleId 0 ⇒ result() có thể báo lỗi trận; mô phỏng đường doneWatching qua sweep hết hạn:
  room.nextReadyAt = now() - 1;
  CB.sweep(1, now());
  check(room.state === "wait" && !room.members.some((m) => m.watching), "ca3 hết hạn chiếu mà còn người chưa báo xem xong ⇒ sweep mở phòng", room.state);
  check(mB.ready === true, "ca3 B bật tự sẵn sàng ⇒ tự sẵn sàng lại sau trận", String(mB.ready));
  const mA = room.members.find((m) => m.pid === A.id);
  check(!mA.ready, "ca3 A không bật ⇒ vẫn phải tự bấm (đối chứng)", String(mA.ready));
  // đổi ninja đặt lại sẵn sàng ⇒ người bật tự sẵn sàng được sẵn sàng lại
  asPlayer(B);
  CB.select([[heroOf(B, 1) || heroOf(B, 0)]]);
  check(mB.ready === true, "ca3 B đổi ninja ⇒ vẫn tự sẵn sàng", String(mB.ready));
  // rời phòng, vào phòng mới ⇒ lựa chọn theo người chơi
  CB.leave([]);
  asPlayer(C);
  const c2 = (CB.create([1, 1]).room || {}).code;
  asPlayer(B);
  CB.join([c2]);
  const r3 = CB._bag(1).rooms[c2];
  check(!!(r3 && r3.members.find((m) => m.pid === B.id && m.autoReady)), "ca3 vào phòng khác ⇒ autoReady mang theo", c2);
  const off = CB.autoReady([0]);
  check(Number(off.auto_ready) === 0 && S.onlineState(B.id).misc.coboss.autoReady === false, "ca3 tắt ⇒ lưu false", JSON.stringify(off).slice(0, 60));
  const sn = JSON.stringify((off.room || {}).members || []);
  check(sn.indexOf('"watching"') >= 0 && sn.indexOf('"auto_ready"') >= 0, "ca3 room snap có watching + auto_ready cho client", sn.slice(0, 120));

  // ---- ca4: client ----
  const hub = require("fs").readFileSync(path.join(__dirname, "../../client/src/modules/coboss/CoBossHub.js"), "utf8");
  check(hub.indexOf("'CoBossAutoReady'") >= 0 && hub.indexOf("TỰ SẴN SÀNG") >= 0, "ca4 CoBossHub có nút tích TỰ SẴN SÀNG gửi CoBossAutoReady");
  check(hub.indexOf("ĐANG XEM TRẬN") >= 0 && hub.indexOf("anyWatch") >= 0, "ca4 CoBossHub hiện ĐANG XEM TRẬN + chỉ khoá khi còn người xem");
  const hz = require("fs").readFileSync(path.join(SRV, "handlers/zzz_coboss.js"), "utf8");
  check(hz.indexOf("CoBossAutoReady") >= 0, "ca4 handler CoBossAutoReady đăng ký");

  console.log("\n" + (fails ? "FAIL" : "PASS") + " t430: " + passes + " pass / " + fails + " fail");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("ERROR t430:", e && e.stack || e); process.exit(1); });
