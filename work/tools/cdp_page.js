// Chrome headless qua --remote-debugging-pipe: mở 1 trang có cookie phiên admin, chạy JS trong trang.
// Dùng chung cho test bấm thật giao diện admin (t7b_addgrp, t445_lucky_admin).
"use strict";
const { spawn } = require("child_process");

function cdp() {
  const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-pipe", "--window-size=1400,900", "about:blank"],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const inP = chrome.stdio[3], outP = chrome.stdio[4];
  let buf = Buffer.alloc(0), id = 1, sid = null;
  const pending = new Map(), errs = [];
  outP.on("data", (c) => {
    buf = Buffer.concat([buf, c]); let i;
    while ((i = buf.indexOf(0)) !== -1) {
      const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1);
      let o; try { o = JSON.parse(raw); } catch (e) { continue; }
      if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); continue; }
      if (o.method === "Runtime.exceptionThrown") errs.push((o.params.exceptionDetails.exception || {}).description);
    }
  });
  const send = (method, params = {}, s = sid) => {
    const m = { id: id++, method, params }; if (s) m.sessionId = s;
    inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])]));
    return new Promise((r) => pending.set(m.id, r));
  };
  return {
    errs,
    async open(url, cookie) {
      const t = await send("Target.createTarget", { url: "about:blank" }, null);
      const a = await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true }, null);
      sid = a.result.sessionId;
      await send("Runtime.enable");
      const [name, value] = cookie.split(";")[0].split("=");
      await send("Network.enable");
      await send("Network.setCookie", { name, value, url });
      await send("Page.navigate", { url });
    },
    async ev(expr) {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result && r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.text + " " + ((r.result.exceptionDetails.exception || {}).description || ""));
      return r.result && r.result.result && r.result.result.value;
    },
    kill() { try { chrome.kill("SIGKILL"); } catch (e) {} },
  };
}

module.exports = { cdp };
