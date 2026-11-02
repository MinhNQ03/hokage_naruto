// Test cho work/tools/spec/oracle_modes.js: mỗi kỳ vọng đối chiếu số THẬT trong
// ConfigData.json (không hard-code số ngoài config), in PASS/FAIL và trả exit code.
// Chạy: node work/tools/spec/oracle_modes.test.js
const assert = require("assert");
const O = require("./oracle_modes");

let pass = 0;
let fail = 0;
const cases = [];
function check(name, fn) {
  cases.push({ name, fn });
}

// --- Hoạt động: kind hợp lệ theo ACTIVITI_TITLE (hoat_dong.md mục 1) ---
check("ACTIVITI_TITLE có 4 nhóm thẻ + tổng 54 kind", () => {
  const g = O.activityKindGroups();
  assert.strictEqual(g.length >= 4, true);
  assert.strictEqual(g.slice(0, 4).reduce((n, x) => n + x.length, 0), 54);
});
check("activityCardOf: kind thẻ 1/2/3/4 và kind lạ -> 99", () => {
  const g = O.activityKindGroups();
  assert.strictEqual(O.activityCardOf(g[0][0]), 1);
  assert.strictEqual(O.activityCardOf(g[1][0]), 2);
  assert.strictEqual(O.activityCardOf(g[2][0]), 3);
  assert.strictEqual(O.activityCardOf(g[3][0]), 4);
  assert.strictEqual(O.activityCardOf(123456), 99);
});
check("newAccountProcess: types 7 = 1 sau lần đăng nhập, còn lại 0", () => {
  assert.strictEqual(O.newAccountProcess(7, true), 1);
  assert.strictEqual(O.newAccountProcess(7, false), 0);
  assert.strictEqual(O.newAccountProcess(12, true), 0);
});

// --- Cốt truyện / ải ---
check("ải 50011: 6 thể lực, 6 team exp, 12 hero exp, 500 vàng (chapter.cost_sp/team_exp/hero_exp/coin)", () => {
  assert.deepStrictEqual(O.chapterCost(50011), { sp: 6, teamExp: 6, heroExp: 12, gold: 500 });
});
check("ải không tồn tại → null", () => {
  assert.strictEqual(O.chapterCost(1), null);
});
check("sao = 3 - số ninja chết, tối thiểu 1 (FightScene.js:575)", () => {
  assert.strictEqual(O.starsForDeaths(0), 3);
  assert.strictEqual(O.starsForDeaths(1), 2);
  assert.strictEqual(O.starsForDeaths(2), 1);
  assert.strictEqual(O.starsForDeaths(5), 1);
});
check("vàng thắng ải: ×3 chỉ khi lần đầu 3 sao và ải < 55000", () => {
  assert.strictEqual(O.goldForClear(50011, 3, true), 1500);
  assert.strictEqual(O.goldForClear(50011, 3, false), 500);
  assert.strictEqual(O.goldForClear(50011, 2, true), 500);
  assert.strictEqual(O.goldForClear(55001, 3, true), 0 * 3); // ải Thí luyện: coin = 0
});
check("rơi đồ ải 50011 = box 10011, 1–2 món, pool type equip 20001", () => {
  const d = O.chapterDrops(50011);
  assert.strictEqual(d.boxId, 10011);
  assert.strictEqual(d.min, 1);
  assert.strictEqual(d.max, 2);
  assert.strictEqual(d.pool.length, 1);
  assert.strictEqual(d.pool[0].kind, "equip");
  assert.strictEqual(d.pool[0].item_id, 20001);
});
check("lượt/ngày = per_day_count * (multi+1) (FightGoView.js:692)", () => {
  assert.strictEqual(O.chapterAttempts(50011, 0), 50);
  assert.strictEqual(O.chapterAttempts(51011, 0), 10);
  assert.strictEqual(O.chapterAttempts(50011, 1), 100);
});
check("mua thêm lượt: goods2 id 9201 dòng resetCount+1", () => {
  const rows = O.CONF.goods2.filter((r) => r.id === 9201);
  assert.ok(rows.length >= 2, "goods2 9201 phải có ít nhất 2 dòng");
  assert.strictEqual(O.extraAttemptRow(0), rows[1]);
  assert.strictEqual(O.extraAttemptRow(99), null);
});
check("càn quét tối đa = min(lượt còn, vé, 10) (FightGoView.js:699)", () => {
  assert.strictEqual(O.sweepMaxCount(50, 3), 3);
  assert.strictEqual(O.sweepMaxCount(2, 9), 2);
  assert.strictEqual(O.sweepMaxCount(50, 0), 10);
  assert.strictEqual(O.sweepMaxCount(5, 20), 5);
});
check("rương sao trang 1: 24/48/72 sao, thưởng KC 50/100/200 + team exp 100/200/300 + 1 vật phẩm", () => {
  const boxes = O.starBoxes(1);
  assert.deepStrictEqual(boxes.map((b) => b.target_count), [24, 48, 72]);
  assert.deepStrictEqual(boxes.map((b) => b.id), [90001, 90002, 90003]);
  assert.deepStrictEqual(O.achievementRewards(90001), [
    { kind: "stone", item_id: 0, amount: 50 },
    { kind: "team_exp", item_id: 0, amount: 100 },
    { kind: "item", item_id: 10030, amount: 1 },
  ]);
  assert.deepStrictEqual(O.achievementRewards(90003), [
    { kind: "stone", item_id: 0, amount: 200 },
    { kind: "team_exp", item_id: 0, amount: 300 },
    { kind: "item", item_id: 60030, amount: 1 },
  ]);
});
check("16 trang rương sao, mỗi trang đúng 3 rương (achievement target_type 8)", () => {
  const pages = new Set(O.starBoxes().map((b) => b.target_quality));
  assert.strictEqual(pages.size, 16);
  assert.strictEqual(O.starBoxes().length, 48);
});
check("số ải mỗi độ khó khớp config (Thường/Elite/Anh Hùng/Ác Mộng = 128)", () => {
  const c = O.chapterCounts();
  assert.deepStrictEqual(c, { normal: 128, elite: 128, hero: 128, nightmare: 128 });
});
check("thành tựu qua ải 50011 (id 10001) thưởng kim cương 20", () => {
  assert.deepStrictEqual(O.achievementRewards(10001), [{ kind: "stone", item_id: 0, amount: 20 }]);
});

// --- Cấp đội / thể lực ---
check("cấp 1: 60 thể lực, cấp 10: 78, cấp 60: 178 (level.init_sp)", () => {
  assert.strictEqual(O.maxStamina(1), 60);
  assert.strictEqual(O.maxStamina(10), 78);
  assert.strictEqual(O.maxStamina(60), 178);
  assert.strictEqual(O.maxStamina(999), null);
});
check("exp lên cấp kế của cấp 1 = 10 (level.upg_exp)", () => {
  assert.strictEqual(O.teamExpToNext(1), 10);
});
check("hồi thể lực: INTERVAL_SP=20 (J67), PER_SP_ADD=1 → 5 thể lực = 100s", () => {
  assert.strictEqual(O.staminaRegenSeconds(5), 100);
  assert.strictEqual(O.staminaRegenSeconds(0), 0);
});
check("cấp mở chế độ lấy từ global_var: Đấu trường 10, Tháp 60, Học viện 52, Tranh Bá 30", () => {
  assert.strictEqual(O.openLevel("ARENA_OPEN_LV"), 10);
  assert.strictEqual(O.openLevel("TOWER_OPEN_LV"), 60);
  assert.strictEqual(O.openLevel("SCHOOL_OPEN_LV"), 52);
  assert.strictEqual(O.openLevel("NINJA_FIGHT_OPEN_LV"), 30);
});

// --- Tháp Thất Lạc / Tháp vô hạn ---
check("tháp thường 35 tầng, giá rương 1..4 = 0/100/150/200 kim cương (LostTowerView.js:373, TOWER_BOX_*)", () => {
  assert.strictEqual(O.towerMaxLayer(), 35);
  assert.deepStrictEqual(O.towerBoxPrices(), [0, 100, 150, 200]);
  assert.strictEqual(O.towerBoxPrice(1), 0);
  assert.strictEqual(O.towerBoxPrice(4), 200);
});
check("mở tháp cần cấp 60, skip tầng giá 900 (global_var)", () => {
  assert.strictEqual(O.TH.openLv, 60);
  assert.strictEqual(O.TH.skipCost, 900);
  assert.strictEqual(O.openLevel("TOWER_OPEN_LV"), 60);
});
check("tháp vô hạn: id ải = start + tầng (Chapter.js:37-57)", () => {
  assert.strictEqual(O.endlessTowerStart(10), 85000);
  assert.strictEqual(O.endlessTowerChapter(10, 1), 85001);
  assert.strictEqual(O.endlessTowerChapter(14, 1), 105001);
  assert.strictEqual(O.endlessTowerStart(9), null);
});
check("số tầng mỗi tháp vô hạn = số ải của difficult đó (300/200/200/200/200)", () => {
  assert.deepStrictEqual(
    [10, 11, 12, 13, 14].map(O.endlessTowerLayers),
    [300, 200, 200, 200, 200]
  );
});
check("bảng tower phủ hạng 1..1000, hạng 1 → rương 82021..82024", () => {
  const r1 = O.towerRankRow(1);
  assert.strictEqual(r1.rank_start, 1);
  assert.deepStrictEqual([r1.box_id_1, r1.box_id_2, r1.box_id_3, r1.box_id_4], [82021, 82022, 82023, 82024]);
  assert.deepStrictEqual(
    [r1.weight_1, r1.weight_2, r1.weight_3, r1.weight_4],
    [9, 85, 55, 25]
  );
  assert.strictEqual(O.towerRankRow(1000).rank_start, 951);
  assert.strictEqual(O.towerRankRow(1001), null);
  assert.strictEqual(O.towerRankRow(0), null);
});
check("làm mới tháp: goods2 17001 (tháp 10), 19001..19004 (tháp 11..14)", () => {
  assert.strictEqual(O.towerRefreshGoodsId(10), 17001);
  assert.strictEqual(O.towerRefreshGoodsId(14), 19004);
  const rows = O.CONF.goods2.filter((r) => r.id === 17001);
  assert.strictEqual(rows[0].price, 0); // lần làm mới đầu miễn phí
  assert.strictEqual(rows[1].price, 15000); // lần sau 15.000 kim cương
});

// --- Chế độ theo ải + thưởng hạng (đấu trường / tranh bá / boss / bang hội) ---
check("box 80001 = vàng 100.000 + KC 1.000 + điểm đấu trường 1.000 (box_drop type 4/5/9)", () => {
  assert.deepStrictEqual(O.boxRewards(80001).map((r) => [r.kind, r.amount]), [
    ["gold", 100000], ["stone", 1000], ["arena_point", 1000],
  ]);
});
check("bội số box: multi = 1 → ×2 (thư thưởng hạng dùng params.multi+1)", () => {
  assert.deepStrictEqual(O.boxRewards(80017, 1).map((r) => r.amount), [38000, 200, 200]);
});
check("hạng đấu trường 1 → 3 box 80001/81001/81101 (arena_rank_box)", () => {
  const rows = O.arenaRankBox(1);
  assert.strictEqual(rows.box_id, 80001);
  assert.strictEqual(rows.box_id2, 81001);
  assert.strictEqual(rows.box_id_3, 81101);
  const r = O.arenaRankRewards(1);
  assert.deepStrictEqual(r.main.map((x) => x.kind), ["gold", "stone", "arena_point"]);
  assert.deepStrictEqual(r.extra.map((x) => [x.kind, x.amount]), [["shadow_coin", 200], ["stone", 1000]]);
  assert.deepStrictEqual(r.third.map((x) => [x.kind, x.item_id, x.amount]), [["item", 10420, 89], ["stone", 0, 890], ["gold", 0, 890000]]);
});
check("hạng đấu trường 101–200 → box 80017; hạng 201 không có thưởng", () => {
  assert.strictEqual(O.arenaRankBox(150).box_id, 80017);
  assert.strictEqual(O.arenaRankBox(200).box_id, 80017);
  assert.strictEqual(O.arenaRankBox(201), null);
  assert.strictEqual(O.arenaRankRewards(201), null);
  assert.strictEqual(O.arenaRankBox(20).box_id, 80011);
});
check("bang chiến: war_rank_box phủ hạng 1..15000, hạng 10001→80029, hạng 15001→null", () => {
  assert.strictEqual(O.warRankBox(1).box_id, 80001);
  assert.strictEqual(O.warRankBox(10001).box_id, 80029);
  assert.strictEqual(O.warRankBox(15000).box_id, 80029);
  assert.strictEqual(O.warRankBox(15001), null);
});
check("đấu nhóm: hạng 1 → 50 điểm, hạng 101–200 → 11 điểm (arenateam_rank_box.point)", () => {
  assert.strictEqual(O.arenaTeamPoint(1), 50);
  assert.strictEqual(O.arenaTeamPoint(150), 11);
  assert.strictEqual(O.arenaTeamPoint(201), null);
});
check("mùa đấu bang: hạng 1..20 → box 81151..81155 (cs_group_fight_season_rank_box)", () => {
  assert.strictEqual(O.groupFightSeasonBox(1).box_id, 81151);
  assert.strictEqual(O.groupFightSeasonBox(20).box_id, 81155);
  assert.strictEqual(O.groupFightSeasonBox(21), null);
});
check("liên server: 9 tier cấp 70..230; cấp 70 hạng 101–200 → 81959, cấp <70 → null", () => {
  assert.strictEqual(O.csArenaRankBox(70, 1).box_id, 81951);
  assert.strictEqual(O.csArenaRankBox(70, 150).box_id, 81959);
  assert.strictEqual(O.csArenaRankBox(69, 1), null);
  assert.strictEqual(O.csWorldBossRankBox(230, 1).box_id, 81951);
  assert.strictEqual(O.csWorldBossRankBox(100, 5).box_id, O.csArenaRankBox(90, 5).box_id);
});
check("Thí luyện = difficult 4: 27 ải 55001..55029, 6 thể lực, 5 lượt/ngày", () => {
  const m = O.modeChapters(O.DIFFICULT.trial);
  assert.strictEqual(m.count, 27);
  assert.strictEqual(m.firstId, 55001);
  assert.strictEqual(m.lastId, 55029);
  assert.deepStrictEqual(m.sp, [6]);
  assert.deepStrictEqual(m.perDay, [5]);
});
check("Săn bắt = difficult 5: 18 ải 55031..55049, 2 lượt/ngày", () => {
  const m = O.modeChapters(O.DIFFICULT.hunt);
  assert.strictEqual(m.count, 18);
  assert.strictEqual(m.firstId, 55031);
  assert.deepStrictEqual(m.perDay, [2]);
});
check("Chinh phục = difficult 8: 35 ải 55051..55097, 10 thể lực, 2 lượt/ngày", () => {
  const m = O.modeChapters(O.DIFFICULT.tails);
  assert.strictEqual(m.count, 35);
  assert.strictEqual(m.firstId, 55051);
  assert.strictEqual(m.lastId, 55097);
  assert.deepStrictEqual(m.sp, [10]);
});
check("Học viện = difficult 9: 49 ải khớp số dòng bảng school; Tranh bá = 45 ải (15 × 3 độ khó)", () => {
  assert.strictEqual(O.modeChapters(O.DIFFICULT.school).count, Object.keys(O.school).length);
  assert.strictEqual(O.modeChapters(O.DIFFICULT.crusade).count, 45);
  assert.strictEqual(O.modeChapters(O.DIFFICULT.mission).count, 339);
  assert.strictEqual(O.modeChapters(99), null);
});
check("lịch mở Thí luyện: các nhóm thứ 2/4/7, 2/5/7, 3/6/7 (chapter.open_weekday)", () => {
  assert.deepStrictEqual(O.openWeekdays(O.DIFFICULT.trial), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepStrictEqual(O.modeChapters(O.DIFFICULT.crusade).weekdays, [0]); // Tranh Bá mở hằng ngày
  assert.strictEqual(O.chapterOpenAt(O.DIFFICULT.crusade, 3, 6), true);
});
check("lịch mở của từng ải + mốc 05:00 (chapter.open_weekday)", () => {
  assert.deepStrictEqual(O.chapterOpenWeekdays(55001), [1, 4, 7]); // thứ 2 / 5 / CN
  assert.deepStrictEqual(O.chapterOpenWeekdays(55031), [1, 3, 5, 7]);
  assert.deepStrictEqual(O.chapterOpenWeekdays(60001), [0]); // Tranh Bá mở hằng ngày
  assert.strictEqual(O.chapterOpenWeekdays(1), null);
  assert.strictEqual(O.chapterOpenAt(55001, 1, 6), true);
  assert.strictEqual(O.chapterOpenAt(55041, 1, 12), false); // 55041 mở 2/4/6/7 → thứ Hai trưa đóng
  assert.strictEqual(O.chapterOpenAt(55041, 1, 4), true); // thứ Hai 4h sáng = còn cửa sổ Chủ Nhật
  assert.strictEqual(O.chapterOpenAt(55001, 3, 12), false);
  assert.strictEqual(O.chapterOpenAt(60001, 3, 12), true);
});
check("cấp mở từng chế độ theo global_var.*_OPEN_LV", () => {
  assert.deepStrictEqual(O.modeOpenLevels(), {
    arena: 10, darkArena: 52, csArena: 70, csDarkArena: 70, school: 52, task: 40,
    group: 30, ninjaFight: 30, hunt: 14, trial: 25, beast: 45, treasure: 30, tower: 60,
    war: 70, gem: 80,
  });
  assert.strictEqual(O.modeOpenLevel("SCHOOL_OPEN_LV"), 52);
  assert.strictEqual(O.modeOpenLevel("KHONG_CO"), null);
});

check("học viện: 49 khoá, 10.000–200.000 vàng, 38 khoá phải đánh ải (school.training_cost/need_fight)", () => {
  assert.deepStrictEqual(O.schoolCostRange(), { min: 10000, max: 200000, count: 49 });
  const c = O.schoolCost(1101);
  assert.strictEqual(c.gold, 10000);
  assert.strictEqual(c.stone, 0);
  assert.strictEqual(c.needFight, false);
  assert.strictEqual(c.chapterId, 81101);
  assert.deepStrictEqual(c.advIds, [1201, 1202, 1203]);
  assert.deepStrictEqual(c.advWeights, [30, 10, 10]);
  assert.strictEqual(O.schoolCost(1520).quickStone, 200);
  assert.strictEqual(O.schoolCost(1520).needFight, true);
  assert.strictEqual(O.schoolCost(1), null);
  const needFight = O.CONF.school.filter((r) => Number(r.need_fight) === 1).length;
  assert.strictEqual(needFight, 38);
});
check("nhiệm vụ: 337 dòng, 143 đầu chuỗi, nhiệm vụ 11011 thưởng 10.000 vàng + 10 team exp + box 91011", () => {
  assert.strictEqual(O.CONF.task.length, 337);
  assert.strictEqual(O.taskChainHeads().length, 143);
  const r = O.taskRewards(11011);
  assert.strictEqual(r.gold, 10000);
  assert.strictEqual(r.teamExp, 10);
  assert.strictEqual(r.sp, 8);
  assert.strictEqual(r.chapterId, 71011);
  assert.strictEqual(r.nextId, 11012);
  assert.deepStrictEqual(r.box.map((x) => [x.kind, x.item_id, x.amount]), [["item", 10020, 3], ["equip_debris", 30603, 3], ["equip_debris", 30605, 3]]);
  assert.strictEqual(O.taskRewards(1), null);
});

check("box thưởng của ải lấy từ bảng chapter_box (ải đặc biệt KHÔNG phải chapterId-40000)", () => {
  assert.strictEqual(O.chapterBoxId(50011), 10011); // ải thường: trùng công thức -40000
  assert.strictEqual(O.chapterBoxId(55041), 40041); // Săn Bắt: -15000, không phải 15041
  assert.strictEqual(O.chapterBoxId(55001), 40001); // Thí luyện
  assert.strictEqual(O.chapterBoxId(55051), 40051); // Chinh phục
  assert.strictEqual(O.chapterBoxId(60001), 60012); // Tranh Bá
  assert.strictEqual(O.chapterBoxId(81101), 96101); // Học viện
  assert.strictEqual(O.chapterBoxId(71011), null); // nhiệm vụ: thưởng qua task.box_id
  assert.strictEqual(O.chapterBoxRewards(55041)[0].kind, "item");
  assert.strictEqual(O.chapterBoxRewards(71011), null);
});
check("nhiệm vụ theo bậc D/C/B/A/S = 14/10/33/30/250 dòng (task.lv)", () => {
  assert.deepStrictEqual(O.taskGradeCounts(), { D: 14, C: 10, B: 33, A: 30, S: 250 });
});
check("nhiệm vụ Thức Tỉnh: 113 ninja can_awake, 45 id nhiệm vụ S được trỏ tới", () => {
  assert.strictEqual(O.canAwakeHeroCount(), 113);
  assert.strictEqual(O.awakeTaskIds().length, 45);
  assert.ok(O.awakeTaskIds().includes(16641)); // id đầu chuỗi thức tỉnh
  assert.strictEqual(O.awakeTaskIds().includes(15011), false); // dòng S mồ côi, không ninja nào trỏ
  assert.ok(O.awakeTaskIds().every((id) => O.taskRow(id) !== null));
});

for (const c of cases) {
  try {
    c.fn();
    pass++;
    console.log("PASS " + c.name);
  } catch (e) {
    fail++;
    console.log("FAIL " + c.name + " → " + e.message.split("\n")[0]);
  }
}
console.log(`\n${pass} PASS / ${fail} FAIL (${cases.length} case)`);
process.exit(fail ? 1 : 0);
