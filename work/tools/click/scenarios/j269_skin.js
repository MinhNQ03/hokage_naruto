// Parent owns the runtime. Run: node work/tools/click/scenarios/j269_skin.js --slot 6 --shots work/tools/reports/T269/shots
// --baseline stops after asserting that the actual Skin button opens the popup.
const path = require('path');
const lib = require('../lib');
const act = require('../act');
const common = require('./common');

(async function () {
  const ctx = await common.prepare({name: 'j269_skin', fixture: {lv: 81, heroes: '10020,10030', guide: 'done'}});
  const {c, shots, result} = ctx;
  await lib.hookReplies(c);
  const opened = await lib.nav(c).ev('(function(){var hs=gamePlayer.getHeros||[]; if(hs.length<2)return false; cc.director.getRunningScene().addChild(new PartnerMain(hs,0),999);return true;})()');
  result.check('two heroes available; open PartnerMain', !!opened);
  await lib.shot(c, path.join(shots, 'T269_00_before_skin.png'));
  const click = await act.clickMember(c, '_skinBtn', {wait: 1200});
  await lib.shot(c, path.join(shots, 'T269_01_skin.png'));
  result.check('actual Skin button is present and clickable', click.ok, click.why || click.reaction);
  result.check('Skin popup visible', (await common.labels(c)).some(function(t){return t.indexOf('Skin') >= 0;}));
  result.check('no JS/listener errors', (await common.problems(c)).length === 0);
  const summary = result.summary();
  process.exit(summary.fail ? 1 : 0);
})().catch(function(e){console.error(e.stack || e);process.exit(1);});
