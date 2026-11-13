#!/usr/bin/env node
'use strict';
// T175 — XIN VÀO BANG cần duyệt: chủ bang + trưởng lão thấy đơn, duyệt xong vào được bang; người xin nhiều
// bang được duyệt ở một bang thì đơn ở bang kia biến mất (trước bản vá: bang kia vẫn duyệt được ⇒ ở 2 bang).
//   bash work/tools/click/env.sh up 5 && node work/tools/tests/t175_guild_apply.js --slot 5
const lib = require('../click/lib.js');
const fixture = require('../click/fixture.js');
const A0 = process.argv.slice(2);
const slot = Number(A0[A0.indexOf('--slot') + 1]) || Number(process.env.CLICK_SLOT) || 5;
const c = lib.cfg(slot);
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } };
const NEED_CONFIRM = 1; // UnionConst.JOIN_GROUP_NEED_COMFIRM (2 = vào tự do, t11d #82)

(async () => {
  const mk = async () => { const acc = await fixture.build({ slot, lv: 35, stone: 10000, guide: 'done' }); const s = await lib.wsLogin(c, acc); return { acc, ws: s.conn, me: s.playerId }; };
  const boss = await mk(), elder = await mk(), boss2 = await mk(), B = await mk();
  const tag = String(Date.now()).slice(-4);
  const make = async (p, name) => {
    const r = await p.ws.ask('CreateGroup', [name, 20806]);
    const gid = Number((((await p.ws.ask('PlayerGroupInfo', [])).data || {}).playerGroup || {}).group_id);
    await p.ws.ask('GroupSetting', [20806, NEED_CONFIRM, 30]);
    return { r, gid };
  };
  const g1 = await make(boss, 'GA' + tag), g2 = await make(boss2, 'GB' + tag);
  ok(!g1.r.error && !g2.r.error && g1.gid > 0 && g2.gid > 0, 'tạo 2 bang cần duyệt', JSON.stringify([g1.r.error, g2.r.error]));
  // Trưởng lão: xin → chủ bang duyệt → phong chức 2.
  await elder.ws.ask('ApplyGroup', [g1.gid]);
  const a0 = await boss.ws.ask('AduitGroupApplyLog', [elder.me, 1]);
  const role = await boss.ws.ask('SetGroupRole', [elder.me, 2]);
  ok(!a0.error && !role.error, 'chủ bang duyệt + phong trưởng lão', JSON.stringify([a0.error, role.error]));
  // B xin cả 2 bang.
  const ap1 = await B.ws.ask('ApplyGroup', [g1.gid]);
  const ap2 = await B.ws.ask('ApplyGroup', [g2.gid]);
  const bl = (await B.ws.ask('BestMatchGroups', [])).data || {};
  const logIds = (bl.logs || []).map((l) => Number(l.group_id));
  ok(!ap1.error && !ap2.error && logIds.includes(g1.gid) && logIds.includes(g2.gid), 'B xin vào 2 bang: logs có cả 2 (dòng nào cũng chỉ 1 nút — client T175)', JSON.stringify(logIds));
  const seeBoss = ((await boss.ws.ask('GroupApplyLogList', [g1.gid])).data || {}).logs || [];
  const seeElder = ((await elder.ws.ask('GroupApplyLogList', [g1.gid])).data || {}).logs || [];
  ok(seeBoss.some((l) => Number(l.player_id) === B.me), 'CHỦ BANG thấy đơn của B', JSON.stringify(seeBoss));
  ok(seeElder.some((l) => Number(l.player_id) === B.me), 'TRƯỞNG LÃO thấy đơn của B', JSON.stringify(seeElder));
  // Trưởng lão duyệt.
  const ap = await elder.ws.ask('AduitGroupApplyLog', [B.me, 1]);
  const bInfo = ((await B.ws.ask('PlayerGroupInfo', [])).data || {}).playerGroup || {};
  ok(!ap.error && Number(bInfo.group_id) === g1.gid, 'trưởng lão duyệt ⇒ B VÀO được bang (B thấy group_id đúng)', JSON.stringify([ap.error, bInfo]));
  const mem = ((await boss.ws.ask('GroupMembers', [g1.gid])).data || {}).members || [];
  ok(mem.length === 3 && mem.some((m) => Number(m.player_id) === B.me), 'danh sách thành viên có B (3 người)', 'n=' + mem.length);
  // Bang 2: đơn của B phải biến mất, duyệt không được.
  const see2 = ((await boss2.ws.ask('GroupApplyLogList', [g2.gid])).data || {}).logs || [];
  ok(!see2.some((l) => Number(l.player_id) === B.me), 'bang 2 không còn đơn của B (đã có bang)', JSON.stringify(see2));
  const dup = await boss2.ws.ask('AduitGroupApplyLog', [B.me, 1]);
  const bInfo2 = ((await B.ws.ask('PlayerGroupInfo', [])).data || {}).playerGroup || {};
  ok(!!dup.error && Number(bInfo2.group_id) === g1.gid, 'bang 2 duyệt B ⇒ bị từ chối, B vẫn ở bang 1', JSON.stringify([dup.error, bInfo2.group_id]));
  // Thành viên thường không duyệt được.
  await B.ws.ask('ApplyGroup', [g2.gid]); // đã có bang ⇒ server từ chối
  const C = await mk();
  await C.ws.ask('ApplyGroup', [g1.gid]);
  const byNormal = await B.ws.ask('AduitGroupApplyLog', [C.me, 1]);
  ok(!!byNormal.error, 'thành viên thường duyệt ⇒ từ chối (chỉ chủ bang/trưởng lão)', JSON.stringify(byNormal.error || byNormal.data));
  const reject = await boss.ws.ask('AduitGroupApplyLog', [C.me, 0]);
  const cInfo = ((await C.ws.ask('PlayerGroupInfo', [])).data || {}).playerGroup;
  ok(!reject.error && !cInfo, 'chủ bang từ chối ⇒ C không vào bang', JSON.stringify([reject.error, cInfo]));
  for (const p of [boss, elder, boss2, B, C]) p.ws.close();
  console.log('TỔNG: ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('LỖI', e && e.stack || e); process.exit(1); });
