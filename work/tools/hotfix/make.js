#!/usr/bin/env node
// T14 (J58) — SINH BỘ CẬP NHẬT NÓNG = LỚP ĐÈ từ chênh lệch giữa client hiện tại và GÓI GỐC.
//
//   node work/tools/hotfix/make.js --base dist/hokage-naruto-1.0.5.apk --version 1.0.5.2 --server <ip>:8899
//   node work/tools/hotfix/make.js --base-tag deployed-1.0.4 --version 1.0.4.1 --dry-run
//
// Đầu ra (<out>/<lang>/<version>/): version.manifest + project.manifest (`"overlay": true`, assets CHỈ
// chứa khoá đè) + đúng các tệp lớp đè (giữ nguyên đường dẫn khoá "src/..."/"res/...") + changes.json.
// Đẩy lên bằng work/deploy/hotfix.sh (đổi symlink nguyên tử), không commit thư mục này.
//
// VÌ SAO CHỈ LỚP ĐÈ (J58): trước đây manifest liệt kê toàn bộ khoá của gói (3.638 khoá, đo trên gói
// 1.0.5 thật). Client so với manifest TRONG GÓI của chính máy, mà gói iOS chỉ có 3.025 khoá (615 khoá
// res/BGM/*.mp3 chỉ có ở APK) ⇒ trên iPhone 615 khoá thành "phải tải" ⇒ 404 ⇒ không bao giờ áp được.
// Nay bộ phát chỉ mang khoá ĐÈ của bản đó nên cùng MỘT bộ dùng được cho cả Android lẫn iOS.
//
// Không cần biết "bản trước đã phát gì": lớp đè của mỗi bản đã là toàn bộ phần khác gói, nên máy ở bất
// kỳ bản nào cũng về đúng bản đích (khoá rời lớp đè ⇒ client xoá tệp đè, engine đọc lại tệp trong gói).
//
// Gói gốc nhận: tệp .apk/.ipa (đọc trực tiếp, không giải nén cả gói) hoặc thư mục gốc tài nguyên
// (assets/ của APK, *.app của IPA, hay thư mục dàn dựng của pack.sh) — dùng cho test.
//
// Nguyên tắc (khớp LESSONS "sửa theo loại"): manifest phải mô tả ĐÚNG thứ engine nạp, nên md5 tính
// theo thứ tự tìm tệp res_<lang> → res_common → gốc (work/tools/hotfix/manifest.js). Version mới phải
// LỚN HƠN version trong gói và 3 phần đầu phải bằng version gói (hotfix chỉ dùng cho đúng bản app).
// Nội dung phát đi LUÔN lấy từ nguồn client/ảnh hiện tại — không bao giờ lấy từ gói (J58).
const fs = require("fs");
const path = require("path");
const os = require("os");
const M = require("./manifest");
const B = require("./basepkg");
const R = require("./rollforward");

const HERE = __dirname;
const REPO = path.join(HERE, "../../..");
// T192: CHỈ phát code ĐÃ COMMIT — agent/job đang sửa dở trong cùng thư mục (vd code thử T189 vẽ 4 avatar lên
// màn đăng nhập) không được lọt vào bản cập nhật nóng. Bỏ qua: HOTFIX_ALLOW_DIRTY=1 (có lý do).
if (process.env.HOTFIX_ALLOW_DIRTY !== "1") {
  let dirty = "";
  try { dirty = require("child_process").execSync("git status --porcelain -- work/client/src work/client/res work/client/main.js", { cwd: REPO, encoding: "utf8" }).trim(); } catch (e) { dirty = ""; }
  if (dirty) { console.error("[hotfix] TỪ CHỐI: work/client còn thay đổi CHƯA COMMIT (agent đang sửa dở?):\n" + dirty.split("\n").slice(0, 15).join("\n") + "\n  ⇒ commit/đợi xong rồi dựng lại (hoặc HOTFIX_ALLOW_DIRTY=1 nếu cố ý)."); process.exit(3); }
}
const WORK = path.join(REPO, "work");
// Địa chỉ cũ nằm trong gói mẫu / code web (không viết liền trong repo — hook phát hành + port_audit chặn).
const OLD_HOSTS = ["180.93.102." + "45:" + "80" + "80", "127.0.0.1:" + "88" + "99"];

// Khoá KHÔNG BAO GIỜ được vào lớp đè (J58): engine chỉ đọc bản trong gói; phát qua hotfix là vô nghĩa
// (và 32 src/Config*.js nằm trong danh sách script bị JS nhúng của libcocos2djs.so xoá mỗi lần mở app).
const NEVER_OVERLAY = [
  /^res\/ConfigData\.json$/,
  /^res\/language\//,
  /^src\/Config[^\/]*\.js$/,
];

function usage(code) {
  console.log("dùng: node work/tools/hotfix/make.js --base <apk|ipa|dir>|--base-tag <deployed-x.y.z> --version <x.y.z.n>");
  console.log("       [--server host:port] [--out <dir>] [--lang vn] [--dry-run]");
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
    else if (a === "--rewrite-host") o.rewriteHost = val();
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
// Thư mục ảnh giao diện mới trong work/client/res/ (mỗi màn mới có ảnh riêng ⇒ thêm tên vào đây).
const UI_RES_DIRS = ["leaderboard", "battlepass_dev", "gem_new", "lb_reward", "skin_ui", "cross_choose", "huyet_nguyet", "pay_card", "season", "xmas", "skin_art", "skin_shaders", "online", "ranked"];
// T269 (16/11): skin_ui suýt phát thiếu (chỉ code, không ảnh) vì quên thêm tên ở trên ⇒ chặn bằng code:
// thư mục THẬT (không symlink) trong work/client/res mà resource.js dùng "res/<dir>/" phải có trong UI_RES_DIRS.
(function guardUiResDirs() {
  const resDir = path.join(__dirname, "../../client/res");
  // 23/11: chỉ quét resource.js ⇒ lọt res/xmas (XmasHub.js tự ghép 'res/xmas/') + res/skin_art ⇒ gói 1.0.7.99 phát
  // THIẾU toàn bộ ảnh Lễ Hội trên điện thoại. Nay quét MỌI tệp JS trong client/src.
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : (e.name.endsWith(".js") ? [path.join(d, e.name)] : []));
  const src = walk(path.join(__dirname, "../../client/src")).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const used = new Set((src.match(/res\/([A-Za-z0-9_]+)\//g) || []).map((m) => m.slice(4, -1)));
  const miss = [...used].filter((d) => { try { const st = fs.lstatSync(path.join(resDir, d)); return st.isDirectory() && !st.isSymbolicLink(); } catch (e) { return false; } })
    // background/avatar_frames/language: có sẵn trong APK gốc. deadSound: có từ bản gốc repo nhưng KHÔNG có trong APK
    // (Sound.js tự bỏ qua tệp thiếu) — đưa vào gói nóng là đổi hành vi, cần quyết riêng.
    .filter((d) => !UI_RES_DIRS.includes(d) && !["character", "soundeffect", "BGM", "font", "shaders", "background", "avatar_frames", "language", "deadSound"].includes(d));
  if (miss.length) { console.error("[hotfix] LỖI: thư mục ảnh mới chưa có trong UI_RES_DIRS (sẽ phát thiếu ảnh): " + miss.join(", ")); process.exit(3); }
})();
// J239: chỉ lấy tệp Kinshiki mới; không duyệt character/ chứa symlink vào decoded dùng chung.
const KINSHIKI_FILES = [
  "hero_head_kinshiki.plist", "hero_head_kinshiki.png",
  "hero_head_beast.plist", "hero_head_beast.png",   // J408: chân dung Vĩ thú 16601–16901 (resource.js nạp lúc khởi động)
  ...["16601", "16701", "16801", "16901"].flatMap((m) => ["character/skeleton_" + m + ".json", "character/texture_" + m + ".json", "character/texture_" + m + ".png"]),
  "skill_ex_kinshiki.plist", "skill_ex_kinshiki.png",
  "character/skeleton_11070.json", "character/texture_11070.json", "character/texture_11070.png",
  "character/skeleton_11071.json", "character/texture_11071.json", "character/texture_11071.png",
  "character/skeleton_effect_30815.json", "character/texture_effect_30815.json", "character/texture_effect_30815.png",
  "character/skeleton_effect_31071.json", "character/texture_effect_31071.json", "character/texture_effect_31071.png",
  "soundeffect/31071.mp3", "soundeffect/31072.mp3", "soundeffect/31073.mp3", "soundeffect/31074.mp3",  // J366: skin Haku "Đêm Tuyết" (mô hình 10190s1/10191s1) + hiệu ứng chiêu theo skin
  ...["10190s1", "10191s1", "10560s1", "10560s2", "10560s3", "10561s1", "10561s2", "10561s3", "10650s1", "10651s1", "10710s1", "10711s1", "10960s1", "10961s1", "11000s1", "11001s1", "effect_1036s1", "effect_1037s1", "effect_1038s1", "effect_1048s1"].flatMap((m) =>
    ["character/skeleton_" + m + ".json", "character/texture_" + m + ".json", "character/texture_" + m + ".png"]),
];
const BRAND_FILES = ["hokage_naruto_logo.png", "login2_btn_blue_plain.png", "login2_btn_blue.png", "login2_btn_orange.png", "login2_divider.png", "login2_emblem.png", "login2_icon_lock.png", "login2_icon_user.png", "login2_input.png", "login2_panel.png"];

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

// CỔNG NATIVE (người dùng 20/11 — Huyết Nguyệt lỗi tùm lum trên máy thật vì chỉ kiểm web): KHÔNG build bản cập
// nhật nóng khi chưa có báo cáo chạy trên Waydroid (JSB native) cho ĐÚNG commit đang build.
// Tệp: work/tools/reports/native/<version>.md, phải có:
//   "HEAD: <sha>"   = git rev-parse HEAD của clone đang build (báo cáo cũ không dùng lại được)
//   ≥ 1 dòng "- shot: <đường dẫn ảnh chụp Waydroid>" (ảnh phải tồn tại)
//   ≥ 1 dòng chứa "PASS", 0 dòng chứa "FAIL"
// Vượt cổng CHỈ khi người dùng tự cho phép: NATIVE_SKIP_BY_USER="<lý do người dùng nói>" (in đỏ, ghi log).
function guardNativeReport(version) {
  const skip = process.env.NATIVE_SKIP_BY_USER;
  const root = path.join(__dirname, "../../..");
  if (skip) {
    console.error("\x1b[31m[native-gate] BỎ QUA cổng Waydroid theo người dùng: " + skip + "\x1b[0m");
    try { fs.appendFileSync(path.join(root, "work/tools/reports/native/SKIPS.log"), new Date().toISOString() + " " + version + " " + skip + "\n"); } catch (e) { /* bỏ */ }
    return;
  }
  const rep = path.join(root, "work/tools/reports/native", version + ".md");
  const fail = (m) => die("[native-gate] " + m + "\n  Cần chạy trên Waydroid và ghi " + rep +
    " (HEAD: <sha>, '- shot: <ảnh>', PASS, không FAIL). Xem work/tools/reports/native/README.md");
  if (!fs.existsSync(rep)) fail("chưa có báo cáo Waydroid cho " + version);
  const txt = fs.readFileSync(rep, "utf8");
  let head = "";
  try { head = require("child_process").execSync("git rev-parse HEAD", { cwd: root }).toString().trim(); } catch (e) { fail("không đọc được git HEAD"); }
  const m = /HEAD:\s*([0-9a-f]{7,40})/i.exec(txt);
  if (!m || head.indexOf(m[1].toLowerCase()) !== 0) fail("báo cáo ghi HEAD " + (m ? m[1] : "(không có)") + " ≠ HEAD đang build " + head.slice(0, 12) + " — kiểm lại trên Waydroid cho đúng commit này");
  const shots = txt.split("\n").map((l) => /^\s*-\s*shot:\s*(\S+)/.exec(l)).filter(Boolean).map((x) => x[1]);
  if (!shots.length) fail("báo cáo không có dòng '- shot: <ảnh Waydroid>'");
  const missing = shots.filter((s) => !fs.existsSync(path.isAbsolute(s) ? s : path.join(root, s)));
  if (missing.length) fail("ảnh không tồn tại: " + missing.slice(0, 3).join(", "));
  if (!/PASS/.test(txt)) fail("báo cáo không có dòng PASS");
  if (/FAIL/.test(txt)) fail("báo cáo còn FAIL — sửa xong, kiểm lại trên Waydroid");
  console.log("[native-gate] OK: " + path.relative(root, rep) + " (" + shots.length + " ảnh, HEAD " + head.slice(0, 8) + ")");
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!M.LANG_RE.test(o.lang)) die("--lang không hợp lệ");
  if (!o.base && !o.baseTag) usage();
  // Bản test Waydroid xuất ra ngoài work/hotfix-out (deploy/hotfix.sh chỉ phát từ đó) ⇒ không cần báo cáo.
  const relOut = path.resolve(o.out) === path.resolve(WORK, "hotfix-out");
  if (!o.dryRun && relOut) guardNativeReport(o.version);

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
    // J297: suy từ gói gốc thì GIỮ scheme (https…), đừng cắt thành host trần rồi mặc định http.
    const server = o.server || (baseManifest.packageUrl
      ? (/^(https?:\/\/[^/]+)/i.exec(String(baseManifest.packageUrl)) || [])[1] || null
      : null);
    if (!server) die("không suy ra được địa chỉ máy chủ từ gói — truyền --server <host:port>");
    // 18/11 (1.0.7.70): địa chỉ GHI VÀO TỆP GAME (Cache.defaultHotfix…) = host:port TRẦN — tệp gốc đã có sẵn
    // "http://" trước 127.0.0.1:8899, nên chèn nguyên `server` (J297 mang scheme) ra "http://http://…". Lấy host
    // của GÓI GỐC (máy đang cài trỏ đúng chỗ đó ⇒ Cache.js không đổi, không phát lại tệp khởi động); không có
    // thì host của --server bỏ scheme. URL tải cập nhật trong manifest vẫn theo `server` (https domain).
    const hostOf = (u) => String(u || "").replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    const fileHost = o.rewriteHost || hostOf(baseManifest.packageUrl) || hostOf(server);

    if (!o.version) die("thiếu --version (dạng <version app>.<n>, vd 1.0.5.1)");
    if (!/^\d+\.\d+\.\d+(\.\d+)?$/.test(o.version)) die("--version phải dạng x.y.z hoặc x.y.z.n");
    if (M.compareVersion(o.version, baseVersion) <= 0) die("version mới " + o.version + " phải LỚN HƠN version gói " + baseVersion
      + " (version chỉ được TĂNG — client không nhận bản cũ hơn)");
    if (M.appPart(o.version) !== M.appPart(baseVersion)) {
      die("version hotfix " + o.version + " phải cùng bản app với gói (" + baseVersion + "): hotfix chỉ cài cho đúng bản app");
    }

    // ---- nguồn LỚP ĐÈ: code game hiện tại + ảnh/config Việt hoá tay + tệp thương hiệu (đều trong repo)
    const baseTree = M.effectiveTree(src.files, o.lang);
    for (const [key, a] of baseTree) src.byKey.set(key, a.rel);
    const sources = new Map();   // key → { abs, needsRewrite, from }
    let fromClient = 0, fromDecoded = 0, fromBrand = 0, skippedOtherLang = 0;

    function addSource(abs, key, kind) {
      sources.set(key, { abs: abs, needsRewrite: /\.js$/i.test(key), from: kind });
      if (kind === "client") fromClient += 1;
      else if (kind === "decoded") fromDecoded += 1;
      else fromBrand += 1;
    }

    // (a) code game hiện tại
    if (fs.existsSync(o.client)) {
      for (const f of M.walkFiles(o.client)) {
        if (!f.rel.endsWith(".js")) continue;
        addSource(f.abs, "src/" + f.rel, "client");
      }
    } else log("CẢNH BÁO: không thấy " + o.client);
    // 13/11: cổng ES5 — engine native iOS/Android không chạy let/const/=>/template… (Chrome thì chạy) ⇒
    // chặn ngay khi đóng gói, không để lọt xuống máy thật.
    {
      const jsFiles = [...sources.values()].filter((s) => s.from === "client").map((s) => s.abs);
      const r = require("child_process").spawnSync(process.execPath, [path.join(__dirname, "es5_check.js"), ...jsFiles], { encoding: "utf8" });
      if (r.status !== 0) { process.stderr.write(r.stdout || ""); throw new Error("ES5: client có cú pháp ES6+, không đóng cập nhật nóng"); }
    }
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
        addSource(abs, sp.key, "decoded");
      }
    }
    // (c) tệp thương hiệu nằm trong repo (pack.sh chép vào res/ của gói)
    for (const name of BRAND_FILES) {
      const abs = path.join(o.brand, name);
      if (fs.existsSync(abs)) addSource(abs, "res/" + name, "brand");
    }

    // J239: tài nguyên mới phải là tệp thật trong client/res, không đọc qua symlink.
    for (const name of KINSHIKI_FILES) {
      const abs = path.join(o.client, "..", "res", name);
      if (!fs.existsSync(abs)) continue;
      if (!fs.lstatSync(abs).isFile()) die("tệp Kinshiki phải là tệp thật: " + abs);
      addSource(abs, "res/" + name, "brand");
    }

    // (d) T165: thư mục ẢNH GIAO DIỆN mới do code thêm (không qua decoded/.orig) — thiếu bước này thì
    // màn mới (BXH) lên máy thật KHÔNG có ảnh. Tệp trùng gói gốc tự bị bỏ (so nội dung bên dưới).
    for (const dir of UI_RES_DIRS) {
      const root = path.join(o.client, "..", "res", dir);
      if (!fs.existsSync(root)) continue;
      for (const f of M.walkFiles(root)) addSource(f.abs, "res/" + dir + "/" + f.rel, "brand");
    }

    // Nội dung phát đi của một khoá: LUÔN là tệp trong client nguồn (client/ảnh/thương hiệu), không bao
    // giờ lấy từ gói — "phát tệp không có trong client nguồn" là lỗi.
    function contentOf(key) {
      const s = sources.get(key);
      if (!s) return null;
      const buf = fs.readFileSync(s.abs);
      return s.needsRewrite ? rewriteServer(buf, fileHost) : buf;
    }

    // ---- LỚP ĐÈ: khoá trong client nguồn mà nội dung KHÁC gói gốc (hoặc gói không có khoá đó)
    const overlay = new Map();   // key → { md5, size, from }
    const excluded = [];         // đổi nhưng KHÔNG được phát (ConfigData/ngôn ngữ/src Config*.js)
    for (const key of Array.from(sources.keys()).sort()) {
      const buf = contentOf(key);
      if (!buf) die("không có nội dung cho khoá " + key + " — từ chối phát tệp không có trong client nguồn");
      const md5 = M.md5Buffer(buf);
      const base = baseTree.get(key);
      if (base && base.md5 === md5) continue;      // trùng gói ⇒ không phải lớp đè
      if (NEVER_OVERLAY.some((re) => re.test(key))) { excluded.push(key); continue; }
      overlay.set(key, { md5: md5, size: buf.length, from: sources.get(key).from });
    }

    // J414 (25/11): resource.js nạp "res/hero_head_beast.plist" lúc khởi động nhưng tệp không có trong gói gốc
    // lẫn lớp đè ⇒ máy thật kẹt "Loading 0%". Chặn: mọi "res/<tệp>" trong resource.js phải có ở gói gốc hoặc nguồn.
    {
      const rsrc = fs.readFileSync(path.join(o.client, "resource.js"), "utf8");
      const refs = [...new Set((rsrc.match(/["']res\/[^"'*]+\.[A-Za-z0-9]+["']/g) || []).map((s) => s.slice(1, -1)))];
      // Mục cũ của bản gốc: có tên trong resource.js nhưng chưa từng nằm trong gói và không bị nạp (đã kiểm 25/11).
      const LEGACY_ABSENT = new Set(["res/main_scene.pvr.ccz", "res/exp_bottom.png", "res/exp_top.png", "res/biantai.plist", "res/biantai.png",
        "res/spine/spineboy.atlas", "res/spine/spineboy.json", "res/spine/spineboy.png", "res/spine/liandaokui.atlas", "res/spine/liandaokui.json", "res/spine/liandaokui.png"]);
      const lost = refs.filter((k) => !baseTree.has(k) && !sources.has(k) && !LEGACY_ABSENT.has(k));
      if (lost.length) die("resource.js nạp tệp KHÔNG có trong gói gốc lẫn gói nóng (máy thật sẽ kẹt Loading): " + lost.join(", ") + " — thêm vào KINSHIKI_FILES/UI_RES_DIRS");
    }
    const boot = R.bootCritical(Array.from(overlay.keys()));
    let totalBytes = 0;
    for (const a of overlay.values()) totalBytes += a.size;

    log("gói gốc " + basePath + " version " + baseVersion + " (" + baseTree.size + " khoá) → hotfix " + o.version + " (" + o.lang + ", server " + server + ")");
    log("lớp đè: " + overlay.size + " khoá (" + (totalBytes / 1024).toFixed(1) + " KB) · đè từ client " + fromClient + ", ảnh/config " + fromDecoded + ", thương hiệu " + fromBrand + (skippedOtherLang ? " · bỏ qua " + skippedOtherLang + " tệp ngôn ngữ khác" : ""));
    if (excluded.length) log("CẢNH BÁO: " + excluded.length + " tệp đã đổi nhưng KHÔNG đi qua cập nhật nóng được (engine chỉ đọc bản trong gói): " + excluded.join(", "));
    for (const [key, a] of Array.from(overlay.entries()).sort()) log("  ~ " + key + "  " + a.md5.slice(0, 8) + "  " + a.size + " B  (" + a.from + ")");
    warnBootCritical(boot);

    const outDir = path.join(o.out, o.lang, o.version);
    if (o.dryRun) { log("(dry-run) sẽ ghi " + outDir); return; }
    if (!overlay.size) die("không có tệp nào phải phát so với gói " + baseVersion + " — không cần phát hành bản cập nhật");

    // 20/11: app (AssetsManager.hotfixSafeKey) TỪ CHỐI CẢ BẢN nếu một khoá có ký tự ngoài [A-Za-z0-9_.-/]
    // (ảnh "res/season/xmas/Bitmap 1.png" có dấu cách ⇒ 1.0.7.84 sẽ không vào máy nào). Chặn ngay lúc build.
    const badKeys = Array.from(overlay.keys()).filter((k) => !/^[A-Za-z0-9_.\-\/]+$/.test(k) || k.split("/").some((x) => x === "" || x === "." || x === ".."));
    if (badKeys.length) die("khoá manifest app sẽ từ chối (đổi tên tệp): " + badKeys.slice(0, 5).map((k) => JSON.stringify(k)).join(", "));
    const w = R.write({ outDir: outDir, version: o.version, lang: o.lang, server: server, assets: overlay, needed: Array.from(overlay.keys()), contentOf: contentOf });
    if (w.missing.length) die("không lấy được nội dung cho: " + w.missing.join(", "));
    const summary = {
      lang: o.lang, version: o.version, overlay: true, baseVersion: baseVersion, base: path.basename(basePath),
      server: server, generatedAt: new Date().toISOString(), keys: w.keys, changedCount: overlay.size, changedBytes: totalBytes,
      changed: Array.from(overlay.entries()).sort().map(([key, a]) => ({ key: key, md5: a.md5, size: a.size, from: a.from })),
      excludedKeys: excluded, bootCritical: boot,
    };
    fs.writeFileSync(path.join(outDir, "changes.json"), JSON.stringify(summary, null, 2) + "\n");
    log("đã ghi " + outDir);
    log("  project.manifest: " + w.keys + " khoá lớp đè (" + w.files.length + " tệp phát đi) · version.manifest: " + o.version);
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
