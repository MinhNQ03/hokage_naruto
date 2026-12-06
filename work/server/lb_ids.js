// J286: BẢNG CHUNG cho "id ĐỘNG" — khung động (901..999) và avatar động (9001..9004). Chúng KHÔNG phải
// vật phẩm ConfigData: client tự vẽ từ bảng `LbReward.CFG` (client/src/baseModel/Player.js:22-35) và
// quyền dùng đọc từ `attr.lb_owned` (server/state.js syncFrameIds). Trước J286 admin console chỉ liệt kê
// ConfigData.item nên GM không chọn được các id này ⇒ không tặng được.
//
// Tên ở đây lấy ĐÚNG chuỗi `name` của client (một nguồn duy nhất cho server + admin + test; không chép
// tay hai nơi). File này cố tình KHÔNG require gì (không DB, không state) để admin console nạp được mà
// không kéo theo pool của game server.
const FRAME_MIN = 901, FRAME_MAX = 999;

// kind: "frame" = khung avatar động (item_type 10), "head" = avatar động (item_type 11).
const CFG = {
  901: { kind: "frame", name: "TOP NẠP SERVER" },
  902: { kind: "frame", name: "TOP LỰC CHIẾN" },
  903: { kind: "frame", name: "TOP NẠP" },
  904: { kind: "frame", name: "Khung Băng Vương" },
  // J399: khung động phối màu riêng (client LbReward.CFG f905–f908, tools/dynhead/frames.py)
  905: { kind: "frame", name: "Khung Tử Lôi" },
  906: { kind: "frame", name: "Khung Huyết Ấn" },
  907: { kind: "frame", name: "Khung Lam Phượng" },
  908: { kind: "frame", name: "Khung Đêm Tuyết Trắng" },
  // J425d: Cây Thông Ước Nguyện (client f909/f910, tools/xmas/frame909.py)
  909: { kind: "frame", name: "Khung Đèn Thông" },
  910: { kind: "frame", name: "Khung Sao Ước Nguyện" },
  // J462: Đấu Hạng Nhẫn Giả (client LbReward.CFG f911–f914, tools/ranked/frames_ranked.py)
  911: { kind: "frame", name: "Khung Truyền Thuyết" },
  912: { kind: "frame", name: "Khung Kage Đấu Hạng" },
  913: { kind: "frame", name: "Khung Đệ Nhất Nhẫn Giả" },
  914: { kind: "frame", name: "Khung Vô Địch Giải Tuần" },
  // J488: khung lấy từ game tham khảo (client f915–f918, tools/dynhead/frames_ref.py); 915–917 = quà top BXH tháng 12.
  915: { kind: "frame", name: "Khung Kim Vương" },
  916: { kind: "frame", name: "Khung Đông Tuyết" },
  917: { kind: "frame", name: "Khung Vân Khói" },
  918: { kind: "frame", name: "Khung Bí Đỏ" },
  9001: { kind: "head", name: "Avatar Naruto" },
  9002: { kind: "head", name: "Avatar Sasuke" },
  9003: { kind: "head", name: "Avatar Itachi" },
  9004: { kind: "head", name: "Avatar Naruto Cửu Vĩ" },
};
const LIST = Object.keys(CFG).map(Number).sort((a, b) => a - b);

function cfg(id) {
  const n = Number(id);
  return Object.prototype.hasOwnProperty.call(CFG, n) ? CFG[n] : null;
}
// Tên đầy đủ để hiện trong ô chọn của admin: "Khung động TOP NẠP" / "Avatar động Naruto Cửu Vĩ".
function title(id) {
  const c = cfg(id);
  if (!c) return "";
  return (c.kind === "frame" ? "Khung động " : "Avatar động ") + c.name.replace(/^(Avatar|Khung) /, "");
}
// Nhãn LOẠI ở cột phải của dòng chọn (khớp nhãn item_type 10/11 của ConfigData).
function label(id) {
  const c = cfg(id);
  return c ? (c.kind === "frame" ? "Khung avatar động" : "Avatar động") : "";
}
// Kho quyền sở hữu VĨNH VIỄN trong characters.data.misc (khung: misc.framesOwned từ J283).
function ownedKey(id) {
  const c = cfg(id);
  return c ? (c.kind === "head" ? "headsOwned" : "framesOwned") : "";
}

function isFrameId(id) {
  const n = Number(id);
  return n >= FRAME_MIN && n <= FRAME_MAX;
}
// Chỉ 4 avatar đã có trong client LbReward.CFG — id khác trong dải 9000 KHÔNG có ảnh để vẽ.
function isHeadId(id) {
  return LIST.some((x) => CFG[x].kind === "head" && x === Number(id));
}
function isLbId(id) {
  return isFrameId(id) || isHeadId(id);
}

module.exports = { CFG, LIST, FRAME_MIN, FRAME_MAX, cfg, title, label, ownedKey, isFrameId, isHeadId, isLbId };
