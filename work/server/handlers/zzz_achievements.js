// Thành tựu (honor) — màn Thành tựu của client đọc `ServerInfo.playerInfo` với các khoá
// `PLAYER_ACHIEVEMENT_<id>` (HonorMain.js:52-58, DropMenu.js:490-500) và nhận thưởng bằng
// `ReceiveAchievement [id]` (HonorItemRender.js:150-151). Trước đây lệnh này trả lỗi "chưa có" nên
// bước hướng dẫn 13–14 (bấm Thành tựu → nhận thưởng) không làm được.
//
// Không cần bảng riêng: ConfigData.achievement có 322 dòng, phần thưởng ở item1/2/3_type/count theo
// TaskReward. Bảng số hiệu + cách trao ở MỘT chỗ: state.grantTask (T3q7) — trước đây file này tự map
// 5 type nên mốc thưởng exp đội (type 3) bị bỏ im lặng. Đã nhận lưu theo nhân vật trong S.misc.
const S = require("../state");
const { E } = require("../errors");

const CONF = S.CONFIG;
const achById = {};
for (const r of CONF.achievement) achById[Number(r.id)] = r;

const claimed = () => S.miscGet("achievements", () => ({}));

function grantRow(row) {
  const rewards = [];
  // Số lượng từng ô: `item1_count`, `item2_count` nhưng ô thứ ba là `item_3_count` (thiếu chữ "3" —
  // đúng như baseModel/Honor.js:39 đọc `config.item_3_count`). Đọc `item3_count` ra undefined ⇒ số
  // lượng rơi về 1, chỉ đúng khi config bằng 1.
  const counts = { 1: row.item1_count, 2: row.item2_count, 3: row.item_3_count };
  for (const i of [1, 2, 3]) {
    const t = Number(row["item" + i + "_type"]) || 0;
    if (!t) continue;
    rewards.push({ type: t, item_id: Number(row["item" + i + "_id"]) || 0, amount: Number(counts[i]) || 1 });
  }
  S.grantTask(rewards);
}

// Điều kiện nhận thưởng (#112): dòng `pre_id` chỉ mở sau khi dòng đó ĐÃ NHẬN, và phải ĐẠT `target_type`.
// Client tự ẩn nút khi chưa đạt (HonorMain.updateHonorReach:215-266) nhưng server KHÔNG được tin client —
// bug #112: gọi thẳng ReceiveAchievement[10002] (chưa qua ải 50012, chưa nhận 10001) vẫn được +20 KC.
// LUẬT của cả 7 loại nằm ở MỘT chỗ: server/achievement_rules.js (số sao của chương: chapter_stars.js) —
// bug #123: bản cũ ở đây hiểu `target_quality` của rương mốc sao là ĐỘ KHÓ nên cộng sao của MỌI chương
// trong một độ khó ⇒ rương sao của chương (target_type 8) không bao giờ nhận được.
const RULES = require("../achievement_rules");

module.exports = {
  ReceiveAchievement: (params = []) => {
    const id = Number((params || [])[0]);
    const row = achById[id];
    if (!row) return E.achMissing();
    if (claimed()[id]) return E.achClaimed();
    // Chuỗi `pre_id`: dòng trước phải đã nhận (HonorMain.js:132 ẩn dòng sau cho tới khi nhận dòng trước).
    const pre = Number(row.pre_id) || 0;
    if (pre && !claimed()[pre]) return E.achNotMet();
    // Rương mốc sao của chương (#123) + mọi loại khác: luật ở achievement_rules.evaluate.
    const verdict = RULES.evaluate(row);
    // Loại thành tựu mà server CHƯA hiểu phải nói đúng lý do "loại này chưa hiểu", KHÔNG dùng câu
    // "chưa đáp ứng đủ điều kiện" (câu đó sai nghĩa: người chơi không biết phải làm gì thêm).
    if (!verdict.modeled) return E.achUnmodeled(Number(row.target_type) || 0);
    if (!verdict.met) return E.achNotMet();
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
    // J151: file này nạp SAU z_seed_shop.js nên ServerInfo ở đây là bản CHẠY THẬT (loader last-wins) —
    // phải trả cùng khoá thẻ, nếu không Shop/Nhiệm vụ ngày không thấy hạn thẻ của người chơi.
    Object.assign(playerInfo, require("../cards").serverInfoKeys(S.getState()));
    return { playerInfo, serverInfo: { id: Number(S.server_id) || 1, name: "S1 Làng Lá" } };
  },
};
