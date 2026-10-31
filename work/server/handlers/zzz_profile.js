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

// Avatar frame (SelectFrameView.js:143) picks an item with item_type 10; Player.js:649 getFrame reads
// the frame as floor(icon / 100000), so the frame lives in the high part of `icon`.
const HEADFRAME = 10; // ConfigItem.js ITEMTYPE_HEADFRAME
const frameIds = new Set(S.CONFIG.item.filter((r) => Number(r.item_type) === HEADFRAME).map((r) => Number(r.id)));

// Rename rules (docs/game_spec/account.md mục 2): Cache.maxPlayerNameLength = 15 for locale vn
// (Cache.js:215), no control characters / emoji, unique display name per server,
// CHANGE_NAME_COST_STONE diamonds — free while the character has no name yet.
const NAME_MAX = 15;
const BANNED_NAME = /[\u0000-\u001f\u007f\uD800-\uDFFF\uFFFD]/; // control chars + emoji (surrogate pairs)
const ERR_NAME_INVALID = 12000; // Command.js:355 TEAM_NAME_VAILD
const ERR_NAME_EXISTS = 12001;  // Command.js:356 TEAM_NAME_EXISTS
const ERR_NOT_ENOUGH = 12002;   // Command.js:357 GOLD_NOT_ENOUGH

const renameCost = (currentName) => (String(currentName || "").trim() ? Number(S.GV.CHANGE_NAME_COST_STONE) || 0 : 0);

module.exports = {
  CreateRole: (params = []) => {
    const name = String((Array.isArray(params) && params[0]) || "").trim();
    if (!name) return { error: { code: ERR_NAME_INVALID, msg: "Tên nhân vật không được để trống" } };
    if (name.length > NAME_MAX) return { error: { code: ERR_NAME_INVALID, msg: "Tên nhân vật tối đa " + NAME_MAX + " ký tự" } };
    if (BANNED_NAME.test(name)) return { error: { code: ERR_NAME_INVALID, msg: "Tên nhân vật chứa ký tự cấm" } };

    const old = String(S.attr.team_name || "");
    const serverId = Number(S.server_id) || 0;
    const myId = Number(S.player.id) || 0;
    if (NAMES.nameTaken(serverId, name, myId)) return { error: { code: ERR_NAME_EXISTS, msg: "Tên nhân vật đã có người dùng" } };

    const cost = renameCost(old);
    if (cost > 0 && (Number(S.attr.stone) || 0) < cost) {
      return { error: { code: ERR_NOT_ENOUGH, msg: "Không đủ kim cương để đổi tên (" + cost + ")" } };
    }
    if (cost > 0) S.attr.stone -= cost;
    S.attr.team_name = name;
    NAMES.releaseName(serverId, old);
    NAMES.reserveName(serverId, name, myId);
    return {};
  },
  ChangeIcon: (params = []) => {
    const id = Number(params[0]);
    if (!id) return { error: { code: 1, msg: "Ảnh đại diện không hợp lệ" } };
    S.attr.icon = id;
    return {};
  },
  ChangeFrame: (params = []) => {
    const frame = Number(params[0]);
    if (!Number.isFinite(frame) || frame < 0) return { error: { code: 1, msg: "Khung ảnh đại diện không hợp lệ" } };
    if (frame !== 0 && !frameIds.has(frame)) return { error: { code: 1, msg: "Khung ảnh đại diện không có trong bản test" } };
    S.attr.icon = frame * 100000 + (Number(S.attr.icon) || 0) % 100000;
    return {};
  },
};
