'use strict';
// T158 — BẢN VÁ CÂN BẰNG DÙNG CHUNG (ConfigData.json KHÔNG đi qua cập nhật nóng).
//
// MỤC ĐÍCH: cân bằng tướng đi bằng MỘT tệp vá work/server/balance_patch.json, áp SAU khi nạp config ở
// client (Config.initData — đi cập nhật nóng src/) VÀ server (state.CONFIG cho lực chiến + engine trận),
// để lần cân bằng sau chỉ sửa tệp vá (không đụng ConfigData.json).
//
// TEST KHÔNG cần mock/DB. Đối chứng âm: trên master (chưa có patch) (a) đỏ vì thiếu file, (b) skill
// 30822.var_2_effect = 5 (gốc) ≠ 65, (c) 30835.var_1_effect = 1 ≠ 2, (d) sim ~50% < 80%.
//
// Chạy: node work/tools/tests/t158_balance_patch.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '../..');       // work/
const SERVER = path.join(ROOT, 'server');
const CLIENT_CONFIG = path.join(ROOT, 'client/src/mainCtrl/Config.js');
const VENDOR_CONFIG = path.join(SERVER, 'battle/vendor/src/mainCtrl/Config.js');
const CONFIG_JSON = path.join(ROOT, 'decoded/res_vn/res/ConfigData.json');
const SYNC = path.join(ROOT, 'tools/balance/sync_patch.js');
const SIM = path.join(ROOT, 'tools/balance/sim.js');

let pass = 0, fail = 0;
function check(ok, name, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
  if (ok) pass++; else fail++;
}
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// ---------------------------------------------------------------- (a) khối vá 2 file khớp tệp vá
let syncOk = true, syncMsg = '';
try {
  syncMsg = execFileSync(process.execPath, [SYNC, '--check'], { encoding: 'utf8' }).trim();
} catch (e) {
  syncOk = false;
  syncMsg = String((e.stdout || '') + (e.stderr || '')).trim();
}
check(syncOk, 'a) sync_patch --check exit 0 (client + vendor khớp balance_patch.json)',
  syncMsg.split('\n').slice(-1)[0]);

const BASE = JSON.parse(fs.readFileSync(CONFIG_JSON, 'utf8'));
const PATCH = JSON.parse(fs.readFileSync(path.join(SERVER, 'balance_patch.json'), 'utf8'));

// ---------------------------------------------------------------- (b) state.CONFIG đã vá
const S = require(path.join(SERVER, 'state'));
const C = S.CONFIG;
const skP = (C.skill || []).find((r) => num(r.id) === 30822) || {};
const skB = (BASE.skill || []).find((r) => num(r.id) === 30822) || {};
check(num(skP.var_2_effect) === 65, 'b1) state CONFIG skill 30822.var_2_effect = 65', 'gốc ' + skB.var_2_effect + ' → ' + skP.var_2_effect);
const hqP = (C.hero_quality || []).find((r) => num(r.hero_id) === 10830 && num(r.quality) === 17) || {};
const hqB = (BASE.hero_quality || []).find((r) => num(r.hero_id) === 10830 && num(r.quality) === 17) || {};
check(num(hqP.hp) === Math.round(num(hqB.hp) * 1.2), 'b2) state CONFIG hero_quality(10830,q17).hp = gốc×1.2',
  hqB.hp + ' × 1.2 → ' + hqP.hp);

// ---------------------------------------------------------------- (c) engine trận tự có vá
const ENG = require(path.join(SERVER, 'battle/engine_node'));
const ctx = ENG.load();
const v30835 = ctx.run('Config.skill[30835].getValByKey("var_1_effect")');
check(v30835 === 2, 'c) engine_node load ⇒ Config.skill[30835].var_1_effect = 2 (qua getValByKey)', String(v30835));

// ---------------------------------------------------------------- (d) sim cân bằng sau vá
let sim = {};
try {
  const out = execFileSync(process.execPath, [SIM, '--a', '10830:17', '--b', '10860:17', '--n', '40', '--swap', '--profile', 'top'], { encoding: 'utf8' });
  sim = JSON.parse(out.trim().split('\n').pop());
} catch (e) { sim = { err: String(e.message || e) }; }
const rate = sim.n ? sim.winA / sim.n : 0;
check(rate >= 0.8, 'd) sim Rinnegan Sasuke 10830:17 vs Indra 10860:17 n=40 swap top thắng >= 80%',
  sim.err ? sim.err : (rate * 100).toFixed(1) + '% (' + sim.winA + '/' + sim.n + ')');

// ---------------------------------------------------------------- (e) lực chiến server == công thức client
// Bản sao ĐỘC LẬP `Hero.getPower` (cách t28b_arena_power.js:71-152 làm), đọc config đã vá theo ĐÚNG hàm
// balance_patch.apply mà client dùng. Không gọi module server.
const CP = require(path.join(SERVER, 'balance_patch'));
const CONF = CP.apply(JSON.parse(JSON.stringify(BASE)), PATCH);
const skillCfg = {}, heroCfg = {}, equipCfg = {}, toolCfg = {}, equipLevel = {}, gemSkill = {};
CONF.skill.forEach((r) => { skillCfg[num(r.id)] = r; });
CONF.hero.forEach((r) => { heroCfg[num(r.id)] = r; });
CONF.equip.forEach((r) => { equipCfg[num(r.id)] = r; if (num(r.type) === 3) gemSkill[num(r.skill)] = true; });
CONF.ninja_tool.forEach((r) => { toolCfg[num(r.id)] = r; });
CONF.equip_level.forEach((r) => { (equipLevel[num(r.lv)] = equipLevel[num(r.lv)] || {})[num(r.quality)] = num(r.fight_value); });
function clientPower(rec, worn) {
  const hero = heroCfg[num(rec.hero_id)] || {};
  const quality = num(rec.quality) || 1;
  const slot = {};
  for (let i = 1; i <= 5; i += 1) {
    const sid = num(hero['skill_id_' + i]);
    if (!skillCfg[sid]) continue;
    const lv = Math.max(num(rec['skill_' + i + '_lv']), num(rec['skill_' + (i + 5) + '_lv']));
    if (lv > 0) slot[i] = { sid, lv };
  }
  for (const row of CONF.hero_quality_up) {
    if (Number(row.is_open) !== 1 || !Number(row.del_skill) || !(Number(row.quality) < quality)) continue;
    const sid = num(hero['skill_id_' + Number(row.new_skill)]);
    const lv = num(rec['skill_' + Number(row.new_skill) + '_lv']);
    if (!lv || !sid || !skillCfg[sid]) continue;
    slot[Number(row.del_skill)] = { sid, lv };
  }
  const skills = Object.values(slot);
  const sid11 = num(hero.skill_id_11);
  if (sid11) {
    const use11 = num(rec.sel_tf_skill) === sid11;
    const sid = use11 ? sid11 : num(hero.skill_id_12);
    const lv = num(rec[use11 ? 'skill_11_lv' : 'skill_12_lv']);
    if (skillCfg[sid] && lv > 0) skills.push({ sid, lv });
  }
  let skillSum = 0;
  for (const s of skills) if (Number(skillCfg[s.sid].quality) !== 0) skillSum += s.lv;
  const sheet = {
    maxhp: num(rec.hp), physicDmg: num(rec.atk), physicDef: num(rec.def), magicDmg: num(rec.mp),
    magicDef: num(rec.mp_def), physicCirt: num(rec.cri), magicCirt: num(rec.mp_cri),
  };
  let p = sheet.maxhp * 0.1 + sheet.physicDmg * 0.6 + sheet.physicDef * 0.3 + sheet.magicDmg * 0.6
    + sheet.magicDef * 0.3 + sheet.physicCirt * 25 + sheet.magicCirt * 25 + skillSum * 4;
  const tactics = [];
  for (const s of worn || []) {
    const eq = equipCfg[num(s.equip_id)];
    const sid = eq && (num(eq.type) === 2 || num(eq.type) === 3) ? num(eq.skill) : num(s.equip_id);
    const cfg = skillCfg[sid];
    if (!cfg) continue;
    tactics.push({ cfg, lv: num(s.lv) || 1 });
    const row = equipLevel[num(s.lv) || 1];
    if (row && row[num(cfg.quality)] !== undefined) p += row[num(cfg.quality)];
  }
  for (let i = 1; i <= 6; i += 1) {
    const tool = toolCfg[num(rec['ninja_tool_' + i])];
    if (tool) p += num(tool.fight_value);
  }
  const fields = { 3: 'maxhp', 4: 'magicDmg', 7: 'physicDmg', 8: 'physicDef', 9: 'magicDef' };
  const weights = { maxhp: 0.1, magicDmg: 0.6, physicDmg: 0.6, physicDef: 0.3, magicDef: 0.3 };
  const values = {};
  for (const k of Object.keys(weights)) values[k] = sheet[k];
  for (const t of tactics) {
    if (!gemSkill[num(t.cfg.id)]) continue;
    for (let j = 1; j <= 3; j += 1) {
      const pre = 'var_' + j + '_';
      const field = fields[num(t.cfg[pre + 'effect'])];
      if (!field) continue;
      const amount = num(t.cfg[pre + 'base']) + (t.lv - 1) * num(t.cfg[pre + 'inc']);
      if (num(t.cfg[pre + 'type']) === 0) values[field] += amount;
      else values[field] *= 1 + amount;
    }
  }
  for (const k of Object.keys(weights)) p += (values[k] - sheet[k]) * weights[k];
  return Math.floor(p);
}
const SNAP = require(path.join(SERVER, 'hero_snapshot'));
const rec = SNAP.snapshot(S.refreshStats(S.newHero(10830, 151, 17)), []);
const wantPower = clientPower(rec, []);
check(num(rec.fight_value) === wantPower, 'e) lực chiến 10830:17: hero_snapshot server == công thức client sau vá',
  'server ' + rec.fight_value + ' client ' + wantPower);
check(num(rec.hp) > num(hqB.hp), 'e2) chỉ số ninja 10830:17 lấy từ hero_quality ĐÃ VÁ (hp > gốc)', 'hp ' + rec.hp);

// ---------------------------------------------------------------- (f) BALANCE_PATCH hỏng ⇒ không ném lỗi
function runConfigJs(patchLiteral) {
  const src = fs.readFileSync(CLIENT_CONFIG, 'utf8');
  const block = /\/\* BALANCE_PATCH_BEGIN \*\/[\s\S]*?\/\* BALANCE_PATCH_END \*\//;
  if (!block.test(src)) throw new Error('Config.js thiếu dấu BALANCE_PATCH_BEGIN/END');
  const code = src.replace(block, '/* BALANCE_PATCH_BEGIN */\nvar BALANCE_PATCH = ' + patchLiteral + ';\n/* BALANCE_PATCH_END */');
  // Nạp ĐÚNG bộ file engine trận nạp (engine_node.FILES) nhưng thay Config.js bằng bản vá HỎNG ⇒ chạy
  // Config.initData thật, không phải bản rút gọn.
  const head = 'var window = this, global = this, self = this; var cc = cc || {};' +
    'cc.log = function(){}; cc.warn = function(){}; cc.error = function(){}; cc.assert = function(){};' +
    "cc.sys = { isNative: false, os: 'node' }; cc.director = null; var h5_language = 'vn';" +
    'var LANSTR = new Proxy({}, { get: function(t, k){ return typeof k === "string" ? k : undefined; } });' +
    'var Cache = { getServerTime: function(){ return Date.now(); }, battlemng: null };' +
    'var NumUnit = NumUnit || { prompts: function(){}, getBamenAddSpeed: function(){ return 0; } };' +
    'var WINSIZE = { width: 1136, height: 640 };\n';
  const parts = [head];
  for (const pair of ENG.FILES) {
    const rel = pair[1];
    parts.push('\n;/* ' + rel + ' */\n' + (rel === 'mainCtrl/Config.js' ? code : fs.readFileSync(path.join(pair[0], rel), 'utf8')));
  }
  // getValByKey: ConfigSkill mã hoá số lúc nạp (Jsonzip) ⇒ đọc qua đúng API client.
  parts.push('\n;return { init: function(txt){ Config.initData(txt); return Config.skill[30822].getValByKey("var_2_effect"); } };');
  return new Function(parts.join('')).call({});
}
let fOk = true, fMsg = '';
try {
  const v = runConfigJs('"{ khong-phai-json"').init(fs.readFileSync(CONFIG_JSON, 'utf8'));
  fMsg = 'patch hỏng → var_2_effect = ' + v;
  fOk = num(v) === 5; // không vá, game chạy như cũ
} catch (e) { fOk = false; fMsg = 'NÉM LỖI: ' + (e && e.message); }
check(fOk, 'f) Config.js trong vm với BALANCE_PATCH hỏng ⇒ không ném lỗi, giữ số gốc', fMsg);

let gOk = true, gMsg = '';
try {
  const v = runConfigJs('{"skill":{"999999":{"var_2_effect":1}},"hero_quality_mul":{"888888":{"hp":2}}}').init(fs.readFileSync(CONFIG_JSON, 'utf8'));
  gMsg = 'id lạ → var_2_effect = ' + v + ' (bỏ qua, cảnh báo)';
  gOk = num(v) === 5;
} catch (e) { gOk = false; gMsg = 'NÉM LỖI: ' + (e && e.message); }
check(gOk, 'g) Config.js trong vm với patch chứa id không tồn tại ⇒ không ném lỗi', gMsg);

// ---------------------------------------------------------------- (h) vendor phải có CÙNG khối vá + CÙNG hàm apply
function slice(text, from, to) {
  const i = text.indexOf(from), j = text.indexOf(to);
  if (i < 0 || j < 0) return null;
  return text.slice(i, j);
}
const clientTxt = fs.readFileSync(CLIENT_CONFIG, 'utf8'), vendorTxt = fs.readFileSync(VENDOR_CONFIG, 'utf8');
const blockOf = (t) => slice(t, '/* BALANCE_PATCH_BEGIN */', '/* BALANCE_PATCH_END */');
const funcOf = (t) => slice(t, 'function applyBalancePatch', 'var Config = {');
check(!!blockOf(vendorTxt) && blockOf(vendorTxt) === blockOf(clientTxt) && !!funcOf(vendorTxt) && funcOf(vendorTxt) === funcOf(clientTxt),
  'h) vendor/src/mainCtrl/Config.js (engine trận) có CÙNG khối vá + CÙNG hàm apply như client');

console.log('---\nT158 ' + (fail ? 'ĐỎ' : 'XANH') + ' — PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
