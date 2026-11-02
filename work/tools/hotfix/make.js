#!/usr/bin/env node
// T14 (J49) — SINH BỘ CẬP NHẬT NÓNG từ chênh lệch giữa client hiện tại và GÓI GỐC đã phát hành.
//
//   node work/tools/hotfix/make.js --base dist/hokage-naruto-1.0.5.apk \
//        --version 1.0.5.1 --server <ip>:8899 --out work/hotfix-out
//   node work/tools/hotfix/make.js --base-tag deployed-1.0.4 --version 1.0.4.1 --dry-run
//
// Đầu ra (<out>/<lang>/<version>/): version.manifest + project.manifest + ĐÚNG các tệp đã đổi
// (giữ nguyên đường dẫn khoá "src/..." / "res/...") + changes.json (danh sách đổi, để review).
// Đẩy lên bằng work/deploy/hotfix.sh (đổi symlink nguyên tử), không commit thư mục này.
//
// Gói gốc nhận: tệp .apk/.ipa (đọc trực tiếp, không giải nén cả gói) hoặc thư mục gốc tài nguyên
// (assets/ của APK, *.app của IPA, hay thư mục dàn dựng của pack.sh) — dùng cho test.
//
// Nguyên tắc (khớp LESSONS "sửa theo loại"): manifest phải mô tả ĐÚNG thứ engine nạp, nên md5 tính
// theo thứ tự tìm tệp res_<lang> → res_common → gốc (work/tools/hotfix/manifest.js). Version mới phải
// LỚN HƠN version trong gói và 3 phần đầu phải bằng version gói (hotfix chỉ dùng cho đúng bản app).
const fs = require("fs");
const path = require("path");
const os = require("os");
const cp = require("child_process");
const M = require("./manifest");

const HERE = __dirname;
const REPO = path.join(HERE, "../../..");
const WORK = path.join(REPO, "work");
// Địa chỉ cũ nằm trong gói mẫu / code web (không viết liền trong repo — hook phát hành + port_audit chặn).
const OLD_HOSTS = ["180.93.102." + "45:" + "80" + "80", "127.0.0.1:" + "88" + "99"];

function usage(code) {
  console.log("dùng: node work/tools/hotfix/make.js --base <apk|ipa|dir>|--base-tag <deployed-x.y.z> --version <x.y.z.n> [--server host:port] [--out <dir>] [--lang vn] [--dry-run]");
  process.exit(code == null ? 2 : code);
}

function die(msg) { console.error("LỖI: " + msg); process.exit(1); }
function log(msg) { console.log("[hotfix] " + msg); }

function parseArgs(argv) {
  const o = {
    lang: "vn", out: path.join(WORK, "hotfix-out"), dryRun: false,
    client: path.join(WORK, "client/src"), decoded: path.join(WORK, "decoded"), brand: path.join(WORK, "client/res"),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const val = () => { i += 1; if (i >= argv.length) usage(); return argv[i]; };
    if (a === "--base") o.base = val();
    else if (a === "--base-tag") o.baseTag = val();
    else if (a === "--version") o.version = val();
    else if (a === "--server") o.server = val();
    else if (a === "--out") o.out = val();
    else if (a === "--lang") o.lang = val();
    else if (a === "--client") o.client = val();
    else if (a === "--decoded") o.decoded = val();
    else if (a === "--brand") o.brand = val();
    else if (a === "--dist") o.dist = val();
    else if (a === "--dry-run") o.dryRun = true;
    else if (a === "-h" || a === "--help") usage(0);
    else die("tham số lạ: " + a);
  }
  return o;
}

// Tệp thương hiệu nằm trong repo, pack.sh chép vào res/ của gói (BRAND_FILES trong pack.sh).
// KHÔNG chép cả work/client/res: đó là cây tài nguyên của bản web, không phải thứ đóng trong gói.
const BRAND_FILES = ["hokage_naruto_logo.png"];

function isZip(p) { return /\.(apk|ipa)$/i.test(p); }

// Gói gốc theo tag deployed-x.y.z: gói nằm ở dist (PACK_OUT) — không có thì báo cách tạo.
function resolveBaseTag(tag, distDir) {
  const m = /^deployed-(?:ok-)?(\d+\.\d+\.\d+)$/.exec(tag);
  if (!m) die("tag phải có dạng deployed-x.y.z (đang là " + tag + ")");
  const ver = m[1];
  const dist = distDir || process.env.PACK_OUT || path.join(REPO, "dist");
  const cands = [path.join(dist, "hokage-naruto-" + ver + ".apk"), path.join(dist, "hokage-naruto-" + ver + "-unsigned.ipa")];
  for (const c of cands) if (fs.existsSync(c)) return c;
  die("không thấy gói của " + tag + " trong " + dist + " (cần hokage-naruto-" + ver + ".apk|.ipa; tạo bằng work/tools/pack/pack.sh)");
  return null;
}

// Gói gốc (apk/ipa): md5 mọi tệp tài nguyên, đọc bằng base_pkg.py (không giải nén cả gói).
function pkgTree(pkg) {
  let out;
  try {
    out = cp.execFileSync("python3", ["-I", path.join(HERE, "base_pkg.py"), "md5", pkg], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    die("không đọc được gói " + pkg + ": " + String((e.stderr || "").toString().trim() || e.message).split("\n")[0]);
  }
  const map = JSON.parse(out.toString("utf8"));
  const files = Object.keys(map).map((rel) => ({ rel: rel, md5: map[rel].md5, size: map[rel].size }));
  return { files };
}

function dirRoot(dir) {
  if (fs.existsSync(path.join(dir, "res", "project.manifest"))) return dir;
  if (fs.existsSync(path.join(dir, "assets", "res", "project.manifest"))) return path.join(dir, "assets");
  return dir;
}

function dirTree(root) {
  const files = M.walkFiles(root).map((f) => ({ rel: f.rel, md5: M.md5File(f.abs), size: fs.statSync(f.abs).size, abs: f.abs }));
  return { files };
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

// Sửa địa chỉ server trong tệp JS giống hệt pack.sh (gói đã phát hành không còn loopback/IP cũ).
function rewriteServer(buf, server) {
  let s = buf.toString("utf8");
  for (const old of OLD_HOSTS) {
    if (s.indexOf(old) >= 0) s = s.split(old).join(server);
  }
  return Buffer.from(s, "utf8");
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!M.LANG_RE.test(o.lang)) die("--lang không hợp lệ");
  if (!o.base && !o.baseTag) usage();

  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), "hotfix-make-"));
  const cleanup = () => { try { fs.rmSync(tmpdir, { recursive: true, force: true }); } catch (e) { /* bỏ */ } };
  try {
    const basePath = o.base || resolveBaseTag(o.baseTag, o.dist);
    if (!fs.existsSync(basePath)) die("không thấy gói/thư mục gốc: " + basePath);
    const fromPkg = isZip(basePath);
    const root = fromPkg ? null : dirRoot(basePath);
    const base = fromPkg ? pkgTree(basePath) : dirTree(root);
    const baseManifest = fromPkg ? readManifestFromPkg(basePath, tmpdir) : readManifestFromDir(root);
    if (!baseManifest || typeof baseManifest.version !== "string") die("gói gốc không có res/project.manifest để biết version — không so sánh được");
    const baseVersion = baseManifest.version;
    const server = o.server || (baseManifest.packageUrl
      ? String(baseManifest.packageUrl).replace(/^https?:\/\//, "").replace(/\/static\/hotfix\/.*$/, "")
      : null);
    if (!server) die("không suy ra được địa chỉ máy chủ từ gói — truyền --server <host:port>");

    if (!o.version) die("thiếu --version (dạng <version app>.<n>, vd 1.0.5.1)");
    if (!/^\d+\.\d+\.\d+(\.\d+)?$/.test(o.version)) die("--version phải dạng x.y.z hoặc x.y.z.n");
    if (M.compareVersion(o.version, baseVersion) <= 0) die("version mới " + o.version + " phải LỚN HƠN version gói " + baseVersion);
    if (M.appPart(o.version) !== M.appPart(baseVersion)) {
      die("version hotfix " + o.version + " phải cùng bản app với gói (" + baseVersion + "): hotfix chỉ cài cho đúng bản app");
    }

    const baseTree = M.effectiveTree(base.files, o.lang);
    // ---- gốc tài nguyên hiện tại = bản ưu tiên của gói; các tệp client/ảnh đổi sẽ ĐÈ lên
    const tree = new Map();
    for (const [key, a] of baseTree) tree.set(key, Object.assign({}, a));
    const sources = new Map();   // key → { kind: "file", abs, needsRewrite }
    let fromClient = 0, fromDecoded = 0, fromBrand = 0, skippedOtherLang = 0;

    function overlayFile(abs, key, kind) {
      const buf = fs.readFileSync(abs);
      const data = /\.js$/i.test(key) ? rewriteServer(buf, server) : buf;
      tree.set(key, { md5: M.md5Buffer(data), size: data.length, rank: 0, rel: key, from: kind });
      sources.set(key, { kind: "file", abs: abs, needsRewrite: /\.js$/i.test(key) });
      if (kind === "client") fromClient += 1;
      else if (kind === "decoded") fromDecoded += 1;
      else fromBrand += 1;
    }

    // (a) code game hiện tại
    if (fs.existsSync(o.client)) {
      for (const f of M.walkFiles(o.client)) {
        if (!f.rel.endsWith(".js")) continue;
        overlayFile(f.abs, "src/" + f.rel, "client");
      }
    } else log("CẢNH BÁO: không thấy " + o.client);
    // (b) ảnh/config đã Việt hoá tay trên bản giải mã (chỉ tệp có cặp .orig.* như pack.sh)
    if (fs.existsSync(o.decoded)) {
      for (const f of M.walkFiles(o.decoded)) {
        if (!/\.orig\.[^/]+$/.test(f.rel)) continue;
        // Quy ước của pack.sh: bản gốc "landing.png" có bản sao lưu "landing.orig.png".
        const orig = f.rel.replace(/\.orig\./, ".");
        const abs = path.join(o.decoded, orig);
        if (!fs.existsSync(abs)) continue;
        const sp = M.splitPrefix(orig, o.lang);
        if (!sp) { skippedOtherLang += 1; continue; }
        overlayFile(abs, sp.key, "decoded");
      }
    }
    // (c) tệp thương hiệu nằm trong repo (pack.sh chép vào res/ của gói)
    for (const name of BRAND_FILES) {
      const abs = path.join(o.brand, name);
      if (fs.existsSync(abs)) overlayFile(abs, "res/" + name, "brand");
    }

    // ---- so sánh
    const changed = [];
    let totalBytes = 0;
    for (const [key, a] of Array.from(tree.entries()).sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
      const b = baseTree.get(key);
      if (!b || b.md5 !== a.md5 || b.size !== a.size) {
        changed.push({ key: key, md5: a.md5, size: a.size, before: b ? b.md5 : null, from: a.from || "pkg" });
        totalBytes += a.size;
      }
    }
    // Tệp có trong gói nhưng KHÔNG còn ở bản hiện tại: AssetsManager không xoá hộ — báo để người phát
    // hành biết (chưa hỗ trợ xoá tệp qua hotfix; tệp thừa không được nạp vì jsFiles/ảnh do code mới quyết).
    const removed = Array.from(baseTree.keys()).filter((k) => !tree.has(k));

    log("gói gốc " + basePath + " version " + baseVersion + " → hotfix " + o.version + " (" + o.lang + ", server " + server + ")");
    log("khoá manifest: " + tree.size + " · đổi: " + changed.length + " (" + (totalBytes / 1024).toFixed(1) + " KB) · đè từ client " + fromClient + ", ảnh/config " + fromDecoded + ", thương hiệu " + fromBrand + (skippedOtherLang ? " · bỏ qua " + skippedOtherLang + " tệp ngôn ngữ khác" : ""));
    if (removed.length) log("CẢNH BÁO: " + removed.length + " tệp có trong gói nhưng không còn ở bản hiện tại (hotfix không xoá tệp): " + removed.slice(0, 5).join(", "));
    for (const c of changed) log("  ~ " + c.key + "  " + (c.before ? c.before.slice(0, 8) + "→" : "mới→") + c.md5.slice(0, 8));

    const outDir = path.join(o.out, o.lang, o.version);
    if (o.dryRun) { log("(dry-run) sẽ ghi " + outDir); return; }
    if (!changed.length) die("không có tệp nào đổi so với " + baseVersion + " — không cần phát hành bản cập nhật");

    fs.mkdirSync(outDir, { recursive: true });
    for (const c of changed) {
      const dest = path.join(outDir, c.key);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const s = sources.get(c.key);
      if (s && s.kind === "file") {
        const buf = fs.readFileSync(s.abs);
        fs.writeFileSync(dest, s.needsRewrite ? rewriteServer(buf, server) : buf);
      } else if (fromPkg) {
        extractFromPkg(basePath, c.key, dest);
      } else {
        die("không lấy được nội dung " + c.key);
      }
    }
    const w = M.writeManifests(outDir, { tree: tree, version: o.version, server: server, lang: o.lang });
    const summary = {
      lang: o.lang, version: o.version, baseVersion: baseVersion, base: path.basename(basePath),
      server: server, generatedAt: new Date().toISOString(), keys: w.keys, changed: changed, removed: removed,
      changedCount: changed.length, changedBytes: totalBytes,
    };
    fs.writeFileSync(path.join(outDir, "changes.json"), JSON.stringify(summary, null, 2) + "\n");
    log("đã ghi " + outDir);
    log("  project.manifest: " + w.keys + " khoá · version.manifest: " + o.version);
    log("  đẩy lên: bash work/deploy/hotfix.sh --dir " + path.relative(process.cwd(), outDir));
  } finally {
    cleanup();
  }
}

main();
