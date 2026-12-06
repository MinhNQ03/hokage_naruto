// J484 — bot S3 đánh Đấu Hạng: luồng thật trên mock (engine thật, DB test). Bot (runner.rankedDay) qua WebSocket:
// đặt đội thủ 7 + Ấn + lá thủ, phân tích đối thủ (kho thật/Ảnh), gửi Cấm–Chọn hợp lệ, dùng lượt, không vượt trần.
// Chạy: node work/tools/tests/t484_ranked_bot.js
const path = require("path"), fs = require("fs"), os = require("os");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T484_SCHEMA || PORTS.schema("t484");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
process.env.BOTS_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "t484-"));
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(484, "T484_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const check = (ok, msg, detail) => H.check(msg, !!ok, detail === undefined ? "" : String(detail));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
async function signup(user, pass) { return (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json(); }
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 90000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
async function makePlayer(tag, aid, adjust, heroes) {
  const stamp = Date.now() + tag;
  const up = await signup("t484" + tag + stamp, "pw" + stamp);
  const acc = { accountId: Number(up[0]), key: up[1] };
  let s = await login(acc);
  const id = s.playerId;
  s.close();
  for (let i = 0; i < 60; i++) { const r = await sql("SELECT online_at FROM characters WHERE id = $1", [id], SCHEMA); if (!r.length || r[0].online_at === null) break; await sleep(100); }
  await adjust.adjust(actx(aid, [id], { level: 60, stone: 50000, reason: "T484" }));
  for (const h of heroes) { try { await adjust.grantBag(actx(aid, [id], { reason: "T484 kho", items: [{ kind: "hero", ref_id: h, delta: 1 }] })); } catch (_) { /* đã có */ } }
  for (let i = 0; i < 80; i++) { const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA); if (!rows.length || !rows.some((r) => r.status !== "applied")) break; await sleep(150); }
  s = await login(acc);
  return s;
}
const HEROES_A = [10010, 10020, 10030, 10040, 10050, 10060, 10070, 10080];
const HEROES_B = [10110, 10120, 10130, 10140, 10150, 10160, 10170, 10180, 10190];

(async () => {
  console.log("== t484_ranked_bot: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const A = await makePlayer("a", aid, adjust, HEROES_A);
    const B = await makePlayer("b", aid, adjust, HEROES_B);   // B = bot
    await A.ask("RankedInfo", []);
    await sleep(2500);   // bảng ghi sau 1,5 s
    const ent = await sql("SELECT pid, jsonb_array_length(coalesce(data->'def','[]'::jsonb)) AS n FROM ranked_entries", [], SCHEMA);
    console.log("ranked_entries:", JSON.stringify(ent));
    const RUN = require(path.join(SERVER, "bots/runner.js"));
    const st = { cmds: 0, streak: 0 }, logs = [], log0 = console.log;
    const fightAt = [];
    const call = async (cmd, params = []) => { if (cmd === "RankedFight" || cmd === "RankedRevenge") fightAt.push(Date.now()); st.cmds++; const r = await B.ask(cmd, params); if (r.error) st.streak++; else st.streak = 0; return r; };
    console.log = (...a) => { const s = a.join(" "); if (s.includes("[bots]")) logs.push(s); log0(...a); };
    const t0 = Date.now();
    await RUN.rankedDay(call, { key: "b1" }, { charId: B.playerId }, st, () => true);
    console.log = log0;
    const bi = D(await B.ask("RankedInfo", []));
    check(Array.isArray(bi.def) && bi.def.length === 7, "1: bot đặt kho thủ 7 ninja", JSON.stringify(bi.def));
    check(bi.dcard >= 1 && bi.dcard <= 3, "2: bot đặt lá thủ", bi.dcard);
    check(logs.some((l) => /Đấu Hạng đội thủ/.test(l)), "3: log đội thủ", "");
    const fought = logs.filter((l) => /Đấu Hạng (phục thù )?(loạt .*)?vs /.test(l));
    check(fought.length >= 1, "4: bot đánh ≥1 ván với Cấm–Chọn hợp lệ (server nhận)", fought.length);
    check(!logs.some((l) => /lỗi đánh/.test(l)), "5: không có lệnh đánh bị server từ chối", logs.filter((l) => /lỗi/.test(l)).join(" | ").slice(0, 300));
    check(fought.every((l) => /cấm \[[\d,]*\] chọn \[\d+(,\d+){4}\]/.test(l)), "6: mỗi ván cấm + chọn đủ 5", fought[0]);
    const left = Number(bi.free) + Number(bi.paid);
    check(left === 0 || logs.some((l) => /giữ \d+ lượt/.test(l)), "7: dùng hết lượt hoặc có lý do giữ lượt", "còn " + left);
    check(Number(bi.w) + Number(bi.l) === fought.length || !!bi.ser, "8: số ván bảng = số ván bot ghi", `${bi.w}T ${bi.l}B vs ${fought.length}`);
    const gaps = fightAt.slice(1).map((t, i) => Math.round((t - fightAt[i]) / 1000));
    check(gaps.length >= 1 && gaps.every((g) => g >= 35), "9b: nhịp người — mỗi trận cách trận trước ≥ 35 s (prod người thật 21–103 s)", gaps.join(","));
    check(Date.now() - t0 < 20.5 * 60e3, "9: trong trần thời gian 20 phút", Math.round((Date.now() - t0) / 1000) + "s");
    const r2 = await sql("SELECT data->'misc'->'ranked'->'hist' AS h FROM characters WHERE id = $1", [B.playerId], SCHEMA);
    check(r2.length === 1, "10: túi bot lưu DB", "");
    A.close(); B.close();
    await require(path.join(SERVER, "battle/pool")).shutdown().catch(() => {});
  } catch (e) { check(false, "ngoại lệ", e.stack); }
  await H.finish();
})();
