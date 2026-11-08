// T45b (đo, không kiểm luật) — chi phí JS của CLIENT khi nhận reply ArenaFight (biên bản ~1 MB) và vào màn trận.
// Móc: JSON.parse >5 ms (kèm độ dài), dispatchEvent đồng bộ, PerformanceObserver longtask, mốc tới khi đồng hồ trận hiện.
// (mẫu từ T45 — Đấu trường do SERVER mô phỏng: vào trận (phát lại biên bản server) → bấm Thoát GIỮA trận ⇒ về MainScene
// ngay (không mô phỏng nốt), Lịch sử có dòng, hạng đúng. Đo ms từ lúc bấm "Thoát chiến đấu" tới MainScene.
//   node work/tools/click/scenarios/arena_server_exit.js --slot 69
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const START_BTN = [1003, 575];
const PAUSE = [62, 51];
const HERO_LINEUP = "10010,10020,10030,10040,10250";
const clock = (labels) => labels.some((t) => /^\d\d:\d\d$/.test(t));
const rankOfInfo = (rs) => { const r = rs.filter((x) => x.cmd === "ArenaInfo").pop(); return r && r.data && r.data.rank ? Number(r.data.rank.rank) : 0; };

(async () => {
  const S = await common.prepare({ name: "arena_client_cost", fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: HERO_LINEUP, arena: true } });
  const { c, shots, result } = S;
  const nav = lib.nav(c);
  await lib.hookReplies(c);
  let r = await openMod.open(c, "arena", {});
  result.check("mở được màn Đấu trường", r.ok, r.how + (r.why ? " — " + r.why : ""));
  if (!r.ok) { result.summary(); process.exit(1); }
  let rs = await lib.repliesTake(c);
  const rank0 = rankOfInfo(rs);
  let lb = await common.labels(c);
  if (lb.some((t) => /Chiến lần nữa/i.test(t)) && lb.some((t) => t === "Làm mới")) { await act.click(c, "Làm mới", { wait: 2200 }); await lib.sleep(1200); }

const HOOK = `(function(){ if (window.__cost) return 1; var C = window.__cost = { parse: [], disp: [], longtasks: [], t: {} };
  var jp = JSON.parse; JSON.parse = function (s) { var t = performance.now(); var r = jp.apply(this, arguments); var d = performance.now() - t; if (d > 5) C.parse.push({ ms: Math.round(d), len: String(s).length }); return r; };
  var ed = EventDispatcher.shared(), o = ed.dispatchEvent;
  ed.dispatchEvent = function (cmd) { var t = performance.now(); var r = o.apply(this, arguments); var d = performance.now() - t; if (d > 5) C.disp.push({ cmd: String(cmd), ms: Math.round(d), at: Math.round(t) }); if (cmd === "ArenaFight") C.t.reply = Math.round(t); return r; };
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { C.longtasks.push({ ms: Math.round(e.duration), at: Math.round(e.startTime) }); }); }).observe({ entryTypes: ["longtask"] }); } catch (e) { C.nolt = 1; }
  C.t.start = Math.round(performance.now()); return 1; })()`;
const get = (c, js) => lib.getJson ? lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js)) : null;
  const hk = await get(c, HOOK);
  const khieu = await act.click(c, "Khiêu chiến", { wait: 3000 });
  result.check("bấm được 'Khiêu chiến'", khieu.ok && khieu.reaction !== "dead", khieu.reaction || khieu.why);
  await get(c, "window.__cost.t.press = Math.round(performance.now()), 1");
  await nav.press({ x: START_BTN[0], y: START_BTN[1] }, { wait: 500 });
  let replaying = false;
  for (let i = 0; i < 80 && !replaying; i += 1) {
    await lib.sleep(250);
    replaying = clock(await common.labels(c)) && !(await nav.atHome());
  }
  await get(c, "window.__cost.t.replay = Math.round(performance.now()), 1");
  result.check("vào cảnh phát lại", replaying);
  await lib.sleep(1500);
  const cost = await get(c, "JSON.stringify(window.__cost)");
  console.log("COST " + (cost && cost.value));
  await openMod.closeAll(c);
  const s2 = result.summary();
  process.exit(s2.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
