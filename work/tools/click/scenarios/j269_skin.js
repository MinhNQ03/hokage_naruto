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
// J269e: đổi MỘT tunable trong schema test rồi NOTIFY (cùng đường với enableSkin) — dùng cho
// đối chứng âm "chữ luật đổi theo cấu hình" (bài học t181: chữ luật phải theo RuleVars, không cứng).
async function setTunable(c, key, value) {
  const schema = c.schema || 'c' + c.slot;
  if (!/^c[0-9]+$/.test(schema)) throw new Error('slot click phải dùng schema test c<N>: ' + schema);
  const rows = lib.dbSql(c, `WITH up AS (
    INSERT INTO server_tunables (server_id, key, value, reason, updated_at)
    VALUES (0, $3, $4, 'J269e rule-text control', now())
    ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value,
      reason = EXCLUDED.reason, updated_at = now()
    RETURNING value
  ) SELECT value, pg_notify($1, $2) FROM up`,
  [(process.env.TUNE_CHANNEL_BASE || 'ninja_tunables') + '@' + schema,
    JSON.stringify({type: 'tunable_change', key: key, value: value}), key, value]);
  await lib.sleep(600);
  return rows && rows.length === 1;
}
// Popup Quy tắc đang mở: số mục, toàn bộ chữ, thanh cuộn, và số RuleVars đang chạy để đối chiếu.
const RULE_STATE = `(function(){ try {
  var s = cc.director.getRunningScene(), v = null;
  (function walk(n, d){ if (!n || d > 3 || !n.getChildren) return;
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) {
      if (ch[i] instanceof SkinRuleView) v = ch[i]; walk(ch[i], d + 1); } })(s, 0);
  if (!v) return null;
  var R = (typeof RuleText !== 'undefined') ? RuleText.vars : null;
  return { lines: (v._lines || []).length, body: String(v._body || ''), scroll: !!v._scroll,
    step: R && R.skin_default_step_pct, max: R && R.skin_default_max, cap: R && R.skin_cap_pct,
    cri: R && R.skin_cri_cap, unlock: R && R.skin_unlock_cost, cost1: R && R.skin_default_cost_1,
    dup1: R && R.skin_dup_stone_1, rank5: R && R.skin_rank_5_pct, cp: R && R.skin_collect_points_default };
  } catch (e) { return {error: String(e)}; } })()`;
// Toạ độ CSS của nút X trong popup luật (nút ảnh không nhãn) để bấm THẬT như act.clickMember.
const RULE_CLOSE_AT = `(function(){ try {
  var s = cc.director.getRunningScene(), v = null;
  (function walk(n, d){ if (!n || d > 3 || !n.getChildren) return;
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) {
      if (ch[i] instanceof SkinRuleView) v = ch[i]; walk(ch[i], d + 1); } })(s, 0);
  if (!v) return null;
  var hit = null;
  (function walk2(n){ var ch = n.getChildren ? n.getChildren() : [];
    for (var i = 0; i < ch.length; i++) { if (!hit && ch[i] instanceof cc.MenuItemImage) hit = ch[i]; walk2(ch[i]); } })(v);
  if (!hit) return null;
  var cv = document.getElementById('gameCanvas'), r = cv.getBoundingClientRect();
  var vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
  var sz = hit.getContentSize(), p = hit.convertToWorldSpace(cc.p(sz.width / 2, sz.height / 2));
  var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
  return {x: Math.round(r.left + x * r.width / cv.width), y: Math.round(r.top + y * r.height / cv.height)};
  } catch (e) { return null; } })()`;
// Hình học nút "?" (J269e): nằm trong bảng giấy mô tả [585,164,460,369], không đè nút nào đang hiện
// và nằm bên phải hộp chữ tiêu đề (không đè chữ). Toạ độ world (gốc dưới-trái) nên y = 1024 - top.
const RULE_GEO = `(function(){ try {
  var s = cc.director.getRunningScene(), v = null;
  for (var i = 0; i < s.children.length; i++) { var n = s.children[i];
    if (n instanceof SkinView) v = n;
    else for (var j = 0; j < (n.children || []).length; j++) if (n.children[j] instanceof SkinView) v = n.children[j]; }
  if (!v || !v._btn_skinRule) return null;
  function rect(n) { var sz = n.getContentSize();
    var p0 = n.convertToWorldSpace(cc.p(0, 0)), p1 = n.convertToWorldSpace(cc.p(sz.width, sz.height));
    return {x0: Math.min(p0.x, p1.x), y0: Math.min(p0.y, p1.y), x1: Math.max(p0.x, p1.x), y1: Math.max(p0.y, p1.y)}; }
  var r = rect(v._btn_skinRule), hits = [];
  for (var k in v) {
    if (k.indexOf('_btn') !== 0 || k === '_btn_skinRule') continue;
    var b = v[k]; if (!b || typeof b.getContentSize !== 'function' || !b.isVisible()) continue;
    var q = rect(b);
    if (q.x1 <= r.x0 + 1 || q.x0 >= r.x1 - 1 || q.y1 <= r.y0 + 1 || q.y0 >= r.y1 - 1) continue;
    hits.push(k);
  }
  return {rule: r, hits: hits, title: v._title ? rect(v._title) : null,
    panel: (function () {   // bảng giấy mô tả [585,164,460,369] theo toạ độ board → world
      var bd = v._board, q0 = bd.convertToWorldSpace(cc.p(585, 1024 - 533)), q1 = bd.convertToWorldSpace(cc.p(1045, 1024 - 164));
      return {x0: Math.min(q0.x, q1.x), y0: Math.min(q0.y, q1.y), x1: Math.max(q0.x, q1.x), y1: Math.max(q0.y, q1.y)};
    })()};
  } catch (e) { return {error: String(e)}; } })()`;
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

  // ---- nút Nâng cấp: xám + lý do khi thiếu đá / đã cấp tối đa (bug #6) ----
  // Sửa _info ngay trên view (không đụng server) để dựng đúng 2 trạng thái không bấm được.
  const VIEW = `(function(){ var s = cc.director.getRunningScene(), v = null;
    for (var i = 0; i < s.children.length; i++) { var n = s.children[i];
      if (n instanceof SkinView) v = n;
      else for (var j = 0; j < (n.children || []).length; j++) if (n.children[j] instanceof SkinView) v = n.children[j]; }
    return v; })()`;
  const readBtn = `(function(){ var v = ${VIEW}; if (!v) return null;
    v.renderInfo(); var b = v._btn_skinUpgrade;
    return {enabled: b.isEnabled(), shade: !!v._upgradeShade && v._upgradeShade.isVisible(), reason: v._reason.getString()}; })()`;
  await lib.nav(c).ev(`(function(){ var v = ${VIEW}; v._info.stone = 10; return true; })()`);
  const low = await lib.nav(c).ev(readBtn);
  await lib.shot(c, path.join(shots, 'T269_15_upgrade_blocked.png'));
  result.check('Nâng cấp xám + lý do khi thiếu đá', !!low && low.enabled === false && low.shade && /Cần thêm/.test(low.reason), JSON.stringify(low));
  await lib.nav(c).ev(`(function(){ var v = ${VIEW}; v._info.stone = 99999; v._info.default_lv = v._info.default_max; return true; })()`);
  const maxed = await lib.nav(c).ev(readBtn);
  await lib.shot(c, path.join(shots, 'T269_16_upgrade_max.png'));
  result.check('Nâng cấp xám + lý do khi cấp tối đa', !!maxed && maxed.enabled === false && maxed.shade && /tối đa/.test(maxed.reason), JSON.stringify(maxed));

  // ---- J269e: nút "?" mở popup Quy tắc, mọi con số đọc từ RuleVars (t181) ----
  const ruleNone = await lib.nav(c).ev(RULE_STATE);
  result.check('trước khi bấm: chưa có popup Quy tắc', ruleNone === null, JSON.stringify(ruleNone));
  const geo2 = await lib.nav(c).ev(RULE_GEO);
  result.check('nút "?" nằm trong bảng mô tả, không đè nút khác, không đè chữ tiêu đề',
    !!geo2 && !!geo2.rule && geo2.hits.length === 0
    && geo2.rule.x0 >= geo2.panel.x0 && geo2.rule.x1 <= geo2.panel.x1
    && geo2.rule.y0 >= geo2.panel.y0 && geo2.rule.y1 <= geo2.panel.y1
    && (!geo2.title || geo2.rule.x0 >= geo2.title.x1 - 1),
    JSON.stringify(geo2 && {r: geo2.rule, hits: geo2.hits, title: geo2.title}));
  const ruleBtn = await act.clickMember(c, '_btn_skinRule', {wait: 1200});
  await lib.nav(c).ev('(function(){ if (typeof RuleText !== "undefined") RuleText.refresh(true); return true; })()');
  await lib.sleep(900);
  const rule = await lib.nav(c).ev(RULE_STATE);
  await lib.shot(c, path.join(shots, 'T269_17_rule.png'));
  result.check('nút "?" mở popup Quy tắc Skin (có thanh cuộn)',
    !!ruleBtn.ok && !!rule && rule.lines >= 6 && !!rule.scroll,
    ruleBtn.why || JSON.stringify(rule && {lines: rule.lines, scroll: rule.scroll}));
  const body = (rule && rule.body) || '';
  const numKeys = ['step', 'max', 'cap', 'cri', 'unlock', 'cost1', 'dup1', 'rank5', 'cp'];
  const numMiss = numKeys.filter((k) => !rule || rule[k] === undefined || rule[k] === null
    || body.indexOf(String(rule[k])) < 0);
  result.check('mọi con số trong chữ luật khớp RuleVars (skin_*)', numMiss.length === 0,
    'thiếu: ' + numMiss.join(',') + ' | ' + body.slice(0, 140));
  result.check('chữ luật không còn {khoá} chưa thay', body.indexOf('{skin_') < 0);
  const need = ['Skin Mặc định', 'cấp ' + (rule && rule.max) + ' = ', 'SỞ HỮU', 'Hiếm', 'Sử thi',
    'Huyền thoại', 'Điểm Sưu Tầm', 'Trần', 'Đá Skin', 'Shop Tranh Bá'];
  const lack = need.filter((s) => body.indexOf(s) < 0);
  result.check('đủ các mục luật bắt buộc (mặc định/sở hữu/độ hiếm/sưu tầm/trần/nguồn đá)',
    lack.length === 0, 'thiếu: ' + lack.join(','));

  // Đối chứng âm: đổi skin.default_step_pct trong schema test ⇒ chữ luật đổi theo (không phải số cứng).
  const origStep = rule && rule.step;
  let closedRule = false, ctlOk = false, backOk = false;
  if (origStep !== undefined && origStep !== null) {
    const at = await lib.nav(c).ev(RULE_CLOSE_AT);
    if (at) { await act.click(c, null, {at: [at.x, at.y], wait: 900}); closedRule = (await lib.nav(c).ev(RULE_STATE)) === null; }
    await lib.shot(c, path.join(shots, 'T269_18_rule_closed.png'));
    await setTunable(c, 'skin.default_step_pct', 0.7);
    await act.clickMember(c, '_btn_skinRule', {wait: 1200});
    await lib.nav(c).ev('(function(){ if (typeof RuleText !== "undefined") RuleText.refresh(true); return true; })()');
    await lib.sleep(900);
    const ctl = await lib.nav(c).ev(RULE_STATE);
    await lib.shot(c, path.join(shots, 'T269_19_rule_step07.png'));
    ctlOk = !!ctl && String(ctl.body).indexOf('0.7') >= 0 && String(ctl.body).indexOf(String(origStep)) < 0;
    result.check('đối chứng âm: đổi skin.default_step_pct ⇒ chữ luật đổi theo 0.7',
      ctlOk, String(ctl && ctl.step) + ' | ' + String(ctl && ctl.body).slice(0, 120));
    await setTunable(c, 'skin.default_step_pct', origStep);
    const at2 = await lib.nav(c).ev(RULE_CLOSE_AT);
    if (at2) await act.click(c, null, {at: [at2.x, at2.y], wait: 900});
    await act.clickMember(c, '_btn_skinRule', {wait: 1200});
    await lib.nav(c).ev('(function(){ if (typeof RuleText !== "undefined") RuleText.refresh(true); return true; })()');
    await lib.sleep(900);
    const back = await lib.nav(c).ev(RULE_STATE);
    backOk = !!back && String(back.body).indexOf(String(origStep)) >= 0 && String(back.body).indexOf('0.7') < 0;
    result.check('trả cấu hình ⇒ chữ luật về số cũ ' + origStep, backOk);
    const at3 = await lib.nav(c).ev(RULE_CLOSE_AT);
    if (at3) await act.click(c, null, {at: [at3.x, at3.y], wait: 900});
  }
  result.check('nút X của popup Quy tắc đóng được', closedRule);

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
