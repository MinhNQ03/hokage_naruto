// J78 / #154 — admin buff BÍ KÍP HỌC VIỆN (equip.type = 2: 30104-30107 …).
//
// Hiện tượng: GM thêm cuộn EXP Thâm ý nhẫn thuật 30104 / Bí Kíp Ninja 30105 / Viễn cổ bí tịch 30106 /
// SR.Ancient Scroll 30107 từ trang Tài khoản nhưng Học viện Ninja → Ghép Bí Kíp không thấy gì.
// Gốc: 48 dòng `equip.type = 2` KHÔNG nằm trong túi `character_equips` — game giữ ở `misc.secrets`,
// mỗi bản MỘT dòng có id riêng (server/state.js addSecret/pushSecret), còn admin đưa mọi equip vào
// character_equips/addEquip (work/server/admin_notify.js BAG_KIND + work/admin/api/adjust.js BAG_KINDS).
//
// Test này kiểm ĐÚNG đường GM dùng (console HTTP /api/characters/:id/bag) trên mock + console thật:
//   (1) ONLINE: nhận push `Secret`, GetSecrets có 30106 đúng số lượng, KHÔNG có dòng character_equips;
//   (2) OFFLINE: ghi thẳng `characters.data.misc.secrets` (+ secretSeq.next), đăng nhập lại thấy đủ và
//       id KHÔNG trùng bản cũ;
//   (3) BỚT: chỉ xoá bản chưa khảm, ưu tiên lv thấp, không đụng bản đang khảm; thiếu thì từ chối cả
//       lệnh và báo còn bao nhiêu; online push `DeleteSecret`;
//   (4) ghép bí kíp (UpgradeSecret) dùng được cuộn vừa buff làm liệu;
//   (5) ledger kind='secret' source='admin' (cả online qua extraRows lẫn offline ghi tường minh) +
//       admin_audit_log; kind 'equip' KHÔNG còn nhận id type 2.
// Đối chứng âm: đường CŨ (equip → addEquip) cho ra `character_equips` có dòng và GetSecrets rỗng — các
// phép kiểm (1)/(2) dưới đây sẽ FAIL trên code cũ.
//
// Cách chạy: MOCK_PORT=46000 PGDATABASE=ninja_test node work/tools/tests/t21_admin_secret.js
// Tự dựng schema riêng (PORTS.schema) + tự chạy migrate, tự DROP khi xong. Cùng harness với t19/t7b.
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t21secret", process.env.T21_SCHEMA),
  mockPort: PORTS.mockPort(9, "T21_MOCK_PORT"),
  adminPort: PORTS.adminPort(9, "T21_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);

// 4 cuộn EXP của Học viện (docs/game_spec/secret.md; InlayView.js:133-139 loại cả 4 khỏi danh sách khảm).
const SCROLL = 30106;      // Viễn cổ bí tịch — làm liệu ghép được
const SCROLL2 = 30105;     // Bí Kíp Ninja
const TARGET = 30104;      // Thâm ý nhẫn thuật — bí kíp đích khi ghép

const bagApi = (body) => H.api.post("/api/characters/" + H.cid + "/bag", body);
const errOf = (r) => (r && r.error) || null;
const pushesOf = (p, name) => (p.ws.messages || []).filter((m) => m.func_name === name);
// Chờ đủ `count` push (Secret/DeleteSecret) tới socket — push của admin đi qua NOTIFY + editOther.
async function waitPushes(p, name, count, ms) {
  const end = Date.now() + (ms || 6000);
  for (;;) {
    const got = pushesOf(p, name);
    if (got.length >= count || Date.now() > end) return got;
    await H.sleep(100);
  }
}
// Chờ state RAM/DB của người chơi đạt điều kiện (admin áp bất đồng bộ qua pg_notify).
async function waitSecrets(p, pred, ms) {
  const end = Date.now() + (ms || 6000);
  let last = [];
  for (;;) {
    last = secretsOf(await H.rpc("GetSecrets", [], p.ws));
    if (pred(last) || Date.now() > end) return last;
    await H.sleep(120);
  }
}
const secretsOf = (r) => ((r && r.data) || {}).secrets || [];
// Bản ghi bí kíp trong DB (chars.data.misc.secrets) — đúng chỗ game đọc lúc Login.
const dbSecrets = async () => {
  const r = await pg(
    "SELECT COALESCE(data->'misc'->'secrets','[]'::jsonb) AS s, " +
    "COALESCE((data->'misc'->'secretSeq'->>'next')::int,0) AS n FROM characters WHERE id = $1", [H.cid]);
  return { list: (r[0] && r[0].s) || [], next: Number((r[0] && r[0].n) || 0) };
};
// Đặt THẲNG kho bí kíp trong DB lúc nhân vật offline (fixture của test, không phải hành vi admin).
const setDbSecrets = (list, next) => pg(
  "UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc}', " +
  "(coalesce(data->'misc','{}'::jsonb) || $2::jsonb), true) WHERE id = $1",
  [H.cid, JSON.stringify({ secrets: list, secretSeq: { next } })]);
const ofEquip = (list, id) => list.filter((r) => Number(r.equip_id) === Number(id));
const sec = (id, equipId, lv, extra) => Object.assign(
  { id, equip_id: equipId, lv, exp: 0, pos: 0, status: 0, hero_id: 0 }, extra || {});

(async () => {
  let p = null;
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    p = await H.playAs(1, "t21secret");
    H.cid = p.characterId;
    const offline = async () => {
      try { p.ws.close(); } catch (e) { /* đã đóng */ }
      for (let i = 0; i < 60; i += 1) {
        const r = await pg("SELECT online_at FROM characters WHERE id = $1", [H.cid]);
        if (!r[0] || !r[0].online_at) return true;
        await H.sleep(100);
      }
      return false;
    };
    const relogin = async () => {
      const ws = await H.connect();
      ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
      const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
      if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login));
      await H.rpc("PlayerInfo", [], ws);
      p.ws = ws;
      return p;
    };

    // Bắt đầu sạch: kho bí kíp chỉ có bí kíp ĐÍCH (30104 id 1) để ghép ở bước (4).
    H.check("nhân vật chuyển offline", await offline());
    await setDbSecrets([sec(1, TARGET, 1)], 2);
    await relogin();

    // ===== (0) đối chứng âm: trước khi buff, GHÉP BÍ KÍP không có cuộn nào để dùng =====
    let r = await H.rpc("UpgradeSecret", [1, "2,3"], p.ws);
    H.check("đối chứng âm: chưa buff ⇒ ghép bí kíp báo thiếu bí kíp làm liệu",
      !!errOf(r) && /liệu/i.test(errOf(r).msg || ""), "err=" + JSON.stringify(errOf(r)));

    // ===== (1) ONLINE: admin thêm 3 cuộn 30106 ⇒ push Secret + GetSecrets đủ =====
    let out = await bagApi({ reason: "J78 tặng bí kíp Học viện", items: [
      { kind: "secret", ref_id: SCROLL, delta: 3 },
    ] });
    H.check("online: thêm 3 bí kíp Học viện ⇒ 200, mode queued",
      out.status === 200 && out.body.mode === "queued", "status=" + out.status + " body=" + JSON.stringify(out.body).slice(0, 200));
    // Đối chứng âm của gốc: đường CŨ cho id 30106 vào `character_equips` (client không thấy ở Học
    // viện). Đường mới: KHÔNG có dòng túi, chỉ có bản ghi `misc.secrets`.
    const equipRow = await pg("SELECT amount FROM character_equips WHERE character_id = $1 AND equip_id = $2", [H.cid, SCROLL]);
    H.check("đối chứng âm: KHÔNG có dòng character_equips cho bí kíp 30106 (gốc cũ là addEquip)",
      equipRow.length === 0, "rows=" + equipRow.length);
    const pushes = await waitPushes(p, "Secret", 3);
    H.check("online: client nhận push Secret cho bí kíp vừa buff (3 bản, đúng equip 30106)",
      pushes.filter((x) => Number(((x.data || {}).secret || {}).equip_id) === SCROLL).length === 3,
      "push=" + pushes.length + " " + JSON.stringify(pushes.slice(0, 1)));
    let list = await waitSecrets(p, (l) => ofEquip(l, SCROLL).length === 3);
    H.check("online: GetSecrets thấy đúng 3 bản 30106 (Học viện → Ghép Bí Kíp)",
      ofEquip(list, SCROLL).length === 3, "count=" + ofEquip(list, SCROLL).length);
    H.check("online: 3 bản mới có id riêng, không trùng bản cũ",
      new Set(list.map((x) => Number(x.id))).size === list.length && ofEquip(list, SCROLL).length === 3,
      "ids=" + list.map((x) => x.id).join(","));
    // Ledger online: persist KHÔNG tự so misc.secrets ⇒ admin_notify truyền extraRows (cùng transaction).
    let led = await pg("SELECT kind, ref_id, delta, source, before, after FROM ledger WHERE character_id = $1 AND kind = 'secret' ORDER BY id", [H.cid]);
    H.check("online: ledger 1 dòng kind='secret', source='admin', delta=+3, ref_id=30106",
      led.length === 1 && Number(led[0].delta) === 3 && led[0].source === "admin" && Number(led[0].ref_id) === SCROLL,
      JSON.stringify(led));
    const aud = await pg("SELECT action, after FROM admin_audit_log WHERE target_id = $1 AND action = 'character_bag' ORDER BY id DESC LIMIT 1", [H.cid]);
    H.check("online: admin_audit_log ghi đúng loại bí kíp + số lượng sau khi áp",
      aud.length === 1 && aud[0].after && aud[0].after.kind === "secret" && aud[0].after.amount === 3,
      JSON.stringify(aud[0] && aud[0].after));

    // ===== (4) GHÉP BÍ KÍP dùng được cuộn VỪA BUFF làm liệu =====
    const matIds = ofEquip(list, SCROLL).map((x) => Number(x.id)).slice(0, 2);
    r = await H.rpc("UpgradeSecret", [1, matIds.join(",")], p.ws);
    H.check("ghép bí kíp: dùng 2 cuộn 30106 VỪA BUFF làm liệu ⇒ không lỗi",
      !errOf(r), "err=" + JSON.stringify(errOf(r)));
    const del = await waitPushes(p, "DeleteSecret", 2);
    H.check("ghép bí kíp: liệu bị tiêu ⇒ push DeleteSecret đúng 2 id vừa dùng",
      del.map((x) => Number((x.data || {}).secret)).sort().join(",") === matIds.slice().sort().join(","),
      "push=" + JSON.stringify(del.map((x) => (x.data || {}).secret)));
    list = await waitSecrets(p, (l) => ofEquip(l, SCROLL).length === 1);
    H.check("ghép bí kíp: kho còn 1 cuộn 30106, bí kíp đích 30104 đã tăng exp/cấp",
      ofEquip(list, SCROLL).length === 1 &&
      (Number(list.find((x) => Number(x.id) === 1).exp) > 0 || Number(list.find((x) => Number(x.id) === 1).lv) > 1),
      JSON.stringify(list.map((x) => x.id + ":lv" + x.lv + "/e" + x.exp)));

    // ===== (2) OFFLINE: ghi thẳng misc.secrets + secretSeq, đăng nhập lại thấy, id không trùng =====
    H.check("nhân vật chuyển offline", await offline());
    let before = await dbSecrets();
    const maxId = Math.max(...before.list.map((x) => Number(x.id)), 0);
    out = await bagApi({ reason: "J78 tặng bí kíp lúc offline", items: [{ kind: "secret", ref_id: SCROLL2, delta: 2 }] });
    H.check("offline: thêm 2 bí kíp ⇒ 200, mode queued (xếp hàng, áp khi Login)", out.status === 200 && out.body.mode === "queued",
      "status=" + out.status + " mode=" + (out.body && out.body.mode));
    await relogin();   // hàng đợi admin áp lúc ĐĂNG NHẬP: đăng nhập rồi mới đọc DB (đủ, đúng số, không áp đôi)
    let db = await dbSecrets();
    const added = ofEquip(db.list, SCROLL2);
    H.check("offline: DB `characters.data.misc.secrets` có đúng 2 bản 30105 dạng addSecret (lv1, chưa khảm)",
      added.length === 2 && added.every((x) => Number(x.lv) === 1 && Number(x.pos) === 0 && Number(x.hero_id) === 0),
      JSON.stringify(added));
    H.check("offline: id mới KHÔNG trùng/không đè id cũ, đều lớn hơn id lớn nhất (" + maxId + ")",
      new Set(db.list.map((x) => Number(x.id))).size === db.list.length && added.every((x) => Number(x.id) > maxId) &&
      ofEquip(db.list, TARGET).length === 1,
      "ids=" + added.map((x) => x.id).join(",") + " next=" + db.next);
    H.check("offline: `misc.secretSeq.next` đã tăng quá id vừa cấp",
      db.next > maxId && db.next > Math.max(...added.map((x) => Number(x.id))), "next=" + db.next);
    led = await pg("SELECT kind, ref_id, delta, source FROM ledger WHERE character_id = $1 AND kind = 'secret' ORDER BY id DESC LIMIT 1", [H.cid]);
    H.check("offline: ledger kind='secret' source='admin' delta=+2 ref_id=30105 (ghi tường minh)",
      led.length === 1 && Number(led[0].delta) === 2 && led[0].source === "admin" && Number(led[0].ref_id) === SCROLL2,
      JSON.stringify(led[0]));
    list = secretsOf(await H.rpc("GetSecrets", [], p.ws));
    H.check("offline → đăng nhập lại: Học viện thấy đủ 2 bản 30105 vừa tặng, id không trùng",
      ofEquip(list, SCROLL2).length === 2 && new Set(list.map((x) => Number(x.id))).size === list.length,
      "30105=" + ofEquip(list, SCROLL2).length + " tổng=" + list.length);

    // ===== (3) BỚT: chỉ xoá bản CHƯA KHẢM, ưu tiên lv thấp; thiếu thì từ chối cả lệnh =====
    H.check("nhân vật chuyển offline", await offline());
    // Fixture: 2 bản chưa khảm (lv1 id 10, lv5 id 11) + 1 bản ĐANG KHẢM (id 12, hero 10020 pos 1).
    await setDbSecrets([
      sec(1, TARGET, 1),
      sec(10, SCROLL, 1),
      sec(11, SCROLL, 5),
      sec(12, SCROLL, 3, { status: 1, pos: 1, hero_id: 10020 }),
    ], 13);
    await relogin();
    list = secretsOf(await H.rpc("GetSecrets", [], p.ws));
    H.check("fixture: kho có 3 bản 30106 (2 chưa khảm + 1 đang khảm)", ofEquip(list, SCROLL).length === 3);
    const pendCount = async () => Number((await pg("SELECT count(*) AS n FROM admin_pending_changes WHERE character_id = $1", [H.cid]))[0].n);
    const pend0 = await pendCount();
    out = await bagApi({ reason: "J78 bớt quá số bản chưa khảm", items: [{ kind: "secret", ref_id: SCROLL, delta: -3 }] });
    H.check("bớt 3 khi chỉ có 2 bản chưa khảm ⇒ 400, câu lỗi nói CÒN 2 bản chưa khảm",
      out.status === 400 && /chỉ còn 2 bản chưa khảm/.test(out.body.error || ""), "status=" + out.status + " err=" + (out.body && out.body.error));
    list = secretsOf(await H.rpc("GetSecrets", [], p.ws));
    H.check("bớt quá ⇒ KHÔNG xoá bản nào, không xếp hàng pending nào",
      ofEquip(list, SCROLL).length === 3 && (await pendCount()) === pend0,
      "30106=" + ofEquip(list, SCROLL).length + " pending=" + (await pendCount()) + "/" + pend0);
    // Bớt 2: phải xoá lv1 (id 10) rồi lv5 (id 11), GIỮ bản đang khảm id 12.
    out = await bagApi({ reason: "J78 bớt 2 bí kíp", items: [{ kind: "secret", ref_id: SCROLL, delta: -2 }] });
    H.check("bớt 2 ⇒ 200 (queued)", out.status === 200 && out.body.mode === "queued", "status=" + out.status);
    const del2 = await waitPushes(p, "DeleteSecret", 2);
    H.check("bớt: online push DeleteSecret đúng 2 id, ưu tiên lv thấp (10 rồi 11)",
      del2.map((x) => Number((x.data || {}).secret)).sort().join(",") === "10,11",
      JSON.stringify(del2.map((x) => (x.data || {}).secret)));
    list = await waitSecrets(p, (l) => ofEquip(l, SCROLL).length === 1);
    const kept = ofEquip(list, SCROLL);
    H.check("bớt: KHÔNG xoá bản đang khảm — còn đúng id 12 (hero 10020, pos 1)",
      kept.length === 1 && Number(kept[0].id) === 12 && Number(kept[0].hero_id) === 10020 && Number(kept[0].pos) === 1,
      JSON.stringify(kept));
    led = await pg("SELECT kind, delta, source, before, after FROM ledger WHERE character_id = $1 AND kind = 'secret' ORDER BY id DESC LIMIT 1", [H.cid]);
    H.check("bớt online: ledger kind='secret' source='admin' delta=-2 (before 3 → after 1)",
      led.length === 1 && Number(led[0].delta) === -2 && led[0].source === "admin" &&
      Number(led[0].before) === 3 && Number(led[0].after) === 1, JSON.stringify(led[0]));

    // ===== (5) trần 1000 bản/lần + kind 'equip' không nhận bí kíp =====
    out = await bagApi({ reason: "J78 vượt trần", items: [{ kind: "secret", ref_id: SCROLL, delta: 1001 }] });
    H.check("trần: thêm 1001 bản ⇒ 400 (tối đa 1000/lần)", out.status === 400 && /1000/.test(out.body.error || ""),
      "err=" + (out.body && out.body.error));
    out = await bagApi({ reason: "J78 chọn sai loại", items: [{ kind: "equip", ref_id: SCROLL, delta: 1 }] });
    H.check("kind 'equip' KHÔNG còn nhận id bí kíp 30106 (không chọn nhầm được nữa)",
      out.status === 400 && /không có trong config/.test(out.body.error || ""), "err=" + (out.body && out.body.error));

    // ===== giao diện + ô chọn: kind mới "secret", tìm không dấu được 4 cuộn =====
    const ui = require("fs").readFileSync(path.join(__dirname, "../../admin/public/app.js"), "utf8");
    H.check("giao diện: ô Loại có \"Bí kíp Học viện\" (kind secret) — dùng đúng cơ chế chọn nhiều của #149",
      /\["secret", "Bí kíp Học viện"\]/.test(ui) && /chosen\.push/.test(ui));
    for (const q of ["tham y", "vien co", "ancient"]) {
      const cr = await H.api.get("/api/catalog?kind=secret&q=" + encodeURIComponent(q));
      H.check('ô chọn Bí kíp Học viện: tìm "' + q + '" ra cuộn EXP 30104-30107',
        cr.status === 200 && (cr.body.rows || []).some((x) => [30104, 30105, 30106, 30107].indexOf(x.id) >= 0),
        JSON.stringify((cr.body.rows || []).map((x) => x.id).slice(0, 6)));
    }

    // ===== (6) thư / giftcode: xác nhận đi giveRewards/grantEquip (đã đúng loại type 2) =====
    const fs = require("fs");
    const eventsSrc = fs.readFileSync(path.join(__dirname, "../../server/handlers/zz_events.js"), "utf8");
    const chargesSrc = fs.readFileSync(path.join(__dirname, "../../server/handlers/zzz_charges.js"), "utf8");
    const stateSrc = fs.readFileSync(path.join(__dirname, "../../server/state.js"), "utf8");
    // J112 đổi `grantEquip`: bí kíp (equip.type 2) VÀ ngọc (equip.type 3) CÙNG vào `misc.secrets`
    // (client đọc ngọc từ `gamePlayer.tactics`, `Tactic.getAllGems`). Câu kiểm cũ ghim nguyên văn
    // "=== 2) return addSecret" nên đỏ dù đường thưởng KHÔNG đứt (đã kiểm bằng WS: thư mang cả bí kíp
    // type 2 và ngọc type 3 đều về `GetSecrets`). Nay đọc đúng CÂU LỆNH định tuyến trong `grantEquip`
    // và đòi CẢ HAI type 2 + 3 cùng đi addSecret — sau này bỏ sót một type là đỏ thật.
    const eqBody = (stateSrc.match(/function grantEquip\(id, n\) \{([\s\S]*?)\n\}/) || [])[1] || "";
    const secretLine = eqBody.split("\n").find((l) => /return addSecret\(/.test(l)) || "";
    const secretTypes = [2, 3].filter((t) => new RegExp("===\\s*" + t + "\\b").test(secretLine));
    H.check("thư (ReadMessage) + giftcode (UseGiftBagCode) đi giveRewards/grantActive → grantEquip → addSecret (type 2 bí kíp + type 3 ngọc)",
      /S\.giveRewards\(/.test(eventsSrc) && /S\.grantActive\(/.test(chargesSrc) &&
      /function grantEquip\(id, n\)/.test(stateSrc) && secretTypes.join(",") === "2,3");

    await H.finish();
  } catch (e) {
    console.error("LỖI CHẠY TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { try { process.exit(1); } catch (e3) { /* */ } }
  }
})();
