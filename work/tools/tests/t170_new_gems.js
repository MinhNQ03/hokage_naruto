// J170 — 3 loại đá mới ô 4/5/6: Hổ Phách 40401-40410, Nguyệt Thạch 40501-40510, Tử Tinh 40601-40610.
// Tunable `gems.new_enabled` (mặc định 0), `gems.slot456_open_lv` = 90. Dữ liệu qua rows_add trong balance_patch.json.
// Chạy: MOCK_PORT=60100 PGDATABASE=ninja_test node work/tools/tests/t170_new_gems.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const SCHEMA = PORTS.schema("t170");
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const ROOT = path.join(__dirname, "../..");
const SERVER = path.join(ROOT, "server");
const REPO = path.join(ROOT, "..");
const TUNE = require(path.join(SERVER, "tunables"));
const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(170, "T170_MOCK_PORT"),
  adminPort: PORTS.adminPort(170, "T170_ADMIN_PORT"),
});
const MOCK = H.mock;
const check = (cond, name, detail) => H.check(name, cond, detail);
const D = (p) => (p && p.data) || {};
const ERR = (p) => (p && p.error) || null;
const errText = (p) => (p && p.error ? "lỗi " + p.error.code + ": " + p.error.msg : "ok");
const HERO = 10070;
const OLD = 40101, HP = 40401, MOON = 40501, PURPLE = 40601;
const isNew = (id) => Number(id) >= 40401 && Number(id) <= 40610;

async function auth(api, args) {
  const r = await fetch(MOCK + "/auth?api=" + api, { method: "POST", body: JSON.stringify(args) });
  try { return await r.json(); } catch (e) { return null; }
}
async function login(user, pass) {
  const re = await auth("signin", [user, pass]);
  if (!Array.isArray(re)) throw new Error("signin lỗi: " + JSON.stringify(re));
  const ws = await H.connect();
  const r = await H.rpc("Login", [Number(re[0]), re[1], 1], ws);
  if (ERR(r) || !D(r).player_id) throw new Error("Login: " + JSON.stringify(r.error || r));
  await H.rpc("PlayerInfo", [], ws);
  return { user, pass, ws, charId: Number(D(r).player_id) };
}
async function account(tag) {
  const user = "t170_" + tag + "_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const pass = "pw_t170_1234";
  const reg = await auth("signup", [user, pass]);
  if (!Array.isArray(reg)) throw new Error("signup lỗi: " + JSON.stringify(reg));
  return login(user, pass);
}
// Fixture: cấp đội `level`, vàng `gold`, túi đá `gemList` = [[equip_id, số lượng], ...], vật phẩm `items`.
async function fixture(acc, level, gold, gemList, items) {
  acc.ws.close();
  await H.sleep(800);
  await sql("UPDATE characters SET level = $2, gold = $3, stone = $4 WHERE id = $1", [acc.charId, level, gold, 5000], H.schema);
  const row = (await sql("SELECT data FROM characters WHERE id = $1", [acc.charId], H.schema))[0] || {};
  const data = Object.assign({}, row.data || {});
  let nid = 1;
  const recs = [];
  for (const [eq, n] of gemList) for (let i = 0; i < n; i += 1) recs.push({ id: nid++, equip_id: eq, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 });
  data.misc = Object.assign({}, data.misc || {}, { secrets: recs, secretSeq: { next: nid } });
  for (const [iid, n] of Object.entries(items || {})) {
    await sql("INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, $3) ON CONFLICT (character_id, item_id) DO UPDATE SET amount = $3", [acc.charId, Number(iid), n], H.schema);
  }
  data.guide = 999;
  await sql("UPDATE characters SET data = $2 WHERE id = $1", [acc.charId, JSON.stringify(data)], H.schema);
  const hero = { hero_id: HERO, lv: 80, exp: 0, quality: 1, skill_1_lv: 5 };
  const ex = await sql("SELECT 1 FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [acc.charId, HERO], H.schema);
  if (ex.length) await sql("UPDATE character_heroes SET data = $3 WHERE character_id = $1 AND hero_id = $2", [acc.charId, HERO, JSON.stringify(hero)], H.schema);
  else await sql("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3)", [acc.charId, HERO, JSON.stringify(hero)], H.schema);
  return login(acc.user, acc.pass);
}
const asks = (acc, fn, params) => H.rpc(fn, params || [], acc.ws);
const secrets = async (acc) => (D(await asks(acc, "GetSecrets", [])).secrets || []);
const gold = async (acc) => Number((D(await asks(acc, "PlayerInfo", [])).player_attr || {}).gold);
const count = (list, eq) => list.filter((r) => Number(r.equip_id) === eq && !Number(r.hero_id)).length;
const firstOf = (list, eq) => list.find((r) => Number(r.equip_id) === eq);
async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key, value, reason: "T170 " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await H.sleep(700);
}
async function itemCount(acc, id) {
  for (const it of Object.values(D(await asks(acc, "BagInfo", [])).items || {})) if (Number(it.item_id) === id) return Number(it.amount);
  return 0;
}

function oldModule(rel, name) {
  const Module = require("module");
  const src = execFileSync("git", ["show", "HEAD:work/server/" + rel], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  const file = path.join(SERVER, name);
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(SERVER);
  m._compile(src, file);
  return m.exports;
}
const setTuneLocal = async (enabled) => TUNE.reload({ query: async () => ({ rows: [{ key: "gems.new_enabled", value: String(enabled) }] }) });

// ============================================================ a..d, g — qua WebSocket
async function sectionWS() {
  // Mỗi tài khoản một việc, tạo trước khi đổi tunable.
  const A = await fixture(await account("a"), 85, 2000000, [[HP, 1], [OLD, 1]]);
  const C = await fixture(await account("c"), 95, 2000000, [[HP, 2], [MOON, 1], [PURPLE, 1], [OLD, 3]]);
  const U = await fixture(await account("u"), 95, 2000000, [[HP, 4]]);
  const P = await fixture(await account("p"), 95, 5000, [[HP, 4]]);
  const M = await fixture(await account("m"), 95, 2000000, [[40408, 4], [40409, 4]], { 10040: 29, 10430: 99 });

  // ---- a) new_enabled = 0 (mặc định)
  const sa = await secrets(A);
  check(!sa.some((r) => isNew(r.equip_id)), "a1 tắt: GetSecrets không có 404xx-406xx dù DB có bản ghi (" + sa.map((r) => r.equip_id) + ")");
  const hidden = await asks(A, "WearSecret", [HERO, 104, 1]);
  check(ERR(hidden) && /Đá mới chưa mở/.test(hidden.error.msg), "a2 tắt: WearSecret 40401 ô 104 ⇒ " + errText(hidden));
  const upOff = await asks(A, "UpgradeGem", [HP, 0]);
  check(ERR(upOff) && /Đá mới chưa mở/.test(upOff.error.msg), "a3 tắt: UpgradeGem 40401 bị từ chối: " + errText(upOff));

  await setTune("gems.new_enabled", 1);

  // ---- b) bật, cấp đội 85 < 90
  const sb = await secrets(A);
  const gemA = firstOf(sb, HP);
  check(!!gemA, "b0 bật: kho thấy 40401");
  const low = await asks(A, "WearSecret", [HERO, 104, gemA.id]);
  check(ERR(low) && /Đạt cấp đội 90/.test(low.error.msg), "b1 lv85: WearSecret ô 104 ⇒ " + errText(low));
  check(count(await secrets(A), HP) === 1, "b2 đá còn trong kho sau khi bị từ chối");

  // ---- c) bật, lv95
  const sc = await secrets(C);
  const hp1 = sc.filter((r) => Number(r.equip_id) === HP)[0];
  const moon = firstOf(sc, MOON), purple = firstOf(sc, PURPLE), old1 = firstOf(sc, OLD);
  const wrong = await asks(C, "WearSecret", [HERO, 105, hp1.id]);
  check(ERR(wrong), "c1 40401→ô 105 (sai ô) lỗi: " + errText(wrong));
  check(count(await secrets(C), HP) === 2, "c2 sai ô không mất đá");
  const oldBad = await asks(C, "WearSecret", [HERO, 104, old1.id]);
  check(ERR(oldBad), "c3 ngọc cũ 40101→ô 104 lỗi: " + errText(oldBad));
  const r4 = await asks(C, "WearSecret", [HERO, 104, hp1.id]);
  const r5 = await asks(C, "WearSecret", [HERO, 105, moon.id]);
  const r6 = await asks(C, "WearSecret", [HERO, 106, purple.id]);
  check(!ERR(r4) && !ERR(r5) && !ERR(r6), "c4 40401→104, 40501→105, 40601→106 OK: " + [r4, r5, r6].map(errText));
  const wornC = (await secrets(C)).filter((r) => Number(r.hero_id) === HERO).map((r) => Number(r.pos) + ":" + r.equip_id).sort();
  check(wornC.join() === "104:40401,105:40501,106:40601", "c5 đúng đá ở đúng ô: " + wornC);

  // ---- d) UpgradeGem
  const g0 = await gold(U);
  const up = await asks(U, "UpgradeGem", [HP, 0]);
  const su = await secrets(U);
  const g1 = await gold(U);
  check(!ERR(up) && count(su, HP) === 0 && count(su, 40402) === 1 && g0 - g1 === 10000,
    "d1 4×40401 ⇒ 1×40402, trừ 4 viên + 10000 vàng (còn 40401=" + count(su, HP) + ", 40402=" + count(su, 40402) + ", vàng -" + (g0 - g1) + ") " + errText(up));
  const pg0 = await gold(P);
  const upP = await asks(P, "UpgradeGem", [HP, 0]);
  check(ERR(upP) && count(await secrets(P), HP) === 4 && (await gold(P)) === pg0, "d2 thiếu vàng: lỗi, không trừ gì: " + errText(upP));
  const m0 = await gold(M);
  const up8 = await asks(M, "UpgradeGem", [40408, 0]);
  const sm = await secrets(M);
  check(ERR(up8) && count(sm, 40408) === 4 && (await itemCount(M, 10040)) === 29 && (await gold(M)) === m0,
    "d3 40408→40409 thiếu (29/30)×10040: lỗi, không trừ gì: " + errText(up8));
  const up9 = await asks(M, "UpgradeGem", [40409, 0]);
  check(ERR(up9) && count(await secrets(M), 40409) === 4 && (await itemCount(M, 10430)) === 99,
    "d4 40409→40410 thiếu (99/100)×10430: lỗi, không trừ gì: " + errText(up9));
  // Đủ liệu: bù vật phẩm rồi ghép thật (số trừ đúng 30×10040 / 100×10430).
  M.ws.close(); await H.sleep(800);
  for (const [iid, n] of [[10040, 30], [10430, 100]]) await sql("UPDATE character_items SET amount = $3 WHERE character_id = $1 AND item_id = $2", [M.charId, iid, n], H.schema);
  const M2 = await login(M.user, M.pass);
  const ok8 = await asks(M2, "UpgradeGem", [40408, 0]);
  const ok9 = await asks(M2, "UpgradeGem", [40409, 0]);
  const s2 = await secrets(M2);
  check(!ERR(ok8) && !ERR(ok9) && count(s2, 40410) === 1 && (await itemCount(M2, 10040)) === 0 && (await itemCount(M2, 10430)) === 0,
    "d5 đủ liệu: 40408→40409 trừ 30×10040, 40409→40410 trừ 100×10430 ⇒ " + errText(ok8) + " | " + errText(ok9));

  // ---- g) đối chứng âm: ngọc cũ như cũ
  const G = await fixture(await account("g"), 95, 2000000, [[OLD, 5]]);
  const sg = await secrets(G);
  const w = await asks(G, "WearSecret", [HERO, 101, sg[0].id]);
  const gg0 = await gold(G);
  const m = await asks(G, "UpgradeGem", [OLD, 0]);
  const sg2 = await secrets(G);
  check(!ERR(w) && !ERR(m) && count(sg2, 40102) === 1 && count(sg2, OLD) === 0,
    "g1 ngọc cũ 40101 khảm ô 101 + ghép 40101→40102 như cũ: " + errText(w) + " | " + errText(m) + " | 40102=" + count(sg2, 40102) + " vàng -" + (gg0 - await gold(G)));
  for (const a of [A, C, U, P, M2, G]) { try { a.ws.close(); } catch (e) { /* đã đóng */ } }
  await setTune("gems.new_enabled", 0);
}

// ============================================================ a (trao), e, f — trong tiến trình
async function sectionLocal() {
  const S = require(path.join(SERVER, "state"));
  const SNAP = require(path.join(SERVER, "hero_snapshot"));
  S.makeState();
  await setTuneLocal(0);
  S.addSecret(HP, 1);
  check(!(S.secretsList ? S.secretsList() : S.getState().misc.secrets || []).some((r) => Number(r.equip_id) === HP), "a4 tắt: trao đá 40401 (addSecret) ⇒ không vào kho");
  await setTuneLocal(1);
  const got = S.addSecret(HP, 1);
  check(got.length === 1, "a5 bật: trao đá 40401 ⇒ vào kho");

  // e) lực chiến
  const rec = { hero_id: HERO, lv: 80, quality: 1, hp: 1000, atk: 900, def: 400, mp: 500, mp_def: 200, cri: 1, mp_cri: 1 };
  const worn = (pairs) => pairs.map(([pos, eq], i) => ({ id: 100 + i, equip_id: eq, lv: 1, exp: 0, pos, status: 1, hero_id: HERO }));
  const none = SNAP.snapshot(rec, []).fight_value;
  const withNew = SNAP.snapshot(rec, worn([[104, HP], [105, MOON], [106, 40610]]));
  check(withNew.fight_value > none && Number(withNew.gem_4_id) === HP && Number(withNew.gem_6_id) === 40610,
    "e1 power với đá mới " + withNew.fight_value + " > không đá " + none);
  const oldSecs = worn([[101, OLD], [102, 40201], [103, 40301]]);
  const snapOld = SNAP.snapshot(rec, oldSecs);
  const stripped = Object.assign({}, snapOld);
  for (let i = 4; i <= 6; i += 1) { delete stripped["gem_" + i + "_id"]; delete stripped["gem_" + i + "_lv"]; }
  const OLD_SNAP = oldModule("hero_snapshot.js", ".t170old_hero_snapshot.js");
  let oldPower;
  try { oldPower = OLD_SNAP.snapshot(rec, oldSecs).fight_value; } finally { try { fs.unlinkSync(path.join(SERVER, ".t170old_hero_snapshot.js")); } catch (e) { /* đã xoá */ } }
  check(SNAP.power(stripped) === snapOld.fight_value && snapOld.fight_value === oldPower,
    "e2 bản ghi không có đá mới: power " + snapOld.fight_value + " = bỏ gem_4..6 " + SNAP.power(stripped) + " = code cũ " + oldPower);
  await setTuneLocal(0);
  const hiddenSnap = SNAP.snapshot(rec, worn([[104, HP]]));
  check(hiddenSnap.gem_4_id === undefined && hiddenSnap.fight_value === none, "e3 tắt: gem_4..6 không vào snapshot, power như không đá");
  await setTuneLocal(1);

  // f) engine
  const engine = require(path.join(SERVER, "battle/engine_node.js"));
  const mk = (id, off, pairs) => {
    const h = S.newHero(id, 50, 3);
    S.refreshStats(h);
    return SNAP.snapshot(h, worn(pairs).map((r) => Object.assign(r, { hero_id: id })));
  };
  const ids = [10010, 10020, 10030];
  const gearA = [[104, HP], [105, MOON], [106, 40610]];
  const team = (pairs) => ids.map((id) => mk(id, 0, pairs));
  const foe = () => [10040, 10100, 10120].map((id) => mk(id, 0, []));
  const r1 = engine.simulate({ atk: team(gearA), def: foe(), seed: 777 });
  const r2 = engine.simulate({ atk: team(gearA), def: foe(), seed: 777 });
  check(r1.replayJson === r2.replayJson && r1.result === r2.result, "f1 cùng seed 2 lần với gem_4..6 ⇒ biên bản giống nhau (" + r1.replayJson.length + " byte, result " + r1.result + ")");
  const rv = engine.simulate({ atk: team([[106, 40610]]), def: foe(), seed: 777 });
  const rn = engine.simulate({ atk: team([]), def: foe(), seed: 777 });
  check(rv.replayJson !== rn.replayJson, "f2 đội có Tử Tinh lv10 khác đội không có (hiệu ứng có tác dụng)");
  let sync = "";
  try { execFileSync(process.execPath, [path.join(__dirname, "t45v_vendor_sync.js")], { encoding: "utf8", stdio: "pipe" }); sync = "PASS"; } catch (e) { sync = "FAIL " + String(e.stdout || "").split("\n").filter((l) => /FAIL/.test(l)).join("; "); }
  check(sync === "PASS", "f3 client==server: vendor engine trùng md5 với client (t45v_vendor_sync) " + sync);
  await setTuneLocal(0);
}

(async () => {
  await H.prepare();
  await H.startAdmin();
  await H.startMock();
  await H.loginAdmin();
  await sectionWS();
  await sectionLocal();
  TUNE.resetCache();
  await H.finish();
})().catch(async (e) => {
  console.error("LỖI test: " + (e && e.stack || e));
  try { await H.finish(); } catch (e2) { process.exit(1); }
  process.exit(1);
});
