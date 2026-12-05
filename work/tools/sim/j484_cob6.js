// J484 — Huyết Nguyệt: chạy lại TRẬN THẬT prod (log [coboss] tran) với đúng seed/đội/buff ninja tuần, đổi tunable để cân tỉ lệ thắng.
// Dữ liệu: prod/prod_teams_1206.json (chép CHỈ ĐỌC, tên ẩn P<id>, không commit) + log journal grep "[coboss] tran".
//   node j484_cob6.js [--at 8] [--last 15] --log cob.log --d 6 --boost 1.3 [--set coboss.diff_hp_6=200] [--dup 1: mỗi người đổi 1 ninja yếu nhất lấy ninja mạnh nhất trùng của người khác]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const TUNE = require(path.join(ROOT, 'server/tunables'));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
for (const kv of opt('set', '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); if (!TUNE.DEFS[k]) throw new Error(k); TUNE.DEFS[k].def = Number(v); if (Number(v) > TUNE.DEFS[k].max) TUNE.DEFS[k].max = Number(v); }
TUNE.resetCache();
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const S = require(path.join(ROOT, 'server/state'));
const CH = require(path.join(ROOT, 'server/db/characters'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const CB = require(path.join(ROOT, 'server/coboss'));
const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'prod', opt('file', 'prod_teams_1206.json')), 'utf8'));
const snaps = {};
(function load() {
  const NOW = new Date(), H = {}, EQ = {}, IT = {};
  for (const i of (P.items || [])) (IT[i.character_id] = IT[i.character_id] || []).push({ item_id: i.item_id, amount: i.amount });
  for (const h of P.heroes) (H[h.character_id] = H[h.character_id] || []).push({ hero_id: h.hero_id, data: h.data || {} });
  for (const e of (P.equips || [])) (EQ[e.character_id] = EQ[e.character_id] || []).push({ equip_id: e.equip_id, amount: e.amount });
  for (const c of P.characters) {
    const st = S.makeState();
    CH.applyData(st, { id: c.id, name: c.name, level: c.level, vip_lv: c.vip_lv || 0, gold: 0, stone: 0, sp: 0, created_at: NOW, last_seen_at: NOW, data: c.data || {} }, H[c.id] || [], IT[c.id] || [], EQ[c.id] || []);
    snaps[c.id] = st;
  }
})();
// như PERSIST.editOther: snapshotTeam theo đúng danh sách ninja người đó mang vào trận, đổi state toàn cục sang người đó
function team(cid, hids) {
  const st = snaps[cid]; if (!st) return [];
  const hs = st.heroes || {};
  const list = hids.map((hid) => Object.values(hs).find((x) => Number(x.hero_id || x.id) === hid)).filter(Boolean);
  const prev = S.getState(), pp = global.__player, ps = global.__server_id;
  try { S.setState(st); global.__player = st.attr; global.__server_id = st.server_id || 1; return SNAP.snapshotTeam(list, (st.misc && st.misc.secrets) || [], st) || []; }
  finally { S.setState(prev); global.__player = pp; global.__server_id = ps; }
}
const D = Number(opt('d', 6)), AT = Number(opt('at', 0)) || Number(opt('d', 6)), BO = Number(opt('boost', 1)), WB = 1 + Math.max(0, TUNE.get ? TUNE.get('coboss.week_bonus_pct') : 20) / 100;
const MAXN = Number(opt('max', 999)), MINP = Number(opt('minp', 0)), MAXP = Number(opt('maxp', 9)), DROP = Number(opt('drop', 0));
const jobs = [];
for (const l of fs.readFileSync(opt('log'), 'utf8').split('\n')) { const i = l.indexOf('{'); if (i < 0) continue; let j; try { j = JSON.parse(l.slice(i)); } catch (e) { continue; } if (j.diff === D && j.rows.length >= MINP && j.rows.length <= MAXP) jobs.push(j); }
(async () => {
  let win = 0, agree = 0, real = 0, n = 0, pct = 0;
  const LAST = Number(opt('last', 0));
  for (const j of (LAST ? jobs.slice(-LAST) : jobs.slice(0, MAXN))) {
    const t = j.playAt - 3;
    let rows = j.rows.slice(0, j.rows.length - DROP);   // --drop k: bỏ k người cuối ⇒ đo phòng ít người hơn
    let atk = [];
    for (const r of rows) for (const rec of team(r.pid, r.heroes)) atk.push(rec);
    if (opt('dup', '0') === '1' && atk.length > 1) {   // trùng ninja: ô yếu nhất ⇒ bản sao ô mạnh nhất (ước lượng trên)
      const pw = (r) => (Number(r.atk) || 0) * (Number(r.hp) || 0);
      const best = atk.reduce((a, r) => (pw(r) > pw(a) ? r : a)); const wi = atk.indexOf(atk.reduce((a, r) => (pw(r) < pw(a) ? r : a)));
      atk[wi] = JSON.parse(JSON.stringify(best));
    }
    atk = atk.map((r) => Object.assign({}, r));
    const wk = CB.weekInfo(t);
    for (const r of atk) { const k = (BO) * (wk.heroes.indexOf(Number(r.id || r.hero_id)) >= 0 ? WB : 1); if (k !== 1) for (const f of ['hp', 'atk', 'def', 'mp', 'mp_def']) if (Number(r[f])) r[f] = Math.round(Number(r[f]) * k); }
    const def = CB.bossTeam(AT, t, j.rows.length === 1 && AT <= 5);   // phòng 1 người mức ≤5 = Đánh Đơn   // --at M: đánh phòng của mức D ở mức M (mức 7–9 ít trận thật)
    const hp = def.reduce((a, r) => a + (Number(r.hp) || 0), 0);
    const o = await SIM.simulate({ atk, def, seed: (t * 7919) % 2147483647 }, {});
    const rec = JSON.parse(o.fightData || '{}'), dd = rec.d || {};
    let x = 0; for (let i = 1; i <= atk.length; i += 1) x += Number(dd[i]) || 0;
    const w = !!(Number(o.result) === 1 || o.result === true);
    n += 1; win += w ? 1 : 0; real += j.win ? 1 : 0; agree += (w === !!j.win) ? 1 : 0; pct += w ? 1 : Math.min(1, x / hp);
  }
  console.log(`d${D}@${AT} boost ${BO} set[${opt('set', '')}] dup ${opt('dup', '0')} drop ${DROP} | ${n} trận: sim thắng ${win} (${Math.round(win / n * 100)}%) · prod thắng ${real} (${Math.round(real / n * 100)}%) · khớp từng trận ${agree}/${n} · phá TB ${Math.round(pct / n * 100)}%`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
