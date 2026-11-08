// T50 — admin "Thêm / bớt đồ" loại Ngọc (đá) (equip.type = 3) phải vào `misc.secrets` (màn Ngọc đọc
// gamePlayer.tactics), KHÔNG vào character_equips. Ca: offline thêm; online thêm (push Secret);
// bớt không xoá viên đang khảm; kind gem từ chối id không phải ngọc; kind equip + id ngọc tự chuyển.
// Chạy: MOCK_PORT=46000 PGDATABASE=ninja_test node work/tools/tests/t50_admin_gem.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t50gem", process.env.T50_SCHEMA),
  mockPort: PORTS.mockPort(10, "T50_MOCK_PORT"),
  adminPort: PORTS.adminPort(10, "T50_ADMIN_PORT"),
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


const GEM = 40105;
const gemsOf = (l) => ofEquip(l, GEM);
(async () => {
  let p = null;
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();
    p = await H.playAs(1, "t50gem");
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
      if (!login.data || !login.data.player_id) throw new Error("Login lỗi");
      await H.rpc("PlayerInfo", [], ws);
      p.ws = ws;
    };
    const equipRow = async () => (await pg("SELECT amount FROM character_equips WHERE character_id = $1 AND equip_id = $2", [H.cid, GEM])).length;

    // (a) OFFLINE thêm 3 viên
    H.check("nhân vật offline", await offline());
    await setDbSecrets([], 1);
    let out = await bagApi({ reason: "T50 offline", items: [{ kind: "gem", ref_id: GEM, delta: 3 }] });
    H.check("(a) offline thêm 3 ngọc kind gem ⇒ 200 on-login", out.status === 200 && out.body.mode === "on-login", JSON.stringify(out.body).slice(0, 200));
    let db = await dbSecrets();
    H.check("(a) misc.secrets có 3 dòng equip_id 40105 pos 0 hero_id 0",
      gemsOf(db.list).length === 3 && gemsOf(db.list).every((x) => Number(x.pos) === 0 && Number(x.hero_id) === 0), JSON.stringify(db.list));
    H.check("(a) character_equips KHÔNG có 40105", (await equipRow()) === 0);
    await relogin();
    let list = secretsOf(await H.rpc("GetSecrets", [], p.ws));
    H.check("(a) đăng nhập lại: GetSecrets thấy 3 ngọc", gemsOf(list).length === 3, "n=" + gemsOf(list).length);

    // (b) ONLINE thêm 2 viên (đường admin_notify)
    out = await bagApi({ reason: "T50 online", items: [{ kind: "gem", ref_id: GEM, delta: 2 }] });
    H.check("(b) online thêm 2 ⇒ 200 queued", out.status === 200 && out.body.mode === "queued", JSON.stringify(out.body).slice(0, 200));
    const pushes = await waitPushes(p, "Secret", 2);
    H.check("(b) nhận push Secret cho ngọc 40105", pushes.filter((x) => Number(((x.data || {}).secret || {}).equip_id) === GEM).length === 2, "push=" + pushes.length);
    list = await waitSecrets(p, (l) => gemsOf(l).length === 5);
    H.check("(b) misc.secrets tăng lên 5", gemsOf(list).length === 5, "n=" + gemsOf(list).length);
    H.check("(b) vẫn không có dòng character_equips", (await equipRow()) === 0);

    // (c) bớt: có 1 viên đang khảm
    H.check("nhân vật offline", await offline());
    await setDbSecrets([sec(10, GEM, 1), sec(11, GEM, 1), sec(12, GEM, 2, { status: 1, pos: 101, hero_id: 10020 })], 13);
    await relogin();
    out = await bagApi({ reason: "T50 bớt quá", items: [{ kind: "gem", ref_id: GEM, delta: -3 }] });
    H.check("(c) bớt 3 khi chỉ 2 chưa khảm ⇒ 400", out.status === 400 && /chỉ còn 2 bản chưa khảm/.test(out.body.error || ""), JSON.stringify(out.body));
    out = await bagApi({ reason: "T50 bớt 1", items: [{ kind: "gem", ref_id: GEM, delta: -1 }] });
    H.check("(c) bớt 1 ⇒ 200", out.status === 200, JSON.stringify(out.body).slice(0, 200));
    list = await waitSecrets(p, (l) => gemsOf(l).length === 2);
    H.check("(c) còn 2 viên, viên đang khảm id 12 vẫn còn", gemsOf(list).length === 2 && gemsOf(list).some((x) => Number(x.id) === 12 && Number(x.hero_id) === 10020), JSON.stringify(gemsOf(list)));

    // (d) kind gem với bí kíp 30102
    out = await bagApi({ reason: "T50 sai", items: [{ kind: "gem", ref_id: 30102, delta: 1 }] });
    H.check("(d) kind gem + id bí kíp 30102 ⇒ 400 từ chối", out.status === 400 && /không có trong config/.test(out.body.error || ""), JSON.stringify(out.body));
    // kind equip + id ngọc ⇒ tự chuyển sang đường ngọc
    out = await bagApi({ reason: "T50 equip", items: [{ kind: "equip", ref_id: GEM, delta: 1 }] });
    list = await waitSecrets(p, (l) => gemsOf(l).length === 3);
    H.check("kind equip + id ngọc ⇒ tự đi đường ngọc (misc.secrets 3, không có túi)", out.status === 200 && gemsOf(list).length === 3 && (await equipRow()) === 0, JSON.stringify(out.body).slice(0, 150));
    // catalog
    const cg = await H.api.get("/api/catalog?kind=gem&limit=100");
    H.check("catalog kind=gem: 30 dòng toàn 401xx/402xx/403xx, nhãn Ngọc (đá)", cg.status === 200 && cg.body.total === 30 && cg.body.rows.every((x) => x.id >= 40101 && x.id <= 40310) && cg.body.label === "Ngọc (đá)", JSON.stringify(cg.body).slice(0, 150));
    const ce = await H.api.get("/api/catalog?kind=equip&q=40105");
    H.check("catalog kind=equip không còn liệt kê ngọc", ce.status === 200 && !(ce.body.rows || []).some((x) => x.id === GEM));
    const ui = require("fs").readFileSync(path.join(__dirname, "../../admin/public/app.js"), "utf8");
    H.check("giao diện: ô Loại có \"Ngọc (đá)\"", /\["gem", "Ngọc \(đá\)"\]/.test(ui));
    await H.finish();
  } catch (e) {
    console.error("LỖI CHẠY TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { try { process.exit(1); } catch (e3) { /* */ } }
  }
})();
