// T183a — BOSS GUILD (Vĩ thú): mỗi bang một boss, thanh máu CHUNG, cả bang cùng đánh. Luật = work/docs/game_spec/boss_guild.md.
// Phần THUẦN (máu theo bậc, trừ tuần tự, kết liễu không tràn, phá giáp) ở `shared_boss.js`; file này nối vào bang
// (guild_store `g.boss`, lưu Postgres cùng bang), engine trận, lính thuê, thư quà, chat bang.
//
// NGUỒN DỮ LIỆU:
//  · 5 Vĩ thú CÓ THẬT (hero 16101..16501 = Nhất..Ngũ Vĩ; chapter_npc 5505x..5509x): bậc k theo bảng TIER_BEAST (bậc 1-10),
//    lần lặp "tên +N". Hình = bảng `beast` 30001..30005. Lục..Cửu Vĩ KHÔNG có trong dữ liệu ⇒ không dùng.
//  · ĐỘI BOSS (T193) = đúng 1 đơn vị Vĩ thú đó, hero_level theo bậc (35,60,85,140,240, từ bậc 6 = 270 trần engine),
//    dựng bằng S.npcHeroQ. Máu CHUNG theo bậc là con số của bản test (tunables).
//  · Quà: bảng admin gb_rewards.js (mốc giá trị = cs_world_boss_rank_box hạng 11-20).
//
// ĐỒNG HỒ: vn_time ghim TZ VN. `nowMs()` = Date.now() + lệch ảo; lệch CHỈ đặt được khi MOCK_TEST=1 qua `/__tick?now=`
// (dueMail nhận nowSec) — chỉ để test sang ngày/tuần. Thời điểm vào bang (joined_at) là giờ THẬT nên so với giờ thật.
"use strict";
require("./vn_time");
const S = require("./state");
const TUNE = require("./tunables");
const G = require("./guild_store");
const SB = require("./shared_boss");
const CSB = require("./cs_boss");
const SNAP = require("./hero_snapshot");
const SIM = require("./battle/pool");
const MAIL = require("./mail_store");
const REPLAY = require("./arena_replay");
const CHAT = require("./chat_store");
const RW = require("./gb_rewards");
const { E } = require("./errors");

const BAG = "guildBoss";
const TIERS_NAMED = 5;          // T193: chỉ 5 Vĩ thú CÓ THẬT trong `hero`/chapter_npc (Nhất..Ngũ Vĩ)
const NAMES = ["Shukaku", "Matatabi", "Isobu", "Son Goku", "Kokuo"];
const HERO_BASE = [16101, 16201, 16301, 16401, 16501];          // Nhất..Ngũ Vĩ trong `hero` (chapter_npc 55051.. 55091..)
const LV_STEP = [35, 60, 85, 140, 240, 270];                     // hero_level của chapter_npc 5505x (350/500 vượt trần engine 270)
// J305 — bảng Vĩ thú theo bậc 1..10 (bậc >10 giữ bậc 10). Engine cứng Tam Vĩ (16301) chỉ nhận 1 sát thương/đòn
// nên Tam Vĩ chỉ ở bậc 3; các bậc cao dùng Vĩ thú khác để máu/giáp/công tăng ngặt thật sự.
const TIER_BEAST = [16101, 16201, 16301, 16401, 16501, 16101, 16201, 16401, 16501, 16101];
const tierBeast = (tier) => TIER_BEAST[Math.min(Math.max(1, Math.floor(Number(tier) || 1)), TIER_BEAST.length) - 1];
const beastIdx = (tier) => HERO_BASE.indexOf(tierBeast(tier)) + 1;   // 1..5 (cũng là art 30000+idx của client)
const beastRun = (tier) => {   // lần xuất hiện thứ mấy của Vĩ thú này (0 = lần đầu) ⇒ hậu tố " +N"
  const t = Math.min(Math.max(1, Math.floor(Number(tier) || 1)), TIER_BEAST.length);
  let n = 0;
  for (let i = 0; i < t - 1; i += 1) if (TIER_BEAST[i] === TIER_BEAST[t - 1]) n += 1;
  return n;
};
const HERO_OF = new Proxy({}, { get: (_, k) => tierBeast(Number(k)) });
const MAIL_TYPE = 3;                                           // TYPE_SYS: client đọc params.intro + attachments
const PENDING_KEEP = 20;
const KILL_LOG_KEEP = 20;      // J195: giữ 20 mốc hạ bậc gần nhất (1 tuần guild top ~vài bậc)

// ---------------------------------------------------------------------------------------------
// Thông số (tunables guild_boss.*)
const T = (k) => TUNE.get("guild_boss." + k);
// J305: máu KHÔNG còn hệ số riêng từng bậc ⇒ máu bậc k = hp_base × hp_mul^(k-1) (từ bậc 6 × hp_mul_after9),
// TĂNG NGẶT theo bậc 1..30 (bậc 4 10,34tr → bậc 5 11,89tr). J202b bù độ khó bằng cách BÓP MÁU bậc 5/8
// (Kokuo, Isobu) và bậc 10 nên thanh máu TỤT dù số ngày hạ bậc đúng — đó là lỗi người chơi thấy.
// Nay phần bù chuyển sang PHÒNG THỦ riêng từng bậc: def boss = boss_def × (1+boss_def_step)^(bậc-1) ×
// DEF_TIER_ADJ[bậc], nên sát thương người chơi THẤY trong trận CHÍNH LÀ sát thương trừ vào thanh máu
// (engine đánh giá đúng def đó, không có hệ số ẩn giữa số hiện ra và thanh máu).
// Mảng dưới đo bằng work/tools/sim/gboss_def_adj.js trên đội hình THẬT (realcopy ẩn danh, cùng seed với
// "trước"): giữ nguyên def gốc ở bậc 1..4 (ngày hạ bậc lệch ≤6%), hạ def ở bậc 5/6/7/8/9/10 (0,85 / 0,85 /
// 0,85 / 0,7 / 0,85 / 0,7). Ba bậc 5, 8, 10 KHÔNG THỂ giữ số ngày cũ: máu J202b bị bóp còn 0,29 / 0,31 /
// 0,57 lần nên nay máu phải cao gấp 3,45 / 3,23 / 1,76 lần, trong khi sát thương mỗi trận chỉ tăng được tối
// đa ~2,5 lần (đã chạm trần sát thương cố định của kỹ năng) ⇒ bậc đó dai hơn trước, KHÔNG bậc nào dễ đi.
// Bậc 9 lệch 12,2% vì máu J202b bậc 9 vốn phình 1,13 lần. Vật lý/phép vẫn NGANG NHAU: def và mp_def cùng
// một hệ số. Bậc >10 dùng hệ số của bậc 10 (def vẫn tăng ngặt nhờ boss_def_step).
// (gboss_calib.js — đội GIẢ của J195 — không áp mảng này; số cân bằng lấy từ real_gboss.js.)
const DEF_TIER_ADJ = [1.6, 1.6, 1.25, 1.6, 1.25, 1.25, 1, 0.8, 1, 0.8];
// J305b — ATK_TIER_ADJ: sát thương Vĩ thú theo bậc (nhân lên atk/mp ĐÃ bão hoà 1,02×/bậc ở statMuls). Được GIẢM
// mức tăng so với trần dữ liệu hero nhưng bậc sau vẫn ≥ bậc trước ×1,02 (luật J305). Máu dùng hệ số riêng
// HP_TIER_ADJ ≥ 1 (máu vẫn TĂNG NGẶT). Cả ba mảng đo bằng work/tools/sim/gboss_def_adj.js (đội hình THẬT
// realcopy ẩn danh, engine thật) ⇒ nguồn số: work/tools/sim/gboss_def_adj.json.
const ATK_TIER_ADJ = [1.1, 1.1, 1.45, 1.25, 0.8, 0.8, 0.85, 0.85, 0.9, 0.95];
const HP_TIER_ADJ = [1.1787, 1.1069, 1.3079, 1.3577, 1.5481, 1.5514, 1.8992, 2.4256, 2.4365, 2.9971];
const tierAdj = (arr, tier) => {
  const k = Math.max(1, Math.floor(Number(tier) || 1));
  return Number(arr[Math.min(k, arr.length) - 1]) || 1;
};
const hpParams = () => ({ base: T("hp_base"), mul: T("hp_mul"), mulAfter: T("hp_mul_after9"), capTier: TIERS_NAMED,
  adj: HP_TIER_ADJ, spill: Number(T("spill_on")) !== 0 });   // adj: hệ số máu riêng từng bậc (shared_boss.hpMaxOf), bậc >10 dùng hệ số bậc 10
// Phòng thủ boss bậc `tier` (gán cho CẢ def và mp_def của đơn vị boss): boss_def × (1+step)^(bậc-1) × DEF_TIER_ADJ.
function defAt(tier) {
  const k = Math.max(1, Math.floor(Number(tier) || 1));
  return Math.max(0, Math.round(T("boss_def") * Math.pow(1 + T("boss_def_step"), k - 1) * tierAdj(DEF_TIER_ADJ, k)));
}
function rules() {
  return {
    open_guild_lv: T("open_guild_lv"), daily_fights: T("daily_fights"), max_hires: T("max_hires"),
    armor_step: T("armor_step"), armor_cap: T("armor_cap"), rally_min: T("rally_min"), rally_bonus: T("rally_bonus"),
    hp_base: T("hp_base"), hp_mul: T("hp_mul"), hp_mul_after9: T("hp_mul_after9"), join_hours: T("join_hours"),
    retreat_tiers: T("retreat_tiers"), spill_on: T("spill_on"), full_share: T("full_share"), min_gold_share: T("min_gold_share"), fight_gold: T("fight_gold"), fight_gold_day_cap: T("fight_gold_day_cap"),
    point_base: T("point_base"), dmg_per_point: T("dmg_per_point"), point_fight_cap: T("point_fight_cap"),
    point_day_cap: T("point_day_cap"), boss_def: T("boss_def"), boss_def_step: T("boss_def_step"),
    // J306: ví dụ máu bậc 1/5/10 từ công thức thật + vàng kết liễu mỗi bậc (bảng quà đang chạy)
    hp_t1: SB.hpMaxOf(1, hpParams()), hp_t5: SB.hpMaxOf(5, hpParams()), hp_t10: SB.hpMaxOf(10, hpParams()),
    killer_gold: RW.tierRow(1).killer.filter((c) => c.type === 3).reduce((a, c) => a + c.amount, 0),
    // T302: quà kết liễu lớn (vàng bậc 1 để làm ví dụ) + ngưỡng đóng góp
    killer_bonus_share: T("killer_bonus_share"),
    killer_bonus_gold: (RW.tierRow(1).killer_bonus || []).filter((c) => c.type === 3).reduce((a, c) => a + c.amount, 0),
  };
}

// ---------------------------------------------------------------------------------------------
// Đồng hồ
let offsetMs = 0;
const nowMs = () => Date.now() + offsetMs;
const nowSec = () => Math.floor(nowMs() / 1000);
const pad = (n) => (n < 10 ? "0" + n : "" + n);
const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const dayKey = (ms) => ymd(new Date(ms === undefined ? nowMs() : ms));
function weekKey(ms) {           // thứ Hai 00:00 (VN) của tuần chứa `ms`
  const d = new Date(ms === undefined ? nowMs() : ms);
  return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
}
const weeksBetween = (a, b) => Math.max(1, Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / (7 * 86400 * 1000)));

// ---------------------------------------------------------------------------------------------
// Tên/đội boss theo bậc
const nameOf = (tier) => NAMES[beastIdx(tier) - 1] + (beastRun(tier) ? " +" + beastRun(tier) : "");
// J305 — SÁT THƯƠNG boss tăng NGẶT theo bậc 1..30: bậc 6+ lặp lại Vĩ thú theo TIER_BEAST với LV_STEP
// chạm trần 270 nên atk/mp THÔ của bản ghi TỤT (bậc 5 Kokuo 18.225 → bậc 6 Shukaku+1 4.335). Nhân atk
// (công) và mp (công phép của engine) bằng hệ số bậc riêng, chỉ đủ để mỗi bậc ≥ bậc trước ×(1+ATK_MIN_STEP).
// Hệ số TÍNH TỪ dữ liệu hero lúc chạy (không chép tay) nên đổi ConfigData/hero vẫn đơn điệu; đệm 1 lần.
// Lấy trần theo CHUỖI ĐÃ NÂNG (không nhân dồn hệ số) nên bậc 30 chỉ ~+2%/bậc, boss không thành vô địch.
const ATK_MIN_STEP = 0.02;      // mỗi bậc ≥ +2% sát thương so với bậc trước (sau làm tròn 1 đơn vị vẫn tăng)
let STAT_MUL = null;
function statMuls() {
  if (STAT_MUL) return STAT_MUL;
  const atk = [], mp = [];
  let pa = 0, pm = 0;
  for (let k = 1; k <= 30; k += 1) {
    const lv = LV_STEP[Math.min(k - 1, LV_STEP.length - 1)];
    const id = tierBeast(k);
    const qs = (S.heroQualities && S.heroQualities[id]) || [];
    if (!qs.length) { atk.push(1); mp.push(1); continue; }
    const r = S.npcHeroQ(id, lv, Math.max(...qs));
    const ra = Math.max(1, Number(r.atk) || 1), rm = Math.max(1, Number(r.mp) || 1);
    const na = Math.max(ra, pa * (1 + ATK_MIN_STEP));     // trần = max(chỉ số thô, bậc trước +2%)
    const nm = Math.max(rm, pm * (1 + ATK_MIN_STEP));
    atk.push(na / ra);
    mp.push(nm / rm);
    pa = na;
    pm = nm;
  }
  STAT_MUL = { atk, mp };
  return STAT_MUL;
}
function statMulOf(tier) {
  const s = statMuls();
  const i = Math.min(Math.max(1, Math.floor(Number(tier) || 1)), s.atk.length) - 1;
  return { atk: s.atk[i], mp: s.mp[i] };
}
// Bản ghi Vĩ thú THÔ (chưa thay def/máu/hệ số atk) — dùng chung cho teamFor và sim cân bằng.
function rawUnit(tier) {
  const k = Math.max(1, Math.floor(Number(tier) || 1));
  const lv = LV_STEP[Math.min(k - 1, LV_STEP.length - 1)];
  const id = tierBeast(k);
  const qs = (S.heroQualities && S.heroQualities[id]) || [];
  if (!qs.length) return null;
  return { rec: S.npcHeroQ(id, lv, Math.max(...qs)), statMul: statMulOf(k) };   // phẩm cao nhất của Vĩ thú (11)
}
// J305 — atk/mp CUỐI của bậc 1..upTo: thô × hệ số bão hoà × hệ số bậc (adjArr), rồi lượt ĐƠN ĐIỆU: mỗi bậc
// ≥ ceil(bậc trước × (1+ATK_MIN_STEP)) CHO CẢ atk lẫn mp (luật: sát thương/công phép bậc sau luôn mạnh hơn bậc trước).
// gboss_def_adj.js dùng đúng hàm này (adjArr khác) nên số đo khớp số chạy thật.
function statsChain(adjArr, upTo) {
  const atk = [], mp = [];
  const n = Math.max(1, Math.min(30, Math.floor(Number(upTo) || 30)));
  for (let k = 1; k <= n; k += 1) {
    const u = rawUnit(k);
    const adj = tierAdj(adjArr, k);
    let a = u ? Math.round(u.rec.atk * u.statMul.atk * adj) : 1;
    let m = u ? Math.round(u.rec.mp * u.statMul.mp * adj) : 1;
    if (k > 1) {
      a = Math.max(a, Math.ceil(atk[k - 2] * (1 + ATK_MIN_STEP)));
      m = Math.max(m, Math.ceil(mp[k - 2] * (1 + ATK_MIN_STEP)));
    }
    atk.push(a);
    mp.push(m);
  }
  return { atk, mp };
}
function teamFor(tier, hpPool) {   // T193: đội = ĐÚNG Vĩ thú của bậc (chapter_npc vĩ thú, cấp theo bậc, trần engine 270)
  const u = rawUnit(tier);
  if (!u) return [];
  const { rec, statMul } = u;   // engine cần Config.equip[0] rỗng (engine_node T193)
  // J195 — CÂN BẰNG: def/mp_def của Vĩ thú trong engine lệch nhau ~1e5 (bậc lẻ def ~1e5, bậc chẵn mp_def
  // ~1e5) ⇒ một hệ gần như vô sát thương, bậc 3 chỉ ăn ~337/trận. Thay CẢ HAI bằng một số cân bằng
  // `guild_boss.boss_def` (× hệ số bậc) để đội vật lý và đội phép mạnh ngang nhau; chỉ số khác giữ nguyên.
  const d = defAt(tier);         // J305: phòng thủ riêng từng bậc (bù độ khó thay cho hệ số máu của J202b)
  rec.def = d;
  rec.mp_def = d;
  const st = statsChain(ATK_TIER_ADJ, Math.floor(Number(tier) || 1));   // J305: atk/mp ĐÃ nhân hệ số bậc + ép tăng ngặt
  rec.atk = st.atk[st.atk.length - 1];
  rec.mp = st.mp[st.mp.length - 1];
  // Máu ĐƠN VỊ boss trong trận = máu CÒN LẠI của thanh máu chung: máu Vĩ thú trong engine có bậc chỉ 290
  // ⇒ trận kết thúc sau 1 đòn (đo ra ~337). Để nguyên thanh máu chung trên đơn vị thì sát thương mỗi trận
  // mới là sức đánh thật và trận cuối vẫn khớp phần máu còn lại.
  const pool = Math.floor(Number(hpPool));
  if (Number.isFinite(pool) && pool > 0) { rec.hp = pool; rec.maxhp = pool; }
  return [rec];
}

// ---------------------------------------------------------------------------------------------
// Boss của bang (g.boss) — tạo lười, đồng bộ ngày/tuần mỗi lần chạm
function fresh(wk) {
  const b = {
    week: wk, day: "", dayMembers: {}, members: {}, kills: 0, dealt: 0, tierAt: 0, lastKill: null,
    tierSeen: nowSec(), killLog: [],     // J195: mốc bậc xuất hiện (giây) + nhật ký hạ bậc [{tier, ms}]
    rally: { day: "", until: 0, by: 0 }, pending: [], last: null,
  };
  SB.startTier(b, 1, hpParams());
  return b;
}
function bossOf(g) {
  if (!g.boss || typeof g.boss !== "object" || !g.boss.tierDmg) g.boss = fresh(weekKey());
  const b = g.boss;
  // J195: bản ghi CŨ (trước bản sửa) thiếu `killLog`/`tierSeen` ⇒ bù tại chỗ, không lỗi, không mất dữ liệu.
  if (!Array.isArray(b.killLog)) b.killLog = [];
  if (!Number(b.tierSeen)) b.tierSeen = Number(b.tierAt) || nowSec();
  // Máu đã lưu có thể lớn hơn trần mới (bản cũ hp 2e9) ⇒ kẹp về máu bậc hiện tại, tránh thanh máu vô hạn.
  const hm = SB.hpMaxOf(b.tier, hpParams());
  // J305: bản ghi cũ lưu `hpMax` theo công thức J202b (bậc 5/8 bị bóp máu). Trần MỚI LỚN HƠN ⇒ nâng trần,
  // GIỮ nguyên máu còn lại (không hồi, không reset tiến độ). Trần mới NHỎ HƠN máu còn lại ⇒ kẹp về trần.
  if (!Number(b.hpMax)) b.hpMax = hm;
  else if (hm > Number(b.hpMax) && Number(b.hp) <= hm) b.hpMax = hm;
  if (!Number(b.hp)) { b.hpMax = hm; b.hp = hm; }
  if (Number(b.hp) > hm) { b.hpMax = hm; b.hp = hm; }
  return b;
}
function memOf(b, pid, name) {
  const wk = b.week, dk = b.day;
  let m = b.members[pid];
  if (!m) m = b.members[pid] = { name: "", day: dk, dDay: 0, wk, dWeek: 0, fights: 0 };
  if (m.day !== dk) { m.day = dk; m.dDay = 0; }
  if (m.wk !== wk) { m.wk = wk; m.dWeek = 0; m.fights = 0; }
  if (name) m.name = name;
  return m;
}

// Sang tuần mới: MỌI bang của server cùng chốt (để xếp hạng guild toàn server trên cùng dữ liệu).
function rollAll(wk, bagServerId) {
  const guilds = Object.values(G.bag(bagServerId).guilds);
  const snaps = [];
  for (const g of guilds) {
    const b = g.boss;
    if (!b || typeof b !== "object" || !b.tierDmg || b.week === wk) continue;
    const pids = Object.keys(b.members || {}).filter((k) => b.members[k].wk === b.week && b.members[k].fights > 0 && g.members[k]).map(Number);
    const snap = pids.length ? { week: b.week, tier: b.tier, dealt: b.dealt, at: b.tierAt || 0, pids, rank: 0, items: [], sent: {} } : null;
    const gap = weeksBetween(b.week, wk);
    const next = Math.max(1, b.tier - T("retreat_tiers") * gap);
    b.week = wk;
    b.dealt = 0;
    b.tierAt = 0;
    b.lastKill = null;
    b.last = snap;
    b.killLog = [];       // J195: thời gian hạ bậc chỉ tính trong tuần
    b.tierSeen = nowSec();
    for (const k of Object.keys(b.members)) { b.members[k].wk = wk; b.members[k].dWeek = 0; b.members[k].fights = 0; }
    SB.startTier(b, next, hpParams());
    if (snap) snaps.push({ g, snap });
  }
  snaps.sort((x, y) => y.snap.tier - x.snap.tier || y.snap.dealt - x.snap.dealt || (x.snap.at || 1e15) - (y.snap.at || 1e15) || x.g.id - y.g.id);
  snaps.forEach((r, i) => { r.snap.rank = i + 1; r.snap.items = RW.weeklyItems(i + 1); });
  if (snaps.length) G.save(bagServerId);
}
function sync(g) {
  const b = bossOf(g);
  const wk = weekKey();
  if (b.week !== wk) rollAll(wk);
  const dk = dayKey();
  if (b.day !== dk) { b.day = dk; b.dayMembers = {}; }
  return b;
}

// ---------------------------------------------------------------------------------------------
// Bộ đếm của MỘT nhân vật (misc.guildBoss): lượt, ninja đã dùng, lính đã thuê, trần quà/ngày.
function bagOf(state) {
  const misc = state && state.misc;
  if (!misc) return null;
  if (!misc[BAG]) misc[BAG] = {};
  const b = misc[BAG];
  const dk = dayKey();
  if (b.day !== dk) { b.day = dk; b.fights = 0; b.joinHeroIds = []; b.usedHires = []; b.gold = 0; b.point = 0; }
  if (!Array.isArray(b.joinHeroIds)) b.joinHeroIds = [];
  if (!Array.isArray(b.usedHires)) b.usedHires = [];
  for (const k of ["fights", "gold", "point"]) if (!Number(b[k])) b[k] = 0;
  return b;
}

const entryOfMe = () => G.myEntry();
const meName = () => String((S.getState().attr || {}).team_name || "");
const isLeader = (m) => Number(m && m.role) === G.ROLE.BOSS || Number(m && m.role) === G.ROLE.ELDER;

// Cổng chung: ở bang + bang đủ cấp. Trả {entry} hoặc {fail}.
function gate() {
  const entry = entryOfMe();
  if (!entry) return { fail: E.guildNotIn() };
  const need = T("open_guild_lv");
  if (Number(entry.guild.level) < need) {
    return { fail: E.invalidMsg("Bang hội phải đạt cấp " + need + " mới mở Boss Guild (bang bạn đang cấp " + entry.guild.level + ")") };
  }
  return { entry };
}

const armorNow = (b) => SB.armorOf(Object.keys(b.dayMembers).length, T("armor_step"), T("armor_cap"));
const rallyOn = (b) => Number(b.rally.until) > nowSec();
const mulNow = (b) => 1 + armorNow(b) + (rallyOn(b) ? T("rally_bonus") : 0);

// ---------------------------------------------------------------------------------------------
// Lệnh
function info() {
  const gt = gate();
  if (gt.fail) return gt.fail;
  const g = gt.entry.guild;
  const b = sync(g);
  const me = S.currentPlayerId();
  const cb = bagOf(S.getState());
  const m = memOf(b, me);
  const joinedAt = Number((g.members[me] || {}).joined_at) || 0;
  const rewardWait = Math.max(0, Math.ceil((joinedAt + T("join_hours") * 3600 - Math.floor(Date.now() / 1000)) / 3600)) || 0;
  const killName = b.lastKill ? b.lastKill.name : "";
  return {
    tier: b.tier, name: nameOf(b.tier), hero_id: HERO_OF[b.tier] || 0, beast_id: 30000 + beastIdx(b.tier),
    hp: b.hp, hp_max: b.hpMax,
    killer: killName, killer_id: b.lastKill ? b.lastKill.pid : 0, killer_tier: b.lastKill ? b.lastKill.tier : 0,
    fights_left: Math.max(0, T("daily_fights") - cb.fights), join_hero_ids: cb.joinHeroIds.join(","),
    used_hires: cb.usedHires.slice(), armor: armorNow(b), distinct_today: Object.keys(b.dayMembers).length,
    mul: mulNow(b), rally_until: rallyOn(b) ? b.rally.until : 0,
    can_rally: isLeader(gt.entry.member) && b.rally.day !== b.day,
    my_damage_day: m.dDay, my_damage_week: m.dWeek, week_best_tier: b.tier, week_damage: b.dealt,
    guild_level: Number(g.level), rules: rules(), reward_wait_hours: rewardWait,
  };
}

function rally() {
  const gt = gate();
  if (gt.fail) return gt.fail;
  if (!isLeader(gt.entry.member)) return E.invalidMsg("Chỉ Bang chủ / Phó bang mới được hiệu triệu");
  const g = gt.entry.guild;
  const b = sync(g);
  if (b.rally.day === b.day) return E.invalidMsg("Hôm nay bang đã hiệu triệu đánh Boss rồi, mai hiệu triệu tiếp");
  b.rally = { day: b.day, until: nowSec() + T("rally_min") * 60, by: S.currentPlayerId() };
  G.save();
  const chat = CHAT.say(CHAT.TYPE.GUILD, "Hiệu triệu đánh Boss! Mọi người cùng đánh " + nameOf(b.tier) + " — sát thương +" +
    Math.round(T("rally_bonus") * 100) + "% trong " + T("rally_min") + " phút.");
  return { rally_until: b.rally.until, mul: mulNow(b), chat: chat && chat.chat ? chat.chat : null };
}

// ---- Trận
const idsOf = (v) => (Array.isArray(v) ? v : String(v === undefined ? "" : v).split(",")).map(Number).filter((x) => x > 0);

function startFight(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const g = gt.entry.guild;
  const st = S.getState();
  const b = sync(g);
  const cb = bagOf(st);
  if (cb.fights >= T("daily_fights")) return { fail: E.invalidMsg("Bạn đã hết lượt đánh Boss Guild hôm nay (" + T("daily_fights") + " lượt/ngày)") };
  const heroes = st.heroes || {};
  const wanted = idsOf(p[0]).filter((id) => heroes[id]);
  if (!wanted.length) return { fail: E.invalidMsg("Hãy chọn ninja chưa đánh Boss Guild hôm nay") };
  const done = wanted.filter((id) => cb.joinHeroIds.indexOf(id) >= 0);
  if (done.length) return { fail: E.invalidMsg("Ninja #" + done[0] + " đã đánh Boss Guild hôm nay, mỗi ninja chỉ đánh 1 lần/ngày") };
  const hireKey = String(p[1] === undefined || p[1] === null ? "" : p[1]);
  let hire = null;
  if (hireKey) {
    if (T("max_hires") < 1) return { fail: E.invalidMsg("Boss Guild hiện không cho thuê lính") };
    if (cb.usedHires.indexOf(hireKey) >= 0) return { fail: E.invalidMsg("Bạn đã thuê lính này đánh Boss Guild hôm nay") };
    hire = g.hires && g.hires[hireKey];
    if (!hire) return { fail: E.hireMissing() };
    if (Number(hire.player_id) === S.currentPlayerId()) return { fail: E.hireOwn() };
  }
  const ids = wanted.slice(0, 5 - (hire ? 1 : 0));
  const atk = SNAP.snapshotTeam(ids.map((id) => heroes[id]), (st.misc && st.misc.secrets) || [], st);
  if (!atk.length) return { fail: E.heroMissing() };
  const def = teamFor(b.tier, b.hp);
  if (!def.length) return { fail: E.arenaFoe() };
  let hireRec = null;
  if (hire) {
    try { hireRec = SNAP.snapshotTeam([JSON.parse(hire.hero)], [], null)[0] || null; } catch (e) { hireRec = null; }
    if (!hireRec) return { fail: E.hireMissing() };
    const pay = G.payHire(S.currentPlayerId(), hireKey);     // trừ vàng + trả chủ lính; lỗi (thiếu vàng…) ⇒ chưa đổi gì
    if (pay.error) return { fail: pay.error };
    atk.push(hireRec);
    cb.usedHires.push(hireKey);
  }
  cb.fights += 1;
  cb.joinHeroIds = cb.joinHeroIds.concat(ids);
  const job = {
    seed: 1 + Math.floor(Math.random() * 2147483646), tier: b.tier, ids, hireKey, atk, def,
    pid: S.currentPlayerId(), gid: g.id, name: meName(), sid: Number(st.server_id) || Number(global.__server_id) || 1,
  };
  job.sim = (SIM.usable && !SIM.usable()
    ? Promise.resolve({ result: 0, fightData: "", fallback: true })
    : SIM.simulate({ atk: job.atk, def: job.def, seed: job.seed }, {}));
  return job;
}

// Cộng dồn các ô giống nhau (cùng type + item_id) của nhiều danh sách quà.
function mergeCells(lists) {
  const m = new Map();
  for (const l of lists) for (const c of l || []) {
    const k = c.type + ":" + c.item_id;
    if (m.has(k)) m.get(k).amount += c.amount; else m.set(k, { type: c.type, item_id: c.item_id, amount: c.amount });
  }
  return Array.from(m.values());
}

// J306 — quà thành viên theo ĐÓNG GÓP: factor = min(1, share / full_share); mỗi ô × factor làm tròn XUỐNG (ô về 0 ⇒ bỏ),
// riêng ô VÀNG giữ ≥ min_gold_share (10%) để ai đã đánh cũng có quà.
function scaleCells(cells, factor, minGold) {
  if (factor >= 1) return (cells || []).map((c) => Object.assign({}, c));
  const out = [];
  for (const c of cells || []) {
    let amt = Math.floor(c.amount * factor);
    if (c.type === 3) amt = Math.max(amt, Math.floor(c.amount * minGold));
    if (amt > 0) out.push({ type: c.type, item_id: c.item_id, amount: amt });
  }
  return out;
}
const pctText = (x) => { const v = Math.round(x * 10000) / 100; return String(v).replace(".", ","); };

// Hạ bậc: ghi phiếu quà (mỗi người đủ điều kiện) vào g.boss.pending, cộng exp/quỹ bang. Thư gửi ở dueMail.
function onKill(g, b, kill) {
  const row = RW.tierRow(kill.tier);
  const top = SB.top(kill.tierDmg, 3);
  const joinSec = T("join_hours") * 3600;
  const real = Math.floor(Date.now() / 1000);
  b.kills += 1;
  b.lastKill = { tier: kill.tier, pid: kill.killer.pid, name: kill.killer.name, at: nowSec() };
  const rewards = {};
  const skipped = {};
  const hpMax = Number(kill.hpMax) || SB.hpMaxOf(kill.tier, hpParams());
  const fullShare = Math.max(0.0001, Number(T("full_share")) || 0.01);
  const minGold = Math.max(0, Math.min(1, Number(T("min_gold_share"))));
  const bonusShare = Math.max(0, Math.min(1, Number(T("killer_bonus_share"))));
  for (const k of Object.keys(kill.tierDmg)) {
    const mem = g.members[k];
    if (!mem) continue;
    if (real - (Number(mem.joined_at) || 0) < joinSec) { skipped[k] = true; continue; }   // vào bang < join_hours ⇒ không nhận quà hạ boss (J255: báo bằng thư không quà)
    const pid = Number(k);
    const rank = top.findIndex((t) => t.pid === pid) + 1;
    const roles = [];
    const dmg = kill.tierDmg[k].dmg;
    const share = dmg / hpMax;
    const lists = [scaleCells(row.member, Math.min(1, share / fullShare), minGold)];
    if (rank >= 1) { lists.push(row["top" + rank]); roles.push("top " + rank); }
    // J306: người kết liễu phải có đóng góp ≥ full_share mới nhận quà kết liễu (chống cướp đòn cuối)
    if (pid === kill.killer.pid && share >= fullShare) { lists.push(row.killer); roles.push("kết liễu"); }
    // T302: kết liễu + đóng góp ≥ killer_bonus_share (10%) ⇒ thêm quà kết liễu lớn (người yếu canh đòn cuối không có)
    if (pid === kill.killer.pid && share >= fullShare && share >= bonusShare && (row.killer_bonus || []).length) {
      lists.push(row.killer_bonus); roles[roles.length - 1] = "kết liễu lớn";
    }
    rewards[k] = { items: mergeCells(lists), role: roles.join(" + "), dmg, rank, share, full_share: fullShare };
  }
  b.pending.push({ seq: b.kills, tier: kill.tier, at: nowSec(), killer: kill.killer, top, rewards, skipped, sent: {} });
  if (b.pending.length > PENDING_KEEP) b.pending.splice(0, b.pending.length - PENDING_KEEP);
  try {   // J306: thông báo chat bang (quà kết liễu nhỏ, thông báo thay cho quà lớn)
    CHAT.say(CHAT.TYPE.GUILD, kill.killer.name + " kết liễu " + nameOf(kill.tier) + " bậc " + kill.tier + "!");
  } catch (e) { console.log("[guild_boss] chat ket lieu: " + (e && e.message)); }
  G.addGuildExp(g, row.guild_exp);
  g.fund = (Number(g.fund) || 0) + row.guild_fund;
  return { tier: kill.tier, name: nameOf(kill.tier), exp: row.guild_exp, fund: row.guild_fund, eligible: Object.keys(rewards).length };
}

function applyFight(job, res, err) {
  if (err) console.log("[guild_boss] sim loi: " + (err && err.message));
  const st = S.getState();
  const g = G.guildById(job.gid);
  const mem = g && g.members[job.pid];
  let isWin = false;
  try { isWin = Number(res && res.result) === 1 || (res && res.result) === true; } catch (e) { isWin = false; }
  let rec = "";
  try { rec = REPLAY.validRecord(res && res.fightData, job.seed, isWin) || ""; } catch (e) { rec = ""; }
  const raw = err || !res ? 0 : CSB.damageOf(rec, job.atk.length);
  const out = { useZip: 0, fightData: rec, raw_damage: raw, damage: 0, mul: 1, hp: 0, hp_max: 0, killed: false, killer: "", tier: job.tier, reward: { group_point: 0, gold: 0 } };
  if (!g || !mem) { out.error_note = "Bạn không còn trong bang này, sát thương không tính"; return out; }
  const b = sync(g);
  const me = memOf(b, job.pid, job.name);
  b.dayMembers[job.pid] = 1;                          // người KHÁC NHAU đã đánh trong ngày ⇒ phá giáp
  const mul = mulNow(b);
  const h = SB.hit(b, { pid: job.pid, name: job.name }, raw, mul, hpParams());
  const spillDmg = h.spill ? h.spill.dmg : 0;
  const total = h.dealt + spillDmg;   // J306: tràn sang bậc mới cũng tính vào sát thương ngày/tuần
  me.fights += 1;
  me.dDay += total;
  me.dWeek += total;
  b.dealt += total;
  if (!b.tierAt) b.tierAt = nowSec();
  out.damage = total;
  out.tier_damage = h.dealt;       // phần ở bậc vừa đánh
  if (spillDmg) { out.spill_tier = h.spill.tier; out.spill_dmg = spillDmg; }
  out.mul = mul;
  out.tier = h.tier;
  // Quà mỗi trận: điểm cống hiến + vàng, có trần/trận và trần/ngày (chống lạm phát).
  const cb = bagOf(st);
  const point = Math.max(0, Math.min(T("point_fight_cap"), T("point_base") + Math.floor(total / Math.max(1, T("dmg_per_point"))), T("point_day_cap") - cb.point));
  const gold = Math.max(0, Math.min(T("fight_gold"), T("fight_gold_day_cap") - cb.gold));
  cb.point += point;
  cb.gold += gold;
  if (point) st.attr.group_point = (Number(st.attr.group_point) || 0) + point;
  if (gold) S.grantActive([{ type: 3, item_id: 0, amount: gold }]);
  out.reward = { group_point: point, gold };
  if (h.killed) {
    // J195: ghi thời gian hạ bậc = từ lúc bậc xuất hiện tới lúc hạ (xếp hạng toàn server theo mốc này).
    const at = nowSec();
    const ms = Math.max(0, (at - (Number(b.tierSeen) || at)) * 1000);
    b.killLog.push({ tier: h.kill.tier, ms, at });
    if (b.killLog.length > KILL_LOG_KEEP) b.killLog.splice(0, b.killLog.length - KILL_LOG_KEEP);
    b.tierSeen = at;
    out.killed = true;
    out.killer = job.name;
    out.kill_ms = ms;
    out.reward.kill = onKill(g, b, h.kill);
  }
  out.hp = b.hp;
  out.hp_max = b.hpMax;
  out.next_tier = b.tier;
  G.save();
  if (h.killed) wakeMembers(g, b);
  return out;
}

// Người đang online nhận thư ngay (người offline nhận lúc Login / nhịp phút — cùng đường dueMail).
function wakeMembers(g, b) {
  const last = b.pending[b.pending.length - 1];
  for (const k of Object.keys(last.rewards)) {
    const st2 = S.onlineState(Number(k));
    if (st2) dueMail(st2).catch((e) => console.log("[guild_boss] thư quà: " + e.message));
  }
}

// ---- Bảng xếp hạng
// J195: thời gian hạ BẬC CAO NHẤT đã hạ trong tuần (ms); chưa hạ bậc nào ⇒ null.
function killMsOf(b) {
  const log = Array.isArray(b.killLog) ? b.killLog : [];
  let best = null;
  for (const r of log) if (best === null || Number(r.tier) > Number(best.tier)) best = r;
  const ms = best ? Number(best.ms) : null;
  return Number.isFinite(ms) && ms >= 0 ? Math.floor(ms) : null;
}
const msAsc = (a, b) => (a === null ? 1 : (b === null ? -1 : a - b));

// J195 — thứ tự xếp hạng guild (scope 1): bậc cao nhất ↓, sát thương TUẦN ↓, thời gian hạ bậc cao nhất ↑
// (nhanh hơn xếp trên), cuối cùng id ↑. Tách hàm để test gọi thẳng (t183).
const cmpRank = (x, y) => y.boss.tier - x.boss.tier || y.boss.dealt - x.boss.dealt
  || msAsc(killMsOf(x.boss), killMsOf(y.boss)) || x.id - y.id;   // chưa có thời gian ⇒ cuối bảng
function rank(params) {
  const scope = Number((params || [])[0]) === 1 ? 1 : 0;
  const gt = gate();
  if (gt.fail) return gt.fail;
  const g = gt.entry.guild;
  const b = sync(g);
  const me = S.currentPlayerId();
  if (scope === 0) {
    const rows = Object.keys(b.members).map((k) => ({ pid: Number(k), m: memOf(b, Number(k)) })).filter((r) => r.m.dWeek > 0 && g.members[r.pid])
      .sort((x, y) => y.m.dWeek - x.m.dWeek || x.pid - y.pid);
    const list = rows.map((r, i) => {
      const live = G.snapshot(r.pid);
      return { rank: i + 1, player_id: r.pid, player_name: live ? live.name : r.m.name, icon: live ? live.icon : 0,
        team_lv: live ? live.level : 0, damage_week: r.m.dWeek, damage_day: r.m.dDay, fights: r.m.fights };
    });
    const mine = list.find((r) => r.player_id === me);
    return { scope: 0, ranks: list, my_rank: mine ? mine.rank : -1, my_damage_week: memOf(b, me).dWeek };
  }
  const all = Object.values(G.bag().guilds).filter((x) => x.boss && x.boss.tierDmg && x.boss.week === b.week && x.boss.dealt > 0)
    // J195 — thứ tự: bậc cao nhất ↓, sát thương TUẦN ↓, thời gian hạ bậc cao nhất ↑ (nhanh hơn xếp trên), id ↑.
    .sort(cmpRank);
  const list = all.map((x, i) => ({ rank: i + 1, group_id: x.id, group_name: x.name, icon: x.icon, level: x.level,
    tier: x.boss.tier, name: nameOf(x.boss.tier), damage: x.boss.dealt, damage_week: x.boss.dealt,
    kill_ms: killMsOf(x.boss), hp: x.boss.hp, hp_max: x.boss.hpMax }));
  const mine = list.find((r) => r.group_id === g.id);
  return { scope: 1, ranks: list.slice(0, 100), my_rank: mine ? mine.rank : -1, my_tier: b.tier };
}

function rewardsView() {
  const gt = gate();
  if (gt.fail) return gt.fail;
  const cur = RW.current();
  return {
    tiers: cur.tiers.map((r, i) => Object.assign({ tier: i + 1, name: nameOf(i + 1) }, r)),
    weekly: cur.weekly,
    per_fight: { gold: T("fight_gold"), gold_day_cap: T("fight_gold_day_cap"), point_base: T("point_base"),
      dmg_per_point: T("dmg_per_point"), point_fight_cap: T("point_fight_cap"), point_day_cap: T("point_day_cap") },
    rules: rules(),
  };
}

// ---------------------------------------------------------------------------------------------
// Thư quà (hạ boss + tuần) — gọi từ side_effects.due(st, nowSecArg): online/offline cùng một đường.
function guildOfState(state) {
  const pid = Number(state && state.player && state.player.id) || 0;
  if (!pid) return null;
  const sid = Number(state.server_id) || Number(global.__server_id) || 1;
  for (const g of Object.values(G.bag(sid).guilds)) if (g.members[pid]) return { g, sid, pid };
  return null;
}
async function dueMail(state, nowSecArg) {
  if (process.env.MOCK_TEST === "1" && Number(nowSecArg)) offsetMs = Number(nowSecArg) * 1000 - Date.now();
  const f = guildOfState(state);
  if (!f) return [];
  const prev = global.__server_id;
  global.__server_id = f.sid;
  let b;
  try { b = sync(f.g); } finally { global.__server_id = prev; }
  const jobs = [];
  for (const e of b.pending) {
    if (e.skipped && e.skipped[f.pid] && !e.sent[f.pid]) {   // J255: đã đánh nhưng vào bang chưa đủ join_hours ⇒ thư báo, không đính kèm
      e.sent[f.pid] = 1;
      jobs.push({ kind: "gboss_skip_" + f.g.id + "_" + e.seq, items: [], tier: e.tier,
        intro: "Boss Guild: bang đã hạ " + nameOf(e.tier) + " (bậc " + e.tier + ") nhưng bạn vào bang chưa đủ " + T("join_hours") + " giờ nên chưa nhận quà hạ Boss. Bạn vẫn nhận điểm cống hiến và vàng theo từng trận như bình thường. Lần sau hạ Boss bạn sẽ nhận quà." });
      continue;
    }
    const r = e.rewards[f.pid];
    if (!r || e.sent[f.pid]) continue;
    e.sent[f.pid] = 1;
    jobs.push({ kind: "gboss_kill_" + f.g.id + "_" + e.seq, items: r.items, tier: e.tier,
      intro: "Boss Guild: bang đã hạ " + nameOf(e.tier) + " (bậc " + e.tier + "). Phần thưởng của bạn" + (r.role ? " (" + r.role + ")" : "") + "." +
        (r.share !== undefined ? " Đóng góp " + pctText(r.share) + "% máu bậc (đủ quà từ " + pctText(r.full_share) + "%)" +
          (r.share < r.full_share ? ": quà thành viên nhận theo tỉ lệ, vàng tối thiểu " + Math.round(T("min_gold_share") * 100) + "%." : ": nhận đủ quà thành viên.") : "") });
  }
  const L = b.last;
  if (L && L.rank > 0 && L.pids.indexOf(f.pid) >= 0 && !L.sent[f.pid] && L.items.length) {
    L.sent[f.pid] = 1;
    jobs.push({ kind: "gboss_week_" + f.g.id + "_" + L.week, items: L.items, tier: L.tier,
      intro: "Boss Guild tuần " + L.week + ": bang xếp hạng " + L.rank + " toàn server (bậc " + L.tier + ")." });
  }
  if (!jobs.length) return [];
  G.save(f.sid);
  const sent = [];
  for (const j of jobs) {
    const mailId = await MAIL.sendSystem(f.pid, {
      message_type: MAIL_TYPE, box_id: 0, attachments: j.items, params: { kind: j.kind, intro: j.intro, tier: j.tier },
      title: "", body: "", send_name: "Hệ thống", source: "guild_boss",
    });
    sent.push({ kind: j.kind, mail_id: mailId, items: j.items });
  }
  await MAIL.refresh(state);
  return sent;
}

module.exports = {
  onKill, scaleCells,
  info, rally, startFight, applyFight, rank, rewardsView, dueMail,
  nameOf, statsChain, TIER_BEAST, tierBeast, teamFor, weekKey, dayKey, rules, bossOf, sync, mergeCells, TIERS_NAMED, killMsOf, cmpRank,
  hpParams, defAt, DEF_TIER_ADJ, ATK_TIER_ADJ, HP_TIER_ADJ, rawUnit, statMulOf,
};
