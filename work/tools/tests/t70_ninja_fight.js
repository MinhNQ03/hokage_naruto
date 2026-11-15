// T70 (J122) — Tranh Bá: đối thủ + quà theo độ khó phải đúng ConfigData.
//
// Người chơi thấy: độ khó Dễ / Trung bình / Khó cho cùng một đợt ra đối thủ giống nhau (cấp/phẩm
// không theo bảng `ninja_npc`, server tự chế `20 + wave*3 + diff*5`), và rương mở ra có thể là món
// ngoài `chapter_box` của ải (drops() thay pool bằng ải 1-1 khi rương thiếu box_drop).
// Nguồn luật: ConfigData `ninja_npc` (difficult, wave, lv_change, quality_change — 45 dòng),
// `chapter` (difficult = 6, 60001-60215), `chapter_box` (chapter_id + difficulty + weight + box_id),
// `box_drop`; client chỉ in đúng số server gửi (EnemyInforView.js:42, EnemyInforItem.js:18/27).
const path = require("path");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const S = require(path.join(__dirname, "../../server/state"));
const GH = require(path.join(__dirname, "../../server/golden_hour"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
// Kiểm quà gốc độc lập lịch Giờ Vàng; bội số Giờ Vàng kiểm ở t177.
GH.bonusDrops = () => [[]];

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
const TEAM_LV = 60;
S.attr.team_lv = TEAM_LV;

const nn = (d, w) => CONF.ninja_npc.find((r) => Number(r.difficult) === d && Number(r.wave) === w);
const setNinja = (difficult, wave, isWin, hasPick) => {
  S.misc.ninja = { difficult, cleared: {}, waves: [{ wave, is_win: isWin ? 1 : 0, has_pick: hasPick ? 1 : 0, npc_info: "" }] };
};
const lineupAt = (difficult, wave) => { setNinja(difficult, wave, 0, 0); return handlers.NinjaFightInfo([]).fightWaves[0]; };

// Phẩm mà CẢ BA ninja trong đội hình đều có (npc_quality là một số dùng chung — EnemyInforItem.js:27).
const heroQuals = {};
for (const r of CONF.hero_quality) (heroQuals[r.hero_id] = heroQuals[r.hero_id] || []).push(Number(r.quality));

// ---- 1. Bảng ninja_npc đủ 45 dòng cho 3 độ khó × 15 đợt
let missing = 0;
for (let d = 1; d <= 3; d++) for (let w = 1; w <= 15; w++) if (!nn(d, w)) missing++;
check(CONF.ninja_npc.length === 45 && missing === 0,
  "ninja_npc có 45 dòng, đủ mọi cặp (difficult 1..3, wave 1..15): thiếu " + missing);

// ---- 2. Cấp đối thủ = cấp đội + lv_change của ĐÚNG (difficult, wave); phẩm = phẩm nền + quality_change
let lvBad = [], qBad = [], qShared = [];
for (let d = 1; d <= 3; d++) {
  for (let w = 1; w <= 15; w++) {
    const row = nn(d, w);
    const lw = lineupAt(d, w);
    if (Number(lw.npc_lv) !== TEAM_LV + Number(row.lv_change)) lvBad.push(d + "/" + w + ":" + lw.npc_lv);
    const ids = String(lw.npc).split(",").map(Number);
    const shared = (ax) => ids.every((id) => (heroQuals[id] || []).includes(ax));
    if (!shared(Number(lw.npc_quality))) qShared.push(d + "/" + w + ":" + lw.npc_quality);
    const q0 = Number(lineupAt(2, w).npc_quality); // difficult 2: quality_change = 0 ở mọi đợt
    const want = Math.max(1, q0 + Number(row.quality_change));
    if (Number(lw.npc_quality) !== want) qBad.push(d + "/" + w + ":" + lw.npc_quality + "≠" + want);
  }
}
check(lvBad.length === 0, "npc_lv = team_lv(" + TEAM_LV + ") + ninja_npc.lv_change cho cả 45 cặp (sai " + lvBad.length + " " + lvBad.slice(0, 3).join(",") + ")");
check(qBad.length === 0, "npc_quality = (phẩm nền của đội hình) + ninja_npc.quality_change cho cả 45 cặp (sai " + qBad.length + " " + qBad.slice(0, 3).join(",") + ")");
check(qShared.length === 0, "npc_quality là phẩm mà CẢ BA ninja trong đội hình đều có (sai " + qShared.length + " " + qShared.slice(0, 3).join(",") + ")");

// ---- 3. Cùng một đợt: độ khó cao hơn ⇒ đối thủ mạnh hơn
const at5 = [1, 2, 3].map((d) => lineupAt(d, 5));
check(at5[0].npc_lv < at5[1].npc_lv && at5[1].npc_lv < at5[2].npc_lv,
  "đợt 5: cấp địch Dễ < Trung bình < Khó (" + at5.map((f) => f.npc_lv).join(" < ") + ")");
// Luật 13/11: phẩm địch = phẩm cao nhất ninja NGƯỜI CHƠI + quality_change (tối thiểu 1) ⇒ Dễ = Khó được.
const myQ = Math.max(1, ...Object.values(S.heroes || {}).map((h) => Number(h && h.quality) || 1));
check(at5[0].npc_quality <= at5[2].npc_quality,
  "đợt 5: phẩm địch Khó >= Dễ (" + at5[0].npc_quality + " <= " + at5[2].npc_quality + ")");
check(at5.every((f) => Number(f.npc_quality) <= myQ),
  "đợt 5: phẩm địch (cả 3 độ khó) <= phẩm cao nhất ninja người chơi " + myQ + " (" + at5.map((f) => f.npc_quality).join(",") + ")");
check([1, 2, 3].every((d) => new Set(String(lineupAt(d, 5).npc).split(",")).size === 5 && String(lineupAt(d, 5).npc).split(",").length === 5),
  "đội địch đợt 5 có đúng 5 id, không trùng (độ khó 1..3)");

// ---- 4. Rương: chương của (độ khó, đợt) lấy từ bảng chapter; món thuộc chapter_box của ải đó
const boxPool = {};
for (const r of CONF.box_drop) (boxPool[r.box_id] = boxPool[r.box_id] || []).push(r);
const chapterOf = (d, w) => Number(CONF.chapter.filter((c) => Number(c.difficult) === 6)
  .sort((a, b) => Number(a.id) - Number(b.id))[(d - 1) * 15 + (w - 1)].id);
const boxesOf = (cid) => CONF.chapter_box.filter((r) => Number(r.chapter_id) === cid);
const itemsOf = (cid) => new Set(boxesOf(cid).flatMap((b) => (boxPool[b.box_id] || []).map((r) => r.type + ":" + r.item_id)));
// Delta "túi" phải đo ĐÚNG kho mà grant() ghi: vật phẩm → S.items, trang bị → S.equips (state.js
// addEquip), ninja tool → S.tools (addTool), bí kíp/ngọc → danh sách secret (grantEquip). Bản cũ đọc
// S.attr.equips — kho này KHÔNG tồn tại (state.js:259 chỉ có items/equips/tools/heroes) nên mọi món
// type 2 (trang bị) bị đếm 0 ⇒ test đỏ ngẫu nhiên dù game đã cộng đúng (J126b).
const sumVals = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);
const bagCount = () => sumVals(S.items) + sumVals(S.equips) + sumVals(S.tools) + (S.secretsList() || []).length;

const openWave = (d, w) => {
  setNinja(d, w, 1, 0);
  const gold0 = Number(S.attr.gold) || 0, point0 = Number(S.attr.ninja_point) || 0, bag0 = bagCount();
  const r = handlers.OpenNinjaFightBox([w]);
  if (r && r.error) return { error: r.error };
  const items = r.items || [];
  const gold = (Number(S.attr.gold) || 0) - gold0, point = (Number(S.attr.ninja_point) || 0) - point0;
  return { items, gold, point, bag: bagCount() - bag0 };
};

const easy = openWave(1, 1);
const easyCh = chapterOf(1, 1);
const easyItems = itemsOf(easyCh);
// Luật (game_spec/tranh_ba.md:80-87 + client ExpeditionBoxView.js:43-75): mở rương đợt = mở TẤT CẢ
// dòng chapter_box của ải, MỖI rương 1 món (min/max_box_drop 1/1 = số món mỗi rương), mỗi món có
// box_id để client vẽ mỗi rương một ô.
const easyBoxes = boxesOf(easyCh).map((r) => Number(r.box_id));
const easyOutBoxes = new Set((easy.items || []).map((r) => Number(r.box_id)));
check(!easy.error && (easy.items || []).length === easyBoxes.length,
  "Dễ đợt 1: mở rương ra đủ " + easyBoxes.length + " món = số rương chapter_box của ải (được " + ((easy.items || []).length) + ")");
// Đối chứng âm: code cũ bốc 1 rương ngẫu nhiên ⇒ chỉ 1 món (thiếu rương thứ 2), phép kiểm trên đỏ.
check(easyBoxes.length === 2 && (easy.items || []).length !== 1,
  "đối chứng âm: code cũ chỉ trả 1 món (1 rương ngẫu nhiên) — nay phải khác 1 (được " + ((easy.items || []).length) + ")");
check(easyOutBoxes.size === (easy.items || []).length && easyBoxes.every((b) => easyOutBoxes.has(b)),
  "Dễ đợt 1: mỗi món kèm box_id khác nhau, đúng các rương " + JSON.stringify(easyBoxes)
  + " (nhận " + JSON.stringify([...easyOutBoxes]) + ")");
const offEasy = (easy.items || []).filter((r) => !easyItems.has(r.type + ":" + r.item_id));
check(offEasy.length === 0, "Dễ đợt 1: mọi món thuộc chapter_box của ải " + easyCh + " (ngoài: " + JSON.stringify(offEasy) + ")");

// delta túi phải khớp đúng danh sách quà server trả (client in danh sách này)
const wantGold = (easy.items || []).filter((r) => Number(r.type) === 4).reduce((a, r) => a + (Number(r.amount) || 1), 0);
const wantPoint = (easy.items || []).filter((r) => Number(r.type) === 8).reduce((a, r) => a + (Number(r.amount) || 1), 0);
// Chỉ các type thật sự vào túi/kho mới làm tăng bagCount: 1/6/7 vật phẩm, 2 trang bị, 13 ninja tool.
// Type 3 (ninja), 5 (kim cương), 9/10/11/12 (điểm/exp VIP) cộng vào field khác, không phải túi.
const BAG_TYPES = [1, 2, 6, 7, 13];
const wantBag = (easy.items || []).filter((r) => BAG_TYPES.includes(Number(r.type))).length;
check(easy.gold === wantGold && easy.point === wantPoint,
  "Dễ đợt 1: vàng +" + easy.gold + " (quà " + wantGold + "), điểm Tranh Bá +" + easy.point + " (quà " + wantPoint + ")");
check(easy.bag === wantBag, "Dễ đợt 1: túi +" + easy.bag + " món, khớp " + wantBag + " món quà không phải tiền tệ");

// ---- 4b. Đợt 3 (ải chia hết 3) = 4 rương: vàng + trang bị + hồn ninja + 50 điểm Tranh Bá
// (game_spec/tranh_ba.md:83-85; `chapter_box` 60031/60032/60033/60034).
const w3 = openWave(1, 3);
const w3Ch = chapterOf(1, 3);
const w3Boxes = boxesOf(w3Ch).map((r) => Number(r.box_id));
const w3OutBoxes = new Set((w3.items || []).map((r) => Number(r.box_id)));
check(!w3.error && (w3.items || []).length === w3Boxes.length && w3Boxes.length === 4,
  "Dễ đợt 3: mở đủ 4 món = 4 rương " + JSON.stringify(w3Boxes) + " (được " + ((w3.items || []).length) + ")");
check(w3OutBoxes.size === w3Boxes.length && w3Boxes.every((b) => w3OutBoxes.has(b)),
  "Dễ đợt 3: box_id mỗi món khác nhau, đúng 4 rương (nhận " + JSON.stringify([...w3OutBoxes]) + ")");
const w3PointRows = (w3.items || []).filter((r) => Number(r.type) === 8);
const w3PointSum = w3PointRows.reduce((a, r) => a + (Number(r.amount) || 1), 0);
check(w3PointRows.length === 1 && w3.point === w3PointSum && w3PointSum === 50,
  "Dễ đợt 3: có món type 8 (điểm Tranh Bá) và player_attr.ninja_point +" + w3.point + " = tổng quà " + w3PointSum);

// ---- 4c. Bội số VIP: client ShopStone.js:867 (VIP9 " 100%") / :907 (VIP11 " 200%"), nhãn
// LANSTR.ShopStone_zhengbareward = tăng thưởng RƯƠNG Tranh Bá ⇒ VIP ≥9 ×2, VIP ≥11 ×3 cho MỌI món.
const cfgAmount = (boxId, type, itemId) => {
  const row = (boxPool[boxId] || []).find((r) => Number(r.type) === Number(type) && Number(r.item_id) === Number(itemId));
  return row ? Number(row.amount) || 1 : 1;
};
S.attr.vip_lv = 0;
const vip0 = openWave(1, 1);
S.attr.vip_lv = 10;
const vip10 = openWave(1, 1);
S.attr.vip_lv = 0;
const bad10 = (vip10.items || []).filter((r) => Number(r.amount) !== cfgAmount(Number(r.box_id), r.type, r.item_id) * 2);
check((vip10.items || []).length === 2 && bad10.length === 0,
  "VIP10 đợt 1: mỗi món ×2 so config (sai: " + JSON.stringify(bad10) + ")");
check(vip0.gold === 5000 && vip10.gold === 10000,
  "VIP10: vàng rương đợt 1 +" + vip10.gold + " = 2× VIP0 +" + vip0.gold);
check(vip10.bag === vip0.bag * 2 && vip0.bag > 0,
  "VIP10: túi +" + vip10.bag + " món = 2× VIP0 +" + vip0.bag + " (từng món cũng ×2)");

// ---- 5. Đối chứng âm: độ khó Dễ KHÔNG được ra rương/món của độ khó Khó
const hardItems = itemsOf(chapterOf(3, 1));
const onlyHard = new Set([...hardItems].filter((k) => !easyItems.has(k)));
const leaked = (easy.items || []).filter((r) => onlyHard.has(r.type + ":" + r.item_id));
check(onlyHard.size > 0, "đối chứng âm có cơ sở: " + onlyHard.size + " món chỉ có ở các ải độ khó Khó");
check(leaked.length === 0, "đối chứng âm: Dễ đợt 1 không ra món chỉ có ở độ khó Khó (leak: " + JSON.stringify(leaked) + ")");

const hard = openWave(3, 15);
const hardCh = chapterOf(3, 15);
const hardMq = (hard.items || []).filter((r) => Number(r.box_id) === 990001);
const mqAmount = Number(TUNE.get("ninja_hard.d3_apple"));
check(hardMq.length === (mqAmount > 0 ? 1 : 0) && hardMq.every((r) =>
  Number(r.type) === 1 && Number(r.item_id) === 10040 && Number(r.amount) === mqAmount),
  "Khó đợt 15: Mật Quyển box 990001 riêng, đúng tunable d3_apple = " + mqAmount);
const offHard = (hard.items || []).filter((r) => Number(r.box_id) !== 990001 && !itemsOf(hardCh).has(r.type + ":" + r.item_id));
check(!hard.error && offHard.length === 0,
  "Khó đợt 15: món thuộc chapter_box của ải " + hardCh + " (ngoài: " + JSON.stringify(offHard) + ")");
check(hardCh === 60215 && easyCh === 60001, "ải của (Dễ, đợt 1) = 60001, (Khó, đợt 15) = 60215 (được " + easyCh + "/" + hardCh + ")");

// ---- 6. J126: "Giảm độ khó" phải HẠ được. Client gửi độ khó ĐÍCH (Command.js:131 "传难度1-3",
// ExpeditionMain.js toLowerDifficulty gửi _diff_index-1) nên server KHÔNG được cộng +1.
setNinja(3, 3, 0, 0);
S.misc.ninja.waves.unshift({ wave: 1, is_win: 1, has_pick: 1, npc_info: "" },
  { wave: 2, is_win: 1, has_pick: 0, npc_info: "" });
const progressBeforeLower = JSON.stringify(S.misc.ninja.waves);
const down2 = handlers.SetNinjaFightDifficult([2]);
check(down2.ninjaFight.difficult === 2, "J126: đang Khó (3), gửi [2] hạ xuống Trung bình: nhận " + down2.ninjaFight.difficult);
const down1 = handlers.SetNinjaFightDifficult([1]);
check(down1.ninjaFight.difficult === 1, "J126: đang Trung bình (2), gửi [1] hạ xuống Dễ: nhận " + down1.ninjaFight.difficult);
check(JSON.stringify(S.misc.ninja.waves) === progressBeforeLower,
  "d3 → d2 → d1 giữ nguyên đợt đã thắng và rương đã mở (luật 15/11)");

console.log(fails === 0 ? "OK    t70_ninja_fight: tất cả phép kiểm qua" : "FAIL  t70_ninja_fight: " + fails + " phép kiểm đỏ");
process.exit(fails === 0 ? 0 : 1);
