// J484 — đo bot Đấu Hạng THÔNG MINH (bots/ranked_bot.js: lọc chiến thuật + mô phỏng) vs NGÂY THƠ (cấm 2 con mạnh nhất,
// 5 con mạnh nhất, lá Ám Sát mặc định) bằng engine thật, trên dữ liệu prod CHỈ ĐỌC:
//   bots.jsonl  = {row, heroes} 5 bot (character_heroes)   entries.jsonl = {pid, data} ranked_entries
// node work/tools/sim/j484_rank_bot.js <thư mục dữ liệu> [số ván đo/cặp=6] [bot,bot…]
"use strict";
const fs = require("fs"), path = require("path");
const S = path.join(__dirname, "../../server");
const C = require(S + "/db/characters"), SNAP = require(S + "/hero_snapshot"), SIM = require(S + "/battle/pool");
const R = require(S + "/ranked"), RB = require(S + "/bots/ranked_bot");
const dir = process.argv[2], N = Number(process.argv[3]) || 6, only = process.argv[4] ? process.argv[4].split(",").map(Number) : null;
const lines = (f) => fs.readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const bots = lines("bots.jsonl").map((x) => C.fromSnapshot(x)).filter((b) => !only || only.includes(Number(b.character_id || b.id || b.player_id)));
const entries = lines("entries.jsonl").map((x) => x.data).filter((e) => Array.isArray(e.def) && e.def.length >= 5);
const sim = async (atk, def) => { const r = await SIM.simulate({ atk, def, seed: 1 + Math.floor(Math.random() * 2147483646) }, { timeoutMs: 60e3, kind: "j484" }); return !!(r && r.result); };
const pidOf = (b) => Number(b.character_id || b.player_id || b.id || (b.player && b.player.id)) || 0;
(async () => {
  const t0 = Date.now(); let tot = { s: 0, n: 0, ns: 0 };
  for (const bot of bots) {
    const ids = Object.keys(bot.heroes).map(Number);
    const team = (sel) => SNAP.snapshotTeam(sel.map((id) => bot.heroes[id]), bot.misc.secrets || [], bot);
    const all = team(ids), mine = {}; all.forEach((r) => { mine[Number(r.hero_id)] = r; });
    const order = ids.filter((id) => mine[id]).sort((a, b) => SNAP.heroPower(mine[b]) - SNAP.heroPower(mine[a]));
    const ctx = { focus: [], dh: [] };
    const def7 = RB.planDef(mine, ctx);
    console.log(`\n== bot ${bot.player_name || bot.name || pidOf(bot)} (${ids.length} ninja, top5 ${Math.round(RB.pw(order.slice(0, 5).map((i) => mine[i])))}) kho thủ: ${def7}`);
    for (const e of entries) {
      if (Number(e.pid) === pidOf(bot)) continue;
      const pool = e.def.slice(0, 7);
      const banned = order.slice(0, Math.max(0, Math.min(2, order.length - 5)));
      const avail = order.filter((id) => !banned.includes(id));
      const nBan = R.banCount(pool.length, 2);
      // NGÂY THƠ
      const nBans = pool.slice().sort((a, b) => SNAP.heroPower(b) - SNAP.heroPower(a)).slice(0, nBan).map((h) => Number(h.hero_id));
      const nPicks = avail.slice(0, 5);
      // THÔNG MINH
      const t1 = Date.now();
      const o = { mine, avail, pool, nBan, lockFoe: [], ctx, dcs: [1, 2, 3] };
      const cands = RB.planFight(o);
      const t2 = Date.now();
      const ver = await RB.simVerify(cands, o, team, sim, 4, 3);
      const best = ver[0] || cands[0];
      const t3 = Date.now();
      let ws = 0, wn = 0;
      for (let i = 0; i < N; i++) {
        const dc = 1 + Math.floor(Math.random() * 3);
        const a = R.simPrep(team(best.picks), R.foeTeam(pool, best.bans, []), best.ac, dc, ctx);
        if (await sim(a.atk, a.def)) ws++;
        const b = R.simPrep(team(nPicks), R.foeTeam(pool, nBans, []), 2, dc, ctx);
        if (await sim(b.atk, b.def)) wn++;
      }
      tot.s += ws; tot.ns += wn; tot.n += N;
      console.log(`vs ${String(e.name).padEnd(16)} lực ${Math.round(e.fv / 1000)}k  thông minh ${ws}/${N} (dự đoán p ${best.p ? best.p.toFixed(2) : "?"}, cấm ${best.bans} lá ${best.ac})  ngây thơ ${wn}/${N}  | lọc ${cands.length} cách ${t2 - t1}ms, mô phỏng ${ver.reduce((s, v) => s + v.ran, 0)} ván ${Math.round((t3 - t2) / 1000)}s`);
    }
  }
  console.log(`\nTỔNG: thông minh ${tot.s}/${tot.n} (${Math.round(100 * tot.s / tot.n)}%) — ngây thơ ${tot.ns}/${tot.n} (${Math.round(100 * tot.ns / tot.n)}%) — ${Math.round((Date.now() - t0) / 1000)}s`);
  await SIM.shutdown().catch(() => {});
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
