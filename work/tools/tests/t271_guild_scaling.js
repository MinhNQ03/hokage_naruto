#!/usr/bin/env node
'use strict';
// T271 (16/11, người dùng): (1) phí quyên góp Phát triển bang tăng theo CẤP BANG — cấp 7: 10k KC / 10tr vàng,
// cấp 8: 15k / 15tr, cấp 9: 25k / 25tr, cấp 10: x2 cấp 9; (2) kỹ năng bang Sinh lực/Công/Thủ phải cộng THẬT vào
// chỉ số ninja (trước chỉ hiện chữ "+X%" ở UnionView.js:744, không chỗ nào cộng ⇒ PvE/PvP không ăn).
// Chạy trong tiến trình (như delta_audit: tạo bang thật qua guild_store.create), không cần mock.
// Usage: node work/tools/tests/t271_guild_scaling.js     exit 0 = xanh
const path = require('path');
const SERVER = path.join(__dirname, '../../server');
const S = require(path.join(SERVER, 'state'));
const G = require(path.join(SERVER, 'guild_store'));
const T = require(path.join(SERVER, 'tunables'));
const SNAP = require(path.join(SERVER, 'hero_snapshot'));
const H = require(path.join(SERVER, 'handlers/zz_guild'));
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };

G.bag().guilds = {};
S.attr.team_lv = 30;
S.setPlayerId(9271);
const g = G.create('T271Bang', 20806);

// ---- (1) phí theo cấp bang ----
const want = { 1: [5000000, 5000], 6: [5000000, 5000], 7: [10000000, 10000], 8: [15000000, 15000], 9: [25000000, 25000], 10: [50000000, 50000] };
for (const lv of Object.keys(want)) {
  g.level = Number(lv);
  ok(G.donateCost('gold', g) === want[lv][0] && G.donateCost('diamond', g) === want[lv][1],
    'phí quyên góp bang cấp ' + lv + ' = ' + want[lv][0] + ' vàng / ' + want[lv][1] + ' KC (thực: ' + G.donateCost('gold', g) + ' / ' + G.donateCost('diamond', g) + ')');
}
g.level = 7;
const view = G.growthView(g);
ok(view.donations.gold.cost === 10000000 && view.donations.diamond.cost === 10000, 'màn Phát triển bang (growthView) hiện đúng phí cấp 7');
// Quyên góp thật qua handler: trừ đúng 10.000 KC ở bang cấp 7.
S.attr.stone = 20000; S.attr.gold = 0;
delete S.misc.guild;
H.GuildDonate(['diamond']);
ok(Number(S.attr.stone) === 10000, 'GuildDonate KC ở bang cấp 7 trừ đúng 10.000 KC (còn ' + S.attr.stone + ')');
const r = H.GuildDonate(['gold']);
ok(r && (r.error || (r.data && r.data.error) || r.code) !== undefined || Number(S.attr.gold) === 0, 'GuildDonate vàng khi không đủ 10tr vàng bị từ chối, không trừ');

// ---- (2) kỹ năng bang cộng thật vào chỉ số ----
const heroId = Number(Object.keys(S.heroes)[0]) || 10020;
if (!S.heroes[heroId]) S.heroes[heroId] = S.newHero(heroId, 30, 3);
const base = S.withFriendship(Object.assign({}, S.refreshStats(S.heroes[heroId])), S.getState());
const raw = Object.assign({}, S.refreshStats(S.heroes[heroId]));
for (const s of g.skills) s.level = { hp: 5, attack: 3, defense: 4 }[s.key];
const got = S.withFriendship(Object.assign({}, S.refreshStats(S.heroes[heroId])), S.getState());
const per = T.get('guild.skill_pct_per_level');
const exp = (k, pct) => Number(base[k]) + Math.floor(Number(raw[k]) * pct * per / 100);
ok(got.hp === exp('hp', 5), 'Sinh lực cấp 5 ⇒ HP +5% (' + base.hp + ' ⇒ ' + got.hp + ', kỳ vọng ' + exp('hp', 5) + ')');
ok(got.atk === exp('atk', 3) && got.mp === exp('mp', 3), 'Công cấp 3 ⇒ công vật lý + chakra +3% (' + got.atk + '/' + got.mp + ')');
ok(got.def === exp('def', 4) && got.mp_def === exp('mp_def', 4), 'Thủ cấp 4 ⇒ thủ vật lý + chakra +4% (' + got.def + '/' + got.mp_def + ')');
ok(Number(S.heroes[heroId].hp) === Number(raw.hp), 'bản ghi ninja (DB) giữ chỉ số gốc — chỉ cộng ở đầu ra');
ok(G.growthView(g).skills.find((s) => s.key === 'hp').percent === 5 * per, 'chữ "+X%" ở màn bang = đúng % đang cộng');
// PvP: ảnh đối thủ dùng bang của CHÍNH chủ ninja.
const snap = SNAP.snapshotTeam([S.heroes[heroId]], [], S.getState())[0];
ok(snap && Number(snap.hp) === got.hp, 'ảnh đối thủ PvP (snapshotTeam) mang chỉ số đã cộng kỹ năng bang (' + (snap && snap.hp) + ')');
// Người KHÔNG ở bang không được cộng.
const other = S.makeState(); other.player.id = 9999; other.heroes = { [heroId]: S.newHero(heroId, 30, 3) };
const o1 = S.withFriendship(Object.assign({}, S.refreshStats(other.heroes[heroId])), other);
const o0 = Object.assign({}, S.refreshStats(other.heroes[heroId]));
ok(Number(o1.hp) === Number(S.withFriendship(o0, other).hp) && S.guildBonus(other).hp === 0, 'người ngoài bang: không cộng kỹ năng bang');
// Đổi kỹ năng ⇒ chữ ký đổi ⇒ server đẩy lại Hero cho client (PvE dùng chỉ số client nhận).
const sig1 = S.friendshipSignature(S.getState());
g.skills.find((s) => s.key === 'hp').level = 6;
ok(S.friendshipSignature(S.getState()) !== sig1, 'nâng kỹ năng bang làm đổi chữ ký ⇒ đẩy lại Hero');
// Đối chứng âm: tắt % mỗi cấp ⇒ chỉ số về như không có bang.
const orig = T.get; T.get = (k) => (k === 'guild.skill_pct_per_level' ? 0 : orig(k));
const off = S.withFriendship(Object.assign({}, S.refreshStats(S.heroes[heroId])), S.getState());
T.get = orig;
ok(off.hp === base.hp, 'đối chứng: guild.skill_pct_per_level = 0 ⇒ HP về giá trị không cộng (' + off.hp + ')');

console.log('T271 ' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
