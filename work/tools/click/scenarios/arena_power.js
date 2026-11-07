// T28b — CLICK KIỂM: Đấu trường hiện ĐÚNG chiến lực của đối thủ NGƯỜI THẬT (#168).
//
// Dựng: B = nhân vật mạnh (lv 80, phẩm cao nhất, đủ chỉ số) giữ hạng 3; A = người chơi mở Đấu trường.
// Bảng hạng được ghim trong Postgres (server_state 'arena') để A có hạng 6 ⇒ 5 ô đối thủ = hạng 1..5
// (matchRanks: hạng ≤ 6 lấy đúng 1..6 trừ hạng mình — server/arena_ladder.js), nên B CHẮC CHẮN có mặt.
// Rồi khởi động lại mock để nó nạp bảng hạng vừa ghim, mở màn Đấu trường bằng click thật và ĐỌC số
// chiến lực trên màn của ô B, so với số server trả cho đúng đối thủ đó.
//
//   CLICK_SLOT=1 node work/tools/click/scenarios/arena_power.js
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const lib = require("../lib");
const LINEUP = "10010,10020,10030,10040,10250";
// Tên đối thủ DUY NHẤT mỗi lần chạy (unique index characters_server_lower_name_key theo server).
const FOE_NAME = "T28bFoe" + String(Date.now()).slice(-5);
const openMod = require("../open");
const fixture = require("../fixture");

const SLOT = Number(process.env.CLICK_SLOT || 1);
const SERVER = path.join(lib.WORK, "server");
const need = (argv, name, def) => { const i = argv.indexOf("--" + name); return i < 0 ? def : argv[i + 1]; };
const numeric = (s) => { const n = Number(String(s || "").replace(/[.,\s]/g, "")); return Number.isFinite(n) ? n : null; };

async function restartMock(c) {
  await fetch("http://127.0.0.1:" + c.mock + "/__shutdown").catch(() => {});
  for (let i = 0; i < 60; i += 1) {
    await lib.sleep(200);
    const up = await fetch("http://127.0.0.1:" + c.mock + "/__metrics").then((r) => r.ok).catch(() => false);
    if (!up) break;
  }
  const logDir = path.join(lib.DIR, "logs", String(c.slot));
  const log = fs.openSync(path.join(logDir, "mock.log"), "a");
  const child = spawn(process.execPath, ["index.js"], {
    cwd: SERVER, detached: true, stdio: ["ignore", log, log],
    env: Object.assign({}, process.env, {
      MOCK_PORT: String(c.mock), MOCK_TEST: "1", MOCK_RESET: "0",
      PGDATABASE: c.db || "ninja_test", PGOPTIONS: "-c search_path=" + c.schema + ",public",
    }),
  });
  child.unref();
  fs.writeFileSync(path.join(logDir, "mock.pid"), String(child.pid));
  for (let i = 0; i < 120; i += 1) {
    await lib.sleep(150);
    const ok = await fetch("http://127.0.0.1:" + c.mock + "/auth?api=get_server_list", { method: "POST", body: "[]" })
      .then((r) => r.ok).catch(() => false);
    if (ok) return;
  }
  throw new Error("mock không lên lại sau khi ghim bảng hạng");
}

// Ghim hạng: A = 6, B = 3 (giữ nguyên thẻ đội thủ của mọi người).
function arrangeRanks(c, serverId, aPid, bPid) {
  const sid = Number(serverId) || 1;
  const rows = lib.dbSql(c, "SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [sid, "arena"]);
  let data = (rows[0] && rows[0].data) || { byRank: {}, cards: {} };
  if (typeof data === "string") data = JSON.parse(data);
  const byRank = {};
  for (const [r, pid] of Object.entries(data.byRank || {})) {
    if (Number(pid) === Number(aPid) || Number(pid) === Number(bPid)) continue;
    byRank[r] = Number(pid);
  }
  byRank[6] = Number(aPid);
  byRank[3] = Number(bPid);
  lib.dbSql(c, "INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3::jsonb, now())" +
    " ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()",
  [sid, "arena", JSON.stringify({ byRank, cards: data.cards || {} })]);
}

(async () => {
  const c = lib.cfg(SLOT);
  const shots = path.resolve(need(process.argv, "shots", path.join(lib.WORK, "tools/reports/T28")));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("T28b đấu trường: chiến lực đối thủ");

  // B mạnh (lv 80, phẩm cao nhất ninja) và A — hồ sơ dựng bằng fixture.js, không click dựng state.
  const B = await fixture.build({ slot: SLOT, name: FOE_NAME, lv: 60, gold: 1000000, stone: 10000, vip: 8,
    guide: "done", heroes: LINEUP, heroLv: 100, arena: true, out: path.join(shots, "acc_B.json") });
  const A = await fixture.build({ slot: SLOT, name: "T28bMe", lv: 30, gold: 1000000, stone: 10000, vip: 8,
    guide: "done", heroes: LINEUP, arena: true, out: path.join(shots, "acc_A.json") });
  result.check("fixture B mạnh (id " + B.character_id + ") + A (id " + A.character_id + ")",
    !!B.character_id && !!A.character_id && Number(B.server) === Number(A.server));

  // Tên hiển thị: fixture đặt tên qua console GM (có thể console chưa lên) ⇒ ghim thẳng cột name để
  // nhãn trên ô đối thủ là duy nhất, nhận ra ĐÚNG ô của B.
  lib.dbSql(c, "UPDATE characters SET name = $2 WHERE id = $1", [B.character_id, FOE_NAME]);
  arrangeRanks(c, B.server, A.character_id, B.character_id);
  await restartMock(c);

  // B lưu đội thủ 5 ninja mạnh SAU khi DB đã có chỉ số lv 100 + tên ⇒ thẻ đội thủ (Postgres) đúng dữ liệu.
  const bWs = await lib.wsLogin(c, B);
  await bWs.conn.ask("SetArenaLineup", [2, LINEUP, "", ""]);
  await bWs.conn.ask("ArenaInfo", []);
  bWs.conn.close();

  // Số mong đợi = số server trả cho ĐÚNG đối thủ B (ảnh chụp đủ trường), lấy trước khi mở màn.
  const aWs = await lib.wsLogin(c, A);
  const det = ((await aWs.conn.ask("PlayerArenaInfo", [B.character_id])) || {}).data || {};
  aWs.conn.close();
  const expected = Number(det.fight_value);
  const def = (() => { try { return JSON.parse(det.def_heros || "[]"); } catch (e) { return []; } })();
  result.check("server: chiến lực B = " + expected + ", def_heros " + def.length + " ninja (hp ninja 1 = " +
    (def[0] && def[0].hp) + ")",
  expected > 10000 && def.length === 5 && Number(def[0].hp) > 0 && String(det.def_heros).indexOf("ninja_tool") > 0);

  const home = await openMod.ensureHome(c, A, {});
  result.check("Chrome vào đúng nhân vật A (" + (home.why || home.how) + ")", home.ok);
  const opened = await openMod.open(c, "arena", {});
  result.check("mở Đấu trường bằng click thật (" + (opened.why || opened.how) + ")", opened.ok);
  if (!opened.ok) { result.summary(); process.exit(1); }
  await lib.waitDrawn(c, [], 3000);

  const nodes = await lib.findNodes(c, "");
  const nameNode = (nodes || []).filter((n) => String(n.text || "").indexOf(FOE_NAME) >= 0)[0];
  const nums = (nodes || []).filter((n) => n.type === "label" && numeric(n.text) !== null && numeric(n.text) > 1000);
  let best = null;
  for (const n of nums) {
    const d = nameNode ? Math.hypot(Number(n.x) - Number(nameNode.x), Number(n.y) - Number(nameNode.y)) : 0;
    if (!best || d < best.d) best = { d, n };
  }
  const shown = best ? numeric(best.n.text) : null;
  const shot = await lib.shot(c, path.join(shots, "power_" + SLOT + ".png"));
  result.check("thấy ô đối thủ B (nhãn " + FOE_NAME + ") trên màn Đấu trường", !!nameNode);
  result.check("chiến lực B trên màn = " + shown + " (server " + expected + ")",
    shown === expected, shown === expected ? "" : "lệch " + (shown - expected));
  result.check("không còn là chiến lực chỉ số gốc (~10k): " + shown, shown !== null && shown > 10000);
  const lg = (await lib.log(c)) || {};
  result.check("không lỗi JS/listener trên màn (ảnh " + shot + ")", Number(lg.listenerErrorCount) === 0 &&
    (lg.listenerErrors || []).length === 0);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit((e && e.exitCode) || 1); });
