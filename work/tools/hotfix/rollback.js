#!/usr/bin/env node
// T14 (J58) — LÙI BẢN = ROLL-FORWARD theo LỚP ĐÈ: sinh một bản cập nhật MỚI có version CAO HƠN mọi
// version đã từng phát, LỚP ĐÈ = đúng lớp đè của bản đích V, tệp lấy từ bộ V trên VPS. Không đổi symlink
// về bản cũ, KHÔNG cần gói gốc (lớp đè mỗi bản đã đủ).
//
//   node work/tools/hotfix/rollback.js --from <dir> --to 1.0.5.1 [--server host:port]
//   node work/tools/hotfix/rollback.js --from <dir> --to pkg       # J59: về ĐÚNG NHƯ GÓI
//   (hotfix.sh --rollback tải <dir>/releases/<version>/ từ VPS rồi gọi script này)
//
// J59: đích đặc biệt `pkg` = bản MỚI có LỚP ĐÈ RỖNG (assets {}, không tệp). Máy nhận bản này xoá hết
// tệp đè cũ rồi chạy code trong gói. Dùng khi bản cập nhật ĐẦU TIÊN hỏng: chưa có bản đích nào trong
// history để lùi về, nên "bản trước" duy nhất còn đúng là gói đã cài.
//
// Vì sao ROLL-FORWARD: client `AssetsManager.js` chỉ tải khi version server MỚI HƠN version trong máy
// ("không để bản cũ đè code mới hơn"). Trỏ symlink về bản cũ ⇒ máy đã nhận bản mới KHÔNG cập nhật gì.
// Vì sao không cần gói gốc: client chỉ duyệt khoá trong manifest phát đi (= lớp đè) và xoá tệp đè khi
// khoá rời lớp đè, nên bộ "về V" = đúng lớp đè của V là đủ cho MỌI trạng thái máy.
//
// <dir>/history (nếu có) + <dir>/releases/* dùng để biết "mọi version đã từng phát".
// In ra STDOUT đúng một dòng: thư mục bộ cập nhật vừa dựng (hotfix.sh đọc để đẩy lên).
const fs = require("fs");
const path = require("path");
const M = require("./manifest");
const R = require("./rollforward");

const HERE = __dirname;
const REPO = path.join(HERE, "../../..");

function usage(code) {
  console.error("dùng: node work/tools/hotfix/rollback.js --from <dir có releases/> --to <version đích|pkg>"
    + " [--version <version mới>] [--server host:port] [--out <dir>] [--lang vn]");
  process.exit(code == null ? 2 : code);
}
function die(msg) { console.error("LỖI: " + msg); process.exit(1); }
// Tiến trình/giải thích ra stderr; stdout chỉ dành cho đường dẫn bộ vừa dựng.
function log(msg) { console.error("[rollback] " + msg); }

function parseArgs(argv) {
  const o = { lang: "vn", out: path.join(REPO, "work/hotfix-out") };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const val = () => { i += 1; if (i >= argv.length) usage(); return argv[i]; };
    if (a === "--from") o.from = val();
    else if (a === "--to") o.to = val();
    else if (a === "--version") o.version = val();
    else if (a === "--server") o.server = val();
    else if (a === "--out") o.out = val();
    else if (a === "--lang") o.lang = val();
    else if (a === "-h" || a === "--help") usage(0);
    else die("tham số lạ: " + a + " (J58: --base không còn cần — lớp đè mỗi bản đã đủ)");
  }
  return o;
}

function uniq(list) { return Array.from(new Set(list.filter(Boolean))); }
function maxVersion(list) {
  return list.reduce((a, b) => (M.compareVersion(a, b) >= 0 ? a : b), "0");
}
// Bản kế tiếp của version cao nhất đã từng phát: 1.0.5 → 1.0.5.1 · 1.0.5.7 → 1.0.5.8.
function bump(v) {
  const p = M.versionParts(v);
  if (p.length < 4) p.push(1); else p[p.length - 1] += 1;
  return p.join(".");
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!M.LANG_RE.test(o.lang)) die("--lang không hợp lệ");
  if (!o.from) usage();
  if (!o.to) die("thiếu --to <version đích|pkg> (bản muốn quay về)");
  const toPkg = o.to === "pkg";

  const fromDir = path.resolve(o.from);
  const relRoot = path.join(fromDir, "releases");
  if (!fs.existsSync(relRoot)) die("không thấy " + relRoot + " — cần <from>/releases/<version>/project.manifest của các bản trên VPS");

  // ---- các bản đã từng phát
  const vers = fs.readdirSync(relRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(relRoot, e.name, "project.manifest")))
    .map((e) => e.name);
  if (!vers.length) die("không có bản nào trong " + relRoot + " — không biết máy đang ở đâu để tính version mới");
  const releases = vers.map((v) => {
    const st = R.readRelease(path.join(relRoot, v));
    if (path.basename(st.dir) !== st.version) {
      die("thư mục release " + path.basename(st.dir) + " ghi version " + st.version + " — VPS có bản hỏng, dừng lại");
    }
    return st;
  });
  const target = toPkg ? null : releases.find((s) => s.version === o.to);
  if (!toPkg && !target) die("không có bản " + o.to + " trên VPS (đang có: " + releases.map((s) => s.version).join(", ") + ")");
  const targetDir = target ? path.join(relRoot, target.version) : null;

  let history = [];
  const histPath = path.join(fromDir, "history");
  if (fs.existsSync(histPath)) history = fs.readFileSync(histPath, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);

  // ---- version mới: CAO HƠN mọi version đã từng phát (history + releases) — client chỉ nhận bản mới hơn
  const known = uniq(releases.map((s) => s.version).concat(history));
  const top = maxVersion(known);
  const newVersion = o.version || bump(top);
  if (!/^\d+\.\d+\.\d+(\.\d+)?$/.test(newVersion)) die("--version phải dạng x.y.z hoặc x.y.z.n");
  if (M.compareVersion(newVersion, top) <= 0) die("version mới " + newVersion + " phải LỚN HƠN mọi version đã phát (cao nhất đang là " + top + ")");
  const appVersion = target ? target.version : top;
  if (M.appPart(newVersion) !== M.appPart(appVersion)) {
    die("version mới " + newVersion + " phải cùng bản app với " + (toPkg ? "gói (" + appVersion + ")" : "bản đích " + appVersion));
  }

  // ---- LỚP ĐÈ của bản đích = các khoá CÓ TỆP trong thư mục release V (bản cũ J58 trước đây liệt kê cả
  // khoá không phát tệp ⇒ bỏ, không mang sang bản mới vì client sẽ 404). Đích `pkg` (J59) = LỚP ĐÈ RỖNG:
  // không khoá, không tệp — máy nhận sẽ xoá hết tệp đè và chạy code trong gói.
  const keys = target ? R.keysWithFiles(targetDir, target.assets) : [];
  const noFile = target ? Array.from(target.assets.keys()).filter((k) => keys.indexOf(k) < 0) : [];
  if (noFile.length) log("CẢNH BÁO: bản đích " + target.version + " liệt kê " + noFile.length + " khoá KHÔNG có tệp trên VPS — bỏ khỏi lớp đè: " + noFile.join(", "));
  const assets = new Map();
  const content = new Map();
  for (const key of keys) {
    const abs = path.join(targetDir, key);
    const buf = fs.readFileSync(abs);
    assets.set(key, { md5: M.md5Buffer(buf), size: buf.length });
    content.set(key, buf);
  }
  if (!assets.size && !toPkg) die("bản đích " + target.version + " không có tệp lớp đè nào trên VPS — không dựng được bản lùi");

  if (toPkg) {
    log("phát hành bản MỚI " + newVersion + " nội dung = ĐÚNG NHƯ GÓI (overlay rỗng, không tệp) — máy xoá hết tệp đè cũ");
  } else {
    log("phát hành bản MỚI " + newVersion + " nội dung = " + target.version + " (roll-forward; client KHÔNG nhận bản cũ hơn)");
    log("lớp đè của bản đích: " + assets.size + " khoá lấy từ bộ " + target.version + " trên VPS");
  }
  for (const [key, a] of Array.from(assets.entries()).sort()) log("  ~ " + key + "  " + a.md5.slice(0, 8) + "  " + a.size + " B");

  const serverFrom = target ? target.manifest
    : releases.find((s) => s.version === maxVersion(releases.map((x) => x.version))).manifest;
  const server = o.server
    // J297: giữ scheme của bản đích (https://…), không cắt thành host trần.
    || (serverFrom.packageUrl ? (/^(https?:\/\/[^/]+)/i.exec(String(serverFrom.packageUrl)) || [])[1] || null : null);
  if (!server) die("không suy ra được địa chỉ máy chủ từ manifest bản đích — truyền --server <host:port>");

  const outDir = path.join(o.out, o.lang, newVersion);
  const w = R.write({
    outDir: outDir, version: newVersion, lang: o.lang, server: server,
    assets: assets, needed: keys, contentOf: (key) => content.get(key) || null,
  });
  if (w.missing.length) die("không dựng được nội dung cho: " + w.missing.join(", ") + " (bản đích thiếu tệp trên VPS) — KHÔNG đổi gì trên VPS");
  const boot = R.bootCritical(keys);
  const summary = {
    lang: o.lang, mode: toPkg ? "rollback-pkg" : "rollback-roll-forward", overlay: true, version: newVersion,
    target: toPkg ? "pkg" : target.version,
    from: fromDir, server: server, generatedAt: new Date().toISOString(), keys: w.keys,
    history: history, knownVersions: known, droppedKeysWithoutFile: noFile,
    changedCount: keys.length, changedBytes: w.bytes, bootCritical: boot,
    changed: keys.map((k) => ({ key: k, md5: assets.get(k).md5, size: assets.get(k).size })),
    emptyOverlay: toPkg === true,
  };
  fs.writeFileSync(path.join(outDir, "changes.json"), JSON.stringify(summary, null, 2) + "\n");
  log("đã ghi " + outDir + " (" + w.files.length + " tệp, " + (w.bytes / 1024).toFixed(1) + " KB, manifest " + w.keys + " khoá)");
  if (boot.length) {
    log("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
    log("CẢNH BÁO: bản này sửa tệp KHỞI ĐỘNG: " + boot.join(", "));
    log("Nếu hỏng, app chết TRƯỚC khi AssetsManager chạy ⇒ máy đã nhận KHÔNG tự cứu được nữa.");
    log("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
  }
  process.stdout.write(outDir + "\n");
}

main();
