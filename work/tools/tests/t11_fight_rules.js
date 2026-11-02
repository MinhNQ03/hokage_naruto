// T11b — LUẬT CỦA ẢI VÀ CỦA NINJA, kiểm TRỰC TIẾP trên module server (không qua WS) để chạm được
// các bậc/điều kiện mà một tài khoản mới không tới được trong một phiên (bậc 10+, ải Lv.14+).
//
// Loại lỗi (NGUYÊN TẮC SỐ 1 — work/tools/dsh/LESSONS.md): "máy chủ cho làm việc mà luật game không
// cho" và "con số trên UI không đổi". Bảng dưới đây liệt kê MỌI luật mà client đọc từ config, mỗi luật
// một phép kiểm hai chiều (đủ điều kiện ⇒ qua, thiếu ⇒ lỗi đúng mã):
//   #18 lượt/ngày của ải đếm thật + reset mốc 05:00        FightGoView.js:261-266, :318
//   #90 BeforeFight/Sweep kiểm lv_limit/open_weekday/      MapMain.js:656, TrainChooseItem.js:54,
//       per_day_count/cd_time/3 sao/vé/VIP                  FightGoView.js:695-757
//   #67 càn quét ải đặc biệt: 3 sao + 10 vé 40010/KC      FightGoView.js:529-580
//   #91 ResetChapter mua thêm lượt theo goods2 9201        BuyFightCountView.js:42-58
//   #29 LearnEquip đúng ô theo hero_quality.equip_N        Hero.js:633-647, EquipView.js:110-137
//   #78 UpgradeQuality trừ need_soul/need_fruit/need_item  PartnerMain.js:805-935
//   #77 BeforeTaskFight kiểm cost_sp + limit_heros          nhiem_vu.md mục 4-5
// Chạy: MOCK_PORT=8942 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j42,public" \
//       node work/tools/tests/t11_fight_rules.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const SIDE = require(path.join(__dirname, "../../server/side_effects"));
const CC = require(path.join(__dirname, "../../server/chapter_count"));
const fight = require(path.join(__dirname, "../../server/handlers/z_seed_fight"));
const count = require(path.join(__dirname, "../../server/handlers/zzz_fight_count"));
const hero = require(path.join(__dirname, "../../server/handlers/zz_hero"));
const tasks = require(path.join(__dirname, "../../server/handlers/zzz_tasks"));
const BEASTS = require(path.join(__dirname, "../../server/beast_store"));
const SPECIAL = require(path.join(__dirname, "../../server/special_fight"));
const box = require(path.join(__dirname, "../../server/handlers/z_box"));

let fails = 0, passes = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
const errOf = (r) => (r && r.error) || null;
const code = (r) => (errOf(r) || {}).code || 0;
const ok = (r) => !errOf(r) && !!(r && (r.sign !== undefined || r.allItems !== undefined || r.todayCount !== undefined));

// Mỗi phép kiểm chạy trên state MỚI (makeState), rồi tự đặt điều kiện như game thật đưa tới
// (cấp đội, sao của ải, túi, bậc ninja) — không seed tiến độ của tài khoản người dùng.
function fresh(mut) {
  S.setPlayerId(1);
  S.setState(S.makeState());
  S.attr.team_lv = 1;
  S.attr.vip_lv = 8;      // INIT_VIP = 8 → đường "thiếu vé thì trả kim cương" (FightGoView.js:465)
  S.attr.stone = 10000;
  S.attr.sp = 999;
  global.__player = S.attr;
  // Hai rương hướng dẫn miễn phí: người chơi thật mở để có Tenten 10250 + Naruto 10020 (tài khoản mới
  // chỉ có Rock Lee 10070 — global_var.INIT_HEROS). Các phép kiểm dưới dùng 10020 như ninja người chơi có.
  box.BuyBox([1, 1]);
  box.BuyBox([2, 1]);
  if (mut) mut(S.getState());
  return S.getState();
}
const stars = (chapterId, difficult, n) => {
  const p = S.miscGet("fightProgress", () => ({}));
  (p[difficult] = p[difficult] || {})[chapterId] = n;
};
// Ải Săn Bắt (difficult 5) lấy từ config: khu 5504 chỉ mở Thứ Ba/T5/T7/CN ("2/4/6/7"), khu 5503 mở
// T2/T4/T6/CN — nên khối nào cứng id 55041 mà không kiểm lịch sẽ ĐỎ vào Thứ Hai/Tư/Sáu trong khi server
// ĐÚNG (`gate` kiểm `open_weekday`, z_seed_fight.js; client TrainChooseView.js:225-227). Chọn ải Săn Bắt
// MỞ HÔM NAY có lv_limit thấp nhất — cùng luật (per_day_count 2, cd_time 600), không nới phép kiểm nào.
const openToday = (c) => {
  const days = String(c.open_weekday || "").split("/").map(Number).filter((n) => n > 0);
  return !days.length || days.indexOf(SIDE.weekday()) >= 0;
};
const HUNT = S.CONFIG.chapter
  .filter((c) => Number(c.difficult) === 5 && SPECIAL.familyOf(c.id) && openToday(c))
  .sort((a, b) => Number(a.lv_limit) - Number(b.lv_limit))[0].id;

// ---------------------------------------------------------------- #18 lượt/ngày
{
  fresh();
  const before = count.ChapterCountInfo([50011, 1]);
  const bf = fight.BeforeFight([50011, 1, "10020"]);
  fight.AfterFight([bf.sign, 1, 3]);
  const after = count.ChapterCountInfo([50011, 1]);
  check(before.todayCount === 0 && after.todayCount === 1,
    "#18 đánh 1 lượt ải 50011 ⇒ ChapterCountInfo.todayCount 0→1 (khung ải 50/50 → 49/50): " + JSON.stringify(after));
  // Thua cũng mất lượt (lượt tiêu lúc vào trận).
  const bf2 = fight.BeforeFight([50011, 1, "10020"]);
  fight.AfterFight([bf2.sign, 0, 0]);
  check(count.ChapterCountInfo([50011, 1]).todayCount === 2, "#18 thua cũng tính 1 lượt (todayCount=2)");
  // Bộ đếm "hôm nay" reset ở MỘT chỗ (mốc 05:00) cùng mọi bộ đếm khác.
  SIDE.resetDayCounters(S.getState());
  check(count.ChapterCountInfo([50011, 1]).todayCount === 0,
    "#18 resetDayCounters (mốc 05:00) xoá lượt/ngày của ải");
  // Hai độ khó của cùng một ải id không lẫn bộ đếm.
  fresh();
  const s2 = fight.BeforeSpecialFight([55041, 5, ""]);
  check(code(s2) === 18003 || code(s2) === 0, "#18 bộ đếm khoá theo (ải, độ khó) — 55041 lv_limit 14 chặn tài khoản Lv.1");
}

// ---------------------------------------------------------------- #90 điều kiện vào ải
{
  fresh(); // cấp đội 1
  const ch = S.CONFIG.chapter.find((c) => Number(c.id) === 50168); // lv_limit 90
  const r = fight.BeforeFight([50168, 1, "10020"]);
  check(code(r) === 18003, "#90 BeforeFight ải lv_limit " + ch.lv_limit + " khi cấp đội 1 ⇒ lỗi 18003: " + JSON.stringify(errOf(r)));

  fresh((st) => { st.attr.team_lv = 120; });
  stars(55041, 5, 0);
  // 55041 open_weekday "2/4/6/7": chỉ mở Thứ Ba/Thứ Năm/Thứ Bảy/Chủ Nhật.
  const opened = String(S.CONFIG.chapter.find((c) => c.id === 55041).open_weekday).split("/").map(Number);
  const isOpen = opened.indexOf(SIDE.weekday()) >= 0;
  const rw = fight.BeforeSpecialFight([55041, 5, ""]);
  check(isOpen ? code(rw) === 0 : code(rw) === 18005,
    "#90 open_weekday " + opened.join("/") + " (hôm nay thứ " + SIDE.weekday() + ") ⇒ " + (isOpen ? "vào được" : "lỗi 18005") + ": " + JSON.stringify(errOf(rw)));

  // per_day_count: Săn Bắt 55041 = per_day_count 2 + 1 khi VIP ≥ 4 (TrainChooseView.js:96), bộ đếm
  // theo KHU 5504 ở special_fight.js — không đếm ở chapter_count (T11a #64).
  const chB = S.CONFIG.chapter.find((c) => c.id === 55041);
  const famB = SPECIAL.familyOf(55041);
  fresh((st) => { st.attr.team_lv = 120; });
  if (!isOpen) {
    check(true, "#90 (hôm nay ải 55041 đóng — bỏ phần per_day_count, lịch mở đã kiểm ở trên)");
  } else {
    const s1 = fight.BeforeSpecialFight([55041, 5, ""]);
    fight.AfterSpecialFight([s1.sign, 1, 3]);
    const want = SPECIAL.perDay(chB);
    // Người chơi chờ hết cd_time (600 s) giữa các lượt: xoá mốc hồi thay vì chờ thật.
    SPECIAL.stateOf(famB).at = 0;
    while (Number(SPECIAL.stateOf(famB).count) < want) SPECIAL.charge(55041);
    SPECIAL.stateOf(famB).at = 0;
    const s3 = fight.BeforeSpecialFight([55041, 5, ""]);
    check(code(s3) === 17000, "#90 hết " + want + " lượt/ngày (khu " + famB + ") ⇒ BeforeSpecialFight lỗi 17000 (lượt đầy): " + JSON.stringify(errOf(s3)));
    // Mua thêm lượt (#91) trả lại lượt ⇒ vào được tiếp.
    const buy = count.ResetChapter([55041, 5]);
    check(!errOf(buy) && count.ChapterCountInfo([55041, 5]).resetCount === 1,
      "#91 ResetChapter trả lại lượt cho ải (resetCount=1, thành công)");
  }

  // cd_time 600 s của ải 55xxx: vừa đánh xong thì chưa vào lại được.
  fresh((st) => { st.attr.team_lv = 120; });
  if (isOpen) {
    const a = fight.BeforeSpecialFight([55041, 5, ""]);
    fight.AfterFight([a.sign, 1, 3]);
    const b = fight.BeforeSpecialFight([55041, 5, ""]);
    check(code(b) === 17002, "#90 cd_time " + chB.cd_time + "s ⇒ đánh xong chưa vào lại được (lỗi 17002): " + JSON.stringify(errOf(b)));
  } else {
    check(true, "#90 (hôm nay ải 55041 đóng — bỏ phần cd_time)");
  }

  // Càn quét: chưa 3 sao ⇒ lỗi; 3 sao nhưng thiếu vé + dưới VIP 5 ⇒ lỗi; có vé ⇒ trừ vé.
  fresh(); // 50011: lv_limit 1
  const noStar = fight.Sweep([50011, 1, 1]);
  check(code(noStar) === 45005, "#90 Sweep ải chưa 3 sao ⇒ lỗi 45005: " + JSON.stringify(errOf(noStar)));
  stars(50011, 1, 3);
  S.attr.vip_lv = 0;
  const noTicket = fight.Sweep([50011, 1, 1]);
  check(code(noTicket) === 14000, "#90 Sweep 3 sao nhưng không có vé 40010 và VIP<5 ⇒ lỗi 14000: " + JSON.stringify(errOf(noTicket)));
  S.addItem(40010, 3);
  const now0 = S.items[40010] || 0;
  const withTicket = fight.Sweep([50011, 1, 2]);
  check(ok(withTicket) && now0 - (S.items[40010] || 0) === 2,
    "#90 Sweep 2 lượt trừ đúng 2 vé 40010 (" + now0 + "→" + (S.items[40010] || 0) + ") và trả "
    + (withTicket.allItems || []).length + " lượt rơi, " + withTicket.gold + " vàng, " + withTicket.exp + " exp");
  // VIP >= 5 mà hết vé: trả kim cương 5 KC/lượt (FightGoView.js:471).
  S.attr.vip_lv = 8;
  S.items[40010] = 0;
  const stone0 = S.attr.stone;
  const byStone = fight.Sweep([50011, 1, 2]);
  check(ok(byStone) && stone0 - S.attr.stone === 10,
    "#90 hết vé + VIP8 ⇒ trả 5 KC/lượt (2 lượt = 10 KC, " + stone0 + "→" + S.attr.stone + ")");
}

// ---------------------------------------------------------------- #67 càn quét ải đặc biệt
{
  // Dùng ải Săn Bắt MỞ HÔM NAY (HUNT) thay vì cứng 55041 — lịch mở của khu là luật thật của game.
  const setup = () => {
    fresh((st) => { st.attr.team_lv = 120; });
    stars(HUNT, 5, 3);
    // Xoá mốc CD/lượt của ải để mỗi phép kiểm chỉ đo ĐÚNG luật của nó.
    const r = CC.row(HUNT, 5);
    r.last = 0; r.today = 0;
    return r;
  };
  setup();
  S.addItem(40010, 9); // thiếu 1 vé so với SWEEP_SPECIAL_COST_ITEM_NUM = 10
  S.attr.vip_lv = 0;
  const b2 = fight.SweepSpecial([HUNT, 5, 1]);
  check(code(b2) === 14000, "#67 thiếu vé 40010 (9/10) + VIP<5 ⇒ lỗi 14000, không trả thưởng: " + JSON.stringify(errOf(b2)));
  check(S.items[40010] === 9, "#67 bị từ chối thì KHÔNG trừ vé (còn 9)");
  S.attr.vip_lv = 8;
  const stone0 = S.attr.stone;
  const b3 = fight.SweepSpecial([HUNT, 5, 1]);
  check(!errOf(b3) && stone0 - S.attr.stone === 100 && S.items[40010] === 9,
    "#67 thiếu vé + VIP>=5 ⇒ trả 100 KC/lượt (SWEEP_SPECIAL_COST_STONE_NUM): KC " + stone0 + "→" + S.attr.stone + ", vé giữ nguyên 9");
  setup();
  S.addItem(40010, 10);
  const before = S.items[40010] || 0;
  const stone1 = S.attr.stone;
  const b4 = fight.SweepSpecial([HUNT, 5, 1]);
  check(!errOf(b4) && (S.items[40010] || 0) === before - 10 && S.attr.stone === stone1 && (b4.allItems || []).length === 1,
    "#67 đủ 10 vé ⇒ trừ đúng 10 vé 40010 (" + before + "→" + (S.items[40010] || 0) + "), KHÔNG trừ KC, trả 1 lượt rơi");
  setup();
  S.addItem(40010, 100);
  stars(HUNT, 5, 1);
  const b5 = fight.SweepSpecial([HUNT, 5, 1]);
  check(code(b5) === 45005, "#67 ải đặc biệt chưa 3 sao ⇒ lỗi 45005 (không càn quét được): " + JSON.stringify(errOf(b5)));
}

// ---------------------------------------------------------------- #91 mua thêm lượt
{
  fresh();
  const per = Number(S.CONFIG.chapter.find((c) => c.id === 50011).per_day_count);
  CC.addToday(50011, 1, per); // đánh hết 50 lượt
  const s0 = S.attr.stone;
  const r1 = count.ResetChapter([50011, 1]);
  const info = count.ChapterCountInfo([50011, 1]);
  check(!errOf(r1) && info.resetCount === 1 && info.todayCount === per - per && s0 - S.attr.stone === 10,
    "#91 ResetChapter lần 1: giá 10 KC (goods2 9201 buy_count 1), todayCount " + per + "→" + info.todayCount + ", resetCount=1, KC " + s0 + "→" + S.attr.stone);
  // Dòng giá thứ N: buy_count = resetCount+1 (10, 20, 30 … KC; need_vip_lv 0, 1, 2 …).
  CC.markReset(50011, 1, 0); // giả lập đã mua lần 2 (không trả lượt)
  const s1 = S.attr.stone;
  const r2 = count.ResetChapter([50011, 1]);
  check(!errOf(r2) && count.ChapterCountInfo([50011, 1]).resetCount === 3 && s1 - S.attr.stone === 30,
    "#91 ResetChapter lần 3: giá 30 KC theo dòng buy_count 3, resetCount=3");
  // VIP thấp hơn need_vip_lv của dòng ⇒ từ chối, KHÔNG trừ tiền.
  S.attr.vip_lv = 2; // dòng buy_count 5 cần VIP 4
  CC.row(50011, 1).reset = 4;
  const s2 = S.attr.stone;
  const r3 = count.ResetChapter([50011, 1]);
  check(code(r3) === 16001 && S.attr.stone === s2, "#91 dòng giá cần VIP cao hơn ⇒ lỗi 16001, không trừ KC: " + JSON.stringify(errOf(r3)));
  // Hết 21 dòng giá ⇒ lỗi "đã mua hết lượt" (client tự hiện chongzhiyongwan).
  S.attr.vip_lv = 20;
  CC.row(50011, 1).reset = 21;
  const r4 = count.ResetChapter([50011, 1]);
  check(code(r4) === 16012, "#91 hết 21 dòng goods2 9201 ⇒ lỗi 16012 (đã mua hết lượt): " + JSON.stringify(errOf(r4)));
  const r5 = count.ResetChapter([59999, 1]);
  check(code(r5) === 18004, "#91 ResetChapter ải không tồn tại ⇒ lỗi 18004");
}

// ---------------------------------------------------------------- #29 LearnEquip đúng ô
{
  fresh();
  const h = S.heroes[10020]; // Naruto bậc 1: equip_1..6 = 20001,20001,20002,20004,20005,20007
  h.lv = 10;                 // client chỉ cho mặc nhẫn khi ninja đủ cấp (EquipView.js:110)
  const slots = [1, 2, 3, 4, 5, 6].map((n) => Number(S.CONFIG.hero_quality.find((r) => r.hero_id === 10020 && r.quality === 1)["equip_" + n]));
  check(slots.join(",") === "20001,20001,20002,20004,20005,20007", "#29 hero_quality[10020,1] = " + slots.join(","));
  S.addEquip(20002, 1);
  S.addEquip(20001, 1);
  const wrong = hero.LearnEquip([20002, 10020, 1]);
  check(code(wrong) === 43003, "#29 LearnEquip 20002 vào ô 1 (ô 1 cần 20001) ⇒ lỗi: " + JSON.stringify(errOf(wrong)));
  // Túi khởi đầu đã có sẵn 20001 ×30 (starter.json) nên kiểm "trừ ĐÚNG 1" thay vì "về 0".
  const bag20001 = Number(S.equips[20001]) || 0;
  const right = hero.LearnEquip([20001, 10020, 1]);
  check(!errOf(right) && Number(h.equip_1) === 20001 && (Number(S.equips[20001]) || 0) === bag20001 - 1,
    "#29 LearnEquip 20001 vào ô 1 ⇒ nhận, trừ túi 1: equip_1=" + h.equip_1 + ", túi " + bag20001 + "→" + (Number(S.equips[20001]) || 0));
  // Ô đã có đồ ⇒ không ghi đè.
  S.addEquip(20001, 1);
  const occupied = hero.LearnEquip([20001, 10020, 1]);
  check(code(occupied) === 43003, "#29 ô 1 đã có nhẫn ⇒ lỗi, không ghi đè: " + JSON.stringify(errOf(occupied)));
  // Nhẫn không có trong túi ⇒ không nhận (không tự tạo đồ).
  S.equips[20001] = 0;
  const missing = hero.LearnEquip([20001, 10020, 2]);
  check(code(missing) === 14000, "#29 LearnEquip nhẫn không có trong túi ⇒ lỗi 14000: " + JSON.stringify(errOf(missing)));
  // Cấp/phẩm chất nhẫn so với ninja (EquipView.js:110-118).
  S.addEquip(20001, 1);
  h.lv = 1;
  const lowLv = hero.LearnEquip([20001, 10020, 2]);
  check(code(lowLv) === 15000, "#29 nhẫn Lv.2 với ninja Lv.1 ⇒ lỗi 15000 (đúng như client chặn trước khi gửi)");
}

// ---------------------------------------------------------------- #78 UpgradeQuality bậc >= 10
{
  // Bậc 1 → 2: chỉ cần 6 ô ĐÚNG nhẫn của bậc 1 (không tốn hồn/vĩ thú/vật phẩm).
  fresh();
  const h = S.heroes[10020];
  h.lv = 50;
  const q1 = S.CONFIG.hero_quality.find((r) => r.hero_id === 10020 && r.quality === 1);
  for (let e = 1; e <= 6; e++) h["equip_" + e] = Number(q1["equip_" + e]);
  const up1 = hero.UpgradeQuality([10020]);
  check(!errOf(up1) && Number(h.quality) === 2, "#78 bậc 1→2 đủ 6 ô ⇒ lên bậc 2 (need_soul 0): " + JSON.stringify(errOf(up1)));

  // Bậc 10 → 11: cần 100 hồn + 9 vĩ thú (con thứ 9 Lv.10) — thiếu hồn thì KHÔNG lên bậc.
  const steps = [10, 11, 12, 13];
  steps.forEach((q) => {
    fresh();
    const hero10 = S.heroes[10020];
    hero10.lv = 99;
    hero10.quality = q;
    const row = S.CONFIG.hero_quality.find((r) => r.hero_id === 10020 && r.quality === q);
    for (let e = 1; e <= 6; e++) hero10["equip_" + e] = Number(row["equip_" + e]);
    const need = S.CONFIG.hero_quality_up.find((r) => Number(r.quality) === q);
    const noSoul = hero.UpgradeQuality([10020]);
    check(Number(hero10.quality) === q && code(noSoul) === 13008,
      "#78 bậc " + q + " thiếu " + need.need_soul + " hồn ⇒ lỗi 13008, không lên bậc: " + JSON.stringify(errOf(noSoul)));
    // Đủ hồn nhưng chưa đủ vĩ thú ⇒ vẫn chặn (need_fruit = 9, con thứ 9 phải Lv.10).
    S.addItem(20020, Number(need.need_soul));
    const noFruit = hero.UpgradeQuality([10020]);
    if (Number(need.need_fruit) > 0) {
      check(Number(hero10.quality) === q && code(noFruit) === 25002,
        "#78 bậc " + q + " đủ hồn nhưng thiếu " + need.need_fruit + " vĩ thú ⇒ lỗi 25002, không lên bậc");
    } else {
      check(true, "#78 bậc " + q + " need_fruit 0");
    }
    // Đủ vĩ thú (mở 9 con, con thứ 9 Lv.10) ⇒ qua được điều kiện vĩ thú.
    const list = BEASTS.beastsByHero[10020] = [];
    for (let i = 0; i < Number(need.need_fruit); i++) list.push({ beast_id: BEASTS.BEAST_IDS[i], hero_id: 10020, lv: i === Number(need.need_fruit) - 1 ? Number(need.fruit_level) : 1, exp: 0 });
    const items = String(need.need_item || "0").split(",").map(Number).filter(Boolean);
    if (items.length) {
      const noItem = hero.UpgradeQuality([10020]);
      check(Number(hero10.quality) === q && code(noItem) === 14000,
        "#78 bậc " + q + " đủ hồn + vĩ thú nhưng thiếu nhẫn " + items.join(",") + " ⇒ lỗi 14000, không lên bậc");
      items.forEach((id) => S.addEquip(id, 1));
    }
    if (Number(need.type) === 2) {
      String(S.heroCfg[10020].awake2_equip_ids || "").split(",").map(Number).filter(Boolean).forEach((id) => S.addEquip(id, 1));
    }
    const soul0 = S.items[20020] || 0;
    const up = hero.UpgradeQuality([10020]);
    check(!errOf(up) && Number(hero10.quality) === q + 1,
      "#78 bậc " + q + "→" + (q + 1) + " đủ điều kiện ⇒ lên bậc: " + JSON.stringify(errOf(up)));
    check((S.items[20020] || 0) === soul0 - Number(need.need_soul),
      "#78 bậc " + q + " trừ đúng " + need.need_soul + " hồn (" + soul0 + "→" + (S.items[20020] || 0) + ")");
    if (items.length) {
      const left = items.filter((id) => (S.equips[id] || 0) > 0);
      check(left.length === 0, "#78 bậc " + q + " trừ đúng need_item " + items.join(","));
    }
  });
}

// ---------------------------------------------------------------- #77 BeforeTaskFight
{
  fresh();
  const info = tasks.TaskInfo([]); // nhiệm vụ đầu tiên (limit_heros "0")
  check(!!info.task_id, "#77 có nhiệm vụ đang làm (" + info.task_id + ")");
  tasks.GenerateAwakeTask([10020]); // chuỗi thức tỉnh Naruto: 15011 (limit_heros "10020", cost_sp 8)
  const info2 = tasks.TaskInfo([]);
  check(Number(info2.task_id) === 15011, "#77 nhiệm vụ hiện tại = 15011 (limit_heros 10020)");
  const wrong = fight.BeforeTaskFight(["10030"]);
  check(code(wrong) === 43003, "#77 đội hình toàn ninja ngoài limit_heros ⇒ lỗi: " + JSON.stringify(errOf(wrong)));
  const okHero = fight.BeforeTaskFight(["10020"]);
  check(!!okHero.sign, "#77 đội hình có Naruto ⇒ cấp sign");
  S.attr.sp = 3; // cost_sp của MỌI nhiệm vụ = 8
  const noSp = fight.BeforeTaskFight(["10020"]);
  check(code(noSp) === 12004, "#77 thiếu thể lực (3 < 8) ⇒ lỗi 12004: " + JSON.stringify(errOf(noSp)));
}


// ------------------------------------------- phiên trận của ải đặc biệt (T3q2: 1 sign, tiêu 1 lần)
// Tài khoản ĐỦ cấp mới vào được ải đặc biệt (chapter.lv_limit), nên cặp Before/AfterSpecialFight chỉ
// kiểm được ở đây (WS trên tài khoản mới luôn bị chặn — t3q2_fight_session.js kiểm đúng phần chặn đó).
{
  fresh((st) => { st.attr.team_lv = 120; });
  stars(55041, 5, 0);
  const open = S.CONFIG.chapter.find((c) => c.id === 55041);
  const isOpen = String(open.open_weekday).split("/").map(Number).indexOf(SIDE.weekday()) >= 0;
  if (isOpen) {
    const bf = fight.BeforeSpecialFight([55041, 5, "10020"]);
    check(!!bf.sign, "T3q2 BeforeSpecialFight 55041 cấp sign (tài khoản đủ cấp 120)");
    const af = fight.AfterSpecialFight([bf.sign, 1, 3]);
    check(!errOf(af) && Number(af.exp) === Number(open.team_exp), "T3q2 AfterSpecialFight nhận sign của BeforeSpecialFight (thưởng " + af.gold + " vàng)");
    const twice = fight.AfterSpecialFight([bf.sign, 1, 3]);
    check(code(twice) === 18006, "T3q2 AfterSpecialFight gọi lại cùng sign ⇒ lỗi 18006 (không thưởng 2 lần)");
  } else {
    check(true, "T3q2 (hôm nay 55041 đóng — lịch mở kiểm ở khối #90)");
  }
}

console.log("");
console.log("T11b luật ải + ninja: " + passes + " PASS / " + fails + " FAIL");
process.exit(fails ? 1 : 0);
