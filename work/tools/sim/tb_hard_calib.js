'use strict';
// J199 — ĐO độ khó Tranh Bá d4/d5 sau khi địch nhắm theo LỰC CHIẾN THẬT (P = tổng lực chiến 5 ninja
// mạnh nhất của người chơi, công thức client Hero.getPower ở server/hero_snapshot.js heroPower).
// Với 3 hồ sơ × d4/d5 × đợt 1/5/10/15: in P, lực chiến địch, tỉ lệ địch/P và TỈ LỆ THẮNG của engine
// server (server/battle/engine_node.js — cùng engine đấu trường/liên server dùng). Trận Tranh Bá thật
// do CLIENT mô phỏng (MonsterUnitGenerater.gen(id,quality,lv) — client/src/modules/map/EnemyInforItem.js:18),
// nên đây là phép đo THAM CHIẾU trên cùng cấp + phẩm địch, không phải kết quả client.
// Cột "thắng cũ" = đúng đội địch đó nhưng cấp/phẩm theo cách CŨ (team_lv + lv_change + d4_lv/d5_lv,
// phẩm người chơi + d4_q/d5_q) — chính là mức SÀN còn giữ lại — để thấy độ khó đã tăng bao nhiêu.
// Chạy: MOCK_PORT=62710 PGDATABASE=ninja_test node work/tools/sim/tb_hard_calib.js [số_hạt_giống]
// (tự tạo schema riêng `sim_t199` + migrate; không đụng schema của test khác.)
const path = require("path");
const { execFileSync } = require("child_process");

const SCHEMA = process.env.T199_SIM_SCHEMA || "sim_t199";
if (!process.env.PGDATABASE) process.env.PGDATABASE = "ninja_test";
process.env.PGOPTIONS = process.env.PGOPTIONS || "-c search_path=" + SCHEMA + ",public";

const SEEDS = Math.max(1, Number(process.argv[2]) || 8);
// T199_NOGEAR=1: bỏ trang bị danh nghĩa (P = chỉ số thật của cấp/phẩm) — dùng để đọc BAN tỉ lệ thắng.
const NOGEAR = process.env.T199_NOGEAR === "1";
const ROOT = path.join(__dirname, "../..");           // work/
const { sql } = require(path.join(ROOT, "tools/t7b_harness"));
const S = require(path.join(ROOT, "server/state"));
const SNAP = require(path.join(ROOT, "server/hero_snapshot"));
const TUNE = require(path.join(ROOT, "server/tunables"));
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
const ENGINE = require(path.join(ROOT, "server/battle/engine_node"));

const BOOKS = [30101, 30102, 30103, 30104];   // bí kíp (pos 1..4)
const GEMS = [40101, 40102, 40103];           // ngọc (pos 101..103)
const EQUIPS = [20001, 20002, 20003, 20004, 20005, 20006];

// Ba hồ sơ đại diện (theo yêu cầu J199): thường / khá / mạnh.
const PROFILES = [
  { key: "thường", lv: 80, q: 11, gear: false },
  { key: "khá", lv: 120, q: 12, gear: true },
  { key: "mạnh", lv: 180, q: 14, gear: true },
];

const buildProfile = (p) => {
  for (const k of Object.keys(S.heroes)) delete S.heroes[k];
  S.misc.secrets = [];
  S.attr.team_lv = p.lv;
  const ids = Object.keys(S.heroQualities).map(Number)
    .filter((id) => (S.heroQualities[id] || []).some((x) => Number(x) >= p.q)).slice(0, 5);
  let sid = 1;
  for (const id of ids) {
    const h = S.newHero(id, p.lv, p.q);
    if (p.gear && !NOGEAR) {
      EQUIPS.forEach((e, i) => { h["equip_" + (i + 1)] = e; });
      S.refreshStats(h);
      BOOKS.forEach((e, i) => S.misc.secrets.push({ id: sid++, equip_id: e, lv: 5, exp: 0, pos: i + 1, status: 1, hero_id: id }));
      GEMS.forEach((e, i) => S.misc.secrets.push({ id: sid++, equip_id: e, lv: 5, exp: 0, pos: 101 + i, status: 1, hero_id: id }));
    }
    S.heroes[id] = h;
  }
  return ids;
};

const heroPower = (h) => SNAP.heroPower(h);
const teamPower = (recs) => recs.map(heroPower).sort((a, b) => b - a).slice(0, 5).reduce((s, x) => s + x, 0);

// Cách CŨ (nay là mức sàn): cấp = team_lv + lv_change, phẩm = phẩm cao nhất người chơi + quality_change,
// kẹp trong dải phẩm hợp lệ của các id địch.
const oldLineup = (ids, d, w, teamLv, myQ) => {
  const base = (CONF.ninja_npc || []).find((x) => Number(x.difficult) === Math.min(3, d) && Number(x.wave) === w) || {};
  const lvAdd = d === 4 ? Number(TUNE.get("ninja_hard.d4_lv")) || 0 : d === 5 ? Number(TUNE.get("ninja_hard.d5_lv")) || 0 : 0;
  const qAdd = d === 4 ? Number(TUNE.get("ninja_hard.d4_q")) || 0 : d === 5 ? Number(TUNE.get("ninja_hard.d5_q")) || 0 : 0;
  const quals = ids.map((id) => S.heroQualities[id] || [1]);
  const topQ = Math.min(...quals.map((qs) => Math.max(...qs)));
  const lowQ = Math.max(1, ...quals.map((qs) => Math.min(...qs)));
  return {
    lv: Math.max(1, teamLv + (Number(base.lv_change) || 0) + lvAdd),
    q: Math.max(lowQ, Math.min(topQ, Math.max(1, myQ + (Number(base.quality_change) || 0) + qAdd))),
  };
};

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(ROOT, "server/db/migrate.js")], { env: process.env, stdio: "pipe" });
  global.__player = S.attr;
  const handlers = require(path.join(ROOT, "server/rpc_handlers")).loadHandlers();
  await ENGINE.load();

  const winRate = async (atk, def) => {
    let wins = 0;
    for (let s = 0; s < SEEDS; s += 1) {
      const r = await ENGINE.simulate({ atk, def, seed: 1000 + s * 7919 });
      if (r && r.result) wins += 1;
    }
    return Math.round((wins / SEEDS) * 100);
  };

  console.log("J199 — đo độ khó Tranh Bá d4/d5 (" + SEEDS + " hạt giống/ô, engine server)\n");
  const rows = [];
  for (const p of PROFILES) {
    const ids = buildProfile(p);
    const meRecs = SNAP.snapshotTeam(ids.map((id) => S.heroes[id]), S.misc.secrets || [], S.getState());
    const P = teamPower(meRecs);
    const atk = meRecs.slice().sort((a, b) => heroPower(b) - heroPower(a)).slice(0, 5);
    const myQ = Math.max(1, ...Object.values(S.heroes).map((h) => Number(h.quality) || 1));
    for (const d of [4, 5]) {
      for (const w of [1, 5, 10, 15]) {
        // Đội địch ĐÚNG như server trả cho client (NinjaFightInfo.fightWaves).
        const keep = S.misc.ninja;
        S.misc.ninja = { difficult: d, cleared: {}, waves: [{ wave: w, is_win: 0, has_pick: 0, npc_info: "" }], hero_info: {}, hire_info: {} };
        const f = (handlers.NinjaFightInfo([]).fightWaves || [])[0] || {};
        S.misc.ninja = keep;
        const foeIds = String(f.npc || "").split(",").filter(Boolean).map(Number);
        const foeRecs = SNAP.snapshotTeam(foeIds.map((id) => S.npcHeroQ(id, Number(f.npc_lv) || 1, Number(f.npc_quality) || 1)), null);
        const old = oldLineup(foeIds, d, w, p.lv, myQ);
        const oldRecs = SNAP.snapshotTeam(foeIds.map((id) => S.npcHeroQ(id, old.lv, old.q)), null);
        const row = {
          p: p.key, d, w, P, eP: teamPower(foeRecs), lv: Number(f.npc_lv), q: Number(f.npc_quality),
          oP: teamPower(oldRecs), olv: old.lv, oq: old.q,
          win: await winRate(atk, foeRecs), owin: await winRate(atk, oldRecs),
        };
        rows.push(row);
        console.log("  " + p.key.padEnd(6) + " | d" + d + " đợt " + String(w).padStart(2)
          + " | P " + String(P).padStart(6) + " | MỚI địch " + String(row.eP).padStart(6) + " (×" + (row.eP / P).toFixed(2)
          + ", cấp " + row.lv + " phẩm " + row.q + ") thắng " + String(row.win).padStart(3) + "%"
          + " | CŨ địch " + String(row.oP).padStart(6) + " (×" + (row.oP / P).toFixed(2) + ", cấp " + row.olv + " phẩm " + row.oq
          + ") thắng " + String(row.owin).padStart(3) + "%");
      }
    }
  }
  console.log("\n| Hồ sơ | Độ khó | Đợt | P người chơi | Địch MỚI (cấp/phẩm) | Địch/P | Thắng MỚI | Địch CŨ (cấp/phẩm) | Thắng CŨ |");
  console.log("|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) {
    console.log("| " + r.p + " | d" + r.d + " | " + r.w + " | " + r.P + " | " + r.eP + " (" + r.lv + "/" + r.q + ") | ×"
      + (r.eP / r.P).toFixed(2) + " | " + r.win + "% | " + r.oP + " (" + r.olv + "/" + r.oq + ") | " + r.owin + "% |");
  }
  process.exit(0);
})().catch((e) => { console.error("tb_hard_calib lỗi: " + ((e && e.stack) || e)); process.exit(1); });
