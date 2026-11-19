// T301 — đo đồng hồ ReplayLayer: A=60Hz x1, B=giả lập 120Hz (mainLoop thêm mỗi 8ms) x1, C=x3.
//   CLICK_SLOT=12 node work/tools/click/scenarios/t301_replay_clock.js --fresh --shots <thư mục>
// hp_base rất lớn (1e12) ⇒ trận kéo dài đủ để đo ~12 s. KHÔNG tăng timeScale.
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const fixture = require("../fixture");
const common = require("./common");

const HEROES = [10010, 10020, 10030, 10040, 10250, 10050, 10060];
const ev = (c, js) => lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js));
const evv = async (c, js) => ((await ev(c, "(function(){try{return {v:(" + js + ")};}catch(e){return {e:String(e.message||e)};}})()")).value || {});
const closeView = (c, cls) => ev(c, "(function(){var v=cc.director.getRunningScene();(function w(n){var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++){if(ch[i] instanceof " + cls + "){ch[i].onClose();return;}w(ch[i]);}})(v);})()");


async function setTunable(c, key, value) {
  const schema = c.schema || "c" + c.slot;
  if (!/^c[0-9]+$/.test(schema)) throw new Error("slot click phải dùng schema test c<N>: " + schema);
  lib.dbSql(c, `WITH up AS (INSERT INTO server_tunables (server_id, key, value, reason, updated_at) VALUES (0, $3, $4, 'T301 click', now())
    ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now() RETURNING value)
    SELECT value, pg_notify($1, $2) FROM up`, [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + schema, JSON.stringify({ type: "tunable_change", key, value }), key, value]);
  await lib.sleep(500);
}
(async () => {
  const { c, acc, shots, result } = await common.prepare({
    name: "t301_replay_clock",
    fixture: { lv: 40, gold: 100000000, stone: 10000, vip: 8, heroes: HEROES },
  });
  const shot = (n) => lib.shot(c, path.join(shots, n)).catch(() => null);
  for (const [k, v] of [["guild_boss.open_guild_lv", 1], ["guild_boss.join_hours", 0], ["guild_boss.hp_base", 1e12], ["guild_boss.hp_mul", 1]]) await setTunable(c, k, v);
  lib.dbSql(c, "UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [acc.character_id]);
  await lib.getJson("http://127.0.0.1:" + c.player + "/reload").catch(() => null);
  await lib.sleep(4000);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("về làng", home.ok, home.why || "");
  const A = await lib.wsLogin(c, acc);
  let r = await A.conn.ask("CreateGroup", ["S" + String(Date.now()).slice(-6), 20806]);
  result.check("A lập bang", !r.error, JSON.stringify(r.error || {}));
  await A.conn.ask("GroupSetting", [20806, 2, 30]);
  try { A.conn.close(); } catch (e) { /* đã đóng */ }

  result.check("mở màn Bang", (await openMod.open(c, "union", {})).ok);
  await lib.sleep(1500);
  let k = await act.click(c, "Boss Guild", { wait: 3500 });
  result.check("bấm Boss Guild", k.ok, k.why || "");
  await lib.sleep(2500);
  k = await act.click(c, "Đánh", { wait: 2500 });
  result.check("bấm Đánh ⇒ màn chọn đội", k.ok && (await common.labels(c)).indexOf("Chọn đội đánh Boss") >= 0, k.why || "");
  const pick = await evv(c, "(function(){var L=[];(function w(n){if(n.onPickNinja&&n.onStart)L.push(n);var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());var e=L[0];if(!e)return 'no view';e.setTab(0);var hs=e._myHeroes();e.onPickNinja(hs[0],false);return e._sel.length;})()");
  result.check("chọn 1 ninja", pick.v === 1, JSON.stringify(pick));
  result.check("bấm Bắt đầu", (await act.click(c, "Bắt đầu", { wait: 2500 })).ok);
  const FIND = "(function(){var f=null;(function w(n){if(f)return;if(typeof ReplayLayer!=='undefined'&&n instanceof ReplayLayer){f=n;return;}var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());return f;})()";
  let ok = false;
  for (let i = 0; i < 60 && !ok; i++) {
    await lib.sleep(1000);
    const l = await common.labels(c);
    if (l.indexOf("Dữ liệu") >= 0) await act.click(c, null, { at: [992, 497], label: "tiếp tục", wait: 2000 });
    const r = await evv(c, "(function(){var f=" + FIND + ";return f?f.timepoint:-1;})()");
    ok = r.v > 1500;
  }
  result.check("có ReplayLayer đang chạy", ok);
  const S = "(function(){var f=" + FIND + ";return f?[f.timepoint,Date.now()]:null;})()";
  const measure = async (name, secs, lo, hi, expectNote) => {
    const a = (await evv(c, S)).v; await lib.sleep(secs * 1000); const b = (await evv(c, S)).v;
    if (!a || !b) { result.check(name + ": layer còn", false); return null; }
    const ratio = (b[0] - a[0]) / (b[1] - a[1]);
    console.log("MEASURE " + name + " dtp=" + (b[0] - a[0]) + " dwall=" + (b[1] - a[1]) + " ratio=" + ratio.toFixed(3));
    result.check(name + " ratio " + ratio.toFixed(2) + " in [" + lo + "," + hi + "] " + (expectNote || ""), ratio >= lo && ratio <= hi);
    return ratio;
  };
  const old = process.env.OLD_BUILD === "1";
  await evv(c, "BattleManager.shared().setSpeed(1)");
  if (!old) await measure("A 60Hz x1", 4, 0.85, 1.1);
  const ml = (await evv(c, "typeof cc.director.mainLoop")).v;
  console.log("cc.director.mainLoop = " + ml);
  await evv(c, "window.__extra=setInterval(function(){cc.director.mainLoop();},8)");
  await measure("B 120Hz x1", 4, old ? 1.7 : 0.85, old ? 2.3 : 1.15);
  await evv(c, "clearInterval(window.__extra)");
  if (!old) {
    await evv(c, "BattleManager.shared().setSpeed(3)");
    await measure("C 60Hz x3", 3, 2.6, 3.2);
    await evv(c, "BattleManager.shared().setSpeed(1)");
  }
  const pr = await common.problems(c);
  result.check("không lỗi JS/listener", pr.length === 0, JSON.stringify(pr.slice(0, 3)));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
