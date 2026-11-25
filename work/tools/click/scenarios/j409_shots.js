// J409: chụp SkinView của Black Zetsu (3 skin) và Boruto. node ... --slot 9 --shots <dir>
const path = require("path"), lib = require("../lib"), act = require("../act"), common = require("./common");
(async () => {
  const c0 = lib.cfg(Number(common.args().opt("slot", 1)));
  lib.dbSql(c0, `WITH e AS (INSERT INTO server_tunables (server_id,key,value,reason,updated_at) VALUES (0,'skin.enabled',1,'J409',now()) ON CONFLICT (server_id,key) DO UPDATE SET value=1 RETURNING value) SELECT value, pg_notify($1,$2) FROM e`,
    [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@c" + c0.slot, JSON.stringify({ type: "tunable_change", key: "skin.enabled", value: 1 })]);
  await lib.sleep(600);
  const { c, shots } = await common.prepare({ name: "j409_shots", fixture: { lv: 81, heroes: "10560,11000,10710", guide: "done", items: "10180:5000" } });
  for (const hid of [10560, 11000, 10710]) {
    await lib.nav(c).ev(`(function(){var hs=gamePlayer.getHeros||[];var i=0;hs.forEach(function(h,k){if(String(h.id)=="${hid}")i=k});var s=cc.director.getRunningScene();s.addChild(new PartnerMain(hs,i),999);return i})()`);
    await act.clickMember(c, "_btn_skin", { wait: 2500 }).catch(() => {});
    for (let k = 1; k <= (hid === 10560 ? 3 : 1); k++) {
      await lib.nav(c).ev(`(function(){var s=cc.director.getRunningScene(),v=null;(function w(n,d){if(!n||d>3)return;(n.children||[]).forEach(function(x){if(x instanceof SkinView)v=x;w(x,d+1)})})(s,0);if(v){v._selected=${k};v.safeRender();}return !!v})()`);
      await lib.sleep(1200);
      await lib.shot(c, path.join(shots, "j409_skinview_" + hid + "_s" + k + ".png"));
    }
    await lib.nav(c).ev('(function(){var s=cc.director.getRunningScene();for(var i=s.children.length-1;i>=0;i--){var n=s.children[i];if(n instanceof PartnerMain)n.removeFromParent(true)}return 1})()');
  }
  process.exit(0);
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 400)); process.exit(1); });
