// T255 / J255 — Boss Guild: người vào bang chưa đủ join_hours phải THẤY RÕ luật (reward_wait_hours + thư báo, không quà).
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t255_gboss_join_notice.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("t255", process.env.T255_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(55, "T255_MOCK_PORT"), adminPort: PORTS.adminPort(55, "T255_ADMIN_PORT") });
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails += 1; };
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const STAMP = Date.now().toString(36).slice(-5);
let ADMIN_ID = 1;
const actx = (id, params, body) => ({ params, body, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key: "guild_boss." + key, value, reason: "T255 " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await sleep(500);
}
async function relogin(p, fresh) {
  if (fresh) {   // sau restart mock phiên cũ mất: đăng nhập lại bằng mật khẩu
    const si = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([p.username, p.password]) })).json();
    p.accountId = Number(si[0]); p.sessionKey = si[1];
  }
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}
const heroIds = async (p) => Object.keys(D(await rpc(p, "GetHeros")).heros || {}).map(Number).sort((a, b) => a - b);
async function newPlayer(tag) {
  const p = await H.playAs(1, "g255" + tag + STAMP);
  const own = await heroIds(p);
  if (own.length < 3) {
    const cat = (require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json")).hero || []).map((r) => Number(r.id)).filter((id) => id >= 10000 && id < 10500);
    for (const hid of cat.filter((id) => own.indexOf(id) < 0).slice(0, 5 - own.length)) {
      await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "T255 ninja" }));
    }
    for (let i = 0; i < 60; i++) {
      const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [p.accountId]);
      if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
      await sleep(150);
    }
  }
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1500);
  await pg("UPDATE characters SET level = 40, stone = 1000000, gold = 1000000000 WHERE id = $1", [p.characterId]);
  await pg("UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [p.characterId]);
  await relogin(p);
  p.heroes = await heroIds(p);
  return p;
}
const mails = (pid, like) => pg("SELECT attachments, params->>'kind' AS kind, params->>'intro' AS intro FROM mail WHERE character_id = $1 AND params->>'kind' LIKE $2 ORDER BY id", [pid, like]);
const att = (row) => (typeof row.attachments === "string" ? JSON.parse(row.attachments) : row.attachments) || [];
async function tick(sec) { await (await fetch(H.mock + "/__tick?now=" + sec)).json(); await sleep(700); }

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  await setTune("open_guild_lv", 1);
  await setTune("join_hours", 24);
  const A = await newPlayer("a"), B = await newPlayer("b");
  let r = await rpc(A, "CreateGroup", ["N" + STAMP, 20806]);
  check(!errOf(r), "A tạo bang");
  const gid = Number(((D(await rpc(A, "PlayerGroupInfo")).playerGroup) || {}).group_id);
  await rpc(A, "GroupSetting", [20806, 2, 30]);
  await rpc(B, "ApplyGroup", [gid]);
  check(!errOf(await rpc(A, "GuildBossInfo")) && !errOf(await rpc(B, "GuildBossInfo")), "A, B vào bang, Info chạy");

  // Sửa joined_at: A cũ (30 giờ), B mới (1 giờ) + phiếu pending DẠNG CŨ (không có `skipped`) cho A.
  await H.stopMock();
  const row = (await pg("SELECT data FROM server_state WHERE server_id = 1 AND name = 'guild'"))[0];
  const bag = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
  const g = bag.guilds[gid];
  const now = Math.floor(Date.now() / 1000);
  g.members[A.characterId].joined_at = now - 30 * 3600;
  g.members[B.characterId].joined_at = now - 3600;
  check(!!g.boss && Array.isArray(g.boss.pending), "bang có g.boss.pending để chèn phiếu dạng cũ");
  g.boss.pending.push({ seq: 99, tier: 1, at: now, killer: { pid: A.characterId, name: "A" }, top: [],
    rewards: { [A.characterId]: { items: [{ type: 3, item_id: 0, amount: 12345 }], role: "", dmg: 1, rank: 0 } }, sent: {} });
  await pg("UPDATE server_state SET data = $1::jsonb WHERE server_id = 1 AND name = 'guild'", [JSON.stringify(bag)]);
  await H.startMock();
  await relogin(A, 1); await relogin(B, 1);

  // (a) reward_wait_hours + (c) rules.join_hours
  const ia = D(await rpc(A, "GuildBossInfo")), ib = D(await rpc(B, "GuildBossInfo"));
  check(ib.reward_wait_hours === 23, "(a) thành viên mới (vào 1 giờ trước): reward_wait_hours = 23 (" + ib.reward_wait_hours + ")");
  check(ia.reward_wait_hours === 0, "(a) thành viên cũ: reward_wait_hours = 0 (" + ia.reward_wait_hours + ")");
  check(ia.rules && ia.rules.join_hours === 24, "(c) info.rules.join_hours = 24");

  // (b) hạ Boss: máu nhỏ để 1 trận hạ. A hạ bậc 1, B hạ bậc 2 (hp_mul 1 ⇒ bậc 2 cũng nhỏ).
  await setTune("hp_base", 10);
  await setTune("hp_mul", 1);
  const fa = D(await rpc(A, "GuildBossFight", [String(A.heroes[0])]));
  const fb = D(await rpc(B, "GuildBossFight", [String(B.heroes[0])]));
  check(fa.killed === true, "A hạ một bậc (" + fa.killed + ")");
  check(fb.damage > 0 && fb.killed === true, "B (thành viên mới) hạ bậc kế (" + fb.killed + ")");
  check(fb.reward && fb.reward.gold > 0 && fb.reward.group_point > 0, "B vẫn nhận vàng + điểm cống hiến theo trận (" + JSON.stringify(fb.reward) + ")");
  const t = Math.floor(Date.now() / 1000);
  await tick(t);
  const ka = await mails(A.characterId, "gboss_kill_%"), sb = await mails(B.characterId, "gboss_skip_%");
  check(ka.length >= 2 && ka.some((m) => m.kind.endsWith("_99") && att(m).some((c) => c.amount === 12345)), "A (cũ): nhận thư quà, gồm phiếu dạng CŨ seq 99 không lỗi (" + ka.length + " thư)");
  check((await mails(A.characterId, "gboss_skip_%")).length === 0, "A (cũ) không có thư báo thiếu giờ");
  check((await mails(B.characterId, "gboss_kill_%")).length === 0, "B (mới) không có thư quà");
  check(sb.length === 1 && att(sb[0]).length === 0 && /chưa đủ 24 giờ/.test(sb[0].intro || ""), "(b) B nhận ĐÚNG 1 thư không đính kèm có 'chưa đủ 24 giờ' (" + sb.length + ")");
  await tick(t + 1); await tick(t + 2);
  check((await mails(B.characterId, "gboss_skip_%")).length === sb.length && (await mails(A.characterId, "gboss_kill_%")).length === ka.length, "(b) gọi lại tick không nhân đôi thư");
  await H.finish();
  console.log(fails ? "FAIL " + fails : "ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.log("FAIL  lỗi: " + (e.stack || e)); try { await H.stopMock(); await H.stopAdmin(); } catch (x) { /* */ } process.exit(1); });
