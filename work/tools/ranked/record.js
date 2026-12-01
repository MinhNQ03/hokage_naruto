// J462 — quay màn game theo TỪNG KHUNG với bước thời gian cố định (mượt đều, không phụ thuộc tốc độ chụp).
// Dừng vòng lặp engine, mỗi khung: dt = 1/fps → drawScene → chụp canvas (JPEG) → ghi file. Xong trả vòng lặp.
// Chạy: node work/tools/ranked/record.js --slot 7 --frames 80 --fps 20 --out <thư_mục> [--warm 1.5]
//   --warm: số giây chạy trước (bỏ, để hiệu ứng mở màn xong) — cũng bước khung cố định.
const fs = require("fs");
const http = require("http");
const path = require("path");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const slot = Number(arg("slot", 7)), frames = Number(arg("frames", 80)), fps = Number(arg("fps", 20));
const warm = Number(arg("warm", 0)), out = arg("out", "/tmp/rec");
const port = 30002 + 100 * slot;
fs.mkdirSync(out, { recursive: true });

function ev(js) {
  return new Promise((ok, no) => {
    http.get("http://127.0.0.1:" + port + "/eval?js=" + encodeURIComponent(js), (r) => {
      let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => { try { ok(JSON.parse(b)); } catch (e) { no(new Error(b.slice(0, 200))); } });
    }).on("error", no);
  });
}

(async () => {
  const setup = `(function(){var d=cc.director;if(!window.__rec){window.__rec={dt:d.calculateDeltaTime};}
    d.stopAnimation();d.calculateDeltaTime=function(){this._deltaTime=${1 / fps};};return 1;})()`;
  let r = await ev(setup);
  if (r.error) throw new Error("setup: " + r.error);
  const step = (n, grab) => `(function(){var d=cc.director;for(var i=0;i<${n};i++)d.drawScene();
    ${grab ? "return cc._canvas.toDataURL('image/jpeg',0.92);" : "return 1;"}})()`;
  try {
    if (warm > 0) await ev(step(Math.round(warm * fps), false));
    for (let i = 0; i < frames; i++) {
      r = await ev(step(1, true));
      if (r.error || typeof r.value !== "string") throw new Error("khung " + i + ": " + (r.error || typeof r.value));
      fs.writeFileSync(path.join(out, "f" + String(i).padStart(4, "0") + ".jpg"), Buffer.from(r.value.split(",")[1], "base64"));
    }
    console.log("OK " + frames + " khung → " + out);
  } finally {
    await ev(`(function(){var d=cc.director;if(window.__rec){d.calculateDeltaTime=window.__rec.dt;delete window.__rec;}
      if(d.hasOwnProperty('calculateDeltaTime')&&d.calculateDeltaTime===cc.Director.prototype.calculateDeltaTime)delete d.calculateDeltaTime;
      d._lastUpdate=Date.now();d.startAnimation();return 1;})()`);
  }
})().catch((e) => { console.log("LỖI " + e.message); process.exit(1); });
