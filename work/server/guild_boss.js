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
const FS = require("./boss_fight_snap");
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
// J305 — bảng Vĩ thú theo bậc 1..10. Engine cứng Tam Vĩ (16301) chỉ nhận 1 sát thương/đòn nên Tam Vĩ chỉ ở bậc 3.
// J384 — bậc > 10 xoay vòng tiếp BEAST_CYCLE (bỏ Tam Vĩ): 11 Matatabi +2, 12 Son Goku +2, 13 Kokuo +2, 14 Shukaku +3…
const TIER_BEAST = [16101, 16201, 16301, 16401, 16501, 16101, 16201, 16401, 16501, 16101];
const BEAST_CYCLE = [16201, 16401, 16501, 16101];
const tierOfInt = (tier) => Math.max(1, Math.min(999, Math.floor(Number(tier) || 1)));
const tierBeast = (tier) => {
  const k = tierOfInt(tier);
  return k <= TIER_BEAST.length ? TIER_BEAST[k - 1] : BEAST_CYCLE[(k - TIER_BEAST.length - 1) % BEAST_CYCLE.length];
};
const beastIdx = (tier) => HERO_BASE.indexOf(tierBeast(tier)) + 1;   // 1..5 (cũng là art 30000+idx của client)
const beastRun = (tier) => {   // lần xuất hiện thứ mấy của Vĩ thú này (0 = lần đầu) ⇒ hậu tố " +N"
  const t = tierOfInt(tier), id = tierBeast(t);
  let n = 0;
  for (let i = 1; i < t; i += 1) if (tierBeast(i) === id) n += 1;
  return n;
};
const HERO_OF = new Proxy({}, { get: (_, k) => tierBeast(Number(k)) });
const MAIL_TYPE = 3;                                           // TYPE_SYS: client đọc params.intro + attachments
const PENDING_KEEP = 20;
const KILL_LOG_KEEP = 20;      // J195: giữ 20 mốc hạ bậc gần nhất (1 tuần guild top ~vài bậc)

// ---------------------------------------------------------------------------------------------
// Thông số (tunables guild_boss.*)
const T = (k) => TUNE.get("guild_boss." + k);
// J384 — MỌI chỉ số boss bậc k TĂNG ĐỀU theo công thức (không còn mảng vá theo bậc, đúng cho mọi bậc kể cả > 10):
//   atk = mp           = atk_base × g^(k-1)
//   def = mp_def       = boss_def × g^(k-1)        (g = 1 + boss_def_step)
//   máu                = hp_base  × hp_mul^(k-1)   (hp_mul ≥ g)
// Số đo bằng work/tools/sim/j384_fit.js trên người chơi THẬT 23/11 (schema realcopy_1123), engine thật.
const hpParams = () => ({ base: T("hp_base"), mul: T("hp_mul"), mulAfter: 1, capTier: 999, adj: null,
  spill: Number(T("spill_on")) !== 0 });
const growth = (over) => 1 + Number((over && over.boss_def_step) != null ? over.boss_def_step : T("boss_def_step"));
// Phòng thủ boss bậc `tier` (gán cho CẢ def và mp_def): boss_def × g^(bậc-1).
function defAt(tier, over) {
  const k = tierOfInt(tier);
  const d0 = (over && over.boss_def != null) ? over.boss_def : T("boss_def");
  return Math.max(0, Math.round(d0 * Math.pow(growth(over), k - 1)));
}
// Công vật lý = công phép (engine đọc `mp` làm công phép) bậc `tier`: atk_base × g^(bậc-1).
function atkAt(tier, over) {
  const k = tierOfInt(tier);
  const a0 = (over && over.atk_base != null) ? over.atk_base : T("atk_base");
  return Math.max(1, Math.round(a0 * Math.pow(growth(over), k - 1)));
}
function rules() {
  return {
    open_guild_lv: T("open_guild_lv"), daily_fights: T("daily_fights"), max_hires: T("max_hires"),
    armor_step: T("armor_step"), armor_cap: T("armor_cap"), rally_min: T("rally_min"), rally_bonus: T("rally_bonus"),
    rally_hi_tier: T("rally_hi_tier"), rally_hi_daily: T("rally_hi_daily"), rally_gap_h: T("rally_gap_h"),
    hp_base: T("hp_base"), hp_mul: T("hp_mul"), hp_mul_after9: T("hp_mul_after9"), join_hours: T("join_hours"),
    retreat_tiers: T("retreat_tiers"), spill_on: T("spill_on"), full_share: T("full_share"), min_gold_share: T("min_gold_share"), fight_gold: T("fight_gold"), fight_gold_day_cap: T("fight_gold_day_cap"),
    point_base: T("point_base"), dmg_per_point: T("dmg_per_point"), point_fight_cap: T("point_fight_cap"),
    point_day_cap: T("point_day_cap"), boss_def: T("boss_def"), boss_def_step: T("boss_def_step"),
    // J306: ví dụ máu bậc 1/5/10 từ công thức thật + vàng kết liễu mỗi bậc (bảng quà đang chạy)
    hp_t1: SB.hpMaxOf(1, hpParams()), hp_t5: SB.hpMaxOf(5, hpParams()), hp_t10: SB.hpMaxOf(10, hpParams()), atk_base: T("atk_base"),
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
// Bản ghi Vĩ thú THÔ (chưa thay def/atk/máu) — dùng chung cho teamFor và sim cân bằng.
function rawUnit(tier) {
  const k = tierOfInt(tier);
  const lv = LV_STEP[Math.min(k - 1, LV_STEP.length - 1)];
  const id = tierBeast(k);
  const qs = (S.heroQualities && S.heroQualities[id]) || [];
  if (!qs.length) return null;
  return { rec: S.npcHeroQ(id, lv, Math.max(...qs)) };   // phẩm cao nhất của Vĩ thú (11)
}
// J480: biên bản trận gửi client ghi chỉ số bằng int 32 bit (đọc có dấu) ⇒ công/thủ > 2^31−1 đọc ra số âm (bậc ≈34+).
// Chặn trần ở 2^31−1: ở mức đó 1 đòn đã giết cả đội nên lối chơi không đổi. Máu đi khối đuôi 480480 riêng (không chặn).
const I31 = 2147483647;
function capStats(rec) {
  for (const k of ["atk", "mp", "def", "mp_def"]) if (Number(rec[k]) > I31) rec[k] = I31;
  return rec;
}
function teamFor(tier, hpPool, over) {   // over: chỉ cho sim cân bằng (atk_base/boss_def/boss_def_step)   // T193: đội = ĐÚNG Vĩ thú của bậc (chapter_npc vĩ thú, cấp theo bậc, trần engine 270)
  const u = rawUnit(tier);
  if (!u) return [];
  const { rec } = u;   // engine cần Config.equip[0] rỗng (engine_node T193)
  // J195 — CÂN BẰNG: def/mp_def của Vĩ thú trong engine lệch nhau ~1e5 (bậc lẻ def ~1e5, bậc chẵn mp_def
  // ~1e5) ⇒ một hệ gần như vô sát thương, bậc 3 chỉ ăn ~337/trận. Thay CẢ HAI bằng một số cân bằng
  // `guild_boss.boss_def` (× hệ số bậc) để đội vật lý và đội phép mạnh ngang nhau; chỉ số khác giữ nguyên.
  const d = defAt(tier, over);       // J305: phòng thủ riêng từng bậc (bù độ khó thay cho hệ số máu của J202b)
  rec.def = d;
  rec.mp_def = d;
  rec.atk = atkAt(tier, over);   // J384: công = công phép, tăng đều g^(bậc-1)
  rec.mp = rec.atk;
  rec.cc_guard = 1;       // J384: boss không bị đẩy/kéo liên tục và không bị hút năng lượng ⇒ ra đòn thật (engine Hero.js ccGuard/energyGuard)
  rec.energy_guard = 1;
  // Máu ĐƠN VỊ boss trong trận = máu CÒN LẠI của thanh máu chung: máu Vĩ thú trong engine có bậc chỉ 290
  // ⇒ trận kết thúc sau 1 đòn (đo ra ~337). Để nguyên thanh máu chung trên đơn vị thì sát thương mỗi trận
  // mới là sức đánh thật và trận cuối vẫn khớp phần máu còn lại.
  const pool = Math.floor(Number(hpPool));
  if (Number.isFinite(pool) && pool > 0) { rec.hp = pool; rec.maxhp = pool; }
  return [capStats(rec)];
}
// J408: đội Vĩ thú theo ID tuỳ chọn (Lục–Cửu Vĩ, không nằm trong TIER_BEAST). Logic như teamFor, nhưng
// id truyền vào và chỉ số (def/atk/cấp) lấy theo statTier. teamFor cũ giữ nguyên hành vi.
function teamForBeast(id, statTier, hpPool) {
  const k = tierOfInt(statTier);
  const lv = LV_STEP[Math.min(k - 1, LV_STEP.length - 1)];
  const qs = (S.heroQualities && S.heroQualities[id]) || [];
  if (!qs.length) return [];
  const rec = S.npcHeroQ(id, lv, Math.max(...qs));
  if (!rec) return [];
  const d = defAt(k, undefined);
  rec.def = d;
  rec.mp_def = d;
  rec.atk = atkAt(k, undefined);
  rec.mp = rec.atk;
  rec.cc_guard = 1;
  rec.energy_guard = 1;
  const pool = Math.floor(Number(hpPool));
  if (Number.isFinite(pool) && pool > 0) { rec.hp = pool; rec.maxhp = pool; }
  return [capStats(rec)];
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
// J475: Hiệu triệu — từ bậc `rally_hi_tier` được `rally_hi_daily` lần/ngày, lần sau cách lần trước ≥ `rally_gap_h` giờ
// (tính từ lúc BẮT ĐẦU lần trước). Bản ghi cũ {day, until, by} chưa có n/at ⇒ coi như đã hiệu triệu 1 lần.
// J475c — quà phát bản (lệnh người dùng 04/12): bang ĐÃ hiệu triệu trong ngày RALLY_GIFT_DAY được +1 lượt hiệu triệu NGAY
// ngày đó (vẫn theo giãn cách rally_gap_h). Chỉ đúng ngày này ⇒ khởi động lại không cộng thêm, ngày khác không có tác dụng.
const RALLY_GIFT_DAY = "2026-12-04";
function rallyGift(b) {
  const r = b.rally;
  if (!r || b.day !== RALLY_GIFT_DAY || r.giftChk === RALLY_GIFT_DAY) return;
  r.giftChk = RALLY_GIFT_DAY;                       // xét ĐÚNG 1 lần, lần đầu thấy bang trong ngày (trước mọi lần hiệu triệu sau khi phát)
  if (r.day === RALLY_GIFT_DAY) { r.giftDay = RALLY_GIFT_DAY; r.gift = 1; }
}
function rallyState(b) {
  rallyGift(b);
  const r = b.rally || {};
  const used = r.day === b.day ? Math.max(1, Number(r.n) || 1) : 0;
  const gift = r.giftDay && r.giftDay === b.day ? Number(r.gift) || 0 : 0;
  const max = (b.tier >= T("rally_hi_tier") ? Math.max(1, T("rally_hi_daily")) : 1) + gift;
  const at = Number(r.at) || Math.max(0, Number(r.until || 0) - T("rally_min") * 60);
  const nextAt = used > 0 && used < max ? Math.max(at + Math.round(T("rally_gap_h") * 3600), Number(r.until) || 0) : 0;
  return { used, max, nextAt };
}
const hhmm = (sec) => { const d = new Date(sec * 1000); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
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
  const rs = rallyState(b);
  return {
    tier: b.tier, name: nameOf(b.tier), hero_id: HERO_OF[b.tier] || 0, beast_id: 30000 + beastIdx(b.tier),
    hp: b.hp, hp_max: b.hpMax,
    killer: killName, killer_id: b.lastKill ? b.lastKill.pid : 0, killer_tier: b.lastKill ? b.lastKill.tier : 0,
    fights_left: Math.max(0, T("daily_fights") - cb.fights), join_hero_ids: cb.joinHeroIds.join(","),
    used_hires: cb.usedHires.slice(), armor: armorNow(b), distinct_today: Object.keys(b.dayMembers).length,
    mul: mulNow(b), rally_until: rallyOn(b) ? b.rally.until : 0,
    can_rally: isLeader(gt.entry.member) && rs.used < rs.max,   // J475: còn lượt hôm nay (đang chờ giãn cách thì server báo giờ mở)
    rally_used: rs.used, rally_max: rs.max, rally_next_at: rs.nextAt,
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
  const rs = rallyState(b), now = nowSec();
  if (rs.used >= rs.max) {
    if (rs.max > 1) return E.invalidMsg("Hôm nay bang đã hiệu triệu đủ " + rs.max + " lần, mai hiệu triệu tiếp");
    return E.invalidMsg("Hôm nay bang đã hiệu triệu đánh Boss rồi, mai hiệu triệu tiếp" +
      (T("rally_hi_daily") > 1 ? " (Boss từ bậc " + T("rally_hi_tier") + " được hiệu triệu " + T("rally_hi_daily") + " lần/ngày)" : ""));
  }
  if (rallyOn(b)) return E.invalidMsg("Hiệu triệu đang mở, hãy gọi cả bang vào đánh");
  if (rs.nextAt > now) {
    const m = Math.ceil((rs.nextAt - now) / 60);
    return E.invalidMsg("Hiệu triệu lần " + (rs.used + 1) + " mở lúc " + hhmm(rs.nextAt) + " (còn " +
      (m >= 60 ? Math.floor(m / 60) + " giờ " : "") + (m % 60) + " phút)");
  }
  const keep = {};   // J475c: giữ dấu đã xét quà + quà phát bản
  if (b.rally && b.rally.giftChk) keep.giftChk = b.rally.giftChk;
  if (b.rally && b.rally.giftDay === b.day) { keep.giftDay = b.rally.giftDay; keep.gift = b.rally.gift; }
  b.rally = Object.assign({ day: b.day, until: now + T("rally_min") * 60, by: S.currentPlayerId(), n: rs.used + 1, at: now }, keep);
  G.save();
  const chat = CHAT.say(CHAT.TYPE.GUILD, "Hiệu triệu đánh Boss! Mọi người cùng đánh " + nameOf(b.tier) + " — sát thương +" +
    Math.round(T("rally_bonus") * 100) + "% trong " + T("rally_min") + " phút.");
  const rs2 = rallyState(b);
  return { rally_until: b.rally.until, mul: mulNow(b), chat: chat && chat.chat ? chat.chat : null,
    rally_used: rs2.used, rally_max: rs2.max, rally_next_at: rs2.nextAt };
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

// J476 — MỖI trận Boss Guild ghi MỘT dòng `[gboss] {json}` (journalctl … | grep '\[gboss\]'). Đủ để tái hiện ĐÚNG
// trận (seed + id ninja + lính thuê + máu boss lúc vào) và thấy ngay số nào lệch: recD (tổng số trên màn) / defLost
// (máu thực mất, đã trừ phần cắt) / cut (máu bị cắt bởi hiệu ứng maxhp −%) / raw (số dùng) / dealt (sau hệ số).
// flag: "ratio" thua mà defLost > 3×recD + 1e6 · "big" thua mà raw > 30% máu lúc vào · "cut" có hiệu ứng cắt máu ·
// "nodef" engine không trả defLost · "simerr" lỗi mô phỏng (đã hoàn lượt) · "left" người đánh đã rời bang. CHỈ GHI, không đổi luật.
function fightLog(job, o) {
  try {
    const flags = [];
    if (o.err) flags.push("simerr");
    if (o.left) flags.push("left");
    if (!o.err && o.lost < 0) flags.push("nodef");
    if (o.cut > 0) flags.push("cut");
    if (!o.err && !o.win && o.lost > 3 * o.recD + 1e6) flags.push("ratio");
    if (!o.err && !o.win && o.pool0 > 0 && o.raw > 0.3 * o.pool0) flags.push("big");
    // J477: đối chứng độc lập — máu mất (defLost) phải = tổng đòn trúng − hồi máu đếm từng đòn; lệch ⇒ cách tính sai
    if (!o.err && o.lost >= 0 && Number(o.hits) >= 0 && Math.abs(o.lost - (Number(o.hits) - (Number(o.heal) || 0))) > Math.max(2, o.lost * 1e-6)) flags.push("hitmis");
    console.log("[gboss] " + JSON.stringify({
      sid: job.sid, gid: job.gid, pid: job.pid, tier: job.tier, seed: job.seed, ids: job.ids, hire: job.hireKey || "",
      hp0: o.pool0, win: o.win ? 1 : 0, recD: o.recD, defLost: o.lost, hits: o.hits, heal: o.heal || undefined, cut: o.cut, raw: o.raw, mul: o.mul, dealt: o.dealt,
      spill: o.spill || 0, killed: o.killed ? 1 : 0, hp1: o.hp1, simMs: o.ms, flag: flags.join(",") || undefined,
      err: o.err ? String(o.err).slice(0, 160) : undefined,
      hd: FS.heroDamage(o.rec, job.atk), ...FS.pack(job.atk, job.def),   // J490: sát thương từng ninja + ảnh đội lúc đánh (tái hiện 100%)
    }));
  } catch (e) { console.log("[gboss] log lỗi: " + (e && e.message)); }
}

function applyFight(job, res, err) {
  if (err) console.log("[guild_boss] sim loi: " + (err && err.message));
  const st = S.getState();
  // J458: lỗi mô phỏng ⇒ HOÀN lượt + ninja (lính thuê: được thuê lại, vàng thuê lần trước không hoàn), không ghi 0 sát thương.
  if (err || !res) {
    fightLog(job, { err: (err && err.message) || "không có kết quả", pool0: Math.floor(Number(job.def && job.def[0] && job.def[0].maxhp) || 0), lost: -1, cut: 0, recD: 0, raw: 0, dealt: 0 });
    const cb = bagOf(st);
    cb.fights = Math.max(0, (Number(cb.fights) || 0) - 1);
    cb.joinHeroIds = (cb.joinHeroIds || []).filter((id) => job.ids.indexOf(Number(id)) < 0 && job.ids.indexOf(String(id)) < 0);
    if (job.hireKey) cb.usedHires = (cb.usedHires || []).filter((k) => k !== job.hireKey);
    return E.invalidMsg("Máy chủ bận, trận chưa được tính — đã hoàn lại lượt và ninja, hãy đánh lại");
  }
  const g = G.guildById(job.gid);
  const mem = g && g.members[job.pid];
  let isWin = false;
  try { isWin = Number(res && res.result) === 1 || (res && res.result) === true; } catch (e) { isWin = false; }
  let rec = "";
  try { rec = REPLAY.validRecord(res && res.fightData, job.seed, isWin) || ""; } catch (e) { rec = ""; }
  // J472: sát thương = máu boss THỰC MẤT trong trận người chơi vừa xem (engine defLost). rec.d thiếu ~5–10% ⇒ boss
  // chết trên màn nhưng server trừ thiếu, ra ngoài boss còn sống (testgamenaruto id38 03/12). Thắng ⇒ boss chắc chắn hết
  // máu trận (= máu còn lại lúc vào) dù defLost thiếu. Không có defLost (engine cũ) ⇒ như trước.
  const fromD = CSB.damageOf(rec, job.atk.length);
  const lost = res && Number.isFinite(Number(res.defLost)) ? Math.floor(Number(res.defLost)) : -1;
  const pool0 = Math.floor(Number(job.def && job.def[0] && job.def[0].maxhp) || 0);
  // Thắng: boss hết máu trận ⇒ ≥ máu còn lại; giữ phần vượt của rec.d (đòn kết liễu) cho luật TRÀN J306.
  // Chưa thắng: đúng máu boss mất trên màn (defLost), không theo rec.d (lệch ±10–20%).
  let raw = isWin ? Math.max(fromD, pool0, lost) : (lost >= 0 ? lost : fromD);
  const out = { useZip: 0, fightData: rec, raw_damage: raw, damage: 0, mul: 1, hp: 0, hp_max: 0, killed: false, killer: "", tier: job.tier, reward: { group_point: 0, gold: 0 } };
  const cut = res && Number(res.defCut) > 0 ? Math.floor(Number(res.defCut)) : 0;
  if (!g || !mem) {
    fightLog(job, { rec, left: true, win: isWin, pool0, recD: fromD, lost, cut, raw, dealt: 0, ms: res && res.ms, hits: res && res.defHits, heal: res && res.defHeal });
    out.error_note = "Bạn không còn trong bang này, sát thương không tính"; return out;
  }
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
  fightLog(job, { rec, win: isWin, pool0, recD: fromD, lost, cut, raw, mul, dealt: total, spill: spillDmg, killed: h.killed, hp1: b.hp, ms: res && res.ms, hits: res && res.defHits, heal: res && res.defHeal });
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
  nameOf, TIER_BEAST, BEAST_CYCLE, tierBeast, beastRun, atkAt, teamFor, teamForBeast, weekKey, dayKey, rules, bossOf, sync, mergeCells, TIERS_NAMED, killMsOf, cmpRank,
  hpParams, defAt, rawUnit,
};
