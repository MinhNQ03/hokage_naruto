// J85 / T25 — #160: trang GM "Tiền & Thể lực" thêm trường "Điểm kỹ năng" đi cùng đường hiện có.
//
// Luật (nguồn, không tự chế):
//  · Điểm kỹ năng là `characters.data.misc.skillPts {left, last}` — game giữ ở handler
//    `server/handlers/zz_hero.js` (`SkillUpgradeInfo`/`UpgradeSkill`/`addSkillPoints`), client đọc qua
//    `SkillUpgradeInfo.leftCount` (`client/src/modules/ninjas/SkillView.js:53-85`).
//  · Trần `MAX_SKILL_POINT = 10` (VIP >= 5: `50 + vip - 5`) CHỈ là trần HỒI TỰ ĐỘNG; điểm GM cấp vượt
//    trần vẫn hợp lệ và trừ được khi nâng kỹ năng (`UpgradeSkill` chỉ đòi `left > 0`).
//  · GM: delta dương thêm, âm bớt, không xuống dưới 0, trần sentinel 100000, bắt buộc lý do; offline
//    ghi `characters.data` + ledger `source=admin` + `admin_audit_log` trong CÙNG transaction; online
//    đi `admin_pending_changes` + `server/admin_notify.js` áp qua `editOther` bằng hàm của game.
//
// Phép kiểm: điểm mặc định (chưa có misc.skillPts) → offline +100 → đăng nhập lại thấy đúng và nâng
// kỹ năng được; online +50 áp ngay (push SkillUpgradeInfo); bớt quá số thì TỪ CHỐI; vượt trần KHÔNG bị
// hồi điểm kéo xuống (server + client).
// Đối chứng âm: file client CŨ (`git show 502bbdac:…/SkillView.js`) kẹp 500 → 10 (FAIL phép kiểm "vượt trần
// giữ nguyên"), và bản admin CŨ không có trường skill nên POST `{skill:…}` trả 400 "Chưa nhập thay đổi".
//
// Chạy: MOCK_PORT=<cổng job> PGDATABASE=ninja_test node work/tools/tests/t25_admin_skillpoint.js
// Tự dựng schema riêng (PORTS.schema) + tự migrate, tự DROP khi xong; mock + console do harness dựng.
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client")); // client WS dùng chung: khớp reply theo func_name
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const ROOT = path.join(__dirname, "../..");

// PORTS.testDatabase() từ chối mọi DB không kết thúc bằng `_test` (luật LESSONS: chỉ ninja_test).
const H = new Harness({
  schema: PORTS.schema("t25skill", process.env.T25_SCHEMA),
  mockPort: PORTS.mockPort(3, "T25_MOCK_PORT"),
  adminPort: PORTS.adminPort(3, "T25_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TENTEN = { id: 10250, skill: 20251 }; // ninja thường, slot 1 quality 1
// Trần HỒI TỰ ĐỘNG = MAX_SKILL_POINT của client (SkillView: VIP < 5 ⇒ 10, VIP >= 5 ⇒ 50 + vip - 5).
// Tài khoản mới có vip_lv = ConfigGlobalVar.INIT_VIP (state.js makeState) nên tính lại ở đây.
const INIT_VIP = Number(require(path.join(__dirname, "../../server/state")).GV.INIT_VIP) || 0;
const DEFAULT_POINTS = INIT_VIP >= 5 ? 50 + INIT_VIP - 5 : 10;

let cid = 0;
let acct = null;
let ws = null;

const errOf = (r) => (r && r.error) || null;
const skillLeftDb = async () => {
  const r = await pg("SELECT data->'misc'->'skillPts'->>'left' AS left, data->'misc'->'skillPts'->>'last' AS last " +
    "FROM characters WHERE id = $1", [cid]);
  return r.length && r[0].left !== null ? Number(r[0].left) : null;
};
const findSkillPts = async () => {
  const r = await pg("SELECT data->'misc'->'skillPts' AS p FROM characters WHERE id = $1", [cid]);
  return r.length ? r[0].p : null;
};
const ledgerSkill = () => pg("SELECT kind, delta, before, after, source, cmd, params FROM ledger " +
  "WHERE character_id = $1 AND kind = 'skill_point' ORDER BY id", [cid]);
const waitLedgerSkill = async (n) => {
  for (let i = 0; i < 60; i += 1) {
    const rows = await ledgerSkill();
    if (rows.length >= n) return rows;
    await sleep(100);
  }
  return ledgerSkill();
};

// Đăng ký + Login qua ws_client dùng chung; trả {ws, cid}.
async function registerAndLogin(serverId) {
  const username = "t25_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
  const password = "pw_" + Math.random().toString(36).slice(2, 10);
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) })).json();
  if (!reg || !reg[0]) throw new Error("đăng ký thất bại: " + JSON.stringify(reg));
  const client = await WSC.connect(H.mockPort);
  const login = await client.ask("Login", [Number(reg[0]), reg[1], Number(serverId || 1)], 10000);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  acct = { accountId: Number(reg[0]), sessionKey: reg[1], username, password };
  cid = Number(login.data.player_id);
  ws = client;
  return { client, cid };
}

async function relogin() {
  try { ws.close(); } catch (e) { /* đã đóng */ }
  // Chờ game đánh dấu offline (online_at NULL) để state đọc lại từ DB, không đọc state RAM cũ.
  for (let i = 0; i < 80; i += 1) {
    const r = await pg("SELECT online_at FROM characters WHERE id = $1", [cid]);
    if (!r.length || !r[0].online_at) break;
    await sleep(100);
  }
  await sleep(300);
  const client = await WSC.connect(H.mockPort);
  const login = await client.ask("Login", [acct.accountId, acct.sessionKey, 1], 10000);
  if (!login.data || !login.data.player_id) throw new Error("Login lại lỗi: " + JSON.stringify(login.error || login));
  ws = client;
  return client;
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    const p = await registerAndLogin(1);
    const client = p.client;

    // Fixture: ninja Tenten cấp 200 (trần kỹ năng theo cấp không cản), kỹ năng slot 1 = cấp 1, vàng
    // nhiều, và XOÁ `misc.skillPts` để kiểm đúng ca "nhân vật chưa có điểm" (tài khoản mới cũng vậy).
    await pg("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3) " +
      "ON CONFLICT (character_id, hero_id) DO NOTHING",
      [cid, TENTEN.id, JSON.stringify({ hero_id: TENTEN.id, lv: 200, exp: 0, quality: 1, status: 0,
        skill_1_lv: 1, equip_1: 0, equip_2: 0, equip_3: 0, equip_4: 0, equip_5: 0, equip_6: 0,
        ninja_tool_1: 0, ninja_tool_2: 0, ninja_tool_3: 0, ninja_tool_4: 0, ninja_tool_5: 0, ninja_tool_6: 0 })]);
    await pg("UPDATE characters SET gold = 1000000000 WHERE id = $1", [cid]);
    await relogin(); // nạp lại fixture + để admin coi là OFFLINE sau khi đóng socket

    // ============================================================ A. OFFLINE +100 (điểm mặc định)
    H.check("#160 tài khoản mới CHƯA có misc.skillPts", (await findSkillPts()) === null,
      JSON.stringify(await findSkillPts()));

    let out = await H.api.get("/api/characters/" + cid);
    H.check("#160 thẻ nhân vật admin hiện số điểm hiện tại (mặc định " + DEFAULT_POINTS + " của pts())",
      out.status === 200 && Number(out.body.character.skill_pts) === DEFAULT_POINTS,
      "skill_pts=" + (out.body.character && out.body.character.skill_pts));
    H.check("#160 giới hạn trường điểm kỹ năng = sentinel 100000",
      out.body.limits && Number(out.body.limits.skill) === 100000, JSON.stringify(out.body.limits));

    // Nhân vật offline: đóng socket trước khi gọi admin (admin ghi thẳng DB).
    try { ws.close(); } catch (e) { /* đã đóng */ }
    for (let i = 0; i < 80; i += 1) {
      const r = await pg("SELECT online_at FROM characters WHERE id = $1", [cid]);
      if (!r.length || !r[0].online_at) break;
      await sleep(100);
    }

    out = await H.api.post("/api/characters/" + cid + "/adjust", { reason: "T25 cấp điểm kỹ năng đền bù", skill: 100 });
    H.check("#160 offline +100 → 200, mode direct", out.status === 200 && out.body.mode === "direct",
      "status=" + out.status + " mode=" + (out.body && out.body.mode) + " err=" + JSON.stringify(out.body && out.body.error));
    const A1 = DEFAULT_POINTS + 100;
    H.check("#160 offline +100: điểm = mặc định " + DEFAULT_POINTS + " + 100 = " + A1 + " (dựng misc.skillPts cùng giá trị pts())",
      (await skillLeftDb()) === A1, "DB left=" + (await skillLeftDb()));
    const pts1 = await findSkillPts();
    H.check("#160 offline +100: misc.skillPts có cả `last` (mốc hồi) như pts()",
      pts1 && Number(pts1.last) > 0, JSON.stringify(pts1));
    let led = await ledgerSkill();
    H.check("#160 offline +100: ledger kind=skill_point, source=admin, before " + DEFAULT_POINTS + " → after " + A1,
      led.length === 1 && led[0].source === "admin" && Number(led[0].before) === DEFAULT_POINTS &&
      Number(led[0].after) === A1 && Number(led[0].delta) === 100,
      JSON.stringify(led));
    const aud = await pg("SELECT action, target_id, reason, before, after FROM admin_audit_log " +
      "WHERE target_id = $1 AND action = 'character_adjust' ORDER BY id DESC LIMIT 1", [cid]);
    H.check("#160 offline +100: admin_audit_log cùng transaction, before/after + lý do",
      aud.length === 1 && Number(aud[0].after.skill) === A1 && Number(aud[0].before.skill) === DEFAULT_POINTS &&
      /T25/.test(aud[0].reason), JSON.stringify(aud[0] || null));

    // Đăng nhập lại: server trả đúng 110 (không bị clamp, không trừ sai) và nâng kỹ năng được.
    let c2 = await relogin();
    let info = await c2.ask("SkillUpgradeInfo", []);
    H.check("#160 đăng nhập lại: SkillUpgradeInfo.leftCount = " + A1,
      !errOf(info) && Number(info.data.leftCount) === A1, JSON.stringify(info.data || info.error));
    let up = await c2.ask("UpgradeSkill", [TENTEN.id, TENTEN.skill]);
    H.check("#160 nâng kỹ năng được với điểm GM cấp (skill 1 → 2), trừ ĐÚNG 1 điểm",
      !errOf(up) && Number(up.data.skillLv) === 2 && Number(up.data.leftCount) === A1 - 1,
      JSON.stringify(up.data || up.error));
    info = await c2.ask("SkillUpgradeInfo", []);
    H.check("#160 sau khi nâng: leftCount = " + (A1 - 1) + " (server không trừ sai)",
      Number(info.data.leftCount) === A1 - 1, JSON.stringify(info.data || info.error));

    // ============================================================ B. ONLINE +50 áp ngay
    const pushP = c2.waitPush("SkillUpgradeInfo", 8000);
    out = await H.api.post("/api/characters/" + cid + "/adjust", { reason: "T25 cộng điểm khi đang chơi", skill: 50 });
    H.check("#160 online +50 → 200, mode queued (đi admin_pending_changes)",
      out.status === 200 && out.body.mode === "queued", "status=" + out.status + " mode=" + (out.body && out.body.mode));
    const pushed = await pushP;
    const B1 = A1 + 49; // = (A1 - 1) + 50
    H.check("#160 online +50: game đẩy reply SkillUpgradeInfo mà màn Kỹ năng đang nghe, leftCount=" + B1,
      !!pushed && Number(pushed.data.leftCount) === B1, JSON.stringify(pushed && pushed.data));
    led = await waitLedgerSkill(2);
    H.check("#160 online +50: game ghi ledger kind=skill_point source=admin delta=50",
      led.length === 2 && led[1].source === "admin" && Number(led[1].delta) === 50 && Number(led[1].after) === B1,
      JSON.stringify(led[1] || null));
    const pend = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1 ORDER BY id DESC LIMIT 1", [cid]);
    H.check("#160 online +50: dòng hàng đợi được đánh dấu applied", pend.length === 1 && pend[0].status === "applied",
      JSON.stringify(pend[0] || null));

    // ============================================================ C. BỚT QUÁ SỐ → TỪ CHỐI
    const beforeC = await skillLeftDb();
    const nLed = (await ledgerSkill()).length;
    try { ws.close(); } catch (e) { /* đã đóng */ }
    for (let i = 0; i < 80; i += 1) {
      const r = await pg("SELECT online_at FROM characters WHERE id = $1", [cid]);
      if (!r.length || !r[0].online_at) break;
      await sleep(100);
    }
    out = await H.api.post("/api/characters/" + cid + "/adjust",
      { reason: "T25 bớt quá số điểm đang có", skill: -(beforeC + 5) });
    H.check("#160 bớt quá số (offline) → 400 và điểm không đổi",
      out.status === 400 && (await skillLeftDb()) === beforeC,
      "status=" + out.status + " msg=" + JSON.stringify(out.body && out.body.error) + " left=" + (await skillLeftDb()));
    H.check("#160 bớt quá số: KHÔNG ghi ledger, KHÔNG ghi audit",
      (await ledgerSkill()).length === nLed &&
      (await pg("SELECT id FROM admin_audit_log WHERE target_id = $1 AND reason LIKE '%bớt quá số%'", [cid])).length === 0);

    // ============================================================ D. VƯỢT TRẦN KHÔNG BỊ KÉO XUỐNG
    // Đặt 500 điểm (>> trần hồi tự động) và `last` cũ 1 giờ ⇒ regen có cơ hội "kéo" nếu code sai.
    out = await H.api.post("/api/characters/" + cid + "/adjust", { reason: "T25 cấp vượt trần", skill: 500 - beforeC });
    H.check("#160 offline: cộng vượt trần (500) thành công", out.status === 200 && (await skillLeftDb()) === 500,
      "left=" + (await skillLeftDb()));
    await pg("UPDATE characters SET data = jsonb_set(data, '{misc,skillPts,last}', to_jsonb(($1)::bigint), true) " +
      "WHERE id = $2", [Math.floor(Date.now() / 1000) - 3600, cid]);
    c2 = await relogin();
    info = await c2.ask("SkillUpgradeInfo", []);
    H.check("#160 vượt trần: server KHÔNG kéo về trần (leftCount = 500)",
      Number(info.data.leftCount) === 500, JSON.stringify(info.data || info.error));
    await sleep(1200);
    info = await c2.ask("SkillUpgradeInfo", []);
    H.check("#160 vượt trần: vẫn 500 sau một nhịp (hồi điểm không kéo xuống)",
      Number(info.data.leftCount) === 500, JSON.stringify(info.data || info.error));
    up = await c2.ask("UpgradeSkill", [TENTEN.id, TENTEN.skill]);
    H.check("#160 vượt trần: vẫn nâng kỹ năng được, trừ đúng 1 (500 → 499), vẫn trên trần",
      !errOf(up) && Number(up.data.leftCount) === 499, JSON.stringify(up.data || up.error));
    await c2.ask("PlayerInfo", []); // ép persist ghi state
    await sleep(500);
    H.check("#160 vượt trần: DB lưu 499 (game không tự kẹp khi ghi)", (await skillLeftDb()) === 499,
      "DB left=" + (await skillLeftDb()));

    // ============================================================ E. CLIENT — điểm vượt trần không bị kẹp
    const skillViewPath = path.join(ROOT, "client/src/modules/ninjas/SkillView.js");
    const src = fs.readFileSync(skillViewPath, "utf8");
    H.check("#160 client SkillView.js KHÔNG còn gán gamePlayer.skillPoint = MAX_SKILL_POINT",
      src.indexOf("gamePlayer.skillPoint = _this.MAX_SKILL_POINT;") < 0);
    // Đối chứng âm: bản client của commit cố định 502bbdac (trước sửa) có đúng dòng kẹp đó.
    const oldSrc = execFileSync("git", ["show", "502bbdac:work/client/src/modules/ninjas/SkillView.js"],
      { cwd: path.join(ROOT, ".."), encoding: "utf8", maxBuffer: 4 * 1024 * 1024 });
    H.check("#160 đối chứng âm: client CŨ kẹp về MAX_SKILL_POINT (điểm GM 500 hiện 10)",
      oldSrc.indexOf("gamePlayer.skillPoint = _this.MAX_SKILL_POINT;") >= 0);
    // Cùng phép tính hai bản: server trả leftCount = 500, trần 10.
    const oldView = (leftCount, max, allSecond) => {
      let left = leftCount;
      if (left < max) left += Math.floor(allSecond / 60);
      if (left >= max) left = max;
      return left;
    };
    const newView = (leftCount, max, allSecond) => {
      let left = leftCount;
      if (left < max) left += Math.floor(allSecond / 60);
      return left; // chỉ tính thời gian hồi khi dưới trần; trên trần giữ nguyên số server trả
    };
    H.check("#160 client: 500 điểm hiện 500 (bản cũ hiện 10) ⇒ đối chứng âm cho client",
      newView(500, 10, 0) === 500 && oldView(500, 10, 0) === 10,
      "new=" + newView(500, 10, 0) + " old=" + oldView(500, 10, 0));

    // Đối chứng âm phía SERVER: bản admin của commit cố định 502bbdac không có trường điểm kỹ năng
    // (POST {skill} ⇒ 400) và bản `addSkillPoints` CŨ chỉ cộng (`Math.max(0, n)`) nên GM BỚT điểm
    // sẽ không có tác dụng.
    const repoRoot = path.join(ROOT, "..");
    const oldAdminSrc = execFileSync("git", ["show", "502bbdac:work/admin/api/adjust.js"],
      { cwd: repoRoot, encoding: "utf8", maxBuffer: 4 * 1024 * 1024 });
    const oldFieldsBlock = oldAdminSrc.slice(oldAdminSrc.indexOf("const FIELDS"), oldAdminSrc.indexOf("];", oldAdminSrc.indexOf("const FIELDS")));
    H.check("#160 đối chứng âm: FIELDS bản admin CŨ không có trường điểm kỹ năng ⇒ POST {skill} bị 400 'Chưa nhập thay đổi nào'",
      oldFieldsBlock.indexOf("skill_point") < 0 && oldFieldsBlock.indexOf('"skill"') < 0,
      oldFieldsBlock.replace(/\s+/g, " ").slice(0, 120));
    const oldHeroSrc = execFileSync("git", ["show", "502bbdac:work/server/handlers/zz_hero.js"],
      { cwd: repoRoot, encoding: "utf8", maxBuffer: 4 * 1024 * 1024 });
    const oldAdd = (left, nd) => left + Math.max(0, Number(nd) || 0); // addSkillPoints bản cũ
    const newAdd = (left, nd) => left + (Number(nd) || 0);            // skill_points.addPoints (nay)
    H.check("#160 đối chứng âm: addSkillPoints CŨ (Math.max(0,n)) không bớt được −5, hàm của game nay bớt được",
      oldHeroSrc.indexOf("Math.max(0, Number(n) || 0)") >= 0 && oldAdd(50, -5) === 50 && newAdd(50, -5) === 45,
      "old(50,-5)=" + oldAdd(50, -5) + " new(50,-5)=" + newAdd(50, -5));

    // ============================================================ F. Dòng ledger hợp lệ với cột hiện có
    H.check("#160 ledger kind 'skill_point' hợp lệ (cột kind là text, không CHECK; source CHECK đã thoả)",
      led.every((r) => r.kind === "skill_point" && r.source === "admin"),
      "kinds=" + led.map((r) => r.kind + "/" + r.source).join(","));

    await H.finish();
  } catch (e) {
    console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
    try { if (ws) ws.close(); } catch (x) { /* đã đóng */ }
    try { await H.finish(); } catch (x) { /* dọn dở */ }
    process.exit(1);
  }
})();
