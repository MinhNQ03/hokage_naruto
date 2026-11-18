// T14 (J49) — dựng project.manifest / version.manifest cho CẬP NHẬT NÓNG (jsb.AssetsManager).
//
// KHOÁ của manifest = đường dẫn app yêu cầu, đồng thời = đường dẫn tương đối trong
// writable/res_<lang>/ mà AssetsManager ghi vào. Vì client/main.js đặt writable/res_<lang>/ LÊN ĐẦU
// search path, khoá "src/Foo.js" trong manifest đè mọi bản trong gói:
//   writable/hf_vn/src/Foo.js   →  res_vn/src/Foo.js  →  res_common/src/Foo.js  →  src/Foo.js
//   writable/hf_vn/res/a.png    →  res_vn/res/a.png   →  res_common/res/a.png   →  res/a.png
// Vì vậy md5 của khoá phải là md5 của tệp engine THẬT SỰ nạp (bản ưu tiên cao nhất), không phải bản
// trong src/ của gói. Cùng một hàm dùng cho make.js (so sánh + manifest hotfix) và pack.sh (manifest
// trong gói, để AssetsManager so đúng: chỉ tải tệp đã đổi).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const LANG_RE = /^[a-z]{2,3}$/;

function md5File(abs) {
  const h = crypto.createHash("md5");
  const fd = fs.openSync(abs, "r");
  const buf = Buffer.allocUnsafe(1 << 20);
  try {
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (!n) break;
      h.update(buf.subarray(0, n));
    }
  } finally { fs.closeSync(fd); }
  return h.digest("hex");
}

function md5Buffer(buf) { return crypto.createHash("md5").update(buf).digest("hex"); }

function walkFiles(root, relBase) {
  const out = [];
  const base = relBase || "";
  let ents;
  try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch (e) { return out; }
  for (const ent of ents) {
    const abs = path.join(root, ent.name);
    const rel = base ? base + "/" + ent.name : ent.name;
    if (ent.isDirectory()) out.push(...walkFiles(abs, rel));
    else if (ent.isFile()) out.push({ rel, abs });
  }
  return out;
}

// Bỏ tiền tố thư mục ngôn ngữ: res_vn/... , res_common/... → ... ; res_<lang khác> → null (bỏ).
// Ưu tiên: res_<lang> (0) > res_common (1) > gốc (2).
function splitPrefix(rel, lang) {
  const m = /^(res_[a-z]{2,3})\/(.+)$/.exec(rel);
  if (!m) return { key: rel, rank: 2 };
  if (m[1] === "res_" + lang) return { key: m[2], rank: 0 };
  if (m[1] === "res_common") return { key: m[2], rank: 1 };
  return null;
}

function isAssetKey(key) {
  if (!key) return false;
  if (key === "main.js" || key.endsWith("project.manifest") || key.endsWith("version.manifest")) return false;
  if (key.startsWith("res/")) return true;
  if (key.startsWith("src/")) return true;
  return false;
}

// files: [{rel, md5, size}] — rel tính từ gốc tài nguyên. Trả Map key → {md5, size, rank, rel}.
function effectiveTree(files, lang) {
  if (!LANG_RE.test(String(lang || ""))) throw new Error("ngôn ngữ không hợp lệ: " + lang);
  const out = new Map();
  for (const f of files) {
    const sp = splitPrefix(f.rel, lang);
    if (!sp || !isAssetKey(sp.key)) continue;
    const prev = out.get(sp.key);
    if (!prev || sp.rank < prev.rank) out.set(sp.key, { md5: f.md5, size: f.size, rank: sp.rank, rel: f.rel });
  }
  return out;
}

function treeFromDir(root, lang) {
  const files = walkFiles(root).map((f) => ({ rel: f.rel, md5: md5File(f.abs), size: fs.statSync(f.abs).size }));
  return effectiveTree(files, lang);
}

function versionParts(v) {
  return String(v == null ? "" : v).split(".").map((x) => {
    const n = parseInt(x, 10);
    return isNaN(n) ? 0 : n;
  });
}

// So sánh version kiểu số chấm (thiếu phần = 0) — GIỐNG client/src/AssetsManager.js HotfixVersion.compare.
function compareVersion(a, b) {
  const pa = versionParts(a), pb = versionParts(b);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i += 1) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function appPart(v) { return versionParts(v).slice(0, 3).join("."); }

function assetsObject(tree) {
  const out = {};
  for (const key of Array.from(tree.keys()).sort()) {
    const a = tree.get(key);
    out[key] = { size: a.size, md5: a.md5 };
  }
  return out;
}

// URL phát hotfix. J297: manifest PHẢI trỏ ra địa chỉ CÔNG KHAI mà client tải được — 17/11 bản
// 1.0.7.60 đóng bằng `--server 192.206.117.29:8899` ⇒ packageUrl = "http://192.206.117.29:8899/..."
// (cổng 8899 không mở ra Internet) ⇒ Android kẹt "Đang load..." + "Có lỗi khi hiển thị dữ liệu" trong
// khi iOS đã có sẵn bản nóng nên không phải tải.
//   · server có scheme (https://…)  → dùng đúng scheme đó;
//   · không có scheme + host CÔNG KHAI → mặc định **https**;
//   · host nội bộ (localhost/127./10./192.168./172.16-31.) → http (test trên máy dev).
function isLocalHost(h) {
  return /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(String(h || ""));
}
function urls(server, lang) {
  const raw = String(server || "").trim();
  if (!raw) throw new Error("thiếu địa chỉ máy chủ phát hotfix (--server / NINJA_SERVER)");
  const m = /^(https?):\/\//i.exec(raw);
  const host = raw.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (!host) throw new Error("thiếu host phát hotfix trong '" + raw + "'");
  const scheme = m ? m[1].toLowerCase() : (isLocalHost(host) ? "http" : "https");
  const root = scheme + "://" + host + "/static/hotfix/" + lang + "/";
  return { packageUrl: root, remoteManifestUrl: root + "project.manifest", remoteVersionUrl: root + "version.manifest" };
}

// Ghi cặp manifest (không ghi asset). `tree` = Map key → {md5,size}. `overlay: true` = manifest phát đi
// của CẬP NHẬT NÓNG: assets CHỈ chứa lớp đè (tệp khác gói gốc), không phải toàn bộ gói (J58). Manifest
// trong gói (pack/manifest.js) KHÔNG đặt cờ này — nó mô tả đủ mọi tệp của gói.
function writeManifests(dir, opts) {
  const { tree, version, server, lang, overlay } = opts;
  if (!version) throw new Error("thiếu version");
  const u = urls(server, lang);
  const assets = assetsObject(tree);
  const project = Object.assign({}, u, { version: version, assets: assets, searchPaths: [] });
  if (overlay) project.overlay = true;
  const versionOnly = Object.assign({}, u, { version: version });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "project.manifest"), JSON.stringify(project));
  fs.writeFileSync(path.join(dir, "version.manifest"), JSON.stringify(versionOnly));
  return { assets: assets, keys: Object.keys(assets).length, bytes: JSON.stringify(project).length };
}

module.exports = {
  LANG_RE, md5File, md5Buffer, walkFiles, splitPrefix, isAssetKey, effectiveTree, treeFromDir,
  versionParts, compareVersion, appPart, assetsObject, urls, writeManifests,
};
