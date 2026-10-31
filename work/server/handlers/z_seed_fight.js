// PvE battles run client-side (FightScene) between Before*Fight and After*Fight.
// Before* must return a unique `sign` (EmbattlePanel.fightBeforeData) and the drop list `items`;
// After* is accepted only with a sign issued by Before*. Chapter drops come from the box the config
// gives that chapter (bảng chapter_box: 50011 -> 10011, 55041 -> 40041, 60001 -> 60011/60012) — never
// from a `chapterId - 40000` formula, which points at a box that does not exist for the special modes.
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const S = require("../state");
const { E } = require("../errors");
const chapters = {};
CONF.chapter.forEach((c) => { chapters[c.id] = c; });
const dropsByBox = {};
CONF.box_drop.forEach((r) => { (dropsByBox[r.box_id] = dropsByBox[r.box_id] || []).push(r); });

// Every Before*/After* pair (chapter, task, school, tower, endless tower, ninja, plunder) shares
// one session table, so a fight can only settle once and a stale sign can never pay out. Sessions
// are keyed by the player (the DB character id, state.currentPlayerId), never shared.
const SESSION = require("../fight_session");
// Lượt/ngày + thời gian hồi của ải Săn Bắt / Thí Luyện (một chỗ: server/special_fight.js).
const SPECIAL = require("../special_fight");
// Stars won per difficulty, merged into ChapterInfo so the next stage unlocks after a win.
const progress = () => S.miscGet("fightProgress", () => ({}));
function recordWin(difficult, chapterId, star) {
  const d = (progress()[difficult] = progress()[difficult] || {});
  d[chapterId] = Math.max(d[chapterId] || 0, Math.min(3, Math.max(1, star || 1)));
}

function drawDrops(chapterId) {
  const ch = chapters[chapterId] || {};
  const box = S.drawChapterBox(chapterId);
  const pool = box === null ? [] : dropsByBox[box] || [];
  if (!pool.length) return [];
  const min = ch.min_box_drop || 1;
  const max = Math.max(min, ch.max_box_drop || min);
  const n = min + Math.floor(Math.random() * (max - min + 1));
  const total = pool.reduce((a, r) => a + (r.weight || 1), 0);
  const out = [];
  for (let i = 0; i < n; i++) {
    let roll = Math.random() * total;
    const r = pool.find((x) => (roll -= (x.weight || 1)) < 0) || pool[0];
    out.push({ type: r.type, item_id: r.item_id, amount: r.amount || 1 });
  }
  return out;
}

function issue(kind, chapterId, difficult, heroIds) {
  const items = chapterId ? drawDrops(chapterId) : [];
  const sign = SESSION.issue(S.currentPlayerId(), kind, { chapterId, items, difficult: difficult || 1, heroIds: heroIds || [] });
  return { sign, items, seed: Math.floor(Math.random() * 1e9) };
}

function settle(params, kind) {
  return SESSION.take(S.currentPlayerId(), params && params[0], kind);
}

// A win pays gold, team EXP (with level-ups), hero EXP to the lineup and stamina; drops go to the bag.
function reward(chapterId, win, heroIds, items) {
  const ch = chapters[chapterId] || {};
  const pl = global.__player;
  if (!win || !pl) return { gold: 0, exp: 0 };
  const gold = ch.coin || 0;
  const exp = ch.team_exp || 0;
  pl.gold += gold;
  pl.sp = Math.max(0, (pl.sp || 0) - (ch.cost_sp || 0));
  S.addTeamExp(exp);
  (heroIds || []).forEach((id) => S.addHeroExp(id, ch.hero_exp || 0));
  (items || []).forEach((r) => S.grant(r));
  return { gold, exp };
}

function beforeChapter(kind) {
  return (params = []) => {
    const chapterId = Number(params[0]);
    const ch = chapters[chapterId];
    if (!ch) return E.chapterMissing();
    const pl = global.__player;
    if (pl && (pl.sp || 0) < (ch.cost_sp || 0)) return E.sp(ch.cost_sp);
    // Săn Bắt / Thí Luyện: hết lượt trong ngày hoặc còn thời gian hồi thì không vào được — client
    // chặn bằng DailyInfo (TrainChooseView.js:214-223), server phải chặn cùng luật.
    const blocked = SPECIAL.block(chapterId);
    if (blocked) return blocked;
    const difficult = Number(params[1]) || 1;
    const heroIds = String(params[2] || "").split(",").map(Number).filter((id) => S.heroes[id]);
    return issue(kind, chapterId, difficult, heroIds);
  };
}

function afterChapter(kind) {
  return (params = []) => {
    const p = settle(params, kind);
    if (!p) return E.fightExpired();
    const win = Number(params[1]) === 1 || params[1] === true;
    const star = Number(params[2]) || 0;
    const r = reward(p.chapterId, win, p.heroIds, p.items);
    SPECIAL.charge(p.chapterId);              // một lượt đã dùng + mốc hồi (thắng hay thua)
    // First 3-star clear pays the stage gold three times (FightEndView "Vàng x 3").
    const prev = (progress()[p.difficult] || {})[p.chapterId] || 0;
    const first3 = win && star >= 3 && prev < 3;
    if (first3) S.grantActive([{ type: 3, item_id: 0, amount: r.gold * 2 }]); // thưởng 3 sao lần đầu (vàng)
    if (win) recordWin(p.difficult, p.chapterId, star);
    return { exp: r.exp, gold: r.gold, items: win ? p.items : [], isFirst3Star: first3 ? 1 : 0 };
  };
}

function sweep(params = []) {
  const chapterId = Number(params[0]);
  const count = Math.max(1, Number(params[2]) || 1);
  const ch = chapters[chapterId];
  if (!ch) return E.chapterMissing();
  const pl = global.__player;
  if (pl && (pl.sp || 0) < (ch.cost_sp || 0) * count) return E.sp((ch.cost_sp || 0) * count);
  // Càn quét ải đặc biệt cũng tiêu lượt/ngày và kiểm thời gian hồi như đánh thật
  // (MopupView "mỗi lượt trừ 1 lượt/ngày" — san_bat_thi_luyen.md A4).
  const blocked = SPECIAL.block(chapterId);
  if (blocked) return blocked;
  const allItems = [];
  let gold = 0, exp = 0;
  for (let i = 0; i < count; i++) {
    const drops = drawDrops(chapterId);
    allItems.push(drops);
    const r = reward(chapterId, true, [], drops);
    SPECIAL.charge(chapterId);
    gold += r.gold; exp += r.exp;
  }
  return { allItems, gold, exp };
}

// Non-chapter PvE modes: the client only needs a valid sign to start; results stay as their
// existing handlers define them (no chapter drops). BeforePlunderTreasure lives in zz_modes.js (it
// needs the mine record of the target, kept by the Cứ Điểm model).
const signOnly = (kind) => () => issue(kind, 0, 1, []);

const baseChapters = require("./z_seed_chapters").ChapterInfo;
function chapterInfo() {
  const base = baseChapters();
  const out = {};
  for (const [diff, list] of Object.entries(base.chapters)) {
    const rows = list.map((r) => Object.assign({}, r));
    const won = progress()[diff] || {};
    for (const [cid, star] of Object.entries(won)) {
      const id = Number(cid);
      const row = rows.find((r) => r.chapter_id === id);
      if (row) { row.star = Math.max(row.star || 0, star); }
      else rows.push({ chapter_id: id, star });
    }
    out[diff] = rows;
  }
  return Object.assign({}, base, { chapters: out });
}

module.exports = {
  ChapterInfo: chapterInfo,
  BeforeFight: beforeChapter("chapter"),
  BeforeSpecialFight: beforeChapter("special"),
  AfterFight: afterChapter("chapter"),
  AfterSpecialFight: afterChapter("special"),
  Sweep: sweep,
  SweepSpecial: sweep,
  BeforeTaskFight: signOnly("task"),
  BeforeSchoolFight: signOnly("school"),
  BeforeTowerFight: signOnly("tower"),
  BeforeNoEndTowerFight: signOnly("noend"),
  BeforeNinjaFight: signOnly("ninja"),
};
