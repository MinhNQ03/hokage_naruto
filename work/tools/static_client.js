// Static file server for a private client copy that points at its own mock port.
// The client hard-codes 127.0.0.1:8899 in main.js (gateip/Cache.hotfix), so a job that must not
// touch the user's 8899 serves the same files with that string rewritten to its own MOCK_PORT.
// Usage: node work/tools/static_client.js [port=8088] [mockPort=8908] [root=work/client]
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.argv[2] || process.env.CLIENT_PORT || 8088);
const MOCK_PORT = Number(process.argv[3] || process.env.MOCK_PORT || 8908);
const ROOT = path.resolve(process.argv[4] || path.join(__dirname, "..", "client"));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".plist": "application/xml; charset=utf-8",
  ".fnt": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};
const REWRITE = new Set([".html", ".js", ".json"]);
const FROM = "127.0.0.1:8899";
const TO = "127.0.0.1:" + MOCK_PORT;

http
  .createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    const rel = url === "/" ? "/index.html" : url;
    const file = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
    if (!file.startsWith(ROOT)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404, { "content-type": "text/plain" }).end("not found");
        return;
      }
      const ext = path.extname(file).toLowerCase();
      const type = TYPES[ext] || "application/octet-stream";
      if (REWRITE.has(ext)) {
        let txt = buf.toString("utf8").split(FROM).join(TO);
        // J316: WEB_LIKE=1 ⇒ index.html giống bản web thật (build_web.sh:63): WebGL tự chọn + COCOS2D_DEBUG 0
        if (process.env.WEB_LIKE === "1" && /index\.html$/.test(file)) txt = txt.replace(/COCOS2D_DEBUG:\s*\d+/, "COCOS2D_DEBUG: 0").replace(/renderMode:\s*\d+/, "renderMode: 0");
        const out = Buffer.from(txt);
        res.writeHead(200, { "content-type": type, "cache-control": "no-store" }).end(out);
      } else {
        res.writeHead(200, { "content-type": type }).end(buf);
      }
    });
  })
  .listen(PORT, "127.0.0.1", () => {
    console.log("static client " + ROOT + " on http://127.0.0.1:" + PORT + " -> mock " + TO);
  });
