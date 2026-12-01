// J448s: Liên server — tìm NGƯỜI THẬT server khác hạng cao hơn (ghép lại ≤3 lần), đối thủ thua 3 lần ⇒ nghỉ tới khi lực
// chiến ≥ ×1.1. Stub call, không cần DB/engine. node work/tools/tests/t448s_pk_real.js
const fs = require('fs'), os = require('os'), path = require('path');
const ST = fs.mkdtempSync(path.join(os.tmpdir(), 't448s-'));
process.env.BOTS_STATE_DIR = ST;
fs.writeFileSync(path.join(ST, 'bots_accounts.json'), JSON.stringify({ b1: {} }));
const R = require('../../server/bots/runner.js');
const LADDER = require('../../server/arena_ladder');
let ok = true; const check = (c, m) => { ok = ok && c; console.log(c ? 'PASS' : 'FAIL', m); };
const npc = (r) => LADDER.npcId(r);
(async () => {
  const m = { id: '1v1', match: 'M' };
  let n = 0;
  const lists = [
    { 3: { fighter_id: npc(3), rank: 3, server_id: 1 }, 5: { fighter_id: 501, rank: 5, server_id: 3 } },          // NPC + người S3 ⇒ bỏ
    { 2: { fighter_id: 201, rank: 2, server_id: 1, player_name: 'A' }, 4: { fighter_id: 401, rank: 4, server_id: 2 } },
  ];
  const call = async () => ({ data: lists[Math.min(n++, lists.length - 1)] });
  let r = await R.pickRealFoe(call, m, { key: 'b1' }, 6, 1000, () => true);
  check(r.foe && r.foe.fid === 201 && n === 2, 'lần 1 chỉ NPC/S3 ⇒ ghép lại, chọn người thật S1 hạng cao nhất (#201): ' + (r.foe && r.foe.fid) + ', ghép ' + n + ' lần');
  const a = JSON.parse(fs.readFileSync(path.join(ST, 'bots_accounts.json')));
  a.b1.pkFoes = { '1v1:201': { lost: 3, pow: 1000 } }; fs.writeFileSync(path.join(ST, 'bots_accounts.json'), JSON.stringify(a));
  n = 1;
  r = await R.pickRealFoe(call, m, { key: 'b1' }, 6, 1050, () => true);
  check(r.foe && r.foe.fid === 401, 'thua #201 3 lần, lực chiến mới ×1.05 ⇒ nghỉ #201, chọn #401: ' + (r.foe && r.foe.fid));
  n = 1;
  r = await R.pickRealFoe(call, m, { key: 'b1' }, 6, 1150, () => true);
  check(r.foe && r.foe.fid === 201, 'lực chiến ×1.15 ⇒ đánh lại #201: ' + (r.foe && r.foe.fid));
  n = 0;
  r = await R.pickRealFoe(async () => ({ data: lists[0] }), m, { key: 'b1' }, 6, 1000, () => true);
  check(!r.foe && r.list.length === 2, 'không có người thật ⇒ trả danh sách để leo như cũ');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('LỖI', e.stack); process.exit(1); });
