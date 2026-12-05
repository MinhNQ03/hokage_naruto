// J406 — Thiền Chakra phần server (online_gift.js + handlers/zzz_online.js). Đồng hồ giả, trong tiến trình.
// Chạy: node work/tools/tests/t406_online_core.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const O = require(path.join(__dirname, "../../server/online_gift"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let fails = 0;
const check = (ok, msg, d) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (ok || d === undefined ? "" : "  " + JSON.stringify(d))); if (!ok) fails += 1; };
global.__player = S.attr;
const setTune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
let NOW = 0;
const realNow = Date.now;
const at = (y, m, d, h, mi, s) => { NOW = new Date(y, m - 1, d, h, mi || 0, s || 0).getTime(); Date.now = () => NOW; };
const adv = (sec) => { NOW += sec * 1000; };
const isErr = (r) => !!(r && r.error);
const msg = (r) => (r && r.error) ? (r.error.message || r.error.msg || JSON.stringify(r.error)) : "";
const tick = () => handlers.OnlineTick([]);
const bag = (id) => Number(S.items[id]) || 0;
// Tích n giây tu luyện bằng tick đều 60 s (tick đầu chỉ "lên dây").
const play = (sec) => { tick(); for (let t = 0; t < sec; t += 60) { adv(60); tick(); } };

(async () => {
  await setTune({});
  delete S.misc.onl;
  S.attr.team_lv = 3;
  at(2026, 11, 25, 10);
  let r = handlers.OnlineInfo([]);
  check(r.on === 1 && r.lock_lv === 5 && !r.seals, "dưới cấp 5 ⇒ lock_lv, không có dữ liệu", r);
  check(isErr(tick()) && /cấp 5/.test(msg(tick())), "dưới cấp ⇒ tick bị từ chối");
  check(!S.misc.onl, "dưới cấp không tạo misc.onl");
  await setTune({ "online.enabled": 0 });
  S.attr.team_lv = 20;
  check(handlers.OnlineInfo([]).on === 0 && isErr(handlers.OnlineClaim([1])), "online.enabled=0 ⇒ tắt + từ chối nhận");
  await setTune({});

  r = handlers.OnlineInfo([]);
  check(r.on === 1 && r.seals.length === 6 && r.max_sec === 5400 && r.day_sec === 0, "info mặc định: 6 Ấn, 90 phút");
  check(!S.misc.onl, "OnlineInfo là lệnh đọc: không tạo misc.onl");
  check(r.theme === "fire" && r.week_name === "Tuần Hỏa Độn", "tuần 23/11 = bộ Hỏa Độn", r.theme);
  check(r.next_reset === Math.floor(new Date(2026, 10, 26, 5).getTime() / 1000), "next_reset = 05:00 ngày mai");

  // --- đếm thời gian ---
  r = tick();
  check(r.day_sec === 0, "tick đầu chỉ lên dây, không cộng");
  adv(60); r = tick();
  check(r.day_sec === 60, "tick sau 60 s ⇒ +60", r.day_sec);
  adv(200); r = tick();
  check(r.day_sec === 60, "khoảng trống 200 s (tab ẩn/nền) ⇒ không cộng bù", r.day_sec);
  adv(30); r = tick();
  check(r.day_sec === 90, "tick sau 30 s ⇒ +30", r.day_sec);
  adv(88); r = tick();
  check(r.day_sec === 155, "khoảng 88 s ⇒ chỉ cộng tối đa 65 s", r.day_sec);
  for (let i = 0; i < 10; i++) { adv(1); tick(); }
  check(tick().day_sec === 165, "tick dồn dập (2 thiết bị) ⇒ vẫn đúng thời gian thật", tick().day_sec);
  NOW -= 5000; r = tick(); NOW += 5000;
  check(r.day_sec === 165, "đồng hồ lùi ⇒ không cộng", r.day_sec);

  // --- nhận Ấn ---
  check(isErr(handlers.OnlineClaim([2])) && /15 phút/.test(msg(handlers.OnlineClaim([2]))), "chưa đủ 15 phút ⇒ Ấn Sửu bị từ chối");
  check(isErr(handlers.OnlineClaim([9])), "Ấn không tồn tại ⇒ lỗi");
  check(isErr(handlers.OnlineClaim([1])), "165 s < 5 phút ⇒ Ấn Tý bị từ chối");
  play(150);
  const g0 = S.attr.gold, sweep0 = bag(40010);
  r = handlers.OnlineClaim([1]);
  check(!isErr(r) && S.attr.gold - g0 === 450000 && bag(40010) - sweep0 === 3, "Ấn Tý: +450.000 vàng (J485 ×1,5) +3 Thẻ Càn Quét", { g: S.attr.gold - g0, s: bag(40010) - sweep0 });
  check(r.got.length === 2 && r.seals[0].got === 1 && r.seals[0].ready === 0, "trả got + Ấn đã nhận");
  check(isErr(handlers.OnlineClaim([1])), "nhận lại Ấn Tý ⇒ lỗi");

  play(15 * 60);
  const st0 = S.attr.stone, sp0 = S.attr.sp;
  r = handlers.OnlineClaim([2]);
  check(!isErr(r) && S.attr.sp - sp0 === 30 && bag(10020) >= 5, "Ấn Sửu: +5 Động Lực +30 thể lực", S.attr.sp - sp0);
  play(90 * 60);
  r = handlers.OnlineInfo([]);
  check(r.day_sec === 5400, "trần 90 phút", r.day_sec);
  check(r.seals.slice(2).every((s) => s.ready === 1), "đủ 90 phút ⇒ Ấn 3-6 sẵn sàng");
  check(r.week.days === 1, "đủ 90 phút ⇒ +1 ngày chuỗi tuần", r.week.days);
  for (const i of [3, 4, 5]) check(!isErr(handlers.OnlineClaim([i])), "nhận Ấn " + i);
  check(S.attr.stone - st0 === 600, "KC Ấn Dần+Ngọ = 600 (J485 Ngọ 300→400)", S.attr.stone - st0);

  // --- Bí Ấn ---
  check(isErr(handlers.OnlineClaim([6])) && isErr(handlers.OnlineClaim([6, 3])), "Bí Ấn thiếu/ sai cuộn ⇒ lỗi");
  const before = { g: S.attr.gold, s: S.attr.stone, t: bag(10030), b: bag(11030) };
  r = handlers.OnlineClaim([6, 1]);
  const c = r.bian && r.bian.cards;
  check(!isErr(r) && r.bian.slot === 1 && c && c.length === 3, "Bí Ấn chọn cuộn 1 ⇒ 3 cuộn lật");
  const key = (x) => x.type + ":" + x.item_id + ":" + x.amount;
  check(new Set(c.map(key)).size === 3, "3 cuộn khác nhau", c);
  const got = c[1], gotDelta = got.type === 3 ? S.attr.gold - before.g : got.type === 4 ? S.attr.stone - before.s : got.item_id === 10030 ? bag(10030) - before.t : bag(11030) - before.b;
  check(r.got.length === 1 && key(r.got[0]) === key(got) && gotDelta === got.amount, "chỉ cấp đúng cuộn đã chọn", { got, gotDelta });
  check(isErr(handlers.OnlineClaim([6, 0])), "Bí Ấn chỉ 1 lần/ngày");
  check(handlers.OnlineInfo([]).bian.cards.length === 3, "mở lại màn vẫn thấy 3 cuộn đã lật");
  // phân phối trọng số (rút nhiều lần trên state tạm)
  const cnt = {}; const save = JSON.parse(JSON.stringify(S.misc.onl)); const g1 = S.attr.gold, s1 = S.attr.stone;
  for (let i = 0; i < 4000; i++) { S.misc.onl.got = S.misc.onl.got.filter((x) => x !== 6); const q = handlers.OnlineClaim([6, i % 3]); cnt[key(q.got[0])] = (cnt[key(q.got[0])] || 0) + 1; }
  S.misc.onl = save; S.attr.gold = g1; S.attr.stone = s1;
  const rare = cnt["1:11030:1"] / 4000;
  check(rare > 0.05 && rare < 0.11, "Rương huyền thoại ~8%", rare);

  // --- đổi ngày 05:00 ---
  at(2026, 11, 26, 4, 59);
  check(handlers.OnlineInfo([]).seals[0].got === 1, "04:59 vẫn là ngày cũ");
  at(2026, 11, 26, 5, 0, 1);
  r = handlers.OnlineInfo([]);
  check(r.day_sec === 0 && r.seals.every((s) => s.got === 0) && r.bian.slot === -1, "05:00 ⇒ ngày mới làm mới hết");
  check(S.misc.onl.d === 20261125, "Info sau đổi ngày không ghi state (vẫn ngày cũ trong misc)");
  check(r.week.days === 1, "chuỗi tuần giữ qua ngày");
  r = tick(); adv(60); r = tick();
  check(r.day_sec === 60 && S.misc.onl.d === 20261126, "tick ngày mới bắt đầu từ 0");

  // --- chuỗi tuần ---
  check(isErr(handlers.OnlineWeekClaim([0])), "mới 1 ngày ⇒ mốc 3 ngày bị từ chối");
  play(5400);
  at(2026, 11, 27, 9); play(5400);
  r = handlers.OnlineInfo([]);
  check(r.week.days === 3 && r.week.tracks[0].ready === 1, "3 ngày đủ 90 phút ⇒ mốc 3 sẵn sàng", r.week);
  const sw = bag(40010), ks = S.attr.stone;
  r = handlers.OnlineWeekClaim([0]);
  check(!isErr(r) && bag(40010) - sw === 10 && S.attr.stone - ks === 500, "mốc 3 ngày: +500 KC +10 Thẻ Càn Quét");
  check(isErr(handlers.OnlineWeekClaim([0])) && isErr(handlers.OnlineWeekClaim([5])), "nhận lại/ mốc sai ⇒ lỗi");
  play(600);
  check(handlers.OnlineInfo([]).week.days === 3, "chơi thêm trong cùng ngày không đếm ngày 2 lần");
  // tuần mới (thứ Hai 30/11 05:00) ⇒ bộ Thủy Độn + chuỗi về 0
  at(2026, 11, 30, 5, 30);
  r = handlers.OnlineInfo([]);
  check(r.theme === "water" && r.week.days === 0 && r.week.tracks.every((t) => t.got === 0), "tuần mới: Thủy Độn, chuỗi làm mới", r.week);
  check(r.seals[0].rewards.some((x) => x.item_id === 10010), "bộ Thủy Độn đổi quà Ấn Tý");
  at(2026, 12, 7, 6);
  check(handlers.OnlineInfo([]).theme === "fire", "tuần kế tiếp quay lại Hỏa Độn");

  Date.now = realNow;
  console.log(fails ? "T406 FAIL " + fails : "T406 ALL PASS");
  process.exit(fails ? 1 : 0);
})();
