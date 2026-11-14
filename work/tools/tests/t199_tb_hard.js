'use strict';
// J199 — Tranh Bá d4 (Địa Ngục) / d5 (Ác Mộng) phải KHÓ DẦN theo LỰC CHIẾN THẬT của người chơi.
// Luật: docs/game_spec/tranh_ba.md §Độ khó theo lực chiến. P = tổng lực chiến 5 ninja mạnh nhất
// (server/hero_snapshot.js heroPower = công thức client Hero.getPower). Địch nhắm P × r(w),
// r tăng đều đợt 1→15: d4 0,85→1,25 (ninja_hard.d4_ratio_start/end), d5 1,0→1,5 (d5_ratio_start/end);
// cách cũ (team_lv + lv_change + d4_lv/d5_lv, phẩm + d4_q/d5_q) chỉ còn là SÀN. d1-d3 KHÔNG đổi.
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
  const buildProfile = (lv, q, gear) => {
    for (const k of Object.keys(S.heroes)) delete S.heroes[k];
    S.misc.secrets = [];
    S.attr.team_lv = lv;
    const pool = Object.keys(S.heroQualities).map(Number)
      .filter((id) => (S.heroQualities[id] || []).some((x) => Number(x) >= q)).slice(0, 5);
    let sid = 1;
    for (const id of pool) {
      const h = S.newHero(id, lv, q);
      if (gear) {
        for (let e = 1; e <= 6; e += 1) h["equip_" + e] = 20000 + e;
        S.refreshStats(h);
        for (let p = 1; p <= 4; p += 1) S.misc.secrets.push({ id: sid++, equip_id: BOOKS[p - 1], lv: 5, exp: 0, pos: p, status: 1, hero_id: id });
        for (let p = 101; p <= 103; p += 1) S.misc.secrets.push({ id: sid++, equip_id: GEMS[p - 101], lv: 5, exp: 0, pos: p, status: 1, hero_id: id });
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
  // A. Hồ sơ MẠNH có trang bị + bí kíp + ngọc (lv 120, phẩm 12): d4/d5 phải KHÓ DẦN và đợt 15 phải
  //    trên lực chiến người chơi (d4 ≥ 1,20 P; d5 ≥ 1,45 P) — trước J199 địch chỉ bằng cấp + phẩm nên
  //    hồ sơ mạnh thắng d4/d5 quá dễ (báo lỗi 14/11).
  buildProfile(120, 12, true);
  const P = playerPower();
  check(P > 0, "A: hồ sơ mạnh (lv120 phẩm 12 + trang bị/ngọc) có P = " + P);
  const s41 = lineup(4, 1), s45 = lineup(4, 5), s410 = lineup(4, 10), s415 = lineup(4, 15);
  const s51 = lineup(5, 1), s515 = lineup(5, 15);
  note("mạnh  lv120", 4, 1, P, s41); note("mạnh  lv120", 4, 15, P, s415); note("mạnh  lv120", 5, 15, P, s515);
  check(s415.power >= 1.2 * P, "A d4 đợt 15: lực chiến địch ≥ 1,20 × P (được " + s415.power + " vs " + (1.2 * P).toFixed(0) + ")");
  check(s515.power >= 1.45 * P, "A d5 đợt 15: lực chiến địch ≥ 1,45 × P (được " + s515.power + " vs " + (1.45 * P).toFixed(0) + ")");
  check(s41.power < s45.power && s45.power < s410.power && s410.power < s415.power,
    "A d4: địch mạnh dần theo đợt (đợt 1/5/10/15 = " + [s41, s45, s410, s415].map((x) => x.power).join(" / ") + ")");
  check(s51.power < s515.power && s515.power > s415.power,
    "A d5: đợt 15 mạnh hơn đợt 1 và mạnh hơn d4 đợt 15 (" + s51.power + " < " + s515.power + ", d4 " + s415.power + ")");
  check(s415.lv <= 270 && s515.lv <= 270 && validQ(s415.ids, s415.q) && validQ(s515.ids, s515.q),
    "A: cấp địch ≤ 270 và phẩm hợp lệ cho MỌI id (d4 " + s415.lv + "/" + s415.q + ", d5 " + s515.lv + "/" + s515.q + ")");

  // A2. Hồ sơ CUỐI GAME (lv 180, phẩm 14, đủ trang bị/ngọc): địch chạm TRẦN engine (cấp 270 + phẩm cao
  //     nhất dựng được) nhưng vẫn phải ≥ P — engine/client chỉ nhận cấp + phẩm (`MonsterUnitGenerater.gen`,
  //     EnemyInforItem.js:18), KHÔNG có hệ số nhân chỉ số, nên trên trần thì địch không thể cao hơn nữa.
  buildProfile(180, 14, true);
  const Pmax = playerPower();
  const e415 = lineup(4, 15), e515 = lineup(5, 15);
  const ids415 = e415.ids;
  const topsQ = Math.min(...ids415.map((id) => Math.max(...(S.heroQualities[id] || [1]).map(Number))));
  note("cuối  lv180", 4, 15, Pmax, e415); note("cuối  lv180", 5, 15, Pmax, e515);
  check(e415.power >= 1.2 * Pmax && e515.power >= 1.45 * Pmax,
    "A2: hồ sơ cuối game vẫn bị ép ≥ 1,20 P (d4) / ≥ 1,45 P (d5) (địch " + e415.power + "/" + e515.power + " vs P " + Pmax + ")");
  check(e515.lv === 270 || e515.q === topsQ,
    "A2: d5 đợt 15 ở sát trần engine (cấp " + e515.lv + " phẩm " + e515.q + " / trần 270 phẩm " + topsQ + ")");
  check(e415.lv <= 270 && e515.lv <= 270 && validQ(e415.ids, e415.q) && validQ(e515.ids, e515.q),
    "A2: cấp ≤ 270 và phẩm hợp lệ cho mọi id (d4 " + e415.lv + "/" + e415.q + ", d5 " + e515.lv + "/" + e515.q + ")");

  // =============================================================================================
  // B. Hồ sơ YẾU (lv 80, phẩm 11, không trang bị/ngọc): địch KHÔNG được yếu hơn cách cũ (sàn) —
  //    người chơi cũ vẫn đánh đúng như trước J199.
  buildProfile(80, 11, false);
  const Pw = playerPower();
  for (const d of [4, 5]) {
    const w = 15, got = lineup(d, w), old = oldWay(got.ids, d, w, 80, myQ());
    note("yếu   lv80 ", d, w, Pw, got);
    check(got.power >= old.power && got.lv >= old.lv && got.q >= old.q,
      "B d" + d + " đợt 15 (hồ sơ yếu): địch không yếu hơn cách cũ (lv " + got.lv + "≥" + old.lv
      + ", phẩm " + got.q + "≥" + old.q + ", lực chiến " + got.power + "≥" + old.power + ")");
  }

  // =============================================================================================
  // C. d1-d3 KHÔNG đổi (J199 chỉ đụng d4/d5): cấp/phẩm địch = ĐÚNG cách cũ ở mọi đợt.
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
