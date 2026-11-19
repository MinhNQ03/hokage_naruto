// T312 — Boss LSV: thư quà ngày kèm Chìa sắt (10410) theo hạng; nhận thư ⇒ túi tăng đúng số.
// Chạy: bash work/tools/click/env.sh up 9 ; MOCK_PORT=30900 PGDATABASE=ninja_test node work/tools/tests/t312_csboss_ironkey.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();

const { Harness, SERVER, sql } = require("../t7b_harness");
const WSC = require("../ws_client");
const CFG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const SCHEMA = process.env.T312_SCHEMA || PORTS.schema("t312_csboss_ironkey");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const ADJUST = require(path.join(SERVER, "../admin/api/adjust"));
const MOCK_PORT = PORTS.mockPort(312, "T312_MOCK_PORT");
const H = new Harness({ schema: SCHEMA, mockPort: MOCK_PORT });

const VN = 7 * 3600;                       // UTC+7
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CATALOG = (CFG.hero || []).map((r) => Number(r.id)).sort((a, b) => a - b);
const BOSS_TIERS = [70, 90, 110, 130, 150, 170, 190, 210, 230];

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

const pad = (n) => (n < 10 ? "0" + n : "" + n);
function vnDay(epochSec) {
  const d = new Date(Number(epochSec) * 1000 + VN * 1000);
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
}
// epoch (giây) của 00:05 giờ Việt Nam, `days` ngày sau hôm nay — mốc thư quà ngày cũ.
function vnMailTick(days) {
  const now = new Date(Date.now() + VN * 1000);
  return Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days, 0, 5) - VN * 1000) / 1000);
}
async function tick(epochSec) {
  const r = await fetch(H.mock + "/__tick?now=" + epochSec);
  return r.json();
}
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
const STAMP = Date.now().toString(36);

async function signup(user) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, "Abc123456"]) });
  return r.json();
}
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 20000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  s.acc = acc;
  if (!s.playerId) throw new Error("Login lỗi: " + JSON.stringify(errOf(r) || r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
async function newPlayer(tag) {
  const up = await signup("t312" + tag + "_" + STAMP);
  const acc = { accountId: Number(up[0]), key: up[1] };
  return login(acc);
}
const heroesOf = async (s) => Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number).sort((a, b) => a - b);
// Cấp ninja qua DB (cùng cách t19/t24): cấp mọi ninja của nhân vật = lv.
// Server giữ state trong RAM ⇒ ghi DB xong phải đăng nhập lại để nạp cấp ninja mới.
const setLv = async (s, lv) => {
  // Nhân vật phải OFFLINE mới ghi DB (server giữ state trong RAM) — đóng WS trước, như t19 relogin.
  try { s.close(); } catch (e) { /* đã đóng */ }
  await sleep(400);
  // Khoá nhân vật là character id (KHÔNG phải account id): t19 dùng H.cid; ở đây player_id = account id.
  const cid = (await sql("SELECT id FROM characters WHERE account_id = $1 AND server_id = 1", [s.playerId], SCHEMA))[0].id;
  await sql("UPDATE character_heroes SET data = data || jsonb_build_object('lv', $2::int) WHERE character_id = $1", [cid, lv], SCHEMA);
  return login(s.acc);
};
const bossMail = (pid) => sql(
  "SELECT box_id, message_type, params->>'kind' AS kind, params->>'rank' AS rank, params->>'level' AS lv" +
  " FROM mail WHERE character_id = $1 AND message_type = 19 ORDER BY id", [pid], SCHEMA);
// Rương quà của dải cấp + hạng — đọc từ ĐÚNG bảng config client dùng (`cs_world_boss_rank_box`).
function expBox(level, rank) {
  const row = (CFG.cs_world_boss_rank_box || []).find(
    (r) => Number(r.level) === Number(level) && Number(rank) >= Number(r.rank_start) && Number(rank) <= Number(r.rank_end));
  return row ? Number(row.box_id) : 0;
}


const CB = require(path.join(SERVER, "cs_boss"));
const mailRows = (pid) => sql("SELECT id, attachments, box_id FROM mail WHERE character_id = $1 AND message_type = 19 ORDER BY id", [pid], SCHEMA);
const keyCount = async (s) => Object.values(D(await s.ask("BagInfo", [])).items || {}).filter((x) => Number(x.item_id) === 10410).reduce((a, x) => a + Number(x.amount), 0);
const itemCount = async (s, id) => Object.values(D(await s.ask("BagInfo", [])).items || {}).filter((x) => Number(x.item_id) === id).reduce((a, x) => a + Number(x.amount), 0);
const flIn = (att) => (att || []).filter((x) => Number(x.item_id) === 10120 && Number(x.type) === 1).reduce((a, x) => a + Number(x.amount), 0);
const keyIn = (att) => (att || []).filter((x) => Number(x.item_id) === 10410 && Number(x.type) === 1).reduce((a, x) => a + Number(x.amount), 0);

(async () => {
  // ---- bảng hạng (hàm thuần) ----
  check(CB.IRON_KEY_ID === 10410 && (CFG.item || []).some((r) => r.id === 10410 && r.name === "Chìa sắt"), "item 10410 = Chìa sắt trong ConfigData");
  check(CB.ironKeys(1) === 10 && CB.ironKeys(2) === 8 && CB.ironKeys(3) === 6 && CB.ironKeys(5) === 5 && CB.ironKeys(10) === 4
    && CB.ironKeys(20) === 3 && CB.ironKeys(50) === 2 && CB.ironKeys(51) === 1 && CB.ironKeys(150) === 1 && CB.ironKeys(200) === 1, "bảng chìa theo hạng 1..200");
  check(CB.ironKeys(201) === 0 && CB.ironKeys(0) === 0, "hạng > 200 / 0 ⇒ 0 chìa (không thư nếu không có rương)");
  const ovList = [{ type: 1, item_id: 10040, amount: 3 }];
  const aOv = CB.mailAttachments(ovList, 150);
  check(aOv.length === 2 && keyIn(aOv) === 1 && Number(aOv[0].item_id) === 10040, "nhánh admin override hạng 150: quà admin + 1 Chìa sắt " + JSON.stringify(aOv));
  check(keyIn(CB.mailAttachments(ovList, 1)) === 10, "nhánh admin override hạng 1: 10 chìa");
  check(keyIn(CB.mailAttachments(ovList, 500)) === 0, "override hạng 500: không chìa");
  check(keyIn(CB.mailAttachments(null, 1)) === 10 && CB.mailAttachments(null, 500).length === 0, "nhánh rương: chìa theo hạng, ngoài bảng rỗng");

  // J311: nhánh mặc định = Hoa Hồng (số lượng theo rương cs_world_boss_rank_box) + Chìa sắt, KHÔNG rương
  const FL = { 1: 89, 2: 55, 3: 34, 4: 21, 6: 13, 11: 8, 21: 5, 51: 3, 101: 2 };
  const flOk = Object.entries(FL).every(([rk, n]) => { const bx = CB.rankBox(70, Number(rk)); return bx && CB.flowersOfBox(bx.box_id) === n && flIn(CB.mailAttachments(null, Number(rk), bx)) === n; });
  check(flOk, "hoa hồng theo hạng 1/2/3/4/6/11/21/51/101 = 89,55,34,21,13,8,5,3,2");
  check(keyIn(CB.mailAttachments(null, 1, CB.rankBox(70, 1))) === 10 && CB.mailAttachments(null, 1, CB.rankBox(70, 1)).length === 2, "hạng 1: đúng 2 dòng hoa + chìa (không KC/vàng)");
  check(flIn(CB.mailAttachments(ovList, 1, CB.rankBox(70, 1))) === 0, "admin override: không chèn hoa mặc định");
  check(/hạng 1: 89/.test(CB.flowerText()), "flowerText cho chữ luật " + CB.flowerText());
  await H.prepare();
  await H.startMock({ MOCK_CROSS_MIN: "900" });
  let A = await newPlayer("a");
  const oa = await heroesOf(A); A = await setLv(A, 80);
  const fa = await A.ask("CrossBossFight", [String(oa[0]), 0]);
  let B = await newPlayer("b");
  const ob = await heroesOf(B); B = await setLv(B, 80);
  const fb = await B.ask("CrossBossFight", [String(ob[0]), 0]);
  check(!errOf(fa) && !errOf(fb), "A và B đều đánh boss được");
  const da = Number(D(fa).damage), db = Number(D(fb).damage);
  const aFirst = da !== db ? da > db : Number(A.playerId) < Number(B.playerId);
  const [P1, P2] = aFirst ? [A, B] : [B, A];
  const b0 = { 1: await keyCount(P1), 2: await keyCount(P2) };
  const f0 = { 1: await itemCount(P1, 10120), 2: await itemCount(P2, 10120) };
  await tick(vnMailTick(1));
  const m1 = await mailRows(P1.playerId), m2 = await mailRows(P2.playerId);
  check(m1.length === 1 && Number(m1[0].box_id) === 0 && keyIn(m1[0].attachments) === 10 && flIn(m1[0].attachments) === 89, "hạng 1: thư KHÔNG rương, 89 Hoa Hồng + 10 Chìa sắt");
  check(m2.length === 1 && Number(m2[0].box_id) === 0 && keyIn(m2[0].attachments) === 8 && flIn(m2[0].attachments) === 55, "hạng 2: thư KHÔNG rương, 55 Hoa Hồng + 8 Chìa sắt");
  // T316: client vẽ thư 19 chỉ bằng box_id/bonus_point ⇒ view() đổi sang loại 3 (items + intro hạng) để hiện đủ quà.
  { const MS = require(path.join(SERVER, "mail_store")); const full = await sql("SELECT * FROM mail WHERE character_id = $1 AND message_type = 19", [P1.playerId], SCHEMA);
    const v = MS.view(full[0]), pv = JSON.parse(v.params);
    check(v.message_type === 3 && Array.isArray(pv.items) && pv.items.length === 2 && /Xếp hạng Boss Liên server ngày \d\d\/\d\d: hạng 1/.test(pv.intro), "view thư boss: loại 3, 2 dòng quà (hoa + chìa), intro hạng"); }
  // nhận thư thật: danh sách thư rồi ReadMessage; túi tăng ≥ đúng số chìa (rương 81951 không chứa chìa 10410 ⇒ bằng)
  for (const [P, want, k] of [[P1, 10, 1], [P2, 8, 2]]) {
    const rows = await mailRows(P.playerId);
    await P.ask("MessageInfo", []);
    const r = await P.ask("ReadMessage", [Number(rows[0].id)]);
    check(!errOf(r), "ReadMessage hạng " + k + " không lỗi " + JSON.stringify(errOf(r) || {}).slice(0, 100));
    const after = await keyCount(P);
    check(after - b0[k] === want, "nhận thư hạng " + k + ": túi Chìa sắt +" + (after - b0[k]) + " (kỳ vọng +" + want + ")");
    const fl = await itemCount(P, 10120);
    check(fl - f0[k] === (k === 1 ? 89 : 55), "nhận thư hạng " + k + ": túi Hoa Hồng +" + (fl - f0[k]));
  }
  A.close(); B.close();
  await H.stopMock();
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL  test chạy hết (không throw) — " + e.message); console.log(e.stack);
  try { await H.stopMock(); } catch (x) { /* bỏ */ }
  process.exit(1);
});
