#!/usr/bin/env node
// T14 (J49/J52) — ghi project.manifest TRONG GÓI (dùng bởi work/tools/pack/pack.sh).
//
// Manifest trong gói là "local manifest" của bộ cập nhật (client/src/AssetsManager.js): nó phải mô tả
// ĐÚNG md5/size của tệp engine nạp cho từng khoá ("src/...", "res/..."), nếu không client thấy mọi tệp
// là "đã đổi" và tải lại cả gói. Version = version app (PACK_VERSION). Client đọc res/project.manifest.
//
//   node work/tools/pack/manifest.js --root <gốc tài nguyên của gói> --version 1.0.5 --server <host>:8899
//   node work/tools/pack/manifest.js --pkg <gói mẫu.apk> --root <thư mục dàn dựng assets/> --version ... --server ...
//
// Vì sao có --pkg (J52): pack.sh APK chỉ dàn dựng phần ĐÈ LÊN gói mẫu (main.js, src, res_*/src, ảnh đã
// sửa, logo), còn toàn bộ res/** vẫn nằm trong gói mẫu. Nếu chỉ quét thư mục dàn dựng, manifest thiếu
// ~3.100 khoá (đo thật: 506 khoá so với 3.638 khoá của gói) ⇒ client coi các tệp đó "không có trong
// manifest". Với --pkg, tập khoá = mọi tệp tài nguyên CỦA GÓI MẪU (trừ src/ vì pack.sh xoá rồi chép
// lại) ĐÈ bởi tệp trong --root — đúng bằng nội dung gói cuối, nên make.js --base gói đó thấy 0 tệp đổi.
const fs = require("fs");
const path = require("path");
const M = require("../hotfix/manifest");
const B = require("../hotfix/basepkg");

function usage(code) {
  console.log("dùng: node work/tools/pack/manifest.js (--root <dir> | --pkg <apk|ipa> --root <dir>) --version <x.y.z> --server <host:port> [--lang vn]");
  process.exit(code == null ? 2 : code);
}
function die(m) { console.error("LỖI: " + m); process.exit(1); }

const o = { lang: "vn" };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  const val = () => { i += 1; if (i >= argv.length) usage(); return argv[i]; };
  if (a === "--root") o.root = val();
  else if (a === "--pkg") o.pkg = val();
  else if (a === "--version") o.version = val();
  else if (a === "--server") o.server = val();
  else if (a === "--lang") o.lang = val();
  else if (a === "-h" || a === "--help") usage(0);
  else die("tham số lạ: " + a);
}
if (!o.root || !o.version || !o.server) usage();
if (!fs.existsSync(path.join(o.root, "res"))) die("không thấy " + path.join(o.root, "res"));

const overlay = M.walkFiles(o.root).map((f) => ({ rel: f.rel, md5: M.md5File(f.abs), size: fs.statSync(f.abs).size }));
let files = overlay;
if (o.pkg) {
  if (!fs.existsSync(o.pkg)) die("không thấy gói mẫu: " + o.pkg);
  const overlayRels = new Set(overlay.map((f) => f.rel));
  // src/ của gói mẫu bị pack.sh xoá rồi chép lại từ code hiện tại ⇒ chỉ dùng bản trong --root.
  const fromPkg = B.pkgTree(o.pkg).files.filter((f) => !overlayRels.has(f.rel) && f.rel.indexOf("src/") !== 0);
  files = fromPkg.concat(overlay);
  console.log("[pack-manifest] gói mẫu " + path.basename(o.pkg) + ": " + fromPkg.length + " tệp, đè " + overlay.length + " tệp");
}

const tree = M.effectiveTree(files, o.lang);
const dir = path.join(o.root, "res");
const w = M.writeManifests(dir, { tree: tree, version: o.version, server: o.server, lang: o.lang });

// Tự kiểm: mọi khoá phải có tệp THẬT (bản ưu tiên) và md5 khớp từng byte đã tính.
const byRel = new Map(files.map((f) => [f.rel, f]));
let missing = 0;
for (const [key, a] of tree) {
  const entry = byRel.get(a.rel);
  if (!entry || entry.md5 !== a.md5 || entry.size !== a.size) missing += 1;
}
if (missing) die(missing + " khoá trong manifest không trỏ đúng tệp thật/md5 lệch (bản ưu tiên)");
console.log("[pack-manifest] " + path.join(dir, "project.manifest") + ": version " + o.version + ", " + w.keys + " khoá, " + (w.bytes / 1024).toFixed(1) + " KB");
