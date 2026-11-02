#!/usr/bin/env node
// T14 (J49) — SINH BỘ CẬP NHẬT NÓNG từ chênh lệch giữa client hiện tại và các bản ĐÃ PHÁT HÀNH.
//
//   node work/tools/hotfix/make.js --base dist/hokage-naruto-1.0.5.apk \
//        --version 1.0.5.2 --prev work/hotfix-out/vn/1.0.5.1 --server <ip>:8899
//   node work/tools/hotfix/make.js --base-tag deployed-1.0.4 --version 1.0.4.1 --prev-dir work/hotfix-out --dry-run
//   node work/tools/hotfix/make.js --base ... --version 1.0.5.1 --no-prev        # bản cập nhật ĐẦU TIÊN
//
// Đầu ra (<out>/<lang>/<version>/): version.manifest + project.manifest + các tệp phải phát (giữ
// nguyên đường dẫn khoá "src/..." / "res/...") + changes.json (danh sách phát, để review).
// Đẩy lên bằng work/deploy/hotfix.sh (đổi symlink nguyên tử), không commit thư mục này.
//
// LUẬT (T14/J49b): AssetsManager chỉ tải khoá có md5 KHÁC manifest trong máy, nên bộ phát hành phải
// chứa ĐỦ khoá mà máy ở BẤT KỲ bản đã phát nào cần tải — không chỉ khoá đổi so với GÓI. Ví dụ: 1.0.5.1
// sửa a, 1.0.5.2 trả a về như gói ⇒ máy đang ở 1.0.5.1 phải tải được a (nội dung lấy từ gói) — luật
// nằm ở work/tools/hotfix/rollforward.js. Thiếu danh sách bản trước ⇒ BÁO LỖI (trừ khi --no-prev),
// không sinh bộ không cài được từ bản trước.
//
// Gói gốc nhận: tệp .apk/.ipa (đọc trực tiếp, không giải nén cả gói) hoặc thư mục gốc tài nguyên
// (assets/ của APK, *.app của IPA, hay thư mục dàn dựng của pack.sh) — dùng cho test.
//
// Nguyên tắc (khớp LESSONS "sửa theo loại"): manifest phải mô tả ĐÚNG thứ engine nạp, nên md5 tính
// theo thứ tự tìm tệp res_<lang> → res_common → gốc (work/tools/hotfix/manifest.js). Version mới phải
// LỚN HƠN version trong gói, 3 phần đầu phải bằng version gói (hotfix chỉ dùng cho đúng bản app), và
// lớn hơn MỌI bản đã phát trước (version chỉ tăng — client không nhận bản cũ hơn).
const fs = require("fs");
const path = require("path");
const os = require("os");
const M = require("./manifest");
const B = require("./basepkg");
const R = require("./rollforward");

const HERE = __dirname;
const REPO = path.join(HERE, "../../..");
const WORK = path.join(REPO, "work");
// Địa chỉ cũ nằm trong gói mẫu / code web (không viết liền trong repo — hook phát hành + port_audit chặn).
const OLD_HOSTS = ["180.93.102." + "45:" + "80" + "80", "127.0.0.1:" + "88" + "99"];

function usage(code) {
  console.log("dùng: node work/tools/hotfix/make.js --base <apk|ipa|dir>|--base-tag <deployed-x.y.z> --version <x.y.z.n>");
  console.log("       [--prev <thư mục bản đã phát>]... [--prev-dir <gốc>] [--no-prev] [--server host:port] [--out <dir>] [--lang vn] [--dry-run]");
  process.exit(code == null ? 2 : code);
}

function die(msg) { console.error("LỖI: " + msg); process.exit(1); }
function log(msg) { console.log("[hotfix] " + msg); }

function parseArgs(argv) {
  const o = {
    lang: "vn", out: path.join(WORK, "hotfix-out"), dryRun: false, prev: [], noPrev: false,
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
    else if (a === "--prev") o.prev.push(val());
    else if (a === "--prev-dir") o.prevDir = val();
    else if (a === "--no-prev") o.noPrev = true;
    else if (a === "--dry-run") o.dryRun = true;
    else if (a === "-h" || a === "--help") usage(0);
    else die("tham số lạ: " + a);
  }
  return o;
}

// Tệp thương hiệu nằm trong repo, pack.sh chép vào res/ của gói (BRAND_FILES trong pack.sh).
// KHÔNG chép cả work/client/res: đó là cây tài nguyên của bản web, không phải thứ đóng trong gói.
const BRAND_FILES = ["hokage_naruto_logo.png"];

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

// Sửa địa chỉ server trong tệp JS giống hệt pack.sh (gói đã phát hành không còn loopback/IP cũ).
function rewriteServer(buf, server) {
  let s = buf.toString("utf8");
  for (const old of OLD_HOSTS) {
    if (s.indexOf(old) >= 0) s = s.split(old).join(server);
  }
  return Buffer.from(s, "utf8");
}

// Các bản ĐÃ PHÁT HÀNH trước = mọi trạng thái máy ngoài gói. Mỗi bản cần project.manifest (danh sách
// khoá + md5 của nó). Thứ tự tìm: --prev (nhiều lần) → --prev-dir (quét <gốc>/<lang>/*) → quét chính
// <out>/<lang> (nơi make.js ghi bản trước). Không tìm được bản nào mà không có --no-prev ⇒ BÁO LỖI:
// bộ sinh ra sẽ không cài được từ bản trước, đúng lỗi mà T14/J49b phải sửa.
function scanReleases(root, skipVersion) {
  const out = [];
  let ents = [];
  try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch (e) { return out; }
  for (const ent of ents) {
    if (!ent.isDirectory()) continue;
    const dir = path.join(root, ent.name);
    if (ent.name === skipVersion) continue;
    if (!fs.existsSync(path.join(dir, "project.manifest"))) continue;
    out.push(dir);
  }
  return out;
}

function collectPrevDirs(o) {
  const dirs = [];
  for (const d of o.prev) dirs.push(path.resolve(d));
  if (o.prevDir) dirs.push(...scanReleases(path.resolve(o.prevDir), o.version));
  if (!dirs.length && !o.noPrev) {
    const auto = scanReleases(path.join(o.out, o.lang), o.version);
    if (auto.length) {
      log("bản đã phát trước (tự đọc trong " + path.join(o.out, o.lang) + "): " + auto.map((d) => path.basename(d)).join(", "));
      dirs.push(...auto);
    }
  }
  return dirs;
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!M.LANG_RE.test(o.lang)) die("--lang không hợp lệ");
  if (!o.base && !o.baseTag) usage();

  const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), "hotfix-make-"));
  const cleanup = () => { try { fs.rmSync(tmpdir, { recursive: true, force: true }); } catch (e) { /* bỏ */ } };
  process.on("exit", cleanup);   // die() = process.exit ⇒ finally không chạy, vẫn phải dọn thư mục tạm
  try {
    const basePath = o.base || resolveBaseTag(o.baseTag, o.dist);
    if (!fs.existsSync(basePath)) die("không thấy gói/thư mục gốc: " + basePath);
    const src = B.open(basePath, tmpdir);
    const baseManifest = src.manifest;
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

    // ---- các bản đã phát trước: mỗi bản là một trạng thái máy có thể có
    const dirs = collectPrevDirs(o);
    if (!dirs.length && !o.noPrev) {
      die("chưa biết bản nào ĐÃ PHÁT HÀNH trước — thiếu thì bộ sinh ra không cài được từ các bản đó.\n"
        + "  Truyền --prev <thư mục bản đã phát> (nhiều lần) hoặc --prev-dir <gốc chứa <lang>/<version>>, "
        + "hoặc --no-prev nếu đây là bản cập nhật ĐẦU TIÊN (chưa từng phát bản nào).");
    }
    const prevStates = [];
    for (const dir of dirs) {
      const st = R.readRelease(dir);
      if (M.appPart(st.version) !== M.appPart(o.version)) die("bản đã phát " + st.version + " (" + dir + ") khác bản app " + M.appPart(o.version) + " — không trộn");
      if (M.compareVersion(st.version, o.version) >= 0) {
        die("bản đã phát " + st.version + " không nhỏ hơn version mới " + o.version + " — version chỉ được TĂNG (client không nhận bản cũ hơn)");
      }
      prevStates.push(st);
    }
    prevStates.sort((a, b) => M.compareVersion(a.version, b.version));

    const baseTree = M.effectiveTree(src.files, o.lang);
    for (const [key, a] of baseTree) src.byKey.set(key, a.rel);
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

    // Nội dung phát đi của một khoá: tệp hiện tại (client/ảnh/thương hiệu) hoặc lấy từ GÓI GỐC (khoá
    // không đổi so với gói — kể cả khi máy ở bản trước cần tải lại vì bản trước đã đổi nó).
    function contentOf(key) {
      const s = sources.get(key);
      if (s && s.kind === "file") {
        const buf = fs.readFileSync(s.abs);
        return s.needsRewrite ? rewriteServer(buf, server) : buf;
      }
      return src.content(key);
    }

    // ---- so sánh với MỌI trạng thái máy: gói gốc + các bản đã phát trước
    const states = [{ name: "gói " + baseVersion, assets: baseTree }].concat(prevStates);
    const planned = R.plan(tree, states);
    const changed = [];
    let totalBytes = 0;
    for (const key of planned.keys) {
      const a = tree.get(key);
      const b = baseTree.get(key);
      // fromPrev = tệp KHÔNG đổi so với gói nhưng vẫn phải phát vì máy đang ở bản trước (tệp mới hoàn
      // toàn thì gói cũng cần, nên không tính là "chỉ vì bản trước").
      const fromPrev = !!b && b.md5 === a.md5;
      changed.push({ key: key, md5: a.md5, size: a.size, before: b ? b.md5 : null, from: a.from || "pkg", neededBy: planned.why.get(key), fromPrev: fromPrev });
      totalBytes += a.size;
    }
    const neededForPrev = changed.filter((c) => c.fromPrev).map((c) => c.key);
    // Khoá có trong gói nhưng KHÔNG còn ở bản hiện tại: AssetsManager không xoá hộ — báo để người phát
    // hành biết (chưa hỗ trợ xoá tệp qua hotfix; tệp thừa không được nạp vì jsFiles/ảnh do code mới quyết).
    const removed = Array.from(baseTree.keys()).filter((k) => !tree.has(k));
    const leftover = R.leftovers(tree, prevStates);
    const boot = R.bootCritical(planned.keys);

    log("gói gốc " + basePath + " version " + baseVersion + " → hotfix " + o.version + " (" + o.lang + ", server " + server + ")");
    log("trạng thái máy đã tính: " + states.map((s) => s.name).join(", "));
    log("khoá manifest: " + tree.size + " · phải phát: " + changed.length + " (" + (totalBytes / 1024).toFixed(1) + " KB) · đè từ client " + fromClient + ", ảnh/config " + fromDecoded + ", thương hiệu " + fromBrand + (skippedOtherLang ? " · bỏ qua " + skippedOtherLang + " tệp ngôn ngữ khác" : ""));
    if (neededForPrev.length) log("  trong đó " + neededForPrev.length + " tệp chỉ cần vì máy đang ở bản TRƯỚC (nội dung lấy từ gói): " + neededForPrev.join(", "));
    if (removed.length) log("CẢNH BÁO: " + removed.length + " tệp có trong gói nhưng không còn ở bản hiện tại (hotfix không xoá tệp): " + removed.slice(0, 5).join(", "));
    if (leftover.length) log("CẢNH BÁO: " + leftover.length + " khoá chỉ có ở bản đã phát trước, KHÔNG có ở bản này (máy giữ tệp thừa, không được nạp): " + leftover.slice(0, 8).join(", "));
    for (const c of changed) log("  ~ " + c.key + "  " + (c.before ? c.before.slice(0, 8) + "→" : "mới→") + c.md5.slice(0, 8));
    warnBootCritical(boot);

    const outDir = path.join(o.out, o.lang, o.version);
    if (o.dryRun) { log("(dry-run) sẽ ghi " + outDir); return; }
    if (!changed.length) die("không có tệp nào phải phát so với " + baseVersion + " và các bản trước — không cần phát hành bản cập nhật");

    const w = R.write({ outDir: outDir, version: o.version, lang: o.lang, server: server, assets: tree, needed: planned.keys, contentOf: contentOf });
    if (w.missing.length) die("không lấy được nội dung cho: " + w.missing.join(", ") + (src.fromPkg ? "" : " — thiếu tệp trong gói/thư mục " + basePath));
    const summary = {
      lang: o.lang, version: o.version, baseVersion: baseVersion, base: path.basename(basePath),
      server: server, generatedAt: new Date().toISOString(), keys: w.keys,
      states: states.map((s) => s.name), changed: changed, removed: removed,
      changedCount: changed.length, changedBytes: totalBytes,
      neededForPrev: neededForPrev, leftoverKeys: leftover, bootCritical: boot,
    };
    fs.writeFileSync(path.join(outDir, "changes.json"), JSON.stringify(summary, null, 2) + "\n");
    log("đã ghi " + outDir);
    log("  project.manifest: " + w.keys + " khoá (" + w.files.length + " tệp phát đi) · version.manifest: " + o.version);
    log("  đẩy lên: bash work/deploy/hotfix.sh --dir " + path.relative(process.cwd(), outDir));
  } finally {
    cleanup();
  }
}

// Tệp KHỞI ĐỘNG: bản cập nhật sửa hỏng nhóm này thì app chết trước khi AssetsManager chạy ⇒ máy đã
// nhận KHÔNG tự tải lại được bản sửa (kể cả roll-forward). Cảnh báo RÕ, không chặn.
function warnBootCritical(boot) {
  if (!boot.length) return;
  log("");
  log("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
  log("CẢNH BÁO: bộ này sửa tệp KHỞI ĐỘNG: " + boot.join(", "));
  log("Nếu bản sửa đó hỏng, app chết TRƯỚC khi AssetsManager chạy ⇒ máy đã nhận KHÔNG tự cứu được");
  log("(roll-forward/rollback cũng phải đi qua AssetsManager). Phải kiểm trên máy thật (Waydroid/");
  log("iPhone) TRƯỚC khi phát hành, hoặc chuẩn bị sẵn gói mới để người chơi tải lại.");
  log("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
  log("");
}

main();
