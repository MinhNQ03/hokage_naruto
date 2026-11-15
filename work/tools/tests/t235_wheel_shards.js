// Run: MOCK_PORT=9235 PGDATABASE=ninja_test node work/tools/tests/t235_wheel_shards.js
// Isolated Harness schema; only *_test databases (PORTS.testDatabase).
const path = require('path');
const PORTS = require('../ports');
const WSC = require('../ws_client');
const { Harness, sql } = require('../t7b_harness');
const wheel = require('../../server/data/lucky_wheels.json');
const ring = wheel.rings.find(r => Number(r.tab) === 2);
PORTS.testDatabase();
const H = new Harness({ schema: PORTS.schema('t235_wheel_shards'), mockPort: Number(process.env.MOCK_PORT || 9235) });
const pg = (q, p) => sql(q, p, H.schema);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let sock, fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + msg); if (!ok) fails++; };
const shardIds = [31601, 31602, 31603, 31604, 31605];
const allowed = [...shardIds, 21050, 10430];
const cells = (ring && ring.cells) || [];
const shards = cells.filter(c => shardIds.includes(Number(c.item_id)));
check(shards.length === 5 && shardIds.every(id => shards.filter(c => Number(c.item_id) === id).length === 1)
  && shards.every(c => Number(c.item_type) === 1 && Number(c.amount) === 10 && String(c.name).includes('(mảnh)'))
  && !cells.some(c => Number(c.item_id) >= 21601 && Number(c.item_id) <= 21605),
  'ring 2: exactly five distinct type-1 shards 31601..31605 x10, names (mảnh), no 2160x');
async function account(tag) {
  const user = 't235_' + Date.now() + tag;
  const a = await (await fetch(H.mock + '/auth?api=signup', { method: 'POST', body: JSON.stringify([user, 'pw_t235']) })).json();
  if (!Array.isArray(a) || !a[0]) throw Error('signup: ' + JSON.stringify(a));
  return a;
}
async function login(a) {
  sock = await WSC.connect(H.mockPort);
  const r = await sock.ask('Login', [a[0], a[1], 1], 15000);
  if (!r.data || !r.data.player_id) throw Error('Login: ' + JSON.stringify(r));
  return Number(r.data.player_id);
}
async function offline() { if (sock) sock.close(); sock = null; await sleep(1500); }
async function snapshot(id) {
  const items = await pg('SELECT item_id,amount FROM character_items WHERE character_id=$1 ORDER BY item_id', [id]);
  const equips = await pg('SELECT equip_id,amount FROM character_equips WHERE character_id=$1 ORDER BY equip_id', [id]);
  const flag = (await pg("SELECT data->'misc'->'wheelShardsConverted' AS flag FROM characters WHERE id=$1", [id]))[0].flag;
  const ledger = await pg("SELECT kind,ref_id,delta,before,after FROM ledger WHERE character_id=$1 AND ((kind='equip' AND ref_id BETWEEN 21601 AND 21605) OR (kind='item' AND ref_id BETWEEN 31601 AND 31605)) ORDER BY id", [id]);
  return { items, equips, flag, ledger };
}
const amount = (rows, col, id) => rows.filter(r => Number(r[col]) === id).reduce((n, r) => n + Number(r.amount), 0);
async function bag() {
  const r = await sock.ask('BagInfo', [], 15000);
  if (r.error || !r.data) throw Error('BagInfo: ' + JSON.stringify(r));
  const sum = {};
  for (const row of Object.values(r.data.items || {})) sum[row.item_id] = (sum[row.item_id] || 0) + Number(row.amount);
  return sum;
}
(async () => {
  try {
    await H.prepare(); await H.startMock();
    const a = await account('old');
    const id = await login(a); await offline();
    await pg("UPDATE characters SET data=jsonb_set(data,'{misc}',COALESCE(data->'misc','{}'::jsonb)-'wheelShardsConverted'),stone=20000 WHERE id=$1", [id]);
    await pg('DELETE FROM character_equips WHERE character_id=$1 AND equip_id BETWEEN 21601 AND 21605', [id]);
    await pg('DELETE FROM character_items WHERE character_id=$1 AND item_id BETWEEN 31601 AND 31605', [id]);
    await pg('INSERT INTO character_equips(character_id,equip_id,amount) VALUES ($1,21601,250),($1,21605,10)', [id]);
    await pg('INSERT INTO character_items(character_id,item_id,amount) VALUES ($1,31601,7)', [id]);
    await login(a); await offline();
    const converted = await snapshot(id);
    check(converted.flag === true && !converted.equips.some(r => Number(r.equip_id) >= 21601 && Number(r.equip_id) <= 21605)
      && amount(converted.items, 'item_id', 31601) === 257 && amount(converted.items, 'item_id', 31605) === 10,
      'old Login removes 250/10 equips, adds shards to existing 7 => 257/10, flag true');
    const expected = [['equip',21601,-250,250,0],['equip',21605,-10,10,0],['item',31601,250,7,257],['item',31605,10,0,10]];
    check(expected.every(e => converted.ledger.some(r => [r.kind,Number(r.ref_id),Number(r.delta),Number(r.before),Number(r.after)].every((v,i) => v === e[i]))),
      'conversion inventory ledger has exact equip removals and additive shard grants');
    for (let n = 1; n <= 2; n++) {
      await login(a); await offline();
      check(JSON.stringify(await snapshot(id)) === JSON.stringify(converted), 'repeat Login ' + n + ': inventory, flag and ledger unchanged');
    }
    // Exercise the real reward helper offline, then persist its equip bag output as an offline grant.
    const S = require('../../server/state');
    const st = S.makeState(); S.setState(st);
    st.equips = {}; S.grantEquip(21601, 1);
    check(st.equips[21601] === 1, 'existing grantEquip pathway still grants a full 21601 equip');
    if (st.equips[21601] !== 1) throw Error('grantEquip did not produce full equip');
    await pg('INSERT INTO character_equips(character_id,equip_id,amount) VALUES ($1,21601,$2)', [id, st.equips[21601]]);
    await login(a); await offline();
    const retained = await snapshot(id);
    check(retained.flag === true && amount(retained.equips, 'equip_id', 21601) === 1
      && JSON.stringify(retained.items) === JSON.stringify(converted.items) && JSON.stringify(retained.ledger) === JSON.stringify(converted.ledger),
      'post-flag full equip grant survives Login without reconversion');
    const empty = await account('empty'); const emptyId = await login(empty); await offline();
    const clean = await snapshot(emptyId);
    check(clean.flag === true && !clean.ledger.length, 'empty character gets flag true without conversion ledger');
    await login(a);
    const info = await sock.ask('LuckyInfo', [], 15000);
    const wheelId = Number(Object.keys((info.data && info.data.luckys) || {})[0]);
    if (!wheelId) throw Error('LuckyInfo has no wheel');
    const before = await bag();
    const draw = await sock.ask('Lucky', [wheelId, 2, 1], 20000);
    const logs = draw.data && draw.data.logs;
    const reward = logs && logs.length === 1 && cells[Number(logs[0].seq) - 200];
    const after = await bag();
    check(!draw.error && !!reward && allowed.includes(Number(reward.item_id)) && Number(reward.item_type) === 1,
      'actual KC draw returns exactly one allowed shard/Jigen soul/10430 reward');
    const changed = Object.keys({ ...before, ...after }).filter(k => (after[k] || 0) !== (before[k] || 0));
    check(!!reward && changed.length === 1 && Number(changed[0]) === Number(reward.item_id)
      && (after[reward.item_id] || 0) - (before[reward.item_id] || 0) === Number(reward.amount),
      'KC returned reward matches exact item bag delta');
    await offline();
  } catch (e) { check(false, e.stack || String(e)); }
  finally {
    if (sock) sock.close();
    await H.stopMock();
    await sql('DROP SCHEMA IF EXISTS ' + H.schema + ' CASCADE');
  }
  console.log((fails ? 'FAIL' : 'OK') + ' t235_wheel_shards: ' + fails + ' failures');
  process.exit(fails ? 1 : 0);
})();
