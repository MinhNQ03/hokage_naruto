// PvE battles run client-side (FightScene) between Before*Fight and After*Fight.
// Before* must return a unique `sign` (EmbattlePanel.fightBeforeData) and the drop list `items`;
// After* is accepted only with a sign issued by Before*. Chapter drops come from the box the config
// gives that chapter (bảng chapter_box: 50011 -> 10011, 55041 -> 40041, 60001 -> 60011/60012) — never
// from a `chapterId - 40000` formula, which points at a box that does not exist for the special modes.
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const S = require("../state");
const TUNE = require("../tunables");
const { E } = require("../errors");
// Trại lính cho thuê (#135): trừ vàng người thuê + cộng công cho chủ lính.
const GUILD = require("../guild_store");
// Lượt/ngày + mốc CD của ải ở MỘT chỗ (chapter_count.js), lịch mở theo thứ ở side_effects.weekday.
const CC = require("../chapter_count");
const SIDE = require("../side_effects");
const chapters = {};
CONF.chapter.forEach((c) => { chapters[c.id] = c; });
const dropsByBox = {};
CONF.box_drop.forEach((r) => { (dropsByBox[r.box_id] = dropsByBox[r.box_id] || []).push(r); });
const GV = S.GV;

// Every Before*/After* pair (chapter, task, school, tower, endless tower, ninja, plunder) shares
// one session table, so a fight can only settle once and a stale sign can never pay out. Sessions
// are keyed by the player (the DB character id, state.currentPlayerId), never shared.
const SESSION = require("../fight_session");
// Lượt/ngày + thời gian hồi của ải Săn Bắt / Thí Luyện (một chỗ: server/special_fight.js).
const SPECIAL = require("../special_fight");
// T177 Giờ Vàng: bốc THÊM lượt rơi (ải thường/anh hùng) — luật + trần ngày ở golden_hour.js.
const GOLD = require("../golden_hour");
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

// ---------------------------------------------------------------------------------------------
// ĐIỀU KIỆN VÀO ẢI / CÀN QUÉT — mọi điều kiện của config `chapter` + `global_var` ở MỘT chỗ.
//
// Loại lỗi (NGUYÊN TẮC SỐ 1): "máy chủ cho làm việc mà luật game không cho" — trước T11b server chỉ
// kiểm thể lực, nên một client sửa/hỏng vẫn vào được ải chưa đủ cấp, vào ngày ải đóng, đánh quá lượt
// ngày, càn quét ải chưa 3 sao mà không mất vé. Client chặn trước ở UI, nên các câu lỗi dưới đây chỉ
// hiện khi client bị lách — nhưng phải nói đúng lý do (errors.js chapterLimit/chapterCd/chapterLocked/
// levelLimit/noStar).
//   lv_limit      cấp đội tối thiểu            MapMain.js:656, TrainChooseItem.js:54-62
//   open_weekday  "2/4/6/7" (1 = Thứ Hai)      TrainMain.js:112-113, TrainChooseView.js:225-227
//   per_day_count lượt/ngày của CHÍNH ải đó     FightGoView.js:318, :692, TrainChooseView.js:95-99
//   cd_time       giây hồi giữa hai lượt       chinh_phuc.md:67 (ải 55xxx có 600 s)
//   sao 3         điều kiện càn quét            FightGoView.js:695-700, :529-533
//   vé 40010      giá càn quét                  global_var SWEEP_*, FightGoView.js:457-500
// ---------------------------------------------------------------------------------------------
const DAY_NAMES = ["", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"];
// GetChapterPerDayCountMulti (g2.js) trả `multi: 0`: bản test chưa có sự kiện "lượt ải/ngày nhân bội"
// (hoat_dong.md mục 3 types nhân lượt) nên lượt tối đa = per_day_count × (0 + 1).
const MULTI = 0;
// Càn quét: vé 40010 mỗi lượt 1 vé (ải thường) hoặc SWEEP_SPECIAL_COST_ITEM_NUM vé (ải đặc biệt);
// thiếu vé mà VIP >= 5 thì trả kim cương — 5 KC/lượt (FightGoView.js:471 `5 * moreNum`) hoặc
// SWEEP_SPECIAL_COST_STONE_NUM/lượt (FightGoView.js:546-549). Dưới VIP 5 thiếu vé thì client chặn nút
// (FightGoView.js:487).
const TICKET_ITEM = Number(GV.SWEEP_SPECIAL_COST_ITEM_ID) || 40010;
const SWEEP_VIP_LV = 5;
const SWEEP_STONE_PER = 5;

const openDays = (ch) => String((ch && ch.open_weekday) || "").split("/").map(Number).filter((n) => n > 0);
function openToday(ch) {
  const days = openDays(ch);
  // Không có lịch (0/rỗng) = mở hằng ngày (oracle_modes.js:266-272).
  return !days.length || days.indexOf(SIDE.weekday()) >= 0;
}
const maxPerDay = (ch) => Math.max(0, Number(ch.per_day_count) || 0) * (MULTI + 1);
const leftToday = (ch, chapterId, difficult) => Math.max(0, maxPerDay(ch) - CC.today(chapterId, difficult));

// Kiểm tra chung cho BeforeFight/BeforeSpecialFight/Sweep/SweepSpecial. Trả về object lỗi hoặc null.
function gate(ch, chapterId, difficult) {
  // S.attr = global.__player (index.js:45): state của nhân vật đang chạy lệnh.
  const lv = Number(S.attr.team_lv) || 0;
  if (Number(ch.lv_limit) > lv) return E.levelLimit(ch.lv_limit);
  if (!openToday(ch)) return E.chapterLocked(openDays(ch).map((d) => DAY_NAMES[d] || d).join(", "));
  // Lượt/ngày: ải tutorial đặt 99999 nên không bao giờ chặn; ải thường 50, tinh anh 10, anh hùng 5,
  // Thí Luyện 5, Săn Bắt/Chinh Phục 2.
  // Săn Bắt / Thí Luyện: lượt + thời gian hồi tính theo CẢ KHU (special_fight.js, màn chọn ải đọc qua
  // DailyInfo CHAPTER_DIFFICULT_55xx) — một bộ đếm duy nhất cho các ải này, không đếm thêm ở chapter_count.
  if (SPECIAL.familyOf(chapterId)) return SPECIAL.block(chapterId);
  if (leftToday(ch, chapterId, difficult) <= 0) return E.chapterLimit();
  const cd = Number(ch.cd_time) || 0;
  if (cd > 0) {
    const last = CC.last(chapterId, difficult);
    const now = Math.floor(Date.now() / 1000);
    if (last && now - last < cd) return E.chapterCd(cd - (now - last));
  }
  return null;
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
  // T31 #176: hệ số rơi đồ / exp / vàng chỉnh được ở console (mặc định 1 = đúng số trong config).
  const rateGold = TUNE.get("rate.gold");
  const rateExp = TUNE.get("rate.exp");
  const rateDrop = TUNE.get("rate.drop");
  const gold = Math.round((ch.coin || 0) * rateGold);
  const exp = Math.round((ch.team_exp || 0) * rateExp);
  pl.gold += gold;
  pl.sp = Math.max(0, (pl.sp || 0) - (ch.cost_sp || 0));
  S.addTeamExp(exp);
  (heroIds || []).forEach((id) => S.addHeroExp(id, Math.round((ch.hero_exp || 0) * rateExp)));
  (items || []).forEach((r) => {
    const amount = Math.round(Number(r && r.amount ? r.amount : 1) * rateDrop);
    if (amount > 0) S.grant(rateDrop === 1 ? r : Object.assign({}, r, { amount }));
  });
  return { gold, exp };
}

function beforeChapter(kind) {
  return (params = []) => {
    const chapterId = Number(params[0]);
    const ch = chapters[chapterId];
    if (!ch) return E.chapterMissing();
    const difficult = Number(params[1]) || 1;
    const fail = gate(ch, chapterId, difficult);
    if (fail) return fail;
    const pl = global.__player;
    if (pl && (pl.sp || 0) < (ch.cost_sp || 0)) return E.sp(ch.cost_sp);
    const heroIds = String(params[2] || "").split(",").map(Number).filter((id) => S.heroes[id]);
    return issue(kind, chapterId, difficult, heroIds);
  };
}

// Đánh xong một lượt = mất một lượt trong ngày (thắng hay thua đều mất; client hiện
// "còn lại = per_day_count × multi − todayCount", FightGoView.js:318) và đặt mốc CD của ải.
function useAttempt(chapterId, difficult, n) {
  if (!chapterId) return;
  const times = Math.max(1, Number(n) || 1);
  if (SPECIAL.familyOf(chapterId)) { for (let i = 0; i < times; i++) SPECIAL.charge(chapterId); return; }
  CC.addToday(chapterId, difficult, times);
  CC.markFight(chapterId, difficult);
}

function afterChapter(kind) {
  return (params = []) => {
    const p = settle(params, kind);
    if (!p) return E.fightExpired();
    const win = Number(params[1]) === 1 || params[1] === true;
    const star = Number(params[2]) || 0;
    // T177: chỉ ải cốt truyện (kind chapter, không phải Săn Bắt/Thí Luyện) và chỉ khi THẮNG mới tính lượt x.
    const extra = win && kind === "chapter"
      ? GOLD.bonusDrops(GOLD.kindOfDifficult(p.difficult), 1, () => drawDrops(p.chapterId))[0] : [];
    const items = extra.length ? (p.items || []).concat(extra) : p.items;
    const r = reward(p.chapterId, win, p.heroIds, items);
    // T229 (người dùng 15/11): Chinh Phục Vĩ thú (difficult 8) THUA không mất lượt, không bắt đầu hồi.
    if (win || Number(p.difficult) !== 8) useAttempt(p.chapterId, p.difficult);
    // First 3-star clear pays the stage gold three times (FightEndView "Vàng x 3").
    const prev = (progress()[p.difficult] || {})[p.chapterId] || 0;
    const first3 = win && star >= 3 && prev < 3;
    if (first3) S.grantActive([{ type: 3, item_id: 0, amount: r.gold * 2 }]); // thưởng 3 sao lần đầu (vàng)
    if (win) recordWin(p.difficult, p.chapterId, star);
    return { exp: r.exp, gold: r.gold, items: win ? items : [], isFirst3Star: first3 ? 1 : 0 };
  };
}

// Trả giá càn quét MỘT LẦN cho `count` lượt (vé trước, thiếu vé mới tới kim cương) — trừ đủ rồi mới
// chạy, để lần càn quét hỏng giữa đường không ăn tiền của người chơi.
function paySweep(count, special) {
  const need = count * (special ? Number(GV.SWEEP_SPECIAL_COST_ITEM_NUM) || 0 : 1);
  if (need > 0 && (S.items[TICKET_ITEM] || 0) >= need) { S.addItem(TICKET_ITEM, -need); return null; }
  if ((Number(S.attr.vip_lv) || 0) < SWEEP_VIP_LV) return E.noItem("vé càn quét", need);
  const stone = count * (special ? Number(GV.SWEEP_SPECIAL_COST_STONE_NUM) || 0 : SWEEP_STONE_PER);
  return stone > 0 ? S.charge(2, stone) : null;
}

function sweep(params = [], special) {
  const chapterId = Number(params[0]);
  const count = Math.max(1, Number(params[2]) || 1);
  const ch = chapters[chapterId];
  if (!ch) return E.chapterMissing();
  const difficult = Number(params[1]) || 1;
  const fail = gate(ch, chapterId, difficult);
  if (fail) return fail;
  // Càn quét = thắng lại ải đã qua, nên ải phải 3 sao (FightGoView.js:695 "weimansanxing").
  if (((progress()[difficult] || {})[chapterId] || 0) < 3) return E.noStar();
  const pl = global.__player;
  if (pl && (pl.sp || 0) < (ch.cost_sp || 0) * count) return E.sp((ch.cost_sp || 0) * count);
  const paid = paySweep(count, special);
  if (paid) return paid;
  const allItems = [];
  let gold = 0, exp = 0;
  // T177 Giờ Vàng: mỗi lượt quét như một trận thắng ⇒ cùng luật x rơi đồ (trừ trần ngày theo số lượt).
  const extras = special ? [] : GOLD.bonusDrops(GOLD.kindOfDifficult(difficult), count, () => drawDrops(chapterId));
  for (let i = 0; i < count; i++) {
    const drops = drawDrops(chapterId).concat(extras[i] || []);
    allItems.push(drops);
    const r = reward(chapterId, true, [], drops);
    gold += r.gold; exp += r.exp;
  }
  useAttempt(chapterId, difficult, count); // mỗi lượt càn quét tiêu 1 lượt/ngày như đánh thật
  return { allItems, gold, exp };
}

// Non-chapter PvE modes: the client only needs a valid sign to start; results stay as their
// existing handlers define them (no chapter drops). BeforePlunderTreasure lives in zz_modes.js (it
// needs the mine record of the target, kept by the Cứ Điểm model).
const signOnly = (kind) => () => issue(kind, 0, 1, []);

// Lính cho thuê của bang (#135) khi vào một trận: `BeforeNinjaFight [heroOwn, hire_key]`
// (tranh_ba.md mục 5, ExpeditionEmbattleView.js:724-730 — `hire_key = "playerId_heroId"`). Dùng lính
// của người khác thì phải TRẢ vàng cho chủ lính ngay lúc mở trận (client hiện giá `cost_gold` ở
// ExpeditionEmbattleHireItem.js:40-43 và tự chặn khi thiếu vàng — server phải trừ THẬT, cùng luật).
function beforeNinjaFight(params = []) {
  // Tranh Bá: ninja đã ngã (hp 0) trong lượt này thì không ra trận nữa (trạng thái giữ qua đợt, zz_modes.js ninja()).
  const heroOwn = params && params[0];
  if (heroOwn && typeof heroOwn === "object" && !Array.isArray(heroOwn)) {
    // Đọc thuần (không tạo state ninja): S.misc.ninja có thể chưa tồn tại.
    const downed = (S.misc && S.misc.ninja && S.misc.ninja.hero_info) || {};
    for (const k of Object.keys(heroOwn)) {
      const v = heroOwn[k];
      const id = v && typeof v === "object" ? Math.floor(Number(v.id)) : NaN;
      if (Number.isFinite(id) && downed[String(id)] && downed[String(id)].hp === 0) {
        return E.invalidMsg("Ninja này đã ngã trong lượt Tranh Bá này");
      }
    }
  }
  const key = String((params && params[1]) || "");
  if (key) {
    const pay = GUILD.payHire(S.currentPlayerId(), key);
    if (pay.error) return pay.error;
  }
  return issue("ninja", 0, 1, []);
}

// Nhiệm vụ (difficult 7): MissionEmbattleView.js:506-520 gửi danh sách ninja ra trận; luật của chuỗi
// nhiệm vụ nằm ở bảng `task` — `cost_sp` (8, trừ lúc AfterTaskFight) và `limit_heros` (ninja bắt buộc,
// client khoá các ninja khác ở MissionEmbattleView.js:161-196). #77.
const taskRows = {};
CONF.task.forEach((t) => { taskRows[t.id] = t; });
function beforeTask(params = []) {
  // Đọc THẲNG S.misc.task: `miscGet("task", () => null)` sẽ ghi null vào state và zzz_tasks.task()
  // (cùng khoá) sau đó trả null thay vì khởi tạo nhiệm vụ đầu tiên ⇒ AfterTaskFight ném lỗi.
  const mission = S.misc ? S.misc.task : null;
  const t = mission && mission.id ? taskRows[mission.id] : null;
  if (t) {
    const cost = Number(t.cost_sp) || 0;
    if ((Number(S.attr.sp) || 0) < cost) return E.sp(cost);
    const limit = String(t.limit_heros || "0").split(";").map(Number).filter(Boolean);
    const sent = String(params[0] || "").split(",").map(Number).filter(Boolean);
    const bad = limit.length ? sent.filter((id) => limit.indexOf(id) < 0) : [];
    if (bad.length) return E.invalid("nhiệm vụ này chỉ cho " + limit.join(", ") + " ra trận");
  }
  return issue("task", 0, 1, []);
}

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
  Sweep: (params = []) => sweep(params, false),
  SweepSpecial: (params = []) => sweep(params, true),
  BeforeTaskFight: beforeTask,
  BeforeSchoolFight: signOnly("school"),
  BeforeTowerFight: signOnly("tower"),
  // Tháp mở rộng (11-14): thêm fight_ms (tunable tower_ex.fight_sec); client cũ bỏ qua trường lạ.
  BeforeNoEndTowerFight: (params = []) => {
    const r = signOnly("noend")();
    const d = Number(params[1]);
    if (d >= 11 && d <= 14) r.fight_ms = require("../tunables").get("tower_ex.fight_sec") * 1000;
    return r;
  },
  BeforeNinjaFight: beforeNinjaFight,
};
