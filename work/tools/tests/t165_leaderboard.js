// J165 — BẢNG XẾP HẠNG (2 tab: BXH NẠP / BXH LỰC CHIẾN).
//
// NGUỒN SỐ (không tự chế luật):
//  · BXH NẠP = tổng $ đã nạp = tổng sổ `misc.recharge.log` [{t,usd}] — đúng nguồn
//    `recharge_gifts.rechargeUsdOf` (work/server/recharge_gifts.js:88). Sổ do đường nạp THẬT ghi
//    (work/admin/api/recharge.js:267-296). Test nạp qua ĐÚNG đường đó: POST /api/recharge/grant
//    (work/admin/server.js:121) chứ không vá DB.
//  · BXH LỰC CHIẾN = tổng chiến lực 5 ninja mạnh nhất (5 = số ô đội hình nhiều nhất);
//    chiến lực 1 ninja = `Hero.getPower` (work/client/src/baseModel/Hero.js:666) = `hero_snapshot.power`
//    (work/server/hero_snapshot.js:148) — server lưu vào `characters.power_top5` lúc LƯU nhân vật
//    (work/server/db/persist.js `write`), mở bảng chỉ ORDER BY cột đó (luật ★LAG).
//    Test nâng ninja bằng LỆNH GAME THẬT `UseItem [sách exp, heroId, n]` (work/server/handlers/z_seed_heroes.js:33)
//    rồi TÍNH LẠI ĐỘC LẬP tổng 5 ninja mạnh nhất bằng bản sao công thức client (clientPower bên dưới,
//    chép từ work/client/src/baseModel/Hero.js:666-713).
//
// Chạy: MOCK_PORT=9165 PGDATABASE=ninja_test node work/tools/tests/t165_leaderboard.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const WORK = path.join(__dirname, "../..");
const REPO = path.join(WORK, "..");
const SERVER = path.join(WORK, "server");
const CONF = require(path.join(WORK, "decoded/res_vn/res/ConfigData.json"));
const BASE_COMMIT = process.env.T165_BASE_COMMIT || "da27bf02"; // master trước J165 (đối chứng âm)
if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}

const H = new Harness({
  schema: PORTS.schema("t165", process.env.T165_SCHEMA),
  mockPort: PORTS.mockPort(165, "T165_MOCK_PORT"),
  adminPort: PORTS.adminPort(165, "T165_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- config + công thức client (bản sao)
const skillCfg = {}, heroCfg = {}, equipCfg = {}, toolCfg = {}, equipLevel = {}, gemSkill = {};
CONF.skill.forEach((r) => { skillCfg[Number(r.id)] = r; });
CONF.hero.forEach((r) => { heroCfg[Number(r.id)] = r; });
CONF.equip.forEach((r) => { equipCfg[Number(r.id)] = r; if (Number(r.type) === 3) gemSkill[Number(r.skill)] = true; });
CONF.ninja_tool.forEach((r) => { toolCfg[Number(r.id)] = r; });
CONF.equip_level.forEach((r) => { (equipLevel[Number(r.lv)] = equipLevel[Number(r.lv)] || {})[Number(r.quality)] = Number(r.fight_value) || 0; });
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Bản sao ĐỘC LẬP của Hero.getPower (client), chỉ dùng config + bản ghi ninja — không gọi module server.
function clientPower(rec, worn) {
  const hero = heroCfg[num(rec.hero_id)] || {};
  const quality = num(rec.quality) || 1;
  const slot = {};
  for (let i = 1; i <= 5; i += 1) {
    const sid = num(hero["skill_id_" + i]);
    if (!skillCfg[sid]) continue;
    const lv = Math.max(num(rec["skill_" + i + "_lv"]), num(rec["skill_" + (i + 5) + "_lv"]));
    if (lv > 0) slot[i] = { sid, lv };
  }
  for (const row of CONF.hero_quality_up) {
    if (Number(row.is_open) !== 1 || !Number(row.del_skill) || !(Number(row.quality) < quality)) continue;
    const sid = num(hero["skill_id_" + Number(row.new_skill)]);
    const lv = num(rec["skill_" + Number(row.new_skill) + "_lv"]);
    if (!lv || !sid || !skillCfg[sid]) continue;
    slot[Number(row.del_skill)] = { sid, lv };
  }
  const skills = Object.values(slot);
  const sid11 = num(hero.skill_id_11);
  if (sid11) {
    const use11 = num(rec.sel_tf_skill) === sid11;
    const sid = use11 ? sid11 : num(hero.skill_id_12);
    const lv = num(rec[use11 ? "skill_11_lv" : "skill_12_lv"]);
    if (skillCfg[sid] && lv > 0) skills.push({ sid, lv });
  }
  let skillSum = 0;
  for (const s of skills) if (Number(skillCfg[s.sid].quality) !== 0) skillSum += s.lv;

  const sheet = {
    maxhp: num(rec.hp), physicDmg: num(rec.atk), physicDef: num(rec.def), magicDmg: num(rec.mp),
    magicDef: num(rec.mp_def), physicCirt: num(rec.cri), magicCirt: num(rec.mp_cri),
  };
  let p = sheet.maxhp * 0.1 + sheet.physicDmg * 0.6 + sheet.physicDef * 0.3 + sheet.magicDmg * 0.6
    + sheet.magicDef * 0.3 + sheet.physicCirt * 25 + sheet.magicCirt * 25 + skillSum * 4;

  const tactics = [];
  for (const s of worn || []) {
    const eq = equipCfg[Number(s.equip_id)];
    const sid = eq && (Number(eq.type) === 2 || Number(eq.type) === 3) ? Number(eq.skill) : Number(s.equip_id);
    const cfg = skillCfg[sid];
    if (!cfg) continue;
    tactics.push({ cfg, lv: num(s.lv) || 1 });
    const row = equipLevel[num(s.lv) || 1];
    if (row && row[num(cfg.quality)] !== undefined) p += row[num(cfg.quality)];
  }
  for (let i = 1; i <= 6; i += 1) {
    const tool = toolCfg[num(rec["ninja_tool_" + i])];
    if (tool) p += num(tool.fight_value);
  }
  const fields = { 3: "maxhp", 4: "magicDmg", 7: "physicDmg", 8: "physicDef", 9: "magicDef" };
  const weights = { maxhp: 0.1, magicDmg: 0.6, physicDmg: 0.6, physicDef: 0.3, magicDef: 0.3 };
  const values = {};
  for (const k of Object.keys(weights)) values[k] = sheet[k];
  for (const t of tactics) {
    if (!gemSkill[Number(t.cfg.id)]) continue;
    for (let j = 1; j <= 3; j += 1) {
      const pre = "var_" + j + "_";
      const field = fields[num(t.cfg[pre + "effect"])];
      if (!field) continue;
      const amount = num(t.cfg[pre + "base"]) + (t.lv - 1) * num(t.cfg[pre + "inc"]);
      if (num(t.cfg[pre + "type"]) === 0) values[field] += amount;
      else values[field] *= 1 + amount;
    }
  }
  for (const k of Object.keys(weights)) p += (values[k] - sheet[k]) * weights[k];
  return Math.floor(p);
}

// Tổng chiến lực N ninja mạnh nhất (N = 5 ô đội hình) tính từ danh sách bản ghi ninja.
function top5(records, secretsOf) {
  const powers = records.map((r) => clientPower(r, (secretsOf || []).filter((s) => Number(s.hero_id) === Number(r.hero_id))))
    .sort((a, b) => b - a);
  return powers.slice(0, 5).reduce((a, b) => a + b, 0);
}

// ---------------------------------------------------------------- tiện ích
async function ask(ws, cmd, params) {
  ws.messages.length = 0; // bỏ reply cũ còn sót để không đọc nhầm
  const r = await H.rpc(cmd, params, ws);
  return r || {};
}
const lb = async (p, tab) => ((await ask(p.ws, "GetLeaderboard", [tab])).data || {});
// Đóng socket rồi đợi server nhả phiên (online_at = NULL) — để vá fixture vào characters.data.
async function stopWs(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 40; i += 1) {
    const rows = await pg("SELECT online_at FROM characters WHERE id=$1", [p.characterId]);
    if (!rows.length || !rows[0].online_at) return;
    await sleep(100);
  }
}
// Đăng nhập lại sau khi vá fixture (giữ nguyên tài khoản ⇒ cùng nhân vật).
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lại lỗi: " + JSON.stringify(login.error || login));
  await H.rpc("PlayerInfo", [], ws);
  return ws;
}
const heroList = async (p) => {
  const d = (await ask(p.ws, "GetHeros", [])).data || {};
  return Object.values(d.heros || {});
};
const colOf = async (id, col) => {
  const rows = await pg("SELECT " + col + " AS v FROM characters WHERE id=$1", [id]);
  return rows.length ? Number(rows[0].v) : null;
};
// Đợi bản ghi nhân vật được LƯU xuống DB (persist ghi theo nhịp), tối đa ~12 s.
async function waitCol(id, col, want) {
  let last = null;
  for (let i = 0; i < 60; i += 1) {
    last = await colOf(id, col);
    if (want(last)) return last;
    await sleep(200);
  }
  return last;
}
const gitShow = (p) => {
  try { return execFileSync("git", ["-C", REPO, "show", BASE_COMMIT + ":" + p], { encoding: "utf8", maxBuffer: 1 << 26 }); }
  catch (e) { return null; }
};

(async () => {
  try {
    await H.prepare();
    await H.startMock({ MOCK_RESET: "" });
    await H.startAdmin();
    await H.loginAdmin();

    // ============ (0) MIGRATION + TĨNH: client có màn + icon, đối chứng âm trên master ============
    const cols = await pg(
      "SELECT column_name FROM information_schema.columns WHERE table_name='characters' AND table_schema = current_schema() AND column_name IN ('power_top5','recharge_total')");
    H.check("(0) migration 019: characters có cột đệm power_top5 + recharge_total",
      cols.length === 2, JSON.stringify(cols.map((c) => c.column_name)));

    const filesJs = fs.readFileSync(path.join(WORK, "client/src/Files.js"), "utf8");
    H.check("(0) J165: Files.js KHÔNG chứa LeaderboardView (tệp khởi động, không sửa)",
      filesJs.indexOf("LeaderboardView") < 0);
    const mainJs = fs.readFileSync(path.join(WORK, "client/src/MainScene.js"), "utf8");
    H.check("(0) J165: MainScene.js chứa var LeaderboardView (màn BXH nằm trong MainScene)",
      mainJs.indexOf("var LeaderboardView") > 0);
    const mainSrc = fs.readFileSync(path.join(WORK, "client/src/MainScene.js"), "utf8");
    H.check("(0) MainScene (installBadge) có icon BXH: res/leaderboard/icon.png + new LeaderboardView()",
      mainSrc.indexOf("res/leaderboard/icon.png") > 0 && mainSrc.indexOf("new LeaderboardView()") > 0);
    H.check("(0) đối chứng âm: master " + BASE_COMMIT + " KHÔNG có leaderboard.js / icon BXH / dòng jsFiles",
      gitShow("work/server/leaderboard.js") === null &&
        (gitShow("work/client/src/MainScene.js") || "").indexOf("res/leaderboard/icon.png") < 0 &&
        (gitShow("work/client/src/Files.js") || "").indexOf("LeaderboardView") < 0);
    const imgDir = path.join(WORK, "client/res/leaderboard");
    const imgBytes = fs.existsSync(imgDir)
      ? fs.readdirSync(imgDir).filter((f) => /\.png$/.test(f)).reduce((a, f) => a + fs.statSync(path.join(imgDir, f)).size, 0)
      : 0;
    H.check("(0) ảnh res/leaderboard/*.png (cắt từ bộ ảnh người dùng) ≤ 1,2 MB", imgBytes > 0 && imgBytes <= 1258291, imgBytes + " bytes");

    // ============ (1) NẠP THẬT qua console admin: A $10, B $50, D(server 2) $30, C $0 ============
    const A = await H.playAs(1, "t165a");
    const B = await H.playAs(1, "t165b");
    const C = await H.playAs(1, "t165c");
    const D = await H.playAs(2, "t165d");

    const packs = await pg("SELECT id FROM recharge_packages WHERE enabled ORDER BY id LIMIT 2");
    if (packs.length < 2) throw new Error("cần 2 gói nạp đang bật trong DB test");
    const P10 = Number(packs[0].id), P50 = Number(packs[1].id);
    // Giá gói = số $ nguyên của đơn (admin/api/recharge.js:270 usd = floor(price_cents/100)) ⇒ đặt đúng
    // 10.00 / 50.00 để sổ nạp có 10 và 50.
    await pg("UPDATE recharge_packages SET price_cents=1000 WHERE id=$1", [P10]);
    await pg("UPDATE recharge_packages SET price_cents=5000 WHERE id=$1", [P50]);
    const grant = async (pkg, ch, why) => H.api.post("/api/recharge/grant", { package_id: pkg, character_id: ch, reason: why });
    const gA = await grant(P10, A.characterId, "t165 nạp 10 đô");
    const gB = await grant(P50, B.characterId, "t165 nạp 50 đô");
    const gD = await grant(P50, D.characterId, "t165 nạp server 2");
    H.check("(1) nạp qua đường thật POST /api/recharge/grant: A $10, B $50, D $30 (server 2) đều 200",
      gA.status === 200 && gB.status === 200 && gD.status === 200,
      "A=" + gA.status + " B=" + gB.status + " D=" + gD.status);
    const tot = async (ch) => {
      const r = await pg("SELECT coalesce(sum(greatest(0, floor(coalesce((e->>'usd')::numeric,0))))::int,0) AS s " +
        "FROM characters c, jsonb_array_elements(coalesce(c.data#>'{misc,recharge,log}','[]')) e WHERE c.id=$1", [ch]);
      return Number(r[0].s);
    };
    // Nhân vật online đi qua hàng đợi delta (admin_notify) rồi persist ghi state xuống DB.
    const aTot = await waitCol(A.characterId, "recharge_total", (v) => v === 10);
    const bTot = await waitCol(B.characterId, "recharge_total", (v) => v === 50);
    const cTot = (await colOf(C.characterId, "recharge_total")) || 0;
    H.check("(1) sổ nạp + cột đệm: A = 10, B = 50, C = 0",
      aTot === 10 && bTot === 50 && cTot === 0,
      "A=" + aTot + " B=" + bTot + " C=" + cTot +
      " (sổ jsonb A=" + (await tot(A.characterId)) + " B=" + (await tot(B.characterId)) + ")");

    // ============ (2) BXH NẠP: đúng thứ tự, người $0 không có mặt, "Bạn" đúng ============
    const firstTab = await ask(A.ws, "GetLeaderboard", ["recharge"]);
    const boardUnused = firstTab.data || {};
    const namesA = (boardUnused.rows || []).map((r) => Number(r.id));
    H.check("(2) BXH NẠP server 1: B($50) hạng 1, A($10) hạng 2, C($0) KHÔNG có mặt",
      boardUnused.rows && boardUnused.rows.length === 2 &&
        Number(boardUnused.rows[0].id) === B.characterId && Number(boardUnused.rows[0].value) === 50 &&
        Number(boardUnused.rows[1].id) === A.characterId && Number(boardUnused.rows[1].value) === 10 &&
        namesA.indexOf(C.characterId) < 0,
      JSON.stringify((boardUnused.rows || []).map((r) => [r.rank, r.id, r.name, r.value])));
    H.check("(2) dòng \"Bạn\" của A = hạng 2, $10 (kèm id để client tô sáng)",
      boardUnused.me && Number(boardUnused.me.rank) === 2 && Number(boardUnused.me.value) === 10 && Number(boardUnused.me.id) === A.characterId,
      JSON.stringify(boardUnused.me));
    H.check("(2) tab trả kèm số server + câu giải thích của tab nạp",
      Number(boardUnused.server_id) === 1 && String(boardUnused.explain || "").length > 0,
      JSON.stringify({ server_id: boardUnused.server_id, explain: boardUnused.explain }));
    const boardC = await lb(C, "recharge");
    H.check("(2) C chưa nạp: me = null ⇒ client hiện \"Bạn chưa có thứ hạng\"",
      boardC.me === null && (boardC.rows || []).length === 2, JSON.stringify(boardC.me));

    // ============ (3) Không trộn server khác ============
    const boardD = await lb(D, "recharge");
    H.check("(3) D ở server 2: bảng chỉ có D ($50), không lẫn A/B của server 1",
      (boardD.rows || []).length === 1 && Number(boardD.rows[0].id) === D.characterId &&
        Number(boardD.rows[0].value) === 50 && Number(boardD.server_id) === 2 &&
        (boardUnused.rows || []).every((r) => Number(r.id) !== D.characterId),
      JSON.stringify((boardD.rows || []).map((r) => [r.id, r.value])));

    // ============ (4) BXH LỰC CHIẾN: nâng 1 ninja bằng lệnh thật, tính lại độc lập ============
    const hsBefore = await heroList(A);
    const secretsRows = await pg("SELECT data#>'{misc,secrets}' AS s FROM characters WHERE id=$1", [A.characterId]);
    const secrets = (secretsRows[0] && secretsRows[0].s) || [];
    const recA = hsBefore[0];
    const powerBefore = await waitCol(A.characterId, "power_top5", (v) => v !== null && v > 0);
    const expectBefore = top5(hsBefore, secrets);
    // Dựng DỮ LIỆU BAN ĐẦU (như t28b `writeFixture`): tặng 50 quyển "Chiến Thuật" (item 10030,
    // item_type 1 = sách exp ninja trong ConfigData) rồi nâng ninja bằng LỆNH GAME THẬT
    // `UseItem [10030, heroId, 50]` (work/server/handlers/z_seed_heroes.js:27-42 → S.addHeroExp) —
    // KHÔNG chạm vào cột đệm power_top5.
    await stopWs(A);
    await sleep(600);
    // Túi nằm ở bảng riêng `character_items` (work/server/db/persist.js:22, bảng ở migrations/001_init.sql:52).
    await pg("INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, 10030, 51) " +
      "ON CONFLICT (character_id, item_id) DO UPDATE SET amount = character_items.amount + 51", [A.characterId]);
    A.ws = await relogin(A);
    const upg = await ask(A.ws, "UseItem", [10030, Number(recA.hero_id), 50]);
    const hsAfter = await heroList(A);
    const recA2 = hsAfter.find((h) => Number(h.hero_id) === Number(recA.hero_id));
    const expectAfter = top5(hsAfter, secrets);
    const powerAfter = await waitCol(A.characterId, "power_top5", (v) => v !== null && v > powerBefore);
    H.check("(4) nâng ninja bằng lệnh GAME THẬT UseItem (sách exp): LV " + num(recA.lv) + " → " +
      num(recA2 && recA2.lv) + ", tính lại tổng 5 ninja mạnh nhất " + expectBefore + " → " + expectAfter,
      !upg.error && num(recA2 && recA2.lv) > num(recA.lv) && expectAfter > expectBefore,
      JSON.stringify(upg.error || {}));
    H.check("(4) power_top5 (đã lưu) tăng ĐÚNG bằng tổng 5 ninja mạnh nhất tính lại: " +
      powerBefore + " → " + powerAfter + " (Δ " + (powerAfter - powerBefore) + " = " + (expectAfter - expectBefore) + ")",
      powerAfter - powerBefore === expectAfter - expectBefore, "cột DB " + powerAfter + " vs tính lại " + expectAfter);
    await require("./_arena_top").putArenaTop(pg, [A.characterId], 1);   // J449: Lực chiến chỉ ghi danh top 50 Đấu trường
    const boardP = await lb(A, "power");
    const rowA = (boardP.rows || []).find((r) => Number(r.id) === A.characterId);
    H.check("(4) BXH LỰC CHIẾN đọc đúng cột đệm: A = " + (rowA && rowA.value) + ", giải thích \"5 ninja mạnh nhất\"",
      rowA && Number(rowA.value) === powerAfter && String(boardP.explain || "").indexOf("5") >= 0 &&
        boardP.me && Number(boardP.me.id) === A.characterId,
      JSON.stringify({ row: rowA, me: boardP.me, explain: boardP.explain }));

    // ---- (4b) Đúng "5 ninja MẠNH NHẤT": thêm 5 ninja yếu (dựng fixture như t28b) ⇒ tổng phải là 5 con
    // mạnh nhất, KHÔNG phải tổng cả 6 (nếu code cộng hết thì con số sẽ lớn hơn kỳ vọng).
    const extraIds = CONF.hero.map((r) => Number(r.id)).filter((id) => id !== Number(recA.hero_id)).slice(0, 5);
    await stopWs(A);
    await sleep(400);
    for (const hid of extraIds) {
      await pg("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1,$2,$3::jsonb) " +
        "ON CONFLICT (character_id, hero_id) DO NOTHING",
      [A.characterId, hid, JSON.stringify({ lv: 1, quality: 1 })]);
    }
    A.ws = await relogin(A);
    const bump = await ask(A.ws, "UseItem", [10030, Number(recA.hero_id), 1]); // lệnh thật để state được LƯU
    const hs6 = await heroList(A);
    const expectTop5 = top5(hs6, secrets);
    const totalAll = hs6.map((r) => clientPower(r, [])).reduce((a, b) => a + b, 0);
    const powerTop5 = await waitCol(A.characterId, "power_top5", (v) => v === expectTop5);
    H.check("(4b) " + hs6.length + " ninja: cột đệm = tổng 5 con mạnh nhất (" + powerTop5 + " = " + expectTop5 +
      "), KHÔNG phải tổng cả " + hs6.length + " (" + totalAll + ")",
      !bump.error && hs6.length === 6 && totalAll > expectTop5 && powerTop5 === expectTop5,
      JSON.stringify(bump.error || {}));

    // ============ (5) Mở bảng khi có bộ đệm: ≤ 1 truy vấn DB (không tính lại cho mọi người) ============
    const cold = Number(firstTab.data && firstTab.data.db_queries); // lần ĐẦU của tiến trình: phải có đọc DB
    // Hâm lại bộ đệm cả 2 tab (lần đầu sau khi nạp/nâng có thể còn phải đọc DB) rồi mới đo.
    await lb(A, "recharge");
    await lb(A, "power");
    const qs = [];
    for (let i = 0; i < 4; i += 1) {
      const d = await lb(A, i % 2 ? "power" : "recharge");
      qs.push(Number(d.db_queries));
    }
    H.check("(5) lần mở ĐẦU có đọc DB (bộ đếm thật: " + cold + " truy vấn) ⇒ 4 lần sau lấy bộ đệm 60 s: " +
      JSON.stringify(qs) + " truy vấn",
      cold >= 1 && qs.every((q) => q <= 1) && qs.reduce((a, b) => a + b, 0) === 0);

    // ============ (6) Tab lạ ⇒ mặc định tab nạp (client cũ không gửi tham số) ============
    const bad = await lb(A, "khong_co_tab_nay");
    H.check("(6) tab lạ/không có tham số ⇒ trả tab nạp (không lỗi)", bad.tab === "recharge" && !!bad.rows, JSON.stringify(bad.tab));
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack ? e.stack : e));
    H.fail = (H.fail || 0) + 1;
  } finally {
    try { await H.finish(); } catch (e) { console.log("finish lỗi: " + e); process.exit(1); }
  }
})();
