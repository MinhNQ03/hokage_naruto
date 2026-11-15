'use strict';
// J201 — Tranh Bá d5 (Ác Mộng — độ khó CAO NHẤT) = MỐC LỰC CHIẾN CỐ ĐỊNH, KHÔNG theo P người chơi
// (người dùng 14/11: "mốc cứng áp dụng cho độ khó cao nhất của Tranh Bá thôi"): đợt w nhắm địch =
// ninja_hard.d5_power_start × (d5_power_end/start)^((w-1)/14) (zz_modes.js ninjaD5Target), cấp/phẩm do
// pickNpcLevel dựng. d4 (Địa Ngục) GIỮ đường J199: địch nhắm P × r(w) (ninja_hard.d4_ratio_start/end)
// ⇒ mạnh dần theo lực chiến người chơi. d4_lv/d4_q/d5_lv/d5_q + team_lv vẫn là MỨC SÀN. d1-d3 KHÔNG đổi.
// P = tổng lực chiến 5 ninja mạnh nhất (server/hero_snapshot.js heroPower = công thức client Hero.getPower).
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
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const APPLE = 10040;
const APPLE_BOX = 990001;

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(__dirname, "../../server/db/migrate.js")], { env: process.env, stdio: "pipe" });

  // Giờ Vàng tắt hẳn: mọi phép kiểm dưới đây là SỐ TUYỆT ĐỐI (Mật Quyển/đợt).
  GH.bonusDrops = () => [[]];

  const TUNE = require("../../server/tunables");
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
    return { lv, q, ids, power: enemyPower(ids, lv, q) };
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
  // A. d5 = MỐC CỐ ĐỊNH: hai hồ sơ CÙNG cấp/phẩm nhưng P RẤT KHÁC (có / không trang bị + bí kíp + ngọc)
  //    ⇒ địch d5 phải GIỐNG NHAU (cùng mốc), còn d4 thì VẪN khác nhau (theo P). Đây là yêu cầu 14/11:
  //    "mốc cứng áp dụng cho độ khó cao nhất của Tranh Bá thôi".
  const START = Number(TUNE.get("ninja_hard.d5_power_start"));
  const END = Number(TUNE.get("ninja_hard.d5_power_end"));
  const topQOf = (ids) => Math.min(...ids.map((id) => Math.max(...(S.heroQualities[id] || [1]).map(Number))));
  // "Bám mốc": pickNpcLevel chọn phương án vượt mốc ÍT NHẤT, cấp nguyên nên lệch vài %; nếu mốc vượt trần
  // engine thì địch = trần (cấp 270 × phẩm cao nhất dựng được).
  const near = (e, target) => (e.power >= 0.97 * target && e.power <= 1.15 * target)
    || (e.lv === 270 && e.q === topQOf(e.ids));

  buildProfile(120, 12, true);
  const Pbig = playerPower();
  const b41 = lineup(4, 1), b415 = lineup(4, 15), b51 = lineup(5, 1), b55 = lineup(5, 5), b515 = lineup(5, 15);
  buildProfile(120, 12, false);
  const Psmall = playerPower();
  const n41 = lineup(4, 1), n415 = lineup(4, 15), n51 = lineup(5, 1), n515 = lineup(5, 15);
  note("mạnh  lv120", 4, 15, Pbig, b415); note("mạnh  lv120", 5, 1, Pbig, b51); note("mạnh  lv120", 5, 5, Pbig, b55); note("mạnh  lv120", 5, 15, Pbig, b515);
  note("nhẹ   lv120", 4, 15, Psmall, n415); note("nhẹ   lv120", 5, 1, Psmall, n51); note("nhẹ   lv120", 5, 15, Psmall, n515);
  check(Pbig > 1.15 * Psmall, "A: hai hồ sơ cùng cấp/phẩm lệch P rõ (mạnh " + Pbig + " vs nhẹ " + Psmall + ")");
  check(b51.power === n51.power && b51.lv === n51.lv && b51.q === n51.q,
    "A d5 đợt 1: địch KHÔNG đổi theo P người chơi (mạnh/nhẹ đều " + b51.power + " cấp " + b51.lv + " phẩm " + b51.q + ")");
  check(b515.power === n515.power && b515.lv === n515.lv && b515.q === n515.q,
    "A d5 đợt 15: địch KHÔNG đổi theo P người chơi (mạnh/nhẹ đều " + b515.power + " cấp " + b515.lv + " phẩm " + b515.q + ")");
  // d4 VẪN theo P, nhưng ở hồ sơ lv120 địch đã chạm SÀN (d4_lv/d4_q + team_lv) nên hai hồ sơ bằng nhau;
  // kiểm bằng hồ sơ CÙNG phẩm 12 nhưng cấp thấp (sàn thấp) để hệ số 0,58 P còn tác dụng.
  buildProfile(120, 12, true, true);
  const Pbig2 = playerPower(), b415b = lineup(4, 15);
  buildProfile(120, 12, false);
  const Psmall2 = playerPower(), n415b = lineup(4, 15);
  check(b415b.power > n415b.power,
    "A d4 đợt 15: VẪN mạnh thêm theo P (P " + Pbig2 + " ⇒ địch " + b415b.power + " > P " + Psmall2 + " ⇒ địch " + n415b.power + ")");
  check(b415.power === n415.power,
    "A d4 đợt 15 (lv120): hai hồ sơ bằng nhau vì địch đã chạm SÀN (" + b415.lv + "/" + b415.q + ") — sàn không theo P");
  check(b41.power < b55.power && b55.power < b515.power,
    "A d5: địch mạnh dần theo đợt (đợt 1/5/15 = " + [b51, b55, b515].map((x) => x.power).join(" / ") + ")");
  check(near(b51, START) && near(b515, END),
    "A d5: địch bám ĐÚNG mốc tunable (đợt 1 " + b51.power + " ≈ " + START + ", đợt 15 " + b515.power + " ≈ " + END + ")");
  check(Math.abs(b55.power - START * Math.pow(END / START, 4 / 14)) <= 0.06 * b55.power,
    "A d5: đợt giữa nội suy HÌNH HỌC (đợt 5 = " + b55.power + " ≈ " + Math.round(START * Math.pow(END / START, 4 / 14)) + ")");
  check(b515.power > b415.power,
    "A: d5 (khó nhất) đợt 15 mạnh hơn d4 đợt 15 cùng hồ sơ (" + b515.power + " > " + b415.power + ")");
  check(b415.lv <= 270 && b515.lv <= 270 && validQ(b415.ids, b415.q) && validQ(b515.ids, b515.q),
    "A: cấp địch ≤ 270 và phẩm hợp lệ cho MỌI id (d4 " + b415.lv + "/" + b415.q + ", d5 " + b515.lv + "/" + b515.q + ")");

  // A2. Hồ sơ CUỐI GAME (lv 180, phẩm 14, đủ trang bị/ngọc): d5 KHÔNG được phình theo P (vẫn đúng mốc),
  //     d4 vẫn ≥ nửa P hoặc đã chạm trần engine (cấp 270 × phẩm cao nhất dựng được — engine/client chỉ nhận
  //     cấp + phẩm, `MonsterUnitGenerater.gen`, EnemyInforItem.js:18, không có hệ số nhân chỉ số).
  buildProfile(180, 14, true);
  const Pmax = playerPower();
  const e415 = lineup(4, 15), e515 = lineup(5, 15);
  note("cuối  lv180", 4, 15, Pmax, e415); note("cuối  lv180", 5, 15, Pmax, e515);
  check(near(e515, END), "A2 d5: hồ sơ cuối game vẫn ĐÚNG mốc cố định (địch " + e515.power + " ≈ " + END + ", P " + Pmax + ")");
  check(e415.power >= 0.5 * Pmax || (e415.lv === 270 && e415.q === topQOf(e415.ids)),
    "A2 d4: địch ≥ 0,50 × P hoặc đã chạm trần engine (địch " + e415.power + ", P " + Pmax + ")");
  check(e515.lv <= 270 && e515.q <= topQOf(e515.ids),
    "A2: d5 đợt 15 trong trần engine (cấp " + e515.lv + " phẩm " + e515.q + " / trần 270 phẩm " + topQOf(e515.ids) + ")");
  check(e415.lv <= 270 && e515.lv <= 270 && validQ(e415.ids, e415.q) && validQ(e515.ids, e515.q),
    "A2: cấp ≤ 270 và phẩm hợp lệ cho mọi id (d4 " + e415.lv + "/" + e415.q + ", d5 " + e515.lv + "/" + e515.q + ")");

  // =============================================================================================
  // B. Hồ sơ YẾU (lv 80, phẩm 11, không trang bị/ngọc): địch KHÔNG được yếu hơn cách cũ (sàn) —
  //    người chơi cũ vẫn đánh đúng như trước J199.
  buildProfile(80, 11, false);
  const Pw = playerPower();
  for (const d of [4, 5]) {
    // J235: sàn d4 bị kẹp theo sàn d5 cùng đợt (Địa Ngục không khó hơn Ác Mộng) ⇒ so với sàn d5 cũ.
    const w = 15, got = lineup(d, w), old = oldWay(got.ids, d === 4 ? 5 : d, w, 80, myQ());
    note("yếu   lv80 ", d, w, Pw, got);
    check(got.power >= old.power && got.lv >= old.lv && got.q >= old.q,
      "B d" + d + " đợt 15 (hồ sơ yếu): địch không yếu hơn cách cũ (lv " + got.lv + "≥" + old.lv
      + ", phẩm " + got.q + "≥" + old.q + ", lực chiến " + got.power + "≥" + old.power + ")");
  }

  // =============================================================================================
  // E. Mốc d5 là TUNNABLE: admin đổi ninja_hard.d5_power_start/end là địch đổi theo (không cần sửa code).
  //    Đặt mốc thấp hơn hẳn ⇒ địch đợt 1/15 phải bám mốc mới; trả lại mặc định ⇒ về như cũ.
  buildProfile(60, 8, false);
  const before1 = lineup(5, 1), before15 = lineup(5, 15);
  await TUNE.reload({ query: async () => ({ rows: [
    { key: "ninja_hard.d5_power_start", value: 30000 }, { key: "ninja_hard.d5_power_end", value: 45000 }] }) });
  const low1 = lineup(5, 1), low15 = lineup(5, 15);
  await TUNE.reload({ query: async () => ({ rows: [] }) });
  const back15 = lineup(5, 15);
  note("tunable 30k/45k", 5, 1, playerPower(), low1); note("tunable 30k/45k", 5, 15, playerPower(), low15);
  check(near(low1, 30000) && near(low15, 45000),
    "E: đổi ninja_hard.d5_power_start/end ⇒ địch d5 đổi theo mốc mới (đợt 1 " + low1.power + "≈30000, đợt 15 " + low15.power + "≈45000)");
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

  console.log("\nBẢNG ĐO (P = lực chiến 5 ninja mạnh nhất):");
  for (const line of TBL) console.log("  " + line);
  console.log(fails === 0 ? "\nKẾT QUẢ: PASS (0 FAIL)" : "\nKẾT QUẢ: FAIL " + fails);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error("t199 lỗi: " + ((e && e.stack) || e)); process.exit(1); });
