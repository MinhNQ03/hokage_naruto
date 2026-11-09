// T45d — HYBRID Đấu trường: ArenaFight trả NGAY gói nhỏ `local_fight` + `server_settle:1` (client tự đánh), server mô phỏng NỀN
// rồi tự chốt (hạng, lịch sử, lượt, lưu DB). Kiểm 8 ý của đề + đối chứng âm; chế độ (mỗi chế độ một mock riêng):
//   main     (hoãn job 1,5 s)  : (1) reply nhỏ + cờ; (2) không báo ⇒ tự chốt; (8) báo muộn/lặp không chốt 2 lần;
//                                 (3) báo TRƯỚC khi job xong ⇒ reply bị giữ rồi trả kết quả SERVER kể cả khi client báo ngược;
//                                 (5) ngắt kết nối trước khi job xong ⇒ kết quả vẫn vào DB;
//                                 (6) đăng nhập lại khi job đang chạy ⇒ không mất kết quả, không đè thay đổi của phiên mới
//   timeout  (BATTLE_TIMEOUT_MS=1) : (4) job quá trần ⇒ chốt theo client (có báo) / HOÀN lượt (không báo, online hoặc offline)
//   queue    (mỗi trận 1,2 s, chờ tối đa 2,5 s): (7) 5 người đánh liền ⇒ không treo, job bị bỏ vẫn chốt theo client
//   nosettle (BATTLE_SERVER=0)     : ĐỐI CHỨNG ÂM cho (2)(5): không có server_settle ⇒ không tự chốt ⇒ các kiểm đó PHẢI đỏ
//   nohold   (BATTLE_BG_NOHOLD=1)  : ĐỐI CHỨNG ÂM cho (6): không giữ state ⇒ bản cũ đè thay đổi phiên mới ⇒ kiểm đó PHẢI đỏ
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t45g_hybrid.js        (không tham số = chạy hết)
const path = require("path");
const cp = require("child_process");
const MODE = process.argv[2] || "";
if (!MODE) {
  let bad = 0;
  const out = [];
  for (const m of ["main", "timeout", "queue"]) {
    const r = cp.spawnSync(process.execPath, [__filename, m], { stdio: "inherit", env: process.env });
    if (r.status !== 0) bad++;
  }
  for (const m of ["nosettle", "nohold"]) { // phải ĐỎ ở đúng các kiểm có đánh dấu NEG; in tóm tắt, không in chữ FAIL (regress đếm)
    const r = cp.spawnSync(process.execPath, [__filename, m], { encoding: "utf8", env: process.env, maxBuffer: 1 << 26 });
    const neg = ((r.stdout || "").match(/NEG-ĐỎ: [^\n]*/g) || []);
    const must = m === "nosettle" ? 2 : 1;
    const ok = neg.length >= must;
    if (!ok) bad++;
    out.push("đối chứng âm " + m + ": " + (ok ? "ĐỎ đúng chỗ (" + neg.length + " kiểm)" : "KHÔNG đỏ ⇒ test không bắt được lỗi") + (neg.length ? " — " + neg[0].slice(0, 90) : ""));
  }
  out.forEach((l) => console.log(l));
  console.log("\nTỔNG: " + (bad ? "0 PASS / " + bad + " lỗi" : "tất cả PASS"));
  process.exit(bad ? 1 : 0);
}
const NEGATIVE = MODE === "nosettle" || MODE === "nohold";
process.env.BATTLE_SYNC_REPLY = "0";
process.env.BATTLE_REFUND_GRACE_MS = "1500";
if (MODE === "main" || MODE === "nohold" || MODE === "nosettle") process.env.BATTLE_BG_TEST_DELAY_MS = "1500";
if (MODE === "timeout") process.env.BATTLE_TIMEOUT_MS = "1";
if (MODE === "queue") { process.env.BATTLE_TEST_SIM_MS = "1200"; process.env.BATTLE_BG_MAX_WAIT_MS = "2500"; process.env.BATTLE_REFUND_GRACE_MS = "15000"; }
if (MODE === "nosettle") process.env.BATTLE_SERVER = "0";
if (MODE === "nohold") process.env.BATTLE_BG_NOHOLD = "1";
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = process.env.T45G_SCHEMA || PORTS.schema("t45g" + MODE.slice(0, 3));
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const PORT_OFF = { main: 72, timeout: 73, queue: 74, nosettle: 75, nohold: 76 }[MODE];
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(PORT_OFF, "T45G_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
// Chế độ ÂM: kiểm có `neg` đỏ thì in "NEG-ĐỎ" (điều phối đếm) và KHÔNG tính vào FAIL của lần chạy này.
const check = (ok, msg, detail, neg) => {
  if (NEGATIVE && neg) { if (!ok) console.log("NEG-ĐỎ: " + msg + (detail ? " — " + detail : "")); return; }
  H.check(msg, !!ok, detail);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
async function signup(user, pass) { return (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json(); }
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 30000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi");
  await s.ask("PlayerInfo", []);
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 80; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
// Ngắt kết nối kiểu rớt mạng, KHÔNG chờ online_at về null (job nền giữ nhân vật online tới khi chốt xong).
async function drop(s) { s.close(); await sleep(200); }
const info = async (s) => D(await s.ask("ArenaInfo", []));
const hist = async (s) => (D(await s.ask("ArenaFightHistory", [])).history || []);
const stoneOf = async (s) => Number(((D(await s.ask("PlayerInfo", [])).player_attr) || {}).stone) || 0;
const logs = () => (H.mockSvc ? H.mockSvc.logs.join("") : "");
let AID = 0, ADJ = null;
async function mkPlayer(tag) {
  const stamp = Date.now() + tag;
  const up = await signup("t45g_" + stamp, "pw" + stamp);
  const acc = { accountId: Number(up[0]), key: up[1] };
  let s = await login(acc);
  const id = s.playerId;
  await offline(s);
  await ADJ.adjust(actx(AID, [id], { level: 10, stone: 5000, reason: "T45g: mở Đấu trường" }));
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
    await sleep(150);
  }
  s = await login(acc);
  return { acc, s, id };
}
const pickFoe = async (s) => Object.values(D(await s.ask("MatchFighters", []))).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
// Vào trận như client: PlayerArenaInfo rồi ArenaFight (tham số 6 = ép kết quả, chỉ MOCK_TEST).
async function fight(s, force) {
  await s.ask("ClearArenaFightCD", []);
  const foe = await pickFoe(s);
  await s.ask("PlayerArenaInfo", [foe.fighter_id]);
  const t = Date.now();
  const r = await s.ask("ArenaFight", [foe.fighter_id, "FIGHT_SCENE", "", 2, "rq" + t, force || "WIN"]);
  return { r, d: D(r), foe, t, bytes: JSON.stringify(r).length };
}
async function waitHist(s, n, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) { if ((await hist(s)).length >= n) return Date.now() - t; await sleep(200); }
  return -1;
}

(async () => {
  console.log("== t45g_hybrid[" + MODE + "]: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  const sockets = [];
  try {
    AID = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    ADJ = require(path.join(SERVER, "../admin/api/adjust"));

    if (MODE === "main" || NEGATIVE) {
      const A = await mkPlayer("a"); sockets.push(A);
      let s = A.s;
      const c0 = Number((await info(s)).fightCount) || 0, h0 = (await hist(s)).length, rank0 = Number(((await info(s)).rank || {}).rank);
      // ---- (1) reply nhỏ + cờ ----
      const f1 = await fight(s, "WIN");
      check(!errOf(f1.r) && f1.d.local_fight === 1 && f1.d.server_settle === 1 && !f1.d.settled && f1.d.fight_data === "" && f1.d.seed > 0 && f1.d.def_heros,
        "(1) ArenaFight trả local_fight:1 + server_settle:1, không biên bản", JSON.stringify(errOf(f1.r) || { lf: f1.d.local_fight, ss: f1.d.server_settle, st: f1.d.settled }), true);
      check(f1.bytes < 20000, "(1) reply nhỏ < 20 KB", f1.bytes + " byte");
      check((Number((await info(s)).fightCount) || 0) === c0 + 1, "(1) lượt trừ đúng 1 ngay lúc vào trận");
      // ---- (2) không báo ⇒ server tự chốt trong ≤ trần ----
      const ms = await waitHist(s, h0 + 1, 15000);
      check(ms >= 0, "(2) KHÔNG gửi report: server tự chốt, lịch sử +1 sau " + ms + " ms (hoãn job 1500 ms)", "", true);
      const inf1 = await info(s);
      check(Number((inf1.rank || {}).rank) === Number(f1.foe.rank) && Number(f1.foe.rank) < rank0, "(2) hạng đổi " + rank0 + " → " + f1.foe.rank, "now=" + (inf1.rank || {}).rank, true);
      check(Number(inf1.fightCount) === c0 + 1, "(2) lượt vẫn đúng c0+1 (không trừ đôi)", String(inf1.fightCount));
      await offline(s);
      s = A.s = await login(A.acc);
      const inf2 = await info(s);
      check((await hist(s)).length === h0 + 1 && Number((inf2.rank || {}).rank) === Number(f1.foe.rank) && Number(inf2.fightCount) === c0 + 1,
        "(2) sau thoát/vào lại (nạp từ DB): lịch sử +1, hạng, lượt đều ĐÃ LƯU", "hist=" + (await hist(s)).length + " rank=" + (inf2.rank || {}).rank, true);
      // ---- (8) báo muộn / báo lặp không chốt 2 lần; client báo NGƯỢC ⇒ kết quả server ----
      const late = await s.ask("ArenaFightReport", [f1.foe.fighter_id, 0, f1.d.seed]);
      check(!errOf(late) && D(late).isWin === 1, "(8) báo muộn (client nói THUA) ⇒ trả kết quả SERVER (thắng), không lỗi", JSON.stringify(errOf(late) || D(late)));
      const late2 = await s.ask("ArenaFightReport", [f1.foe.fighter_id, 1, f1.d.seed]);
      check(!errOf(late2) && (await hist(s)).length === h0 + 1, "(8) báo lặp: vẫn đúng 1 dòng lịch sử (không chốt 2 lần)", String((await hist(s)).length));
      check(Number(((await info(s)).rank || {}).rank) === Number(f1.foe.rank), "(8) hạng không đổi thêm");

      if (!NEGATIVE) {
        // ---- (3) báo TRƯỚC khi job xong ⇒ reply bị giữ rồi trả kết quả server (client báo ngược) ----
        const h1 = (await hist(s)).length;
        const f2 = await fight(s, "WIN");
        const t = Date.now();
        const rep = await s.ask("ArenaFightReport", [f2.foe.fighter_id, 0, f2.d.seed]);
        const held = Date.now() - t;
        check(!errOf(rep) && D(rep).isWin === 1 && held >= 700, "(3) report tới TRƯỚC job: reply bị giữ " + held + " ms rồi trả kết quả SERVER (thắng) dù client báo thua", JSON.stringify(errOf(rep) || D(rep)));
        check((await hist(s)).length === h1 + 1, "(3) đúng 1 dòng lịch sử", String((await hist(s)).length - h1));
        check(/\[battle\] lệch client=0 server=1/.test(logs()), "(3) log '[battle] lệch client=0 server=1'");
        // ---- (5) ngắt kết nối trước khi job xong ⇒ kết quả vẫn vào DB ----
        const h2 = (await hist(s)).length;
        const f3 = await fight(s, "WIN");
        await drop(s);
        await sleep(5500);
        s = A.s = await login(A.acc);
        check((await hist(s)).length === h2 + 1 && Number(((await info(s)).rank || {}).rank) === Number(f3.foe.rank),
          "(5) ngắt kết nối trước khi job xong ⇒ lịch sử +1 + hạng " + f3.foe.rank + " đã vào DB", "hist+" + ((await hist(s)).length - h2), true);
        // ---- (6) đăng nhập lại khi job đang chạy ⇒ không mất kết quả, không đè thay đổi của phiên mới ----
        const h3 = (await hist(s)).length;
        const f4 = await fight(s, "WIN");
        await drop(s);
        s = A.s = await login(A.acc);              // job (hoãn 1500 ms + mô phỏng) còn đang dở
        await s.ask("ClearArenaFightCD", []);      // phiên MỚI đổi state (trừ KC, xoá CD)
        const stone1 = await stoneOf(s);
        const hNow = (await hist(s)).length;
        const ms6 = await waitHist(s, h3 + 1, 12000);
        await sleep(300);
        const hAfter6 = (await hist(s)).length;
        check(hNow === h3 + 1 && hAfter6 === h3 + 1 && ms6 >= 0, "(6) đăng nhập lại KHI job đang chạy: lịch sử CÓ ngay (+1, đọc lúc vào lại chốt sẵn), không chốt đôi (+1 sau " + ms6 + " ms)", "lúc vào lại hist+" + (hNow - h3) + ", sau 300ms hist+" + (hAfter6 - h3));
        await offline(s);
        s = A.s = await login(A.acc);
        const stone2 = await stoneOf(s);
        check((await hist(s)).length === h3 + 1 && stone2 === stone1,
          "(6) sau nạp lại từ DB: kết quả CÒN và thay đổi của phiên mới KHÔNG bị đè (KC " + stone1 + " = " + stone2 + ")", "hist+" + ((await hist(s)).length - h3) + " stone " + stone1 + "→" + stone2, true);
        check(/\[battle\] nền arena sim=[\d.]+ms chờ=[\d.]+ms hàng=\d+/.test(logs()), "log '[battle] nền arena sim=… chờ=… hàng=…'");
      } else if (MODE === "nohold") {
        // Đối chứng âm (6): không giữ state ⇒ job áp vào state cũ rồi ghi đè phiên mới.
        const h3 = (await hist(s)).length;
        const f4 = await fight(s, "WIN");
        await drop(s);
        s = A.s = await login(A.acc);
        await s.ask("ClearArenaFightCD", []);
        const stone1 = await stoneOf(s);
        await sleep(6500);
        await offline(s);
        s = A.s = await login(A.acc);
        const stone2 = await stoneOf(s);
        check((await hist(s)).length === h3 + 1 && stone2 === stone1, "(6) sau nạp lại từ DB: kết quả CÒN và thay đổi phiên mới KHÔNG bị đè", "hist+" + ((await hist(s)).length - h3) + " stone " + stone1 + "→" + stone2, true);
      } else if (MODE === "nosettle") {
        // Đối chứng âm (5): engine tắt ⇒ ngắt kết nối trước khi báo ⇒ không có kết quả.
        const h2 = (await hist(s)).length;
        const f3 = await fight(s, "WIN");
        await drop(s);
        await sleep(3500);
        s = A.s = await login(A.acc);
        check((await hist(s)).length === h2 + 1, "(5) ngắt kết nối trước khi job xong ⇒ lịch sử +1 đã vào DB", "hist+" + ((await hist(s)).length - h2), true);
      }
    }

    if (MODE === "timeout") {
      const A = await mkPlayer("t"); sockets.push(A);
      let s = A.s;
      const c0 = Number((await info(s)).fightCount) || 0, h0 = (await hist(s)).length, rank0 = Number(((await info(s)).rank || {}).rank);
      // (4a) có báo ⇒ chốt theo CLIENT
      const f1 = await fight(s, "WIN");
      const rep = await s.ask("ArenaFightReport", [f1.foe.fighter_id, 1, f1.d.seed]);
      check(!errOf(rep) && D(rep).isWin === 1, "(4) job quá trần + client báo thắng ⇒ chốt theo CLIENT (isWin 1)", JSON.stringify(errOf(rep) || D(rep)));
      check((await hist(s)).length === h0 + 1 && Number(((await info(s)).rank || {}).rank) === Number(f1.foe.rank) && Number(f1.foe.rank) < rank0,
        "(4) lịch sử +1, hạng đổi theo kết quả client", "rank=" + ((await info(s)).rank || {}).rank);
      check((Number((await info(s)).fightCount) || 0) === c0 + 1, "(4) lượt trừ đúng 1");
      check(/\[battle\] nền arena (quá trần|lỗi|bỏ)/.test(logs()) || /quá trần arena/.test(logs()), "(4) log quá trần/lỗi của job nền");
      // (4b) không báo, còn online ⇒ sau thời gian chờ HOÀN lượt (không có kết quả ⇒ không tính lượt)
      const c1 = Number((await info(s)).fightCount) || 0, h1 = (await hist(s)).length;
      await fight(s, "WIN");
      check((Number((await info(s)).fightCount) || 0) === c1 + 1, "(4) vừa vào trận: lượt c+1");
      await sleep(4500);
      check((Number((await info(s)).fightCount) || 0) === c1 && (await hist(s)).length === h1, "(4) không ai báo trong thời gian chờ ⇒ HOÀN lượt, không lịch sử", "count=" + (await info(s)).fightCount);
      // (4c) ngắt kết nối ngay ⇒ hoàn ngay và LƯU DB
      await fight(s, "WIN");
      await drop(s);
      await sleep(2500);
      s = A.s = await login(A.acc);
      check((Number((await info(s)).fightCount) || 0) === c1 && (await hist(s)).length === h1, "(4) ngắt kết nối khi job lỗi ⇒ hoàn lượt và ĐÃ LƯU DB", "count=" + (await info(s)).fightCount);
    }

    if (MODE === "queue") {
      const P = [];
      for (let i = 0; i < 5; i++) { const x = await mkPlayer("q" + i); sockets.push(x); P.push(x); }
      const base = [];
      for (const x of P) base.push((await hist(x.s)).length);
      const t0 = Date.now();
      const F = await Promise.all(P.map((x) => fight(x.s, "WIN")));
      check(F.every((f) => !errOf(f.r) && f.d.server_settle === 1), "(7) 5 trận liền: cả 5 reply đều local_fight + server_settle", F.map((f) => f.bytes).join(","));
      await sleep(6500);   // job 1-3 xong, job 4-5 bị bỏ khỏi hàng (chờ > 2,5 s)
      const reps = await Promise.all(P.map((x, i) => x.s.ask("ArenaFightReport", [F[i].foe.fighter_id, 1, F[i].d.seed], 20000)));
      const t1 = Date.now() - t0;
      check(reps.every((r) => !errOf(r) && D(r).isWin === 1) && t1 < 25000, "(7) cả 5 report được trả lời (không treo) trong " + t1 + " ms", reps.map((r) => JSON.stringify(errOf(r) || D(r).isWin)).join(","));
      const hs = [];
      for (let i = 0; i < 5; i++) hs.push((await hist(P[i].s)).length - base[i]);
      check(hs.every((n) => n === 1), "(7) mỗi người đúng 1 dòng lịch sử (job bị bỏ vẫn chốt theo client)", hs.join(","));
      console.log("INFO  " + (logs().match(/\[battle\] nền[^\n]*/g) || []).join(" | ").slice(0, 900));
      check(/\[battle\] nền arena bỏ/.test(logs()), "(7) log '[battle] nền arena bỏ' (job chờ quá trần hàng)");
      check(/\[battle\] nền arena sim=/.test(logs()), "(7) có job nền được server chốt");
    }
  } catch (e) {
    H.check("test chạy hết (không throw)", false, e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e.message);
  } finally {
    for (const x of sockets) { try { x.s.close(); } catch (e) { /* */ } }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
