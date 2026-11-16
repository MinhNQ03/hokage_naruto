'use strict';
// J201/J234d/J238 — d5 giữ mốc legacy cố định (52000→88000 mặc định), d4 giữ P×r(w).
// Cấp/phẩm chọn theo max(legacy, depth target, sàn cũ), trong trần myQ+2/teamLv+10.
// npc_mul chỉ bù DEPTH target vượt lực chiến trần, không bù legacy (docs/game_spec/tranh_ba.md §J238).
// Vì vậy mốc legacy/sàn cũ không còn là sàn lực chiến tuyệt đối khi vượt trần; kiểm cả lực chiến
// hiệu dụng, sàn đã kẹp, giới hạn trên và trần cấp/phẩm. d1-d3 vẫn giữ công thức cũ.
// P = tổng lực chiến 5 ninja mạnh nhất (hero_snapshot, có trang bị/bí kíp/ngọc).
// (Schema riêng `PORTS.schema("t199")`, tự tạo + migrate; MOCK_PORT chỉ để không đụng cổng job khác.)
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.T199_SCHEMA || PORTS.schema("t199");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { sql } = require("../t7b_harness");
const S = require("../../server/state");
const SNAP = require("../../server/hero_snapshot");
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const GH = require("../../server/golden_hour");

let fails = 0;
let MUTE = false;
const check = (ok, msg) => { if (MUTE) return; console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const APPLE = 10040;
const APPLE_BOX = 990001;

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(__dirname, "../../server/db/migrate.js")], { env: process.env, stdio: "pipe" });

  // Giờ Vàng tắt hẳn: mọi phép kiểm dưới đây là SỐ TUYỆT ĐỐI (Mật Quyển/đợt).
  GH.bonusDrops = () => [[]];

  const TUNE = require("../../server/tunables");
  TUNE.DEFS["ninja_hard.d5_specials"].def = 0;   // T272: test này kiểm thuật toán lực chiến/đội CŨ; bí/key Ác Mộng có t272 riêng
  TUNE.DEFS["ninja_hard.tier_mode"].def = 0;   // 15/11: các phép kiểm dưới là mô hình trần cấp/phẩm CŨ (J238); mô hình leo theo đợt = mục F cuối file
  // reload() với bảng rỗng ⇒ mọi khoá về ĐÚNG default trong code (schema này có thể còn dòng cũ).
  await TUNE.reload({ query: async () => ({ rows: [] }) });

  const handlers = require("../../server/rpc_handlers").loadHandlers();
  global.__player = S.attr;

  // ---------------------------------------------------------------------------------------------
  // Hồ sơ người chơi: 5 ninja + (tuỳ chọn) trang bị 20001-20006 + bí kíp/ngọc (S.misc.secrets) —
  // cùng kiểu dựng như work/tools/tests/t45_cases.js gearTeam.
  const BOOKS = [30101, 30102, 30103, 30104];
  const GEMS = [40101, 40102, 40103];
  const buildProfile = (lv, q, gear, heavy) => {
    for (const k of Object.keys(S.heroes)) delete S.heroes[k];
    S.misc.secrets = [];
    S.attr.team_lv = lv;
    const pool = Object.keys(S.heroQualities).map(Number)
      .filter((id) => (S.heroQualities[id] || []).some((x) => Number(x) >= q)).slice(0, 5);
    const bl = heavy ? 20 : 5;   // heavy: bí kíp/ngọc full cấp để P vượt SÀN d4 (kiểm d4 còn theo P)
    let sid = 1;
    for (const id of pool) {
      const h = S.newHero(id, lv, q);
      if (gear) {
        for (let e = 1; e <= 6; e += 1) h["equip_" + e] = 20000 + e;
        S.refreshStats(h);
        const hb = heavy ? [30601, 30602, 30603, 30604, 30605, 30606] : BOOKS;
        const hg = heavy ? [40110, 40210, 40310] : GEMS;
        for (let p = 1; p <= hb.length; p += 1) S.misc.secrets.push({ id: sid++, equip_id: hb[p - 1], lv: bl, exp: 0, pos: p, status: 1, hero_id: id });
        for (let p = 0; p < hg.length; p += 1) S.misc.secrets.push({ id: sid++, equip_id: hg[p], lv: bl, exp: 0, pos: 101 + p, status: 1, hero_id: id });
      }
      S.heroes[id] = h;
    }
    return pool.length;
  };
  // P đúng như server dùng: tổng lực chiến 5 ninja mạnh nhất (hero_snapshot), có trang bị/bí kíp/ngọc.
  const playerPower = () => SNAP.snapshotTeam(Object.values(S.heroes), S.misc.secrets || [], S.getState())
    .map((h) => SNAP.heroPower(h)).sort((a, b) => b - a).slice(0, 5).reduce((s, p) => s + p, 0);
  const enemyPower = (ids, lv, q) => ids.reduce((s, id) => s + S.heroPower(S.npcHeroQ(id, lv, q)), 0);
  // Đội địch server trả cho (độ khó d, đợt w) qua ĐÚNG đường client đi: NinjaFightInfo.fightWaves.
  const lineup = (d, w) => {
    const keep = S.misc.ninja;
    S.misc.ninja = { difficult: d, cleared: {}, waves: [{ wave: w, is_win: 0, has_pick: 0, npc_info: "" }], hero_info: {}, hire_info: {} };
    const f = (handlers.NinjaFightInfo([]).fightWaves || [])[0] || {};
    S.misc.ninja = keep;
    const ids = String(f.npc || "").split(",").filter(Boolean).map(Number);
    const lv = Number(f.npc_lv) || 1, q = Number(f.npc_quality) || 1;
    const raw = enemyPower(ids, lv, q), mul = f.npc_mul === undefined ? 1 : Number(f.npc_mul);
    const e = { lv, q, ids, raw, mul, power: raw * mul };
    if (d >= 4) {
      const old = oldWay(ids, d, w, S.attr.team_lv, myQ());
      const old5 = oldWay(ids, 5, w, S.attr.team_lv, myQ());
      const capLv = Math.min(270, Number(S.attr.team_lv) + 10);
      const capQ = Math.min(topQOf(ids), myQ() + 2);
      const floor = enemyPower(ids, Math.min(capLv, d === 4 ? Math.min(old.lv, old5.lv) : old.lv),
        Math.min(capQ, d === 4 ? Math.min(old.q, old5.q) : old.q));
      const ceiling = enemyPower(ids, capLv, capQ);
      const t = (w - 1) / 14, fixed = Number(TUNE.get("ninja_hard.d5_power_start"))
        * Math.pow(Number(TUNE.get("ninja_hard.d5_power_end")) / Number(TUNE.get("ninja_hard.d5_power_start")), t);
      const legacy = d === 5 ? fixed : Math.min(fixed, playerPower() * (Number(TUNE.get("ninja_hard.d4_ratio_start"))
        + (Number(TUNE.get("ninja_hard.d4_ratio_end")) - Number(TUNE.get("ninja_hard.d4_ratio_start"))) * t));
      const cfg = (key) => Number(TUNE.get("ninja_hard." + key));
      const powers = cfg("depth_pmode") === 1 ? Object.values(S.heroes).map((h) => S.heroPower(h))
        : SNAP.snapshotTeam(Object.values(S.heroes), S.misc.secrets || [], S.getState()).map((h) => SNAP.heroPower(h));
      const depth = powers.sort((a, b) => b - a).slice(0, cfg("depth_n")).reduce((a, b) => a + b, 0);
      const k = Math.max(cfg("k_min"), Math.min(cfg("k_max"), Number((S.misc.ninjaHard || {})["k" + d]) || 1));
      const target = depth * (cfg("d" + d + "_depth_ratio_start")
        + (cfg("d" + d + "_depth_ratio_end") - cfg("d" + d + "_depth_ratio_start")) * t) * k;
      const expectedMul = target > ceiling ? Math.min(cfg("mul_max"), Math.max(1, Math.round(target / ceiling * 100) / 100)) : 1;
      const base = Math.max(floor, Math.min(ceiling, Math.max(legacy, target)));
      Object.assign(e, { capLv, capQ, floor, ceiling, legacy, target, expectedMul,
        lower: base * expectedMul, upper: Math.min(ceiling, base * 1.15) * expectedMul });
      check(lv <= capLv && q <= capQ && validQ(ids, q), "J238 d" + d + " w" + w + ": cấp≤" + capLv + ", phẩm≤" + capQ + " (" + lv + "/" + q + ")");
      check(Number.isFinite(mul) && mul >= 1 && Math.abs(mul - expectedMul) < 1e-9
        && e.power >= e.lower * 0.995 && e.power <= e.upper * 1.005,
      "J234d d" + d + " w" + w + ": lực chiến hiệu dụng " + Math.round(e.power) + " trong [" + Math.round(e.lower * 0.995)
        + "," + Math.round(e.upper * 1.005) + "] (raw " + raw + ", mul " + mul + "/" + expectedMul + ")");
    }
    return e;
  };
  const rowOf = (d, w) => CONF.ninja_npc.find((x) => Number(x.difficult) === d && Number(x.wave) === w) || {};
  const dRow = (d, w) => {   // dòng ninja_npc mà npcLineup dùng (d4/d5 = dòng d3 cùng đợt)
    const base = rowOf(Math.min(3, d), w);
    const lvAdd = d === 4 ? TUNE.get("ninja_hard.d4_lv") : d === 5 ? TUNE.get("ninja_hard.d5_lv") : 0;
    const qAdd = d === 4 ? TUNE.get("ninja_hard.d4_q") : d === 5 ? TUNE.get("ninja_hard.d5_q") : 0;
    return { lv_change: (Number(base.lv_change) || 0) + lvAdd, quality_change: (Number(base.quality_change) || 0) + qAdd };
  };
  // Cách CŨ (mức sàn): cấp = team_lv + lv_change, phẩm = phẩm cao nhất của người chơi + quality_change,
  // kẹp trong dải phẩm hợp lệ của 5 id địch.
  const oldWay = (ids, d, w, teamLv, myQ) => {
    const row = dRow(d, w);
    const quals = ids.map((id) => S.heroQualities[id] || [1]);
    const topQ = Math.min(...quals.map((qs) => Math.max(...qs)));
    const lowQ = Math.max(1, ...quals.map((qs) => Math.min(...qs)));
    const q = Math.max(lowQ, Math.min(topQ, Math.max(1, myQ + row.quality_change)));
    const lv = Math.max(1, teamLv + row.lv_change);
    return { lv, q, power: enemyPower(ids, lv, q) };
  };
  const myQ = () => Math.max(1, ...Object.values(S.heroes || {}).map((h) => Number(h && h.quality) || 1));
  const validQ = (ids, q) => ids.every((id) => (S.heroQualities[id] || []).some((x) => Number(x) === Number(q)));
  const TBL = [];
  const note = (profile, d, w, P, e) => TBL.push(profile + " | d" + d + " đợt " + w + " | P " + P + " | địch " + e.power
    + " | ×" + (P ? (e.power / P).toFixed(2) : "-") + " | lv " + e.lv + " phẩm " + e.q);

  // =============================================================================================
  // A. Hai hồ sơ cùng cấp/phẩm nhưng P khác: mốc legacy d5 giữ cố định; ở fixture chạm trần này
  //    raw d5 bằng nhau, còn hiệu dụng có thể khác vì depth/mul (J234d/J238). d4 vẫn theo P.
  const START = Number(TUNE.get("ninja_hard.d5_power_start"));
  const END = Number(TUNE.get("ninja_hard.d5_power_end"));
  const topQOf = (ids) => Math.min(...ids.map((id) => Math.max(...(S.heroQualities[id] || [1]).map(Number))));
  // Mốc legacy chỉ đạt tới trần raw; mul áp riêng depth. Dải ±0,5% chỉ dành làm tròn mul 2 số.
  const near = (e, target) => e.raw >= 0.995 * Math.min(e.ceiling, target)
    && e.power >= e.lower * 0.995 && e.power <= e.upper * 1.005;

  buildProfile(120, 12, true);
  const Pbig = playerPower();
  const b41 = lineup(4, 1), b415 = lineup(4, 15), b51 = lineup(5, 1), b55 = lineup(5, 5), b515 = lineup(5, 15);
  buildProfile(120, 12, false);
  const Psmall = playerPower();
  const n41 = lineup(4, 1), n415 = lineup(4, 15), n51 = lineup(5, 1), n515 = lineup(5, 15);
  note("mạnh  lv120", 4, 15, Pbig, b415); note("mạnh  lv120", 5, 1, Pbig, b51); note("mạnh  lv120", 5, 5, Pbig, b55); note("mạnh  lv120", 5, 15, Pbig, b515);
  note("nhẹ   lv120", 4, 15, Psmall, n415); note("nhẹ   lv120", 5, 1, Psmall, n51); note("nhẹ   lv120", 5, 15, Psmall, n515);
  check(Pbig > 1.15 * Psmall, "A: hai hồ sơ cùng cấp/phẩm lệch P rõ (mạnh " + Pbig + " vs nhẹ " + Psmall + ")");
  check(b51.raw === n51.raw && b51.lv === n51.lv && b51.q === n51.q && b51.legacy === n51.legacy,
    "A d5 đợt 1: cùng mốc legacy/cấp/phẩm ⇒ raw không đổi theo trang bị (" + b51.raw + "); mul theo depth");
  check(b515.raw === n515.raw && b515.lv === n515.lv && b515.q === n515.q && b515.legacy === n515.legacy,
    "A d5 đợt 15: cùng mốc legacy/cấp/phẩm ⇒ raw không đổi theo trang bị (" + b515.raw + "); mul theo depth");
  // d4 vẫn theo P: cùng lv120/phẩm12 tại trần raw, tăng trang bị/bí kíp/ngọc làm depth/mul tăng.
  buildProfile(120, 12, true, true);
  const Pbig2 = playerPower(), b415b = lineup(4, 15);
  buildProfile(120, 12, false);
  const Psmall2 = playerPower(), n415b = lineup(4, 15);
  check(b415b.power > n415b.power,
    "A d4 đợt 15: VẪN mạnh thêm theo P (P " + Pbig2 + " ⇒ địch " + b415b.power + " > P " + Psmall2 + " ⇒ địch " + n415b.power + ")");
  check(b415.raw === n415.raw && b415.raw === b415.ceiling,
    "A d4 đợt 15 (lv120): hai hồ sơ cùng raw tại trần " + b415.capLv + "/" + b415.capQ + "; mul vẫn theo depth");
  check(b51.power < b55.power && b55.power < b515.power,
    "A d5: địch mạnh dần theo đợt (đợt 1/5/15 = " + [b51, b55, b515].map((x) => x.power).join(" / ") + ")");
  check(near(b51, START) && near(b515, END),
    "A d5: địch bám ĐÚNG mốc tunable (đợt 1 " + b51.power + " ≈ " + START + ", đợt 15 " + b515.power + " ≈ " + END + ")");
  check(near(b55, START * Math.pow(END / START, 4 / 14)),
    "A d5: đợt giữa nội suy HÌNH HỌC trong trần raw (" + b55.raw + " / mốc " + Math.round(START * Math.pow(END / START, 4 / 14)) + ")");
  check(b515.power > b415.power,
    "A: d5 (khó nhất) đợt 15 mạnh hơn d4 đợt 15 cùng hồ sơ (" + b515.power + " > " + b415.power + ")");
  check(b415.lv <= 270 && b515.lv <= 270 && validQ(b415.ids, b415.q) && validQ(b515.ids, b515.q),
    "A: cấp địch ≤ 270 và phẩm hợp lệ cho MỌI id (d4 " + b415.lv + "/" + b415.q + ", d5 " + b515.lv + "/" + b515.q + ")");

  // A2. Hồ sơ CUỐI GAME: vẫn kiểm mốc legacy đã kẹp và hiệu dụng trong giới hạn depth/mul.
  // Client áp npc_mul sau MonsterUnitGenerater.gen (EnemyInforItem.js:27-28).
  buildProfile(180, 14, true);
  const Pmax = playerPower();
  const e415 = lineup(4, 15), e515 = lineup(5, 15);
  note("cuối  lv180", 4, 15, Pmax, e415); note("cuối  lv180", 5, 15, Pmax, e515);
  check(near(e515, END), "A2 d5: hồ sơ cuối game vẫn ĐÚNG mốc cố định (địch " + e515.power + " ≈ " + END + ", P " + Pmax + ")");
  check(e415.power >= Math.min(0.5 * Pmax, e415.ceiling),
    "A2 d4: địch hiệu dụng ≥ min(0,50 × P, trần raw) (địch " + e415.power + ", P " + Pmax + ")");
  check(e515.lv <= 270 && e515.q <= topQOf(e515.ids),
    "A2: d5 đợt 15 trong trần engine (cấp " + e515.lv + " phẩm " + e515.q + " / trần 270 phẩm " + topQOf(e515.ids) + ")");
  check(e415.lv <= 270 && e515.lv <= 270 && validQ(e415.ids, e415.q) && validQ(e515.ids, e515.q),
    "A2: cấp ≤ 270 và phẩm hợp lệ cho mọi id (d4 " + e415.lv + "/" + e415.q + ", d5 " + e515.lv + "/" + e515.q + ")");

  // =============================================================================================
  // B. Hồ sơ yếu lv80/phẩm11: giữ sàn cũ sau khi kẹp +10/+2 (§J238).
  //    Sàn legacy chưa kẹp có thể không đạt; in cả hai để không âm thầm hạ kỳ vọng cũ.
  buildProfile(80, 11, false);
  const Pw = playerPower();
  for (const d of [4, 5]) {
    // J235: sàn d4 bị kẹp theo sàn d5 cùng đợt (Địa Ngục không khó hơn Ác Mộng) ⇒ so với sàn d5 cũ.
    const w = 15, got = lineup(d, w), old = oldWay(got.ids, d === 4 ? 5 : d, w, 80, myQ());
    note("yếu   lv80 ", d, w, Pw, got);
    const capped = enemyPower(got.ids, Math.min(old.lv, got.capLv), Math.min(old.q, got.capQ));
    check(got.power >= capped && got.lv >= Math.min(old.lv, got.capLv) && got.q >= Math.min(old.q, got.capQ),
      "B d" + d + " đợt 15: giữ sàn cũ SAU trần +10/+2 (hiệu dụng " + got.power + "≥" + capped
      + "; sàn legacy chưa kẹp " + old.power + " cấp " + old.lv + "/" + old.q + ")");
  }

  // =============================================================================================
  // E. Mốc d5 là TUNNABLE: admin đổi ninja_hard.d5_power_start/end là địch đổi theo (không cần sửa code).
  //    Đặt mốc thấp hơn hẳn ⇒ địch đợt 1/15 phải bám mốc mới; trả lại mặc định ⇒ về như cũ.
  // Cô lập mốc legacy bằng tunable thật: depth=0, q_add=0 để sàn/cap không che đổi mốc.
  // Không sửa/giả TB.newTarget hoặc handler; tất cả vẫn đi qua NinjaFightInfo.
  buildProfile(120, 14, false);
  const legacyRows = ["d5_depth_ratio_start", "d5_depth_ratio_end", "d5_q", "d5_lv"]
    .map((key) => ({ key: "ninja_hard." + key, value: 0 }));
  await TUNE.reload({ query: async () => ({ rows: legacyRows }) });
  const before1 = lineup(5, 1), before15 = lineup(5, 15);
  await TUNE.reload({ query: async () => ({ rows: legacyRows.concat([
    { key: "ninja_hard.d5_power_start", value: 47500 }, { key: "ninja_hard.d5_power_end", value: 56500 }]) }) });
  const low1 = lineup(5, 1), low5 = lineup(5, 5), low15 = lineup(5, 15);
  const lowMidTarget = 47500 * Math.pow(56500 / 47500, 4 / 14);
  check(low5.floor < lowMidTarget && lowMidTarget < low5.ceiling && low5.mul === 1
    && low5.raw >= lowMidTarget && low5.raw <= 1.06 * lowMidTarget
    && low5.raw < 47500 + (56500 - 47500) * 4 / 14,
    "E: đợt 5 nội suy HÌNH HỌC thật giữa sàn/trần (raw " + low5.raw + " ≈ " + Math.round(lowMidTarget) + ", mul=1)");
  await TUNE.reload({ query: async () => ({ rows: legacyRows }) });
  const back15 = lineup(5, 15);
  await TUNE.reload({ query: async () => ({ rows: [] }) });
  note("tunable 47.5k/56.5k", 5, 1, playerPower(), low1); note("tunable 47.5k/56.5k", 5, 15, playerPower(), low15);
  check(near(low1, 47500) && near(low15, 56500),
    "E: đổi ninja_hard.d5_power_start/end ⇒ địch d5 đổi theo mốc mới (đợt 1 " + low1.power + "≈47500, đợt 15 " + low15.power + "≈56500)");
  check(low15.power < before15.power && low1.power < before1.power, "E: mốc thấp hơn ⇒ địch yếu hơn thật");
  check(back15.power === before15.power && back15.lv === before15.lv,
    "E: trả mốc mặc định ⇒ địch về đúng như trước (" + back15.power + " cấp " + back15.lv + ")");

  // =============================================================================================
  // C. d1-d3 KHÔNG đổi (J199/J201 chỉ đụng d4/d5): cấp/phẩm địch = ĐÚNG cách cũ ở mọi đợt.
  buildProfile(120, 12, true);
  let d3ok = true, d3msg = "";
  for (const d of [1, 2, 3]) {
    for (const w of [1, 5, 10, 15]) {
      const got = lineup(d, w), old = oldWay(got.ids, d, w, 120, myQ());
      if (got.lv !== old.lv || got.q !== old.q) { d3ok = false; d3msg += " [d" + d + " đợt " + w + ": " + got.lv + "/" + got.q + " ≠ " + old.lv + "/" + old.q + "]"; }
    }
  }
  check(d3ok, "C: d1-d3 giữ NGUYÊN cấp/phẩm địch như trước J199" + d3msg);

  // =============================================================================================
  // D. Mật Quyển d3: mặc định 1/đợt (J199 hạ 3 → 1: d3 chỉ nếm thử, d4/d5 mới là nguồn chính —
  //    người dùng 14/11: đừng để mạnh lên quá nhanh ⇒ tránh lạm phát). Đợt Mật Quyển d3 là 5/10/15.
  check(Number(TUNE.DEFS["ninja_hard.d3_apple"].def) === 1, "D: ninja_hard.d3_apple default = 1 (nhận " + TUNE.DEFS["ninja_hard.d3_apple"].def + ")");
  S.attr.vip_lv = 0;
  S.misc.dayCounts = {};
  S.misc.ninja = { difficult: 1, cleared: { 1: 1, 2: 1 }, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }], hero_info: {}, hire_info: {} };
  const rs = handlers.ResetNinjaFight([3]);
  check(!rs.error && Number(rs.ninjaFight.difficult) === 3, "D: vào được d3 khi đã qua d1/d2");
  for (let i = 0; i < 5; i += 1) {
    const bf = handlers.BeforeNinjaFight([{}, ""]);
    handlers.AfterNinjaFight([bf.sign, 1]);
  }
  const box = handlers.OpenNinjaFightBox([5]);
  const got = (box.items || []).filter((x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  const n = got.reduce((s, x) => s + (Number(x.amount) || 1), 0);
  check(!box.error && n === 1, "D: d3 đợt 5 rơi đúng 1 Mật Quyển 10040 (nhận " + n + ")");
  check(got.every((x) => Number(x.box_id) === APPLE_BOX), "D: Mật Quyển d3 vẫn ở ô riêng box 990001");

  // F (15/11, người dùng): tier_mode=1 — phẩm/cấp địch d4/d5 leo theo đợt.
  {
    TUNE.DEFS["ninja_hard.tier_mode"].def = 1;
    await TUNE.reload({ query: async () => ({ rows: [] }) });
    MUTE = true;   // lineup() tự chạy các phép kiểm mô hình cũ — không áp cho mô hình mới
    const W = [1, 5, 6, 10, 11, 15];
    // Giai đoạn 1: đội lv53 phẩm cao nhất 14 (< VQ1) ⇒ phẩm = 14+1/+2/+3 (kẹp ≤ phẩm tối đa của đội địch), cấp theo bước.
    buildProfile(53, 14, false);
    const my = myQ();
    const g1 = {};
    for (const d of [4, 5]) g1[d] = W.map((w) => lineup(d, w));
    MUTE = false;
    const cap = (w) => (w <= 5 ? 1 : w <= 10 ? 2 : 3);
    for (const d of [4, 5]) {
      const step = d === 4 ? 5 : 10;
      check(W.every((w, i) => g1[d][i].lv === Math.min(270, 53 + 10 + step * (w - 1))), "F d" + d + " giai đoạn 1: cấp tịnh tiến " + JSON.stringify(g1[d].map((e) => e.lv)));
      check(W.every((w, i) => g1[d][i].q <= my + cap(w) && validQ(g1[d][i].ids, g1[d][i].q)) && g1[d][0].q === my + 1,
        "F d" + d + " giai đoạn 1: phẩm ≤ phẩm người chơi(" + my + ") +1/+2/+3 và hợp lệ " + JSON.stringify(g1[d].map((e) => e.q)));
      check(g1[d].every((e, i) => i === 0 || e.q >= g1[d][i - 1].q), "F d" + d + " giai đoạn 1: phẩm không giảm theo đợt");
    }
    check(W.every((w, i) => g1[5][i].lv >= g1[4][i].lv && g1[5][i].q >= g1[4][i].q), "F d5 không dễ hơn d4 cùng đợt");
    // Giai đoạn 2: phẩm cao nhất ≥ 15 (VQ1) ⇒ VQ2(16)/VQ3(17) cố định theo nhóm đợt (d4 10+5, d5 5+10), kẹp theo đội địch.
    MUTE = true;
    buildProfile(53, 15, false);
    const g2 = {};
    for (const d of [4, 5]) g2[d] = W.map((w) => lineup(d, w));
    MUTE = false;
    const want = (d, w) => (w <= (d === 4 ? 10 : 5) ? 16 : 17);
    for (const d of [4, 5]) {
      check(W.every((w, i) => g2[d][i].q === Math.min(want(d, w), g2[d][i].q) && g2[d][i].q <= want(d, w) && validQ(g2[d][i].ids, g2[d][i].q)),
        "F d" + d + " giai đoạn 2: phẩm ≤ VQ2/VQ3 theo đợt " + JSON.stringify(g2[d].map((e) => e.q)));
    }
    check(g2[5][3].q >= g2[4][3].q && g2[4][4].q >= g2[4][3].q, "F giai đoạn 2: d5 đợt 10 ≥ d4 đợt 10, d4 đợt 11 ≥ đợt 10");
    TUNE.DEFS["ninja_hard.tier_mode"].def = 0;
  }

  console.log("\nBẢNG ĐO (P = lực chiến 5 ninja mạnh nhất):");
  for (const line of TBL) console.log("  " + line);
  console.log(fails === 0 ? "\nKẾT QUẢ: PASS (0 FAIL)" : "\nKẾT QUẢ: FAIL " + fails);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error("t199 lỗi: " + ((e && e.stack) || e)); process.exit(1); });
