// T14 (J49) — phát CẬP NHẬT NÓNG cho bản native (client/src/AssetsManager.js dùng jsb.AssetsManager).
//
// Dữ liệu nằm NGOÀI git (VPS: HOTFIX_DIR=/var/lib/ninja/hotfix; máy dev: work/hotfix-data):
//   <HOTFIX_DIR>/<lang>/current  -> releases/<version>   (symlink; đổi NGUYÊN TỬ khi phát hành/rollback)
//   <HOTFIX_DIR>/<lang>/releases/<version>/{version.manifest,project.manifest} + các file đã đổi
//   <HOTFIX_DIR>/<lang>/history                          (mỗi dòng một version, cũ → mới; rollback dùng)
// Server chỉ ĐỌC thư mục này; phát hành bằng work/deploy/hotfix.sh (đẩy lên rồi đổi symlink).
//
// Đường dẫn app tải: /static/hotfix/<lang>/version.manifest, /static/hotfix/<lang>/<asset key>
// (asset key trong project.manifest, vd "src/Foo.js" — AssetsManager ghi vào writable/hf_<lang>/).
//
// An toàn đường dẫn: mọi đường dẫn tài nguyên phải nằm TRONG thư mục release đang phát hành
// (realpath), không có đoạn ".."/"."/rỗng/ẩn, không có "\" hay NUL, không tuyệt đối — xem safeAsset().
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(process.env.HOTFIX_DIR || path.join(__dirname, "..", "hotfix-data"));
const LANG_RE = /^[a-z]{2,3}$/;
// Khoá tài nguyên trong manifest: chỉ chữ/số/._-/ và dấu cách, bắt đầu bằng ký tự thường.
const ASSET_RE = /^[A-Za-z0-9_][A-Za-z0-9._/ -]*$/;
const MIME = {
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".manifest": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".plist": "application/xml",
  ".atlas": "text/plain; charset=utf-8",
  ".fnt": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".jsc": "application/octet-stream",
};

// p có nằm trong root (không tính chính root)?
function inside(root, p) {
  const rel = path.relative(root, p);
  return !!rel && rel !== "." && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function langDir(lang) {
  if (!LANG_RE.test(String(lang || ""))) return null;
  return path.join(ROOT, lang);
}

// Thư mục release đang phát hành (giải symlink `current`), null nếu chưa có.
function currentDir(lang) {
  const base = langDir(lang);
  if (!base) return null;
  let baseReal, real;
  try { baseReal = fs.realpathSync(base); } catch (e) { return null; }
  try { real = fs.realpathSync(path.join(baseReal, "current")); } catch (e) { return null; }
  if (!inside(baseReal, real)) return null;
  try { if (!fs.statSync(real).isDirectory()) return null; } catch (e) { return null; }
  return real;
}

function readFile(p) {
  try { return fs.readFileSync(p); } catch (e) { return null; }
}

// manifest đã phát hành: trả {raw, json} hoặc null; json = null khi JSON hỏng (client tự lùi bản gói).
function readManifest(lang, name) {
  if (name !== "version.manifest" && name !== "project.manifest") return null;
  const dir = currentDir(lang);
  if (!dir) return null;
  const raw = readFile(path.join(dir, name));
  if (!raw) return null;
  try { return { raw, json: JSON.parse(raw.toString("utf8")) }; } catch (e) { return { raw, json: null }; }
}

// Khoá tài nguyên của manifest đang phát hành (cache theo thư mục + mtime): CHỈ phát tệp có trong
// manifest — tệp lạ (changes.json, .md5sums, tệp lỡ đẩy lên) không bao giờ ra ngoài.
const keyCache = new Map();
function manifestKeys(lang) {
  const dir = currentDir(lang);
  if (!dir) return null;
  let mtime = 0;
  try { mtime = fs.statSync(path.join(dir, "project.manifest")).mtimeMs; } catch (e) { return null; }
  const hit = keyCache.get(lang);
  if (hit && hit.dir === dir && hit.mtime === mtime) return hit.keys;
  const raw = readFile(path.join(dir, "project.manifest"));
  if (!raw) return null;
  let json;
  try { json = JSON.parse(raw.toString("utf8")); } catch (e) { return null; }
  const keys = new Set(Object.keys((json && json.assets) || {}));
  keyCache.set(lang, { dir, mtime, keys });
  return keys;
}

// Tài nguyên trong release đang phát hành: trả {file, size} hoặc null (KHÔNG bao giờ trả đường ngoài).
function safeAsset(lang, rel) {
  if (typeof rel !== "string" || !rel || rel.length > 512) return null;
  if (rel.indexOf("\\") >= 0 || rel.indexOf("\0") >= 0) return null;
  const segs = rel.split("/");
  for (const s of segs) {
    if (!s || s === "." || s === ".." || s.startsWith(".")) return null;
  }
  if (!ASSET_RE.test(rel)) return null;
  const dir = currentDir(lang);
  if (!dir) return null;
  let real;
  try { real = fs.realpathSync(path.join(dir, rel)); } catch (e) { return null; }
  if (!inside(dir, real)) return null;
  const keys = manifestKeys(lang);
  if (!keys || !keys.has(rel)) return null;
  let st;
  try { st = fs.statSync(real); } catch (e) { return null; }
  if (!st.isFile()) return null;
  return { file: real, size: st.size };
}

// J57: đây là phản hồi HTTP TĨNH (404 tài nguyên cập nhật nóng), không phải lỗi lệnh game ⇒ chỉ dùng
// HTTP status + câu mô tả; KHÔNG trả `err_code` (mã 1 không có dòng LANSTR, client không đọc trường này).
function notFound(res, msg) {
  res.statusCode = 404;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify({ err_msg: msg }));
}

function sendBuffered(req, res, buf, version) {
  res.setHeader("Content-Type", MIME[".manifest"]);
  res.setHeader("Cache-Control", "no-cache, must-revalidate");
  res.setHeader("Content-Length", buf.length);
  if (version) res.setHeader("X-Hotfix-Version", String(version));
  if (req.method === "HEAD") return res.end();
  res.end(buf);
}

function sendFile(req, res, found, rel) {
  const ext = path.extname(rel).toLowerCase();
  res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
  // URL của asset KHÔNG đổi theo version (manifest đổi md5) nên không cho cache cứng.
  res.setHeader("Cache-Control", "no-cache, must-revalidate");
  res.setHeader("Content-Length", found.size);
  if (req.method === "HEAD") return res.end();
  const stream = fs.createReadStream(found.file);
  stream.on("error", () => { try { res.destroy(); } catch (e) { /* đã đóng */ } });
  stream.pipe(res);
}

// Phục vụ mọi request dưới /static/hotfix/. Trả true = đã trả lời (kể cả lỗi), false = không phải route này.
function serve(req, res, pathname) {
  const prefix = "/static/hotfix/";
  if (typeof pathname !== "string" || pathname.indexOf(prefix) !== 0) return false;
  const m = /^\/static\/hotfix\/([^/]+)\/(.+)$/.exec(pathname);
  if (!m) { notFound(res, "Đường dẫn cập nhật nóng không hợp lệ"); return true; }
  const lang = m[1];
  let rel;
  try { rel = decodeURIComponent(m[2]); } catch (e) { notFound(res, "Đường dẫn cập nhật nóng không hợp lệ"); return true; }
  if (!LANG_RE.test(lang)) { notFound(res, "Ngôn ngữ không hợp lệ"); return true; }
  if (rel === "version.manifest" || rel === "project.manifest") {
    const got = readManifest(lang, rel);
    if (!got) { notFound(res, "Chưa phát hành bản cập nhật nóng cho ngôn ngữ này"); return true; }
    if (!got.json) { notFound(res, "Manifest cập nhật nóng bị hỏng"); return true; }
    sendBuffered(req, res, got.raw, got.json.version);
    return true;
  }
  const found = safeAsset(lang, rel);
  if (!found) { notFound(res, "Không có tệp cập nhật này"); return true; }
  sendFile(req, res, found, rel);
  return true;
}

// Bản đang phát hành của mọi ngôn ngữ — log lúc khởi động + dùng cho test/kiểm tay.
function status() {
  const out = { dir: ROOT, langs: {} };
  let names = [];
  try { names = fs.readdirSync(ROOT); } catch (e) { names = []; }
  for (const lang of names.sort()) {
    if (!LANG_RE.test(lang)) continue;
    const manifest = readManifest(lang, "version.manifest");
    out.langs[lang] = {
      dir: currentDir(lang),
      version: manifest && manifest.json ? manifest.json.version : null,
      ok: !!(manifest && manifest.json),
    };
  }
  return out;
}

function logStatus() {
  const st = status();
  const langs = Object.keys(st.langs);
  if (!langs.length) {
    console.log("[hotfix] chưa phát hành bản cập nhật nóng nào (thư mục " + st.dir + ") — app dùng code trong gói");
    return;
  }
  for (const lang of langs) {
    const l = st.langs[lang];
    if (l.ok) console.log("[hotfix] " + lang + " version " + l.version + " ← " + l.dir);
    else if (!l.dir) console.log("[hotfix] " + lang + " chưa phát hành (chưa có thư mục current) ← " + path.join(st.dir, lang));
    else console.log("[hotfix] " + lang + " HỎNG (manifest không đọc được) ← " + l.dir);
  }
  // HOTFIX_VERSION chỉ để kiểm chéo lúc vận hành: version PHÁT ĐI luôn lấy từ manifest thật.
  const want = process.env.HOTFIX_VERSION;
  if (want) {
    const got = st.langs[Object.keys(st.langs)[0]];
    const v = got && got.version;
    if (v && v !== want) console.log("[hotfix] CẢNH BÁO: manifest đang phát hành " + v + " ≠ HOTFIX_VERSION " + want + " (dùng manifest)");
  }
}

module.exports = { ROOT, currentDir, readManifest, manifestKeys, safeAsset, serve, status, logStatus, inside };
