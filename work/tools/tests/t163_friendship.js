// T163 — "DUYÊN SƯU TẬP KHÔNG CỘNG VÀO CHỈ SỐ" (bug #163).
// Luật (đọc từ client work/client/src/modules/friendship/FriendshipView.js:76-200, KHÔNG đoán):
//   · type 1 (bộ ninja): đủ MỌI hero trong `heros` ⇒ level = phẩm bậc THẤP NHẤT của bộ;
//   · type 2 (khung): mỗi item quality == 1 (khung VIP) ⇒ đạt khi vip_lv >= sell_price, còn lại đạt khi
//     số lượng trong túi > 0; đủ hết ⇒ level 1;
//   · hp/atk/mp/def/mp_def: v = base + (level-1)*inc; level > 10 ⇒ v*2; cộng dồn các nhóm; cri KHÔNG cộng;
//   · thưởng cộng vào MỌI ninja của CHỦ nhân vật (không cần ra trận).
// Cách chạy: MOCK_PORT=53734 PGDATABASE=ninja_test node work/tools/tests/t163_friendship.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const WSC = require(path.join(__dirname, "../ws_client"));

const H = new Harness({ schema: PORTS.schema("t163"), mockPort: PORTS.mockPort(163, "T163_MOCK_PORT") });
// Module server (state.js/dark_arena.js) tự kết nối Postgres: trỏ đúng DB test + schema của job.
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = H.pgoptions;
process.env.PGAPPNAME = "t163";

const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const QROW = {};
for (const r of CONF.hero_quality) QROW[r.hero_id + ":" + r.quality] = r;
const ITEM = {};
for (const r of CONF.item) ITEM[Number(r.id)] = r;
const pg = (text, params) => sql(text, params, H.schema);
const check = (name, ok, detail) => H.check(name, ok, detail);
const STATS = ["hp", "atk", "mp", "def", "mp_def"];

// Chỉ số GỐC của một ninja: hàng hero_quality + (lv-1)*inc (không equip, không bát môn).
function baseOf(id, lv, q) {
  const r = QROW[id + ":" + q] || QROW[id + ":1"];
  const n = lv - 1;
  return { hp: r.hp + n * r.hp_inc, atk: r.atk + n * r.atk_inc, def: r.def + n * r.def_inc,
    mp: r.mp + n * r.mp_inc, mp_def: r.mpdef + n * r.mpdef_inc };
}
// Bản độc lập của luật client — dùng làm "đáp án" cho test.
function wantBonus(heroes, items, vip) {
  const out = { hp: 0, atk: 0, mp: 0, def: 0, mp_def: 0 };
  for (const f of CONF.friendship) {
    const need = String(f.heros || "").split("/").filter(Boolean).map(Number);
    if (!need.length) continue;
    let level = 0;
    if (Number(f.type) === 1) {
      const qs = need.map((id) => Number((heroes[id] || {}).quality) || 0);
      if (qs.every((q) => q > 0)) level = Math.min.apply(null, qs);
    } else {
      let ok = true;
      for (const id of need) {
        const it = ITEM[id] || {};
        if (Number(it.quality) === 1) { if (vip < (Number(it.sell_price) || 0)) { ok = false; break; } }
        else if (!((items[id] || 0) > 0)) { ok = false; break; }
      }
      if (ok) level = 1;
    }
    if (level < 1) continue;
    for (const k of STATS) {
      const b = Number(f[k]) || 0;
      if (!b) continue;
      let v = b + (level - 1) * (Number(f[k + "_inc"]) || 0);
      if (level > 10) v *= 2;
      out[k] += v;
    }
  }
  return out;
}
const heroRec = (id, quality, lv) => ({ hero_id: id, lv: lv || 30, quality, equip_1: 0, equip_2: 0, equip_3: 0,
  equip_4: 0, equip_5: 0, equip_6: 0, bagate_level: 0 });

// Đặt lại ninja/túi/VIP trong DB (nguồn thật của Login), rồi đăng nhập lại từ đầu.
async function setData(cid, heroes, items, vip) {
  await pg("DELETE FROM character_heroes WHERE character_id=$1", [cid]);
  for (const h of heroes) {
    await pg("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1,$2,$3::jsonb)", [cid, h.hero_id, JSON.stringify(h)]);
  }
  await pg("DELETE FROM character_items WHERE character_id=$1", [cid]);
  for (const id of Object.keys(items || {})) {
    await pg("INSERT INTO character_items (character_id, item_id, amount) VALUES ($1,$2,$3)", [cid, Number(id), items[id]]);
  }
  await pg("UPDATE characters SET vip_lv=$2 WHERE id=$1", [cid, Number(vip) || 0]);
}
async function relogin(acc) {
  const c = await WSC.connect(H.mockPort, { defaultTimeoutMs: 8000 });
  const reply = await c.ask("Login", [acc.accountId, acc.sessionKey, 1]);
  await c.ask("PlayerInfo", []);
  await H.sleep(350); // gom các gói Hero của sendFullState
  const heroes = {};
  for (const p of c.packets) if (p.func_name === "Hero" && p.data && p.data.hero) heroes[Number(p.data.hero.hero_id)] = p.data.hero;
  c.close();
  await H.sleep(200);
  return { heroes, reply };
}
// Đối chiếu chỉ số ĐÃ ĐẨY với công thức gốc + duyên của chủ; trả về lỗi đầu tiên (hoặc null).
function verify(heroes, heroesWant, items, vip, label) {
  const want = wantBonus(heroesWant, items, vip);
  for (const id of Object.keys(heroesWant)) {
    const rec = heroesWant[id], got = heroes[Number(id)];
    if (!got) return label + ": thiếu push Hero " + id;
    const b = baseOf(Number(id), Number(rec.lv), Number(rec.quality));
    for (const k of STATS) {
      if (Number(got[k]) !== b[k] + want[k]) return label + ": ninja " + id + " " + k + "=" + got[k] + " cần " + (b[k] + want[k]) + " (gốc " + b[k] + " + duyên " + want[k] + ")";
    }
  }
  return null;
}

(async () => {
  await H.prepare();
  await H.startMock();
  const A = await H.playAs(1, "t163a");
  const cid = A.characterId;
  H.ws.close();
  await H.sleep(300);

  // (a) Đủ bộ Đội 7 (1001), bậc thấp nhất 3 ⇒ hp = 120 + 2*120 = 360 (+ nhóm khung VIP luôn đạt).
  const team = { 10020: heroRec(10020, 3), 10030: heroRec(10030, 5), 10040: heroRec(10040, 7) };
  await setData(cid, Object.keys(team).map((k) => team[k]), {}, 0);
  let r = await relogin(A);
  check("(a) đủ Đội 7 bậc 3 ⇒ chỉ số = gốc + duyên", verify(r.heroes, team, {}, 0, "(a)") === null,
    verify(r.heroes, team, {}, 0, "(a)") || ("hp=" + (r.heroes[10020] || {}).hp));
  check("(a) đúng số của bảng 1001: 120 + (3-1)*120 = 360, cộng khung VIP 200",
    (r.heroes[10020] || {}).hp === baseOf(10020, 30, 3).hp + 360 + 200, "hp=" + (r.heroes[10020] || {}).hp);

  // (b) Thành viên thấp nhất lên bậc 12 ⇒ level 12 > 10 ⇒ v gấp đôi: (120 + 11*120)*2 = 2880.
  const team12 = { 10020: heroRec(10020, 12), 10030: heroRec(10030, 12), 10040: heroRec(10040, 12) };
  await setData(cid, Object.keys(team12).map((k) => team12[k]), {}, 0);
  r = await relogin(A);
  check("(b) bậc 12 ⇒ duyên x2 (bảng 1001: 2880 máu)", verify(r.heroes, team12, {}, 0, "(b)") === null,
    verify(r.heroes, team12, {}, 0, "(b)") || ("hp=" + (r.heroes[10020] || {}).hp));
  check("(b) hp = gốc + 2880 + 200 (khung VIP)", (r.heroes[10020] || {}).hp === baseOf(10020, 30, 12).hp + 2880 + 200,
    "hp=" + (r.heroes[10020] || {}).hp);

  // (c) Thiếu một thành viên ⇒ nhóm 1001 không đạt, KHÔNG cộng.
  const missing = { 10020: heroRec(10020, 3), 10030: heroRec(10030, 5) };
  await setData(cid, Object.keys(missing).map((k) => missing[k]), {}, 0);
  r = await relogin(A);
  check("(c) thiếu 10040 ⇒ không cộng duyên Đội 7", verify(r.heroes, missing, {}, 0, "(c)") === null,
    verify(r.heroes, missing, {}, 0, "(c)") || ("hp=" + (r.heroes[10020] || {}).hp));

  // (d) Bộ duyên ĐỔI trong một phiên ⇒ MỘT chỗ chung (S.syncFriendship) đẩy lại Hero của MỌI ninja,
  //     hp tăng đúng. Đây đúng hàm index.js `finish` gọi sau mỗi lệnh thành công.
  const S = require(path.join(__dirname, "../../server/state"));
  const st = S.makeState();
  st.heroes = { 10020: heroRec(10020, 3), 10030: heroRec(10030, 5), 10040: heroRec(10040, 7) };
  st.items = {};
  st.attr.vip_lv = 0;
  st._friendSig = undefined;
  S.setState(st);
  S.syncFriendship(st);
  let p1 = st.takePushes();
  const before = (p1.find((p) => Number(p.data.hero.hero_id) === 10030) || { data: { hero: {} } }).data.hero.hp;
  st.heroes[10020].quality = 5; // thành viên thấp nhất lên bậc
  S.syncFriendship(st);
  const p2 = st.takePushes();
  const after = (p2.find((p) => Number(p.data.hero.hero_id) === 10030) || { data: { hero: {} } }).data.hero.hp;
  check("(d) lên bậc ⇒ push LẠI mọi ninja (3 gói Hero)", p2.length === 3 && new Set(p2.map((p) => Number(p.data.hero.hero_id))).size === 3, "n=" + p2.length);
  check("(d) hp tăng đúng (bậc 3→5: +240)", after === before + 240 && before > 0, "trước=" + before + " sau=" + after);
  S.syncFriendship(st);
  check("(d) bộ duyên không đổi ⇒ không đẩy lại", st.takePushes().length === 0);

  // (e) Nhóm KHUNG (type 2): có đủ item 30+40 ⇒ nhóm 2002 (+200 máu).
  const frameItems = { 30: 1, 40: 1 };
  await setData(cid, Object.keys(team).map((k) => team[k]), frameItems, 0);
  r = await relogin(A);
  check("(e) đủ khung 30+40 ⇒ cộng nhóm 2002", verify(r.heroes, team, frameItems, 0, "(e)") === null,
    verify(r.heroes, team, frameItems, 0, "(e)") || ("hp=" + (r.heroes[10020] || {}).hp));
  check("(e) nhóm khung cộng đúng 200 máu", (r.heroes[10020] || {}).hp === baseOf(10020, 30, 3).hp + 360 + 200 + 200,
    "hp=" + (r.heroes[10020] || {}).hp);
  // (e2) Khung VIP (quality 1): đạt theo vip_lv >= sell_price, không cần item trong túi.
  await setData(cid, Object.keys(team).map((k) => team[k]), {}, 16);
  r = await relogin(A);
  check("(e2) VIP 16 ⇒ nhóm khung VIP 21 (2007, +2500 máu)", verify(r.heroes, team, {}, 16, "(e2)") === null,
    verify(r.heroes, team, {}, 16, "(e2)") || ("hp=" + (r.heroes[10020] || {}).hp));

  // (f) Chỉ số ninja của NGƯỜI KHÁC (đường Lôi Đài loadLadder xếp hạng) phải dùng duyên của CHÍNH chủ
  //     ninja đó, không dùng nhân vật đang đăng nhập.
  const B = await H.playAs(1, "t163b");
  H.ws.close();
  await H.sleep(200);
  const bTeam = { 10020: heroRec(10020, 12), 10030: heroRec(10030, 12), 10040: heroRec(10040, 12) };
  await setData(B.characterId, Object.keys(bTeam).map((k) => bTeam[k]), {}, 0);
  await pg("UPDATE characters SET data = coalesce(data,'{}'::jsonb) || " +
    "'{\"misc\":{\"darkArena\":{\"rank\":150}},\"arena\":{\"dark_lineups\":{\"2\":[[10020,10030,10040]]}}}'::jsonb WHERE id=$1",
    [B.characterId]);
  // Nhân vật đang đăng nhập (A) có duyên KHÁC (bậc 3 ⇒ 360) — nếu code lấy nhầm `current` sẽ ra 360.
  await setData(cid, Object.keys(team).map((k) => team[k]), {}, 0);
  await relogin(A);
  await H.stopMock();
  await pg("DELETE FROM server_state WHERE server_id=$1 AND name=$2", [1, "dark_arena"]);

  const SNAPSEEN = [];
  const DA = require(path.join(__dirname, "../../server/dark_arena"));
  const orig = S.refreshStats;
  S.refreshStats = function (h, owner) {
    const out = orig(h, owner);
    SNAPSEEN.push({ id: Number(h.hero_id), hp: out && out.hp, owner });
    return out;
  };
  await DA.loadLadder(1);
  S.refreshStats = orig;
  const ownerOk = SNAPSEEN.length >= 3 && SNAPSEEN.every((x) => x.owner && x.owner.heroes &&
    Number((x.owner.heroes[10020] || {}).quality) === 12 && Number(x.owner.attr.vip_lv) === 0);
  check("(f) xếp hạng Lôi Đài tính bằng dữ liệu của CHỦ ninja (bậc 12, VIP 0)", ownerOk,
    "n=" + SNAPSEEN.length + " first=" + JSON.stringify(SNAPSEEN[0] && { q: (SNAPSEEN[0].owner.heroes[10020] || {}).quality, vip: SNAPSEEN[0].owner.attr.vip_lv }));
  const bWant = wantBonus(bTeam, {}, 0);
  const bad = SNAPSEEN.filter((x) => x.hp !== baseOf(x.id, 30, 12).hp + bWant.hp);
  check("(f) hp của ninja B = gốc + duyên của B (2880+200), không phải duyên của A (360+200)",
    SNAPSEEN.length >= 3 && bad.length === 0 && bWant.hp === 3080,
    "sai=" + bad.map((x) => x.id + ":" + x.hp).join(",") + " want=" + bWant.hp);

  await H.finish();
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
