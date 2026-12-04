// J480 — click kiểm Boss Guild máu lớn (prod 04/12 bậc 12 = 2,93 tỷ): boss phải CÒN trên sân suốt trận và máu giảm
// (trước vá: máu đọc âm ⇒ boss biến mất sau 1–2 s, không số sát thương).
//   CLICK_SLOT=12 J480_HP=2925065750 node work/tools/click/scenarios/j480_gboss_bighp.js --fresh --shots <thư mục>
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
  lib.dbSql(c, `WITH up AS (INSERT INTO server_tunables (server_id, key, value, reason, updated_at) VALUES (0, $3, $4, 'J306 click', now())
    ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now() RETURNING value)
    SELECT value, pg_notify($1, $2) FROM up`, [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + schema, JSON.stringify({ type: "tunable_change", key, value }), key, value]);
  await lib.sleep(500);
}
(async () => {
  const HP = Number(process.env.J480_HP || 2925065750);
  const { c, acc, shots, result } = await common.prepare({
    name: "j480_gboss_bighp",
    fixture: { lv: 40, gold: 100000000, stone: 10000, vip: 8, heroes: HEROES },
  });
  const shot = (n) => lib.shot(c, path.join(shots, n)).catch(() => null);
  for (const [k, v] of [["guild_boss.open_guild_lv", 1], ["guild_boss.join_hours", 0], ["guild_boss.hp_base", HP], ["guild_boss.hp_mul", 1]]) await setTunable(c, k, v);
  lib.dbSql(c, "UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [acc.character_id]);
  await lib.getJson("http://127.0.0.1:" + c.player + "/reload").catch(() => null);
  await lib.sleep(4000);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("về làng", home.ok, home.why || "");
  const A = await lib.wsLogin(c, acc);
  let r = await A.conn.ask("CreateGroup", ["H" + String(Date.now()).slice(-6), 20806]);
  result.check("lập bang", !r.error, JSON.stringify(r.error || {}));
  try { A.conn.close(); } catch (e) { /* đã đóng */ }
  result.check("mở màn Bang", (await openMod.open(c, "union", {})).ok);
  await lib.sleep(1500);
  let k = await act.click(c, "Boss Guild", { wait: 3500 });
  result.check("bấm Boss Guild", k.ok, k.why || "");
  await lib.sleep(2500);
  k = await act.click(c, "Đánh", { wait: 2500 });
  const pick = await evv(c, "(function(){var L=[];(function w(n){if(n.onPickNinja&&n.onStart)L.push(n);var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());var e=L[0];if(!e)return 'no view';e.setTab(0);var hs=e._myHeroes();for(var i=0;i<hs.length&&i<4;i++)e.onPickNinja(hs[i],false);return e._sel.length;})()");
  result.check("chọn đội", pick.v >= 1, JSON.stringify(pick));
  k = await act.click(c, "Bắt đầu", { wait: 1000 });
  result.check("bấm Bắt đầu", k.ok, k.why || "");
  const boss = "(function(){var s=cc.director.getRunningScene();if(!(s instanceof ReplayScene)||!s.bm)return null;var d=s.bm.defenceGroup||[],b=d[0];return {n:d.length,hp:b?b.getHp():null,max:b?b.getMaxHp():null,t:s.bm.fightTime||0};})()";
  let t0 = 0, samples = [];
  for (let i = 0; i < 60 && !t0; i++) { await lib.sleep(500); const v = (await evv(c, boss)).v; if (v && v.n > 0) t0 = Date.now(); }
  result.check("vào màn trận (ReplayScene)", t0 > 0);
  for (const sec of [2, 4, 6, 9]) {
    await lib.sleep(Math.max(0, t0 + sec * 1000 - Date.now()));
    const v = (await evv(c, boss)).v; samples.push(Object.assign({ sec }, v || {}));
    await shot("j480_" + (HP / 1e9).toFixed(2) + "ty_" + sec + "s.png");
  }
  console.log("mẫu boss: " + JSON.stringify(samples));
  result.check("máu tối đa boss trên client = " + HP, samples.every((s) => s.max === HP), JSON.stringify(samples[0]));
  result.check("boss CÒN trên sân ở 2/4/6/9 s (máu > 0)", samples.every((s) => s.n >= 1 && s.hp > 0), JSON.stringify(samples));
  result.check("máu boss GIẢM trong trận (có sát thương)", samples[samples.length - 1].hp < HP, JSON.stringify(samples.map((s) => s.hp)));
  const pr = await common.problems(c);
  result.check("không lỗi JS/listener", pr.length === 0, JSON.stringify(pr.slice(0, 3)));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
