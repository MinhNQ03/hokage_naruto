// J277 — HOÁN ĐỔI Gem + Equip (nhẫn cụ) giữa 2 ninja, kiểm LỆNH THẬT qua WebSocket.
// Lệnh mới: SwapHeroGear [heroA, heroB, gem 0/1, equip 0/1] (≥1 cờ). Kỳ vọng:
//  · equip=1 ⇒ tráo NGUYÊN 6 ô ninja_tool_1..6 giữa A và B; TÚI tool KHÔNG đổi.
//  · gem=1   ⇒ tráo NGUYÊN các ngọc đang khảm (đổi chủ + giữ pos/cấp) trong misc.secrets.
//  · reply kèm lực chiến MỚI của 2 ninja (= hero_snapshot, cùng số client Hero.getPower).
//  · đẩy Hero của CẢ 2 rồi Secret; lỗi (ô ngọc 4-6 khoá / ninja lạ / A=B / bận / 0 cờ) ⇒ KHÔNG đổi gì.
// Chạy: MOCK_PORT=... PGDATABASE=ninja_test node work/tools/tests/t277_gear_swap.js > /tmp/t277.out (tail -12)
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const SNAP = require(path.join(__dirname, "../../server/hero_snapshot"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const TOOL = [100001, 100002, 100101]; // ninja_tool id thật trong ConfigData
const GEM1 = 40101, GEM2 = 40201, GEM_NEW4 = 40401; // ngọc ô 1/2 và đá mới ô 4 (khoá khi chưa mở)
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const H = new Harness({
  schema: PORTS.schema("t277", process.env.T277_SCHEMA),
  mockPort: PORTS.mockPort(77, "T277_MOCK_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const username = "t277_" + Date.now(), password = "pw_t277";
let acct = null, conn = null, cid = 0, A = 0, B = 0;

const open = async () => {
  conn = await WSC.connect(H.mockPort);
  const r = await conn.ask("Login", [acct.accountId, acct.sessionKey, 1], 15000);
  if (!r.data || !r.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(r.error || r));
  return Number(r.data.player_id);
};
const close = async () => {
  if (conn) { try { conn.close(); } catch (e) { /* đã đóng */ } conn = null; }
  await sleep(1500);
};
const ok = (r) => !r.error && !r.timeout;
const err = (r) => String((r.error && (r.error.msg || r.error.message)) || (r.error && r.error.code) || "");
const heros = async () => ((await conn.ask("GetHeros", [], 8000)).data || {}).heros || {};
const secrets = async () => ((await conn.ask("GetSecrets", [], 8000)).data || {}).secrets || [];
// Lực chiến độc lập: ảnh chụp server trên bản ghi Hero client nhận + kho ngọc (tài khoản mới: duyên = 0).
const powerOf = async (heroId) => {
  const hs = await heros(), ss = await secrets();
  return Number((SNAP.snapshot(hs[String(heroId)], ss) || {}).fight_value) || 0;
};
const toolsOf = (h) => [1, 2, 3, 4, 5, 6].map((i) => Number(h["ninja_tool_" + i]) || 0);
const gemsOf = (ss, heroId) => ss.filter((s) => Number(s.hero_id) === heroId && Number(s.status) === 1
  && Number(s.pos) > 100).map((s) => ({ pos: Number(s.pos), id: Number(s.equip_id), lv: Number(s.lv) }))
  .sort((a, b) => a.pos - b.pos);
const heroPkg = (from, id) => conn.packets.slice(from).filter((p) => p.func_name === "Hero"
  && Number((p.data || {}).hero && p.data.hero.hero_id) === Number(id));
const sqlSetHero = (heroId, data) => pg("UPDATE character_heroes SET data = data || $2::jsonb WHERE character_id=$1 AND hero_id=$3",
  [cid, JSON.stringify(data), heroId]);

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    const r1 = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) })).json();
    if (!Array.isArray(r1) || !r1[0]) throw new Error("đăng ký thất bại: " + JSON.stringify(r1));
    acct = { accountId: Number(r1[0]), sessionKey: r1[1] };

    cid = await open();
    let ids = Object.keys(await heros()).map(Number).sort((a, b) => a - b);
    await close();
    if (ids.length < 2) {
      // Tài khoản mới chỉ có 1 ninja: thêm ninja thứ 2 đúng cột như admin/test/_util.js addHero.
      await pg("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, 10010, $2)", [cid, JSON.stringify({ lv: 3, quality: 2, exp: 0 })]);
      await open();
      ids = Object.keys(await heros()).map(Number).sort((a, b) => a - b);
      await close();
    }
    // Ninja C (10030) để test "đang bận" — thêm thẳng, không phụ thuộc bộ ninja khởi đầu.
    await pg("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, 10030, $2)", [cid, JSON.stringify({ lv: 3, quality: 2, exp: 0 })]);
    A = ids[0]; B = ids[1];
    if (!B) throw new Error("cần ≥2 ninja, chỉ có " + ids.join(","));

    // Dựng: A ô 1/3 có tool, B ô 2 có tool; ngọc A ô 1 (lv3), B ô 2 (lv7) — cấp phải giữ sau khi tráo.
    await sqlSetHero(A, { ninja_tool_1: TOOL[0], ninja_tool_2: 0, ninja_tool_3: TOOL[1], ninja_tool_4: 0, ninja_tool_5: 0, ninja_tool_6: 0 });
    await sqlSetHero(B, { ninja_tool_1: 0, ninja_tool_2: TOOL[2], ninja_tool_3: 0, ninja_tool_4: 0, ninja_tool_5: 0, ninja_tool_6: 0 });
    const seeds = [
      { id: 1, equip_id: GEM1, lv: 3, exp: 0, pos: 101, status: 1, hero_id: A },
      { id: 2, equip_id: GEM2, lv: 7, exp: 0, pos: 102, status: 1, hero_id: B },
    ];
    await pg("UPDATE characters SET data = jsonb_set(COALESCE(data,'{}'::jsonb), '{misc,secrets}', $2::jsonb) WHERE id=$1", [cid, JSON.stringify(seeds)]);
    await pg("UPDATE characters SET data = jsonb_set(COALESCE(data,'{}'::jsonb), '{misc,secretSeq}', $2::jsonb) WHERE id=$1", [cid, JSON.stringify({ next: 3 })]);
    await pg("UPDATE characters SET data = jsonb_set(COALESCE(data,'{}'::jsonb), '{tools}', $2::jsonb) WHERE id=$1", [cid, JSON.stringify({ [TOOL[0]]: 0, [TOOL[1]]: 0, [TOOL[2]]: 0 })]);
    // Ninja C (10030) đang TRẤN GIỮ cứ điểm ⇒ test (6): không được hoán đổi (hero_busy).
    await pg("UPDATE characters SET data = jsonb_set(COALESCE(data,'{}'::jsonb), '{misc,treasures}', $2::jsonb) WHERE id=$1",
      [cid, JSON.stringify([{ id: 700001, player_id: cid, player_name: "", player_lv: 1, player_icon: 10010, fight_value: 0,
        types: 1, status: 1, has_pick: 0, create_time: Math.floor(Date.now() / 1000),
        plunder_time: Math.floor(Date.now() / 1000) + 999999, hero_ids: "10030", heros: "[]" }])]);
    await open();

    const h0 = await heros();
    // (0) ĐỐI CHỨNG ÂM: 0 cờ / A=B / ninja lạ phải bị từ chối (trước khi sửa: lệnh chưa có ⇒ đỏ ở đây).
    let r = await conn.ask("SwapHeroGear", [A, B, 0, 0], 8000);
    check(!ok(r) && /chọn/i.test(err(r)), "(0) lệnh SwapHeroGear có thật (0 cờ ⇒ từ chối): " + err(r));
    r = await conn.ask("GetHeros", [], 8000);
    check(ok(r) && !!r.data.heros, "(0b) lệnh khác vẫn chạy bình thường (đối chứng âm)");

    // (1) Chỉ EQUIP: tráo nguyên 6 ô, lực chiến reply = snapshot sau đổi.
    let from = conn.packets.length;
    const pA0 = await powerOf(A), pB0 = await powerOf(B);
    r = await conn.ask("SwapHeroGear", [A, B, 0, 1], 8000);
    await sleep(400);
    let h1 = await heros();
    const seq = conn.packets.slice(from).map((p) => p.func_name);
    check(ok(r), "(1a) equip=1 chạy được: " + err(r));
    check(JSON.stringify(toolsOf(h1[String(A)])) === JSON.stringify([0, TOOL[2], 0, 0, 0, 0])
      && JSON.stringify(toolsOf(h1[String(B)])) === JSON.stringify([TOOL[0], 0, TOOL[1], 0, 0, 0]),
      "(1b) 6 ô nhẫn cụ tráo nguyên: A=" + toolsOf(h1[String(A)]) + " B=" + toolsOf(h1[String(B)]));
    check(heroPkg(from, A).length >= 1 && heroPkg(from, B).length >= 1, "(1c) đẩy Hero của CẢ 2 ninja");
    check(Number(r.data && r.data.power_a) === await powerOf(A) && Number(r.data && r.data.power_b) === await powerOf(B),
      "(1d) reply power khớp snapshot: " + JSON.stringify([r.data && r.data.power_a, r.data && r.data.power_b]));
    check(Number(r.data && r.data.power_a) !== pA0 || Number(r.data.power_b) !== pB0, "(1e) lực chiến ĐỔI sau khi tráo (" + pA0 + "→" + (r.data && r.data.power_a) + ")");


    // (2) Chỉ GEM: đổi chủ, giữ cấp + ô.
    const g0 = await secrets();
    r = await conn.ask("SwapHeroGear", [A, B, 1, 0], 8000);
    await sleep(400);
    const g1 = await secrets();
    check(ok(r), "(2a) gem=1 chạy được: " + err(r));
    check(JSON.stringify(gemsOf(g1, A)) === JSON.stringify([{ pos: 102, id: GEM2, lv: 7 }])
      && JSON.stringify(gemsOf(g1, B)) === JSON.stringify([{ pos: 101, id: GEM1, lv: 3 }]),
      "(2b) ngọc tráo chủ, giữ ô+cấp: A=" + JSON.stringify(gemsOf(g1, A)) + " B=" + JSON.stringify(gemsOf(g1, B)));
    check(Number(r.data && r.data.power_a) === await powerOf(A) && Number(r.data && r.data.power_b) === await powerOf(B),
      "(2c) reply power khớp snapshot gem: " + JSON.stringify([r.data && r.data.power_a, r.data && r.data.power_b]));
    check(g0.length === g1.length, "(2d) không mất/thêm bản ghi ngọc");

    // (3) CẢ HAI cờ cùng lúc: tráo lại đúng như cũ.
    r = await conn.ask("SwapHeroGear", [A, B, 1, 1], 8000);
    await sleep(400);
    const h2 = await heros(), g2 = await secrets();
    check(ok(r) && r.data && r.data.power_a != null && JSON.stringify(toolsOf(h2[String(A)])) === JSON.stringify(toolsOf(h0[String(A)]))
      && JSON.stringify(gemsOf(g2, A)) === JSON.stringify(gemsOf(g0, A)),
      "(3a) gem=1&equip=1 tráo cùng lúc, quay lại đúng cấu hình gốc");

    // (4) Ô ngọc 4-6 đang KHOÁ (đá mới chưa mở / cấp đội < 90) ⇒ lỗi rõ, KHÔNG đổi gì.
    await close();
    const lockSeed = seeds.concat([{ id: 9, equip_id: GEM_NEW4, lv: 2, exp: 0, pos: 104, status: 1, hero_id: A }]);
    await pg("UPDATE characters SET data = jsonb_set(data, '{misc,secrets}', $2::jsonb) WHERE id=$1", [cid, JSON.stringify(lockSeed)]);
    await open();
    const beforeLock = JSON.stringify([(await heros())[String(A)], (await heros())[String(B)]]);
    r = await conn.ask("SwapHeroGear", [A, B, 1, 1], 8000);
    await sleep(300);
    check(!ok(r) && /kho|mở|Đá mới|cấp đội/i.test(err(r)), "(4a) ô ngọc 4 khoá ⇒ lỗi rõ: " + err(r));
    check(beforeLock === JSON.stringify([(await heros())[String(A)], (await heros())[String(B)]]), "(4b) nguyên tử: lỗi không đổi gì");

    // (5) Ninja không có ⇒ lỗi, KHÔNG đổi gì (đang có đá khoá ⇒ xoá để kiểm riêng nguyên tử).
    await close();
    await pg("UPDATE characters SET data = jsonb_set(data, '{misc,secrets}', $2::jsonb) WHERE id=$1", [cid, JSON.stringify(seeds)]);
    await open();
    const before5 = JSON.stringify([(await heros())[String(A)], (await heros())[String(B)]]);
    r = await conn.ask("SwapHeroGear", [A, 99999999, 1, 1], 8000);
    check(!ok(r), "(5a) ninja B không có ⇒ lỗi: " + err(r));
    r = await conn.ask("SwapHeroGear", [A, A, 1, 1], 8000);
    check(!ok(r), "(5b) A = B ⇒ lỗi: " + err(r));
    r = await conn.ask("SwapHeroGear", [A, B, 0, 0], 8000);
    check(!ok(r), "(5c) 0 cờ ⇒ lỗi: " + err(r));
    check(before5 === JSON.stringify([(await heros())[String(A)], (await heros())[String(B)]]), "(5d) nguyên tử sau các lỗi");

    // (6) J362: Ninja đang BẬN (Ninja C trấn giữ cứ điểm) VẪN đổi được (người dùng 21/11 bỏ kiểm bận);
    // đổi xong đổi ngược lại để các mục sau giữ nguyên dữ liệu.
    const C = 10030;
    const hb = (await heros())[String(C)] || {};
    r = await conn.ask("SwapHeroGear", [A, C, 1, 1], 8000);
    check(ok(r), "(6a) ninja bận vẫn hoán đổi được: " + err(r) + " | status C=" + hb.status);
    r = await conn.ask("SwapHeroGear", [A, C, 1, 1], 8000);
    check(ok(r), "(6b) đổi ngược lại ninja bận: " + err(r));

    // (7) BẢN GHI CŨ: ninja chưa từng có trường ninja_tool_* ⇒ tráo được, không ném lỗi.
    await close();
    await pg("UPDATE character_heroes SET data = data - 'ninja_tool_1' - 'ninja_tool_2' - 'ninja_tool_3' - 'ninja_tool_4' - 'ninja_tool_5' - 'ninja_tool_6' WHERE character_id=$1 AND hero_id=$2", [cid, B]);
    await open();
    r = await conn.ask("SwapHeroGear", [A, B, 0, 1], 8000);
    const h7 = await heros();
    check(ok(r) && JSON.stringify(toolsOf(h7[String(B)])) === JSON.stringify([TOOL[0], 0, TOOL[1], 0, 0, 0]),
      "(7) bản ghi cũ thiếu ninja_tool_* vẫn tráo đúng: " + err(r) + " B=" + toolsOf(h7[String(B)]));

    // (8) Hoán đổi KHÔNG đụng TÚI nhẫn cụ: đọc thẳng DB sau khi chốt phiên (món đang mặc không ở túi).
    await close();
    const bagRow = (await pg("SELECT data->'tools' AS tools FROM characters WHERE id=$1", [cid]))[0] || {};
    const bag = bagRow.tools || {};
    check(Number(bag[TOOL[0]] || 0) === 0 && Number(bag[TOOL[1]] || 0) === 0 && Number(bag[TOOL[2]] || 0) === 0,
      "(8) túi nhẫn cụ KHÔNG đổi sau các lần tráo: " + JSON.stringify(bag));
    await open();
  } catch (e) {
    console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
    fails += 1;
    if (H.mockSvc && H.mockSvc.logs) console.log("--- mock log ---\n" + H.mockSvc.logs.join("").slice(-1800));
  } finally {
    try {
      if (conn) { try { conn.close(); } catch (e) { /* đã đóng */ } }
      await H.stopMock();
      await H.stopAdmin();
      await sql("DROP SCHEMA IF EXISTS " + H.schema + " CASCADE");
    } catch (e) { console.log("dọn dẹp lỗi: " + e.message); }
  }
  console.log((fails ? "FAIL" : "OK") + " t277_gear_swap: " + fails + " phép kiểm đỏ");
  process.exit(fails ? 1 : 0);
})();
