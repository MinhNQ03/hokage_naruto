// T3q1: static server riêng cho các lượt quét bằng trình duyệt, KHÔNG đụng static server 8080 của
// người dùng và không trỏ vào mock 8899 của người dùng. Phục vụ work/client và viết lại địa chỉ mock
// hard-code trong client (127.0.0.1:8899 -> MOCK_PORT) ngay khi trả file, nên không phải sửa file game.
// usage: node serve_client.js [port=8091] [mockPort=8907]
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.argv[2] || 8091);
const MOCK_PORT = Number(process.argv[3] || process.env.MOCK_PORT || 8907);
const ROOT = path.join(__dirname, "../client");
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
  ".ttf": "font/ttf", ".fnt": "text/plain", ".plist": "text/xml", ".xml": "text/xml",
  ".zip": "application/zip", ".txt": "text/plain; charset=utf-8",
};
const REWRITE = [".js", ".html", ".json"];

http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  if (u.pathname === "/__ping") { res.end("ok"); return; }
  // path traversal guard
  const rel = decodeURIComponent(u.pathname).replace(/^\/+/, "");
  const file = path.resolve(ROOT, rel === "" ? "index.html" : rel);
  if (!file.startsWith(ROOT)) { res.statusCode = 403; res.end("forbidden"); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.statusCode = 404; res.end("not found"); return; }
    const ext = path.extname(file).toLowerCase();
    res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
    if (REWRITE.indexOf(ext) >= 0) {
      fs.readFile(file, "utf8", (e2, txt) => {
        if (e2) { res.statusCode = 500; res.end("read error"); return; }
        res.end(txt.split("127.0.0.1:8899").join("127.0.0.1:" + MOCK_PORT));
      });
      return;
    }
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, "127.0.0.1", () => console.log("client static on http://127.0.0.1:" + PORT + " (mock 127.0.0.1:" + MOCK_PORT + ")"));
