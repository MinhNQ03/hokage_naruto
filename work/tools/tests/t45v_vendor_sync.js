'use strict';
// T45b: mỗi file engine trong work/server/battle/vendor/ phải TRÙNG md5 với bản gốc trong work/client
// (sửa client mà quên `node work/tools/battle/vendor_sync.js` ⇒ đỏ). Và ConfigData deploy (decoded) trùng bản client.
// Thêm: engine_node KHÔNG được đọc đường ../../client lúc chạy, và update.sh keep_path cho phép vendor/**.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const E = require('../../server/battle/engine_node');
const md5 = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
for (const [rel, src] of E.VENDOR_FILES) {
  const v = path.join(E.VENDOR, rel);
  ok(fs.existsSync(v) && md5(v) === md5(src), 'vendor/' + rel + ' trùng client');
}
const clientCfg = path.resolve(__dirname, '../../client/res_vn/ConfigData.json');
ok(md5(E.CONFIG_PATH) === md5(clientCfg), 'ConfigData deploy (decoded) trùng client/res_vn');
const code = fs.readFileSync(path.join(__dirname, '../../server/battle/engine_node.js'), 'utf8')
  .split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
ok(!code.split('\n').some((l) => /readFileSync/.test(l) && /CLIENT|\.\.\/client/.test(l)) && /SRC = path\.join\(VENDOR/.test(code), 'engine_node nạp từ vendor/, không từ client');
// update.sh: keep_path cho phép mọi file vendor
const sh = fs.readFileSync(path.join(__dirname, '../../deploy/update.sh'), 'utf8');
const fn = sh.slice(sh.indexOf('keep_path() {'), sh.indexOf('LIST_FILE=$(mktemp)'));
const probe = [...E.VENDOR_FILES.map(([r]) => 'work/server/battle/' + 'vendor/' + r), 'work/server/battle/engine_node.js']
  .map((p) => `keep_path ${p} || echo DROP:${p}`).join('\n');
const out = cp.execFileSync('bash', ['-c', fn + '\n' + probe], { encoding: 'utf8' });
ok(out.trim() === '', 'update.sh keep_path giữ mọi file vendor/engine' + (out ? ' — bị loại: ' + out.trim().slice(0, 200) : ''));
console.log(fail ? 'TỔNG: ' + fail + ' FAIL' : 'TỔNG: tất cả PASS');
process.exit(fail ? 1 : 0);
