// J233 Verify mode, adapted from click/scenarios/_template.js; kit only.
const path = require('path');
const lib = require('../click/lib');
const act = require('../click/act');
const openMod = require('../click/open');
const common = require('../click/scenarios/common');
(async () => {
  const { c, shots, result } = await common.prepare({ name: 'J233 rules', fixture: { lv: 60, vip: 11 } });
  openMod.SCREENS.expedition = {
    markers: ['Tranh Bá'],
    js: '(function(){try{cc.director.getRunningScene().addChild(new ExpeditionMainLayer(),9999);return {ok:true};}catch(e){return {ok:false,why:String(e)};}})()'
  };
  const opened = await openMod.open(c, 'expedition', {});
  result.check('open expedition', opened.ok, opened.why);
  if (!opened.ok) { result.summary(); process.exit(1); }
  const clicked = await act.clickMember(c, '_rule_btn', { wait: 1000 });
  result.check('click rules member', clicked.ok, clicked.why);
  const labels = (await lib.labels(c)).join('\n');
  result.check('fixed MQ rule displayed', /Mật Quyển cố định mỗi hòm/.test(labels) && /Ác Mộng 14/.test(labels));
  result.check('sweep and lowering rules displayed', /Ác Mộng phải tự đánh/.test(labels) && /Giảm độ khó giữ nguyên đợt/.test(labels));
  await lib.shot(c, path.join(shots, 'j233_rules.png'));
  result.check('no listener errors', (await common.problems(c)).length === 0);
  process.exit(result.summary().fail ? 1 : 0);
})().catch(e => { console.error(e.stack || e); process.exit(1); });
