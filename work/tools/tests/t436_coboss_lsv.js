// J436 — Huyết Nguyệt LIÊN SERVER: kho phòng chung, mã trận duy nhất toàn cục, BXH về server nhà, mời Liên SV,
// công tắc coboss.lsv. Người A ở S1, B ở S2 đánh chung MỘT trận thật (engine) rồi kiểm từng hệ quả.
//   node work/tools/tests/t436_coboss_lsv.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j436", process.env.T436_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 53966, adminPort: PORTS.adminPort(0, "T436_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail)); if (ok) passes += 1; else fails += 1; };
const SRV = path.join(__dirname, "../../server");
const STAMP = Date.now().toString(36).slice(-5);
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const STRONG = [10760, 11010, 10920, 11020, 10800];

let CB = null, S = null;
const asPlayer = (p) => { S.setState(p.state); global.__player = p.state.attr; global.__server_id = p.sid; };

async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id]);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
async function makePlayer(sid, tag) {
  const p = await H.playAs(sid, "g436" + tag + STAMP);
  const own = Object.keys((await H.rpc("GetHeros", [], p.ws)).heros || {}).map(Number);
  for (const hid of STRONG.filter((id) => own.indexOf(id) < 0).slice(0, 3)) {
    await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "J436 ninja" }));
  }
  await waitPending(p.accountId);
  try { p.ws.close(); } catch (e) { /* đóng */ }
  p.sid = sid;
  return p;
}

(async () => {
  await H.prepare(); await H.startMock();
  const A = await makePlayer(1, "a");
  const B = await makePlayer(2, "b");
  const C = await makePlayer(2, "c");
  await sleep(1200);
  const CH = require(path.join(SRV, "db/characters"));
  await H.stopMock();
  await pg("UPDATE characters SET level = 60");
  for (const k of Object.keys(require.cache)) if (k.endsWith(path.join("server", "coboss.js"))) delete require.cache[k];
  const TUNE = require(path.join(SRV, "tunables"));
  let LSV = 1;
  const get0 = TUNE.get;
  TUNE.get = function (k) { return k === "coboss.lsv" ? LSV : get0.apply(this, arguments); };
  CB = require(path.join(SRV, "coboss"));
  S = require(path.join(SRV, "state"));
  require(path.join(SRV, "mail_store"));
  const CHAT = require(path.join(SRV, "chat_store"));
  await CB.ensureLoaded(1); await CB.ensureLoaded(2);
  for (const P of [A, B, C]) {
    P.state = (await CH.getOrCreate(P.accountId, P.sid, P.username)).state;
    P.state.server_id = P.sid;
    S.registerOnline(P.state);
    P.id = P.state.player.id;
  }
  const err = (r) => { const e = r && (r.error || r.fail); return e ? JSON.stringify(e) : ""; };
  const heroes = (P) => Object.keys(S.onlineState(P.id).heroes || {}).map(Number);

  // ---- ca1: công tắc mặc định + cờ cho client ----
  check(get0.call(TUNE, "coboss.lsv") === 1, "ca1 coboss.lsv mặc định 1 (bật liên server)", get0.call(TUNE, "coboss.lsv"));
  asPlayer(B);
  const infB = CB.info();
  check(infB.rules && infB.rules.lsv === 1 && infB.rules.sid === 2, "ca1 CoBossInfo báo rules.lsv=1 + sid server mình", JSON.stringify(infB.rules && { l: infB.rules.lsv, s: infB.rules.sid }));

  // ---- ca2: TẮT ⇒ không thấy/không vào/không ghép phòng server khác ----
  LSV = 0;
  asPlayer(A);
  const ra = CB.create([1, 1]); const code = (ra.room || {}).code;
  check(!!code && ra.room.sid === 1, "ca2 A (S1) lập phòng công khai, snap có sid=1", err(ra));
  asPlayer(B);
  check(!(CB.list([0]).rooms || []).some((x) => x.code === code), "ca2 tắt lsv: B (S2) KHÔNG thấy phòng S1");
  check(err(CB.join([code])).indexOf("Không tìm thấy phòng") >= 0, "ca2 tắt lsv: B vào bằng mã ⇒ không tìm thấy");
  const qk0 = CB.quick([1]);
  check(!!qk0.room && qk0.room.code !== code && qk0.room.sid === 2, "ca2 tắt lsv: ghép nhanh của B lập phòng S2 riêng", JSON.stringify(qk0.room && { c: qk0.room.code, s: qk0.room.sid }));
  check(err(CB.invite(["lsv"])).indexOf("liên server đang tắt") >= 0, "ca2 tắt lsv: mời Liên SV ⇒ từ chối");
  CB.leave([]);

  // ---- ca3: BẬT ⇒ thấy, vào, ghép nhanh liên server ----
  LSV = 1;
  const seen = (CB.list([0]).rooms || []).find((x) => x.code === code);
  check(!!seen && seen.sid === 1, "ca3 bật lsv: B (S2) thấy phòng S1 kèm sid=1", JSON.stringify(seen || null));
  const jb = CB.join([code]);
  check(!jb.fail && jb.room && jb.room.members.length === 2, "ca3 B vào phòng S1 bằng mã", err(jb));
  check(JSON.stringify(jb.room.members.map((m) => m.sid)) === "[1,2]", "ca3 snap ghế ghi server nhà từng người [1,2]", JSON.stringify(jb.room.members.map((m) => m.sid)));
  asPlayer(C);
  const qc = CB.quick([1]);
  check(qc.room && qc.room.code === code && qc.room.members.length === 3, "ca3 C (S2) ghép nhanh ⇒ vào phòng S1 có sẵn", err(qc) || (qc.room && qc.room.code));
  CB.leave([]);
  asPlayer(B);
  check(CB.info().room && CB.info().room.code === code, "ca3 B (S2) hỏi CoBossInfo ⇒ thấy phòng S1 của mình");

  // ---- ca4: mời Liên SV ⇒ dòng chat chung có mã phòng ----
  asPlayer(A);
  const iv = CB.invite(["lsv"]);
  const last = (CHAT.lsvHistory() || []).find((r) => String(r.coboss_room) === String(code));
  check(!!iv.sent && iv.channel === "lsv" && !!last && last.lsv === 1 && Number(last.source_server) === 1, "ca4 MỜI LIÊN SV ⇒ dòng Liên SV có coboss_room + server nguồn", err(iv) + " " + JSON.stringify(last && { r: last.coboss_room, s: last.source_server }));

  // ---- ca5: đánh thật chung 1 trận; mã trận > mọi seq cũ; kết quả/BXH/thư đúng server ----
  CB._bag(2).seq = 900;   // giả S2 có lịch sử mã trận lớn hơn S1 ⇒ mã mới phải vượt cả S2
  const room = CB._bag(1).rooms[code];
  const steps = [];
  asPlayer(A); steps.push(err(CB.select([heroes(A).slice(0, 1)])));
  asPlayer(B); steps.push(err(CB.select([heroes(B).filter((h) => heroes(A).slice(0, 1).indexOf(h) < 0).slice(0, 1)])));   // luật: 1 ninja chỉ 1 lần/trận
  asPlayer(A); steps.push(err(CB.ready([1, room.version])));
  asPlayer(B); steps.push(err(CB.ready([1, room.version])));
  check(steps.every((x) => !x.length), "ca5 cả 2 chọn ninja + sẵn sàng", JSON.stringify(steps) + " heroesB=" + heroes(B).length);
  const SNAP = require(path.join(SRV, "hero_snapshot")); const snap0 = SNAP.snapshotTeam;
  SNAP.snapshotTeam = function () { return snap0.apply(this, arguments).map((r) => Object.assign(r, { hp: r.hp * 3000, maxhp: (r.maxhp || r.hp) * 3000, atk: r.atk * 3000 })); };
  asPlayer(A);
  const st = CB.start(["lsv1"]);
  check(!err(st).length, "ca5 chủ S1 bắt đầu trận có người S2", err(st).slice(0, 120));
  if (st && st.__async) { const res = await st.__async.catch(() => null); st.done(res, null); }   // như t431: bên gọi chạy tiếp promise mô phỏng
  await CB.idle(); await sleep(300);
  for (let i = 0; i < 80 && room.state === "sim"; i++) await sleep(250);
  SNAP.snapshotTeam = snap0;
  await CB.idle(); await sleep(400);
  const bid = room.battleId;
  const job = CB._bag(1).battles[bid];
  check(bid > 900, "ca5 mã trận DUY NHẤT toàn cục: lớn hơn seq mọi server (S2 900)", bid);
  check(CB._bag(2).battles[bid] === job && !!job, "ca5 kho trận chung: S2 tra được đúng trận");
  asPlayer(B);
  const rs = CB.result([bid]);
  check(!rs.fail && Number(rs.battleId) === bid, "ca5 B (S2) xem/nhận kết quả trận phòng S1", err(rs).slice(0, 120));
  if (job && job.win) {
    const scA = (CB._bag(1).board || { scores: {} }).scores || {};
    const scB = (CB._bag(2).board || { scores: {} }).scores || {};
    const has = (sc, pid) => Object.keys(sc).some((k) => Number(k) === Number(pid));
    check(has(scA, A.id) && !has(scA, B.id), "ca5 điểm BXH của A vào bảng S1, KHÔNG có B", JSON.stringify(Object.keys(scA)));
    check(has(scB, B.id) && !has(scB, A.id), "ca5 điểm BXH của B vào bảng S2, KHÔNG có A", JSON.stringify(Object.keys(scB)));
  } else check(true, "ca5 (trận thua — không có điểm BXH để kiểm)", job && job.win);
  await Promise.all(Object.values((job && job.mailP) || {}));
  await sleep(300);
  const mails = await pg("SELECT character_id, params->>'kind' AS kind FROM mail WHERE params->>'kind' LIKE $1", ["coboss_" + bid + "_%"]);
  const kinds = mails.map((m) => m.kind);
  check(kinds.indexOf("coboss_" + bid + "_" + A.id) >= 0 && kinds.indexOf("coboss_" + bid + "_" + B.id) >= 0, "ca5 thư quà riêng cho cả A (S1) và B (S2)", JSON.stringify(kinds));

  // ---- ca6: phòng chung chỉ bị QUÉT 1 lần mỗi nhịp (không xử lý trùng theo số server) ----
  let bumps = 0; const NOTIFY = require(path.join(SRV, "admin_notify")); const send0 = NOTIFY.sendTo;
  NOTIFY.sendTo = function (pid, pkg) { if (pkg && pkg.data && pkg.data.reason === "idle") bumps += 1; return send0.apply(this, arguments); };
  room.state = "wait"; room.touchedAt = 1; room.nextReadyAt = 0; for (const m of room.members) m.watching = false;
  const now = Math.floor(Date.now() / 1000);
  CB.sweep(1, now); CB.sweep(2, now);
  NOTIFY.sendTo = send0;
  check(bumps === room.members.length && !CB._bag(2).rooms[code], "ca6 phòng rảnh giải tán ĐÚNG 1 lần dù quét cả S1 và S2", "push idle=" + bumps + " / " + room.members.length);

  // ---- ca7: client ----
  const hub = require("fs").readFileSync(path.join(__dirname, "../../client/src/modules/coboss/CoBossHub.js"), "utf8");
  check(hub.indexOf("MỜI LIÊN SV") >= 0 && hub.indexOf("chans.push(['MỜI LIÊN SV', 'lsv'])") >= 0 && hub.indexOf("['MỜI THẾ GIỚI', 'world']") >= 0 && hub.indexOf("CoBoss.svTag") >= 0, "ca7 Hub: giữ MỜI THẾ GIỚI + thêm MỜI LIÊN SV gửi 'lsv' + nhãn S# trước tên");

  console.log("\n" + (fails ? "FAIL" : "PASS") + " t436: " + passes + " pass / " + fails + " fail");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("ERROR t436:", e && e.stack || e); process.exit(1); });
