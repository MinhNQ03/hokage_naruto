// T11a — Học viện: vòng đời khoá huấn luyện (#54, #55, #56).
//
// Người chơi thấy: màn Học viện luôn có sẵn 5 khoá, đồng hồ trên thẻ không bao giờ về 0 và khoá
// không bao giờ biến mất; học xong thì khoá kế không theo trọng số `adv_weight` của config.
// Luật (work/docs/game_spec/hoc_vien.md mục 1, 2, 5):
//  1. Ô 1 luôn có khoá cơ bản 1101 và KHÔNG có đếm ngược (TrainView.js:54 ép school_expire_time = -1).
//     Ô 2..5 chỉ hiện khi id > 0 và hạn của chúng = `school.disappear_time` (giây, 0 = không hết hạn).
//  2. Hết hạn ⇒ khoá biến mất khỏi ô (client chỉ đếm ngược rồi gửi lại PlayerSchoolInfo,
//     TrainItemRender.js:137-150).
//  3. Khoá kế xuất hiện ở ô KẾ TIẾP (SchoolRewardView.js:70-77 đòi index khoá mới LỚN HƠN ô vừa học),
//     các ô cao hơn bị xoá.
//  4. Chọn khoá kế theo TRỌNG SỐ `adv_weight`, không chia đều (ConfigSchool.js:12-13; 1101 → 30/10/10).
//  5. "Tăng cấp ngay" (SchoolSweep) chỉ dùng được khi `quick_complete_stone` > 0 (client ẩn nút,
//     TrainItemRender.js:109-115) — khoá 11xx-13xx phải bị từ chối, không được hoàn thành miễn phí.
// Chạy: MOCK_PORT=8941 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j41,public" node work/tools/tests/t11_school.js
const path = require("path");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const S = require(path.join(__dirname, "../../server/state"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const schoolById = {};
for (const r of CONF.school) schoolById[Number(r.id)] = r;
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
S.attr.gold = 100000000;
const NOW = () => Math.floor(Date.now() / 1000);
const slots = () => [1, 2, 3, 4, 5].map((i) => Number(S.misc.school["school_" + i]) || 0);

// ---- #54: ô khoá + hạn + hết hạn ----
S.misc.school = { school_1: 1101 };
let info = handlers.PlayerSchoolInfo([]).playerSchool;
check(Number(info.school_1) === 1101 && [2, 3, 4, 5].every((i) => !Number(info["school_" + i])),
  "#54 tài khoản mới: ô 1 = khoá cơ bản 1101, ô 2..5 trống (trước: 5 khoá gán cứng " + [1101, 1201, 1301, 1401, 1501].join("/") + ")");

const done = handlers.CompleteSchoolWithoutFight([1]);
check(!(done && done.error), "#54 học xong khoá ô 1: " + JSON.stringify(done && done.error || "ok"));
check(slots()[0] === 1101 && slots()[1] > 0 && slots().slice(2).every((x) => !x),
  "#54 khoá kế sang đúng ô 2 (" + slots().join("/") + "), ô 1 vẫn giữ khoá cơ bản");
const nextId = slots()[1];
const nextCfg = schoolById[nextId] || {};
const left = Number(done.playerSchool.school_2_expire_time) - NOW();
check(left > 0 && left <= (Number(nextCfg.disappear_time) || 0),
  "#54 hạn khoá ô 2 = school.disappear_time của " + nextId + " (" + nextCfg.disappear_time + " s): còn " + left + " s (trước: 7200 cố định)");
check(!done.playerSchool.school_1_expire_time,
  "#54 ô 1 không có hạn (client ép đếm ngược -1)");

// Hết hạn ⇒ biến mất khỏi danh sách trả về.
S.misc.school.school_2_expire_time = NOW() - 1;
info = handlers.PlayerSchoolInfo([]).playerSchool;
check(!Number(info.school_2) && !Number(info.school_2_expire_time),
  "#54 khoá quá hạn bị xoá khỏi ô 2 (còn " + JSON.stringify(info) + ")");
check(Number(info.school_1) === 1101, "#54 ô 1 vẫn còn khoá cơ bản sau khi ô 2 hết hạn");

// Khoá không có disappear_time (0) thì không có hạn ⇒ không bị xoá.
S.misc.school = { school_1: 1101, school_2: 1203, school_2_expire_time: NOW() - 999 };
info = handlers.PlayerSchoolInfo([]).playerSchool;
check(!Number(info.school_2),
  "#54 ô có hạn đã qua bị xoá (handler chỉ xoá theo mốc thời gian)");

// ---- #55: chọn khoá kế theo adv_weight (không chia đều) ----
// 1101 -> 1201 (w30) / 1202 (w10) / 1203 (w10): chia đều cho ~33% mỗi khoá, theo trọng số 1201 ~60%.
// Lệch quá 8 điểm % ở bất kỳ khoá nào = còn chia đều.
const cfg1101 = schoolById[1101];
const advIds = String(cfg1101.adv_id).split(";").map(Number);
const advW = String(cfg1101.adv_weight).split(";").map(Number);
const totalW = advW.reduce((a, b) => a + b, 0);
const RUNS = 600;
const count = {};
for (let i = 0; i < RUNS; i++) {
  S.misc.school = { school_1: 1101 };
  handlers.CompleteSchoolWithoutFight([1]);
  const id = slots()[1];
  count[id] = (count[id] || 0) + 1;
}
const share = (id) => (count[id] || 0) / RUNS;
const expect = (i) => advW[i] / totalW;
const off = advIds.filter((id, i) => Math.abs(share(id) - expect(i)) > 0.08);
check(off.length === 0,
  "#55 " + RUNS + " lượt khoá 1101: " + advIds.map((id, i) => id + " " + (share(id) * 100).toFixed(0) + "%/" + (expect(i) * 100).toFixed(0) + "%").join(", ") +
  (off.length ? " — lệch quá 8%: " + off.join(",") : " (bốc theo adv_weight, trước là chia đều)"));

// ---- #56: "Tăng cấp ngay" (SchoolSweep) chỉ khi quick_complete_stone > 0 ----
// Client ẩn hẳn nút khi quick_complete_stone = 0 (TrainItemRender.js:109-115) ⇒ lệnh đó phải bị từ
// chối, không phải hoàn thành khoá miễn phí kèm 2 món rơi.
S.misc.school = { school_1: 1101 };
const stone0 = S.attr.stone;
const bag0 = JSON.stringify(S.items);
const sweep = handlers.SchoolSweep([1]);
check(!!(sweep && sweep.error) && S.attr.stone === stone0 && JSON.stringify(S.items) === bag0,
  "#56 SchoolSweep khoá 1101 (quick_complete_stone=0) bị từ chối, KC + túi không đổi: " + JSON.stringify((sweep && sweep.error) || sweep).slice(0, 90));
const rich = CONF.school.filter((c) => Number(c.quick_complete_stone) > 0);
if (rich.length) {
  const cfg = rich[0];
  S.misc.school = { school_1: 1101, school_2: Number(cfg.id), school_2_expire_time: NOW() + Number(cfg.disappear_time) };
  const before = S.attr.stone;
  const okSweep = handlers.SchoolSweep([2]);
  check(!(okSweep && okSweep.error) && S.attr.stone === before - Number(cfg.quick_complete_stone),
    "#56 SchoolSweep khoá " + cfg.id + " (quick_complete_stone=" + cfg.quick_complete_stone + ") vẫn chạy, trừ đúng KC " + before + "→" + S.attr.stone);
}

console.log(fails ? "T11a school: " + fails + " FAIL" : "T11a school: PASS (0 FAIL)");
process.exit(fails ? 1 : 0);
