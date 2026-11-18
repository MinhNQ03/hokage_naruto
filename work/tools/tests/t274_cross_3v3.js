// T274 — Liên server 3v3 (client modules/cross3v3, bản Play 1.0.3.74): 3 đội x 5 ninja ĐÃ THỨC TỈNH,
// 5 lượt/ngày, 10 phút chờ giữa hai trận, thư thưởng hạng 22:00, đóng 00:00–08:00, mở ở cấp 70.
// Nguồn luật: work/tools/reports/T274/play_3v3.json (lang_en CS_3v3Explain_rule, 8 điều + 2 global_var
// CS_3V3_ARENA_OPEN_LV/CD_COST_STONE, bảng cs_3v3arena_rank_box 81 dòng) và strings_*.txt (tên lệnh
// Cross3v3Arena*, CrossSet3v3ArenaLineup, CrossMatch3v3ArenaFighters, CrossClear3v3ArenaFightCD,
// CrossPlayer3v3ArenaInfo).
//
// Chạy: MOCK_PORT=53774 PGDATABASE=ninja_test T274_SCHEMA=j274 node work/tools/tests/t274_cross_3v3.js
const fs = require("fs");
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T274_SCHEMA || PORTS.schema("t274");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const LADDER = require(path.join(SERVER, "arena_ladder"));

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(80, "T274_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const msgOf = (r) => String(((errOf(r) || {}).msg) || ((errOf(r) || {}).message) || "");
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const wsUrl = (sid) => "ws://127.0.0.1:" + H.mockPort + "/rpc?sid=" + sid;
const ROOT = path.join(__dirname, "..", "..", "..");
const CLIENT = path.join(ROOT, "work/client/src");

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
async function reauth(acc) {
  const r = await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) });
  const j = await r.json();
  acc.accountId = Number(j[0]);
  acc.key = j[1];
  return acc;
}
async function login(acc, sid) {
  const s = await WSC.connect(wsUrl(sid || acc.sid), { defaultTimeoutMs: 15000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 0]);
  s.playerId = Number(D(r).player_id) || 0;
  s.sid = sid || acc.sid;
  if (!s.playerId) throw new Error("Login lỗi S" + (sid || acc.sid) + ": " + JSON.stringify(errOf(r) || r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 80; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
const info = (s, cmd) => s.ask(cmd, []).then((r) => D(r));
const rankIn = (s, cmd) => info(s, cmd).then((d) => Number((d.rank || {}).rank) || 0);
const hist = (s, cmd) => s.ask(cmd, []).then((r) => D(r).history || []);
const fullRecords = (raw) => {
  try {
    const list = JSON.parse(raw || "[]");
    if (!Array.isArray(list) || !list.length) return false;
    return list.every((h) => Number(h.hero_id) > 0 && Number(h.hp) > 0 && Number(h.atk) > 0 && Number(h.fight_value) > 0);
  } catch (e) { return false; }
};
const cnt = (raw) => { try { const a = JSON.parse(raw || "[]"); return Array.isArray(a) ? a.length : 0; } catch (e) { return -1; } };
async function tick(whenSec) {
  const r = await fetch(H.mock + "/__tick?now=" + whenSec, { method: "GET" });
  return r.json();
}
const readSrc = (rel) => fs.readFileSync(path.join(CLIENT, rel), "utf8");
const hasFile = (rel) => { try { return fs.statSync(path.join(CLIENT, rel)).isFile(); } catch (e) { return false; } };

(async () => {
  console.log("== t274_cross_3v3: mock " + H.mockPort + " · schema " + SCHEMA + " · DB " + DB + " ==");
  await H.prepare();
  await H.startMock({ MOCK_CROSS_MIN: "900" });
  const stamp = Date.now();
  const accounts = [];
  let A = null, B = null, C = null, DACC = null;
  try {
    // ---------- (0) client: 17 module cross3v3 + điểm vào CrossBattleChoose + lệnh + ngôn ngữ ----------
    const MODS = ["Cross3v3ChallengeItemRender", "Cross3v3ChallengeView", "Cross3v3NotesViewItemRender", "Cross3v3NotesView",
      "Cross3v3DefendItemRender", "Cross3v3EmbattleView", "Cross3v3Explain", "Cross3v3FightNotes", "Cross3v3FoeDetial",
      "Cross3v3MainViewItem", "Cross3v3MainView", "Cross3v3NotesItemRender", "Cross3v3RankItemRender", "Cross3v3RankView",
      "Cross3v3SetHeroItem", "Cross3v3SetView", "Cross3v3View"];
    const missing = MODS.filter((n) => !hasFile("modules/cross3v3/" + n + ".js"));
    check(missing.length === 0, "client: đủ 17 module modules/cross3v3/*.js như bản Play", "thiếu: " + missing.join(","));
    let choose = "";
    try { choose = readSrc("modules/crossPK/CrossBattleChoose.js"); } catch (e) { /* báo ở check dưới */ }
    const chooseBody = (choose.split("choose3v3")[1] || "").split("\n").slice(0, 12).join("\n");
    check(/choose3v3/.test(choose) && /Cross(3v3|ServerStatus)/.test(chooseBody) && chooseBody.replace(/\s/g, "").length > 40,
      "client: CrossBattleChoose.choose3v3 có thân hàm thật (bản gốc rỗng ở dòng 72)", chooseBody.slice(0, 120));
    check(/choose_3v3\.png|cc_07_the_3v3\.png|"07_the_3v3"/.test(choose),  // T276: tên ảnh ghép "cc_" + CARDS[i][1] + ".png"
      "client: thẻ 3v3 trong CrossBattleChoose dùng ảnh 3v3 (choose_3v3 cũ hoặc cc_07_the_3v3 bộ Chương T276)");
    let files = "";
    try { files = readSrc("Files.js"); } catch (e) { /* báo ở check dưới */ }
    check(/modules\/cross3v3\/Cross3v3MainView\.js/.test(files) && /modules\/cross3v3\/Cross3v3View\.js/.test(files),
      "client: Files.js nạp module cross3v3");
    let cmds = "";
    try { cmds = readSrc("mainCtrl/Command.js"); } catch (e) { /* báo ở check dưới */ }
    const NEED = ["Cross3v3ArenaInfo", "CrossSet3v3ArenaLineup", "CrossMatch3v3ArenaFighters", "Cross3v3ArenaFight",
      "Cross3v3ArenaRank", "Cross3v3ArenaAllRankInfo", "Cross3v3ArenaFightHistory", "Cross3v3ArenaFightHistoryInfo",
      "CrossClear3v3ArenaFightCD", "CrossPlayer3v3ArenaInfo"];
    const noCmd = NEED.filter((c) => cmds.indexOf(c) < 0);
    check(noCmd.length === 0, "client: Command.js khai báo đủ 10 lệnh Cross3v3Arena*", "thiếu: " + noCmd.join(","));
    let ev = "";
    try { ev = readSrc("utils/EventConst.js"); } catch (e) { /* báo ở check dưới */ }
    check(/updateCross3v3Def/.test(ev), "client: EventConst có updateCross3v3Def");
    let rule = "";
    try { rule = readSrc("mainCtrl/RuleText.js"); } catch (e) { /* báo ở check dưới */ }
    check(/CS_3v3Explain_rule/.test(rule), "client: RuleText có bản dịch luật CS_3v3Explain_rule (8 điều nguyên văn)");

    // ---------- (1) tài khoản: cấp 70, 35 ninja; A/B/C thức tỉnh 15 ninja, D thì không ----------
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const HEROES = require(path.join(SERVER, "state")).CONFIG.hero.slice(0, 35).map((h) => Number(h.id));
    // Ninja có dòng hero_quality quality >= 12 (AWAKE_QUALITY, state.js:84) để "thức tỉnh" là hợp lệ.
    const QUAL = {};
    for (const r of require(path.join(SERVER, "state")).CONFIG.hero_quality) {
      const q = Number(r.quality) || 0;
      if (q >= 12) QUAL[Number(r.hero_id)] = Math.max(QUAL[Number(r.hero_id)] || 0, q);
    }
    const WAKE = HEROES.filter((id) => QUAL[id]);
    const WAKE15 = WAKE.slice(0, 15);
    check(WAKE15.length === 15, "fixture: có 15 ninja hợp lệ để thức tỉnh", WAKE15.join(","));
    await H.startAdmin();
    await H.loginAdmin();
    const grantHeroes = async (id) => {
      const have = new Set((await sql("SELECT hero_id FROM character_heroes WHERE character_id = $1", [id], SCHEMA)).map((r) => Number(r.hero_id)));
      const missing = HEROES.filter((hid) => !have.has(hid));
      if (!missing.length) return;
      const r = await H.api.post("/api/characters/" + id + "/bag", {
        reason: "T274: đủ 35 ninja cho 3 đội 3v3", items: missing.map((hid) => ({ kind: "hero", ref_id: hid, delta: 1 })),
      });
      if (r.status !== 200) throw new Error("cấp ninja lỗi: " + JSON.stringify(r.body).slice(0, 200));
    };
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const mk = async (tag, sid, wake) => {
      const user = "t274_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await signup(user, pass);
      const acc = { accountId: Number(up[0]), key: up[1], user, pass, sid };
      let s = await login(acc, sid);
      const id = s.playerId;
      await offline(s);
      // Global_var CS_3V3_ARENA_OPEN_LV = 70 (play_3v3.json) — client chặn y như 1v1/7v7.
      await adjust.adjust(actx(aid, [id], { level: 70, reason: "T274: mở Liên server 3v3" }));
      await waitPending(id);
      s = await login(acc, sid);
      await offline(s);
      await grantHeroes(id);
      s = await login(acc, sid);
      await offline(s);
      if (wake) {
        // Thức tỉnh THẬT: quality >= 12 trong DB rồi đăng nhập lại (state.js refreshStats đặt has_awake).
        await sql("UPDATE character_heroes SET data = data || jsonb_build_object('quality', $3::int) WHERE character_id = $1 AND hero_id = ANY($2::int[])",
          [id, WAKE15, 17], SCHEMA);
      }
      s = await login(acc, sid);
      acc.s = s;
      acc.id = id;
      accounts.push(acc);
      return acc;
    };
    A = await mk("a", 1, true);
    B = await mk("b", 2, true);
    C = await mk("c", 3, true);
    DACC = await mk("d", 4, false);

    const CROSS = require(path.join(SERVER, "cross_arena"));
    const feat = (list, f) => (list || []).find((x) => x.feature === f) || {};
    const stA = D(await A.s.ask("CrossServerStatus", [])).features;
    check(feat(stA, "3v3").enabled === true, "cổng Liên server: feature '3v3' enabled:true khi cấp " + CROSS.KINDS["3v3"].openLv() + " + 15 ninja thức tỉnh (Netty.withCrossAccess)",
      JSON.stringify(feat(stA, "3v3")));
    const stD = D(await DACC.s.ask("CrossServerStatus", [])).features;
    check(feat(stD, "3v3").enabled === false && /thức tỉnh/.test(String(feat(stD, "3v3").message || "")),
      "cổng Liên server: chưa đủ 15 ninja thức tỉnh ⇒ đóng kèm lý do (CS_3v3Arena_notenoughawaken)", JSON.stringify(feat(stD, "3v3")));
    const dInfo = await DACC.s.ask("Cross3v3ArenaInfo", []);
    check(!!errOf(dInfo) && /thức tỉnh/.test(msgOf(dInfo)), "server chặn 3v3 khi chưa đủ 15 ninja thức tỉnh", msgOf(dInfo));

    // ---------- (2) đội hình: đúng 3 đội x 5, CHỈ ninja đã thức tỉnh ----------
    const teams15 = [0, 1, 2].map((i) => WAKE15.slice(i * 5, i * 5 + 5));
    const six = WAKE15.slice(0, 6);
    const notAwake = HEROES.filter((id) => WAKE15.indexOf(id) < 0)[0];
    const four = await A.s.ask("CrossSet3v3ArenaLineup", [2, teams15[0], teams15[1], teams15[2], WAKE15.slice(0, 5)]);
    check(!!errOf(four) && /3 đội/.test(msgOf(four)), "3v3: đội thứ 4 (khác rỗng) bị từ chối — đúng 3 đội", msgOf(four));
    const five6 = await A.s.ask("CrossSet3v3ArenaLineup", [2, six, teams15[1], teams15[2]]);
    check(!!errOf(five6) && /tối đa 5/.test(msgOf(five6)), "3v3: đội 6 ninja bị từ chối — tối đa 5 ninja/đội", msgOf(five6));
    const noAwake = await A.s.ask("CrossSet3v3ArenaLineup", [2, [notAwake].concat(teams15[0].slice(0, 4)), teams15[1], teams15[2]]);
    check(!!errOf(noAwake) && /thức tỉnh/.test(msgOf(noAwake)), "3v3: ninja CHƯA thức tỉnh bị từ chối (CS_3v3Explain_rule điều 3)", msgOf(noAwake));
    // Đối chứng: cùng đội hình đó 7v7 nhận bình thường ⇒ luật thức tỉnh là RIÊNG của 3v3.
    const noAwake7 = await A.s.ask("CrossSetDarkArenaLineup", [2].concat(teams15.map((c, i) => (i ? c : [notAwake].concat(c.slice(0, 4))))));
    check(!errOf(noAwake7), "đối chứng: 7v7 vẫn nhận đội hình có ninja chưa thức tỉnh (luật chỉ của 3v3)", msgOf(noAwake7));
    for (const acc of [A, B, C]) {
      const r = await acc.s.ask("CrossSet3v3ArenaLineup", [2, teams15[0], teams15[1], teams15[2]]);
      check(!errOf(r), "3v3: đặt được đội hình 3 đội x 5 ninja đã thức tỉnh (" + acc.user + ")", msgOf(r));
    }

    // ---------- (3) thông tin / đối thủ / bảng hạng ----------
    const iA = await info(A.s, "Cross3v3ArenaInfo");
    check(Number(iA.team_num) === 3, "Cross3v3ArenaInfo: team_num = 3 đội", iA.team_num);
    const mine = iA.rank || {};
    const defKeys = [1, 2, 3].filter((n) => cnt(mine["def_heros_" + n]) === 5);
    check(defKeys.length === 3, "Cross3v3ArenaInfo: đội hình của mình đủ 3 đội x 5 ninja (def_heros_1..3)",
      JSON.stringify(Object.keys(mine)).slice(0, 200));
    const rA = Number(mine.rank) || 0;
    check(rA >= LADDER.START_MIN && rA <= LADDER.START_MAX, "hạng Liên server 3v3 đầu tiên nằm trong dải như Đấu trường", "rank=" + rA);
    check(Number(iA.reward_point || 0) === 0 && Number((iA.hour_point || 0)) === 0,
      "3v3: không có điểm/giờ như 7v7 (bảng cs_3v3arena_rank_box chỉ có box_id)", JSON.stringify({ r: iA.reward_point, h: iA.hour_point }));

    for (const acc of [B, C]) await info(acc.s, "Cross3v3ArenaInfo");
    const mf = await A.s.ask("CrossMatch3v3ArenaFighters", []);
    const mfObj = D(mf);
    const matchRows = Object.keys(mfObj).map((kk) => mfObj[kk]).filter((x) => x && Number(x.rank) > 0);
    check(!errOf(mf) && matchRows.length === 3, "CrossMatch3v3ArenaFighters: trả ĐÚNG 3 đối thủ (Cross3v3ChallengeView 3 thẻ)", JSON.stringify(errOf(mf) || matchRows.map((x) => x.rank)));
    const mrow = matchRows[0] || {};
    check(cnt(mrow.def_heros_1) === 5 && fullRecords(mrow.def_heros_1), "3v3: thẻ đối thủ có đủ chiến lực đội 1 (client chỉ thấy đội 1 — điều 7)", (mrow.def_heros_1 || "").slice(0, 80));
    const rk = await A.s.ask("Cross3v3ArenaRank", [70]);
    check(!errOf(rk) && (D(rk).ranks || D(rk).list || []).length > 0, "Cross3v3ArenaRank [70]: có bảng hạng dải cấp 70");
    const ar = await A.s.ask("Cross3v3ArenaAllRankInfo", []);
    check(!errOf(ar) && Object.keys(D(ar)).length >= 9, "Cross3v3ArenaAllRankInfo: đủ 9 mốc cấp 70..230 (bảng Play 81 dòng)", Object.keys(D(ar)).join(","));
    const pinfo = await A.s.ask("CrossPlayer3v3ArenaInfo", [70, mrow.rank || LADDER.START_MIN, mrow.fighter_id || mrow.player_id]);
    check(!errOf(pinfo) && cnt(D(pinfo).def_heros_1) === 5, "CrossPlayer3v3ArenaInfo: xem được đội 1 của đối thủ", msgOf(pinfo));

    // ---------- (4) vào trận: 3 ván, thắng cả 3 ⇒ thắng trận; hạng đổi khi bên công hạng thấp hơn ----------
    const rankOf = async (acc) => rankIn(acc.s, "Cross3v3ArenaInfo");
    const aRank = await rankOf(A), bRank = await rankOf(B), cRank = await rankOf(C);
    // Điều 5: bên CÔNG thắng người hạng CAO HƠN (số nhỏ hơn) ⇒ đổi hạng. Chọn đối thủ hạng cao hơn A.
    const hi = [B, C].find((x) => (x === B ? bRank : cRank) < aRank) || B;
    const hiRank0 = await rankOf(hi);
    const f1r = await A.s.ask("Cross3v3ArenaFight", [hi.sid, hi.id, 0, 0, "rq1", "WIN"]);
    const f1 = D(f1r);
    check(!errOf(f1r) && f1.settled === true, "Cross3v3ArenaFight: chốt được trận nền (settled:true)", JSON.stringify(errOf(f1r) || { seed: f1.seed, note: f1.note_id }));
    check(Number(f1.isWin) === 1 && Array.isArray(f1.wins) && f1.wins.length >= 2 && f1.wins.every((w) => Number(w) === 1),
      "3v3: thắng đủ ván cần thiết (≥2/3) ⇒ thắng trận", JSON.stringify({ isWin: f1.isWin, rounds: f1.rounds, wins: f1.wins }));
    const fd = [1, 2, 3].map((n) => f1["fightData" + n]);
    const okRound = (raw) => { try { const o = JSON.parse(String(raw || "")); return !!(o && typeof o.bm === "string" && o.bm && Number(o.seed) > 0); } catch (e) { return false; } };
    check(fd[0] && fd[1] && okRound(fd[0]) && okRound(fd[1]),
      "3v3: fightData1..2 là biên bản từng ván (Cross3v3FightNotes)", fd.map((x) => String(x).slice(0, 16)).join(" | "));
    check(Number(f1.note_id) > 0, "3v3: note_id để mở lại biên bản (Cross3v3ArenaFightHistoryInfo)", f1.note_id);
    const la = await rankOf(A), lhi = await rankOf(hi);
    const swapped = aRank > hiRank0;
    check(swapped ? (la === hiRank0 && lhi === aRank) : la === aRank,
      "điều 5: công thắng người hạng cao hơn ⇒ ĐỔI HẠNG (thấp hơn ⇒ giữ nguyên)",
      JSON.stringify({ aTruoc: aRank, aSau: la, doiThuTruoc: hiRank0, doiThuSau: lhi }));
    // Lịch sử cả hai bên + xem lại biên bản.
    const hA = await hist(A.s, "Cross3v3ArenaFightHistory"), hHi = await hist(hi.s, "Cross3v3ArenaFightHistory");
    check(hA.length >= 1 && hHi.length >= 1, "3v3: lịch sử trận có cho CẢ HAI bên", "A=" + hA.length + " đối thủ=" + hHi.length);
    const noteId = Number((hA[0] || {}).id || f1.note_id) || 0;
    const hRow = D(await A.s.ask("Cross3v3ArenaFightHistoryInfo", [noteId, 1])).history || {};
    check(hRow && typeof hRow.fight_data === "string" && hRow.fight_data.length > 0,
      "Cross3v3ArenaFightHistoryInfo: mở lại được biên bản ván 1", JSON.stringify(Object.keys(hRow)));
    const hRow2 = D(await A.s.ask("Cross3v3ArenaFightHistoryInfo", [noteId, 2])).history || {};
    check(hRow2 && typeof hRow2.fight_data === "string" && hRow2.fight_data.length > 0, "3v3: xem lại được ván 2 của trận (khoá theo ván)");
    const hOther = D(await hi.s.ask("Cross3v3ArenaFightHistoryInfo", [Number((hHi[0] || {}).id) || 0, 1])).history || {};
    check(hOther && hOther.fight_data === hRow.fight_data, "3v3: bên bị đánh mở được đúng biên bản ván 1 của mình");

    // ---------- (5) 10 phút chờ + xoá bằng 100 kim cương (CS_3V3_ARENA_CD_COST_STONE) ----------
    const iCd = await info(A.s, "Cross3v3ArenaInfo");
    check(Number(iCd.lastFightTime || 0) > 0, "3v3: sau trận có mốc chờ (lastFightTime)", iCd.lastFightTime);
    const f2r = await A.s.ask("Cross3v3ArenaFight", [B.sid, B.id, 0, 0, "rq2", "WIN"]);
    check(!!errOf(f2r), "3v3: đánh tiếp ngay bị chặn bởi 10 phút chờ (điều 6)", msgOf(f2r));
    const zero = async (id) => { const r = await sql("SELECT stone FROM characters WHERE id = $1", [id], SCHEMA); return Number((r[0] || {}).stone) || 0; };
    await adjust.adjust(actx(aid, [A.id], { stone: -(await zero(A.id)), reason: "T274: hết kim cương" }));
    await waitPending(A.id);
    const cdPoor = await A.s.ask("CrossClear3v3ArenaFightCD", []);
    check(!!errOf(cdPoor) && /kim cương/.test(msgOf(cdPoor)), "xoá chờ khi không có kim cương ⇒ báo thiếu đúng loại tiền", msgOf(cdPoor));
    await adjust.adjust(actx(aid, [A.id], { stone: 100, reason: "T274: đúng 100 kim cương" }));
    await waitPending(A.id);
    const cdOk = await A.s.ask("CrossClear3v3ArenaFightCD", []);
    check(!errOf(cdOk), "xoá chờ với ĐÚNG 100 kim cương thành công ⇒ giá = CS_3V3_ARENA_CD_COST_STONE = 100", msgOf(cdOk));
    check(Number((await info(A.s, "Cross3v3ArenaInfo")).lastFightTime || 0) === 0, "3v3: xoá chờ xong thì lastFightTime = 0");

    // ---------- (6) 5 lượt/ngày (hồi 05:00), lượt thứ 6 bị chặn ----------
    await adjust.adjust(actx(aid, [A.id], { stone: 2000, reason: "T274: đủ kim cương cho 4 lượt còn lại" }));
    await waitPending(A.id);
    let fights = Number((await info(A.s, "Cross3v3ArenaInfo")).fightCount || 0);
    check(fights === 1, "3v3: fightCount = 1 sau trận đầu", fights);
    for (let n = 2; n <= 5; n += 1) {
      await A.s.ask("CrossClear3v3ArenaFightCD", []);
      const rr = await A.s.ask("Cross3v3ArenaFight", [B.sid, B.id, 0, 0, "rq" + n, "WIN"]);
      if (errOf(rr)) check(false, "3v3: mở được lượt thứ " + n, msgOf(rr));
      else fights = Number((await info(A.s, "Cross3v3ArenaInfo")).fightCount || 0);
    }
    check(fights === 5, "3v3: đánh đúng 5 lượt trong ngày (daily = 5)", fights);
    await A.s.ask("CrossClear3v3ArenaFightCD", []);
    const f6 = await A.s.ask("Cross3v3ArenaFight", [B.sid, B.id, 0, 0, "rq6", "WIN"]);
    check(!!errOf(f6) && /lượt/.test(msgOf(f6)), "3v3: lượt thứ 6 trong ngày bị chặn", msgOf(f6));

    // ---------- (7) thư thưởng hạng 22:00 (mail_type 16 dùng chung 7v7 — client 1.0.5 chưa có loại riêng) ----------
    for (const acc of accounts) { if (acc.s) { try { acc.s.close(); } catch (e) { /* đã đóng */ } } }
    await sleep(300);
    await H.stopMock();
    const srow = await sql("SELECT data FROM server_state WHERE server_id = 0 AND name = 'crossArena'", [], SCHEMA);
    const data = srow.length ? srow[0].data : { boards: {}, defNotes: {} };
    data.boards = data.boards || {};
    data.boards["3v3"] = data.boards["3v3"] || {};
    const board = data.boards["3v3"]["70"] = data.boards["3v3"]["70"] || { byRank: {}, cards: {} };
    board.byRank = board.byRank || {};
    for (const [r, v] of Object.entries(board.byRank)) if (Number(v) === A.id) delete board.byRank[r];
    const prev5 = Number(board.byRank["5"]) || 0;
    if (prev5 && prev5 !== A.id) {
      for (let r = LADDER.START_MIN; r <= LADDER.START_MAX; r += 1) { if (!board.byRank[r]) { board.byRank[r] = prev5; break; } }
    }
    board.byRank["5"] = A.id;
    await sql("UPDATE server_state SET data = $1 WHERE server_id = 0 AND name = 'crossArena'", [JSON.stringify(data)], SCHEMA);
    await H.startMock({ MOCK_CROSS_MIN: "900" });
    await reauth(A); await reauth(B); await reauth(C); await reauth(DACC);
    A.s = await login(A, 1); B.s = await login(B, 2); C.s = await login(C, 3); DACC.s = await login(DACC, 4);
    check((await rankIn(A.s, "Cross3v3ArenaInfo")) === 5, "restart mock: hạng 3v3 vẫn còn trong server_state (khoá chung mọi server)");
    check((await hist(A.s, "Cross3v3ArenaFightHistory")).length >= 5, "restart mock: lịch sử 3v3 còn nguyên", (await hist(A.s, "Cross3v3ArenaFightHistory")).length);
    const bMf = D(await A.s.ask("CrossMatch3v3ArenaFighters", []));
    const bRows = Object.keys(bMf).map((kk) => bMf[kk]).filter((x) => x && Number(x.rank) > 0);
    const bCard = await A.s.ask("CrossPlayer3v3ArenaInfo", [70, bRows.length ? bRows[0].rank : 1, bRows.length ? bRows[0].fighter_id : 0]);
    check(bRows.length === 3 && !errOf(bCard) && cnt(D(bCard).def_heros_1) === 5, "restart mock: vẫn bốc được 3 đối thủ 3v3 và xem thẻ", msgOf(bCard) || "n=" + bRows.length);
    // mốc 22:05 hôm sau (mail_hour = 22 theo điều 1)
    const now = Math.floor(Date.now() / 1000);
    const d1 = new Date(now * 1000);
    let at = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate(), 22, 5, 0).getTime() / 1000;
    if (at <= now) at += 86400;
    await tick(at);
    const mails = (await sql("SELECT message_type, box_id FROM mail WHERE character_id = $1 AND message_type = 16", [A.id], SCHEMA)).map((m) => Number(m.box_id));
    const box5 = Number(((require(path.join(SERVER, "state")).CONFIG.cs_3v3arena_rank_box || []).find(
      (b) => Number(b.level) === 70 && Number(b.rank_start) <= 5 && Number(b.rank_end) >= 5) || {}).box_id);
    check(mails.length === 1 && Number(mails[0]) === box5, "thư hạng 3v3 22:05: ĐÚNG 1 thư, box " + box5 + " (hạng 5 dải cấp 70)", JSON.stringify(mails));
    // Lượt/ngày hồi ở mốc 05:00 (side_effects.RESET_HOUR = 5): mock không có đồng hồ tua được cho
    // S.NOW(), nên đẩy NGÀY GAME đã lưu lùi lại rồi Đăng nhập lại — resetIfDue (index.js sau mỗi lệnh)
    // phải xoá bộ đếm ngày, đúng đường người chơi mở game sang ngày mới.
    await offline(A.s);
    await sql("UPDATE characters SET data = jsonb_set(data, '{misc,sideDaily,day}', '\"2000-01-01\"') WHERE id = $1", [A.id], SCHEMA);
    await reauth(A);
    A.s = await login(A, 1);
    const dayCount = Number((await info(A.s, "Cross3v3ArenaInfo")).fightCount || 0);
    check(dayCount === 0, "sang ngày (mốc 05:00): lượt 3v3 hồi lại 0", dayCount);
    await tick(at + 60);
    const mails2 = (await sql("SELECT message_type, box_id FROM mail WHERE character_id = $1 AND message_type = 16", [A.id], SCHEMA)).map((m) => Number(m.box_id));
    check(mails2.length === 1, "3v3: tick lại không phát trùng thư hạng", JSON.stringify(mails2));

    // ---------- (8) đóng cửa 00:00–08:00 (điều 8) ----------
    await offline(A.s);
    await H.stopMock();
    await H.startMock({ MOCK_CROSS_MIN: "60" });
    await reauth(A);
    A.s = await login(A, 1);
    const noght = await A.s.ask("Cross3v3ArenaFight", [B.sid, B.id, 0, 0, "rq7", "WIN"]);
    check(!!errOf(noght) && /00:00/.test(msgOf(noght)), "3v3: 01:00 sáng bị chặn — chỉ mở 08:00–24:00 (điều 8)", msgOf(noght));
    const noghtInfo = await A.s.ask("Cross3v3ArenaInfo", []);
    check(!errOf(noghtInfo), "3v3: 01:00 sáng vẫn XEM được thông tin (chỉ chặn khiêu chiến)");

    console.log("== " + (H.pass + H.fail) + " phép kiểm: " + H.pass + " PASS, " + H.fail + " FAIL ==");
    if (H.fail) console.log("FAIL: " + H.failures.join(" | "));
  } catch (e) {
    console.log("LỖI TEST: " + (e && (e.stack || e.message)));
    if (H.mockSvc && H.mockSvc.logs) console.log("mock log: " + H.mockSvc.logs.join("").slice(-700));
    if (H.adminSvc && H.adminSvc.logs) console.log("admin log: " + H.adminSvc.logs.join("").slice(-700));
    H.fail += 1;
  } finally {
    for (const acc of accounts) if (acc.s) { try { acc.s.close(); } catch (e) { /* đã đóng */ } }
    await H.stopMock();
    await H.stopAdmin();
    process.exit(H.fail ? 1 : 0);
  }
})();
