// T185 — quà TUẦN top 1 BXH Nạp (khung động 901) + BXH Lực chiến (avatar 9001/9002 + khung 902). server/lb_reward.js.
// Đồng hồ ảo /__tick?now= (MOCK_TEST=1). Chạy: MOCK_PORT=61000 PGDATABASE=ninja_test node work/tools/tests/t185_lb_reward.js
"use strict";
const path = require("path");
const fs = require("fs");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("t185", process.env.T185_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(185, "T185_MOCK_PORT"),
  adminPort: PORTS.adminPort(185, "T185_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };
const D = (r) => (r && r.data) || {};
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const hasErr = (r) => !!(r && r.error);
const STAMP = Date.now().toString(36).slice(-5);
async function tick(sec) { await (await fetch(H.mock + "/__tick?now=" + sec)).json(); await sleep(900); }
const attrOf = async (p) => (D(await rpc(p, "PlayerInfo")).player_attr) || {};
const dbMisc = async (id) => (await pg("SELECT data#>'{misc,lbReward}' AS m, data#>>'{attr,icon}' AS icon FROM characters WHERE id=$1", [id]))[0] || {};
const mails = (id) => pg("SELECT params->>'kind' AS kind FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_%' ORDER BY id", [id]);
async function relogin(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1200);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  const A = await H.playAs(1, "l185a" + STAMP), B = await H.playAs(1, "l185b" + STAMP), C = await H.playAs(1, "l185c" + STAMP);
  const packs = await pg("SELECT id FROM recharge_packages WHERE enabled ORDER BY id LIMIT 2");
  await pg("UPDATE recharge_packages SET price_cents=1000 WHERE id=$1", [packs[0].id]);
  await pg("UPDATE recharge_packages SET price_cents=5000 WHERE id=$1", [packs[1].id]);
  const grant = (pkg, p) => H.api.post("/api/recharge/grant", { package_id: pkg, character_id: p.characterId, reason: "T185" });
  check((await grant(packs[1].id, A)).status === 200 && (await grant(packs[0].id, C)).status === 200, "nạp thật: A $50, C $10");
  // lực chiến: B cao nhất (cột đệm power_top5 — cùng cột BXH đọc), A/C thấp
  await sleep(1500);
  await pg("UPDATE characters SET power_top5 = CASE id WHEN $1 THEN 900000 WHEN $2 THEN 1000 ELSE 500 END WHERE id IN ($1,$2,$3)", [B.characterId, A.characterId, C.characterId]);
  const now = Math.floor(Date.now() / 1000), WK = 7 * 86400;

  await tick(now);
  check(!(await dbMisc(A.characterId)).m && !(await dbMisc(B.characterId)).m, "kỳ đầu: chỉ lập mốc, chưa ai có quà");
  await tick(now + WK + 3600);
  const mA = (await dbMisc(A.characterId)).m || {}, mB = (await dbMisc(B.characterId)).m || {};
  check(mA.nap === true && !mA.pow, "chốt kỳ 1: A (top nạp) có khung động " + JSON.stringify(mA));
  check(mB.pow === true && !mB.nap, "chốt kỳ 1: B (top lực chiến) có quà lực chiến " + JSON.stringify(mB));
  const aA = await attrOf(A), aB = await attrOf(B), aC = await attrOf(C);
  check(JSON.stringify(aA.lb_owned) === '{"frames":[901],"heads":[9004]}', "A.attr.lb_owned = khung 901 + avatar Cửu Vĩ 9004 (J285) — " + JSON.stringify(aA.lb_owned));
  check(JSON.stringify(aB.lb_owned) === '{"frames":[902],"heads":[9001,9002,9003]}', "B.attr.lb_owned = khung 902 + 3 avatar động — " + JSON.stringify(aB.lb_owned));
  check(!aC.lb_owned || (!aC.lb_owned.frames.length && !aC.lb_owned.heads.length), "C không có gì");
  check((await mails(A.characterId)).length === 1 && (await mails(B.characterId)).length === 1, "mỗi người đúng 1 thư chúc mừng");

  // quyền đổi
  check(!hasErr(await rpc(A, "ChangeFrame", [901])), "A đổi sang khung 901 được");
  check(hasErr(await rpc(B, "ChangeFrame", [901])) && hasErr(await rpc(C, "ChangeFrame", [902])), "khoá: B (không top nạp) / C không đổi được khung động");
  check(!hasErr(await rpc(B, "ChangeIcon", [9001])) && !hasErr(await rpc(B, "ChangeIcon", [9002])) && !hasErr(await rpc(B, "ChangeIcon", [9003])) && !hasErr(await rpc(B, "ChangeFrame", [902])), "B đổi được cả 3 avatar động + khung 902");
  check(hasErr(await rpc(A, "ChangeIcon", [9001])) && hasErr(await rpc(C, "ChangeIcon", [9002])) && hasErr(await rpc(C, "ChangeIcon", [9003])), "khoá: A/C không đổi được avatar động");
  check(Math.floor((Number((await attrOf(A)).icon) || 0) / 100000) === 901, "A đang đeo khung 901 (icon " + (await attrOf(A)).icon + ")");
  // đối chứng âm: khung Đấu trường chưa có ⇒ vẫn bị từ chối như cũ
  check(hasErr(await rpc(C, "ChangeFrame", [30])) && hasErr(await rpc(C, "ChangeFrame", [40])), "đối chứng âm: khung Đấu trường 30/40 vẫn khoá khi chưa có vật phẩm");

  // chốt lần 2: vẫn vậy ⇒ không thư, không đổi
  await tick(now + 2 * WK + 7200);
  check((await mails(A.characterId)).length === 1 && (await mails(B.characterId)).length === 1, "chốt lần 2 vẫn vậy ⇒ KHÔNG thư mới");
  const mA2 = (await dbMisc(A.characterId)).m || {};
  check(mA2.nap === true && Math.floor((Number((await attrOf(A)).icon) || 0) / 100000) === 901, "A vẫn giữ khung và vẫn đang đeo");

  // C vượt A ⇒ A mất (đang đeo ⇒ về mặc định), C nhận
  check((await grant(packs[1].id, C)).status === 200 && (await grant(packs[1].id, C)).status === 200, "C nạp thêm $100 (tổng $110 > A $50)");
  await tick(now + 3 * WK + 7200);
  const aA3 = await attrOf(A), aC3 = await attrOf(C);
  check(((await dbMisc(A.characterId)).m || {}).nap === false && JSON.stringify(aA3.lb_owned.frames) === "[]", "A mất top nạp ⇒ thu hồi");
  check(Math.floor((Number(aA3.icon) || 0) / 100000) === 0, "A đang đeo ⇒ về khung mặc định (icon " + aA3.icon + ")");
  check(hasErr(await rpc(A, "ChangeFrame", [901])), "A hết quyền đổi khung 901");
  check(JSON.stringify(aC3.lb_owned.frames) === "[901]" && (await mails(C.characterId)).length === 1, "C nhận khung 901 + 1 thư");
  check(!hasErr(await rpc(C, "ChangeFrame", [901])), "C đổi được 901");
  // thu hồi cho người OFFLINE: B ngắt, D vượt lực chiến rồi chốt
  try { B.ws.close(); } catch (e) { /* bỏ */ }
  await sleep(1500);
  await pg("UPDATE characters SET power_top5 = 9000000 WHERE id=$1", [C.characterId]);
  await tick(now + 4 * WK + 7200);
  const mBo = await dbMisc(B.characterId);
  check((mBo.m || {}).pow === false, "B OFFLINE mất top lực chiến ⇒ thu hồi qua DB " + JSON.stringify(mBo.m));
  check(Math.floor(Number(mBo.icon) / 100000) === 0 && ![9001, 9002, 9003].includes(Number(mBo.icon) % 100000), "B offline đang đeo ⇒ đã về mặc định (icon " + mBo.icon + ")");
  check(((await dbMisc(C.characterId)).m || {}).pow === true, "C nhận quà lực chiến");
  await tick(Math.floor(Date.now() / 1000));

  // tĩnh: tunable + ES5 client
  const t = fs.readFileSync(path.join(__dirname, "../../server/tunables.js"), "utf8");
  check(/"lb_reward\.cycle"/.test(t), "tunable lb_reward.cycle có");
  const pl = fs.readFileSync(path.join(__dirname, "../../client/src/baseModel/Player.js"), "utf8");
  const src = pl.slice(pl.indexOf("var LbReward"), pl.indexOf("var newbieGuideStep"));
  check(src.length > 500 && !/=>|\blet\s|\bconst\s|`|\bclass\s|\.\.\./.test(src.replace(/\/\/.*$/gm, "").replace(/"[^"\n]*"|'[^'\n]*'/g, '""')), "client LbReward (Player.js) là ES5 (không =>, let, const, template, class, spread)");
  const mk = fs.readFileSync(path.join(__dirname, "../hotfix/make.js"), "utf8");
  check(/UI_RES_DIRS = \[[^\]]*"lb_reward"/.test(mk), "hotfix make.js có lb_reward trong UI_RES_DIRS");

  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  await H.finish().catch(() => {});
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL  test chạy hết — " + e.message); console.log(e.stack);
  try { await H.finish(); } catch (x) { /* bỏ */ }
  process.exit(1);
});
