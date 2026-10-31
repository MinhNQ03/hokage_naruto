// Bộ điều khiển Chrome headless dùng chung cho ảnh chụp T7a (shots.js) và ảnh so sánh với ảnh mẫu
// (compare.js): CDP qua remote-debugging-pipe, giống work/tools/player.js nhưng không cần cổng.
// Chỉ hồ sơ Chrome tạm (--user-data-dir) nằm ở /tmp; mọi ảnh ghi vào work/tools/reports/T7a/.
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function launch(opts) {
  const o = opts || {};
  const width = o.width || 1440;
  const height = o.height || 900;
  const profile = o.profile || "/tmp/admin-chrome-" + process.pid;
  const chrome = spawn("/usr/bin/google-chrome", [
    "--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox",
    "--disable-dev-shm-usage", "--disable-crash-reporter", "--mute-audio",
    "--user-data-dir=" + profile, "--remote-debugging-pipe",
    // Giao diện là tiếng Việt: đặt locale trình duyệt để ô ngày giờ không hiện "mm/dd/yyyy".
    "--lang=vi-VN", "--window-size=" + width + "," + height, "about:blank",
  ], {
    stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
    env: Object.assign({}, process.env, { LANG: "vi_VN.UTF-8", LANGUAGE: "vi" }),
  });

  const inP = chrome.stdio[3];
  const outP = chrome.stdio[4];
  let buf = Buffer.alloc(0);
  let id = 1;
  let sessionId = null;
  const pending = new Map();

  const send = (method, params, session) => {
    const msg = { id: id++, method, params: params || {} };
    if (session || sessionId) msg.sessionId = session || sessionId;
    inP.write(Buffer.concat([Buffer.from(JSON.stringify(msg)), Buffer.from([0])]));
    return new Promise((resolve, reject) => {
      pending.set(msg.id, { resolve, reject });
      setTimeout(() => {
        if (pending.has(msg.id)) { pending.delete(msg.id); reject(new Error("CDP timeout: " + method)); }
      }, 20000);
    });
  };

  outP.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    let i;
    while ((i = buf.indexOf(0)) !== -1) {
      const raw = buf.slice(0, i).toString("utf8");
      buf = buf.slice(i + 1);
      let msg;
      try { msg = JSON.parse(raw); } catch (e) { continue; }
      const p = msg.id && pending.get(msg.id);
      if (!p) continue;
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
    }
  });

  const attach = async () => {
    const t = await send("Target.createTarget", { url: "about:blank" }, null);
    const s = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }, null);
    sessionId = s.sessionId;
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  };

  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error("JS lỗi: " + (r.exceptionDetails.exception || {}).description);
    return r.result ? r.result.value : undefined;
  };

  const goto = async (url) => {
    await send("Page.navigate", { url });
    for (let i = 0; i < 120; i += 1) {
      await sleep(100);
      if (await evaluate("document.readyState === 'complete'").catch(() => false)) return;
    }
    throw new Error("Trang không tải xong: " + url);
  };

  const waitFor = async (expression, label, tries) => {
    for (let i = 0; i < (tries || 120); i += 1) {
      await sleep(120);
      if (await evaluate(expression).catch(() => false)) return;
    }
    throw new Error("Chờ mãi không thấy: " + label);
  };

  const shot = async (file) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    console.log("ảnh: " + path.relative(process.cwd(), file) + " (" + Math.round(fs.statSync(file).size / 1024) + " kB)");
  };

  return { chrome, attach, evaluate, goto, waitFor, shot, close: () => chrome.kill("SIGKILL") };
}

module.exports = { launch, sleep };
