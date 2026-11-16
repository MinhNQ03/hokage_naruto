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
// Trạng thái SkinView đang mở: hình động (skeleton idle), banner tiêu đề, ninja đang mở.
const VIEW_STATE = `(function(){ try {
  var s = cc.director.getRunningScene(), v = null;
  for (var i = 0; i < s.children.length; i++) {
    var n = s.children[i];
    if (n instanceof SkinView) v = n;
    else for (var j = 0; j < (n.children || []).length; j++) if (n.children[j] instanceof SkinView) v = n.children[j];
  }
  if (!v) return null;
  var badgeX = v._badge ? Math.round(v._badge.getPositionX()) : null;
  return {hero: v._hero && v._hero.id, anims: (v._animations || []).length, badge: v._badgeSkinId, badgeX: badgeX,
    preview: !!v._previewIdle, banner: !!cc.spriteFrameCache.getSpriteFrame('02_title_banner.png'),
    heroName: v._hero && v._hero.config && v._hero.config.name,
    wear: v._info && v._info.wear, lv: v._info && v._info.default_lv, stone: v._info && v._info.stone};
  } catch (e) { return {error: String(e)}; }
})()`;
async function viewState(c) {
  return lib.nav(c).ev(VIEW_STATE);
}
// Bật skin.enabled=1 CHỈ trong schema test của slot (skin.enabled mặc định 0, work/server/tunables.js:24).
// Nguồn: work/server/handlers/zzz_skin.js:22 (reply enabled = K.value('enabled')),
// work/server/tunables.js:736-740 (NOTIFY mang tên schema) — cùng cách scenarios/j231_gem_economy.js:49-58.
async function enableSkin(c) {
  const schema = c.schema || 'c' + c.slot;
  if (!/^c[0-9]+$/.test(schema)) throw new Error('slot click phải dùng schema test c<N>: ' + schema);
  const rows = lib.dbSql(c, `WITH enabled AS (
    INSERT INTO server_tunables (server_id, key, value, reason, updated_at)
    VALUES (0, 'skin.enabled', 1, 'J269 click fixture', now())
    ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value,
      reason = EXCLUDED.reason, updated_at = now()
    RETURNING value
  ) SELECT value, pg_notify($1, $2) FROM enabled`,
  [(process.env.TUNE_CHANNEL_BASE || 'ninja_tunables') + '@' + schema,
    JSON.stringify({type: 'tunable_change', key: 'skin.enabled', value: 1})]);
  const ok = Number((rows[0] || {}).value) === 1;
  if (ok) await lib.sleep(600);
  return ok;
}
// Bỏ PartnerMain của ninja trước để `_btn_skin` không trùng tên khi mở ninja 2.
async function dropPartnerMain(c) {
  await lib.nav(c).ev('(function(){var s=cc.director.getRunningScene();for(var i=s.children.length-1;i>=0;i--){var n=s.children[i];if(n instanceof PartnerMain)n.removeFromParent(true);}return true;})()');
}

(async function () {
  const c6 = lib.cfg(Number(common.args().opt('slot', process.env.CLICK_SLOT || 1)));
  if (!(await enableSkin(c6))) throw new Error('không bật được skin.enabled=1 trong schema test');
  const ctx = await common.prepare({name: 'j269_skin', fixture: {lv: 81, heroes: '10020,10030', guide: 'done',
    items: '10180:5000'}});
  const {c, shots, result} = ctx;
  await lib.hookReplies(c);
  const heroes = await lib.nav(c).ev('(function(){var hs=gamePlayer.getHeros||[];return hs.map(function(h){return String(h.id);});})()');
  result.check('tài khoản có >=2 ninja', (heroes || []).length >= 2, JSON.stringify(heroes));
  if ((heroes || []).length < 2) return finish(result);

  // ---- ninja 1: màn chi tiết ninja, nút Skin nằm dưới Trang bị ----
  await lib.nav(c).ev('(function(){var hs=gamePlayer.getHeros||[];cc.director.getRunningScene().addChild(new PartnerMain(hs,0),999);return true;})()');
  const skinBtn = await lib.waitFor(async () => hasMember(await act.members(c), '_btn_skin'), 'nút Skin', 10000);
  await lib.shot(c, path.join(shots, 'T269_00_before_skin.png'));
  result.check('nút Skin hiện dưới Trang bị (SkinInfo enabled)', !!skinBtn);
  if (skinBtn) {
    // Hình học: nút phải nằm DƯỚI nút Trang bị/ninja tool, không đè nút nào khác (bài học T204).
    const geo = await lib.nav(c).ev(`(function(){var s=cc.director.getRunningScene(),pm=null;
      for(var i=0;i<s.children.length;i++)if(s.children[i] instanceof PartnerMain)pm=s.children[i];
      if(!pm||!pm._skinBtn||!pm._ninjaToolBtn)return null;
      function r(n){var z=n.getContentSize(),c=n.convertToWorldSpace(cc.p(z.width/2,z.height/2));
        return {x:Math.round(c.x),y:Math.round(c.y),w:Math.round(z.width),h:Math.round(z.height)};}
      return {skin:r(pm._skinBtn),tool:r(pm._ninjaToolBtn)};})()`);
    result.check('nút Skin nằm dưới nút Trang bị (cùng cột, thấp hơn)',
      !!geo && geo.skin.y < geo.tool.y && Math.abs(geo.skin.x - geo.tool.x) < 40, JSON.stringify(geo));
    const listed = (await act.members(c)).found || [];
    const sk = listed.filter((x) => x.name === '_btn_skin')[0];
    const clash = sk ? listed.filter((x) => x !== sk && Math.abs(x.x - sk.x) < (x.w + sk.w) / 2 &&
      Math.abs(x.y - sk.y) < (x.h + sk.h) / 2).map((x) => x.name) : [];
    result.check('nút Skin không đè nút nào đang hiện', !!sk && clash.length === 0, clash.join(','));
  }
  if (!skinBtn) {
    const st = await lib.nav(c).ev('(function(){var s=cc.director.getRunningScene(),pm=null;for(var i=0;i<s.children.length;i++)if(s.children[i] instanceof PartnerMain)pm=s.children[i];if(!pm)return "NO_PM";return {hero:pm._hero&&pm._hero.id,btn:!!pm._skinBtn,vis:pm._skinBtn?pm._skinBtn.isVisible():null,info:pm._skinInfo?{e:pm._skinInfo.enabled,slots:(pm._skinInfo.slots||[]).length}:null};})()');
    console.log('DEBUG state=' + JSON.stringify(st));
    console.log('DEBUG replies=' + JSON.stringify((await lib.repliesTake(c) || []).map((x) => [x.cmd, x.data && x.data.enabled, x.data && x.data.error])).slice(0, 600));
    return finish(result);
  }

  const click = await act.clickMember(c, '_btn_skin', {wait: 1500});
  await lib.shot(c, path.join(shots, 'T269_10_popup_ninja1.png'));
  result.check('bấm nút Skin mở được popup', click.ok, click.why || '');
  const v1 = await viewState(c);
  result.check('popup: banner tiêu đề + hình động ninja 1 (khung trái + thẻ 1)',
    !!v1 && v1.banner === true && v1.anims === 2 && v1.preview === true, JSON.stringify(v1));
  const labels1 = await common.labels(c);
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
  const vBefore = await viewState(c);
  const wear = await act.clickMember(c, '_btn_skinWear', {wait: 1200});
  await lib.shot(c, path.join(shots, 'T269_13_wear.png'));
  result.check('nút Dùng Skin bấm được (skin mặc định)', clickedDefault.ok && wear.ok, wear.why || '');
  const vw = await viewState(c);
  result.check('nhãn "Đang dùng" nằm trên đúng thẻ đang dùng (ô 1)',
    !!vw && String(vw.badge) === '0' && vw.badgeX < 200, 'before=' + JSON.stringify(vBefore) + ' after=' + JSON.stringify(vw));
  await act.clickMember(c, '_btn_skinClose', {wait: 900});
  const closed = !(await viewState(c));
  await lib.shot(c, path.join(shots, 'T269_14_closed.png'));
  result.check('nút Đóng đóng popup', closed);

  // ---- ninja 2: cùng popup, dữ liệu ninja khác ----
  await dropPartnerMain(c);
  await lib.nav(c).ev('(function(){var hs=gamePlayer.getHeros||[];cc.director.getRunningScene().addChild(new PartnerMain(hs,1),999);return true;})()');
  const btn2 = await lib.waitFor(async () => hasMember(await act.members(c), '_btn_skin'), 'nút Skin ninja 2', 10000);
  result.check('ninja 2 cũng có nút Skin', !!btn2);
  if (btn2) {
    await act.clickMember(c, '_btn_skin', {wait: 1500});
    await lib.shot(c, path.join(shots, 'T269_20_popup_ninja2.png'));
    const v2 = await viewState(c);
    const labels4 = await common.labels(c);
    result.check('popup ninja 2 khác dữ liệu ninja 1',
      !!v2 && v2.hero !== v1.hero && v2.heroName !== v1.heroName && labels4.join('|') !== labels1.join('|'),
      JSON.stringify(v2));
    await act.clickMember(c, '_btn_skinClose', {wait: 600});
  }

  const reps = (await lib.repliesTake(c)) || [];
  const counts = {};
  for (const r of reps) counts[r.cmd] = (counts[r.cmd] || 0) + 1;
  console.log('reply counts=' + JSON.stringify(counts));
  const probs = await common.problems(c);
  result.check('không lỗi JS/listener', probs.length === 0, probs.slice(0, 3).join(' | '));
  return finish(result);
})().catch(function (e) { console.error(e.stack || e); process.exit(1); });

function finish(result) {
  const summary = result.summary();
  process.exit(summary.fail ? 1 : 0);
}
