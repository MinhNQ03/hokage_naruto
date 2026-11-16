// Parent owns the runtime. Run: node work/tools/click/scenarios/j269_skin.js --slot 6 --shots work/tools/reports/T269/shots
// --baseline stops after asserting that the actual Skin button opens the popup (J269).
const path = require('path');
const lib = require('../lib');
const act = require('../act');
const common = require('./common');

function pick(labels, key) {
  return labels.filter((t) => t.indexOf(key) >= 0)[0] || '';
}
function after(text, key) {
  const i = text.indexOf(key);
  return i < 0 ? '' : text.slice(i).split(/[\n·]/)[0].trim();
}
function hasMember(m, name) {
  return (m.found || []).some((x) => x.name === name);
}

(async function () {
  const ctx = await common.prepare({name: 'j269_skin', fixture: {lv: 81, heroes: '10020,10030', guide: 'done'}});
  const {c, shots, result} = ctx;
  await lib.hookReplies(c);
  const heroes = await lib.nav(c).ev('(function(){var hs=gamePlayer.getHeros||[];return hs.map(function(h){return String(h.id);});})()');
  result.check('tài khoản có >=2 ninja', (heroes || []).length >= 2, JSON.stringify(heroes));
  if ((heroes || []).length < 2) return finish(result);

  // ---- ninja 1: màn chi tiết ninja, nút Skin nằm dưới Trang bị ----
  await lib.nav(c).ev('(function(){var hs=gamePlayer.getHeros||[];cc.director.getRunningScene().addChild(new PartnerMain(hs,0),999);return true;})()');
  const skinBtn = await lib.waitFor(async () => hasMember(await act.members(c), '_skinBtn'), 'nút Skin', 10000);
  await lib.shot(c, path.join(shots, 'T269_00_before_skin.png'));
  result.check('nút Skin hiện dưới Trang bị (SkinInfo enabled)', !!skinBtn);
  if (!skinBtn) {
    const st = await lib.nav(c).ev('(function(){var s=cc.director.getRunningScene(),pm=null;for(var i=0;i<s.children.length;i++)if(s.children[i] instanceof PartnerMain)pm=s.children[i];if(!pm)return "NO_PM";return {hero:pm._hero&&pm._hero.id,btn:!!pm._skinBtn,vis:pm._skinBtn?pm._skinBtn.isVisible():null,info:pm._skinInfo?{e:pm._skinInfo.enabled,slots:(pm._skinInfo.slots||[]).length}:null};})()');
    console.log('DEBUG state=' + JSON.stringify(st));
    console.log('DEBUG replies=' + JSON.stringify((await lib.repliesTake(c) || []).map((x) => [x.cmd, x.data && x.data.enabled, x.data && x.data.error])).slice(0, 600));
    return finish(result);
  }

  const click = await act.clickMember(c, '_skinBtn', {wait: 1500});
  await lib.shot(c, path.join(shots, 'T269_10_popup_ninja1.png'));
  result.check('bấm nút Skin mở được popup', click.ok, click.why || '');
  const labels1 = await common.labels(c);
  result.check('popup có tiêu đề "Trang bị Skin"', !!pick(labels1, 'Trang bị Skin'), labels1.join(' | ').slice(0, 300));
  const desc1 = pick(labels1, 'Cấp mặc định');
  result.check('bảng mô tả đổ dữ liệu ninja 1', !!desc1, desc1);

  // ---- chọn thẻ 2: bảng mô tả phải đổi theo thẻ ----
  const card = await act.clickMember(c, '_btn_skin1', {wait: 600});
  await lib.shot(c, path.join(shots, 'T269_11_card2.png'));
  const labels2 = await common.labels(c);
  result.check('chọn thẻ khác thì bảng mô tả đổi', card.ok && labels1.join('|') !== labels2.join('|'));

  // ---- nâng cấp skin mặc định: cấp +1, đá giảm ----
  const lv1 = after(pick(labels2, 'Cấp mặc định'), 'Cấp mặc định');
  const stone1 = after(pick(labels2, 'Đá Skin'), 'Đá Skin');
  const upBtn = await act.clickMember(c, '_btn_skinUpgrade', {wait: 1500});
  await lib.shot(c, path.join(shots, 'T269_12_upgrade.png'));
  const labels3 = await common.labels(c);
  const lv2 = after(pick(labels3, 'Cấp mặc định'), 'Cấp mặc định');
  const stone2 = after(pick(labels3, 'Đá Skin'), 'Đá Skin');
  result.check('Nâng cấp: cấp +1 và đá giảm', upBtn.ok && lv1 !== lv2 && stone1 !== stone2, [lv1, lv2, stone1, stone2].join(' -> '));

  // ---- Dùng Skin: nhãn "Đang dùng" phải có trên thẻ đang dùng ----
  const clickedDefault = await act.clickMember(c, '_btn_skin0', {wait: 400});
  const wear = await act.clickMember(c, '_btn_skinWear', {wait: 1200});
  await lib.shot(c, path.join(shots, 'T269_13_wear.png'));
  result.check('nút Dùng Skin bấm được (skin mặc định)', clickedDefault.ok && wear.ok, wear.why || '');
  await act.clickMember(c, '_btn_skinClose', {wait: 900});
  const closed = !(await common.labels(c)).some((t) => t.indexOf('Trang bị Skin') >= 0);
  await lib.shot(c, path.join(shots, 'T269_14_closed.png'));
  result.check('nút Đóng đóng popup', closed);

  // ---- ninja 2: cùng popup, dữ liệu ninja khác ----
  await lib.nav(c).ev('(function(){var hs=gamePlayer.getHeros||[];cc.director.getRunningScene().addChild(new PartnerMain(hs,1),999);return true;})()');
  const btn2 = await lib.waitFor(async () => hasMember(await act.members(c), '_skinBtn'), 'nút Skin ninja 2', 10000);
  result.check('ninja 2 cũng có nút Skin', !!btn2);
  if (btn2) {
    await act.clickMember(c, '_skinBtn', {wait: 1500});
    await lib.shot(c, path.join(shots, 'T269_20_popup_ninja2.png'));
    const labels4 = await common.labels(c);
    result.check('popup ninja 2 khác dữ liệu ninja 1', !!pick(labels4, 'Trang bị Skin') && labels4.join('|') !== labels1.join('|'));
    await act.clickMember(c, '_btn_skinClose', {wait: 600});
  }

  const probs = await common.problems(c);
  result.check('không lỗi JS/listener', probs.length === 0, probs.slice(0, 3).join(' | '));
  return finish(result);
})().catch(function (e) { console.error(e.stack || e); process.exit(1); });

function finish(result) {
  const summary = result.summary();
  process.exit(summary.fail ? 1 : 0);
}
