// Tự kiểm oracle.js (nhóm TSa). Chạy: node work/tools/spec/oracle.test.js
// Mỗi case in PASS/FAIL; exit code 1 nếu có FAIL. Số kỳ vọng ở đây lấy trực tiếp từ ConfigData.json
// (ghi bảng.cột cạnh mỗi case) và KHÔNG lấy từ chính hàm đang kiểm.
const O = require("./oracle");

let fail = 0, total = 0;
function eq(name, got, want) {
  total++;
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g === w) {
    console.log("PASS " + name + " = " + g);
  } else {
    fail++;
    console.log("FAIL " + name + ": got " + g + " want " + w);
  }
}

// --- tài khoản mới: global_var INIT_* (account.md mục 1)
const acc = O.newAccountState();
eq("newAccountState.gold (INIT_GOLD)", acc.gold, 1000000);
eq("newAccountState.stone (INIT_STONE)", acc.stone, 10000);
eq("newAccountState.vip_lv (INIT_VIP)", acc.vip_lv, 8);
eq("newAccountState.team_lv", acc.team_lv, 1);
eq("newAccountState.sp (level[1].init_sp)", acc.sp, 60);
// Loadout khởi đầu đọc từ work/server/data/starter.json (nguồn: bảng so ảnh starter_match.json), nên
// test chỉ kiểm "oracle khớp FILE", còn "file khớp ảnh" do tests/t4a_new_account.js kiểm.
const STARTER = O.STARTER;
eq("newAccountState.heroes = starter.json", acc.heroes, STARTER.heroes.map((h) => Number(h.id)));
eq("newAccountState.equips = starter.json", Object.keys(acc.equips).map(Number), STARTER.equips.map((e) => Number(e.id)));
eq("newAccountState.items = starter.json", acc.items, Object.fromEntries(STARTER.items.map((i) => [Number(i.id), Number(i.amount)])));

// --- đổi tên: global_var.CHANGE_NAME_COST_STONE = 100
eq("renameCost(tên rỗng)", O.renameCost(""), 0);
eq("renameCost(đã có tên)", O.renameCost("Nhẫn Giả 123"), 100);

// --- rương miễn phí đầu: box_drop của 50013/50023 (mỗi rương 1 dòng type 3)
eq("firstBoxHeroes", O.firstBoxHeroes(), [10250, 10020]);

// --- bảng level
eq("teamLevelRow(1).upg_exp", O.teamLevelRow(1).upg_exp, 10);
eq("staminaCap(1)", O.staminaCap(1), 60);
eq("staminaCap(2) = 60+2", O.staminaCap(2), 62);
eq("staminaCap(270)", O.staminaCap(270), 598);
eq("maxTeamLevel", O.maxTeamLevel(), 270);

// --- exp đội: level[1].upg_exp = 10
eq("afterTeamExp(1,0,+6)", O.afterTeamExp(1, 0, 6), { team_lv: 1, team_exp: 6 });
eq("afterTeamExp(1,6,+6) lên cấp 2", O.afterTeamExp(1, 6, 6), { team_lv: 2, team_exp: 2 });

// --- thể lực: INTERVAL_SP = 20 (J67: hồi 1 điểm/20 giây), PER_SP_ADD = 1, trần level[1].init_sp = 60
eq("staminaAt(50, t0, t0+180s, lv1)", O.staminaAt(50, 1000, 1180, 1), 59);
eq("staminaAt không vượt trần", O.staminaAt(59, 1000, 1000 + 600, 1), 60);

// --- mở khoá theo cấp: ARENA_OPEN_LV=10, BEAST_OPEN_LV=1, SCHOOL_OPEN_LV=52
const u1 = O.teamLevelUnlocks(1);
eq("lv1 ARENA_OPEN_LV đóng", u1.ARENA_OPEN_LV, { need: 10, open: false });
eq("lv1 BEAST_OPEN_LV mở", u1.BEAST_OPEN_LV, { need: 1, open: true });
const u52 = O.teamLevelUnlocks(52);
eq("lv52 SCHOOL_OPEN_LV mở", u52.SCHOOL_OPEN_LV, { need: 52, open: true });
eq("lv52 ARENA mở", u52.ARENA_OPEN_LV.open, true);

// --- trần cấp ninja: HERO_UPGRADE_LIMIT = 10
eq("heroLevelCap(1) = 10", O.heroLevelCap(1), 10);
eq("heroLevelCap(50) = 50", O.heroLevelCap(50), 50);
// hero_level: lv1 = 10, lv2 = 25, lv3 = 35, lv4 = 45
eq("expectedHeroLevelAfterExp(1,0,+100)@team1", O.expectedHeroLevelAfterExp(10070, 1, 0, 100, 1), { lv: 4, exp: 30 });
// hero_level[10].upg_exp = 180; ở trần client đổ exp tới đúng maxExp (UpgradeView.js:418-424)
eq("expectedHeroLevelAfterExp kẹp exp ở trần 10", O.expectedHeroLevelAfterExp(10070, 10, 0, 500, 1), { lv: 10, exp: 180 });
eq("expectedHeroLevelAfterExp(1,0,+5)", O.expectedHeroLevelAfterExp(10070, 1, 0, 5, 1), { lv: 1, exp: 5 });

// --- chỉ số hero: hero_quality[10010:1] hp=539 inc=53, atk=74 inc=7
eq("heroStats(10010,1,1).hp", O.heroStats(10010, 1, 1).hp, 539);
eq("heroStats(10010,1,2).hp", O.heroStats(10010, 1, 2).hp, 592);
eq("heroStats(10010,1,2).atk", O.heroStats(10010, 1, 2).atk, 81);

// --- sách EXP: item 10020.add_exp = 500
eq("booksNeeded(10020, 600)", O.booksNeeded(10020, 600), 2);
eq("booksNeeded(10030, 1000)", O.booksNeeded(10030, 1000), 1);

// --- bán: item 10010.sell_price = 300; equip 20001.offer_pc = 100
eq("sellGold(10010,2)", O.sellGold(10010, 2), 600);
eq("sellEquipGold(20001,1)", O.sellEquipGold(20001, 1), 100);

// --- ghép mảnh: item 30101 (merge 20101, com_coin 1000), equip 20101.forge_amount = 3
eq("compoundNeed(30101)", O.compoundNeed(30101), { chips: 3, gold: 1000, out: 20101 });

// --- dùng hộp: type 12 dùng 10, còn lại 1
eq("boxItemUseCount(11010) = 10", O.boxItemUseCount(11010), 10);
eq("boxItemUseCount(10010) = 1", O.boxItemUseCount(10010), 1);

// --- loại vật phẩm
eq("itemType(10010) = 1 (EXP)", O.itemType(10010), 1);
eq("itemType(20010) = 2 (hồn)", O.itemType(20010), 2);
eq("itemType(30101) = 3 (mảnh)", O.itemType(30101), 3);

// --- shop / goods2 (shop.md): shop[1] price 50000 vàng; goods2[2001] bậc 1 = 10 kim cương → 10000 vàng
eq("shopPrice(1)", O.shopPrice(1), 50000);
eq("shopPrice(1, 0.9)", O.shopPrice(1, 0.9), 45000);
eq("shopCurrency(1)", O.shopCurrency(1), "gold");
eq("goods2Row(2001,0)", O.goods2Row(2001, 0), { price: 10, price_type: 2, value: 10000, type: 2, need_vip_lv: 0 });
eq("goods2MaxCount(2001, VIP8) = 60", O.goods2MaxCount(2001, 8), 60);
eq("goods2MaxCount(1001, VIP8) = 17", O.goods2MaxCount(1001, 8), 17);

// --- rương (box.md): box 50011 = 10000 vàng, 50021 = 200 kim cương, discount 0.9, 50031 = 3000
eq("boxPrice(1,1) thường", O.boxPrice(1, 1, 5), { currency: "gold", amount: 10000 });
eq("boxPrice(1,10)", O.boxPrice(1, 10, 5), { currency: "gold", amount: 90000 });
eq("boxPrice(2,1)", O.boxPrice(2, 1, 5), { currency: "stone", amount: 200 });
eq("boxPrice(2,10)", O.boxPrice(2, 10, 5), { currency: "stone", amount: 1800 });
eq("boxPrice(3,1)", O.boxPrice(3, 1, 5), { currency: "stone", amount: 3000 });
eq("boxPrice(1,1) lượt đầu miễn phí", O.boxPrice(1, 1, 0), { currency: "gold", amount: 0 });
eq("boxPrice(2,1) lượt đầu miễn phí", O.boxPrice(2, 1, 0), { currency: "stone", amount: 0 });
const pr = O.boxDropProbability(50011);
eq("boxDropProbability(50011) số dòng", pr.length, 69);
eq("boxDropProbability(50011) tổng = 1", Math.abs(pr.reduce((a, r) => a + r.p, 0) - 1) < 1e-9, true);

// --- VIP / nạp (vip_recharge.md)
eq("vipUpgradeExp(8)", O.vipUpgradeExp(8), 500);
eq("vipUpgradeExp(11)", O.vipUpgradeExp(11), 10000);
eq("firstRechargeReward", O.firstRechargeReward(), [
  { type: 6, item_id: 20540, amount: 50 }, { type: 4, item_id: 0, amount: 5000000 },
  { type: 10, item_id: 0, amount: 500 }, { type: 5, item_id: 0, amount: 5000 }]);
eq("vipGiftReward(5)", O.vipGiftReward(5), [{ type: 6, item_id: 20130, amount: 30 }]);
eq("vipGiftReward(13)", O.vipGiftReward(13), [{ type: 6, item_id: 20450, amount: 100 }]);
eq("rechargeGoods(3001)", O.rechargeGoods(3001), { price_cent: 2475, amount: 2500, first_buy_extra_stone: 2500, type: 5, target_id: 0 });

// --- kỹ năng / tiến giai (hero_growth.md)
eq("skillUpgradeCost(1,q1)", O.skillUpgradeCost(1, 1), 500);
eq("skillUpgradeCost(10,q1)", O.skillUpgradeCost(10, 1), 5000);
eq("skillPointCap(VIP8) = 53", O.skillPointCap(8), 53);
eq("skillPointCap(VIP4) = 10", O.skillPointCap(4), 10);
eq("skillLevelCap(q3, hero 50) = 30", O.skillLevelCap(3, 50), 30);
eq("qualitySlots(10070, 1)", O.qualitySlots(10070, 1), [20001, 20001, 20002, 20002, 20005, 20006]);
eq("qualityUpNeed(10).need_soul", O.qualityUpNeed(10).need_soul, 100);
eq("qualityUpNeed(1).new_skill", O.qualityUpNeed(1).new_skill, 2);
eq("tfUpgradeCost(1)", O.tfUpgradeCost(1), { gold: 10000000, soul: 100, need_level: 30 });

// --- Bát Môn / Vĩ thú / ninja tool
eq("baMenCost(1)", O.baMenCost(1), { item_id: 10140, item_count: 5, gold: 50000, stone: 50 });
eq("baMenCost(200)", O.baMenCost(200), { item_id: 10140, item_count: 40, gold: 400000, stone: 400 });
eq("baMenTotal(200)", O.baMenTotal(200), { item_count: 4500, gold: 45000000, stone: 45000 });
eq("beastExpToMax(30001)", O.beastExpToMax(30001), 9000);
eq("beastExpToMax(30009)", O.beastExpToMax(30009), 81000);
eq("beastFeed", O.beastFeed(), { stone: 500, exp: 5000, gold_per_exp: 100 });
eq("ninjaToolForge(100001)", O.ninjaToolForge(100001), { copies: 3, gold: 500000, stone: 50, item: "0", target: 100002, box: "130001", max: false });

console.log(fail ? "FAIL " + fail + "/" + total + " case" : "PASS " + total + "/" + total + " case — oracle TSa");
process.exit(fail ? 1 : 0);
