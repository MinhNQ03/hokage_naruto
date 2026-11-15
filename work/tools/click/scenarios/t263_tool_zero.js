// T263 — ninja_tool hết số lượng: ô phải biến mất khỏi lưới, bảng chi tiết không trỏ tool đã hết.
const path = require('path');
const lib = require('../lib'), act = require('../act'), openMod = require('../open');
const common = require('./common'), fixture = require('../fixture');
(async () => {
  const { opt } = common.args(), c = lib.cfg(opt('slot', process.env.CLICK_SLOT || 63));
  const shots = path.resolve(opt('shots', path.join(lib.DIR, 'logs', String(c.slot), 't263')));
  require('fs').mkdirSync(shots, { recursive: true });
  const result = new lib.Result('t263_tool_zero');
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, 'acc.json'), lv: 60, gold: 1000000, stone: 10000, vip: 3,
    guide: 'done', heroes: '10010,10020,10030', heroLv: 45, items: process.env.T263_ITEMS || 'tool:150007:2,tool:150008:1' });
  const home = await openMod.ensureHome(c, acc, {});
  result.check('vào làng', home.ok, home.why || '');
  const ev = async (js) => (await lib.getJson('http://127.0.0.1:' + c.player + '/eval?js=' + encodeURIComponent('(function(){try{return {v:(' + js + ')};}catch(e){return {e:String(e)};}})()')));
  console.log('OPEN', JSON.stringify(await ev('(function(){var s=cc.director.getRunningScene();var hs=gamePlayer.getHeros;s.addChild(new PartnerNinjaTool(hs,0),9999);return gamePlayer.getNinjiaTools().length;})()')));
  await lib.sleep(1500);
  const state = async (tag) => { const r = await ev('JSON.stringify({tools:gamePlayer.getNinjiaTools().map(function(t){return t.id+":"+t.amount}),grid:(function(){var out=[];function w(n){if(n.data&&n.data.amount!==undefined&&n.data.equipData)out.push(n.data.id+":"+n.data.amount);var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);}w(cc.director.getRunningScene());return out;})(),sel:(function(){var o=null;function w(n){if(n._selcetGem)o=n._selcetGem.id+":"+n._selcetGem.amount;var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);}w(cc.director.getRunningScene());return o;})()})'); console.log(tag, JSON.stringify(r)); await lib.shot(c, path.join(shots, tag + '.jpg')); return r; };
  await state('0_start');
  // chọn tool THỨ 2 (150008, còn 1) bằng đúng handler chọn ô, rồi Trang bị tới hết
  console.log('SEL', JSON.stringify(await ev('(function(){var f=null;function w(n){if(n.data&&n.data.id==150008&&n.index!==undefined)f=n;var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);}w(cc.director.getRunningScene());var p=f.getParent();while(p&&!p.onSelectTactic)p=p.getParent();p.onSelectTactic(f);return 1;})()')));
  await state('0b_selected2');
  for (let n = 1; n <= 2; n++) {
    const r = await act.click(c, 'Trang bị', { wait: 1500 });
    console.log('click', n, r.ok, r.why || '');
    await state(n + '_after');
  }
  console.log('T263 CLICK', JSON.stringify(result.summary()));
  process.exit(0);
})().catch(e => { console.error(e.stack); process.exit(1); });
