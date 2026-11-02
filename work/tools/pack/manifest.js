#!/usr/bin/env node
// T14 (J49) — ghi project.manifest TRONG GÓI (dùng bởi work/tools/pack/pack.sh).
//
// Manifest trong gói là "local manifest" của jsb.AssetsManager: nó phải mô tả ĐÚNG md5/size của tệp
// engine nạp cho từng khoá ("src/...", "res/..."), nếu không AssetsManager thấy mọi tệp là "đã đổi"
// và tải lại cả gói. Version = version app (PACK_VERSION). Client đọc res/project.manifest.
//
//   node work/tools/pack/manifest.js --root <gốc tài nguyên của gói> --version 1.0.5 --server <host>:8899
//
// Chỉ ghi res/project.manifest (client luôn đọc tệp này, languagePack vn).
const fs = require("fs");
const path = require("path");
const M = require("../hotfix/manifest");

function usage(code) {
  console.log("dùng: node work/tools/pack/manifest.js --root <dir> --version <x.y.z> --server <host:port> [--lang vn]");
  process.exit(code == null ? 2 : code);
}
function die(m) { console.error("LỖI: " + m); process.exit(1); }

const o = { lang: "vn" };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  const val = () => { i += 1; if (i >= argv.length) usage(); return argv[i]; };
  if (a === "--root") o.root = val();
  else if (a === "--version") o.version = val();
  else if (a === "--server") o.server = val();
  else if (a === "--lang") o.lang = val();
  else if (a === "-h" || a === "--help") usage(0);
  else die("tham số lạ: " + a);
}
if (!o.root || !o.version || !o.server) usage();
if (!fs.existsSync(path.join(o.root, "res"))) die("không thấy " + path.join(o.root, "res"));

const files = M.walkFiles(o.root).map((f) => ({ rel: f.rel, md5: M.md5File(f.abs), size: fs.statSync(f.abs).size }));
const tree = M.effectiveTree(files, o.lang);
const dir = path.join(o.root, "res");
const w = M.writeManifests(dir, { tree: tree, version: o.version, server: o.server, lang: o.lang });

// Tự kiểm: mọi khoá phải trỏ tới tệp THẬT trong gói và md5 phải khớp (nếu không, gói mới sẽ làm
// người chơi tải lại toàn bộ).
let missing = 0;
for (const key of tree.keys()) {
  const a = tree.get(key);
  // Thứ tự tìm tệp của engine: res_<lang>/ trước, rồi res_common/, rồi gốc.
  const candidates = [path.join(o.root, "res_" + o.lang, key), path.join(o.root, "res_common", key), path.join(o.root, key)];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found || M.md5File(found) !== a.md5) missing += 1;
}
if (missing) die(missing + " khoá trong manifest không tìm thấy tệp thật/md5 lệch");
console.log("[pack-manifest] " + path.join(dir, "project.manifest") + ": version " + o.version + ", " + w.keys + " khoá, " + (w.bytes / 1024).toFixed(1) + " KB");
