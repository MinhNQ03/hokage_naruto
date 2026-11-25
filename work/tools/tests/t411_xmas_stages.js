// J411 — Lễ Hội Tuyết Trắng v4b: 3 chặng, lịch theo vòng, nhiệm vụ xoay theo chặng, Người Tuyết Khổng Lồ, x2 Đêm Thánh.
// Chạy: node work/tools/tests/t411_xmas_stages.js   (trong tiến trình, không DB/cổng: kho điểm chung thay bằng RAM ⇒ chạy song song được)
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const X = require(path.join(__dirname, "../../server/xmas"));
const COMM = require(path.join(__dirname, "../../server/xmas_comm"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let fails = 0, passes = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };
global.__player = S.attr;
const setTune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
const bag = (id) => Number(S.items[id]) || 0;
const at = (y, m, d, h) => { const t = new Date(y, m - 1, d, h === undefined ? 12 : h).getTime(); Date.now = () => t; };
const isErr = (r) => !!(r && r.error);
const errOf = (r) => (r && r.error) ? (r.error.message || r.error.msg || JSON.stringify(r.error)) : "";
const SOCK = 10190, CHOCO = 10160, ICE = 10191;
const ids = (info) => info.tasks.filter((t) => t.type !== "community").map((t) => t.id);
const setProg = (prog) => {
  const sd = S.misc.sideDaily = S.misc.sideDaily || {};
  const p = new Date(Date.now() - 5 * 3600e3);
  sd.day = p.getFullYear() + "-" + String(p.getMonth() + 1).padStart(2, "0") + "-" + String(p.getDate()).padStart(2, "0");
  sd.progress = prog; sd.done = sd.done || {};
  return sd;
};

(async () => {
  COMM._reset({ async load() { return {}; }, async save() {} });   // kho RAM: không DB, không file, không cổng
  S.attr.gold = 1e6; S.attr.stone = 1e5; S.attr.team_lv = 100;
  delete S.misc.xmas; delete S.misc.dayCounts;
  await setTune({ "xmas.enabled": 1, "xmas.from": 20261123, "xmas.to": 20270103, "xmas.shop_end": 20270105 });
  const D = X.DATA;

  // --- Dữ liệu ---
  const st = D.stage_tasks, all = [].concat(D.tasks.map((t) => t.id));
  for (const k of Object.keys(st)) for (const t of st[k]) all.push(t.id);
  check(new Set(all).size === all.length, "id nhiệm vụ không trùng giữa lõi và các chặng: " + all.join(","));
  check(D.calendar_rounds.length === 3 && D.calendar_rounds[1].length === 14 && D.calendar_rounds[2].length === 14 && D.calendar.length === 14, "lịch: vòng 1 = calendar cũ, vòng 2-3 đủ 14 ô");
  const perDay = (n) => D.tasks.concat(st[n]).reduce((a, t) => a + t.socks, 0);
  check([1, 2, 3].every((n) => Math.abs(perDay(n) - 65) <= 5), "Tất/ngày mỗi chặng ~65 ±5: " + [1, 2, 3].map(perDay).join("/"));
  const types = new Set(Object.values(st).flat().map((t) => t.type));
  check([...types].every((t) => ["11", "16", "boss_win", "boss_help", "guild_boss"].includes(t)), "loại bộ đếm chặng đều có sẵn: " + [...types].join(","));

  // --- Chặng theo ngày ---
  const stageAt = (m, d, h) => { at(2026, m, d, h); return handlers.XmasInfo().stage; };
  check(stageAt(11, 23, 10).n === 1 && stageAt(12, 6, 10).n === 1, "23/11 và 06/12 ⇒ chặng 1");
  check(stageAt(12, 7, 4).n === 1 && stageAt(12, 7, 6).n === 2, "07/12 04:00 vẫn chặng 1, 06:00 sang chặng 2 (mốc reset 05:00)");
  check(stageAt(12, 20, 10).n === 2 && stageAt(12, 21, 10).n === 3, "20/12 chặng 2, 21/12 chặng 3");
  let s3 = stageAt(12, 21, 10);
  check(s3.name === "Đêm Thánh" && s3.ends === Math.floor(new Date(2027, 0, 4, 5).getTime() / 1000), "chặng 3: tên + mốc kết thúc 05:00 04/01");

  // --- Nhiệm vụ xoay theo chặng ---
  at(2026, 11, 30, 10); let info = handlers.XmasInfo();
  check(ids(info).join() === "1,2,3,4,5,6", "chặng 1 giữ 6 nhiệm vụ cũ (id 1-6)");
  at(2026, 12, 10, 10); info = handlers.XmasInfo();
  check(ids(info).join() === "1,2,3,4,11,12", "chặng 2: lõi + thắng/trợ giúp Huyết Nguyệt");
  at(2026, 12, 22, 10); info = handlers.XmasInfo();
  check(ids(info).join() === "1,2,3,4,21,22", "chặng 3: lõi + tranh bá/cứ điểm (Boss Guild ẩn khi chưa có bang)");
  check(isErr(handlers.XmasClaimTask([5])) && isErr(handlers.XmasClaimTask([11])), "id của chặng khác ⇒ không nhận được");
  check(isErr(handlers.XmasClaimTask([23])), "Boss Guild khi chưa có bang ⇒ từ chối");
  S.attr.team_lv = 20; at(2026, 12, 10, 10);
  check(ids(handlers.XmasInfo()).join() === "1,2,3", "dưới cấp mở Huyết Nguyệt/Tháp ⇒ ẩn nhiệm vụ boss (cấp 20)");
  S.attr.team_lv = 100;

  // Chặng 2: thắng Huyết Nguyệt (hook coboss) + trợ giúp (dayCounts.coboss_help)
  at(2026, 12, 10, 10); delete S.misc.xmas; delete S.misc.dayCounts;
  X.noteLogin(S.getState());
  const sd = setProg({});
  let t11 = () => handlers.XmasInfo().tasks.find((t) => t.id === 11), t12 = () => handlers.XmasInfo().tasks.find((t) => t.id === 12);
  check(t11().progress === 0 && isErr(handlers.XmasClaimTask([11])), "chưa thắng boss ⇒ chưa nhận");
  X.noteBossWin(S.getState().misc, Math.floor(Date.now() / 1000));
  check(t11().progress === 1 && t11().state === 1, "thắng Huyết Nguyệt 1 lần ⇒ nhiệm vụ 11 xong");
  S.misc.dayCounts = { coboss_help: 1 };
  check(t12().progress === 1 && t12().state === 0, "trợ giúp 1/2");
  S.misc.dayCounts = { coboss_help: 2 };
  check(t12().state === 1, "trợ giúp 2/2 ⇒ xong");
  const sB = bag(SOCK);
  check(!isErr(handlers.XmasClaimTask([11])) && bag(SOCK) - sB === 12, "nhận nhiệm vụ 11 ⇒ +12 Tất");

  // --- Lịch vòng 2 ---
  at(2026, 11, 23, 10); delete S.misc.xmas; delete S.misc.dayCounts;
  X.noteLogin(S.getState());
  for (let n = 1; n <= 14; n++) { at(2026, 11, 22 + n, 10); X.noteLogin(S.getState()); }
  info = handlers.XmasInfo();
  check(info.cal_round === 1 && info.calendar.filter((c) => c.state === 1).length === 14, "14 ngày ⇒ vòng 1 mở đủ 14 ô");
  for (let n = 1; n <= 14; n++) handlers.XmasClaimDay([n]);
  info = handlers.XmasInfo();
  check(info.cal_round === 1 && info.calendar.every((c) => c.state === 2), "nhận đủ 14 ô đúng ngày 14: vẫn thấy vòng 1 đủ ô (tương thích)");
  at(2026, 12, 7, 10); X.noteLogin(S.getState());
  info = handlers.XmasInfo();
  check(info.cal_round === 2 && info.days === 1 && info.days_total === 15 && info.calendar.map((c) => c.state).join("") === "10000000000000", "ngày 15: sang vòng 2, ô 1 sẵn sàng, đánh số lại 1..14");
  check(isErr(handlers.XmasClaimDay([2])) && errOf(handlers.XmasClaimDay([2])).includes("16 ngày"), "ô 2 vòng 2 cần 16 ngày");
  const c0 = bag(CHOCO);
  check(!isErr(handlers.XmasClaimDay([1])) && bag(CHOCO) - c0 === 1 && S.misc.xmas.calRound === 2, "nhận ô 1 vòng 2, lưu x.calRound = 2");
  check(isErr(handlers.XmasClaimDay([1])), "ô 1 vòng 2 nhận lại ⇒ lỗi");
  // người vào trễ vẫn đi tiếp vòng của mình: nhảy tới ngày 21 (chặng 3) nhưng mới ở vòng 2
  for (let n = 1; n <= 14; n++) { at(2026, 12, 7 + n, 10); X.noteLogin(S.getState()); }
  const i0 = bag(ICE);
  for (let n = 2; n <= 14; n++) handlers.XmasClaimDay([n]);
  check(bag(ICE) - i0 === 7 && S.misc.xmas.cal.length === 13 + 1, "vòng 2: ô 7 +2 Băng Tinh, ô 14 +5 Băng Tinh (big), đủ 14 ô");
  // Vòng 3 + khung 760
  for (let n = 1; n <= 14; n++) { at(2026, 12, 21 + n, 10); X.noteLogin(S.getState()); }   // 22/12 → 04/01 (42 ngày đăng nhập đủ vòng 3)
  info = handlers.XmasInfo();
  check(info.cal_round === 3 && info.cal_rounds === 3, "lịch sang vòng 3 (chặng 3), không khoá theo chặng");
  S.items[760] = 0;
  check(info.calendar[13].rewards.some((r) => r.item_id === 760), "ô 14 vòng 3 hiện Khung 760 khi chưa có");
  S.items[760] = 1;
  const r14 = handlers.XmasInfo().calendar[13].rewards;
  check(!r14.some((r) => r.item_id === 760) && r14.some((r) => r.item_id === ICE && r.amount === 10), "đã có Khung 760 ⇒ ô 14 vòng 3 đổi sang Băng Tinh ×10");
  const i1 = bag(ICE), f1 = bag(760);
  for (let n = 1; n <= 14; n++) handlers.XmasClaimDay([n]);
  check(bag(760) === f1 && bag(ICE) - i1 === 3 + 10, "nhận vòng 3: không thêm khung thứ 2, Băng Tinh 3 (ô 7) + 10 (ô 14) (760: " + f1 + "→" + bag(760) + ", ICE +" + (bag(ICE) - i1) + ", round " + S.misc.xmas.calRound + ", cal " + S.misc.xmas.cal.length + ")");
  S.items[760] = 0;

  // --- Tương thích người chơi cũ ---
  at(2026, 12, 8, 10);
  S.misc.xmas = { season: D.season, days: 5, lastDay: 20261208, cal: [1, 2, 3], task: { day: 20261208, got: [1], all: 0 }, shop: {}, shopDay: { day: 0, n: {} }, choco: { day: 0, n: 0 }, chocoG: { day: 0, n: 0 }, spins: 0, ms: [], earned: 0, week: {}, skinPending: 0, packs: {}, packDay: { day: 0, n: {} }, packFirst: 0, rch: [], pity: 0, race: {}, raceMs: {} };
  info = handlers.XmasInfo();
  check(info.cal_round === 1 && info.calendar.map((c) => c.state).join("") === "22211000000000" && info.tasks.find((t) => t.id === 1).state === 2, "túi cũ (x.days/x.cal/x.task, không calRound/comm) ⇒ vòng 1, ô đã nhận + nhiệm vụ đã nhận giữ nguyên");
  check(!S.misc.xmas.comm && !S.misc.xmas.calRound, "XmasInfo vẫn là lệnh đọc (không ghi vào túi cũ)");
  check(!isErr(handlers.XmasClaimDay([4])) && S.misc.xmas.calRound === 1 && S.misc.xmas.comm, "lệnh ghi bổ sung trường mới, giữ dữ liệu cũ");

  // --- Người Tuyết Khổng Lồ ---
  COMM._reset({ async load() { return {}; }, async save() {} });
  delete S.misc.xmas; delete S.misc.dayCounts; delete S.misc.sideDaily;
  at(2026, 11, 30, 10); X.noteLogin(S.getState());
  const row = () => handlers.XmasInfo().tasks.find((t) => t.type === "community");
  check(row() && row().id === 99 && row().target === 1500 && row().progress === 0 && row().name.includes("mốc 1/3") && row().name.includes("cả server"), "dòng cộng đồng có tên + mốc 1/3: " + row().name);
  check(isErr(handlers.XmasClaimTask([99])), "chưa đạt mốc ⇒ không nhận");
  // 1 nhiệm vụ = 1 điểm
  setProg({ 8: 5, 3: 12, 20: 3, 11: 1, 16: 1 });
  for (const t of [1, 2, 3, 4, 5, 6]) handlers.XmasClaimTask([t]);
  check(S.misc.xmas.comm.s[1] === 6 && COMM.total(1) === 6 && row().progress === 6, "6 nhiệm vụ nhận ⇒ +6 điểm cho chặng 1 (cả server " + COMM.total(1) + ")");
  // Huyết Nguyệt thắng = 3 điểm; trần 15/ngày
  const w = () => X.noteBossWin(S.getState().misc, Math.floor(Date.now() / 1000));
  check(w() === 3 && w() === 3 && S.misc.xmas.comm.d === 12, "thắng Huyết Nguyệt +3 điểm/trận (12/15)");
  check(w() === 3 && w() === 0 && S.misc.xmas.comm.d === 15 && COMM.total(1) === 6 + 9, "trần 15 điểm/người/ngày: trận thứ 5 không cộng thêm");
  // Mốc 1: người khác góp đủ
  COMM.add(1, 1500 - COMM.total(1));
  check(row().progress === 1500 && row().state === 1, "server đủ 1500 và người này đã góp ≥10 ⇒ nhận được (state 1)");
  const s0 = bag(SOCK);
  check(!isErr(handlers.XmasClaimTask([99])) && bag(SOCK) - s0 === 60, "nhận mốc 1 ⇒ +60 Tất");
  check(isErr(handlers.XmasClaimTask([99])) || row().target === 3000, "không nhận 2 lần mốc 1; dòng chuyển sang mốc 2/3 (target 3000)");
  check(row().name.includes("mốc 2/3") && row().state === 0, "dòng chuyển sang mốc 2/3");
  const r2 = handlers.XmasClaimTask([99]);
  check(isErr(r2) && errOf(r2).includes("chưa đạt mốc"), "mốc 2 chưa đủ điểm server ⇒ từ chối");
  COMM.add(1, 3000); const c1 = bag(CHOCO);
  check(!isErr(handlers.XmasClaimTask([99])) && bag(CHOCO) - c1 === 3 && row().name.includes("mốc 3/3"), "mốc 2 ⇒ +3 Chocolate");
  COMM.add(1, 4500); const i2 = bag(ICE);
  check(!isErr(handlers.XmasClaimTask([99])) && bag(ICE) - i2 === 3 && row().state === 2, "mốc 3 ⇒ +3 Băng Tinh, dòng xong (state 2)");
  check(isErr(handlers.XmasClaimTask([99])), "đã nhận hết ⇒ không nhận lần nữa");
  // Người chưa đủ 10 điểm bị từ chối: túi mới
  S.misc.xmas.comm = { day: 0, d: 0, s: { 1: 9 }, got: [] };
  const r9 = handlers.XmasClaimTask([99]);
  check(row().state === 0 && isErr(r9) && errOf(r9).includes("10"), "góp 9 điểm < 10 ⇒ từ chối (" + errOf(r9) + ")");
  S.misc.xmas.comm.s[1] = 10;
  check(row().state === 1 && !isErr(handlers.XmasClaimTask([99])), "đủ 10 điểm ⇒ nhận được");
  // Mỗi chặng tách biệt
  at(2026, 12, 8, 10);
  check(row().progress === 0 && row().name.includes("mốc 1/3") && COMM.total(2) === 0, "sang chặng 2: điểm + mốc tính lại từ 0");
  // Kho chung không là file/cổng cố định + ghi bền
  const saved = []; COMM._reset({ async load() { return { totals: { 1: 100 } }; }, async save(sid, d) { saved.push(d); } });
  COMM.add(1, 5); await COMM.ensureLoaded(1); await COMM.idle();
  check(COMM.total(1) === 105 && saved.length && saved[saved.length - 1].totals[1] === 105, "kho: điểm cộng trước khi nạp xong được GỘP với DB (105), rồi ghi 1 lần");
  COMM.add(1, 2); await COMM.idle();
  check(COMM.total(1) === 107 && saved[saved.length - 1].totals[1] === 107, "kho: cộng sau khi nạp ⇒ ghi bền (107)");

  // --- x2 Đêm Thánh ---
  COMM._reset({ async load() { return {}; }, async save() {} });
  delete S.misc.xmas; delete S.misc.dayCounts; delete S.misc.sideDaily;
  at(2026, 12, 24, 10); X.noteLogin(S.getState());
  info = handlers.XmasInfo();
  check(info.tasks[0].name.includes("x2 Đêm Thánh") && info.tasks[0].socks === 20 && info.tasks[1].socks === 30, "24/12: nhãn 'x2 Đêm Thánh' + Tất hiển thị gấp đôi");
  setProg({ 8: 5, 3: 12, 20: 3, 11: 1, 16: 1 });
  const sx = bag(SOCK);
  for (const t of [1, 2, 3, 4, 21, 22]) handlers.XmasClaimTask([t]);
  check(bag(SOCK) - sx === 118, "24/12: 6 nhiệm vụ ⇒ +118 Tất (x2 từ nhiệm vụ; nhận " + (bag(SOCK) - sx) + ")");
  const cx = bag(CHOCO); check(!isErr(handlers.XmasClaimTask([0])) && bag(CHOCO) - cx === 1, "quà đủ nhiệm vụ không nhân đôi (+1 Chocolate)");
  at(2026, 12, 25, 10); delete S.misc.sideDaily; setProg({ 8: 5, 3: 12, 20: 3, 11: 1, 16: 1 }); X.noteLogin(S.getState());
  check(handlers.XmasInfo().tasks[0].name.includes("x2 Đêm Thánh"), "25/12 vẫn x2");
  at(2026, 12, 26, 10);
  info = handlers.XmasInfo();
  check(!info.tasks[0].name.includes("x2") && info.tasks[0].socks === 10, "26/12 hết x2");
  at(2026, 12, 23, 10);
  check(handlers.XmasInfo().tasks[0].socks === 10, "23/12 chưa x2");

  console.log("\n" + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + (e && e.stack)); process.exit(2); });
