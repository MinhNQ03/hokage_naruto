// T15b — J61: hai bug người chơi báo trên 1.0.5.
//
// #134 (major, Vĩ thú): admin phát 1200 hồn rồi "Giải ấn" 9 con, dòng "Hồn 1200/-" vẫn 1200 — hồn KHÔNG
//   giảm. Hồn là GIÁ (bị tiêu), không phải ngưỡng: màn Vĩ thú in `LANSTR.TailsUpgrade_beastnone`, bản gốc
//   `res/language/zh.json` = "请先消耗伙伴魂魄来解锁尾兽" (tiêu hao hồn để mở khoá Vĩ thú; bản việt "Dùng Hồn
//   mở khóa Vĩ Thú") và client ĐỌC LẠI `findSoulNum()` ngay sau khi mở (`TailsUpgrade.js:509-511`). Hồn
//   của ninja cũng là tiền tệ bị trừ ở các đường khác (triệu hồi `z_seed_heroes.js:42-44`, tiến giai
//   `zz_hero.js:108`). Kiểm: giá 20,40,…,180, trừ đúng + push `Item` (HUD) + ledger Postgres; 9 con =
//   trừ 900; mở hết 9 thì client hiện "Hồn <còn>/-" (đúng code client `TailsUpgrade.js:173,511`).
//
// #138 (major, Bí Kíp): tab "Ghép Bí Kíp" của nhà Bí Kíp hiện 0/0, danh sách chọn liệu TRỐNG dù người
//   chơi có bí kíp. Gốc: mock chưa có kho bí kíp — `GetSecrets` luôn `[]`, không lệnh nào push `Secret`,
//   `UpgradeSecret`/`WearSecret`/`UnWearSecret` trả "chưa có dữ liệu bí kíp", và bí kíp rơi từ Học viện bị
//   cộng vào TÚI NHẪN (`S.addEquip`) nên client không bao giờ thấy (`gamePlayer.tactics` chỉ nhận push
//   `Secret`). Luật lấy từ config: trần cấp `SchoolConst.getTacticMaxLevel` (q6→20, khác 15), EXP mỗi cấp
//   `equip_level[lv][quality].exp`, EXP một liệu `forge_coin + liệu.exp + Σ equip_level[1..lv-1]`
//   (`CompoundView.js:154-159`), ô khảm theo `equip.skill_pos` (`Tactic.js:86-89`).
//
// Đối chứng âm: nạp NGUYÊN VĂN code cũ của commit trước khi sửa (`git show <BASE>:…`) và chứng minh các
// phép kiểm dưới đây ĐỎ với code cũ (hồn không trừ; GetSecrets rỗng; UpgradeSecret báo lỗi).
//
// Chạy: MOCK_PORT=37000 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j91,public" \
//       node work/tools/tests/t15b_beast_secret.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client")); // client WS dùng chung (khớp reply theo func_name)
const SERVER = path.join(__dirname, "../../server");
const REPO = path.join(__dirname, "../../..");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
const SCHEMA = (String(process.env.PGOPTIONS || "").match(/search_path=([^,\s]+)/) || [])[1]
  || process.env.T15B_SCHEMA || PORTS.schema("t15b");
const MOCK_PORT = Number(process.env.T15B_MOCK_PORT || PORTS.mockPort(61));
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const BASE_COMMIT = process.env.T15B_BASE_COMMIT || "9faae921"; // master trước khi sửa #134/#138
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(cond, name, detail) {
  console.log((cond ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (cond) pass += 1; else fail += 1;
  return !!cond;
}

function pg() {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD, options: PGOPTIONS,
  };
  return new PgClient(cfg);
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

// ---------------------------------------------------------------- config (kỳ vọng tính ĐỘC LẬP)
const equipCfg = {};
for (const r of CONF.equip) equipCfg[r.id] = r;
const levelExp = (lv, q) => {
  const row = (CONF.equip_level || []).find((r) => Number(r.lv) === lv && Number(r.quality) === q);
  return row ? Number(row.exp) || 0 : 0;
};
const maxLevel = (q) => (Number(q) === 6 ? 20 : 15);
// EXP một bí kíp làm liệu — công thức client `CompoundView.js:154-159`.
function expectMaterialExp(rec) {
  const cfg = equipCfg[rec.equip_id] || {};
  const q = Number(cfg.quality) || 1;
  let sum = 0;
  for (let i = 1; i < Number(rec.lv); i += 1) sum += levelExp(i, q);
  return (Number(cfg.forge_coin) || 0) + (Number(rec.exp) || 0) + sum;
}
// Cộng exp + lên cấp (mô phỏng ĐỘC LẬP theo client, dừng ở trần, exp tràn bị bỏ).
function expectAddExp(rec, gain) {
  const q = Number((equipCfg[rec.equip_id] || {}).quality) || 1;
  const top = maxLevel(q);
  let lv = Number(rec.lv), exp = Number(rec.exp) + gain;
  while (lv < top) {
    const need = levelExp(lv, q);
    if (!need || exp < need) break;
    exp -= need; lv += 1;
  }
  if (lv >= top) { lv = top; exp = 0; }
  return { lv, exp };
}

// ---------------------------------------------------------------- code CŨ (đối chứng âm)
// Nạp nguyên văn một file handler của commit BASE với require trỏ vào module THẬT của repo.
function loadFromCommit(rel) {
  const src = execFileSync("git", ["show", BASE_COMMIT + ":" + rel], { cwd: REPO, encoding: "utf8" });
  const mod = { exports: {} };
  const dir = path.join(REPO, rel, "..");
  const req = (p) => require(path.resolve(dir, p));
  new Function("require", "module", "exports", "__dirname", "__filename", src)(
    req, mod, mod.exports, dir, path.join(REPO, rel));
  return mod.exports;
}

(async () => {
  console.log("== t15b_beast_secret: mock=" + MOCK_PORT + " schema=" + SCHEMA + " base=" + BASE_COMMIT + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE").catch(() => {});
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });

  const mock = await startMock();
  let c = null;
  try {
    const u = "t15b_" + Date.now().toString(36);
    const pw = "pw_t15b_1234";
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

    // Nhân vật đang ONLINE thì state nằm RAM: đổi đồ trong DB phải làm lúc OFFLINE rồi Login lại.
    const offline = async () => {
      c.close();
      for (let i = 0; i < 60; i += 1) {
        const r = await sql("SELECT online_at FROM characters WHERE id = $1", [me]);
        if (r[0] && !r[0].online_at) return;
        await sleep(100);
      }
    };
    const relogin = async () => { const l = await login(); c = l.sock; return l; };

    const heroes = Object.keys(((await c.ask("GetHeros", [])).data || {}).heros || {}).map(Number);
    const HERO = heroes[0];
    const soulCfg = CONF.item.find((r) => Number(r.item_type) === 2 && Number(r.merge_id) === HERO);
    check(!!soulCfg && HERO > 0, "ninja khởi đầu " + HERO + " có hồn item " + (soulCfg || {}).id);
    const SOUL = soulCfg.id;
    const NEED = String((CONF.global_var.find((g) => g.k === "BEAST_UNLOCK_NEED_SOUL") || {}).v_string || "")
      .split(",").map(Number);

    const soulNow = async () => Number((((await c.ask("Item", [SOUL])).data || {}).item || {}).amount) || 0;
    const beastsOf = async () => (((await c.ask("BeastInfo", [])).data || {}).Beasts || {})[HERO] || [];
    const secretsOf = async () => ((await c.ask("GetSecrets", [])).data || {}).secrets || [];

    // =====================================================================================
    // #134 — hồn BỊ TIÊU khi Giải ấn (luật chủ game 2/11: có 40 hồn, Nhị Vĩ cần 40 ⇒ mở xong còn 0)
    // =====================================================================================
    // Dựng lại hồn + xoá sạch vĩ thú đã mở (nhân vật OFFLINE) để kiểm từng ca độc lập.
    const setSouls = async (n, resetBeasts) => {
      await offline();
      await sql(`INSERT INTO character_items (character_id, item_id, amount) VALUES ($1,$2,$3)
        ON CONFLICT (character_id, item_id) DO UPDATE SET amount = EXCLUDED.amount`, [me, SOUL, n]);
      if (resetBeasts) {
        await sql(`UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc,beasts}', '{}'::jsonb)
          WHERE id = $1`, [me]);
      }
      await relogin();
    };
    // ca THIẾU: 19/20 hồn ⇒ từ chối, KHÔNG trừ, không mở con nào
    await setSouls(NEED[0] - 1, true);
    const shortR = await c.ask("UnlockBreast", [HERO]);
    check(!!shortR.error && (await soulNow()) === NEED[0] - 1 && (await beastsOf()).length === 0,
      "[#134] THIẾU 1 hồn (" + (NEED[0] - 1) + "/" + NEED[0] + ") → từ chối, KHÔNG trừ hồn, không mở con nào",
      JSON.stringify(shortR.error || {}));
    // ca ĐỦ: đúng 20 hồn ⇒ mở con 1 và TRỪ VỀ 0
    await setSouls(NEED[0], true);
    const exactR = await c.ask("UnlockBreast", [HERO]);
    check(!exactR.error && (await beastsOf()).length === 1 && (await soulNow()) === 0,
      "[#134] ĐỦ đúng giá 20 hồn → mở được Nhất Vĩ và hồn TRỪ VỀ 0");
    await setSouls(NEED[1], true);   // Nhị Vĩ cần 40 (ví dụ của chủ game)
    const secondR = await c.ask("UnlockBreast", [HERO]);
    check(!secondR.error && (await beastsOf()).length === 1 && (await soulNow()) === NEED[1] - NEED[0],
      "[#134] mở liên tiếp: 40 hồn → mở con 1 (trừ 20), còn 20 nên con 2 (cần 40) bị từ chối, hồn giữ 20",
      "hồn=" + (await soulNow()));
    // ĐÚNG VÍ DỤ CHỦ GAME: đã mở Nhất Vĩ, có 40 hồn, Nhị Vĩ cần 40 ⇒ mở xong hồn còn 0
    {
      const BEAST1 = CONF.beast.filter((b) => Number(b.level) === 1).map((b) => Number(b.id)).sort((a, b) => a - b)[0];
      await offline();
      await sql(`UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc,beasts}', $2::jsonb)
        WHERE id = $1`, [me, JSON.stringify({ [HERO]: [{ beast_id: BEAST1, hero_id: HERO, lv: 1, exp: 0 }] })]);
      await relogin();
      await setSouls(NEED[1], false);
      const r = await c.ask("UnlockBreast", [HERO]);
      check(!r.error && (await beastsOf()).length === 2 && (await soulNow()) === 0,
        "[#134] ví dụ chủ game: có 40 hồn, Nhị Vĩ cần 40 → mở xong CÒN 0 HỒN",
        "hồn sau mở = " + (await soulNow()));
    }

    // ca MỞ LIÊN TIẾP 9 con: 1200 hồn (như người dùng báo)
    await offline();
    await sql("UPDATE characters SET gold = 100000000 WHERE id = $1", [me]);
    await relogin();
    await setSouls(1200, true);
    check((await soulNow()) === 1200, "có đúng 1200 hồn trước khi Giải ấn (như người dùng báo)");

    let spent = 0;
    let deductOk = true, pushOk = true;
    for (let i = 0; i < NEED.length; i += 1) {
      const from = c.packets.length;
      const r = await c.ask("UnlockBreast", [HERO]);
      const list = ((r.data || {}).Beasts || {})[HERO] || [];
      const pushes = c.packets.slice(from).filter((p) => p.func_name === "Item");
      if (r.error || list.length !== i + 1) { deductOk = false; console.log("   lỗi mở con " + (i + 1) + ": " + JSON.stringify(r.error || list)); break; }
      spent += NEED[i];
      const left = await soulNow();
      if (left !== 1200 - spent) { deductOk = false; console.log("   con " + (i + 1) + ": còn " + left + ", kỳ vọng " + (1200 - spent)); break; }
      if (!pushes.some((p) => Number((p.data.item || {}).item_id) === SOUL && Number((p.data.item || {}).amount) === 1200 - spent)) pushOk = false;
    }
    check(deductOk, "[#134] mở 9 Vĩ thú: hồn giảm đúng 20,40,…,180 từng lần (còn " + (1200 - spent) + ")");
    check(pushOk, "[#134] mỗi lần mở push `Item` hồn mới TRƯỚC reply (HUD + dòng 'Hồn' của màn Vĩ thú đổi ngay)");
    check((await beastsOf()).length === 9, "[#134] đã mở đủ 9 Vĩ thú");
    check((await soulNow()) === 1200 - 900, "[#134] mở hết 9 con tiêu tổng 900 hồn (1200 → " + (await soulNow()) + ")");
    const again = await c.ask("UnlockBreast", [HERO]);
    check(!!again.error && (await soulNow()) === 300, "[#134] đã đủ 9 con → lỗi 'toàn bộ', KHÔNG trừ thêm hồn");

    // Ledger Postgres: 9 dòng 'item' của LƯỢT MỞ 9 CON (các ca đủ/thiếu phía trên cũng ghi ledger nên
    // chỉ lấy 9 dòng CUỐI) — before/after phải liền mạch 1200 → 300.
    let led = [];
    for (let i = 0; i < 60; i += 1) {
      led = await sql(`SELECT delta, before, after FROM ledger WHERE character_id=$1 AND kind='item' AND ref_id=$2 AND cmd='UnlockBreast' ORDER BY id`, [me, SOUL]);
      if (led.length >= 9 && Number(led[led.length - 1].after) === 300) break;
      await sleep(100);
    }
    led = led.slice(-9);
    const wantDelta = NEED.map((n) => -n).join(",");
    const gotDelta = led.map((r) => Number(r.delta)).join(",");
    let chain = Number(led.length ? led[0].before : -1) === 1200;
    for (let i = 0; i < led.length; i += 1) {
      const prev = i ? Number(led[i - 1].after) : 1200;
      if (Number(led[i].before) !== prev || Number(led[i].after) !== prev + Number(led[i].delta)) chain = false;
    }
    check(led.length === 9 && gotDelta === wantDelta && chain,
      "[#134] ledger Postgres: 9 dòng kind='item' delta " + gotDelta + " (before/after liền mạch)",
      "rows=" + led.length);

    // Đối chứng âm: code cũ (BASE) KHÔNG trừ hồn → phép kiểm trên đỏ.
    {
      const S = require(path.join(SERVER, "state"));
      const oldH = loadFromCommit("work/server/handlers/zz_fix_lists.js");
      const newH = require(path.join(SERVER, "handlers/zz_fix_lists.js"));
      const run = (fn) => {
        S.setState(S.makeState());
        S.addItem(SOUL, 1200);
        const r = fn([HERO]);
        const left = Number(S.items[SOUL]) || 0;
        S.setState(S.makeState());
        return { r, left };
      };
      const oldRun = run(oldH.UnlockBreast);
      const newRun = run(newH.UnlockBreast);
      check(oldRun.left === 1200 && newRun.left === 1180,
        "[#134] đối chứng âm: code cũ (BASE) để hồn 1200 (đúng bug), code mới còn 1180",
        "old=" + oldRun.left + " new=" + newRun.left);
    }

    // =====================================================================================
    // #138 — kho bí kíp: đường THẬT là Học viện (rơi bí kíp `box_drop.type = 2`, `equip.type = 2`)
    // =====================================================================================
    check(Array.isArray(await secretsOf()), "[#138] GetSecrets trả mảng `secrets` (client đọc ở LoginLogic.js:303-314)");
    const beforeSchool = (await secretsOf()).length;
    let gotSecret = 0;
    for (let round = 0; round < 2 && !gotSecret; round += 1) {
      for (let idx = 1; idx <= 5 && !gotSecret; idx += 1) {
        const r = await c.ask("CompleteSchoolWithoutFight", [idx]);
        if (r.error) break; // ô trống ⇒ hết khoá trong ô này
        const list = await secretsOf();
        if (list.length > beforeSchool) gotSecret = list.length - beforeSchool;
      }
      if (!gotSecret) { // học hết 5 ô mà không rơi bí kíp (rơi theo trọng số) → dựng lại khoá 1 rồi thử lại
        await offline();
        await sql(`UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc,school}', '{"school_1":1101}'::jsonb) WHERE id = $1`, [me]);
        await relogin();
      }
    }
    check(gotSecret > 0, "[#138] học khoá Học viện rơi bí kíp → kho bí kíp có dữ liệu thật (" + gotSecret + " bản ghi)");
    const sch = CONF.school.find((s) => Number(s.id) === 1101);
    check(!!sch && CONF.chapter_box.some((b) => Number(b.chapter_id) === Number(sch.chapter_id)),
      "[#138] nguồn bí kíp = hộp thưởng của khoá Học viện (chapter_box " + (sch || {}).chapter_id + ")");
    let list = await secretsOf();
    const rec = list[0] || {};
    const recKeys = ["id", "lv", "exp", "pos", "status", "hero_id", "equip_id"];
    check(recKeys.every((k) => rec[k] !== undefined) && Number(rec.lv) === 1 && Number(rec.status) === 0 && Number(rec.hero_id) === 0,
      "[#138] bản ghi bí kíp đúng dạng client dựng (Tactic.js:22-29): " + JSON.stringify(rec).slice(0, 120));
    check(Number((equipCfg[rec.equip_id] || {}).type) === 2, "[#138] equip_id " + rec.equip_id + " là dòng `equip.type=2` (秘籍), không phải nhẫn");
    const bagEq = Object.keys(((await c.ask("BagInfo", [])).data || {}).equip || {}).map(Number);
    check(!bagEq.includes(Number(rec.equip_id)), "[#138] bí kíp KHÔNG bị cộng vào túi NHẪN (BagInfo.equip không có " + rec.equip_id + ")");

    // Ghép / khảm / tháo: dựng 3 bản ghi bằng script (state bí kíp nằm ở characters.data.misc.secrets).
    const withPos1 = CONF.equip.find((e) => Number(e.type) === 2 && String(e.skill_pos || "").split("/").includes("1") && Number(e.quality) === 2);
    const withPos6 = CONF.equip.find((e) => Number(e.type) === 2 && String(e.skill_pos || "").split("/").includes("6") && Number(e.quality) === 2);
    check(!!withPos1 && !!withPos6, "[#138] config có bí kíp khảm được ô 1 (" + (withPos1 || {}).id + ") và ô 6 (" + (withPos6 || {}).id + ")");
    const S0 = [
      { id: 101, equip_id: withPos1.id, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 },   // đích
      { id: 102, equip_id: withPos6.id, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 },   // liệu
      { id: 103, equip_id: withPos1.id, lv: 2, exp: 30, pos: 0, status: 0, hero_id: 0 },  // liệu (lv2)
      // J84 #158: "Bí Kíp Ninja" 30105 LÀM LIỆU được (chỉ bị loại khỏi danh sách ĐÍCH, CompoundView.js:652).
      { id: 104, equip_id: 30105, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 },
    ];
    await offline();
    await sql(`UPDATE characters SET data = jsonb_set(jsonb_set(coalesce(data,'{}'::jsonb), '{misc}',
      coalesce(data->'misc','{}'::jsonb) || jsonb_build_object('secrets', $2::jsonb, 'secretSeq', '{"next":105}'::jsonb)), '{misc,secrets}', $2::jsonb)
      WHERE id = $1`, [me, JSON.stringify(S0)]);
    await relogin();
    list = await secretsOf();
    check(list.length === 4, "[#138] GetSecrets trả đủ 4 bản ghi đã dựng (thực tế " + list.length + ")");

    const fromUp = c.packets.length;
    const expGain = expectMaterialExp(S0[1]) + expectMaterialExp(S0[2]);
    // Đối chứng DƯƠNG của #158: thêm 30105 vào lô liệu — nếu server còn chặn "Bí Kíp Ninja không thể làm
    // vật liệu" thì lệnh dưới ĐỎ (đó chính là bug người chơi báo).
    const exp30105 = expectMaterialExp(S0[3]);
    check(exp30105 === Number((equipCfg[30105] || {}).forge_coin),
      "[#158] EXP của liệu 30105 = forge_coin " + (equipCfg[30105] || {}).forge_coin + " (không phải 0)");
    const expTargetWith30105 = expectAddExp(S0[0], expGain + exp30105);
    const up = await c.ask("UpgradeSecret", [101, "102,103,104"]);
    check(!up.error, "[#158] UpgradeSecret nhận 30105 làm LIỆU (không còn 'Bí Kíp Ninja không thể làm vật liệu')", JSON.stringify(up.error || {}));
    list = await secretsOf();
    const tgt = list.find((r) => Number(r.id) === 101);
    check(!!tgt && Number(tgt.lv) === expTargetWith30105.lv && Number(tgt.exp) === expTargetWith30105.exp,
      "[#138] đích lên đúng cấp/exp theo công thức client (lv " + expTargetWith30105.lv + " exp " + expTargetWith30105.exp + ")",
      JSON.stringify(tgt || {}));
    check(!list.some((r) => Number(r.id) === 102 || Number(r.id) === 103 || Number(r.id) === 104),
      "[#158] liệu bị TIÊU khỏi kho, kể cả 30105 (còn " + list.length + " bản ghi)");
    const pushesUp = c.packets.slice(fromUp);
    check([102, 103, 104].every((id) => pushesUp.some((p) => p.func_name === "DeleteSecret" && Number((p.data || {}).secret) === id)) &&
      pushesUp.some((p) => p.func_name === "Secret" && Number(((p.data || {}).secret || {}).id) === 101),
      "[#138] push DeleteSecret (payload = chính id) cho 2 liệu + push Secret cho đích (client vẽ lại tab)");

    const wear = await c.ask("WearSecret", [HERO, 1, 101]);
    list = await secretsOf();
    const worn = list.find((r) => Number(r.id) === 101) || {};
    check(!wear.error && Number(worn.status) === 1 && Number(worn.hero_id) === HERO && Number(worn.pos) === 1,
      "[#138] WearSecret khảm bí kíp vào ô 1 của ninja " + HERO, JSON.stringify(wear.error || worn));
    const upWorn = await c.ask("UpgradeSecret", [101, "102"]);
    check(!!upWorn.error, "[#138] không lấy bí kíp ĐANG KHẢM làm liệu được (CompoundView.js:601-606)");
    const badPos = await c.ask("WearSecret", [HERO, 2, 101]);
    check(!!badPos.error, "[#138] khảm sai ô (skill_pos không có ô 2) bị từ chối");
    const unwear = await c.ask("UnWearSecret", [101]);
    list = await secretsOf();
    const off = list.find((r) => Number(r.id) === 101) || {};
    check(!unwear.error && Number(off.status) === 0 && Number(off.hero_id) === 0 && Number(off.pos) === 0,
      "[#138] UnWearSecret tháo bí kíp về kho", JSON.stringify(unwear.error || off));

    // Đối chứng âm #138: code cũ trả kho rỗng + mọi lệnh bí kíp báo lỗi.
    {
      const oldSeed = loadFromCommit("work/server/handlers/z_seed_heroes.js");
      const oldGrow = loadFromCommit("work/server/handlers/zzz_hero_growth.js");
      const oldSecrets = (oldSeed.GetSecrets() || {}).secrets;
      check(Array.isArray(oldSecrets) && oldSecrets.length === 0,
        "[#138] đối chứng âm: code cũ GetSecrets = [] (đúng triệu chứng tab Ghép 0/0)", JSON.stringify(oldSecrets));
      check(!!oldGrow.UpgradeSecret([101, "102"]).error && !!oldGrow.WearSecret([HERO, 1, 101]).error,
        "[#138] đối chứng âm: code cũ UpgradeSecret/WearSecret báo lỗi 'chưa có dữ liệu bí kíp'");
      const oldStateSrc = execFileSync("git", ["show", BASE_COMMIT + ":work/server/state.js"], { cwd: REPO, encoding: "utf8" });
      check(/case 2: return addEquip\(id, n\)/.test(oldStateSrc) &&
        /case 2: return grantEquip\(id, n\)/.test(require("fs").readFileSync(path.join(SERVER, "state.js"), "utf8")),
        "[#138] đối chứng âm: code cũ cộng bí kíp vào túi nhẫn (addEquip), nay đi `grantEquip` → kho bí kíp");
    }

    console.log("\n== t15b_beast_secret: " + pass + " PASS, " + fail + " FAIL ==");
  } finally {
    try { if (c) c.close(); } catch (e) { /* bỏ */ }
    await stopMock(mock);
  }
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("t15b_beast_secret lỗi: " + (e && e.stack || e)); process.exit(1); });
