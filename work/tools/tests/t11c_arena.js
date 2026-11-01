// T11C — Đấu trường: ArenaInfo là PkVo + thời gian chờ 600 s (#46); ArenaFight không còn luôn thắng,
// kết quả client báo qua ArenaFightReport là chuẩn, hạng đổi + lịch sử ghi (#47).
// T12f (#116/#117): ArenaFight KHÔNG tự đoán kết quả nữa — nó trả một TRẬN cho client tự chạy
// (`local_fight` + `def_heros` + `seed`), hạng/lịch sử chỉ áp khi client báo ở ArenaFightReport; và chỉ
// nhận đối thủ ĐANG hiện trong danh sách (5 ô MatchFighters / bảng xếp hạng ArenaRank vừa mở).
// Đặc tả: work/docs/game_spec/dau_truong.md (§2 lượt/CD, §4 đổi hạng, §11 trận đấu), làm trái/đúng so với
// client: PkView.js:68,124-131 (`new PkVo(data.rank)`, TIME_COLD 600, DAILY_FIGHTS 5), PkTeamSet.js:519-563,
// ReplayScene.js:695-757 (báo kết quả), PkNoteVo.js (nhật ký), PkView.js:97-100 (khoá = hạng đối thủ).
// Chạy: MOCK_PORT=8943 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j43,public" \
//       node work/tools/tests/t11c_arena.js
const path = require("path");
const ARENA = require("../arena_foe");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const DAILY_FIGHTS = 5; // PkView.DAILY_FIGHTS
const TIME_COLD = 600;  // PkView.TIME_COLD
const NPC_MISSING = 777777;
// T12 (arena_ladder.js): hạng 1..N có thể đã do NHÂN VẬT THẬT giữ trước, NPC = 900000+hạng chỉ tồn tại
// khi hạng đó TRỐNG, nên đối thủ phải lấy từ MatchFighters (PkView.js vẽ 5 ô từ đó), không viết cứng id.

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
// 5 đối thủ client vẽ, xếp theo hạng (số nhỏ hơn = hạng cao hơn mình).
// Luật "đối thủ đấu trường" nằm MỘT chỗ: work/tools/arena_foe.js (MatchFighters, PkView.js:97-100).
const foesOf = (s) => ARENA.foes((cmd, params) => s.ask(cmd, params));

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
  const rkNum = Number(rk.rank);
  check(typeof ai.rank === "object" && rkNum >= 2000 && rkNum <= 4000,
    "ArenaInfo.rank là OBJECT PkVo + hạng TRỐNG ngẫu nhiên 2000–4000 khi mở lần đầu (hạng " + rk.rank + ") — PkView.js:68 `new PkVo(data.rank)`, arena_ladder.js START_MIN/START_MAX");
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
  const self = await A.ask("ArenaFight", [Number(rk.fighter_id) || -1, 1, "", "", 1]);
  check(!!errOf(self), "ArenaFight vào chính mình = lỗi: " + JSON.stringify(errOf(self)));

  // ---------- một trận: tiêu 1 lượt, đặt chờ 600 s ----------
  const foes1 = await foesOf(A);
  check(foes1.length === 5 && foes1.every((f) => Number(f.rank) < rkNum),
    "MatchFighters: 5 đối thủ, đều hạng cao hơn mình (" + foes1.map((f) => f.rank).join(",") + " < " + rkNum + ")");
  const foe1 = foes1[0] || {};
  const f1 = await A.ask("ArenaFight", [Number(foe1.fighter_id), 1, "", "", 1]);
  const d1 = D(f1);
  // #117: server không có engine mô phỏng ⇒ cấp đội thủ + hạt giống để client chạy trận thật; KHÔNG
  // được trả `isWin` (kết quả do chính trận đấu quyết định) và không trả bảng kết quả thẳng (skipReply).
  let d1Heros = [];
  try { d1Heros = JSON.parse(d1.def_heros || "[]"); } catch (e) { d1Heros = []; }
  check(!errOf(f1) && d1.local_fight === 1 && !d1.skipReply && d1.isWin === undefined
    && Number(d1.seed) > 0 && d1Heros.length > 0,
    "ArenaFight trả trận cho client tự chạy: local_fight=1, seed=" + d1.seed + ", đội thủ " + d1Heros.length +
    " ninja, KHÔNG có isWin do server đoán");
  const ai2 = await info(A);
  check(Number(ai2.fightCount) === 1 && Number(ai2.lastFightTime) > 0,
    "sau trận: fightCount=1, lastFightTime=" + ai2.lastFightTime + " (mốc bắt đầu chờ " + TIME_COLD + " s)");
  const now = Math.floor(Date.now() / 1000);
  check(Math.abs(now - Number(ai2.lastFightTime)) < 60, "lastFightTime là thời điểm thật (lệch " + Math.abs(now - ai2.lastFightTime) + " s)");

  // ---------- trận kế bị chặn vì đang chờ ----------
  const blocked = await A.ask("ArenaFight", [Number((foes1[1] || {}).fighter_id || 0), 1, "", "", 2]);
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
  const foeRank = Number(foe1.rank); // hạng của đối thủ vừa đánh (ô đầu MatchFighters)
  const rep = await A.ask("ArenaFightReport", [Number(foe1.fighter_id), 1, 0]);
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
  const stale = await A.ask("ArenaFightReport", [Number((foes1[2] || {}).fighter_id || 0), 0, 0]);
  check((errOf(stale) || {}).code === 18006, "ArenaFightReport cho trận không có = lỗi 18006: " + JSON.stringify(errOf(stale)));

  // ---------- hết 5 lượt/ngày ----------
  for (let i = 0; i < DAILY_FIGHTS; i++) {
    await A.ask("ClearArenaFightCD", []);
    const fs = await foesOf(A);
    await A.ask("ArenaFight", [Number((fs[0] || {}).fighter_id || 0), 1, "", "", i + 3]);
  }
  await A.ask("ClearArenaFightCD", []);
  const overFoes = await foesOf(A); // đối thủ phải còn tồn tại: hạng vừa thắng giờ do chính A giữ
  const over = await A.ask("ArenaFight", [Number((overFoes[0] || {}).fighter_id || 0), 1, "", "", 99]);
  const aiOver = await info(A);
  check((errOf(over) || {}).code === 20006 && Number(aiOver.fightCount) === DAILY_FIGHTS,
    "quá " + DAILY_FIGHTS + " lượt/ngày = lỗi 20006, fightCount = " + aiOver.fightCount + " — " + JSON.stringify(errOf(over) || "không lỗi"));

  // ---------- đối thủ là NGƯỜI THẬT: hạng của họ đổi qua persist.editOther ----------
  // Hai tài khoản mới nhận hạng trống NGẪU NHIÊN (arena_ladder.js: 2000–4000), nên vai do HẠNG quyết
  // định: bên hạng THẤP hơn (số lớn hơn) là bên công, thắng thì đổi chỗ với bên thủ — đúng luật "thắng
  // hạng cao hơn thì đổi hạng". Hạng của bên thủ là state của NGƯỜI KHÁC ⇒ ghi qua persist.editOther.
  // #116: 5 ô chỉ chứa hạng trong dải NGAY TRÊN hạng của mình ([hạng − 5·step, hạng − 1],
  // step = hạng/25), nên hai tài khoản phải có hạng ĐỦ GẦN nhau mới xuất hiện trong danh sách của nhau.
  // Tạo vài tài khoản, chọn cặp đầu tiên thoả dải rồi "Đổi" tới khi bên thủ hiện ra (như người chơi).
  const inBand = (atkR, defR) => {
    if (!(atkR > defR)) return false;
    const step = Math.max(1, Math.round(atkR / 25));
    return defR >= atkR - step * 5;
  };
  const cands = [];
  let pair = null;
  for (let i = 0; i < 8 && !pair; i++) {
    const up = await auth("signup", ["t11c_ar_p" + i + "_" + stamp, "pw" + stamp]);
    if (!up || !up[0]) continue;
    const s2 = await login(up[0], up[1]);
    const row = (await info(s2)).rank || {};
    cands.push({ up, s: s2, id: Number(row.fighter_id), rank: Number(row.rank) });
    for (const a of cands) for (const b of cands) if (a !== b && !pair && inBand(a.rank, b.rank)) pair = [a, b];
  }
  const [atk, def] = pair || [cands[0], cands[1]];
  const defId = def.id;
  const atkRank0 = atk.rank, defRank0 = def.rank;
  check(defRank0 < atkRank0 && inBand(atkRank0, defRank0),
    "bên công hạng " + atkRank0 + " (thấp hơn) đánh bên thủ hạng " + defRank0 + " cùng dải ⇒ thắng thì đổi chỗ");
  // #116: chỉ đánh được đối thủ ĐANG hiện, mà 5 ô là 5 hạng NGẪU NHIÊN trong dải của mình ⇒ gọi
  // MatchFighters (nút "Đổi") tới khi hạng của bên thủ nằm trong danh sách đang hiện.
  let vsShown = null;
  for (let i = 0; i < 6000 && !vsShown; i++) {
    const mf = D(await atk.s.ask("MatchFighters", []));
    vsShown = Object.keys(mf).map((k) => mf[k]).find((x) => x && Number(x.fighter_id) === defId) || null;
  }
  check(!!vsShown, "đối thủ là NGƯỜI THẬT (id " + defId + ") xuất hiện trong danh sách đang hiện sau vài lần \"Đổi\"");
  const vs = await atk.s.ask("ArenaFight", [defId, 1, "", "", 777]);
  const repDef = await atk.s.ask("ArenaFightReport", [defId, 1, 0]);
  const atkRankAfter = Number((await info(atk.s)).rank.rank);
  const defRankAfter = Number((await info(def.s)).rank.rank);
  check(!errOf(vs) && !errOf(repDef) && atkRankAfter === defRank0 && defRankAfter === atkRank0,
    "thắng người thật: công " + atkRank0 + "→" + atkRankAfter + ", thủ " + defRank0 + "→" + defRankAfter + " (đổi hạng hai bên, thủ ghi qua editOther)");
  // Bên thủ đăng nhập lại: hạng đã đổi phải được LƯU (T5b ghi DB sau lệnh), không mất khi vào lại.
  try { def.s.ws.close(); } catch (e) { /* đã đóng */ }
  await new Promise((r) => setTimeout(r, 300));
  const D2 = await login(def.up[0], def.up[1]);
  const d2Rank = Number((await info(D2)).rank.rank);
  check(d2Rank === atkRank0, "bên thủ đăng nhập lại: hạng " + d2Rank + " = " + atkRank0 + " (đã lưu DB)");
  D2.close(); atk.s.close();

  A.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message + "\n" + (e.stack || "").split("\n")[1]); process.exit(1); });
