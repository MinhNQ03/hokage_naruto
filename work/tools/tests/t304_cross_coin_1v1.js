// T304 — Liên server: (A) 7v7 tích luỹ Duel Coin THEO GIỜ, (B) 1v1 chỉ còn 1 đội hình.
//   PGDATABASE=ninja_test node work/tools/tests/t304_cross_coin_1v1.js [--only A|B]
// A: CrossReceiceDarkArenaRecordPoint trước đây là stub {point:0,left_point:0} (bấm Nhận không được gì) và
//    receivePoint cũ chỉ cho 1 lần/ngày. Luật thật: CS_ShadowExplain_rule điều 8-10 (RuleText.js:80-90) —
//    200 hạng đầu, mỗi GIỜ trong khung dark_accrue_from..dark_accrue_to, tốc độ theo hạng, trần cs_max_point.
// B: CrossPkView/CrossPKFoeDetial hardcode 2 đội (`this._teamNum = 2`, có comment nguồn
//    "//this._myDataInfo.team_num") ⇒ màn 1v1 vẽ 2 đội trong khi 1 trận chỉ đấu 1 đội.
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const ONLY = (() => {
  const i = process.argv.indexOf("--only");
  const v = i >= 0 ? String(process.argv[i + 1] || "").toUpperCase() : "";
  return v === "A" || v === "B" ? v : "";
})();
const SCHEMA = process.env.T304_SCHEMA || PORTS.schema("j304");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const ROOT = path.join(__dirname, "../..");
const SERVER = path.join(ROOT, "server");
const S = require(path.join(SERVER, "state"));
const CA = require(path.join(SERVER, "cross_arena"));
const RR = require(path.join(SERVER, "rank_rewards"));
const RV = require(path.join(SERVER, "rule_vars"));
const { sql } = require("../t7b_harness");

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
const SKIP = (msg) => console.log("SKIP  " + msg);

// ---------------------------------------------------------------- thời gian giả (giờ VN)
// 2025-01-06 07:00 giờ VN = 2025-01-06 00:00 UTC. Mọi mốc tính bằng giờ VN cho dễ đối chiếu khung 12-23h.
const REAL_NOW = Date.now;
const DAY0 = Date.UTC(2025, 0, 6) / 1000;
const at = (h, m) => DAY0 + (Number(h) - 7) * 3600 + (Number(m) || 0) * 60;
let clock = at(12, 0);
Date.now = () => clock * 1000;

// ---------------------------------------------------------------- state người chơi
const LV = 70;
// setPlayerId ghi vào STATE ĐANG MỞ ⇒ phải setState TRƯỚC, không thì nó sửa player.id của state trước.
function mkPlayer(pid) {
  const st = S.makeState();
  st.attr.team_lv = LV;
  st.attr.cs_dark_arena_point = 0;
  S.setState(st);
  S.setPlayerId(Number(pid));
  st.player.name = "P" + pid;
  return st;
}
function usePlayer(st) {
  S.setState(st);
  S.setPlayerId(Number(st.player.id));
  return st;
}
// Bảng 7v7 của dải cấp 70 = [ [hạng, pid], ... ]; xoá sạch mốc tích luỹ trước mỗi ca.
function seedBoard(kind, pairs) {
  const d = CA.data();
  d.boards[kind] = {};
  d.boards[kind][String(LV)] = { byRank: {}, cards: {} };
  for (const [rank, pid] of pairs) d.boards[kind][String(LV)].byRank[rank] = pid;
  d.points = {};
  return d.boards[kind][String(LV)];
}
const pendingOf = (pid) => {
  const rec = (CA.data().points || {})[String(pid)];
  return rec ? Number(rec.bank) || 0 : 0;
};

// ---------------------------------------------------------------- âm bản: mã CŨ đã pin, KHÔNG phải HEAD
// f83d2be0 = bản master ngay trước J304 (commit đề bài c942c6e5). Dùng đúng file CŨ để chứng minh test
// này BẮT được lỗi: handler cũ trả point 0, receivePoint cũ chỉ trả 500/ngày thay vì 500/giờ.
const OLD_COMMIT = "f83d2be0";
const Module = require("module");
function loadOld(relPath, fromDir) {
  const src = execFileSync("git", ["show", OLD_COMMIT + ":" + relPath], { cwd: ROOT }).toString();
  const file = path.join(fromDir, path.basename(relPath).replace(/\.js$/, "_old.js"));
  const mod = new Module(file, null);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(fromDir);
  mod._compile(src, file);
  return mod.exports;
}

async function setupDb() {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
}

// ================================================================ A. 7v7 — Duel Coin theo giờ
async function partA() {
  const RATE1 = CA.hourRate("7v7", 1);
  check(RATE1 > 0, "A0 mức/giờ hạng 1 = " + RATE1 + " (bảng cs_arenateam_rank_box/rankRewards)");

  // A1 — hạng 1, 3 giờ TRỌN trong khung 12-23h ⇒ nhận đúng 3 × mức giờ (không phải 1 lần/ngày).
  seedBoard("7v7", [[1, 9001]]);
  const st1 = mkPlayer(9001);
  clock = at(12, 0);
  CA.info(st1, "7v7");                       // mở màn = mốc bắt đầu tích luỹ
  clock = at(15, 0);
  const r1 = CA.claimPoint(st1);
  check(r1.point === 3 * RATE1, "A1 hạng 1 sau 3 giờ khung 12h ⇒ point = " + r1.point + " = 3 x " + RATE1);
  check(Number(st1.attr.cs_dark_arena_point) === r1.point,
    "A7 ví tăng ĐÚNG bằng số hứa: " + st1.attr.cs_dark_arena_point + " = " + r1.point);
  check(r1.left_point === 0, "A1b left_point = 0 (đã nhận hết)");

  // A1 âm bản — chạy mã CŨ trên cùng dữ liệu: handler cũ trả 0, receivePoint cũ chỉ 500/ngày.
  const oldCA = loadOld("work/server/cross_arena.js", SERVER);
  const oldH = loadOld("work/server/handlers/zzz_cross_arena.js", path.join(SERVER, "handlers"));
  const oldStub = oldH.CrossReceiceDarkArenaRecordPoint();
  check(oldStub.point === 0, "A1 âm bản: handler CŨ (" + OLD_COMMIT + ") trả point = 0 (chính là lỗi J304)");
  seedOldOld(oldCA);
  oldCA.data().boards["7v7"] = oldCA.data().boards["7v7"] || {};
  oldCA.data().boards["7v7"][String(LV)] = { byRank: { 1: 9001 }, cards: {} };
  const oldPt = oldCA.receivePoint(st1, "7v7").point;
  check(oldPt !== 3 * RATE1, "A1 âm bản: receivePoint CŨ trả " + oldPt + " (1 lần/ngày) ≠ " + 3 * RATE1 + " (theo giờ)");

  // A2 — ngoài khung giờ ⇒ KHÔNG tích luỹ.
  seedBoard("7v7", [[1, 9002]]);
  const st2 = mkPlayer(9002);
  clock = at(8, 0);
  CA.info(st2, "7v7");
  clock = at(11, 0);
  const r2 = CA.claimPoint(st2);
  check(r2.point === 0 && pendingOf(9002) === 0, "A2 08:00-11:00 ngoài khung ⇒ point = 0 (nhận " + r2.point + ")");

  // A3 — trần cs_max_point: 3 giờ x hạng 1 = 1500 nhưng trần 1000 ⇒ chỉ 1000, và chạm trần thì báo lỗi.
  const GV_MAX = S.GV.CS_DARK_ARENA_MAX_POINT;
  S.GV.CS_DARK_ARENA_MAX_POINT = "1000";
  seedBoard("7v7", [[1, 9003]]);
  const st3 = mkPlayer(9003);
  clock = at(12, 0);
  CA.info(st3, "7v7");
  clock = at(15, 0);
  const r3 = CA.claimPoint(st3);
  check(r3.point === 1000 && Number(st3.attr.cs_dark_arena_point) === 1000,
    "A3 trần 1000: 3 giờ x " + RATE1 + " ⇒ chỉ cộng " + r3.point + ", ví " + st3.attr.cs_dark_arena_point);
  clock = at(20, 0);
  const r3b = CA.claimPoint(st3);
  check(!r3b || !!r3b.error || r3b.point === 0, "A3b ví đã chạm trần ⇒ nhận tiếp bị chặn (" +
    JSON.stringify(r3b && (r3b.error || r3b.point)) + ")");
  S.GV.CS_DARK_ARENA_MAX_POINT = GV_MAX;

  // A4 — nhận 2 lần liên tiếp ⇒ lần 2 = 0 (mỗi giờ chỉ cộng MỘT lần, không nhân đôi).
  seedBoard("7v7", [[1, 9004]]);
  const st4 = mkPlayer(9004);
  clock = at(12, 0);
  CA.info(st4, "7v7");
  clock = at(13, 0);
  const r4a = CA.claimPoint(st4);
  const r4b = CA.claimPoint(st4);
  check(r4a.point === RATE1 && r4b.point === 0,
    "A4 nhận liên tiếp: lần 1 = " + r4a.point + ", lần 2 = " + r4b.point);
  clock = at(14, 0);
  const r4c = CA.claimPoint(st4);
  check(r4c.point === RATE1, "A4b sang giờ kế ⇒ cộng thêm đúng " + r4c.point);

  // A5 — bị ĐẨY HẠNG khi đang OFFLINE: phần trước tính hạng CŨ, phần sau tính hạng MỚI.
  const RATE5 = CA.hourRate("7v7", 5);
  const RATE9 = CA.hourRate("7v7", 9);
  seedBoard("7v7", [[5, 9005], [9, 9209]]);
  const st5 = mkPlayer(9005);
  clock = at(12, 0);
  CA.info(st5, "7v7");
  const st9 = mkPlayer(9209);                // người hạng 9 (đánh lên), KHÔNG mở màn
  clock = at(15, 0);
  const swap = CA.swapWin(st9, "7v7", 5);    // 9209 thắng hạng 5 ⇒ 9005 rơi xuống hạng 9 (offline)
  check(!!swap && swap.foePid === 9005, "A5a tráo hạng: 9209 lên hạng 5, 9005 xuống hạng 9");
  clock = at(16, 0);
  usePlayer(st5);
  const r5 = CA.claimPoint(st5);
  const want5 = 3 * RATE5 + 1 * RATE9;
  check(r5.point === want5,
    "A5 hạng cũ 5 (3 giờ) + hạng mới 9 (1 giờ) = " + want5 + ", nhận " + r5.point +
    " (mức 5 = " + RATE5 + ", mức 9 = " + RATE9 + ")");

  // A6 — MỘT nguồn số: chữ luật (cs7_point_table) = hourRate cho MỌI hạng 1..201, cả khi admin sửa.
  await compareTable("A6 gốc");
  await sql(`INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0,'rankRewards',$1, now())
             ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data`, [JSON.stringify({
    cross_7v7: [
      { rank_start: 1, rank_end: 3, point: 777, items: [] },
      { rank_start: 4, rank_end: 201, point: 12, items: [] },
    ],
  })], SCHEMA);
  RR.load(true);
  await new Promise((r) => setTimeout(r, 20));
  await compareTable("A6 admin sửa");
  // info.hour_point cũng phải lấy đúng mức mới của admin (1 nguồn: hourRate)
  seedBoard("7v7", [[1, 9006]]);
  const st6 = mkPlayer(9006);
  clock = at(12, 0);
  const inf6 = CA.info(st6, "7v7");
  check(inf6.hour_point === 777, "A6b hour_point màn 7v7 theo admin sửa = " + inf6.hour_point + " (hourRate 777)");
  await sql("DELETE FROM server_state WHERE server_id = 0 AND name = 'rankRewards'", [], SCHEMA);
  RR.clear();
  RR.load(true);
  await new Promise((r) => setTimeout(r, 20));
  const inf6b = CA.info(st6, "7v7");
  check(inf6b.hour_point === RATE1, "A6c bỏ bản admin ⇒ hour_point về bảng gốc " + inf6b.hour_point);
}

function seedOldOld(oldCA) { if (!oldCA.data().points) oldCA.data().points = {}; }

// So bảng chữ luật với hourRate cho từng hạng 1..201.
async function compareTable(tag) {
  const build = typeof RV.build === "function" ? RV.build : RV;
  const vars = build();
  const text = String(vars.cs7_point_table || "");
  const map = {};
  for (const line of text.split("\n")) {
    const m = line.match(/^Hạng (\d+)(?:~(\d+))?: (\d+) Xu Kage\/giờ$/);
    if (!m) continue;
    const from = Number(m[1]), to = Number(m[2] || m[1]), pt = Number(m[3]);
    for (let r = from; r <= to; r++) map[r] = pt;
  }
  const bad = [];
  for (let r = 1; r <= 201; r++) if (map[r] !== CA.hourRate("7v7", r)) bad.push(r + ":" + map[r] + "≠" + CA.hourRate("7v7", r));
  check(!bad.length, tag + ": cs7_point_table khớp hourRate cho hạng 1..201" + (bad.length ? " — lệch " + bad.slice(0, 4).join(", ") : ""));
}

// ================================================================ B. 1v1 — một đội hình
async function partB() {
  SKIP("B: chưa viết (đang làm phần A)");
}

(async () => {
  await setupDb();
  if (!ONLY || ONLY === "A") await partA();
  if (!ONLY || ONLY === "B") await partB();
  Date.now = REAL_NOW;
  console.log("\n" + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => {
  Date.now = REAL_NOW;
  console.log("ERROR " + (e && e.stack || e));
  process.exit(1);
});
