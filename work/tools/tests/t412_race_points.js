// J412 — Đua Tuyết v4c: mốc tuần từ 07/12 tính Điểm Tuyết = lượt + 5 × trận Huyết Nguyệt thắng (≤3/ngày, chung bộ đếm Băng Tinh).
// Chạy: node work/tools/tests/t412_race_points.js   (trong tiến trình, không DB)
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const X = require(path.join(__dirname, "../../server/xmas"));
const RC = require(path.join(__dirname, "../../server/xmas_race"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let fails = 0, passes = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };
global.__player = S.attr;
const at = (y, m, d, h) => { const t = new Date(y, m - 1, d, h === undefined ? 12 : h).getTime(); Date.now = () => t; };
const isErr = (r) => !!(r && r.error);
const sec = () => Math.floor(Date.now() / 1000);
// Mô phỏng đúng đường coboss: bossIceCells (đếm ngày) ⇒ saveProgress (noteBossWin + noteRaceBoss nếu row.racePt)
const win = (store, diff, pid) => { const ic = X.bossIceCells(store, pid || 7, diff, sec()); if (ic.race) X.noteRaceBoss(S.misc, sec()); return ic; };

(async () => {
  S.attr.team_lv = 60; delete S.misc.xmas;
  await TUNE.reload({ query: async () => ({ rows: [{ key: "xmas.enabled", value: "1" }] }) });
  const src = require("fs").readFileSync(path.join(__dirname, "../../server/coboss.js"), "utf8");
  check(/r\.racePt = !!ic\.race/.test(src) && /row\.racePt\) require\("\.\/xmas"\)\.noteRaceBoss/.test(src), "coboss.js nối đúng: racePt gán ở chốt quà, noteRaceBoss ở saveProgress");
  const D = X.DATA.race, oldW = X.raceWeeks().find((w) => w.key === 20261130), newW = X.raceWeeks().find((w) => w.key === 20261207);
  check(D.pt_from_week === 20261207 && D.milestones_pt.length === 3 && D.milestones.length === 3 && D.milestones_pt[2].spins > 113 && D.milestones_pt[1].spins <= 113, "data: milestones_pt 3 mốc, người chăm ~113 điểm chạm mốc 2 không chạm mốc cuối");

  // --- Tuần cũ 30/11: không đổi, chỉ lượt ---
  at(2026, 12, 13, 12);   // sự kiện mở từ 12/12; tuần 30/11 đã hết nhưng mốc vẫn nhận được
  S.misc.xmas = undefined; X.bag(); 
  S.misc.xmas.race[oldW.idx] = { n: 31, at: 1 };
  let w = handlers.XmasInfo().race_me.weeks.find((k) => k.idx === oldW.idx);
  check(!w.unit && w.pts === undefined && w.spins === 31 && w.ms.map((m) => m.spins).join() === "30,60,100", "tuần cũ: không unit/pts, mốc 30/60/100");
  check(X.raceN(S.misc.xmas, oldW.idx) === 31 && !(S.misc.xmas.race[oldW.idx].p), "tuần cũ: không có điểm boss");
  check(w.ms[0].state === 1 && !isErr(handlers.XmasRaceClaim([oldW.idx, 30])) && isErr(handlers.XmasRaceClaim([oldW.idx, 30])), "tuần cũ: mốc 30 nhận được, một lần");

  // --- Tuần mới 07/12 ---
  at(2026, 12, 12, 12);
  const st = {};
  X.noteSpins(8, []);
  win(st, 5); win(st, 5); win(st, 9);
  let n = S.misc.xmas.race[newW.idx];
  check(n.n === 8 && n.p === 3 && X.racePt(S.misc.xmas, newW.idx) === 23, "tuần mới: 8 lượt + 3 trận = 8 + 15 = 23 điểm");
  const f = win(st, 5);
  check(f.race === false && S.misc.xmas.race[newW.idx].p === 3, "trận thứ 4 cùng ngày: 0 điểm (chung bộ đếm ngày)");
  const low = win({}, 4, 9);
  check(!low.race && S.misc.xmas.race[newW.idx].p === 3, "mức <5: 0 điểm");
  // thua / trợ giúp: coboss không gọi bossIceCells (job.win && unlock && mode==="reward") ⇒ không có đường cộng
  check(/job\.win && o\.unlock && r\.mode === "reward"/.test(src) && /job\.win && row\.mode === "reward" && row\.reason !== "low_share"/.test(src), "thua / trợ giúp (mode≠reward) / low_share: không đi vào hook ⇒ 0 điểm");
  check(X.noteRaceBoss({}, sec() - 10 * 86400) === 0, "trận ngoài tuần Đua Tuyết: 0");
  at(2026, 12, 13, 12);
  win(st, 5);
  check(S.misc.xmas.race[newW.idx].p === 4, "sang ngày mới: đếm lại (+1 = 4 trận)");
  // trận trước 07/12 không tính hồi tố
  at(2026, 12, 4, 12);
  const before = JSON.stringify(S.misc.xmas.race[newW.idx]);
  win({}, 5, 21);
  check(JSON.stringify(S.misc.xmas.race[newW.idx]) === before && !(S.misc.xmas.race[oldW.idx].p), "trận 04/12 (tuần cũ) không cộng vào tuần mới");

  // --- Info + nhận mốc ---
  at(2026, 12, 13, 13);
  S.misc.xmas.race[newW.idx].n = 8; S.misc.xmas.race[newW.idx].p = 6;   // 8 + 30 = 38
  w = handlers.XmasInfo().race_me.weeks.find((k) => k.idx === newW.idx);
  check(w.unit === "pt" && w.pts === 38 && w.spins === 8 && w.ms.map((m) => m.spins).join() === "40,80,140", "tuần mới: unit pt, pts 38, mốc 40/80/140");
  check(isErr(handlers.XmasRaceClaim([newW.idx, 40])), "38 điểm chưa nhận được mốc 40");
  S.misc.xmas.race[newW.idx].p = 7;   // 43
  const c0 = Number(S.items[10160]) || 0;
  check(!isErr(handlers.XmasRaceClaim([newW.idx, 40])) && (Number(S.items[10160]) || 0) - c0 === 2 && isErr(handlers.XmasRaceClaim([newW.idx, 40])), "mốc 40 điểm: nhận 1 lần");
  check(isErr(handlers.XmasRaceClaim([newW.idx, 30])), "mốc cũ 30 không tồn tại ở tuần mới");
  // người chăm 8 lượt + 105 = 113: chạm 40, 80, không chạm 140
  S.misc.xmas.race[newW.idx].n = 8; S.misc.xmas.race[newW.idx].p = 21;
  w = handlers.XmasInfo().race_me.weeks.find((k) => k.idx === newW.idx);
  check(w.pts === 113 && w.ms.map((m) => m.state).join() === "2,1,0", "113 điểm: mốc 40 đã nhận, 80 nhận được, 140 chưa");

  // --- Xếp hạng vẫn theo lượt ---
  const rk = RC.rankRows([{ id: 1, n: 40, at: 1 }, { id: 2, n: 35, at: 1 }, { id: 3, n: 31, at: 1 }]);
  check(rk.map((r) => r.id).join() === "1,2,3", "rankRows chỉ theo lượt");
  const sql = require("fs").readFileSync(path.join(__dirname, "../../server/xmas_race.js"), "utf8");
  check(/"n"\)/.test(sql) && !/\.p\b|"p"/.test(sql.split("async function view")[0]), "SQL bảng xếp hạng chỉ đọc trường n (lượt)");
  // tuần cũ vẫn nhận được sau khi sang tuần mới (đã kiểm ở trên: mốc 30 tuần 30/11 nhận lúc 02/12); kiểm lại sau đổi tuần
  S.misc.xmas.race[oldW.idx].n = 70;
  at(2026, 12, 20, 12);
  check(!isErr(handlers.XmasRaceClaim([oldW.idx, 60])), "đổi tuần: mốc tuần cũ chưa nhận vẫn nhận được");
  console.log("\n" + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
