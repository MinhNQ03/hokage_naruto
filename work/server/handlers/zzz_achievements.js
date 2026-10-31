// Thành tựu (honor) — màn Thành tựu của client đọc `ServerInfo.playerInfo` với các khoá
// `PLAYER_ACHIEVEMENT_<id>` (HonorMain.js:52-58, DropMenu.js:490-500) và nhận thưởng bằng
// `ReceiveAchievement [id]` (HonorItemRender.js:150-151). Trước đây lệnh này trả lỗi "chưa có" nên
// bước hướng dẫn 13–14 (bấm Thành tựu → nhận thưởng) không làm được.
//
// Không cần bảng riêng: ConfigData.achievement có 322 dòng, phần thưởng ở item1/2/3_type/count theo
// TaskReward (1 vật phẩm, 2 trang bị, 4 vàng, 5 kim cương, 8 thể lực — cùng bảng TASK_AWARD của
// zz_events.js). Đã nhận lưu theo nhân vật trong S.misc (tự lưu vào Postgres sau mỗi lệnh).
const S = require("../state");

const CONF = S.CONFIG;
const achById = {};
for (const r of CONF.achievement) achById[Number(r.id)] = r;

// TaskReward -> BOXDROPTYPE (S.grant): 1 item, 2 equip, 4 gold, 5 stone, 8 stamina(sp).
const REWARD_TYPE = { 1: 1, 2: 2, 4: 4, 5: 5, 8: 10 };

const claimed = () => S.miscGet("achievements", () => ({}));

function grantRow(row) {
  for (const i of [1, 2, 3]) {
    const t = Number(row["item" + i + "_type"]) || 0;
    if (!t) continue;
    const type = REWARD_TYPE[t];
    if (!type) continue;
    S.grant({ type, item_id: Number(row["item" + i + "_id"]) || 0, amount: Number(row["item" + i + "_count"]) || 1 });
  }
}

module.exports = {
  ReceiveAchievement: (params = []) => {
    const id = Number((params || [])[0]);
    const row = achById[id];
    if (!row) return { error: { code: 2, msg: "Thành tựu không tồn tại" } };
    if (claimed()[id]) return { error: { code: 3, msg: "Thành tựu này đã nhận thưởng" } };
    claimed()[id] = 1;
    grantRow(row);
    return {};
  },
  // ServerInfo của màn Thành tựu: `playerInfo` map các khoá PLAYER_ACHIEVEMENT_<id> = đã nhận.
  // `ARENA_BEAST_RANK` = hạng cao nhất từng đạt của Đấu trường: thành tựu target_type 7 (70001 top
  // 10000 … 70004 top 100) chỉ mở được khi client có số này (DropMenu.js:453-456 đọc đúng khoá đó, mock
  // cũ không trả nên bốn thành tựu đấu trường không bao giờ nhận được — cùng loại "thiếu hiệu ứng phụ").
  ServerInfo: () => {
    const playerInfo = { PLAYER_ACHIEVEMENT_0: 0 };
    for (const id of Object.keys(claimed())) playerInfo["PLAYER_ACHIEVEMENT_" + id] = 1;
    playerInfo.ARENA_BEAST_RANK = Number(S.arena.best_rank) || 0;
    return { playerInfo, serverInfo: { id: Number(S.server_id) || 1, name: "S1 Làng Lá" } };
  },
};
