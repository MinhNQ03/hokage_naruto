// T11C — ba bug nhỏ cùng một màn hình "con số/nút không có": #61 bộ đếm Cứ Điểm, #87 đội hình thủ bang
// chiến, #112 điều kiện nhận thành tựu.
// Đặc tả: kho_bau.md mục 5 (DUG_COUNT/PLUNDER_COUNT, reset mỗi ngày), bang_hoi.md (GetGroupLinuUp /
// GetHeroLineup / SetGroupFightLineupEx), thanh_tuu.md (target_type + pre_id).
// Client: MineralView.js:74-77 (DailyInfo), BuyPlunderTimes.js:65 (DailyGet PLUNDER_COUNT),
// UnionWarView.js:77-98 (lineup.heros), CrossMyItemRender.js:107-128 (def_heros1..5),
// HonorMain.updateHonorReach:216-266 (điều kiện), HonorItemRender.js:150 (ReceiveAchievement).
// Kỳ vọng đọc từ ConfigData (achievement, global_var) — không chép tay số nào.
// Chạy: MOCK_PORT=8943 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j43,public" \
//       node work/tools/tests/t11c_minors.js
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const achById = {};
CONF.achievement.forEach((r) => { achById[r.id] = r; });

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
const httpGet = (p) => new Promise((res) => {
  http.get({ host: "127.0.0.1", port: PORT, path: p }, (r) => {
    let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(d); } });
  }).on("error", () => res(null));
});
const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  return new Promise((res) => ws.on("open", () => res({
    ws,
    ask: (fn, params) => new Promise((res2) => {
      const t = setTimeout(() => { pending = null; res2({ timeout: true, func_name: fn }); }, 5000);
      pending = (pkg) => { clearTimeout(t); res2(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  })));
}
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const attr = async (s) => D(await s.ask("PlayerInfo", [])).player_attr || {};
const dailyInfo = async (s) => D(await s.ask("DailyInfo", [])).dailyCount || {};

async function newPlayer(tag) {
  const stamp = Date.now();
  const up = await auth("signup", ["t11c_" + tag + "_" + stamp, "pw" + stamp]);
  const s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);
  return { s, user: up[0], pw: up[1] };
}

(async () => {
  console.log("== mock=" + PORT + " ==");

  // ================= #61: bộ đếm Cứ Điểm trong ngày =================
  const c = (await newPlayer("cnt")).s;
  const d0 = await dailyInfo(c);
  check(Number(d0.DUG_COUNT) === 0 && Number(d0.PLUNDER_COUNT) === 0,
    "tài khoản mới: DailyInfo DUG_COUNT=0, PLUNDER_COUNT=0 (không phải undefined)");
  check(Number(D(await c.ask("DailyGet", ["PLUNDER_COUNT"])).value) === 0, "DailyGet PLUNDER_COUNT = 0 (BuyPlunderTimes.js:65)");

  // Tài khoản mới chỉ có Rock Lee 10070 (INIT_HEROS) — dùng đúng ninja mình có.
  const ownId0 = Object.keys(D(await c.ask("GetHeros", [])).heros || {})[0];
  await c.ask("DugTreasure", [1, String(ownId0)]);
  const d1 = await dailyInfo(c);
  check(Number(d1.DUG_COUNT) === 1, "chiếm 1 cứ điểm: DUG_COUNT = " + d1.DUG_COUNT + " (MineralView hiện hôm nay/còn lại)");

  // Đi tìm cứ điểm (SearchTreasure, 200 vàng — MineralItemRender.js:366) rồi mới đánh: client gửi
  // [player_id, treasure_id, "heroIds", hire_key] (MineralTeamSet.js:743). Bỏ bước tìm thì server
  // không có mỏ đích trong phiên và After trả 18006 (không phải lỗi game).
  const sr = await c.ask("SearchTreasure", []);
  const target = D(sr).treasure || {};
  check(!!target.id && !errOf(sr), "tìm cứ điểm được mỏ đích " + target.id + " của người chơi " + target.player_id);
  const g0 = Number((await attr(c)).gold);
  const bf = await c.ask("BeforePlunderTreasure", [target.player_id, target.id, String(ownId0), ""]);
  const af = await c.ask("AfterPlunderTreasure", [D(bf).sign, 1]);
  const d2 = await dailyInfo(c);
  const plunderGet = Number(D(await c.ask("DailyGet", ["PLUNDER_COUNT"])).value);
  // Mỏ đích có 3 loại (npcTreasure: types = 1 + seq % 3): 1 = Làng trả VÀNG, 2 = Cảng trả EXP đội,
  // 3 = Rừng không có tài nguyên chính trong config (mineral_state.yieldOf/payPrimary). Phần #61 chỉ
  // kiểm BỘ ĐẾM; công thức thưởng kiểm ở t11_plunder.js bằng mỏ loại 1 dựng sẵn.
  const afData = D(af);
  const ttypes = Number(target.types) || 1;
  const currencyOk = (ttypes === 1 || Number(afData.gold) === 0) && (ttypes === 2 || Number(afData.exp) === 0);
  check(Number(d2.PLUNDER_COUNT) === 1 && plunderGet === 1 && !errOf(af) && currencyOk,
    "cướp 1 lần: PLUNDER_COUNT = " + d2.PLUNDER_COUNT + " (DailyGet = " + plunderGet + "), mỏ loại " + ttypes +
    " thưởng " + JSON.stringify({ gold: afData.gold, exp: afData.exp, stone: afData.stone }) + " (vàng " + g0 + "→" + Number((await attr(c)).gold) + ")" +
    " " + JSON.stringify(errOf(af) || "ok"));

  // reset 05:00 ngày kế: bộ đếm về 0 (cùng mốc với lượt Đấu trường / goods2 — side_effects.resetDayCounters)
  const tomorrow = Math.floor(Date.now() / 1000) + 24 * 3600;
  const t = await httpGet("/__tick?now=" + tomorrow);
  const d3 = await dailyInfo(c);
  check(!!t && Number(d3.DUG_COUNT) === 0 && Number(d3.PLUNDER_COUNT) === 0,
    "sang ngày mới (/__tick): DUG_COUNT=" + d3.DUG_COUNT + ", PLUNDER_COUNT=" + d3.PLUNDER_COUNT + " (reset 05:00)");

  // ================= #87: đội hình thủ bang chiến =================
  const gp = await newPlayer("guild");
  const g = gp.s;
  const l0 = D(await g.ask("GetGroupLinuUp", []));
  check(JSON.parse((l0.lineup || {}).heros || "null").length === 0,
    "chưa lưu: GetGroupLinuUp lineup.heros = " + (l0.lineup || {}).heros + " (rỗng, không bịa 5 ninja cấp 100)");
  // Người chơi thật mở 2 rương hướng dẫn miễn phí để có thêm ninja (tài khoản mới chỉ có 10070), rồi
  // chọn ninja TỪ GetHeros như màn đội hình — không dùng id cố định của tài khoản cũ.
  await g.ask("BuyBox", [1, 1]);
  await g.ask("BuyBox", [2, 1]);
  const own = D(await g.ask("GetHeros", [])).heros || {};
  const ids = Object.keys(own).map(Number);
  check(ids.length >= 3, "sau 2 rương hướng dẫn có " + ids.length + " ninja (" + ids.join(",") + ")");
  const two = ids.slice(0, 2);
  const set = await g.ask("SetGroupFightLineupEx", [two.join(",")]);
  const l1 = D(await g.ask("GetGroupLinuUp", []));
  const saved = JSON.parse((l1.lineup || {}).heros || "[]");
  check(!errOf(set) && saved.length === 2 && saved[0].hero_id === two[0] && saved[1].hero_id === two[1] && Number(saved[0].lv) === Number((own[two[0]] || {}).lv),
    "SetGroupFightLineupEx lưu thật: đọc lại " + JSON.stringify(saved) + " " + JSON.stringify(errOf(set) || "ok"));
  const hero = saved[0] ? Number(saved[0].hero_id) : 0;
  check(!!own[hero], "ninja trong đội hình là ninja THẬT của tài khoản (" + hero + " lv " + (own[hero] || {}).lv + ")");
  const set2 = await g.ask("SetGroupFightLineup", [String(two[0])]);
  const l2 = JSON.parse((D(await g.ask("GetGroupLinuUp", [])).lineup || {}).heros || "[]");
  check(!errOf(set2) && l2.length === 1 && l2[0].hero_id === two[0], "SetGroupFightLineup (bản thường) cũng lưu: " + JSON.stringify(l2));
  await g.ask("SetGroupFightLineupEx", [two.join(",")]);
  const cs = D(await g.ask("CsGetHeroLineup", [1, 1, 1]));
  const def1 = JSON.parse((cs.lineup || {}).def_heros1 || "[]");
  check(def1.length === 2 && (cs.lineup || {}).def_heros2 === "",
    "CsGetHeroLineup: lineup.def_heros1 = " + JSON.stringify(def1) + ", def_heros2 = '' (CrossMyItemRender.js:107-128)");
  const bad = await g.ask("SetGroupFightLineupEx", ["999999"]);
  const l3 = JSON.parse((D(await g.ask("GetGroupLinuUp", [])).lineup || {}).heros || "[]");
  check(!errOf(bad) && l3.length === 0, "ninja không sở hữu bị bỏ (đội hình còn " + l3.length + " ninja)");
  await g.ask("SetGroupFightLineupEx", [two.join(",")]);
  try { g.ws.close(); } catch (e) { /* đã đóng */ }
  await new Promise((r) => setTimeout(r, 1200));
  const g2 = await connect();
  await g2.ask("Login", [gp.user, gp.pw, 1]);
  const l4 = JSON.parse((D(await g2.ask("GetGroupLinuUp", [])).lineup || {}).heros || "[]");
  check(l4.length === 2, "đăng nhập lại: đội hình còn " + l4.length + " ninja (đã lưu DB)");
  g2.close();

  // ================= #112: điều kiện nhận thành tựu =================
  const a = (await newPlayer("ach")).s;
  const r1 = await a.ask("ReceiveAchievement", [10001]);
  const st0 = Number((await attr(a)).stone);
  check((errOf(r1) || {}).code === 24002,
    "thành tựu 10001 khi CHƯA qua ải " + achById[10001].target_id + " = lỗi 24002 (chưa đủ điều kiện): " + JSON.stringify(errOf(r1)));
  const r30001 = await a.ask("ReceiveAchievement", [30001]);
  check((errOf(r30001) || {}).code === 24002,
    "thành tựu 30001 (cần cấp đội " + achById[30001].target_count + ") khi cấp 1 = lỗi 24002: " + JSON.stringify(errOf(r30001)));
  const r70001 = await a.ask("ReceiveAchievement", [70001]);
  check((errOf(r70001) || {}).code === 24002,
    "thành tựu 70001 (pre_id " + achById[70001].pre_id + " chưa nhận) = lỗi 24002: " + JSON.stringify(errOf(r70001)));

  const win = async (chapterId) => {
    const bf = await a.ask("BeforeFight", [chapterId, 1, "10020,10030,10040"]);
    const sign = D(bf).sign;
    return sign ? await a.ask("AfterFight", [sign, 1, 3]) : null;
  };
  await win(50011);
  const st1 = Number((await attr(a)).stone);
  const ok1 = await a.ask("ReceiveAchievement", [10001]);
  const st2 = Number((await attr(a)).stone);
  check(!errOf(ok1) && st2 - st1 === Number(achById[10001].item1_count),
    "sau khi thắng ải 50011: nhận 10001 được, KC " + st1 + "→" + st2 + " (config +" + achById[10001].item1_count + ")");
  const dup = await a.ask("ReceiveAchievement", [10001]);
  check(!!errOf(dup) && Number((await attr(a)).stone) === st2, "nhận 10001 lần hai = lỗi, không cộng thêm KC: " + JSON.stringify(errOf(dup)));
  const needSub = await a.ask("ReceiveAchievement", [10002]);
  check((errOf(needSub) || {}).code === 24002,
    "thành tựu 10002 khi chưa qua ải " + achById[10002].target_id + " = lỗi 24002 dù pre_id đã nhận: " + JSON.stringify(errOf(needSub)));
  await win(50012);
  const ok2 = await a.ask("ReceiveAchievement", [10002]);
  check(!errOf(ok2), "thắng ải 50012 + đã nhận 10001 ⇒ nhận 10002 được: " + JSON.stringify(errOf(ok2) || "ok"));

  c.close(); a.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message + "\n" + (e.stack || "").split("\n")[1]); process.exit(1); });
