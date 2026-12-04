// J475: Boss Guild — Hiệu triệu 2 lần/ngày khi boss từ bậc 10, lần 2 cách lúc bắt đầu lần 1 ≥ 4 giờ; dưới bậc 10 vẫn 1 lần.
// Gọi thẳng guild_boss.rally()/info() trong tiến trình, đồng hồ giả bằng Date.now.   node work/tools/tests/t475_gboss_rally2.js
const path = require("path"), SV = path.join(__dirname, "../../server");
const S = require(SV + "/state"), G = require(SV + "/guild_store"), CHAT = require(SV + "/chat_store"), GB = require(SV + "/guild_boss");
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
const real = Date.now; let T0 = new Date(2026, 11, 7, 9, 0, 0).getTime(); let now = T0;   // thứ Hai 07/12 09:00 (giờ máy = VN)
Date.now = () => now;
const at = (h, m) => { now = new Date(2026, 11, 7, h, m || 0, 0).getTime(); };
const guild = { id: 9, level: 10, members: { 1: { role: G.ROLE.BOSS, joined_at: 0 }, 2: { role: 0, joined_at: 0 } } };
let me = { member: guild.members[1], guild };
G.myEntry = () => me; G.save = () => {}; CHAT.say = () => ({ chat: null });
const st = { heroes: {}, items: {}, attr: {}, misc: {}, player: { id: 1 }, server_id: 1 };
S.getState = () => st; S.currentPlayerId = () => 1;
const err = (r) => (r && (r.fail || r.error || r.msg || r.message)) ? JSON.stringify(r) : "";
const info = () => GB.info();
const rally = () => GB.rally();
const isErr = (r) => !(r && r.rally_until);

// --- bậc 3: 1 lần/ngày như cũ
at(9); GB.sync(guild); guild.boss.tier = 3;
let i = info(); ok(i.can_rally === true && i.rally_max === 1 && i.rally_used === 0, "bậc 3: còn 1 lượt");
let r = rally(); ok(!isErr(r) && r.rally_used === 1, "bậc 3: hiệu triệu lần 1 được");
at(14); r = rally(); ok(isErr(r) && /mai hiệu triệu tiếp/.test(JSON.stringify(r)) && /bậc 10/.test(JSON.stringify(r)), "bậc 3: lần 2 bị chặn, báo từ bậc 10 được 2 lần");
ok(info().can_rally === false, "bậc 3: hết lượt ⇒ can_rally false");

// --- bậc 3 → lên 10 trong ngày: được lần 2 (đã quá 4 giờ kể từ 09:00)
guild.boss.tier = 10; i = info();
ok(i.rally_max === 2 && i.can_rally === true && i.rally_next_at <= Math.floor(now / 1000), "lên bậc 10 trong ngày: mở lần 2");
r = rally(); ok(!isErr(r) && r.rally_used === 2, "bậc 10: lần 2 lúc 14:00 được");
at(20); r = rally(); ok(isErr(r) && /đủ 2 lần/.test(JSON.stringify(r)), "bậc 10: lần 3 bị chặn");

// --- ngày mới, bậc 12: giãn cách 4 giờ
now = new Date(2026, 11, 8, 19, 0, 0).getTime(); guild.boss.tier = 12;
i = info(); ok(i.rally_used === 0 && i.rally_max === 2 && i.can_rally, "ngày mới: lượt làm mới");
r = rally(); ok(!isErr(r), "19:00 lần 1");
now += 30 * 60e3; r = rally(); ok(isErr(r) && /đang mở/.test(JSON.stringify(r)), "19:30 lần 1 còn hiệu lực ⇒ chặn");
now += 60 * 60e3; i = info(); r = rally();
ok(isErr(r) && /mở lúc 23:00/.test(JSON.stringify(r)) && /2 giờ 30 phút/.test(JSON.stringify(r)), "20:30 chưa đủ 4 giờ ⇒ báo mở lúc 23:00, còn 2 giờ 30 phút: " + JSON.stringify(r).slice(0, 160));
ok(i.can_rally === true && i.rally_next_at === Math.floor(new Date(2026, 11, 8, 23, 0, 0).getTime() / 1000), "info: rally_next_at = 23:00, nút vẫn bấm được (client cũ thấy lời báo giờ)");
now = new Date(2026, 11, 8, 23, 0, 0).getTime(); r = rally(); ok(!isErr(r) && r.rally_used === 2, "23:00 lần 2 được");
ok(Math.abs(info().mul - (1 + info().armor + 0.2)) < 1e-9, "đang hiệu triệu ⇒ hệ số +0.20");

// --- bản ghi cũ (chưa có n/at) đã hiệu triệu hôm nay lúc 08:00
now = new Date(2026, 11, 9, 10, 0, 0).getTime(); GB.sync(guild); guild.boss.tier = 11;
guild.boss.rally = { day: guild.boss.day, until: Math.floor(new Date(2026, 11, 9, 9, 0, 0).getTime() / 1000), by: 1 };
i = info(); ok(i.rally_used === 1 && i.rally_next_at === Math.floor(new Date(2026, 11, 9, 12, 0, 0).getTime() / 1000), "bản ghi cũ: tính lần 1 bắt đầu 08:00 ⇒ lần 2 mở 12:00");

// --- Thành viên thường
me = { member: guild.members[2], guild }; r = rally(); ok(isErr(r) && /Bang chủ/.test(JSON.stringify(r)), "thành viên thường không hiệu triệu được");
ok(info().can_rally === false, "thành viên thường: can_rally false");

// --- J475c quà phát bản 04/12: bang ĐÃ hiệu triệu hôm 04/12 được +1 lượt (bản ghi cũ y Dead God prod: hiệu triệu 11:37)
me = { member: guild.members[1], guild };
const g2 = { id: 10, level: 10, members: { 1: { role: G.ROLE.BOSS, joined_at: 0 } } };
const g3 = { id: 11, level: 10, members: { 1: { role: G.ROLE.BOSS, joined_at: 0 } } };
const g4 = { id: 12, level: 10, members: { 1: { role: G.ROLE.BOSS, joined_at: 0 } } };
now = new Date(2026, 11, 4, 13, 0, 0).getTime();
for (const g of [g2, g3, g4]) GB.sync(g);
g2.boss.tier = 12; g2.boss.rally = { by: 25, day: "2026-12-04", until: Math.floor(new Date(2026, 11, 4, 12, 37, 35).getTime() / 1000) };
g3.boss.tier = 7;  g3.boss.rally = { by: 1, day: "2026-12-04", until: Math.floor(new Date(2026, 11, 4, 9, 0, 0).getTime() / 1000) };
g4.boss.tier = 7;  g4.boss.rally = { by: 1, day: "2026-12-03", until: Math.floor(new Date(2026, 11, 3, 21, 0, 0).getTime() / 1000) };
me = { member: g2.members[1], guild: g2 }; i = info();
ok(i.rally_used === 1 && i.rally_max === 3 && i.rally_next_at === Math.floor(new Date(2026, 11, 4, 15, 37, 35).getTime() / 1000) && i.can_rally, "Dead God (bậc 12, đã HT 11:37): 2 lượt bậc cao + 1 quà = 3, lần 2 mở 15:37");
r = rally(); ok(isErr(r) && /mở lúc 15:37/.test(JSON.stringify(r)), "13:00 chưa đủ 4 giờ ⇒ báo mở lúc 15:37");
now = new Date(2026, 11, 4, 15, 40, 0).getTime(); r = rally(); ok(!isErr(r) && r.rally_used === 2 && r.rally_max === 3, "15:40 lần 2 được, vẫn còn quà (max 3)");
now = new Date(2026, 11, 4, 19, 50, 0).getTime(); r = rally(); ok(!isErr(r) && r.rally_used === 3, "19:50 lần 3 (quà) được");
now = new Date(2026, 11, 4, 23, 59, 0).getTime(); r = rally(); ok(isErr(r) && /đủ 3 lần/.test(JSON.stringify(r)), "lần 4 bị chặn");
now = new Date(2026, 11, 4, 13, 0, 0).getTime();
me = { member: g3.members[1], guild: g3 }; i = info(); ok(i.rally_used === 1 && i.rally_max === 2 && i.can_rally, "bang bậc 7 đã HT hôm nay: 1 + quà 1 = 2 lượt");
me = { member: g4.members[1], guild: g4 }; i = info(); ok(i.rally_used === 0 && i.rally_max === 1, "bang HT hôm qua: KHÔNG có quà (1 lượt như thường)");
r = rally(); i = info(); ok(!isErr(r) && i.rally_max === 1 && !i.can_rally, "bang HT hôm qua hiệu triệu hôm nay ⇒ vẫn không có quà");
me = { member: g3.members[1], guild: g3 }; for (let k = 0; k < 5; k++) info(); ok(info().rally_max === 2, "gọi info nhiều lần (như khởi động lại) không cộng thêm quà");
now = new Date(2026, 11, 5, 10, 0, 0).getTime(); GB.sync(g3); i = info(); ok(i.rally_used === 0 && i.rally_max === 1, "05/12: hết quà, bậc 7 về 1 lượt");
me = { member: g2.members[1], guild: g2 }; GB.sync(g2); i = info(); ok(i.rally_max === 2, "05/12: Dead God bậc 12 về 2 lượt");
me = { member: guild.members[2], guild };

// --- rules có tham số mới
const R = info().rules; ok(R.rally_hi_tier === 10 && R.rally_hi_daily === 2 && R.rally_gap_h === 4, "rules: rally_hi_tier 10 / hi_daily 2 / gap 4h");
Date.now = real;
console.log(fail ? "FAIL " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
