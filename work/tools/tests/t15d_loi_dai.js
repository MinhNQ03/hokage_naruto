// J63 — bug #137: MÀN LÔI ĐÀI KAGE (bóng tối) đọc 7 trường server chưa từng trả + đối thủ là seed bịa.
//
// LOẠI LỖI: "server trả THIẾU/Sai trường mà listener client đọc" (bug kiểu #46/#47/#80, T3q5) — ở đây
// cùng lúc 4 thể hiện trên MỘT màn, và một trong số đó ném lỗi JS trong listener nên người chơi chỉ thấy
// toast chung "Có lỗi khi hiển thị dữ liệu, vui lòng thử lại" (EventDispatcher.reportListenerError, T3q89).
//
// Màn = `modules/Shadow/ShadowView.js` (Lôi Đài Kage, mở ở cấp `DARK_ARENA_OPEN_LV` = 52 + ≥15 ninja —
// MainScene.js:2374-2387; đúng tài khoản Lv52 trong ảnh người dùng), KHÔNG phải Đấu trường thường.
//
// Gốc từng thể hiện (đều ở server, không phải client):
//   (a) `z_seed_rest.js` trả `rank: {rank: 0}` ⇒ "Xếp hạng bản thân" = 0 (client `_myRank = rank.rank`,
//       ShadowView.js:65/480);
//   (b) THIẾU `hour_point`/`total_point` ⇒ `cc.formatStr(LANSTR.ShadowView_xiaoshi /* "%s/h" */, undefined)`
//       in "undefined/h" (ShadowView.js:265-266) + ô tổng rỗng (:270);
//   (c) THIẾU `rank.atk_heros_1..3` ⇒ `ShadowEmbattleView.js:73/84/95` đọc `.length` của undefined ⇒
//       TypeError trong listener ⇒ toast chung; `zzz_record_fixes.js` trả 3 đối thủ cùng `icon: 10010`
//       (= Hokage IV/Minato trong bảng `hero`), cùng số bịa 160000/180000/200000, lv 48/49/50, mà không
//       có `def_heros_1..3` (ShadowFoeDetial.js:39-49 đọc của DÒNG DANH SÁCH, nên xem chi tiết cũng ném);
//   (d) THIẾU `lastFightTime` ⇒ `now - undefined*1000` = NaN nên không bao giờ hiện CD 600 s (điều 10);
//       `ReceiceDarkArenaRecordPoint` còn "chưa model" ⇒ nút "Nhận" chỉ hiện lỗi.
//
// Nguồn luật: docs/game_spec/dau_truong.md §2/§9/§10/§11 + `ShadowExplain_rule` điều 1-13 +
// `ConfigData.arenateam_rank_box` (tốc độ tích luỹ theo dải hạng 1..200) + `global_var`
// (DARK_ARENA_OPEN_LV 52, DARK_ARENA_CD_COST_STONE 50, CS_DARK_ARENA_MAX_POINT 1 000 000). Dải hạng
// KHỞI ĐẦU của Lôi Đài KHÔNG có nguồn trong config/client (server/dark_arena.js ghi rõ) — test chỉ kiểm
// "hạng > 0 và nằm trong dải mock đã khai".
//
// Chạy tay: MOCK_PORT=39000 PGDATABASE=ninja_test T15D_SCHEMA=j93 node work/tools/tests/t15d_loi_dai.js
const path = require("path");
const fs = require("fs");
const cp = require("child_process");
const Module = require("module");
const PORTS = require("../ports");
const SCHEMA = process.env.T15D_SCHEMA || PORTS.schema("t15d");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, SERVER, sql } = require("../t7b_harness");
const WSC = require("../ws_client");

const ROOT = path.join(__dirname, "../..");           // work/
const REPO = path.join(ROOT, "..");
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
const OPEN_LV = Number(CONF.global_var.find((g) => g.k === "DARK_ARENA_OPEN_LV").v_string);
const MAX_POINT = Number(CONF.global_var.find((g) => g.k === "CS_DARK_ARENA_MAX_POINT").v_string);
// Commit đầu nhánh (trước khi sửa #137) = đối chứng âm.
const BASE_COMMIT = process.env.T15D_BASE_COMMIT || "9faae921";
const SHADOW_DIR = path.join(ROOT, "client/src/modules/Shadow");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(63, "T15D_MOCK_PORT") });
const S = require(path.join(SERVER, "state"));
const DA = require(path.join(SERVER, "dark_arena"));
const SIDE = require(path.join(SERVER, "side_effects"));
const LIVE = require(path.join(SERVER, "live_state"));
const HANDLERS = require(path.join(SERVER, "rpc_handlers")).loadHandlers();

const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const heroCfg = {};
for (const r of CONF.hero || []) heroCfg[Number(r.id)] = r;
const HERO_Q = {};
for (const r of CONF.hero_quality || []) (HERO_Q[Number(r.hero_id || r.id)] = HERO_Q[Number(r.hero_id || r.id)] || []).push(Number(r.quality));
const RATE = (rank) => {
  const row = (CONF.arenateam_rank_box || []).find((r) => Number(rank) >= Number(r.rank_start) && Number(rank) <= Number(r.rank_end));
  return row ? Number(row.point) : 0;
};
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
// Chiến lực client (Hero.getPower đủ nguồn) của một bản ghi ninja — #168 đổi công thức server sang đúng
// công thức này (server/hero_snapshot.js) nên kỳ vọng ở đây dùng CHÍNH nguồn đó (phép kiểm độc lập của
// công thức nằm ở tests/t28b_arena_power.js, đối chứng âm với `heroPower` cũ).
const SNAP = require(path.join(__dirname, "../../server/hero_snapshot"));
const powerOf = (heroes) => heroes.reduce((sum, h) => sum + SNAP.power(S.npcHeroQ(Number(h.hero_id), Number(h.lv) || 1, Number(h.quality) || 1)), 0);

// ============================================================ validators (dùng CẢ cho đối chứng âm)
// Mọi trường client ĐỌC được liệt kê ở đây; thiếu/sai dạng là một "issue".
function infoIssues(d) {
  const bad = [];
  const r = d && d.rank;
  if (!r || typeof r !== "object") return ["rank không phải object (client đọc data.rank.rank)"];
  if (!isNum(Number(r.rank)) || Number(r.rank) <= 0) bad.push("rank.rank=" + JSON.stringify(r.rank) + " (hạng bản thân phải > 0)");
  if (Number(r.rank) > 0 && RATE(Number(r.rank)) > 0 && Number(d.hour_point) !== RATE(Number(r.rank))) {
    bad.push("hour_point=" + JSON.stringify(d.hour_point) + " (config arenateam_rank_box hạng " + r.rank + " = " + RATE(Number(r.rank)) + ")");
  }
  if (!isNum(Number(d.hour_point))) bad.push("hour_point=" + JSON.stringify(d.hour_point) + " (client in \"%s/h\")");
  if (!isNum(Number(d.total_point))) bad.push("total_point=" + JSON.stringify(d.total_point));
  if (!isNum(Number(d.lastFightTime))) bad.push("lastFightTime=" + JSON.stringify(d.lastFightTime) + " (client tính CD từ nó)");
  if (!isNum(Number(d.fightCount))) bad.push("fightCount=" + JSON.stringify(d.fightCount));
  for (const k of ["atk_heros_1", "atk_heros_2", "atk_heros_3", "def_heros_1", "def_heros_2", "def_heros_3"]) {
    if (typeof r[k] !== "string") bad.push("rank." + k + "=" + JSON.stringify(r[k]) + " (client đọc .length/.split ⇒ ném nếu thiếu)");
  }
  for (const k of ["def_heros_1", "def_heros_2", "def_heros_3"]) {
    if (typeof r[k] !== "string" || r[k] === "") continue;
    const arr = parse(r[k]);
    if (!Array.isArray(arr)) bad.push("rank." + k + " không phải JSON mảng");
    else for (const h of arr) if (!heroCfg[Number(h && h.hero_id)]) bad.push("rank." + k + " có hero_id lạ " + (h && h.hero_id));
  }
  return bad;
}
function matchIssues(d, me) {
  const bad = [];
  const rows = Object.values(d || {});
  if (rows.length !== 3) bad.push("có " + rows.length + " đối thủ (màn vẽ đúng 3 ô — ChallengeView.js:84-96)");
  const icons = new Set(), ids = new Set();
  for (const r of rows) {
    const tag = "đối thủ " + (r.player_id || r.fighter_id || "?") + ": ";
    if (!isNum(Number(r.fighter_id)) || !isNum(Number(r.player_id))) bad.push(tag + "thiếu fighter_id/player_id");
    if (Number(r.fighter_id) === Number(me) || Number(r.player_id) === Number(me)) bad.push(tag + "là chính mình");
    if (ids.has(Number(r.player_id))) bad.push(tag + "trùng id");
    ids.add(Number(r.player_id));
    if (!String(r.player_name || "").trim()) bad.push(tag + "tên rỗng");
    if (Number(r.player_lv) < OPEN_LV) bad.push(tag + "player_lv=" + r.player_lv + " < DARK_ARENA_OPEN_LV " + OPEN_LV);
    if (!isNum(Number(r.rank)) || Number(r.rank) <= 0) bad.push(tag + "rank=" + r.rank);
    const teams = [];
    for (const k of ["def_heros_1", "def_heros_2", "def_heros_3"]) {
      if (typeof r[k] !== "string" || !r[k]) { bad.push(tag + k + " rỗng (ShadowFoeDetial.js:39-49 đọc của dòng này)"); continue; }
      const arr = parse(r[k]);
      if (!Array.isArray(arr) || !arr.length) { bad.push(tag + k + " không phải JSON mảng khác rỗng"); continue; }
      if (arr.length > 5) bad.push(tag + k + " có " + arr.length + " ninja (tối đa 5)");
      for (const h of arr) {
        if (!heroCfg[Number(h.hero_id)]) bad.push(tag + k + " hero_id lạ " + h.hero_id);
        if (!isNum(Number(h.lv)) || !isNum(Number(h.quality))) bad.push(tag + k + " thiếu lv/quality (client vẽ #head_quality_<q>.png)");
      }
      teams.push(arr);
    }
    // Avatar phải là avatar của CHÍNH ninja đầu tiên trong đội thủ (config `hero.icon`), không phải hằng số.
    const first = teams[0] && teams[0][0];
    const wantIcon = first ? Number((heroCfg[Number(first.hero_id)] || {}).icon) : NaN;
    if (isNum(wantIcon) && Number(r.icon) !== wantIcon) bad.push(tag + "icon=" + r.icon + " (config ninja " + first.hero_id + " = " + wantIcon + ")");
    icons.add(Number(r.icon));
    // Chiến lực phải TÍNH từ chính 15 ninja của đối thủ (công thức client), không phải số bịa.
    if (teams.length === 3) {
      const want = powerOf([].concat(teams[0], teams[1], teams[2]));
      if (Number(r.fight_value) !== want) bad.push(tag + "fight_value=" + r.fight_value + " (tính từ đội hình = " + want + ")");
    } else if (Number(r.fight_value)) {
      bad.push(tag + "có fight_value=" + r.fight_value + " nhưng không có đủ 3 đội hình để đối chiếu (số bịa)");
    }
  }
  // Avatar phải THEO ĐỐI THỦ: cùng một avatar cho nhiều đối thủ = seed (ảnh người dùng: cả 3 mặt Minato).
  if (rows.length >= 2 && icons.size !== rows.length) {
    bad.push(rows.length + " đối thủ dùng chung avatar " + [...icons].join(",") + " (ảnh người dùng: cả 3 mặt Minato)");
  }
  return bad;
}
function foeIssues(d) {
  const bad = [];
  if (!isNum(Number(d.player_id))) bad.push("thiếu player_id (ShadowEmbattleView.js:363 gửi lại khi vào trận)");
  if (!String(d.player_name || "").trim()) bad.push("thiếu player_name");
  if (!isNum(Number(d.player_lv)) || !isNum(Number(d.rank))) bad.push("thiếu player_lv/rank (ShadowFoeDetial.js:23-32)");
  if (!heroCfg[Number((parse(d.def_heros_1 || "[]") || [{}])[0] && (parse(d.def_heros_1 || "[]") || [{}])[0].hero_id)]) {
    bad.push("def_heros_1 không có hero thật");
  }
  for (const k of ["def_heros_1", "def_heros_2", "def_heros_3"]) {
    const arr = parse(d[k] || "");
    if (!Array.isArray(arr) || !arr.length) bad.push(k + " rỗng");
  }
  return bad;
}
function rankIssues(d, me, myLv) {
  const bad = [];
  const rows = (d && d.ranks) || [];
  if (!Array.isArray(rows) || rows.length < 2) return ["ranks không phải mảng ≥2 (client lặp + sort theo rank)"];
  for (const r of rows) {
    if (!isNum(Number(r.rank)) || Number(r.rank) <= 0) bad.push("dòng hạng " + JSON.stringify(r.rank));
    const isMine = Number(r.fighter_id) === Number(me);
    // Dòng của MÌNH có thể chưa đặt tên làng ⇒ client hiện LANSTR.nonameteam (ChallengeItemRender/ShadowRankItemRender).
    if (!isMine && !String(r.player_name || "").trim()) bad.push("dòng hạng " + r.rank + " (NPC) không có tên");
    if (!isNum(Number(r.player_lv))) bad.push("dòng hạng " + r.rank + " thiếu player_lv");
    if (!isNum(Number(r.icon))) bad.push("dòng hạng " + r.rank + " thiếu icon (client gọi getIcon/getFrame)");
  }
  const sorted = rows.every((r, i) => i === 0 || Number(rows[i - 1].rank) <= Number(r.rank));
  if (!sorted) bad.push("ranks không xếp theo hạng (ShadowRankView sort thật nhưng dòng của mình phải nằm đúng chỗ)");
  const mine = rows.filter((r) => Number(r.fighter_id) === Number(me));
  if (mine.length !== 1) bad.push("thiếu/thừa dòng của mình (" + mine.length + ")");
  else if (Number(mine[0].player_lv) !== Number(myLv)) bad.push("dòng của mình player_lv=" + mine[0].player_lv + " (thật " + myLv + ")");
  return bad;
}

// ============================================================ in-process: dựng state đủ điều kiện
function fullState(opts) {
  const o = opts || {};
  const st = S.makeState();
  S.setState(st);
  S.setPlayerId(77001);
  global.__player = st.attr;
  st.attr.team_lv = o.lv === undefined ? OPEN_LV : o.lv;
  st.attr.vip_lv = 8;
  st.attr.stone = 10000;
  const ids = S.NPC_IDS.slice(0, o.heroes === undefined ? 15 : o.heroes);
  for (const id of ids) st.heroes[id] = S.npcHero(id, 1);
  // J64: trận 3 ván cần CẢ 3 đội công (client ShadowEmbattleView.js:318-326 chặn trước khi gửi), nên
  // state dựng đủ 3 đội công + 3 đội thủ. `lineup:false` = chưa xếp đội nào.
  st.arena.dark_lineups = {
    1: o.lineup === false ? [] : [ids.slice(0, 5), ids.slice(5, 10), ids.slice(10, 15)],
    2: o.lineup === false ? [] : [ids.slice(0, 5), ids.slice(5, 10), ids.slice(10, 15)],
  };
  st.misc = st.misc || {};
  return st;
}
// Mốc giờ cố định theo giờ client (GMT+7) để luật tích luỹ/khung giờ không phụ thuộc lúc chạy test.
const at = (h, m) => Math.floor(Date.UTC(2026, 0, 5, h - 7, m || 0) / 1000); // 0h UTC 5/1 = 7h sáng GMT+7
const REAL_NOW = S.NOW;
let clock = at(15, 0);

(async () => {
  // ---------------------------------------------------------------- A. client đọc gì (kiểm tĩnh)
  const sv = fs.readFileSync(path.join(SHADOW_DIR, "ShadowView.js"), "utf8");
  const eb = fs.readFileSync(path.join(SHADOW_DIR, "ShadowEmbattleView.js"), "utf8");
  const ci = fs.readFileSync(path.join(SHADOW_DIR, "ChallengeItemRender.js"), "utf8");
  const fd = fs.readFileSync(path.join(SHADOW_DIR, "ShadowFoeDetial.js"), "utf8");
  H.check("A1 ShadowView in tốc độ tích luỹ bằng \"%s/h\" từ data.hour_point và ô tổng từ total_point",
    /ShadowView_xiaoshi[^)]*hour_point/.test(sv) && /total_point/.test(sv));
  H.check("A2 ShadowView đếm CD từ data.lastFightTime (thiếu ⇒ NaN ⇒ không bao giờ hiện chờ)",
    /lastFightTime \* 1000/.test(sv));
  H.check("A3 ShadowEmbattleView đọc rank.atk_heros_1..3.length (thiếu ⇒ TypeError ⇒ toast chung)",
    /_myDataInfo\.rank\.atk_heros_1\.length/.test(eb) && /atk_heros_3/.test(eb));
  H.check("A4 ShadowEmbattleView gửi DarkArenaFight bằng _npcData.player_id ⇒ reply chi tiết phải có player_id",
    /sendPackage\(SVRCMD\.DarkArenaFight,\s*\[this\._npcData\.player_id\]\)/.test(eb));
  H.check("A5 ô đối thủ vẽ avatar bằng gamePlayer.getIcon(obj.icon) ⇒ icon phải là avatar trong config",
    /getIcon\(this\._obj\.icon\)/.test(ci));
  H.check("A6 popup chi tiết đọc def_heros_1..3 của DÒNG DANH SÁCH (obj) ⇒ MatcDarkhFighters phải có 3 đội",
    /obj\.def_heros_1\.length/.test(fd));
  H.check("A7 Lôi Đài mở ở cấp " + OPEN_LV + " (DARK_ARENA_OPEN_LV) — đúng tài khoản Lv52 trong ảnh", OPEN_LV === 52);

  // ---------------------------------------------------------------- B. in-process: luật tích luỹ
  S.NOW = () => clock;
  const r15 = 150, r201 = 201;
  H.check("B1 hourRate theo bảng config: hạng 1 = 50, 11 = 23, 101/200 = 11, ngoài top 200 = 0 (điều 13)",
    DA.hourRate(1) === RATE(1) && DA.hourRate(11) === RATE(11) && DA.hourRate(101) === RATE(101)
    && DA.hourRate(200) === RATE(200) && DA.hourRate(r201) === 0,
    [1, 11, 101, 200, 201].map((r) => r + "→" + DA.hourRate(r)).join(" "));
  H.check("B2 khung tích luỹ 12h–23h: 12:00→15:00 = 3 h; 22:00→01:00 = 1 h; 00:00→08:00 = 0 h; 11:00→12:30 = 0 h",
    DA.windowHours(at(12), at(15)) === 3 && DA.windowHours(at(22), at(25)) === 1
    && DA.windowHours(at(0), at(8)) === 0 && DA.windowHours(at(11), at(12, 30)) === 0,
    [DA.windowHours(at(12), at(15)), DA.windowHours(at(22), at(25)), DA.windowHours(at(0), at(8))].join(","));
  {
    const st = fullState();
    st.misc.darkArena = { rank: r15, fightCount: 0, totalPoint: 0, lastAccrue: at(12) };
    clock = at(15);
    const info = HANDLERS.DarkArenaInfo([]);
    H.check("B3 mở màn sau 3 giờ trong khung ⇒ total_point = 3 × 11 = 33 (client hiện ô tổng, không rỗng)",
      Number(info.total_point) === 33 && Number(info.hour_point) === RATE(r15),
      "total_point=" + info.total_point + " hour_point=" + info.hour_point);
    const again = HANDLERS.DarkArenaInfo([]);
    H.check("B4 mở màn lần hai KHÔNG cộng lại số cũ (mốc lastAccrue)", Number(again.total_point) === 33, "total_point=" + again.total_point);
    clock = at(16);
    H.check("B5 thêm 1 giờ ⇒ +11 (tích luỹ chảy theo giờ thật)",
      Number(HANDLERS.DarkArenaInfo([]).total_point) === 44);
    // Ngoài khung 12h–23h (00:00 → 02:00 hôm sau): mốc tích luỹ đặt tại 00:00 nên không có giờ nào để cộng.
    st.misc.darkArena.lastAccrue = at(24);
    clock = at(26);
    H.check("B6 ra khỏi khung 23h ⇒ không cộng thêm giờ nào (điều 13)", Number(HANDLERS.DarkArenaInfo([]).total_point) === 44);
    const before = Number(st.attr.dark_arena_point);
    const cl = HANDLERS.ReceiceDarkArenaRecordPoint([]);
    H.check("B7 nút Nhận: point = 44, cộng ĐÚNG vào attr.dark_arena_point (Xu Kage = ActiveItem type 7)",
      Number(cl.point) === 44 && Number(st.attr.dark_arena_point) === before + 44,
      "point=" + cl.point + " dark_arena_point " + before + "→" + st.attr.dark_arena_point);
    H.check("B8 nhận xong ô tổng về 0 và gọi LẦN HAI trả point=0 (không nhận đôi)",
      Number(HANDLERS.DarkArenaInfo([]).total_point) === 0 && Number(HANDLERS.ReceiceDarkArenaRecordPoint([]).point) === 0);
    st.attr.dark_arena_point = MAX_POINT;
    const maxErr = HANDLERS.ReceiceDarkArenaRecordPoint([]);
    H.check("B9 Xu Kage đã chạm trần " + MAX_POINT + " ⇒ lỗi 65014 (error_65014 của client), không cộng thêm",
      errOf(maxErr) && Number(errOf(maxErr).code) === 65014, JSON.stringify(errOf(maxErr) || {}));
  }
  // ---------------------------------------------------------------- C. in-process: cổng vào trận
  {
    const good = fullState();
    clock = at(15);
    const g0 = DA.fightGate();
    H.check("C1 đủ điều kiện (cấp 52, 15 ninja, có đội thủ, 15h, 0 lượt, không CD) ⇒ qua cổng", !g0, JSON.stringify(g0 || {}));
    const foeId = Number(Object.values(HANDLERS.MatcDarkhFighters([]))[0].player_id);
    // J64 (#139): trận Lôi Đài do CHÍNH CLIENT chạy như Đấu trường thường (#117) — server trả
    // `local_fight` + 3 seed + 3 đội thủ đầy đủ chỉ số, tiêu 1 lượt và đặt CD, KHÔNG sinh replay giả.
    // T45: server mô phỏng 3 ván trong worker (handler trả {__async, done}) — ở đây chỉ kiểm phần ĐỒNG BỘ
    // (đủ điều kiện, tiêu 1 lượt + đặt CD, biên nhận do server chốt); kết quả/biên bản: t45c_dark_server.js.
    const fight = HANDLERS.DarkArenaFight([foeId]);
    const df = fight && !errOf(fight) ? fight : {};
    const pend = (good.misc.darkArenaPending) || {};
    H.check("C2 đánh trận: handler giao cho worker mô phỏng 3 ván (__async), đã tiêu 1 lượt + đặt CD, biên nhận 3 seed do server chốt",
      !errOf(fight) && !!df.__async && typeof df.done === "function"
      && Number(good.misc.darkArena.fightCount) === 1 && Number((good.misc.chargesCd || {}).dark) > 0
      && pend.server === true && Array.isArray(pend.seeds) && pend.seeds.length === 3,
      JSON.stringify(errOf(fight) || { async: !!df.__async, seeds: pend.seeds }));
    if (df.__async) df.__async.catch(() => {});
    clock = at(3);
    const closed = HANDLERS.DarkArenaFight([foeId]);
    H.check("C3 0h–8h không khiêu chiến được (điều 12) ⇒ mã 20008 (error_20008 của client)",
      errOf(closed) && Number(errOf(closed).code) === 20008, JSON.stringify(errOf(closed) || {}));
    clock = at(15);
    good.misc.darkArena = { rank: 150, fightCount: 5, totalPoint: 0, lastAccrue: at(15) };
    H.check("C4 hết 5 lượt ⇒ mã 20006", Number((errOf(HANDLERS.DarkArenaFight([foeId])) || {}).code) === 20006);
    good.misc.darkArena.fightCount = 0;
    // CD so với giờ THẬT (live_state.cdLeft), không phải giờ giả của phần luật ⇒ đặt mốc theo Date.now().
    LIVE.setCd(good, "dark", Math.floor(Date.now() / 1000) - 60);
    const cdErr = errOf(HANDLERS.DarkArenaFight([foeId]));
    H.check("C5 đang chờ 600 s ⇒ mã 20005 kèm số giây còn lại", Number(cdErr && cdErr.code) === 20005 && /giây/.test(String(cdErr.msg)));
    good.misc.chargesCd = { arena: 0, dark: 0 };
    H.check("C6 fighter_id lạ ⇒ mã 20003, không bịa đối thủ", Number((errOf(HANDLERS.DarkArenaFight([1])) || {}).code) === 20003);
    const lv51 = fullState({ lv: 51 });
    H.check("C7 cấp đội 51 < " + OPEN_LV + " ⇒ mã 18003 (client chặn trước, server vẫn phải kiểm)",
      Number((errOf(HANDLERS.DarkArenaFight([foeId])) || {}).code) === 18003);
    fullState(); // khôi phục 15 ninja
    const noLine = fullState({ lineup: false });
    const noLineErr = errOf(HANDLERS.DarkArenaFight([foeId]));
    H.check("C8 chưa xếp đội thủ ⇒ lỗi 43003 nói rõ phải xếp đội (điều 3)", Number(noLineErr && noLineErr.code) === 43003 && /đội thủ/.test(String(noLineErr.msg)));
    fullState({ heroes: 14 });
    H.check("C9 chưa đủ 15 ninja ⇒ lỗi 43003 nêu số ninja đang có", /15 ninja/.test(String((errOf(HANDLERS.DarkArenaFight([foeId])) || {}).msg || "")));
    fullState();
  }
  // ---------------------------------------------------------------- D. in-process: lệnh phụ của màn
  {
    const st = fullState();
    st.attr.stone = 1000;
    st.goods2Count = {};
    st.misc.darkArena = { rank: 150, fightCount: 2, totalPoint: 0, lastAccrue: at(15) };
    const r = HANDLERS.BuyGoods2([12001]);
    H.check("D1 \"Mua\" lượt Lôi Đài (goods2 12001, type 14): −100 KC, +3 lượt của LÔI ĐÀI, không đụng lượt Đấu trường",
      !errOf(r) && Number(st.attr.stone) === 900 && Number(st.misc.darkArena.fightCount) === 0
      && Number(st.arena.fight_count) === 0 && Number(st.goods2Count[12001]) === 1,
      JSON.stringify(errOf(r) || { stone: st.attr.stone, dark: st.misc.darkArena.fightCount }));
    st.arena.fight_count = 3;
    HANDLERS.BuyGoods2([3001]);
    H.check("D2 goods2 3001 (Đấu trường) vẫn chỉ trừ lượt Đấu trường — đổi #137 không làm lệch màn khác",
      Number(st.arena.fight_count) === 0 && Number(st.misc.darkArena.fightCount) === 0);
    st.misc.darkArena = { rank: 150, fightCount: 3, totalPoint: 88, lastAccrue: at(15) };
    SIDE.resetDayCounters(st);
    H.check("D3 mốc 05:00 reset lượt Lôi Đài nhưng GIỮ hạng + Xu Kage đã tích (điều 9)",
      Number(st.misc.darkArena.fightCount) === 0 && Number(st.misc.darkArena.rank) === 150 && Number(st.misc.darkArena.totalPoint) === 88);
    // J64: sau khi mở trận (C2) vẫn CHƯA có kết quả nên chưa có dòng lịch sử — không bịa trận.
    H.check("D4 chưa có trận nào: DarkArenaFightHistory là DANH SÁCH rỗng, HistoryInfo trả history falsy (không bịa trận)",
      Array.isArray(HANDLERS.DarkArenaFightHistory([]).history)
      && HANDLERS.DarkArenaFightHistory([]).history.length === 0
      && !HANDLERS.DarkArenaFightHistoryInfo([1]).history);
    const shop = HANDLERS.ShopInfo([7]);
    const info = parse((shop.playerShop || {}).info || "");
    H.check("D5 nút \"Đổi\" (shop Lôi Đài, shop_type 7): 6 món bán bằng Xu Kage", !errOf(shop) && info && Object.keys(info).length === 6,
      "món=" + (info ? Object.keys(info).length : "?"));
  }
  S.NOW = REAL_NOW;

  // ---------------------------------------------------------------- E. WS: đúng thứ tự màn hình gửi
  await H.prepare();
  await H.startMock();
  const up = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify(["t15d_" + Date.now(), "pw15d"]) })).json();
  const ws = await WSC.connect(H.mockPort, { defaultTimeoutMs: 8000 });
  const login = await ws.ask("Login", [up[0], up[1], 1]);
  const me = Number(D(login).player_id);
  await ws.ask("PlayerInfo", []);
  H.check("E0 tài khoản mới đăng nhập qua ws_client (mock " + H.mockPort + ", schema " + SCHEMA + ")", !!me, "player_id=" + me);

  const info0 = D(await ws.ask("DarkArenaInfo", []));
  H.check("E1 DarkArenaInfo: đủ 10 trường client đọc, hạng > 0, hour_point/total_point/lastFightTime là SỐ",
    infoIssues(info0).length === 0, JSON.stringify(infoIssues(info0)));
  H.check("E2 chưa lưu đội thủ ⇒ def_heros_1..3 = \"\" (để client tự gửi SetDarkArenaLineup), atk_heros_1..3 vẫn là chuỗi",
    info0.rank.def_heros_1 === "" && info0.rank.def_heros_2 === "" && info0.rank.def_heros_3 === ""
    && typeof info0.rank.atk_heros_1 === "string");
  H.check("E3 hạng khởi đầu nằm trong dải mock đã khai " + DA.START_MIN + "–" + DA.START_MAX + " và hour_point = " + RATE(DA.START_MIN) + "/h",
    Number(info0.rank.rank) >= DA.START_MIN && Number(info0.rank.rank) <= DA.START_MAX && Number(info0.hour_point) === RATE(DA.START_MIN),
    "rank=" + info0.rank.rank + " hour_point=" + info0.hour_point);

  // Đội thủ: đúng luồng Khiêu chiến (lấy danh sách → bấm 1 đối thủ → xem chi tiết → vào trận)
  const foes = D(await ws.ask("MatcDarkhFighters", []));
  H.check("E4 MatcDarkhFighters: 3 đối thủ, avatar LẤY TỪ CONFIG và KHÁC nhau (ảnh người dùng: cả 3 mặt Minato)",
    matchIssues(foes, me).length === 0, JSON.stringify(matchIssues(foes, me)));
  const row1 = Object.values(foes)[0];
  const detail = D(await ws.ask("PlayerDarkArenaInfo", [row1.player_id]));
  H.check("E5 PlayerDarkArenaInfo: đủ 3 đội thủ + player_id để vào trận", foeIssues(detail).length === 0 && Number(detail.player_id) === Number(row1.player_id),
    JSON.stringify(foeIssues(detail)));
  // J121: id 1 KHÔNG còn là "id lạ" — đó chính là nhân vật của test này (xem chi tiết chính mình nay trả
  // dữ liệu của mình). Dùng id không phải mình, cũng không phải NPC (NPC = 800000 + hạng).
  const badFoe = await ws.ask("PlayerDarkArenaInfo", [999999999]);
  H.check("E6 id đối thủ lạ ⇒ lỗi 20003 (không bịa đội hình như code cũ)", Number((errOf(badFoe) || {}).code) === 20003);
  const ranks = D(await ws.ask("DarkArenaRank", []));
  H.check("E7 DarkArenaRank: có dòng của mình đúng hạng/cấp, mọi dòng có rank/tên/lv/avatar",
    rankIssues(ranks, me, 1).length === 0, JSON.stringify(rankIssues(ranks, me, 1)));

  // Lưu đội thủ THẬT: client gửi [2, ids1..3]; đội công [1, …] phải KHÔNG đội lên "Đội hình thủ"
  const heroBag = D(await ws.ask("GetHeros", [])).heros || {};
  const owned = (Array.isArray(heroBag) ? heroBag : Object.values(heroBag))
    .map((h) => String((h && (h.hero_id || h.id)) || "")).filter(Boolean);
  const three = ["", "", ""];
  if (owned.length >= 1) three[0] = owned.slice(0, 5).join(",");
  if (owned.length >= 6) three[1] = owned.slice(5, 10).join(",");
  if (owned.length >= 11) three[2] = owned.slice(10, 15).join(",");
  await ws.ask("SetDarkArenaLineup", [2].concat(three));
  const infoD = D(await ws.ask("DarkArenaInfo", []));
  const def1 = infoD.rank.def_heros_1 === "" ? [] : parse(infoD.rank.def_heros_1) || [];
  H.check("E8 SetDarkArenaLineup [2, …] ⇒ def_heros_1 trả đúng đội THỦ đã lưu (trước đây đọc nhầm cột đội công)",
    owned.length > 0 && def1.length === String(three[0]).split(",").filter(Boolean).length
    && def1.every((h) => owned.includes(String(h.hero_id))),
    "def_heros_1=" + String(infoD.rank.def_heros_1).slice(0, 120));
  await ws.ask("SetDarkArenaLineup", [1, three[0], "", ""]);
  const infoA = D(await ws.ask("DarkArenaInfo", []));
  H.check("E9 SetDarkArenaLineup [1, …] chỉ đổi atk_heros_*, def_heros_1 giữ nguyên",
    infoA.rank.atk_heros_1 === three[0] && infoA.rank.def_heros_1 === infoD.rank.def_heros_1);

  // Các lệnh còn lại của màn: lịch sử, nhận thưởng, vào trận (tài khoản lv1 ⇒ cổng cấp chặn trước)
  H.check("E10 DarkArenaFightHistory: history là mảng (client .length) — Lịch sử trống, không lỗi",
    Array.isArray(D(await ws.ask("DarkArenaFightHistory", [])).history));
  const claim0 = D(await ws.ask("ReceiceDarkArenaRecordPoint", []));
  H.check("E11 nút Nhận khi chưa tích được gì ⇒ point=0 (client hiện \"Hiện không có thưởng để nhận\"), không lỗi",
    !errOf(claim0) && Number(claim0.point) === 0);
  const fight1 = await ws.ask("DarkArenaFight", [row1.player_id]);
  H.check("E12 tài khoản cấp 1 vào trận ⇒ mã 18003 câu tiếng Việt (server kiểm cấp, không giả thành công)",
    Number((errOf(fight1) || {}).code) === 18003, JSON.stringify(errOf(fight1) || {}));

  // T5b: hạng Lôi Đài phải được lưu vào characters.data (tiến độ, không mất khi thoát)
  let saved = null;
  for (let i = 0; i < 40 && !saved; i += 1) {
    const rows = await sql("SELECT data FROM characters WHERE id = $1", [me], SCHEMA);
    const data = rows[0] && (typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data);
    const da = data && data.misc && data.misc.darkArena;
    if (da && Number(da.rank) > 0) saved = da;
    else await H.sleep(100);
  }
  H.check("E13 hạng + mốc tích luỹ của Lôi Đài được T5b lưu vào characters.data (đăng nhập lại vẫn còn)",
    !!saved && Number(saved.rank) === Number(info0.rank.rank), JSON.stringify(saved || {}));

  // ---------------------------------------------------------------- F. đối chứng âm: NGUYÊN VĂN code cũ
  // Nạp handler của commit đầu nhánh (trước khi sửa #137) và CHẠY CÙNG validators: phép kiểm E1/E4/E5 ở
  // trên phải ĐỎ với code cũ. Không có mục này thì "sửa xong xanh" không chứng minh được gì.
  const loadOld = (rel) => {
    const src = cp.execFileSync("git", ["show", BASE_COMMIT + ":" + rel], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
    // Tên file giả nằm ĐÚNG thư mục handlers/ để `require("../state")` của code cũ phân giải như thật.
    const file = path.join(SERVER, "handlers", path.basename(rel).replace(/\.js$/, "_T15D_old.js"));
    const m = new Module(file, null);
    m.filename = file;
    m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(src, file);
    return m.exports;
  };
  let oldInfo = null, oldMatch = null, oldErr = "";
  try {
    oldInfo = loadOld("work/server/handlers/z_seed_rest.js").DarkArenaInfo;
    oldMatch = loadOld("work/server/handlers/zzz_record_fixes.js").MatcDarkhFighters;
  } catch (e) { oldErr = (e && e.message) || String(e); }
  if (!oldInfo || !oldMatch) {
    H.check("F1 đối chứng âm: nạp được code cũ " + BASE_COMMIT, false, oldErr.slice(0, 200));
  } else {
    fullState();
    const gi = oldInfo([]);
    const issI = infoIssues(gi);
    H.check("F1 đối chứng âm: DarkArenaInfo cũ bị E1 bắt (thiếu hour_point/total_point/lastFightTime/atk_heros, hạng 0)",
      issI.length >= 4, issI.slice(0, 4).join(" | "));
    const gm = oldMatch([]);
    const issM = matchIssues(gm, 0);
    H.check("F2 đối chứng âm: MatcDarkhFighters cũ bị E4 bắt (cùng avatar, chiến lực bịa, thiếu def_heros_*)",
      issM.some((x) => /chung avatar/.test(x)) && issM.some((x) => /fight_value|def_heros_1/.test(x)),
      issM.slice(0, 3).join(" | "));
  }

  await H.finish();
})().catch(async (e) => {
  console.log("LỖI TEST: " + ((e && e.stack) || e));
  try { H.check("test chạy hết (mọi bước) — " + ((e && e.message) || e), false); } catch (e2) { /* bỏ */ }
  try { await H.finish(); } catch (e2) { process.exit(1); }
});
