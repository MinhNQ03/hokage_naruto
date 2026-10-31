// Chapter list + chat/treasure/gift handlers. Loaded last (z_ prefix) so it overrides earlier stubs.
const fs = require("fs");
const path = require("path");
const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"), "utf8"));
const NOW = () => Math.floor(Date.now() / 1000);
const S = require("../state");

// Fresh account: only the tutorial chapter 50001 (LoginLogic skips it, but it reads
// chapters["1"][0].chapter_id without a guard, so the list must not be empty). Stage records use
// `star` (Map.js reads .star; `star_num` made the map star bar NaN and render full).
// star = 0: a new account has cleared NO stage. (T4c: the row said star 3, i.e. "ải đã 3 sao" — seed
// left over from the old mock.)
const commonChapters = [{ chapter_id: 50001, star: 0 }];

// Client reads these mode keys. Modes "2"/"3"/"4"/"5"/"8"/"16" have no config rows in this build,
// so they are present but empty (no content to show) instead of missing.
const ChapterInfo = () => ({
  chapters: { "1": commonChapters, "2": [], "3": [], "4": [], "5": [], "8": [], "16": [] },
});

module.exports = {
  ChapterInfo,
  ChatMessage: () => ({ chats: [] }),
  // Id nhân vật thật (T5a: id trong DB), không phải hằng số 1 của mock cũ — chat/danh sách đen dùng id này.
  GetPlayerId: () => ({ playerId: S.currentPlayerId(), chat: { player_id: S.currentPlayerId(), send_to: 0, value: "" } }),
  Chat: (params) => ({ chat: { player_id: S.currentPlayerId(), send_to: (params && params[1]) || 0, value: (params && params[0]) || "", send_time: NOW() } }),
  BlackList: () => ({ blacks: [] }),
  DugTreasure: () => ({ treasure: { type: 1, item_id: 20001, amount: 1 } }),
  PlayerTreasure: () => ({ treasures: [] }),
  FiveStar: () => ({ items: [] }),
  DailyGet: (params) => ({ key: (params && params[0]) || "", value: 0 }),
  UseItem: (params) => ({ items: [], use_item_id: (params && params[0]) || 0 }),
  UseGiftBagCode: () => ({ items: [] }),
};
