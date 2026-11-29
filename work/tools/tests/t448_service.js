'use strict';
// J448 — vòng DỊCH VỤ bot (bots/runner.js) chạy thật trên mock: tạo bot mới, vào S3, chép mẫu (BotGrow),
// rồi tắt tunable bots.enabled ⇒ phiên phải thoát trong ≤ 90 s. CHỈ schema test (ghi server_tunables).
//   PGOPTIONS="-c search_path=j448" MOCK_PORT=8948 node work/tools/tests/t448_service.js
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
if (!/search_path=/.test(process.env.PGOPTIONS || '')) { console.log('FAIL cần PGOPTIONS search_path (test ghi DB)'); process.exit(2); }
const W = path.join(__dirname, '../..');
const { pool } = require(path.join(W, 'server/db/config'));
let fails = 0; const check = (ok, m) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + m); if (!ok) fails++; };
const setOn = (v) => pool.query(`INSERT INTO server_tunables (server_id, key, value) VALUES (0, 'bots.enabled', $1)
  ON CONFLICT (server_id, key) DO UPDATE SET value = $1`, [v]);
const stateDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 't448svc-'));

(async () => {
  await setOn(1);
  let out = '';
  const child = spawn(process.execPath, [path.join(W, 'server/bots/runner.js')], {
    cwd: path.join(W, 'server'),
    env: Object.assign({}, process.env, { BOTS_PLAN_NOW: '1', BOTS_ONLY: 'b2', BOTS_STATE_DIR: stateDir }),
  });
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const waitFor = async (re, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (re.test(out)) return true; await new Promise((r) => setTimeout(r, 1000)); } return false; };
  check(await waitFor(/tạo tài khoản bot b2/, 120e3), 'dịch vụ tự tạo tài khoản bot b2');
  check(await waitFor(/b2 ngày 1: theo mẫu/, 120e3), 'bot b2 chép đội hình mẫu (BotGrow) ở phiên đầu ngày');
  check(await waitFor(/b2 luyện đội với đội thủ #\d+: \d+ đội thử/, 120e3), 'bot b2 luyện đội hình bằng engine với đội thủ của chủ');
  await new Promise((r) => setTimeout(r, 10e3));
  await setOn(0);
  const t0 = Date.now();
  const ok = await waitFor(/phiên b2 xong/, 120e3);
  const sec = Math.round((Date.now() - t0) / 1000);
  check(ok && sec <= 90, 'tắt bots.enabled ⇒ phiên b2 thoát sau ' + sec + ' s (≤ 90)');
  const acc = JSON.parse(fs.readFileSync(path.join(stateDir, 'bots_accounts.json'), 'utf8')).b2;
  const r = await pool.query('SELECT a.is_bot, c.name FROM accounts a JOIN characters c ON c.account_id = a.id AND c.server_id = 3 WHERE a.username = $1', [acc.username]);
  check(r.rows[0] && r.rows[0].is_bot && /^lis/.test(r.rows[0].name), 'tài khoản bot đánh dấu is_bot + tên nhân vật đúng (' + JSON.stringify(r.rows[0]) + ')');
  child.kill('SIGTERM');
  console.log(out.split('\n').filter((l) => /phiên|theo mẫu|lỗi/.test(l)).slice(0, 6).join('\n'));
  console.log(fails ? 'FAIL ' + fails : 'ALL PASS');
  await pool.end();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL lỗi chạy', e.stack); process.exit(1); });
