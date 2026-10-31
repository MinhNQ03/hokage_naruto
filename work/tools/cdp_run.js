// Drive headless Chrome over the CDP pipe: load URL, run optional steps, dump console + HTTP errors + screenshot.
// usage: node cdp_run.js <url> <waitMs> <outPrefix>   env STEPS="shot,<path>;click,x,y;wait,<ms>" DIAG_JS="<expr>"
const { spawn } = require("child_process");
const fs = require("fs");
const L = require("./listener_errors"); // T3q17 review: lỗi listener bị client bọc -> đọc bộ đếm, không PASS giả.
const [url, waitMs, out] = [process.argv[2], parseInt(process.argv[3] || "20000", 10), process.argv[4] || "/tmp/run"];
const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--remote-debugging-pipe", "--window-size=1136,800", "about:blank"],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const inP = chrome.stdio[3], outP = chrome.stdio[4];
let buf = Buffer.alloc(0), id = 1, sid;
const pending = new Map(), lines = [];
const send = (method, params = {}, s = sid) => {
  const m = { id: id++, method, params }; if (s) m.sessionId = s;
  inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])]));
  return new Promise((r) => pending.set(m.id, r));
};
outP.on("data", (c) => {
  buf = Buffer.concat([buf, c]); let i;
  while ((i = buf.indexOf(0)) !== -1) {
    const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1);
    let o; try { o = JSON.parse(raw); } catch (e) { continue; }
    if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); continue; }
    if (o.method === "Runtime.consoleAPICalled") lines.push("[" + o.params.type + "] " + (o.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
    else if (o.method === "Runtime.exceptionThrown") lines.push("[EXCEPTION] " + (o.params.exceptionDetails.exception || {}).description);
    else if (o.method === "Network.responseReceived" && o.params.response.status >= 400) lines.push("[HTTP " + o.params.response.status + "] " + o.params.response.url);
    else if (o.method === "Log.entryAdded") lines.push("[LOG " + o.params.entry.level + "] " + o.params.entry.text);
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const t = await send("Target.getTargets", {}, undefined);
  const page = t.result.targetInfos.find((x) => x.type === "page");
  sid = (await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }, undefined)).result.sessionId;
  for (const m of ["Runtime.enable", "Log.enable", "Page.enable", "Network.enable"]) await send(m);
  await send("Page.navigate", { url });
  await sleep(waitMs);
  await send("Runtime.evaluate", { expression: L.hookExpr() });
  for (const st of (process.env.STEPS || "").split(";").filter(Boolean)) {
    const [k, a, b] = st.split(",");
    if (k === "click") {
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: +a, y: +b, button: "left", clickCount: 1 });
      lines.push("[STEP] click " + a + "," + b);
      const now = await listenerRead();
      lines.push(L.line(lc, now, "click " + a + "," + b));
      lc = now;
    } else if (k === "wait") await sleep(+a);
    else if (k === "shot") { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(a, Buffer.from(s.result.data, "base64")); }
  }
  const listenerRead = async () => { const r = await send("Runtime.evaluate", { expression: L.readExpr(), returnByValue: true }); return (r.result && r.result.result && r.result.result.value) || { count: 0, items: [] }; };
  let lc = await listenerRead();
  if (process.env.DIAG_JS) {
    const e = await send("Runtime.evaluate", { expression: process.env.DIAG_JS, returnByValue: true });
    lines.push("[DIAG] " + JSON.stringify(e.result && e.result.result && e.result.result.value));
  }
  const s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out + ".png", Buffer.from(s.result.data, "base64"));
  const final = await listenerRead();
  lines.push(L.line(lc, final, "final"));
  fs.writeFileSync(out + ".log.txt", lines.join("\n"));
  console.error("RUN DONE " + lines.length + " " + L.line(lc, final, "final"));
  process.exit(final.count > 0 ? 1 : 0);
})();
