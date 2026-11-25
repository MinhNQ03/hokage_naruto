// ONE place for the state the server holds for a player BETWEEN two commands, i.e. the flags that can
// outlive the screen that set them (T3q3 "không vào được màn khi đang ở trạng thái khác").
//
// Why one table: every such flag used to be cleared by whoever remembered to clear it (raid room was
// cleared by RaidLeave only, a battle sign by its own After*), so a dropped connection, a reload or a
// plain timeout left it behind and the next mode entry was refused ("Bạn đang ở trong một phòng Raid",
// "Phiên chiến đấu không hợp lệ", "Đã mua hết lượt hôm nay"). Now index.js calls clearFor() on EVERY
// exit path (socket closed, character logged in again) and sweep() on a timer, and each entry declares
// its own TTL, so no flag can live forever.
//
// catalog() is what work/tools/state_audit.js enumerates; MISC_KINDS is the classification of every
// per-character scratch key (transient flag vs saved progress) so a NEW flag cannot be added without
// saying which it is and where it is cleared.
const S = require("./state");
const TUNE = require("./tunables");
const FIGHT_SESSION = require("./fight_session");
const MATCH = require("./arena_match");

const NOW = () => Date.now();
const MINUTE = 60 * 1000;
const TTL = {
  // A battle sign is only good while the battle scene lives; a client that left the scene can never
  // settle it (FightScene After* is the only settlement path).
  FIGHT: 30 * MINUTE,
  // A raid room is a lobby other players could join; in this single-process mock the owner is the only
  // member, so a room nobody came back to is rubbish after two hours.
  RAID_ROOM: 120 * MINUTE,
  // A mine keeps paying after the dig ends; stop listing it a day after it became collectable.
  MINE: 24 * 60 * MINUTE,
  // Biên nhận trận Đấu Trường chờ ArenaFightReport (kết quả client chạy): chỉ để đối chiếu, không phải
  // dữ liệu của người chơi.
  SETTLE: 10 * MINUTE,
  // Một trận Đấu Trường do client chạy (arena_match.js): lượt đã tiêu, chờ kết quả. Quá hạn = thua.
  ARENA_PENDING: 5 * MINUTE,
};

// Hạn dự phòng của mốc CD Đấu trường: mốc lệch bất thường (xa hơn ngần này trong tương lai = dữ liệu
// hỏng) bị bỏ, để một con số rác trong characters.data không khoá Đấu trường vĩnh viễn.
const ARENA_CD_TTL = 30 * MINUTE;

// `clear` runs on every exit path; `expired` decides the TTL (the clear then runs too, from sweep()).
function raidBag(st) { return st && st.misc ? st.misc.raid : null; }

// CD Đấu trường / Lôi Đài: MỘT luật cho cả nhịp phút lẫn đường thoát — chỉ bỏ mốc khi thời gian chờ
// (mốc bắt đầu + FIGHT_CD_SEC) đã hết, hoặc khi mốc nằm ngoài hạn dự phòng ở tương lai.
function dropFinishedCd(st, at) {
  const m = st && st.misc;
  const cd = m && m.chargesCd;
  if (!cd) return false;
  const now = at === undefined ? NOW() : Number(at);
  let changed = false;
  for (const k of CD_KINDS) {
    const start = Number(cd[k]) || 0;
    if (!start) continue;
    const startMs = start * 1000;
    if (startMs + cdSec(k) * 1000 <= now || startMs > now + ARENA_CD_TTL) {
      cd[k] = 0;
      changed = true;
    }
  }
  return changed;
}

const FLAGS = [
  {
    key: "fight",
    where: "fight_session.js (Map sign -> {playerId, kind, data, at})",
    ttlMs: TTL.FIGHT,
    clear: (st) => { FIGHT_SESSION.clearFor(st && st.player ? st.player.id : 0); },
    // fight_session garbage-collects on its own clock; the sweep below is the explicit backstop.
    expired: (st, at) => FIGHT_SESSION.expire(st.player.id, at === undefined ? NOW() : at),
  },
  {
    key: "raid_room",
    where: "misc.raid.room (z_seed_raid.js)",
    ttlMs: TTL.RAID_ROOM,
    clear: (st) => { const b = raidBag(st); if (b) b.room = null; },
    expired: (st, at) => {
      const b = raidBag(st);
      if (!b || !b.room) return false;
      const now = at === undefined ? NOW() : at;
      const born = Number(b.room.at) || 0;
      if (!born || now / 1000 - born > TTL.RAID_ROOM / 1000) { b.room = null; return true; }
      return false;
    },
  },
  {
    // Trận Đấu Trường ĐANG CHẠY (arena_match.js; zz_arena ArenaFight -> ArenaFightReport). Lượt đã tiêu
    // ngay khi vào trận. Rời màn/ngắt kết nối/quá hạn mà chưa có kết quả thì BỎ biên nhận: không có
    // nguồn nào nói "bỏ trận = thua" (người dùng: thoát chỉ là bỏ qua phần XEM, kết quả do TRẬN quyết
    // định) nên server KHÔNG bịa thắng/thua — chỉ không để cờ treo và client vẫn mở được trận mới.
    key: "arena_pending",
    where: "misc.arenaPending (arena_match.js, zz_arena.js ArenaFight -> ArenaFightReport)",
    ttlMs: TTL.ARENA_PENDING,
    clear: (st) => { MATCH.take(st, "arena"); MATCH.take(st, "cross"); MATCH.take(st, "crossDark"); MATCH.take(st, "cross3v3"); },
    expired: (st, at) => {
      const r = MATCH.pending(st, "arena");
      if (!r) return false;
      const now = at === undefined ? NOW() : at;
      if (now - (Number(r.at) || 0) * 1000 <= TTL.ARENA_PENDING) return false;
      MATCH.take(st, "arena");
      return true;
    },
  },
  {
    // J64: trận Lôi Đài 3 ván ĐANG CHẠY — cùng luật với arena_pending (lượt đã tiêu, chờ client báo kết
    // quả THẬT); rớt kết nối/quá hạn thì BỎ biên nhận, KHÔNG bịa kết quả và không để cờ treo.
    key: "dark_arena_pending",
    where: "misc.darkArenaPending (arena_match.js, zzz_dark_arena.js DarkArenaFight -> ArenaFightReport)",
    ttlMs: TTL.ARENA_PENDING,
    clear: (st) => { MATCH.take(st, "dark"); },
    expired: (st, at) => {
      const r = MATCH.pending(st, "dark");
      if (!r) return false;
      const now = at === undefined ? NOW() : at;
      if (now - (Number(r.at) || 0) * 1000 <= TTL.ARENA_PENDING) return false;
      MATCH.take(st, "dark");
      return true;
    },
  },
  {
    // Biên nhận trận Đấu Trường vừa xong (zz_arena.js: hạng/điểm/lịch sử đã áp). Giữ 10 phút để
    // ArenaFightReport — kết quả THẬT client vừa chạy — còn đối chiếu/áp lại được; quá hạn thì thôi.
    key: "arena_settle",
    where: "misc.arenaLast (zz_arena.js ArenaFight -> ArenaFightReport)",
    ttlMs: 10 * MINUTE,
    clear: (st) => { const m = st && st.misc; if (m) { m.arenaLast = null; m.crossArenaLast = null; m.crossDarkArenaLast = null; m.cross3v3ArenaLast = null; } },
    expired: (st, at) => {
      const m = st && st.misc;
      if (!m || !m.arenaLast) return false;
      const now = at === undefined ? NOW() : at;
      if (now - (Number(m.arenaLast.at) || 0) * 1000 <= TTL.SETTLE) return false;
      m.arenaLast = null;
      return true;
    },
  },
  {
    // J64: biên nhận Lôi Đài vừa áp (hạng/lịch sử đã ghi) — giữ 10 phút để client báo lặp lại không ghi
    // trùng; quá hạn thì thôi.
    key: "dark_arena_settle",
    where: "misc.darkArenaLast (zzz_dark_arena.js DarkArenaFight -> ArenaFightReport)",
    ttlMs: 10 * MINUTE,
    clear: (st) => { const m = st && st.misc; if (m) m.darkArenaLast = null; },
    expired: (st, at) => {
      const m = st && st.misc;
      if (!m || !m.darkArenaLast) return false;
      const now = at === undefined ? NOW() : at;
      if (now - (Number(m.darkArenaLast.at) || 0) * 1000 <= TTL.SETTLE) return false;
      m.darkArenaLast = null;
      return true;
    },
  },
  {
    // Arena / Shadow Arena fight cooldown. CD giữ mốc BẮT ĐẦU (giây) nên "hết chờ" = mốc + FIGHT_CD_SEC
    // đã qua — KHÔNG phải "mốc đã ở quá khứ": mốc vừa đặt LUÔN ở quá khứ, so sánh kiểu đó làm nhịp phút
    // (sweepAll) xoá mất thời gian chờ trong vòng ≤60 s trong khi client vẫn đếm ngược (#120: nút "Làm
    // mới" báo "bạn không có thời gian chờ nào để xoá", và đánh lại được sau ~1 phút thay vì 600 s).
    // `clear` dùng CÙNG luật: đường thoát chỉ dọn mốc đã hết hạn, không xoá CD còn hạn (client giữ
    // lastFightTime và đếm tiếp sau khi nối lại — PkView.js:124-131,553-575).
    key: "arena_cd",
    where: "misc.chargesCd.{arena,dark} (zzz_charges.js)",
    ttlMs: ARENA_CD_TTL,
    clear: (st) => dropFinishedCd(st, undefined),
    expired: (st, at) => dropFinishedCd(st, at),
  },
];

// Every per-character key a handler keeps in S.misc, classified ONCE. "transient" keys are flags a
// screen sets and an exit path must clear (they also appear in FLAGS with a TTL); "progress" keys are
// the character's own progress and must NOT be cleared on logout (cleared by their own rules: daily
// reset at 05:00, consumption, season change).
const MISC_KINDS = {
  fightProgress: ["progress", "ải đã qua + số sao — tiến độ, T5b lưu DB"],
  goldHour: ["progress", "T177 Giờ Vàng: số lượt ải đã được x2 hôm nay (trần golden_hour.daily_cap)"],
  raid: ["transient", "phòng raid đang mở (room) + số chìa khoá (keyCount, bền)", "raid_room"],
  // Mỏ đang khai thác là TIẾN ĐỘ, không phải cờ tạm: mỏ chín sau 4 giờ (`TREASURE_FULL_HORE`, kho_bau.md
  // mục 3) nên người chơi thường ĐÓNG GAME chờ; xoá khi rớt mạng/đăng nhập lại thì "thu hoạch khi offline
  // rồi Login lại" không bao giờ làm được (bug #131). Bảng cờ của T3q35 (reports/T3q35.md) cũng đã ghi
  // đúng luật này ở cột "bỏ cuộc (đóng kết nối)": "giữ (là tiến độ), `sweep` dọn mỏ quá hạn" — code cũ
  // làm trái. Chỉ mỏ quá hạn thu hoạch (TTL.MINE sau `plunder_time`) mới bị dọn — việc đó ở `sweepMines`.
  treasures: ["progress", "mỏ đang khai thác (survives logout; dọn khi quá TTL.MINE sau plunder_time, mất khi thu hoạch)"],
  guild: ["progress", "cống hiến bang hội trong ngày"],
  evSignIn: ["progress", "ngày đã điểm danh trong tháng"],
  evLuckyLogs: ["progress", "lịch sử quay"],
  wheelShardsConverted: ["progress", "J235: đã đổi đồ vòng KC tồn túi sang mảnh một lần lúc Login"],
  evLuckyUsed: ["progress", "số lượt quay đã dùng TRONG NGÀY (vòng quay vàng/KC/vật phẩm) — reset 05:00 (T308)"],
  evKeyValues: ["progress", "LAST_RECHARGE_TIME / DAILY_RECHARGE"],
  // J338: mốc thời điểm đã dùng lượt làm mới tháp vô hạn/tháp mở rộng (goods2 `reset_type 1`) — TIẾN ĐỘ,
  // phải sống qua nhiều tháng để biết tháng này đã dùng chưa (tower_refresh.js `usedInMonth`).
  goods2CountTime: ["progress", "J338: thời điểm (giây) đã dùng lượt làm mới tháp theo THÁNG của goods2 reset_type 1 (17001, 19001-19004)"],
  arenaLast: ["transient", "biên nhận trận Đấu Trường vừa áp, chờ ArenaFightReport", "arena_settle"],
  arenaPending: ["transient", "trận Đấu Trường do client chạy: đã tiêu lượt, chờ kết quả (quá hạn/rớt mạng thì BỎ, không bịa kết quả)", "arena_pending"],
  // J64: Lôi Đài 3 ván do client chạy — biên nhận đang mở + biên nhận vừa áp (cùng luật arena*).
  darkArenaPending: ["transient", "trận Lôi Đài do client chạy: đã tiêu lượt, chờ báo kết quả 3 ván (quá hạn/rớt mạng thì BỎ, không bịa kết quả)", "dark_arena_pending"],
  darkArenaLast: ["transient", "biên nhận trận Lôi Đài vừa áp, chờ client báo lặp", "dark_arena_settle"],
  arenaFoes: ["progress", "5 đối thủ Đấu trường ĐANG hiện ở PkView (nút Đổi vẽ lại) — ArenaFight chỉ nhận đối thủ trong danh sách này"],
  darkArenaFoes: ["progress", "3 đối thủ Lôi Đài ĐANG hiện ở ShadowView (nút Đổi vẽ lại) — #145, cùng luật với arenaFoes"],
  // J128: Đấu Trường Giới Hạn — đội hình, lượt đấu/ngày, mốc chờ, lịch sử + hạng của kỳ (misc, lưu DB).
  limitedArena: ["progress", "Đấu Trường Giới Hạn: đội hình, lượt đấu/ngày, cooldown, lịch sử trận, hạng của kỳ — bảng hạng lưu riêng theo server"],
  // J100: Liên server 1v1 (crossPK) + 7v7 (crossShadow) — hạng/lượt/thẻ đội thủ/mốc thư hạng.
  crossArena: ["progress", "Liên server 1v1: bản sao hạng, số trận, mốc chờ, ngày phát thư hạng 20:00"],
  crossDarkArena: ["progress", "Liên server 7v7: bản sao hạng, số trận, mốc chờ, ngày phát thư hạng 20:00"],
  crossFoes: ["progress", "3 đối thủ Liên server 1v1 ĐANG hiện (nút Đổi vẽ lại) — cùng luật arenaFoes"],
  // J274: Liên server 3v3 — cùng khung với 1v1/7v7, sổ hạng/đội hình riêng.
  cross3v3Arena: ["progress", "Liên server 3v3: bản sao hạng, số trận, mốc chờ, ngày phát thư hạng 22:00"],
  cross3v3Foes: ["progress", "3 đối thủ Liên server 3v3 ĐANG hiện (nút Đổi vẽ lại) — cùng luật arenaFoes"],
  cross3v3ArenaPending: ["transient", "trận Liên server 3v3 đang mở: chờ client báo kết quả THẬT (rớt mạng/quá hạn thì BỎ, không bịa kết quả)", "arena_pending"],
  cross3v3ArenaLast: ["transient", "biên nhận trận Liên server 3v3 vừa áp, chờ client báo lặp", "arena_settle"],
  crossArenaPending: ["transient", "trận Liên server 1v1 đang mở: chờ client báo kết quả THẬT (rớt mạng/quá hạn thì BỎ, không bịa kết quả)", "arena_pending"],
  crossArenaLast: ["transient", "biên nhận trận Liên server 1v1 vừa áp, chờ client báo lặp", "arena_settle"],
  crossDarkArenaPending: ["transient", "trận Liên server 7v7 đang mở: chờ client báo kết quả THẬT (rớt mạng/quá hạn thì BỎ, không bịa kết quả)", "arena_pending"],
  crossDarkArenaLast: ["transient", "biên nhận trận Liên server 7v7 vừa áp, chờ client báo lặp", "arena_settle"],
  crossDarkFoes: ["progress", "3 đối thủ Liên server 7v7 ĐANG hiện (nút Đổi vẽ lại) — cùng luật arenaFoes"],
  groupLineup: ["progress", "đội hình thủ bang chiến (z_seed_guild.js, bug #87)"],
  giftFlags: ["progress", "quà VIP 5/9/11/13 đã nhận (recharge_gifts.js; quà nạp đầu ở attr.had_recharge_gift)"],
  recharge: ["progress", "số lần nạp ĐÃ THANH TOÁN (admin/api/recharge.js ghi khi đơn thành 'paid'; quà nạp đầu đọc — bug #118)"],
  packBuys: ["progress", "T218 Single Recharge: {event_id: giây mua} gói $ mua bằng ví, trượt 30 ngày (zz_events.ReceivedEventAward); resetIfNewCycle KHÔNG xoá"],
  packBuysV: ["progress", "J310: phiên bản đã DỊCH id mốc packBuys (2 = đã dịch sang dải 11 mốc, 18/11) — chạy 1 lần"],
  srDebt: ["progress", "J400: số mảnh SR còn nợ (Scroll Exchange trao nhầm thuật) — còn nợ thì đổi mảnh SR chỉ nhận 100/lượt (sr_debt.js)"],
  soulShop: ["progress", "mảnh đã mua ở shop hồn"],
  skillPts: ["progress", "điểm kỹ năng còn lại + mốc hồi"],
  dialog: ["progress", "mốc hội thoại NPC"],
  school: ["progress", "5 khoá huấn luyện + expire_time của từng ô"],
  ninja: ["progress", "chiến dịch: độ khó + các đợt đã qua + depth_run đếm trận/thua/đợt thắng của lượt"],
  ninjaHard: ["progress", "J234b: hệ số tự cân k4/k5 riêng từng người, chỉ chốt khi bắt đầu lượt mới"],
  tower: ["progress", "tháp: tầng hiện tại + rương đã mở"],
  noEnd: ["progress", "tháp vô hạn: tầng theo từng độ khó"],
  lastNoEnd: ["progress", "tháp vô hạn: độ khó đang chọn (lệnh After không gửi kèm)"],
  achievements: ["progress", "thành tựu đã nhận"],
  // J63 (#137): Lôi Đài Kage — hạng, lượt khiêu chiến trong ngày, Xu Kage đã tích và mốc tích luỹ.
  // Là TIẾN ĐỘ (T5b lưu DB); `fightCount` reset 05:00 ở side_effects.resetDayCounters.
  darkArena: ["progress", "Lôi Đài: hạng, lượt/ngày, Xu Kage đã tích + mốc tích luỹ (dark_arena.js)"],
  beasts: ["progress", "Vĩ thú đã mở (bậc/exp từng con, beast_store.js)"],
  secrets: ["progress", "kho bí kíp: mỗi bản ghi = MỘT dòng tactics của client (id/lv/exp/pos/status/hero_id/equip_id — secret.md)"],
  secretSeq: ["progress", "bộ đếm id bí kíp (id bản ghi không trùng)"],
  // J268: skin theo từng ninja — bậc đã nâng (lv), skin đã mở (owned), skin đang mặc (wear).
  // TIẾN ĐỘ: người chơi tiêu Đá Skin để mở/nâng nên phải sống qua đăng xuất (T5b lưu DB).
  // J366: Lễ Hội Tuyết Trắng — ngày đã vào, ô lịch/nhiệm vụ/tiệm đã nhận, lượt quay, Tất đã kiếm (xmas.js).
  xmas: ["progress", "Giáng sinh: tiến độ mùa (ô lịch, nhiệm vụ ngày, lượt đổi tiệm, lượt quay + mốc, Tất đã kiếm theo tuần, lượt quay Đua Tuyết + mốc tuần) — xmas.js"],
  skins: ["progress", "skin: bậc đã nâng + skin đã mở + skin đang mặc của từng ninja (skin_store.js)"],
  chargesCd: ["transient", "CD đấu trường/bóng tối (mốc BẮT ĐẦU, giây) — hết sau 600 s; KHÔNG xoá khi thoát vì client đếm tiếp (#120)", "arena_cd"],
  chargesCounters: ["progress", "bộ đếm ngày của lệnh trả phí (làm mới nhiệm vụ, loa)"],
  shopSold: ["progress", "mục đã bán trong lượt của shop — reset hằng ngày"],
  minerals: ["progress", "Cứ Điểm: lượt chiếm/cướp trong ngày + cứ điểm địch vừa tìm — reset hằng ngày"],
  specialFight: ["progress", "ải Săn Bắt/Thí Luyện: lượt đã dùng + mốc hồi 600 s — reset hằng ngày"],
  ninjaVip: ["progress", "T306: cấp VIP đã thấy lần cuối — phát hiện NGÀY lên VIP10 để thêm lượt Bắt đầu lại Tranh Bá (dayCounts.ninjaResetVip)"],
  dayCounts: ["progress", "bộ đếm hôm nay dùng chung (Bắt đầu lại Tranh Bá…) — reset hằng ngày"],
  shopRefreshed: ["progress", "số lần làm mới shop"],
  shopRoll: ["progress", "món đang bán mỗi ô shop (bốc ngẫu nhiên theo trọng số, đổi khi làm mới)"],
  shopSlot: ["progress", "mốc giờ làm mới shop gần nhất đã áp"],
  task: ["progress", "nhiệm vụ ngày đang làm + chuỗi đã xong (done) + SỐ LƯỢT ĐÁNH hôm nay (today, reset 05:00 — bug #150)"],
  battlepass: ["progress", "battle pass: xp, premium, lượt, đã nhận"],
  cards: ["progress", "thẻ tháng/vàng/tuần/trọn đời: hạn hết (giây) theo goods_drop type — server/cards.js"],
  cardsMigrated: ["progress", "cờ đã di trú card_time cũ sang misc.cards (cards.js ensure)"],
  sideDaily: ["progress", "bộ đếm nhiệm vụ ngày / khung thể lực (side_effects.js)"],
  sideArena: ["progress", "mốc phát thư thưởng hạng đấu trường"],
  sideDark: ["progress", "mốc phát thư thưởng hạng Lôi Đài"],
  evCycle: ["progress", "mốc chu kỳ hoạt động đã đồng bộ"],
  evProgress: ["progress", "tiến độ Hoạt động (activity_store)"],
  evReceived: ["progress", "phần thưởng hoạt động đã nhận"],
  evLogin: ["progress", "mốc đăng nhập tích luỹ"],
  blacks: ["progress", "danh sách người chơi đã chặn (social_store)"],
  spTime: ["progress", "mốc chu kỳ hồi thể lực"],
  chapterCount: ["progress", "lượt/ngày của từng ải + số lần mua thêm lượt (chapter_count.js) — reset 05:00"],
};

// Thời gian chờ giữa hai trận = PkView.TIME_COLD = 600 s (ShadowView dùng lại cùng hằng số). CD lưu mốc
// BẮT ĐẦU (giây) trong misc.chargesCd, nên "còn chờ" phải TÍNH, không đọc truthiness: zzz_charges cũ coi
// mốc đã qua là hết chờ, còn một mốc vừa đặt lại bị coi là "hết" ngay.
// T31 #176: MẶC ĐỊNH của tunable `arena.cd_seconds` / `dark_arena.cd_seconds`; chỗ dùng gọi `cdSec()`
// để đổi ở console có tác dụng ngay, không phải restart.
const FIGHT_CD_SEC = { arena: 600, dark: 600, cross3v3: 600, cross1v1: 600, crossDark: 600 };
// J419: mọi ngăn chờ (Đấu trường, Lôi Đài, 3 chế độ Liên server) — mỗi chế độ MỘT ngăn, không dùng chung.
const CD_KINDS = Object.keys(FIGHT_CD_SEC);
// J274: 3v3 liên server có tunable riêng (mặc định 600 s = PkView.TIME_COLD, CS_3v3Explain_rule điều 6).
// J419: crossDark (7v7) theo thời gian chờ Lôi Đài, cross1v1 theo Đấu trường (cùng PkView.TIME_COLD), như trước khi tách ngăn.
const cdSec = (kind) => TUNE.get(kind === "dark" || kind === "crossDark" ? "dark_arena.cd_seconds" : kind === "cross3v3" ? "cross3v3.cd_seconds" : "arena.cd_seconds");

function cdAt(st, kind) {
  const m = st && st.misc;
  const cd = m && m.chargesCd;
  return Number(cd && cd[kind]) || 0;
}

function cdLeft(st, kind, nowSec) {
  const at = cdAt(st, kind);
  if (!at) return 0;
  const now = nowSec === undefined ? Math.floor(NOW() / 1000) : Number(nowSec);
  return Math.max(0, at + cdSec(kind) - now);
}

// Lượt ĐÃ MUA không có thời gian chờ (người dùng 22/11: hết lượt, mua 5/10 lượt mới thì đánh liền không CD) —
// MỘT luật cho Đấu trường / Lôi Đài / Liên server. Bộ đếm nằm trong misc.dayCounts nên tự về 0 lúc 05:00
// (side_effects.resetDayCounters). `buyKey` tách theo chế độ (arena, dark, dayKey của cross_arena).
const boughtKey = (buyKey) => "bought_" + buyKey;
function addBought(st, buyKey, n) {
  const m = st && st.misc;
  if (!m || !(Number(n) > 0)) return 0;
  if (!m.dayCounts) m.dayCounts = {};
  m.dayCounts[boughtKey(buyKey)] = (Number(m.dayCounts[boughtKey(buyKey)]) || 0) + Number(n);
  return m.dayCounts[boughtKey(buyKey)];
}
// Vào trận: tiêu 1 lượt mua nếu còn (CD = 0) hoặc đặt mốc chờ như cũ. Trả true nếu đã tiêu lượt mua (để hoàn).
function chargeFightCd(st, cdKind, buyKey) {
  const m = st && st.misc;
  const left = Number(m && m.dayCounts && m.dayCounts[boughtKey(buyKey)]) || 0;
  if (left > 0) { m.dayCounts[boughtKey(buyKey)] = left - 1; setCd(st, cdKind, 0); return true; }
  setCd(st, cdKind);
  return false;
}
function refundBought(st, buyKey, used) { if (used) addBought(st, buyKey, 1); }

function setCd(st, kind, nowSec) {
  const m = st && st.misc;
  if (!m) return 0;
  if (!m.chargesCd) m.chargesCd = { arena: 0, dark: 0, cross3v3: 0 };
  m.chargesCd[kind] = Math.floor(nowSec === undefined ? NOW() / 1000 : Number(nowSec));
  return m.chargesCd[kind];
}

function onlineStateOf(playerId) {
  return S.onlineState(playerId) || null;
}

// Every exit path (socket closed, character back online after a crash/reload) calls this: a battle
// sign, a raid room and a stale cooldown never survive the screen that owned them. (Mỏ đang khai thác
// KHÔNG nằm ở đây — xem MISC_KINDS.treasures: nó phải sống qua lần đóng game, bug #131.)
function clearFor(state) {
  for (const f of FLAGS) {
    try { f.clear(state || null); } catch (e) { console.log("[live_state] clear " + f.key + ": " + e.message); }
  }
}

// Dọn mỏ đã quá hạn thu hoạch từ lâu (TTL.MINE sau `plunder_time`) — dọn RÁC, không phải đường thoát:
// mỏ còn hạn phải sống qua mọi lần đăng xuất để người chơi thu hoạch lúc quay lại (kho_bau.md mục 3:
// khai thác 4 giờ; client giữ đồng hồ theo `create_time`/`plunder_time`).
function sweepMines(st, at) {
  const m = st && st.misc;
  if (!m || !Array.isArray(m.treasures) || !m.treasures.length) return false;
  const nowSec = at / 1000;
  const before = m.treasures.length;
  m.treasures = m.treasures.filter((t) => nowSec - (Number(t.plunder_time) || 0) <= TTL.MINE / 1000);
  return m.treasures.length !== before;
}

// TTL backstop, used on login and once a minute for online characters.
function sweep(state, now) {
  const at = now === undefined ? NOW() : now;
  let changed = 0;
  for (const f of FLAGS) {
    try { if (f.expired(state || null, at)) changed += 1; } catch (e) { console.log("[live_state] sweep " + f.key + ": " + e.message); }
  }
  try { if (sweepMines(state || null, at)) changed += 1; } catch (e) { console.log("[live_state] sweep mines: " + e.message); }
  return changed;
}

function sweepAll(now) {
  let n = 0;
  for (const st of S.onlineStates()) n += sweep(st, now);
  return n;
}

function catalog() {
  return FLAGS.map((f) => ({ key: f.key, where: f.where, ttlMs: f.ttlMs, hasClear: typeof f.clear === "function", hasExpiry: typeof f.expired === "function" }));
}

module.exports = { TTL, FLAGS, MISC_KINDS, FIGHT_CD_SEC, cdSec, catalog, clearFor, sweep, sweepAll, onlineStateOf, cdAt, cdLeft, setCd, addBought, chargeFightCd, refundBought };
