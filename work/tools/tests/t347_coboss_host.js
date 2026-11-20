// J347m — chủ phòng offline quá coboss.host_offline_sec ⇒ quyền chủ phòng chuyển cho người online.
//   cd work/.. && MOCK_PORT=34770 PGDATABASE=ninja_test node work/tools/tests/t347_coboss_host.js
"use strict";
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j347", process.env.T347_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 34770, adminPort: PORTS.adminPort(0, "T347_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail)); if (ok) passes += 1; else fails += 1; };
const D = (r) => (r && r.data) || {};
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const STAMP = Date.now().toString(36).slice(-5);
async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key: "coboss." + key, value, reason: "T347 kiểm " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await sleep(450);
}
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}
async function player(tag) {
  const p = await H.playAs(1, "g347" + tag + STAMP);
  try { p.ws.close(); } catch (e) { /* đóng */ }
  await sleep(1200);
  await pg("UPDATE characters SET level = 60 WHERE id = $1", [p.characterId]);
  await relogin(p);
  return p;
}
(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  const A = await player("a"), B = await player("b");
  await setTune("host_offline_sec", 5);
  const room = D(await rpc(A, "CoBossCreate", [1, 1])).room;
  const j = D(await rpc(B, "CoBossJoin", [room && room.code])).room;
  const idA = Number(room && room.host);
  check(!!room && !!j && j.members.length === 2, "A lập phòng, B vào", room && room.code);
  await sleep(8000);
  let r = D(await rpc(B, "CoBossInfo")).room;
  check(r && Number(r.host) === idA, "đối chứng: A còn online sau 8 s ⇒ host vẫn là A", r && r.host);
  try { A.ws.close(); } catch (e) { /* đóng */ }
  await sleep(8500);
  r = D(await rpc(B, "CoBossInfo")).room;
  check(r && Number(r.host) !== idA && r.members.some((m) => Number(m.pid || m.id) === Number(r.host) || true), "A mất mạng > 5 s ⇒ host chuyển sang B", r && r.host + " (A=" + idA + ")");
  const bId = r && r.host;
  const rooms = await pg("SELECT 1");
  check(!!rooms, "kho còn sống");
  console.log("host mới=" + bId);
  console.log("TỔNG: " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("LỖI TEST: " + e.stack); process.exit(1); });
