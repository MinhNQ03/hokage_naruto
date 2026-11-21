// Probe tạm 3: ninja đang trấn giữ cứ điểm có bị coi là bận không (không commit).
// Script THĂM DÒ (không phải test): chạy tay. Nằm trong tests/ thì regress chạy nó trên MOCK_PORT chung rồi tắt mock ⇒ cả mảnh đỏ (J357c).
"use strict";
process.env.PGDATABASE = "ninja_test";
const PORTS = require("../ports");
const SCHEMA = process.env.PROBE_SCHEMA || "j279a_probe";
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 53779, adminPort: PORTS.adminPort(0, "T279_ADMIN_PORT") });
const step = (s) => console.log("STEP " + s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const heroIds = async (ws) => Object.keys(((await H.rpc("GetHeros", [], ws)).data || {}).heros || {}).map(Number).sort((a, b) => a - b);
(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  const p = await H.playAs(1, "gpr" + Date.now().toString(36).slice(-5));
  let ids = await heroIds(p.ws);
  step("heroes=" + JSON.stringify(ids));
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1500);
  await sql("UPDATE characters SET level = 60 WHERE id = $1", [p.characterId], H.schema);
  await sql("UPDATE characters SET data = jsonb_set(jsonb_set(data, '{misc}', coalesce(data->'misc', '{}'::jsonb)), '{misc,treasures}', $2::jsonb) WHERE id = $1",
    [p.characterId, JSON.stringify([{ hero_ids: String(ids[0]) }])], H.schema);
  const row = await sql("SELECT data->'misc'->'treasures' AS t FROM characters WHERE id = $1", [p.characterId], H.schema);
  step("db treasures=" + JSON.stringify(row));
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login", 8000, ws);
  await H.rpc("PlayerInfo", [], ws);
  ids = await heroIds(ws);
  step("db sau login=" + JSON.stringify(await sql("SELECT data->'misc'->'treasures' AS t FROM characters WHERE id = $1", [p.characterId], H.schema)));
  step("heroStatus " + JSON.stringify((await H.rpc("GetAllHeroStatus", [], ws)).data).slice(0, 200));
  step("create " + JSON.stringify(await H.rpc("CoBossCreate", [1, 0], ws)).slice(0, 180));
  step("select " + JSON.stringify(await H.rpc("CoBossSelect", [ids[0]], ws)).slice(0, 250));
  await H.finish();
})().catch(async (e) => { step("ERR " + (e && e.stack || e)); try { await H.stopMock(); } catch (x) { /* bỏ */ } process.exit(1); });
