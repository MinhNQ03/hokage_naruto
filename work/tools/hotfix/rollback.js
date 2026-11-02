#!/usr/bin/env node
// T14 (J49b) — LÙI BẢN = ROLL-FORWARD: sinh một bản cập nhật MỚI có version CAO HƠN mọi version đã
// từng phát, nội dung ĐÚNG BẰNG bản đích V. Không đổi symlink về bản cũ nữa.
//
//   node work/tools/hotfix/rollback.js --from <dir> --to 1.0.5.1 --base dist/hokage-naruto-1.0.5.apk
//   (hotfix.sh --rollback tải <dir>/releases/<version>/project.manifest từ VPS rồi gọi script này)
//
// Vì sao ROLL-FORWARD: client `AssetsManager.js` `checkNet` chỉ tải khi version server MỚI HƠN version
// trong máy ("không để bản cũ đè code mới hơn"). Trỏ symlink về bản cũ ⇒ máy đã nhận bản mới KHÔNG
// cập nhật gì (vẫn giữ bản hỏng), và bộ của bản cũ cũng không chứa tệp mà bản sau đã đổi ⇒ tải về 404.
// Nên bản "lùi" phải là một BẢN MỚI: version tăng, manifest = manifest của V (chỉ đổi version), tệp
// phát đi = mọi khoá mà máy ở BẤT KỲ bản đã phát nào cần tải để về V (nội dung lấy từ bộ V, hoặc từ
// gói gốc khi V trùng gói ở khoá đó).
//
// <dir>/history (nếu có) + <dir>/releases/* dùng để biết "mọi version đã từng phát".
// In ra STDOUT đúng một dòng: thư mục bộ cập nhật vừa dựng (hotfix.sh đọc để đẩy lên).
const fs = require("fs");
const path = require("path");
const os = require("os");
const M = require("./manifest");
const B = require("./basepkg");
const R = require("./rollforward");

const HERE = __dirname;
const REPO = path.join(HERE, "../../..");

function usage(code) {
  console.error("dùng: node work/tools/hotfix/rollback.js --from <dir có releases/> --to <version đích>"
    + " [--version <version mới>] [--base <apk|ipa|dir>] [--server host:port] [--out <dir>] [--lang vn]");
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
    else if (a === "--base") o.base = val();
    else if (a === "--server") o.server = val();
    else if (a === "--out") o.out = val();
    else if (a === "--lang") o.lang = val();
    else if (a === "-h" || a === "--help") usage(0);
    else die("tham số lạ: " + a);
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
// Tệp tài nguyên thật trong một thư mục release (bỏ manifest/changes/.md5sums).
function assetFiles(dir) {
  return M.walkFiles(dir).map((f) => f.rel)
    .filter((r) => r !== "project.manifest" && r !== "version.manifest" && r !== "changes.json" && r !== ".md5sums");
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!M.LANG_RE.test(o.lang)) die("--lang không hợp lệ");
  if (!o.from) usage();
  if (!o.to) die("thiếu --to <version đích> (bản muốn quay về)");

  const fromDir = path.resolve(o.from);
  const relRoot = path.join(fromDir, "releases");
  if (!fs.existsSync(relRoot)) die("không thấy " + relRoot + " — cần <from>/releases/<version>/project.manifest của các bản trên VPS");

  // ---- các bản đã từng phát (mỗi bản = một trạng thái máy có thể có)
  const vers = fs.readdirSync(relRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(relRoot, e.name, "project.manifest")))
    .map((e) => e.name);
  if (!vers.length) die("không có bản nào trong " + relRoot + " — không biết máy đang ở đâu để tính tệp cần phát");
  const releases = vers.map((v) => {
    const st = R.readRelease(path.join(relRoot, v));
    if (path.basename(st.dir) !== st.version) {
      die("thư mục release " + path.basename(st.dir) + " ghi version " + st.version + " — VPS có bản hỏng, dừng lại");
    }
    return st;
  });
  const target = releases.find((s) => s.version === o.to);
  if (!target) die("không có bản " + o.to + " trên VPS (đang có: " + releases.map((s) => s.version).join(", ") + ")");
  const targetDir = path.join(relRoot, target.version);
  const targetFiles = new Set(assetFiles(targetDir));

  let history = [];
  const histPath = path.join(fromDir, "history");
  if (fs.existsSync(histPath)) history = fs.readFileSync(histPath, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);

  // ---- version mới: CAO HƠN mọi version đã từng phát (history + releases) — client chỉ nhận bản mới hơn
  const known = uniq(releases.map((s) => s.version).concat(history));
  const top = maxVersion(known);
  const newVersion = o.version || bump(top);
  if (!/^\d+\.\d+\.\d+(\.\d+)?$/.test(newVersion)) die("--version phải dạng x.y.z hoặc x.y.z.n");
  if (M.compareVersion(newVersion, top) <= 0) die("version mới " + newVersion + " phải LỚN HƠN mọi version đã phát (cao nhất đang là " + top + ")");
  if (M.appPart(newVersion) !== M.appPart(target.version)) die("version mới " + newVersion + " phải cùng bản app với bản đích " + target.version);

  // ---- gói gốc: cần khi bản đích TRÙNG GÓI ở một khoá mà máy ở bản khác đã đổi (khi đó bộ V không có tệp)
  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), "hotfix-rollback-"));
  const cleanup = () => { try { fs.rmSync(tmpdir, { recursive: true, force: true }); } catch (e) { /* bỏ */ } };
  process.on("exit", cleanup);   // die() = process.exit ⇒ finally không chạy, vẫn phải dọn thư mục tạm
  try {
    let pkg = null, pkgTree = null;
    if (o.base) {
      if (!fs.existsSync(o.base)) die("không thấy gói gốc: " + o.base);
      pkg = B.open(o.base, tmpdir);
      if (!pkg.manifest || typeof pkg.manifest.version !== "string") die("gói gốc không có res/project.manifest — không biết version gói");
      if (M.appPart(pkg.manifest.version) !== M.appPart(target.version)) die("gói " + pkg.manifest.version + " khác bản app " + M.appPart(target.version));
      pkgTree = M.effectiveTree(pkg.files, o.lang);
      for (const [key, a] of pkgTree) pkg.byKey.set(key, a.rel);
    }

    // ---- trạng thái máy phải cài được: mọi bản đã phát (trừ bản đích) + GÓI
    const states = releases.filter((s) => s.version !== target.version);
    if (pkgTree) {
      states.push({ name: "gói " + pkg.manifest.version, assets: pkgTree });
    } else {
      // Không có gói: ước lượng trạng thái gói từ bộ đích — khoá CÓ TỆP trong bộ đích là khoá bản đích
      // đã đổi so với gói (bất biến của make.js), các khoá còn lại coi như trùng gói. Nhờ vậy vẫn tính
      // đúng phần lớn; khoá cần nội dung gói sẽ báo thiếu --base bên dưới.
      const proxy = new Map();
      for (const [k, a] of target.assets) {
        proxy.set(k, targetFiles.has(k) ? { md5: "pkg-diff:" + k, size: 0 } : { md5: a.md5, size: a.size });
      }
      states.push({ name: "gói (chưa truyền --base)", assets: proxy });
    }

    // ---- khoá phải có tệp trong bộ: mọi khoá của bản đích mà một trạng thái máy thiếu/khác md5
    const assets = new Map(target.assets);
    const leftovers = R.leftovers(target.assets, states);
    const restorable = [], unrepairable = [];
    for (const key of leftovers) {
      // Tệp thừa: máy ở bản sau vẫn giữ nó. Gói có thì ghi đè lại đúng nội dung gói; không có thì không cứu.
      if (pkgTree && pkgTree.has(key)) { assets.set(key, pkgTree.get(key)); restorable.push(key); }
      else unrepairable.push(key);
    }
    const planned = R.plan(assets, states);

    log("phát hành bản MỚI " + newVersion + " nội dung = " + target.version + " (roll-forward; client KHÔNG nhận bản cũ hơn)");
    log("trạng thái máy đã tính: " + states.map((s) => s.name).join(", "));
    log("khoá manifest: " + assets.size + " · phải phát: " + planned.keys.length);
    for (const key of planned.keys) log("  ~ " + key + "  (cần cho: " + (planned.why.get(key) || []).join(", ") + ")");
    if (restorable.length) log("  giữ lại khoá chỉ có ở bản sau (md5 = gói): " + restorable.join(", "));
    if (unrepairable.length) {
      log("CẢNH BÁO: " + unrepairable.length + " khoá chỉ có ở bản sau và gói cũng không có ⇒ máy giữ tệp thừa, không nạp được (AssetsManager không xoá tệp): " + unrepairable.join(", "));
    }

    function contentOf(key) {
      const p = path.join(targetDir, key);
      if (fs.existsSync(p)) return fs.readFileSync(p);
      if (pkgTree && pkgTree.has(key)) return pkg.content(key);
      return null;
    }

    const server = o.server
      || (target.manifest.packageUrl ? String(target.manifest.packageUrl).replace(/^https?:\/\//, "").replace(/\/static\/hotfix\/.*$/, "") : null);
    if (!server) die("không suy ra được địa chỉ máy chủ từ manifest bản đích — truyền --server <host:port>");

    const outDir = path.join(o.out, o.lang, newVersion);
    const w = R.write({ outDir: outDir, version: newVersion, lang: o.lang, server: server, assets: assets, needed: planned.keys, contentOf: contentOf });
    if (w.missing.length) {
      die("thiếu nội dung cho: " + w.missing.join(", ")
        + "\n  Đây là tệp bản đích TRÙNG GÓI (hoặc khoá chỉ có ở bản sau) nên không có trong bộ " + target.version + "."
        + "\n  Phải có GÓI GỐC trên máy phát hành: thêm --base dist/hokage-naruto-<version gói>.apk"
        + "\n  (KHÔNG đổi gì trên VPS — bản đang phát vẫn nguyên).");
    }
    const boot = R.bootCritical(planned.keys);
    const summary = {
      lang: o.lang, mode: "rollback-roll-forward", version: newVersion, target: target.version,
      from: fromDir, base: o.base ? path.basename(o.base) : null, baseVersion: pkg ? pkg.manifest.version : null,
      server: server, generatedAt: new Date().toISOString(), keys: w.keys, states: states.map((s) => s.name),
      history: history, knownVersions: known, changed: planned.keys.map((k) => ({ key: k, md5: assets.get(k).md5, size: assets.get(k).size, neededBy: planned.why.get(k) })),
      changedCount: planned.keys.length, changedBytes: w.bytes, restorableKeys: restorable, unrepairableKeys: unrepairable, bootCritical: boot,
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
  } finally {
    cleanup();
  }
}

main();
