// T14 (J58) — LUẬT CHUNG của bộ cập nhật nóng: LỚP ĐÈ (overlay).
//
// project.manifest phát đi CHỈ chứa các khoá ĐÈ của bản đó = tệp có nội dung KHÁC gói gốc (hoặc gói
// không có). Không chứa toàn bộ gói, nên máy nào (Android/iOS) cũng chỉ tải đúng lớp đè — khoá chỉ có
// trong gói Android (res/BGM/*.mp3) không bao giờ bị đòi tải trên iPhone (404).
//
// Vì sao: trước J58 manifest liệt kê đủ 3.638 khoá của gói Android; client so với manifest TRONG GÓI của
// máy nên trên iPhone 615 khoá (chỉ có ở APK) thành "phải tải" ⇒ 404 ⇒ không bao giờ áp được. Client
// AssetsManager.plan() vì thế chỉ duyệt khoá trong target, và state trong writable chỉ giữ lớp đè.
//
// Vì vậy:
//   1) mỗi bản phát = ĐÚNG lớp đè của nó (make.js tính từ chênh lệch với gói; rollback lấy lớp đè của
//      bản đích trên VPS) — không cần biết "bản trước đã đổi gì", lớp đè mỗi bản tự đủ;
//   2) "lùi bản" = phát bản MỚI có version cao hơn mọi version đã từng phát, lớp đè = lớp đè của bản đích.
//
// Tệp mà bản cập nhật sửa hỏng thì máy KHÔNG tự cứu được (chạy trước/trong bộ nạp code ⇒ app chết
// trước khi AssetsManager kịp chạy): main.js + bộ nạp. Cảnh báo RÕ khi bộ phát hành đụng các tệp này.
const fs = require("fs");
const path = require("path");
const M = require("./manifest");

const BOOT_CRITICAL = ["main.js", "AssetsManager.js", "InitScene.js", "Files.js"];

function bootCritical(keys) {
  return Array.from(keys || []).filter((k) => BOOT_CRITICAL.indexOf(path.posix.basename(String(k))) >= 0);
}

// assets của manifest (object) → Map khoá → {md5, size}. Nhận cả Map.
function asMap(assets) {
  if (assets instanceof Map) return assets;
  const m = new Map();
  for (const k of Object.keys(assets || {})) {
    const a = assets[k] || {};
    m.set(k, { md5: String(a.md5 == null ? "" : a.md5), size: Number(a.size || 0) });
  }
  return m;
}

// Một bản ĐÃ PHÁT HÀNH = một bản cập nhật trên VPS (thư mục release có project.manifest + tệp lớp đè).
function readRelease(dir, name) {
  const p = path.join(dir, "project.manifest");
  if (!fs.existsSync(p)) throw new Error("không thấy " + p + " (cần project.manifest của bản đã phát hành)");
  let json;
  try { json = JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { throw new Error("project.manifest hỏng JSON: " + p); }
  if (!json || typeof json.assets !== "object") throw new Error("project.manifest không có assets: " + p);
  return {
    name: name || String(json.version || path.basename(dir)), version: String(json.version || path.basename(dir)),
    dir: dir, assets: asMap(json.assets), manifest: json, overlay: json.overlay === true,
  };
}

// Ghi bộ cập nhật LỚP ĐÈ: `assets` = manifest đích (chỉ khoá đè), `needed` = khoá phải có tệp trong bộ,
// `contentOf(key)` trả Buffer (hoặc null nếu không có nguồn → báo lỗi rõ, KHÔNG ghi gì).
function write(opts) {
  const { outDir, version, lang, server, assets, needed, contentOf } = opts;
  const bufs = new Map();
  const missing = [];
  for (const key of Array.from(needed || []).sort()) {
    const buf = contentOf(key);
    if (!buf) { missing.push(key); continue; }
    const a = assets.get(key);
    if (a && String(a.md5).toLowerCase() !== M.md5Buffer(buf)) { missing.push(key); continue; }
    bufs.set(key, buf);
  }
  if (missing.length) return { missing: missing, outDir: outDir };
  fs.mkdirSync(outDir, { recursive: true });
  let bytes = 0;
  for (const [key, buf] of bufs) {
    const dest = path.join(outDir, key);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    bytes += buf.length;
  }
  const w = M.writeManifests(outDir, { tree: assets, version: version, server: server, lang: lang, overlay: true });
  return { missing: [], outDir: outDir, keys: w.keys, files: Array.from(bufs.keys()), bytes: bytes };
}

// Khoá mà bộ cập nhật KHÔNG có tệp nào trong thư mục release = manifest hỏng (client sẽ 404) ⇒ bỏ/không
// bao giờ phát. Dùng cho rollback (bộ cũ/J58 cũ có thể liệt kê khoá không phát tệp).
function keysWithFiles(dir, assets) {
  const have = new Set();
  for (const f of M.walkFiles(dir)) {
    if (f.rel === "project.manifest" || f.rel === "version.manifest" || f.rel === "changes.json" || f.rel === ".md5sums") continue;
    have.add(f.rel);
  }
  const out = [];
  for (const key of assets.keys()) if (have.has(key)) out.push(key);
  return out.sort();
}

module.exports = { BOOT_CRITICAL, bootCritical, asMap, readRelease, write, keysWithFiles };
