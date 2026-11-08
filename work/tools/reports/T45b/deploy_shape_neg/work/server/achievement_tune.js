// J67 — LUẬT của bảng thành tựu "Kêu gọi bạn hữu" (target_type 4, id 40001..40026), áp lên
// `CONF.achievement` lúc server khởi động (state.js gọi `tune(CONFIG)` ngay sau khi nạp ConfigData,
// TRƯỚC khi bất kỳ handler nào dựng bảng tra `achById`).
//
// Chủ game chốt: chỉ còn các mốc `target_count` 5, 10, 15, ..., 70 (GIỮ NGUYÊN id của dòng có mốc đó:
// 40001, 40006, 40011, 40016, 40017..40026); mỗi mốc thưởng đúng 50 kim cương + 500 thể lực; bỏ các
// dòng giữa (40002-40005, 40007-40010, 40012-40015); `pre_id` nối lại theo mốc kề trước.
//
// Số hiệu thưởng lấy từ `state.grantTask` ("task" numbering, state.js): type 5 = kim cương (`stone`),
// type 8 = thể lực (`sp`) — đúng ô item1_type/item2_type của ConfigData (baseModel/Honor.js:26-40).
// CÙNG LUẬT ở client `mainCtrl/Config.js` (initAchievement, sau vòng nạp) — một nguồn luật mỗi phía,
// KHÔNG sửa ConfigData cho phần này.
//
// Người đã nhận thưởng id cũ: cờ đã nhận nằm trong `S.misc.achievements` và giữ nguyên; các dòng bị bỏ
// không còn trong bảng nên không nhận lại được, còn chuỗi mốc mới chỉ đòi mốc kề trước ĐÃ GIỮ (người
// từng nhận 40007 chắc chắn đã nhận 40006) nên không kẹt chuỗi.

const TARGET_TYPE = 4;
const ID_MIN = 40001;
const ID_MAX = 40026;
const STEP = 5;
const MAX_COUNT = 70;
// TaskReward: 5 = kim cương, 8 = thể lực (state.js giveRewards numbering "task").
const REWARDS = [
  { type: 5, item_id: 0, amount: 50 },
  { type: 8, item_id: 0, amount: 500 },
];

const inRange = (id) => id >= ID_MIN && id <= ID_MAX;
const isMilestone = (count) => count >= STEP && count <= MAX_COUNT && count % STEP === 0;

// Áp luật lên mảng `achievement` của ConfigData (sửa tại chỗ, trả về mảng mới).
function tune(CONF) {
  const rows = (CONF && CONF.achievement) || [];
  const keep = [];
  const keptIds = new Set();
  for (const r of rows) {
    const id = Number(r && r.id) || 0;
    if (!inRange(id) || (Number(r.target_type) || 0) !== TARGET_TYPE) continue;
    if (!isMilestone(Number(r.target_count) || 0)) continue;
    keep.push(r);
    keptIds.add(id);
  }
  // Bỏ đúng các dòng target_type 4 trong khoảng 40001..40026 không phải mốc.
  CONF.achievement = rows.filter((r) => {
    const id = Number(r && r.id) || 0;
    if (!inRange(id) || (Number(r.target_type) || 0) !== TARGET_TYPE) return true;
    return keptIds.has(id);
  });

  keep.sort((a, b) => (Number(a.target_count) || 0) - (Number(b.target_count) || 0));
  let pre = 0;
  for (const r of keep) {
    r.pre_id = pre;
    r.item1_type = REWARDS[0].type; r.item1_id = REWARDS[0].item_id; r.item1_count = REWARDS[0].amount;
    r.item2_type = REWARDS[1].type; r.item2_id = REWARDS[1].item_id; r.item2_count = REWARDS[1].amount;
    r.item3_type = 0; r.item3_id = 0;
    if ("item_3_count" in r) r.item_3_count = 0;
    pre = Number(r.id);
  }
  return CONF.achievement;
}

module.exports = { tune, isMilestone, inRange, TARGET_TYPE, ID_MIN, ID_MAX, STEP, MAX_COUNT, REWARDS };
