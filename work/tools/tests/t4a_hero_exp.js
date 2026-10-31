// T4a — bug class "cấp/exp của ninja không lên đúng như game thật" (#27, #28).
//
// Người chơi thấy: dùng sách EXP mà ninja đứng nguyên, thanh exp kẹt ở maxExp-1, hoặc chỉ lên 1 cấp
// dù dùng sách to; hết sách thì không lên cấp được nữa.
// Kỳ vọng lấy từ oracle (work/tools/spec/oracle.js, đặc tả work/docs/game_spec/ninja_level.md):
//   oracle.expectedHeroLevelAfterExp(heroId, lv, exp, add, teamLv) và oracle.heroLevelCap(teamLv)
//   — không tự viết số nào.
//  1. addHeroExp (server) phải cho đúng {lv, exp} của oracle cho mọi tổ hợp (lên nhiều cấp một lần,
//     trần cấp = max(HERO_UPGRADE_LIMIT, cấp đội), ở trần exp dừng đúng maxExp = upg_exp).
//  2. Dùng sách qua UseItem [sách, ninja, count] cộng đủ count × add_exp và trừ đúng số sách.
//  3. "Tăng cấp nhanh" (UpgradeView.js:461-500): lặp UseItem khi client còn cho dùng (lv < trần và
//     exp < maxExp) -> kết quả cuối phải bằng oracle với tổng exp đã cộng, và không mất sách vô ích.
const path = require("path");
const ORACLE = require("../spec/oracle");

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const S = require(path.join(__dirname, "../../server/state"));
global.__player = S.attr;
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
const CONF = S.CONFIG;

// Ninja dùng để thử: ninja đầu tiên trong data/starter.json, với quality thấp nhất của nó.
const HERO = Number(Object.keys(S.starterLoadout().heroes)[0]);
const Q = Math.min(...CONF.hero_quality.filter((r) => Number(r.hero_id) === HERO).map((r) => Number(r.quality)));
const BOOKS = CONF.item.filter((r) => Number(r.item_type) === 1 && Number(r.add_exp) > 0).sort((a, b) => a.add_exp - b.add_exp);
const CAP = ORACLE.heroLevelCap(1);
const oracleHeroRow = (lv) => ORACLE.HERO_LEVEL[lv]; // hero_level.upg_exp của cấp lv

// Bản ghi hero tối thiểu (Hero.initUpdate): state.js newHero không export nên dựng đúng các field server
// vẫn gửi (cấp, exp, quality, ô trang bị/tool) rồi cho refreshStats tính chỉ số như thật.
function mkHero(lv, exp) {
  const h = { hero_id: HERO, lv, exp, quality: Q, status: 0, has_awake: 0, skill_1_lv: 1 };
  for (let s = 2; s <= 12; s++) h["skill_" + s + "_lv"] = 0;
  for (let e = 1; e <= 6; e++) h["equip_" + e] = 0;
  for (let t = 1; t <= 6; t++) h["ninja_tool_" + t] = 0;
  return S.refreshStats(h);
}
function freshHero(lv, exp) {
  const st = S.getState();
  st.heroes[HERO] = mkHero(lv, exp);
  st.takePushes();
  return st;
}

check(CAP === Math.max(Number(S.GV.HERO_UPGRADE_LIMIT), 1), "trần cấp ninja ở cấp đội 1 = " + CAP + " (max(HERO_UPGRADE_LIMIT, team_lv))");
check(BOOKS.length >= 2, "có " + BOOKS.length + " loại sách EXP trong config (item.item_type 1 + add_exp)");

// ---- 1. addHeroExp vs oracle, mọi tổ hợp quanh trần cấp
const cases = [];
for (const teamLv of [1, 5, 10, 11, 12, 20, 60]) {
  const cap = ORACLE.heroLevelCap(teamLv);
  const levels = [1, 2, 9, 10, 11, cap - 1, cap, Math.max(1, cap - 2)];
  const exps = [0, 1, 5, oracleHeroRow(1).upg_exp - 1, oracleHeroRow(5) ? oracleHeroRow(5).upg_exp - 1 : 30];
  const adds = [0, 1, 10, 100, 500, 1000, 5000];
  for (const lv of levels) {
    if (lv < 1 || lv > cap) continue;
    // Trạng thái hợp lệ: dưới trần exp < maxExp (vượt là đã lên cấp), ở trần exp <= maxExp.
    const maxExp = oracleHeroRow(lv).upg_exp;
    for (const rawExp of exps) {
      const exp = lv >= cap ? Math.min(rawExp, maxExp) : Math.min(rawExp, maxExp - 1);
      for (const add of adds) cases.push({ teamLv, lv, exp, add });
    }
  }
}
let bad = 0;
const st = S.getState();
const keepTeam = st.attr.team_lv;
for (const c of cases) {
  st.attr.team_lv = c.teamLv;
  freshHero(c.lv, c.exp);
  S.addHeroExp(HERO, c.add);
  const got = { lv: st.heroes[HERO].lv, exp: st.heroes[HERO].exp };
  const want = ORACLE.expectedHeroLevelAfterExp(HERO, c.lv, c.exp, c.add, c.teamLv);
  // add=0 không đổi gì; còn lại kỳ vọng đúng oracle.
  if (got.lv !== want.lv || got.exp !== want.exp) {
    bad++;
    if (bad <= 6) console.log("FAIL  addHeroExp(" + JSON.stringify(c) + ") = " + JSON.stringify(got) + ", oracle " + JSON.stringify(want));
  }
}
check(bad === 0, "addHeroExp khớp oracle ở " + cases.length + " tổ hợp (cấp/exp/trần/cấp đội) — sai " + bad);
st.attr.team_lv = keepTeam;

// Ở trần: exp phải bằng ĐÚNG maxExp (upg_exp) để client báo "EXP đã đầy" và không mời dùng sách nữa.
freshHero(CAP, 0);
S.addHeroExp(HERO, 1000000);
const maxExp = oracleHeroRow(CAP).upg_exp;
const capped = st.heroes[HERO];
check(capped.lv === CAP && capped.exp === maxExp, "ở trần cấp: lv=" + capped.lv + " exp=" + capped.exp + "/" + maxExp + " (bằng maxExp, không phải maxExp-1)");
// Dùng sách khi đã đầy: client không gửi, nhưng nếu có gửi thì state cũng không đổi.
const before = { lv: capped.lv, exp: capped.exp };
S.addHeroExp(HERO, 1000);
check(st.heroes[HERO].lv === before.lv && st.heroes[HERO].exp === before.exp, "đã đầy: cộng thêm exp vẫn đứng đúng maxExp");

// ---- 2. UseItem [sách, ninja, count] — cộng count × add_exp, trừ đúng số sách
for (const book of BOOKS) {
  freshHero(1, 0);
  st.items[book.id] = 5;
  st.attr.team_lv = 1;
  st.takePushes();
  const r = handlers.UseItem([book.id, HERO, 3]);
  const want = ORACLE.expectedHeroLevelAfterExp(HERO, 1, 0, 3 * Number(book.add_exp), 1);
  const h = st.heroes[HERO];
  check(!(r && r.error), "UseItem sách " + book.id + " ×3: thành công");
  check(h.lv === want.lv && h.exp === want.exp, "UseItem ×3 sách " + book.add_exp + " exp -> lv " + h.lv + " exp " + h.exp + " (oracle " + want.lv + "/" + want.exp + ")");
  check(st.items[book.id] === 2, "trừ đúng 3 sách (còn " + st.items[book.id] + ")");
  check((r.items || []).length === 0 && r.use_item_id === book.id, "reply mang use_item_id để client cập nhật số sách (UpgradeView.js:246-248)");
}

// ---- 3. "Tăng cấp nhanh": lặp UseItem như UpgradeView.OneceupgradeLevel tới trần
{
  const book = BOOKS[BOOKS.length - 1]; // sách to nhất
  const teamLv = 12; // trần ninja = 12 ở cấp đội này
  freshHero(1, 0);
  st.attr.team_lv = teamLv;
  st.items[book.id] = 200;
  st.takePushes();
  let used = 0, guard = 0;
  while (guard++ < 500) {
    const h = st.heroes[HERO];
    const cap = ORACLE.heroLevelCap(teamLv);
    const row = oracleHeroRow(h.lv);
    if (h.lv >= cap || h.exp >= row.upg_exp) break; // client chặn: UpgradeView.js:380-390
    const missing = row.upg_exp - h.exp;
    const need = Math.max(1, Math.ceil(missing / Number(book.add_exp)));
    const r = handlers.UseItem([book.id, HERO, Math.min(need, st.items[book.id])]);
    if (r && r.error) { check(false, "tăng cấp nhanh: UseItem lỗi " + JSON.stringify(r.error)); break; }
    used += Math.min(need, st.items[book.id]);
  }
  const want = ORACLE.expectedHeroLevelAfterExp(HERO, 1, 0, used * Number(book.add_exp), teamLv);
  const h = st.heroes[HERO];
  check(h.lv === want.lv && h.exp === want.exp, "tăng cấp nhanh: lên " + (h.lv - 1) + " cấp tới lv " + h.lv + " (oracle " + want.lv + "), exp " + h.exp + "/" + want.exp);
  check(st.items[book.id] === 200 - used, "sách dùng đúng " + used + " cuốn (còn " + st.items[book.id] + ")");
  check(h.exp <= oracleHeroRow(h.lv).upg_exp, "exp không vượt maxExp");
}

console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
process.exit(fails ? 1 : 0);
