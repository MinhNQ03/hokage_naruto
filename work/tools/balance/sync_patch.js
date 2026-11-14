#!/usr/bin/env node
'use strict';
// T158 — đồng bộ khối vá cân bằng vào client + bản vendor của engine trận.
//
// NGUỒN DUY NHẤT: work/server/balance_patch.json. Công cụ này ghi NGUYÊN VĂN khối JSON giữa 2 dấu
// `/* BALANCE_PATCH_BEGIN */` … `/* BALANCE_PATCH_END */` vào:
//   · work/client/src/mainCtrl/Config.js            (client, đi cập nhật nóng src/);
//   · bản vendor mà work/server/battle/engine_node.js nạp (FILES) — dò từ chính engine_node.FILES,
//     hiện là work/server/battle/vendor/src/mainCtrl/Config.js (bản chép từ client, test t45v canh md5).
//
// Cách dùng:
//   node work/tools/balance/sync_patch.js           # ghi khối vá vào 2 file
//   node work/tools/balance/sync_patch.js --check   # chỉ kiểm: lệch ⇒ in file + exit 1
//
// Sửa cân bằng KHÔNG cần đụng ConfigData.json: sửa balance_patch.json → chạy lệnh này → commit.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');                       // work/
const PATCH_FILE = path.join(ROOT, 'server/balance_patch.json');
const ENGINE = path.join(ROOT, 'server/battle/engine_node.js');
const BEGIN = '/* BALANCE_PATCH_BEGIN */';
const END = '/* BALANCE_PATCH_END */';

// Bản vendor của Config.js = đúng cặp [base, rel] mà engine_node nạp cho 'mainCtrl/Config.js'.
function vendorConfigPath() {
  const eng = require(ENGINE);
  for (const pair of eng.FILES) {
    const base = pair[0], rel = pair[1];
    if (rel === 'mainCtrl/Config.js') return path.join(base, rel);
  }
  throw new Error('engine_node.FILES không còn mainCtrl/Config.js');
}

const TARGETS = [path.join(ROOT, 'client/src/mainCtrl/Config.js'), vendorConfigPath()];

function expectedBlock(patch) {
  return BEGIN + '\nvar BALANCE_PATCH = ' + JSON.stringify(patch, null, 4) + ';\n' + END;
}

// J206: quality_gate (mốc phẩm cho số vá) — kiểm NGAY tại nguồn để gõ sai id/mốc không âm thầm
// thành no-op. Gate chỉ có nghĩa khi id đó CÓ trong patch.skill (số vá) và có `below` (số gốc).
function validatePatch(patch) {
  const gate = patch.quality_gate;
  if (!gate) return;
  for (const id of Object.keys(gate)) {
    const g = gate[id];
    if (!patch.skill || !patch.skill[id]) throw new Error('quality_gate ' + id + ': không có trong patch.skill');
    if (!(Number.isInteger(g.min_q) && g.min_q > 0)) throw new Error('quality_gate ' + id + ': min_q phải là số nguyên > 0');
    if (!g.below || typeof g.below !== 'object' || !Object.keys(g.below).length) {
      throw new Error('quality_gate ' + id + ': thiếu below (trường dùng lại dưới mốc)');
    }
  }
}

function currentBlock(txt, file) {
  const i = txt.indexOf(BEGIN), j = txt.indexOf(END);
  if (i < 0 || j < 0 || j < i) throw new Error(file + ': thiếu dấu ' + BEGIN + ' / ' + END);
  return txt.slice(i, j + END.length);
}

function main() {
  const check = process.argv.indexOf('--check') >= 0;
  const patch = JSON.parse(fs.readFileSync(PATCH_FILE, 'utf8'));
  validatePatch(patch);
  const want = expectedBlock(patch);
  let bad = 0;
  for (const file of TARGETS) {
    const txt = fs.readFileSync(file, 'utf8');
    const have = currentBlock(txt, file);
    if (have === want) {
      console.log('OK   ' + path.relative(ROOT, file));
      continue;
    }
    if (check) {
      console.log('LỆCH ' + path.relative(ROOT, file));
      bad++;
      continue;
    }
    fs.writeFileSync(file, txt.slice(0, txt.indexOf(BEGIN)) + want + txt.slice(txt.indexOf(END) + END.length));
    console.log('GHI  ' + path.relative(ROOT, file));
  }
  if (check && bad) {
    console.log('ĐỒNG BỘ LỆCH: ' + bad + ' file — chạy `node work/tools/balance/sync_patch.js`');
    process.exit(1);
  }
}

main();
