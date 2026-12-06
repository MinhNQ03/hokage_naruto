// T31 (#176) — THÔNG SỐ SERVER chỉnh được từ console admin, KHÔNG cần sửa code/restart.
//
// MỘT bảng khoá → {mặc định, min, max, mô tả, nguồn}. `mặc định` là ĐÚNG giá trị code/config đang
// dùng, chép từ file:dòng ghi ở `src` — đổi mặc định ở đây là ĐỔI LUẬT chơi, không phải "chỉnh cho
// gọn". Vì vậy KHÔNG thêm khoá nào không có hằng số thật trong server (xem luật job: không tự chế luật).
//
// Đọc: `TUNE.get(key)` → số hiện hành. Trong bộ nhớ: nạp lúc boot (`init`) và nạp LẠI mỗi lần có
// NOTIFY trên kênh của schema này ⇒ đổi giá trị ở console là áp ngay, không restart.
//
// Khoá mặc định 0: `server_id = 0` = TOÀN CỤC (mọi server chơi chung một tiến trình mock nên chỉ có
// một bộ giá trị; cột `server_id` để sẵn nếu sau này tách tiến trình theo server).
//
// Kênh NOTIFY: cùng luật với server/admin_channel.js — Postgres NOTIFY là theo DATABASE, mà ninja_test
// dùng chung cho nhiều job song song, nên tên kênh mang SCHEMA của kết nối (ninja_tunables@j121).
const AC = require("./admin_channel");

const TABLE = "server_tunables";
const GLOBAL_SERVER = 0;

// key: {def, min, max, unit, desc, src}
// `warn` khác null ⇒ client cũng tự tính theo số cũ, đổi server thì client vẫn hiện số cũ.
const DEFS = {
  // J277 — phí hoán đổi Gem/Equip giữa 2 ninja. Mặc định 0 = MIỄN PHÍ: yêu cầu J277 không nêu phí
  // nào và client chưa có dòng giá, nên mặc định 0 để không tự chế luật.
  "box.myster_extra_draws": { def: 5, min: 0, max: 20, unit: "món", desc: "Rương Chiến Thuật: số món THÊM từ rương phụ MYSTER_ID 50038 mỗi lượt (ngoài 1 món rương theo thứ). 5 ⇒ 6 món (người dùng chốt 17/11).", src: "người dùng 17/11: 3.000 KC ra 6 món" },
  "gear_swap.cost_stone": { def: 0, min: 0, max: 100000000, unit: "kim cương", desc: "Phí mỗi lần hoán đổi Gem/Equip giữa 2 ninja (0 = miễn phí).", src: "J277_yêu_cầu_người_dùng" },
  // J284 (người dùng chốt 17/11) — THẺ NGÀY (3101/3103/3104/3105): còn NHIỀU hơn N ngày thì TỪ CHỐI mua,
  // còn ≤ N ngày thì MUA GIA HẠN được (ngày mới NỐI TIẾP: cards.grant cộng max(now,end)+ngày ⇒ không mất ngày).
  // Đổi N là đổi cả lời từ chối của server (wallet.cardLeftMsg), dữ liệu màn Nạp và chữ "Quy tắc nạp".
  "wallet.card_renew_days": { def: 3, min: 0, max: 3650, unit: "ngày", desc: "Thẻ ngày chỉ mua GIA HẠN được khi còn hạn ≤ N ngày; còn nhiều hơn N ngày thì từ chối, không trừ ví.", src: "J284_người_dùng_chốt_17/11" },
  // J448 (người dùng 29/11) — BOT chơi cùng ở server vắng. Dịch vụ ninja-bots đọc mỗi vòng: 0 ⇒ bot đăng xuất, nghỉ.
  "login.kick_dup": { def: process.env.KICK_DUP === "0" ? 0 : 1, min: 0, max: 1, unit: "bật/tắt", desc: "1 tài khoản chỉ online ở 1 thiết bị: đăng nhập máy mới ⇒ máy cũ nhận Kickout ('Tài khoản đang đăng nhập nơi khác') rồi bị ngắt. 0 = cho nhiều máy cùng lúc như trước.", src: "J471_người_dùng_04/12" },
  "bots.enabled": { def: 0, min: 0, max: 1, unit: "bật/tắt", desc: "Bật dịch vụ bot (ninja-bots). 0 = mọi bot nghỉ ngay sau lệnh đang chạy.", src: "J448_người_dùng_29/11" },
  "bots.daily_usd_cap": { def: 3000, min: 0, max: 20000, unit: "$", desc: "Trần $ ví (1.000đ = 4$) bot tự nạp mỗi ngày (BotWalletTopUp). Người nạp nhiều nhất S1/S2 tối đa ~2.880 $/ngày (29/11). Chặn bot nạp vô hạn khi lỗi.", src: "J448_người_dùng_29/11" },
  // J268 — phần trăm dùng đơn vị % (0.3 = 0,3%), không phải hệ số.
  "skin.enabled": { def: 0, min: 0, max: 1, unit: "bật/tắt", desc: "Bật skin sau khi đo trên dữ liệu thật.", src: "T268_skin_design.md §0" },
  "skin.cap_pct": { def: 25, min: 0, max: 100, step: 0.1, unit: "%", desc: "Trần tổng phần trăm skin mỗi chỉ số.", src: "T268_skin_design.md §2.3" },
  "skin.cri_cap": { def: 5, min: 0, max: 100, step: 0.1, unit: "điểm", desc: "Trần chí mạng skin (cri và mp_cri).", src: "T268_skin_design.md §2.3" },
  "skin.default_step_pct": { def: 0.3, min: 0, max: 100, step: 0.1, unit: "%/cấp", desc: "Mỗi cấp mặc định cộng HP và tấn công chính.", src: "T268_skin_design.md §2.1" },
  "skin.default_max": { def: 10, min: 1, max: 10, unit: "cấp", desc: "Cấp tối đa skin mặc định; bảng chi phí có 10 cấp.", src: "T268_skin_design.md §2.1" },
  // ĐỀ XUẤT TẠM: đặc tả chỉ yêu cầu tăng dần; chưa chốt cân bằng chi phí.
  "skin.default_cost.1": { def: 50, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 1.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.2": { def: 100, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 2.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.3": { def: 150, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 3.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.4": { def: 200, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 4.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.5": { def: 300, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 5.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.6": { def: 400, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 6.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.7": { def: 550, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 7.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.8": { def: 700, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 8.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.9": { def: 900, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 9.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  "skin.default_cost.10": { def: 1200, min: 1, max: 100000000, unit: "đá", desc: "ĐỀ XUẤT TẠM: chi phí lên cấp 10.", src: "J268 đề xuất theo T268_skin_design.md §2.1" },
  // J268d: NGÂN SÁCH tổng % của MỘT skin theo độ hiếm (1 Hiếm, 2 Sử thi, 3 Huyền thoại, 4 Giới hạn).
  // Điểm chí mạng tính 1 điểm = 1%. Test t268 kiểm MỌI dòng hero_skins.json nằm trong [min,max] và luôn
  // lớn hơn tổng của Skin Mặc định cấp 10 (default_max × default_step_pct × 2 = 6%).
  "skin.budget.1.min": { def: 8, min: 0, max: 100, step: 0.1, unit: "%", desc: "Tổng % tối thiểu của skin Hiếm.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.budget.1.max": { def: 9, min: 0, max: 100, step: 0.1, unit: "%", desc: "Tổng % tối đa của skin Hiếm.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.budget.2.min": { def: 11, min: 0, max: 100, step: 0.1, unit: "%", desc: "Tổng % tối thiểu của skin Sử thi.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.budget.2.max": { def: 12, min: 0, max: 100, step: 0.1, unit: "%", desc: "Tổng % tối đa của skin Sử thi.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.budget.3.min": { def: 14, min: 0, max: 100, step: 0.1, unit: "%", desc: "Tổng % tối thiểu của skin Huyền thoại.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.budget.3.max": { def: 15, min: 0, max: 100, step: 0.1, unit: "%", desc: "Tổng % tối đa của skin Huyền thoại.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.budget.4.min": { def: 15, min: 0, max: 100, step: 0.1, unit: "%", desc: "Tổng % tối thiểu của skin Giới hạn (sự kiện).", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.budget.4.max": { def: 16, min: 0, max: 100, step: 0.1, unit: "%", desc: "Tổng % tối đa của skin Giới hạn (sự kiện).", src: "T268_skin_design.md §2.1 + J268d" },
  // J268d: sao skin — nhận trùng +1 sao, mỗi sao +star_pct% bonus của chính skin đó (3 sao = ×1,4).
  "skin.star_pct": { def: 20, min: 0, max: 100, step: 0.1, unit: "%/sao", desc: "Mỗi sao cộng thêm % bonus của chính skin đó.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.star_max": { def: 3, min: 1, max: 3, unit: "sao", desc: "Số sao tối đa của một skin; trùng khi đã max thì quy Đá Skin.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.dup_stone.1": { def: 50, min: 0, max: 100000000, unit: "đá", desc: "Đổi skin Hiếm trùng.", src: "T268_skin_design.md §2.1" },
  "skin.dup_stone.2": { def: 150, min: 0, max: 100000000, unit: "đá", desc: "Đổi skin Sử thi trùng.", src: "T268_skin_design.md §2.1" },
  "skin.dup_stone.3": { def: 400, min: 0, max: 100000000, unit: "đá", desc: "Đổi skin Huyền thoại trùng.", src: "T268_skin_design.md §2.1" },
  "skin.dup_stone.4": { def: 600, min: 0, max: 100000000, unit: "đá", desc: "Đổi skin Giới hạn trùng.", src: "T268_skin_design.md §2.1 + J268d" },
  "skin.collect_points.default": { def: 1, min: 0, max: 1000000, unit: "điểm/cấp", desc: "Điểm sưu tầm mỗi cấp mặc định.", src: "T268_skin_design.md §2.2" },
  "skin.collect_points.1": { def: 10, min: 0, max: 1000000, unit: "điểm", desc: "Điểm sở hữu skin Hiếm.", src: "T268_skin_design.md §2.2" },
  "skin.collect_points.2": { def: 25, min: 0, max: 1000000, unit: "điểm", desc: "Điểm sở hữu skin Sử thi.", src: "T268_skin_design.md §2.2" },
  "skin.collect_points.3": { def: 60, min: 0, max: 1000000, unit: "điểm", desc: "Điểm sở hữu skin Huyền thoại.", src: "T268_skin_design.md §2.2" },
  "skin.collect_points.4": { def: 80, min: 0, max: 1000000, unit: "điểm", desc: "Điểm sở hữu skin Giới hạn (sự kiện).", src: "T268_skin_design.md §2.2 + J268d" },
  "skin.collect_points.star": { def: 5, min: 0, max: 1000000, unit: "điểm/sao", desc: "Điểm sưu tầm thêm cho mỗi sao skin.", src: "J268d yêu cầu: mỗi sao thêm điểm sưu tầm" },
  // J374: skin giới hạn (sự kiện) đã sở hữu cộng nhẹ cho cả đội — skin Haku Đêm Tuyết đáng mua cả khi không dùng Haku.
  "skin.limited_aura_pct": { def: 1, min: 0, max: 10, step: 0.1, unit: "%/skin", desc: "Mỗi skin giới hạn (sự kiện) đã sở hữu cộng % HP/công cho MỌI ninja.", src: "J374 (người dùng 22/11: skin Haku phải có giá trị dù ít người dùng Haku)" },
  "skin.limited_aura_cap": { def: 3, min: 0, max: 25, step: 0.1, unit: "%", desc: "Trần tổng % từ skin giới hạn.", src: "J374" },
  "skin.ranks.1.score": { def: 50, min: 1, max: 100000000, unit: "điểm", desc: "Ngưỡng Đồng.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.1.pct": { def: 0.5, min: 0, max: 100, step: 0.1, unit: "%", desc: "Hạng Đồng cộng HP/atk/mp.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.2.score": { def: 200, min: 1, max: 100000000, unit: "điểm", desc: "Ngưỡng Bạc.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.2.pct": { def: 1, min: 0, max: 100, step: 0.1, unit: "%", desc: "Hạng Bạc cộng HP/atk/mp.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.3.score": { def: 600, min: 1, max: 100000000, unit: "điểm", desc: "Ngưỡng Vàng.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.3.pct": { def: 1.5, min: 0, max: 100, step: 0.1, unit: "%", desc: "Hạng Vàng cộng HP/atk/mp.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.4.score": { def: 1500, min: 1, max: 100000000, unit: "điểm", desc: "Ngưỡng Bạch Kim.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.4.pct": { def: 2, min: 0, max: 100, step: 0.1, unit: "%", desc: "Hạng Bạch Kim cộng HP/atk/mp.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.5.score": { def: 3500, min: 1, max: 100000000, unit: "điểm", desc: "Ngưỡng Kim Cương.", src: "T268_skin_design.md §2.2" },
  "skin.ranks.5.pct": { def: 3, min: 0, max: 100, step: 0.1, unit: "%", desc: "Hạng Kim Cương cộng HP/atk/mp.", src: "T268_skin_design.md §2.2" },
  "skin.unlock_cost": { def: 5000, min: 1, max: 100000000, unit: "đá", desc: "Giá mở skin Hiếm (rarity 1).", src: "J268 parent authority: 5000 đá theo T268_skin_design.md §0" },
  "skin.shop_price": { def: 0, min: 0, max: 100000000, unit: "điểm Tranh Bá/đá", desc: "CHỜ NGƯỜI DÙNG CHỐT: 0 từ chối bán; chỉ bán khi > 0 và skin.enabled bật.", src: "J268 yêu cầu: giá shop chờ chốt; zzz_shop dùng tunable" },
  "replay.keep_days": {
    def: 14, min: 1, max: 365, unit: "ngày",
    desc: "Tuổi lưu replay; Lôi Đài tính theo biên bản mới nhất của cả trận.",
    src: "J242 người dùng 15/11: hạn lưu kỹ thuật 14 ngày → work/server/arena_replay.js prune",
  },
  "replay.keep_mb": {
    def: 150, min: 1, max: 4096, unit: "MiB",
    desc: "Tổng byte replay nén mỗi server; vượt thì bỏ cả trận cũ nhất.",
    src: "J242 người dùng 15/11: trần kỹ thuật 150 MiB → work/server/arena_replay.js prune",
  },
  "replay.keep_max": {
    def: 6000, min: 6, max: 100000, unit: "biên bản",
    desc: "Số biên bản mỗi server; vượt thì bỏ cả trận cũ nhất.",
    src: "J242 người dùng 15/11: trần kỹ thuật 6000 → work/server/arena_replay.js prune",
  },
  "stamina.regen_seconds": {
    def: 20, min: 1, max: 86400, unit: "giây",
    desc: "Số giây hồi 1 điểm thể lực (global_var INTERVAL_SP trong config).",
    src: "work/decoded/res_vn/res/ConfigData.json global_var INTERVAL_SP=20 → work/server/state.js:411",
    warn: "Client hiển thị theo số cũ (đồng hồ hồi trên thanh thể lực tự đếm theo INTERVAL_SP).",
  },
  "stamina.regen_per": {
    def: 1, min: 1, max: 1000, unit: "điểm",
    desc: "Mỗi chu kỳ hồi bao nhiêu điểm thể lực (global_var PER_SP_ADD, fallback `|| 1`).",
    src: "work/decoded/res_vn/res/ConfigData.json global_var PER_SP_ADD=1 → work/server/state.js:412",
    warn: "Client hiển thị theo số cũ.",
  },
  "stamina.cap_bonus": {
    def: 0, min: 0, max: 100000, unit: "điểm",
    desc: "Cộng thêm vào trần thể lực (trần gốc = level[team_lv].init_sp trong config). 0 = đúng code cũ.",
    src: "work/server/state.js:413 (cap = teamLevels[team_lv].init_sp)",
    warn: "Client hiển thị theo trần cũ (SpInfo % / max), có thể thấy vượt trần.",
  },
  "stamina.bank_rate": {
    def: 0.5, min: 0, max: 10, step: 0.01, unit: "lần tốc độ hồi",
    desc: "Tỉ lệ tích KHO DỰ TRỮ thể lực cho phần thời gian thể lực ĐÃ ĐẦY (cả online lẫn offline). 0 = tắt kho, y như code cũ.",
    src: "work/docs/design/meta_classic_premium.md §7.3 (luật chốt 11/11) → work/server/state.js staminaBankTick",
    warn: "Client không biết kho: thể lực cộng dồn lúc đăng nhập (có thư báo), có thể vượt trần.",
  },
  "stamina.bank_hours": {
    def: 48, min: 0, max: 8760, unit: "giờ tích",
    desc: "Trần kho thể lực, tính bằng số giờ tích (trần điểm = bank_hours × bank_rate / regen_seconds). 48 h × 0,5 ⇒ 4.320 điểm.",
    src: "work/docs/design/meta_classic_premium.md §7.3 → work/server/state.js staminaBankCfg",
    warn: "Đổi số này đổi trần kho, không đổi tốc độ hồi.",
  },
  "skill_points.bank_rate": {
    def: 0.5, min: 0, max: 10, step: 0.01, unit: "lần tốc độ hồi",
    desc: "Tỉ lệ tích KHO DỰ TRỮ điểm kỹ năng cho phần thời gian điểm ĐÃ ĐẠT TRẦN. 0 = tắt kho, y như code cũ.",
    src: "work/docs/design/meta_classic_premium.md §7.3 → work/server/skill_points.js bankTick",
    warn: "Client không biết kho: điểm cộng dồn lúc đăng nhập (có thư báo), có thể vượt trần.",
  },
  "skill_points.bank_hours": {
    def: 48, min: 0, max: 8760, unit: "giờ tích",
    desc: "Trần kho điểm kỹ năng, tính bằng số giờ tích (48 h × 0,5 ⇒ 1.440 điểm).",
    src: "work/docs/design/meta_classic_premium.md §7.3 → work/server/skill_points.js bankCfg",
    warn: "Đổi số này đổi trần kho, không đổi tốc độ hồi.",
  },
  // T177 GIỜ VÀNG (người dùng giao thiết kế 13/11: nhiều mảnh nhưng không lạm phát). Nhân LƯỢT RƠI (không
  // nhân vàng/exp) ở ải thường + anh hùng trong 2 khung giờ, anh hùng cả ngày T7/CN, rương Tranh Bá CN.
  "golden_hour.enabled": {
    def: 1, min: 0, max: 1, unit: "bật/tắt",
    desc: "Bật GIỜ VÀNG (x rơi đồ ải thường + anh hùng theo khung giờ, anh hùng cả ngày cuối tuần, rương Tranh Bá Chủ nhật). 0 = tắt hẳn.",
    src: "work/server/golden_hour.js (T177)",
    warn: "Chỉ nhân lượt rơi đồ; vàng/exp ải không đổi.",
  },
  "golden_hour.mul": {
    def: 2, min: 1, max: 3, step: 0.5, unit: "lần",
    desc: "Hệ số rơi đồ trong Giờ Vàng. 2 = mỗi lượt thêm 1 lần rơi; 1,5 = 50% lượt được thêm 1 lần rơi.",
    src: "work/server/golden_hour.js bonusRolls",
    warn: "Tăng hệ số = tăng mảnh trên thị trường; nên đổi dần và xem số liệu 1 tuần.",
  },
  "golden_hour.w1_start": { def: 12, min: 0, max: 23, unit: "giờ", desc: "Khung Giờ Vàng 1: giờ bắt đầu (giờ VN).", src: "golden_hour.js windows", warn: "w1_start ≥ w1_end ⇒ khung 1 tắt." },
  "golden_hour.w1_end": { def: 13, min: 0, max: 24, unit: "giờ", desc: "Khung Giờ Vàng 1: giờ kết thúc (không gồm).", src: "golden_hour.js windows", warn: "" },
  "golden_hour.w2_start": { def: 20, min: 0, max: 23, unit: "giờ", desc: "Khung Giờ Vàng 2: giờ bắt đầu (giờ VN).", src: "golden_hour.js windows", warn: "w2_start ≥ w2_end ⇒ khung 2 tắt." },
  "golden_hour.w2_end": { def: 22, min: 0, max: 24, unit: "giờ", desc: "Khung Giờ Vàng 2: giờ kết thúc (không gồm).", src: "golden_hour.js windows", warn: "" },
  "golden_hour.elite_weekend": {
    def: 1, min: 0, max: 1, unit: "bật/tắt",
    desc: "Thứ 7 + Chủ nhật: ải ANH HÙNG được Giờ Vàng cả ngày (ải anh hùng vốn giới hạn lượt/ngày).",
    src: "golden_hour.js activeFor", warn: "",
  },
  "golden_hour.ninja_sunday": {
    def: 1, min: 0, max: 1, unit: "bật/tắt",
    desc: "Chủ nhật: rương Tranh Bá (mở rương + càn quét) được Giờ Vàng cả ngày.",
    src: "golden_hour.js activeFor → zz_modes.js OpenNinjaFightBox/SweepNinja", warn: "",
  },
  "golden_hour.daily_cap": {
    def: 60, min: 0, max: 100000, unit: "lượt/ngày",
    desc: "Trần số LƯỢT ải (thường + anh hùng, đánh hoặc quét) được nhân rơi đồ mỗi ngày/nhân vật — chống lạm phát với người dư thể lực. 0 = không giới hạn.",
    src: "golden_hour.js bonusRolls (misc.goldHour)", warn: "Tranh Bá không tính vào trần (đã giới hạn theo đợt).",
  },
  // J167 — Tranh Bá 2.0: độ khó 4 "Địa Ngục" / 5 "Ác Mộng" (docs/game_spec/tranh_ba.md §Tranh Bá 2.0).
  // ConfigData chỉ có 45 dòng `ninja_npc` (3 độ khó × 15 đợt) nên địch d4/d5 = dòng d3 cùng đợt CỘNG
  // thêm biến thiên ở đây (lv/q); rương d4/d5 = ĐÚNG ải + rương của d3 (60201-60215).
  "ninja_hard.d4_lv": {
    def: 40, min: 0, max: 200, unit: "cấp",
    desc: "Độ khó 4 (Địa Ngục): cộng thêm CẤP địch so với dòng ninja_npc của độ khó 3 cùng đợt.",
    src: "work/server/handlers/zz_modes.js ninjaNpcRow; docs/game_spec/tranh_ba.md §Tranh Bá 2.0",
    warn: "Chỉ là biến thiên cộng vào cấp đội (team_lv); quá cao ⇒ ải không thể thắng.",
  },
  "ninja_hard.d4_q": {
    def: 2, min: 0, max: 17, unit: "bậc phẩm",
    desc: "Độ khó 4: cộng thêm BẬC PHẨM địch so với dòng ninja_npc của độ khó 3 cùng đợt (vẫn kẹp theo phẩm hợp lệ của đội địch).",
    src: "zz_modes.js ninjaNpcRow + npcLineup (topQ/lowQ)",
    warn: "Kẹp trần = phẩm thấp nhất trong các phẩm cao nhất của đội địch.",
  },
  "ninja_hard.d5_lv": {
    def: 10, min: 0, max: 200, unit: "cấp",
    desc: "Độ khó 5 (Ác Mộng): cộng thêm CẤP địch so với dòng ninja_npc của độ khó 3 cùng đợt.",
    src: "zz_modes.js ninjaNpcRow; docs/game_spec/tranh_ba.md §Tranh Bá 2.0", warn: "",
  },
  "ninja_hard.d5_q": {
    def: 2, min: 0, max: 17, unit: "bậc phẩm",
    desc: "Độ khó 5: cộng thêm BẬC PHẨM địch so với dòng ninja_npc của độ khó 3 cùng đợt (kẹp theo phẩm hợp lệ của đội).",
    src: "zz_modes.js ninjaNpcRow + npcLineup", warn: "",
  },
  "ninja_hard.d5_boss": {
    def: 1, min: 0, max: 1, unit: "bật/tắt",
    desc: "Đợt 15 của độ khó 5 có đội boss Boruto 11000 / Isshiki 11040 / Baryon Naruto 11060 (chỉ khi S.heroQualities dựng được cả ba id; thiếu thì tự bỏ boss).",
    src: "zz_modes.js ninjaBossOn + npcLineup; EnemyInforItem.js:18 MonsterUnitGenerater.gen(id,quality,lv)",
    warn: "0 = đợt 15 d5 dùng đội xoay vòng như d4.",
  },
  "ninja_hard.d4_mul": {
    def: 1.4, min: 1, max: 10, step: 0.05, unit: "lần",
    desc: "Hệ số VÀNG + ĐIỂM Tranh Bá của rương d4 (làm tròn xuống, áp TRƯỚC bội số VIP ×2/×3).",
    src: "zz_modes.js ninjaDiffMul/NINJA_MUL_TYPES; docs/game_spec/tranh_ba.md §Tranh Bá 2.0",
    warn: "Chỉ nhân vàng + điểm, KHÔNG nhân trang bị/hồn.",
  },
  "ninja_hard.d5_mul": {
    def: 2, min: 1, max: 10, step: 0.05, unit: "lần",
    desc: "Hệ số VÀNG + ĐIỂM Tranh Bá của rương d5 (làm tròn xuống, áp TRƯỚC bội số VIP).",
    src: "zz_modes.js ninjaDiffMul/NINJA_MUL_TYPES; docs/game_spec/tranh_ba.md §Tranh Bá 2.0", warn: "",
  },
  // J199 — d4/d5 nhắm địch theo LỰC CHIẾN THẬT của người chơi (P = tổng lực chiến 5 ninja mạnh nhất,
  // công thức client Hero.getPower ở server/hero_snapshot.js heroPower). Mục tiêu đợt w = P × r(w),
  // r tăng ĐỀU từ đợt 1 (start) tới đợt 15 (end). d4_lv/d4_q/d5_lv/d5_q ở trên thành MỨC SÀN.
  // J200 — hạ hệ số d4 sau khi ĐO TRÊN ĐỘI HÌNH THẬT (work/tools/sim/real_tb.js, 14/11): hệ số cao của
  // J199 (0,8→0,95) vượt trần (cấp 270 × phẩm top) của người chơi mạnh ⇒ pickNpcLevel rơi vào "không tới
  // mốc" ⇒ lấy địch MAX (cấp 270/phẩm 17) ⇒ thắng 0% ở MỌI đợt. Hệ số thấp hơn cho địch YẾU HƠN nhưng
  // ĐÁNH ĐƯỢC: top d4 đợt 15 ≈ 60%, nhóm giữa/người mới giữ nguyên sàn cũ.
  // J201 — d5 (Ác Mộng) KHÔNG còn theo P: mốc lực chiến CỐ ĐỊNH (d5_power_start/end), nội suy hình học.
  // J201 — đo lại d4 trên 12 người chơi THẬT (tools/sim/real_d4_cal.js): hệ số 0,30→0,58 giữ nguyên nhưng
  // nhóm GIỮA thắng 83% đợt 15 (quá dễ — địch của họ đã chạm SÀN nên hệ số không còn tác dụng) ⇒ nâng
  // sàn d4_lv 5→40, d4_q 1→2: TOP 70% / GIỮA 48% (8 seed/ô, đợt 15).
  "ninja_hard.d4_ratio_start": {
    def: 0.3, min: 0.1, max: 5, step: 0.01, unit: "lần P",
    desc: "Độ khó 4 (Địa Ngục) đợt 1: lực chiến đội địch nhắm = P × hệ số này (P = tổng lực chiến 5 ninja mạnh nhất của người chơi).",
    src: "zz_modes.js ninjaRatio/pickNpcLevel + hero_snapshot.heroPower; docs/game_spec/tranh_ba.md §Độ khó theo lực chiến",
    warn: "Sàn d4_lv/d4_q vẫn áp: hồ sơ yếu thì địch không yếu hơn cách cũ.",
  },
  "ninja_hard.d4_ratio_end": {
    def: 0.58, min: 0.1, max: 5, step: 0.01, unit: "lần P",
    desc: "Độ khó 4 đợt 15: lực chiến đội địch nhắm = P × hệ số này (tăng đều từ d4_ratio_start).",
    src: "zz_modes.js ninjaRatio (MAX_WAVE=15); docs/game_spec/tranh_ba.md §Độ khó theo lực chiến", warn: "",
  },
  "ninja_hard.d5_power_start": {
    def: 52000, min: 1000, max: 2000000, step: 500, unit: "lực chiến",
    desc: "Độ khó 5 (Ác Mộng) đợt 1: MỐC CỐ ĐỊNH lực chiến đội địch (cùng thang với lực chiến địch mà pickNpcLevel dựng được). KHÔNG theo lực chiến người chơi.",
    src: "zz_modes.js ninjaD5Target/pickNpcLevel; docs/game_spec/tranh_ba.md §J201",
    warn: "Đây là lực chiến ĐỊCH (cấp ≤270 × phẩm ≤17 ⇒ trần ~91k), không phải P hiển thị của người chơi.",
  },
  "ninja_hard.d5_power_end": {
    def: 88000, min: 1000, max: 2000000, step: 500, unit: "lực chiến",
    desc: "Độ khó 5 đợt 15: mốc cố định lực chiến đội địch; các đợt ở giữa nội suy HÌNH HỌC từ d5_power_start tới mốc này.",
    src: "zz_modes.js ninjaD5Target (MAX_WAVE=15); docs/game_spec/tranh_ba.md §J201", warn: "",
  },
  // J238 — người dùng 15/11: trần phẩm/cấp riêng cho d4/d5.
  "ninja_hard.tier_mode": { def: 1, min: 0, max: 1, unit: "chế độ", desc: "1: phẩm/cấp địch d4/d5 leo theo đợt (phẩm người chơi +1/+2/+3 hoặc VQ2/VQ3; cấp tăng mỗi đợt). 0: cách cũ (trần phẩm/cấp cố định).", src: "zz_modes.npcLineup; người dùng 15/11", warn: "Công tắc quay lại nếu quá khó." },
  "ninja_hard.d4_lv_step": { def: 5, min: 0, max: 30, unit: "cấp/đợt", desc: "Địa Ngục: cấp địch tăng thêm mỗi đợt (đợt w = cấp đội + lv_over_max + bước×(w-1), tối đa 270). 0 = đứng yên ở cấp đội + lv_over_max.", src: "zz_modes.ninjaLevelCap; người dùng 15/11", warn: "" },
  "ninja_hard.d5_specials": {
    def: 1, min: 0, max: 1, unit: "bật/tắt",
    desc: "Ác Mộng ải 1–14: mỗi ải kẹp 1 bí + 1 key (xoay tua ngẫu nhiên theo lượt) thay 2 ô cuối đội địch. 0 = tắt (đội như cũ).",
    src: "work/server/handlers/zz_modes.js ninjaSpecials/npcLineup",
    warn: "Đổi giữa lượt thì đội địch các ải chưa đánh đổi theo.",
  },
  "ninja_hard.d5_lv_step": { def: 10, min: 0, max: 30, unit: "cấp/đợt", desc: "Ác Mộng: cấp địch tăng thêm mỗi đợt (như d4_lv_step, nên đặt lớn hơn Địa Ngục).", src: "zz_modes.ninjaLevelCap; người dùng 15/11", warn: "" },
  "ninja_hard.q_stage2_from": { def: 15, min: 1, max: 17, unit: "phẩm", desc: "Phẩm cao nhất của người chơi ≥ mốc này (15 = VQ1) ⇒ địch d4/d5 dùng phẩm CỐ ĐỊNH VQ2/VQ3; thấp hơn ⇒ phẩm người chơi +1/+2/+3 theo nhóm 5 đợt.", src: "zz_modes.ninjaQualityTarget; người dùng 15/11", warn: "17 = VQ3 là phẩm cao nhất game" },
  "ninja_hard.d4_vq2_waves": { def: 10, min: 0, max: 15, unit: "đợt", desc: "Địa Ngục giai đoạn 2: số đợt đầu dùng VQ2 (q16); các đợt sau dùng VQ3 (q17).", src: "zz_modes.ninjaQualityTarget; người dùng 15/11", warn: "" },
  "ninja_hard.d5_vq2_waves": { def: 5, min: 0, max: 15, unit: "đợt", desc: "Ác Mộng giai đoạn 2: số đợt đầu dùng VQ2 (q16); các đợt sau dùng VQ3 (q17).", src: "zz_modes.ninjaQualityTarget; người dùng 15/11", warn: "" },
  "ninja_hard.q_over_max": { def: 2, min: 0, max: 10, unit: "bậc phẩm", desc: "Phẩm địch d4/d5 tối đa hơn phẩm ninja cao nhất của người chơi.", src: "zz_modes.npcLineup; người dùng 15/11; docs/game_spec/tranh_ba.md §J238", warn: "Vẫn kẹp trong dải phẩm chung của đội địch." },
  "ninja_hard.lv_over_max": { def: 10, min: 0, max: 300, unit: "cấp", desc: "Cấp địch d4/d5 tối đa hơn cấp đội người chơi.", src: "zz_modes.npcLineup; người dùng 15/11; docs/game_spec/tranh_ba.md §J238", warn: "Giữ trần cấp ninja toàn cục." },
  // J234b — luật người dùng chốt 15/11: độ sâu dàn + tự cân từng lượt.
  "ninja_hard.depth_n": { def: 12, min: 1, max: 100, unit: "ninja", desc: "Số ninja mạnh nhất tính độ sâu đội hình.", src: "tb_difficulty.depthPower; người dùng 15/11", warn: "" },
  "ninja_hard.depth_pmode": { def: 0, min: 0, max: 1, unit: "chế độ", desc: "0: lực chiến hiển thị; 1: state.heroPower chỉ số thật.", src: "zz_modes.playerNinjaPower; người dùng 15/11", warn: "" },
  "ninja_hard.d4_depth_ratio_start": { def: 0.1, min: 0, max: 10, step: 0.01, unit: "lần độ sâu", desc: "Địa Ngục: hệ số độ sâu đợt 1.", src: "tb_difficulty.targetFor; người dùng 15/11", warn: "Giữ sàn mục tiêu cũ." },
  "ninja_hard.d4_depth_ratio_end": { def: 0.2, min: 0, max: 10, step: 0.01, unit: "lần độ sâu", desc: "Địa Ngục: hệ số độ sâu đợt 15.", src: "tb_difficulty.targetFor; người dùng 15/11", warn: "" },
  "ninja_hard.d5_depth_ratio_start": { def: 0.15, min: 0, max: 10, step: 0.01, unit: "lần độ sâu", desc: "Ác Mộng: hệ số độ sâu đợt 1.", src: "tb_difficulty.targetFor; người dùng 15/11", warn: "Giữ sàn mục tiêu cũ." },
  "ninja_hard.d5_depth_ratio_end": { def: 0.3, min: 0, max: 10, step: 0.01, unit: "lần độ sâu", desc: "Ác Mộng: hệ số độ sâu đợt 15.", src: "tb_difficulty.targetFor; người dùng 15/11", warn: "" },
  "ninja_hard.mul_max": { def: 24, min: 1, max: 100, step: 0.01, unit: "lần", desc: "Trần hệ số nhân chỉ số ẩn của địch, bù phần thiếu do trần cấp/phẩm; người mạnh nhất cần ~9–20×.", src: "tb_difficulty.mulFor; J238 đo mul_max 6/12/24", warn: "Quá thấp thì địch hụt mục tiêu độ sâu (capShort); đo J238: 6 hụt hầu hết đợt." },
  "ninja_hard.k_min": { def: 0.7, min: 0.01, max: 1, step: 0.01, unit: "lần", desc: "Sàn k tự cân d4/d5.", src: "tb_difficulty.nextK; người dùng 15/11", warn: "" },
  "ninja_hard.k_max": { def: 3, min: 1, max: 100, step: 0.01, unit: "lần", desc: "Trần k tự cân d4/d5.", src: "tb_difficulty.nextK; người dùng 15/11", warn: "" },
  "ninja_hard.k_up": { def: 0.08, min: 0, max: 1, step: 0.01, unit: "tỷ lệ", desc: "Tỷ lệ tăng k sau lượt thắng đạt mục tiêu.", src: "tb_difficulty.nextK; người dùng 15/11", warn: "" },
  "ninja_hard.k_down": { def: 0.08, min: 0, max: 1, step: 0.01, unit: "tỷ lệ", desc: "Tỷ lệ giảm k sau lượt chưa đạt mục tiêu.", src: "tb_difficulty.nextK; người dùng 15/11", warn: "" },
  "ninja_hard.d3_apple": {
    def: 1, min: 0, max: 50, unit: "quả/đợt",
    desc: "Số Mật Quyển (item 10040) mỗi đợt Mật Quyển của d3 — đợt Mật Quyển là 5, 10, 15 (danh sách ở code vì bảng tunables chỉ chứa số). 0 = tắt rơi ở d3.",
    src: "zz_modes.js NINJA_APPLE_WAVES/ninjaWaveDrops; docs/game_spec/tranh_ba.md §Tranh Bá 2.0",
    warn: "J199: mặc định 1 (chỉ nếm thử) — d4/d5 mới là nguồn Mật Quyển chính, để d3 không lạm phát.",
  },
  "ninja_hard.d4_apple": {
    def: 11, min: 0, max: 50, unit: "quả/đợt",
    desc: "Số Mật Quyển (item 10040) mỗi đợt Mật Quyển của d4 — đợt Mật Quyển là 5, 10, 15 (danh sách ở code vì bảng tunables chỉ chứa số).",
    src: "zz_modes.js NINJA_APPLE_WAVES/ninjaWaveDrops; docs/game_spec/tranh_ba.md §Tranh Bá 2.0", warn: "",
  },
  "ninja_hard.d5_apple": {
    def: 14, min: 0, max: 50, unit: "quả/đợt",
    desc: "Số Mật Quyển (item 10040) mỗi đợt Mật Quyển của d5. Mật Quyển cũng nhân bội số VIP và Giờ Vàng như mọi món rương.",
    src: "zz_modes.js ninjaWaveDrops; docs/game_spec/tranh_ba.md §Tranh Bá 2.0", warn: "",
  },
  "ninja_hard.vip10_extra": {
    def: 1, min: 0, max: 10, unit: "lượt/ngày",
    desc: "T306: CHỈ NGÀY người chơi lên VIP10 (từ dưới 10) được THÊM số lượt \"Bắt đầu lại\" Tranh Bá này; 05:00 hôm sau hết, các ngày sau mọi người 1 lượt (đúng client gốc). 0 = tắt.",
    src: "LANSTR.RuleView_05 'VIP10 trở lên sẽ được thêm lượt'; zz_modes.js ninjaResetTotal",
    warn: "Tổng lượt = 1 + số này; client đọc resetTotal − DailyGet NINJA_FIGHT_RESET_COUNT.",
  },
  "signin.makeup_per_week": {
    def: 3, min: 0, max: 7, unit: "lần/tuần",
    desc: "Số lần ĐIỂM DANH BÙ tối đa mỗi tuần (tuần bắt đầu thứ Hai 00:00 giờ VN). 0 = tắt điểm danh bù.",
    src: "work/docs/design/meta_classic_premium.md §3.5 (điểm danh bù, người dùng giao thiết kế 13/11) → work/server/handlers/zz_events.js SignInMakeup",
    warn: "Chỉ bù ngày ĐÃ LỠ trong tháng hiện tại, từ ngày tạo nhân vật; tháng mới thì lịch về 0 như điểm danh thường.",
  },
  "signin.makeup_gold": {
    def: 50000, min: 0, max: 100000000, unit: "vàng",
    desc: "Giá vàng của lần bù thứ 2 trong tuần; lần 1 miễn phí, mỗi lần sau gấp đôi lần trước (50.000 → 100.000 …). 0 = mọi lần miễn phí.",
    src: "work/docs/design/meta_classic_premium.md §3.5 (giá tăng dần, chỉ vàng, không kim cương) → zz_events.js makeupCost",
    warn: "Chỉ trừ vàng, không bao giờ trừ kim cương.",
  },
  "skill_points.regen_seconds": {
    def: 60, min: 1, max: 86400, unit: "giây",
    desc: "Số giây hồi 1 điểm kỹ năng (client SkillView.MAX_TIME_REMAIN = 60).",
    src: "work/server/skill_points.js:6 REGEN=60",
    warn: "Client hiển thị theo số cũ (đồng hồ hồi điểm kỹ năng).",
  },
  "skill_points.cap_bonus": {
    def: 0, min: 0, max: 100000, unit: "điểm",
    desc: "Cộng thêm vào trần HỒI TỰ ĐỘNG điểm kỹ năng (trần gốc theo VIP: 10, hoặc 50+vip-5 khi VIP≥5). 0 = đúng code cũ.",
    src: "work/server/skill_points.js:8 maxFor()",
    warn: "Client hiển thị theo trần cũ (SkillView.MAX_SKILL_POINT).",
  },
  "arena.cd_seconds": {
    def: 600, min: 0, max: 86400, unit: "giây",
    desc: "Thời gian chờ giữa hai trận Đấu trường (PkView.TIME_COLD).",
    src: "work/server/live_state.js:232 FIGHT_CD_SEC.arena=600",
    warn: "Client hiển thị theo số cũ (PkView.TIME_COLD = 600).",
  },
  "dark_arena.cd_seconds": {
    def: 600, min: 0, max: 86400, unit: "giây",
    desc: "Thời gian chờ giữa hai trận Lôi Đài Kage (ShadowView dùng chung TIME_COLD).",
    src: "work/server/live_state.js:232 FIGHT_CD_SEC.dark=600",
    warn: "Client hiển thị theo số cũ (PkView.TIME_COLD = 600).",
  },
  "cross3v3.cd_seconds": {
    def: 600, min: 0, max: 86400, unit: "giây",
    desc: "Thời gian chờ giữa hai trận Liên server 3v3 (CS_3v3Explain_rule điều 6: 10 phút sau mỗi trận).",
    src: "work/server/cross_arena.js KINDS['3v3'].cdSec=600",
    warn: "Client hiển thị theo số cũ (PkView.TIME_COLD = 600).",
  },
  "arena.daily_fights": {
    def: 5, min: 0, max: 1000, unit: "lượt",
    desc: "Số lượt Đấu trường miễn phí mỗi ngày (PkView.DAILY_FIGHTS).",
    src: "work/server/handlers/zz_arena.js:41 ARENA_DAILY_FIGHTS=5 (handlers_ext.js:5)",
    warn: "Client hiển thị theo số cũ (PkView.js:604 DAILY_FIGHTS = 5).",
  },
  "dark_arena.daily_fights": {
    def: 5, min: 0, max: 1000, unit: "lượt",
    desc: "Số lượt Lôi Đài Kage miễn phí mỗi ngày (ShadowView \"Hôm nay còn 5/5\").",
    src: "work/server/dark_arena.js:45 DAILY_FIGHTS=5",
    warn: "Client hiển thị theo số cũ (ShadowView.js:173/280).",
  },
  "special_fight.vip_bonus": {
    def: 1, min: 0, max: 100, unit: "lượt",
    desc: "Săn Bắt / Thí Luyện: cộng thêm lượt/ngày cho ải khó 5 khi VIP ≥ 4 (mặc định 1 = đúng code).",
    src: "work/server/special_fight.js:42 (+1 khi difficult 5 và VIP ≥ 4)",
    warn: "Client hiển thị theo số cũ (TrainChooseView).",
  },
  "special_fight.daily_bonus": {
    def: 0, min: 0, max: 1000, unit: "lượt",
    desc: "Săn Bắt / Thí Luyện: cộng thêm lượt/ngày cho MỌI khu ải (0 = đúng code cũ).",
    src: "work/server/special_fight.js:39-42 perDay() — lượt gốc từ chapter.per_day_count trong config",
    warn: "Client hiển thị theo số cũ (lượt còn lại do client tự tính từ per_day_count).",
  },
  "mineral.dig_seconds": {
    def: 14400, min: 60, max: 604800, unit: "giây",
    desc: "Thời gian khai thác một Cứ Điểm (4 giờ = global_var TREASURE_FULL_HORE).",
    src: "work/server/mineral_state.js:19 DIG_SECONDS = TREASURE_FULL_HORE(4) × 3600",
    warn: "Client hiển thị theo số cũ (đồng hồ đào trên màn Cứ Điểm).",
  },
  "mineral.dig_cap_base": {
    def: 6, min: 0, max: 1000, unit: "lượt",
    desc: "Số lượt chiếm Cứ Điểm mỗi ngày ở VIP 0 (cộng thêm VIP/3 trong code).",
    src: "work/server/mineral_state.js:25 digCap = 6 + VIP/3",
    warn: "Client hiển thị theo số cũ.",
  },
  "mineral.hold_cap_base": {
    def: 2, min: 0, max: 1000, unit: "mỏ",
    desc: "Số Cứ Điểm giữ được cùng lúc ở VIP 0 (cộng thêm VIP/6 trong code).",
    src: "work/server/mineral_state.js:24 holdCap = 2 + VIP/6",
    warn: "Client hiển thị theo số cũ.",
  },
  // J188: máy chủ thật cho tìm cứ điểm của NGƯỜI CHƠI KHÁC đang offline; bản test này chỉ có mỏ của
  // những nhân vật đang chạy, nên mỗi mỏ thật được nhân bản thành bóng "Đội vô danh" để chỗ tìm cứ
  // điểm địch không trống. 0 = tắt bóng (chỉ còn mỏ thật, như trước J188).
  "mineral.bot_per_mine": {
    def: 2, min: 0, max: 10, unit: "bóng/mỏ",
    desc: "Số cứ điểm \"Đội vô danh\" nhân bản từ mỗi cứ điểm thật khi tìm cứ điểm địch (0 = không có bóng).",
    src: "work/server/handlers/zz_modes.js searchTarget/botTreasure — bóng của mỏ THẬT trong sổ mỏ chung, không đổi state của ai",
    warn: "Chỉ là bóng thay cho người chơi offline của máy chủ thật; đánh bóng không làm mỏ thật bị cướp.",
  },
  "mineral.plunder_cap_base": {
    def: 2, min: 0, max: 1000, unit: "lượt",
    desc: "Số lượt cướp Cứ Điểm mỗi ngày ở VIP 0 (cộng thêm VIP trong code).",
    src: "work/server/mineral_state.js:26 plunderCap = 2 + VIP",
    warn: "Client hiển thị theo số cũ.",
  },
  "arena.mail_hour": {
    def: 20, min: 0, max: 23, unit: "giờ (VN)",
    desc: "Giờ tổng kết và phát thư thưởng hạng Đấu trường hằng ngày.",
    src: "work/server/side_effects.js:38 ARENA_MAIL_HOUR=20",
    warn: "Client hiển thị theo số cũ (giờ mở thư hạng).",
  },
  "dark_arena.mail_hour": {
    def: 21, min: 0, max: 23, unit: "giờ (VN)",
    desc: "Giờ tổng kết và phát thư thưởng hạng Lôi Đài Kage hằng ngày.",
    src: "work/server/side_effects.js:42 DARK_MAIL_HOUR=21",
    warn: "Client hiển thị theo số cũ.",
  },
  "rate.gold": {
    def: 1, min: 0, max: 100, step: 0.01, unit: "hệ số",
    desc: "Hệ số vàng thưởng khi thắng một ải (1 = đúng số trong config chapter.coin).",
    src: "work/server/handlers/z_seed_fight.js:119-127 reward() — gold = chapter.coin",
    warn: null,
  },
  "rate.exp": {
    def: 1, min: 0, max: 100, step: 0.01, unit: "hệ số",
    desc: "Hệ số exp đội và exp ninja khi thắng một ải (1 = đúng số trong config chapter.team_exp/hero_exp).",
    src: "work/server/handlers/z_seed_fight.js:119-130 reward()",
    warn: null,
  },
  "rate.drop": {
    def: 1, min: 0, max: 100, step: 0.01, unit: "hệ số",
    desc: "Hệ số SỐ LƯỢNG vật phẩm rơi trong một trận (1 = đúng số client/config báo).",
    src: "work/server/handlers/z_seed_fight.js:130 reward() — items.forEach(grant)",
    warn: null,
  },
  "mine.candy_per_period": {
    def: 5, min: 0, max: 100000, unit: "Kẹo / kỳ 20 đơn vị",
    desc: "Hệ số Kẹo của Cứ Điểm: mỗi KỲ (20 đơn vị, 1 đơn vị = 3 phút) khai thác được bấy nhiêu Kẹo; công thức giữ nguyên `hệ số × floor(đơn vị / 20)`.",
    src: "work/server/mineral_state.js:39-48 yieldOf() — cards = 5 * Math.floor(units / 20)",
    warn: "Client TỰ TÍNH số Kẹo dự kiến = 5 * Math.floor(times * getSaoDaoQuan() / 20) (MineralItemRender.js:469, PlunderVo.js:124-126 getSaoDaoQuan() = 1) nên màn Cứ Điểm vẫn hiện số CŨ; chỉ số server trao là đổi.",
  },
  "mine.candy_plunder_pct": {
    def: 100, min: 0, max: 1000, step: 1, unit: "%",
    desc: "Phần trăm Kẹo CƯỚP được so với số Kẹo của NỬA kỳ khai thác mỏ địch (100 = đúng code cũ: cướp = nửa kỳ). Thẻ Càn Quét vẫn = floor(Kẹo / 2).",
    src: "work/server/handlers/zz_modes.js:783 tg_num = yieldOf(t.types, t.player_lv, full, true).cards",
    warn: null,
  },
  "guild.donate_gold_cost": {
    def: 5000000, min: 0, max: 100000000, unit: "vàng / lượt",
    desc: "Vàng phải trả cho MỘT lượt quyên góp Phát triển bang loại Vàng khi bang cấp 1–6 (16/11 người dùng: 5.000.000; trước 100.000).",
    src: "work/server/guild_store.js:60-63 DONATIONS.gold.cost = 100000",
    warn: null,
  },
  "guild.donate_stone_cost": {
    def: 5000, min: 0, max: 10000000, unit: "kim cương / lượt",
    desc: "Kim cương phải trả cho MỘT lượt quyên góp Phát triển bang loại KC khi bang cấp 1–6 (16/11 người dùng: 5.000; trước 100; `stone` là tên field KC trong code).",
    src: "work/server/guild_store.js:60-63 DONATIONS.diamond.cost = 100",
    warn: null,
  },
  // 16/11 (người dùng): phí quyên góp tăng theo CẤP BANG. Cấp < 7 dùng guild.donate_*_cost ở trên; cấp 7/8/9/10
  // dùng 4 mốc dưới (cấp 10 = x2 cấp 9). Đọc mỗi lần quyên góp ⇒ đổi ở console áp ngay.
  "guild.donate_gold_cost_lv7": { def: 10000000, min: 0, max: 1000000000, unit: "vàng / lượt", desc: "Phí quyên góp Vàng khi bang cấp 7.", src: "work/server/guild_store.js donateCost", warn: null },
  "guild.donate_gold_cost_lv8": { def: 15000000, min: 0, max: 1000000000, unit: "vàng / lượt", desc: "Phí quyên góp Vàng khi bang cấp 8.", src: "work/server/guild_store.js donateCost", warn: null },
  "guild.donate_gold_cost_lv9": { def: 25000000, min: 0, max: 1000000000, unit: "vàng / lượt", desc: "Phí quyên góp Vàng khi bang cấp 9.", src: "work/server/guild_store.js donateCost", warn: null },
  "guild.donate_gold_cost_lv10": { def: 50000000, min: 0, max: 1000000000, unit: "vàng / lượt", desc: "Phí quyên góp Vàng khi bang cấp 10 (x2 cấp 9).", src: "work/server/guild_store.js donateCost", warn: null },
  "guild.donate_stone_cost_lv7": { def: 10000, min: 0, max: 10000000, unit: "kim cương / lượt", desc: "Phí quyên góp KC khi bang cấp 7.", src: "work/server/guild_store.js donateCost", warn: null },
  "guild.donate_stone_cost_lv8": { def: 15000, min: 0, max: 10000000, unit: "kim cương / lượt", desc: "Phí quyên góp KC khi bang cấp 8.", src: "work/server/guild_store.js donateCost", warn: null },
  "guild.donate_stone_cost_lv9": { def: 25000, min: 0, max: 10000000, unit: "kim cương / lượt", desc: "Phí quyên góp KC khi bang cấp 9.", src: "work/server/guild_store.js donateCost", warn: null },
  "guild.donate_stone_cost_lv10": { def: 50000, min: 0, max: 10000000, unit: "kim cương / lượt", desc: "Phí quyên góp KC khi bang cấp 10 (x2 cấp 9).", src: "work/server/guild_store.js donateCost", warn: null },
  // 16/11: kỹ năng bang (Sinh lực/Công/Thủ) cộng THẬT vào chỉ số ninja của thành viên (trước chỉ hiện chữ "+X%").
  "guild.skill_pct_per_level": { def: 1, min: 0, max: 10, unit: "% / cấp", desc: "Mỗi cấp kỹ năng bang cộng bao nhiêu %: Sinh lực → HP, Công → công vật lý + chakra, Thủ → thủ vật lý + chakra.", src: "work/server/state.js guildBonus (withFriendship)", warn: "Cộng cho mọi ninja của thành viên, cả PvE lẫn PvP (đối thủ dùng bang của chính họ)." },
  "guild.donate_gold_limit": {
    def: 5, min: 0, max: 1000, unit: "lượt / ngày",
    desc: "Số lượt quyên góp Vàng mỗi ngày (mặc định 5 = DONATIONS.gold.limit).",
    src: "work/server/guild_store.js:60-63 DONATIONS.gold.limit = 5",
    warn: null,
  },
  "guild.donate_stone_limit": {
    def: 3, min: 0, max: 1000, unit: "lượt / ngày",
    desc: "Số lượt quyên góp Kim cương mỗi ngày (mặc định 3 = DONATIONS.diamond.limit).",
    src: "work/server/guild_store.js:60-63 DONATIONS.diamond.limit = 3",
    warn: null,
  },
  // ---------- J170: 3 loại đá mới ô 4/5/6 ----------
  "gems.slot456_open_lv": {
    def: 90, min: 0, max: 200, unit: "cấp đội",
    desc: "Cấp ĐỘI mở ba ô đá 4/5/6 (Hổ Phách / Nguyệt Thạch / Tử Tinh). 90 = đầu bậc 90-109 của Đấu trường LSV (cs_arena_rank_box), không bắt người cày cấp trong bậc 70-89 chịu thiệt.",
    src: "work/server/secrets_store.js SLOT456_OPEN_LV = 90 → work/server/handlers/zzz_secrets.js WearSecret",
    warn: "Client hiển thị theo số ghim ở Config.js `GEM_SLOT456_OPEN_LV`; đổi ở đây thì bản client cũ vẫn báo 90.",
  },
  "gems.cap_crit": {
    def: 0.4, min: 0, max: 5, step: 0.01, unit: "tỉ lệ (1 = 100%)",
    desc: "Trần TỔNG tỉ lệ bạo kích (vật lý + ninjutsu) cộng từ ĐÁ; kỹ năng không bị cắt. Đá cao nhất hiện tại là 15% nên trần chỉ là van an toàn.",
    src: "work/server/secrets_store.js GEM_CAP.crit = 0.4; work/server/hero_snapshot.js gemStatPower",
    warn: "Hero/snapshot gửi gem_caps cho client và worker trận; máy cần bản cập nhật nóng J230 để áp trần DB.",
  },
  "gems.cap_dodge": {
    def: 0.4, min: 0, max: 5, step: 0.01, unit: "tỉ lệ (1 = 100%)",
    desc: "Trần TỔNG tỉ lệ né tránh cộng từ ĐÁ (SKILLEFFECT_SHANBI); kỹ năng không bị cắt.",
    src: "work/server/secrets_store.js GEM_CAP.dodge = 0.4",
    warn: "Hero/snapshot gửi gem_caps cho client và worker trận; máy cần bản cập nhật nóng J230 để áp trần DB.",
  },
  "gems.cap_vampire": {
    def: 0.3, min: 0, max: 5, step: 0.01, unit: "tỉ lệ (1 = 100%)",
    desc: "Trần TỔNG tỉ lệ hút máu cộng từ ĐÁ (SKILLEFFECT_VAMPIRE); kỹ năng không bị cắt.",
    src: "work/server/secrets_store.js GEM_CAP.vampire = 0.3",
    warn: "Hero/snapshot gửi gem_caps cho client và worker trận; máy cần bản cập nhật nóng J230 để áp trần DB.",
  },
  "gems.new_enabled": {
    def: 0, min: 0, max: 1, unit: "0/1",
    desc: "1 = bật 3 loại đá mới (khảm/ghép/hiện trong kho + gửi `gem_4..6` cho client). 0 = giấu hoàn toàn: máy chưa có bản cập nhật nóng (thiếu `Config.equip[404xx-406xx]`) không bị TypeError khi mở kho đá/xem đội địch.",
    src: "work/server/secrets_store.js NEW_ENABLED = 0 → zzz_secrets.js, state.js addSecret, hero_snapshot.js wornGems",
    warn: "Chỉ bật sau khi đã phát hành bản client có 3 loại đá; tắt lại thì đá đang khảm nằm im (không mất), không cộng chiến lực.",
  },
  "gems.tb_d4_drop": {
    def: 1, min: 0, max: 20, step: 1, unit: "viên/đợt",
    desc: "Tranh Bá độ khó 4 (Địa Ngục): số viên Hổ Phách lv1 (40401) thêm vào rương ở các đợt `apple_waves` (chỉ khi gems.new_enabled = 1). Nhân bội số VIP như mọi món rương.",
    src: "work/server/handlers/zz_modes.js ninjaWaveDrops (box_id 990002)",
  },
  // J248 — tháp thường; luật người dùng 15/11. Trần nhỏ hơn rõ rệt tháp mở rộng.
  "tower_n.milestone_pumpkin": {
    def: 2, min: 0, max: 4, step: 1, unit: "Bí đỏ / mốc",
    desc: "Lần đầu qua tầng 5/10/15/20/25/30 mỗi tuần: tự nhận Bí đỏ (10140), không cần mở rương.",
    src: "work/server/handlers/zz_modes.js towerMilestoneRewards; người dùng J248 15/11",
  },
  "tower_n.milestone_pumpkin_last": {
    def: 5, min: 0, max: 10, step: 1, unit: "Bí đỏ / tuần",
    desc: "Lần đầu qua tầng 35 mỗi tuần: số Bí đỏ (10140) tự nhận.",
    src: "work/server/handlers/zz_modes.js towerMilestoneRewards; người dùng J248 15/11",
  },
  "tower_n.milestone_key_last": {
    def: 1, min: 0, max: 2, step: 1, unit: "Chìa khóa vàng / tuần",
    desc: "Lần đầu qua tầng 35 mỗi tuần: số item 10430 tự nhận (tên thật trong config: Chìa khóa vàng).",
    src: "work/server/handlers/zz_modes.js towerMilestoneRewards; người dùng J248 15/11",
  },
  "tower_n.boss_quality_bonus": {
    def: 1, min: 0, max: 1, step: 1, unit: "phẩm",
    desc: "Tầng Thủ Lĩnh 5/10/15/20/25/30/35: phẩm cộng thêm, tối đa 7; đội cùng hero.type hợp lệ qua engine.",
    src: "work/server/handlers/zz_modes.js towerLayer; người dùng J248 15/11",
  },
  "tower_vc.pumpkin_base": {
    def: 1, min: 0, max: 1000, unit: "Bí đỏ",
    desc: "Tháp Vô Cực (độ khó 10): số Bí đỏ (item 10140) trong rương tầng 1..step. Số Bí = min(cap, base + floor((tầng-1)/step)). 0 = tắt Bí đỏ.",
    src: "work/server/handlers/zz_modes.js towerVcRows; J359",
    warn: null,
  },
  "tower_vc.pumpkin_step": {
    def: 5, min: 1, max: 1000, step: 1, unit: "tầng",
    desc: "Tháp Vô Cực: cứ mỗi bấy nhiêu tầng thì rương thêm 1 Bí đỏ.",
    src: "work/server/handlers/zz_modes.js towerVcRows; J359",
    warn: null,
  },
  "tower_vc.pumpkin_cap": {
    def: 15, min: 0, max: 100000, unit: "Bí đỏ",
    desc: "Tháp Vô Cực: trần số Bí đỏ mỗi rương tầng (chống lạm phát).",
    src: "work/server/handlers/zz_modes.js towerVcRows; J359",
    warn: null,
  },
  "tower_vc.pumpkin_mul_from": {
    def: 30, min: 0, max: 100000, step: 1, unit: "tầng",
    desc: "Tháp Vô Cực: từ tầng này số Bí đỏ mỗi rương nhân ×pumpkin_mul (ải bắt đầu khó, đa số dừng 30-40). 0 = tắt.",
    src: "work/server/handlers/zz_modes.js towerVcPumpkin; J377b người dùng 22/11",
    warn: null,
  },
  "tower_vc.pumpkin_mul": {
    def: 2, min: 0, max: 100, step: 0.1, unit: "lần",
    desc: "Tháp Vô Cực: hệ số nhân Bí đỏ từ tầng pumpkin_mul_from (làm tròn). 1 = không nhân.",
    src: "work/server/handlers/zz_modes.js towerVcPumpkin; J377b",
    warn: null,
  },
  "tower_vc.reward_step": {
    def: 10, min: 1, max: 1000, step: 1, unit: "tầng",
    desc: "Tháp Vô Cực: cứ mỗi bấy nhiêu tầng quà rương (vàng + vật phẩm, KHÔNG gồm KC) tăng một bậc.",
    src: "work/server/handlers/zz_modes.js towerVcMul; J377",
    warn: null,
  },
  "tower_vc.reward_grow": {
    def: 0.25, min: 0, max: 10, step: 0.05, unit: "lần / bậc",
    desc: "Tháp Vô Cực: mỗi bậc tầng cộng thêm bấy nhiêu lần quà gốc (0.25 = +25%). 0 = quà như config gốc.",
    src: "work/server/handlers/zz_modes.js towerVcMul; J377",
    warn: null,
  },
  "tower_vc.reward_cap": {
    def: 3, min: 1, max: 100, step: 0.1, unit: "lần",
    desc: "Tháp Vô Cực: trần hệ số quà rương (vàng + vật phẩm).",
    src: "work/server/handlers/zz_modes.js towerVcMul; J377",
    warn: null,
  },
  "tower_vc.key_from": {
    def: 30, min: 0, max: 100000, step: 1, unit: "tầng",
    desc: "Tháp Vô Cực: từ tầng này rương có Chìa bạc (item 10420). 0 = tắt.",
    src: "work/server/handlers/zz_modes.js towerVcKeys; J377 người dùng 22/11",
    warn: null,
  },
  "tower_vc.key_base": {
    def: 1, min: 0, max: 100, step: 1, unit: "Chìa bạc",
    desc: "Tháp Vô Cực: số Chìa bạc ở tầng key_from. Số chìa = min(cap, base + floor((tầng-from)/step)).",
    src: "work/server/handlers/zz_modes.js towerVcKeys; J377",
    warn: null,
  },
  "tower_vc.key_step": {
    def: 20, min: 1, max: 1000, step: 1, unit: "tầng",
    desc: "Tháp Vô Cực: cứ mỗi bấy nhiêu tầng (tính từ key_from) thêm 1 Chìa bạc.",
    src: "work/server/handlers/zz_modes.js towerVcKeys; J377",
    warn: null,
  },
  "tower_vc.key_cap": {
    def: 5, min: 0, max: 100, step: 1, unit: "Chìa bạc",
    desc: "Tháp Vô Cực: trần Chìa bạc mỗi rương tầng.",
    src: "work/server/handlers/zz_modes.js towerVcKeys; J377",
    warn: null,
  },
  "tower_ex.pumpkin": {
    def: 5, min: 0, max: 100000, unit: "Bí đỏ / ải",
    desc: "Số Bí đỏ (item 10140) trong rương MỖI ải của Tháp mở rộng (độ khó 11-14); ải chưa có dòng Bí thì thêm. 0 = bỏ Bí đỏ khỏi rương.",
    src: "work/server/handlers/zz_modes.js towerExRows; luật người dùng 13/11",
    warn: null,
  },
  "tower_vc.refresh_kc": {
    def: 800, min: 0, max: 1000000, step: 100, unit: "Kim cương / lần",
    desc: "Tháp Vô Cực (tháp 10, goods2 17001): mỗi tháng lượt làm mới 1 MIỄN PHÍ, lượt 2 tốn số KC này; hết 2 lượt thì chờ tháng sau (không cộng dồn).",
    src: "J452 luật bản gốc Ninja Rebirth (người dùng 30/11); work/server/tower_refresh.js limitOf/priceOf",
    warn: null,
  },
  "tower_ex.refresh_kc": {
    def: 5000, min: 0, max: 1000000, step: 100, unit: "Kim cương / lần",
    desc: "Giá MỘT lần làm mới tháp của Tháp mở rộng (độ khó 11-14, goods2 19001-19004). Tháp Vô Cực (tháp 10, 17001) vẫn miễn phí. Thiếu kim cương ⇒ từ chối, KHÔNG mất lượt tháng.",
    src: "work/client/src/mainCtrl/RuleText.js:137 (Tháp mở rộng chỉ làm mới bằng kim cương, không có lượt làm mới miễn phí); người dùng 19/11",
    warn: null,
  },
  "tower_ex.silver_key": {
    def: 10, min: 0, max: 100000, unit: "Chìa bạc / ải",
    desc: "Số Chìa bạc (item 10420) ở các ải Tháp mở rộng (11-14) vốn đã có Chìa bạc (không thêm vào ải không có). 0 = giữ số gốc trong config.",
    src: "work/server/handlers/zz_modes.js towerExRows; luật người dùng 13/11",
    warn: null,
  },
  "tower_ex.gold_mul": {
    def: 1, min: 0, max: 1000, step: 0.1, unit: "lần",
    desc: "Nhân VÀNG (box_drop type 4) trong rương mỗi ải Tháp mở rộng (11-14). 1 = số gốc.",
    src: "work/server/state.js grant() case 4 → towerExRows",
    warn: null,
  },
  "tower_ex.stone_mul": {
    def: 1, min: 0, max: 1000, step: 0.1, unit: "lần",
    desc: "Nhân KIM CƯƠNG (box_drop type 5) trong rương mỗi ải Tháp mở rộng (11-14). 1 = số gốc.",
    src: "work/server/state.js grant() case 5 → towerExRows",
    warn: null,
  },
  "tower_ex.fight_sec": {
    def: 100, min: 10, max: 600, unit: "giây",
    desc: "Thời gian tối đa mỗi trận Tháp mở rộng (11-14); trận thường/Tháp vô cực vẫn 90 giây (BATTLELASTTIME).",
    src: "work/client/src/modules/battle/BattleManager.js:9 BATTLELASTTIME=90000",
    warn: "Client cũ không đọc fight_ms nên vẫn kết thúc trận sau 90 giây.",
  },
  "gems.tb_d5_drop": {
    def: 2, min: 0, max: 20, step: 1, unit: "viên/đợt",
    desc: "Tranh Bá độ khó 5 (Ác Mộng): số viên Hổ Phách lv1 (40401) thêm vào rương ở các đợt `apple_waves` (chỉ khi gems.new_enabled = 1). Nhân bội số VIP.",
    src: "work/server/handlers/zz_modes.js ninjaWaveDrops (box_id 990002)",
  },
  // ---- T182: Thuê lính guild (Trại lính) — giá trị theo LỰC CHIẾN ninja lúc phái ----
  // Hiệu chỉnh (13/11): lực chiến = hero_snapshot.power (cùng hàm BXH). Nguồn vàng/ngày đo từ ConfigData:
  // thể lực/ngày ≈ init_sp + 4320 (20 s/điểm) ≈ 4.5k; chương khó 1 cao nhất mở ở cấp 50/80/100 tốn 8/10/12 thể lực
  // và rơi 1600/2080/2650 vàng/trận ⇒ vàng kiếm từ màn chính ≈ 0.90M/0.94M/1.0M mỗi ngày. Ninja top có trang bị
  // ≈ 60k (cấp 50) … 200k (cấp 100) lực chiến; 0.04 vàng/giờ/lực chiến ⇒ phái 24h ≈ 58k..192k ≈ 6%..19% (TB ~10%)
  // vàng màn chính/ngày cùng cấp. Trần = 10 × lực chiến (≈ 10 ngày), giá thuê = 1 × lực chiến.
  "hire.income_per_power": {
    def: 0.04, min: 0, max: 100, step: 0.005, unit: "vàng/giờ/lực chiến",
    desc: "Trại lính: thu nhập vàng mỗi giờ của một lính đang phái = lực chiến lúc phái × hệ số này (làm tròn xuống).",
    src: "work/server/guild_store.js HIRE.incomePerHour; hiệu chỉnh ghi ở chú thích khối hire.*",
    warn: null,
  },
  "hire.cap_per_power": {
    def: 10, min: 0, max: 10000, step: 0.5, unit: "vàng/lực chiến",
    desc: "Trại lính: trần vàng tích (khai thác + tiền thuê) của một lính = lực chiến × hệ số này; đầy thì ngừng tích đến khi gọi lính về.",
    src: "work/server/guild_store.js HIRE.maxGold",
    warn: null,
  },
  "hire.cost_per_power": {
    def: 1, min: 0, max: 10000, step: 0.05, unit: "vàng/lực chiến",
    desc: "Trại lính: giá một lượt thuê lính (người thuê trả, vào tiền công chủ lính) = lực chiến × hệ số này, tối thiểu 1 vàng.",
    src: "work/server/guild_store.js HIRE.costGold",
    warn: null,
  },
  "hire.min_power_ratio": {
    def: 0.6, min: 0, max: 5, step: 0.05, unit: "lần",
    desc: "Trại lính: chỉ cho thuê ninja có lực chiến >= hệ số này × trung bình lực chiến 5 ninja mạnh nhất của chủ (chặn lính rác). 0 = không chặn.",
    src: "work/server/handlers/zzz_guild_hires.js SetHire; guild_store.js hireMinPower",
    warn: "Client cũ chỉ vẽ xám 'Quá yếu' theo hệ số mặc định; server vẫn từ chối đúng giá trị này.",
  },
  "hire.point_per_hire": {
    def: 30, min: 0, max: 100000, unit: "điểm",
    desc: "Trại lính: điểm cống hiến (group_point) chủ lính nhận mỗi lần một thành viên KHÁC thuê (mỗi người thuê tính 1 lần/ngày/lính).",
    src: "work/server/guild_store.js payHire",
    warn: null,
  },
  "hire.point_day_cap": {
    def: 300, min: 0, max: 1000000, unit: "điểm/ngày",
    desc: "Trại lính: trần điểm cống hiến một chủ lính nhận từ việc cho thuê mỗi ngày (reset 00:00 giờ VN).",
    src: "work/server/guild_store.js payHire",
    warn: null,
  },
  // ---------- T183a: Boss Guild ----------
  "guild_boss.open_guild_lv": {
    def: 2, min: 1, max: 50, unit: "cấp bang",
    desc: "Boss Guild: cấp bang tối thiểu để mở Boss Guild.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.daily_fights": {
    def: 3, min: 0, max: 50, unit: "lượt/ngày",
    desc: "Boss Guild: số lượt đánh mỗi người mỗi ngày (reset 00:00 giờ VN). Mỗi ninja chỉ đánh 1 lần/ngày.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.max_hires": {
    def: 1, min: 0, max: 1, unit: "lính/trận",
    desc: "Boss Guild: số lính thuê của bang được mượn mỗi trận (trả vàng cho chủ lính như thuê thường; 0 = tắt thuê lính).",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.armor_step": {
    def: 0.02, min: 0, max: 1, step: 0.005, unit: "/người",
    desc: "Boss Guild: mỗi thành viên KHÁC NHAU đã đánh trong ngày cộng thêm bấy nhiêu sát thương cho cả bang (0.02 = +2%).",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.armor_cap": {
    def: 0.3, min: 0, max: 5, step: 0.01, unit: "tối đa",
    desc: "Boss Guild: trần cộng dồn Phá giáp (0.30 = +30%, đạt ở 15 người).",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.rally_min": {
    def: 60, min: 1, max: 1440, unit: "phút",
    desc: "Boss Guild: thời gian một lần Hiệu triệu (Chủ/Phó bấm 1 lần/ngày/bang; từ bậc rally_hi_tier: rally_hi_daily lần, J475) có hiệu lực.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.rally_hi_tier": {
    def: 10, min: 1, max: 999, unit: "bậc",
    desc: "Boss Guild (J475): boss đang ở bậc này trở lên thì bang được Hiệu triệu rally_hi_daily lần/ngày (thấp hơn: 1 lần/ngày).",
    src: "work/server/guild_boss.js rallyState (J475)",
    warn: null,
  },
  "guild_boss.rally_hi_daily": {
    def: 2, min: 1, max: 10, unit: "lần/ngày",
    desc: "Boss Guild (J475): số lần Hiệu triệu mỗi ngày khi boss từ bậc rally_hi_tier (1 = như cũ).",
    src: "work/server/guild_boss.js rallyState (J475)",
    warn: null,
  },
  "guild_boss.rally_gap_h": {
    def: 4, min: 0, max: 24, step: 0.5, unit: "giờ",
    desc: "Boss Guild (J475): lần Hiệu triệu sau phải cách lúc BẮT ĐẦU lần trước ít nhất bấy nhiêu giờ (và lần trước phải hết hiệu lực).",
    src: "work/server/guild_boss.js rallyState (J475)",
    warn: null,
  },
  "guild_boss.rally_bonus": {
    def: 0.2, min: 0, max: 5, step: 0.01, unit: "cộng thêm",
    desc: "Boss Guild: sát thương cộng thêm khi Hiệu triệu đang mở (0.20 = +20%).",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "lb_reward.cycle": {
    def: 7, min: 1, max: 30, unit: "ngày",
    desc: "Chu kỳ chốt quà top 1 BXH Nạp / Lực chiến (khung + avatar động). 7 = hằng tuần, chốt 00:00 UTC+7 thứ Hai; 1 = hằng ngày 00:00.",
    src: "work/server/lb_reward.js (T185, yêu cầu chủ game 14/11)",
    warn: "Chữ trong toast khung khoá của client đọc chu kỳ từ attr.lb_cycle (cập nhật ở lần tick sau).",
  },
  "lb_reward.pow_arena_top": {
    def: 50, min: 1, max: 10000, unit: "hạng",
    desc: "BXH Lực chiến chỉ ghi danh (hiện + nhận quà hạng) nhân vật đang ở top N của MỘT TRONG BA bảng cùng server: Đấu trường, Đấu Trường Giới Hạn (kỳ hiện tại), Lôi Đài (J448L 30/11).",
    src: "work/server/leaderboard.js powerSql (J449, người dùng 30/11)",
  },
  "guild_boss.hp_base": {
    def: 6800000, min: 1, max: 1000000000000000, unit: "máu",
    desc: "Boss Guild: máu bậc 1. J202 đo trên ĐỘI HÌNH NGƯỜI CHƠI THẬT (14/11, 10 người thật lấy từ realcopy, ẩn danh; engine thật, 3 seed/ô, work/tools/sim/real_gboss.js — bảng ở docs/game_spec/boss_guild.md §1): guild thường (5 người giữa + 1 top) hạ bậc 1 trong 1,5 ngày, bậc 2 trong 2,3 ngày; guild top (5 top + 5 giữa) hạ bậc 3-4 trong 1,8-3,1 ngày; bậc 6+ (Lục Đạo/Thức Tỉnh) mỗi bậc ≥ 8 ngày. Trận mạnh nhất 616k < 25% máu bậc 1. Máu bậc k = hp_base × hp_mul^(k-1). J384: đo lại trên người chơi 23/11 (mạnh 2–5× bản 14/11) ⇒ máu bậc 1 = 6,8tr (guild nhỏ vẫn hạ được), hp_mul 1,76 (xem j384_result.json). Đổi chỉ áp cho bậc bắt đầu SAU đó (bậc đang đánh giữ máu cũ).",
    src: "work/server/guild_boss.js + work/tools/sim/real_gboss.js + work/docs/game_spec/boss_guild.md §1 (J202)",
    warn: null,
  },
  "guild_boss.hp_mul": {
    def: 1.76, min: 1, max: 10, step: 0.01, unit: "lần/bậc",
    desc: "Boss Guild (J384): hệ số máu mỗi bậc, ÁP CHO MỌI BẬC (máu bậc k = hp_base × hp_mul^(k-1), kể cả bậc > 10). Giá trị đo trên người chơi THẬT 23/11 (realcopy_1123, work/tools/sim/j384_fit.js).",
    src: "work/server/guild_boss.js + work/tools/sim/j384_fit.js + work/docs/game_spec/boss_guild.md (J384)",
    warn: null,
  },
  "guild_boss.hp_mul_after9": {
    def: 1, min: 1, max: 10, step: 0.05, unit: "lần/bậc",
    desc: "Boss Guild: KHÔNG CÒN DÙNG từ J384 (máu dùng một hệ số hp_mul cho mọi bậc). Giữ khoá để client/bản ghi cũ đọc không lỗi.",
    src: "work/server/guild_boss.js (J384)",
    warn: null,
  },
  "guild_boss.atk_base": {
    def: 4000, min: 1, max: 100000000, unit: "điểm",
    desc: "Boss Guild (J384): công vật lý = công phép (mp) của boss bậc 1; bậc k = atk_base × (1+boss_def_step)^(k-1) — TĂNG ĐỀU cùng hệ số với phòng thủ, mọi bậc. Công đủ cao thì từ bậc 5 boss đánh trả, ninja đội top chết ≥ 1 mỗi trận.",
    src: "work/server/guild_boss.js teamFor + work/tools/sim/j384_fit.js (J384)",
    warn: "Tăng ⇒ boss đánh trả đau hơn, ninja chết sớm làm sát thương/trận giảm (ngày hạ bậc dài ra).",
  },
  "guild_boss.boss_def": {
    def: 300, min: 0, max: 1000000, unit: "điểm",
    desc: "Boss Guild: phòng thủ VẬT LÝ và PHÉP của boss bậc 1 (bằng nhau, J195). J384: bậc k = boss_def × (1+boss_def_step)^(k-1), mọi bậc. Thay def/mp_def của Vĩ thú trong engine (def gốc ~1e5 làm một hệ gần như vô sát thương).",
    src: "work/server/guild_boss.js teamFor + work/tools/sim/j384_fit.js (J384)",
    warn: "Tăng ⇒ boss trâu hơn với CẢ HAI hệ; giảm ⇒ đội nấc thấp phá bậc cao nhanh hơn.",
  },
  "guild_boss.boss_def_step": {
    def: 0.5, min: 0, max: 2, step: 0.01, unit: "lần/bậc",
    desc: "Boss Guild (J384): hệ số tăng ĐỀU mỗi bậc của công, phép, phòng thủ, phòng thủ phép (g = 1 + step; bậc k = gốc × g^(k-1), mọi bậc). Máu tăng nhanh hơn: hp_mul ≥ g.",
    src: "work/server/guild_boss.js teamFor + work/tools/sim/j384_fit.js (J384)",
    warn: null,
  },
  "guild_boss.spill_on": {
    def: 1, min: 0, max: 1, step: 1, unit: "0/1",
    desc: "Boss Guild (J306): 1 = sát thương dư của đòn kết liễu TRÀN sang bậc mới (ghi vào đóng góp bậc mới, bậc mới còn ≥ 1 máu nên một trận không hạ 2 bậc); 0 = phần dư bỏ.",
    src: "work/server/shared_boss.js hit + J306",
    warn: null,
  },
  "guild_boss.full_share": {
    def: 0.01, min: 0.0001, max: 1, step: 0.0001, unit: "tỉ lệ máu bậc",
    desc: "Boss Guild (J306): đóng góp (sát thương của người / máu tối đa bậc) từ mức này trở lên nhận quà thành viên ĐỦ; thấp hơn thì mỗi ô quà × (đóng góp / mức này), làm tròn xuống. Cũng là mức tối thiểu để nhận quà kết liễu.",
    src: "work/server/guild_boss.js onKill + J306",
    warn: null,
  },
  "guild_boss.killer_bonus_share": {
    def: 0.1, min: 0, max: 1, step: 0.01, unit: "tỉ lệ máu bậc",
    desc: "Boss Guild (T302): người kết liễu có đóng góp (sát thương của người / máu tối đa bậc) từ mức này trở lên nhận THÊM quà kết liễu lớn (cột 'Kết liễu lớn' trong bảng quà). Thấp hơn chỉ nhận quà kết liễu nhỏ (chống người yếu canh đòn cuối). 0 = ai kết liễu cũng nhận.",
    src: "work/server/guild_boss.js onKill + T302",
    warn: null,
  },
  "guild_boss.min_gold_share": {
    def: 0.1, min: 0, max: 1, step: 0.01, unit: "tỉ lệ",
    desc: "Boss Guild (J306): người đã đánh mà đóng góp rất nhỏ vẫn nhận ít nhất bấy nhiêu phần VÀNG của quà thành viên.",
    src: "work/server/guild_boss.js onKill + J306",
    warn: null,
  },
  "guild_boss.join_hours": {
    def: 24, min: 0, max: 720, step: 0.001, unit: "giờ",
    desc: "Boss Guild: phải ở trong bang ít nhất bấy nhiêu giờ mới nhận quà hạ boss (chống nhảy bang ăn quà); vẫn đánh được.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.retreat_tiers": {
    def: 2, min: 0, max: 20, unit: "bậc",
    desc: "Boss Guild: sang tuần mới (thứ Hai 00:00) boss lùi bấy nhiêu bậc so với bậc cao nhất tuần trước (tối thiểu bậc 1).",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.fight_gold": {
    def: 200000, min: 0, max: 100000000, unit: "vàng/trận",
    desc: "Boss Guild: vàng mỗi trận.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.fight_gold_day_cap": {
    def: 600000, min: 0, max: 1000000000, unit: "vàng/ngày",
    desc: "Boss Guild: trần vàng nhận từ trận mỗi người mỗi ngày.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.point_base": {
    def: 50, min: 0, max: 100000, unit: "điểm",
    desc: "Boss Guild: điểm cống hiến (group_point) cơ bản mỗi trận.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_war.not_match_gold": {
    def: 500000, min: 0, max: 100000000, unit: "vàng",
    desc: "Guild chiến: vàng bồi thường mỗi thành viên khi bang không ghép được đối thủ (thư type 12).",
    src: "work/server/guild_store.js syncWar (J237)",
    warn: null,
  },
  "guild_war.not_match_point": {
    def: 300, min: 0, max: 100000, unit: "điểm",
    desc: "Guild chiến: điểm cống hiến (group_point) bồi thường mỗi thành viên khi bang không ghép được đối thủ.",
    src: "work/server/guild_store.js syncWar (J237)",
    warn: null,
  },
  "guild_boss.dmg_per_point": {
    def: 20000, min: 1, max: 1000000000000, unit: "sát thương/điểm",
    desc: "Boss Guild: mỗi bấy nhiêu sát thương gây ra cộng thêm 1 điểm cống hiến cho trận đó.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.point_fight_cap": {
    def: 150, min: 0, max: 100000, unit: "điểm/trận",
    desc: "Boss Guild: trần điểm cống hiến một trận.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },
  "guild_boss.point_day_cap": {
    def: 450, min: 0, max: 1000000, unit: "điểm/ngày",
    desc: "Boss Guild: trần điểm cống hiến Boss Guild mỗi người mỗi ngày.",
    src: "work/server/guild_boss.js + work/docs/game_spec/boss_guild.md (T183a)",
    warn: null,
  },

  // ===== T279a — Hợp Kích "Huyết Nguyệt Thảo Phạt" (work/server/coboss.js) ======================
  // Nguồn số: work/tools/reports/T279_coboss_design.md §3. Bảng dưới đây CHỈ nhận số (xem `clamp()`):
  //   · `coboss.rank_close` của thiết kế là chuỗi "CN 22:00" ⇒ tách thành rank_close_dow (7 = CN, theo
  //     `Date.getDay()` với 0 = CN nên 7 được quy về 0) + rank_close_hour.
  //   · `coboss.diff_hp` / `coboss.diff_atk` là MẢNG 4 độ khó ⇒ tách thành diff_hp_1..4 / diff_atk_1..4.
  //   · `coboss.week_heroes` (6-9 ninja) và `coboss.boss_rotation` (dãy boss) là danh sách id cấu hình
  //     ⇒ là HẰNG SỐ trong coboss.js (kèm nguồn ConfigData), xoay theo tuần; không đổi được từ console.
  "coboss.enabled": {
    // Chạy thật = 0. Bộ test (MOCK_TEST=1) mặc định mở để các test coboss cũ chạy; test cổng dùng COBOSS_GATE_TEST=1.
    def: (process.env.MOCK_TEST === "1" && process.env.COBOSS_GATE_TEST !== "1") ? 1 : 0, min: 0, max: 1, unit: "0/1",
    desc: "Hợp Kích: CÔNG TẮC phát hành (0 = đóng: server từ chối mọi lệnh CoBoss*, CoBossInfo báo closed, client ẩn lối vào làng; 1 = mở). Mặc định 0 tới khi người dùng cho mở.",
    src: "J324 — cổng phát hành Huyết Nguyệt",
    warn: null,
  },
  "coboss.open_lv": {
    def: 40, min: 1, max: 999, unit: "cấp",
    desc: "Hợp Kích: cấp nhân vật tối thiểu để mở tính năng.",
    src: "work/tools/reports/T279_coboss_design.md §3 (open_lv)",
    warn: null,
  },
  "coboss.room_size": {
    def: 5, min: 1, max: 5, unit: "người/phòng",
    desc: "Hợp Kích: số người tối đa một phòng.",
    src: "work/tools/reports/T279_coboss_design.md §3 (room_size)",
    warn: null,
  },
  "coboss.slots": {
    def: 5, min: 1, max: 5, unit: "ninja/phòng",
    desc: "Hợp Kích: TRẦN tổng số ô ninja của cả phòng. Ô là THEO NGƯỜI (mỗi người `per_member_slots` ô); tổng vượt trần thì người vào sau bị cắt ô — KHÔNG chia lại.",
    // Trần 5 = giới hạn THẬT của engine: BattleManager.js:706-716 chỉ có 5 toạ độ mỗi bên (xem đầu coboss.js).
    src: "J356b — Raid Odyssey/Shinobi: ô theo NGƯỜI (odyssey_raid.js:184,227 · shinobi_raid.js:256,284,302) + work/server/battle/vendor/src/modules/battle/BattleManager.js:706-716",
    warn: "quá 5 ô/bên: engine không có toạ độ thứ 6, trận sẽ lỗi",
  },
  "coboss.per_member_slots": {
    def: 1, min: 1, max: 5, unit: "ninja/người", step: 1,
    desc: "Hợp Kích: số ô ninja MỖI NGƯỜI được mang (kiểu Raid: mỗi người 1 ninja). Tổng cả phòng ≤ trần `slots`; vượt thì cắt người sau.",
    src: "J356b — Raid gốc Odyssey + Shinobi: phòng tối đa 5, MỖI NGƯỜI ĐÚNG 1 ninja (odyssey_raid.js:184,227 · shinobi_raid.js:256,284,302)",
    warn: null,
  },
  "coboss.daily_reward": {
    def: 3, min: 0, max: 50, unit: "chìa sắt/ngày",
    desc: "Hợp Kích: số CHÌA SẮT miễn phí mỗi ngày (cấp 1 lần khi mở Huyết Nguyệt, reset 05:00).",
    src: "work/tools/reports/T279_coboss_design.md §3 (daily_reward) + J279d mô hình Odyssey/Shinobi",
    warn: null,
  },
  "coboss.reward_factor_1": {
    def: 1, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 1 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_factor_2": {
    def: 2, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 2 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_factor_3": {
    def: 3, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 3 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_factor_4": {
    def: 4, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 4 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_factor_5": {
    def: 5, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 5 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_factor_6": {
    def: 6.5, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 6 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_factor_7": {
    def: 8, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 7 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_factor_8": {
    def: 10, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 8 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_factor_9": {
    def: 12.5, min: 0.1, max: 100, unit: "×", step: 0.1,
    desc: "Huyết Nguyệt: hệ số quà gốc (vàng, KC, Hoa Hồng) khi thắng độ khó 9 = quà gốc × hệ số này (thay cho × độ khó tuyến tính).",
    src: "J414 — người dùng 25/11: quà tăng theo mức, mức 9 gấp ~12 lần mức 1; chìa vàng 1/1/2/2/3/3/4 từ mức 3.",
    warn: null,
  },
  "coboss.reward_daily_cap": {
    def: 25, min: 0, max: 50, unit: "trận thắng/ngày",
    desc: "Huyết Nguyệt: TRẦN số trận THẮNG NHẬN THƯỞNG mỗi người mỗi ngày (cả lượt free lẫn chìa túi; trận thua không tính, vẫn tốn chìa). Hết trần vẫn vào được chế độ Trợ giúp (không quà); chìa trong túi giữ nguyên.",
    src: "J414 — log server thật 22–24/11: cày 20–32 trận thắng/ngày ⇒ trần 5; prod nâng 15 (admin); J431 (29/11, người dùng chốt) 25 — chìa sắt (3 free/ngày + túi) vẫn là giới hạn thật.",
    warn: null,
  },
  // J431 — ĐÁNH ĐƠN (server ít người, đánh đêm một mình): chủ phòng chọn khi lập phòng.
  "coboss.solo_max_diff": {
    def: 5, min: 0, max: 9, unit: "mức",
    desc: "Huyết Nguyệt: Đánh Đơn mở ở mức 1..N (0 = tắt). Phòng đánh đơn KHOÁ (không vào/ghép/mời), 1 người.",
    src: "J431 — prod 22–29/11: người mạnh nhất 1 ninja gánh 90–106% máu boss mức 1–3, 54–73% mức 4–5 ⇒ 3 ninja thắng được tới mức 5; mức 6+ để dành cho đội.",
    warn: null,
  },
  // J436 — LIÊN SERVER: một kho phòng chung mọi server (người chơi 29/11: S2 5 người cấp ≥40 mà 4 ngày chỉ 1 trận).
  "coboss.lsv": {
    def: 1, min: 0, max: 1, unit: "bật/tắt",
    desc: "Huyết Nguyệt: 1 = phòng LIÊN SERVER (thấy/vào/ghép nhanh phòng mọi server, nút mời Liên SV); 0 = chỉ phòng server mình. Quà/chìa/trần không đổi; điểm BXH cộng về server nhà, BXH + quà BXH vẫn riêng từng server.",
    src: "J436 — prod 26–29/11 (log [coboss] tran): S1 82 trận/9 người, S2 1 trận (5 người cấp ≥40 hoạt động), S3 0 trận (1 người).",
    warn: null,
  },
  "coboss.solo_slots": {
    def: 3, min: 1, max: 5, unit: "ninja",
    desc: "Huyết Nguyệt: số ninja người Đánh Đơn được mang (đội thường mỗi người 1 ninja).",
    src: "J431 — mức 3–4 đội tối thiểu 3 người × 1 ninja = 3 ninja ⇒ Đánh Đơn 3 ninja ngang sức đội nhỏ nhất.",
    warn: null,
  },
  "coboss.solo_hp_cap": {
    def: 35, min: 0, max: 1000, unit: "×máu", step: 0.1,
    desc: "Đánh Đơn: hệ số máu boss = min(diff_hp của mức, trần này). 0 = không trần. Giữ Đánh Đơn mức 5 như trước J484 (×35) khi máu phòng đội mức 5 tăng lên ×230.",
    src: "J484 — sim 186 trận Đánh Đơn mức 5 thật: ×230 chỉ thắng 28% (trước 100%)",
    warn: null,
  },
  "coboss.solo_reward_pct": {
    def: 60, min: 0, max: 100, unit: "%",
    desc: "Huyết Nguyệt: quà Đánh Đơn = % này × quà thắng thường (vàng, KC, Hoa Hồng, Chìa bạc — tối thiểu 1 Chìa bạc/Hoa Hồng); KHÔNG Chìa vàng, không thưởng đội/đủ phòng; điểm BXH × cùng %.",
    src: "J431 — người dùng: quà đánh đơn ít hơn đội ≥2 người nhưng vẫn có Chìa bạc + Hoa Hồng, không quá ít. Đội 2 người = ×1.15 (team_bonus 15% prod) ⇒ đơn 0.6 ≈ một nửa.",
    warn: null,
  },
  "coboss.key_cost": {
    def: 1, min: 1, max: 5000, unit: "chìa sắt/lượt",
    desc: "Hợp Kích: số Chìa sắt (item 10410) tiêu mỗi lượt NHẬN THƯỞNG. Hết chìa ⇒ vẫn vào được chế độ Trợ giúp (miễn phí).",
    src: "J279d — Odyssey/Shinobi: 1 Chìa khóa sắt/lượt, không giới hạn lượt/ngày",
    warn: null,
  },
  "coboss.key_help_every": {
    def: 3, min: 1, max: 50, unit: "lượt trợ giúp/chìa",
    desc: "Hợp Kích: cứ N lượt TRỢ GIÚP thì nhận thêm 1 Chìa sắt (trợ giúp tối đa help_daily/ngày ⇒ tự giới hạn).",
    src: "J279d — thưởng công giúp đỡ (giữ phòng đông, khác 2 bản kia)",
    warn: null,
  },
  "coboss.key_first_clear": {
    def: 1, min: 0, max: 10, unit: "chìa sắt",
    desc: "Hợp Kích: thưởng thêm Chìa sắt khi THẮNG LẦN ĐẦU mỗi độ khó.",
    src: "J279d — khuyến khích leo độ khó",
    warn: null,
  },
  "coboss.help_daily": {
    def: 10, min: 0, max: 200, unit: "lượt/ngày",
    desc: "Hợp Kích: số lượt TRỢ GIÚP mỗi ngày (đánh khi hết chìa sắt, thưởng nhỏ cố định).",
    src: "work/tools/reports/T279_coboss_design.md §3 (help_daily)",
    warn: null,
  },
  "coboss.help_reward_gold": {
    def: 200000, min: 0, max: 100000000, unit: "vàng/lượt",
    desc: "Hợp Kích: vàng mỗi lượt trợ giúp.",
    src: "work/tools/reports/T279_coboss_design.md §3 (help_reward_*)",
    warn: null,
  },
  "coboss.help_reward_stone": {
    def: 20, min: 0, max: 100000, unit: "kim cương/lượt",
    desc: "Hợp Kích: kim cương mỗi lượt trợ giúp.",
    src: "work/tools/reports/T279_coboss_design.md §3 (help_reward_*)",
    warn: null,
  },
  "coboss.help_reward_rose": {
    def: 1, min: 0, max: 10000, unit: "Hoa Hồng/lượt",
    desc: "Hợp Kích: Hoa Hồng (10120) mỗi lượt trợ giúp.",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.loss_free": {
    def: process.env.COBOSS_LOSS_FREE === "0" ? 0 : 1, min: 0, max: 1, unit: "bật/tắt", step: 1,   // test luật thua cũ (20% quà, mất chìa) đặt COBOSS_LOSS_FREE=0
    desc: "Huyết Nguyệt: 1 = THUA chế độ thưởng không mất lượt/Chìa sắt (hoàn như góp quá ít); không có quà thua theo % máu, còn lượt Trợ giúp thì tính là 1 lượt trợ giúp. 0 = luật cũ (thua tốn chìa, quà thua loss_pct × % máu).",
    src: "J492 — người dùng 06/12: \"chỉnh cho thua không bị trừ chìa luôn\"",
    warn: null,
  },
  "coboss.diff_hp_1": {
    def: 10, min: 0.1, max: 1000, unit: "×máu", step: 0.1,
    desc: "Hợp Kích: hệ số máu boss độ khó 1.",
    src: "work/tools/reports/T279_coboss_design.md §3 (diff_hp [1, 2, 3.5, 6])",
    warn: null,
  },
  "coboss.diff_hp_2": {
    def: 11, min: 0.1, max: 1000, unit: "×máu", step: 0.1,
    desc: "Hợp Kích: hệ số máu boss độ khó 2.",
    src: "work/tools/reports/T279_coboss_design.md §3 (diff_hp [1, 2, 3.5, 6])",
    warn: null,
  },
  "coboss.diff_hp_3": {
    def: 13, min: 0.1, max: 1000, unit: "×máu", step: 0.1,
    desc: "Hợp Kích: hệ số máu boss độ khó 3.",
    src: "work/tools/reports/T279_coboss_design.md §3 (diff_hp [1, 2, 3.5, 6])",
    warn: null,
  },
  "coboss.diff_hp_4": {
    def: 30, min: 0.1, max: 1000, unit: "×máu", step: 0.1,
    desc: "Hợp Kích: hệ số máu boss độ khó 4.",
    src: "work/tools/reports/T279_coboss_design.md §3 (diff_hp [1, 2, 3.5, 6])",
    warn: null,
  },
  "coboss.diff_hp_5": {
    def: 230, min: 0.1, max: 1000, unit: "×máu", step: 0.1,
    desc: "Hợp Kích: hệ số máu boss độ khó 5.",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.diff_hp_6": {
    def: 200, min: 0.1, max: 1000, unit: "×máu", step: 0.1,   // J484 06/12 (người dùng chốt): CHO TRÙNG NINJA + cân theo trận thật prod ⇒ mức 5 85% · 6 80% · 7 60% · 8 40% · 9 30%
    // J492 06/12 người dùng: phòng thiếu 2 người mạnh vẫn phải ăn mức 6, mức tăng dần đều ⇒ đo tools/sim/j492/cb_cal.js trên 5 đội snap prod 06/12 (trước: hp 600/460/455/430, công 14/2.6/2.1/2.5).
    desc: "Hợp Kích: hệ số máu boss độ khó 6.",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.diff_hp_7": {
    def: 240, min: 0.1, max: 1000, unit: "×máu", step: 0.1,
    // J492 06/12 người dùng: phòng thiếu 2 người mạnh vẫn phải ăn mức 6, mức tăng dần đều ⇒ đo tools/sim/j492/cb_cal.js trên 5 đội snap prod 06/12 (trước: hp 600/460/455/430, công 14/2.6/2.1/2.5).
    desc: "Hợp Kích: hệ số máu boss độ khó 7.",
    src: "J402 — người dùng 24/11: sv1 mức 8 thắng 17/19 (~60 s, có người ninja mới vẫn ăn 8 chìa vàng). Đo tools/sim/j402_cob.js trên phòng THẬT prod 24/11 (đội chép chỉ đọc, chỉ số ×1.35 = khớp prod + biên): mức 8 330/17 ⇒ phòng top 5 sv1 ~21%, phòng có người yếu 0%; mức 7 300/16 ⇒ ~40–50% / ~20%",
    // J414 25/11: Vĩ thú miễn khống chế từ mức 7 ⇒ cân lại bằng j402_cob.js --boost 1.35 --rooms real (đích 70/50/30%, trận 70-90 s); trước: hp 250/280/305, công 14/14.5/15.
    warn: null,
  },
  "coboss.diff_hp_8": {
    def: 260, min: 0.1, max: 1000, unit: "×máu", step: 0.1,
    // J492 06/12 người dùng: phòng thiếu 2 người mạnh vẫn phải ăn mức 6, mức tăng dần đều ⇒ đo tools/sim/j492/cb_cal.js trên 5 đội snap prod 06/12 (trước: hp 600/460/455/430, công 14/2.6/2.1/2.5).
    desc: "Hợp Kích: hệ số máu boss độ khó 8.",
    src: "J402 — người dùng 24/11: sv1 mức 8 thắng 17/19 (~60 s, có người ninja mới vẫn ăn 8 chìa vàng). Đo tools/sim/j402_cob.js trên phòng THẬT prod 24/11 (đội chép chỉ đọc, chỉ số ×1.35 = khớp prod + biên): mức 8 330/17 ⇒ phòng top 5 sv1 ~21%, phòng có người yếu 0%; mức 7 300/16 ⇒ ~40–50% / ~20%",
    // J414 25/11: Vĩ thú miễn khống chế từ mức 7 ⇒ cân lại bằng j402_cob.js --boost 1.35 --rooms real (đích 70/50/30%, trận 70-90 s); trước: hp 250/280/305, công 14/14.5/15.
    warn: null,
  },
  "coboss.diff_hp_9": {
    def: 260, min: 0.1, max: 1000, unit: "×máu", step: 0.1,
    // J492 06/12 người dùng: phòng thiếu 2 người mạnh vẫn phải ăn mức 6, mức tăng dần đều ⇒ đo tools/sim/j492/cb_cal.js trên 5 đội snap prod 06/12 (trước: hp 600/460/455/430, công 14/2.6/2.1/2.5).
    desc: "Hợp Kích: hệ số máu boss độ khó 9 (Cửu Vĩ; = mức 8 ×1.3).",
    src: "J408 — Cửu Vĩ (mức 9) = mức 8 × hệ số (máu ×1.3, công ×1.15, phòng như 8, người như 8; thưởng/BXH ×1.2 làm tròn).",
    // J414 25/11: Vĩ thú miễn khống chế từ mức 7 ⇒ cân lại bằng j402_cob.js --boost 1.35 --rooms real (đích 70/50/30%, trận 70-90 s); trước: hp 250/280/305, công 14/14.5/15.
    warn: null,
  },
  "coboss.kaguya_hp_share": {
    def: 0.25, min: 0, max: 0.9, unit: "phần máu", step: 0.05,
    desc: "Hợp Kích: phần TỔNG máu boss chia cho KAGUYA (đơn vị boss thứ 2); phần còn lại cho Vĩ thú của tuần. Đổi số này KHÔNG đổi tổng máu boss, chỉ đổi độ dày từng đơn vị.",
    src: "J356e — RAID gốc: boss = 2 đơn vị Kaguya + Vĩ thú (odyssey_raid.js:6-9 · shinobi_raid.js:7-10)",
    warn: null,
  },
  "coboss.kaguya_enabled": {
    def: 1, min: 0, max: 1, unit: "bật/tắt", step: 1,
    desc: "Hợp Kích: 1 = boss 2 đơn vị (Vĩ thú + Kaguya, chống bị khoá khống chế khi phòng đông); 0 = chỉ Vĩ thú nhận trọn máu (công tắc khẩn cấp, không cần deploy).",
    src: "J356e — RAID gốc: boss = 2 đơn vị Kaguya + Vĩ thú (odyssey_raid.js:6-9 · shinobi_raid.js:7-10)",
    warn: null,
  },
  "coboss.diff_atk_1": {
    def: 1, min: 0.1, max: 100, unit: "×công", step: 0.1,
    desc: "Hợp Kích: hệ số công (atk/mp) của boss độ khó 1.",
    src: "work/tools/reports/T279_coboss_design.md §3 (diff_atk)",
    warn: null,
  },
  "coboss.diff_atk_2": {
    def: 3, min: 0.1, max: 100, unit: "×công", step: 0.1,
    desc: "Hợp Kích: hệ số công (atk/mp) của boss độ khó 2.",
    src: "work/tools/reports/T279_coboss_design.md §3 (diff_atk)",
    warn: null,
  },
  "coboss.diff_atk_3": {
    def: 5, min: 0.1, max: 100, unit: "×công", step: 0.1,
    desc: "Hợp Kích: hệ số công (atk/mp) của boss độ khó 3.",
    src: "work/tools/reports/T279_coboss_design.md §3 (diff_atk)",
    warn: null,
  },
  "coboss.diff_atk_4": {
    def: 5.5, min: 0.1, max: 100, unit: "×công", step: 0.1,
    desc: "Hợp Kích: hệ số công (atk/mp) của boss độ khó 4.",
    src: "work/tools/reports/T279_coboss_design.md §3 (diff_atk)",
    warn: null,
  },
  "coboss.diff_atk_5": {
    def: 4.4, min: 0.1, max: 100, unit: "×công", step: 0.1,
    desc: "Hợp Kích: hệ số công (atk/mp) của boss độ khó 5.",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.diff_atk_6": {
    def: 4, min: 0.1, max: 100, unit: "×công", step: 0.1,
    // J492 06/12 người dùng: phòng thiếu 2 người mạnh vẫn phải ăn mức 6, mức tăng dần đều ⇒ đo tools/sim/j492/cb_cal.js trên 5 đội snap prod 06/12 (trước: hp 600/460/455/430, công 14/2.6/2.1/2.5).
    desc: "Hợp Kích: hệ số công (atk/mp) của boss độ khó 6.",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.diff_atk_7": {
    def: 2.1, min: 0.1, max: 100, unit: "×công", step: 0.1,
    // J492 06/12 người dùng: phòng thiếu 2 người mạnh vẫn phải ăn mức 6, mức tăng dần đều ⇒ đo tools/sim/j492/cb_cal.js trên 5 đội snap prod 06/12 (trước: hp 600/460/455/430, công 14/2.6/2.1/2.5).
    desc: "Hợp Kích: hệ số công (atk/mp) của boss độ khó 7.",
    src: "J402 — người dùng 24/11: sv1 mức 8 thắng 17/19 (~60 s, có người ninja mới vẫn ăn 8 chìa vàng). Đo tools/sim/j402_cob.js trên phòng THẬT prod 24/11 (đội chép chỉ đọc, chỉ số ×1.35 = khớp prod + biên): mức 8 330/17 ⇒ phòng top 5 sv1 ~21%, phòng có người yếu 0%; mức 7 300/16 ⇒ ~40–50% / ~20%",
    // J414 25/11: Vĩ thú miễn khống chế từ mức 7 ⇒ cân lại bằng j402_cob.js --boost 1.35 --rooms real (đích 70/50/30%, trận 70-90 s); trước: hp 250/280/305, công 14/14.5/15.
    warn: null,
  },
  "coboss.diff_atk_8": {
    def: 1.9, min: 0.1, max: 100, unit: "×công", step: 0.1,
    // J492 06/12 người dùng: phòng thiếu 2 người mạnh vẫn phải ăn mức 6, mức tăng dần đều ⇒ đo tools/sim/j492/cb_cal.js trên 5 đội snap prod 06/12 (trước: hp 600/460/455/430, công 14/2.6/2.1/2.5).
    desc: "Hợp Kích: hệ số công (atk/mp) của boss độ khó 8.",
    src: "J402 — người dùng 24/11: sv1 mức 8 thắng 17/19 (~60 s, có người ninja mới vẫn ăn 8 chìa vàng). Đo tools/sim/j402_cob.js trên phòng THẬT prod 24/11 (đội chép chỉ đọc, chỉ số ×1.35 = khớp prod + biên): mức 8 330/17 ⇒ phòng top 5 sv1 ~21%, phòng có người yếu 0%; mức 7 300/16 ⇒ ~40–50% / ~20%",
    // J414 25/11: Vĩ thú miễn khống chế từ mức 7 ⇒ cân lại bằng j402_cob.js --boost 1.35 --rooms real (đích 70/50/30%, trận 70-90 s); trước: hp 250/280/305, công 14/14.5/15.
    warn: null,
  },
  "coboss.diff_atk_9": {
    def: 2.1, min: 0.1, max: 100, unit: "×công", step: 0.1,
    // J492 06/12 người dùng: phòng thiếu 2 người mạnh vẫn phải ăn mức 6, mức tăng dần đều ⇒ đo tools/sim/j492/cb_cal.js trên 5 đội snap prod 06/12 (trước: hp 600/460/455/430, công 14/2.6/2.1/2.5).
    desc: "Hợp Kích: hệ số công boss độ khó 9 (= mức 8 ×1.15).",
    src: "J408 — Cửu Vĩ (mức 9) = mức 8 × hệ số (máu ×1.3, công ×1.15, phòng như 8, người như 8; thưởng/BXH ×1.2 làm tròn).",
    // J414 25/11: Vĩ thú miễn khống chế từ mức 7 ⇒ cân lại bằng j402_cob.js --boost 1.35 --rooms real (đích 70/50/30%, trận 70-90 s); trước: hp 250/280/305, công 14/14.5/15.
    warn: null,
  },
  "coboss.diff_def_1": {
    def: 1, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số thủ (def/mp_def) của boss độ khó 1.",
    src: "J356 — Odyssey XMAS nhân maxhp + physicDmg/magicDmg + physicDef/magicDef CÙNG một hệ số theo độ khó (odyssey_xmas.js:1211-1228)",
    warn: null,
  },
  "coboss.diff_def_2": {
    def: 1, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số thủ (def/mp_def) của boss độ khó 2.",
    src: "J356 — Odyssey XMAS nhân maxhp + physicDmg/magicDmg + physicDef/magicDef CÙNG một hệ số theo độ khó (odyssey_xmas.js:1211-1228)",
    warn: null,
  },
  "coboss.diff_def_3": {
    def: 1.2, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số thủ (def/mp_def) của boss độ khó 3.",
    src: "J356 — Odyssey XMAS nhân maxhp + physicDmg/magicDmg + physicDef/magicDef CÙNG một hệ số theo độ khó (odyssey_xmas.js:1211-1228)",
    warn: null,
  },
  "coboss.diff_def_4": {
    def: 1.5, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số thủ (def/mp_def) của boss độ khó 4.",
    src: "J356 — Odyssey XMAS nhân maxhp + physicDmg/magicDmg + physicDef/magicDef CÙNG một hệ số theo độ khó (odyssey_xmas.js:1211-1228)",
    warn: null,
  },
  "coboss.diff_def_5": {
    def: 1.3, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số thủ (def/mp_def) của boss độ khó 5.",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.diff_def_6": {
    def: 2.1, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số thủ (def/mp_def) của boss độ khó 6.",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.diff_def_7": {
    def: 2.6, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số thủ (def/mp_def) của boss độ khó 7.",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.diff_def_8": {
    def: 3.2, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số thủ (def/mp_def) của boss độ khó 8.",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.diff_def_9": {
    def: 3.2, min: 0.1, max: 100, unit: "×thủ", step: 0.1,
    desc: "Hợp Kích: hệ số phòng boss độ khó 9 (= mức 8).",
    src: "J408 — Cửu Vĩ (mức 9) = mức 8 × hệ số (máu ×1.3, công ×1.15, phòng như 8, người như 8; thưởng/BXH ×1.2 làm tròn).",
    warn: null,
  },
  "coboss.allow_dup_hero": {
    def: 1, min: 0, max: 1, unit: "bật/tắt", step: 1,
    desc: "Huyết Nguyệt (người dùng 06/12 chốt BẬT mọi mức; máu mức 5–9 cân lại theo đội có trùng): 1 = các thành viên trong phòng ĐƯỢC chọn trùng ninja với nhau (mỗi người vẫn không trùng trong ô của mình); 0 = cấm trùng như cũ.",
    src: "J484 — người dùng 06/12: người chơi kêu mức 6 khó, cho chọn trùng ninja + chỉnh máu boss",
    warn: null,
  },
  "coboss.min_members_1": {
    def: 2, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 1 (Raid gốc: bắt đầu cần ≥2 người).",
    src: "J356b — Raid gốc Odyssey bắt đầu cần ≥2 người (odyssey_raid.js:227) · J321 chủ game quyết 19/11",
    warn: null,
  },
  "coboss.min_members_2": {
    def: 2, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 2.",
    src: "J321 — chủ game quyết 19/11: độ khó cao cần đồng đội (chống một người mạnh gánh cả phòng)",
    warn: null,
  },
  "coboss.min_members_3": {
    def: 3, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 3.",
    src: "J321 — chủ game quyết 19/11: độ khó cao cần đồng đội (chống một người mạnh gánh cả phòng)",
    warn: null,
  },
  "coboss.min_members_4": {
    def: 3, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 4.",
    src: "J321 — chủ game quyết 19/11: độ khó cao cần đồng đội (chống một người mạnh gánh cả phòng)",
    warn: null,
  },
  "coboss.min_members_5": {
    def: 4, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 5.",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.min_members_6": {
    def: 4, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 6.",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.min_members_7": {
    def: 4, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 7.",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.min_members_8": {
    def: 5, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 8.",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.min_members_9": {
    def: 5, min: 1, max: 5, unit: "người", step: 1,
    desc: "Hợp Kích: số người TỐI THIỂU trong phòng để bắt đầu trận độ khó 9 (= mức 8).",
    src: "J408 — Cửu Vĩ (mức 9) = mức 8 × hệ số (máu ×1.3, công ×1.15, phòng như 8, người như 8; thưởng/BXH ×1.2 làm tròn).",
    warn: null,
  },
  "coboss.boss_hp_base": {
    def: 100000, min: 1, max: 1000000000000, unit: "máu",
    desc: "Hợp Kích: máu boss độ khó 1 (các độ khó sau nhân diff_hp_*).",
    // Thay máu gốc của Vĩ thú trong ConfigData (bậc 1 chỉ vài nghìn) để trận dài đúng nhịp đội 5 ninja.
    src: "work/tools/reports/T279_coboss_design.md §3 + work/server/guild_boss.js teamFor (Vĩ thú chapter_npc)",
    warn: "quá thấp: trận kết thúc 1 đòn, mất ý nghĩa bảng sát thương",
  },
  "coboss.week_bonus_pct": {
    def: 20, min: 0, max: 500, unit: "%",
    desc: "Hợp Kích: % chỉ số cộng thêm cho ninja nằm trong danh sách cường hoá của tuần.",
    src: "work/tools/reports/T279_coboss_design.md §3 (week_bonus_pct)",
    warn: null,
  },
  "coboss.play_delay_sec": {
    def: 3, min: 0, max: 60, unit: "giây",
    desc: "Hợp Kích: thời gian đếm ngược từ lúc chốt trận đến lúc diễn ra (playAt = now + số này).",
    src: "work/tools/reports/T279_coboss_design.md §2 (đếm ngược 3 s)",
    warn: null,
  },
  "coboss.reward_gold_base": {
    def: 1000000, min: 0, max: 100000000, unit: "vàng",
    desc: "Hợp Kích: vàng cơ bản độ khó 1 (nhân với số độ khó và hệ số cống hiến).",
    src: "work/tools/reports/T279_coboss_design.md §3 (reward_*)",
    warn: null,
  },
  "coboss.reward_stone_base": {
    def: 60, min: 0, max: 100000, unit: "kim cương",
    desc: "Hợp Kích: kim cương cơ bản độ khó 1 (nhân với số độ khó và hệ số cống hiến).",
    src: "work/tools/reports/T279_coboss_design.md §3 (reward_*)",
    warn: null,
  },
  "coboss.reward_rose_base": {
    def: 8, min: 0, max: 10000, unit: "Hoa Hồng",
    desc: "Hợp Kích: số Hoa Hồng (vật phẩm 10120) cơ bản độ khó 1.",
    src: "work/server/gb_rewards.js (rose = 10120) + work/tools/reports/T279_coboss_design.md §3",
    warn: null,
  },
  "coboss.reward_silver_key_1": {
    def: 1, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 1 (nhân hệ số cống hiến/đội/MVP, làm tròn xuống, tối thiểu 1).",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.reward_silver_key_2": {
    def: 2, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 2 (nhân hệ số cống hiến/đội/MVP, làm tròn xuống, tối thiểu 1).",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.reward_silver_key_3": {
    def: 3, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 3 (nhân hệ số cống hiến/đội/MVP, làm tròn xuống, tối thiểu 1).",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.reward_silver_key_4": {
    def: 5, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 4 (nhân hệ số cống hiến/đội/MVP, làm tròn xuống, tối thiểu 1).",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.reward_silver_key_5": {
    def: 7, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 5 (nhân hệ số cống hiến/đội/MVP, làm tròn xuống, tối thiểu 1).",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.reward_silver_key_6": {
    def: 10, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 6 (nhân hệ số cống hiến/đội/MVP, làm tròn xuống, tối thiểu 1).",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.reward_silver_key_7": {
    def: 12, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 7 (nhân hệ số cống hiến/đội/MVP, làm tròn xuống, tối thiểu 1).",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.reward_silver_key_8": {
    def: 15, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 8 (nhân hệ số cống hiến/đội/MVP, làm tròn xuống, tối thiểu 1).",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.reward_silver_key_9": {
    def: 18, min: 0, max: 100, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc (10420) mỗi trận THẮNG độ khó 9 (= mức 8 ×1.2, làm tròn).",
    src: "J408 — Cửu Vĩ (mức 9) = mức 8 × hệ số (máu ×1.3, công ×1.15, phòng như 8, người như 8; thưởng/BXH ×1.2 làm tròn).",
    warn: null,
  },
  "coboss.first_win_silver_mul": {
    def: 1, min: 0, max: 100, unit: "×độ khó",
    desc: "Hợp Kích: thắng lần đầu mỗi độ khó thêm (số này × độ khó) Chìa bạc.",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.reward_key_base": {
    def: 1, min: 0, max: 100, unit: "Chìa khoá",
    desc: "(KHÔNG còn dùng từ J371 — thay bằng reward_gold_key_1..6) Hợp Kích: số Chìa khoá vàng 10430 mỗi trận thắng.",
    src: "work/server/gb_rewards.js (key = 10430) + work/tools/reports/T279_coboss_design.md §3",
    warn: null,
  },
  "coboss.reward_gold_key_1": {
    def: 0, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Huyết Nguyệt: số Chìa khóa vàng (10430) MỖI NGƯỜI nhận khi THẮNG độ khó 1 — số CỐ ĐỊNH, không nhân thưởng phòng/lần đầu.",
    src: "J371 — người dùng 22/11: chìa vàng 0/0/2/3/4/5 theo mức 1–6",
    warn: null,
  },
  "coboss.reward_gold_key_2": {
    def: 0, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Huyết Nguyệt: số Chìa khóa vàng (10430) MỖI NGƯỜI nhận khi THẮNG độ khó 2 — số CỐ ĐỊNH, không nhân thưởng phòng/lần đầu.",
    src: "J371 — người dùng 22/11: chìa vàng 0/0/2/3/4/5 theo mức 1–6",
    warn: null,
  },
  "coboss.reward_gold_key_3": {
    def: 1, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Huyết Nguyệt: số Chìa khóa vàng (10430) MỖI NGƯỜI nhận khi THẮNG độ khó 3 — số CỐ ĐỊNH, không nhân thưởng phòng/lần đầu.",
    src: "J371 — người dùng 22/11: chìa vàng 0/0/2/3/4/5 theo mức 1–6",
    // J414: 25/11 kinh tế kho — bảng mới theo mức 1..9 = 0/0/1/1/2/2/3/3/4 (cũ 0/0/2/3/4/5/6/8/10).
    warn: null,
  },
  "coboss.reward_gold_key_4": {
    def: 1, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Huyết Nguyệt: số Chìa khóa vàng (10430) MỖI NGƯỜI nhận khi THẮNG độ khó 4 — số CỐ ĐỊNH, không nhân thưởng phòng/lần đầu.",
    src: "J371 — người dùng 22/11: chìa vàng 0/0/2/3/4/5 theo mức 1–6",
    // J414: 25/11 kinh tế kho — bảng mới theo mức 1..9 = 0/0/1/1/2/2/3/3/4 (cũ 0/0/2/3/4/5/6/8/10).
    warn: null,
  },
  "coboss.reward_gold_key_5": {
    def: 2, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Huyết Nguyệt: số Chìa khóa vàng (10430) MỖI NGƯỜI nhận khi THẮNG độ khó 5 — số CỐ ĐỊNH, không nhân thưởng phòng/lần đầu.",
    src: "J371 — người dùng 22/11: chìa vàng 0/0/2/3/4/5 theo mức 1–6",
    // J414: 25/11 kinh tế kho — bảng mới theo mức 1..9 = 0/0/1/1/2/2/3/3/4 (cũ 0/0/2/3/4/5/6/8/10).
    warn: null,
  },
  "coboss.reward_gold_key_6": {
    def: 2, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Huyết Nguyệt: số Chìa khóa vàng (10430) MỖI NGƯỜI nhận khi THẮNG độ khó 6 — số CỐ ĐỊNH, không nhân thưởng phòng/lần đầu.",
    src: "J371 — người dùng 22/11: chìa vàng 0/0/2/3/4/5 theo mức 1–6",
    // J414: 25/11 kinh tế kho — bảng mới theo mức 1..9 = 0/0/1/1/2/2/3/3/4 (cũ 0/0/2/3/4/5/6/8/10).
    warn: null,
  },
  "coboss.reward_gold_key_7": {
    def: 3, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Huyết Nguyệt: số Chìa khóa vàng (10430) MỖI NGƯỜI nhận khi THẮNG độ khó 7 — số CỐ ĐỊNH, không nhân thưởng phòng/lần đầu.",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    // J414: 25/11 kinh tế kho — bảng mới theo mức 1..9 = 0/0/1/1/2/2/3/3/4 (cũ 0/0/2/3/4/5/6/8/10).
    warn: null,
  },
  "coboss.reward_gold_key_8": {
    def: 3, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Huyết Nguyệt: số Chìa khóa vàng (10430) MỖI NGƯỜI nhận khi THẮNG độ khó 8 — số CỐ ĐỊNH, không nhân thưởng phòng/lần đầu.",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    // J414: 25/11 kinh tế kho — bảng mới theo mức 1..9 = 0/0/1/1/2/2/3/3/4 (cũ 0/0/2/3/4/5/6/8/10).
    warn: null,
  },
  "coboss.reward_gold_key_9": {
    def: 4, min: 0, max: 100, unit: "Chìa vàng",
    desc: "Hợp Kích: Chìa vàng (10430) mỗi trận THẮNG độ khó 9 (= mức 8 ×1.2, làm tròn).",
    src: "J408 — Cửu Vĩ (mức 9) = mức 8 × hệ số (máu ×1.3, công ×1.15, phòng như 8, người như 8; thưởng/BXH ×1.2 làm tròn).",
    // J414: 25/11 kinh tế kho — bảng mới theo mức 1..9 = 0/0/1/1/2/2/3/3/4 (cũ 0/0/2/3/4/5/6/8/10).
    warn: null,
  },
  "coboss.reward_key_min_diff": {
    def: 3, min: 1, max: 4, unit: "độ khó",
    desc: "Hợp Kích: từ độ khó này trở lên mới có Chìa khoá Bí Mật trong thưởng.",
    src: "work/tools/reports/T279_coboss_design.md §3 (tỉ lệ thưởng theo độ khó)",
    warn: null,
  },
  "coboss.reward_first_pct": {
    def: 50, min: 0, max: 1000, unit: "%",
    desc: "Hợp Kích: % thưởng thêm cho lần THẮNG ĐẦU TIÊN ở mỗi độ khó.",
    src: "work/tools/reports/T279_coboss_design.md §3 (first win per difficulty bonus)",
    warn: null,
  },
  "coboss.reward_mvp_pct": {
    def: 10, min: 0, max: 1000, unit: "%",
    desc: "Hợp Kích: % thưởng thêm cho người sát thương cao nhất trận (MVP).",
    src: "work/tools/reports/T279_coboss_design.md §3 (MVP +10%)",
    warn: null,
  },
  "coboss.reward_contrib_min": {
    def: 0.25, min: 0, max: 10, unit: "×", step: 0.05,
    desc: "Hợp Kích: sàn hệ số cống hiến (clamp).",
    src: "work/tools/reports/T279_coboss_design.md §3 (0.6 + 0.4 × share × n, clamp [0.6, 1.4])",
    warn: null,
  },
  "coboss.reward_contrib_max": {
    def: 1.5, min: 0, max: 10, unit: "×", step: 0.05,
    desc: "Hợp Kích: trần hệ số cống hiến (clamp).",
    src: "work/tools/reports/T279_coboss_design.md §3 (0.6 + 0.4 × share × n, clamp [0.6, 1.4])",
    warn: null,
  },
  "coboss.reward_min_hp_pct": {
    def: 10, min: 0, max: 100, unit: "%",
    desc: "Hợp Kích: THUA chỉ được thưởng khi đã phá ≥ mức này % máu boss.",
    src: "work/tools/reports/T279_coboss_design.md §3 (loss reward only if ≥ 10% boss HP)",
    warn: null,
  },
  "coboss.invite_ttl_sec": {
    def: 180, min: 1, max: 86400, unit: "giây",
    desc: "Hợp Kích: hạn của một lời mời vào phòng.",
    src: "work/tools/reports/T279_coboss_design.md §3 + §2 (popup 60 s)",
    warn: null,
  },
  "coboss.invite_cd_sec": {
    def: 10, min: 0, max: 86400, unit: "giây",
    desc: "Hợp Kích: giãn cách giữa 2 lần mời của một người (chống spam).",
    src: "work/tools/reports/T279_coboss_design.md §3 (1 lời mời/người/30 s)",
    warn: null,
  },
  "coboss.room_idle_sec": {
    def: 1800, min: 1, max: 86400, unit: "giây",
    desc: "Hợp Kích: phòng không ai thao tác quá lâu thì tự giải tán.",
    src: "work/tools/reports/T279_coboss_design.md §3 (idle room disband 10 min)",
    warn: null,
  },
  "coboss.host_offline_sec": {
    def: 60, min: 5, max: 3600, unit: "giây",
    desc: "Hợp Kích: chủ phòng offline quá lâu thì quyền chủ phòng chuyển cho thành viên đang online.",
    src: "J347m — chuyển chủ phòng khi chủ phòng mất mạng",
    warn: null,
  },
  "coboss.autostart_sec": {
    def: 5, min: 0, max: 600, unit: "giây",
    desc: "Hợp Kích: phòng đủ người + tất cả sẵn sàng thì tự bắt đầu sau bao lâu.",
    src: "work/tools/reports/T279_coboss_design.md §3 (full + all ready ⇒ auto sau 5 s)",
    warn: null,
  },
  "coboss.rank_close_dow": {
    def: 7, min: 1, max: 7, unit: "thứ (7 = CN)",
    desc: "Hợp Kích: ngày chốt BXH tuần (7 = Chủ nhật, quy về 0 của Date.getDay()).",
    src: "work/tools/reports/T279_coboss_design.md §3 (rank_close \"CN 22:00\")",
    warn: null,
  },
  "coboss.rank_close_hour": {
    def: 22, min: 0, max: 23, unit: "giờ (UTC+7)",
    desc: "Hợp Kích: giờ chốt BXH tuần.",
    src: "work/tools/reports/T279_coboss_design.md §3 (rank_close \"CN 22:00\")",
    warn: null,
  },
  "coboss.rank_band1_to": {
    def: 3, min: 1, max: 5000, unit: "hạng",
    desc: "Hợp Kích: hạng cuối của nhóm quà 1 (top 1-3) khi chốt tuần.",
    src: "work/tools/reports/T279_coboss_design.md §3 (mail top 1-3 / 4-10 / 11-50)",
    warn: null,
  },
  "coboss.rank_band2_to": {
    def: 10, min: 1, max: 5000, unit: "hạng",
    desc: "Hợp Kích: hạng cuối của nhóm quà 2 (4-10).",
    src: "work/tools/reports/T279_coboss_design.md §3 (mail top 1-3 / 4-10 / 11-50)",
    warn: null,
  },
  "coboss.rank_band3_to": {
    def: 50, min: 1, max: 5000, unit: "hạng",
    desc: "Hợp Kích: hạng cuối của nhóm quà 3 (11-50), quá hạng này không có thư.",
    src: "work/tools/reports/T279_coboss_design.md §3 (mail top 1-3 / 4-10 / 11-50)",
    warn: null,
  },
  "coboss.rank_reward_gold": {
    def: 2000000, min: 0, max: 100000000, unit: "vàng",
    desc: "Hợp Kích: vàng nhóm quà 1 khi chốt BXH tuần (nhóm 2/3 nhân theo rank_band2_pct / rank_band3_pct).",
    src: "work/tools/reports/T279_coboss_design.md §3 (reward_*)",
    warn: null,
  },
  "coboss.rank_reward_stone": {
    def: 300, min: 0, max: 100000, unit: "kim cương",
    desc: "Hợp Kích: kim cương nhóm quà 1 khi chốt BXH tuần.",
    src: "work/tools/reports/T279_coboss_design.md §3 (reward_*)",
    warn: null,
  },
  "coboss.rank_reward_rose": {
    def: 100, min: 0, max: 10000, unit: "Hoa Hồng",
    desc: "Hợp Kích: Hoa Hồng nhóm quà 1 khi chốt BXH tuần (nhóm 2/3 nhân theo %).",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.rank_silver_key_1": {
    def: 30, min: 0, max: 1000, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc thưởng BXH tuần cho dải hạng 1 (không nhân %).",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.rank_silver_key_2": {
    def: 20, min: 0, max: 1000, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc thưởng BXH tuần cho dải hạng 2 (không nhân %).",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.rank_silver_key_3": {
    def: 10, min: 0, max: 1000, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc thưởng BXH tuần cho dải hạng 3 (không nhân %).",
    src: "J335 (người dùng 19/11: quà Huyết Nguyệt còn nhỏ)",
    warn: null,
  },
  "coboss.rank_band2_pct": {
    def: 50, min: 0, max: 1000, unit: "%",
    desc: "Hợp Kích: % quà nhóm 1 dành cho nhóm 2 (hạng 4-10).",
    src: "work/tools/reports/T279_coboss_design.md §3 (top 1-3 / 4-10 / 11-50)",
    warn: null,
  },
  "coboss.rank_band3_pct": {
    def: 20, min: 0, max: 1000, unit: "%",
    desc: "Hợp Kích: % quà nhóm 1 dành cho nhóm 3 (hạng 11-50).",
    src: "work/tools/reports/T279_coboss_design.md §3 (top 1-3 / 4-10 / 11-50)",
    warn: null,
  },
  "coboss.team_bonus_pct": {
    def: 5, min: 0, max: 100, unit: "%/người thêm",
    desc: "Hợp Kích: thưởng × (1 + số này/100 × (số người − 1)).",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.full_room_bonus_pct": {
    def: 10, min: 0, max: 100, unit: "%",
    desc: "Hợp Kích: cộng thêm khi phòng đủ người VÀ ai cũng đạt phần sát thương tối thiểu.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.min_share_pct": {
    def: 5, min: 0, max: 50, unit: "%", step: 0.5,
    desc: "Hợp Kích: phần sát thương tối thiểu của mỗi người (phòng ≥2 người) để được thưởng/điểm BXH/mở độ khó.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.loss_pct": {
    def: 20, min: 0, max: 100, unit: "%",
    desc: "Hợp Kích: thua thì thưởng = thưởng gốc × số này × % máu boss đã mất.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_daily_count": {
    def: 3, min: 1, max: 50, unit: "trận thắng/ngày",
    desc: "Hợp Kích: mỗi ngày chỉ tính N trận thắng điểm cao nhất vào BXH tuần.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.diff_points_1": {
    def: 10, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 1 (nhân hệ số cống hiến).",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.diff_points_2": {
    def: 25, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 2 (nhân hệ số cống hiến).",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.diff_points_3": {
    def: 50, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 3 (nhân hệ số cống hiến).",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.diff_points_4": {
    def: 100, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 4 (nhân hệ số cống hiến).",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.diff_points_5": {
    def: 160, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 5 (nhân hệ số cống hiến).",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.diff_points_6": {
    def: 250, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 6 (nhân hệ số cống hiến).",
    src: "J371 — người dùng 22/11: mức 4 phòng 5 người thắng 23/24 (log prod) ⇒ thêm mức 5 (Ngũ Vĩ+Kaguya) / 6 (Ngũ+Tứ Vĩ+Kaguya); số hiệu chỉnh bằng tools/sim coboss_calib trên đội thật prod: mức 5 đội mạnh nhất ~0–33% thắng, mức 6 0% (phá ~55% máu)",
    warn: null,
  },
  "coboss.diff_points_7": {
    def: 320, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 7 (nhân hệ số cống hiến).",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.diff_points_8": {
    def: 420, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 8 (nhân hệ số cống hiến).",
    src: "J394 — người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s (log prod) ⇒ mức 6 mạnh lên + thêm 7 (Ngũ+Tứ+Nhị Vĩ+Kaguya) / 8 (Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya). Đo tools/sim/j394_cob.js trên realcopy_1123: mức 6 thắng 12/12 ~60s, mức 7 thắng 3/12, mức 8 0/12 (phá 76–80%)",
    warn: null,
  },
  "coboss.diff_points_9": {
    def: 504, min: 0, max: 100000, unit: "điểm",
    desc: "Hợp Kích: điểm BXH của một trận thắng độ khó 9 (= mức 8 ×1.2, làm tròn; nhân hệ số cống hiến).",
    src: "J408 — Cửu Vĩ (mức 9) = mức 8 × hệ số (máu ×1.3, công ×1.15, phòng như 8, người như 8; thưởng/BXH ×1.2 làm tròn).",
    warn: null,
  },
  "coboss.rank_key_1": {
    def: 5, min: 0, max: 100, unit: "chìa sắt",
    desc: "Hợp Kích: chìa sắt thưởng BXH tuần cho dải hạng 1.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_key_2": {
    def: 3, min: 0, max: 100, unit: "chìa sắt",
    desc: "Hợp Kích: chìa sắt thưởng BXH tuần cho dải hạng 2.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_key_3": {
    def: 1, min: 0, max: 100, unit: "chìa sắt",
    desc: "Hợp Kích: chìa sắt thưởng BXH tuần cho dải hạng 3.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r1_gold": {
    def: 5000000, min: 0, max: 1000000000, unit: "vàng",
    desc: "Hợp Kích: vàng thưởng BXH tuần cho hạng 1 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r1_stone": {
    def: 600, min: 0, max: 100000, unit: "kim cương",
    desc: "Hợp Kích: kim cương thưởng BXH tuần cho hạng 1 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r1_rose": {
    def: 200, min: 0, max: 10000, unit: "Hoa Hồng",
    desc: "Hợp Kích: Hoa Hồng thưởng BXH tuần cho hạng 1 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r1_silver": {
    def: 50, min: 0, max: 1000, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc thưởng BXH tuần cho hạng 1 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r2_gold": {
    def: 4000000, min: 0, max: 1000000000, unit: "vàng",
    desc: "Hợp Kích: vàng thưởng BXH tuần cho hạng 2 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r2_stone": {
    def: 450, min: 0, max: 100000, unit: "kim cương",
    desc: "Hợp Kích: kim cương thưởng BXH tuần cho hạng 2 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r2_rose": {
    def: 150, min: 0, max: 10000, unit: "Hoa Hồng",
    desc: "Hợp Kích: Hoa Hồng thưởng BXH tuần cho hạng 2 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r2_silver": {
    def: 40, min: 0, max: 1000, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc thưởng BXH tuần cho hạng 2 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r3_gold": {
    def: 3000000, min: 0, max: 1000000000, unit: "vàng",
    desc: "Hợp Kích: vàng thưởng BXH tuần cho hạng 3 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r3_stone": {
    def: 350, min: 0, max: 100000, unit: "kim cương",
    desc: "Hợp Kích: kim cương thưởng BXH tuần cho hạng 3 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r3_rose": {
    def: 120, min: 0, max: 10000, unit: "Hoa Hồng",
    desc: "Hợp Kích: Hoa Hồng thưởng BXH tuần cho hạng 3 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r3_silver": {
    def: 30, min: 0, max: 1000, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc thưởng BXH tuần cho hạng 3 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r4_gold": {
    def: 1500000, min: 0, max: 1000000000, unit: "vàng",
    desc: "Hợp Kích: vàng thưởng BXH tuần cho hạng 4-10 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r4_stone": {
    def: 200, min: 0, max: 100000, unit: "kim cương",
    desc: "Hợp Kích: kim cương thưởng BXH tuần cho hạng 4-10 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r4_rose": {
    def: 60, min: 0, max: 10000, unit: "Hoa Hồng",
    desc: "Hợp Kích: Hoa Hồng thưởng BXH tuần cho hạng 4-10 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r4_silver": {
    def: 15, min: 0, max: 1000, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc thưởng BXH tuần cho hạng 4-10 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r5_gold": {
    def: 600000, min: 0, max: 1000000000, unit: "vàng",
    desc: "Hợp Kích: vàng thưởng BXH tuần cho hạng 11-50 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r5_stone": {
    def: 80, min: 0, max: 100000, unit: "kim cương",
    desc: "Hợp Kích: kim cương thưởng BXH tuần cho hạng 11-50 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r5_rose": {
    def: 25, min: 0, max: 10000, unit: "Hoa Hồng",
    desc: "Hợp Kích: Hoa Hồng thưởng BXH tuần cho hạng 11-50 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.rank_r5_silver": {
    def: 5, min: 0, max: 1000, unit: "Chìa bạc",
    desc: "Hợp Kích: Chìa bạc thưởng BXH tuần cho hạng 11-50 (quà riêng, không nhân %).",
    src: "J336 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.day_reset_hour": {
    def: 5, min: 0, max: 23, unit: "giờ",
    desc: "Hợp Kích: giờ (UTC+7) đổi ngày khi tính tối đa N trận thắng/ngày của BXH.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.diff_count": {
    def: 9, min: 1, max: 9, unit: "độ khó",
    desc: "Hợp Kích: số độ khó mở (1..6; bảng máu/công boss có 6 mức).",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.invite_max": {
    def: 5, min: 1, max: 20, unit: "lời mời",
    desc: "Hợp Kích: số lời mời tối đa giữ cho mỗi người cùng lúc.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.battle_keep": {
    def: 40, min: 5, max: 500, unit: "biên bản",
    desc: "Hợp Kích: số biên bản trận giữ trong RAM mỗi server.",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },
  "coboss.week_heroes_count": {
    def: 6, min: 0, max: 7, unit: "ninja",
    desc: "Hợp Kích: số ninja được buff mỗi tuần (cửa sổ trượt trong 7 ninja).",
    src: "J318 (quyết định người dùng 19/11)",
    warn: null,
  },

  // ===== J339 — HIỆU ỨNG MÙA CHO LÀNG (work/client/src/modules/season/SeasonFx.js) ==============
  // Người dùng 19/11: sắp Giáng sinh ⇒ làng có tuyết trắng rơi. Một bộ công tắc dùng lại cho mùa sau.
  // Client đọc qua RuleVars: season_theme (đã tính theo khung ngày), season_density, season_overlay.
  // J462 Đấu Hạng Nhẫn Giả (ranked.js, data/ranked.json, docs/design/ranked/RANKED.md).
  "ranked.enabled": {
    def: 1, min: 0, max: 1, unit: "0/1",
    desc: "Bật Đấu Hạng Nhẫn Giả (thẻ thứ 3 ở màn chọn Đấu trường). 0 = từ chối mọi lệnh, màn hiện 'tạm đóng'.",
    src: "J462 — người dùng 01/12", warn: null,
  },
  "ranked.season_start": {
    def: 20261206, min: 20260101, max: 99991231, unit: "YYYYMMDD",
    desc: "Ngày bắt đầu MÙA 1 (00:00 giờ VN). Mùa n = mốc + (n−1)·season_days. Trước mốc: màn đếm ngược, không đánh được. ĐỔI GIỮA MÙA làm lệch số mùa ⇒ chỉ đặt một lần.",
    src: "J462", warn: "Đổi sau khi đã mở sẽ chốt/nhảy mùa ngay ở nhịp phút kế tiếp.",
  },
  "ranked.season_days": {
    def: 21, min: 3, max: 60, unit: "ngày",
    desc: "Độ dài một mùa. Hết mùa: thư quà theo bậc CAO NHẤT đạt được + top 3, RP mới = min(825, RP·0,5).",
    src: "J462 — RANKED.md §7", warn: "Đổi giữa mùa làm lệch số mùa.",
  },
  "ranked.min_lv": {
    def: 30, min: 1, max: 200, unit: "cấp",
    desc: "Cấp đội tối thiểu để vào Đấu Hạng.",
    src: "J462", warn: null,
  },
  "ranked.npc_p0": {
    def: 4000, min: 1000, max: 10000000, unit: "lực chiến",
    desc: "Lực chiến Ảnh Phân Thân ở 0 RP (đối thủ hệ thống khi không có người thật trong khoảng RP).",
    src: "J462 — prod 01/12: cấp 40 ~6k, cấp 55 ~21–37k, cấp 62+ ≥94k ⇒ ô DỄ ở 0 RP ~3k (người mới thắng được)", warn: null,
  },
  "ranked.npc_p1": {
    def: 900000, min: 10000, max: 100000000, unit: "lực chiến",
    desc: "Lực chiến Ảnh Phân Thân ở 1800 RP (mốc Truyền Thuyết). Giữa hai mốc tăng theo cấp số nhân. Người top prod 01/12 ~1,0M.",
    src: "J462", warn: "Tăng ⇒ khó lên bậc cao hơn cho mọi người.",
  },
  "ranked.buy_base": {
    def: 200, min: 0, max: 100000, unit: "KC",
    desc: "Giá mua lượt thứ n trong ngày = buy_base·n (tối đa 5 lượt/ngày).",
    src: "J462", warn: null,
  },
  "ranked.ph_me_lo": {
    def: 0.6, min: 0, max: 2, unit: "×",
    desc: "Ảnh Phân Thân ở 0 RP mạnh ít nhất = lực đội công thật của người đánh (sau khi bị cấm 2) × hệ số này. Bậc thấp yếu hơn ⇒ leo nhanh, sướng tay.",
    src: "J462 04/12 — chặn tài khoản mạnh cày Ảnh Phân Thân leo top", warn: null,
  },
  "ranked.ph_me_hi": {
    def: 0.95, min: 0, max: 2, unit: "×",
    desc: "Hệ số trên ở mốc ranked.ph_me_rp trở lên (≈ cân sức ⇒ bậc cao phải thắng người thật).",
    src: "J462 04/12", warn: "Giảm ⇒ bậc cao lại leo được bằng Ảnh Phân Thân.",
  },
  "ranked.ph_me_rp": {
    def: 1200, min: 1, max: 5000, unit: "RP",
    desc: "Mốc RP mà hệ số Ảnh Phân Thân đạt ranked.ph_me_hi (1200 = vào Kage). Giữa 0 và mốc tăng tuyến tính.",
    src: "J462 04/12", warn: null,
  },
  "ranked.ph_win_mul": {
    def: 0.75, min: 0, max: 1, unit: "×",
    desc: "RP khi THẮNG Ảnh Phân Thân = RP thường × hệ số này (thua giữ nguyên). Thắng người thật luôn lợi hơn.",
    src: "J462 04/12", warn: null,
  },
  "ranked.match_pow_ratio": {
    def: 1.3, min: 0, max: 10, unit: "×",
    desc: "Chỉ ghép NGƯỜI THẬT khi lực 5 ninja mạnh nhất hai bên lệch không quá hệ số này (1.3 = trong khoảng ÷1.3…×1.3). Không có ai vừa ⇒ Ảnh Phân Thân co theo lực mình. 0 = tắt (chỉ ghép theo RP như cũ).",
    src: "J490 06/12 — prod ngày đầu: người 109k/142k bị ghép người thật 500k–900k theo RP, thua 5/5 rồi bỏ", warn: null,
  },
  "ranked.top_min_real": {
    def: 5, min: 0, max: 100, unit: "trận",
    desc: "Quà TOP 3 cuối mùa chỉ xét người đã THẮNG ít nhất ngần này trận trước người thật trong mùa.",
    src: "J462 04/12 — chặn leo top chỉ bằng Ảnh Phân Thân / acc phụ", warn: "0 = tắt điều kiện.",
  },  "ranked.tac_on": {
    def: 1, min: 0, max: 1, unit: "",
    desc: "Bật chiến thuật Đấu Hạng (Ngũ Hành khắc chế + Cộng hưởng + Bí Thuật). 0 = tắt, trận như cũ.",
    src: "J462 05/12", warn: null,
  },
  "ranked.el_step": {
    def: 0.03, min: 0, max: 0.1, unit: "×",
    desc: "Ưu thế hệ: +chỉ số mỗi cặp khắc ròng (Hỏa>Phong>Lôi>Thổ>Thủy>Hỏa; Thể ngoài vòng).",
    src: "J462 05/12", warn: null,
  },
  "ranked.el_cap": {
    def: 0.18, min: 0, max: 0.5, unit: "×",
    desc: "Trần ưu thế hệ (cộng vào mọi chỉ số đội có lợi).",
    src: "J462 05/12", warn: null,
  },
  "ranked.res3": {
    def: 0.05, min: 0, max: 0.3, unit: "×",
    desc: "Cộng hưởng 3 ninja cùng hệ: +chỉ số cả đội.",
    src: "J462 05/12", warn: null,
  },
  "ranked.res4": {
    def: 0.09, min: 0, max: 0.3, unit: "×",
    desc: "Cộng hưởng 4 ninja cùng hệ.",
    src: "J462 05/12", warn: null,
  },
  "ranked.res5": {
    def: 0.13, min: 0, max: 0.3, unit: "×",
    desc: "Cộng hưởng 5 ninja cùng hệ.",
    src: "J462 05/12", warn: null,
  },
  "ranked.res_the": { def: 0.03, min: 0, max: 0.2, unit: "×", desc: "Thể (ngoài vòng khắc): cộng thêm vào cộng hưởng khi ≥3 Thể.", src: "J462 06/12", warn: null },
  "ranked.bond2": { def: 0.1, min: 0, max: 0.3, unit: "×", desc: "Duyên Đấu Hạng 2 người: +chỉ số các ninja trong duyên.", src: "J462 06/12", warn: null },
  "ranked.bond3": { def: 0.12, min: 0, max: 0.3, unit: "×", desc: "Duyên Đấu Hạng ≥3 người.", src: "J462 06/12", warn: null },
  "ranked.bond_cap": { def: 0.18, min: 0, max: 0.5, unit: "×", desc: "Trần cộng duyên mỗi ninja (nhiều duyên chồng).", src: "J462 06/12", warn: null },
  "ranked.rival": { def: 0.1, min: 0, max: 0.3, unit: "×", desc: "Kình địch: A đội này gặp B đội kia ⇒ cả hai +chỉ số.", src: "J462 06/12", warn: null },
  "ranked.dh_pct": { def: 0.05, min: 0, max: 0.3, unit: "×", desc: "Ngựa Ô (tuần): ninja nhiều người nuôi nhưng ít được chọn +chỉ số.", src: "J462 06/12", warn: null },
  "ranked.dh_n": { def: 8, min: 0, max: 30, unit: "ninja", desc: "Số ninja Ngựa Ô mỗi tuần (tối đa ⅓ ứng viên).", src: "J462 06/12", warn: null },
  "ranked.tac_cap": { def: 0.35, min: 0, max: 1, unit: "×", desc: "TRẦN TỔNG chiến thuật mỗi chỉ số (hệ+cộng hưởng+duyên+kình địch+Ngựa Ô+thẻ).", src: "J462 06/12", warn: null },
  "ranked.title_dh": { def: 10, min: 1, max: 1000, unit: "trận", desc: "Danh hiệu Ngựa Ô: số trận thắng với ≥2 ninja Ngựa Ô.", src: "J462 06/12", warn: null },
  "ranked.bounty_pick": { def: 0.34, min: 0, max: 1, unit: "tỉ lệ", desc: "Xác suất một lượt ghép/đổi đối thủ bốc người BỊ TRUY NÃ (còn lại bốc đều trong tầm RP). 1 = luôn ưu tiên truy nã như bản cũ (bảng ít người ⇒ lặp top 2–3).", src: "J482 06/12", warn: null },
  "ranked.seal_on": { def: 1, min: 0, max: 1, unit: "", desc: "Ấn Phong Thủ: bên thủ cấm sẵn 1 nhân vật của bên công (công khai). 0 = tắt.", src: "J462 v4 06/12", warn: null },
  "ranked.bo3_tier": { def: 4, min: 0, max: 99, unit: "bậc", desc: "Từ bậc này (0 Hạ Nhẫn … 4 Kage, 5 Truyền Thuyết) mỗi lần khiêu chiến là LOẠT Bo3. 99 = tắt.", src: "J462 v4 đợt C", warn: null },
  "ranked.bo5_tier": { def: 5, min: 0, max: 99, unit: "bậc", desc: "Từ bậc này mỗi lần khiêu chiến là LOẠT Bo5 (ưu tiên hơn Bo3). 99 = tắt.", src: "J462 v4 đợt C", warn: null },
  "ranked.ser_sweep": { def: 0.2, min: 0, max: 1, unit: "tỉ lệ", desc: "Thắng trắng loạt (2–0 / 3–0) ⇒ RP thắng ×(1 + giá trị).", src: "J462 v4 đợt C", warn: null },
  "ranked.ser_end_lock": { def: 7200, min: 0, max: 86400, unit: "giây", desc: "Khoảng cuối mùa chỉ đánh Bo1 (không mở loạt mới); loạt còn dở lúc chốt mùa bị xử thua phần còn lại.", src: "J462 v4 đợt C" },
  "ranked.ser_ttl": { def: 3600, min: 1, max: 86400, unit: "giây", desc: "Bỏ dở loạt quá lâu ⇒ các ván còn lại xử thua (chống treo loạt né thua). Đặt nhỏ chỉ để test.", src: "J462 v4 đợt C", warn: "< 600 giây làm người rớt mạng thua oan" },
  "ranked.cup_on": { def: 1, min: 0, max: 1, unit: "", desc: "Giải Đấu Hạng cuối tuần (Top 16 liên server, Bo3 engine tự đánh) + Dự đoán bằng phiếu. 0 = tắt.", src: "J462 v4 đợt D", warn: null },
  "ranked.card_def": {
    def: 0.12, min: 0, max: 1, unit: "×",
    desc: "Bí Thuật Thiết Bích: hàng trước + giữa +máu/thủ.",
    src: "J462 05/12", warn: null,
  },
  "ranked.card_atk": {
    def: 0.15, min: 0, max: 1, unit: "×",
    desc: "Bí Thuật Ám Sát: hàng sau +công.",
    src: "J462 05/12", warn: null,
  },
  "ranked.card_all": {
    def: 0.06, min: 0, max: 1, unit: "×",
    desc: "Bí Thuật Bão Táp: cả đội +công.",
    src: "J462 05/12", warn: null,
  },
  "ranked.card_win": {
    def: 1.5, min: 1, max: 3, unit: "×",
    desc: "Lá khắc được lá địch: lá địch mất tác dụng, lá mình × hệ số này.",
    src: "J462 05/12", warn: null,
  },
  "ranked.meta_min": {
    def: 20, min: 1, max: 1000, unit: "trận",
    desc: "Báo cáo Meta: tối thiểu số trận để xếp tỉ lệ thắng ninja.",
    src: "J462 05/12", warn: null,
  },
  "ranked.title_streak": {
    def: 8, min: 1, max: 100, unit: "trận",
    desc: "Danh hiệu Bất Bại: chuỗi thắng tối thiểu.",
    src: "J462 05/12", warn: null,
  },
  "ranked.title_bounty": {
    def: 3, min: 1, max: 100, unit: "lần",
    desc: "Danh hiệu Thợ Săn Tiền Thưởng: hạ truy nã tối thiểu.",
    src: "J462 05/12", warn: null,
  },
  "ranked.title_wall": {
    def: 10, min: 1, max: 1000, unit: "trận",
    desc: "Danh hiệu Bức Tường Thép: thủ thắng tối thiểu.",
    src: "J462 05/12", warn: null,
  },
  "ranked.title_upset": {
    def: 5, min: 1, max: 1000, unit: "trận",
    desc: "Danh hiệu Lấy Yếu Thắng Mạnh: thắng đội mạnh hơn ≥10% tối thiểu.",
    src: "J462 05/12", warn: null,
  },

  // J406 Thiền Chakra — quà thời gian online (online_gift.js, data/online_chakra.json).
  "online.enabled": {
    def: 1, min: 0, max: 1, unit: "0/1",
    desc: "Bật Thiền Chakra (quà theo thời gian mở game, 6 Ấn/ngày + chuỗi tuần). 0 = ẩn biểu tượng, từ chối nhận.",
    src: "J406 — người dùng 24/11",
    warn: null,
  },
  "online.min_lv": {
    def: 5, min: 0, max: 200, unit: "cấp",
    desc: "Cấp đội tối thiểu để thấy và tích thời gian Thiền Chakra (0 = mọi cấp). Chặn acc rác treo lấy KC.",
    src: "J406 — prod 24/11 cấp trung vị 14",
    warn: null,
  },
  // J366 Lễ Hội Tuyết Trắng (xmas.js, data/xmas_2026.json). Ngày theo NGÀY GAME (đổi lúc reset_hour = 05:00).
  "xmas.enabled": {
    def: 0, min: 0, max: 1, unit: "0/1",
    desc: "Bật Lễ Hội Tuyết Trắng (Giáng sinh). 0 = ẩn hoàn toàn. Bật xong mới tính pha theo xmas.from/to/shop_end.",
    src: "J366 — PLAN.md v2 (người dùng 21-22/11)",
    warn: null,
  },
  "xmas.from": {
    def: 20261212, min: 0, max: 99991231, unit: "YYYYMMDD",
    desc: "Ngày MỞ Lễ Hội (từ 05:00). Trước ngày này: chỉ xem trước (teaser), không nhận/đổi được.",
    src: "J364 quyết định 21/11: mở thứ Bảy 12/12",
    warn: null,
  },
  "xmas.to": {
    def: 20270103, min: 0, max: 99991231, unit: "YYYYMMDD",
    desc: "Ngày CUỐI còn hoạt động (lịch, nhiệm vụ, vòng quay, mua Chocolate) — hết lúc 05:00 hôm sau.",
    src: "J364 PLAN.md mục 3",
    warn: null,
  },
  "xmas.shop_end": {
    def: 20270105, min: 0, max: 99991231, unit: "YYYYMMDD",
    desc: "Tiệm Tất + nhận mốc vòng quay ĐÓNG lúc 05:00 ngày này (cho tiêu nốt Tất dư sau xmas.to).",
    src: "J364 PLAN.md mục 3",
    warn: null,
  },
  "xmas.min_lv": {
    def: 10, min: 0, max: 200, unit: "cấp",
    desc: "Cấp đội tối thiểu để thấy và tham gia Lễ Hội Tuyết Trắng (0 = mọi cấp). Dưới cấp: ẩn biểu tượng, từ chối mọi thao tác/gói nạp/vòng quay, chưa đếm ngày lịch. Nhiệm vụ có tính năng chưa mở theo cấp (Đấu trường 10, Tranh Bá/Cứ điểm 30, Tháp vô tận 60) tự ẩn.",
    src: "J366d — người dùng 23/11: cấp 10 (= cấp mở Đấu trường, nhiệm vụ nhiều Tất nhất; chặn acc rác lấy lịch 14 ngày)",
    warn: "Tăng cấp giữa mùa: người đang chơi dưới cấp mới sẽ mất biểu tượng (dữ liệu giữ nguyên, đủ cấp lại thấy).",
  },
  "xmas.choco_sell": {
    def: 1, min: 0, max: 1, unit: "0/1",
    desc: "Công tắc bán Chocolate (vé Vòng Quay Giáng Sinh) bằng KC. 0 = ngừng bán. Giá + trần/ngày theo thang bậc choco_kc_ladder trong data/xmas_2026.json (50 KC ×3 viên đầu, 120 tới viên 10, 200 tới 20, 500 tới 50, 1.000 tới 100; trần 100/ngày).",
    src: "J366 — thang giá thay giá phẳng xmas.choco_kc/choco_daily (J364); số liệu prod 22/11",
    warn: null,
  },
  "xmas.choco_gold_sell": {
    def: 1, min: 0, max: 1, unit: "0/1",
    desc: "Công tắc bán Chocolate bằng VÀNG (đếm riêng với KC). 0 = ngừng bán. Thang choco_gold_ladder: 2tr vàng ×5 viên đầu, 5tr tới 10, 10tr tới 20; trần 20/ngày.",
    src: "J366 — hố rút vàng cho người nhiều vàng (prod: top có 2–4,5 tỉ vàng)",
    warn: null,
  },
  // J425 Cây Thông Ước Nguyện (xmas_tree.js). Nước = bộ đếm server (không phải vật phẩm). Nguồn: w_* = Nước mỗi đơn vị; cap_* = trần Nước/nguồn/ngày (-1 = không giới hạn, 0 = tắt nguồn).
  "xmas_tree.enabled": {
    def: 0, min: 0, max: 1, unit: "0/1",
    desc: "Bật Cây Thông Ước Nguyện. 0 = ẩn hoàn toàn. Pha theo xmas_tree.from/to (ngày game, đổi 05:00).",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.from": {
    def: 20261212, min: 0, max: 99991231, unit: "YYYYMMDD",
    desc: "Ngày MỞ cây (từ 05:00). Trước đó chỉ xem trước, không tưới/nhận được.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.to": {
    def: 20270103, min: 0, max: 99991231, unit: "YYYYMMDD",
    desc: "Ngày CUỐI cây còn tưới/nhận mốc (hết 05:00 hôm sau).",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.level_max": {
    def: 60, min: 2, max: 200, unit: "cấp",
    desc: "Cấp tối đa của cây. Sau cấp này mỗi lượt tưới cho Điểm Ước Nguyện (wishPts) thay vì EXP cây.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.pity": {
    def: 25, min: 2, max: 100, unit: "lượt",
    desc: "Bảo hiểm bể quà: 25 lượt liên tiếp không ra quà hiếm thì lượt thứ 25 chắc chắn ra hiếm.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.w_login": {
    def: 20, min: 0, max: 1000, unit: "Nước/đơn vị",
    desc: "Đăng nhập: Nước mỗi ngày (J425b: 10→20 để F2P chăm max ~ngày 20/23, dư 3 ngày nghỉ — sim 28/11).",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.cap_login": {
    def: 20, min: -1, max: 100000, unit: "Nước/ngày",
    desc: "Trần Nước từ đăng nhập mỗi ngày.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.w_quest": {
    def: 5, min: 0, max: 1000, unit: "Nước/đơn vị",
    desc: "Mỗi nhiệm vụ Mùa Đông hoàn thành: Nước mỗi nhiệm vụ.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.cap_quest": {
    def: 40, min: -1, max: 100000, unit: "Nước/ngày",
    desc: "Trần Nước từ nhiệm vụ mỗi ngày.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.w_stamina": {
    def: 1, min: 0, max: 1000, unit: "Nước/đơn vị",
    desc: "Tiêu Thể lực: 1 Nước mỗi 6 SP (bên gọi quy đổi thành đơn vị).",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.cap_stamina": {
    def: 30, min: -1, max: 100000, unit: "Nước/ngày",
    desc: "Trần Nước từ Thể lực mỗi ngày.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.w_battle": {
    def: 2, min: 0, max: 1000, unit: "Nước/đơn vị",
    desc: "Đánh Huyết Nguyệt / Boss Guild / Tháp mở rộng có thưởng: Nước mỗi trận.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.cap_battle": {
    def: 20, min: -1, max: 100000, unit: "Nước/ngày",
    desc: "Trần Nước từ trận mỗi ngày.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.w_help": {
    def: 1, min: 0, max: 1000, unit: "Nước/đơn vị",
    desc: "Tưới giúp bạn/guild: Nước cho bên được tưới (bên tưới cũng +1).",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  "xmas_tree.cap_help": {
    def: 5, min: -1, max: 100000, unit: "Nước/ngày",
    desc: "Trần Nước từ tưới giúp mỗi ngày.",
    src: "J425 — V5_CAY_THONG.md §3.1/§3.2/§3.3 (chốt 28/11)",
    warn: null,
  },
  // J425b (chốt lần 2, V5 §7): BỎ "1$ = 10 Nước" (sai tỉ giá 1.000đ = 4$ ⇒ trần chỉ ~1.500đ/ngày). Đường nạp = Vé Cây Thông
  // (gói Noel tree_pass trong xmas_2026.json) ⇒ +pass_daily Nước mỗi ngày. Nước mua (KC/vàng/Vé) KHÔNG vào BXH/ngưỡng cộng đồng.
  "xmas_tree.min_lv": {
    def: 30, min: 0, max: 200, unit: "cấp",
    desc: "Cấp tối thiểu tham gia Cây Thông (chặn acc phụ cày tưới giúp; prod 28/11: 138/173 tài khoản cấp <10).",
    src: "J425b — V5_CAY_THONG.md §7.2 mục 6",
    warn: null,
  },
  "xmas_tree.pass_daily": {
    def: 20, min: 0, max: 1000, unit: "Nước/ngày",
    desc: "Vé Cây Thông: Nước tặng mỗi ngày (tự cộng khi mở cây) tới hết mùa.",
    src: "J425b — V5_CAY_THONG.md §7.2 mục 1",
    warn: null,
  },
  "xmas_tree.sp_per_water": {
    def: 6, min: 1, max: 1000, unit: "Thể lực/Nước",
    desc: "Tiêu bao nhiêu Thể lực thì được 1 Nước (nguồn stamina, trần cap_stamina).",
    src: "J425b — V5_CAY_THONG.md §3.1",
    warn: null,
  },
  "xmas_tree.buy_enabled": {
    def: 1, min: 0, max: 1, unit: "0/1",
    desc: "Bật mua Nước bằng KC/vàng (thang giá kc_ladder/gold_ladder trong xmas_tree_2026.json, mỗi bậc = 1 lượt = 10 Nước).",
    src: "J425b — V5_CAY_THONG.md §7.2 mục 2–3",
    warn: null,
  },
  "season.theme": {
    def: 0, min: 0, max: 2, unit: "0/1/2",
    desc: "Hiệu ứng mùa ở làng: 0 = TẮT (mặc định), 1 = Giáng sinh (tuyết trắng rơi), 2 = Tết (cánh hoa mai/đào rơi). Ngoài khung season.from-season.to thì server coi như 0.",
    src: "J339 — yêu cầu người dùng 19/11 (Giáng sinh; dùng lại cho Tết)",
    warn: null,
  },
  "season.from": {
    def: 0, min: 0, max: 99991231, unit: "YYYYMMDD",
    desc: "Ngày BẮT ĐẦU hiệu ứng mùa (YYYYMMDD, giờ UTC+7). 0 = không giới hạn.",
    src: "J339 — yêu cầu người dùng 19/11",
    warn: null,
  },
  "season.to": {
    def: 0, min: 0, max: 99991231, unit: "YYYYMMDD",
    desc: "Ngày KẾT THÚC hiệu ứng mùa (YYYYMMDD, giờ UTC+7, tính cả ngày này). 0 = không giới hạn.",
    src: "J339 — yêu cầu người dùng 19/11",
    warn: null,
  },
  "season.density": {
    def: 60, min: 0, max: 120, unit: "hạt",
    desc: "Số hạt tối đa trên màn của hiệu ứng mùa (0 = không vẽ hạt).",
    src: "J339 — yêu cầu người dùng 19/11",
    warn: null,
  },
  "season.overlay": {
    def: 0, min: 0, max: 1, unit: "0/1",
    desc: "Lớp ảnh phủ làng (tuyết phủ mái). Chỉ có tác dụng KHI đã có res/season/xmas_overlay.png (hoặc tet_overlay.png); thiếu ảnh thì bỏ qua.",
    src: "J339 — yêu cầu người dùng 19/11 (ảnh sẽ có sau)",
    warn: null,
  },
};

const KEYS = Object.keys(DEFS);

// ---------- bộ nhớ ----------
const current = Object.create(null);

function resetCache() {
  for (const k of KEYS) current[k] = DEFS[k].def;
}
resetCache();

function clamp(key, v) {
  const d = DEFS[key];
  if (!d) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(d.max, Math.max(d.min, n));
}

function get(key) {
  const d = DEFS[key];
  if (!d) throw new Error("Tunable không tồn tại: " + key);
  const v = current[key];
  return Number.isFinite(v) ? v : d.def;
}

function snapshot() {
  const out = {};
  for (const k of KEYS) out[k] = get(k);
  return out;
}

// ---------- nạp từ DB ----------
function channelName(schema) {
  const s = String(schema || "").trim();
  const base = process.env.TUNE_CHANNEL_BASE || "ninja_tunables";
  return !s || s === "public" ? base : base + "@" + s;
}

async function reload(q) {
  const out = await q.query(
    "SELECT key, value FROM " + TABLE + " WHERE server_id = $1", [GLOBAL_SERVER]);
  const next = Object.create(null);
  for (const k of KEYS) next[k] = DEFS[k].def;
  for (const r of out.rows) {
    // Giá trị lạ (khoá đã bỏ khỏi code) hoặc ngoài min/max ⇒ kẹp về khoảng hợp lệ, không làm chết server.
    const c = clamp(r.key, r.value);
    if (c !== null) next[r.key] = c;
  }
  Object.assign(current, next);
  return snapshot();
}

let listenClient = null;
let listening = false;

async function init(pool) {
  await reload(pool);
  if (listening) return snapshot();
  listening = true;
  let client;
  try {
    client = await pool.connect();
  } catch (e) {
    listening = false;
    return snapshot();
  }
  listenClient = client;
  client.on("error", () => { listening = false; listenClient = null; });
  client.on("notification", (msg) => {
    reload(client).catch(() => { /* DB tạm lỗi: giữ giá trị đang có */ });
  });
  try {
    const { rows } = await client.query("SELECT current_schema() AS schema");
    const ch = channelName(rows[0] && rows[0].schema);
    await client.query(AC.listenSql(ch));
  } catch (e) {
    listening = false;
  }
  return snapshot();
}

// Nhả kết nối LISTEN (kết nối này giữ một client của pool mãi) — dừng tiến trình/test không bị treo.
function close() {
  const c = listenClient;
  listenClient = null;
  listening = false;
  if (!c) return;
  try { c.removeAllListeners("notification"); c.release(); } catch (e) { /* đã đóng */ }
}

// Giá trị mặc định + min/max + mô tả cho console admin (một nguồn duy nhất).
function definitions() {
  return KEYS.map((k) => Object.assign({ key: k }, DEFS[k]));
}

module.exports = {
  DEFS, KEYS, TABLE, GLOBAL_SERVER, get, snapshot, reload, init, close, definitions, resetCache, clamp, channelName,
};
