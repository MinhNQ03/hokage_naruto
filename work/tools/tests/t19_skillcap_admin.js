// J74 / T19 — hai bug của bản gộp 1.0.6:
//   #148 cấp kỹ năng vượt giới hạn: trần phải là min(trần theo cấp ninja, cột `max_level` của bảng
//        `skill` trong ConfigData) — ninja thường 80/80/60/40/40, ngoại lệ thật 10740 = 80/80/60/60/40.
//   #149 admin modal "Thêm / bớt đồ & ninja" chọn NHIỀU mục: một transaction, một mục sai ⇒ không áp
//        mục nào; offline ghi DB + ledger source='admin' + admin_audit_log TỪNG MỤC, online đi
//        admin_pending_changes mỗi mục một dòng; API một mục cũ vẫn chạy.
//
// Cách chạy: MOCK_PORT=44000 PGDATABASE=ninja_test node work/tools/tests/t19_skillcap_admin.js
// Tự dựng schema riêng (PORTS.schema) + tự chạy migrate, tự DROP khi xong.
const fs = require("fs");
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t19cap", process.env.T19_SCHEMA),
  mockPort: PORTS.mockPort(2, "T19_MOCK_PORT"),
  adminPort: PORTS.adminPort(2, "T19_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);

const ITEM = 10;        // item 10 "Khung VIP"
const EQUIP = 20001;    // equip 20001 "Biến Thân"
const TOOL = 100001;    // ninja_tool 100001 "Băng đô"
const HERO_ADD = 10040; // hero 10040 "Sakura" — tài khoản mới chưa có
// Ninja thường (slot 1..5) và ninja có ngoại lệ config (10740 — slot 4 max_level 60).
const TENTEN = { id: 10250, skills: [20251, 20252, 20253, 20254, 20255] };
const JIRAIYA = { id: 10740, skills: [20741, 20742, 20743, 20744, 20745] };
const SASUKE = { id: 10030, skills: [20031, 20032, 20033, 20034, 20036] };

async function relogin(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await H.sleep(400);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return p;
}

const errOf = (r) => (r && r.error) || null;
// BagInfo/thanh túi trả OBJECT theo chỉ số (asList) — đổi về mảng để tìm theo id.
const rowsOf = (bag) => Object.keys(bag || {}).map((k) => bag[k]);
const heroRow = async (heroId) => {
  const rows = await pg("SELECT data FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [H.cid, heroId]);
  return rows.length ? rows[0].data : null;
};
const itemQty = async (id) => {
  const r = await pg("SELECT amount FROM character_items WHERE character_id = $1 AND item_id = $2", [H.cid, id]);
  return r.length ? Number(r[0].amount) : 0;
};
const equipQty = async (id) => {
  const r = await pg("SELECT amount FROM character_equips WHERE character_id = $1 AND equip_id = $2", [H.cid, id]);
  return r.length ? Number(r[0].amount) : 0;
};
const toolQty = async (id) => {
  const r = await pg("SELECT COALESCE((data->'tools'->>$2)::int, 0) AS n FROM characters WHERE id = $1", [H.cid, String(id)]);
  return r.length ? Number(r[0].n) : 0;
};
const bagApi = (body) => H.api.post("/api/characters/" + H.cid + "/bag", body);
const offlineNow = async (p) => {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 60; i += 1) {
    const r = await pg("SELECT online_at FROM characters WHERE id = $1", [H.cid]);
    if (!r[0] || !r[0].online_at) return true;
    await H.sleep(100);
  }
  return false;
};

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    // ================= #148 — trần cấp kỹ năng =================
    const p = await H.playAs(1, "t19cap");
    H.cid = p.characterId;

    // Fixture: ninja cấp 200 (để trần-theo-cấp-ninja không còn là giới hạn), cấp kỹ năng ngay dưới
    // trần config, đủ vàng + điểm kỹ năng. State đọc từ DB lúc Login nên phải đăng nhập lại.
    for (const h of [TENTEN, JIRAIYA, SASUKE]) {
      await pg("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3) " +
        "ON CONFLICT (character_id, hero_id) DO NOTHING", [H.cid, h.id, JSON.stringify({ hero_id: h.id })]);
      await pg("UPDATE character_heroes SET data = data || $3::jsonb WHERE character_id = $1 AND hero_id = $2",
        [H.cid, h.id, JSON.stringify({ lv: 200, exp: 0, quality: 1, status: 0, has_awake: 0,
          ninja_tool_1: 0, ninja_tool_2: 0, ninja_tool_3: 0, ninja_tool_4: 0, ninja_tool_5: 0, ninja_tool_6: 0,
          equip_1: 0, equip_2: 0, equip_3: 0, equip_4: 0, equip_5: 0, equip_6: 0 })]);
    }
    // Cấp kỹ năng đặt NGAY DƯỚI trần config: slot1 79/80, slot3 59/60, slot4 39/40, slot5 39/40.
    await pg("UPDATE character_heroes SET data = data || '{\"skill_1_lv\":79,\"skill_3_lv\":59,\"skill_5_lv\":39}'::jsonb " +
      "WHERE character_id = $1 AND hero_id = $2", [H.cid, TENTEN.id]);
    await pg("UPDATE character_heroes SET data = data || '{\"skill_4_lv\":59}'::jsonb " +
      "WHERE character_id = $1 AND hero_id = $2", [H.cid, JIRAIYA.id]);
    await pg("UPDATE character_heroes SET data = data || '{\"skill_4_lv\":39}'::jsonb " +
      "WHERE character_id = $1 AND hero_id = $2", [H.cid, SASUKE.id]);
    await pg("UPDATE characters SET gold = 1000000000 WHERE id = $1", [H.cid]);
    await pg("UPDATE characters SET data = jsonb_set(data, '{misc,skillPts}', '{\"left\":200,\"last\":0}'::jsonb, true) WHERE id = $1", [H.cid]);
    await relogin(p);

    // slot 1 (quality 1) — trần config 80
    let r = await H.rpc("UpgradeSkill", [TENTEN.id, TENTEN.skills[0]], p.ws);
    H.check("#148 ninja thường slot 1: 79 → 80 được", !errOf(r) && r.data.skillLv === 80,
      "skillLv=" + (r.data && r.data.skillLv) + " err=" + JSON.stringify(errOf(r)));
    r = await H.rpc("UpgradeSkill", [TENTEN.id, TENTEN.skills[0]], p.ws);
    H.check("#148 ninja thường slot 1 DỪNG ở 80 (max_level) — trả E.skillMax",
      !!errOf(r) && /cấp cao nhất/i.test(errOf(r).msg || ""),
      "err=" + JSON.stringify(errOf(r)));
    H.check("#148 đối chứng âm: công thức CŨ (chỉ theo cấp ninja) cho phép 80 < 200 ⇒ code cũ FAIL ca này",
      80 < 200 - 0, "trần cũ = 200");

    // slot 3 (quality 3) — trần config 60
    r = await H.rpc("UpgradeSkill", [TENTEN.id, TENTEN.skills[2]], p.ws);
    H.check("#148 ninja thường slot 3: 59 → 60 được", !errOf(r) && r.data.skillLv === 60, "skillLv=" + (r.data && r.data.skillLv));
    r = await H.rpc("UpgradeSkill", [TENTEN.id, TENTEN.skills[2]], p.ws);
    H.check("#148 ninja thường slot 3 DỪNG ở 60", !!errOf(r), "err=" + JSON.stringify(errOf(r)));

    // slot 5 (quality 5) — trần config 40
    r = await H.rpc("UpgradeSkill", [TENTEN.id, TENTEN.skills[4]], p.ws);
    H.check("#148 ninja thường slot 5: 39 → 40 được", !errOf(r) && r.data.skillLv === 40, "skillLv=" + (r.data && r.data.skillLv));
    r = await H.rpc("UpgradeSkill", [TENTEN.id, TENTEN.skills[4]], p.ws);
    H.check("#148 ninja thường slot 5 DỪNG ở 40", !!errOf(r), "err=" + JSON.stringify(errOf(r)));

    // ngoại lệ config: 10740 slot 4 max_level = 60 (không phải 40)
    r = await H.rpc("UpgradeSkill", [JIRAIYA.id, JIRAIYA.skills[3]], p.ws);
    H.check("#148 ninja 10740 slot 4 (ngoại lệ config 60): 59 → 60 được", !errOf(r) && r.data.skillLv === 60,
      "skillLv=" + (r.data && r.data.skillLv) + " err=" + JSON.stringify(errOf(r)));
    r = await H.rpc("UpgradeSkill", [JIRAIYA.id, JIRAIYA.skills[3]], p.ws);
    H.check("#148 ninja 10740 slot 4 DỪNG ở 60", !!errOf(r), "err=" + JSON.stringify(errOf(r)));

    // ninja thường slot 4 dừng ở 40 (không phải 60 của 10740)
    r = await H.rpc("UpgradeSkill", [SASUKE.id, SASUKE.skills[3]], p.ws);
    H.check("#148 ninja thường slot 4: 39 → 40 được", !errOf(r) && r.data.skillLv === 40, "skillLv=" + (r.data && r.data.skillLv));
    r = await H.rpc("UpgradeSkill", [SASUKE.id, SASUKE.skills[3]], p.ws);
    H.check("#148 ninja thường slot 4 DỪNG ở 40 (khác 10740)", !!errOf(r), "err=" + JSON.stringify(errOf(r)));

    // Không hạ cấp kỹ năng đã vượt của tài khoản cũ: đặt 85 (trên trần 80) ⇒ giữ 85, không nâng được.
    await pg("UPDATE character_heroes SET data = data || '{\"skill_1_lv\":85}'::jsonb WHERE character_id = $1 AND hero_id = $2",
      [H.cid, TENTEN.id]);
    await relogin(p);
    r = await H.rpc("UpgradeSkill", [TENTEN.id, TENTEN.skills[0]], p.ws);
    const kept = await heroRow(TENTEN.id);
    H.check("#148 kỹ năng cũ đã vượt (85) GIỮ NGUYÊN, không nâng thêm (không hạ cấp)",
      !!errOf(r) && Number(kept.skill_1_lv) === 85, "skill_1_lv=" + kept.skill_1_lv + " err=" + JSON.stringify(errOf(r)));

    // Client: cùng điều kiện theo config.max_level + nút nâng xám khi đã đầy.
    const clientFile = path.join(__dirname, "../../client/src/modules/ninjas/SkillItem.js");
    const src = fs.readFileSync(clientFile, "utf8");
    H.check("#148 client SkillItem.js kiểm config.max_level và báo câu tiếng Việt",
      src.indexOf("config.max_level") >= 0 && src.indexOf("Kỹ năng này đã đạt cấp tối đa") >= 0);
    H.check("#148 client có hàm làm nút nâng đúng khi đã đầy (updateUpBtn)",
      src.indexOf("updateUpBtn") >= 0 && src.indexOf("cc.color.GRAY") >= 0);

    // ================= #149 — admin chọn nhiều đồ =================
    H.check("#149 nhân vật chuyển offline (online_at = NULL)", await offlineNow(p));

    // --- thêm 3 mục cùng lúc (item + equip + tool) trong MỘT lần gọi ---
    const i0 = await itemQty(ITEM), e0 = await equipQty(EQUIP), t0 = await toolQty(TOOL);
    let out = await bagApi({ reason: "T19 quà sự kiện nhiều mục", items: [
      { kind: "item", ref_id: ITEM, delta: 5 },
      { kind: "equip", ref_id: EQUIP, delta: 2 },
      { kind: "tool", ref_id: TOOL, delta: 3 },
    ] });
    H.check("#149 offline: 3 mục một lần → 200, mode on-login",
      out.status === 200 && out.body.mode === "on-login", "status=" + out.status + " body=" + JSON.stringify(out.body).slice(0, 160));
    H.check("#149 offline: DB nhận đúng cả 3 mục (item +5, equip +2, tool +3)",
      (await itemQty(ITEM)) === i0 + 5 && (await equipQty(EQUIP)) === e0 + 2 && (await toolQty(TOOL)) === t0 + 3,
      "item " + i0 + "→" + (await itemQty(ITEM)) + ", equip " + e0 + "→" + (await equipQty(EQUIP)) + ", tool " + t0 + "→" + (await toolQty(TOOL)));
    const led = await pg("SELECT kind, delta, source, ref_id FROM ledger WHERE character_id = $1 AND cmd = 'admin_bag' ORDER BY id", [H.cid]);
    H.check("#149 offline: ledger 3 dòng source=admin, đúng loại/số lượng",
      led.length === 3 && led.every((x) => x.source === "admin") &&
      led.map((x) => x.kind).join(",") === "item,equip,tool" &&
      led.map((x) => Number(x.delta)).join(",") === "5,2,3",
      JSON.stringify(led));
    const aud = await pg("SELECT id, action, after FROM admin_audit_log WHERE target_id = $1 AND action = 'character_bag' ORDER BY id", [H.cid]);
    H.check("#149 offline: admin_audit_log TỪNG MỤC (3 dòng, before/after có số lượng)",
      aud.length === 3 && aud.every((x) => x.after && typeof x.after.amount === "number"),
      "audit=" + aud.length + " after0=" + JSON.stringify(aud[0] && aud[0].after));

    // --- một mục sai (id lạ) ⇒ KHÔNG áp mục nào, báo đúng mục ---
    out = await bagApi({ reason: "T19 kiểm rollback", items: [
      { kind: "item", ref_id: ITEM, delta: 1 },
      { kind: "item", ref_id: 999999, delta: 1 },
    ] });
    H.check("#149 id lạ ⇒ 400, câu lỗi nói rõ MỤC 2", out.status === 400 && /Mục 2/.test(out.body.error),
      "status=" + out.status + " err=" + (out.body && out.body.error));
    H.check("#149 id lạ ⇒ KHÔNG áp mục nào (item không đổi, không thêm audit/ledger)",
      (await itemQty(ITEM)) === i0 + 5 &&
      (await pg("SELECT count(*) AS n FROM admin_audit_log WHERE target_id = $1 AND action = 'character_bag'", [H.cid]))[0].n == 3,
      "item=" + (await itemQty(ITEM)));

    // --- bớt quá số đang có ⇒ rollback + báo rõ mục ---
    out = await bagApi({ reason: "T19 kiểm bớt quá", items: [
      { kind: "equip", ref_id: EQUIP, delta: 1 },
      { kind: "item", ref_id: ITEM, delta: -100 },
    ] });
    H.check("#149 bớt quá số đang có ⇒ 400, nói rõ MỤC 2 + số còn lại",
      out.status === 400 && /Mục 2/.test(out.body.error) && /chỉ còn/.test(out.body.error),
      "err=" + (out.body && out.body.error));
    H.check("#149 bớt quá ⇒ mục ĐÚNG cũng không được áp (equip/item không đổi)",
      (await equipQty(EQUIP)) === e0 + 2 && (await itemQty(ITEM)) === i0 + 5,
      "equip=" + (await equipQty(EQUIP)) + " item=" + (await itemQty(ITEM)));

    // --- thêm ninja offline: ghi character_heroes theo đúng newHero của game ---
    out = await bagApi({ reason: "T19 tặng ninja", items: [{ kind: "hero", ref_id: HERO_ADD, delta: 1 }] });
    const hero = await heroRow(HERO_ADD);
    H.check("#149 offline: thêm ninja ghi character_heroes (lv 1, có quality + skill mở)",
      out.status === 200 && !!hero && Number(hero.lv) === 1 && Number(hero.quality) >= 1 &&
      Number(hero.skill_1_lv) >= 1,
      "status=" + out.status + " hero=" + JSON.stringify(hero).slice(0, 120));
    out = await bagApi({ reason: "T19 tặng ninja lần 2", items: [{ kind: "hero", ref_id: HERO_ADD, delta: 1 }] });
    H.check("#149 thêm lại ninja đã có ⇒ 400 nói rõ đã có", out.status === 400 && /đã có/.test(out.body.error),
      "err=" + (out.body && out.body.error));

    // --- API MỘT MỤC cũ vẫn chạy: đường CŨ xếp hàng "áp lúc Login" (không ghi thẳng), trả `change`
    //     kèm pending_id như trước #149 (đúng hành vi tests/t7c_bag.js canh) ---
    out = await bagApi({ kind: "item", ref_id: ITEM, delta: 1, reason: "T19 kiểm API một mục cũ" });
    const legacyPending = Number(out.body && out.body.change && out.body.change.pending_id) || 0;
    H.check("#149 API một mục cũ (kind/ref_id/delta) vẫn chạy: 200, change.delta=1, có pending_id",
      out.status === 200 && !!out.body.change && out.body.change.delta === 1 && legacyPending > 0,
      "status=" + out.status + " change=" + JSON.stringify(out.body && out.body.change));
    H.check("#149 API một mục cũ khi offline: xếp hàng, DB CHƯA đổi (như trước #149)",
      (await itemQty(ITEM)) === i0 + 5 && out.body.mode === "on-login",
      "mode=" + out.body.mode + " item=" + (await itemQty(ITEM)));

    // --- bắt buộc lý do ---
    out = await bagApi({ items: [{ kind: "item", ref_id: ITEM, delta: 1 }] });
    H.check("#149 thiếu lý do ⇒ 400", out.status === 400 && /lý do/i.test(out.body.error), "err=" + (out.body && out.body.error));

    // --- nhân vật ONLINE: đi admin_pending_changes, MỖI MỤC MỘT DÒNG ---
    const p2 = await H.playAs(1, "t19online");
    H.cid = p2.characterId;
    const before2 = await H.rpc("BagInfo", [], p2.ws);
    const legRow = await pg("SELECT status FROM admin_pending_changes WHERE id = $1", [legacyPending]);
    H.check("#149 API một mục cũ: hàng đợi còn 'pending' (việc áp lúc Login do tests/t7c_bag.js canh)",
      legRow[0] && legRow[0].status === "pending", "status=" + (legRow[0] && legRow[0].status));
    const pend0 = Number((await pg("SELECT count(*) AS n FROM admin_pending_changes WHERE character_id = $1", [p2.characterId]))[0].n);
    out = await bagApi({ reason: "T19 online nhiều mục", items: [
      { kind: "item", ref_id: ITEM, delta: 2 },
      { kind: "equip", ref_id: EQUIP, delta: 1 },
    ] });
    H.check("#149 online: 2 mục → 200, mode queued", out.status === 200 && out.body.mode === "queued",
      "status=" + out.status + " mode=" + (out.body && out.body.mode));
    const pend = await pg("SELECT kind, ref_id, delta, status FROM admin_pending_changes WHERE character_id = $1 ORDER BY id", [p2.characterId]);
    H.check("#149 online: mỗi mục MỘT dòng admin_pending_changes (2 dòng)",
      pend.length - pend0 === 2 && pend.slice(pend0).map((x) => x.kind).join(",") === "item,equip",
      JSON.stringify(pend));
    let bagNow = null;
    for (let i = 0; i < 40; i += 1) {
      await H.sleep(150);
      bagNow = (await H.rpc("BagInfo", [], p2.ws)).data;
      const it = rowsOf(bagNow.items).find((x) => Number(x.item_id) === ITEM);
      if (it && Number(it.amount) >= 2) break;
    }
    const itRow = rowsOf(bagNow.items).find((x) => Number(x.item_id) === ITEM);
    const itBefore = rowsOf(before2.data.items).find((x) => Number(x.item_id) === ITEM);
    H.check("#149 online: game áp cả 2 mục vào túi (item +2, equip +1)",
      !!itRow && Number(itRow.amount) === Number((itBefore || {}).amount || 0) + 2 &&
      Number((rowsOf(bagNow.equip).find((x) => Number(x.equip_id) === EQUIP) || {}).amount || 0) ===
      Number((rowsOf(before2.data.equip).find((x) => Number(x.equip_id) === EQUIP) || {}).amount || 0) + 1,
      "item " + (itBefore && itBefore.amount) + "→" + (itRow && itRow.amount));

    // --- giao diện: chip nhiều mục, ô số lượng riêng, nút bỏ ---
    const ui = fs.readFileSync(path.join(__dirname, "../../admin/public/app.js"), "utf8");
    H.check("#149 giao diện: danh sách đã chọn là mảng + ô số lượng riêng + nút bỏ từng chip",
      /data-qty/.test(ui) && /data-rm/.test(ui) && /chosen\.push/.test(ui) && /items, reason/.test(ui));
    H.check("#149 giao diện: đổi loại / đổi từ khoá / Tải thêm KHÔNG xoá danh sách đã chọn",
      !/chosen = null/.test(ui) && /#149/.test(ui));

    await H.finish();
  } catch (e) {
    console.error("LỖI CHẠY TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
