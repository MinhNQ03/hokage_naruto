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
  // J451: tên màn + FPS theo màn
  console.log("WHERE=" + (await ev("Game.perf.where()")) + " protos=" + (await ev("Game.perf._protos&&Game.perf._protos.length")));
  await ev("(function(){var P=Game.perf;P.acc={'MainScene>X':{f:1200,ms:25000,sl:2}};P.accN=1;P._sendFps();return 1;})()");
  await sleep(600);
  const M2 = fs.readFileSync(path.join(__dirname, "..", "logs", String(c.slot), "mock.log"), "utf8");
  const f = (M2.match(/\[diag\].*"k":"fps".*/g) || []);
  console.log("DIAG_FPS=" + f.length + (f.length ? " | " + f[f.length - 1].slice(0, 300) : ""));
  const s2 = (M2.match(/\[diag\].*"k":"slow".*/g) || []);
  console.log("SLOW_SCENE=" + (s2.length ? s2[s2.length - 1].slice(0, 220) : "none"));
  process.exit(0);
})().catch((e) => { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
