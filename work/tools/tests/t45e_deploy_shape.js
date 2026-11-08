// T45b — Server chạy ĐÚNG HÌNH DẠNG VPS: chỉ các PATHS của work/deploy/update.sh (đọc từ chính file đó), lấy bằng
// `git archive HEAD` vào thư mục tạm, KHÔNG có work/client. Lỗi gốc 2026-11-08: engine_node đọc work/client/** (không
// được đẩy lên VPS) ⇒ ENOENT CCClass.js ⇒ mất lượt + không lịch sử. Kiểm: log "[battle] engine sẵn sàng", ArenaFight
// settled + fight_data + lịch sử + hạng đổi cho 2 tài khoản. Đối chứng ÂM: thay engine_node bằng bản cũ (đọc ../../client)
// ⇒ test PHẢI đỏ (engine HỎNG, không settled) — chứng minh test bắt được lỗi này.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t45e_deploy_shape.js   (commit trước: archive lấy HEAD)
const fs = require("fs");
const path = require("path");
const cp = require("child_process");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const ROOT = path.resolve(__dirname, "../../..");
const NEG = process.argv[2] === "neg";
if (!process.argv[2]) { // điều phối: bản đúng phải XANH, bản âm phải ĐỎ
  const pos = cp.spawnSync(process.execPath, [__filename, "pos"], { stdio: "inherit", env: process.env }).status;
  // Bản âm CỐ Ý đỏ: chỉ in tóm tắt (không in dòng "FAIL" — regress đếm chữ FAIL).
  const nr = cp.spawnSync(process.execPath, [__filename, "neg"], { encoding: "utf8", env: process.env, maxBuffer: 1 << 26 });
  const neg = nr.status;
  console.log("(bản âm: " + ((nr.stdout || "").match(/TỔNG: [^\n]*/) || [""])[0].replace(/FAIL/g, "lỗi") + ")");
  console.log("t45e: bản đúng " + (pos === 0 ? "XANH" : "ĐỎ") + " · đối chứng âm (engine đọc ../../client) " + (neg !== 0 ? "ĐỎ như mong đợi" : "XANH ⇒ TEST KHÔNG BẮT ĐƯỢC LỖI"));
  console.log("\nTỔNG: " + (pos === 0 && neg !== 0 ? "1 PASS / 0 FAIL" : "0 PASS / 1 FAIL"));
  process.exit(pos === 0 && neg !== 0 ? 0 : 1);
}
const SCHEMA = process.env.T45E_SCHEMA || PORTS.schema("t45e" + (NEG ? "n" : "p"));
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(NEG ? 71 : 70, "T45E_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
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
  for (let i = 0; i < 60; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}

// Dựng cây như VPS: PATHS đọc từ update.sh, git archive HEAD, bỏ node_modules/admin/test/*.log như keep_path.
function buildTree(dir) {
  const sh = fs.readFileSync(path.join(ROOT, "work/deploy/update.sh"), "utf8");
  const m = sh.match(/^PATHS=\(([^)]*)\)/m);
  if (!m) throw new Error("không đọc được PATHS trong update.sh");
  const paths = m[1].trim().split(/\s+/);
  fs.mkdirSync(dir, { recursive: true });
  const ar = cp.spawn("git", ["-C", ROOT, "archive", "--format=tar", "HEAD", "--", ...paths]);
  const tar = cp.spawnSync("tar", ["-x", "-C", dir, "--exclude=work/server/node_modules", "--exclude=work/admin/test", "--exclude=*.log"], { input: cp.execFileSync("git", ["-C", ROOT, "archive", "--format=tar", "HEAD", "--", ...paths], { maxBuffer: 1 << 30 }) });
  ar.kill();
  if (tar.status !== 0) throw new Error("tar: " + tar.stderr);
  // npm ci --omit=dev của VPS ≈ dùng lại node_modules của máy dev (symlink) cho nhanh/offline.
  fs.symlinkSync(path.join(ROOT, "work/server/node_modules"), path.join(dir, "work/server/node_modules"));
  const adm = path.join(ROOT, "work/admin/node_modules");
  if (fs.existsSync(adm)) fs.symlinkSync(adm, path.join(dir, "work/admin/node_modules"));
  return paths;
}

(async () => {
  const TMP = path.join(ROOT, "work/tools/reports/T45b/deploy_shape_" + (NEG ? "neg" : "pos"));
  fs.rmSync(TMP, { recursive: true, force: true });
  const paths = buildTree(TMP);
  console.log("== t45e_deploy_shape[" + (NEG ? "ÂM" : "đúng") + "]: " + paths.join(" ") + " · mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  check(!fs.existsSync(path.join(TMP, "work/client")), "cây giống VPS: KHÔNG có work/client");
  if (NEG) { // bản cũ của engine_node: đọc ../../client
    const old = cp.execFileSync("git", ["-C", ROOT, "show", "a1b06bb3:work/server/battle/engine_node.js"], { encoding: "utf8" });
    fs.writeFileSync(path.join(TMP, "work/server/battle/engine_node.js"), old);
  }
  await H.prepare();
  H.serverDir = path.join(TMP, "work/server");
  let s = null, s2 = null;
  try {
    const svc = await H.startMock({ BATTLE_PRESTART: "1", BATTLE_SYNC_REPLY: "0" }); // T45d: hybrid thật (như VPS)
    await sleep(2500); // engine nạp + trận mẫu
    const log = () => svc.logs.join("");
    check(/\[battle\] engine sẵn sàng: nạp \d+ms, trận mẫu \d+ms/.test(log()), "log khởi động có '[battle] engine sẵn sàng'", (log().match(/\[battle\][^\n]*/) || [""])[0]);
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(ROOT, "work/server/../admin/api/adjust"));
    const mk = async (tag) => {
      const stamp = Date.now() + tag;
      const up = await signup("t45e_" + stamp, "pw" + stamp);
      const acc = { accountId: Number(up[0]), key: up[1] };
      let c = await login(acc);
      const id = c.playerId;
      await offline(c);
      await adjust.adjust(actx(aid, [id], { level: 10, reason: "T45e: mở Đấu trường" }));
      for (let i = 0; i < 80; i += 1) {
        const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
        if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
        await sleep(150);
      }
      return login(acc);
    };
    s = await mk("a"); s2 = await mk("b");
    for (const [who, c] of [["TK1", s], ["TK2", s2]]) {
      const info = D(await c.ask("ArenaInfo", []));
      const my0 = Number((info.rank || {}).rank) || 0, c0 = Number(info.fightCount) || 0;
      const h0 = (D(await c.ask("ArenaFightHistory", [])).history || []).length;
      const m = D(await c.ask("MatchFighters", []));
      const foe = Object.values(m).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
      await c.ask("ClearArenaFightCD", []);
      await c.ask("PlayerArenaInfo", [foe.fighter_id]);
      const r = await c.ask("ArenaFight", [foe.fighter_id, "FIGHT_SCENE", "", 2, "rq" + Date.now(), "WIN"]);
      const d = D(r);
      check(!errOf(r) && d.local_fight === 1 && d.server_settle === 1 && JSON.stringify(r).length < 20000,
        who + ": ArenaFight trả local_fight + server_settle, gói nhỏ (biên bản KHÔNG đi qua mạng)", JSON.stringify(errOf(r) || { lf: d.local_fight, ss: d.server_settle, bytes: JSON.stringify(r).length }));
      // Server tự chốt NỀN: chờ lịch sử +1 (engine chạy từ cây giống VPS; bản âm: engine hỏng ⇒ không bao giờ có).
      let h1 = h0;
      for (let i = 0; i < 60 && h1 === h0; i += 1) { await sleep(250); h1 = (D(await c.ask("ArenaFightHistory", [])).history || []).length; }
      check(h1 === h0 + 1, who + ": server tự chốt nền — lịch sử có dòng mới", h0 + " → " + h1);
      const info1 = D(await c.ask("ArenaInfo", []));
      check(Number((info1.rank || {}).rank) === Number(foe.rank) && Number(foe.rank) < my0, who + ": hạng đổi " + my0 + " → " + foe.rank, "now=" + ((info1.rank || {}).rank));
      check(Number(info1.fightCount) === c0 + 1, who + ": tiêu đúng 1 lượt");
    }
    check(!/ENOENT/.test(log()), "log server không có ENOENT", (log().match(/[^\n]*ENOENT[^\n]*/) || [""])[0].slice(0, 200));
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e.message);
  } finally {
    try { if (s) s.close(); if (s2) s2.close(); } catch (e) { /* */ }
    await H.finish();
    fs.rmSync(TMP, { recursive: true, force: true });
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
