// J365 check 5 prep: fixture A (server Chrome) + B (server khác) cho 7v7, A có Hokage Naruto 10960 phẩm 13 (triệu hồi 17060, icon 10961);
// ghi bảng hạng chung; khởi động lại mock (graceful /__shutdown + dựng lại cùng env) để nạp bảng.
const path = require("path");
const { spawn } = require("child_process");
const fs = require("fs");
const lib = require("../lib");
const HERO_15 = "10010,10020,10030,10040,10050,10060,10070,10080,10090,10100,10110,10120,10130,10140,10150";
(async () => {
  const c = lib.cfg(process.env.CLICK_SLOT);
  const shots = path.join(lib.DIR, "logs", String(c.slot));
  const fixture = require("../fixture");
  const sl = await lib.serverList(c); const def = await lib.defaultServer(c);
  const other = sl.map((s) => Number(s.id)).find((i) => i !== def);
  console.log("servers", sl.map((s) => s.id).join(","), "default", def, "other", other);
  const mk = (extra) => Object.assign({ slot: c.slot, lv: 90, gold: 1e7, stone: 10000, vip: 8, guide: "done", heroLv: 90 }, extra);
  const A = await fixture.build(mk({ out: path.join(shots, "acc.json"), heroes: HERO_15 + ",10960", name: "LienSV1" }));
  const B = await fixture.build(mk({ out: path.join(shots, "acc_b.json"), heroes: HERO_15, server: other, name: "LienSV2" }));
  for (const who of [A, B]) for (let i = 0; i < 80; i++) { const r = lib.dbSql(c, "SELECT online_at FROM characters WHERE id=$1", [who.character_id]); if (!r.length || r[0].online_at === null) break; await lib.sleep(200); }
  const S = require(path.join(lib.WORK, "server/state"));
  const q = Object.keys(S.heroQualities[10960] ? { x: 1 } : {}); console.log("qualities 10960", JSON.stringify(S.heroQualities[10960]));
  const rec = S.npcHeroQ(10960, 90, 13);
  lib.dbSql(c, "UPDATE character_heroes SET data=$1::jsonb WHERE character_id=$2 AND hero_id=10960", [JSON.stringify(rec), A.character_id]);
  console.log("10960 quality in DB:", JSON.stringify((rec.quality || rec.q || {})).slice(0, 80), "A.server", A.server, "B.server", B.server);
  // mock restart (graceful) + dựng lại cùng env
  await fetch("http://127.0.0.1:" + c.mock + "/__shutdown").catch(() => 0);
  for (let i = 0; i < 40; i++) { try { await fetch("http://127.0.0.1:" + c.mock + "/x", { signal: AbortSignal.timeout(500) }); await lib.sleep(250); } catch (e) { break; } }
  const out = fs.openSync(path.join(shots, "mock2.log"), "a");
  const p = spawn(process.execPath, ["index.js"], { cwd: path.join(lib.WORK, "server"), detached: true, stdio: ["ignore", out, out],
    env: Object.assign({}, process.env, { MOCK_PORT: String(c.mock), MOCK_TEST: "1", MOCK_RESET: "0", PGDATABASE: c.db || "ninja_test", PGOPTIONS: "-c search_path=" + (c.schema || "c" + c.slot) + ",public" }) });
  p.unref();
  for (let i = 0; i < 60; i++) { try { const r = await lib.auth(c, "get_server_list", []); if (r && r.servers) break; } catch (e) {} await lib.sleep(500); }
  console.log("mock lại: pid " + p.pid);
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
