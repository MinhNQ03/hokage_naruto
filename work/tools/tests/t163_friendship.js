// T163 — "DUYÊN SƯU TẬP KHÔNG CỘNG VÀO CHỈ SỐ" (bug #163).
// Luật (đọc từ client work/client/src/modules/friendship/FriendshipView.js:76-200, KHÔNG đoán):
//   · type 1 (bộ ninja): đủ MỌI hero trong `heros` ⇒ level = phẩm bậc THẤP NHẤT của bộ;
//   · type 2 (khung): mỗi item quality == 1 (khung VIP) ⇒ đạt khi vip_lv >= sell_price, còn lại đạt khi
//     số lượng trong túi > 0; đủ hết ⇒ level 1;
//   · hp/atk/mp/def/mp_def: v = base + (level-1)*inc; level > 10 ⇒ v*2; cộng dồn các nhóm; cri KHÔNG cộng;
//   · thưởng cộng vào MỌI ninja của CHỦ nhân vật (không cần ra trận) — chỉ số của NGƯỜI KHÁC phải tính
//     bằng duyên của CHÍNH họ, NPC thì KHÔNG bao giờ có duyên.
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
const MAXQ = {};
for (const r of CONF.hero_quality) MAXQ[r.hero_id] = Math.max(MAXQ[r.hero_id] || 0, Number(r.quality));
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
// Đăng nhập và GIỮ kết nối (cho các bước cần lệnh tiếp theo).
async function openAs(acc) {
  const c = await WSC.connect(H.mockPort, { defaultTimeoutMs: 8000 });
  await c.ask("Login", [acc.accountId, acc.sessionKey, 1]);
  await c.ask("PlayerInfo", []);
  await H.sleep(350); // gom các gói Hero của sendFullState
  return c;
}
function heroesFrom(c) {
  const heroes = {};
  for (const p of c.packets) if (p.func_name === "Hero" && p.data && p.data.hero) heroes[Number(p.data.hero.hero_id)] = p.data.hero;
  return heroes;
}
async function relogin(acc) {
  const c = await openAs(acc);
  const heroes = heroesFrom(c);
  c.close();
  await H.sleep(200);
  return { heroes };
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

  // (h) BẢN GHI ninja (RAM + đúng JSON ghi vào `character_heroes.data`) TUYỆT ĐỐI không chứa duyên —
  //     chỉ bản sao ĐẨY cho client mới có. (Bản sửa cũ ghi duyên vào bản ghi ⇒ t15e_hero_persist đỏ.)
  const persist = require(path.join(__dirname, "../../server/db/persist"));
  const stH = S.makeState();
  stH.heroes = { 10020: heroRec(10020, 12), 10030: heroRec(10030, 12), 10040: heroRec(10040, 12) };
  stH.items = {};
  stH.attr.vip_lv = 0;
  stH._friendSig = undefined;
  S.setState(stH);
  const pushed = (S.syncFriendship(stH), stH.takePushes());
  const hWant = wantBonus({ 10020: { quality: 12 }, 10030: { quality: 12 }, 10040: { quality: 12 } }, {}, 0);
  const pushedHp = (pushed.find((p) => Number(p.data.hero.hero_id) === 10020) || { data: { hero: {} } }).data.hero.hp;
  check("(h) bản ĐẨY cho client CÓ duyên (gốc + " + hWant.hp + ")",
    pushedHp === baseOf(10020, 30, 12).hp + hWant.hp, "hp=" + pushedHp);
  check("(h) bản ghi ninja trong RAM KHÔNG có duyên", stH.heroes[10020].hp === baseOf(10020, 30, 12).hp,
    "hp=" + stH.heroes[10020].hp);
  const cap = persist.capture(stH);
  const rowHp = (JSON.parse(cap.heroes[10020] || "{}") || {}).hp;
  check("(h) JSON ghi vào character_heroes KHÔNG có duyên", Number(rowHp) === baseOf(10020, 30, 12).hp,
    "hp=" + rowHp);

  // (g) NPC (npcHero/npcHeroQ → newHero → refreshStats) KHÔNG bao giờ nhận duyên của người đang đăng nhập.
  const stG = S.makeState();
  stG.heroes = { 10020: heroRec(10020, 12), 10030: heroRec(10030, 12), 10040: heroRec(10040, 12) };
  stG.items = {};
  stG.attr.vip_lv = 0;
  S.setState(stG);
  check("(g) đang đăng nhập có duyên (2880+200 máu)", S.friendshipBonus(stG).hp === 3080,
    "hp=" + S.friendshipBonus(stG).hp);
  const npc = S.npcHeroQ(10020, 30, 12);
  check("(g) NPC đấu trường (npcHeroQ) KHÔNG nhận duyên", npc.hp === baseOf(10020, 30, 12).hp,
    "npc=" + npc.hp + " cần " + baseOf(10020, 30, 12).hp);
  const npc2 = S.npcHero(10030, 30);
  const b2 = baseOf(10030, 30, MAXQ[10030]);
  check("(g) NPC thường (npcHero) KHÔNG nhận duyên", npc2.hp === b2.hp && npc2.def === b2.def,
    "npc=" + npc2.hp + "/" + npc2.def + " cần " + b2.hp + "/" + b2.def);
  const plain = { hp: 100, atk: 1, mp: 2, def: 3, mp_def: 4 };
  check("(g) withFriendship không có chủ ⇒ giữ nguyên", S.withFriendship(plain, undefined).hp === 100);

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

  // (i) ĐỘI THỦ của NGƯỜI KHÁC (Đấu trường: PlayerArenaInfo / thẻ đội thủ) mang duyên của CHÍNH HỌ,
  //     không phải của nhân vật đang xem (A). B bậc 12 (3080) vs A bậc 3 (560) ⇒ lấy nhầm là thấy ngay.
  const B = await H.playAs(1, "t163b");
  const bid = B.characterId;
  H.ws.close();
  await H.sleep(200);
  const bTeam = { 10020: heroRec(10020, 12), 10030: heroRec(10030, 12), 10040: heroRec(10040, 12) };
  await setData(bid, Object.keys(bTeam).map((k) => bTeam[k]), {}, 0);
  const bc = await openAs(B);
  await bc.ask("ArenaInfo", []);    // enter(): bốc hạng + saveMyCard ⇒ thẻ đội thủ của B
  await H.sleep(200);
  bc.close();
  await H.sleep(200);
  const teamA = { 10020: heroRec(10020, 3), 10030: heroRec(10030, 5), 10040: heroRec(10040, 7) };
  await setData(cid, Object.keys(teamA).map((k) => teamA[k]), {}, 0);
  const ac = await openAs(A);
  const info = await ac.ask("PlayerArenaInfo", [bid]);
  ac.close();
  await H.sleep(200);
  let foe = [];
  const raw = (info && (info.def_heros || (info.data || {}).def_heros)) || "[]";
  try { foe = JSON.parse(raw); } catch (e) { foe = []; }
  const foeH = foe.find((h) => Number(h.hero_id) === 10020) || {};
  const bWant = wantBonus(bTeam, {}, 0);
  const aWant = wantBonus(teamA, {}, 0);
  check("(i) xem đội thủ B thấy đủ 3 ninja", foe.length === 3, "n=" + foe.length + " data=" + JSON.stringify(info).slice(0, 200));
  check("(i) hp ninja B = gốc + duyên của B (" + bWant.hp + "), không phải duyên của A (" + aWant.hp + ")",
    Number(foeH.hp) === baseOf(10020, 30, 12).hp + bWant.hp && bWant.hp !== aWant.hp,
    "hp=" + foeH.hp + " cần " + (baseOf(10020, 30, 12).hp + bWant.hp));

  // (j) #163b: GetHeros / Hero (màn thông tin ninja) trả CÙNG hp có duyên như login push; ninja ngoài nhóm giữ gốc.
  const inGroup = new Set(CONF.friendship.flatMap((f) => String(f.heros || "").split("/").filter(Boolean).map(Number)));
  const loner = Object.keys(QROW).map((k) => Number(k.split(":")[0])).find((id) => !inGroup.has(id));
  const jTeam = Object.assign({}, team, { [loner]: heroRec(loner, 3) });
  await setData(cid, Object.keys(jTeam).map((k) => jTeam[k]), {}, 0);
  const jc = await openAs(A);
  const gh = await jc.ask("GetHeros", []);
  const hv = await jc.ask("Hero", [10020]);
  const lv = await jc.ask("Hero", [loner]);
  jc.close();
  await H.sleep(200);
  const jWant = baseOf(10020, 30, 3).hp + wantBonus(jTeam, {}, 0).hp;
  const ghHeros = (gh && gh.data && gh.data.heros) || {};
  check("(j) GetHeros: hp ninja nhóm = gốc + duyên (" + jWant + ")", Number((ghHeros[10020] || {}).hp) === jWant,
    "hp=" + (ghHeros[10020] || {}).hp);
  check("(j) Hero: hp ninja nhóm = gốc + duyên (" + jWant + ")", Number(((hv && hv.data && hv.data.hero) || {}).hp) === jWant,
    "hp=" + ((hv && hv.data && hv.data.hero) || {}).hp);
  // Ninja ngoài nhóm: GetHeros/Hero phải bằng đúng bản login push (cùng một đường tính, không cộng thêm).
  const lp = (await relogin(A)).heroes[loner] || {};
  const lvHero = (lv && lv.data && lv.data.hero) || {};
  check("(j) ninja ngoài nhóm (" + loner + "): Hero = login push", Number(lvHero.hp) === Number(lp.hp) && Number(lp.hp) > 0,
    "Hero=" + lvHero.hp + " login=" + lp.hp);
  check("(j) ninja ngoài nhóm (" + loner + "): GetHeros = login push", Number((ghHeros[loner] || {}).hp) === Number(lp.hp),
    "GetHeros=" + (ghHeros[loner] || {}).hp + " login=" + lp.hp);

  await H.stopMock();
  await H.finish();
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
