// Player profile numbers (avatar + avatar frame). ChangeIcon [iconId] is sent by SelectHeadView.js:134 and
// MainScene.js:1356; ChangeFrame [frameId] by SelectFrameView.js:143. Both answered `{}` before, so the
// picked avatar/frame never appeared.
const S = require("../state");

// Avatar frame (SelectFrameView.js:143) picks an item with item_type 10; Player.js:649 getFrame reads
// the frame as floor(icon / 100000), so the frame lives in the high part of `icon`.
const HEADFRAME = 10; // ConfigItem.js ITEMTYPE_HEADFRAME
const frameIds = new Set(S.CONFIG.item.filter((r) => Number(r.item_type) === HEADFRAME).map((r) => Number(r.id)));

module.exports = {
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
