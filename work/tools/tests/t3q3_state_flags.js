// T3q35 / T3q3 regression (in-process): hạn tự huỷ + xoá cờ ở MỌI đường thoát cho từng cờ trạng thái tạm
// trong server/live_state.js. Test này chạy thẳng module (không cần chờ 30 phút): hạn tự huỷ được kiểm
// bằng cách gọi sweep() với mốc thời gian tương lai, đúng cái mà index.js gọi mỗi phút và mỗi lần Login.
// Phía người chơi (WS) do tools/state_audit.js và tests/t3q3_state_exit.js phủ.
const path = require("path");
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;
const LIVE = require(path.join(SERVER, "live_state"));
const FIGHT = require(path.join(SERVER, "fight_session"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

// Một nhân vật giả (đủ field cho live_state): player.id + misc.
function fakeState(id) {
  const st = S.makeState();
  st.player = Object.assign({}, st.player, { id: id });
  return st;
}

// ---- 1. catalog: mỗi cờ có TTL + hàm xoá ----
const catalog = LIVE.catalog();
check(catalog.length >= 4, "live_state khai báo " + catalog.length + " cờ trạng thái tạm");
for (const f of catalog) {
  check(f.ttlMs > 0, "cờ " + f.key + ": có hạn tự huỷ " + Math.round(f.ttlMs / 1000) + " s");
  check(f.hasClear && f.hasExpiry, "cờ " + f.key + ": có hàm xoá + điều kiện hết hạn");
}

// ---- 2. phiên trận: xoá khi rớt mạng, hết hạn theo TTL, và mỗi người chơi chỉ 1 trận đang mở ----
const A = 900001, B = 900002;
const sA = FIGHT.issue(A, "chapter", { chapterId: 50011 });
const sB = FIGHT.issue(B, "chapter", { chapterId: 50011 });
check(!!FIGHT.take(B, sA, "chapter") === false, "phiên của A không dùng được cho B");
check(FIGHT.expire(A, Date.now() + FIGHT.TTL_MS + 1000) === 1, "phiên quá TTL bị expire() xoá");
check(FIGHT.take(A, sA, "chapter") === null, "phiên A đã hết hạn không kết thúc được nữa");
// Mở trận thứ hai của cùng người chơi: phiên cũ (khác loại) cũng mất -> chỉ một trận đang mở.
const sTower = FIGHT.issue(A, "tower", {});
const sChapter = FIGHT.issue(A, "chapter", { chapterId: 50011 });
check(FIGHT.take(A, sTower, "tower") === null, "mở trận mới thì phiên trận CŨ của cùng người chơi bị bỏ");
check(FIGHT.take(A, sChapter, "chapter") !== null, "trận vừa mở vẫn kết thúc được");
FIGHT.clearFor(A); FIGHT.clearFor(B);

// ---- 3. phòng raid: xoá khi rớt mạng, hết hạn theo TTL ----
const st1 = fakeState(A);
st1.misc.raid = { keyCount: 10, room: { raidId: 1, code: "123456", at: Math.floor(Date.now() / 1000) } };
LIVE.clearFor(st1);
check(st1.misc.raid.room === null, "clearFor xoá phòng raid (đường thoát: rớt mạng / đăng nhập lại)");
st1.misc.raid.room = { raidId: 2, code: "654321", at: Math.floor(Date.now() / 1000) };
LIVE.sweep(st1, Date.now() + LIVE.TTL.RAID_ROOM + 1000);
check(st1.misc.raid.room === null, "phòng raid quá TTL bị sweep xoá (không chặn RaidCreate mãi)");

// ---- 4. mỏ đang khai thác: quá hạn thu hoạch thì bỏ ----
const st2 = fakeState(A);
const now = Math.floor(Date.now() / 1000);
st2.misc.treasures = [
  { id: 1, plunder_time: now - 100 },
  { id: 2, plunder_time: now + 3600 },
];
LIVE.sweep(st2, Date.now() + (LIVE.TTL.MINE / 1000 + 200) * 1000);
check(st2.misc.treasures.length === 1 && st2.misc.treasures[0].id === 2,
  "mỏ quá hạn bị dọn, mỏ còn hạn giữ nguyên (" + st2.misc.treasures.length + " mỏ)");

// ---- 5. CD đấu trường: chỉ hết khi mốc BẮT ĐẦU + 600 s đã qua ----
// `misc.chargesCd` giữ mốc BẮT ĐẦU (live_state.cdLeft = mốc + FIGHT_CD_SEC − now; PkView.TIME_COLD =
// 600) nên "mốc đã ở quá khứ" KHÔNG phải "hết chờ" — mốc vừa đặt LUÔN ở quá khứ. Bản cũ của test này
// kiểm `now − 60` rồi đòi hạ về 0, tức mã hoá đúng luật lỗi đã làm nhịp phút xoá mất thời gian chờ
// (#120: PkView còn đếm ngược mà nút "Làm mới" báo "không có thời gian chờ nào để xoá").
const st3 = fakeState(A);
const cdNow = Math.floor(Date.now() / 1000);
st3.misc.chargesCd = { arena: cdNow - 601, dark: cdNow - 60 };
LIVE.sweep(st3, Date.now());
check(st3.misc.chargesCd.arena === 0, "CD đấu trường ĐÃ hết (mốc + 600 s đã qua) bị hạ về 0");
check(st3.misc.chargesCd.dark === cdNow - 60,
  "CD còn hạn (vừa đặt 60 s) KHÔNG bị sweep xoá — nhịp phút không được quên thời gian chờ (#120)");
check(LIVE.cdLeft(st3, "dark") === LIVE.FIGHT_CD_SEC.dark - 60,
  "còn chờ đúng " + (LIVE.FIGHT_CD_SEC.dark - 60) + " s sau khi sweep");

// ---- 6. tiến độ bền không bị xoá khi rớt mạng ----
const st4 = fakeState(A);
st4.misc.fightProgress = { 1: { 50011: 3 } };
st4.misc.tower = { cur_layer: 7, opened: {} };
st4.misc.task = { id: 1, done: { 1: 1 } };
st4.misc.raid = { keyCount: 4, room: null };
LIVE.clearFor(st4);
check(st4.misc.fightProgress[1][50011] === 3, "số sao ải đã qua KHÔNG bị xoá khi rớt mạng");
check(st4.misc.tower.cur_layer === 7, "tầng tháp đã qua KHÔNG bị xoá khi rớt mạng");
check(st4.misc.task.done[1] === 1, "nhiệm vụ đã làm KHÔNG bị xoá khi rớt mạng");
check(st4.misc.raid.keyCount === 4, "chìa khoá raid (tiến độ) KHÔNG bị xoá khi rớt mạng");

console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
process.exit(fails ? 1 : 0);
