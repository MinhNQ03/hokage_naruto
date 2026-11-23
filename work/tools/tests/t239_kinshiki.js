'use strict';
// J239 acceptance. Run: PGDATABASE=ninja_test MOCK_PORT=63900 node work/tools/tests/t239_kinshiki.js
// Negative: node work/tools/tests/t239_kinshiki.js --baseline (must exit 1: pinned master lacks Kinshiki).
// Original oracle is read with isolated Python, never inferred from the patch under test.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), REPO = path.dirname(ROOT), SERVER = path.join(ROOT, 'server');
const BASE = 'aff9fba6643fecccb11c9cbd689318b0854492e4';
const PORTS = require('../ports');
process.env.PGDATABASE = PORTS.testDatabase();
const PORT = PORTS.mockPort(39);
const SCHEMA = PORTS.schema('t239_' + process.pid);
process.env.PGOPTIONS = '-c search_path=' + SCHEMA + ',public';
const decoded = JSON.parse(fs.readFileSync(path.join(ROOT, 'decoded/res_vn/res/ConfigData.json'), 'utf8'));
const PATCH = require('../../server/balance_patch.json');
const apply = require('../../server/balance_patch').apply;
const oldPatch = JSON.parse(execFileSync('git', ['show', BASE + ':work/server/balance_patch.json'], { cwd: REPO, encoding: 'utf8' }));
const clone = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
function check(ok, name, detail) {
  if (ok) pass++;
  else { fail++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
function eq(a, b, label) { check(require('util').isDeepStrictEqual(clone(a), clone(b)), label, 'actual=' + JSON.stringify(a) + ' expected=' + JSON.stringify(b)); }
const oldConfig = apply(clone(decoded), oldPatch);
const C = process.argv.includes('--baseline') ? oldConfig : require('../../server/state').CONFIG;
const IDS = [21071, 21072, 21073, 21074, 21075, 31071, 31072, 31073, 31074, 31075, 41071, 41072];
function selected(c) {
  return {
    hero: (c.hero || []).filter(r => Number(r.id) === 11070),
    skill: (c.skill || []).filter(r => IDS.includes(Number(r.id))),
    item: (c.item || []).filter(r => Number(r.id) === 21070),
    hero_quality: (c.hero_quality || []).filter(r => Number(r.hero_id) === 11070),
    box_drop: (c.box_drop || []).filter(r => Number(r.id) >= 126099 && Number(r.id) <= 126116),
    task: (c.task || []).filter(r => Number(r.id) === 17191)
  };
}
function numbers(rows) {
  return rows.slice().sort((a, b) => (Number(a.quality || a.id || 0) - Number(b.quality || b.id || 0)) || Number(a.id || 0) - Number(b.id || 0))
    .map(r => Object.fromEntries(Object.keys(r).sort().filter(k => typeof r[k] === 'number').map(k => [k, r[k]])));
}
const pins = {
  hero: [1, '4e0318f8087ca0a99e4535523b3cdca5708593493ba9d5375ac8153f7b7a52d3'],
  skill: [12, '7179244be2e15757b14f16a0c225a4c28ed501464a3293ef36849f4c83974bf6'],
  item: [1, '29fb8e7e756f17afb9e279076002a9e8d00fda9b865757c4933dad4899ab294a'],
  hero_quality: [17, 'a8cb5793617c997de6e89076c0acb3d334c74a16b4cd18e9af18542deccb32e4'],
  box_drop: [18, '2dc72e2024dea816fdcba4167a3c7da459294198cf5434b86aacfa3f5159f267'],
  task: [1, '31ca47238f99355f80f3f7637146c048f690d959a28fa418cc3a0fa5548b4e37']
};
function dataChecks(c, label) {
  for (const [table, rows] of Object.entries(selected(c))) {
    eq(rows.length, pins[table][0], label + ' ' + table + ' exact count');
    eq(crypto.createHash('sha256').update(JSON.stringify(numbers(rows))).digest('hex'), pins[table][1], label + ' ' + table + ' every original numeric field');
  }
}
dataChecks(C, process.argv.includes('--baseline') ? 'BASELINE ' + BASE : 'server CONFIG');
if (process.argv.includes('--baseline')) {
  console.log('T239 BASELINE ' + BASE + ': ' + pass + ' PASS / ' + fail + ' FAIL (missing hero must fail)');
  process.exit(fail ? 1 : 0);
}
// J245: hotfix pack list = 18 real Kinshiki files (14 art + 4 skill sounds).
{
  const mk = fs.readFileSync(path.join(ROOT, 'tools/hotfix/make.js'), 'utf8');
  const list = /const KINSHIKI_FILES = \[([\s\S]*?)\];/.exec(mk)[1].match(/"[^"]+"/g).map(x => x.slice(1, -1));
  // 23/11: J366 dùng chung mảng này cho mô hình skin Haku (biểu thức ghép tên + chú thích có chữ trong ngoặc kép)
  // ⇒ đếm mọi chuỗi ra 33. Đếm ĐÚNG tệp Kinshiki (tên/ mã 11070, 11071, effect 30815/31071, âm 31071–31074).
  const kin = list.filter((f) => /kinshiki|1107[01]|30815|3107[1-4]/.test(f));
  eq(kin.length, 20, 'KINSHIKI_FILES count (tệp Kinshiki)');
  check(/\["10190s1", "10191s1"/.test(mk), 'KINSHIKI_FILES còn mô hình skin Haku J366 (10190s1/10191s1)');
  // J246: skill icon atlas holds exactly the 11 frames missing from skill_ex.
  const sp = fs.readFileSync(path.join(ROOT, 'client/res/skill_ex_kinshiki.plist'), 'utf8');
  const pngBuf = fs.readFileSync(path.join(ROOT, 'client/res/skill_ex_kinshiki.png'));
  const [iw, ih] = [pngBuf.readUInt32BE(16), pngBuf.readUInt32BE(20)];
  const msz = /<key>size<\/key><string>\{(\d+),(\d+)\}/.exec(sp);
  check(msz && +msz[1] === iw && +msz[2] === ih, 'skill atlas PNG size matches plist');
  for (const n of [21071, 21072, 21073, 21074, 21075, 41071, 41072, 40811, 40812, 40941, 40942]) {
    const m = new RegExp('<key>skill_' + n + '\\.jpg</key>[\\s\\S]*?<key>textureRect</key><string>\\{\\{(\\d+),(\\d+)\\},\\{(\\d+),(\\d+)\\}\\}').exec(sp);
    check(m && +m[1] + +m[3] <= iw && +m[2] + +m[4] <= ih, 'skill_' + n + ' frame inside atlas');
  }
  for (const n of [31071, 31072, 31073, 31074]) {
    const f = path.join(ROOT, 'client/res/soundeffect', n + '.mp3');
    check(list.includes('soundeffect/' + n + '.mp3') && fs.existsSync(f) && fs.lstatSync(f).isFile() && fs.statSync(f).size > 0, 'sound ' + n + ' listed and real file');
  }
}
const sourcePath = process.env.T239_ORIGINAL_CONFIG || '/home/minhnq03/Downloads/kinshiki_assets/ConfigData_en_1.0.3.74.json';
// Only targeted rows leave Python. The pinned hashes keep this check useful if the source changes.
const original = JSON.parse(execFileSync('python3', ['-I', '-c',
  'import json,sys;c=json.load(open(sys.argv[1]));ids=set(map(int,sys.argv[2].split(",")));o={};' +
  '\nfor t in ["hero","skill","item","hero_quality","box_drop","task"]:' +
  '\n o[t]=[r for r in c[t] if (t=="hero" and r["id"]==11070) or (t=="skill" and r["id"] in ids) or (t=="item" and r["id"]==21070) or (t=="hero_quality" and r["hero_id"]==11070) or (t=="box_drop" and 126099<=r["id"]<=126116) or (t=="task" and r["id"]==17191)]' +
  '\nprint(json.dumps(o))', sourcePath, IDS.join(',')], { encoding: 'utf8', maxBuffer: 1024 * 1024 }));
dataChecks(original, 'original source');
// Cover every imported dependency too (effects/buffs/transformed hero/NPCs), using the
// original row schema as the key fallback for config tables without an id column.
const importedSource = JSON.parse(execFileSync('python3', ['-I', '-c',
  'import json,sys;c=json.load(open(sys.argv[1]));p=json.loads(sys.stdin.read());out={};' +
  '\nfor t,rows in p["rows_add"].items():' +
  '\n out[t]=[]' +
  '\n for r in rows:' +
  '\n  ks=p.get("row_keys",{}).get(t,["id"] if "id" in r else list(r.keys()))' +
  '\n  matches=[s for s in c.get(t,[]) if all(s.get(k)==r.get(k) for k in ks)]' +
  '\n  out[t].append(matches)' +
  '\nprint(json.dumps(out))', sourcePath], { input: JSON.stringify(PATCH), encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 }));
const priorRows = oldPatch.rows_add || {};
for (const [table, matches] of Object.entries(importedSource)) {
  const keys = (PATCH.row_keys || {})[table] || ['id'];
  const key = r => keys.map(k => r[k]).join(':');
  const oldKeys = new Set((priorRows[table] || []).map(key));
  // J241 đổi id shop 55-59 -> 155-159: hàng cũ có từ trước J239, so theo nội dung bỏ id (chỉ bảng shop); bỏ cả `name` vì J249 đổi tên hàng sang tiếng Việt (nội dung khác còn so đủ).
  const noId = r => JSON.stringify(Object.keys(r).filter(k => k !== 'id' && k !== 'name').sort().map(k => [k, r[k]]));
  const oldNoId = new Set(table === 'shop' ? (priorRows[table] || []).map(noId) : []);
  // T268 CỐ Ý thêm hàng KHÔNG có trong game gốc (skin): ô shop 160 bán Đá Skin, rương box_drop
  // 126117 mở ra Đá Skin, item 10180 là Đá Skin. Ba hàng này không có nguồn gốc để đối chiếu.
  // J334 CỐ Ý thêm Thẻ Tháng Bạch Kim (goods 3106, goods_drop 20/21, daily_task 24): không có trong game gốc.
  // J374 CỐ Ý thêm 2 thiên phú tự thiết kế cho Haku (game gốc không có): skill 40191/40192 + skill_effect + buff_effect.
  const J374_ADDED = ['skill:40191', 'skill:40192', 'skill_effect:40191:4', 'skill_effect:40192:3', 'skill_effect:40191', 'skill_effect:40192', 'buff_effect:40192'];
  // J365 (21/11) CỐ Ý nối bảng Lục Đạo làm mới tới lượt 100 (goods2 6001 buy_count 51..100, 250→375 KC) — game gốc dừng ở 50.
  // J366 CỐ Ý thêm 2 bộ Duyên mùa Giáng sinh (friendship 2012 Bộ Giáng Sinh, 2013 Bộ Băng Vương).
  const J365_ADDED = Array.from({ length: 50 }, (_, i) => 'goods2:6001:' + (51 + i));
  const J366_ADDED = ['friendship:2012', 'friendship:2013'];
  const T268_ADDED = new Set(['shop:160', 'box_drop:126117', 'item:10180', 'goods:3106', 'goods_drop:20', 'goods_drop:21', 'daily_task:24'].concat(J374_ADDED, J365_ADDED, J366_ADDED));
  PATCH.rows_add[table].forEach((row, i) => {
    if (oldKeys.has(key(row)) || oldNoId.has(noId(row)) || T268_ADDED.has(table + ':' + key(row))) return;
    check(matches[i].length === 1, 'new ' + table + ' ' + key(row) + ' has unique original source');
    if (matches[i].length === 1) eq(numbers([row]), numbers(matches[i]), 'new ' + table + ' ' + key(row) + ' exact original numbers');
  });
}
for (const table of Object.keys(original)) eq(numbers(selected(C)[table]), numbers(original[table]), 'server vs original ' + table);
// Existing heroes/skills/quality rows retain the exact pre-J239 patch result.
for (const table of ['hero', 'skill', 'hero_quality']) {
  const key = r => table === 'hero_quality' ? r.hero_id + ':' + r.quality : String(r.id);
  const now = new Map(C[table].map(r => [key(r), r]));
  // J247 cố ý đổi các skill này sau J239 (bản vá cân bằng 4): loại khỏi so sánh
  const J247_IDS = new Set(['20072','30072','30171','30172','30173','30174','30175','30341','30342','30343','30344','30345','30481','30482','30483','30484','30485']);
  // T267 cố ý gắn skill thiên phú ô 11/12 cho 6P Naruto 10810 + Lone Wolf Sasuke 10940 (rows_update.hero)
  // J374: Haku 10190 gắn ô 8 (30196) + thiên phú 40191/40192; 30196 base 286→686 (bản "+" như 30193)
  const T267_IDS = new Set(['10810','10940','10190']);
  const J374_SKILL = new Set(['30196']);
  // 16/11: dịch tên/mô tả 13 skill bí kíp đỏ 55001-55013 (chỉ chữ, không đổi số)
  const RED_SECRET_TEXT = new Set(['55001','55002','55003','55004','55005','55006','55007','55008','55009','55010','55011','55012','55013']);
  // J357 Shuriken quỷ var_3_base + J358 Oonoki skill 2 cd_rnd 99→3 (cố ý đổi số)
  const J357_358_IDS = new Set(['110202','110203','110204','110205','110206','20432','30432']);
  const changed = oldConfig[table].filter(r => JSON.stringify(now.get(key(r))) !== JSON.stringify(r)).map(key).filter(k => !(table === 'skill' && J247_IDS.has(k)) && !(table === 'hero' && T267_IDS.has(k)) && !(table === 'skill' && RED_SECRET_TEXT.has(k)) && !(table === 'skill' && J357_358_IDS.has(k)) && !(table === 'skill' && J374_SKILL.has(k)));
  eq(changed, [], 'old ' + table + ' rows unchanged from ' + BASE);
}
const S = require('../../server/state'), SNAP = require('../../server/hero_snapshot'), ENG = require('../../server/battle/engine_node');
const ctx = ENG.load();
// T158 pattern: real files + real Config.initData, replacing vendor Config with client source in a VM.
function clientConfig() {
  const sandbox = { console, __txt: JSON.stringify(decoded), LANSTR: new Proxy({}, { get: (t, k) => typeof k === 'string' ? k : undefined }) };
  vm.createContext(sandbox);
  vm.runInContext('var window=this,global=this,self=this;var cc={log:function(){},warn:function(){},error:function(){},assert:function(){},sys:{isNative:false,os:"node"},director:null};var h5_language="vn";var Cache={getServerTime:function(){return Date.now();},battlemng:null};var NumUnit={prompts:function(){},getBamenAddSpeed:function(){return 0;}};var WINSIZE={width:1136,height:640};', sandbox);
  for (const [base, rel] of ENG.FILES) {
    const filename = rel === 'mainCtrl/Config.js' ? path.join(ROOT, 'client/src', rel) : path.join(base, rel);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), sandbox, { filename: rel });
  }
  vm.runInContext('Config.initData(__txt);', sandbox);
  return sandbox;
}
function contextRows(run) {
  const rows = {};
  for (const [table, rs] of Object.entries(original)) {
    rows[table] = rs.map(r => {
      // Config.initHero/initBoxDrop intentionally omit these unused original fields.
      // Their exact values remain covered by the complete server/source digests above.
      const omitted = table === 'hero' ? ['beast_star'] : table === 'box_drop' ? ['day_limit', 'drop_limit', 'next_id'] : [];
      const keys = Object.keys(r).filter(k => typeof r[k] === 'number' && !omitted.includes(k));
      const expr = table === 'hero_quality' ? 'Config.heroQuality[' + r.quality + '][11070]' :
        table === 'box_drop' ? 'Config.box_drop_item[' + r.id + ']' : 'Config.' + table + '[' + r.id + ']';
      return run('(function(){var r=' + expr + ';if(!r)return {};var o={};' + JSON.stringify(keys) + '.forEach(function(k){o[k]=r.getValByKey?r.getValByKey(k):r[k];});return o;})()');
    });
  }
  return rows;
}
const client = clientConfig();
const missionNpcs = [10690, 10720, 10940].map(hero_id => ({ isboss: 0, chapter_id: 77211, hero_level: 150, wave: 1, hero_quality: 11, difficult: 7, hero_id }));
eq(numbers(C.chapter_npc.filter(r => Number(r.chapter_id) === 77211)), numbers(missionNpcs), 'server original task77211 has exact three enemies');
// Exercise a collision within one hero/skill, an existing-row collision, and repeat application.
const compositePatch = { row_keys: { hero_quality: ['hero_id', 'quality'], skill_effect: ['skill_id', 'index'] }, rows_add: {
  hero_quality: [{ hero_id: 11070, quality: 1, hp: 99 }, { hero_id: 11070, quality: 2, hp: 20 }, { hero_id: 11070, quality: 2, hp: 999 }],
  skill_effect: [{ skill_id: 21071, index: 1, effect_id: 11 }, { skill_id: 21071, index: 2, effect_id: 12 }]
} };
const seedComposite = () => ({ hero_quality: [{ hero_id: 11070, quality: 1, hp: 10 }], skill_effect: [] });
const onceComposite = apply(seedComposite(), compositePatch);
eq(onceComposite.hero_quality.map(r => r.hp), [10, 20], 'rows_add composite keeps both qualities and protects existing/duplicate keys');
eq(onceComposite.skill_effect.map(r => r.effect_id), [11, 12], 'rows_add composite keeps both effect indices');
eq(apply(clone(onceComposite), compositePatch), onceComposite, 'server composite rows_add repeated apply is idempotent');
client.__seed = seedComposite();client.__patch = compositePatch;
const clientComposite = vm.runInContext('applyBalancePatch(__seed,__patch);applyBalancePatch(__seed,__patch);__seed;', client);
eq(clientComposite, onceComposite, 'client composite rows_add matches server and is idempotent');
for (const [label, run] of [['client Config.initData vm', code => vm.runInContext(code, client)], ['engine Config.initData', code => ctx.run(code)]]) {
  const rows = contextRows(run);
  const npcs = run('(function(){var c=Config.chapter_npc[77211];return c&&c[7]&&c[7][1]||[];})()');
  eq(numbers(npcs.map(r => Object.fromEntries(Object.keys(missionNpcs[0]).map(k => [k, r[k]])))), numbers(missionNpcs), label + ' MissionEmbattleView reads task enemies at [77211][7][1]');
  for (const table of Object.keys(original)) {
    const omitted = table === 'hero' ? ['beast_star'] : table === 'box_drop' ? ['day_limit', 'drop_limit', 'next_id'] : [];
    const expected = original[table].map(r => Object.fromEntries(Object.entries(r).filter(([k]) => !omitted.includes(k))));
    eq(numbers(rows[table]), numbers(expected), label + ' exact original materialized ' + table);
  }
}
const record = (id, q) => SNAP.snapshotTeam([S.refreshStats(S.newHero(id, 151, q))], [])[0];
let combinedDamage = 0;
for (const sid of IDS) {
  try {
    const bm = ENG.buildBm([record(11070, 17)], [record(10010, 17)]); ctx.set('__bm', bm);
    const r = ctx.run(`(function(){
      var bm=__bm,mgr=BattleManager.shared();mgr.init();mgr.beginWithModle(bm,true,239);
      var actor=bm.attackGroup[0],foe=bm.defenceGroup[0],sk=new Skill(Config.skill[${sid}]);sk.setLevel(1);
      actor.physicDmg=10000;actor.magicDmg=12000;actor.physicCirt=0;actor.magicCirt=0;
      foe.physicDef=0;foe.magicDef=0;foe._maxhp=10000000;foe.setHp(10000000);
      var target=(${sid}===21073||${sid}===31073||${sid}===41071)?actor:foe;
      var hp0=foe.getHp(),d0=actor.dmgTotal||0,gen=BattleActionGenerater.instance();
      for(var i=1;i<=3;i++){var act=new BattleAction();act.actor=actor;act.target=target;act.skill=sk;gen.countSkillEffectByAction(act,i,bm,100);}
      var dealt=(actor.dmgTotal||0)-d0;
      return {id:sk.config.id,damage:dealt,hpLoss:hp0-foe.getHp(),passive:sk.config.getValByKey('type')===1};
    })()`);
    check(r.id === sid && Number.isFinite(r.damage) && Number.isFinite(r.hpLoss), '1v1 executes all effects skill ' + sid, JSON.stringify(r));
    if (r.passive) eq(r.damage, 0, 'passive ' + sid + ' causes no damage itself');
    if ([21073, 31073].includes(sid)) eq(r.damage, 0, 'support fruit ' + sid + ' causes no damage itself');
    combinedDamage += r.damage;
  } catch (e) { check(false, '1v1 executes skill ' + sid, e.stack); }
}
check(combinedDamage > 0, 'all twelve Kinshiki skills combined damage > 0', String(combinedDamage));
const sim = ENG.simulate({ atk: [record(11070, 17)], def: [record(10010, 17)], seed: 239 });
check(!!sim.replay && typeof sim.result === 'boolean' && !!sim.replayJson, 'complete 1v1 Kinshiki replay serializes');

// Schema + child belong only to this test. No shutdown HTTP request can stop somebody else's mock.
const { sql } = require('../t7b_harness'), WSC = require('../ws_client');
let child, logs = '', schemaCreated = false;
const sockets = new Set();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function stop() {
  for (const s of sockets) s.close(); sockets.clear();
  if (!child) return;
  const own = child; child = null;
  if (own.exitCode !== null || own.signalCode !== null) return;
  await new Promise(resolve => {
    const timer = setTimeout(() => own.kill('SIGKILL'), 5000);
    own.once('exit', () => { clearTimeout(timer); resolve(); }); own.kill('SIGTERM');
  });
}
async function start() {
  // Fail before spawning if a different process already owns our requested port.
  const net = require('net');
  await new Promise((resolve, reject) => { const probe = net.createServer();probe.once('error', reject);probe.listen(PORT, '127.0.0.1', () => probe.close(resolve)); });
  logs = '';
  child = spawn(process.execPath, [path.join(SERVER, 'index.js')], { cwd: SERVER, env: { ...process.env, MOCK_PORT: String(PORT), MOCK_TEST: '1', MOCK_ADMIN: '', MOCK_RESET: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', b => { logs = (logs + b).slice(-12000); });child.stderr.on('data', b => { logs = (logs + b).slice(-12000); });
  for (let i = 0; i < 200; i++) {
    if (child.exitCode !== null) throw Error('mock exited: ' + logs);
    try { if ((await fetch('http://127.0.0.1:' + PORT + '/auth?api=get_server_list', { method: 'POST', body: '[]' })).ok) return; } catch (_) { /* starting */ }
    await sleep(100);
  }
  throw Error('mock startup timeout: ' + logs);
}
async function rpc(ws, name, params = []) {
  const r = await ws.ask(name, params);
  if (r.error || r.timeout) throw Error(name + ': ' + JSON.stringify(r));
  return r.data || {};
}
async function auth(api, args) {
  return (await fetch('http://127.0.0.1:' + PORT + '/auth?api=' + api, { method: 'POST', body: JSON.stringify(args) })).json();
}
async function login(a) {
  const token = await auth('signin', [a.user, a.pass]);
  const ws = await WSC.connect(PORT);sockets.add(ws);
  const r = await rpc(ws, 'Login', [Number(token[0]), token[1], 1]);
  check(Number(r.player_id) === a.id, 'existing account Login preserves player id');
  await rpc(ws, 'PlayerInfo'); return ws;
}
const bagAmount = async (ws, id) => Number(((await rpc(ws, 'Item', [id])).item || {}).amount || 0);
const heroRows = async ws => (await rpc(ws, 'GetHeros')).heros || {};
const normalize = rows => Object.fromEntries(Object.keys(rows).sort().map(k => [k, rows[k]]));
async function websocketChecks() {
  await sql('CREATE SCHEMA ' + SCHEMA);schemaCreated = true;
  execFileSync(process.execPath, [path.join(SERVER, 'db/migrate.js')], { env: process.env, encoding: 'utf8', timeout: 180000 });
  await start();
  const a = { user: 't239_' + process.pid + '_' + Date.now(), pass: 't239_test_1234' };
  const reg = await auth('signup', [a.user, a.pass]);
  const first = await WSC.connect(PORT);sockets.add(first);
  const created = await rpc(first, 'Login', [Number(reg[0]), reg[1], 1]);a.id = Number(created.player_id);
  check(a.id > 0, 'isolated fixture account created');
  await rpc(first, 'PlayerInfo');
  const originalHeros = normalize(await heroRows(first));
  check(!Object.values(originalHeros).some(h => Number(h.hero_id) === 11070), 'old account receives no free Kinshiki');
  await stop();await start();
  let ws = await login(a);
  eq(normalize(await heroRows(ws)), originalHeros, 'old account Login/GetHeros unchanged after restart');
  await stop();
  // The only fixture seed: 7 souls plus stamina. The original task supplies the final 3 souls.
  await sql('UPDATE characters SET sp=200 WHERE id=$1', [a.id], SCHEMA);
  await sql('INSERT INTO character_items(character_id,item_id,amount) VALUES($1,21070,7) ON CONFLICT(character_id,item_id) DO UPDATE SET amount=EXCLUDED.amount', [a.id], SCHEMA);
  await start();ws = await login(a);
  const oldHeroes = normalize(await heroRows(ws));
  const short = await ws.ask('UseItem', [21070, 11070, 1]);
  check(!!short.error && !short.timeout, 'Souls unlock refuses fewer than original sum_soul=10');
  eq(await bagAmount(ws, 21070), 7, 'failed Souls unlock consumes nothing');
  const before = {};
  for (const id of [10030, 31401, 21070]) before[id] = await bagAmount(ws, id);
  const p0 = (await rpc(ws, 'PlayerInfo')).player_attr || {};
  const awake0 = await rpc(ws, 'GetHeroAwakeTasks', [11070]);eq(Number(awake0[17191]), 0, 'original awake task 17191 appears unfinished');
  await rpc(ws, 'GenerateAwakeTask', [11070]);eq(Number((await rpc(ws, 'TaskInfo')).task_id), 17191, 'GenerateAwakeTask selects source task 17191');
  const fight = await rpc(ws, 'BeforeTaskFight', ['11030']);check(!!fight.sign, 'BeforeTaskFight issues real sign');
  const reward = await rpc(ws, 'AfterTaskFight', [fight.sign, 1]);
  const wanted = [{ type: 1, item_id: 10030, amount: 6 }, { type: 7, item_id: 31401, amount: 1 }, { type: 6, item_id: 21070, amount: 3 }];
  const sortedRewards = xs => xs.slice().sort((a, b) => a.item_id - b.item_id).map(r => ({ type: Number(r.type), item_id: Number(r.item_id), amount: Number(r.amount) }));
  eq(sortedRewards(reward.items || []), sortedRewards(wanted), 'original route reply grants exact box98211 amounts/types');
  eq(Number(reward.gold), 30000, 'original task gold=30000');
  for (const r of wanted) eq((await bagAmount(ws, r.item_id)) - before[r.item_id], r.amount, 'route inventory delta equals promised ' + r.item_id);
  const p1 = (await rpc(ws, 'PlayerInfo')).player_attr || {};
  eq(Number(p1.gold) - Number(p0.gold), 30000, 'route actual gold delta=30000');
  eq(Number(p0.sp) - Number(p1.sp), 8, 'route actual stamina cost=8');
  eq(Number((await rpc(ws, 'GetHeroAwakeTasks', [11070]))[17191]), 1, 'original task completion persists in awake task map');
  const duplicate = await ws.ask('AfterTaskFight', [fight.sign, 1]);check(!!duplicate.error && !duplicate.timeout, 'same fight sign cannot pay twice');
  await rpc(ws, 'UseItem', [21070, 11070, 1]);
  eq(await bagAmount(ws, 21070), 0, 'Souls unlock consumes exactly ten (7 fixture + 3 real rewards)');
  const unlocked = await heroRows(ws);check(Object.values(unlocked).some(h => Number(h.hero_id) === 11070), 'Souls unlock adds Kinshiki to GetHeros');
  const withoutKinshiki = rows => normalize(Object.fromEntries(Object.entries(rows).filter(([, h]) => Number(h.hero_id) !== 11070)));
  eq(withoutKinshiki(unlocked), oldHeroes, 'unlock leaves existing hero records unchanged');
  await stop();await start();ws = await login(a);
  check(Object.values(await heroRows(ws)).some(h => Number(h.hero_id) === 11070), 'Kinshiki remains unlocked after server restart with MOCK_RESET empty');
  eq(await bagAmount(ws, 21070), 0, 'consumed Souls stay consumed after restart');
}
(async () => {
  try { await websocketChecks(); }
  catch (e) { check(false, 'WebSocket acceptance completes', e.stack + '\n' + logs.slice(-1800)); }
  finally {
    await stop();
    if (schemaCreated) await sql('DROP SCHEMA ' + SCHEMA + ' CASCADE');
    console.log('T239 ' + pass + ' PASS / ' + fail + ' FAIL');process.exitCode = fail ? 1 : 0;
  }
})().catch(e => { console.error(e.stack);process.exitCode = 1; });
