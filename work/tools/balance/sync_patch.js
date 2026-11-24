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

// J398: client/server dùng skill.quality làm SỐ Ô kỹ năng (SkillView.js:182, Hero.updateSkill,
// hero_snapshot.js). Ô i (1..5) và ô i+5 phải có quality = i; thiên phú (ô 11/12) phải 0 hoặc 6 (bị bỏ
// qua). Uchiha Shin 40921 quality 5 ⇒ thiên phú chiếm ô 5 khi lên Lục Đạo, bấm nâng = nâng thiên phú.
function checkSkillSlots(patch) {
  const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'decoded/res_vn/res/ConfigData.json'), 'utf8'));
  require(path.join(ROOT, 'server/balance_patch.js')).apply(CFG, patch);
  const sk = {}; for (const s of CFG.skill) sk[s.id] = s;
  const bad = [];
  for (const h of CFG.hero) {
    if (h.id >= 15000) continue;   // 15xxx+ = NPC/triệu hồi/thông linh, không có màn nâng kỹ năng
    for (let i = 1; i <= 12; i++) {
      const sid = Number(h['skill_id_' + i]) || 0, s = sk[sid];
      if (!sid || !s) continue;
      const q = Number(s.quality), ok = i <= 10 ? q === (i <= 5 ? i : i - 5) : (q === 0 || q === 6);
      if (!ok) bad.push(h.id + ' ' + h.name + ' ô ' + i + ' skill ' + sid + ' quality ' + q);
    }
  }
  if (bad.length) throw new Error('skill.quality lệch ô kỹ năng:\n  ' + bad.join('\n  '));
}

// J206: quality_gate (mốc phẩm cho số vá) — kiểm NGAY tại nguồn để gõ sai id/mốc không âm thầm
// thành no-op. Gate chỉ có nghĩa khi id đó CÓ trong patch.skill (số vá) và có `below` (số gốc).
function validatePatch(patch) {
  checkSkillSlots(patch);
  // J261: battle_bonds — kiểm tại nguồn để gõ sai id/kind không âm thầm thành no-op.
  const bb = patch.battle_bonds;
  if (bb) {
    const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'decoded/res_vn/res/ConfigData.json'), 'utf8'));
    const fr = {}; for (const r of CFG.friendship) fr[r.id] = String(r.heros).split('/').map(Number);
    const KINDS = ['summon', 'buff', 'heal', 'power', 'ramp', 'drain', 'debuff', 'mod'], ONS = ['start', 'every', 'death', 'ult', 'last', 'hit'];   // J390 + J401 hit
    const MODS = ['dmg', 'red', 'lifesteal', 'crit', 'vuln', 'antiheal'], WHO = ['members', 'others', 'survivor', 'self', 'target'], STATS = ['hp', 'atk', 'mp', 'def', 'mp_def'];
    for (const id of Object.keys(bb.bonds || {})) {
      if (!fr[id]) throw new Error('battle_bonds ' + id + ': không có trong bảng friendship');
      for (const e of bb.bonds[id].effects || []) {
        if (!KINDS.includes(e.kind) || !ONS.includes(e.on)) throw new Error('battle_bonds ' + id + ': kind/on sai');
        if (e.on === 'every' && !(e.every_ms >= 1000)) throw new Error('battle_bonds ' + id + ': every_ms >= 1000');
        if (e.attack !== undefined && e.attack !== 'normal') throw new Error('battle_bonds ' + id + ': attack chỉ nhận "normal"');
        if (e.on === 'hit' && !(Number.isInteger(e.every) && e.every >= 1 && e.every <= 10)) throw new Error('battle_bonds ' + id + ': hit cần every 1..10');   // J401
        if (e.who === 'target' && !(e.on === 'hit' && ['drain', 'debuff'].includes(e.kind))) throw new Error('battle_bonds ' + id + ': who target chỉ cho hit + drain/debuff');
        if (e.who === 'self' && !['last', 'ult', 'hit'].includes(e.on)) throw new Error('battle_bonds ' + id + ': who self cần người kích hoạt (last/ult/hit)');
        if (e.on === 'death' && !(e.of || []).length) throw new Error('battle_bonds ' + id + ': death thiếu of');
        if (e.kind === 'summon' && !(e.cap >= 1)) throw new Error('battle_bonds ' + id + ': summon cần cap >= 1');
        if (e.kind === 'ramp' && !(e.max >= 1)) throw new Error('battle_bonds ' + id + ': ramp cần max >= 1');
        if (e.kind === 'mod' && ![].concat(e.mods || [], Object.keys(e.fixed || {})).length) throw new Error('battle_bonds ' + id + ': mod thiếu mods');
        for (const m of [].concat(e.mods || [], Object.keys(e.fixed || {}))) if (!MODS.includes(m)) throw new Error('battle_bonds ' + id + ': mod lạ ' + m);
        for (const st of e.stats || []) if (!STATS.includes(st)) throw new Error('battle_bonds ' + id + ': chỉ số lạ ' + st);
        if (['buff', 'ramp', 'debuff'].includes(e.kind) && !(e.stats || []).length && !e.power) throw new Error('battle_bonds ' + id + ': ' + e.kind + ' thiếu stats');
        if ((e.who === 'survivor' && e.on !== 'last') || (typeof e.who === 'string' && !WHO.includes(e.who))) throw new Error('battle_bonds ' + id + ': who sai');
        for (const h of [].concat(Array.isArray(e.who) ? e.who : [], e.of || [], e.owner || [], e.src || []))
          if (!fr[id].includes(h)) throw new Error('battle_bonds ' + id + ': hero ' + h + ' không thuộc nhóm');
        if (e.tier) for (let i = 1; i < e.tier.length; i++) if (!(e.tier[i][0] > e.tier[i - 1][0])) throw new Error('battle_bonds ' + id + ': tier phải tăng dần');
      }
    }
  }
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

// J239: dựng hàng từ config gốc đã giải mã; chỉ đọc ConfigData qua python3 -I.
function importKinshiki(patch, sourceDir) {
  const result = require('child_process').execFileSync('python3', ['-I', '-c', String.raw`
import json,sys
from pathlib import Path
src=json.load(open(Path(sys.argv[1])/'ConfigData_en_1.0.3.74.json'))
old=json.load(open(Path(sys.argv[2])/'decoded/res_vn/res/ConfigData.json'))
skills={11070,15319,*range(21071,21076),*range(31071,31076),40811,40812,40941,40942,41071,41072,60991}
select={
 'hero':lambda r:r['id'] in {11070,15319},
 'skill':lambda r:r['id'] in skills,
 'skill_effect':lambda r:r['id'] in skills,
 'buff_effect':lambda r:r['skill_id'] in skills,
 'hero_quality':lambda r:r['hero_id'] in {11070,15319},
 'item':lambda r:r['id'] in {21070,91070,91071},
 'player_head':lambda r:r['hero_id']==11070,
 'task':lambda r:r['id']==17191,
 'chapter_npc':lambda r:r['chapter_id']==77211,
 'box_drop':lambda r:126099<=r['id']<=126116,
 'box':lambda r:r['id']==81156,
 'goods2':lambda r:r['id']==21001,
}
keys={'hero_quality':['hero_id','quality'],'player_head':['itme_id'],'skill_effect':['id','index'],'goods2':['id','buy_count'],'global_var':['k'],'chapter_npc':['chapter_id','difficult','wave','hero_id']}
add={}
for table,pred in select.items():
 ks=keys.get(table,['id'])
 known={tuple(r[k] for k in ks) for r in old.get(table,[])}
 add[table]=[r for r in src[table] if pred(r) and tuple(r[k] for k in ks) not in known]
updates={'global_var':[{'key':{'k':r['k']},'values':{'v_string':r['v_string']}} for r in src['global_var'] if r['k'] in {'HERO_LIMIT_6','HERO_LIMIT_OTHER'}]}
print(json.dumps({'add':add,'keys':keys,'updates':updates},ensure_ascii=False))
`, sourceDir, ROOT], { encoding: 'utf8' });
  const data = JSON.parse(result);
  const viArg = process.argv.indexOf('--kinshiki-vi');
  const viPath = viArg >= 0 ? process.argv[viArg + 1] : path.join(ROOT, 'server/data/kinshiki_vi.json');
  const vi = fs.existsSync(viPath) ? JSON.parse(fs.readFileSync(viPath, 'utf8')) : {};
  // Bản dịch J240 chỉ ghi đè ba trường văn bản tại MỘT nơi, không thay số liệu gốc.
  function translated(table, row) {
    const entry = (vi[table] || {})[row.id];
    if (entry) for (const field of ['name', 'intro', 'intro2']) {
      if (typeof entry[field] === 'string') row[field] = entry[field];
    }
    return row;
  }
  patch.row_keys = Object.assign(patch.row_keys || {}, data.keys);
  patch.rows_add = patch.rows_add || {};
  for (const table of Object.keys(data.add)) {
    const ks = data.keys[table] || ['id'];
    const key = row => ks.map(k => String(row[k])).join(':');
    const incoming = data.add[table].map(row => translated(table, row));
    const ids = new Set(incoming.map(key));
    patch.rows_add[table] = (patch.rows_add[table] || []).filter(row => !ids.has(key(row))).concat(incoming);
  }
  patch.rows_update = Object.assign(patch.rows_update || {}, data.updates);
  fs.writeFileSync(PATCH_FILE, JSON.stringify(patch, null, 2) + '\n');
  console.log('J239 rows: ' + Object.keys(data.add).map(t => t + '=' + data.add[t].length).join(', ') + '; vi=' + fs.existsSync(viPath));
}

function main() {
  const check = process.argv.indexOf('--check') >= 0;
  const patch = JSON.parse(fs.readFileSync(PATCH_FILE, 'utf8'));
  const kinshiki = process.argv.indexOf('--kinshiki');
  if (kinshiki >= 0) {
    if (check || !process.argv[kinshiki + 1]) throw new Error('--kinshiki cần thư mục nguồn, không cùng --check');
    importKinshiki(patch, process.argv[kinshiki + 1]);
  }
  validatePatch(patch);
  const want = expectedBlock(patch);
  const clientSource = fs.readFileSync(TARGETS[0], 'utf8');
  const applySource = clientSource.slice(clientSource.indexOf('function applyBalancePatch'), clientSource.indexOf('var Config = {'));
  let bad = 0;
  for (const file of TARGETS) {
    let txt = fs.readFileSync(file, 'utf8');
    const have = currentBlock(txt, file);
    const start = txt.indexOf('function applyBalancePatch'), end = txt.indexOf('var Config = {');
    const sameApply = start >= 0 && end > start && txt.slice(start, end) === applySource;
    if (have === want && sameApply) {
      console.log('OK   ' + path.relative(ROOT, file));
      continue;
    }
    if (check) {
      console.log('LỆCH ' + path.relative(ROOT, file));
      bad++;
      continue;
    }
    if (start < 0 || end <= start) throw new Error(file + ': thiếu hàm applyBalancePatch');
    txt = txt.slice(0, start) + applySource + txt.slice(end);
    fs.writeFileSync(file, txt.slice(0, txt.indexOf(BEGIN)) + want + txt.slice(txt.indexOf(END) + END.length));
    console.log('GHI  ' + path.relative(ROOT, file));
  }
  if (check && bad) {
    console.log('ĐỒNG BỘ LỆCH: ' + bad + ' file — chạy `node work/tools/balance/sync_patch.js`');
    process.exit(1);
  }
}

main();
