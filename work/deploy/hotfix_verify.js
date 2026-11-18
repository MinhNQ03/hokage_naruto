#!/usr/bin/env node
// T14 (J49) — KIỂM bộ cập nhật nóng TRƯỚC khi đẩy và SAU khi giải nén trên VPS.
//
//   node work/deploy/hotfix_verify.js <thư mục release> [--write-sums]
//
// Kiểm: hai manifest đọc được và CÙNG version; tên thư mục = version; URL trỏ đúng /static/hotfix/<lang>/;
// MỌI tệp có trong thư mục đều nằm trong project.manifest với đúng size + md5 (tệp lạ ⇒ FAIL — chặn
// việc đẩy nhầm tệp riêng tư lên máy chủ phát hành). --write-sums ghi .md5sums để máy VPS kiểm lại.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

function fail(m) { console.error("FAIL: " + m); process.exit(1); }
function md5(abs) {
  const h = crypto.createHash("md5");
  const fd = fs.openSync(abs, "r");
  const b = Buffer.allocUnsafe(1 << 20);
  try { for (;;) { const n = fs.readSync(fd, b, 0, b.length, null); if (!n) break; h.update(b.subarray(0, n)); } }
  finally { fs.closeSync(fd); }
  return h.digest("hex");
}
function walk(root, base, out) {
  for (const ent of fs.readdirSync(root, { withFileTypes: true })) {
    const abs = path.join(root, ent.name);
    const rel = base ? base + "/" + ent.name : ent.name;
    if (ent.isDirectory()) walk(abs, rel, out);
    else if (ent.isFile()) out.push(rel);
  }
  return out;
}

const args = process.argv.slice(2);
const dir = args[0];
const writeSums = args.indexOf("--write-sums") >= 0;
if (!dir) fail("dùng: node hotfix_verify.js <thư mục release> [--write-sums]");
if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) fail("không thấy thư mục " + dir);

const readJson = (name) => {
  const p = path.join(dir, name);
  if (!fs.existsSync(p)) fail("thiếu " + name);
  try { const a = JSON.parse(fs.readFileSync(p, "utf8")); if (!a || typeof a !== "object") fail(name + " không phải object"); return a; }
  catch (e) { fail(name + " hỏng JSON: " + e.message); }
  return null;
};
const vm = readJson("version.manifest");
const pm = readJson("project.manifest");
if (typeof vm.version !== "string" || !/^\d+\.\d+\.\d+(\.\d+)?$/.test(vm.version)) fail("version.manifest.version không hợp lệ: " + vm.version);
if (vm.version !== pm.version) fail("version.manifest (" + vm.version + ") ≠ project.manifest (" + pm.version + ")");
const version = vm.version;
if (path.basename(path.resolve(dir)) !== version) fail("tên thư mục phải = version " + version + " (đang là " + path.basename(path.resolve(dir)) + ")");
const overlay = pm.overlay === true;
if (!pm.assets || typeof pm.assets !== "object") fail("project.manifest không có assets");
// J59: bản "về đúng như gói" = LỚP ĐÈ RỖNG (assets {}, không tệp) để máy xoá hết tệp đè cũ. CHỈ chấp
// nhận khi manifest mang cờ overlay — bộ rỗng của đường phát hành thường là bộ HỎNG (thiếu tệp).
if (!Object.keys(pm.assets).length && !overlay) fail("project.manifest không có assets");
const langM = /\/static\/hotfix\/([a-z]{2,3})\/$/.exec(String(pm.packageUrl || ""));
if (!langM) fail("packageUrl phải có dạng http://<host>/static/hotfix/<lang>/ (đang là " + pm.packageUrl + ")");
// J297 (sự cố 17/11, Android kẹt "Đang load..."): manifest phát ra phải trỏ địa chỉ CLIENT TẢI ĐƯỢC.
// http chỉ chấp nhận host nội bộ (test/máy dev); host công khai BẮT BUỘC https — bản 1.0.7.60 đóng với
// "http://192.206.117.29:8899" (cổng nội bộ, không mở) ⇒ Android không tải được asset, iOS đã có bản
// nóng nên vẫn vào ⇒ tưởng "lỗi Android". Kiểm Ở ĐÂY để mọi đường phát hành (hotfix.sh, rollback,
// rollforward) đều bị chặn trước khi lên VPS.
{
  const u = /^(https?):\/\/([^/]+)\/static\/hotfix\/[a-z]{2,3}\/$/.exec(String(pm.packageUrl || ""));
  if (!u) fail("packageUrl không phải URL tuyệt đối http(s)://<host>/static/hotfix/<lang>/ (đang là " + pm.packageUrl + ")");
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u[2]);
  if (u[1] !== "https" && !local) {
    fail("packageUrl dùng http cho host CÔNG KHAI (" + pm.packageUrl + ") — máy thật sẽ không tải được. " +
      "Đóng lại bằng --server https://<domain> (bài học J297).");
  }
}
for (const k of ["remoteManifestUrl", "remoteVersionUrl"]) {
  if (String(pm[k] || "").indexOf(String(pm.packageUrl)) !== 0) fail(k + " phải nằm dưới packageUrl");
}

// Mọi tệp trong thư mục release phải được manifest mô tả (không đẩy tệp lạ lên máy chủ).
const shipped = walk(dir, "", []).filter((r) => r !== "version.manifest" && r !== "project.manifest" && r !== "changes.json" && r !== ".md5sums");
if (!shipped.length && !overlay) fail("không có tệp tài nguyên nào để phát hành");
// J58: bộ phát của CẬP NHẬT NÓNG là LỚP ĐÈ ⇒ manifest chỉ được liệt kê khoá CÓ TỆP trong bộ (client tải
// đúng các khoá đó; khoá không có tệp = 404 trên máy thật, đúng lỗi chặn iOS của bản trước).
if (pm.overlay === true) {
  const have = new Set(shipped);
  const noFile = Object.keys(pm.assets).filter((k) => !have.has(k)).sort();
  if (noFile.length) fail("manifest lớp đè liệt kê " + noFile.length + " khoá KHÔNG có tệp trong bộ (máy sẽ 404): " + noFile.slice(0, 5).join(", "));
}
const sums = [];
let bytes = 0;
for (const rel of shipped.sort()) {
  const a = pm.assets[rel];
  if (!a) fail("tệp lạ không có trong project.manifest: " + rel);
  const abs = path.join(dir, rel);
  const size = fs.statSync(abs).size;
  if (Number(a.size) !== size) fail(rel + ": size " + size + " ≠ manifest " + a.size);
  const got = md5(abs);
  if (String(a.md5).toLowerCase() !== got) fail(rel + ": md5 " + got + " ≠ manifest " + a.md5);
  sums.push(got + "  ./" + rel);
  bytes += size;
}
if (writeSums) fs.writeFileSync(path.join(dir, ".md5sums"), sums.length ? sums.join("\n") + "\n" : "");
console.log("PASS hotfix " + version + " (" + langM[1] + (overlay ? ", lớp đè" : "") + "): " + shipped.length + " tệp, " + (bytes / 1024).toFixed(1) + " KB, manifest " + Object.keys(pm.assets).length + " khoá" + (overlay && !Object.keys(pm.assets).length ? " (LỚP ĐÈ RỖNG — về đúng như gói)" : ""));
