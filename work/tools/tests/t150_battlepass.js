// T150 — Battle Pass v2 (người dùng chốt 12/11). Ba lỗi người chơi thấy:
//   (1) màn "Hành trình Nhẫn Giả" chỉ có 2 dòng nhiệm vụ TĨNH, không có progress/target nên không bao
//       giờ xong được (client/src/MainScene.js:3277-3305 đọc m.xp / m.progress / m.target);
//   (2) bấm "Cao cấp" mở được premium dù KHÔNG có Thẻ tháng vàng;
//   (3) mỗi lượt nhận +500 EXP là MIỄN PHÍ (không trừ KC) và không giới hạn theo ngày.
//
// Cách kiểm: gọi THẲNG handler trên state thật trong tiến trình (S.makeState + S.setState), nên thấy
// đúng gói tin mà client nhận; mọi con số kỳ vọng lấy từ bảng người dùng chốt (test này là bản dịch
// của bảng đó, không đọc lại code server). Bộ đếm nhiệm vụ ngày đi qua ĐÚNG hook mà index.js gọi sau
// mỗi lệnh thành công (`SIDE.advance({cmd})`), không sửa tay `dailyProgress`.
//
// Chạy: MOCK_PORT=9150 PGDATABASE=ninja_test node work/tools/tests/t150_battlepass.js
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase(); // luật: test/tool chỉ dùng DB *_test
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const SIDE = require(path.join(SERVER, "side_effects"));
const BP = require(path.join(SERVER, "battlepass_state"));
const HANDLERS = require(path.join(SERVER, "rpc_handlers")).loadHandlers();

const NOW = () => Math.floor(Date.now() / 1000);
const DAY = 86400;
const HC = 10050; // Huân Chương
let pass = 0, fail = 0;
function check(ok, name, detail) {
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (ok) pass += 1; else fail += 1;
}
const info = () => HANDLERS.BattlePassInfo([]);
const claim = (tier, track) => HANDLERS.BattlePassClaim([tier, track]);
const redeem = (kind) => HANDLERS.BattlePassRedeem([kind]);
const bpOf = () => BP.stateOf(S.getState());
const snap = () => ({ gold: S.attr.gold, stone: S.attr.stone, hc: S.items[HC] || 0 });

// State mới như nhân vật vừa tạo, có KC để mua lượt EXP.
function fresh(stone) {
  const st = S.makeState();
  st.attr.gold = 0;
  st.attr.stone = stone === undefined ? 10000 : stone;
  st.items[HC] = 0;
  st.misc.cards = {};
  S.setState(st);
  return st;
}

// ============================================================ A. Bảng 30 dòng thưởng + hình dạng gói tin
fresh();
const d0 = info();
check(Array.isArray(d0.tiers) && d0.tiers.length === 30, "A1: gói tin có 30 cấp thưởng", "tiers=" + (d0.tiers || []).length);
let badTier = "";
for (let lv = 1; lv <= 30; lv += 1) {
  const row = d0.tiers[lv - 1] || {};
  const free = lv % 5 === 0 ? { type: 4, item_id: 0, amount: 500 }
    : (lv % 2 ? { type: 3, item_id: 0, amount: 100000 * lv } : { type: 1, item_id: HC, amount: 3 });
  const premium = lv % 10 === 0 ? { type: 4, item_id: 0, amount: 2000 }
    : (lv % 2 ? { type: 4, item_id: 0, amount: 300 } : { type: 1, item_id: HC, amount: 10 });
  for (const k of ["free", "premium"]) {
    const got = row[k] || {}, want = k === "free" ? free : premium;
    if (Number(got.type) !== want.type || Number(got.item_id) !== want.item_id || Number(got.amount) !== want.amount) {
      badTier = "cấp " + lv + " " + k + " được " + JSON.stringify(got) + " cần " + JSON.stringify(want);
    }
  }
}
check(!badTier, "A2: 30 × 2 dòng thưởng đúng bảng chốt (free: 500KC/%5, vàng 100k×cấp, HC×3; premium: 2000KC/%10, 300KC lẻ, HC×10)", badTier);
check(d0.missions.length === 10, "A3: 10 nhiệm vụ ngày", "có " + d0.missions.length);
const sumXp = d0.missions.reduce((a, m) => a + Number(m.xp), 0);
check(sumXp === 580, "A4: tổng XP nhiệm vụ ngày = 580", "tổng " + sumXp);
const missBad = d0.missions.filter((m) => !m.name || !m.description || !Number(m.xp) || !Number(m.target) ||
  m.progress === undefined || typeof m.completed !== "boolean");
check(missBad.length === 0, "A5: mỗi nhiệm vụ có name/description/xp/progress/target/completed như client đọc",
  JSON.stringify(missBad[0] || {}));
check(d0.missions[0].progress === 1 && d0.missions[0].completed === true,
  "A6: mở màn = nhiệm vụ 'mở Battle Pass hôm nay' 1/1 xong");
check(Number(d0.xp) === 40 && Number(d0.level) === 1,
  "A7: XP đầu mùa = 40 (nhiệm vụ mở BP, cộng LƯỜI đúng 1 lần)", "xp=" + d0.xp + " level=" + d0.level);
check(Number(d0.entitlements.xp_uses) === 3 && Number(d0.entitlements.xp_daily) === 3 &&
  Number(d0.entitlements.xp_cost) === 300 && Number(d0.entitlements.premium_uses) === 0,
  "A8: entitlements: 3 lượt/ngày, 300 KC/lượt, chưa có thẻ tháng vàng thì premium_uses=0",
  JSON.stringify(d0.entitlements));
check(Math.abs(Number(d0.season.end) - (NOW() + 30 * DAY) * 1000) < 120000,
  "A9: mùa 30 ngày tính từ lần mở đầu tiên", "end-now(ms)=" + (Number(d0.season.end) - NOW() * 1000));

// ============================================================ B. Nhận thưởng: số trong túi == số hiện ra
bpOf().xp = BP.XP_MAX; // đủ 30 cấp để nhận được mọi dòng
let bagBad = "";
for (let lv = 1; lv <= 30 && !bagBad; lv += 1) {
  const reward = d0.tiers[lv - 1].free;
  const before = snap();
  claim(lv, "free");
  const after = snap();
  const got = reward.type === 3 ? after.gold - before.gold
    : (reward.type === 4 ? after.stone - before.stone : after.hc - before.hc);
  if (got !== reward.amount) bagBad = "cấp " + lv + " free: túi +" + got + " cần " + reward.amount;
}
check(!bagBad, "B1: nhận 30 dòng free -> túi tăng ĐÚNG số đã hiện", bagBad);

// premium: chưa có premium thì không nhận được gói cao cấp
const beforePremClaim = snap();
claim(1, "premium");
check(JSON.stringify(snap()) === JSON.stringify(beforePremClaim) &&
  !bpOf().claims.some((c) => c.track === "premium"),
  "B2: chưa mua cao cấp -> nhận gói cao cấp KHÔNG trao gì, không ghi claim");

bpOf().xp = BP.XP_MAX; // đủ 30 cấp
bpOf().premium = 1;    // giả lập đã mở cao cấp (đường mở thật kiểm ở C)
let premBad = "";
for (let lv = 1; lv <= 30 && !premBad; lv += 1) {
  const reward = d0.tiers[lv - 1].premium;
  const before = snap();
  claim(lv, "premium");
  const after = snap();
  const got = reward.type === 3 ? after.gold - before.gold
    : (reward.type === 4 ? after.stone - before.stone : after.hc - before.hc);
  if (got !== reward.amount) premBad = "cấp " + lv + " premium: túi +" + got + " cần " + reward.amount;
}
check(!premBad, "B3: nhận 30 dòng premium -> túi tăng ĐÚNG số đã hiện", premBad);
const bagAgain = snap();
claim(5, "free");
check(JSON.stringify(snap()) === JSON.stringify(bagAgain), "B4: nhận lại cùng dòng không trao thêm lần 2");
check(bpOf().claims.length === 60, "B5: đủ 60 dòng claim (30 free + 30 premium)", "claims=" + bpOf().claims.length);

// ============================================================ C. Cao cấp phải có Thẻ tháng vàng CÒN HẠN
const MSG = "Cần kích hoạt Thẻ tháng vàng để mở Cao cấp Battle Pass";
fresh();
let r = redeem("premium");
check(!!r.error && r.error.msg === MSG, "C1: chưa có thẻ tháng vàng -> từ chối đúng câu chốt",
  JSON.stringify(r.error || r));
check(Number(bpOf().premium) === 0, "C2: bị từ chối thì premium vẫn 0");

S.getState().misc.cards = { "12": NOW() - 5 }; // thẻ đã hết hạn
r = redeem("premium");
check(!!r.error && r.error.msg === MSG && Number(bpOf().premium) === 0,
  "C3: thẻ HẾT HẠN -> vẫn từ chối, premium 0", JSON.stringify(r.error || {}));

fresh();
S.getState().misc.cards = { "12": NOW() + DAY }; // thẻ còn hạn (J151 ghi st.misc.cards["12"])
const seasonBefore = Number(bpOf().season_end) || NOW();
const dCard = info();
check(Number(dCard.entitlements.premium_uses) === 1 && Number(dCard.entitlements.gold_card_end) > NOW(),
  "C4: có thẻ còn hạn -> entitlements.premium_uses=1 + gold_card_end", JSON.stringify(dCard.entitlements));
r = redeem("premium");
check(!r.error && Number(r.premium) === 1, "C5: có thẻ còn hạn -> mở được Cao cấp", JSON.stringify(r.error || {}));
check(Math.abs(Number(r.season.end) - (NOW() + 30 * DAY) * 1000) < 120000,
  "C6: mở cao cấp đặt mùa mới 30 ngày (giữ tiến độ)", "end-now(ms)=" + (Number(r.season.end) - NOW() * 1000));
check(Math.ceil((Number(r.season.end) - Number(r.now)) / 86400000) === 30,
  "C6b: client đọc ms -> hạn mùa CÒN 30 NGÀY (T150)", "còn=" + Math.ceil((Number(r.season.end) - Number(r.now)) / 86400000) + " ngày");
check(Number(r.xp) === 40 && Number(r.level) === 1, "C7: mở cao cấp KHÔNG reset XP", "xp=" + r.xp + " (mùa trước end=" + seasonBefore + ")");
r = redeem("premium");
check(!!r.error, "C8: đã cao cấp rồi -> từ chối, không trừ gì thêm", JSON.stringify(r.error || {}));

// ============================================================ D. +500 EXP: trừ 300 KC, tối đa 3 lượt/ngày
fresh(1000);
const dX = info();
const xp0 = Number(dX.xp);
r = redeem("xp");
check(!r.error && Number(r.xp) === xp0 + 500, "D1: nhận EXP -> +500", "xp " + xp0 + " -> " + (r && r.xp));
check(S.attr.stone === 700, "D2: nhận EXP trừ 300 KC", "stone=" + S.attr.stone);
check(Number(r.entitlements.xp_uses) === 2, "D3: còn 2 lượt trong ngày", "xp_uses=" + r.entitlements.xp_uses);
redeem("xp");
redeem("xp");
check(S.attr.stone === 100 && Number(bpOf().xp) === xp0 + 1500, "D4: 3 lượt -> 3 × (-300 KC, +500 EXP)",
  "stone=" + S.attr.stone + " xp=" + bpOf().xp);
r = redeem("xp");
check(!!r.error && S.attr.stone === 100, "D5: lượt thứ 4 trong ngày -> từ chối, không trừ KC",
  JSON.stringify(r.error || {}) + " stone=" + S.attr.stone);

fresh(299);
const dPoor = info();
r = redeem("xp");
check(!!r.error && /kim cương/.test(r.error.msg) && S.attr.stone === 299 &&
  Number(bpOf().xp) === Number(dPoor.xp) && Number(bpOf().xp_uses) === 3,
  "D6: không đủ KC -> từ chối bằng lỗi tiền chung, không đổi EXP/lượt", JSON.stringify(r.error || {}));

// D7: đã full cấp (XP_MAX) -> từ chối, KHÔNG trừ 300 KC, KHÔNG đốt lượt
fresh(1000);
bpOf().xp = BP.XP_MAX;
const usesFull = bpOf().xp_uses;
r = redeem("xp");
check(!!r.error && S.attr.stone === 1000 && bpOf().xp_uses === usesFull && Number(bpOf().xp) === BP.XP_MAX,
  "D7: full cấp -> từ chối, không trừ KC, xp_uses không đổi", JSON.stringify(r.error || {}) + " stone=" + S.attr.stone);

// ============================================================ E. Nhiệm vụ ngày: 3 lượt Đấu trường -> +80 XP đúng 1 lần
fresh();
const dE0 = info();
const xpE0 = Number(dE0.xp);
for (let i = 0; i < 3; i += 1) SIDE.advance({ cmd: "ArenaFight" });
check(Number(SIDE.dailyProgress(S.getState())[8]) === 3, "E1: 3 lượt Đấu trường -> bộ đếm ngày type 8 = 3",
  "type8=" + SIDE.dailyProgress(S.getState())[8]);
const dE1 = info();
const m2 = (dE1.missions || []).find((m) => m.id === 2);
check(!!m2 && m2.progress === 3 && m2.target === 3 && m2.completed === true,
  "E2: nhiệm vụ 'Bản lĩnh đấu trường' 3/3 xong", JSON.stringify(m2 || {}));
check(Number(dE1.xp) === xpE0 + 80, "E3: cộng 80 XP của nhiệm vụ vừa xong", xpE0 + " -> " + dE1.xp);
const dE2 = info();
check(Number(dE2.xp) === Number(dE1.xp), "E4: gọi Info lần 2 KHÔNG cộng lại 80 XP", "xp=" + dE2.xp);
check(Number(bpOf().xp) === Number(dE1.xp), "E5: state không bị cộng 2 lần", "bp.xp=" + bpOf().xp);

// Học viện: bộ đếm ngày riêng "school" (Học viện không có dòng daily_task nào) -> nhiệm vụ 60 XP
const xpE3 = Number(bpOf().xp);
for (let i = 0; i < 3; i += 1) SIDE.advance({ cmd: "CompleteSchoolWithoutFight" });
const dE3 = info();
const m8 = (dE3.missions || []).find((m) => m.id === 8);
check(Number(SIDE.dailyProgress(S.getState()).school) === 3, "E6: 3 khoá Học viện -> bộ đếm riêng 'school' = 3",
  JSON.stringify(SIDE.dailyProgress(S.getState())));
check(!!m8 && m8.progress === 3 && m8.completed === true, "E7: nhiệm vụ 'Thí luyện Học viện' 3/3 xong", JSON.stringify(m8 || {}));
check(Number(dE3.xp) === xpE3 + 60, "E8: cộng 60 XP nhiệm vụ Học viện đúng 1 lần", xpE3 + " -> " + dE3.xp);
SIDE.advance({ cmd: "SchoolSweep" });
check(Number(info().xp) === Number(dE3.xp), "E9: nhiệm vụ đã xong trong ngày -> không cộng thêm", "xp=" + bpOf().xp);

// ============================================================ F. Hết mùa -> reset tiến độ + mùa mới 30 ngày
fresh();
const bpF = bpOf();
bpF.xp = 3000;
bpF.premium = 1;
bpF.claims = [{ tier: 1, track: "free" }, { tier: 1, track: "premium" }];
bpF.mission_done = [1, 2];
bpF.mission_day = BP.dayKeyOf();
bpF.season_end = NOW() - 1;
const dF = info();
check(Number(dF.xp) === 40 && Number(dF.level) === 1, "F1: hết mùa -> xoá XP (chỉ còn nhiệm vụ mở BP)", "xp=" + dF.xp);
check(Number(dF.premium) === 0 && (dF.claims || []).length === 0, "F2: hết mùa -> xoá premium + claim",
  "premium=" + dF.premium + " claims=" + (dF.claims || []).length);
check(Math.abs(Number(dF.season.end) - (NOW() + 30 * DAY) * 1000) < 120000, "F3: mở mùa mới 30 ngày",
  "end-now(ms)=" + (Number(dF.season.end) - NOW() * 1000));
check(bpOf().mission_done.length === 1 && bpOf().mission_done[0] === 1,
  "F4: nhiệm vụ ngày của mùa mới làm lại từ đầu", JSON.stringify(bpOf().mission_done));

// ============================================================ H. Hồ sơ cũ (premium miễn phí của bản cũ, chưa có season_end)
fresh();
bpOf().xp = 600; bpOf().premium = 1; bpOf().claims = [{ tier: 1, track: "premium" }];
delete bpOf().season_end;
const dLegacy = info();
check(Number(dLegacy.premium) === 0 && Number(dLegacy.xp) >= 600 && (dLegacy.claims || []).length === 1,
  "H1: hồ sơ cũ premium=1 không thẻ -> thu hồi premium 0, giữ xp (>=600) và claims",
  "premium=" + dLegacy.premium + " xp=" + dLegacy.xp + " claims=" + (dLegacy.claims || []).length);
fresh();
S.getState().misc.cards = { "12": NOW() + DAY };
bpOf().xp = 600; bpOf().premium = 1; bpOf().claims = [{ tier: 1, track: "premium" }];
delete bpOf().season_end;
const dLegacyCard = info();
check(Number(dLegacyCard.premium) === 1 && Number(dLegacyCard.xp) >= 600,
  "H2: hồ sơ cũ premium=1 có thẻ còn hạn -> giữ premium 1", "premium=" + dLegacyCard.premium);

// ============================================================ G. Hành động chơi KHÔNG ghi thẳng vào BP
fresh();
const xpG = Number(bpOf().xp);
SIDE.advance({ cmd: "ArenaFight" });
check(Number(bpOf().xp) === xpG, "G1: đánh Đấu trường không tự cộng XP Battle Pass (chỉ handler BP cộng)",
  "bp.xp=" + bpOf().xp);
check(SIDE.dailyProgress(S.getState()).school === undefined,
  "G2: bộ đếm 'school' chỉ tăng từ Học viện", JSON.stringify(SIDE.dailyProgress(S.getState())));

console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
console.log(fail ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
process.exit(fail ? 1 : 0);
