// Player profile numbers (avatar). ChangeIcon [iconId] is sent by SelectHeadView.js:134 and
// MainScene.js:1356; the old stub answered `{}` so the picked avatar never appeared.
const S = require("../state");

module.exports = {
  ChangeIcon: (params = []) => {
    const id = Number(params[0]);
    if (!id) return { error: { code: 1, msg: "Ảnh đại diện không hợp lệ" } };
    S.attr.icon = id;
    return {};
  },
};
