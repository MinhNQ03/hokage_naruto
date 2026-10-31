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
check("hồi thể lực: INTERVAL_SP=60, PER_SP_ADD=1 → 5 thể lực = 300s", () => {
  assert.strictEqual(O.staminaRegenSeconds(5), 300);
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
