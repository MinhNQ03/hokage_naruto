// Cổng gộp để người chơi ở MẠNG KHÁC thử bản web qua một tunnel (cloudflared quick tunnel): một cổng duy nhất
// phục vụ work/client và chuyển tiếp /auth, /static, WebSocket sang mock của người dùng. Client hard-code
// 127.0.0.1:8899 (main.js, Game.js) và mock trả `serverip: "127.0.0.1:<port>"`, nên mọi file JS/HTML/JSON đi
// qua đây được viết lại sang địa chỉ người chơi đang mở (Host + X-Forwarded-Proto) — không sửa file game.
// Admin console KHÔNG đi qua đây (vẫn chỉ 127.0.0.1:8890).
// usage: node tunnel_gateway.js [port=8085] [mockPort=8899]
const http = require("http");
const net = require("net");
const fs = require("fs");
const zlib = require("zlib");
const path = require("path");

const PORT = Number(process.argv[2] || 8085);
const MOCK_PORT = Number(process.argv[3] || 8899);
const MOCK = "127.0.0.1:" + MOCK_PORT;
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

// Địa chỉ người chơi thấy: Host của request, https/wss khi đi qua tunnel (cloudflared gửi X-Forwarded-Proto).
function publicAddr(req) {
  const https = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
  return { host: req.headers.host, http: https ? "https://" : "http://", ws: https ? "wss://" : "ws://" };
}
function rewrite(text, a) {
  return text
    .split("ws://" + MOCK).join(a.ws + a.host)
    .split("http://" + MOCK).join(a.http + a.host)
    // Netty.js dựng `"ws://" + serverip` và `'http://' + host + '/auth'`: đổi scheme theo trang đang mở.
    .split('"ws://" + this._svr.serverip').join('"' + a.ws + '" + this._svr.serverip')
    .split("'http://' + host + '/auth").join("'" + a.http + "' + host + '/auth")
    // ServerInfo.js tự ghép `data.host + ":" + data.port + "/rpc"` từ danh sách server (127.0.0.1 / 8899),
    // không dùng `serverip` của mock: trỏ về chính địa chỉ người chơi đang mở.
    .split('this.serverip = data.host + ":" + data.port + "/rpc?sid=" + data.id;').join('this.serverip = "' + a.host + '/rpc?sid=" + data.id;')
    .split('this.serverip = data.host + ":" + data.port + "/rpc";').join('this.serverip = "' + a.host + '/rpc";')
    .split(MOCK).join(a.host);
}

function proxyHttp(req, res) {
  const a = publicAddr(req);
  const up = http.request({ host: "127.0.0.1", port: MOCK_PORT, path: req.url, method: req.method,
    headers: Object.assign({}, req.headers, { host: MOCK }) }, (r) => {
    const chunks = [];
    r.on("data", (c) => chunks.push(c));
    r.on("end", () => {
      let body = Buffer.concat(chunks);
      const type = String(r.headers["content-type"] || "");
      if (/json|javascript|text/.test(type)) body = Buffer.from(rewrite(body.toString("utf8"), a));
      const headers = Object.assign({}, r.headers, { "content-length": body.length });
      delete headers["transfer-encoding"];
      res.writeHead(r.statusCode, headers);
      res.end(body);
    });
  });
  up.on("error", () => { res.statusCode = 502; res.end("mock không chạy"); });
  req.pipe(up);
}

function serveFile(req, res) {
  const u = new URL(req.url, "http://localhost");
  const rel = decodeURIComponent(u.pathname).replace(/^\/+/, "");
  const file = path.resolve(ROOT, rel === "" ? "index.html" : rel);
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.statusCode = 403; res.end("forbidden"); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.statusCode = 404; res.end("not found"); return; }
    const ext = path.extname(file).toLowerCase();
    res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
    // Qua tunnel mỗi file là một vòng điện thoại → Cloudflare → máy này, và client tải ~500 file JS riêng
    // lẻ: cho trình duyệt nhớ (ảnh/âm thanh 1 ngày, code 10 phút để bản sửa mới vẫn tới sớm; index.html luôn
    // hỏi lại) và nén gzip file chữ.
    res.setHeader("Cache-Control", rel === "" || ext === ".html" ? "no-cache" : REWRITE.includes(ext) ? "max-age=600" : "max-age=86400");
    const gzip = /\bgzip\b/.test(String(req.headers["accept-encoding"] || "")) && /^(text|application\/(javascript|json))/.test(MIME[ext] || "");
    if (!REWRITE.includes(ext)) {
      if (!gzip) { res.setHeader("Content-Length", st.size); fs.createReadStream(file).pipe(res); return; }
      res.setHeader("Content-Encoding", "gzip");
      fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res);
      return;
    }
    fs.readFile(file, "utf8", (e, text) => {
      if (e) { res.statusCode = 500; res.end(); return; }
      const body = Buffer.from(rewrite(text, publicAddr(req)));
      if (!gzip) { res.end(body); return; }
      res.setHeader("Content-Encoding", "gzip");
      res.end(zlib.gzipSync(body));
    });
  });
}

const server = http.createServer((req, res) => {
  const p = new URL(req.url, "http://localhost").pathname;
  if (p === "/__ping") { res.end("ok"); return; }
  if (p === "/auth" || p.startsWith("/static/")) return proxyHttp(req, res);
  serveFile(req, res);
});

// WebSocket (client mở ws://<serverip> không có path): nối thẳng TCP sang mock, gửi lại request đầu.
server.on("upgrade", (req, sock, head) => {
  const up = net.connect(MOCK_PORT, "127.0.0.1", () => {
    let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const k = req.rawHeaders[i];
      raw += `${k}: ${k.toLowerCase() === "host" ? MOCK : req.rawHeaders[i + 1]}\r\n`;
    }
    up.write(raw + "\r\n");
    if (head && head.length) up.write(head);
    sock.pipe(up).pipe(sock);
  });
  up.on("error", () => sock.destroy());
  sock.on("error", () => up.destroy());
});

server.listen(PORT, "127.0.0.1", () => console.log(`tunnel gateway http://127.0.0.1:${PORT} -> mock ${MOCK}`));
