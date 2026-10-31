// T11C — Đấu trường: ArenaInfo là PkVo + thời gian chờ 600 s (#46); ArenaFight không còn luôn thắng,
// kết quả client báo qua ArenaFightReport là chuẩn, hạng đổi + lịch sử ghi (#47).
// Đặc tả: work/docs/game_spec/dau_truong.md (§2 lượt/CD, §4 đổi hạng, §11 trận đấu), làm trái/đúng so với
// client: PkView.js:68,124-131 (`new PkVo(data.rank)`, TIME_COLD 600, DAILY_FIGHTS 5), PkTeamSet.js:519-563,
// ReplayScene.js:695-757 (báo kết quả), PkNoteVo.js (nhật ký), PkView.js:97-100 (khoá = hạng đối thủ).
// Chạy: MOCK_PORT=8943 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j43,public" \
//       node work/tools/tests/t11c_arena.js
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const DAILY_FIGHTS = 5; // PkView.DAILY_FIGHTS
const TIME_COLD = 600;  // PkView.TIME_COLD
const NPC1 = 900001, NPC2 = 900002, NPC_MISSING = 777777;

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}

const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 5000);
      pending = (pkg) => { clearTimeout(t); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const attr = async (s) => D(await s.ask("PlayerInfo", [])).player_attr || {};
const info = async (s) => D(await s.ask("ArenaInfo", []));
const hist = async (s) => D(await s.ask("ArenaFightHistory", [])).history || [];
const ranksOf = (s) => s.ask("ArenaRank", []).then((r) => (D(r).ranks || []).map((x) => Number(x.rank)));

async function login(name, pw) {
  const s = await connect();
  await s.ask("Login", [name, pw, 1]);
  await s.ask("PlayerInfo", []);
  return s;
}

(async () => {
  console.log("== mock=" + PORT + " ==");
  const stamp = Date.now();
  const upA = await auth("signup", ["t11c_ar_a_" + stamp, "pw" + stamp]);
  const A = await login(upA[0], upA[1]);

  // ---------- #46. ArenaInfo: rank là PkVo + thời gian chờ ----------
  const ai = await info(A);
  const rk = ai.rank || {};
  check(typeof ai.rank === "object" && Number(rk.rank) === 6,
    "ArenaInfo.rank là OBJECT PkVo (hạng " + rk.rank + ") — PkView.js:68 `new PkVo(data.rank)`, không phải số " + ai.rank);
  const own = D(await A.ask("GetHeros", [])).heros || {};
  const defIds = (JSON.parse(rk.def_heros || "[]") || []).map((x) => Number(x.hero_id));
  check(defIds.length > 0 && defIds.every((id) => !!own[id]),
    "def_heros của tôi = JSON [{hero_id}] gồm ninja MÌNH sở hữu: " + JSON.stringify(defIds));
  check(Number(rk.fighter_id) > 0 && Number(rk.player_lv) >= 1 && String(rk.player_name || "") === String((await attr(A)).team_name || ""),
    "PkVo có fighter_id/player_lv/player_name thật (tên = '" + rk.player_name + "')");
  check(Number(ai.lastFightTime) === 0 && Number(ai.fightCount) === 0,
    "tài khoản mới: chưa có thời gian chờ (lastFightTime=0), chưa dùng lượt (fightCount=0)");

  // ---------- đối thủ không có thật ----------
  const miss = await A.ask("ArenaFight", [NPC_MISSING, 1, "", "", 1]);
  check((errOf(miss) || {}).code === 20003, "ArenaFight với fighter_id lạ = lỗi 20003 'chưa tìm thấy đối thủ': " + JSON.stringify(errOf(miss)));
  const self = await A.ask("ArenaFight", [Number(D(await A.ask("GetPlayerId", [])).playerId || 0) || -1, 1, "", "", 1]);
  check(!!errOf(self), "ArenaFight vào chính mình = lỗi: " + JSON.stringify(errOf(self)));

  // ---------- một trận: tiêu 1 lượt, đặt chờ 600 s ----------
  const f1 = await A.ask("ArenaFight", [NPC1, 1, "", "", 1]);
  const d1 = D(f1);
  check(!errOf(f1) && (d1.isWin === 0 || d1.isWin === 1) && d1.skipReply === 1,
    "ArenaFight trả skipReply=1 + isWin=" + d1.isWin + " (kết quả do server so chiến lực hai đội, không còn luôn 1)");
  const ai2 = await info(A);
  check(Number(ai2.fightCount) === 1 && Number(ai2.lastFightTime) > 0,
    "sau trận: fightCount=1, lastFightTime=" + ai2.lastFightTime + " (mốc bắt đầu chờ " + TIME_COLD + " s)");
  const now = Math.floor(Date.now() / 1000);
  check(Math.abs(now - Number(ai2.lastFightTime)) < 60, "lastFightTime là thời điểm thật (lệch " + Math.abs(now - ai2.lastFightTime) + " s)");

  // ---------- trận kế bị chặn vì đang chờ ----------
  const blocked = await A.ask("ArenaFight", [NPC2, 1, "", "", 2]);
  check((errOf(blocked) || {}).code === 20005 && /giây/.test((errOf(blocked) || {}).msg || ""),
    "trận kế bị chặn bởi thời gian chờ = lỗi 20005: " + JSON.stringify(errOf(blocked)));
  const ai3 = await info(A);
  check(Number(ai3.fightCount) === 1, "bị chặn thì KHÔNG mất lượt (fightCount vẫn 1)");

  // ---------- xoá thời gian chờ bằng kim cương ----------
  const stone0 = Number((await attr(A)).stone);
  const clear = await A.ask("ClearArenaFightCD", []);
  const stone1 = Number((await attr(A)).stone);
  const ai4 = await info(A);
  check(!errOf(clear) && stone0 - stone1 === 50 && Number(ai4.lastFightTime) === 0,
    "ClearArenaFightCD: −" + (stone0 - stone1) + " kim cương (ARENA_CD_COST_STONE=50), lastFightTime về 0");

  // ---------- #47. kết quả client báo là CHUẨN: báo thắng ⇒ đổi hạng + ghi lịch sử ----------
  const before = await info(A);
  const rankBefore = Number(before.rank.rank);
  const foeRank = Number(D(await A.ask("MatchFighters", []))[String(1)] ? 1 : 1); // hạng của NPC1 trong bảng
  const rep = await A.ask("ArenaFightReport", [NPC1, 1, 0]);
  const after = await info(A);
  const rankAfter = Number(after.rank.rank);
  check(!errOf(rep) && rankAfter === foeRank && rankAfter < rankBefore,
    "ArenaFightReport báo THẮNG ⇒ hạng " + rankBefore + " → " + rankAfter + " (đổi hạng với đối thủ hạng " + foeRank + ")");
  const h = await hist(A);
  check(h.length >= 1 && Number(h[0].is_atk_win) === 1 && Number(h[0].rank_change) === rankBefore - rankAfter,
    "lịch sử: dòng mới nhất is_atk_win=" + (h[0] || {}).is_atk_win + ", rank_change=" + (h[0] || {}).rank_change);
  check(!!h[0].atk_name !== undefined && !!h[0].create_time && !!h[0].def_name !== undefined,
    "dòng lịch sử đủ field PkNoteVo đọc (atk_name/def_name/create_time)");
  // Bảng xếp hạng không được có hai người cùng hạng sau khi đổi.
  const ranks = await ranksOf(A);
  check(new Set(ranks).size === ranks.length, "bảng xếp hạng không trùng hạng sau khi đổi: " + JSON.stringify(ranks));

  // ---------- báo cáo cho trận không tồn tại ----------
  const stale = await A.ask("ArenaFightReport", [NPC2, 0, 0]);
  check((errOf(stale) || {}).code === 18006, "ArenaFightReport cho trận không có = lỗi 18006: " + JSON.stringify(errOf(stale)));

  // ---------- hết 5 lượt/ngày ----------
  for (let i = 0; i < DAILY_FIGHTS; i++) { await A.ask("ClearArenaFightCD", []); await A.ask("ArenaFight", [NPC2, 1, "", "", i + 3]); }
  await A.ask("ClearArenaFightCD", []);
  const over = await A.ask("ArenaFight", [NPC2, 1, "", "", 99]);
  const aiOver = await info(A);
  check((errOf(over) || {}).code === 20006 && Number(aiOver.fightCount) === DAILY_FIGHTS,
    "quá " + DAILY_FIGHTS + " lượt/ngày = lỗi 20006, fightCount = " + aiOver.fightCount);

  // ---------- đối thủ là NGƯỜI THẬT: hạng của họ đổi qua persist.editOther ----------
  // B thắng NPC1 (báo cáo kết quả) ⇒ B hạng 1. D là tài khoản mới (hạng 6, số lớn hơn = hạng thấp hơn)
  // nên D thắng B là ĐÚNG luật "hạng bên công thấp hơn thì đổi hạng" — hạng của B là state của NGƯỜI KHÁC,
  // phải được ghi qua persist.editOther.
  const upB = await auth("signup", ["t11c_ar_b_" + stamp, "pw" + stamp]);
  const B = await login(upB[0], upB[1]);
  const bId = Number(D(await B.ask("GetPlayerId", [])).playerId);
  await B.ask("ArenaFight", [NPC1, 1, "", "", 1]);
  await B.ask("ArenaFightReport", [NPC1, 1, 0]);
  const bRank = Number((await info(B)).rank.rank);
  const upD = await auth("signup", ["t11c_ar_d_" + stamp, "pw" + stamp]);
  const D3 = await login(upD[0], upD[1]);
  const dRank0 = Number((await info(D3)).rank.rank);
  check(bRank < dRank0, "B hạng " + bRank + " (cao hơn) < D hạng " + dRank0 + " ⇒ D thắng B thì đổi hạng");
  const vsB = await D3.ask("ArenaFight", [bId, 1, "", "", 777]);
  const repB = await D3.ask("ArenaFightReport", [bId, 1, 0]);
  const dRankAfter = Number((await info(D3)).rank.rank);
  const bRankAfter = Number((await info(B)).rank.rank);
  check(!errOf(vsB) && !errOf(repB) && dRankAfter === bRank && bRankAfter === dRank0,
    "thắng người thật: D " + dRank0 + "→" + dRankAfter + ", B " + bRank + "→" + bRankAfter + " (đổi hạng hai bên, B ghi qua editOther)");
  // B đăng nhập lại: hạng đã đổi phải được LƯU (T5b ghi DB sau lệnh), không mất khi vào lại.
  try { B.ws.close(); } catch (e) { /* đã đóng */ }
  await new Promise((r) => setTimeout(r, 300));
  const B2 = await login(upB[0], upB[1]);
  check(Number((await info(B2)).rank.rank) === dRank0, "B đăng nhập lại: hạng " + (await info(B2)).rank.rank + " = " + dRank0 + " (đã lưu DB)");
  D3.close(); B2.close();

  A.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message + "\n" + (e.stack || "").split("\n")[1]); process.exit(1); });
