// J228 Verify mode: based on _template.js; only kit clicks/members, no coordinates.
const path = require('path');
const lib = require('../lib');
const act = require('../act');
const openMod = require('../open');
const common = require('./common');
(async () => {
  const {c, shots, result} = await common.prepare({name:'j228_beast_turns',fixture:{lv:60,vip:0,sp:999,heroes:'10070',heroLv:1}});
  await openMod.open(c, 'home', {});
  const setup = '(function(){var s=cc.director.getRunningScene();s.addChild(new BeastMain(s),14);return true;})()';
  await lib.getJson('http://127.0.0.1:'+c.player+'/eval?js='+encodeURIComponent(setup));
  await lib.sleep(2000);
  await lib.shot(c, path.join(shots,'before_list.png'));
  const choose = '(function(){var s=cc.director.getRunningScene();s.addChild(new TrainChooseView(s,55050,55051),15);return true;})()';
  await lib.hookReplies(c);
  await lib.getJson('http://127.0.0.1:'+c.player+'/eval?js='+encodeURIComponent(choose));
  await lib.sleep(1500);
  await lib.shot(c,path.join(shots,'before_choose.png'));
  console.log('DAILY',JSON.stringify(await lib.repliesTake(c)));
  console.log('LABELS',JSON.stringify(await common.labels(c)));
  console.log('MEMBERS',JSON.stringify(await act.members(c)));
  const labels=await common.labels(c), label=labels.find(x=>x === 'Độ khó I');
  if(label){ const r=await act.click(c,label,{wait:1000}); console.log('CLICK',JSON.stringify(r)); }
  console.log('MEMBERS_FIGHT',JSON.stringify(await act.members(c)));
  result.check('có nút bắt đầu dùng được qua --member', (await act.members(c)).found.length>0,'không dùng tọa độ hay dò node');
  const summary = result.summary();
  process.exitCode = summary.fail ? 1 : 0;
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
