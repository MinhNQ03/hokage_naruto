// J490 — Đấu Hạng ghép trận theo lực: người yếu không bị ghép người thật mạnh gấp nhiều lần (prod 06/12: 109k/142k vs 500k–900k).
// Chạy: node work/tools/tests/t490_ranked_fair_match.js
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T462_SCHEMA || PORTS.schema("t490");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(490, "T490_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail === undefined ? "" : String(detail));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });

async function signup(user, pass) { return (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json(); }
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 60000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  s.acc = acc;
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 60; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
async function makePlayer(tag, aid, adjust, heroes) {
  const stamp = Date.now() + tag;
  const up = await signup("t462" + tag + stamp, "pw" + stamp);
  const acc = { accountId: Number(up[0]), key: up[1], user: "t462" + tag + stamp, pass: "pw" + stamp };
  let s = await login(acc);
  const id = s.playerId;
  await offline(s);
  await adjust.adjust(actx(aid, [id], { level: 40, stone: 50000, reason: "T462" }));
  if (heroes) await adjust.grantBag(actx(aid, [id], { reason: "T462 kho", items: heroes.map((h) => ({ kind: "hero", ref_id: h, delta: 1 })) }));
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
    await sleep(150);
  }
  s = await login(acc);
  s.acc = acc;
  return s;
}
const info = async (s) => D(await s.ask("RankedInfo", []));
const foes = async (s, refresh) => D(await s.ask("RankedOpponents", [refresh ? 1 : 0])).fighters || [];
const fight = (s, f, force) => s.ask("RankedFight", [f.fighter_id, f.slot, force || ""]);


const setTune = async (k, v) => {
  if (v === null) await sql("DELETE FROM server_tunables WHERE server_id = 0 AND key = $1", [k], SCHEMA);
  else await sql("INSERT INTO server_tunables (server_id, key, value) VALUES (0, $1, $2) ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value", [k, v], SCHEMA);
  await sql("SELECT pg_notify($1, 'x')", [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + SCHEMA], SCHEMA);
  await sleep(600);
};
const ids = (fs) => fs.filter((f) => f.real === 1).map((f) => Number(f.fighter_id));
// đổi đối thủ nhiều lần ⇒ tập người thật từng được ghép (mỗi lần 1 đối thủ)
async function seen(s, n) { const out = new Set(); let phantom = 0;
  for (let i = 0; i < n; i++) { const fs = await foes(s, i > 0); ids(fs).forEach((x) => out.add(x)); if (fs.some((f) => f.real !== 1)) phantom++; }
  return { real: out, phantom }; }
async function ent(pid, ok) { let r = null;
  for (let i = 0; i < 40; i++) { r = (await sql("SELECT (data->>'rw')::int AS rw, (data->>'w')::int AS w, (data->>'bp')::bigint AS bp FROM ranked_entries WHERE pid = $1", [pid], SCHEMA))[0] || null;
    if (r && (!ok || ok(r))) return r; await sleep(250); }
  return r; }
const STRONG = [10970, 10960, 10840, 11020, 10880, 11060, 10710, 10540];
(async () => {
  console.log("== t490: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  const ss = [];
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const A = await makePlayer("a", aid, adjust), B = await makePlayer("b", aid, adjust), C = await makePlayer("c", aid, adjust, STRONG);
    ss.push(A, B, C);
    const ia = await info(A), ib = await info(B), ic = await info(C);
    const pa = Number(ia.def_power), pc = Number(ic.def_power);
    console.log("lực thủ A/B/C:", pa, ib.def_power, pc);
    check(pc > pa * 1.3 * 1.3, "0: dựng đúng ca prod — C mạnh hơn A rất xa (> ×1,69)", pc + " vs " + pa);
    // (1) mặc định 1.3: A chỉ gặp B (cùng tầm), không gặp C; C không gặp A/B ⇒ Ảnh Phân Thân
    await setTune("ranked.match_pow_ratio", null);
    let sa = await seen(A, 4), sc = await seen(C, 4);
    check(!sa.real.has(C.playerId), "1a: người yếu A KHÔNG bị ghép người thật mạnh C", [...sa.real].join());
    check(sa.real.has(B.playerId), "1b: A vẫn gặp B (người thật cùng tầm lực)", [...sa.real].join());
    check(!sc.real.has(A.playerId) && !sc.real.has(B.playerId), "1c: C không được bắt nạt A/B (bảo vệ cả bên thủ)", [...sc.real].join());
    check(sc.phantom === 4, "1d: C không có ai cùng tầm ⇒ Ảnh Phân Thân mọi lượt (co theo lực C)", sc.phantom + "/4");
    // trận thật vẫn chạy được với đối thủ Ảnh Phân Thân của C
    const fc = await foes(C, true);
    const r = await fight(C, fc[0], "WIN");
    check(!errOf(r) && D(r).isWin === 1, "1e: C đánh Ảnh Phân Thân bình thường", JSON.stringify(errOf(r) || {}).slice(0, 120));
    // J490b: C chỉ có A/B trong khoảng RP nhưng đều lệch lực, không ai vừa sức ⇒ Ảnh Phân Thân "pf" ⇒ thắng được tính vào top_min_real
    const ec = await ent(C.playerId, (x) => x.w >= 1);
    check(ec && ec.rw === 1 && ec.w === 1, "1f: C thắng Ảnh Phân Thân thay người thật (cả khoảng RP lệch lực) ⇒ rw=1 (không bị khoá suất top oan)", JSON.stringify(ec));
    // (2) tắt (0) ⇒ như cũ: C gặp được A/B
    await setTune("ranked.match_pow_ratio", "0");
    sc = await seen(C, 6);
    check(sc.real.has(A.playerId) || sc.real.has(B.playerId), "2a: tắt luật (0) ⇒ ghép theo RP như cũ (đối chứng)", [...sc.real].join());
    // (3) nới 10 ⇒ ai cũng gặp nhau
    await setTune("ranked.match_pow_ratio", "10");
    sa = await seen(A, 6);
    check(sa.real.has(C.playerId) || sa.real.has(B.playerId), "3a: nới ×10 ⇒ ghép rộng", [...sa.real].join());
    await setTune("ranked.match_pow_ratio", null);
    // (4) LỊCH SỬ MÙA: A thắng B 2 trận ⇒ chốt mùa 1 ⇒ A có dòng mùa 1 (bậc/RP cao nhất/thắng thua); thẻ đối thủ B thấy "mùa trước" của A;
    //     khởi động lại máy chủ vẫn còn.
    let aw = 0;
    for (let k = 0; k < 6 && aw < 2; k++) { const f = (await foes(A, k > 0)).find((x) => Number(x.fighter_id) === B.playerId); if (!f) continue;
      const rr = D(await fight(A, f, "WIN")); if (rr.isWin === 1) aw++; }
    check(aw === 2, "4a: A thắng B 2 trận (người thật)", aw);
    // J490b: A hết lượt gặp B (2/ngày); C lệch lực ⇒ Ảnh Phân Thân KHÔNG pf (A có người vừa sức, chỉ là hết lượt) ⇒ thắng không tính rw.
    let pw = 0;
    for (let k = 0; k < 8 && pw < 3; k++) { const f = (await foes(A, k > 0)).find((x) => x.real !== 1); if (!f) continue;
      const rr = D(await fight(A, f, "WIN")); if (rr.isWin === 1) pw++; }
    const ea = await ent(A.playerId, (x) => x.w >= 5);
    check(pw === 3 && ea && ea.w === 5 && ea.rw === 2, "4a2: A thắng thêm 3 Ảnh Phân Thân sau khi hết lượt gặp B ⇒ rw vẫn 2 (không lách top_min_real)", JSON.stringify({ pw, ea }));
    await setTune("ranked.top_min_real", "2");
    const a4 = await info(A);
    check(Array.isArray(a4.seasons) && a4.seasons.length === 0, "4b: mùa 1 chưa chốt ⇒ chưa có lịch sử", JSON.stringify(a4.seasons));
    const seasonDays = require(path.join(__dirname, "../../server/tunables")).DEFS["ranked.season_days"].def;
    const dd = new Date(Date.now() - (seasonDays + 1) * 86400000);
    await setTune("ranked.season_start", String(dd.getFullYear() * 10000 + (dd.getMonth() + 1) * 100 + dd.getDate()));
    let a5 = null; for (let k = 0; k < 40; k++) { await sleep(250); a5 = await info(A); if (a5.season === 2) break; }
    const h = (a5.seasons || [])[0] || {};
    check(a5.season === 2 && a5.seasons.length === 1 && h.s === 1 && h.w === a4.w && h.l === a4.l && h.pk === Math.max(a4.peak, a4.rp) && h.tn === a4.tier_name,
      "4c: sang mùa 2 ⇒ A có dòng Mùa 1 đúng số (bậc, RP cao nhất, thắng/thua)", JSON.stringify({ h, w: a4.w, l: a4.l, peak: a4.peak, tn: a4.tier_name }));
    check(h.pos === 1, "4c2: A đủ 5 trận + rw 2 ≥ top_min_real 2 ⇒ #1 (cùng điều kiện suất top)", h.pos);
    check(((await info(C)).seasons || [])[0] && (await info(C)).seasons[0].pos === 0, "4c3: C 1 trận (< 5) ⇒ chưa xếp hạng (pos 0)", JSON.stringify((await info(C)).seasons));
    const ib5 = await info(B);
    check((ib5.seasons || []).length === 0, "4d: B chỉ bị đánh (0 trận công) ⇒ không có dòng (như quà mùa: phải tự đánh mới tính)", JSON.stringify(ib5.seasons));
    const ic5 = await info(C);
    check((ic5.seasons || []).length === 1, "4e: C (chỉ đánh Ảnh Phân Thân) vẫn có lịch sử", JSON.stringify(ic5.seasons));
    let lastSeen = null;
    for (let k = 0; k < 6 && !lastSeen; k++) { const f = (await foes(B, k > 0)).find((x) => Number(x.fighter_id) === A.playerId); if (f) lastSeen = f.last; }
    check(lastSeen && lastSeen.s === 1 && lastSeen.tn === h.tn, "4f: thẻ đối thủ (B nhìn A) có thành tích mùa trước của A", JSON.stringify(lastSeen));
    await H.stopMock(); await H.startMock();
    const r2 = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([A.acc.user, A.acc.pass]) })).json();
    const A2 = await login({ accountId: Number(r2[0]), key: r2[1], user: A.acc.user, pass: A.acc.pass }); ss.push(A2);
    const a6 = await info(A2);
    check((a6.seasons || []).length === 1 && a6.seasons[0].s === 1 && a6.seasons[0].w === h.w, "4g: khởi động lại máy chủ ⇒ lịch sử mùa còn nguyên", JSON.stringify(a6.seasons));
    // J490b: bp làm mới khi ĐĂNG NHẬP (không cần mở Đấu Hạng) ⇒ nuôi mạnh xong không "trông yếu" để bị ghép với người yếu
    const bp0 = Number((await ent(B.playerId)).bp) || 0;
    await offline(B);
    await adjust.grantBag(actx(aid, [B.playerId], { reason: "T490 kho", items: STRONG.map((x) => ({ kind: "hero", ref_id: x, delta: 1 })) }));
    for (let i = 0; i < 80; i += 1) { const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [B.playerId], SCHEMA);
      if (!rows.length || !rows.some((r) => r.status !== "applied")) break; await sleep(150); }
    const rb = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([B.acc.user, B.acc.pass]) })).json();
    const B2 = await login({ accountId: Number(rb[0]), key: rb[1], user: B.acc.user, pass: B.acc.pass }); ss.push(B2);
    const eb = await ent(B.playerId, (x) => Number(x.bp) > bp0 * 1.3);
    check(eb && Number(eb.bp) > bp0 * 1.3, "5a: B nhận ninja mạnh rồi chỉ đăng nhập ⇒ bp trên bảng tăng ngay", bp0 + " → " + (eb && eb.bp));
    await setTune("ranked.top_min_real", null);
  } catch (e) { check(false, "ngoại lệ", e && e.stack || e); }
  finally { for (const s of ss) try { s.close(); } catch (e) {} await H.finish(); }
})();
