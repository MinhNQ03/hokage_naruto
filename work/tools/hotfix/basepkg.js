// T14 (J58) — ĐỌC GÓI GỐC ĐÃ PHÁT HÀNH (hoặc thư mục tài nguyên tương đương) cho công cụ cập nhật
// nóng. Dùng cho make.js (tính LỚP ĐÈ = tệp khác gói) và pack/manifest.js (--pkg: tập khoá của gói).
// rollback.js KHÔNG còn dùng (J58: lùi bản chỉ cần lớp đè của bản đích trên VPS, không cần gói gốc).
//
// Gói .apk/.ipa đọc TRỰC TIẾP qua base_pkg.py (không giải nén cả gói): md5 mọi tệp tài nguyên + trích
// đúng một tệp khi cần. Thư mục (assets/ của APK, *.app của IPA, cây dàn dựng của pack.sh) dùng cho test.
const fs = require("fs");
const path = require("path");
const cp = require("child_process");
const M = require("./manifest");

const HERE = __dirname;

function isZip(p) { return /\.(apk|ipa)$/i.test(p); }

// Gói nén: md5 mọi tệp tài nguyên, đọc bằng base_pkg.py.
function pkgTree(pkg) {
  let out;
  try {
    out = cp.execFileSync("python3", ["-I", path.join(HERE, "base_pkg.py"), "md5", pkg], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    throw new Error("không đọc được gói " + pkg + ": " + String((e.stderr || "").toString().trim() || e.message).split("\n")[0]);
  }
  const map = JSON.parse(out.toString("utf8"));
  const files = Object.keys(map).map((rel) => ({ rel: rel, md5: map[rel].md5, size: map[rel].size }));
  return { files: files };
}

function dirRoot(dir) {
  if (fs.existsSync(path.join(dir, "res", "project.manifest"))) return dir;
  if (fs.existsSync(path.join(dir, "assets", "res", "project.manifest"))) return path.join(dir, "assets");
  return dir;
}

function dirTree(root) {
  const files = M.walkFiles(root).map((f) => ({ rel: f.rel, md5: M.md5File(f.abs), size: fs.statSync(f.abs).size, abs: f.abs }));
  return { files: files };
}

function readManifestFromDir(root) {
  const p = path.join(root, "res", "project.manifest");
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return null; }
}

function readManifestFromPkg(pkg, tmpdir) {
  const dest = path.join(tmpdir, "project.manifest");
  try { cp.execFileSync("python3", ["-I", path.join(HERE, "base_pkg.py"), "extract", pkg, "res/project.manifest", dest]); } catch (e) { return null; }
  try { return JSON.parse(fs.readFileSync(dest, "utf8")); } catch (e) { return null; }
}

function extractFromPkg(pkg, rel, dest) {
  cp.execFileSync("python3", ["-I", path.join(HERE, "base_pkg.py"), "extract", pkg, rel, dest]);
}

// Một "nguồn gói" thống nhất: md5 từng tệp + đọc nội dung một khoá (đường dẫn hiệu lực res_<lang> →
// res_common → gốc). `rel` lấy từ effectiveTree (bản ưu tiên), KHÔNG phải khoá manifest.
function open(basePath, tmpdir) {
  const fromPkg = isZip(basePath);
  const root = fromPkg ? null : dirRoot(basePath);
  const tree = fromPkg ? pkgTree(basePath) : dirTree(root);
  const manifest = fromPkg ? readManifestFromPkg(basePath, tmpdir) : readManifestFromDir(root);
  const byKey = new Map();   // khoá manifest → đường dẫn tương đối trong gói
  return {
    basePath: basePath, fromPkg: fromPkg, root: root, files: tree.files, manifest: manifest, byKey: byKey,
    // Nội dung của một khoá hiệu lực; null nếu gói không có tệp đó.
    content(key, rel) {
      const r = rel || byKey.get(key);
      if (!r) return null;
      if (!fromPkg) {
        const abs = path.join(root, r);
        return fs.existsSync(abs) ? fs.readFileSync(abs) : null;
      }
      const dest = path.join(tmpdir, "x-" + M.md5Buffer(Buffer.from(r, "utf8")));
      try { extractFromPkg(basePath, r, dest); } catch (e) { return null; }
      try { return fs.readFileSync(dest); } finally { try { fs.unlinkSync(dest); } catch (e) { /* đã xoá */ } }
    },
  };
}

module.exports = { isZip, pkgTree, dirRoot, dirTree, readManifestFromDir, readManifestFromPkg, extractFromPkg, open };
