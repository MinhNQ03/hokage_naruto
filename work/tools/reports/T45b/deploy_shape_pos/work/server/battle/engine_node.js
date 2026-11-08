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

let _ctx = null;
let _configJson = null;

function load(opts) {
  opts = opts || {};
  if (_ctx) return _ctx;
  const sandbox = { LANSTR: new Proxy({}, { get: (t, k) => (typeof k === 'string' ? k : undefined) }), console, Math, JSON, Date, Array, Object, String, Number, parseInt, parseFloat, isNaN, Error };
  const ctx = vm.createContext(sandbox);
  ctx.__WINW = opts.winWidth || 1136;
  vm.runInContext(SHIM, ctx, { filename: 'shim.js' });
  for (const [base, rel] of FILES) {
    const f = path.join(base, rel);
    // `var X = ...` ở top-level script của vm.Context đã thành thuộc tính global ⇒ các file thấy nhau.
    vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: rel });
  }
  // Macro.js đặt BATTLE_POSITION = null ⇒ gán SAU khi nạp (như Game.start).
  vm.runInContext('BATTLE_POSITION = cc.p(-(REC_BATTLE_VIEW.width - WINSIZE.width) / 2, 250);', ctx);
  const cfgPath = opts.configPath || CONFIG_PATH;
  const txt = fs.readFileSync(cfgPath, 'utf8');
  ctx.__txt = txt;
  vm.runInContext('Config.initData(__txt); delete __txt;', ctx);
  _ctx = ctx;
  return ctx;
}


// arenaReplayJson nằm trong FightScene.js (UI, không nạp được) ⇒ trích đúng đoạn hàm từ source client.
function extractArenaReplayJson(ctx) {
  const t = fs.readFileSync(path.join(SRC, 'modules/battle/FightScene.js'), 'utf8');
  const i = t.indexOf('arenaReplayJson = function');
  if (i < 0) throw new Error('arenaReplayJson không còn trong FightScene.js');
  const j = t.indexOf('\n};', i);
  vm.runInContext(t.slice(i, j + 3), ctx, { filename: 'FightScene.js#arenaReplayJson' });
}

// Dựng ninja từ bản ghi giống `parseFoeHeros` (PkTeamSet.js) — Hero + initUpdate(rec) + HERO_HAD.
function buildBm(atkRecs, defRecs, opts) {
  const ctx = load();
  ctx.__a = atkRecs; ctx.__d = defRecs;
  return vm.runInContext(`(function(){
    function mk(rec){ var h = new Hero(Config.hero[rec.hero_id || rec.id]); h.initUpdate(rec); h.status = Hero.HERO_HAD; __gems(h, rec); return h; }
    // Ngọc (pos 101..106): client dựng ninja CỦA MÌNH nhét vào _tacticSkills ngay sau bí kíp, trước nhẫn cụ
    // (Player.updatePlayerHeroTactics); bản ghi snapshot mang chúng ở gem_i_id/gem_i_lv.
    function __gems(h, rec){
      var gems = [];
      for (var i = 1; i <= 6; i++) if (rec['gem_' + i + '_id'] > 0 && rec['gem_' + i + '_lv'] > 0) gems.push({ cfg: Hero.resolveTacticSkillConfig(rec['gem_' + i + '_id']), level: rec['gem_' + i + '_lv'] });
      if (!gems.length) return;
      var t = h._tacticSkills, at = t.length;
      for (var j = 0; j < t.length; j++) if (t[j].isNinjaTool) { at = j; break; }
      Array.prototype.splice.apply(t, [at, 0].concat(gems));
    }
    var bm = new BattleModle(); bm.attackGroup = []; bm.defenceGroup = []; var uid = 0;
    var ag = [], i;
    for (i = 0; i < __a.length; i++) { var h = mk(__a[i]); var u = new BattleUnit(h, h.maxhp, 0); u.id = ++uid; ag.push(u); }
    bm.attackGroup = ag; bm.attackGroupBackup = ag.slice(0);
    for (i = 0; i < __d.length; i++) { var h2 = mk(__d[i]); var m = new BattleUnit(h2, h2.maxhp, 0); m.id = ++uid; m.isMonster = false; m.isboss = false; bm.defenceGroup.push(m); }
    bm.isAttackAvatar = true;
    return bm;
  })()`, ctx);
}

const WINW = (ctx) => vm.runInContext('WINSIZE.width', ctx);

// Mô phỏng một trận như client chạy `FightScene` (record=true, tự đánh) rồi `runOutBattle`.
// input: { bm } | { bmString } | { atk, def }, seed → { result, replayJson, replay }
function simulate(input) {
  const ctx = load();
  if (!ctx.arenaReplayJson) extractArenaReplayJson(ctx);
  let bm = input.bm;
  if (!bm && input.bmString) bm = vm.runInContext('(function(s){return BattleModle.getModleFromString(s.split(","));})', ctx)(input.bmString);
  if (!bm) bm = buildBm(input.atk, input.def);
  const seed = Number(input.seed) || 0;
  ctx.__bm = bm; ctx.__seed = seed; ctx.__fid = input.arenaFoeId || 1;
  const json = vm.runInContext(`(function(){
    var bm = __bm; bm.arenaFoeId = __fid; bm.arenaSeed = __seed; bm.seed = __seed;
    var mgr = BattleManager.shared();
    mgr.init();
    mgr.beginWithModle(bm, true, __seed);
    mgr.ai.autoFight(true);
    mgr.runOutBattle();
    return arenaReplayJson(bm);
  })()`, ctx);
  const replay = json ? JSON.parse(json) : null;
  // `fightData` = chuỗi gửi cho client: đúng biên bản client + `winsize` (cỡ màn hình thiết kế đã dùng để mô phỏng).
  let fightData = json;
  if (replay) { replay.winsize = [WINW(ctx), 640]; fightData = JSON.stringify(replay); delete replay.winsize; }
  return { result: !!(replay && replay.result), replayJson: json, fightData, replay };
}

// Danh sách file vendor: [đường tương đối trong vendor/, đường tuyệt đối bản gốc trong client].
const VENDOR_FILES = FILES.concat([[SRC, 'modules/battle/FightScene.js']]).map(([base, rel]) => [
  path.relative(VENDOR, path.join(base, rel)), path.join(ORIGIN[base], rel)]);

module.exports = { load, simulate, buildBm, FILES, CLIENT, VENDOR, VENDOR_FILES, CONFIG_PATH, DESIGN_WIDTH: 1136 };
