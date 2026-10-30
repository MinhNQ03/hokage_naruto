// Interactive "player" for playtesting: keeps one headless Chrome on the game and exposes a small
// HTTP control API on 127.0.0.1:<port> so an agent can look at the screen and act like a player.
//   GET /shot?path=/abs/file.png          screenshot (viewport 1136x661 CSS px)
//   GET /click?x=..&y=..                  real mouse click at CSS pixel
//   GET /drag?x1=..&y1=..&x2=..&y2=..     press, move, release (swipe/scroll)
//   GET /type?text=..                     type text into the focused input
//   GET /eval?js=..                       evaluate JS in the page, returns JSON value (read-only checks)
//   GET /log                              new console errors/exceptions/toasts since last call
//   GET /reload                           reload the page (fresh session)
// usage: node player.js [port=9333] [url=http://127.0.0.1:8080/index.html]
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const port = Number(process.argv[2] || 9333);
const url = process.argv[3] || "http://127.0.0.1:8080/index.html";

const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--remote-debugging-pipe", "--window-size=1136,800", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const inP = chrome.stdio[3], outP = chrome.stdio[4];
let buf = Buffer.alloc(0), id = 1, sid;
const pending = new Map();
const events = [];
const send = (method, params = {}, s = sid) => { const m = { id: id++, method, params }; if (s) m.sessionId = s; inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])])); return new Promise((r) => pending.set(m.id, r)); };
outP.on("data", (c) => {
  buf = Buffer.concat([buf, c]); let i;
  while ((i = buf.indexOf(0)) !== -1) {
    const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1);
    let o; try { o = JSON.parse(raw); } catch (e) { continue; }
    if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); continue; }
    if (o.method === "Runtime.exceptionThrown") events.push("EXCEPTION " + ((o.params.exceptionDetails.exception || {}).description || o.params.exceptionDetails.text));
    else if (o.method === "Runtime.consoleAPICalled" && o.params.type === "error") events.push("CONSOLE.ERROR " + (o.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
    else if (o.method === "Network.responseReceived" && o.params.response.status >= 400 && !/favicon/.test(o.params.response.url)) events.push("HTTP " + o.params.response.status + " " + o.params.response.url);
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HOOK = `(function(){ if (window.__playerHooked) return; window.__playerHooked = true; window.__toasts = [];
  var t = setInterval(function(){ if (window.NumUnit && NumUnit.prompts && !NumUnit.__pw) { var o = NumUnit.prompts; NumUnit.prompts = function(m){ window.__toasts.push(String(m)); return o.apply(this, arguments); }; NumUnit.__pw = true; clearInterval(t); } }, 500); })()`;

async function click(x, y) {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await sleep(60);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}

(async () => {
  const t = await send("Target.getTargets", {}, undefined);
  const page = t.result.targetInfos.find((x) => x.type === "page");
  sid = (await send("Target.attachToTarget", { targetId: page.targetId, flatten: true }, undefined)).result.sessionId;
  for (const m of ["Runtime.enable", "Page.enable", "Network.enable"]) await send(m);
  // Always fetch fresh JS/assets so source edits show up after /reload.
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Page.navigate", { url });
  await send("Runtime.evaluate", { expression: HOOK });

  http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    const q = (k) => u.searchParams.get(k);
    const reply = (obj) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); };
    try {
      if (u.pathname === "/shot") {
        const s = await send("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(q("path"), Buffer.from(s.result.data, "base64"));
        return reply({ ok: true, path: q("path") });
      }
      if (u.pathname === "/click") { await click(+q("x"), +q("y")); return reply({ ok: true }); }
      if (u.pathname === "/drag") {
        const [x1, y1, x2, y2] = ["x1", "y1", "x2", "y2"].map((k) => +q(k));
        await send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y: y1, button: "left", clickCount: 1 });
        for (let i = 1; i <= 10; i++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1 + (x2 - x1) * i / 10, y: y1 + (y2 - y1) * i / 10, button: "left" }); await sleep(30); }
        await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y: y2, button: "left", clickCount: 1 });
        return reply({ ok: true });
      }
      if (u.pathname === "/type") { await send("Input.insertText", { text: q("text") || "" }); return reply({ ok: true }); }
      if (u.pathname === "/eval") {
        const r = await send("Runtime.evaluate", { expression: q("js"), returnByValue: true });
        return reply({ value: r.result && r.result.result ? r.result.result.value : null, error: r.result && r.result.exceptionDetails ? r.result.exceptionDetails.text : null });
      }
      if (u.pathname === "/log") {
        const r = await send("Runtime.evaluate", { expression: "(window.__toasts||[]).splice(0)", returnByValue: true });
        return reply({ events: events.splice(0), toasts: (r.result && r.result.result && r.result.result.value) || [] });
      }
      if (u.pathname === "/reload") { await send("Page.navigate", { url }); await sleep(500); await send("Runtime.evaluate", { expression: HOOK }); return reply({ ok: true }); }
      res.statusCode = 404; res.end("unknown");
    } catch (e) { res.statusCode = 500; res.end(String(e)); }
  }).listen(port, "127.0.0.1", () => console.error("player ready on " + port));
})();
