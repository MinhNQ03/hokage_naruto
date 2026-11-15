// J248 — từ _template.js; fixture/open/act của click kit, không dò cây node/toạ độ.
const path = require('path');
const lib = require('../lib'), act = require('../act'), openMod = require('../open');
const common = require('./common'), fixture = require('../fixture');
(async () => {
  const { opt } = common.args(), c = lib.cfg(opt('slot', process.env.CLICK_SLOT || 48));
  const shots = path.resolve(opt('shots', path.join(lib.DIR, 'logs', String(c.slot), 't248')));
  require('fs').mkdirSync(shots, { recursive: true });
  const result = new lib.Result('t248_tower_milestone');
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, 'acc.json'), lv: 60, gold: 1000000, stone: 10000, vip: 3,
    guide: 'done', heroes: '10010,10020,10030,10040,10250', heroLv: 45 });
  const { conn } = await lib.wsLogin(c, acc);
  await conn.ask('PlayerTowerInfo', []);
  for (let n = 1; n <= 4; n++) { const b = await conn.ask('BeforeTowerFight', []); await conn.ask('AfterTowerFight', [b.data.sign, []]); }
  conn.close();
  const home = await openMod.ensureHome(c, acc, {});
  result.check('đăng nhập vào làng', home.ok, home.why || '');
  if (!home.ok) throw Error(home.why);
  // Chỉ mở đúng màn tháp hiện tại bằng constructor client sẵn có (MainScene.goCommonTower:2580).
  openMod.SCREENS.t248 = { markers: ['Thủ Lĩnh Tầng 5'], js: `(function(){
    EventDispatcher.shared().addListener(SVRCMD.PlayerTowerInfo,function(cmd,p){
      EventDispatcher.shared().removeListenerByDelgate(this,cmd);
      cc.director.getRunningScene().addChild(new LostTowerView(p.data,true,true,null),9999);
    },cc.director.getRunningScene());Netty.shared().sendPackage(SVRCMD.PlayerTowerInfo,[]);return {ok:true};})()` };
  const opened = await openMod.open(c, 't248', {});
  result.check('mở tầng Thủ Lĩnh 5', opened.ok, opened.why || '');
  console.log('MEMBERS', JSON.stringify(await act.members(c)));
  const rule = await act.click(c, 'Quy tắc', { wait: 1000 });
  result.check('bấm Quy tắc', rule.ok, rule.why || '');
  const labels = (await lib.labels(c)).join('\n');
  result.check('luật có mốc thưởng và Thủ Lĩnh', labels.includes('tự động nhận 2 Bí đỏ') && labels.includes('5 Chìa') === false && labels.includes('1 Chìa khóa vàng') && labels.includes('5 ninja cùng loại'), labels.slice(-160));
  await lib.shot(c, path.join(shots, 'final.png'));
  console.log('T248 CLICK', JSON.stringify(result.summary()));
  process.exit(result.fail ? 1 : 0);
})().catch(e => { console.error(e.stack); process.exit(1); });
