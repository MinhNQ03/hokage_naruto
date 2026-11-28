// J425 Cây Thông Ước Nguyện — lõi server (xmas_tree.js + zzz_xmas_tree). Chạy: node work/tools/tests/t425_xmas_tree.js
// Trong tiến trình, không mock/DB (giống t366). Kết quả: dòng PASS/FAIL + tổng.
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const TREE = require(path.join(__dirname, "../../server/xmas_tree"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let fails = 0, total = 0;
const check = (ok, msg, d) => { total += 1; console.log((ok ? "PASS  " : "FAIL  ") + msg + (d === undefined ? "" : " — " + d)); if (!ok) fails += 1; };
global.__player = S.attr;
const setTune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
const realNow = Date.now;
const at = (y, m, d, h) => { const t = new Date(y, m - 1, d, h === undefined ? 12 : h).getTime(); Date.now = () => t; };
const isErr = (r) => !!(r && r.error);
const errOf = (r) => (r && r.error) ? (r.error.message || r.error.msg || JSON.stringify(r.error)) : "";
const ON = { "xmas_tree.enabled": 1, "xmas_tree.from": 20261212, "xmas_tree.to": 20270103 };
const CHIA_SAT = 10410, CHIA_BAC = 10420, HON_HAKU = 20190;
const isRare = (id) => [CHIA_BAC, 10430, HON_HAKU].includes(id);
const st = () => S.getState();
const tree = () => st().misc.xmasTree;
const itemOf = (id) => Number(S.items[id]) || 0;

(async () => {
  S.attr.gold = 1e6; S.attr.stone = 1e5; S.attr.team_lv = 60;
  delete S.misc.xmasTree;
  await setTune({});
  at(2026, 12, 13, 12);
  check(TREE.phase() === "off", "mặc định xmas_tree.enabled=0 ⇒ off");
  check(!st().misc.xmasTree, "XmasTreeInfo là lệnh đọc: không tạo misc.xmasTree");
  check(isErr(handlers.XmasTreeWater([1, "a"])), "off ⇒ tưới bị từ chối");

  await setTune(ON);
  at(2026, 12, 11, 12);
  check(TREE.phase() === "teaser", "11/12 ⇒ teaser");
  check(TREE.addWater(st(), "login", 1) === 0, "teaser ⇒ không cộng được Nước");
  at(2026, 12, 12, 6);
  check(TREE.phase() === "open", "12/12 06:00 ⇒ open");

  // (1) Nước: trần theo nguồn và theo ngày
  check(TREE.addWater(st(), "login", 5) === 20 && tree().water === 20, "đăng nhập: 5 đơn vị × 20 nhưng trần 20/ngày ⇒ +20");
  check(TREE.addWater(st(), "login", 1) === 0, "đăng nhập lần 2 trong ngày ⇒ 0 (đã chạm trần)");
  check(TREE.addWater(st(), "quest", 20) === 40 && tree().water === 60, "nhiệm vụ: 20 đơn vị × 5 nhưng trần 40 ⇒ +40 (tổng 60)");
  check(TREE.addWater(st(), "quest", 1) === 0, "nhiệm vụ đã đủ trần ⇒ 0");
  check(TREE.addWater(st(), "stamina", 999) === 30, "Thể lực: trần 30/ngày ⇒ +30");
  check(TREE.addWater(st(), "nguon_la", 1) === 0, "nguồn không hợp lệ ⇒ 0");
  at(2026, 12, 13, 12);
  check(TREE.addWater(st(), "login", 1) === 20, "sang ngày game mới: trần đếm lại ⇒ đăng nhập +20");
  at(2026, 12, 13, 12);

  // (2) Tưới lên cấp, giá cấp = 1 + L (J425b §7.2 mục 7: F2P chăm max ~ngày 20, dư 3 ngày nghỉ)
  let ok = true;
  for (let L = 1; L <= 59; L++) if (TREE.cum(L + 1) - TREE.cum(L) !== 1 + L) ok = false;
  check(ok && TREE.cum(60) === 1829, "giá cấp L = 1+L, tổng tới cấp 60 = 1.829 EXP");
  const x0 = (st().misc.xmasTree.water = 500, st().misc.xmasTree);
  let r = TREE.water(st(), 1);
  check(!r.err && r.spent === 10 && x0.water === 490 && x0.xp === 10 && TREE.level(x0.xp) === 4, "tưới x1: trừ 10 Nước, +10 EXP ⇒ cấp 4 (cum4=9)");
  r = TREE.water(st(), 1);
  check(!r.err && x0.xp === 20 && TREE.level(x0.xp) === 6 && r.levelUps === 2, "tưới lần 2: xp 20 ⇒ cấp 6 (cum6=20), levelUps 2");
  r = TREE.water(st(), 10);
  check(!r.err && x0.xp === 120 && x0.water === 380, "tưới x10: +100 EXP, trừ 100 Nước");
  r = TREE.water(st(), "max");
  check(!r.err && x0.water === 0 && r.spent === 380, "tưới xMax: dùng hết 380 Nước còn lại (38 lượt)");
  check(!!TREE.water(st(), 1).err, "không đủ Nước ⇒ lỗi, không trừ");

  // (3) Bảo hiểm: 25 lượt liên tiếp không hiếm thì lượt 25 chắc chắn hiếm (kiểm ở giai đoạn có quà hiếm)
  x0.xp = TREE.cum(15); x0.water = 100000; x0.pity = 0;     // lv 15 = giai đoạn 2 (có Chìa bạc hiếm)
  let streakOk = true, forcedOk = true, maxStreak = 0;
  x0.pity = 24;                                              // lượt kế tiếp là lượt thứ 25
  r = TREE.water(st(), 1);
  forcedOk = r.got.some((g) => isRare(g.item_id)) && x0.pity === 0;
  check(forcedOk, "pity 24 ⇒ lượt thứ 25 chắc chắn ra quà hiếm, reset bộ đếm về 0");
  for (let i = 0; i < 300; i++) {
    const before = x0.pity;
    r = TREE.water(st(), 1);
    if (before + 1 >= TREE.PITY() && !r.got.some((g) => isRare(g.item_id))) streakOk = false;
    if (x0.pity > TREE.PITY() - 1) streakOk = false;
    maxStreak = Math.max(maxStreak, x0.pity);
  }
  check(streakOk, "300 lượt liên tiếp: không bao giờ có 25 lượt không hiếm (max chuỗi " + maxStreak + ")");

  // (4) reqId: gửi lại cùng reqId ⇒ trả y cũ, KHÔNG trừ Nước lần 2
  x0.water = 100; const w0 = x0.water, xp0 = x0.xp;
  const a = TREE.water(st(), 1, "req-A");
  const wAfterA = x0.water, xpAfterA = x0.xp;
  const b = TREE.water(st(), 1, "req-A");
  check(wAfterA === w0 - 10 && x0.water === wAfterA && x0.xp === xpAfterA, "reqId gửi lại: water và xp không đổi lần 2");
  check(JSON.stringify(a.got) === JSON.stringify(b.got) && a.spent === b.spent, "reqId gửi lại: kết quả y hệt lần đầu");
  const c = TREE.water(st(), 1, "req-B");
  check(!c.err && x0.water === wAfterA - 10, "reqId khác ⇒ tưới bình thường");
  check(handlers.XmasTreeWater([1, "req-B"]) && !isErr(handlers.XmasTreeWater([1, "req-B"])), "handler XmasTreeWater trả info (không lỗi)");

  // (5) Nhận mốc: đủ cấp nhận được, nhận lại báo lỗi
  const sat0 = itemOf(CHIA_SAT);
  x0.xp = TREE.cum(5); x0.claimed = { ms: {} };
  r = TREE.claimMilestone(st(), 5);
  check(!r.err && itemOf(CHIA_SAT) - sat0 === 3, "mốc 5 (cấp 5): nhận Chìa sắt x3");
  check(!!TREE.claimMilestone(st(), 5).err, "mốc 5 nhận lại ⇒ lỗi");
  check(!!TREE.claimMilestone(st(), 10).err, "mốc 10 khi mới cấp 5 ⇒ lỗi chưa đạt cấp");
  check(!!TREE.claimMilestone(st(), 25).err, "mốc 25 (chọn ngọc) không kèm lựa chọn ⇒ lỗi");
  check(!!TREE.claimMilestone(st(), 30).err, "mốc 30 chưa có id vật phẩm ⇒ báo chưa cấu hình (TODO)");
  check(isErr(handlers.XmasTreeClaim(["ms", 5, 0])), "handler: mốc đã nhận ⇒ lỗi chuẩn");

  // (6) Trên cấp 60: mỗi lượt cho Điểm Ước Nguyện, EXP cây đứng yên
  x0.xp = TREE.cum(60); x0.wishPts = 0; x0.water = 100;
  r = TREE.water(st(), 2);
  check(!r.err && x0.wishPts === 2 && x0.xp === TREE.cum(60) && TREE.level(x0.xp) === 60, "cấp 60: tưới x2 ⇒ +2 Điểm Ước Nguyện, EXP không tăng");
  check(TREE.info(st()).wishPts === 2 && TREE.info(st()).level === 60 && TREE.info(st()).xpNext === 0, "info: cấp 60, xpNext 0, wishPts 2");

  // ===================== J425b (V5 §7) =====================
  const X = require(path.join(__dirname, "../../server/xmas"));
  at(2026, 12, 14, 12);
  const dstr = "2026-12-14";
  st().misc.sideDaily = { day: dstr, progress: { "8": 3, "20": 2 }, done: {}, sp: {} };
  st().misc.dayCounts = { sp_spent: 200 };
  st().misc.xmas = Object.assign(st().misc.xmas || {}, { task: { day: 20261214, got: [1, 2, 3], all: 0 } });
  x0.water = 0; const act0 = x0.active;
  TREE.sync(st());
  const g = x0.earnedDay.n;
  check(g.login === 20 && g.quest === 15 && g.stamina === 30 && g.battle === 10, "sync: suy ra login 20 · nhiệm vụ 3×5 · Thể lực min(200/6,30)=30 · trận 5×2", JSON.stringify(g));
  check(x0.water === 75 && x0.active - act0 === 75, "sync: Nước hoạt động +75, active +75");
  TREE.sync(st()); TREE.info(st());
  check(x0.water === 75, "sync gọi lại (Info) ⇒ KHÔNG cộng đôi");
  st().misc.sideDaily.progress["8"] = 10;
  TREE.sync(st());
  check(g.battle === 20 && x0.water === 85, "đánh thêm ⇒ chỉ cộng phần chênh, kẹp trần trận 20");
  // Mua bằng KC/vàng: thang ngày, Nước mua KHÔNG vào active
  S.attr.stone = 100000; const actB = x0.active;
  r = TREE.buyWater(st(), "kc", 2);
  check(!r.err && S.attr.stone === 99800 && x0.water === 105 && x0.bought === 20 && x0.active === actB, "KC: 2 lượt đầu 100+100 ⇒ +20 Nước, KHÔNG vào BXH (active giữ nguyên)");
  check(TREE.buyCost("kc", 2, 8) === 16200, "thang KC lượt 3–10 = 16.200");
  check(!!TREE.buyWater(st(), "kc", 9).err && S.attr.stone === 99800, "vượt 10 lượt/ngày ⇒ lỗi, không trừ KC");
  S.attr.gold = 1000;
  check(!!TREE.buyWater(st(), "gold", 1).err && S.attr.gold === 1000, "không đủ vàng ⇒ lỗi, không trừ");
  at(2026, 12, 15, 12);
  S.attr.gold = 10e9;
  r = TREE.buyWater(st(), "gold", 3);
  check(!r.err && S.attr.gold === 10e9 - 30e6, "sang ngày mới thang vàng đếm lại: 5+5+20 triệu");
  // Vé Cây Thông (gói nằm trong mùa Noel ⇒ bật cả xmas.*)
  await setTune(Object.assign({ "xmas.enabled": 1, "xmas.from": 20261212, "xmas.to": 20270103, "xmas.shop_end": 20270105 }, ON));
  check(!!TREE.claimMilestone(st(), 5, null, "pass").err, "chưa có Vé ⇒ không nhận nhánh Vé");
  const p0 = X.packDeny(st(), 3310);
  check(p0 === "", "gói Vé 3310 bán được khi cây mở + chưa có vé", p0);
  check((X.info().packs || []).some((pk) => pk.goods_id === 3310), "XmasInfo có gói Vé khi cây mở");
  X.notePack(st(), 3310);
  check(x0.pass === 1 && x0.earnedDay.n.pass === 20, "mua Vé (notePack) ⇒ pass=1, +20 Nước Vé hôm nay");
  check(/Đã có Vé/.test(X.packDeny(st(), 3310)), "đã có Vé ⇒ không bán lần 2");
  x0.xp = TREE.cum(6); const bac0 = itemOf(CHIA_BAC);
  r = TREE.claimMilestone(st(), 5, null, "pass");
  check(!r.err && itemOf(CHIA_BAC) - bac0 === 3, "nhánh Vé mốc 5 (truy lĩnh) ⇒ Chìa bạc x3");
  check(!!TREE.claimMilestone(st(), 5, null, "pass").err, "nhánh Vé mốc 5 nhận lại ⇒ lỗi");
  check(isErr(handlers.XmasTreeClaim(["xx", 5])), "loại nhận lạ ⇒ lỗi");
  // Cổng cấp 30
  S.attr.team_lv = 20;
  check(TREE.addWater(st(), "help", 1) === 0 && /cấp 30/.test(TREE.info(st()).deny), "cấp 20 < 30 ⇒ không cộng Nước, báo cần cấp 30");
  S.attr.team_lv = 60;
  // Hái Sao: trần tuần
  x0.wishPts = 10;
  r = TREE.exchange(st(), 2, 1);
  check(!r.err && x0.wishPts === 2, "Hái Sao: Chìa vàng x1 = 8 điểm");
  check(!!TREE.exchange(st(), 2, 1).err, "thiếu điểm ⇒ lỗi");
  x0.wishPts = 100;
  check(!!TREE.exchange(st(), 2, 5).err && x0.wishPts === 100, "vượt trần tuần (còn 4) ⇒ lỗi, không trừ điểm");
  // Bể quà không còn ô type 3 (= cấp ninja) — lỗi bản cũ ghi vàng là type 3
  const D = require(path.join(__dirname, "../../server/data/xmas_tree_2026.json"));
  check(!Object.values(D.gift_pool).some((pl) => pl.some((e) => e.type === 3)), "bể quà không còn type 3 (vàng = type 4)");
  check(!Object.values(D.gift_pool).some((pl) => pl.some((e) => e.todo)), "bể quà hết ô TODO");
  // Cuối mùa: tự tưới Nước tồn
  x0.water = 35; x0.flushed = 0;
  at(2027, 1, 4, 12);
  TREE.info(st());
  check(x0.water === 5 && x0.flushed === 1, "hết mùa: tự tưới 3 lượt, còn 5 Nước lẻ, flushed=1");
  TREE.info(st());
  check(x0.water === 5, "tự tưới chỉ 1 lần");
  check(!(X.info().packs || []).some((pk) => pk.goods_id === 3310), "cây đóng ⇒ XmasInfo ẩn gói Vé");

  console.log("\nTỔNG: " + (total - fails) + "/" + total + " PASS" + (fails ? ", " + fails + " FAIL" : ""));
  Date.now = realNow;
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  lỗi chạy: " + (e && e.stack || e)); process.exit(1); });
