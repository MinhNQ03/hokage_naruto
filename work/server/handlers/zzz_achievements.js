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
  for (const i of [1, 2, 3]) {
    const t = Number(row["item" + i + "_type"]) || 0;
    if (!t) continue;
    rewards.push({ type: t, item_id: Number(row["item" + i + "_id"]) || 0, amount: Number(row["item" + i + "_count"]) || 1 });
  }
  S.grantTask(rewards);
}

// Điều kiện nhận thưởng (#112): dòng `pre_id` chỉ mở sau khi dòng đó ĐÃ NHẬN, và phải ĐẠT `target_type`.
// Client tự ẩn nút khi chưa đạt (HonorMain.updateHonorReach:216-266) nhưng server KHÔNG được tin client —
// bug #112: gọi thẳng ReceiveAchievement[10002] (chưa qua ải 50012, chưa nhận 10001) vẫn được +20 KC.
// Bảng điều kiện dưới đây chép đúng luật của client, đọc từ state của CHÍNH nhân vật.
const starPage = (difficult) => S.miscGet("fightProgress", () => ({}))[difficult] || {};

function reached(row) {
  const type = Number(row.target_type) || 0;
  const need = Number(row.target_count) || 0;
  const tid = Number(row.target_id) || 0;
  const prog = S.miscGet("fightProgress", () => ({}));
  switch (type) {
    case 1: { // đã qua ải target_id (bất kỳ độ khó nào client xếp ải đó vào: thường/tinh anh/anh hùng)
      for (const d of Object.keys(prog)) if (prog[d] && Number(prog[d][tid]) > 0) return true;
      return false;
    }
    case 3: return Number(S.attr.team_lv) >= need;
    case 4: return Object.keys(S.heroes).length >= need;
    case 5: return Boolean(S.heroes[tid]);
    case 6: { // số ninja đã tiến giai tới bậc target_id (2 = Chunin … 7 = Kage)
      let n = 0;
      for (const id of Object.keys(S.heroes)) if (Number(S.heroes[id].quality) >= tid) n += 1;
      return n >= need;
    }
    case 7: { // hạng cao nhất từng đạt của Đấu trường ≤ target_count (client: best_rank > 0 && <= count)
      const best = Number(S.arena.best_rank) || 0;
      return best > 0 && best <= need;
    }
    case 8: { // rương sao: tổng sao của TRANG độ khó target_quality ≥ target_count (MapMain.js:820-840)
      const page = starPage(Number(row.target_quality) || 0);
      let stars = 0;
      for (const k of Object.keys(page)) stars += Number(page[k]) || 0;
      return stars >= need;
    }
    default: return false; // target_type lạ: không đoán, từ chối
  }
}

module.exports = {
  ReceiveAchievement: (params = []) => {
    const id = Number((params || [])[0]);
    const row = achById[id];
    if (!row) return E.achMissing();
    if (claimed()[id]) return E.achClaimed();
    // Chuỗi `pre_id`: dòng trước phải đã nhận (HonorMain.js:132 ẩn dòng sau cho tới khi nhận dòng trước).
    const pre = Number(row.pre_id) || 0;
    if (pre && !claimed()[pre]) return E.achNotMet();
    if (!reached(row)) return E.achNotMet();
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
