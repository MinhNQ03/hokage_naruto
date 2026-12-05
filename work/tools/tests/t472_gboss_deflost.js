// J472: Boss Guild — boss chết TRÊN MÀN thì server cũng phải hạ bậc. Trước đây sát thương lấy rec.d (dmgTotal) thiếu
// ~5–10% ⇒ "boss chết còn 39s, ra ngoài boss còn sống" (testgamenaruto id38 s1, 03/12). Nay engine trả defLost
// (máu đội thủ thực mất) và guild_boss dùng nó.   node work/tools/tests/t472_gboss_deflost.js
const path = require("path"), SV = path.join(__dirname, "../../server");
const S = require(SV + "/state"), SNAP = require(SV + "/hero_snapshot"), GB = require(SV + "/guild_boss"), SIM = require(SV + "/battle/pool");
const fs = require("fs");
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
(async () => {
  const ids = [10020, 10030, 10060, 10110, 10120];
  const st = { heroes: {}, items: {}, attr: { vip_lv: 0 }, misc: { secrets: [] }, player: { id: 1 }, server_id: 1 };
  for (const id of ids) st.heroes[id] = S.newHero(id, 60, 12);
  const atk = SNAP.snapshotTeam(ids.map((id) => st.heroes[id]), [], st);
  let wins = 0, exact = 0, losses = 0, lossOk = 0;
  for (const seed of [3, 5, 7, 9]) {
    const big = await SIM.simulate({ atk, def: GB.teamFor(3, 1e12), seed }, {});
    ok(Number.isFinite(big.defLost) && big.defLost > 0, "engine trả defLost (seed " + seed + "): " + big.defLost);
    const pool = Math.max(1, Math.floor(big.defLost * 0.6));
    const r = await SIM.simulate({ atk, def: GB.teamFor(3, pool), seed }, {});
    if (r.result) { wins++; if (r.defLost === pool) exact++; }
    const r2 = await SIM.simulate({ atk, def: GB.teamFor(3, big.defLost * 3), seed }, {});
    if (!r2.result) { losses++; if (r2.defLost > 0 && r2.defLost < big.defLost * 3) lossOk++; }
  }
  ok(wins > 0 && exact === wins, "thắng ⇒ defLost = đúng máu boss (" + exact + "/" + wins + ")");
  ok(losses > 0 && lossOk === losses, "thua ⇒ 0 < defLost < máu boss (" + lossOk + "/" + losses + ")");
  const src = fs.readFileSync(SV + "/guild_boss.js", "utf8");
  ok(/res\.defLost/.test(src) && /isWin \? Math\.max\(fromD, pool0, lost\)/.test(src), "applyFight dùng defLost + thắng ⇒ ≥ máu còn lại");
  console.log(fail ? "FAIL " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL ngoại lệ " + e.message); process.exit(1); });
