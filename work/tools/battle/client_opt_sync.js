#!/usr/bin/env node
// J473 — LAG TRẬN trên điện thoại: các miếng vá tối ưu J309 (OPT_PATCHES, server/battle/engine_node.js) chỉ chạy ở
// server; client (FightScene chạy CÙNG logic trận mỗi khung) vẫn dùng bản gốc chậm (engine đo: 53,6 s → 30,8 s, biên bản
// trùng từng byte — t309_engine_golden). Script chép NGUYÊN VĂN code các miếng vá vào cuối client BattleUnit.js giữa 2
// dấu mốc (nạp sau BattleActionGenerater.js + ConfigSkill.js theo Files.js) — một nguồn duy nhất, không viết tay 2 nơi.
//   node work/tools/battle/client_opt_sync.js          # ghi
//   node work/tools/battle/client_opt_sync.js --check  # thoát 1 nếu client lệch server (test t473 dùng)
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '../..');
const FILE = path.join(W, 'client/src/modules/battle/BattleUnit.js');
const BEGIN = '/* J473 OPT_PATCHES BEGIN — sinh bởi tools/battle/client_opt_sync.js, KHÔNG sửa tay */';
const END = '/* J473 OPT_PATCHES END */';
function block() {
  const { OPT_PATCHES } = require(path.join(W, 'server/battle/engine_node'));
  return BEGIN + '\n' + OPT_PATCHES.map((p) => '/* ' + p.name + ' */\n' + p.code + '\n').join('') + END + '\n';
}
function strip(src) {
  const i = src.indexOf(BEGIN);
  return i < 0 ? src : src.slice(0, i).replace(/\n+$/, '\n');
}
const src = fs.readFileSync(FILE, 'utf8');
const want = strip(src) + '\n' + block();
if (process.argv.includes('--check')) {
  if (src !== want) { console.log('LỆCH: client BattleUnit.js chưa có đúng OPT_PATCHES của server — chạy client_opt_sync.js'); process.exit(1); }
  console.log('OK client_opt_sync'); process.exit(0);
}
if (src !== want) { fs.writeFileSync(FILE, want); console.log('client_opt_sync: đã ghi ' + FILE); } else console.log('client_opt_sync: không đổi');
