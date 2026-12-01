// J448 — 5 bot chơi cùng chủ ở S3. Số liệu lấy từ prod S1/S2 ngày 29/11 (ledger 7 ngày + recharge_orders):
//  · cấp TB theo ngày chơi: N1 17, N2 26, N3 41, N5–6 44–47, N12–18 60–95 (người nạp).
//  · giờ online (giờ VN) — số người-ngày có lệnh theo giờ: đỉnh 7–12h và 21–23h (HOUR_W).
//  · nạp (ví $, 1.000đ = 4$): nhóm nạp nhiều 900–1.230 $/ngày-có-nạp, 7–12/12 ngày, ngày đầu mua đủ thẻ rồi
//    gói 80.000 KC (3008) gần như mỗi ngày; nhóm vừa 650–720 $ (3004/3008 + thẻ tuần); nhóm ít 165–470 $ (3001, thẻ tuần).
//  · lệnh/người/ngày: Sweep ~950, BuyBox ~560, UseItem ~440, AfterFight ~190, LearnEquip ~135, UpgradeSkill ~26.
// follow = nhân vật THẬT bắt đầu mới ở S2 mà bot theo cố định (người dùng 30/11): bot ngày D = người đó ngày D
//   (bản chụp sao lưu) + mua đúng gói họ mua ngày D. 152 nạp nhiều (acc 351), 176 nạp vừa (acc 368), 178 không nạp, 29 nạp ít + 25 nạp nhiều (S1).
//   J448n3 (1/12): b5 đổi 173 → 29 ("Ghé Qua" S1, tạo 12/11, nạp ít nhất trong số người CÒN chơi): #173 nghỉ từ 29/11 ⇒ b5
//   đứng lv11. Người dùng: người theo phải còn chơi tới hôm nay/hôm qua (đo bằng lệnh ledger, không last_seen — #41 treo
//   máy), S1/S2, không trùng bot khác. Sao lưu chỉ giữ 14 ngày ⇒ #29 có bản chụp từ ngày 6 (templateFor lấy bản sớm nhất).
//   J448n4 (1/12, người dùng chốt): b4 đổi 159 → 25 ("DG-Bá Khí" S1, acc Linh1902, nạp nhiều): #159 đứng lv56 từ ngày 4.
// J467 (người dùng 1/12 23h): b1/b2/b5 cũng sang #1 Baryon NGAY (guildNow: không giãn giờ; b1 chủ bang #2 rời = giải tán #2).
// J448o (người dùng 1/12): b3, b4 rời bang bot #2 sang bang #1 "Baryon" (guildTo), lệch giờ nhau ≥2–5 giờ.
// Người dùng 29/11: "phần thích PK hơn" ⇒ pk_w cao hơn người thật, ưu tiên khiêu chiến nhân vật của chủ.
const HOUR_W = [25, 18, 14, 11, 11, 14, 17, 29, 31, 33, 49, 31, 43, 34, 33, 20, 32, 29, 32, 24, 30, 43, 47, 37];

const CARDS = [3101, 3102, 3103, 3104, 3105];
const PROFILES = [
  { key: "b1", name: "nk pyke",      follow: 152, guildName: "Akatsuki VN", guildTo: 1, guildNow: true,  climb: true, buy: true, style: "whale",  sessions: [3, 5], minutes: [25, 50], pk_w: 30, chat_w: 6,
    pay: { day_p: 0.8, first: CARDS, daily: [[3008, 0.9], [3004, 0.35], [3009, 0.2]] } },
  { key: "b2", name: "lis",          follow: 176, guildTo: 1, guildNow: true,  climb: true, buy: true, style: "dolphin", sessions: [2, 4], minutes: [20, 40], pk_w: 22, chat_w: 5,
    pay: { day_p: 0.65, first: [3101, 3104, 3105], daily: [[3004, 0.6], [3008, 0.45], [3104, 0.3]] } },
  { key: "b3", name: "bưởi cá",       follow: 178, guildTo: 1, climb: true, style: "dolphin", sessions: [2, 4], minutes: [15, 35], pk_w: 18, chat_w: 7,
    pay: { day_p: 0.6, first: [3101, 3103], daily: [[3008, 0.5], [3002, 0.4], [3105, 0.25]] } },
  { key: "b4", name: "easelove",     follow: 25,  guildTo: 1, climb: true, buy: true, style: "minnow", sessions: [2, 3], minutes: [12, 30], pk_w: 20, chat_w: 4,
    pay: { day_p: 0.45, first: [3104], daily: [[3001, 0.7], [3002, 0.25]] } },
  { key: "b5", name: "tũn béo",      follow: 29, guildTo: 1, guildNow: true,  plainFrame: true, climb: true, buy: true, style: "minnow", sessions: [1, 3], minutes: [10, 25], pk_w: 14, chat_w: 6,
    pay: { day_p: 0.35, first: [3101], daily: [[3001, 0.8], [3104, 0.2]] } },
];

// Câu chat ngắn kiểu người chơi Việt (tự viết, không chép tin của người chơi thật). Theo ngữ cảnh.
const CHAT = {
  idle: ["ae on ko", "sv vắng thế", "tối nay boss mấy h ae", "có ai lập bang ko", "ải này khó vl",
    "đang cày exp", "rương nhẫn cụ ra đồ xịn ko ae", "ai chỉ đội hình với", "vừa quay vòng quay đen thui",
    "kẹt ải r", "hnay điểm danh chưa ae", "lag ko ae", "up sao tốn kc thật", "nay cày tháp mệt"],
  pk_win: ["gg", "gg ae", "ez", "đánh lại ko", "hehe thắng r"],
  pk_lose: ["mạnh thế", "để lên sao rồi đánh lại", "thua sml", "gg, đội ông khỏe quá", "chờ t lên cấp đã"],
  paid: ["vừa nạp thẻ", "lên vip r ae", "nạp ít đồ chơi"],
  levelup: ["lên cấp r", "cuối cùng cũng qua ải", "lv mới ae"],
};

module.exports = { HOUR_W, PROFILES, CHAT };
