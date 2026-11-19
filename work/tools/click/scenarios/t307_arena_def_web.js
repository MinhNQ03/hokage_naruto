// T307 — đội thủ Đấu trường đặt ở máy khác (iOS/Android) phải còn khi mở trên bản web (localStorage trống).
//   CLICK_SLOT=16 node work/tools/click/scenarios/t307_arena_def_web.js --fresh
const lib = require("../lib");
const openMod = require("../open");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const DEF = "10030,10040,10250";
const askInfo = `(function(){window.__ai=null;EventDispatcher.shared().addListener(SVRCMD.ArenaInfo,function(c,d){window.__ai=d&&d.data&&d.data.rank&&d.data.rank.def_heros;},window);Netty.shared().sendPackage(SVRCMD.ArenaInfo,[]);return 1})()`;
const defIds = async (c) => { await ev(c, askInfo); await lib.sleep(1500); const s = await ev(c, "String(window.__ai||'')"); try { return JSON.parse(s).map((x) => x.hero_id).sort().join(","); } catch (e) { return "?" + s.slice(0, 60); } };
(async () => {
  const { c, result } = await common.prepare({ name: "t307_arena_def_web", fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: "10010,10020,10030,10040,10250", arena: true } });
  await ev(c, `(function(){Netty.shared().sendPackage(SVRCMD.SetArenaLineup,[2,"${DEF}"]);return 1})()`);
  await lib.sleep(800);
  result.check("server lưu đội thủ máy khác", (await defIds(c)) === DEF.split(",").sort().join(","), await defIds(c));
  // bản web: localStorage của trình duyệt không có đội hình nào
  const ls = await ev(c, `(function(){var k=[],i;for(i=0;i<localStorage.length;i++)k.push(localStorage.key(i));k.forEach(function(x){if(/army/.test(x))localStorage.removeItem(x)});gameArmy.common_str="";gameArmy.pk_def_str="";return JSON.stringify({common:gameArmy.common_str})})()`);
  const r = await openMod.open(c, "arena", {});
  result.check("mở màn Đấu trường", r.ok, r.how);
  await lib.sleep(1500);
  const shown = await ev(c, `(function(){var s=cc.director.getRunningScene(),v=null;(function w(x){if(v)return;if(x instanceof PkView)v=x;(x.getChildren()||[]).forEach(w)})(s);return v?JSON.stringify({n:v._myPkData.def_heros.length,p:v._txt_power&&v._txt_power.getString()}):"no PkView"})()`);
  result.check("màn hiện đủ đội thủ đã đặt (3 ninja)", /"n":3/.test(shown), shown + " ls=" + ls);
  await ev(c, `(function(){var s=cc.director.getRunningScene(),v=null;(function w(x){if(v)return;if(x instanceof PkView)v=x;(x.getChildren()||[]).forEach(w)})(s);if(v)v.onClose();return 1})()`);
  await lib.sleep(1500);
  const after = await defIds(c);
  result.check("đóng màn xong server VẪN giữ đội thủ", after === DEF.split(",").sort().join(","), after);
  const findPk = `var s=cc.director.getRunningScene(),v=null;(function w(x){if(v)return;if(x instanceof PkView)v=x;(x.getChildren()||[]).forEach(w)})(s);`;
  // ô thủ trống (3/5 ninja) KHÔNG vẽ khung gạch kuang_ninja
  // (2) client tự gửi đội thủ RỖNG (web localStorage trống) ⇒ server giữ đội cũ
  await ev(c, `(function(){Netty.shared().sendPackage(SVRCMD.SetArenaLineup,[2,""]);Netty.shared().sendPackage(SVRCMD.SetArenaLineup,[2,"99999"]);return 1})()`);
  await lib.sleep(1000);
  result.check("gửi đội thủ rỗng / ninja không sở hữu ⇒ server vẫn giữ đội thủ", (await defIds(c)) === DEF.split(",").sort().join(","), await defIds(c));
  // (3) máy này thiếu 1 ninja của đội thủ trong danh sách ⇒ vẫn hiện đủ 3 (dựng từ bản ghi server), đóng màn không làm mất
  const r2 = await openMod.open(c, "arena", {});
  await lib.sleep(500);
  await ev(c, `(function(){${findPk}if(v)v.onClose();return 1})()`);
  await lib.sleep(800);
  await ev(c, `(function(){window.__hb=gamePlayer.getHeros.slice();gamePlayer.getHeros=gamePlayer.getHeros.filter(function(h){return h.id!=10040});return 1})()`);
  const r3 = await openMod.open(c, "arena", {});
  await lib.sleep(1500);
  const shown2 = await ev(c, `(function(){${findPk}if(!v)return "no PkView";var kn=cc.spriteFrameCache.getSpriteFrame("kuang_ninja.png"),kr=kn&&kn.getRect(),k=0;
    v._bg.getChildren().forEach(function(x){if(x instanceof cc.Sprite&&kr&&x.getTexture()===kn.getTexture()&&x.getTextureRect&&cc.rectEqualToRect(x.getTextureRect(),kr)&&x.y>v._bg.height-140)k++;});
    return JSON.stringify({n:v._myPkData.def_heros.length,slots:v._def_team.filter(Boolean).length,kuang:k})})()`);
  result.check("thiếu ninja trong danh sách máy ⇒ vẫn hiện đủ 3 ninja thủ", /"n":3/.test(shown2) && /"slots":3/.test(shown2), shown2 + " " + r3.how);
  result.check("ô thủ trống không còn khung gạch (kuang_ninja = 0)", /"kuang":0/.test(shown2), shown2);
  await ev(c, `(function(){${findPk}if(v)v.onClose();gamePlayer.getHeros=window.__hb;return 1})()`);
  await lib.sleep(1500);
  result.check("đóng màn xong server vẫn giữ đủ đội thủ", (await defIds(c)) === DEF.split(",").sort().join(","), await defIds(c));
  const s = result.summary(); process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
