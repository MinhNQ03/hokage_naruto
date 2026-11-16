// Probe tạm (J279a): số ô ninja tối đa 1 phe mà engine chạy được — 4/5/6/7 đơn vị.
"use strict";
const path = require("path");
const ROOT = path.join(__dirname, "../../server");
const S = require(path.join(ROOT, "state"));
const ENG = require(path.join(ROOT, "battle/engine_node"));

const ids = Object.keys(S.heroQualities).map(Number).sort((a, b) => a - b);
const atkOf = (n) => ids.slice(0, n).map((id) => S.npcHeroQ(id, 60, Math.max(...S.heroQualities[id])));
const boss = S.npcHeroQ(16101, 60, Math.max(...S.heroQualities[16101]));
boss.hp = 500000; boss.maxhp = 500000;
for (const n of [4, 5, 6, 7]) {
  const t = Date.now();
  try {
    const r = ENG.simulate({ atk: atkOf(n), def: [boss], seed: 12345 });
    const rep = r.replay || {};
    console.log(n + " units: result=" + r.result + " ms=" + (Date.now() - t) + " keys=" + Object.keys(rep).join(",")
      + " d=" + JSON.stringify(rep.d).slice(0, 300) + " u=" + JSON.stringify(rep.u || rep.units || null).slice(0, 300));
  } catch (e) {
    console.log(n + " units: ERROR " + e.message + " ms=" + (Date.now() - t));
  }
}
