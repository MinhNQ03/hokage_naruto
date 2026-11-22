// Lôi Đài Kage (影之竞技场 / Shadow Arena) — MỘT chỗ cho hạng, đối thủ NPC và tích luỹ Xu Kage.
//
// LOẠI LỖI (bug #137, ảnh iPhone tài khoản Lv52 VIP8): màn Lôi Đài (`modules/Shadow/ShadowView.js`) đọc
// 7 trường mà mock chưa bao giờ trả, và đối thủ là seed bịa:
//   (a) `rank.rank` = 0            ⇒ "Xếp hạng bản thân" hiện 0;
//   (b) `hour_point` thiếu          ⇒ `cc.formatStr(LANSTR.ShadowView_xiaoshi /* "%s/h" */, undefined)`
//                                      in "undefined/h" (ShadowView.js:265-266); `total_point` thiếu ⇒ ô
//                                      "nhận thưởng" rỗng;
//   (c) `rank.atk_heros_1..3` thiếu ⇒ bấm Khiêu chiến: `ShadowEmbattleView.js:73/84/95` đọc
//                                      `.length` của undefined ⇒ ném TypeError trong listener ⇒ toast
//                                      "Có lỗi khi hiển thị dữ liệu" (T3q89 reportListenerError);
//       `MatcDarkhFighters` trả 3 đối thủ CÙNG avatar 10010 (= Hokage IV/Minato, xem bảng `hero`) và
//       cùng số bịa (lv 48/49/50, 160000/180000/200000) — đội hình thật lại là ninja cấp 50;
//   (d) `lastFightTime` thiếu ⇒ client tính NaN nên không bao giờ hiện CD 600 s (luật điều 10);
//       `ReceiceDarkArenaRecordPoint` còn là "chưa model" ⇒ nút "Nhận" chỉ hiện lỗi.
//
// Nguồn luật (docs/game_spec/dau_truong.md §2/§9/§10/§11):
//   · hạng + đổi hạng khi thắng ........ ShadowExplain_rule điều 7
//   · 5 lượt/ngày, reset 05:00 ........ điều 9 (+ PkView.js:604, ShadowView.js:173/280)
//   · CD 10 phút ....................... điều 10 (PkView.TIME_COLD = 600, live_state.FIGHT_CD_SEC)
//   · 0h–8h không khiêu chiến .......... điều 12 + `error_20008` (client KHÔNG có check giờ)
//   · tích luỹ Xu Kage ................. điều 13: 12h–23h, top 200, hạng càng cao càng nhanh; tốc độ
//                                        theo dải hạng = bảng config `arenateam_rank_box` (17 dải
//                                        1..200, `point` 50 → 11); trần điểm = `global_var
//                                        CS_DARK_ARENA_MAX_POINT` = 1 000 000 (config KHÔNG có
//                                        DARK_ARENA_MAX_POINT), `error_65014` là câu client cho mức trần
//   · 3 đội thủ, mỗi đội ≥1 ninja ..... điều 3
//   · top 500 ẩn đội 3, top 50 ẩn đội 2, hạng 1 ẩn hết — điều 11 (client tự ẩn theo `rank`)
//
// KHÔNG CÓ NGUỒN (ghi rõ, không tự chế): dải hạng KHỞI ĐẦU của Lôi Đài. Config không có bảng hạng và
// client không nói; mock chọn một hạng TRỐNG trong dải cuối của bảng tốc độ tích luỹ (101–200) để mọi
// con số trên màn đến từ config. Đánh đổi: đây là lựa chọn kỹ thuật của mock, KHÔNG phải luật game.
//
// Trận Lôi Đài: client chỉ PHÁT LẠI 3 biên bản (`ShadowEmbattleView.js:363-420`, `DarkArenaFight` trả
// `useZip/fightData1..3`), engine không có ở server (giống ArenaFight #117 do client chạy) ⇒ mock KHÔNG
// giả replay, chỉ từ chối bằng câu tiếng Việt (handlers/zzz_dark_arena.js). Hệ quả: hạng và số trận
// không đổi được trong bản test ⇒ mọi phép đổi hạng (điều 7) chưa kiểm được.
const S = require("./state");
const TUNE = require("./tunables");
const LADDER = require("./arena_ladder");   // qualityAt/levelAt/npcName/teamPower: dùng CHUNG cách sinh NPC

const NPC_BASE = 800000;             // fighter_id NPC = 800000 + hạng (800001 = hạng 1; audits gọi id này)
const MAX_RANK = 10000;
const START_MIN = 101;               // xem "KHÔNG CÓ NGUỒN" ở đầu file
const START_MAX = 200;
// T31 #176: MẶC ĐỊNH của tunable `dark_arena.daily_fights`; chỗ kiểm lượt đọc qua TUNE.get.
const DAILY_FIGHTS = 5;              // ShadowView.js:173/280 ("Hôm nay còn 5/5")
const TEAMS = 3;                     // điều 3
const TEAM_SIZE = 5;                 // ShadowView.js:73-107 (5 ninja/đội)
const ROSTER_SIZE = TEAMS * TEAM_SIZE;
const MIN_HEROES = 15;               // MainScene.js:2379-2383 (mở Lôi Đài cần ≥ 15 ninja)
const ACCRUE_FROM = 12;              // điều 13: 12h–23h
const ACCRUE_TO = 23;
const TZ_OFFSET = 25200;             // giờ hiển thị của client = giờ máy + 25200 s (index.js `Time`)
const ALLOW_FROM = 8;                // điều 12: 0h–8h KHÔNG khiêu chiến

const openLv = () => Number(S.GV.DARK_ARENA_OPEN_LV) || 52;
const maxPoint = () => Number(S.GV.CS_DARK_ARENA_MAX_POINT) || 1000000;

// ------------------------------------------------------------------ state của nhân vật
// misc.darkArena là TIẾN ĐỘ (T5b lưu DB): { rank, fightCount, totalPoint, lastAccrue }.
const bag = () => S.miscGet("darkArena", () => ({}));
function team(cols, i) {
  return ((cols || [])[i] || []).filter((id) => S.heroes[id]);
}
// Đội hình THỦ đã lưu (`SetDarkArenaLineup [2, …]`, z_seed_social.js:16-20): 3 cột. Đội CÔNG ở cột 1.
const defIds = (i) => team(S.arena.dark_lineups[2], i);
const atkIds = (i) => team(S.arena.dark_lineups[1], i);

// T63: BẢNG HẠNG CHUNG theo server = LADDER.dark (arena_ladder.makeStore, cùng mã với Đấu trường, kho riêng
// server_state 'dark_arena'). `misc.darkArena.rank` chỉ còn là BẢN SAO để đọc nhanh/đồng bộ khi người khác
// đổi chỗ; nguồn là bảng chung. Người chưa có trong bảng mà state còn hạng cũ (dữ liệu trước T63, tests) thì
// nhận lại đúng hạng đó nếu còn TRỐNG, ngược lại bốc hạng trống mới.
const DL = LADDER.dark;
const myPid = () => Number(S.currentPlayerId()) || 0;
function syncRank(alloc, rnd) {
  const pid = myPid(), b = bag();
  if (!pid) {   // chạy không có nhân vật (audit gọi thẳng): hành vi cũ, không có bảng chung
    if (!b.rank && alloc) b.rank = START_MIN + Math.floor((typeof rnd === "function" ? rnd : Math.random)() * (START_MAX - START_MIN + 1));
    return Number(b.rank) || 0;
  }
  let r = DL.rankOf(pid);
  if (!r) {
    const legacy = Number(b.rank) || 0;
    if (legacy >= 1 && legacy <= MAX_RANK && DL.setRank(pid, legacy)) r = legacy;
    else if (alloc || legacy) r = DL.ensureRank(pid, undefined, rnd);
  }
  if (r && Number(b.rank) !== r) b.rank = r;
  return r || 0;
}
const rankOf = () => syncRank(false);
// Hạng của MỘT state bất kỳ (side_effects phát thư 21:00 cho nhân vật ĐANG ONLINE): đọc bảng chung.
const rankIn = (s) => {
  const pid = Number(s && s.player && s.player.id) || 0;
  const r = pid ? DL.rankOf(pid, s.server_id) : 0;
  return r || Number(((s && s.misc && s.misc.darkArena) || {}).rank) || 0;
};
function ensureRank(rnd) {
  const b = bag();
  const fresh = !Number(b.rank) && !DL.rankOf(myPid());
  syncRank(true, rnd);
  if (fresh && b.rank) {
    // T57: ghi MỐC KỲ ngay lúc có hạng lần đầu (người vào Lôi Đài sát 21:00 vẫn có thư kỳ đầu).
    const sd = S.getState().misc;
    if (sd && !(sd.sideDark && sd.sideDark.mailDay)) sd.sideDark = { mailDay: require("./side_effects").darkMailDay(S.NOW()) };
    if (myPid()) saveMyCard();
  }
  if (!b.lastAccrue) b.lastAccrue = S.NOW();
  return Number(b.rank) || 0;
}
function addFights(n) {
  const b = bag();
  const used0 = Number(b.fightCount) || 0;
  b.fightCount = Math.max(0, used0 - (Number(n) || 0));
  require("./live_state").addBought(S.getState(), "dark", used0 - b.fightCount);   // 22/11: lượt mua không CD
  return b.fightCount;
}

// ------------------------------------------------------------------ tích luỹ Xu Kage (điều 13)
// Bảng config `arenateam_rank_box`: {rank_start, rank_end, point} — 17 dải phủ 1..200. Dải của hạng
// mình = tốc độ tích luỹ mỗi giờ. Hạng ngoài 200 không có dòng ⇒ 0 (điều 13 chỉ nói top 200).
function rateRows() {
  return (S.CONFIG.arenateam_rank_box || [])
    .map((r) => ({ from: Number(r.rank_start) || 0, to: Number(r.rank_end) || 0, point: Number(r.point) || 0 }))
    .filter((r) => r.from && r.to);
}
function hourRate(rank) {
  const r = Number(rank) || 0;
  const row = rateRows().find((x) => r >= x.from && r <= x.to);
  return row ? row.point : 0;
}
// Số GIỜ TRỌN nằm trong khung 12h–23h giữa hai mốc (giây). Khung tính theo giờ client (GMT+7).
function windowHours(t0, t1) {
  const a = Number(t0) || 0, b = Number(t1) || 0;
  if (!a || b <= a) return 0;
  let hours = 0;
  const first = Math.floor(a / 3600) + 1;
  const last = Math.floor(b / 3600);
  for (let h = first; h <= last; h++) {
    const hourOfDay = ((((h - 1) * 3600 + TZ_OFFSET) / 3600) % 24 + 24) % 24;
    if (hourOfDay >= ACCRUE_FROM && hourOfDay < ACCRUE_TO) hours += 1;
  }
  return hours;
}
// Cộng dồn tới `now` (giây). Gọi ở lệnh ĐỌC màn (DarkArenaInfo) và lúc nhận thưởng: client chỉ hiển thị
// số nên tích luỹ phải "chảy" theo giờ thật, giống server thật; mốc `lastAccrue` giữ cho mỗi giờ chỉ
// cộng MỘT lần dù mở màn bao nhiêu lần.
// T63: hạng đổi do NGƯỜI KHÁC (kể cả khi mình offline) ⇒ phần tích luỹ tới lúc đổi phải tính theo hạng CŨ.
// Kho chung giữ `meta.acc[pid]` (mốc đã tích tới) + `meta.bank[pid]` (điểm đã chốt chờ cộng vào state):
// bankAt() chốt [mốc, t) theo hạng cũ rồi dời mốc; accrue() của chính người đó lấy max(mốc state, mốc kho)
// và cộng `bank` ⇒ không tích lại khoảng cũ theo hạng mới, cũng không mất phần cũ.
const lmeta = () => { const m = DL.bag().meta; if (!m.acc) m.acc = {}; if (!m.bank) m.bank = {}; return m; };
function bankAt(pid, oldRank, t) {
  const m = lmeta();
  // T64: MỘT nguồn mốc — kho chung `meta.acc` (saveMyCard ghi lại mỗi khi state đổi, kể cả khi online), không đọc
  // state online riêng.
  const from = Number(m.acc[pid]) || 0;
  if (from && t > from) {
    const g = windowHours(from, t) * hourRate(oldRank);
    if (g > 0) m.bank[pid] = Math.min(maxPoint(), (Number(m.bank[pid]) || 0) + g);
  }
  m.acc[pid] = t;
  DL.save();
}
function accrue(nowSec) {
  const b = bag();
  const now = Number(nowSec) || S.NOW();
  const pid = myPid();
  const m = pid ? lmeta() : null;
  let last = Number(b.lastAccrue) || 0;
  if (m) {
    last = Math.max(last, Number(m.acc[pid]) || 0);
    const bk = Number(m.bank[pid]) || 0;
    if (bk > 0) { b.totalPoint = Math.min(maxPoint(), (Number(b.totalPoint) || 0) + bk); delete m.bank[pid]; DL.save(); }
  }
  if (!last) { b.lastAccrue = now; if (m) m.acc[pid] = now; return Number(b.totalPoint) || 0; }
  if (now > last) {
    const gain = windowHours(last, now) * hourRate(syncRank(false));
    if (gain > 0) b.totalPoint = Math.min(maxPoint(), (Number(b.totalPoint) || 0) + gain);
    b.lastAccrue = now;
    if (m) m.acc[pid] = now;
  }
  return Number(b.totalPoint) || 0;
}

// ------------------------------------------------------------------ đối thủ NPC
// Ninja của NPC: hero_id CÓ THẬT trong config, chỉ số theo đúng công thức client (arena_ladder.teamPower
// → hero_snapshot.power đọc hp/atk/def/… sau refreshStats) — không bịa con số. Cấp = cấp đội của NGƯỜI CHƠI (đối thủ cùng trang
// lứa; luật thật không nói gì về NPC), phẩm theo dải hạng như Đấu trường (arena_ladder.BANDS).
const heroById = {};
for (const r of S.CONFIG.hero || []) heroById[Number(r.id)] = r;
const heroIcon = (heroId) => Number((heroById[Number(heroId)] || {}).icon) || Number(heroId);
function roster(rank) {
  const quality = LADDER.qualityAt(rank);
  const lv = Math.max(openLv(), Number(S.attr.team_lv) || 1);
  const pool = S.NPC_IDS.filter((id) => (S.heroQualities[id] || []).includes(quality));
  const src = pool.length >= ROSTER_SIZE ? pool : S.NPC_IDS.slice();
  const ids = [];
  // Bước nhảy 3 theo HẠNG: hai hạng liền nhau có avatar (ninja đầu đội 1) KHÁC nhau — đây chính là chỗ
  // code cũ để cả 3 đối thủ cùng `icon: 10010` (mặt Hokage IV/Minato).
  const start = (Number(rank) * 3) % src.length;
  for (let i = 0; ids.length < ROSTER_SIZE && i < src.length * 4; i++) {
    const id = src[(start + i * 7) % src.length];
    if (!ids.includes(id)) ids.push(id);
  }
  return ids.map((id) => S.npcHeroQ(id, lv, quality));
}
// Dòng đội thủ client vẽ (`ShadowEmbattleView.npcArmy`, `ShadowFoeDetial.onShowheadItem`): cần
// hero_id + quality + lv; `beast` = số vĩ thú đã mở (0 ⇒ `Tails.TAILS_NUM[0]` = ""), `bagate_level` = bậc Bát Môn.
const heroRows = (recs) => recs.map((h) => ({
  hero_id: Number(h.hero_id), lv: Number(h.lv) || 1, quality: Number(h.quality) || 1, beast: Number(h.beast) || 0,
  bagate_level: Number(h.bagate_level) || 0,
}));
function npcRow(rank) {
  const recs = roster(rank);
  const groups = [];
  for (let i = 0; i < TEAMS; i++) groups.push(heroRows(recs.slice(i * TEAM_SIZE, i * TEAM_SIZE + TEAM_SIZE)));
  return {
    fighter_id: NPC_BASE + Number(rank), player_id: NPC_BASE + Number(rank),
    player_name: LADDER.npcName(rank), player_lv: Math.max(openLv(), Number(S.attr.team_lv) || 1),
    icon: heroIcon(groups[0][0] && groups[0][0].hero_id), rank: Number(rank), server_id: Number(S.server_id) || 1,
    fight_value: LADDER.teamPower(recs), win_count: 0, npc: 1,
    def_heros_1: JSON.stringify(groups[0]), def_heros_2: JSON.stringify(groups[1]),
    def_heros_3: JSON.stringify(groups[2]), atk_heros: "", def_heros: "",
  };
}
const isNpcId = (fid) => { const r = Number(fid) - NPC_BASE; return r >= 1 && r <= MAX_RANK; };
const npcRankOf = (fid) => Number(fid) - NPC_BASE;
// 3 hạng CAO HƠN hạng của mình (hạng nhỏ hơn = cao hơn) — luật điều 7 chỉ đổi hạng khi bên thủ cao
// hơn mình, nên danh sách phải là các hạng cao hơn.
// #145: nút "Đổi" trước đây luôn trả về đúng r-1, r-2, r-3 (cố định) ⇒ bấm không đổi đối thủ. Nay
// dùng CHUNG luật với Đấu trường (#116) `LADDER.matchRanks(..., prev, rnd, TEAMS)`: bốc lại KHÁC lần
// trước, và nhớ danh sách vừa hiện theo TỪNG NHÂN VẬT ở `misc.darkArenaFoes` (tiến độ, lưu DB).
function foeBag() {
  const b = S.misc.darkArenaFoes;
  if (!b || typeof b !== "object" || Array.isArray(b)) S.misc.darkArenaFoes = { ranks: [], prev: [] };
  const bag = S.misc.darkArenaFoes;
  for (const k of ["ranks", "prev"]) if (!Array.isArray(bag[k])) bag[k] = [];
  return bag;
}
// Avatar của một hạng = `hero.icon` của ninja ĐẦU đội thủ (= `npcRow.icon`); xem `roster`.
const foeAvatar = (rank) => {
  const h = DL.holder(rank);
  if (h && h !== myPid()) { const r = realFoeRow(h); if (r) return Number(r.icon); }
  const recs = roster(rank);
  return heroIcon(recs && recs[0] && recs[0].hero_id);
};
// Dải hạng ĐỐI THỦ hợp lệ khi đổi hạng: LUÔN cao hơn mình (hạng nhỏ hơn = cao hơn, luật điều 7).
// J79: dùng CHUNG một hàm với Đấu trường (`arena_ladder.rankBand`) — trước đây chép lại công thức nên
// sửa dải ở một màn thì màn kia lệch. J97 (#167): dải MỘT NỬA hạng do `arena_ladder.rankBand` quyết
// (r > 10 ⇒ [floor(r/2), r-1]; r ≤ 10 ⇒ [1, r-1]) — Lôi Đài KHÔNG tự tính dải riêng.
// J99: top 4 thì dải = {1,2,3,4} \ {mình} — 3 hạng còn lại (có cả hạng thấp hơn), vẫn do CHÍNH hàm đó trả.
function rankBand(myRank) {
  return LADDER.rankBand(myRank, TEAMS);
}
function foeRanks() {
  const bag = foeBag();
  const avoid = bag.ranks.concat(bag.prev);
  // Tránh cả danh sách lần NGAY TRƯỚC và lần trước nữa: bấm "Đổi" 3 lần liên tiếp phải ra 3 danh sách
  // khác nhau (dải hạng chỉ ~25 hạng, chỉ tránh 1 lần vẫn có thể lặp lại đúng bộ cũ).
  const myRank = rankOf();
  const ranks = LADDER.matchRanks(myRank, avoid, undefined, TEAMS);
  // J72: hai hạng KHÁC nhau vẫn có thể ra CÙNG avatar (`roster` lấy ninja đầu đội theo hạng, nhiều ninja
  // trong config dùng chung `hero.icon`) ⇒ màn hình lại "cả 3 cùng mặt" như ảnh người dùng. Hạng bốc được
  // mà avatar trùng đối thủ đã chọn thì thử hạng KHÁC trong dải (vẫn CAO HƠN mình, chưa có trong danh sách,
  // ưu tiên hạng chưa dùng ở lần trước); không đủ hạng thì chấp nhận trùng avatar (dải hẹp/sát đỉnh).
  const avoidSet = new Set(avoid.map(Number));
  const used = new Set(ranks.map(Number));
  const usedAv = new Set();
  const band = rankBand(myRank)
    .filter((r) => !used.has(r))
    .map((r) => ({ rank: r, av: foeAvatar(r), fresh: !avoidSet.has(r) }));
  const order = band.filter((c) => c.fresh).concat(band.filter((c) => !c.fresh));
  for (let i = 0; i < ranks.length; i++) {
    const av = foeAvatar(ranks[i]);
    if (!usedAv.has(av)) { usedAv.add(av); continue; }
    const j = order.findIndex((c) => !used.has(c.rank) && !usedAv.has(c.av));
    if (j < 0) continue;
    const c = order.splice(j, 1)[0];
    used.add(c.rank);
    usedAv.add(c.av);
    ranks[i] = c.rank;
  }
  ranks.sort((a, b) => a - b);
  bag.prev = bag.ranks.slice();
  bag.ranks = ranks.slice();
  return ranks;
}

// ------------------------------------------------------------------ lệnh của màn
// "" (KHÔNG phải "[]") khi chưa lưu đội hình: client kiểm `.length == 0` rồi mới gửi SetDarkArenaLineup
// (ShadowView.js:141-183) — chuỗi "[]" dài 2 ký tự nên client hiểu nhầm là đã có đội hình rỗng.
const defRows = (i) => {
  const ids = defIds(i);
  if (!ids.length) return "";
  return JSON.stringify(ids.map((id) => ({
    hero_id: id, lv: Number((S.heroes[id] || {}).lv) || 1,
    quality: Number((S.heroes[id] || {}).quality) || 1, beast: Number((S.heroes[id] || {}).beast) || 0,
    bagate_level: Number((S.heroes[id] || {}).bagate_level) || 0,
  })));
};
const atkStr = (i) => atkIds(i).join(",");

// `DarkArenaInfo` — ShadowView.js:56-190 đọc: rank{rank, def_heros_1..3 (JSON), atk_heros_1..3 (chuỗi
// id ngăn phẩy)}, fightCount, lastFightTime, hour_point, total_point. Chưa lưu đội hình ⇒ chuỗi rỗng để
// client tự gửi SetDarkArenaLineup (ShadowView.js:141-183, như new_account_audit canh).
function info() {
  ensureRank();
  const b = bag();
  accrue();
  const rank = Number(b.rank) || 0;
  return {
    rank: {
      rank, def_heros_1: defRows(0), def_heros_2: defRows(1), def_heros_3: defRows(2),
      atk_heros_1: atkStr(0), atk_heros_2: atkStr(1), atk_heros_3: atkStr(2),
    },
    fightCount: Number(b.fightCount) || 0,
    lastFightTime: require("./live_state").cdAt(S.getState(), "dark"),
    hour_point: hourRate(rank),
    total_point: Number(b.totalPoint) || 0,
  };
}

// ------------------------------------------------------------------ thẻ NGƯỜI THẬT trên bảng chung (T63)
// Cùng cơ chế Đấu trường (zz_arena.saveMyCard/foeRow/rowAt): người thật giữ hạng; hạng trống = NPC.
// Thẻ đội thủ = 3 đội, mỗi đội là ảnh chụp hero_snapshot (có ngọc). Online lấy state sống; offline lấy thẻ
// trong kho (LADDER.dark.cardOf). Đội thủ thiếu đội i (điều 3 đòi ≥1 ninja/đội nhưng dữ liệu cũ có thể thiếu)
// ⇒ ván i dùng đội NPC của hạng đó — CHƯA CÓ NGUỒN luật cho trường hợp này, chỉ để trận không vỡ.
const defTeamRecs = (st) => {
  const cols = (st.arena && st.arena.dark_lineups && st.arena.dark_lineups[2]) || [];
  const out = [];
  for (let i = 0; i < TEAMS; i++) {
    const ids = ((cols || [])[i] || []).filter((id) => st.heroes[id]);
    out.push(SNAP.snapshotTeam(ids.map((id) => st.heroes[id]), (st.misc && st.misc.secrets) || [], st));
  }
  return out;
};
const teamsJson = (recs3) => recs3.map((t) => (t.length ? JSON.stringify(heroRows(t)) : ""));
function cardRow(pid, name, lv, icon, serverId, rank, recs3) {
  const j = teamsJson(recs3);
  return {
    fighter_id: pid, player_id: pid, player_name: name, player_lv: lv, icon, rank, server_id: serverId || 1,
    fight_value: recs3.reduce((a, t) => a + SNAP.totalPower(t), 0), win_count: 0,
    def_heros_1: j[0], def_heros_2: j[1], def_heros_3: j[2], atk_heros: "", def_heros: "", def_recs3: recs3,
  };
}
function myRow() {
  const pid = myPid();
  return cardRow(pid, String(S.attr.team_name || ""), Number(S.attr.team_lv) || 1, Number(S.attr.icon) || 10020,
    Number(S.server_id) || 1, rankOf(), defTeamRecs(S.getState()));
}
// Lưu thẻ đội thủ của CHÍNH mình (hoặc state `st` khi socket đóng — chạy trên state truyền vào như zz_arena).
function saveMyCard(st) {
  const swap = !!(st && st.heroes && st.player);
  const prev = S.getState(), prevPlayer = global.__player, prevServer = global.__server_id;
  try {
    if (swap) { S.setState(st); global.__player = st.attr; global.__server_id = st.server_id || 0; }
    const pid = myPid();
    const rank = pid ? DL.rankOf(pid) : 0;
    if (!rank) return;
    // T64: mốc tích luỹ vào kho chung TRƯỚC (kể cả khi chưa có đội thủ) — bankAt đọc mốc từ đây cho cả online lẫn offline.
    const m = lmeta();
    const la = Number(bag().lastAccrue) || 0;
    if (la > (Number(m.acc[pid]) || 0)) { m.acc[pid] = la; DL.save(); }
    const row = myRow();
    if (row.def_recs3.every((t) => !t.length)) return;
    DL.saveCard(pid, row);
  } finally {
    if (swap) { S.setState(prev); global.__player = prevPlayer; global.__server_id = prevServer; }
  }
}
function realFoeRow(id) {
  const rank = DL.rankOf(id);
  if (!rank) return null;
  // T64: LUÔN dùng thẻ đội thủ đã lưu (ghi lại mỗi khi đội hình/ninja/bí kíp/ngọc/trang bị đổi + lúc thoát).
  const c = DL.cardOf(id);
  if (!c || !Array.isArray(c.def_recs3)) return null;
  const recs3 = c.def_recs3.map((t) => SNAP.snapshotTeam(t, null));
  const name = String(c.player_name || ""), lv = Number(c.player_lv) || 1, icon = Number(c.icon) || 10010, sid = Number(c.server_id) || 1;
  while (recs3.length < TEAMS) recs3.push([]);
  if (recs3.every((t) => !t.length)) return null;
  if (recs3.some((t) => !t.length)) {
    const npc = roster(rank);
    for (let i = 0; i < TEAMS; i++) if (!recs3[i].length) recs3[i] = SNAP.snapshotTeam(npc.slice(i * TEAM_SIZE, (i + 1) * TEAM_SIZE), null);
  }
  return cardRow(id, name, lv, icon, sid, rank, recs3);
}
// Đối thủ theo fighter_id: NPC giữ hạng TRỐNG, hoặc nhân vật thật. null khi không có thật / hạng đã có người giữ.
function foeRow(fid) {
  const id = Number(fid);
  if (isNpcId(id)) {
    const rank = npcRankOf(id);
    const h = DL.holder(rank);
    if (h && (h === myPid() || realFoeRow(h))) return null;
    return npcRow(rank);
  }
  if (!id || id === myPid()) return null;
  return realFoeRow(id);
}
const publicRow = (row) => { const out = Object.assign({}, row); delete out.def_recs3; return out; };
function rowAt(rank) {
  const h = DL.holder(rank);
  if (!h) return npcRow(rank);
  if (h === myPid()) return publicRow(myRow());
  const f = realFoeRow(h);
  return f ? publicRow(f) : npcRow(rank);
}

// `MatcDarkhFighters` — client lặp KEY để vẽ 3 ô (ChallengeView.js:25-45, :84-96).
function match() {
  ensureRank();
  accrue();
  const out = {};
  foeRanks().forEach((r, i) => { out[i + 1] = rowAt(r); });
  return out;
}

// `PlayerDarkArenaInfo [fighter_id]` — đội thủ của MỘT đối thủ (NPC hoặc người thật). Client gửi lại
// `player_id` của dòng này khi vào trận (`ShadowEmbattleView.js:363`), nên reply phải có `player_id`.
function foe(fid) {
  // J121: bấm vào CHÍNH MÌNH trong BXH Lôi Đài phải xem được chi tiết như người khác (3 đội thủ,
  // lực chiến, hạng) — client gửi lại `player_id` của dòng vừa bấm (`ShadowEmbattleView.js:363`).
  // `foeRow` vẫn trả null cho chính mình để khiêu chiến chính mình (:510/:523) tiếp tục bị từ chối.
  if (myPid() && Number(fid) === myPid()) return publicRow(myRow());
  const row = foeRow(fid);
  return row ? publicRow(row) : require("./errors").E.darkArenaFoe();
}

// `DarkArenaRank` — bảng xếp hạng (ShadowRankItemRender.js:17-45: rank, icon, player_name, player_lv).
// Top 50 hạng (người thật + NPC lấp hạng trống) + dòng của mình nếu ngoài top 50.
function rankList() {
  const myRank = ensureRank();
  const brief = (row) => ({
    fighter_id: row.fighter_id, player_id: row.player_id, player_name: row.player_name,
    player_lv: row.player_lv, icon: row.icon, rank: row.rank, server_id: row.server_id,
    win_count: row.win_count, fight_value: row.fight_value,
  });
  const rows = [];
  for (let r = 1; r <= 50; r++) rows.push(brief(rowAt(r)));
  if (myRank > 50) rows.push(brief(myRow()));
  rows.sort((a, b) => a.rank - b.rank);
  return { ranks: rows };
}

// `ReceiceDarkArenaRecordPoint` — nhận Xu Kage ĐÃ tích luỹ (ShadowView.js:549-579): trả `point` > 0 thì
// client mở RewardView("X point") và đặt ô tổng về 0; ≤ 0 thì hiện "Hiện không có thưởng để nhận".
function claim() {
  const { E } = require("./errors");
  if ((Number(S.attr.dark_arena_point) || 0) >= maxPoint()) return E.darkArenaMaxPoint();
  ensureRank();
  const b = bag();
  const point = Math.min(maxPoint(), Math.floor(accrue()));
  if (point <= 0) return { point: 0 };
  // Xu Kage = ActiveItem type 7 (state.giveRewards) — đi đúng một đường trao thưởng như mọi khoản khác.
  S.grantActive([{ type: 7, item_id: 0, amount: point }]);
  b.totalPoint = 0;
  b.lastAccrue = S.NOW();
  return { point };
}

// Điều kiện vào TRẬN (client chặn cấp/số ninja trước khi mở màn, server vẫn phải kiểm — T3q5).
function fightGate() {
  const { E } = require("./errors");
  const lv = Number(S.attr.team_lv) || 1;
  if (lv < openLv()) return E.darkArenaLv(openLv());
  const owned = Object.keys(S.heroes).length;
  if (owned < MIN_HEROES) return E.invalid("Lôi Đài cần ít nhất " + MIN_HEROES + " ninja (bạn có " + owned + ")");
  if (allTeamsEmpty()) return E.invalid("Hãy xếp ít nhất 1 ninja vào đội thủ Lôi Đài trước khi khiêu chiến");
  let hour = Math.floor((((S.NOW() + TZ_OFFSET) % 86400) + 86400) % 86400 / 3600);
  // CHỈ chạy thử/regress (MOCK_TEST=1): ép giờ hiển thị để test WS không phụ thuộc giờ thật của máy.
  if (process.env.MOCK_TEST === "1" && process.env.MOCK_DARK_HOUR !== undefined && process.env.MOCK_DARK_HOUR !== "") hour = Number(process.env.MOCK_DARK_HOUR);
  if (hour < ALLOW_FROM) return E.darkArenaClosed();
  const b = bag();
  if ((Number(b.fightCount) || 0) >= TUNE.get("dark_arena.daily_fights")) return E.darkArenaNoFight();
  const left = require("./live_state").cdLeft(S.getState(), "dark");
  if (left > 0) return E.darkArenaCd(left);
  return null;
}
function allTeamsEmpty() {
  for (let i = 0; i < TEAMS; i++) if (defIds(i).length) return false;
  return true;
}

// ------------------------------------------------------------------ trận 3 ván (J64)
// Trận do CHÍNH CLIENT chạy, đúng cách Đấu trường thường (#117): server cấp 3 seed + đội thủ 1..3,
// tiêu 1 lượt + đặt CD 600 s, rồi chờ client báo kết quả THẬT qua ArenaFightReport. Kết quả cả trận =
// best-of-3 (`ShadowExplain_rule` điều 4: "first to achieve 2 wins as victory"; 5: thắng khi hạ hết
// ninja đối phương; 6: hết giờ bên thủ thắng — cả hai do engine quyết định, server không đoán).
const MATCH = require("./arena_match");
const LIVE = require("./live_state");
const REPLAY = require("./arena_replay");

// Dòng hiển thị của 3 đội CÔNG (NotesView.js:23-33 đọc JSON mảng {hero_id, lv, quality, beast}).
function atkDisplay(i) {
  return JSON.stringify(atkIds(i).map((id) => {
    const h = S.heroes[id] || {};
    return { hero_id: Number(id), lv: Number(h.lv) || 1, quality: Number(h.quality) || 1, beast: Number(h.beast) || 0, bagate_level: Number(h.bagate_level) || 0 };
  }));
}
// T45: SERVER mô phỏng cả 3 ván (đội công i vs đội thủ i, seed riêng từng ván) trong worker, rồi CHỐT cả trận
// ngay bằng đúng `settle` (hạng/lịch sử) — client chỉ phát lại (`fightData1..3`, ShadowEmbattleView.js).
// Lượt + CD tiêu ngay lúc mở trận (phần đồng bộ); mô phỏng lỗi/quá trần ⇒ HOÀN lượt + CD, không đổi gì.
// Kiểm đủ điều kiện (cấp, ≥15 ninja, giờ 0h–8h, lượt, CD, đối thủ) giữ NGUYÊN trong fightGate/dưới đây.
const SNAP = require("./hero_snapshot");
const SIM = require("./battle/pool");
const BG = require("./battle/bg_settle");
const SYNC_REPLY = process.env.MOCK_TEST === "1" && process.env.BATTLE_SYNC_REPLY === "1";
function fight(params) {
  const { E } = require("./errors");
  const p = params || [];
  const fid = Number(p[0]);
  BG.flush(S.currentPlayerId(), "dark", "trận mới cùng loại"); // T61: trận trước chưa có báo cáo ⇒ chốt theo server trước
  const fail = fightGate();
  if (fail) return fail;
  const foeR = foeRow(fid);
  if (!foeR) return E.darkArenaFoe();
  for (let i = 0; i < TEAMS; i++) {
    if (!atkIds(i).length) return E.invalid("Hãy xếp ít nhất 1 ninja vào đội " + (i + 1) + " trước khi khiêu chiến");
  }
  const rank = Number(foeR.rank);
  const foe = foeR;
  const recs = foeR.def_recs3 ? null : roster(rank);   // người thật: đội thủ = thẻ 3 đội (có ngọc)
  const seeds = [];
  for (let i = 0; i < TEAMS; i++) seeds.push(1 + Math.floor(Math.random() * 2147483646));
  const atkRecs = [], defRecs = [];
  for (let i = 0; i < TEAMS; i++) {
    atkRecs.push(SNAP.snapshotTeam(atkIds(i).map((id) => S.heroes[id]).filter(Boolean), S.misc.secrets || [], S.getState()));
    defRecs.push(foeR.def_recs3 ? foeR.def_recs3[i] : SNAP.snapshotTeam(recs.slice(i * TEAM_SIZE, (i + 1) * TEAM_SIZE), null));
    if (!atkRecs[i].length || !defRecs[i].length) return E.darkArenaFoe();
  }
  const atkHeros = [];
  for (let i = 0; i < TEAMS; i++) atkHeros.push(atkDisplay(i));
  const defHeros = [foe.def_heros_1 || "[]", foe.def_heros_2 || "[]", foe.def_heros_3 || "[]"];
  const b = bag();
  const myRank0 = rankOf();
  const me = {
    fighter_id: Number(S.currentPlayerId()) || 0, player_name: String(S.attr.team_name || ""),
    player_lv: Number(S.attr.team_lv) || 1, icon: Number(S.attr.icon) || 10020, heros: atkHeros,
  };
  // Trận trước mở mà chưa có kết quả (không còn xảy ra với đường server, còn từ phiên cũ): bỏ biên nhận
  // rồi mở trận mới; lượt của trận cũ vẫn đã tiêu.
  MATCH.take(S.getState(), "dark");
  const prevCd = LIVE.cdAt(S.getState(), "dark");
  b.fightCount = (Number(b.fightCount) || 0) + 1;
  const usedBought = LIVE.chargeFightCd(S.getState(), "dark", "dark");
  const receipt = MATCH.arm(S.getState(), {
    foeId: fid, foeRank: rank, myRank: myRank0, seeds,
    atk: me,
    foe: {
      fighter_id: fid, player_name: String(foe.player_name || ""), player_lv: Number(foe.player_lv) || 1,
      icon: Number(foe.icon) || 10020, heros: defHeros,
    },
  }, "dark");
  // T45b: DỰ PHÒNG luồng cũ (client tự đánh 3 ván, chốt ở ArenaFightReport) khi engine server không dùng được.
  const localReply = () => ({
    skipReply: 0, local_fight: 1, fight_data: "", settled: false, reward: {},
    arena_request_id: p[2],
    foe_id: fid, def_name: String(foe.player_name || ""), def_lv: Number(foe.player_lv) || 1,
    def_icon: Number(foe.icon) || 10020,
    seeds,
    def_heros_1: JSON.stringify(recs ? recs.slice(0, TEAM_SIZE) : defRecs[0]),
    def_heros_2: JSON.stringify(recs ? recs.slice(TEAM_SIZE, TEAM_SIZE * 2) : defRecs[1]),
    def_heros_3: JSON.stringify(recs ? recs.slice(TEAM_SIZE * 2, TEAM_SIZE * 3) : defRecs[2]),
  });
  if (!SIM.usable()) return localReply();
  // CHỈ MOCK_TEST=1: tham số 2 "WIN"/"LOSE" ép kết quả CẢ 3 VÁN (đánh lại ván đó với chỉ số bên cần thắng x1000).
  const force = process.env.MOCK_TEST === "1" ? String(p[1] || "") : "";
  const boost = (rs) => rs.map((r) => Object.assign({}, r, { hp: r.hp * 1000, atk: r.atk * 1000, mp: r.mp * 1000, def: r.def * 1000, mp_def: r.mp_def * 1000 }));
  // MỖI ván một job trong hàng đợi (không chặn người khác lâu: ván của người khác xen giữa).
  const runSims = (opts) => {
    const sims = [];
    for (let i = 0; i < TEAMS; i++) {
      let sim = SIM.simulate({ atk: atkRecs[i], def: defRecs[i], seed: seeds[i] }, opts);
      if (force === "WIN" || force === "LOSE") {
        const want = force === "WIN";
        const k = i;
        sim = sim.then((r) => (r.result === want ? r : SIM.simulate(want ? { atk: boost(atkRecs[k]), def: defRecs[k], seed: seeds[k] } : { atk: atkRecs[k], def: boost(defRecs[k]), seed: seeds[k] }, opts)));
      }
      sims.push(sim);
    }
    const all = Promise.all(sims);
    all.catch(() => {});
    return all;
  };
  const refund = () => {
    MATCH.take(S.getState(), "dark");
    b.fightCount = Math.max(0, (Number(b.fightCount) || 1) - 1);
    LIVE.setCd(S.getState(), "dark", prevCd);
    LIVE.refundBought(S.getState(), "dark", usedBought);
  };
  // Chốt 3 ván (chạy TRONG state người chơi). null = không áp được (biên bản sai dạng).
  const apply = (rs) => {
    if (!rs || rs.length !== TEAMS) return null;
    const wins = rs.map((r) => (r.result ? 1 : 2));
    const reps = rs.map((r, i) => REPLAY.validRecord(r.fightData, seeds[i], wins[i] === 1));
    if (reps.some((x) => !x)) return null;
    const isWin = wins.filter((x) => x === 1).length >= 2;
    if (MATCH.pending(S.getState(), "dark") === receipt) MATCH.take(S.getState(), "dark"); // T61: không xoá biên nhận trận MỚI
    const row = settle(receipt, wins, isWin);
    if (row) for (let i = 0; i < TEAMS; i++) REPLAY.putRound(row.id, i + 1, row, reps[i]);
    if (row && receipt.defRow) for (let i = 0; i < TEAMS; i++) REPLAY.putRound(receipt.defRow.id, i + 1, receipt.defRow, reps[i]);
    if (S.misc.darkArenaLast) S.misc.darkArenaLast.server = 1;
    return { isWin: isWin ? 1 : 0, note_id: row ? row.id : 0, wins, reps };
  };
  // HYBRID (T45d): trả NGAY `local_fight` + `server_settle:1`, server mô phỏng NỀN rồi tự chốt (battle/bg_settle.js).
  if (!SYNC_REPLY) {
    // T61: báo cáo client hợp lệ = đúng đối thủ, 3 kết quả khớp kết quả chung, đúng 3 seed, cả 3 biên bản qua validRecord.
    const validClient = (pp, j) => {
      const q = pp || [];
      const w = String(q[2] || "").split(",").map(Number).filter((x) => x === 0 || x === 1 || x === 2);
      const why = (s) => { console.log('[dark-vc] TỪ CHỐI ' + s + ' q0=' + q[0] + ' q1=' + q[1] + ' wins=' + q[2] + ' seeds=' + q[3] + ' len' + [q[4], q[5], q[6]].map((x) => String(x || '').length).join(',') + ' pid=' + (j.state && j.state.player && j.state.player.id)); return false; };
      if (Number(q[0]) !== fid) return why('foe');
      if (w.length !== TEAMS) return why('wins.len');
      if ((Number(q[1]) === 1) !== (w.filter((x) => x === 1).length >= 2)) return why('overall');
      // J303: ván 3 = 0 ("chưa đánh") chỉ hợp lệ khi 2 ván đầu đã quyết định (cùng thắng hoặc cùng thua).
      if (w[2] === 0 && w[0] !== w[1]) return why('decided');
      const sd = String(q[3] || "").split(",").map(Number);
      if (sd.length !== TEAMS) return why('seeds.len');
      if (!sd.every((x, i) => x === Number(receipt.seeds[i]))) return why('seeds=' + receipt.seeds.join(','));
      for (let i = 0; i < TEAMS; i++) if (w[i] !== 0 && !REPLAY.validRecord(q[4 + i], receipt.seeds[i], w[i] === 1)) return why('replay' + i);
      if (MATCH.pending(j.state, "dark") !== receipt) return why('pending');
      return true;
    };
    const job = BG.start({ state: S.getState(), kind: "dark", foeId: fid, receipt, run: runSims, refund, rounds: TEAMS, validClient,
      apply: (rs) => { const x = apply(rs); return x && { isWin: x.isWin, note_id: x.note_id }; } });
    if (!job) return localReply();
    return Object.assign(localReply(), { server_settle: 1 });
  }
  // Chế độ TEST cũ (BATTLE_SYNC_REPLY=1 + MOCK_TEST): reply đồng bộ có biên bản — xem zz_arena.js.
  receipt.server = true;
  const toLocal = (why) => {
    console.log("[dark-arena] " + why + " — chuyển luồng client tự đánh");
    const pend = MATCH.pending(S.getState(), "dark");
    if (!pend || Number(pend.foeId) !== fid) { refund(); return E.fightExpired(); }
    pend.server = false;
    return localReply();
  };
  return {
    __async: runSims({}),
    done: (rs, err) => {
      if (err || !rs || rs.length !== TEAMS) return toLocal("mô phỏng trận lỗi: " + (err && err.message));
      const pend = MATCH.pending(S.getState(), "dark");
      if (!pend || Number(pend.foeId) !== fid || !Array.isArray(pend.seeds) || pend.seeds.some((x, i) => Number(x) !== seeds[i])) {
        return E.fightExpired(); // biên nhận bị thay trong lúc chờ — không chốt hai lần
      }
      const x = apply(rs);
      if (!x) return toLocal("biên bản engine sai dạng");
      return {
        skipReply: 0, useZip: 0, fightData1: x.reps[0], fightData2: x.reps[1], fightData3: x.reps[2],
        isWin: x.isWin, settled: true, reward: {}, seeds, wins: x.wins, note_id: x.note_id,
        arena_request_id: p[2], foe_id: fid,
      };
    },
  };
}

// Áp kết quả THẬT của 3 ván — NƠI DUY NHẤT đổi hạng/ghi lịch sử Lôi Đài.
// `wins` = [1|2, 1|2, 1|2] (1 = bên tấn công thắng ván đó, 2 = thua). Điều 7: chỉ đổi hạng khi THẮNG
// cả trận và đối thủ hạng cao hơn (số hạng nhỏ hơn). Đối thủ là NPC nên không có state người khác —
// NHƯNG #169 vẫn gọi CHUNG một hàm với Đấu trường (`MATCH.defNote`): ngày Lôi Đài có đối thủ là người
// thật thì dòng "bị đánh" của họ tự có, không phải chép lại luật ở đây.
// J99: đánh người hạng THẤP hơn mình (số hạng LỚN hơn) thì `myRank0 > foeRank0` sai ⇒ KHÔNG đổi hạng ai
// (`rankChange` = 0), lịch sử hai bên vẫn ghi dòng — đúng `PkExplain_pkintro3` điều 2 (chỉ đổi khi bên
// công hạng thấp hơn và thắng).
function settle(receipt, wins, isWin) {
  const b = bag();
  const pid = myPid();
  const myRank0 = Number(receipt.myRank) || rankOf();
  const foeRank0 = Number(receipt.foeRank) || 0;
  let rankChange = 0;
  if (isWin && foeRank0 > 0 && !pid && myRank0 > foeRank0) {
    b.rank = foeRank0;
    rankChange = myRank0 - foeRank0;
  } else if (isWin && foeRank0 > 0 && pid) {
    // T64 (bug T63): đổi chỗ với ĐÚNG người đã đánh (receipt.foe) nếu họ vẫn hạng cao hơn mình lúc chốt.
    const target = LADDER.foeTargetRank(receipt.foe, foeRank0, DL.rankOf, DL.holder);
    if (target && DL.rankOf(pid) > target) {
      const t = S.NOW();
      accrue(t);                                // chốt tích luỹ của mình theo hạng CŨ
      const holderNow = DL.holder(target);
      if (holderNow) bankAt(holderNow, target, t);   // và của người thủ theo hạng cũ của họ
      const swap = DL.swapWin(pid, target);     // ĐỔI CHỖ trên bảng chung (đồng bộ ⇒ mỗi hạng 1 người)
      if (swap) {
        rankChange = swap.myRank0 - swap.foeRank0;
        b.rank = swap.foeRank0;
        if (swap.foePid) require("./pending_edits").push(swap.foePid, { type: "rank", key: "dark", rank: swap.myRank0 }, "ArenaFightReport");
      }
    }
  }
  receipt.defRow = MATCH.defNote(receipt, isWin, -rankChange, wins, 0);
  const row = MATCH.note(S.getState(), receipt, isWin, rankChange, 0, true, wins);
  if (pid) saveMyCard();
  return row || null;
}

// `ArenaFightReport` của Lôi Đài: [foe_id, thắng_chung 1|0, "ván1,ván2,ván3", "seed1,seed2,seed3",
// replay1, replay2, replay3]. Không có trận đang mở / hạt giống sai / kết quả chung lệch số ván thắng
// => TỪ CHỐI (không áp hạng). Biên bản chỉ lưu khi đúng dạng client đòi khi phát lại.
function report(params) {
  const { E } = require("./errors");
  const p = params || [];
  const st = S.getState();
  const foeId = Number(p[0]);
  const pend = MATCH.pending(st, "dark");
  if (pend && pend.server) return E.fightExpired(); // T45: trận do SERVER chốt — client không áp thay
  if (pend && Number(pend.foeId) === foeId) {
    const wins = String(p[2] || "").split(",").map(Number).filter((x) => x === 0 || x === 1 || x === 2);
    if (wins.length !== TEAMS) return E.invalid("kết quả trận Lôi Đài phải có đúng 3 ván");
    if (wins[2] === 0 && wins[0] !== wins[1]) return E.invalid("ván 3 chưa đánh phải đi kèm 2 ván đầu đã quyết định");
    const winCount = wins.filter((x) => x === 1).length;
    const isWin = winCount >= 2;
    if ((Number(p[1]) === 1) !== isWin) return E.invalid("kết quả chung không khớp số ván thắng");
    const seeds = String(p[3] || "").split(",").map(Number).filter(Boolean);
    if (seeds.length) {
      const want = Array.isArray(pend.seeds) ? pend.seeds : [];
      if (seeds.length !== TEAMS || !seeds.every((s, i) => Number(s) === Number(want[i]))) {
        return E.invalid("hạt giống trận Lôi Đài không khớp — hãy vào lại trận");
      }
    }
    const reps = [];
    for (let i = 0; i < TEAMS; i++) reps.push(wins[i] === 0 ? "" : REPLAY.validRecord(p[4 + i], (pend.seeds || [])[i], wins[i] === 1));
    MATCH.take(st, "dark");
    const row = settle(pend, wins, isWin);
    if (row) for (let i = 0; i < TEAMS; i++) if (reps[i]) REPLAY.putRound(row.id, i + 1, row, reps[i]);
    // #169: người bị đánh xem lại được cả 3 ván từ dòng lịch sử của họ (khoá riêng của dòng đó).
    if (row && pend.defRow) for (let i = 0; i < TEAMS; i++) if (reps[i]) REPLAY.putRound(pend.defRow.id, i + 1, pend.defRow, reps[i]);
    return { isWin: isWin ? 1 : 0, reward: {}, note_id: row ? row.id : 0, replay: reps.filter(Boolean).length };
  }
  // Báo lặp cho ĐÚNG trận vừa áp: trả kết quả đã áp, không ghi thêm lần nữa.
  const last = st && st.misc ? st.misc.darkArenaLast : null;
  if (last && Number(last.foeId) === foeId && (last.server || Number(last.isWin) === (Number(p[1]) === 1 ? 1 : 0))) {
    if (last.server) return { isWin: Number(last.isWin), reward: {} };
    return { isWin: Number(p[1]) === 1 ? 1 : 0, reward: {} };
  }
  return E.fightExpired();
}

// Nhật ký: mới nhất trước, giữ 20 dòng (ShadowFightNotes → ShadowNotesItemRender).
function history() {
  // Chỉ ĐỌC: không tự tạo mảng ở đây (delta_audit coi lệnh đọc là READ_ONLY, ghi state trong lệnh đọc
  // là "đọc mà đổi state"). Dòng lịch sử do darkNote của arena_match.js tạo khi có kết quả thật.
  return Array.isArray(S.arena.dark_history) ? S.arena.dark_history : [];
}

// Biên bản của MỘT ván trong dòng lịch sử (nút camera của NotesViewItemRender.js:91-144).
function historyInfo(params) {
  const p = params || [];
  const id = Number(p[0]) || 0;
  const round = Number(p[1]) || 0;
  const row = history().find((r) => Number(r.id) === id);
  if (!row) return { history: "" };
  return { history: Object.assign({}, row, { fight_data: REPLAY.roundData(id, round) || "" }) };
}

// ------------------------------------------------------------------ chuyển dữ liệu cũ (T63, chạy MỘT lần/server)
// Trước T63 hạng nằm riêng từng người (`misc.darkArena.rank`). Nạp bảng lúc Login; lần đầu thì xếp tất cả
// nhân vật CỦA SERVER (kể cả offline, đọc characters.data): GIỮ hạng hiện có; nhiều người cùng hạng ⇒ người
// có lực chiến 3 đội thủ cao hơn giữ hạng, người kia lùi xuống hạng TRỐNG kế tiếp (thấp hơn; hạng đang có
// chủ khác trong dữ liệu cũ không tính là trống). Tất định (hạng, lực chiến giảm, id tăng), lưu DB, cờ
// `meta.migrated` ⇒ không chạy lại. Không thu hồi khung/thư đã phát.
function planMigration(list) {
  // list: [{pid, rank, power, la}] ⇒ { pid: rank }
  const byRank = new Map();
  for (const x of list) { if (!byRank.has(x.rank)) byRank.set(x.rank, []); byRank.get(x.rank).push(x); }
  const taken = new Set(byRank.keys());
  const out = {};
  const losers = [];
  for (const [rank, arr] of byRank) {
    arr.sort((a, c) => (c.power - a.power) || (a.pid - c.pid));
    out[arr[0].pid] = rank;
    for (let i = 1; i < arr.length; i++) losers.push(arr[i]);
  }
  losers.sort((a, c) => (a.rank - c.rank) || (c.power - a.power) || (a.pid - c.pid));
  for (const x of losers) {
    let r = x.rank + 1;
    while (taken.has(r) && r <= MAX_RANK) r++;
    if (r > MAX_RANK) continue;
    taken.add(r);
    out[x.pid] = r;
  }
  return out;
}
const loading = new Map();
function loadLadder(sid) {
  const id = Number(sid) || 1;
  if (loading.has(id)) return loading.get(id);
  const p = (async () => {
    await DL.ensureLoaded(id);
    const meta = DL.bag(id).meta;
    if (meta.migrated) return;
    const pool = require("./db/config").pool;
    const chars = (await pool.query(
      "SELECT id, vip_lv, data->'misc'->'darkArena' AS da, data->'arena'->'dark_lineups'->'2' AS cols, data->'misc'->'secrets' AS secrets " +
      "FROM characters WHERE server_id = $1 AND (data->'misc'->'darkArena'->>'rank') IS NOT NULL", [id])).rows;
    const ids = chars.map((c) => Number(c.id));
    const hrows = ids.length ? (await pool.query(
      "SELECT character_id, hero_id, data FROM character_heroes WHERE character_id = ANY($1::bigint[])", [ids])).rows : [];
    // #163: duyên "Sưu tập" của CHỦ ninja cần túi (khung) + VIP của CHÍNH nhân vật đó — nạp kèm để xếp
    // hạng tính bằng duyên của họ, không phải của nhân vật đang đăng nhập.
    const irows = ids.length ? (await pool.query(
      "SELECT character_id, item_id, amount FROM character_items WHERE character_id = ANY($1::bigint[])", [ids])).rows : [];
    const heroesOf = {};
    for (const h of hrows) (heroesOf[h.character_id] = heroesOf[h.character_id] || {})[h.hero_id] = h.data;
    const itemsOf = {};
    for (const it of irows) (itemsOf[it.character_id] = itemsOf[it.character_id] || {})[Number(it.item_id)] = Number(it.amount);
    const list = [];
    for (const c of chars) {
      const rank = Number((c.da || {}).rank) || 0;
      if (rank < 1 || rank > MAX_RANK) continue;
      const hs = heroesOf[c.id] || {};
      // #163: chủ đội này = nhân vật `c` (dữ liệu DB của chính họ) ⇒ duyên của họ, không của `current`.
      const owner = { heroes: hs, items: itemsOf[c.id] || {}, attr: { vip_lv: Number(c.vip_lv) || 0 } };
      let power = 0;
      for (let i = 0; i < TEAMS; i++) {
        const recs = ((c.cols || [])[i] || []).map((hid) => hs[hid]).filter(Boolean).map((h) => {
          const o = Object.assign({}, h);
          try { return S.refreshStats(o) || o; } catch (e) { return o; }
        });
        try { power += SNAP.totalPower(SNAP.snapshotTeam(recs, c.secrets || [], owner)); } catch (e) { power += LADDER.teamPower(recs); }
      }
      list.push({ pid: Number(c.id), rank, power, la: Number((c.da || {}).lastAccrue) || 0 });
    }
    const plan = planMigration(list);
    const m = (meta.acc = meta.acc || {});
    for (const x of list) {
      const r = plan[x.pid];
      if (r && !DL.rankOf(x.pid, id) && !DL.holder(r, id)) DL.setRank(x.pid, r, id);
      if (x.la) m[x.pid] = x.la;
    }
    meta.bank = meta.bank || {};
    meta.migrated = 1;
    DL.save(id);
    console.log("[dark-arena] chuyển hạng cũ sang bảng chung: " + list.length + " nhân vật, server " + id);
  })();
  loading.set(id, p);
  p.catch(() => loading.delete(id));
  return p;
}

module.exports = {
  loadLadder, planMigration, saveMyCard, realFoeRow, foeRow, rowAt, defTeamRecs, bankAt,
  NPC_BASE, MAX_RANK, START_MIN, START_MAX, DAILY_FIGHTS, TEAMS, TEAM_SIZE, MIN_HEROES,
  ACCRUE_FROM, ACCRUE_TO, TZ_OFFSET, ALLOW_FROM,
  openLv, maxPoint, bag, rankOf, rankIn, ensureRank, addFights, hourRate, windowHours, accrue,
  roster, npcRow, isNpcId, npcRankOf, foeRanks, heroIcon,
  info, match, foe, rankList, claim, fightGate,
  fight, report, settle, history, historyInfo,
};
