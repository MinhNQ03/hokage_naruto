// J424b — smoke: Game.perf có chạy lịch khung + gửi ClientDiag k:"slow" khi giả lập khung giật không.
const lib = require("../lib"), common = require("./common"), fs = require("fs"), path = require("path");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const { c } = await common.prepare({ name: "perf_smoke", fixture: { lv: 30 } });
  const ev = async (js) => ((await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))) || {}).value;
  await sleep(2500);
  console.log("on=" + (await ev("Game.perf&&Game.perf._on")) + " wrapped=" + (await ev("Game.perf&&Game.perf.wrapped")));
  // giả lập 3 khung giật trong cửa sổ rồi ép đóng cửa sổ: đặt last lùi >80ms nhiều lần qua tick thủ công
  await ev("(function(){var P=Game.perf;P.sentAt=0;P.slowN=0;P.winStart=Date.now()-5000;P.last=Date.now()-500;P.tick();P.last=Date.now()-500;P.tick();P.last=Date.now()-500;P.tick();P.winStart=Date.now()-5000;P.last=Date.now()-500;P.tick();return P.slowN;})()");
  await sleep(600);
  const M = fs.readFileSync(path.join(__dirname, "..", "logs", String(c.slot), "mock.log"), "utf8");
  const hit = (M.match(/\[diag\].*"k":"slow"/g) || []);
  console.log("DIAG_SLOW=" + hit.length + (hit.length ? " | " + hit[hit.length - 1].slice(0, 180) : ""));
  process.exit(0);
})().catch((e) => { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
