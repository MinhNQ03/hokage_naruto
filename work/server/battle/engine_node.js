'use strict';
// T45 spike: engine trận của client chạy headless trong Node (vm.Context). Chỉ có shim tối thiểu cho cc.* / DOM.
// T45b: VPS KHÔNG có work/client (update.sh chỉ đẩy work/server, admin, deploy, ConfigData) ⇒ file engine được
// CHÉP vào work/server/battle/vendor/ bằng `node work/tools/battle/vendor_sync.js` (test t45v canh md5 trùng bản client).
// Đọc từ vendor/ (đi cùng server); ConfigData đọc bản decoded/ (cũng được deploy, trùng md5 với client/res_vn).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CLIENT = path.resolve(__dirname, '../../client');     // CHỈ để vendor_sync/test so sánh; runtime không đọc
const VENDOR = process.env.BATTLE_VENDOR_DIR || path.join(__dirname, 'vendor');   // BATTLE_VENDOR_DIR: chỉ test (giả engine hỏng)
const SRC = path.join(VENDOR, 'src');
const CC = path.join(VENDOR, 'cc');
// Nơi bản gốc nằm trong work/client (cho vendor_sync + test): vendor/src/X ⇐ client/src/X ; vendor/cc/X ⇐ frameworks/.../core/X
const ORIGIN = { [SRC]: path.join(CLIENT, 'src'), [CC]: path.join(CLIENT, 'frameworks/cocos2d-html5/cocos2d/core') };
const CONFIG_PATH = path.resolve(__dirname, '../../decoded/res_vn/res/ConfigData.json');

// Thứ tự nạp (theo Files.js). Chỉ phần mô phỏng; không FightScene/Avatar/BaseCharacter/MovieClip/Hud.
const FILES = [
  [CC, 'platform/CCClass.js'],
  [CC, 'cocoa/CCGeometry.js'],
  [SRC, 'utils/md5.js'],
  [SRC, 'utils/Jsonzip.js'],
  [SRC, 'utils/Common.js'],
  [SRC, 'utils/JsonUnzip.js'],
  [SRC, 'utils/SCRandom.js'],
  [SRC, 'utils/EventDispatcher.js'],
  [SRC, 'mainCtrl/Macro.js'],
  [SRC, 'mainCtrl/Config.js'],
  [SRC, 'netWork/PackageWriter.js'],
  [SRC, 'netWork/PackageReader.js'],
  [SRC, 'baseConfig/ConfigSkillEffect.js'],
  [SRC, 'baseConfig/ConfigChapter.js'],
  [SRC, 'baseConfig/ConfigEquip.js'],
  [SRC, 'baseConfig/ConfigItem.js'],
  [SRC, 'baseConfig/ConfigHero.js'],
  [SRC, 'baseConfig/ConfigHeroLevel.js'],
  [SRC, 'baseConfig/ConfigHeroQuality.js'],
  [SRC, 'baseConfig/ConfigHeroQualityUp.js'],
  [SRC, 'baseConfig/ConfigSkill.js'],
  [SRC, 'baseConfig/ConfigSkillLevel.js'],
  [SRC, 'baseConfig/ConfigLevel.js'],
  [SRC, 'baseConfig/ConfigBox.js'],
  [SRC, 'baseConfig/ConfigBoxDrop.js'],
  [SRC, 'baseConfig/ConfigChapterBox.js'],
  [SRC, 'baseConfig/ConfigMission.js'],
  [SRC, 'baseConfig/ConfigGlobalVar.js'],
  [SRC, 'baseConfig/ConfigGoods.js'],
  [SRC, 'baseConfig/ConfigSignIn.js'],
  [SRC, 'baseConfig/ConfigShop.js'],
  [SRC, 'baseConfig/ConfigHonor.js'],
  [SRC, 'baseConfig/ConfigChapterNpc.js'],
  [SRC, 'baseConfig/ConfigBeast.js'],
  [SRC, 'baseConfig/ConfigFriendship.js'],
  [SRC, 'baseConfig/ConfigPkReward.js'],
  [SRC, 'baseConfig/ConfigPlayerHead.js'],
  [SRC, 'baseConfig/ConfigDialog.js'],
  [SRC, 'baseConfig/ConfigActivity.js'],
  [SRC, 'baseConfig/ConfigTask.js'],
  [SRC, 'baseConfig/ConfigSchool.js'],
  [SRC, 'baseConfig/ConfigEquipLevel.js'],
  [SRC, 'baseConfig/ConfigBaMen.js'],
  [SRC, 'baseConfig/ConfigNinjaTool.js'],
  [SRC, 'baseModel/Hero.js'],
  [SRC, 'baseModel/Skill.js'],
  [SRC, 'baseModel/Equip.js'],
  [SRC, 'baseModel/Item.js'],
  [SRC, 'baseModel/NinjaTool.js'],
  [SRC, 'modules/battle/BattleEvent.js'],
  [SRC, 'modules/battle/BattleAction.js'],
  [SRC, 'modules/battle/BattleSkillEffect.js'],
  [SRC, 'modules/battle/BattleActionGenerater.js'],
  [SRC, 'modules/battle/BattleAI.js'],
  [SRC, 'modules/battle/BattleIdea.js'],
  [SRC, 'modules/battle/BeastRules.js'],
  [SRC, 'modules/battle/BattleUnit.js'],
  [SRC, 'modules/battle/BattleManager.js'],
  [SRC, 'modules/battle/BattleModle.js'],
  [SRC, 'modules/battle/MonsterUnitGenerater.js'],
  [SRC, 'modules/battle/ReplayData.js'],
  // Chỉ để BattleUnit.castSkill đọc FightDataManager.instance().getSkillEffectInfo (pause_time) — KHÔNG gọi initBattle ⇒ không có listener UI.
  [SRC, 'modules/battle/FightDataManager.js'],
];

// Shim: thay những thứ chạm tới cocos/DOM/Cache trong vòng mô phỏng.
const SHIM = `
var window = this, global = this, self = this;
var cc = cc || {};
cc.log = function(){}; cc.warn = function(){}; cc.error = function(){}; cc.assert = function(){};
cc.sys = { isNative: false, os: 'node' };
cc.director = null;
var h5_language = 'vn';
var Cache = { getServerTime: function(){ return Date.now(); }, battlemng: null };
var NumUnit = NumUnit || { prompts: function(){}, getBamenAddSpeed: function(){ return 0; } };
// Cỡ màn hình thiết kế (main.js: 1136x640, hoặc 960x640 khi tỉ lệ < 1.5). Engine DÙNG nó ở 2 chỗ hiếm
// (BattleAI.js:408 ô đất giả cho skill MUTIRANDOMLOCKRPEAT; BattleActionGenerater.js:2418 kẹp biên) ⇒ kết quả
// phụ thuộc cỡ màn hình client. Server phải cố định một giá trị.
var WINSIZE = { width: __WINW, height: 640 };
var gamePlayer = { team_name: '', team_lv: 1 };
`;

// T45c: tối ưu bằng SHIM (không sửa vendor). BattleSkillEffect.bindExtra của client gắn 14 accessor RIÊNG cho từng
// hiệu ứng, mỗi lần gán chạy updateCheckPw (clone + getPw + toString) = cơ chế CHỐNG GIAN LẬN bộ nhớ phía client; headless
// không ai sửa bộ nhớ, checkCheat chỉ so checkPwStr == orgUnit.getPw() nên khi bỏ thì checkPwStr=null ⇒ checkCheat thoát sớm.
// Thay bằng accessor MỘT LẦN trên prototype, vẫn đọc/ghi đúng các trường `_x` (clone/getPw/ReplayData dùng). Kết quả byte-identical
// (t45_engine_node golden). BATTLE_SHIM_OPT=0 tắt (để đo trước/sau).
const OPT_SHIM = `(function(){
  var P = BattleSkillEffect.prototype;
  ['physicDmg','magicDmg','heal','dmgpertime','dmgpertimelast','dmgpertimetype','buffStatus','buffEffVal','buffEffVal2','pushDistance','powerGain','feedbackDmg','immunityType','isCritHit'].forEach(function(k){
    var u = '_' + k;
    Object.defineProperty(P, k, { configurable: true, get: function(){ return this[u]; }, set: function(v){ this[u] = v; } });
  });
  BattleSkillEffect.bindExtra = function(){};
})();`;

// J309: nhiều context (mỗi tổ hợp cờ tối ưu một cái) để bench A/B và golden chạy CÙNG tiến trình.
// Production vẫn chỉ tạo MỘT context (mặc định = tối ưu bật).
const _ctxs = Object.create(null);
const OPT_OFF = process.env.BATTLE_OPT === '0';        // BATTLE_OPT=0: tắt hết tối ưu J309 (mốc ĐỎ để A/B)
let _configJson = null;

// T45c: GỐC CHẬM LỚN — vm.createContext + sandbox: mọi tham chiếu biến toàn cục (SKILLEFFECT_*, BattleManager, cc, Math…)
// đi qua interceptor của context (chậm hàng chục lần so với biến cục bộ). Vòng quét buff/hành động gọi chúng hàng triệu lần
// mỗi trận. Cách mới: ghép shim + toàn bộ file engine thành thân MỘT hàm (new Function) ⇒ `var`/function top-level thành
// biến cục bộ của closure (ô context, nhanh), còn Math/JSON/Date là toàn cục thật của worker. `ctx.run(code)` = eval
// trực tiếp trong closure (thay vm.runInContext), `ctx.set(tên, giá trị)` gán biến trao đổi. BATTLE_ENGINE_VM=1 quay về vm cũ.
const USE_VM = process.env.BATTLE_ENGINE_VM === '1';
function load(opts) {
  opts = opts || {};
  // opt: undefined = đường production (shim + mọi miếng vá trừ cái bị BATTLE_OPT_<TÊN>=0);
  //      'shim' = chỉ shim T45c (mốc so sánh A/B), false = không shim không vá (đường gốc cổ), true = như undefined.
  const mode = opts.opt === undefined ? (OPT_OFF ? 'shim' : 'full') : (opts.opt === false ? 'none' : (opts.opt === 'shim' ? 'shim' : 'full'));
  const useOpt = mode !== 'none';
  const cfgPath = opts.configPath || CONFIG_PATH;
  const winW = opts.winWidth || 1136;
  const key = mode + '@' + winW + '@' + cfgPath;
  if (_ctxs[key]) return _ctxs[key];
  const txt = fs.readFileSync(cfgPath, 'utf8');
  let ctx;
  if (USE_VM) {
    const sandbox = { LANSTR: new Proxy({}, { get: (t, k) => (typeof k === 'string' ? k : undefined) }), console, Math, JSON, Date, Array, Object, String, Number, parseInt, parseFloat, isNaN, Error };
    const c = vm.createContext(sandbox);
    c.__WINW = winW;
    vm.runInContext(SHIM, c, { filename: 'shim.js' });
    for (const [base, rel] of FILES) vm.runInContext(fs.readFileSync(path.join(base, rel), 'utf8'), c, { filename: rel });
    vm.runInContext('BATTLE_POSITION = cc.p(-(REC_BATTLE_VIEW.width - WINSIZE.width) / 2, 250);', c);
    c.__txt = txt;
    vm.runInContext('Config.initData(__txt); delete __txt;', c);
    ctx = { run: (code) => vm.runInContext(code, c) };
    ctx.set = (k, v) => { c[k] = v; };
  } else {
    const parts = ['var LANSTR = new Proxy({}, { get: function(t, k){ return typeof k === "string" ? k : undefined; } }), __WINW = ' + (opts.winWidth || 1136) + ';\n', SHIM];
    for (const [base, rel] of FILES) parts.push('\n;/* ' + rel + ' */\n' + fs.readFileSync(path.join(base, rel), 'utf8'));
    parts.push('\n;BATTLE_POSITION = cc.p(-(REC_BATTLE_VIEW.width - WINSIZE.width) / 2, 250);\nvar __a, __d, __bm, __seed, __fid, __txt;\n' +
      'return { run: function(__c){ return eval(__c); }, set: function(__k, __v){ eval(__k + " = __v"); } };');
    ctx = new Function(parts.join('')).call({});
    ctx.set('__txt', txt);
    ctx.run('Config.initData(__txt); __txt = null;');
  }
  // T193: dòng phẩm bậc của Vĩ thú (hero 16x01) có equip_1..6 = 0 ở MỌI bậc ⇒ Hero.addEquip → Config.equip[0] undefined ⇒ TypeError.
  // Ô trang bị 0 = "không trang bị": thêm dòng rỗng chỉ số 0 (không ai dùng id 0 khác).
  ctx.run('if (!Config.equip[0]) Config.equip[0] = { id: 0, type: 0, name: "", hp: 0, atk: 0, def: 0, mp: 0, mp_def: 0, cri: 0, mp_cri: 0, skill: 0, quality: 1, level: 1 };');
  if (useOpt) {
    if (process.env.BATTLE_SHIM_OPT !== '0') ctx.run(OPT_SHIM);
    if (mode === 'full') {
      for (const p of OPT_PATCHES) {
        if (process.env['BATTLE_OPT_' + p.name] !== '0') ctx.run(p.code);
      }
    }
  }
  _ctxs[key] = ctx;
  return ctx;
}


// arenaReplayJson nằm trong FightScene.js (UI, không nạp được) ⇒ trích đúng đoạn hàm từ source client.
function extractArenaReplayJson(ctx) {
  const t = fs.readFileSync(path.join(SRC, 'modules/battle/FightScene.js'), 'utf8');
  const i = t.indexOf('arenaReplayJson = function');
  if (i < 0) throw new Error('arenaReplayJson không còn trong FightScene.js');
  const j = t.indexOf('\n};', i);
  ctx.run(t.slice(i, j + 3));
}

// Dựng ninja từ bản ghi giống `parseFoeHeros` (PkTeamSet.js) — Hero + initUpdate(rec) + HERO_HAD.
function buildBm(atkRecs, defRecs, opts) {
  const ctx = load();
  ctx.set('__a', atkRecs); ctx.set('__d', defRecs);
  return ctx.run(`(function(){
    function mk(rec){ var h = new Hero(Config.hero[rec.hero_id || rec.id]); h.initUpdate(rec); h.status = Hero.HERO_HAD; __gems(h, rec); return h; }
    // Ngọc (pos 101..106): client dựng ninja CỦA MÌNH nhét vào _tacticSkills ngay sau bí kíp, trước nhẫn cụ
    // (Player.updatePlayerHeroTactics); bản ghi snapshot mang chúng ở gem_i_id/gem_i_lv. J170: dùng CHUNG
    // Hero.applyFoeGems với client để trần tỉ lệ cộng từ ĐÁ (Hero.GEM_CAP) chỉ có một chỗ.
    function __gems(h, rec){ Hero.applyFoeGems(h, rec); }
    var bm = new BattleModle(); bm.attackGroup = []; bm.defenceGroup = []; var uid = 0;
    var ag = [], i;
    for (i = 0; i < __a.length; i++) { var h = mk(__a[i]); var u = new BattleUnit(h, h.maxhp, 0); u.id = ++uid; ag.push(u); }
    bm.attackGroup = ag; bm.attackGroupBackup = ag.slice(0);
    for (i = 0; i < __d.length; i++) { var h2 = mk(__d[i]); var m = new BattleUnit(h2, h2.maxhp, 0); m.id = ++uid; m.isMonster = false; m.isboss = false; bm.defenceGroup.push(m); }
    bm.isAttackAvatar = true;
    return bm;
  })()`);
}

const WINW = (ctx) => ctx.run('WINSIZE.width');

// Mô phỏng một trận như client chạy `FightScene` (record=true, tự đánh) rồi `runOutBattle`.
// input: { bm } | { bmString } | { atk, def }, seed → { result, replayJson, replay }
function simulate(input) {
  const ctx = load({ opt: input.opt });
  if (ctx.run('typeof arenaReplayJson') !== 'function') extractArenaReplayJson(ctx);
  let bm = input.bm;
  if (!bm && input.bmString) bm = ctx.run('(function(s){return BattleModle.getModleFromString(s.split(","));})')(input.bmString);
  if (!bm) bm = buildBm(input.atk, input.def);
  const seed = Number(input.seed) || 0;
  ctx.set('__defLostOut', -1); ctx.set('__defCutOut', 0); ctx.set('__defHitsOut', -1); ctx.set('__defHealOut', 0); ctx.set('__bm', bm); ctx.set('__seed', seed); ctx.set('__fid', input.arenaFoeId || 1);
  const json = ctx.run(`(function(){
    var bm = __bm; bm.arenaFoeId = __fid; bm.arenaSeed = __seed; bm.seed = __seed;
    var mgr = BattleManager.shared();
    mgr.init();
    mgr.beginWithModle(bm, true, __seed);
    // J475b: hiệu ứng "máu tối đa ±%" (SKILLEFFECT_MAXHP, vd Mu −32%) đổi maxhp rồi nhân máu hiện tại theo cùng tỉ lệ;
    // hết trận engine trả maxhp gốc nhưng máu đã bị cắt vẫn giữ ⇒ (max − còn lại) đếm phần CẮT thành "sát thương"
    // (id25 04/12: 1,57 tỷ/trận thay cho ~10 triệu). Ghi phần máu đổi do hiệu ứng này (setMaxHp rồi setHp đúng tỉ lệ)
    // để trừ ra. Chỉ quan sát, không đổi diễn biến trận (client mô phỏng lại phải ra y hệt).
    var dg0 = bm.defenceGroupBackup || bm.defenceGroup || [];
    for (var q = 0; q < dg0.length; q++) (function(u){
      if (!u || !u.setMaxHp || !u.setHp || !u.getHp) return;
      u.__hpCut = 0; u.__mhRatio = 0; u.__live = true; u.__hits = 0; u.__heal = 0;   // J477: tổng đòn trúng / hồi máu (đối chứng defLost)
      var oM = u.setMaxHp, oH = u.setHp;
      u.setMaxHp = function(v){ var old = this.getMaxHp(); this.__mhRatio = (this.__live && old > 0) ? Math.floor(v) / old : 0; return oM.apply(this, arguments); };
      u.setHp = function(v){
        var r = this.__mhRatio; this.__mhRatio = 0;
        var h0 = this.getHp(), isCut = false;
        if (r && r !== 1) { if (h0 > 0 && Math.abs(v - h0 * r) <= Math.max(2, Math.abs(h0 * r) * 1e-6)) { this.__hpCut += h0 - v; isCut = true; } }
        if (this.__live && !isCut) { if (v < h0) this.__hits += h0 - Math.max(0, v); else if (v > h0) this.__heal += v - h0; }
        return oH.apply(this, arguments);
      };
    })(dg0[q]);
    mgr.ai.autoFight(true);
    mgr.runOutBattle();
    // J472: máu đội THỦ thực mất (max − còn lại) — nguồn thật cho boss máu chung. rec.d (dmgTotal) thiếu một số
    // đường sát thương (~5–10%) ⇒ boss chết trong trận nhưng server trừ thiếu, ra ngoài boss còn sống.
    var dg = bm.defenceGroupBackup || bm.defenceGroup || [], lost = 0, cut = 0, hits = 0, heal = 0;
    for (var k = 0; k < dg.length; k++) { var u = dg[k]; if (u && u.getMaxHp) { u.__live = false; lost += Math.max(0, u.getMaxHp() - Math.max(0, u.getHp()) - (u.__hpCut || 0)); cut += (u.__hpCut || 0); hits += (u.__hits || 0); heal += (u.__heal || 0); } }
    __defLostOut = lost; __defCutOut = cut; __defHitsOut = hits; __defHealOut = heal;   // J476: phần cắt ra riêng để ghi log [gboss]/[coboss-fight]
    return arenaReplayJson(bm);
  })()`);
  const defLost = Number(ctx.run('typeof __defLostOut === "number" ? __defLostOut : -1'));
  const defCut = Number(ctx.run('typeof __defCutOut === "number" ? __defCutOut : 0')) || 0;
  const defHits = Number(ctx.run('typeof __defHitsOut === "number" ? __defHitsOut : -1'));
  const defHeal = Number(ctx.run('typeof __defHealOut === "number" ? __defHealOut : 0')) || 0;
  const replay = json ? JSON.parse(json) : null;
  // `fightData` = chuỗi gửi cho client: đúng biên bản client + `winsize` (cỡ màn hình thiết kế đã dùng để mô phỏng).
  let fightData = json;
  if (replay) { replay.winsize = [WINW(ctx), 640]; fightData = JSON.stringify(replay); delete replay.winsize; }
  return { result: !!(replay && replay.result), replayJson: json, fightData, replay, defLost: defLost >= 0 ? Math.floor(defLost) : undefined, defCut: Math.floor(defCut), defHits: defHits >= 0 ? Math.floor(defHits) : undefined, defHeal: Math.floor(defHeal) };
}

// Danh sách file vendor: [đường tương đối trong vendor/, đường tuyệt đối bản gốc trong client].
const VENDOR_FILES = FILES.concat([[SRC, 'modules/battle/FightScene.js']]).map(([base, rel]) => [
  path.relative(VENDOR, path.join(base, rel)), path.join(ORIGIN[base], rel)]);

// J309: các miếng vá tối ưu. Mỗi miếng = 1 hàm nóng, viết lại Y HỆT ngữ nghĩa trong shim (không sửa vendor),
// tắt riêng bằng BATTLE_OPT_<TÊN>=0, tắt hết bằng BATTLE_OPT=0. Kết quả phải TRÙNG TỪNG BYTE (t309_engine_golden).
const OPT_PATCHES = [
  // N1: BattleActionGenerater.countSkillEffect — 17,7% self-time (profile J309). Ba khối "giải khống" so sánh
  // acts[i].target.hero.config.id với 8/12/2 id ⇒ mỗi action 3 lượt đọc chuỗi property × 22, lặp mỗi tick mỗi unit.
  // Thay bằng bảng tra 1 lượt đọc; phần còn lại của hàm giữ NGUYÊN VĂN (chép từ vendor).
  { name: 'SKILLEX', code: `(function(){
  var P = BattleActionGenerater.prototype;
  var JY_ALL = {}, JY_ONE = {}, JY_EX = {};
  function set(o, a){ for (var i = 0; i < a.length; i++) o[a[i]] = 1; }
  set(JY_ALL, [10410, 10570, 10640, 10790, 10810, 10820, 17000, 17001]);
  set(JY_ONE, [10830, 10840, 10860, 10880, 10900, 10930, 10940, 10960, 10970, 11000, 11060, 11020]);
  set(JY_EX, [11040, 11060]);
  P.countSkillEffect = function(unit, timepoint, bm) {
        var acts = unit.actions;
        var rtn = [];
        var ac;


        var len = acts.length;
        for (var i = 0; i < len; i++)
        {
            var isoneactive = false;

            if (acts[i] && acts[i].skill.effects[0].startCountPoint <= timepoint && acts[i].skill.effects[0].isactive && !acts[i].skill.effects[0].doEffStarted)
            {
                ac = this.countSkillEffectByAction(acts[i], 1, bm, timepoint);
                isoneactive = true;
            }

            if (acts[i] && acts[i].target && acts[i].target.getHp() > 0)
            {
                if (acts[i] && acts[i].skill.effects[1].startCountPoint <= timepoint && acts[i].skill.effects[1].isactive && !acts[i].skill.effects[1].doEffStarted)
                {
                    ac = this.countSkillEffectByAction(acts[i], 2, bm, timepoint);
                    isoneactive = true;
                }
                if (acts[i] && acts[i].skill.effects[2].startCountPoint <= timepoint && acts[i].skill.effects[2].isactive && !acts[i].skill.effects[2].doEffStarted)
                {
                    ac = this.countSkillEffectByAction(acts[i], 3, bm, timepoint);
                    isoneactive = true;
                }
            }

            if (isoneactive)
            {
                if (ac != null && unit.id > 0)
                {
                    rtn.push(ac);
                }
            }


            //特殊：如果有全体解印，需要解除debuff并广播解印技能的onHurt消息
            if (acts[i] && acts[i].target && JY_ALL[acts[i].target.hero.config.id] === 1 && acts[i].target.hasDebuff())
            {
                var jysk = acts[i].target.hasJieYin();
                if (jysk)
                {
                    acts[i].target.willJieYin = true;
                    acts[i].target.willJieYinSkillId = jysk.id
                }
            }

            //特殊：如果有单体解印，需要解除debuff并广播解印技能的onHurt消息
            if (acts[i] && acts[i].target && JY_ONE[acts[i].target.hero.config.id] === 1 && acts[i].target.hasDebuff())
            {
                var jysk = acts[i].target.hasJieYinDanTi();
                if (jysk) // 单体解控
                {
                    acts[i].target.willJieYin = true;
                    acts[i].target.willJieYinSkillId = jysk.id
                }
            }

            //特殊：如果有强力单体解控，需要解除debuff并广播解印技能的onHurt消息
            if (acts[i] && acts[i].target && JY_EX[acts[i].target.hero.config.id] === 1 && acts[i].target.hasDebuffEx())
            {
                var jysk = acts[i].target.hasJieYinDanTiEx();
                if (jysk) // 强力单体解控
                {
                    acts[i].target.willJieYin = true;
                    acts[i].target.willJieYinSkillId = jysk.id
                }
            }


            //清空已过时的技能影响。若3个效果已全部超时，则此action已完成使命，可以删除
            if (acts[i] && acts[i].skill.effects[0].doEffStarted && acts[i].skill.effects[0].removePoint <= timepoint)
            {
                acts[i].skill.effects[0].isactive = false;
                delete acts[i].skill.effects[0].limited;
                //如果是改变数值的buff，则需要相应恢复原数值
                this.resumeBuff(acts[i].target, acts[i].skill.effects[0], timepoint, acts[i].skill);
            }
            if (acts[i] && acts[i].skill.effects[1].doEffStarted && acts[i].skill.effects[1].removePoint <= timepoint)
            {
                acts[i].skill.effects[1].isactive = false;
                delete acts[i].skill.effects[1].limited;
                this.resumeBuff(acts[i].target, acts[i].skill.effects[1], timepoint, acts[i].skill);
            }
            if (acts[i] && acts[i].skill.effects[2].doEffStarted && acts[i].skill.effects[2].removePoint <= timepoint)
            {
                acts[i].skill.effects[2].isactive = false;
                delete acts[i].skill.effects[2].limited;
                this.resumeBuff(acts[i].target, acts[i].skill.effects[2], timepoint, acts[i].skill);
            }

            var delarr = null;
            if (acts[i] &&
                acts[i].skill.effects[0].isactive == false && acts[i].skill.effects[0].removePoint <= timepoint &&
                acts[i].skill.effects[1].isactive == false && acts[i].skill.effects[1].removePoint <= timepoint &&
                acts[i].skill.effects[2].isactive == false && acts[i].skill.effects[2].removePoint <= timepoint
            )
            {
                delarr = acts.splice(i, 1);
                i--;
            }

            if (delarr && delarr.length > 0)
            {
                var odelact = delarr[0];
                var thecfg = odelact.skill.config;

                //如果是跳跃技能，则重置并且跳至最近友方目标
                if (thecfg.getValByKey("arng") == SKILLARNG_JUMP)
                {

                    var delact = odelact.clone();

                    var delsk = delact.skill;
                    var delcfg = delsk.config;


                    var oldtar = delact.target;
                    if (delact.jumpAction > 0)
                    {
                        delact.jumpAction--;
                        for (var j = 0; j < delsk.effects.length; j++)
                        {
                            var eff = delsk.effects[j];
                            if (eff.startCountPoint > 0)
                            {
                                eff.isactive = true;
                                eff.doEffStarted = false;
                                eff.startCountPoint = timepoint + delcfg.getValByKey("muti_target_time");
                                eff.removePoint = 0;
                                eff.physicDmg = 0;
                                eff.magicDmg = 0;
                            }
                        }

                        var tar = delact.target;
                        var thedir = delact.jumpDirction;
                        if (thedir == 0)
                        {
                            var isagu = BattleAI.shared().isAgUnit(bm, tar);
                            thedir = isagu ? -1 : 1;
                            delact.jumpDirction = thedir;
                        }
                        var newtar = BattleAI.shared().findFriendByDirection(bm, tar, thedir);
                        if (newtar != null)
                        {
                            newtar.addBattleAction(delact);
                            delact.target = newtar;
                        } else
                        {
                            thedir = 0 - thedir;
                            delact.jumpDirction = thedir;
                            newtar = BattleAI.shared().findFriendByDirection(bm, tar, thedir);
                            if (newtar != null)
                            {
                                newtar.addBattleAction(delact);
                                delact.target = newtar;
                            }
                        }

                        EventDispatcher.shared().dispatchEvent(BattleEvent.onActionWillJump, timepoint, oldtar, delact, delcfg.getValByKey("muti_target_time"));

                        var bmg = BattleManager.shared();
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onActionWillJump, [timepoint, oldtar, delact, delcfg.getValByKey("muti_target_time")]);
                        }
                    }
                }
            }
        }

        return rtn;
  };
})();` },

  // N2: BattleUnit.hasDebuff — 11,4% self + 8,7% getValByKey (đều nằm trong chuỗi này). Gọi sk.config.getValByKey
  // MỘT lần cho mỗi action thay vì mỗi hiệu ứng; chuỗi 20 phép so sánh buffStatus thay bằng 2 bảng tra; gặp debuff
  // là thoát ngay (kết quả y hệt: hàm chỉ trả true/false/null, getValByKey chỉ đọc + đệm cache).
  { name: 'DEBUFF', code: `(function(){
  var U = BattleUnit.prototype;
  var ST = {}, NEG = {};
  function set(o){ for (var i = 1; i < arguments.length; i++) { var v = arguments[i]; if (typeof v === 'number') o[v] = 1; } }
  set(ST, SKILLEFFECT_STUN, SKILLEFFECT_SILENT, SKILLEFFECT_CHARM, SKILLEFFECT_DISSAPEAR, SKILLEFFECT_STOP,
    SKILLEFFECT_FROG, SKILLEFFECT_SHUILAO, SKILLEFFECT_SLEEP, SKILLEFFECT_BUFFLIMIT);
  set(NEG, SKILLEFFECT_MAXHP, SKILLEFFECT_MAGICDMGUP, SKILLEFFECT_PHYSICDMGUP, SKILLEFFECT_PHYSICDEFUP, SKILLEFFECT_MAGICDEFUP,
    SKILLEFFECT_ATTACKSPEEDUP, SKILLEFFECT_PHYSICDAMAGEABSORB, SKILLEFFECT_MAGICDAMAGEABSORB, SKILLEFFECT_HEALEFFECT, SKILLEFFECT_POWERLIMIT);
  U.hasDebuff = function() {
    var acts = this.actions;
    if (acts.length == 0) { return null; }
    var self = this;
    for (var i = 0; i < acts.length; i++) {
      var sk = acts[i].skill;
      var effs = sk.effects;
      var passive = -1;
      for (var j = 0; j < effs.length; j++) {
        var ske = effs[j];
        if (!ske.isactive) { continue; }
        if (passive < 0) { passive = (sk.config.getValByKey("type") == SKILLTYPE_PASSIVE) ? 1 : 0; }
        if (passive) { continue; }
        if (ske.removePoint < _timemax_) {
          var bs = ske.buffStatus;
          if (ST[bs] === 1) { return true; }
          if (NEG[bs] === 1 && ske.buffEffVal < 0) { return true; }
          if (bs == SKILLEFFECT_DAMAGECOPY && ske.feedbackTarget === self) { return true; }
        }
      }
    }
    return false;
  };
})();` },
];
module.exports = { OPT_PATCHES, load, simulate, buildBm, FILES, CLIENT, VENDOR, VENDOR_FILES, CONFIG_PATH, DESIGN_WIDTH: 1136 };
