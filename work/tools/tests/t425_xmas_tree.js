// J425 Cây Thông Ước Nguyện — lõi server (xmas_tree.js + zzz_xmas_tree). Chạy: node work/tools/tests/t425_xmas_tree.js
// Trong tiến trình, không mock/DB (giống t366). Kết quả: dòng PASS/FAIL + tổng.
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const TREE = require(path.join(__dirname, "../../server/xmas_tree"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let fails = 0, total = 0;
const DATA_MS = () => require(path.join(__dirname, "../../server/data/xmas_tree_2026.json")).milestones;
const DATA_PT = () => require(path.join(__dirname, "../../server/data/xmas_tree_2026.json")).pass_track;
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

const COMM = require(path.join(__dirname, "../../server/xmas_comm"));
const commDB = {};   // kho server_state giả trong RAM (không DB)
COMM._reset({ async load(sid) { return commDB[sid] || {}; }, async save(sid, d) { commDB[sid] = JSON.parse(JSON.stringify(d)); } });
(async () => {
  await COMM.ensureLoaded(1);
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
  check(!r.err && S.attr.stone === 99500 && x0.water === 105 && x0.bought === 20 && x0.active === actB, "KC: 2 lượt đầu 200+300 ⇒ +20 Nước, KHÔNG vào BXH (active giữ nguyên)");
  check(TREE.buyCost("kc", 2, 8) === 63600, "thang KC lượt 3–10 = 63.600 (J432)");
  check(!!TREE.buyWater(st(), "kc", 9).err && S.attr.stone === 99500, "vượt 10 lượt/ngày ⇒ lỗi, không trừ KC");
  // J425d: chấm đỏ tab Hub = có việc ngay (đủ Nước / mốc chưa nhận); hết việc ⇒ tắt.
  {
    const x2 = TREE.bag(st()), keepW = x2.water, keepMs = JSON.stringify(x2.claimed.ms), keepP = JSON.stringify(x2.claimed.pass), keepV = JSON.stringify(x2.claimed.village);
    x2.water = 25;
    check(TREE.redOf(st()) === true, "redOf: đủ Nước ⇒ chấm đỏ");
    x2.water = 5;
    const lvN = TREE.level(x2.xp);
    for (const m of DATA_MS()) if (lvN >= m.lv) x2.claimed.ms[m.lv] = 1;
    for (const m of DATA_PT()) if (lvN >= m.lv) x2.claimed.pass[m.lv] = 1;
    for (let v = 1; v <= 5; v++) x2.claimed.village[v] = 1;
    check(TREE.redOf(st()) === false, "redOf: hết Nước + đã nhận hết mốc đạt ⇒ tắt", "lv=" + lvN);
    x2.water = keepW; x2.claimed.ms = JSON.parse(keepMs); x2.claimed.pass = JSON.parse(keepP); x2.claimed.village = JSON.parse(keepV);
  }
  // J425d: quà cấp bằng S.grantActive (mã ActiveItem: 3 vàng · 4 KIM CƯƠNG · 5 thể lực · 10 exp đội). Bể quà từng ghi vàng=4,
  // thể lực=10 ⇒ tưới ra KC. Chặn: (a) mọi mã quà trong dữ liệu ∈ {1,3,5}; (b) tưới thật 100 lượt: KC không đổi, vàng/thể lực
  // tăng đúng bằng tổng quà trúng.
  {
    const D = require(path.join(__dirname, "../../server/data/xmas_tree_2026.json")), bad = [];
    const walk = (o, p) => {
      if (Array.isArray(o)) { if (o.length === 3 && o.every((v) => typeof v === "number") && /rows|rewards/.test(p) && ![1, 3, 5].includes(o[0])) bad.push(p + "=" + o[0]); o.forEach((v, i) => walk(v, p + "[" + i + "]")); }
      else if (o && typeof o === "object") { if ("type" in o && "amount" in o && ![1, 3, 5].includes(Number(o.type))) bad.push(p + ".type=" + o.type); for (const k in o) walk(o[k], p + "." + k); }
    };
    walk(D, "");
    check(bad.length === 0, "mã quà dữ liệu cây chỉ 1/3/5 (không 4=KC, 10=exp đội)", bad.slice(0, 5).join(" "));
    const x1 = TREE.bag(st()); x1.water += 1000;
    const kc0 = S.attr.stone, g0 = S.attr.gold, sp0 = S.attr.sp;
    const r1 = TREE.water(st(), 100, "t425-type");
    const sum = (t) => (r1.got || []).filter((q) => q.type === t).reduce((a, q) => a + q.amount, 0);
    check(!r1.err && S.attr.stone === kc0 && S.attr.gold - g0 === sum(3) && S.attr.sp - sp0 === sum(5) && sum(4) === 0,
      "tưới 100 lượt: KC giữ nguyên, vàng +" + sum(3) + ", thể lực +" + sum(5), JSON.stringify({ kc: S.attr.stone - kc0, got: r1.got }));
  }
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
  // Bể quà cấp qua S.grantActive (mã ActiveItem) ⇒ vàng = 3, thể lực = 5. J425b từng đổi vàng 3→4 theo nhầm bảng mã
  // state.grant (hộp quà) ⇒ tưới ra KIM CƯƠNG; J425d sửa lại + chặn ở đây và ở kiểm tra "tưới 100 lượt" phía trên.
  const D = require(path.join(__dirname, "../../server/data/xmas_tree_2026.json"));
  check(!Object.values(D.gift_pool).some((pl) => pl.some((e) => e.type === 4 || e.type === 10)) && Object.values(D.gift_pool).some((pl) => pl.some((e) => e.type === 3)),
    "bể quà: vàng = type 3, không còn type 4 (=KC) / 10 (=exp đội)");
  check(!Object.values(D.gift_pool).some((pl) => pl.some((e) => e.todo)), "bể quà hết ô TODO");
  // side_effects.advance: tiêu Thể lực (spSpent do index.js tính) ⇒ cộng dayCounts.sp_spent (nguồn stamina của cây)
  const SIDE = require(path.join(__dirname, "../../server/side_effects"));
  const spB = Number((st().misc.dayCounts || {}).sp_spent) || 0;
  SIDE.advance({ cmd: "XmasTreeInfo", params: [], spSpent: 12 });
  const spA = Number((st().misc.dayCounts || {}).sp_spent) || 0;
  check(spA === 12 || spA - spB === 12, "side_effects: tiêu 12 Thể lực ⇒ dayCounts.sp_spent +12", spB + "→" + spA);
  // ---- Tưới giúp cùng bang ----
  const G = require(path.join(__dirname, "../../server/guild_store"));
  const meId = st().player.id;
  const realEntry = G.entryOf;
  const fakeGuild = { id: 77, members: { [meId]: { name: "Tôi", level: 60 }, 5001: { name: "Bạn A", level: 50 }, 5002: { name: "Acc phụ", level: 12 } } };
  G.entryOf = (pid) => (fakeGuild.members[pid] ? { guild: fakeGuild, member: fakeGuild.members[pid] } : null);
  const d0 = require(path.join(__dirname, "../../server/xmas")).gameDay();
  const hv = TREE.helpView(st());
  check(hv.guild === 77 && hv.list.length === 2 && hv.list.find((q) => q.pid === 5002).ok === false, "danh sách tưới giúp = thành viên cùng bang trừ mình; cấp <30 đánh dấu không giúp được");
  TREE.sync(st());   // Thể lực 12 SP vừa ghi ⇒ +2 (stamina) trước, để đo riêng phần tưới giúp
  const wH = x0.water, aH = x0.active;
  COMM.add("hb:5001:20200101:42", 1);   // J439: khoá lịch sử cũ > 7 ngày ⇒ phải bị xoá khi có lượt mới
  r = TREE.help(st(), 5001);
  check(COMM.total("hb:5001:" + d0 + ":" + meId) === 1 && COMM.total("hb:5001:20200101:42") === 0 && COMM.keys("hb:5001:").length === 1, "J439: tưới giúp ghi lịch sử hb:<nhận>:<ngày>:<mình>; khoá cũ hơn 7 ngày bị dọn", JSON.stringify(COMM.keys("hb:5001:")));
  check(!r.err && x0.water === wH + 1 && x0.active === aH + 1 && COMM.total("help:5001:" + d0) === 1, "tưới giúp Bạn A: mình +1 (vào BXH), Bạn A được ghi +1 ở kho chung (offline vẫn nhận)", JSON.stringify({ r, w: x0.water - wH, a: x0.active - aH, c: COMM.total("help:5001:" + d0) }));
  check(/đã tưới giúp/.test(TREE.help(st(), 5001).err || ""), "cùng người lần 2 trong ngày ⇒ lỗi");
  check(/cấp 30/.test(TREE.help(st(), 5002).err || ""), "thành viên cấp 12 ⇒ không tưới giúp được");
  check(/CÙNG bang/.test(TREE.help(st(), 9999).err || ""), "người ngoài bang ⇒ lỗi");
  check(/khác/.test(TREE.help(st(), meId).err || ""), "tự tưới giúp mình ⇒ lỗi");
  // mình được tưới giúp 2 lượt (người khác ghi vào kho chung) ⇒ sync cộng 'helped'
  COMM.add("help:" + meId + ":" + d0, 2);
  const wR = x0.water; TREE.sync(st());
  check(x0.water === wR + 2 && x0.earnedDay.n.helped === 2, "được tưới giúp 2 lượt ⇒ +2 khi mở cây (helped)");
  TREE.sync(st());
  check(x0.water === wR + 2, "được tưới giúp: sync lại không cộng đôi");
  COMM.add("hb:" + meId + ":" + d0 + ":5001", 1);
  const hb = TREE.helpView(st()).by;
  check(hb && hb.length === 1 && hb[0].name === "Bạn A" && hb[0].d === d0 && TREE.helpView(st()).today === d0, "J439: lịch sử 'ai tưới giúp mình' có Bạn A hôm nay", JSON.stringify(hb));
  G.entryOf = realEntry;
  check(/bang/.test(TREE.help(st(), 5001).err || ""), "không có bang ⇒ báo vào bang để tưới giúp");
  const hb2 = TREE.helpView(st()).by;
  check(hb2 && hb2.length === 1 && hb2[0].pid === 5001, "J439: rời bang vẫn xem được lịch sử được tưới giúp", JSON.stringify(hb2));
  COMM.setName(5001, "Bạn A");
  check(TREE.helpView(st()).by[0].name === "Bạn A" && COMM.nameOf(meId) === "Tôi", "J439: rời bang + offline vẫn hiện TÊN (lưu lúc tưới), mình tưới ⇒ tên mình được lưu", JSON.stringify([TREE.helpView(st()).by, COMM.nameOf(meId)]));
  // ---- Cây Làng ----
  const VD = D.village.milestones;
  check(!!TREE.claimMilestone(st(), 1, null, "village").err === (COMM.total("tree") < VD[0].target), "Cây Làng mốc 1: chặn khi server chưa đủ");
  COMM.add("tree", VD[1].target);
  x0.active = 100;
  check(/ít nhất 200/.test(TREE.claimMilestone(st(), 1, null, "village").err || ""), "server đủ nhưng mình góp <200 Nước hoạt động ⇒ chặn (chống ăn theo)");
  x0.active = 250; const tat0 = itemOf(10190);
  r = TREE.claimMilestone(st(), 1, null, "village");
  check(!r.err && itemOf(10190) - tat0 === 60, "góp đủ 250 ⇒ nhận Cây Làng mốc 1 (Tất x60)");
  check(!!TREE.claimMilestone(st(), 1, null, "village").err, "Cây Làng mốc 1 nhận lại ⇒ lỗi");
  COMM.add("tree", VD[2].target);
  check(/600/.test(TREE.claimMilestone(st(), 3, null, "village").err || ""), "server đủ mốc 3 nhưng mình mới 250 ⇒ cần 600 Nước hoạt động");
  check(!!TREE.claimMilestone(st(), 9, null, "village").err, "mốc Cây Làng không tồn tại ⇒ lỗi");
  const iv = TREE.info(st()).village;
  check(iv.milestones.length === 5 && iv.milestones[0].claimed && iv.milestones[1].can, "info.village: mốc 1 đã nhận, mốc 2 nhận được");
  // ---- Khung động mốc 30 ----
  x0.xp = TREE.cum(30); delete x0.claimed.ms[30]; st().misc.framesOwned = [];
  r = TREE.claimMilestone(st(), 30);
  check(!r.err && r.frame === 909 && st().misc.framesOwned.includes(909), "mốc 30 ⇒ Tất x60 + khung động 909 Đèn Thông (framesOwned)");
  // 909/910 đăng ký lb_ids CÙNG LÚC với client LbReward.CFG khi có ảnh (t286 đòi 2 bảng khớp) — giờ chỉ cấp quyền sở hữu.
  // Cuối mùa: tự tưới Nước tồn
  x0.water = 35; x0.flushed = 0;
  x0.xp = TREE.cum(60) - 30;                 // tưới 3 lượt cuối ⇒ chạm cấp 60
  x0.claimed.ms = { 5: 1 }; x0.claimed.pass = {}; x0.pass = 1; x0.active = 700;
  COMM.add("tree", 30000);
  st().misc.framesOwned = [];
  const mailed = [], framed = [];
  TREE.deps.topActive = async () => [{ pid: 7001, name: "A", active: 900 }, { pid: meId, name: "Tôi", active: 700 }, { pid: 7003, name: "C", active: 650 }];
  TREE.deps.mail = async (pid, intro, rows) => { mailed.push({ pid, intro, rows }); };
  TREE.deps.frame = async (pid, id) => { framed.push([pid, id]); };
  at(2027, 1, 4, 12);
  TREE.info(st());
  check(x0.water === 5 && x0.flushed === 1, "hết mùa: tự tưới 3 lượt, còn 5 Nước lẻ, flushed=1");
  check(TREE.level(x0.xp) === 60 && x0.claimed.ms[60] && x0.claimed.ms[25] && x0.claimed.pass[60] && x0.claimed.village[5], "hết mùa: tự nhận mốc thường (cả mốc chọn quà), nhánh Vé, Cây Làng chưa bấm");
  check(st().misc.framesOwned.includes(909) && st().misc.framesOwned.includes(910), "hết mùa: tự nhận cả khung 909 + 910");
  await TREE.settling.get(1);
  check(mailed.length === 3 && mailed[0].pid === 7001 && /TOP 1/.test(mailed[0].intro) && mailed[0].rows.length === 3, "BXH cuối mùa: thư cho top (TOP 1 kèm 3 món)");
  check(framed.some((f) => f[0] === 7001 && f[1] === 910) && framed.some((f) => f[0] === meId && f[1] === 909), "BXH: TOP 1 khung 910, TOP 2–3 khung 909");
  await TREE.settleRank(1);
  check(mailed.length === 3, "trả quà BXH chỉ 1 lần/server (sổ rankpaid)");
  TREE.info(st());
  check(x0.water === 5, "tự tưới chỉ 1 lần");
  check(!(X.info().packs || []).some((pk) => pk.goods_id === 3310), "cây đóng ⇒ XmasInfo ẩn gói Vé");

  console.log("\nTỔNG: " + (total - fails) + "/" + total + " PASS" + (fails ? ", " + fails + " FAIL" : ""));
  Date.now = realNow;
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  lỗi chạy: " + (e && e.stack || e)); process.exit(1); });
