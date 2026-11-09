// T60 — Đấu trường hybrid: (2) NGƯỜI BỊ ĐÁNH (B) xem lại được đúng trận bị đánh (online lẫn offline lúc bị đánh).
// Chạy: PGDATABASE=ninja_test MOCK_PORT=... node work/tools/tests/t60_arena_parity.js
const path = require("path");
process.env.BATTLE_SYNC_REPLY = "0";
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = process.env.T60_SCHEMA || PORTS.schema("t60");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(77, "T60_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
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
const hist = async (s) => (D(await s.ask("ArenaFightHistory", [])).history || []);
async function waitHist(s, n, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) { if ((await hist(s)).length >= n) return true; await sleep(200); }
  return false;
}
const rankOf = (s) => s.ask("ArenaInfo", []).then((r) => Number((D(r).rank || {}).rank) || 0);
async function viewable(s, id) {
  const r = await s.ask("GetChatFightData", [id]);
  const h = D(r).history;
  return !!(h && h.fight_data && String(h.fight_data).length > 100);
}
// ---- (1) CHỈ SỐ/KỸ NĂNG ĐẦU TRẬN: cách server dựng == cách client dựng (PkTeamSet.js) -----------------------------------------
function parityNode() {
  const fs = require("fs");
  const S = require('../../server/state'), SNAP = require('../../server/hero_snapshot');
  const engine = require('../../server/battle/engine_node.js');
  const IDS = [10010, 10020, 10030, 10040, 10250, 10350, 10380, 10640, 10810, 10100, 10120, 10140, 10160, 10180, 10200];
  function raw(n, off, lv, q, seedBase) {
    const recs = [], secrets = []; let sid = 1;
    for (let i = 0; i < n; i++) {
      const id = IDS[(off + i * 2) % IDS.length];
      const h = S.newHero(id, lv + (i % 3), q);
      for (let e = 1; e <= 6; e++) h['equip_' + e] = 20000 + e;
      for (let t = 1; t <= 3; t++) h['ninja_tool_' + t] = [100001, 100002, 100101][(t + i) % 3];
      h.bagate_level = (i % 5) + 1;
      for (let s2 = 1; s2 <= 5; s2++) if (h['skill_' + s2 + '_lv'] > 0) h['skill_' + s2 + '_lv'] = Math.min(10, 3 + (lv >> 3));
      delete h.sel_tf_skill; // như state lưu khi người chơi chưa chọn thiên phú
      S.refreshStats(h); recs.push(h);
      for (let p = 1; p <= 4; p++) secrets.push({ id: sid++, equip_id: 30100 + ((p + i) % 7) + 1, lv: 1 + ((p + lv) % 5), exp: 0, pos: p, status: 1, hero_id: id });
      for (let p = 101; p <= 103; p++) secrets.push({ id: sid++, equip_id: 40100 + ((p + i) % 8) + 1, lv: 1 + ((p + i) % 4), exp: 0, pos: p, status: 1, hero_id: id });
    }
    return { recs, secrets };
  }
  const A = raw(5, 2, 55, 12, 1), B = raw(5, 5, 54, 12, 2);
  const srvA = SNAP.snapshotTeam(A.recs, A.secrets), srvB = SNAP.snapshotTeam(B.recs, B.secrets);
  const simDef = srvB; // đội thủ đúng như zz_arena đưa vào SIM.simulate (CÓ ngọc — người dùng chốt 9/11)
  // Cách client dựng: tấn công = ninja của chính mình (GetHeros qua tfSelected, có ngọc); thủ = client dựng CÓ ngọc (client sửa theo).
  const cliA = srvA.map((r) => S.tfSelected(Object.assign({}, r)));
  const cliB = srvB.map((r) => Object.assign({}, r)); // thủ CÓ ngọc
  const ctx = engine.load();
  const DUMP = `(function(bm){ function d(u){ var h=u.hero; return {id:h.config.id, maxhp:h.maxhp, pd:h.physicDmg, pdf:h.physicDef, md:h.magicDmg, mdf:h.magicDef, pc:h.physicCirt, mc:h.magicCirt, awake:h.has_awake?1:0,
    sk:h.getSkills().map(function(s){return s.config.id+':'+s.level+':'+s.status}).join(','), tac:h._tacticSkills.map(function(t){return t.cfg.id+':'+t.level}).join(',')}; }
    return JSON.stringify({a:bm.attackGroup.map(d), d:bm.defenceGroup.map(d)}); })`;
  function dump(a, b) { const bm = engine.buildBm(a, b); return JSON.parse(ctx.run(DUMP)(bm)); }
  
  // `sk` chứa chuỗi cấp bị xáo ngẫu nhiên mỗi lần dựng ⇒ so theo id kỹ năng.
  const ids = (s) => String(s).split(",").map((x) => x.split(":")[0]).join(",");
  const S1 = dump(srvA, simDef), C1 = dump(cliA, cliB);
  const bad = [];
  for (const side of ["a", "d"]) S1[side].forEach((u, i) => {
    const c = C1[side][i];
    for (const k of ["id", "maxhp", "pd", "pdf", "md", "mdf", "pc", "mc", "awake", "tac"]) if (u[k] !== c[k]) bad.push(side + i + "." + k);
    if (ids(u.sk) !== ids(c.sk)) bad.push(side + i + ".sk");
  });
  check(!bad.length, "(1) chỉ số + kỹ năng + bí kíp/ngọc đầu trận: server == client dựng", bad.slice(0, 8).join(" "));
  let diff = 0;
  for (let s = 1; s <= 30; s += 1) {
    const seed = 1000003 * s + 17;
    if (engine.simulate({ atk: srvA, def: simDef, seed }).result !== engine.simulate({ atk: cliA, def: cliB, seed }).result) diff += 1;
  }
  check(diff === 0, "(1) 30 seed: kết quả server == kết quả client dựng (lệch " + diff + ")");
}
(async () => {
  console.log("== t60_arena_parity: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  parityNode();
  await H.prepare();
  await H.startMock();
  const accs = [];
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const stamp = Date.now();
    const mk = async (tag) => {
      const user = "t60_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json();
      const acc = { accountId: Number(up[0]), key: up[1], user };
      let s = await login(acc); const id = s.playerId; await offline(s);
      await adjust.adjust(actx(aid, [id], { level: 10, reason: "T60" }));
      for (let i = 0; i < 80; i += 1) {
        const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
        if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
        await sleep(150);
      }
      acc.s = await login(acc); accs.push(acc); return acc;
    };
    const A = await mk("a"), B = await mk("b");
    const fightOnce = async (att, def, force) => {
      await att.s.ask("ClearArenaFightCD", []);
      const h0 = (await hist(att.s)).length;
      const pi = await att.s.ask("PlayerArenaInfo", [def.s.playerId]);
      const f = await att.s.ask("ArenaFight", [def.s.playerId, "FIGHT_SCENE", "", 2, "rq" + Date.now(), force]);
      if (errOf(f) || errOf(pi)) throw new Error("ArenaFight lỗi " + JSON.stringify(errOf(f) || errOf(pi)));
      check(await waitHist(att.s, h0 + 1, 30000), "bên công có dòng lịch sử sau khi server chốt nền");
      return (await hist(att.s))[0];
    };
    // (a) B ONLINE lúc bị đánh
    const ra = await rankOf(A.s), rb = await rankOf(B.s);
    const [lo, hi] = ra > rb ? [A, B] : [B, A];
    const row1 = await fightOnce(lo, hi, "WIN");
    check(await viewable(lo.s, row1.id), "(a) bên công xem lại được trận (id " + row1.id + ")");
    const hh = await hist(hi.s);
    check(hh.length >= 1, "(a) bên thủ ONLINE có dòng lịch sử 'bị đánh'", "n=" + hh.length);
    check(hh.length >= 1 && await viewable(hi.s, hh[0].id), "(a) bên thủ ONLINE xem lại được trận bị đánh", "id=" + (hh[0] || {}).id);
    // (b) B OFFLINE lúc bị đánh
    await offline(hi.s);
    const lo2 = lo;
    const row2 = await fightOnce(lo2, hi, "LOSE");
    hi.s = await login(hi);
    const hb = await hist(hi.s);
    check(hb.length >= 2, "(b) bên thủ OFFLINE: đăng nhập lại thấy 2 dòng", "n=" + hb.length);
    { const q = await hi.s.ask("GetChatFightData", [hb[0].id]); check(await viewable(hi.s, hb[0].id), "(b) bên thủ OFFLINE xem lại được trận bị đánh", "id=" + hb[0].id + " ids=" + hb.map((x) => x.id) + " row2=" + row2.id + " resp=" + JSON.stringify(q).slice(0, 200)); }
    // (c) sau khi nạp lại từ DB (đăng nhập lại cả hai)
    await offline(hi.s); hi.s = await login(hi);
    const hc = await hist(hi.s);
    check(hc.length >= 1 && await viewable(hi.s, hc[0].id) && await viewable(hi.s, hc[hc.length - 1].id), "(c) sau đăng nhập lại: cả 2 trận vẫn xem lại được");
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e.message);
  } finally {
    for (const a of accs) { try { if (a.s) a.s.close(); } catch (e) { /* */ } }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
