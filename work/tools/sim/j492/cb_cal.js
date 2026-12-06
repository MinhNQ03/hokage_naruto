// J492 cân Huyết Nguyệt bằng đội thật (snap prod). node cb_cal.js <snaplog> '<json overrides>' diffs seeds
const W = require("path").resolve(__dirname, "../../..");
const TUNE = require(W + "/server/tunables");
const ov = JSON.parse(process.argv[3] || "{}");
for (const k in ov) TUNE.DEFS["coboss." + k].def = ov[k];
TUNE.resetCache();
const FS = require(W + "/server/boss_fight_snap"), SIM = require(W + "/server/battle/engine_node"), CB = require(W + "/server/coboss");
const lines = require("fs").readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => JSON.parse(l.slice(l.indexOf("{"))));
const pick = { A: 621, B: 622, C: 625, D: 627, E: 628 };
const ONLY = (process.env.TEAMS || "").split(",").filter(Boolean);
const teams = {}; for (const k in pick) { const j = lines.find((x) => x.id === pick[k]); teams[k] = FS.unpack(j.snap).a; }
const c = (x) => JSON.parse(JSON.stringify(x));
const S1 = c(teams.B); S1[2] = c(teams.B[0]); S1[2].pos = teams.B[2].pos; teams.S = S1;
const diffs = (process.argv[4] || "5,6,7,8,9").split(",").map(Number), N = Number(process.argv[5] || 4);
const now = Math.floor(Date.now() / 1000);
for (const d of diffs) {
  const def = CB.bossTeam(d, now, false); const tot = def.reduce((x, r) => x + (Number(r.hp) || 0), 0);
  const row = [];
  for (const k of Object.keys(teams).filter((x) => !ONLY.length || ONLY.includes(x))) {
    let w = 0, dm = 0, tm = 0;
    for (let i = 0; i < N; i++) {
      const r = SIM.simulate({ atk: c(teams[k]), def: c(def), seed: 1000 + i * 7919 }, {});
      const rec = typeof r.fightData === "string" ? JSON.parse(r.fightData) : r.fightData;
      const t = Math.max(...Object.keys(rec).filter((x) => /^\d+$/.test(x)).map(Number));
      w += r.result ? 1 : 0; dm += Math.min(1, (r.defLost || 0) / tot); tm += t / 1000;
    }
    row.push(k + " " + w + "/" + N + " " + Math.round(100 * dm / N) + "% " + Math.round(tm / N) + "s");
  }
  console.log("mức " + d + " " + JSON.stringify(ov) + " | " + row.join(" | "));
}
