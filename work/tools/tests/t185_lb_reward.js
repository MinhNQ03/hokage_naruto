// T185 — quà KỲ của BXH Nạp (khung 901 + avatar 9004) và BXH Lực chiến (avatar 9001/9002 + khung 902).
// server/lb_reward.js. J290 (người dùng 17/11): BXH Nạp xếp theo $ nạp TRONG KỲ ⇒ top 1 KHÔNG còn giữ
// vĩnh viễn; hạng 2–3 nhận khung 903; hạng 1–10 nhận quà trong thư (Mật Quyển/chìa/bí kíp).
// Vì `misc.recharge.log` mang GIỜ THẬT còn test dùng đồng hồ ảo (/__tick), test GHI SỔ NẠP THẲNG bằng SQL
// với `t` nằm trong kỳ ảo cần chốt (đường nạp thật + sổ thật đã có t165 kiểm).
// Chạy: MOCK_PORT=61000 PGDATABASE=ninja_test node work/tools/tests/t185_lb_reward.js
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
const mails = (id) => pg("SELECT params->>'kind' AS kind, attachments FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_%' AND params->>'kind' NOT LIKE 'lb_reward_pow_items_%' ORDER BY id", [id]);
// Nạp THẬT qua console (đường thật ghi sổ), rồi DỜI mốc `t` của đơn vừa thêm sang GIỜ ẢO trong kỳ cần
// chốt và đăng nhập lại để mock đọc lại sổ từ DB (state RAM ghi đè DB nên phải qua Login).
async function charge(p, pkgId, at) {
  const r = await H.api.post("/api/recharge/grant", { package_id: pkgId, character_id: p.characterId, reason: "T185" });
  if (r.status !== 200) throw new Error("grant lỗi: " + JSON.stringify(r.body));
  await sleep(1200);
  await pg(`WITH n AS (SELECT jsonb_array_length(data#>'{misc,recharge,log}') - 1 AS i
                        FROM characters WHERE id = $1)
            UPDATE characters SET data = jsonb_set(data,
              ARRAY['misc','recharge','log',(SELECT i FROM n)::text,'t'], to_jsonb($2::bigint), true)
             WHERE id = $1`, [p.characterId, Math.floor(at)]);
  await relogin(p);
}
const attOf = async (id) => {
  const rows = await mails(id);
  const one = rows.filter((r) => /_nap_items_/.test(String(r.kind)))[0];
  return one ? (one.attachments || []) : [];
};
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
  // lực chiến: B cao nhất (cột đệm power_top5 — cùng cột BXH đọc), A/C thấp
  await pg("UPDATE characters SET power_top5 = CASE id WHEN $1 THEN 900000 WHEN $2 THEN 1000 ELSE 500 END WHERE id IN ($1,$2,$3)", [B.characterId, A.characterId, C.characterId]);
  await require("./_arena_top").putArenaTop(pg, [A.characterId, B.characterId, C.characterId], 1);   // J449: top 50 Đấu trường
  const now = Math.floor(Date.now() / 1000), WK = 7 * 86400;
  // Kỳ P (chứa `now`): A nạp $50, C nạp $10 (C hạng 2 ⇒ nhận khung 903 theo luật J290).
  await charge(A, packs[1].id, now - 600);     // $50 trong kỳ P
  await charge(C, packs[0].id, now - 500);     // $10 trong kỳ P

  await tick(now);
  check(!(await dbMisc(A.characterId)).m && !(await dbMisc(B.characterId)).m, "kỳ đầu: chỉ lập mốc, chưa ai có quà");
  // J449 (prod 30/11 S3): NV tạo SAU mốc kỳ không vào top; ngoài top 50 Đấu trường không ghi danh Lực chiến.
  const PERIOD = require("../../server/lb_period");
  const endP = PERIOD.periodStart(now + WK + 3600, 7) - 1;
  const sidA = Number((await pg("SELECT server_id FROM characters WHERE id=$1", [A.characterId]))[0].server_id);
  const row0 = (await pg("SELECT data FROM server_state WHERE server_id=$1 AND name='lb_reward'", [sidA]))[0].data;
  // J449 (người dùng 30/11): server mới KHÔNG có luật "nửa kỳ" (server mở T7/CN) ⇒ sổ không có born.
  check(row0.born === undefined, "J449 sổ kỳ đầu không có luật nửa kỳ (không born) " + JSON.stringify(row0));
  // E: lực chiến rất cao nhưng NGOÀI top 50 Đấu trường (hạng 51) ⇒ không ghi danh BXH Lực chiến.
  const En = await H.playAs(1, "l185e" + STAMP);
  await pg("UPDATE characters SET power_top5 = 88000000 WHERE id=$1", [En.characterId]);
  await require("./_arena_top").putArenaTop(pg, [En.characterId], 51);
  // D: giả giờ tạo = 2 phút sau mốc như NV 195 prod.
  const Dn = await H.playAs(1, "l185d" + STAMP);
  await pg("UPDATE characters SET power_top5 = 99000000, created_at = to_timestamp($2) WHERE id=$1", [Dn.characterId, endP + 120]);
  await require("./_arena_top").putArenaTop(pg, [Dn.characterId], 4);   // D trong top 50 Đấu trường ⇒ chỉ còn lý do "tạo sau mốc"
  await tick(now + WK + 3600);
  const dMails = await pg("SELECT params->>'kind' AS kind FROM mail WHERE character_id=$1 AND source='lb_reward'", [Dn.characterId]);
  check(dMails.length === 0 && !(await dbMisc(Dn.characterId)).m, "J449 NV tạo 2 phút SAU mốc kỳ (lực chiến cao nhất) ⇒ không thư quà BXH " + JSON.stringify(dMails));
  const eMails = await pg("SELECT params->>'kind' AS kind FROM mail WHERE character_id=$1 AND source='lb_reward'", [En.characterId]);
  check(eMails.length === 0, "J449 NV lực chiến cao nhất nhưng hạng 51 Đấu trường ⇒ không thư quà BXH Lực chiến " + JSON.stringify(eMails));
  const bvE = D(await rpc(En, "GetLeaderboard", ["power"]));
  check(bvE.me === null && !(bvE.rows || []).some((r) => Number(r.id) === En.characterId) && /Đấu trường/.test(String(bvE.explain)),
    "J449 màn BXH Lực chiến: E ngoài top 50 Đấu trường không có dòng, me=null ⇒ 'Bạn chưa có thứ hạng'; giải thích ghi điều kiện " + JSON.stringify({ me: bvE.me, ex: bvE.explain }));
  await pg("UPDATE characters SET power_top5 = 0 WHERE id IN ($1,$2)", [Dn.characterId, En.characterId]);   // không ảnh hưởng kỳ sau
  const mA = (await dbMisc(A.characterId)).m || {}, mB = (await dbMisc(B.characterId)).m || {}, mC = (await dbMisc(C.characterId)).m || {};
  check(mA.nap === true && !mA.pow && Number(mA.napRank) === 1, "chốt kỳ 1: A hạng 1 nạp (khung 901 + avatar) " + JSON.stringify(mA));
  check(mB.pow === true && !mB.nap, "chốt kỳ 1: B (top lực chiến) có quà lực chiến " + JSON.stringify(mB));
  check(Number(mC.napRank) === 2 && !mC.nap, "chốt kỳ 1: C hạng 2 nạp ⇒ napRank 2 (khung 903) " + JSON.stringify(mC));
  const aA = await attrOf(A), aB = await attrOf(B), aC = await attrOf(C);
  check(JSON.stringify(aA.lb_owned) === '{"frames":[901],"heads":[9004]}', "A.attr.lb_owned = khung 901 + avatar Cửu Vĩ 9004 — " + JSON.stringify(aA.lb_owned));
  check(JSON.stringify(aB.lb_owned) === '{"frames":[902],"heads":[9001,9002,9003]}', "B.attr.lb_owned = khung 902 + 3 avatar động — " + JSON.stringify(aB.lb_owned));
  check(JSON.stringify(aC.lb_owned) === '{"frames":[903],"heads":[]}', "C.attr.lb_owned = khung 903 của hạng 2 — " + JSON.stringify(aC.lb_owned));
  // Quà hạng gửi kèm trong THƯ riêng (Mật Quyển / Chìa khóa vàng / Bí kíp) — số hiệu ActiveItem.
  const attA = await attOf(A.characterId), attC = await attOf(C.characterId);
  check(attA.some((x) => x.type === 1 && x.item_id === 10040 && x.amount === 40) &&
        attA.some((x) => x.type === 1 && x.item_id === 10430 && x.amount === 150) &&
        attA.some((x) => x.type === 12 && x.item_id === 100201 && x.amount === 1),
    "A hạng 1: thư quà có Mật Quyển ×40 + Chìa khóa vàng ×150 + Bí kíp (ninja_tool) ×1 — " + JSON.stringify(attA));
  check(attC.some((x) => x.type === 1 && x.item_id === 10040 && x.amount === 28) && attC.some((x) => x.type === 12 && x.item_id === 100201),
    "C hạng 2: Mật Quyển ×28 + bí kíp ×1 — " + JSON.stringify(attC));
  check((await mails(A.characterId)).length === 2 && (await mails(B.characterId)).length === 1,
    "thư: A 2 thư (khung + quà hạng), B 1 thư (lực chiến)");
  // BXH Nạp xếp theo $ TRONG KỲ: người chỉ nạp kỳ cũ không còn hạng.
  const board = await rpc(A, "GetLeaderboard", ["recharge"]);
  check(/trong kỳ/.test(String(board.data && board.data.explain)),
    "chữ giải thích BXH Nạp nói rõ 'nạp trong kỳ' — " + String((board.data || {}).explain));
  check((board.data.rows || [])[0].id === A.characterId && (board.data.rows || [])[1].id === C.characterId,
    "BXH Nạp: A hạng 1 ($50), C hạng 2 ($10) trong kỳ — " + JSON.stringify((board.data.rows || []).slice(0, 2)));

  // quyền đổi
  check(!hasErr(await rpc(A, "ChangeFrame", [901])), "A đổi sang khung 901 được");
  check(hasErr(await rpc(B, "ChangeFrame", [901])) && !hasErr(await rpc(C, "ChangeFrame", [903])), "quyền khung: B (không top nạp) bị khoá 901 / C hạng 2 đổi được 903");
  check(!hasErr(await rpc(B, "ChangeIcon", [9001])) && !hasErr(await rpc(B, "ChangeIcon", [9002])) && !hasErr(await rpc(B, "ChangeIcon", [9003])) && !hasErr(await rpc(B, "ChangeFrame", [902])), "B đổi được cả 3 avatar động + khung 902");
  check(hasErr(await rpc(A, "ChangeIcon", [9001])) && hasErr(await rpc(C, "ChangeIcon", [9002])) && hasErr(await rpc(C, "ChangeIcon", [9003])), "khoá: A/C không đổi được avatar động");
  check(Math.floor((Number((await attrOf(A)).icon) || 0) / 100000) === 901, "A đang đeo khung 901 (icon " + (await attrOf(A)).icon + ")");
  // đối chứng âm: khung Đấu trường chưa có ⇒ vẫn bị từ chối như cũ
  check(hasErr(await rpc(C, "ChangeFrame", [30])) && hasErr(await rpc(C, "ChangeFrame", [40])), "đối chứng âm: khung Đấu trường 30/40 vẫn khoá khi chưa có vật phẩm");

  // J290: BXH Nạp xếp theo $ TRONG KỲ ⇒ kỳ sau KHÔNG nạp thì mất hạng (khung bị thu hồi).
  await tick(now + 2 * WK + 7200);
  const aA2 = await attrOf(A), aC2 = await attrOf(C);
  check(JSON.stringify(aA2.lb_owned.frames) === "[]" && !aA2.lb_owned.heads.length, "kỳ trống: A mất khung 901 + avatar (thu hồi) — " + JSON.stringify(aA2.lb_owned));
  check(Math.floor((Number(aA2.icon) || 0) / 100000) === 0, "A đang đeo ⇒ về khung mặc định (icon " + aA2.icon + ")");
  check(JSON.stringify(aC2.lb_owned.frames) === "[]", "kỳ trống: C cũng mất khung 903 hạng 2");
  check(hasErr(await rpc(A, "ChangeFrame", [901])) && hasErr(await rpc(C, "ChangeFrame", [903])), "hết hạng ⇒ khoá đổi khung 901/903");
  check((await mails(A.characterId)).length === 2, "kỳ trống: KHÔNG có thư quà mới (vẫn 2 thư cũ của A)");

  // Kỳ P+2: chỉ C nạp $100 ⇒ chốt kỳ sau C hạng 1 nhận 901 + avatar + quà hạng.
  await charge(C, packs[1].id, now + 2 * WK + 1800);   // $50 nữa, trong kỳ P+2
  await tick(now + 3 * WK + 7200);
  const aC3 = await attrOf(C);
  check(JSON.stringify(aC3.lb_owned.frames) === "[901]" && JSON.stringify(aC3.lb_owned.heads) === "[9004]",
    "C nạp trong kỳ ⇒ hạng 1 nhận khung 901 + avatar 9004 — " + JSON.stringify(aC3.lb_owned));
  check(!hasErr(await rpc(C, "ChangeFrame", [901])), "C đổi được 901");
  check((await mails(C.characterId)).length >= 3, "C có thư quà hạng của kỳ mới (khung + quà) — " + (await mails(C.characterId)).length + " thư");
  check(((await dbMisc(A.characterId)).m || {}).nap === false, "A vẫn không có hạng nạp (không nạp kỳ này)");
  check(!hasErr(await rpc(A, "ChangeFrame", [901])) === false, "A vẫn bị khoá khung 901");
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
