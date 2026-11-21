// J365 check 1: Đấu trường — dùng hết 5 lượt (qua WS, có xoá CD giữa các trận), bấm "Mua" ⇒ nhãn chờ 10 phút + nút xoá chờ ẨN, Khiêu chiến đánh được ngay.
//   CLICK_SLOT=22 node work/tools/click/scenarios/j365_arena_buycd.js --shots work/tools/click/logs/22
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const ARENA = require("../../arena_foe");

const FIND = (expr) => `(function(){ var f=null; (function w(n,d){ if(f||!n||d>12) return; if(n._txt_time_cold){f=n;return;} (n.children||[]).forEach(function(k){w(k,d+1);}); })(cc.director.getRunningScene(),0); if(!f) return {none:1}; ${expr} })()`;
const STATE = FIND(`function vis(o){ while(o){ if(o.visible===false) return false; o=o.parent;} return true; } return { cold: vis(f._txt_time_cold), coldTxt: f._txt_time_cold.getString(), clearBtn: vis(f._btn_clear), buyBtn: vis(f._btn_buy), cooling: !!f.isCooling, fc: f._myPkData && f._myPkData.fightCount, lft: f._myPkData && f._myPkData.lastFightTime };`);
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "logs", String(c.slot))));
  const result = new lib.Result("j365_arena_buycd");
  const fixture = require("../fixture");
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc_arena.json"), lv: 30, gold: 1000000, stone: 10000, vip: 8, guide: "done", heroes: "10010,10020,10030,10040,10250", arena: true });
  // đốt 5 lượt bằng WS (trước khi Chrome vào)
  const L = await lib.wsLogin(c, acc);
  const ask = (fn, p) => L.conn.ask(fn, p);
  for (let i = 0; i < 5; i++) {
    const foe = await ARENA.foeId(ask);
    const r = await ask("ArenaFight", [foe, 1, 0, 0, 1000 + i]);
    if (r.error) { console.log("fight " + i + " error " + JSON.stringify(r.error)); }
    const cl = i < 4 ? await ask("ClearArenaFightCD", []) : {};
    if (cl.error && i < 4) console.log("clearcd " + i + " " + JSON.stringify(cl.error).slice(0, 100));
  }
  const inf = await ask("ArenaInfo", []);
  console.log("after 5 fights: fightCount=" + inf.data.fightCount + " lastFightTime=" + inf.data.lastFightTime);
  L.conn.close();
  const home = await openMod.ensureHome(c, acc, {});
  result.check("vào làng", home.ok, home.why);
  const r = await openMod.open(c, "arena", {});
  result.check("mở Đấu trường", r.ok, r.how);
  await lib.sleep(1500);
  let st = await ev(c, STATE);
  console.log("STATE before buy " + JSON.stringify(st));
  result.check("trước mua: fightCount>=5, lft>0 (CD thật), nút Mua hiện", st.fc >= 5 && st.lft > 0 && st.buyBtn, JSON.stringify(st));
  await lib.hookCmds(c); await lib.cmdsTake(c);
  const buy = await act.click(c, "Mua", { wait: 2500 });
  result.check("bấm Mua", buy.ok, (buy.toasts || []).join("/") + " " + buy.reaction);
  await lib.sleep(1500);
  st = await ev(c, STATE);
  console.log("STATE after buy " + JSON.stringify(st));
  result.check("sau mua: nhãn chờ 10p ẨN", st.cold === false, JSON.stringify(st));
  result.check("sau mua: nút xoá chờ ẨN", st.clearBtn === false, JSON.stringify(st));
  result.check("sau mua: lastFightTime = 0, lượt còn >0", Number(st.lft) === 0 && st.fc < 5, JSON.stringify(st));
  await lib.shot(c, path.join(shots, "j365_arena_after_buy.jpg"));
  const lb = await common.labels(c);
  console.log("LABELS " + lb.join(" | ").slice(0, 400));
  const kh = await act.click(c, "Khiêu chiến", { wait: 3000 });
  const lb2 = await common.labels(c);
  const toasts = (kh.toasts || []).join(" / ");
  result.check("Khiêu chiến ⇒ không báo chờ, vào màn đội hình", !/chờ/i.test(toasts) && lb2.some((t) => /Chiến lực/.test(t)), toasts + " | " + lb2.filter((t) => /Chiến lực/.test(t)).join(","));
  await lib.hookCmds(c);
  const bad = await common.problems(c);
  result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | "));
  await openMod.closeAll(c);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
