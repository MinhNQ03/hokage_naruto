// J248: luật người dùng 15/11; đối chứng thường ghim commit trước sửa, không dùng HEAD.
const path = require('path');
const Module = require('module');
const { execFileSync } = require('child_process');
const S = require('../../server/state');
const T = require('../../server/tunables');
const MAIL = require('../../server/mail_store');
const H = require('../../server/rpc_handlers').loadHandlers();
const C = require('../../decoded/res_vn/res/ConfigData.json');
const EQ_IDS = new Set(C.equip.map((e) => Number(e.id)));
const HQ = new Map(C.hero_quality.map((r) => [r.quality + ':' + r.hero_id, r]));
const equipsOk = (q, id) => Number(q) >= 17 || (!!HQ.get(q + ':' + id) && [1, 2, 3, 4, 5].every((k) => EQ_IDS.has(Number(HQ.get(q + ':' + id)['equip_' + k]))));
const BASE = '3aaadf87eb4199c1f2f4f1738d12a7b08ba46e7d';
const fn = path.resolve(__dirname, '../../server/handlers/zz_modes.js');
const old = new Module(fn, module); old.filename = fn; old.paths = Module._nodeModulePaths(path.dirname(fn));
old._compile(execFileSync('git', ['show', BASE + ':work/server/handlers/zz_modes.js'], { encoding: 'utf8' }), fn);
let pass = 0, fail = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); ok ? pass++ : fail++; };
const bag = (id) => Number(S.items[id]) || 0;
const amount = (rows, id) => (rows || []).filter(r => Number(r.item_id) === id).reduce((s, r) => s + Number(r.amount), 0);
const set = (vals) => T.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value })) }) });
const mails = [];
MAIL.sendSystem = async (id, msg) => { mails.push({ id, ...msg }); return mails.length; };
MAIL.refresh = async () => {};
const fight = () => { const b = [bag(10140), bag(10430)], sign = H.BeforeTowerFight([]).sign;
  const out = H.AfterTowerFight([sign, []]);
  return { sign, out, p: bag(10140) - b[0], k: bag(10430) - b[1] }; };
// --ws: mock thật + DB/schema riêng, ledger và khởi động lại; chỉ dừng child do test tự spawn.
async function wsTest() {
  const fs = require('fs'), net = require('net'), { spawn } = require('child_process');
  const PORTS = require('../ports'), WSC = require('../ws_client');
  process.env.PGDATABASE = PORTS.testDatabase();
  const { pool } = require('../../server/db/config');
  const port = Number(process.env.MOCK_PORT), env = { ...process.env, MOCK_TEST: '1', MOCK_RESET: '' };
  const log = fs.openSync('/tmp/j248-ws-mock.log', 'a');
  let child, conn;
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const auth = async (api, args) => (await fetch('http://127.0.0.1:' + port + '/auth?api=' + api, { method: 'POST', body: JSON.stringify(args) })).json();
  const stop = async () => { if (!child) return; const owned = child; child = null;
    if (owned.exitCode === null) await new Promise(resolve => { owned.once('exit', resolve); owned.kill('SIGTERM'); }); };
  const start = async () => {
    await new Promise((resolve, reject) => { const probe = net.createServer(); probe.once('error', reject); probe.listen(port, '127.0.0.1', () => probe.close(resolve)); });
    child = spawn(process.execPath, ['index.js'], { cwd: path.resolve(__dirname, '../../server'), env, stdio: ['ignore', log, log] });
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw Error('mock exited ' + child.exitCode + '; /tmp/j248-ws-mock.log');
      try { if (Array.isArray((await auth('get_server_list', [])).servers)) return; } catch (_) {}
      await pause(100);
    }
    throw Error('mock start timeout');
  };
  const ask = async (name, params = []) => { const r = await conn.ask(name, params); if (r.error || r.timeout) throw Error(name + ': ' + JSON.stringify(r)); return r.data; };
  const login = async (account) => { conn = await WSC.connect(port); return ask('Login', [account[0], account[1], 1]); };
  const clearFloor = async () => { const b = await ask('BeforeTowerFight'); return ask('AfterTowerFight', [b.sign, []]); };
  const user = 't248_' + Date.now(), pw = 'test248';
  try {
    await pool.query('CREATE SCHEMA IF NOT EXISTS j248');
    execFileSync(process.execPath, [path.resolve(__dirname, '../../server/db/migrate.js')], { env, stdio: ['ignore', log, log] });
    await start();
    const account = await auth('signup', [user, pw]);
    const player = await login(account), pid = player.player_id;
    for (let n = 1; n <= 5; n++) { const r = await clearFloor(); check(amount(r.items, 10140) === (n === 5 ? 2 : 0), 'WS tầng' + n + ' items đúng'); }
    conn.close(); conn = null; await stop();
    const state = (await pool.query('SELECT data FROM characters WHERE id=$1', [pid])).rows[0].data;
    check(state.misc.tower.milestones['5'] === 1, 'WS dấu mốc5 bền trong characters.data.misc.tower');
    await start(); await login(await auth('signin', [user, pw]));
    await ask('ResetTower');
    for (let n = 1; n <= 5; n++) { const r = await clearFloor(); check(amount(r.items, 10140) === 0, 'WS restart/login/reset: không nhận trùng tầng' + n); }
    for (let n = 6; n <= 35; n++) await clearFloor();
    conn.close(); conn = null; await stop();
    const rows = (await pool.query("SELECT ref_id, sum(delta)::int AS n FROM ledger WHERE character_id=$1 AND cmd='AfterTowerFight' AND kind='item' GROUP BY ref_id ORDER BY ref_id", [pid])).rows;
    check(rows.length === 2 && rows.find(r => Number(r.ref_id) === 10140)?.n === 17 && rows.find(r => Number(r.ref_id) === 10430)?.n === 1, 'WS ledger AfterTowerFight = +17 Bí, +1 item10430');
    const mailRows = (await pool.query("SELECT attachments, params FROM mail WHERE character_id=$1 AND source='tower_n_milestone'", [pid])).rows;
    check(mailRows.length === 7 && mailRows.every(m => !m.attachments.length && m.params.intro.includes('đã tự nhận')), 'WS DB có 7 thư thông báo, không đính kèm trao lại');
    const items = (await pool.query('SELECT item_id,amount FROM character_items WHERE character_id=$1 AND item_id IN (10140,10430)', [pid])).rows;
    check(items.find(r => r.item_id === 10140)?.amount == 17 && items.find(r => r.item_id === 10430)?.amount == 1, 'WS túi DB khớp ledger + items sau restart');
    console.log('T248 WS: ' + pass + ' PASS, ' + fail + ' FAIL');
    process.exitCode = fail ? 1 : 0;
  } finally { if (conn) conn.close(); await stop(); fs.closeSync(log); await pool.end(); }
}
(async () => {
  if (process.argv.includes('--ws')) return wsTest();
  global.__player = S.attr;
  delete S.misc.tower; H.PlayerTowerInfo([]); await set({});
  const badQ = new Set();
  const SKILL_IDS = new Set(C.skill.map((x) => x.id));   // pool tháp = hero có dòng skill cùng id + dòng hero_quality (zz_modes towerPool)
  for (const r of C.hero_quality) if (SKILL_IDS.has(r.hero_id) && !equipsOk(r.quality, r.hero_id)) badQ.add(r.quality);
  for (let n = 1; n <= 35; n++) {
    const layer = H.GetTowerLayer([n]).layer;
    // J450: box_N_id = món bốc sẵn (khác baseline) ⇒ bỏ khỏi phép so; tầng mà baseline có ninja client không dựng được
    // (bậc <17 thiếu equip trong Config.equip ⇒ Hero.addEquip ném) BẮT BUỘC đổi đội thủ, còn lại giống hệt.
    if (n % 5) {
      const strip = (l) => { const o = Object.assign({}, l); for (let k = 1; k <= 4; k++) delete o['box_' + k + '_id']; return o; };
      const oldL = old.exports.GetTowerLayer([n]).layer;
      // pool CŨ của cùng bậc có ninja lỗi (thấy ở bất kỳ tầng nào cùng bậc) ⇒ pool mới ngắn hơn, xoay vòng lệch là đúng.
      const q = JSON.parse(oldL.heros)[0].quality;
      const badOld = badQ.has(q);
      if (badOld) check(JSON.parse(layer.heros).every((h) => equipsOk(h.quality, h.hero_id)), 'tầng thường ' + n + ' (pool cũ bậc ' + q + ' có ninja thiếu trang bị) ⇒ đội thủ mới đều dựng được (J450)');
      else check(JSON.stringify(strip(layer)) === JSON.stringify(strip(oldL)), 'tầng thường ' + n + ' byte-identical baseline (trừ box_N_id J450)');
    }
    else {
      const ds = JSON.parse(layer.heros), q = Math.min(7, 3 + Math.floor(n / 6));
      const types = new Set(ds.map(d => C.hero.find(h => h.id === d.hero_id).type));
      check(layer.player_name === 'Thủ Lĩnh Tầng ' + n && ds.length === 5 && new Set(ds.map(d => d.hero_id)).size === 5 && ds.every(d => d.quality === q && Number(d.hp) > 0) && types.size === 1,
        'Thủ Lĩnh ' + n + ': tên, 5 ninja cùng type, phẩm +1 ≤7, stats engine');
    }
  }
  const first = [];
  for (let n = 1; n <= 35; n++) {
    const r = fight(); first.push(r);
    const wantP = n % 5 ? 0 : n === 35 ? 5 : 2, wantK = n === 35 ? 1 : 0;
    check(!r.out.error && r.p === wantP && r.k === wantK && amount(r.out.items, 10140) === r.p && amount(r.out.items, 10430) === r.k,
      'qua tầng ' + n + ': delta túi=' + r.p + '/' + r.k + ' == items; mong đợi ' + wantP + '/' + wantK);
  }
  const before = bag(10140);
  H.AfterTowerFight([first[4].sign, []]);
  check(bag(10140) === before, 'AfterTowerFight lặp không trao thêm');
  const saved = JSON.stringify(S.misc.tower);
  S.misc.tower = JSON.parse(saved); S.misc.tower.cur_layer = 5;
  check(fight().p === 0, 'state tuần đã lưu/nạp lại + đánh lại tầng5 không nhận trùng');
  H.ResetTower([]); S.misc.tower.cur_layer = 5;
  check(fight().p === 0, 'ResetTower cùng tuần không xoá dấu đã nhận');
  S.misc.tower.week = '2000-01-02'; H.PlayerTowerInfo([]);
  check(S.misc.tower.cur_layer === 1, 'sang tuần reset cùng tháp');
  S.misc.tower.cur_layer = 5;
  check(fight().p === 2, 'tuần mới nhận lại mốc5');
  S.misc.tower.week = '2000-01-02'; H.PlayerTowerInfo([]);
  await set({ 'tower_n.milestone_pumpkin': 3, 'tower_n.milestone_pumpkin_last': 7, 'tower_n.milestone_key_last': 2, 'tower_n.boss_quality_bonus': 0 });
  S.misc.tower.cur_layer = 5;
  check(fight().p === 3 && JSON.parse(H.GetTowerLayer([5]).layer.heros).every(d => d.quality === 2), 'tunable mốc5=3 và bonus phẩm=0');
  S.misc.tower.cur_layer = 35; const last = fight();
  check(last.p === 7 && last.k === 2, 'tunable mốc35=7 Bí +2 item10430');
  // Tắt phần thưởng: danh sách trả về phải chỉ có vật phẩm thực trao.
  await set({ 'tower_n.milestone_pumpkin': 0 });
  S.misc.tower.cur_layer = 10; const zero = fight();
  check(zero.p === 0 && (zero.out.items || []).length === 0, 'tunable=0 không báo quà giả');
  await set({});
  const total = first.reduce((sum, r) => sum + r.p, 0), cap = 35 * T.get('tower_ex.pumpkin');
  check(total === 17 && total < cap && first.reduce((s, r) => s + r.k, 0) === 1, 'tổng tuần 17 Bí +1 item10430; 17 < mở rộng ' + cap);
  await Promise.resolve();
  check(mails.length === 10 && mails.every(m => !m.attachments?.length && m.params.intro.includes('đã') && m.params.kind.startsWith('tower_n_')),
    'thư thông báo các mốc thực trao; không attachment nhận trùng');
  check(mails.some(m => m.params.intro.includes('Bí đỏ ×5') && m.params.intro.includes('Chìa khóa vàng ×1')), 'thư hiện đúng tên/số từ config (10430 là Chìa khóa vàng)');
  console.log('T248: ' + pass + ' PASS, ' + fail + ' FAIL; baseline=' + BASE);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e.stack); process.exit(1); });
