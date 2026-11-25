// J421 — CLICK KIỂM Tháp Mở rộng 250 tầng: tài khoản đứng ở tầng 200 (độ khó 11) ⇒ màn tháp hiện tầng kế
// (201) với đội địch cấp 58587 phẩm 15; vào màn dàn trận tầng 201 đủ 5 địch; rồi tầng 249 ⇒ tầng 250 cấp 339150.
//   bash work/tools/click/env.sh up 69 && node work/tools/click/scenarios/j421_tower250.js --slot 69 --shots <dir>
const path = require("path");
const lib = require("../lib");
const openMod = require("../open");
const common = require("./common");
const fs = require("fs");
const SLOT = (process.argv[process.argv.indexOf("--slot") + 1]) || "1";
const MOCK = path.join(__dirname, "..", "logs", SLOT, "mock.log");
const count = (re) => (fs.readFileSync(MOCK, "utf8").match(re) || []).length;

const VIEW_JS = `(function(){ try { var v = null;
  (function walk(n){ if (!n || v || !n.getChildren) return; if (typeof NOEndTowerView !== 'undefined' && n instanceof NOEndTowerView) { v = n; return; }
    var cs = n.getChildren(); for (var i = 0; i < cs.length; i++) walk(cs[i]); })(cc.director.getRunningScene());
  if (!v) return { error: 'no NOEndTowerView' };
  var lv = (v._def_arr || []).map(function(h){ return h.hero_level + '/q' + h.hero_quality; });
  return { start: v._startId, layer: v._data.layer, next: v._startId + v._data.layer + 1, def: lv };
} catch (e) { return { error: String(e) }; } })()`;
const EMB_JS = `(function(){ try { var v = null, e = null;
  (function walk(n){ if (!n || !n.getChildren) return; if (typeof NOEndTowerView !== 'undefined' && n instanceof NOEndTowerView) v = n;
    if (typeof NoEndEmbattleView !== 'undefined' && n instanceof NoEndEmbattleView) e = n;
    var cs = n.getChildren(); for (var i = 0; i < cs.length; i++) walk(cs[i]); })(cc.director.getRunningScene());
  if (!e && v) { v.toChallenge(); return { called: 1 }; }
  if (!e) return { error: 'no view' };
  if (!e.__j421) { e.__j421 = 1; e.requestBattle(); return { battle: 1 }; }
  var n = 0; (e.wave || []).forEach(function(w){ for (var k in w) n++; });
  return { chapter: e._chapterId, enemies: n, scene: String(cc.director.getRunningScene().__classname__ || cc.director.getRunningScene().constructor.name || '') };
} catch (err) { return { error: String(err) }; } })()`;

async function run(layer, want, shotName) {
  const { c, shots, result } = await common.prepare({
    name: "j421_tower250_" + layer,
    fixture: { lv: 90, gold: 2000000, stone: 20000, vip: 6,
      noEnd: { 11: { layer: layer, max_layer: layer, chest: 0 } } },
  });
  const ev = async (js) => ((await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))) || {}).value || {};
  const op = await openMod.open(c, "noendex11", { timeout: 20000 });
  await lib.sleep(1500);
  const v = await ev(VIEW_JS);
  await lib.shot(c, path.join(shots, shotName + "_thap.png"));
  result.check("tầng " + layer + ": mở tháp 11, tầng kế = " + (90000 + layer + 1), op.ok && v.next === 90000 + layer + 1, JSON.stringify(v));
  result.check("tầng " + (layer + 1) + ": 5 địch cấp " + want, (v.def || []).length === 5 && v.def.every((x) => x === want), JSON.stringify(v.def));
  const after0 = count(/<- AfterNoEndTowerFight/g), ferr0 = count(/"k":"ferr"/g);
  await ev(EMB_JS);
  await lib.sleep(2500);
  await ev(EMB_JS);
  await lib.sleep(12000);
  const e = await ev(EMB_JS);
  await lib.shot(c, path.join(shots, shotName + "_dantran.png"));
  for (let i = 0; i < 30 && count(/<- AfterNoEndTowerFight/g) === after0; i++) await lib.sleep(2000);
  result.check("tầng " + (layer + 1) + ": đánh trận thật tới hết, client gửi AfterNoEndTowerFight", count(/<- AfterNoEndTowerFight/g) > after0, JSON.stringify(e));
  result.check("tầng " + (layer + 1) + ": không lỗi vòng khung (ferr) trong trận", count(/"k":"ferr"/g) === ferr0, "ferr +" + (count(/"k":"ferr"/g) - ferr0));
  result.check("tầng " + (layer + 1) + ": không lỗi JS/toast đỏ", (await common.problems(c)).length === 0, JSON.stringify((await common.problems(c)).slice(0, 2)));
  return result.summary();
}

(async () => {
  if (process.env.CTRL) { const z = await run(199, "56525/q14", "t200"); process.exit(z.fail ? 1 : 0); }
  const a = await run(200, "58587/q15", "t201");
  const b = await run(249, "339150/q17", "t250");
  process.exit(a.fail || b.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
