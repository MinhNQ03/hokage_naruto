// J421b — rương Tháp Mở Rộng tầng 201–250 (box_drop thiếu ở J421 ⇒ rương rỗng) + BÙ một lần lúc Login.
//  (a) mở rương tầng 201 và 250 tháp 11 + 14: rewards đúng nguồn × towerExRows, == delta túi
//  (b) max_layer=205, chest=0 ⇒ Login nhận 1 thư = tổng 201..205; Login lại không thư thứ 2
//  (c) max_layer=205 chest=1 (đang chờ mở tầng 205) ⇒ bù 201..204
//  (d) max_layer≤200 / state cũ không có tháp ⇒ không thư, có cờ
// T421B_NEG=1: tắt phần bù (đối chứng âm) ⇒ (b)(c) phải ĐỎ.
// Chạy: MOCK_PORT=18921 node work/tools/tests/t421b_tower_rewards.js
"use strict";
const path = require("path"), fs = require("fs"), os = require("os");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j421b", process.env.T421B_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 18921 });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, d) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (d === undefined ? "" : " — " + d)); if (ok) passes++; else fails++; };
const NEG = process.env.T421B_NEG === "1";
const START = { 11: 90000, 12: 95000, 13: 100000, 14: 105000 };
// Nguồn: balance_patch rows_add.box_drop (chép nguyên Shinobi) + chapter_box iOS; công thức towerExRows với tunable mặc định.
const PATCH = require("../../server/balance_patch.json").rows_add;
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const boxOf = (ch) => (CONF.chapter_box.filter ? CONF.chapter_box : Object.values(CONF.chapter_box)).filter((r) => r.chapter_id === ch).pop().box_id;
const rawRows = (ch) => PATCH.box_drop.filter((r) => r.box_id === boxOf(ch));
function exp(d, L) {   // tunable mặc định: Bí 5, Chìa bạc 10 (nếu dòng có), vàng/đá ×1
  const out = []; let pump = false;
  for (const r of rawRows(START[d] + L)) {
    const x = { type: r.type, item_id: r.item_id, amount: r.amount };
    if (r.type === 1 && r.item_id === 10140) { pump = true; x.amount = 5; }
    else if (r.type === 1 && r.item_id === 10420) x.amount = 10;
    out.push(x);
  }
  if (!pump) out.push({ type: 1, item_id: 10140, amount: 5 });
  return out;
}
const sumRows = (rows) => { const t = {}; for (const r of rows) { const k = r.type + ":" + (r.item_id || 0); t[k] = (t[k] || 0) + Number(r.amount); } return t; };
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

async function login(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; await H.rpc("PlayerInfo", [], ws);
}
async function seed(p, noEnd) {   // đóng socket, ghi misc như người chơi cũ chưa bù, đăng nhập lại
  try { p.ws.close(); } catch (e) { /* đóng */ }
  await sleep(1400);
  const patch = noEnd === null ? {} : { noEnd };
  await pg("UPDATE characters SET data = jsonb_set(data, '{misc}', (COALESCE(data->'misc','{}'::jsonb) - 'j421bComp' - 'noEnd') || $2::jsonb) WHERE id = $1", [p.characterId, JSON.stringify(patch)]);
}
const comp = (p) => pg("SELECT id, attachments FROM mail WHERE character_id = $1 AND params->>'kind' = 'j421b_tower_ex_comp'", [p.characterId]);
const flag = async (p) => (await pg("SELECT data->'misc'->>'j421bComp' AS f FROM characters WHERE id = $1", [p.characterId]))[0].f;
const mailSum = (m) => sumRows(m.attachments);
const bag = async (p) => { const r = await H.rpc("BagInfo", [], p.ws); const o = {}; const its = (r.data || {}).items || []; for (const i of Array.isArray(its) ? its : Object.values(its)) o[i.item_id] = Number(i.amount); return o; };
const attr = async (p) => (await pg("SELECT gold, stone FROM characters WHERE id = $1", [p.characterId]))[0];

(async () => {
  const extra = {};
  if (NEG) {
    const stub = path.join(os.tmpdir(), "t421b_nocomp_stub.js");
    fs.writeFileSync(stub, 'const M=require("module"),o=M.prototype.require;M.prototype.require=function(id){const r=o.apply(this,arguments);if(/zz_modes/.test(id)&&r&&r.compensateTowerEx&&!r.__neg){r.__neg=1;Object.defineProperty(r,"compensateTowerEx",{value:async()=>0,configurable:true});}return r;};');
    extra.NODE_OPTIONS = "--require " + stub;
  }
  await H.prepare(); await H.startMock(extra);
  const STAMP = Date.now().toString(36).slice(-5);

  // (a) mở rương tầng 201 / 250 tháp 11 + 14
  const A = await H.playAs(1, "g421a" + STAMP);
  for (const [d, L] of [[11, 201], [11, 250], [14, 201], [14, 250]]) {
    await seed(A, { [d]: { layer: L, max_layer: L, chest: 1 } });
    await pg("UPDATE characters SET data = jsonb_set(data,'{misc,j421bComp}','1') WHERE id = $1", [A.characterId]);
    await login(A);
    const b0 = await bag(A), a0 = await attr(A);
    const r = await H.rpc("OpenNoEndTowerBox", [d], A.ws);
    await sleep(900);
    const b1 = await bag(A), a1 = await attr(A);
    const e = exp(d, L), got = (r.data || {}).rewards || [];
    check(same(sumRows(got), sumRows(e)) && got.length >= 4, `(a) tháp ${d} tầng ${L}: rewards == nguồn × towerExRows`, JSON.stringify(sumRows(got)));
    const dItem = (id) => (b1[id] || 0) - (b0[id] || 0), want = sumRows(e);
    check(dItem(10140) === want["1:10140"] && dItem(10420) === (want["1:10420"] || 0) && Number(a1.gold) - Number(a0.gold) === want["4:0"] && Number(a1.stone) - Number(a0.stone) === want["5:0"],
      `(a) tháp ${d} tầng ${L}: delta túi == rewards`, `Bí ${dItem(10140)} Chìa ${dItem(10420)} vàng ${a1.gold - a0.gold} KC ${a1.stone - a0.stone}`);
  }

  // (b) max_layer=205, chest=0
  const B = await H.playAs(1, "g421b" + STAMP);
  await seed(B, { 11: { layer: 205, max_layer: 205, chest: 0 }, 13: { layer: 3, max_layer: 3, chest: 0 } });
  await login(B); await sleep(900);
  let m = await comp(B);
  let want = {}; for (let L = 201; L <= 205; L++) for (const [k, v] of Object.entries(sumRows(exp(11, L)))) want[k] = (want[k] || 0) + v;
  check(m.length === 1 && same(mailSum(m[0]), want), "(b) max 205 chest 0 ⇒ 1 thư = tổng 201..205", JSON.stringify(m.map(mailSum)) + " vs " + JSON.stringify(want));
  check((await flag(B)) === "1", "(b) cờ j421bComp = 1");
  try { B.ws.close(); } catch (e) { /* */ } await sleep(1400); await login(B); await sleep(700);
  check((await comp(B)).length === (NEG ? 0 : 1), "(b) đăng nhập lại: không có thư thứ 2", (await comp(B)).length);

  // (c) max 205, chest=1 tại tầng 205 ⇒ bù 201..204
  const C = await H.playAs(1, "g421c" + STAMP);
  await seed(C, { 14: { layer: 205, max_layer: 205, chest: 1 } });
  await login(C); await sleep(900);
  m = await comp(C); want = {}; for (let L = 201; L <= 204; L++) for (const [k, v] of Object.entries(sumRows(exp(14, L)))) want[k] = (want[k] || 0) + v;
  check(m.length === 1 && same(mailSum(m[0]), want), "(c) chest chờ tầng 205 ⇒ bù 201..204", JSON.stringify(m.map(mailSum)));

  // (d) không có gì để bù ⇒ không thư, có cờ
  for (const [nm, ne] of [["max_layer 200", { 11: { layer: 200, max_layer: 200, chest: 0 } }], ["state cũ không có tháp", null]]) {
    const D = await H.playAs(1, "g421d" + STAMP);
    await seed(D, ne); await login(D); await sleep(900);
    check((await comp(D)).length === 0 && (await flag(D)) === "1", "(d) " + nm + " ⇒ không thư, có cờ", await flag(D));
  }
  await H.finish();
})().catch((e) => { console.log("LỖI TEST: " + e.stack); process.exit(1); });
