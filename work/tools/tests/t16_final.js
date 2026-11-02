// T16 (J67) — 3 chỉnh cuối chủ game yêu cầu. KHÔNG click, KHÔNG regress_par.
//
// A. #141 KHUNG ẢNH BỊ XOÁ KHI ĐỔI ẢNH: `ChangeIcon` gán thẳng `S.attr.icon = id` trong khi khung nằm ở
//    phần CAO của cùng số (`Player.js:649 getFrame = floor(icon/100000)`). Đổi khung rồi đổi ảnh ⇒ mất
//    khung; đổi ảnh rồi đổi khung ⇒ mất ảnh. Nay dùng đúng công thức của ChangeFrame.
// B. HỒI THỂ LỰC 20 GIÂY/1 ĐIỂM: ConfigData không đi qua cập nhật nóng được nên sửa CẢ HAI phía —
//    `decoded/res_vn/res/ConfigData.json` (server đọc `GV.INTERVAL_SP`, state.js:366) và
//    `client mainCtrl/Config.js` (ghi đè `ConfigGlobalVar.INTERVAL_SP` ngay sau khi nạp global_var, cho
//    đồng hồ MainScene.js:1539-1545).
// C. BẢNG "KÊU GỌI BẠN HỮU" (achievement target_type 4, id 40001..40026): chỉ giữ mốc target_count
//    5,10,...,70 (giữ nguyên id của dòng có mốc đó = 40001,40006,40011,40016,40017..40026), mỗi mốc
//    50 kim cương + 500 thể lực; pre_id nối lại; bỏ 40002-40005/40007-40010/40012-40015.
//    Type thưởng: `state.grantTask` numbering "task" — 5 = kim cương (`stone`), 8 = thể lực (`sp`).
//    Luật ở MỘT chỗ mỗi phía: server/achievement_tune.js (áp lúc khởi động) + client mainCtrl/Config.js.
//
// Đối chứng âm: (A) nạp NGUYÊN VĂN `zzz_profile.js` của commit gốc ⇒ icon mất khung; (B) ConfigData
// commit gốc INTERVAL_SP = 60; (C) ConfigData gốc có 26 dòng và dòng 40007 thưởng 20 KC (không phải 14
// mốc × 50 KC) ⇒ chính các phép kiểm dưới đây FAIL trên dữ liệu cũ.
//
// Cách chạy tay: PGDATABASE=ninja_test node work/tools/tests/t16_final.js
// Trong regress: cổng/schema suy ra từ MOCK_PORT qua work/tools/ports.js (schema t<MOCK_PORT>_t16final).
const path = require("path");
const fs = require("fs");
const cp = require("child_process");
const Module = require("module");
const PORTS = require("../ports");

const SCHEMA = process.env.T16_SCHEMA || PORTS.schema("t16final");
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(73, "T16_MOCK_PORT") });
const ROOT = path.join(__dirname, "../..");        // work/
const REPO = path.join(ROOT, "..");                // gốc repo
const SERVER = path.join(ROOT, "server");
const CLIENT_CONFIG = path.join(ROOT, "client/src/mainCtrl/Config.js");
const BASE = process.env.T16_BASE_COMMIT || "7b4ba0cf"; // commit trước J67 (đối chứng âm)
const CONFIG_REL = "work/decoded/res_vn/res/ConfigData.json";
const atCommit = (rev, rel) => cp.execFileSync("git", ["-C", REPO, "show", rev + ":" + rel], { encoding: "utf8", maxBuffer: 1 << 26 });

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; failures.push(name); console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

const MILESTONES = [40001, 40006, 40011, 40016, 40017, 40018, 40019, 40020, 40021, 40022, 40023, 40024, 40025, 40026];
const OTHER_IDS = [40002, 40003, 40004, 40005, 40007, 40008, 40009, 40010, 40012, 40013, 40014, 40015];

// ---------------------------------------------------------------- state + handlers (code thật)
const S = require(path.join(SERVER, "state"));
const CONF = S.CONFIG; // state.js đã áp achievement_tune
global.__player = S.attr;
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();

function freshSession(heroCount) {
  const st = S.makeState();
  st.heroes = {};
  for (let i = 0; i < (heroCount || 0); i += 1) st.heroes[20000 + i] = { id: 20000 + i, quality: { quality: 0 } };
  // icon mặc định của tài khoản mới = 10070 (starter), và ảnh 10070/10020 là ảnh mở bằng sở hữu ninja.
  st.heroes[10070] = { id: 10070, quality: { quality: 0 } };
  st.heroes[10020] = { id: 10020, quality: { quality: 0 } };
  S.setState(st);
  global.__player = st.attr;
  return st;
}
const errOf = (r) => (r && r.error && String(r.error.msg || "")) || "";

// ---------------------------------------------------------------- A. khung ảnh (#141) — code thật
function partA() {
  console.log("\n== A. Đổi khung ↔ đổi ảnh: cả hai phải giữ nhau (#141)");
  freshSession(0);
  S.attr.icon = 10070;
  handlers.ChangeFrame([10]);            // khung 10, ảnh 10070
  const afterFrame = S.attr.icon;
  check("A1 đổi khung 10: icon = 10*100000 + 10070", afterFrame === 1010070, "icon=" + afterFrame);
  handlers.ChangeIcon([10020]);          // đổi ẢNH, khung phải còn
  check("A2 đổi ảnh sau khi đổi khung: KHUNG CÒN", S.attr.icon === 1010020, "icon=" + S.attr.icon);
  S.items[30] = 1;                       // khung 30 = quality 2 (phải có vật phẩm khung)
  handlers.ChangeFrame([30]);            // đổi KHUNG, ảnh phải còn
  check("A3 đổi khung sau khi đổi ảnh: ẢNH CÒN", S.attr.icon === 3010020, "icon=" + S.attr.icon);
  const beforeEarly = S.attr.icon;
  const early = handlers.ChangeIcon([10020]); // nhánh sớm "đang dùng ảnh này"
  check("A4 nhánh sớm (client gửi lại ảnh cũ): trả {} và KHÔNG xoá khung",
    !early.error && S.attr.icon === beforeEarly, "icon=" + S.attr.icon);

  // Đối chứng âm: NGUYÊN VĂN handler của commit gốc — đúng phép kiểm A2 phải FAIL (mất khung).
  let oldProfile = null, oldErr = "";
  try {
    const file = path.join(SERVER, "handlers", "zzz_profile_T16_old.js"); // chỉ làm tên module, không ghi đĩa
    const m = new Module(file, null);
    m.filename = file;
    m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(atCommit(BASE, "work/server/handlers/zzz_profile.js"), file);
    oldProfile = m.exports;
  } catch (e) { oldErr = (e && e.message) || String(e); }
  if (!oldProfile) {
    check("A5 đối chứng âm: nạp được zzz_profile.js cũ (" + BASE + ")", false, oldErr.slice(0, 200));
  } else {
    freshSession(0);
    S.attr.icon = 10070;
    oldProfile.ChangeFrame([10]);
    oldProfile.ChangeIcon([10020]);
    check("A5 đối chứng âm: code cũ XOÁ khung (icon = " + S.attr.icon + ") ⇒ A2 bắt được", S.attr.icon === 10020,
      "icon=" + S.attr.icon);
  }
}

// ---------------------------------------------------------------- B. hồi thể lực 20s — công thức, không ngủ thật
function partB() {
  console.log("\n== B. Hồi 1 điểm thể lực mỗi 20 giây (thời gian giả, không ngủ 20s)");
  check("B1 server đọc GV.INTERVAL_SP = 20 (ConfigData)", String(S.GV.INTERVAL_SP) === "20", "GV=" + S.GV.INTERVAL_SP);
  freshSession(0);
  S.attr.team_lv = 1;
  const cap = Number((CONF.level.find((r) => Number(r.level) === 1) || {}).init_sp) || 0;
  const now = Math.floor(Date.now() / 1000);
  S.attr.sp = cap - 10;
  S.misc.spTime = now - 20;              // giả lập đã chờ đúng 20 giây
  const r20 = handlers.SpInfo([]);
  check("B2 sau 20s giả: +1 thể lực (" + (cap - 10) + " → " + r20.sp + ")", Number(r20.sp) === cap - 9, "sp=" + r20.sp);
  S.attr.sp = cap - 10;
  S.misc.spTime = now - 19;              // 19 giây: chưa đủ chu kỳ
  const r19 = handlers.SpInfo([]);
  check("B3 sau 19s giả: CHƯA + thể lực", Number(r19.sp) === cap - 10, "sp=" + r19.sp);
  const clientSrc = fs.readFileSync(CLIENT_CONFIG, "utf8");
  check("B4 client mainCtrl/Config.js ghim ConfigGlobalVar.INTERVAL_SP = \"20\" (cập nhật nóng)",
    /ConfigGlobalVar\.INTERVAL_SP\s*=\s*"20"/.test(clientSrc));

  // Đối chứng âm: config gốc (commit trước J67) là 60 giây ⇒ phép kiểm B1/B2 sai.
  const oldConf = JSON.parse(atCommit(BASE, CONFIG_REL));
  const oldInterval = String((oldConf.global_var.find((g) => g.k === "INTERVAL_SP") || {}).v_string);
  check("B5 đối chứng âm: config cũ INTERVAL_SP = 60 ⇒ B1/B2 FAIL trên luật cũ", oldInterval === "60", "cũ=" + oldInterval);
}

// ---------------------------------------------------------------- C. bảng "Kêu gọi bạn hữu"
function partC() {
  console.log("\n== C. Bảng \"Kêu gọi bạn hữu\": 14 mốc, 50 KC + 500 thể lực, id cũ bị bỏ");
  const rows = CONF.achievement.filter((r) => Number(r.target_type) === 4 && Number(r.id) >= 40001 && Number(r.id) <= 40026)
    .sort((a, b) => Number(a.target_count) - Number(b.target_count));
  check("C1 chỉ còn 14 dòng mốc", rows.length === 14, "n=" + rows.length);
  check("C2 id đúng 14 mốc giữ nguyên", rows.map((r) => Number(r.id)).join(",") === MILESTONES.join(","),
    rows.map((r) => r.id).join(","));
  check("C3 target_count = 5,10,...,70", rows.every((r, i) => Number(r.target_count) === 5 * (i + 1)),
    rows.map((r) => r.target_count).join(","));
  check("C4 pre_id nối lại theo mốc kề trước", rows.every((r, i) => Number(r.pre_id) === (i ? Number(rows[i - 1].id) : 0)),
    rows.map((r) => r.pre_id).join(","));
  check("C5 mỗi mốc thưởng 50 KC (type 5) + 500 thể lực (type 8)",
    rows.every((r) => Number(r.item1_type) === 5 && Number(r.item1_count) === 50 &&
      Number(r.item2_type) === 8 && Number(r.item2_count) === 500));
  check("C6 các id bị bỏ không còn trong bảng", OTHER_IDS.every((id) => !CONF.achievement.some((r) => Number(r.id) === id)));

  // Nhận đủ chuỗi trên STATE GIẢ (70 ninja): mỗi mốc +50 KC +500 thể lực, đúng 1 lần.
  freshSession(70);
  const gains = [];
  for (const id of MILESTONES) {
    const stone0 = Number(S.attr.stone) || 0;
    const sp0 = Number(S.attr.sp) || 0;
    const r = handlers.ReceiveAchievement([id]);
    gains.push({ id, ok: !r.error, stone: (Number(S.attr.stone) || 0) - stone0, sp: (Number(S.attr.sp) || 0) - sp0 });
  }
  check("C7 nhận được cả 14 mốc theo chuỗi", gains.every((g) => g.ok), JSON.stringify(gains.filter((g) => !g.ok)));
  check("C8 mỗi mốc +50 KC +500 thể lực", gains.every((g) => g.stone === 50 && g.sp === 500),
    JSON.stringify(gains.map((g) => [g.stone, g.sp])));
  const dup = handlers.ReceiveAchievement([40026]);
  check("C9 nhận lại mốc đã nhận = lỗi, không cộng lần nữa", !!dup.error && /đã nhận/.test(errOf(dup)), errOf(dup));
  const gone = handlers.ReceiveAchievement([40007]);
  check("C10 id đã bỏ trả lỗi tiếng Việt qua errors.js", !!gone.error && /Không tìm thấy/.test(errOf(gone)), errOf(gone));

  // Người đã nhận id cũ: cờ 40006/40007 còn trong misc ⇒ mốc kế tiếp 40011 nhận được, không kẹt.
  freshSession(70);
  S.misc.achievements = { 40001: 1, 40006: 1, 40007: 1 };
  const nxt = handlers.ReceiveAchievement([40011]);
  check("C11 người đã claim 40007 đi tiếp được mốc 40011", !nxt.error, errOf(nxt));
  const then16 = handlers.ReceiveAchievement([40016]);
  check("C12 sau 40011 đi tiếp 40016", !then16.error, errOf(then16));
  check("C13 cờ id cũ KHÔNG bị xoá (không mất gì): 40007 vẫn = 1", Number(S.misc.achievements[40007]) === 1);

  // Đối chứng âm: config gốc có 26 dòng, 40007 thưởng 20 KC, nên C1/C5/C6/C10 FAIL trên luật cũ.
  const oldConf = JSON.parse(atCommit(BASE, CONFIG_REL));
  const oldRows = oldConf.achievement.filter((r) => Number(r.target_type) === 4 && Number(r.id) >= 40001 && Number(r.id) <= 40026);
  check("C14 đối chứng âm: config cũ 26 dòng, 40007 = 20 KC ⇒ C1/C5/C6 FAIL trên luật cũ",
    oldRows.length === 26 && Number((oldRows.find((r) => Number(r.id) === 40007) || {}).item1_count) === 20,
    "cũ=" + oldRows.length + " dòng, 40007 KC=" + (oldRows.find((r) => Number(r.id) === 40007) || {}).item1_count);
}

// ---------------------------------------------------------------- D. WS thật (ws_client + PORTS)
async function partD() {
  console.log("\n== D. WS thật: khung ↔ ảnh + id thành tựu đã bỏ (ws_client, cổng " + H.mockPort + ")");
  await H.prepare();
  await H.startMock();
  const u = "t16_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw_" + u]) })).json();
  const c = await WSC.connect(H.mockPort);
  try {
    const login = await c.ask("Login", [Number(reg[0]), reg[1], 1]);
    check("D1 Login được tài khoản mới", !!(login.data && login.data.player_id), JSON.stringify(login.error || ""));
    const attr = async () => ((await c.ask("PlayerInfo", [])).data || {}).player_attr || {};
    const a0 = await attr();
    check("D2 ảnh khởi đầu của tài khoản mới = 10070", Number(a0.icon) === 10070, "icon=" + a0.icon);
    const f = await c.ask("ChangeFrame", [10]);
    const a1 = await attr();
    check("D3 đổi khung 10: icon = 1010070", !f.error && Number(a1.icon) === 1010070, "icon=" + a1.icon);
    const same = await c.ask("ChangeIcon", [10070]); // nhánh sớm — client gửi lại ảnh cũ sau khi đổi khung
    const a2 = await attr();
    check("D4 ChangeIcon[10070] (nhánh sớm): KHUNG CÒN 1010070", !same.error && Number(a2.icon) === 1010070,
      "icon=" + a2.icon + " err=" + JSON.stringify(same.error || ""));
    const gone = await c.ask("ReceiveAchievement", [40007]);
    check("D5 ReceiveAchievement[40007] trả lỗi tiếng Việt", !!gone.error && /Không tìm thấy/.test(String(gone.error.msg || "")),
      JSON.stringify(gone.error || ""));
    const low = await c.ask("ReceiveAchievement", [40001]);
    check("D6 ReceiveAchievement[40001] giữ luật cũ: chưa đủ 5 ninja ⇒ lỗi điều kiện",
      !!low.error && /Chưa đáp ứng/.test(String(low.error.msg || "")), JSON.stringify(low.error || ""));
    const info = await c.ask("ServerInfo", []);
    const pi = (info.data && info.data.playerInfo) || {};
    check("D7 ServerInfo KHÔNG có cờ PLAYER_ACHIEVEMENT_40007", !pi.PLAYER_ACHIEVEMENT_40007);
  } finally {
    try { c.close(); } catch (e) { /* đã đóng */ }
  }
}

(async () => {
  partA();
  partB();
  partC();
  try { await partD(); } catch (e) { check("D0 WS thật chạy được", false, String((e && e.message) || e)); }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  if (fail) console.log("Chi tiết lỗi:\n - " + failures.join("\n - "));
  await H.stopMock().catch(() => {});
  try { await require("../t7b_harness").sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE"); } catch (e) { /* không cần */ }
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("LỖI", e && e.message); process.exit(1); });
