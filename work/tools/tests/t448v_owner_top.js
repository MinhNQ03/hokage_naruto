// J448v: chủ server (DimSum) đứng TRÊN bot ở Giới Hạn / Lôi Đài ⇒ bot đấm chủ 2–3 trận/ngày/chế độ, mỗi trận THUA đổi sang
// đội nghiên cứu kế tiếp; hết lượt đấm chủ ⇒ thôi (không đấm mãi). Không cần DB/engine. node work/tools/tests/t448v_owner_top.js
const fs = require('fs'), os = require('os'), Module = require('module'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't448v-'));
process.env.BOTS_STATE_DIR = dir;
const file = path.join(__dirname, '../../server/bots/runner.js');
const src = fs.readFileSync(file, 'utf8');
const accFile = () => require('fs').readdirSync(dir).map((f) => path.join(dir, f)).find((f) => /acc/.test(f));
const m = new Module(file); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
m._compile(src.replace(/sleep\(rnd\(\d+e3, \d+e3\)\)/g, '0') + `
async function limitedTarget(){return 0}
async function limitedRankGoal(){return 2}
async function darkRankGoal(){return 2}
async function darkOn(){return true}
async function top5Goal(k, r, g){return 1}
async function ownerDef(){return [{hero_id:1}]}
async function researchTeams(){return [{ids:[1,2,3,4,5],win:2},{ids:[6,7,8,9,10],win:1},{ids:[11,12,13,14,15],win:0}]}
async function researchDark(){return [{teams:[[1],[2],[3]],wins:2},{teams:[[4],[5],[6]],wins:1},{teams:[[7],[8],[9]],wins:1}]}
module.exports.__t = { limitedArena, darkArena, saveAccounts, ownerLeft };`, file);
const T = m.exports.__t;
T.saveAccounts({ b2: {}, b1: {} });
let ok = true; const check = (c, msg) => { ok = ok && c; console.log(c ? 'PASS' : 'FAIL', msg); };
(async () => {
  // ---- Giới Hạn: bot hạng 7, DimSum (#189) hạng 3; trận với chủ: thua, thua, (thắng)
  const lineups = [], vsOwn = [];
  let info = { day: 1, revision: 1, fightCount: 0, freeFights: 5, dailyFights: 10, buyAvailable: false, rank: { rank: 7, fight_value: 1000 }, attack: [1], defense: [1], heroIds: [1, 2, 3] };
  const callL = async (cmd, a) => {
    if (cmd === 'LimitedArenaInfo') return { data: info };
    if (cmd === 'LimitedArenaLineup') { if (a[0] === 'attack') lineups.push(a[1]); return { data: info }; }
    if (cmd === 'LimitedArenaOpponents') return { data: { fighters: [{ fighter_id: 189, player_name: 'DimSum', rank: 3, fight_value: 5000 }, { fighter_id: 50, rank: 5, fight_value: 900 }] } };
    if (cmd === 'LimitedArenaFight') { info = { ...info, fightCount: info.fightCount + 1 }; if (a[0] === 189) vsOwn.push(1); return { data: { isWin: 0 } }; }
    return { data: {} };
  };
  await T.limitedArena(callL, { key: 'b2', buy: false, climb: true }, {}, { myPow: 1000, charId: 900 }, {}, () => info.fightCount < 5, new Set([189]));
  check(vsOwn.length === 2, `Giới Hạn: b2 đấm DimSum đúng 2 trận/ngày (được ${vsOwn.length})`);
  check(lineups.length >= 2 && lineups[0] !== lineups[1], `Giới Hạn: thua ⇒ đổi đội (${lineups.slice(0, 2).join(' → ')})`);
  check(T.ownerLeft({ key: 'b2' }, 'lim') === 0, 'Giới Hạn: hết lượt đấm chủ hôm nay');
  // ---- Lôi Đài: b1 hạng 2, DimSum hạng 1; thua 3 trận (b1 want 3)
  const darkSets = []; let dInfo = { rank: { rank: 2, fight_value: 3000, atk_heros_1: '[1]' }, fightCount: 0 }, dOwn = 0;
  const callD = async (cmd, a) => {
    if (cmd === 'DarkArenaInfo') return { data: dInfo };
    if (cmd === 'SetDarkArenaLineup') { darkSets.push(a.slice(1).join('|')); return { data: {} }; }
    if (cmd === 'MatcDarkhFighters') return { data: { 1: { player_id: 189, player_name: 'DimSum', rank: 1, fight_value: 9000 }, 2: { player_id: 60, rank: 3, fight_value: 100 } } };
    if (cmd === 'DarkArenaFight') { dInfo = { ...dInfo, fightCount: dInfo.fightCount + 1 }; if (a[0] === 189) dOwn++; return { data: {} }; }
    return { data: {} };
  };
  const heroes = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, { hero_id: i + 1, lv: 50 }]));
  await T.darkArena(callD, { key: 'b1', buy: false, climb: true }, { charId: 901 }, { myPow: 3000 }, heroes, new Set([189]), () => dInfo.fightCount < 5);
  const want = 2 + ('b1'.charCodeAt(1) % 2);
  check(dOwn === want, `Lôi Đài: b1 đấm DimSum ${want} trận dù mô phỏng chưa chắc thắng (được ${dOwn})`);
  check(new Set(darkSets).size === dOwn, `Lôi Đài: mỗi trận thua một cách xếp khác (${darkSets.length} lần đặt, ${new Set(darkSets).size} khác nhau)`);
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('LỖI', e.stack); process.exit(1); });
