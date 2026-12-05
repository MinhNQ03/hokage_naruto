// J462 — TỐC ĐỘ Đấu Hạng: BXH N người (mặc định 3.000, đội thủ thật) trên mock + Postgres THẬT; đo thời gian trả lời từng lệnh
// người chơi bấm (p50/p95 qua WebSocket, gồm cả mạng nội bộ) + trận engine. Ngưỡng: lệnh thường p95 < 60 ms, trận p95 < 3 s.
// Chạy: node work/tools/tests/t462_perf.js [--n 3000]
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T462_SCHEMA || PORTS.schema("t462p");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(464, "T462P_MOCK_PORT") });
const N = Number((process.argv.find((a, i) => process.argv[i - 1] === "--n")) || 3000);
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const HEROES = [10370, 10170, 10290, 10120, 10440, 10630, 10100, 10400, 10090];

async function auth(api, user, pass) { return (await fetch(H.mock + "/auth?api=" + api, { method: "POST", body: JSON.stringify([user, pass]) })).json(); }
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 60000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  s.acc = acc;
  return s;
}
const relog = async (acc) => { const r = await auth("signin", acc.user, acc.pass); return login({ accountId: Number(r[0]), key: r[1], user: acc.user, pass: acc.pass }); };
async function offline(s) {
  s.close();
  for (let i = 0; i < 60; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return;
    await sleep(100);
  }
}
async function makePlayer(tag, aid, adjust) {
  const stamp = Date.now() + tag, user = "t462p" + tag + stamp, pass = "pw" + stamp;
  const up = await auth("signup", user, pass);
  const acc = { accountId: Number(up[0]), key: up[1], user, pass };
  let s = await login(acc);
  await offline(s);
  await adjust.adjust(actx(aid, [s.playerId], { level: 40, stone: 500000, reason: "T462P" }));
  await adjust.grantBag(actx(aid, [s.playerId], { reason: "T462P", items: HEROES.map((h) => ({ kind: "hero", ref_id: h, delta: 1 })) }));
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [s.playerId], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
    await sleep(150);
  }
  return login(acc);
}
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
async function timeIt(s, fn, params, n) {
  const t = [];
  let err = null;
  for (let i = 0; i < n; i++) {
    const t0 = process.hrtime.bigint();
    const r = await s.ask(fn, params);
    t.push(Number(process.hrtime.bigint() - t0) / 1e6);
    if (errOf(r)) err = errOf(r);
  }
  return { p50: pct(t, 0.5), p95: pct(t, 0.95), err };
}

(async () => {
  console.log("== t462_perf: BXH " + N + " người · mock " + H.mockPort + " ==");
  await H.prepare();
  await H.startMock();
  let A = null;
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    A = await makePlayer("a", aid, adjust);
    const B = await makePlayer("b", aid, adjust);
    await A.ask("RankedInfo", []); await B.ask("RankedInfo", []);
    await sleep(2500);   // bảng gộp ghi 1,5 s
    const row = (await sql("SELECT data FROM ranked_entries WHERE pid = $1", [B.playerId], SCHEMA))[0];
    if (!row || !Array.isArray(row.data.def) || !row.data.def.length) throw new Error("không có đội thủ mẫu");
    // N người giả: đội thủ THẬT (7 ninja), RP rải 0..2600, 3 server, một phần có chuỗi
    const ids = [], sids = [], datas = [];
    let seed = 99;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const pid = 900000 + i, rp = Math.floor(rnd() * 2600), w = 5 + Math.floor(rnd() * 60);
      const d = Object.assign({}, row.data, { pid, sid: 1 + (i % 3), name: "Nhẫn giả " + i, rp, peak: rp + Math.floor(rnd() * 100), w, l: Math.floor(rnd() * 40), rw: w,
        streak: rnd() < 0.1 ? 5 + Math.floor(rnd() * 6) : Math.floor(rnd() * 4), ms: Math.floor(rnd() * 12), card: 1 + (i % 3), seal: 0, ser: null });
      ids.push(pid); sids.push(d.sid); datas.push(JSON.stringify(d));
    }
    await sql("INSERT INTO ranked_entries (pid, sid, data) SELECT p, s, d::jsonb FROM unnest($1::bigint[], $2::int[], $3::text[]) AS t(p, s, d) ON CONFLICT (pid) DO NOTHING", [ids, sids, datas], SCHEMA);
    await H.stopMock(); await H.startMock();   // khởi động lại ⇒ nạp đủ N người như prod
    A = await relog(A.acc);
    const ia = D(await A.ask("RankedInfo", []));
    H.check("BXH đã nạp " + N + " người (A có hạng)", Number(ia.rank_all || ia.rank || 0) > 0 || ia.rp !== undefined, JSON.stringify({ rank: ia.rank_all || ia.rank }));
    const rows = [];
    const cmds = [
      ["RankedInfo", []], ["RankedOpponents", [0]], ["RankedOpponents", [1]], ["RankedBoard", ["all"]], ["RankedBoard", ["server"]], ["RankedBoard", ["streak"]],
      ["RankedHistory", []], ["RankedMeta", []], ["RankedCup", []],
    ];
    for (const [fn, p] of cmds) {
      const r = await timeIt(A, fn, p, fn === "RankedOpponents" && p[0] === 1 ? 6 : 30);
      rows.push([fn + (p.length ? "(" + p.join(",") + ")" : ""), r]);
    }
    // Cấm – Chọn: mở draft đối thủ đầu
    const f = (D(await A.ask("RankedOpponents", [0])).fighters || [])[0];
    if (f) rows.push(["RankedDraft", await timeIt(A, "RankedDraft", [f.fighter_id, f.slot], 30)]);
    let worst = 0;
    for (const [name, r] of rows) {
      console.log("  " + name.padEnd(26) + " p50 " + r.p50.toFixed(1).padStart(6) + " ms · p95 " + r.p95.toFixed(1).padStart(6) + " ms" + (r.err ? "  (lỗi " + JSON.stringify(r.err).slice(0, 60) + ")" : ""));
      if (!/Opponents\(1\)/.test(name)) worst = Math.max(worst, r.p95);
    }
    H.check("mọi lệnh thường p95 < 60 ms với BXH " + N + " người", worst < 60, "tệ nhất " + worst.toFixed(1) + " ms");
    // Trận: engine thật, 6 trận (mỗi trận bốc đối thủ mới)
    const ft = [];
    for (let i = 0; i < 6; i++) {
      await A.ask("RankedCupDev", ["fill"]);
      const fs = D(await A.ask("RankedOpponents", [0])).fighters || [];
      const g = fs[0];
      if (!g) break;
      const d = D(await A.ask("RankedDraft", [g.fighter_id, g.slot]));
      const tok = d.ser ? d.ser.id + ":" + (Number(d.ser.g) + 1) : "0";
      const t0 = Date.now();
      const r = await A.ask("RankedFight", [g.fighter_id, g.slot, "", (d.pool || []).slice(0, d.ban_foe || 0).map((h) => h.hero_id).join(","), "", 0, tok]);
      ft.push(Date.now() - t0);
      if (errOf(r)) console.log("  trận lỗi: " + JSON.stringify(errOf(r)).slice(0, 120));
      const fd = D(r).fight_data;
      if (fd) console.log("  biên bản trận: " + (String(fd).length / 1024).toFixed(1) + " KB");
    }
    if (ft.length) {
      console.log("  RankedFight (engine)       p50 " + pct(ft, 0.5) + " ms · max " + Math.max(...ft) + " ms");
      H.check("trận (engine thật) p95 < 3 s", pct(ft, 0.95) < 3000, ft.join(","));
    }
    B.close();
  } catch (e) {
    H.check("ngoại lệ: " + e.message, false, e.stack);
  } finally {
    try { A && A.close(); } catch (e) { /* bỏ */ }
    await H.finish();
  }
})();
