// T24 — J84: hai việc chủ game yêu cầu gấp (bug #158, #159, bugs.md do Claude cập nhật).
//
// #158 (Bí Kíp): "Ghép Bí Kíp không nâng exp được" khi lô liệu có "Bí Kíp Ninja" 30105 — server (J61)
//   đọc SAI `CompoundView.js:652`: dòng `if(tactics[i].equipId == 30105) continue;` nằm trong
//   `refreshInventoryMaterials` và chỉ loại 30105 khỏi danh sách bí kíp ĐÍCH; `getAssistTactic` (danh
//   sách LIỆU) không loại nó, config 30105 có `forge_coin 1000` ⇒ 30105 làm liệu được, exp =
//   forge_coin như các cuộn khác. Nay `UpgradeSecret` nhận 30105 làm liệu; 30105 làm ĐÍCH bị từ chối
//   bằng câu tiếng Việt đúng lý do (client cũng loại nó khỏi danh sách đích — CompoundView.js:61,197,389).
//
// #159 (talent): kỹ năng thiên phú của ninja (ô 11/12, `hero.skill_id_11/12` khác 0) MẶC ĐỊNH Lv 1,
//   tối đa Lv 6 (5 bậc `TF_SKILL_UPGRADE_*`). Ninja mới: `state.newHero` đặt Lv 1. Bản ghi cũ đang Lv 0
//   được nâng Lv 1 ngay khi đăng nhập, ở MỘT chỗ (`db/characters.js` `normalizeTfSkill` trong
//   `applyData`) và ghi lại bền ở `getOrCreate`; ô đã > 0 giữ nguyên, ninja không có thiên phú giữ 0.
//   Luật ghi ở docs/game_spec/hero_growth.md, nguồn "chủ game 2/11".
//
// Đối chứng âm: nạp NGUYÊN VĂN file của commit trước khi sửa (`git show <BASE>:…`) — newHero cũ cho
// talent Lv 0, applyData cũ để nguyên Lv 0, UpgradeSecret cũ từ chối 30105 làm liệu.
//
// Chạy: MOCK_PORT=49000 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j103,public" \
//       node work/tools/tests/t24_talent_scroll.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const SERVER = path.join(__dirname, "../../server");
const REPO = path.join(__dirname, "../../..");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const S = require(path.join(SERVER, "state"));

if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
const SCHEMA = (String(process.env.PGOPTIONS || "").match(/search_path=([^,\s]+)/) || [])[1]
  || process.env.T24_SCHEMA || PORTS.schema("t24");
const MOCK_PORT = Number(process.env.T24_MOCK_PORT || PORTS.mockPort(84));
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const BASE_COMMIT = process.env.T24_BASE_COMMIT || "89cbe660"; // nhánh task/T24 trước khi sửa
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(cond, name, detail) {
  console.log((cond ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (cond) pass += 1; else fail += 1;
  return !!cond;
}

function pg() {
  return new PgClient({
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD, options: PGOPTIONS,
  });
}
async function sql(text, params) {
  const c = pg();
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }, extra);

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 200; i += 1) {
    await sleep(100);
    try { if ((await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" })).ok) return { child, logs }; }
    catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + logs.join("").slice(-800));
}
async function stopMock(mock) {
  if (!mock) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 5000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

// Kỳ vọng tính ĐỘC LẬP từ config (công thức client CompoundView.js:154-159 + equip_level).
const equipCfg = {};
for (const r of CONF.equip) equipCfg[r.id] = r;
function materialExp(rec) {
  const cfg = equipCfg[rec.equip_id] || {};
  let sum = 0;
  for (let i = 1; i < (Number(rec.lv) || 1); i += 1) {
    const row = CONF.equip_level.find((r) => Number(r.lv) === i && Number(r.quality) === Number(cfg.quality));
    sum += Number((row || {}).exp) || 0;
  }
  return (Number(cfg.forge_coin) || 0) + (Number(rec.exp) || 0) + sum;
}
function addExp(rec, gain) {
  const cfg = equipCfg[rec.equip_id] || {};
  const quality = Number(cfg.quality) || 1;
  const top = quality === 6 ? 20 : 15;
  let lv = Math.min(Number(rec.lv) || 1, top);
  let exp = (Number(rec.exp) || 0) + (Number(gain) || 0);
  while (lv < top) {
    const row = CONF.equip_level.find((r) => Number(r.lv) === lv && Number(r.quality) === quality);
    const need = Number((row || {}).exp) || 0;
    if (!need || exp < need) break;
    exp -= need; lv += 1;
  }
  return { lv, exp };
}

// Nạp NGUYÊN VĂN một file của commit cũ (đối chứng âm), tuỳ chọn thay module phụ thuộc.
function loadFromCommit(rel, shim) {
  const src = execFileSync("git", ["show", BASE_COMMIT + ":" + rel], { cwd: REPO, encoding: "utf8" });
  const dir = path.join(REPO, rel, "..");
  const mod = { exports: {} };
  const req = (p) => (shim && shim[p]) || (/^\./.test(p) ? require(path.resolve(dir, p)) : require(p));
  new Function("require", "module", "exports", "__dirname", "__filename", src)(req, mod, mod.exports, dir, path.join(REPO, rel));
  return mod.exports;
}

const secretRec = (id, equipId, lv, exp) => ({ id, equip_id: equipId, lv: lv || 1, exp: exp || 0, pos: 0, status: 0, hero_id: 0 });

(async () => {
  console.log("== t24_talent_scroll: mock=" + MOCK_PORT + " schema=" + SCHEMA + " base=" + BASE_COMMIT + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE").catch(() => {});
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });

  const mock = await startMock();
  let c = null;
  try {
    const u = "t24_" + Date.now().toString(36);
    const pw = "pw_t24_1234";
    await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, pw]) });
    const sign = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([u, pw]) })).json();
    const login = async () => {
      const sock = await WSC.connect(MOCK_PORT);
      const r = await sock.ask("Login", [Number(sign[0]), sign[1], 1]);
      await sock.ask("PlayerInfo", []);
      return { sock, id: Number((r.data || {}).player_id) || 0 };
    };
    const first = await login();
    c = first.sock;
    const me = first.id;
    check(me > 0, "tài khoản mới vào game (character id " + me + ")");

    const offline = async () => {
      c.close();
      for (let i = 0; i < 60; i += 1) {
        const r = await sql("SELECT online_at FROM characters WHERE id = $1", [me]);
        if (r[0] && !r[0].online_at) return;
        await sleep(100);
      }
    };
    const relogin = async () => { const l = await login(); c = l.sock; return l; };
    const hero = async (id) => (((await c.ask("GetHeros", [])).data || {}).heros || {})[id] || {};
    const secrets = async () => (((await c.ask("GetSecrets", [])).data || {}).secrets || []);
    const dbHero = async (id) => {
      const r = await sql("SELECT data FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [me, id]);
      return (r[0] || {}).data || {};
    };

    // ---------------- #159 (a): ninja KHÔNG có thiên phú giữ Lv 0 ----------------
    const rockLee = 10070; // ninja khởi đầu (data/starter.json); config skill_id_11/12 = 0
    let h = await hero(rockLee);
    check(Number(h.skill_11_lv) === 0 && Number(h.skill_12_lv) === 0,
      "[#159] ninja không có thiên phú vẫn Lv 0 (Rock Lee 10070: " + h.skill_11_lv + "/" + h.skill_12_lv + ")");
    const noSlot = await c.ask("UpgradeTfSkill", [rockLee, 0]);
    check(!!noSlot.error && Number(noSlot.error.code) === 13006,
      "[#159] ninja không có ô thiên phú: 'chưa mở' 13006 (đúng lý do)", JSON.stringify(noSlot.error || {}));

    // ---------------- #159 (b): ninja MỚI có talent ⇒ Lv 1 ----------------
    const SASUKE = 10030; // skill_id_11 40031, skill_id_12 40032 (config)
    const soulSasuke = SASUKE + 10000;
    await offline();
    await sql("UPDATE characters SET gold = 2000000000 WHERE id = $1", [me]);
    await sql(`INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, 2000)
      ON CONFLICT (character_id, item_id) DO UPDATE SET amount = 2000`, [me, soulSasuke]);
    await relogin();
    const summon = await c.ask("UseItem", [soulSasuke]);
    check(!summon.error, "[#159] dùng hồn triệu hồi ninja mới " + SASUKE, JSON.stringify(summon.error || {}));
    h = await hero(SASUKE);
    check(Number(h.skill_11_lv) === 1 && Number(h.skill_12_lv) === 1,
      "[#159] ninja MỚI có thiên phú mặc định Lv 1 (skill_11_lv=" + h.skill_11_lv + ", skill_12_lv=" + h.skill_12_lv + ")");
    let saved = {};
    for (let i = 0; i < 60; i += 1) {
      saved = await dbHero(SASUKE);
      if (Number(saved.skill_11_lv) === 1) break;
      await sleep(100);
    }
    check(Number(saved.skill_11_lv) === 1 && Number(saved.skill_12_lv) === 1,
      "[#159] Lv 1 của ninja mới đã ghi bền xuống DB", JSON.stringify({ s11: saved.skill_11_lv, s12: saved.skill_12_lv }));

    // ---------------- #159 (c): bản ghi CŨ Lv 0 ⇒ Lv 1 ngay khi đăng nhập, nâng tới 6 rồi chặn ------
    await offline();
    await sql(`UPDATE character_heroes SET data = data || '{"skill_11_lv":0,"skill_12_lv":0,"lv":70}'::jsonb
      WHERE character_id = $1 AND hero_id = $2`, [me, SASUKE]);
    const dbBefore = await dbHero(SASUKE);
    check(Number(dbBefore.skill_11_lv) === 0 && Number(dbBefore.skill_12_lv) === 0,
      "[#159] fixture: DB đang Lv 0 (dữ liệu cũ) trước khi Login lại");
    await relogin();
    h = await hero(SASUKE);
    check(Number(h.skill_11_lv) === 1 && Number(h.skill_12_lv) === 1,
      "[#159] bản ghi cũ Lv 0 thành Lv 1 NGAY khi đăng nhập (không cần migration)");
    saved = await dbHero(SASUKE);
    check(Number(saved.skill_11_lv) === 1 && Number(saved.skill_12_lv) === 1,
      "[#159] chuẩn hoá lúc nạp nhân vật được GHI LẠI BỀN (character_heroes.data)");
    const sel = await c.ask("SelectTfSkill", [SASUKE, 40031]);
    check(!sel.error && Number((sel.data || {}).selTfSkill) === 40031,
      "[#159] SelectTfSkill không gãy vì Lv 0 cũ", JSON.stringify(sel.error || sel.data));
    let lastLv = 0, upErr = null;
    for (let i = 0; i < 5; i += 1) {
      const up = await c.ask("UpgradeTfSkill", [SASUKE, 40031]);
      if (up.error) { upErr = up.error; break; }
      lastLv = Number((up.data || {}).skillLv);
    }
    check(!upErr && lastLv === 6, "[#159] nâng được từ Lv 1 tới trần Lv 6 (5 bậc TF_SKILL_UPGRADE_*)", JSON.stringify(upErr || { skillLv: lastLv }));
    const beyond = await c.ask("UpgradeTfSkill", [SASUKE, 40031]);
    check(!!beyond.error && Number(beyond.error.code) === 13004,
      "[#159] Lv 6 là TRẦN: lần thứ 6 bị chặn (mã 13004)", JSON.stringify(beyond.error || {}));
    h = await hero(SASUKE);
    check(Number(h.skill_11_lv) === 6, "[#159] mức kỹ năng vẫn 6 sau khi bị chặn (" + h.skill_11_lv + ")");

    // ---------------- #158 (a): 30105 LÀM LIỆU được, exp = forge_coin ----------------
    const TARGET = secretRec(101, 30101);       // Nhẫn thuật cơ bản q2: lv1 120, lv2 240, lv3 480
    const M30105 = secretRec(102, 30105);       // Bí Kíp Ninja — forge_coin 1000
    const M30106 = secretRec(103, 30106);       // Viễn cổ bí tịch — forge_coin 5000
    await offline();
    await sql(`UPDATE characters SET data = jsonb_set(jsonb_set(coalesce(data,'{}'::jsonb), '{misc}',
      coalesce(data->'misc','{}'::jsonb) || jsonb_build_object('secrets', $2::jsonb, 'secretSeq', '{"next":104}'::jsonb)), '{misc,secrets}', $2::jsonb)
      WHERE id = $1`, [me, JSON.stringify([TARGET, M30105, M30106])]);
    await relogin();
    check((await secrets()).length === 3, "[#158] GetSecrets thấy 3 bản ghi dựng sẵn");
    check(materialExp(M30105) === 1000 && materialExp(M30105) === Number(equipCfg[30105].forge_coin),
      "[#158] EXP liệu 30105 = forge_coin 1000 (không có luật riêng chặn)");
    const fromUp = c.packets.length;
    const expect = addExp(TARGET, materialExp(M30105) + materialExp(M30106));
    const up = await c.ask("UpgradeSecret", [101, "102,103"]);
    check(!up.error, "[#158] UpgradeSecret nhận 30105 làm LIỆU (hết lỗi 'Bí Kíp Ninja không thể làm vật liệu')", JSON.stringify(up.error || {}));
    const list = await secrets();
    const tgt = list.find((r) => Number(r.id) === 101) || {};
    check(Number(tgt.lv) === expect.lv && Number(tgt.exp) === expect.exp,
      "[#158] đích lên cấp/exp đúng (lv " + expect.lv + " exp " + expect.exp + ")", JSON.stringify(tgt));
    check(!list.some((r) => Number(r.id) === 102 || Number(r.id) === 103),
      "[#158] 30105 và 30106 bị TIÊU khỏi kho (còn " + list.length + " bản ghi)");
    const pushes = c.packets.slice(fromUp);
    check([102, 103].every((id) => pushes.some((p) => p.func_name === "DeleteSecret" && Number((p.data || {}).secret) === id)),
      "[#158] push DeleteSecret cho từng liệu bị ăn (client bỏ khỏi Tactic.getAllTactics)");

    // ---------------- #158 (b): 30105 KHÔNG làm ĐÍCH (client loại khỏi danh sách đích) ----------------
    const L30105 = secretRec(201, 30105);
    const L30101 = secretRec(202, 30101);
    await offline();
    await sql(`UPDATE characters SET data = jsonb_set(data, '{misc,secrets}', $2::jsonb) WHERE id = $1`,
      [me, JSON.stringify([L30105, L30101])]);
    await relogin();
    const badTarget = await c.ask("UpgradeSecret", [201, "202"]);
    check(!!badTarget.error && /Bí Kíp Ninja/.test(String(badTarget.error.msg || badTarget.error.message || "")),
      "[#158] 30105 làm bí kíp ĐÍCH bị từ chối bằng câu tiếng Việt đúng lý do", JSON.stringify(badTarget.error || {}));
    const after = await secrets();
    check(after.length === 2 && after.some((r) => Number(r.id) === 202),
      "[#158] lệnh bị từ chối KHÔNG tiêu liệu nào (còn " + after.length + " bản ghi)");

    // ---------------- Đối chứng âm: code cũ của commit trước khi sửa ----------------
    {
      const oldState = loadFromCommit("work/server/state.js");
      const oldHero = oldState.newHero(SASUKE, 70, 1);
      check(Number(oldHero.skill_11_lv) === 0 && Number(oldHero.skill_12_lv) === 0,
        "[#159] đối chứng âm: newHero cũ cho talent Lv 0", JSON.stringify({ s11: oldHero.skill_11_lv, s12: oldHero.skill_12_lv }));
      const oldChars = loadFromCommit("work/server/db/characters.js");
      const st = S.makeState();
      oldChars.applyData(st, { id: 9, name: "x", level: 70, vip_lv: 0, gold: 0, stone: 0, sp: 0, data: {}, created_at: new Date(), last_seen_at: new Date() },
        [{ hero_id: SASUKE, data: { lv: 70, quality: 1, skill_11_lv: 0, skill_12_lv: 0 } }], [], []);
      check(Number(st.heroes[SASUKE].skill_11_lv) === 0,
        "[#159] đối chứng âm: applyData cũ để nguyên Lv 0", String(st.heroes[SASUKE].skill_11_lv));
      const oldStore = loadFromCommit("work/server/secrets_store.js");
      const oldSecretsH = loadFromCommit("work/server/handlers/zzz_secrets.js", { "../secrets_store": oldStore });
      const st2 = S.makeState();
      st2.misc.secrets = [secretRec(301, 30101), secretRec(302, 30105)];
      S.setState(st2);
      const oldUp = oldSecretsH.UpgradeSecret([301, "302"]);
      check(!!oldUp.error && /Bí Kíp Ninja không thể làm vật liệu/.test(String(oldUp.error.msg || "")),
        "[#158] đối chứng âm: UpgradeSecret cũ từ chối 30105 làm liệu", JSON.stringify(oldUp.error || {}));
      S.setState(S.makeState());
    }
  } finally {
    if (c) c.close();
    await stopMock(mock);
  }
  console.log("TỔNG " + (pass + fail) + " — PASS " + pass + " / FAIL " + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("FAIL  t24 lỗi không mong đợi: " + (e && e.stack || e));
  process.exit(1);
});
