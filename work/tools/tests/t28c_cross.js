// T28c — Liên server 1v1 (modules/crossPK) + 7v7 (modules/crossShadow) dùng CHUNG cơ chế Đấu trường:
// bảng hạng CHUNG mọi server (server/cross_arena.js, server_state khoá server_id = 0), đối thủ là người
// chơi THẬT ở server khác (online = state sống, offline = thẻ ảnh chụp đủ chiến lực trong Postgres),
// đổi hạng chỉ khi bên công hạng thấp hơn và thắng, lịch sử cho CẢ HAI bên, thư thưởng hạng 20:00.
//
// Chạy: MOCK_PORT=53800 PGDATABASE=ninja_test T28C_SCHEMA=j115 node work/tools/tests/t28c_cross.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T28C_SCHEMA || PORTS.schema("t28c");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const LADDER = require(path.join(SERVER, "arena_ladder"));

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(80, "T28C_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const wsUrl = (sid) => "ws://127.0.0.1:" + H.mockPort + "/rpc?sid=" + sid;

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
// Mock restart xoá phiên /auth trong RAM ⇒ phải signin lại để lấy session key mới.
async function reauth(acc) {
  const r = await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) });
  const j = await r.json();
  if (!Array.isArray(j) || j.length < 2) throw new Error("signin lại lỗi: " + JSON.stringify(j));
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
async function tick(whenSec) {
  const r = await fetch(H.mock + "/__tick?now=" + whenSec, { method: "GET" });
  return r.json();
}

(async () => {
  console.log("== t28c_cross: mock " + H.mockPort + " · schema " + SCHEMA + " · DB " + DB + " ==");
  await H.prepare();
  await H.startMock({ MOCK_CROSS_MIN: "900" });
  const stamp = Date.now();
  const accounts = [];
  let A = null, B = null, C = null;
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    // 7v7 cần 7 đội × 5 ninja: tài khoản test mới chỉ có 1 ninja ⇒ cấp ninja THẬT qua console admin
    // (không bịa ninja không sở hữu trong đội thủ).
    const HEROES = require(path.join(SERVER, "state")).CONFIG.hero.slice(0, 35).map((h) => Number(h.id));
    await H.startAdmin();
    await H.loginAdmin();
    const teamCols = (n) => Array.from({ length: n }, (_, i) => HEROES.slice(i * 5, (i + 1) * 5).join(","));
    const grantHeroes = async (id) => {
      const have = new Set((await sql("SELECT hero_id FROM character_heroes WHERE character_id = $1", [id], SCHEMA)).map((r) => Number(r.hero_id)));
      const missing = HEROES.filter((hid) => !have.has(hid));
      if (!missing.length) return;
      const r = await H.api.post("/api/characters/" + id + "/bag", {
        reason: "T28c: đủ 35 ninja cho 7 đội", items: missing.map((hid) => ({ kind: "hero", ref_id: hid, delta: 1 })),
      });
      if (r.status !== 200) throw new Error("cấp ninja lỗi: " + JSON.stringify(r.body).slice(0, 200));
    };
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const mk = async (tag, sid) => {
      const user = "t28c_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await signup(user, pass);
      const acc = { accountId: Number(up[0]), key: up[1], user, pass, sid };
      let s = await login(acc, sid);
      const id = s.playerId;
      await offline(s);
      // Mốc mở: CS_ARENA_OPEN_LV = CS_DARK_ARENA_OPEN_LV = 70 (global_var; client chặn ở MainScene.js:537).
      await adjust.adjust(actx(aid, [id], { level: 70, reason: "T28c: mở Liên server" }));
      await waitPending(id);
      s = await login(acc, sid);
      acc.s = s;
      acc.id = id;
      accounts.push(acc);
      return acc;
    };
    A = await mk("a", 1);
    B = await mk("b", 2);
    C = await mk("c", 3);
    for (const acc of [A, B, C]) {
      await offline(acc.s);
      await grantHeroes(acc.id);
      await waitPending(acc.id);
      acc.s = await login(acc, acc.sid);
    }

    // ---------- (0) cổng vào Liên server (J116): CrossServerStatus, client chặn khi enabled !== true ----------
    const CROSS = require(path.join(SERVER, "cross_arena"));
    const feat = (list, f) => (list || []).find((x) => x.feature === f) || {};
    const stList = D(await A.s.ask("CrossServerStatus", [])).features;
    check(feat(stList, "arena").enabled === true, "cổng LSV: arena enabled:true khi đã đạt cấp mở " + CROSS.KINDS["1v1"].openLv() + " (Netty.js:390-404 mới cho vào màn)", JSON.stringify(feat(stList, "arena")));
    check(feat(stList, "dark_arena").enabled === true, "cổng LSV: dark_arena enabled:true khi đủ cấp mở + >= 15 ninja", JSON.stringify(feat(stList, "dark_arena")));
    check(feat(stList, "boss").enabled === true && feat(stList, "boss").message === "", "cổng LSV: boss mở khi đủ cấp team_lv >= CS_ARENA_OPEN_LV (CrossBattleChoose.js:115)", JSON.stringify(feat(stList, "boss")));
    check(feat(stList, "guild_war").enabled === false && feat(stList, "guild_war").message === "Bang chiến liên server chưa mở", "cổng LSV: guild_war vẫn đóng, câu lý do riêng", JSON.stringify(feat(stList, "guild_war")));
    // Đối chứng âm: chưa đủ cấp / chưa đủ 15 ninja thì cổng vẫn đóng (client CrossBattleChoose.js:70-112).
    const fakeHeroes = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, {}]));
    const lowLv = CROSS.status({ attr: { team_lv: CROSS.KINDS["1v1"].openLv() - 1 }, heroes: fakeHeroes(15) }).features;
    check(feat(lowLv, "arena").enabled === false && feat(lowLv, "dark_arena").enabled === false, "đối chứng âm: chưa đủ cấp thì cả 2 cổng đóng", JSON.stringify(feat(lowLv, "arena")));
    const few = CROSS.status({ attr: { team_lv: CROSS.KINDS["7v7"].openLv() }, heroes: fakeHeroes(14) }).features;
    check(feat(few, "dark_arena").enabled === false && /15 ninja/.test(String(feat(few, "dark_arena").message)), "đối chứng âm: 7v7 cần đủ 15 ninja (CrossBattleChoose.js:104)", JSON.stringify(feat(few, "dark_arena")));

    // ---------- (1) màn hình + hạng khởi đầu như Đấu trường ----------
    const ia = await info(A.s, "CrossArenaInfo");
    const ra = Number((ia.rank || {}).rank) || 0;
    check(ra >= LADDER.START_MIN && ra <= LADDER.START_MAX, "1v1: hạng đầu tiên nằm trong [" + LADDER.START_MIN + "," + LADDER.START_MAX + "]", "rank=" + ra);
    check(Number(ia.team_num) === 1, "1v1: team_num = 1 (J304b: 1 đội đánh/thủ, hàng 2 = CẤM)", "team_num=" + ia.team_num);
    check(Number(ia.fightCount) === 0 && Number(ia.lastFightTime) === 0, "1v1: tài khoản mới 0 trận, chưa có mốc chờ");
    check((ia.rank || {}).def_heros_1 === "", "1v1: tài khoản CHƯA đặt đội thủ ⇒ def_heros rỗng (client tự gửi CrossSetArenaLineup, không bịa đội hình)", String((ia.rank || {}).def_heros_1));
    // ---------- (1b) J117: TÀI KHOẢN MỚI (chưa đặt đội Liên server) — reply phải ĐỦ trường, không null ----------
    // Client đọc THẲNG các trường này: CrossPkView.js:113-183 (def_heros_1..N, .length), CrossShadowView.js:122-135.
    const need1 = ["fighter_id", "player_name", "player_lv", "icon", "server_id", "fight_value", "rank", "win_count", "team_num", "arena_lv", "def_heros_1"];
    const missing = (row, cols) => cols.filter((f) => (row || {})[f] === undefined || (row || {})[f] === null);
    const ia7 = await info(A.s, "CrossDarkArenaInfo");
    const m1 = missing(ia.rank, need1), m7 = missing(ia7.rank, need1.concat(["def_heros_7", "atk_heros_1", "atk_heros_7"]));
    check(!m1.length, "J117: CrossArenaInfo của tài khoản MỚI đủ trường, không null", "thiếu " + m1.join(","));
    check(!m7.length, "J117: CrossDarkArenaInfo của tài khoản MỚI đủ trường, không null", "thiếu " + m7.join(","));
    // Bảng mốc cấp: CrossPKMainViewItem.js:30-31 đọc `data.data.icon/server_id/player_name`;
    // CrossPkRankView.js:202 + CrossShadowRankView.js:202 đọc `data.data.ranks`. Thiếu `data` ⇒ TypeError
    // "Cannot read properties of undefined (reading 'icon')" ⇒ bảng mốc cấp TRỐNG + toast lỗi hiển thị.
    const badTabs = async (cmd) => {
      const all = D(await A.s.ask(cmd, []));
      const tabs = Object.keys(all).filter((k) => k !== "my_info");
      const bad = tabs.filter((k) => {
        const lv = all[k] || {};
        return !lv.data || missing(lv.data, ["icon", "player_name", "server_id"]).length ||
          !Array.isArray(lv.data.ranks) || !lv.data.ranks.length;
      });
      return { tabs: tabs.length, bad };
    };
    const t1 = await badTabs("CrossArenaAllRankInfo"), t7 = await badTabs("CrossDarkArenaAllRankInfo");
    check(t1.tabs >= 5 && !t1.bad.length, "J117: CrossArenaAllRankInfo mỗi mốc cấp có data{icon,player_name,server_id,ranks[]}",
      t1.tabs + " mốc, thiếu " + t1.bad.join(","));
    check(t7.tabs >= 5 && !t7.bad.length, "J117: CrossDarkArenaAllRankInfo mỗi mốc cấp có data{icon,player_name,server_id,ranks[]}",
      t7.tabs + " mốc, thiếu " + t7.bad.join(","));
    // Đối chứng âm: ghim commit TRƯỚC khi sửa (ed77828a) — dạng cũ thiếu hẳn `data` ⇒ predicate trên bắt được.
    const oldSrc = execFileSync("git", ["show", "ed77828a:work/server/cross_arena.js"],
      { cwd: path.join(__dirname, "../../.."), encoding: "utf8" });
    const oldLine = (oldSrc.split("\n").find((l) => /out\[String\(lv\)\] = \{ lv, min_lv/.test(l))) || "";
    check(/ranks: rows \};/.test(oldLine) && !/data:/.test(oldLine),
      "đối chứng âm: commit ed77828a thiếu `data` ở mốc cấp ⇒ client ném 'reading icon'", oldLine.trim().slice(0, 90));
    // Đặt đội thủ ĐÚNG như client (CrossPKSetView.js:362 / CrossShadowView.js:205).
    for (const acc of [A, B, C]) {
      const c2 = teamCols(2), c7 = teamCols(7);
      // J304b: gói 1v1 = [2, đội, CẤM, ""] — cột 2 là danh sách cấm (cần ninja thức tỉnh), không phải đội 2.
      check(!errOf(await acc.s.ask("CrossSetArenaLineup", [2, c2[0], "", ""])), "1v1: CrossSetArenaLineup của " + acc.user + " lưu được");
      check(!errOf(await acc.s.ask("CrossSetDarkArenaLineup", [2].concat(c7))), "7v7: CrossSetDarkArenaLineup của " + acc.user + " lưu được 7 đội");
    }
    const ia2 = await info(A.s, "CrossArenaInfo");
    check(fullRecords((ia2.rank || {}).def_heros_1), "1v1: sau khi đặt đội, CrossArenaInfo.rank.def_heros_1 = bản ghi ninja ĐẦY ĐỦ (JSON)", String((ia2.rank || {}).def_heros_1 || "").slice(0, 70));
    const rb = await rankIn(B.s, "CrossArenaInfo");
    const rc = await rankIn(C.s, "CrossArenaInfo");
    check(rb > 0 && rc > 0 && rb !== ra && rc !== ra, "ba server khác nhau có hạng khác nhau", "A=" + ra + " B=" + rb + " C=" + rc);

    // ---------- (2) A (S1) thấy B (S2) với ĐỦ chiến lực ----------
    const pb = await B.s.ask("CrossArenaInfo", []);
    const pbRank = Number((D(pb).rank || {}).fight_value) || 0;
    const p = await A.s.ask("CrossPlayerArenaInfo", [70, 2, B.id]);
    const pd = D(p);
    check(!errOf(p) && Number(pd.server_id) === 2 && Number(pd.player_id) === B.id, "A (S1) mở được thông tin B ở S2", JSON.stringify({ sid: pd.server_id, id: pd.player_id, err: errOf(p) }));
    check(fullRecords(pd.def_heros_1) && Number(pd.fight_value) > 0, "đối thủ server khác có ĐỦ chiến lực (hp/atk/fight_value trong bản ghi)", "fight_value=" + pd.fight_value);
    check(Number(pd.fight_value) === pbRank, "chiến lực A thấy = chiến lực thật của B", pd.fight_value + " vs " + pbRank);

    // ---------- (3) danh sách đối thủ: 3 ô trong dải hạng (top 4 + ⌊r/2⌋), nút Đổi phải ĐỔI ----------
    const l1 = await A.s.ask("CrossMatchArenaFighters", []);
    const rows1 = Object.keys(D(l1)).map((k) => D(l1)[k]);
    const band = LADDER.rankBand(ra);
    check(rows1.length === 3, "1v1: danh sách có 3 đối thủ (CrossPKChallengeView vẽ 3 ô)", "n=" + rows1.length);
    check(rows1.every((r) => band.indexOf(Number(r.rank)) >= 0), "mọi ô nằm trong dải hạng arena_ladder.rankBand", JSON.stringify(rows1.map((r) => r.rank)));
    check(rows1.every((r) => fullRecords(r.def_heros_1)), "mỗi ô đối thủ mang bản ghi ninja đầy đủ");
    const l2 = await A.s.ask("CrossMatchArenaFighters", []);
    const ids1 = rows1.map((r) => Number(r.fighter_id)).sort().join(",");
    const ids2 = Object.keys(D(l2)).map((k) => Number(D(l2)[k].fighter_id)).sort().join(",");
    check(ids1 !== ids2, "bấm Đổi ra danh sách KHÁC lần trước (#116)", ids1 + " -> " + ids2);
    const rk = await A.s.ask("CrossArenaRank", [70]);
    const ranks1 = D(rk).ranks || [];
    check(ranks1.length >= 50 && ranks1.every((r) => Number(r.player_lv) > 0 && Number(r.rank) > 0), "CrossArenaRank trả 50 dòng có hạng/cấp", "n=" + ranks1.length);
    const all = await info(A.s, "CrossArenaAllRankInfo");
    check(Number((all.my_info || {}).lv) === 70 && Number((all["70"] || {}).lv) === 70, "CrossArenaAllRankInfo có my_info.lv = 70 + tab cấp 70", JSON.stringify(all.my_info));

    // ---------- (4) TRẬN: bên công hạng thấp hơn thắng ⇒ ĐỔI HẠNG, lịch sử CẢ HAI bên ----------
    // B chọn làm bên công nếu hạng B thấp hơn (số lớn hơn), để chắc chắn có đổi hạng.
    const atk = rb > ra ? B : A, def = rb > ra ? A : B;
    const atkRank0 = rb > ra ? rb : ra, defRank0 = rb > ra ? ra : rb;
    check(await offline(def.s), "người bị đánh (S" + def.sid + ") offline trước trận");
    // T45: server mô phỏng + chốt ngay (tham số 6 "WIN" chỉ MOCK_TEST ép kết quả); reply mang fightData1 cho client phát lại.
    const f = await atk.s.ask("CrossArenaFight", [def.sid, def.id, 0, 0, "rq1", "WIN"]);
    let rec1 = null; try { rec1 = JSON.parse(D(f).fightData1); } catch (e) { /* */ }
    check(!errOf(f) && D(f).settled === true && !D(f).local_fight && rec1 && rec1.arena_protocol === 2 && rec1.result === true && Number(D(f).seed) === rec1.seed,
      "CrossArenaFight: server chốt, trả fightData1 đúng định dạng client phát lại (không local_fight)", JSON.stringify(errOf(f) || { s: D(f).settled, lf: D(f).local_fight }));
    const rep = await atk.s.ask("ArenaFightReport", [def.id, 1, 0, 0]);
    check(Number(D(f).note_id) > 0 && Number((errOf(rep) || {}).code) === 18006 && (await hist(atk.s, "CrossArenaFightHistory")).length === 1,
      "đã chốt: ArenaFightReport từ client bị từ chối (18006), không áp lại; reply có note_id", JSON.stringify(errOf(rep) || D(rep)));
    const atkRank1 = await rankIn(atk.s, "CrossArenaInfo");
    check(atkRank1 === defRank0, "bên công hạng thấp hơn thắng ⇒ lên ĐÚNG hạng người bị đánh (" + defRank0 + ")", "rank=" + atkRank1);
    const ha = await hist(atk.s, "CrossArenaFightHistory");
    check(ha.length === 1 && Number(ha[0].viewer_is_attacker) === 1 && Number(ha[0].is_atk_win) === 1 && Number(ha[0].rank_change) > 0,
      "bên công thấy 1 dòng: viewer_is_attacker=1, is_atk_win=1, rank_change>0", JSON.stringify(ha[0] || {}).slice(0, 160));

    // người bị đánh (SERVER KHÁC) đăng nhập lại: nhận dòng "BỊ ĐÁNH" (offline ⇒ kho chung)
    def.s = await login(def, def.sid);
    const hd = await hist(def.s, "CrossArenaFightHistory");
    check(hd.length === 1 && Number(hd[0].viewer_is_attacker) === 0 && Number(hd[0].viewer_is_win) === 0 && Number(hd[0].is_atk_win) === 1,
      "người bị đánh (S" + def.sid + ", offline lúc bị đánh) nhận ĐÚNG 1 dòng của mình", JSON.stringify(hd[0] || {}).slice(0, 160));
    const defRank1 = await rankIn(def.s, "CrossArenaInfo");
    check(defRank1 === atkRank0, "hạng người bị đánh bị đổi xuống ĐÚNG hạng cũ của bên công", "rank=" + defRank1 + " (cũ " + defRank0 + ")");

    // ---------- (5) ĐÁNH XUỐNG HẠNG: thắng cũng KHÔNG đổi hạng ----------
    const hi = atkRank1 < defRank1 ? atk : def, lo = atkRank1 < defRank1 ? def : atk;
    const hiRank0 = Math.min(atkRank1, defRank1), loRank0 = Math.max(atkRank1, defRank1);
    const cl = await hi.s.ask("CrossClearArenaFightCD", []);
    check(!errOf(cl), "xoá được thời gian chờ trước trận thứ hai (nút xoá CD)", JSON.stringify(errOf(cl) || {}));
    const f2 = await hi.s.ask("CrossArenaFight", [lo.sid, lo.id, 0, 0, "rq2", "WIN"]);
    check(!errOf(f2) && D(f2).settled === true, "mở được trận thứ hai (đánh xuống hạng)", JSON.stringify(errOf(f2) || { seed: D(f2).seed }));
    check(Number(D(f2).isWin) === 1, "trận thứ hai (đánh xuống hạng) vẫn ghi nhận thắng", JSON.stringify(D(f2).isWin));
    check((await rankIn(hi.s, "CrossArenaInfo")) === hiRank0 && (await rankIn(lo.s, "CrossArenaInfo")) === loRank0,
      "đánh XUỐNG hạng (bên công hạng cao hơn) thắng ⇒ KHÔNG đổi hạng ai", hiRank0 + "/" + loRank0);

    // ---------- (6) restart mock: hạng + lịch sử vẫn còn ----------
    const aRankBefore = await rankIn(A.s, "CrossArenaInfo"), bRankBefore = await rankIn(B.s, "CrossArenaInfo");
    const histBefore = (await hist(atk.s, "Arena" + "")).length; // placeholder, dùng chiều dài thật bên dưới
    const histAtk = (await hist(atk.s, "CrossArenaFightHistory")).length;
    const histDef = (await hist(def.s, "CrossArenaFightHistory")).length;
    for (const acc of accounts) if (acc.s) { try { acc.s.close(); } catch (e) { /* đã đóng */ } }
    await sleep(300);
    await H.stopMock();
    await H.startMock({ MOCK_CROSS_MIN: "900" });
    await reauth(A); await reauth(B); await reauth(C);
    A.s = await login(A, 1); B.s = await login(B, 2); C.s = await login(C, 3);
    const aRankAfter = await rankIn(A.s, "CrossArenaInfo"), bRankAfter = await rankIn(B.s, "CrossArenaInfo");
    check(aRankAfter === aRankBefore && bRankAfter === bRankBefore, "restart mock: hạng Liên server của A và B còn nguyên (server_state khoá chung)",
      "A " + aRankBefore + "->" + aRankAfter + ", B " + bRankBefore + "->" + bRankAfter);
    const histAfter = (await hist(A.s, "CrossArenaFightHistory")).length;
    check(histAfter === histAtk, "restart mock: lịch sử 1v1 còn nguyên", histAfter + " dòng");
    const pAfter = await A.s.ask("CrossPlayerArenaInfo", [70, 2, B.id]);
    check(!errOf(pAfter) && fullRecords(D(pAfter).def_heros_1), "restart mock: thẻ đội thủ của B (S2) vẫn đủ chiến lực");

    // ---------- (7) 7v7 tương tự ----------
    const i7 = await info(A.s, "CrossDarkArenaInfo");
    const r7 = Number((i7.rank || {}).rank) || 0;
    check(r7 >= LADDER.START_MIN && r7 <= LADDER.START_MAX, "7v7: hạng đầu tiên như Đấu trường", "rank=" + r7);
    check(Number(i7.team_num) === 7, "7v7: team_num = 7 (CrossShadowEmbattleView.js:71,85)", "team_num=" + i7.team_num);
    check(fullRecords((i7.rank || {}).def_heros_1) && fullRecords((i7.rank || {}).def_heros_7), "7v7: đủ 7 đội thủ trong CrossDarkArenaInfo");
    const atk7self = [1, 2, 3, 4, 5, 6, 7].map((i) => String((i7.rank || {})["atk_heros_" + i] || ""));
    check(atk7self.every((x) => x.split(",").filter(Boolean).length > 0), "7v7: rank.atk_heros_1..7 có đội CÔNG của chính mình (client nạp sẵn màn đội hình)", JSON.stringify(atk7self.map((x) => x.length)));
    const b7 = await rankIn(B.s, "CrossDarkArenaInfo");
    const c7 = await rankIn(C.s, "CrossDarkArenaInfo");
    const p7 = await A.s.ask("CrossPlayerDarkArenaInfo", [70, 3, C.id]);
    check(!errOf(p7) && Number(D(p7).server_id) === 3 && fullRecords(D(p7).def_heros_7), "7v7: A (S1) thấy C (S3) + đủ 7 đội");
    const l7 = await A.s.ask("CrossMatcDarkhFighters", []);
    const rows7 = Object.keys(D(l7)).map((k) => D(l7)[k]);
    check(rows7.length === 3 && rows7.every((r) => LADDER.rankBand(r7).indexOf(Number(r.rank)) >= 0), "7v7: 3 ô trong dải hạng", JSON.stringify(rows7.map((r) => r.rank)));
    const atk7 = b7 > r7 ? B : A, def7 = b7 > r7 ? A : B;
    const def7Rank = b7 > r7 ? r7 : b7;
    check(await offline(def7.s), "7v7: người bị đánh offline");
    const tm7 = Date.now();
    const f7 = await atk7.s.ask("CrossDarkArenaFight", [def7.sid, def7.id, 0, 0, "rq7", "WIN"]);
    const d7 = D(f7);
    const recs7 = [1, 2, 3, 4, 5, 6, 7].map((i) => { try { return JSON.parse(d7["fightData" + i]); } catch (e) { return null; } }).filter(Boolean);
    check(!errOf(f7) && d7.settled === true && !d7.local_fight && d7.isWin === 1, "CrossDarkArenaFight: server chốt 7v7, isWin=1, không local_fight", JSON.stringify(errOf(f7) || { s: d7.settled }));
    check(recs7.length >= 4 && recs7.length <= 7 && recs7.every((r, i) => r.arena_protocol === 2 && r.bm) && recs7.filter((r) => r.result).length === 4 && d7.rounds === recs7.length,
      "7v7: fightData1..N (N≤7, dừng khi đủ 4 thắng — điều 4) đúng định dạng client", JSON.stringify({ n: recs7.length, w: d7.wins }));
    console.log("INFO  CrossDarkArenaFight 7v7: " + (Date.now() - tm7) + " ms, " + recs7.length + " ván");
    const rep7 = await atk7.s.ask("ArenaFightReport", [def7.id, 1, 0, 0]);
    check(Number(d7.note_id) > 0 && Number((errOf(rep7) || {}).code) === 18006, "7v7: ArenaFightReport từ client bị từ chối (18006), reply có note_id", JSON.stringify(errOf(rep7) || D(rep7)));
    check((await rankIn(atk7.s, "CrossDarkArenaInfo")) === def7Rank, "7v7: đổi hạng đúng người bị đánh", "rank=" + def7Rank);
    const ha7 = await hist(atk7.s, "CrossDarkArenaFightHistory");
    check(ha7.length === 1 && Number(ha7[0].is_atk_win) === 1, "7v7: lịch sử bên công có 1 dòng thắng", JSON.stringify(ha7[0] || {}).slice(0, 120));
    // J391: dòng 7v7 phải có ĐỦ số ván đã đánh (CrossNotesView dựng ván có is_atk_win_N ≠ 0) + đội từng ván dạng JSON;
    // trước khuôn 3 cột Lôi Đài ⇒ ván 4..7 mất, atk_heros "[]" ⇒ màn Lịch sử trống (người chơi báo "đen thui").
    const h7r = ha7[0] || {}, played7 = [1, 2, 3, 4, 5, 6, 7].filter((i) => Number(h7r["is_atk_win_" + i]) === 1 || Number(h7r["is_atk_win_" + i]) === 2);
    const heros7 = played7.every((i) => { try { const a = JSON.parse(h7r["atk_heros_" + i]), b = JSON.parse(h7r["def_heros_" + i]); return a.length > 0 && a[0].hero_id > 0 && b.length > 0 && b[0].hero_id > 0; } catch (e) { return false; } });
    check(played7.length === recs7.length && played7.filter((i) => Number(h7r["is_atk_win_" + i]) === 1).length === 4 && heros7,
      "7v7 (J391): dòng lịch sử có đủ " + recs7.length + " ván đã đánh + đội từng ván (JSON hero_id)", JSON.stringify(played7.map((i) => h7r["is_atk_win_" + i])) + " heros=" + heros7);
    const rd7 = await Promise.all(played7.map((i) => atk7.s.ask("CrossDarkArenaFightHistoryInfo", [Number(h7r.id), i])));
    check(rd7.every((x) => { const f = ((D(x) || {}).history || {}).fight_data; try { return !!JSON.parse(f).bm; } catch (e) { return false; } }), "7v7 (J391): xem lại TỪNG ván [id, ván] trả biên bản đọc được");
    def7.s = await login(def7, def7.sid);
    const hd7 = await hist(def7.s, "CrossDarkArenaFightHistory");
    check(hd7.length === 1 && Number(hd7[0].viewer_is_attacker) === 0, "7v7: người bị đánh (server khác) nhận dòng của mình", JSON.stringify(hd7[0] || {}).slice(0, 120));

    // ---------- (8) lịch sử → xem lại: đúng dạng client đọc (history.fight_data) ----------
    // Biên bản nằm trong kho của SERVER bên công ⇒ xem lại bằng dòng của BÊN CÔNG (người bị đánh ở server khác
    // chưa xem lại được dòng "bị đánh" — giới hạn đã có từ #169, ghi ở báo cáo T45).
    const hid = Number((await hist(atk.s, "CrossArenaFightHistory"))[0].id);
    const hi1 = await atk.s.ask("CrossArenaFightHistoryInfo", [hid, 1]);
    check(!errOf(hi1) && typeof (D(hi1).history || {}).fight_data === "string" && D(hi1).history.fight_data.charAt(0) === "{", "CrossArenaFightHistoryInfo trả history.fight_data = biên bản server đã lưu", JSON.stringify(D(hi1)).slice(0, 100));
    const hid7 = Number((await hist(atk7.s, "CrossDarkArenaFightHistory"))[0].id);
    const hi7 = await atk7.s.ask("CrossDarkArenaFightHistoryInfo", [hid7, 3]);
    check(!errOf(hi7) && ((D(hi7).history || {}).fight_data || "").charAt(0) === "{", "7v7: CrossDarkArenaFightHistoryInfo [id, ván 3] trả biên bản đúng ván", JSON.stringify(D(hi7)).slice(0, 100));

    // ---------- (9) thư thưởng hạng 20:00 đúng box (cs_arena_rank_box theo level + dải hạng) ----------
    // Dựng fixture: đặt A vào hạng 5 của bảng 1v1 dải cấp 70 (dải thưởng 4–5 ⇒ box 81954) rồi restart
    // để mock nạp lại dòng server_state chung. (Bảng thật bắt đầu ở hạng 2000–4000 nên chỉ leo được
    // bằng trận; test không chờ hàng trăm trận.)
    for (const acc of accounts) if (acc.s) { try { acc.s.close(); } catch (e) { /* đã đóng */ } }
    await sleep(300);
    await H.stopMock();
    const row = await sql("SELECT data FROM server_state WHERE server_id = 0 AND name = 'crossArena'", [], SCHEMA);
    const data = row.length ? row[0].data : { boards: { "1v1": {}, "7v7": {} }, defNotes: {} };
    data.boards = data.boards || { "1v1": {}, "7v7": {} };
    data.boards["1v1"] = data.boards["1v1"] || {};
    const board = data.boards["1v1"]["70"] = data.boards["1v1"]["70"] || { byRank: {}, cards: {} };
    board.byRank = board.byRank || {};
    const prevHolder5 = Number(board.byRank["5"]) || 0;
    if (prevHolder5 && prevHolder5 !== A.id) {
      // đẩy người đang giữ hạng 5 xuống hạng trống kế tiếp để không hai người cùng một hạng
      for (let r = LADDER.START_MIN; r <= LADDER.START_MAX; r += 1) { if (!board.byRank[r]) { board.byRank[r] = prevHolder5; break; } }
    }
    board.byRank["5"] = A.id;
    // J137: dựng thêm hạng 7v7 NẰM TRONG bảng `cs_arenateam_rank_box` (dải 41–50 → point 125) để kiểm
    // hour_point > 0; hạng thật của tài khoản mới (2000–4000) nằm ngoài bảng nên điểm/giờ = 0.
    const board7 = data.boards["7v7"]["70"] = data.boards["7v7"]["70"] || { byRank: {}, cards: {} };
    board7.byRank = board7.byRank || {};
    for (const [r, v] of Object.entries(board7.byRank)) if (Number(v) === A.id) delete board7.byRank[r];
    board7.byRank["45"] = A.id;
    await sql("UPDATE server_state SET data = $1 WHERE server_id = 0 AND name = 'crossArena'", [JSON.stringify(data)], SCHEMA);
    await H.startMock({ MOCK_CROSS_MIN: "900" });
    await reauth(A); await reauth(B); await reauth(C);
    A.s = await login(A, 1); B.s = await login(B, 2); C.s = await login(C, 3);
    check((await rankIn(A.s, "CrossArenaInfo")) === 5, "fixture: A giữ hạng 5 (dải cấp 70)");
    // J137: CrossShadowView.js:304/310 in `hour_point`/`total_point` — server thiếu 2 trường ⇒ "undefined".
    const i45 = await info(A.s, "CrossDarkArenaInfo");
    const dark45 = (require(path.join(SERVER, "state")).CONFIG.cs_arenateam_rank_box || [])
      .find((b) => 45 >= Number(b.rank_start) && 45 <= Number(b.rank_end)) || {};
    check(Number(i45.hour_point) === 40 && Number(i45.hour_point) > 0,
      "J137: 7v7 CrossDarkArenaInfo.hour_point = bảng gốc điều 13 (hạng 45 = 40, J311)",
      JSON.stringify({ rank: (i45.rank || {}).rank, hour_point: i45.hour_point, point_bang: dark45.point }));
    check(typeof i45.total_point === "number" && i45.total_point >= 0,
      "J137: 7v7 CrossDarkArenaInfo.total_point là số (không undefined)", "total_point=" + i45.total_point);
    const allDark = await info(A.s, "CrossDarkArenaAllRankInfo");
    check(typeof (allDark.my_info || {}).hour_point === "number" && typeof (allDark.my_info || {}).total_point === "number",
      "J137b: 7v7 CrossDarkArenaAllRankInfo.my_info.hour_point/total_point là số (CrossShadowMainView.js:135,141)",
      JSON.stringify(allDark.my_info));
    const day1 = new Date(); day1.setHours(20, 5, 0, 0);
    // J119: `tick(now)` phải ở TƯƠNG LAI — chạy test sau 20:05 thì mốc "hôm nay 20:05" đã ở quá khứ, kỳ
    // hôm nay đã được ghi mốc lúc đăng nhập (due chạy theo giờ thật) ⇒ tick không phát thư, rồi mốc kỳ kế
    // tiếp (+24h) lại rơi đúng hôm nay: 4 kiểm đỏ oan (gặp lúc 20:11 J119). Lấy 20:05 KẾ TIẾP.
    if (day1.getTime() <= Date.now()) day1.setDate(day1.getDate() + 1);
    await tick(Math.floor(day1.getTime() / 1000));
    const mails1 = await sql("SELECT box_id, message_type FROM mail WHERE character_id = $1 AND message_type = 18", [A.id], SCHEMA);
    check(mails1.length === 1 && Number(mails1[0].box_id) === 0, "mốc 20:00: phát ĐÚNG 1 thư loại 18 không rương (J311: Chìa bạc + coin, hạng 5)", JSON.stringify(mails1));
    // tick lại CÙNG ngày: không gửi trùng kỳ
    await tick(Math.floor(day1.getTime() / 1000));
    const mails1b = await sql("SELECT box_id FROM mail WHERE character_id = $1 AND message_type = 18", [A.id], SCHEMA);
    check(mails1b.length === 1, "tick lại cùng ngày KHÔNG gửi trùng thư hạng", "n=" + mails1b.length);
    await tick(Math.floor((day1.getTime() + 24 * 3600 * 1000) / 1000));
    const mails2 = await sql("SELECT box_id FROM mail WHERE character_id = $1 AND message_type = 18", [A.id], SCHEMA);
    check(mails2.length === 2 && mails2.every((m) => Number(m.box_id) === 0), "kỳ kế tiếp: thêm ĐÚNG 1 thư nữa, không rương", JSON.stringify(mails2));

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
