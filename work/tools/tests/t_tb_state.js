// Tranh Bá — trạng thái ninja GIỮ QUA CÁC ĐỢT của một lượt (luật người dùng chốt 13/11):
// hp/nộ còn lại của ninja nhà mình (hero_info) và lính cho thuê (hire_info); ninja hp 0 = chết luôn
// (BeforeNinjaFight chặn); địch đợt thua giữ máu/nộ (npc_info); Bắt đầu lại / giảm độ khó ⇒ xoá sạch;
// càn quét không đổi hero_info/hire_info; dữ liệu rác không làm crash.
//   MOCK_PORT=58600 PGDATABASE=ninja_test node work/tools/tests/t_tb_state.js
// (schema riêng PORTS.schema("t_tb_state"), tự tạo + migrate; handler gọi trực tiếp như t_tb2_hard.)
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.TBS_SCHEMA || PORTS.schema("t_tb_state");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { sql } = require("../t7b_harness");
const S = require(path.join(__dirname, "../../server/state"));
const GH = require(path.join(__dirname, "../../server/golden_hour"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const isErr = (r) => !!(r && r.error);
const P = (s) => (s === "" || s === undefined || s === null ? s : JSON.parse(s));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(__dirname, "../../server/db/migrate.js")], { env: process.env, stdio: "pipe" });
  GH.bonusDrops = () => [[]];

  const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
  global.__player = S.attr;
  S.attr.team_lv = 60;
  handlers.DailyInfo([]);

  const fresh = () => { delete S.misc.ninja; S.misc.dayCounts = {}; };
  const info = () => handlers.NinjaFightInfo([]).ninjaFight;
  const waves = () => handlers.NinjaFightInfo([]).fightWaves;
  const begin = (heroOwn) => handlers.BeforeNinjaFight([heroOwn || {}, ""]);
  const fight = (heroOwn) => { const bf = begin(heroOwn); if (!bf || !bf.sign) throw new Error("BF không có sign: " + JSON.stringify(bf)); return bf.sign; };
  const after = (sign, win, hero, npc, hire) => handlers.AfterNinjaFight([sign, win, hero, npc, hire]);
  const H = (id, hp, power) => ({ id, hp, power });

  // ---- (a)(b)(c)(d): một lượt xuyên các đợt
  fresh();
  let s = fight({});
  let r = after(s, 1, { 10010: H(10010, 500, 30), 10020: H(10020, 0, 0) }, {}, {});
  check(!isErr(r), "a: thắng đợt 1 không lỗi");
  let hi = P(info().hero_info);
  check(hi && Object.keys(hi).length === 2 && eq(hi[10010], H(10010, 500, 30)) && eq(hi[10020], H(10020, 0, 0)),
    "a: hero_info sau đợt 1 = 2 mục đúng (10010 hp500/p30, 10020 hp0)");

  s = fight({});
  r = after(s, 1, { 10010: H(10010, 300, 20) }, {}, {});
  hi = P(info().hero_info);
  check(hi[10010] && hi[10010].hp === 300 && hi[10010].power === 20, "b: đợt 2 chỉ đưa 10010 hp300 ⇒ 10010 = 300");
  check(hi[10020] && hi[10020].hp === 0, "b: 10020 (không ra trận) giữ hp 0");

  // (c) đợt 3: 10020 hp 0 không ra trận được; 10010 ra được
  const bad = begin({ 10020: H(10020, 0, 0) });
  check(isErr(bad), "c: BeforeNinjaFight với 10020 (hp 0) ⇒ lỗi");
  const okBf = begin({ 10010: H(10010, 300, 20) });
  check(!isErr(okBf) && !!okBf.sign, "c: BeforeNinjaFight với 10010 (hp 300) ⇒ ok");
  // (d) thua đợt 3 với npc_obj ⇒ npc_info đợt 3 đúng
  const npc = { 20001: H(20001, 111, 7), 20002: H(20002, 0, 3) };
  r = after(okBf.sign, 0, {}, npc, {});
  let w3 = waves().find((w) => Number(w.wave) === 3) || {};
  check(eq(P(w3.npc_info), { 20001: H(20001, 111, 7), 20002: H(20002, 0, 3) }), "d: thua đợt 3 ⇒ npc_info parse đúng");
  check(waves().find((w) => Number(w.wave) === 3).is_win === 0, "d: thua đợt 3 ⇒ is_win vẫn 0");
  s = fight({});
  r = after(s, 1, {}, {}, {});
  w3 = waves().find((w) => Number(w.wave) === 3) || {};
  check(w3.npc_info === "" && w3.is_win === 1, "d: thắng lại đợt 3 ⇒ npc_info \"\"");

  // ---- (e) hire_obj có, hero_obj rỗng ⇒ hero_info "{}" (không phải "")
  fresh();
  s = fight({});
  after(s, 1, {}, {}, { 10030: H(10030, 100, 5) });
  check(info().hero_info === "{}", "e: hire có, hero rỗng ⇒ hero_info === \"{}\"");
  hi = P(info().hire_info);
  check(hi && eq(hi[10030], H(10030, 100, 5)), "e: hire_info có 10030 đúng");

  // ---- (f) Bắt đầu lại ⇒ xoá sạch
  fresh();
  s = fight({});
  after(s, 1, { 10010: H(10010, 50, 1) }, {}, { 10030: H(10030, 9, 9) });
  s = fight({});
  after(s, 0, {}, { 20001: H(20001, 1, 1) }, {});
  S.misc.dayCounts = {};
  r = handlers.ResetNinjaFight([1]);
  check(!isErr(r), "f: ResetNinjaFight [1] ok");
  check(r.ninjaFight.hero_info === "" && r.ninjaFight.hire_info === "", "f: sau reset hero_info/hire_info là \"\"");
  check(waves().every((w) => w.npc_info === ""), "f: sau reset npc_info mọi đợt là \"\"");

  // ---- (g) càn quét không đổi hero_info/hire_info (cần đã thông quan độ khó hiện tại + thẻ càn quét)
  fresh();
  s = fight({});
  after(s, 1, { 10010: H(10010, 77, 3) }, {}, { 10030: H(10030, 4, 2) });
  const hiBefore = info().hero_info;
  const hireBefore = info().hire_info;
  S.misc.ninja.cleared = { 1: 1 };
  S.items[40010] = 5;
  const sw = handlers.SweepNinja([]);
  check(!isErr(sw), "g: SweepNinja ok");
  check(info().hero_info === hiBefore && info().hire_info === hireBefore, "g: SweepNinja không đổi hero_info/hire_info");

  // ---- (h) dữ liệu rác: không crash, mục hỏng bị lọc
  fresh();
  let threw = null;
  try {
    s = fight("abc");
    after(s, 1, "abc", "abc", "abc");
    check(info().hero_info === "" && info().hire_info === "", "h: hero/hire = \"abc\" ⇒ bỏ qua, hero_info/hire_info \"\"");
    s = fight({});
    after(s, 1, {
      a: { id: 10010, hp: -5, power: 1 },   // hp âm ⇒ bỏ
      b: { hp: 10, power: 3 },               // thiếu id ⇒ bỏ
      c: "x",                                // không phải object ⇒ bỏ
      d: { id: 10040, hp: 12.7, power: 4.9 }, // làm tròn xuống
    }, {}, {});
    hi = P(info().hero_info);
    check(Object.keys(hi).length === 1 && eq(hi[10040], H(10040, 12, 4)), "h: lọc rác ⇒ chỉ còn 10040 hp12/p4");
    s = fight({});
    after(s, 0, {}, "abc", {});
    w3 = waves().find((w) => w.wave === waves()[waves().length - 1].wave);
    check(!!w3 && w3.npc_info === "", "h: npc rác khi thua (sau lọc rỗng) ⇒ npc_info \"\" (không crash)");
    s = fight({});
    after(s, 0, {}, {}, {});
    w3 = waves()[waves().length - 1];
    check(w3.npc_info === "", "h: thua với npc_obj rỗng ⇒ npc_info \"\" (không phải \"{}\")");
  } catch (e) { threw = e; }
  check(!threw, "h: không ném lỗi khi dữ liệu rác" + (threw ? " (" + threw.message + ")" : ""));

  console.log(fails === 0 ? "KẾT QUẢ: PASS (0 FAIL)" : "KẾT QUẢ: FAIL " + fails);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error("t_tb_state lỗi: " + ((e && e.stack) || e)); process.exit(1); });
