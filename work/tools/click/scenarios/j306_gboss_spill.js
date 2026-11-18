// J306 — click kiểm Boss Guild: sát thương TRÀN ở màn kết quả (dòng "Tràn sang bậc 2") + màn Thể lệ đánh số mới.
//   CLICK_SLOT=12 node work/tools/click/scenarios/j306_gboss_spill.js --fresh --shots <thư mục>
// hp_base nhỏ (1000) ⇒ 1 trận thật hạ bậc 1, phần dư tràn sang bậc 2. Tiền đề ghi bằng SQL server_tunables + pg_notify.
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
  const { c, acc, shots, result } = await common.prepare({
    name: "j306_gboss_spill",
    fixture: { lv: 40, gold: 100000000, stone: 10000, vip: 8, heroes: HEROES },
  });
  const shot = (n) => lib.shot(c, path.join(shots, n)).catch(() => null);
  for (const [k, v] of [["guild_boss.open_guild_lv", 1], ["guild_boss.join_hours", 0], ["guild_boss.hp_base", 1000], ["guild_boss.hp_mul", 1]]) await setTunable(c, k, v);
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
  await act.setTimeScale(c, 8).catch(() => null);
  k = await act.click(c, "Bắt đầu", { wait: 3000 });
  result.check("bấm Bắt đầu", k.ok, k.why || "");
  let got = false;
  for (let i = 0; i < 90 && !got; i++) {
    await lib.sleep(i === 0 ? 1200 : 2000);
    const l = await common.labels(c);
    if (l.indexOf("Kết quả trận đánh") >= 0 || l.indexOf("Hạ Boss!") >= 0) { got = true; break; }
    if (l.indexOf("Dữ liệu") >= 0) await act.click(c, null, { at: [992, 497], label: "tiếp tục", wait: 3500 });
  }
  await act.setTimeScale(c, 1).catch(() => null);
  result.check("sau trận hiện bảng kết quả", got);
  await lib.sleep(2500);
  const rl = await common.labels(c);
  result.check("kết quả: Hạ Boss + dòng 'Tràn sang bậc 2' + sát thương gây ra", rl.indexOf("Hạ Boss!") >= 0 && rl.some((t) => /^Tràn sang bậc 2$/.test(t)) && rl.indexOf("Sát thương gây ra") >= 0, JSON.stringify(rl.slice(0, 24)));
  await shot("j306_01_result_spill.png");
  await act.click(c, "Đóng", { wait: 2000 });
  k = await act.click(c, "Thể lệ", { wait: 2000 });
  const allTxt = async () => ((await evv(c, "(function(){var o=[];(function w(n){if(n.getString&&typeof n.getString==='function'){try{o.push(String(n.getString()));}catch(e){}}var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());return o;})()")).v || []);
  let q = await allTxt();
  result.check("Thể lệ: 12 mục đánh số, tràn + quà theo đóng góp, không undefined", q.some((t) => /TRÀN/.test(t)) && q.some((t) => /ĐÓNG GÓP/.test(t)) && !q.some((t) => /undefined|NaN/.test(t)), JSON.stringify(q.slice(0, 6)));
  await shot("j306_02_rules_top.png");
  // cuộn xuống cuối để xem không tràn khung
  await evv(c, "(function(){var n0=0;(function w(n){if(n.jumpToBottom){n.jumpToBottom();n0++;}var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());return n0;})()");
  await lib.sleep(800);
  q = await allTxt();
  result.check("Thể lệ cuối: mục 12 + 10 kết liễu + 8 đóng góp có chữ", q.some((t) => /^12\. /.test(t)) && q.some((t) => /^10\. .*kết liễu/.test(t)) && q.some((t) => /^8\. .*ĐÓNG GÓP/.test(t)), JSON.stringify(q.filter((t) => /^\d+\. /.test(t)).map((t) => t.slice(0, 12))));
  await shot("j306_03_rules_bottom.png");
  const pr = await common.problems(c);
  result.check("không lỗi JS/listener", pr.length === 0, JSON.stringify(pr.slice(0, 3)));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
