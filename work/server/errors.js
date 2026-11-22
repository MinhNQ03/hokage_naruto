// ONE place that decides what a refused action tells the player (T3q5). Two things must be right and
// both are checked by work/tools/error_audit.js:
//   1. CODE: a code the client can render. Macro.js pkgReader.getPkgError shows `msg`, and many
//      listeners (FightScene After* branches, Login) render LANSTR["error_" + code] instead — a code
//      that has no `error_<code>` row in res/language/vn.json shows the player literally "undefined"
//      (that is what code 1/2/3/4 used to do). So every code here is a row of the client table.
//   2. MSG: names the REAL reason in Vietnamese, with the missing amount/level when it helps. No
//      "thất bại" without a cause, no English, no internal words (session/handler/mock), because the
//      player only ever sees this text.
// Handlers call a cause by name (E.gold(500), E.claimed("nhiệm vụ ngày")) so a wrong message can be
// fixed in one place; the audit refuses any error built outside this file.
//
// Code table source: work/client/res/language/vn.json (`error_<code>`), Macro.js:42-880. The server does
// NOT read the client files (a missing client tree must never break the backend): work/tools/error_audit.js
// loads vn.json and proves every code here has a row the client can render.

// The reasons the mock can answer with (client code on the right).
const CODE = {
  SERVER: -1,          // error_server (Login/After* render this one specially)
  // T12m: tài khoản đã bị XOÁ (xoá mềm ở web admin) nên không đăng nhập được. Mã 4 là mã "tài khoản
  // bị khoá" của màn đăng nhập: client KHÔNG có dòng LANSTR error_4 nên hiện nguyên `msg` tiếng Việt
  // (LoginLogic.js:40-51, Macro.js getPkgError ưu tiên msg của server) — vì vậy MỌI câu từ chối tài
  // khoản ở bước Login dùng mã này kèm câu riêng, không dùng mã 1/2/3 ("undefined" trên màn hình).
  LOGIN_LOCKED: 4,
  NAME_INVALID: 12000, // Tên đội có ký tự không hợp lệ
  NAME_EXISTS: 12001,  // Tên đội bị trùng
  NO_GOLD: 12002,      // Không đủ Vàng
  NO_STONE: 12003,     // Không đủ Kim cương
  NO_SP: 12004,        // Không đủ thể lực
  NO_WAR_COIN: 12005,  // Không đủ điểm Tranh Bá
  NO_PK_COIN: 12006,   // Không đủ điểm Đấu Trường
  NO_UNION_COIN: 12007,// Không đủ điểm Guild
  NO_SHADOW_COIN: 12009, // Không đủ điểm trong Shadow Arena
  VIP_FRAME: 12010,    // Khung avatar bị khóa
  SKILL_INVALID: 13000,   // Kỹ năng vô hiệu
  SKILL_LEVEL_FAILED: 13001,
  SKILL_MAX: 13004,    // Kỹ năng đạt cao nhất
  SKILL_LOCKED: 13006, // Không đủ điều kiện
  NO_SOUL: 13008,      // Không đủ Hồn
  NO_GOLD_2: 13010,    // Không đủ vàng (client có hai mã cho cùng lý do)
  NO_ITEM: 14000,      // Vật phẩm không đủ
  HERO_LEVEL: 15000,   // Cấp Ninja hoặc phẩm chất không đủ
  NO_VIP: 16001,       // Không đủ cấp vip
  BUY_LIMIT: 16012,    // Số lần mua đả hết
  CHAPTER_LIMIT: 17000,   // Số lần khiêu chiến ải này hôm nay đã đầy
  CHAPTER_CD: 17002,      // CD ải chưa tới
  NO_LEVEL: 18003,     // Không đủ cấp
  CHAPTER_MISSING: 18004, // Không tìm thấy ải
  CHAPTER_LOCKED: 18005,  // Ải hôm nay chưa mở
  FIGHT_EXPIRED: 18006,   // Mạng không ổn định, vui lòng thử lại sau
  SIGN_IN_DONE: 19000, // Hôm nay đã điểm danh
  SIGN_IN_FAILED: 19001,
  ARENA_NO_FIGHT: 20006, // Số lần khiêu chiến trong đấu trường không đủ
  ARENA_CD: 20005,       // Chưa hết thời gian chờ (PkView.TIME_COLD = 600 s)
  ARENA_FOE: 20003,      // Chưa tìm thấy đối thủ
  ARENA_SELF: 20007,     // Không thể khiêu chiến bản thân
  // J63 (#137): Lôi Đài đóng cửa 0h–8h — 20008 đúng dòng client "00:00 đến 08:00 không thể khiêu
  // chiến" (`ShadowExplain_rule` điều 12; client KHÔNG có check giờ nên server là nơi duy nhất kiểm).
  DARK_ARENA_CLOSED: 20008,
  // J63 (#137): Xu Kage chạm trần — `error_65014` "Duel Coin đã đạt đến mức tối đa…" của client.
  DARK_ARENA_MAX_POINT: 65014,
  SHOP_MISSING: 21000, // Shop không tồn tại
  SHOP_ITEM_MISSING: 21002, // Không tìm thấy vật phẩm
  SHOP_SOLD: 21003,    // Vật phẩm đã được mua
  BOX_OPENED: 22000,   // Rương đã được nhặt
  TASK_MISSING: 23000, // Không tìm thấy nhiệm vụ mỗi ngày
  TASK_NOT_DONE: 23001,// Tiến độ nhiệm vụ mỗi ngày chưa hoàn thành
  TASK_CLAIMED: 23002, // Đã nhận nhiệm vụ mỗi ngày
  ACH_MISSING: 24000,  // Không tìm thấy thành tựu
  ACH_CLAIMED: 24001,  // Đã nhận thành tựu
  ACH_NOT_MET: 24002,  // Chưa đáp ứng đủ điều kiện thành tựu
  BEAST_MISSING: 25002, // Không tìm thấy Vĩ Thú
  BEAST_PREV_LEVEL: 25003, // Vĩ Thú trước chưa đủ cấp
  MAIL_MISSING: 26000, // Không tìm thấy thư
  MAIL_READ: 26001,    // Thư đã đọc
  MINERAL_MISSING: 29002, // Chưa tìm được cứ điểm
  MINERAL_BUSY: 29003,    // Đang bị chiếm
  MINERAL_NOT_DONE: 29007,// Thời gian chiếm lĩnh không đủ
  ACTIVITY_MISSING: 40000, // Chưa tìm được hoạt động
  ACTIVITY_OFF: 40002, // Hoạt động chưa kích hoạt
  ACTIVITY_CLAIMED: 40004, // Đã nhận thưởng
  ACTIVITY_NOT_MET: 40007, // Chưa đáp ứng điều kiện
  ACTIVITY_LIMIT: 40010,   // Vượt số lần đổi
  REFRESH_LIMIT: 41000, // Không đủ số lần làm mới
  UNSUPPORTED: 42000,   // Không hỗ trợ loại hình này
  LOTTERY_MISSING: 42001, // Số lần rút thưởng đã hết
  NO_USES: 45012,      // Đã hết lượt miễn phí
  INVALID: 43003,      // Không hợp lệ
  SECRET_IN_USE: 44002,   // Bí kíp đã được dùng
  SECRET_MAX: 44007,      // Đạt cấp tối đa
  SECRET_MATERIAL: 44008, // Không đủ nguyên liệu hoặc vàng
  TOWER_NOT_PASSED: 45005, // Chưa vượt ải này
  TOWER_PASSED: 45002,     // Đã vượt ải này
  TOWER_BOX_OPENED: 45004, // Đã mở rương
  LEVEL_LIMIT: 52000,  // Cấp không đủ
  MAX_LEVEL: 80003,    // Đạt cấp cao nhất
};

// "Không đủ tiền" must say WHICH currency (price_type of ConfigGoods2, the same numbering the client
// renders: ConfigGoods.js:69-90).
const MONEY = {
  1: { code: CODE.NO_GOLD, name: "vàng" },
  2: { code: CODE.NO_STONE, name: "kim cương" },
  10: { code: CODE.NO_PK_COIN, name: "điểm Đấu Trường" },
  11: { code: CODE.NO_WAR_COIN, name: "điểm Tranh Bá" },
  12: { code: CODE.NO_UNION_COIN, name: "điểm Guild" },
  13: { code: CODE.NO_SHADOW_COIN, name: "điểm Bóng Tối" },
  14: { code: CODE.NO_SHADOW_COIN, name: "điểm Bóng Tối liên server" },
  15: { code: CODE.NO_UNION_COIN, name: "điểm Guild liên server" },
  50: { code: CODE.NO_SP, name: "thể lực" },
};

const e = (code, msg) => ({ error: { code, msg } });
// "… (cần N)" — the amount only when the caller knows it, so the player learns what is missing.
const withNeed = (text, need) => (need === undefined || need === null || need === "" || Number.isNaN(Number(need))
  ? text
  : text + " (cần " + Number(need) + ")");

const E = {
  // ---- tài khoản (bước Login) ----
  // T12m/T12n: quản trị viên đã xoá tài khoản này ở web admin (accounts.deleted_at). Câu nói đúng việc
  // người chơi đang gặp, không phải "sai mật khẩu" (họ gõ đúng mật khẩu) và không phải "bị khoá"
  // (khoá là biện pháp tạm thời có hạn; xoá thì tài khoản không còn trong game).
  // T12n (review J38): `accounts.delete_reason` là GHI CHÚ NỘI BỘ của GM — KHÔNG được lộ cho người chơi.
  // Mọi đường từ chối (auth signin, WS Login, change_password/change_username, ngắt socket) dùng ĐÚNG
  // MỘT câu chung dưới đây; đừng nối thêm lý do/xác nhận nào vào câu này.
  accountDeleted: () => e(CODE.LOGIN_LOCKED, "Tài khoản đã bị xoá. Liên hệ hỗ trợ nếu cần khôi phục."),
  // ---- money ----
  money: (priceType, need) => {
    const m = MONEY[Number(priceType)] || MONEY[2];
    return e(m.code, withNeed("Không đủ " + m.name, need));
  },
  gold: (need) => e(CODE.NO_GOLD, withNeed("Không đủ vàng", need)),
  stone: (need) => e(CODE.NO_STONE, withNeed("Không đủ kim cương", need)),
  sp: (need) => e(CODE.NO_SP, withNeed("Không đủ thể lực", need)),

  nameInvalid: (msg) => e(CODE.NAME_INVALID, msg),
  nameTaken: () => e(CODE.NAME_EXISTS, "Tên nhân vật này đã có người dùng, hãy chọn tên khác"),

  // ---- the action's own state (already done / not open yet / no uses left) ----
  claimed: (what) => e(CODE.ACTIVITY_CLAIMED, "Bạn đã nhận " + what + " này rồi"),
  taskClaimed: () => e(CODE.TASK_CLAIMED, "Bạn đã nhận thưởng nhiệm vụ này rồi"),
  taskNotDone: () => e(CODE.TASK_NOT_DONE, "Nhiệm vụ này chưa hoàn thành nên chưa nhận được thưởng"),
  taskMissing: () => e(CODE.TASK_MISSING, "Không còn nhiệm vụ ngày nào để làm"),
  // LUẬT CHỦ GAME 2/11 (bug #152): "H.T nhanh" KHÔNG dùng được cho nhiệm vụ bậc S (lv 5, gồm cả nhiệm
  // vụ S thức tỉnh). Câu này chỉ được trả khi người chơi bấm "H.T nhanh" trên nhiệm vụ bậc S — chi phí
  // (50 KC, thể lực, lượt) KHÔNG bị trừ.
  taskSweepLevel: () => e(CODE.INVALID, "Nhiệm vụ bậc S không thể hoàn thành nhanh"),
  achClaimed: () => e(CODE.ACH_CLAIMED, "Bạn đã nhận thưởng thành tựu này rồi"),
  achMissing: () => e(CODE.ACH_MISSING, "Không tìm thấy thành tựu này"),
  // Điều kiện chưa đạt (target_type/target_count/pre_id) — client có sẵn dòng error_24002.
  achNotMet: () => e(CODE.ACH_NOT_MET, "Chưa đáp ứng đủ điều kiện của thành tựu này"),
  // Loại thành tựu mà server CHƯA hiểu (target_type không có trong achievement_rules.js). Phải nói
  // đúng việc đang xảy ra: người chơi không thiếu điều kiện gì, chỉ là loại này chưa được hiểu — câu
  // "chưa đáp ứng đủ điều kiện" ở trên là SAI nghĩa cho trường hợp này.
  achUnmodeled: (type) => e(CODE.ACH_NOT_MET, "Thành tựu thuộc loại " + type + " chưa được hỗ trợ nên chưa nhận được"),
  signInDone: () => e(CODE.SIGN_IN_DONE, "Hôm nay bạn đã điểm danh rồi"),
  signInAll: () => e(CODE.SIGN_IN_DONE, "Tháng này bạn đã điểm danh đủ cả tháng rồi"),
  activityMissing: () => e(CODE.ACTIVITY_MISSING, "Không tìm thấy hoạt động này"),
  activityOff: () => e(CODE.ACTIVITY_OFF, "Hoạt động này chưa mở"),
  skinOff: () => e(CODE.ACTIVITY_OFF, "Tính năng Skin chưa mở"),
  activityNotMet: (process, need) => e(CODE.ACTIVITY_NOT_MET,
    "Chưa đủ tiến độ nhận thưởng" + (process !== undefined && need !== undefined ? " (" + process + "/" + need + ")" : "")),
  lotteryMissing: () => e(CODE.LOTTERY_MISSING, "Vòng quay này chưa mở"),
  mailMissing: () => e(CODE.MAIL_MISSING, "Không tìm thấy thư này"),
  mailRead: () => e(CODE.MAIL_READ, "Đã nhận quà trong thư này rồi"),
  boxOpened: () => e(CODE.BOX_OPENED, "Rương này đã được mở rồi"),
  boxMissing: () => e(CODE.SHOP_ITEM_MISSING, "Rương này không tồn tại"),
  // A reward box of a wave/layer the player has not beaten yet.
  notCleared: (what) => e(CODE.TOWER_NOT_PASSED, "Chưa thắng " + what + " nên chưa mở được rương"),
  buyLimit: () => e(CODE.BUY_LIMIT, "Bạn đã mua hết lượt hôm nay, quay lại vào ngày mai"),
  refreshLimit: () => e(CODE.REFRESH_LIMIT, "Bạn đã hết lượt làm mới hôm nay"),
  noUses: (what, perDay) => e(CODE.NO_USES, "Bạn đã dùng hết lượt " + what + (perDay === false ? "" : " hôm nay")),

  // ---- missing / locked things ----
  chapterMissing: () => e(CODE.CHAPTER_MISSING, "Ải này không tồn tại"),
  // Điều kiện vào ải của config `chapter` (T11b #90): mã riêng cho từng lý do, đúng bảng lỗi client
  // (17000 "số lần khiêu chiến đã đầy", 17002 "CD ải chưa tới", 18005 "ải hôm nay chưa mở", 18003
  // "cấp không đủ"). Client chỉ chặn trước ở UI (MapMain.js:656, TrainChooseItem.js:54) nên câu lỗi
  // phải nói đúng cái đang thiếu.
  chapterLocked: (days) => e(CODE.CHAPTER_LOCKED, "Ải này hôm nay không mở" + (days ? " (chỉ mở " + days + ")" : "")),
  noStar: () => e(CODE.TOWER_NOT_PASSED, "Ải này chưa đạt 3 sao nên chưa càn quét được"),
  levelLimit: (need) => e(CODE.NO_LEVEL, withNeed("Chưa đủ cấp đội để vào ải này", need)),
  itemMissing: (what) => e(CODE.SHOP_ITEM_MISSING, (what || "Vật phẩm") + " không tồn tại"),
  noItem: (what, need) => e(CODE.NO_ITEM, withNeed("Không đủ " + (what || "vật phẩm"), need)),
  noEquip: (need) => e(CODE.NO_ITEM, withNeed("Không đủ trang bị", need)),
  heroMissing: () => e(CODE.INVALID, "Ninja này không có trong tài khoản của bạn"),
  skillMissing: () => e(CODE.SKILL_INVALID, "Kỹ năng này không tồn tại"),
  skillMax: () => e(CODE.SKILL_MAX, "Kỹ năng này đã đạt cấp cao nhất"),
  skillLocked: () => e(CODE.SKILL_LOCKED, "Kỹ năng này chưa mở"),
  noSkillPoint: () => e(CODE.SKILL_LOCKED, "Không đủ điểm kỹ năng để nâng"),
  noSoul: (need) => e(CODE.NO_SOUL, withNeed("Không đủ hồn Ninja", need)),
  heroLevel: (need) => e(CODE.HERO_LEVEL, withNeed("Ninja chưa đủ cấp", need)),
  maxLevel: () => e(CODE.MAX_LEVEL, "Đã đạt cấp cao nhất"),
  noVip: (need) => e(CODE.NO_VIP, withNeed("Cần nâng cấp VIP", need)),
  // Quà nạp đầu chỉ mở khi tài khoản ĐÃ có ít nhất một lần nạp thành công (bug #118). Client không kiểm
  // (GiftView.js:117-134 luôn cho bấm "Nhận" rồi để server quyết), nên câu này là thứ người chơi đọc.
  // 40007 = dòng client "Chưa đáp ứng điều kiện" (điều kiện chưa đạt — KHÔNG phải "đã nhận rồi").
  firstRechargeNeeded: () => e(CODE.ACTIVITY_NOT_MET, "Bạn cần nạp lần đầu để nhận quà nạp đầu"),
  shopMissing: () => e(CODE.SHOP_MISSING, "Cửa hàng này không tồn tại"),
  shopSold: () => e(CODE.SHOP_SOLD, "Mục này đã bán hết trong lượt này rồi"),
  shopItemMissing: () => e(CODE.SHOP_ITEM_MISSING, "Mục này không có trong cửa hàng"),
  // Làm mới/mở một shop mà cấp đội chưa tới mốc của config (client chặn tab theo
  // ConfigGlobalVar.*_SHOP_OPEN_LV / *_OPEN_LV — ShopNinja.js onTableSelect; bug #121).
  shopLevel: (need) => e(CODE.NO_LEVEL, withNeed("Chưa đủ cấp đội để mở cửa hàng này", need)),
  towerNotPassed: () => e(CODE.TOWER_NOT_PASSED, "Bạn chưa vượt tầng này"),
  towerBoxOpened: () => e(CODE.TOWER_BOX_OPENED, "Rương tầng này đã mở rồi"),
  mineralMissing: () => e(CODE.MINERAL_MISSING, "Không tìm thấy mỏ này"),
  mineralNotDone: () => e(CODE.MINERAL_NOT_DONE, "Mỏ chưa khai thác xong"),
  beastMissing: (name) => e(CODE.BEAST_MISSING, (name || "Vĩ thú") + " chưa mở"),

  // ---- bang hội (T11d) ----
  // Mỗi lý do game thật có một câu riêng: màn Bang Hội chỉ hiện `msg` (Macro.js getPkgError), nên câu
  // chung "Yêu cầu không hợp lệ" không nói được người chơi đang thiếu gì.
  guildNotIn: () => e(CODE.INVALID, "Bạn chưa ở trong bang hội nào"),
  guildAlready: () => e(CODE.INVALID, "Bạn đang ở trong một bang hội, hãy rời bang trước"),
  guildMissing: () => e(CODE.INVALID, "Bang hội này không tồn tại"),
  guildLevel: (need) => e(CODE.NO_LEVEL, withNeed("Chưa đủ cấp đội để mở bang hội", need)),
  guildMinLevel: (need) => e(CODE.NO_LEVEL, withNeed("Chưa đủ cấp đội để vào bang này", need)),
  guildNameInvalid: () => e(CODE.NAME_INVALID, "Tên bang hội phải có từ 1 đến 15 ký tự"),
  guildNameTaken: () => e(CODE.NAME_EXISTS, "Đã có bang hội khác dùng tên này, hãy chọn tên khác"),
  guildRole: () => e(CODE.INVALID, "Chỉ Chủ Bang hoặc Trưởng Lão mới làm được việc này"),
  guildFull: () => e(CODE.INVALID, "Bang hội đã đủ thành viên"),
  guildClosed: () => e(CODE.INVALID, "Bang hội này không cho người lạ gia nhập"),
  guildMemberMissing: () => e(CODE.INVALID, "Người chơi này không ở trong bang của bạn"),
  guildApplyMissing: () => e(CODE.INVALID, "Không có đơn xin vào bang nào của người chơi này"),
  // Thiết lập bang: 3 kiểu gia nhập (UnionConst.js:26-28) + cấp tối thiểu 30..99 (SetUnionView.js:112-127).
  guildSettingType: () => e(CODE.INVALID, "Kiểu gia nhập phải là 1, 2 hoặc 3"),
  guildSettingMinLv: () => e(CODE.INVALID, "Cấp đội tối thiểu phải từ 30 đến 99"),
  // Lễ bái: client chỉ cho lễ bái người cao hơn mình từ 3 cấp đội (UnionMemberItemRender.js:43).
  guildWorshipSelf: () => e(CODE.INVALID, "Không thể tự lễ bái chính mình"),
  guildWorshipLow: () => e(CODE.INVALID, "Chỉ lễ bái được người chơi cao hơn mình ít nhất 3 cấp đội"),
  guildWorshipType: () => e(CODE.INVALID, "Kiểu lễ bái phải là 1, 2 hoặc 3"),
  // Bang chiến: 4 điều kiện khiêu chiến của DeclareWarRuleView_01..05 (giờ, thành viên, tài nguyên).
  guildWarTime: () => e(CODE.INVALID, "Đã quá 18 giờ nên hôm nay không khiêu chiến được"),
  guildWarDeclared: () => e(CODE.INVALID, "Bang hội đã khiêu chiến rồi"),
  guildWarMembers: (need) => e(CODE.INVALID, withNeed("Bang hội chưa đủ thành viên để khiêu chiến", need)),
  guildWarResource: (need) => e(CODE.NO_ITEM, withNeed("Tài nguyên bang không đủ", need)),
  // Kế thừa bang: Chủ Bang phải vắng >= GROUP_BOSS_EXTEND_DAY = 15 ngày (UnionManageView_onlyinherit).
  guildExtendWait: (days) => e(CODE.INVALID,
    "Chủ Bang vẫn còn hoạt động trong " + (Number(days) || 15) + " ngày gần đây nên chưa kế thừa được"),

  // ---- trại lính / ninja đang bận (#135, #136) ----
  // Client vẽ nhãn "Đang bận" theo `hero.idle` (MineralTeamItem.js:80-105) nhưng màn khác chỉ hiện
  // toast `error.msg` (Macro.js getPkgError) nên mỗi lý do phải có câu riêng, nói rõ ninja nào.
  heroBusy: (what) => e(CODE.INVALID, what + " đang bận nên không chọn được cho việc khác"),
  hireDispatched: () => e(CODE.INVALID, "Ninja này đang được phái cho thuê ở trại lính rồi"),
  hireMissing: () => e(CODE.INVALID, "Ninja này không có trong trại lính của bang"),
  hireOwn: () => e(CODE.INVALID, "Không thể thuê lính của chính mình"),
  hireLimit: (cap) => e(CODE.INVALID, "Chỉ được phái tối đa " + Number(cap) + " lính cùng lúc"),
  hireWeak: (need) => e(CODE.INVALID, "Ninja quá yếu để cho thuê (cần ≥ " + Number(need) + " lực chiến)"),
  hireMinCamp: (sec) => e(CODE.INVALID, "Lính này còn " + Math.ceil(Number(sec) / 60) + " phút nữa mới về đội được"),

  // ---- battle ----
  // A result for a battle the server no longer has: the client left the scene (dropped socket,
  // reload) or already sent this result once. 18006 is the client row "Mạng không ổn định…" — the
  // same reason, and After* dialogs render that row instead of "undefined".
  fightExpired: () => e(CODE.FIGHT_EXPIRED, "Kết quả trận này đã hết hiệu lực (trận đã kết thúc hoặc mất kết nối) — hãy vào lại ải"),
  arenaNoFight: () => e(CODE.ARENA_NO_FIGHT, "Bạn đã dùng hết lượt khiêu chiến Đấu Trường hôm nay"),
  // Ải đặc biệt (Săn Bắt / Thí Luyện) có lượt/ngày và thời gian hồi riêng (san_bat_thi_luyen.md A3.4);
  // hai mã này là đúng hai dòng client dùng cho hai lý do đó (error_17000 / error_17002).
  chapterLimit: (what) => e(CODE.CHAPTER_LIMIT, (what || "Ải này") + " đã hết lượt hôm nay, quay lại vào ngày mai"),
  chapterCd: (secs) => e(CODE.CHAPTER_CD, "Ải này đang trong thời gian hồi" +
    (Number(secs) > 0 ? ", còn " + Math.ceil(Number(secs) / 60) + " phút" : "")),
  // Còn N giây chờ giữa hai trận (client: error_20005 "Chưa hết thời gian chờ", PkView.TIME_COLD 600 s).
  arenaCd: (left) => e(CODE.ARENA_CD, "Chưa hết thời gian chờ giữa hai trận Đấu Trường"
    + (left === undefined ? "" : " (còn " + Math.ceil(Number(left)) + " giây)")),
  arenaFoe: () => e(CODE.ARENA_FOE, "Chưa tìm thấy đối thủ này trong bảng xếp hạng Đấu Trường"),
  arenaSelf: () => e(CODE.ARENA_SELF, "Không thể khiêu chiến chính mình"),
  arenaFull: () => e(CODE.ARENA_FOE, "Bảng xếp hạng Đấu Trường đã kín chỗ, vui lòng thử lại sau"),
  // ---- Lôi Đài Kage (bóng tối) — J63/#137, luật ở docs/game_spec/dau_truong.md §2, client ShadowView.
  darkArenaNoFight: () => e(CODE.ARENA_NO_FIGHT, "Bạn đã dùng hết lượt khiêu chiến Lôi Đài hôm nay"),
  darkArenaCd: (left) => e(CODE.ARENA_CD, "Chưa hết thời gian chờ giữa hai trận Lôi Đài"
    + (left === undefined ? "" : " (còn " + Math.ceil(Number(left)) + " giây)")),
  darkArenaFoe: () => e(CODE.ARENA_FOE, "Chưa tìm thấy đối thủ này trong bảng xếp hạng Lôi Đài"),
  // `ShadowExplain_rule` điều 12 "0h~8h không thể khiêu chiến" — đúng dòng client error_20008.
  darkArenaClosed: () => e(CODE.DARK_ARENA_CLOSED, "Từ 0 giờ đến 8 giờ sáng không thể khiêu chiến Lôi Đài"),
  // `DARK_ARENA_OPEN_LV` = 52 (MainScene.js:2375 chặn ở client; server vẫn phải kiểm — T3q5).
  darkArenaLv: (need) => e(CODE.NO_LEVEL, withNeed("Chưa đủ cấp đội để vào Lôi Đài Kage", need)),
  darkArenaMaxPoint: () => e(CODE.DARK_ARENA_MAX_POINT, "Xu Kage đã đạt mức tối đa, không thể nhận thêm"),

  // ---- features this test build cannot do (T1c3: an honest "not here", never a fake success) ----
  unsupported: (what) => e(CODE.UNSUPPORTED, "Tính năng " + what + " cần máy chủ thật — bản test này chưa hỗ trợ"),
  // A request the server cannot make sense of (bad id, bad slot, empty list). Never the whole answer
  // when a more precise cause exists.
  invalid: (what) => e(CODE.INVALID, "Yêu cầu không hợp lệ: " + what),
  // A refusal worded by a store that already knows the exact reason (gift code expired/used/…).
  invalidMsg: (msg) => e(CODE.INVALID, msg),
  // The mock's own crash path: log the detail, tell the player something they can act on.
  server: () => e(CODE.SERVER, "Máy chủ đang gặp sự cố, vui lòng thử lại"),
};

// Every code this file can produce — the audit requires a client `error_<code>` row for each.
function codes() { return Array.from(new Set(Object.values(CODE))); }

module.exports = { CODE, MONEY, E, e, codes };
