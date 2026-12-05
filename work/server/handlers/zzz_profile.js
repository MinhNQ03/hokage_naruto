// Player profile numbers (name + avatar + avatar frame). Everything the player can change about
// their character identity answers through here, and every one of them has to really change the
// value the client reads back:
//  - CreateRole [name]  — rename; answer `{}` only (CreateRoleView.js:100-119).
//  - ChangeIcon [iconId] — SelectHeadView.js:134, MainScene.js:1356.
//  - ChangeFrame [frameId] — SelectFrameView.js:143.
// The server pushes PlayerAttr whenever attr changes (index.js:226-235), which is what
// EventConst.updatePlayTeamName / the HUD read (Player.js:300-330).
const S = require("../state");
const NAMES = require("../name_index");
const { E } = require("../errors");

// Avatar frame (SelectFrameView.js:143) picks an item with item_type 10; Player.js:649 getFrame reads
// the frame as floor(icon / 100000), so the frame lives in the high part of `icon`.
const LBR = require("../lb_reward");
const LB_IDS = require("../lb_ids");   // tên món khi báo "chưa sở hữu" (khung/avatar động đến từ nhiều nguồn: BXH, sự kiện, Đấu Hạng…)
const HEADFRAME = 10; // ConfigItem.js ITEMTYPE_HEADFRAME
const frameCfg = {};
for (const r of S.CONFIG.item) if (Number(r.item_type) === HEADFRAME) frameCfg[Number(r.id)] = r;
// Ảnh đại diện: `Config.player_head[icon_id]` (Config.js:1041) — mỗi dòng nói CÁCH mở: type1 = sở hữu
// ninja `hero_id`, type2 = ninja đó đạt bậc thức tỉnh (Hero.QUALITY_JUEXING = 12), type3 = có vật phẩm
// `itme_id` (Config.js:1036 đọc cột `itme_id`). Client kiểm đúng 3 điều này ở MainScene.checkPlayerHead
// (:1354-1398) rồi tự gửi lại 10020 nếu không hợp lệ — server phải là nguồn sự thật (T4c).
const headCfg = {};
for (const r of S.CONFIG.player_head) headCfg[Number(r.icon_id)] = r;
const QUALITY_JUEXING = 12; // Hero.QUALITY_JUEXING (Hero.js:1077)

// Rename rules (docs/game_spec/account.md mục 2): Cache.maxPlayerNameLength = 15 for locale vn
// (Cache.js:215), no control characters / emoji, unique display name per server,
// CHANGE_NAME_COST_STONE diamonds — free while the character has no name yet.
const NAME_MAX = 15;
const BANNED_NAME = /[\u0000-\u001f\u007f\uD800-\uDFFF\uFFFD]/; // control chars + emoji (surrogate pairs)
// Mã lỗi đặt tên (Command.js:355-357) nằm trong catalogue chung: server/errors.js (T3q5).

const renameCost = (currentName) => (String(currentName || "").trim() ? Number(S.GV.CHANGE_NAME_COST_STONE) || 0 : 0);

module.exports = {
  CreateRole: (params = []) => {
    const name = String((Array.isArray(params) && params[0]) || "").trim();
    if (!name) return E.nameInvalid("Tên nhân vật không được để trống");
    if (name.length > NAME_MAX) return E.nameInvalid("Tên nhân vật tối đa " + NAME_MAX + " ký tự");
    if (BANNED_NAME.test(name)) return E.nameInvalid("Tên nhân vật chứa ký tự cấm");

    const old = String(S.attr.team_name || "");
    const serverId = Number(S.server_id) || 0;
    const myId = Number(S.player.id) || 0;
    if (NAMES.nameTaken(serverId, name, myId)) return E.nameTaken();

    const cost = renameCost(old);
    if (cost > 0 && (Number(S.attr.stone) || 0) < cost) {
      return E.stone(cost);
    }
    if (cost > 0) S.attr.stone -= cost;
    S.attr.team_name = name;
    NAMES.releaseName(serverId, old);
    NAMES.reserveName(serverId, name, myId);
    return {};
  },
  ChangeIcon: (params = []) => {
    const id = Number(params[0]);
    if (!id) return E.invalidMsg("Ảnh đại diện không hợp lệ");
    // T303 (19/11): client gốc MainScene.checkPlayerHead tự gửi ChangeIcon(10020) MỖI LẦN dựng MainScene khi id avatar
    // không có trong ConfigData ⇒ avatar động (9001+) bị đổi về Naruto sau mỗi lần đăng nhập/về làng. Đang mang avatar
    // động CÒN QUYỀN ⇒ bỏ qua lệnh tự động đó (vá ngay cho mọi bản client, kể cả máy chưa nhận cập nhật nóng).
    // params[1] === 1 = người chơi TỰ CHỌN ở màn Đổi avatar (SelectHeadView, client từ T303) ⇒ vẫn đổi bình thường.
    const curHead = (Number(S.attr.icon) || 0) % 100000;
    if (id === 10020 && Number(params[1]) !== 1 && LBR.isLbId(curHead) && LBR.owns(S, curHead)) return {};
    // Đang dùng ảnh này rồi thì không cần kiểm lại (client gửi lại ảnh cũ sau khi đổi khung).
    if (id === (Number(S.attr.icon) || 0) % 100000) return {};
    // T185: avatar động quà top 1 BXH Lực chiến (9001/9002) — không có trong ConfigData, chỉ chủ quà được đổi.
    if (LBR.isLbId(id)) {
      if (!LBR.owns(S, id)) return E.invalidMsg("Bạn chưa sở hữu " + (LB_IDS.title(id) || "avatar này"));
      S.attr.icon = Math.floor((Number(S.attr.icon) || 0) / 100000) * 100000 + id;
      return {};
    }
    const head = headCfg[id];
    if (!head) return E.invalidMsg("Ảnh đại diện không có trong bản test");
    const hero = S.heroes[Number(head.hero_id)];
    const owned = (Number(head.type1) === 1 && !!hero)
      || (Number(head.type2) === 1 && !!hero && Number(hero.quality) >= QUALITY_JUEXING)
      || (Number(head.type3) === 1 && (Number(S.items[Number(head.itme_id)]) || 0) > 0);
    if (!owned) return E.invalidMsg("Bạn chưa mở ảnh đại diện này");
    // Khung nằm ở phần CAO của `icon` (Player.js:649 getFrame = floor(icon/100000)); gán thẳng `icon = id`
    // xoá khung đang dùng (#141). Cùng công thức với ChangeFrame bên dưới.
    S.attr.icon = Math.floor((Number(S.attr.icon) || 0) / 100000) * 100000 + id;
    return {};
  },
  ChangeFrame: (params = []) => {
    const frame = Number(params[0]);
    if (!Number.isFinite(frame) || frame < 0) return E.invalidMsg("Khung ảnh đại diện không hợp lệ");
    if (LBR.isLbId(frame)) {
      if (!LBR.owns(S, frame)) return E.invalidMsg("Bạn chưa sở hữu " + (LB_IDS.title(frame) || "khung này"));
      S.attr.icon = frame * 100000 + (Number(S.attr.icon) || 0) % 100000;
      return {};
    }
    if (frame !== 0) {
      const row = frameCfg[frame];
      if (!row) return E.invalidMsg("Khung ảnh đại diện không có trong bản test");
      // Điều kiện mở khung = đúng luật client SelectFrameView.js:26-64: quality 1 = theo CẤP VIP
      // (`sell_price` là mức VIP cần; khung SVIP 21..25 là VIP 16..20), quality 2 = phải CÓ vật phẩm khung
      // trong túi (khung sự kiện/Đấu trường/Discord 801..811).
      const needVip = frame >= 21 && frame <= 25 ? frame - 5 : Number(row.sell_price) || 0;
      const byVip = Number(row.quality) === 1 && (Number(S.attr.vip_lv) || 0) >= needVip;
      const byItem = Number(row.quality) === 2 && (Number(S.items[frame]) || 0) > 0;
      if (!byVip && !byItem) return E.invalidMsg("Bạn chưa mở khung ảnh đại diện này");
    }
    S.attr.icon = frame * 100000 + (Number(S.attr.icon) || 0) % 100000;
    return {};
  },
};
