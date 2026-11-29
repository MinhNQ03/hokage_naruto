// J444 — Hợp thành tất cả trang bị (ninja tool) như ghép Đá: click thật nút → QtyPicker → xác nhận.
// Chạy: bash work/tools/click/env.sh up 44 && node work/tools/click/scenarios/j444_tool_compound_all.js --slot 44
const path = require('path');
const lib = require('../lib'), act = require('../act'), openMod = require('../open');
const common = require('./common'), fixture = require('../fixture');
(async () => {
  const { opt } = common.args(), c = lib.cfg(opt('slot', process.env.CLICK_SLOT || 44));
  const shots = path.resolve(opt('shots', path.join(lib.DIR, 'logs', String(c.slot), 'j444')));
  require('fs').mkdirSync(shots, { recursive: true });
  const result = new lib.Result('j444_tool_compound_all');
  const SRC = 122001;
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, 'acc.json'), lv: 60, gold: 100000000, stone: 10000, vip: 3,
    guide: 'done', heroes: '10010,10020,10030', heroLv: 45, items: 'tool:' + SRC + ':10' });
  const home = await openMod.ensureHome(c, acc, {});
  result.check('vào làng', home.ok, home.why || '');
  const ev = async (js) => ((await lib.getJson('http://127.0.0.1:' + c.player + '/eval?js=' + encodeURIComponent('(function(){try{return {v:(' + js + ')};}catch(e){return {e:String(e)};}})()'))) || {}).value || {};
  const amt = async () => (await ev('(function(){var o={};gamePlayer.getNinjiaTools().forEach(function(t){o[t.id]=t.amount});return JSON.stringify({t:o,g:gamePlayer.gold,s:gamePlayer.stone});})()')).v;
  console.log('BEFORE', await amt());
  // Đúng đường người chơi: màn Nhẫn cụ (PartnerNinjaTool, như t263) → chọn món → nút Nâng cấp → màn ghép.
  console.log('OPEN', JSON.stringify(await ev('(function(){var s=cc.director.getRunningScene();s.addChild(new PartnerNinjaTool(gamePlayer.getHeros,0),9999);return 1;})()')));
  await lib.sleep(1500);
  console.log('SEL', JSON.stringify(await ev('(function(){var f=null;function w(n){if(n.data&&n.data.id==' + SRC + '&&n.index!==undefined)f=n;(n.getChildren?n.getChildren():[]).forEach(w);}w(cc.director.getRunningScene());var p=f.getParent();while(p&&!p.onSelectTactic)p=p.getParent();p.onSelectTactic(f);return 1;})()')));
  await lib.sleep(500);
  const up = (await ev('LANSTR.UpgradeView_up')).v;
  const r0 = await act.click(c, up, { wait: 1200 });
  console.log('click', up, r0.ok, r0.why || '');
  await lib.shot(c, path.join(shots, '1_upgrade.jpg'));
  const lbl = (await ev('LANSTR.CompoundAll||"Hợp thành tất cả"')).v;
  const r1 = await act.click(c, lbl, { wait: 1200 });
  console.log('click', lbl, r1.ok, r1.why || '');
  await lib.shot(c, path.join(shots, '2_picker.jpg'));
  const pk = await ev('(function(){var hit=null;cc.director.getRunningScene().getChildren().forEach(function(n){if(n._opts&&n._max!==undefined)hit=n;});return hit?JSON.stringify({max:hit._max,n:hit._n}):null;})()');
  console.log('PICKER', JSON.stringify(pk));
  result.check('thanh chọn mở, tối đa 3 lần (10 món / 3 mỗi lần)', pk.v && JSON.parse(pk.v).max === 3, pk.v);
  const r2 = await act.click(c, 'Xác nhận', { wait: 2000 });
  console.log('confirm', r2.ok, r2.why || '', JSON.stringify(r2.cmds || []));
  await lib.sleep(1000);
  await lib.shot(c, path.join(shots, '3_result.jpg'));
  const after = JSON.parse(await amt());
  console.log('AFTER', JSON.stringify(after));
  result.check('còn 1 món ' + SRC + ', được 3 món ' + (SRC + 1), after.t[SRC] === 1 && after.t[SRC + 1] === 3, JSON.stringify(after.t));
  console.log('J444 CLICK', JSON.stringify(result.summary()));
  process.exit(0);
})().catch(e => { console.error(e.stack); process.exit(1); });
