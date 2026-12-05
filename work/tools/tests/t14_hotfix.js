#!/usr/bin/env node
// T14 (J49) — CẬP NHẬT NÓNG thật cho bản native: kiểm công cụ (make.js/rollback.js), máy chủ phát tệp,
// script phát hành/lùi bản, và phần client (qua sandbox ở t14_client.js).
//
//   PGDATABASE=ninja_test MOCK_PORT=34701 T14_SCHEMA=j80 node work/tools/tests/t14_hotfix.js
//
// Phủ những gì người dùng yêu cầu (J49 + J49b):
//   A. CLIENT (sandbox): mất mạng / tải dở / manifest hỏng / bản cũ nhiều phiên bản ⇒ không thoát app,
//      không kẹt; cache writable cũ hơn gói thì package thắng, mới hơn gói thì giữ cache; có đối chứng âm
//      bằng NGUYÊN VĂN AssetsManager.js của tag deployed-1.0.4.
//   B. make.js: manifest đúng md5/size của tệp engine nạp, chỉ gồm tệp PHẢI PHÁT; bộ phát hành cài được
//      từ MỌI bản đã phát trước (không chỉ từ gói) — ca 1.0.5.1 sửa a, 1.0.5.2 trả a về như gói; thiếu
//      danh sách bản trước ⇒ báo lỗi rõ; cảnh báo khi đụng tệp KHỞI ĐỘNG.
//   C. Máy chủ: phát version.manifest/project.manifest/tệp từ HOTFIX_DIR (symlink `current`); CHỈ phát tệp
//      có trong manifest; chặn traversal/URL mã hoá/symlink thoát thư mục; ngôn ngữ chưa phát hành ⇒ 404.
//   D. MÔ PHỎNG PHÍA MÁY (luật của client AssetsManager.js: chỉ tải khi version server MỚI HƠN, và chỉ
//      tải khoá có md5 KHÁC manifest trong máy): với TỪNG trạng thái máy (gói, 1.0.5.1, 1.0.5.2) mọi tệp
//      cần tải phải GET 200 đúng md5, và sau khi áp thì mọi tệp = nội dung bản đích. Ca: phát 2 bản rồi
//      rollback (roll-forward); ca a về như gói. ĐỐI CHỨNG ÂM: cơ chế lùi symlink CŨ phải FAIL (máy đã
//      nhận bản mới không cập nhật; ép lùi thì 404 tệp bản sau đã đổi).
//   E. Không vỡ luồng đăng nhập/server (signup + Login + PlayerInfo trên mock có bật hotfix).
//
// Ghi chú môi trường: cổng/schema suy ra từ MOCK_PORT qua work/tools/ports.js (mock MOCK_PORT+160, schema
// t<MOCK_PORT>_t14), ghi đè bằng T14_SCHEMA/T14_MOCK_PORT. Không đụng cổng/DB của người dùng (nhờ
// ports.testDatabase + guard).
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const cp = require("child_process");

const PORTS = require("../ports");
const SCHEMA = process.env.T14_SCHEMA || PORTS.schema("t14");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");

const TOOLS = path.join(__dirname, "..");
const REPO = path.join(TOOLS, "../..");
const WORK = path.join(REPO, "work");
const REPORT_DIR = path.join(TOOLS, "reports/T14");
const UPD = require("../hotfix/updater_runner");
const PACK = require("../pack/native_paths");
const M = require("../hotfix/manifest");
const vm = require("vm");

const PORT = PORTS.mockPort(60, "T14_MOCK_PORT");
const SERVER = "127.0.0.1:" + PORT;

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; failures.push(name); console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}
const t = { check: check };
function log(s) { console.log("\n== " + s + " =="); }
function run(cmd, args, opts) {
  try {
    const out = cp.execFileSync(cmd, args, Object.assign({ encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] }, opts || {}));
    return { code: 0, out: String(out) };
  } catch (e) {
    return { code: e.status == null ? 1 : e.status, out: String((e.stdout || "") + (e.stderr || "")) };
  }
}
function mkJson(p, obj) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(obj)); }
function md5(buf) { return require("crypto").createHash("md5").update(buf).digest("hex"); }
function readJson(p) { return JSON.parse(fs.readFileSync(p, "utf8")); }
function manifestAssets(p) {
  const m = new Map();
  for (const [k, a] of Object.entries(readJson(p).assets)) m.set(k, { md5: String(a.md5), size: Number(a.size) });
  return m;
}

// ------------------------------------------------------------------ dựng "gói gốc" giả (nhỏ, đủ mọi tư thế)
// J58: hình dạng ĐÚNG thế lệch đo trên 2 gói 1.0.5 thật — 615 khoá chỉ có ở APK (res/BGM/*.mp3), 2 khoá
// chỉ có ở IPA, 39 khoá khác md5 (32 src/Config*.js, res/ConfigData.json, 2 tệp res/language, 4 ảnh).
const BGM_KEYS = 615, CONFIG_JS = 32, LANG_FILES = 2, PIC_FILES = 4;
const pad4 = (n) => String(n).padStart(4, "0");

function buildBase(root) {
  const mk = (rel, data) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
  mk("src/a.js", "var A = 1;\n");
  mk("src/b.js", "var B = 1;\n");
  mk("src/resource.js", "var res = {};\n");   // = client giả (writeClient) ⇒ không thành khoá đè
  mk("src/modules/login/LogoScene.js", "var LOGO = 1;\n");   // J55: tên NẰM TRONG danh sách JS native xoá
  mk("res_vn/src/vn_only.js", "var VN = 1;\n");        // chỉ có bản vn (như 32 Config*.js của gói thật)
  mk("res/img.png", "PNGOLD");
  mk("res/hokage_naruto_logo.png", "LOGO");
  mk("res/ConfigData.json", '{"v":1}');
  for (let i = 0; i < LANG_FILES; i += 1) mk("res/language/lang" + i + ".json", '{"l":1}');
  for (let i = 0; i < CONFIG_JS; i += 1) mk("res_vn/src/Config" + pad4(i) + ".js", "var CFG" + i + " = 1;\n");
  for (let i = 0; i < PIC_FILES; i += 1) mk("res/pic" + i + ".png", "PIC" + i);
  for (let i = 0; i < BGM_KEYS; i += 1) mk("res/BGM/bgm_" + pad4(i) + ".mp3", "MP3-" + i);
  mkJson(path.join(root, "res/project.manifest"), {
    version: "1.0.5", packageUrl: "http://" + SERVER + "/static/hotfix/vn/",
    remoteManifestUrl: "http://" + SERVER + "/static/hotfix/vn/project.manifest",
    remoteVersionUrl: "http://" + SERVER + "/static/hotfix/vn/version.manifest", assets: {}, searchPaths: [],
  });
  return root;
}

// Gói iOS tương ứng: thiếu 615 khoá res/BGM, thêm 2 khoá riêng, 39 khoá khác md5 (ConfigData/ngôn ngữ/
// 32 src/Config*.js/4 ảnh). Manifest TRONG GÓI của từng nền tảng do pack/manifest.js ghi riêng.
function buildIosBase(iosRoot, androidRoot) {
  fs.cpSync(androidRoot, iosRoot, { recursive: true });
  fs.rmSync(path.join(iosRoot, "res/BGM"), { recursive: true, force: true });
  const mk = (rel, data) => { const p = path.join(iosRoot, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
  mk("res/ConfigData.json", '{"v":"ios"}');
  for (let i = 0; i < LANG_FILES; i += 1) mk("res/language/lang" + i + ".json", '{"l":"ios"}');
  for (let i = 0; i < CONFIG_JS; i += 1) mk("res_vn/src/Config" + pad4(i) + ".js", "var CFG" + i + " = 2;\n");
  for (let i = 0; i < PIC_FILES; i += 1) mk("res/pic" + i + ".png", "PIC-ios-" + i);
  mk("res/ios_only_1.png", "IOS1");
  mk("res/ios_only_2.png", "IOS2");
  return iosRoot;
}

// "cây client hiện tại" — tham số để dựng từng bản phát hành
function writeClient(tmp, files) {
  const dir = path.join(tmp, "client");
  for (const [rel, data] of Object.entries(files)) {
    if (data === null) { try { fs.unlinkSync(path.join(dir, rel)); } catch (e) { /* chưa có */ } continue; }
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, data);
  }
  // make.js (J414) đọc client/resource.js để kiểm res/<tệp> nạp lúc khởi động ⇒ client giả phải có tệp này.
  if (!fs.existsSync(path.join(dir, "resource.js"))) fs.writeFileSync(path.join(dir, "resource.js"), "var res = {};\n");
  return dir;
}

function buildDecoded(tmp) {
  const mk = (rel, data) => { const p = path.join(tmp, "decoded", rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
  mk("res/img.orig.png", "PNGOLD");                     // bản sao lưu của ảnh cũ (quy ước pack.sh)
  mk("res/img.png", "PNGNEW");                          // đổi 1 ảnh
  // J58: đã đổi nhưng KHÔNG BAO GIỜ được vào lớp đè (engine chỉ đọc bản trong gói).
  mk("res/ConfigData.orig.json", '{"v":1}');
  mk("res/ConfigData.json", '{"v":2}');
  for (let i = 0; i < LANG_FILES; i += 1) {
    mk("res/language/lang" + i + ".orig.json", '{"l":1}');
    mk("res/language/lang" + i + ".json", '{"l":2}');
  }
  mk("brand/hokage_naruto_logo.png", "LOGO");
  fs.mkdirSync(path.join(tmp, "brand"), { recursive: true });
  fs.writeFileSync(path.join(tmp, "brand/hokage_naruto_logo.png"), "LOGO");
}

function make(base, tmp, version, clientDir, extra) {
  const args = [path.join(TOOLS, "hotfix/make.js"), "--base", base, "--client", clientDir,
    "--decoded", path.join(tmp, "decoded"), "--brand", path.join(tmp, "brand"),
    "--version", version, "--server", SERVER, "--out", path.join(tmp, "out")].concat(extra || []);
  return run(process.execPath, args);
}

function httpGet(port, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: port, path: rawPath, method: "GET" }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.setTimeout(5000, () => { req.destroy(new Error("timeout")); });
    req.end();
  });
}

// ------------------------------------------------------------------ MÁY NGƯỜI CHƠI = THƯ MỤC THẬT
// Trạng thái máy (manifest trạng thái + tệp đã đè) được dựng thành thư mục trên đĩa rồi chạy BỘ CẬP
// NHẬT THẬT (work/tools/hotfix/updater_runner.js). bundle/ = gói đã cài; writable/ = thư mục ghi của app.
const META = (rel) => rel === "project.manifest" || rel === "version.manifest" || rel === "changes.json" || rel === ".md5sums";

function assetsObject(map) {
  const out = {};
  for (const [k, a] of map) out[k] = { md5: a.md5, size: a.size };
  return out;
}

function pkgState(baseRoot, name) {
  const tree = M.treeFromDir(baseRoot, "vn");
  const assets = new Map(), content = new Map();
  for (const [key, a] of tree) {
    assets.set(key, { md5: a.md5, size: a.size });
    content.set(key, fs.readFileSync(path.join(baseRoot, a.rel)));
  }
  const pm = readJson(path.join(baseRoot, "res/project.manifest"));
  return { name: name || "máy @gói", version: String(pm.version), assets: assets, content: content, fresh: true };
}

// Máy đã nhận các bản trong `relDirs`: manifest = manifest bản cuối, nội dung = gói + tệp của từng bản đè lên.
function stateAfter(baseRoot, relDirs, name) {
  const st = pkgState(baseRoot);
  delete st.fresh;
  for (const d of relDirs) {
    st.version = String(readJson(path.join(d, "project.manifest")).version);
    st.assets = manifestAssets(path.join(d, "project.manifest"));
    for (const f of M.walkFiles(d)) {
      if (META(f.rel)) continue;
      st.content.set(f.rel, fs.readFileSync(f.abs));
    }
  }
  st.name = name || "máy @" + st.version;
  return st;
}

// Dựng máy thành thư mục thật. st.fresh = máy chưa nhận bản nào (không có file trạng thái).
function materializeDevice(dir, baseRoot, st, lang) {
  const L = lang || "vn";
  const bundle = path.join(dir, "bundle");
  const writable = path.join(dir, "writable");
  fs.mkdirSync(writable, { recursive: true });
  fs.cpSync(baseRoot, bundle, { recursive: true });
  if (!st.fresh) {
    const pkgAssets = M.treeFromDir(baseRoot, "vn");
    for (const [key, a] of st.assets) {
      const pkg = pkgAssets.get(key);
      const buf = st.content.get(key);
      if (!buf || (pkg && pkg.md5 === a.md5)) continue;
      const p = path.join(writable, "hf_" + L, key);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, buf);
    }
    const stp = path.join(writable, "hf_" + L + "/project.manifest");
    fs.mkdirSync(path.dirname(stp), { recursive: true });
    fs.writeFileSync(stp, JSON.stringify({ version: st.version, assets: assetsObject(st.assets) }));
  }
  return { bundle: bundle, writable: writable, dir: dir, lang: L };
}

// Nội dung HIỆU LỰC sau khi áp: tệp trong gói + tệp đè trong writable/hf_vn/.
function deviceContent(dev, baseRoot) {
  const out = new Map();
  for (const [key, a] of M.treeFromDir(baseRoot, "vn")) out.set(key, fs.readFileSync(path.join(baseRoot, a.rel)));
  const root = path.join(dev.writable, "hf_" + (dev.lang || "vn"));
  if (fs.existsSync(root)) {
    for (const f of M.walkFiles(root)) {
      if (f.rel === "project.manifest" || f.rel === "_commit.json" || /project\.manifest\.new$/.test(f.rel) || /_commit\.new$/.test(f.rel)) continue;
      out.set(f.rel, fs.readFileSync(f.abs));
    }
  }
  return out;
}

function diffContent(content, targetAssets) {
  const wrong = [];
  for (const [key, a] of targetAssets) {
    const buf = content.get(key);
    if (!buf || md5(buf) !== a.md5) wrong.push(key);
  }
  return wrong;
}

function readJsonBytes(buf) { return JSON.parse(buf.toString("utf8")); }

function tmpFiles(dev) {
  const dir = path.join(dev.writable, "hf_" + (dev.lang || "vn") + "_tmp");
  return fs.existsSync(dir) ? M.walkFiles(dir).map((f) => f.rel) : [];
}

function deviceState(dev) {
  const p = path.join(dev.writable, "hf_" + (dev.lang || "vn") + "/project.manifest");
  return fs.existsSync(p) ? readJson(p).version : null;
}

function runDevice(dev, extra) {
  return UPD.runUpdater(Object.assign({
    bundleDir: dev.bundle, writableDir: dev.writable, lang: dev.lang || "vn",
    serverUrl: "http://" + SERVER + "/", timeoutMs: 40000
  }, extra || {}));
}

// Đột biến code client (đối chứng âm của một luật cụ thể): trả đường dẫn file client đã sửa.
function mutateClient(tmpDir, name, pairs) {
  let src = fs.readFileSync(UPD.CLIENT, "utf8");
  for (const [from, to] of pairs) {
    if (src.indexOf(from) < 0) throw new Error("không thấy đoạn cần đột biến: " + from);
    src = src.split(from).join(to);
  }
  const p = path.join(tmpDir, "client-" + name + ".js");
  fs.writeFileSync(p, src);
  return p;
}

// Chạy KHỐI BOOT của main.js native (native_paths.js) trên máy thật (fileUtils trên đĩa).
// Mỗi lần gọi = MỘT lần mở app ⇒ chạy trước đoạn JS native (xoá res_*/<28 script>) như máy thật.
function runBoot(dev, block) {
  UPD.nativeBootCleanup(dev.writable);
  const fu = UPD.makeFileUtils({ writableDir: dev.writable, bundleDir: dev.bundle }).api;
  const ctx = { jsb: { fileUtils: fu }, Uint8Array: Uint8Array, JSON: JSON, Math: Math, parseInt: parseInt, isNaN: isNaN, String: String };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(block || PACK.BOOT_BLOCK, ctx, { filename: "boot-block.js" });
  return ctx.hotfixBoot;
}

// J56: LogoScene gọi HotfixBoot.done() khi vào được màn đăng nhập — chạy NGUYÊN VĂN client (hoặc bản đột
// biến) với window.hotfixBoot = quyết định của main.js, rồi xem mốc hotfix_boot.json có bị xoá không.
function runHotfixDone(dev, boot, clientFile) {
  const world = UPD.loadClient({ writableDir: dev.writable, bundleDir: dev.bundle, clientFile: clientFile });
  world.ctx.window = world.ctx;
  world.ctx.hotfixBoot = boot;
  const counter = path.join(dev.writable, "hotfix_boot.json");
  const before = fs.existsSync(counter);
  world.ctx.HotfixBoot.done();
  const left = fs.existsSync(counter);
  return { before: before, left: left, cleared: before && !left, written: !before && left };
}

// MỘT lần mở app trên máy: main.js quyết định code nào chạy → bộ cập nhật THẬT chạy → hoặc khởi động lại
// (đã áp bản mới) hoặc vào game bằng code đã chọn. Bản HỎNG trong `broken` = ném lỗi lúc mở (InitScene) nên
// KHÔNG bao giờ tới màn đăng nhập ⇒ LogoScene không gọi HotfixBoot.done().
async function openApp(dev, opts) {
  const o = opts || {};
  const boot = runBoot(dev, o.block);
  const rec = { boot: boot, ran: boot.skipWritable ? "pkg" : "writable", restarted: false, entered: false, hang: false, done: null };
  const r = await runDevice(dev, Object.assign({}, o.deviceOpts, o.clientFile ? { clientFile: o.clientFile } : {}));
  rec.restarted = r.restarted === true;
  rec.entered = r.entered === true;
  rec.errors = r.errors || [];
  if (rec.restarted) return rec;
  // Code đang chạy là bản HỎNG (writable đang giữ version hỏng) ⇒ treo, không tới LogoScene.
  if (rec.ran === "writable" && (o.broken || []).indexOf(boot.version) >= 0) { rec.hang = true; return rec; }
  rec.done = runHotfixDone(dev, boot, o.clientFile);
  return rec;
}

function counterOf(dev) {
  const p = path.join(dev.writable, "hotfix_boot.json");
  return fs.existsSync(p) ? readJson(p) : null;
}

// Search path THẬT sau khi main.js native được native_paths.js sửa: chạy đúng đoạn code vừa nhúng
// (từ "var writable = …" tới setSearchPaths) trên máy = thư mục thật.
function searchPathsOf(dev, ipaMain, keepCounter) {
  const cpMain = path.join(dev.dir, "main.patched.js");
  fs.copyFileSync(ipaMain, cpMain);
  const r = run(process.execPath, [path.join(WORK, "tools/pack/native_paths.js"), cpMain]);
  if (r.code !== 0) return { error: r.out.trim(), paths: null };
  const txt = fs.readFileSync(cpMain, "utf8");
  const from = txt.indexOf("        var writable = jsb.fileUtils.getWritablePath();");
  const endMark = "        jsb.fileUtils.setSearchPaths(searchPaths);";
  const to = txt.indexOf(endMark);
  if (from < 0 || to < 0) return { error: "không thấy khối search path trong main.js đã sửa", paths: null };
  const base = UPD.makeFileUtils({ writableDir: dev.writable, bundleDir: dev.bundle }).api;
  let captured = null;
  const fu = {
    getWritablePath: base.getWritablePath, getFileSize: base.getFileSize,
    getDataFromFile: base.getDataFromFile, writeStringToFile: base.writeStringToFile,
    removeFile: base.removeFile, purgeCachedEntries: base.purgeCachedEntries,
    getSearchPaths: function() { return ["res_vn/", "res_common/"]; },
    setSearchPaths: function(p) { captured = p; },
  };
  const ctx = { jsb: { fileUtils: fu }, Uint8Array: Uint8Array, JSON: JSON, Math: Math, parseInt: parseInt, isNaN: isNaN, String: String,
    cc: { sys: { localStorage: { getItem: function() { return null; }, setItem: function() {} } } } };
  ctx.window = ctx;
  if (!keepCounter) { try { fs.unlinkSync(path.join(dev.writable, "hotfix_boot.json")); } catch (e) { /* chưa có */ } }
  vm.createContext(ctx);
  vm.runInContext(txt.slice(from, to + endMark.length), ctx, { filename: "main-searchpaths.js" });
  return { error: null, paths: captured, boot: ctx.hotfixBoot };
}

// Tệp hiệu lực engine nạp cho `key`: theo ĐÚNG thứ tự search path (tuyệt đối = writable, còn lại = gói).
function resolveKey(paths, dev, key) {
  for (const sp of paths || []) {
    const abs = sp.charAt(0) === "/" ? path.join(sp, key) : path.join(dev.bundle, sp, key);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return { abs: abs, text: fs.readFileSync(abs, "utf8"), via: sp };
  }
  return null;
}

// Bộ "KIỂU CŨ" (J52): manifest liệt kê TOÀN BỘ khoá của gói (3.638 khoá) ∪ lớp đè, KHÔNG có cờ overlay —
// đúng thứ đã chặn iOS (615 khoá chỉ có ở APK thành "phải tải" ⇒ 404). `extraKeys` = khoá liệt kê nhưng
// KHÔNG có tệp trong bộ (mô phỏng bộ phát hành thiếu tệp của bản trước).
function buildJ52Bundle(fromDir, baseRoot, dir, version, extraKeys) {
  fs.mkdirSync(dir, { recursive: true });
  const pm = readJson(path.join(fromDir, "project.manifest"));
  const pkgTree = M.treeFromDir(baseRoot, "vn");
  const pkgPm = readJson(path.join(baseRoot, "res/project.manifest"));
  const assets = Object.assign({}, pkgPm.assets, pm.assets);
  for (const k of extraKeys || []) {
    const a = pkgTree.get(k);
    if (a) assets[k] = { md5: a.md5, size: a.size };
  }
  const proj = Object.assign({}, pm, { version: version, assets: assets });
  delete proj.overlay;
  fs.writeFileSync(path.join(dir, "project.manifest"), JSON.stringify(proj));
  fs.writeFileSync(path.join(dir, "version.manifest"), JSON.stringify({
    version: version, packageUrl: pm.packageUrl, remoteManifestUrl: pm.remoteManifestUrl, remoteVersionUrl: pm.remoteVersionUrl,
  }));
  for (const f of M.walkFiles(fromDir)) {
    if (META(f.rel)) continue;
    const d = path.join(dir, f.rel);
    fs.mkdirSync(path.dirname(d), { recursive: true });
    fs.copyFileSync(f.abs, d);
  }
  return dir;
}

function setCurrent(remoteRoot, version) {   // đổi symlink kiểu CŨ (chỉ để đối chứng âm)
  const d = path.join(remoteRoot, "vn");
  try { fs.unlinkSync(path.join(d, "current")); } catch (e) { /* chưa có */ }
  fs.symlinkSync("releases/" + version, path.join(d, "current"));
}

async function main() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "t14-hotfix-"));
  const base = buildBase(path.join(tmp, "base"));
  buildDecoded(tmp);
  const rPack = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--root", base, "--version", "1.0.5", "--server", SERVER]);
  console.log("T14 hotfix — schema " + SCHEMA + ", cổng " + PORT + ", tmp " + tmp + " (" + rPack.code + ")");

  // ================================================================ A. client (sandbox)
  log("A. Client: không thoát app / không kẹt khi lỗi cập nhật");
  // A. TĨNH + MD5: bộ tải cũ đã bị xoá, chỉ dùng API đã kiểm trên máy thật
  const clientSrc = fs.readFileSync(path.join(WORK, "client/src/AssetsManager.js"), "utf8");
  check("client: KHÔNG còn dựng jsb.AssetsManager/Downloader (máy thật đứng ở DOWNLOADING_VERSION)",
    clientSrc.indexOf("new jsb.AssetsManager") < 0 && clientSrc.indexOf("jsb.EventAssetsManager") < 0 &&
    clientSrc.indexOf("jsb.Downloader") < 0 && clientSrc.indexOf("new jsb.Downloader") < 0);
  check("client: KHÔNG còn checkUpdate()/downloadFailedAssets/EventListenerAssetsManager",
    clientSrc.indexOf("checkUpdate(") < 0 && clientSrc.indexOf("downloadFailedAssets") < 0 && clientSrc.indexOf("EventListenerAssetsManager") < 0);
  check("client: KHÔNG còn watchdog 12 giây", clientSrc.indexOf("startWatchdog") < 0 && !/scheduleOnce\([^;]{0,80},\s*12\s*\)/.test(clientSrc));
  check("client: KHÔNG còn đường thoát app khi lỗi cập nhật", clientSrc.indexOf("cc.director.end") < 0);
  const usedFs = Array.from(new Set((clientSrc.match(/jsb\.fileUtils\.[A-Za-z0-9_]+/g) || []).map((x) => x.split(".").pop())));
  const badFs = usedFs.filter((n) => UPD.ALLOWED_FS.indexOf(n) < 0);
  check("client chỉ dùng API fileUtils đã kiểm trên máy thật", badFs.length === 0, "dùng: " + usedFs.join(",") + (badFs.length ? " · lạ: " + badFs.join(",") : ""));
  const WW = UPD.loadClient({ writableDir: tmp, bundleDir: base });
  let md5Bad = [];
  for (const n of [0, 1, 55, 56, 63, 64, 65, 120, 1000, 65537]) {
    const buf = require("crypto").randomBytes(n);
    if (WW.ctx.HotfixMD5.hash(new Uint8Array(buf)) !== md5(buf)) md5Bad.push(n);
  }
  check("MD5 thuần JS khớp crypto ở mọi kích thước (0..64 KiB, ranh giới padding)", md5Bad.length === 0, md5Bad.join(","));
  const big2m = new Uint8Array(2 * 1024 * 1024);
  for (let i = 0; i < big2m.length; i += 1) big2m[i] = i & 255;
  const t0 = Date.now();
  const bigMd5 = WW.ctx.HotfixMD5.hash(big2m);
  const bigMs = Date.now() - t0;
  check("MD5 file 2 MB nhanh (< 2000 ms) và đúng", bigMs < 2000 && bigMd5 === md5(Buffer.from(big2m)), bigMs + " ms");
  check("so version theo từng phần số (thiếu phần = 0; 1.0.5.10 > 1.0.5.9)",
    WW.ctx.HotfixVersion.compare("1.0.5.10", "1.0.5.9") === 1 && WW.ctx.HotfixVersion.compare("1.0.5", "1.0.5.0") === 0 &&
    WW.ctx.HotfixVersion.appPart("1.0.5.3") === "1.0.5");
  check("client TỪ CHỐI khoá manifest không an toàn (../, tuyệt đối, \\, NUL)",
    WW.ctx.hotfixSafeKey("../evil.js") === false && WW.ctx.hotfixSafeKey("src/../../evil.js") === false &&
    WW.ctx.hotfixSafeKey("/etc/passwd") === false && WW.ctx.hotfixSafeKey("src\\a.js") === false &&
    WW.ctx.hotfixSafeKey("src/a.js") === true);
  check("client cần api fileUtils + XHR (điều kiện bật cập nhật trên native)", /cc\.loader\.getXMLHttpRequest/.test(clientSrc) && /jsb\.fileUtils/.test(clientSrc));


  // ================================================================ B. make.js
  log("B. make.js: sinh LỚP ĐÈ (chỉ khoá khác gói gốc), không cần biết bản trước");
  let clientDir = writeClient(tmp, { "a.js": "var A = 2;\n" });
  const r1 = make(base, tmp, "1.0.5.1", clientDir, []);
  check("make.js chạy được trên gói gốc giả (J58: KHÔNG cần danh sách bản đã phát)", r1.code === 0, r1.code ? r1.out.split("\n").slice(-25).join(" | ") : "");
  const out1 = path.join(tmp, "out/vn/1.0.5.1");
  const pm1 = readJson(path.join(out1, "project.manifest"));
  const vm1 = readJson(path.join(out1, "version.manifest"));
  check("project.manifest version = 1.0.5.1", pm1.version === "1.0.5.1");
  check("version.manifest version = project.manifest version", vm1.version === pm1.version);
  check('J58: manifest phát đi mang cờ "overlay": true (bộ phát = lớp đè)', pm1.overlay === true);
  const expectKeys = ["res/img.png", "src/a.js"];
  check("manifest CHỈ chứa khoá ĐÈ (khác gói gốc): " + expectKeys.join(","),
    JSON.stringify(Object.keys(pm1.assets).sort()) === JSON.stringify(expectKeys), Object.keys(pm1.assets).sort().join(","));
  check("khoá TRÙNG gói KHÔNG vào manifest (src/b.js, LogoScene, src/vn_only.js, logo, 615 khoá res/BGM)",
    !pm1.assets["src/b.js"] && !pm1.assets["src/modules/login/LogoScene.js"] && !pm1.assets["src/vn_only.js"] &&
    !pm1.assets["res/hokage_naruto_logo.png"] && !Object.keys(pm1.assets).some((k) => k.indexOf("res/BGM/") === 0));
  check("md5 của src/a.js trong manifest = md5 tệp phát đi", pm1.assets["src/a.js"].md5 === md5(fs.readFileSync(path.join(out1, "src/a.js"))));
  check("md5 của res/img.png trong manifest = md5 ảnh mới", pm1.assets["res/img.png"].md5 === md5(Buffer.from("PNGNEW")));
  const changes1 = readJson(path.join(out1, "changes.json"));
  const changed1 = changes1.changed.map((c) => c.key).sort();
  check("bộ 1.0.5.1 ĐÚNG tệp đã đổi (ảnh + 1 JS)", JSON.stringify(changed1) === JSON.stringify(expectKeys), changed1.join(","));
  const shipped1 = M.walkFiles(out1).map((f) => f.rel).filter((r) => !/^(version\.manifest|project\.manifest|changes\.json|\.md5sums)$/.test(r)).sort();
  check("bộ phát chỉ có ĐÚNG tệp lớp đè (không kèm tệp của gói)", JSON.stringify(shipped1) === JSON.stringify(expectKeys), shipped1.join(","));
  check("KHÔNG phát tệp không đổi (src/b.js, logo)", !fs.existsSync(path.join(out1, "src/b.js")) && !fs.existsSync(path.join(out1, "res/hokage_naruto_logo.png")));
  // "Từ chối phát file không có trong client nguồn": mọi khoá phát đi phải có tệp ở client/ảnh/thương hiệu.
  const sourceKeys = new Set(["res/hokage_naruto_logo.png"]);
  for (const f of M.walkFiles(clientDir)) sourceKeys.add("src/" + f.rel);
  for (const f of M.walkFiles(path.join(tmp, "decoded"))) {
    if (!/\.orig\.[^/]+$/.test(f.rel)) continue;
    const sp = M.splitPrefix(f.rel.replace(/\.orig\./, "."), "vn");
    if (sp) sourceKeys.add(sp.key);
  }
  const notSourced = Object.keys(pm1.assets).filter((k) => !sourceKeys.has(k));
  check("mọi khoá manifest đều có tệp trong client nguồn (không phát tệp lấy từ gói)", notSourced.length === 0, notSourced.join(","));
  check("KHÔNG BAO GIỜ đưa ConfigData/ngôn ngữ/src Config*.js vào lớp đè (dù client đã đổi) + cảnh báo rõ",
    !pm1.assets["res/ConfigData.json"] && !pm1.assets["res/language/lang0.json"] &&
    JSON.stringify((changes1.excludedKeys || []).sort()) === JSON.stringify(["res/ConfigData.json", "res/language/lang0.json", "res/language/lang1.json"]) &&
    /CẢNH BÁO/.test(r1.out), (changes1.excludedKeys || []).join(","));
  check("manifest KHÔNG chứa tệp chỉ có ở bản web (work/client/res khác)", Object.keys(pm1.assets).indexOf("res/aboard.png") < 0);
  const vf1 = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), out1, "--write-sums"]);
  check("hotfix_verify PASS trên bộ hợp lệ (lớp đè: mọi khoá đều có tệp)", vf1.code === 0, vf1.out.trim().slice(0, 120));
  const badDir = path.join(tmp, "badrel/vn/1.0.5.1");
  fs.mkdirSync(path.dirname(badDir), { recursive: true });
  fs.cpSync(out1, badDir, { recursive: true });
  fs.writeFileSync(path.join(badDir, "src/a.js"), "TAMPERED");
  const vf2 = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), badDir]);
  check("ĐỐI CHỨNG ÂM: sửa 1 byte trong bộ phát hành ⇒ hotfix_verify FAIL", vf2.code !== 0);
  fs.writeFileSync(path.join(badDir, "src/a.js"), fs.readFileSync(path.join(out1, "src/a.js")));
  fs.writeFileSync(path.join(badDir, "src/la.js"), "var LA = 1;\n");
  const vf3 = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), badDir]);
  check("ĐỐI CHỨNG ÂM: tệp lạ trong bộ phát hành ⇒ hotfix_verify FAIL", vf3.code !== 0);
  check("chặn version bằng version gói", make(base, tmp, "1.0.5", clientDir, []).code !== 0);
  check("chặn version nhỏ hơn gói", make(base, tmp, "1.0.5.0", clientDir, []).code !== 0);
  check("chặn hotfix của bản app khác (1.0.6.1 cho gói 1.0.5)", make(base, tmp, "1.0.6.1", clientDir, []).code !== 0);
  const rPrev = make(base, tmp, "1.0.5.8", clientDir, ["--prev", out1]);
  check("J58: --prev/--prev-dir KHÔNG còn dùng ⇒ báo lỗi tham số lạ (lớp đè mỗi bản tự đủ)",
    rPrev.code !== 0 && /tham số lạ/.test(rPrev.out) && /--prev/.test(rPrev.out), rPrev.out.trim().split("\n")[0]);
  const rTags = run(process.execPath, [path.join(TOOLS, "hotfix/make.js"), "--base-tag", "deployed-1.0.4", "--version", "1.0.4.1", "--dist", path.join(tmp, "distrong")]);
  check("--base-tag thiếu gói trong dist ⇒ báo lỗi rõ, không bịa manifest", rTags.code !== 0 && /dist|native-gate/.test(rTags.out) && !/OK:/.test(rTags.out), rTags.out.trim().split("\n")[0]);

  // ---- 1.0.5.2: a.js TRẢ VỀ như gói, b.js đổi, thêm tệp mới src/new.js
  clientDir = writeClient(tmp, { "a.js": "var A = 1;\n", "b.js": "var B = 2;\n", "new.js": "var NEW = 1;\n" });
  const r2 = make(base, tmp, "1.0.5.2", clientDir, []);
  check("make.js 1.0.5.2 chạy được (không cần --prev)", r2.code === 0, r2.code ? r2.out.split("\n").slice(-4).join(" | ") : "");
  const out2 = path.join(tmp, "out/vn/1.0.5.2");
  const changes2 = readJson(path.join(out2, "changes.json"));
  const changed2 = changes2.changed.map((c) => c.key).sort();
  check("lớp đè 1.0.5.2 KHÔNG còn src/a.js (nội dung trùng gói ⇒ rời lớp đè)",
    changed2.indexOf("src/a.js") < 0 && !fs.existsSync(path.join(out2, "src/a.js")), changed2.join(","));
  check("lớp đè 1.0.5.2 = ảnh + src/b.js + src/new.js",
    JSON.stringify(changed2) === JSON.stringify(["res/img.png", "src/b.js", "src/new.js"]), changed2.join(","));
  check("bộ 1.0.5.2 KHÔNG phát tệp không đổi (src/vn_only.js, logo)", !fs.existsSync(path.join(out2, "src/vn_only.js")) && !fs.existsSync(path.join(out2, "res/hokage_naruto_logo.png")));
  const vf4 = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), out2, "--write-sums"]);
  check("hotfix_verify PASS trên bộ 1.0.5.2", vf4.code === 0, vf4.out.trim().slice(0, 120));
  const noFileDir = path.join(tmp, "nofilerel/vn/1.0.5.2");
  fs.mkdirSync(path.dirname(noFileDir), { recursive: true });
  fs.cpSync(out2, noFileDir, { recursive: true });
  const pmNF = readJson(path.join(noFileDir, "project.manifest"));
  pmNF.assets["src/a.js"] = { md5: md5(Buffer.from("var A = 1;\n")), size: 11 };
  fs.writeFileSync(path.join(noFileDir, "project.manifest"), JSON.stringify(pmNF));
  const vf5 = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), noFileDir]);
  check("ĐỐI CHỨNG ÂM: manifest lớp đè liệt kê khoá KHÔNG có tệp ⇒ hotfix_verify FAIL (chặn 404 trên máy)",
    vf5.code !== 0 && /KHÔNG có tệp/.test(vf5.out), vf5.out.trim().slice(0, 140));

  // ---- cảnh báo tệp KHỞI ĐỘNG
  const bootClient = writeClient(tmp + "/boot", { "AssetsManager.js": "// bản sửa bộ nạp\n", "a.js": "var A = 9;\n" });
  const rBoot = run(process.execPath, [path.join(TOOLS, "hotfix/make.js"), "--base", base, "--client", bootClient,
    "--decoded", path.join(tmp, "decoded"), "--brand", path.join(tmp, "brand"), "--version", "1.0.5.6",
    "--server", SERVER, "--out", path.join(tmp, "outboot")]);
  check("make.js CẢNH BÁO RÕ khi bộ phát hành đụng tệp KHỞI ĐỘNG (AssetsManager.js)", rBoot.code === 0 && /CẢNH BÁO/.test(rBoot.out) && /AssetsManager\.js/.test(rBoot.out) && /KHỞI ĐỘNG/.test(rBoot.out));
  const bootChanges = rBoot.code === 0 ? readJson(path.join(tmp, "outboot/vn/1.0.5.6/changes.json")) : { bootCritical: [] };
  check("changes.json ghi bootCritical cho tệp khởi động", (bootChanges.bootCritical || []).indexOf("src/AssetsManager.js") >= 0, (bootChanges.bootCritical || []).join(","));
  const bootWarn = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", path.join(tmp, "outboot/vn/1.0.5.6"), "--dry-run"], { env: Object.assign({}, process.env, { SSH_BIN: "/bin/false" }) });
  check("hotfix.sh CẢNH BÁO RÕ khi bộ phát hành đụng tệp KHỞI ĐỘNG", bootWarn.code === 0 && /CẢNH BÁO/.test(bootWarn.out) && /AssetsManager\.js/.test(bootWarn.out), bootWarn.out.split("\n").filter((l) => /CẢNH BÁO/.test(l)).join(" | "));

  // base là GÓI NÉN (.apk giả) — đường xử lý khác hẳn thư mục
  fs.writeFileSync(path.join(base, "main.js"), "// main native giả\n");
  const zipPath = path.join(tmp, "base-1.0.5.apk");
  const zipCode = "import zipfile,os,sys\nz=zipfile.ZipFile(sys.argv[1],'w')\nfor dp,_,fs in os.walk(sys.argv[2]):\n    for f in fs:\n        p=os.path.join(dp,f); z.write(p,'assets/'+os.path.relpath(p,sys.argv[2]))\nz.close()\n";
  const rz = run("python3", ["-I", "-c", zipCode, zipPath, base]);
  check("dựng được gói nén giả để kiểm nhánh .apk", rz.code === 0, rz.out.slice(0, 200));
  const rPkg = run(process.execPath, [path.join(TOOLS, "hotfix/make.js"), "--base", zipPath, "--client", clientDir,
    "--decoded", path.join(tmp, "decoded"), "--brand", path.join(tmp, "brand"), "--version", "1.0.5.7",
    "--server", SERVER, "--out", path.join(tmp, "outpkg")]);
  check("make.js đọc gói nén (.apk) như gói thật", rPkg.code === 0, rPkg.out.split("\n").slice(-3).join(" | "));
  if (rPkg.code === 0) {
    const a = readJson(path.join(tmp, "outpkg/vn/1.0.5.7/project.manifest"));
    const b = readJson(path.join(out2, "project.manifest"));
    check("manifest từ gói nén = manifest từ thư mục (cùng md5 toàn bộ khoá)", JSON.stringify(a.assets) === JSON.stringify(b.assets));
  }

  // ================================================================ C+D. Máy chủ + phát hành
  log("C. Máy chủ: phát tệp từ HOTFIX_DIR, chặn tệp lạ/traversal");
  const remoteRoot = path.join(tmp, "remote");
  const fakeSh = path.join(tmp, "fakessh");
  fs.writeFileSync(fakeSh, '#!/usr/bin/env bash\nargs=("$@")\ncmd="${args[${#args[@]}-1]}"\nexec bash -c "$cmd"\n');
  fs.chmodSync(fakeSh, 0o755);
  const sshEnv = Object.assign({}, process.env, { SSH_BIN: fakeSh, NINJA_VPS: "127.0.0.1", HOTFIX_REMOTE_DIR: remoteRoot });
  const h = new Harness({ schema: SCHEMA, mockPort: PORT, adminPort: PORTS.adminPort(60, "T14_ADMIN_PORT") });
  await h.prepare("t14-owner-pass");   // schema sạch + migration TRƯỚC khi dựng mock

  // D1: --dry-run không được gọi mạng (SSH_BIN=/bin/false)
  const dry = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", out1, "--dry-run"], { env: Object.assign({}, process.env, { SSH_BIN: "/bin/false" }) });
  check("hotfix.sh --dry-run chạy được với SSH_BIN=/bin/false (không gọi mạng)", dry.code === 0, dry.out.split("\n").slice(-2).join(" | "));
  check("hotfix.sh --dry-run KHÔNG tạo thư mục trên 'VPS'", !fs.existsSync(remoteRoot) || fs.readdirSync(remoteRoot).length === 0);
  const dryRb = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--dry-run"], { env: Object.assign({}, process.env, { SSH_BIN: "/bin/false" }) });
  check("hotfix.sh --rollback --dry-run chạy được (không gọi mạng)", dryRb.code === 0);
  check("--rollback --dry-run nói rõ là ROLL-FORWARD (không lùi symlink)", /ROLL-FORWARD/.test(dryRb.out) && /BẢN MỚI/.test(dryRb.out));

  // D2: bản hỏng KHÔNG được đẩy lên
  const badPush = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", badDir], { env: sshEnv });
  check("ĐỐI CHỨNG ÂM: bộ phát hành hỏng ⇒ hotfix.sh từ chối đẩy", badPush.code !== 0 && !fs.existsSync(path.join(remoteRoot, "vn/current")));

  // D3: phát hành thật qua "ssh giả"
  const p1 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", out1], { env: sshEnv });
  check("hotfix.sh phát hành 1.0.5.1 qua ssh giả", p1.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.1", p1.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));

  // D4: bản máy chủ phát
  const svcMock = await h.startMock({ HOTFIX_DIR: remoteRoot, MOCK_LOG_CMDS: "0" });
  check("mock có bật HOTFIX_DIR lên được", !!svcMock);
  const port = h.mockPort;
  let res = await httpGet(port, "/static/hotfix/vn/version.manifest");
  check("GET version.manifest: 200 + version 1.0.5.1 (lấy từ manifest thật)", res.status === 200 && readJsonBytes(res.body).version === "1.0.5.1", "status=" + res.status);
  res = await httpGet(port, "/static/hotfix/vn/res/img.png");
  check("GET ảnh đã đổi: md5 khớp manifest", res.status === 200 && md5(res.body) === changes1.changed.find((c) => c.key === "res/img.png").md5);
  res = await httpGet(port, "/static/hotfix/vn/changes.json");
  check("tệp LẠ trong release (changes.json) bị chặn 404", res.status === 404);
  res = await httpGet(port, "/static/hotfix/en/version.manifest");
  check("ngôn ngữ chưa phát hành ⇒ 404 (client vào game bằng code trong gói)", res.status === 404);
  // J53: thư mục <lang> chưa có `current` ⇒ log "chưa phát hành", KHÔNG in "HỎNG"; manifest mới là HỎNG.
  const logRoot = path.join(tmp, "hotfixlog");
  fs.mkdirSync(path.join(logRoot, "de"), { recursive: true });
  const runLog = () => run(process.execPath, ["-e", 'require(' + JSON.stringify(path.join(WORK, "server/hotfix_store.js")) + ').logStatus()'],
    { env: Object.assign({}, process.env, { HOTFIX_DIR: logRoot }) });
  const logEmpty = runLog();
  check("J53 <lang> chưa có thư mục current ⇒ log 'chưa phát hành', KHÔNG in 'HỎNG'",
    logEmpty.code === 0 && /de chưa phát hành/.test(logEmpty.out) && !/HỎNG/.test(logEmpty.out), logEmpty.out.trim());
  fs.mkdirSync(path.join(logRoot, "vi/releases/1.0.5.1"), { recursive: true });
  fs.writeFileSync(path.join(logRoot, "vi/releases/1.0.5.1/version.manifest"), "{hong");
  fs.writeFileSync(path.join(logRoot, "vi/releases/1.0.5.1/project.manifest"), "{hong");
  fs.symlinkSync("releases/1.0.5.1", path.join(logRoot, "vi/current"));
  const logBad = runLog();
  check("J53 current CÓ mà manifest không đọc được ⇒ vẫn log 'HỎNG'", /vi HỎNG/.test(logBad.out), logBad.out.trim());
  res = await httpGet(port, "/static/hotfix/vn/src/b.js");
  check("tệp không đổi/không nằm trong release ⇒ 404 (không phát bừa)", res.status === 404);
  const trav = [
    "/static/hotfix/vn/../../../../etc/passwd",
    "/static/hotfix/vn/..%2f..%2f..%2f..%2fetc%2fpasswd",
    "/static/hotfix/vn/%2e%2e/%2e%2e/etc/passwd",
    "/static/hotfix/vn//etc/passwd",
    "/static/hotfix/vn/src/../../../../etc/passwd",
    "/static/hotfix/vn/src%2f..%2f..%2f..%2fetc%2fpasswd",
    "/static/hotfix/vn/%2Fetc%2Fpasswd",
  ];
  let travLeak = 0;
  for (const p of trav) {
    const r = await httpGet(port, p);
    if (r.status === 200) { travLeak += 1; console.log("   LỌT: " + p); }
  }
  check("mọi đường traversal (thường + URL mã hoá) đều bị chặn", travLeak === 0, travLeak + " đường lọt");
  // symlink thoát thư mục release (dùng lang riêng để KHÔNG làm bẩn cây phát hành vn)
  const evilDir = path.join(remoteRoot, "en/releases/1.0.5.1");
  fs.mkdirSync(path.join(evilDir, "res"), { recursive: true });
  fs.symlinkSync("/etc/passwd", path.join(evilDir, "res/evil.js"));
  fs.writeFileSync(path.join(evilDir, "res/real.txt"), "x");
  fs.writeFileSync(path.join(evilDir, "version.manifest"), JSON.stringify({ version: "1.0.5.1" }));
  fs.writeFileSync(path.join(evilDir, "project.manifest"), JSON.stringify({
    version: "1.0.5.1", packageUrl: "http://" + SERVER + "/static/hotfix/en/",
    remoteManifestUrl: "http://" + SERVER + "/static/hotfix/en/project.manifest",
    remoteVersionUrl: "http://" + SERVER + "/static/hotfix/en/version.manifest",
    assets: { "res/evil.js": { size: fs.statSync("/etc/passwd").size, md5: "x" }, "res/real.txt": { size: 1, md5: md5(Buffer.from("x")) } },
  }));
  fs.symlinkSync("releases/1.0.5.1", path.join(remoteRoot, "en/current"));
  res = await httpGet(port, "/static/hotfix/en/res/evil.js");
  check("symlink trong release trỏ ra ngoài ⇒ bị chặn (realpath phải nằm trong release)", res.status === 404);
  res = await httpGet(port, "/static/hotfix/en/res/real.txt");
  check("tệp thường trong release của lang khác vẫn phát được (đối chứng dương)", res.status === 200, "status=" + res.status);
  // manifest hỏng
  const frDir = path.join(remoteRoot, "fr/releases/1.0.5.1");
  fs.mkdirSync(frDir, { recursive: true });
  fs.writeFileSync(path.join(frDir, "version.manifest"), JSON.stringify({ version: "1.0.5.1" }));
  fs.writeFileSync(path.join(frDir, "project.manifest"), "{hong json");
  fs.symlinkSync("releases/1.0.5.1", path.join(remoteRoot, "fr/current"));
  res = await httpGet(port, "/static/hotfix/fr/project.manifest");
  check("manifest phát hành hỏng ⇒ 404 rõ ràng (không phát JSON rác)", res.status === 404);

  // ================================================================ D. BỘ CẬP NHẬT THẬT
  log("D. Bộ cập nhật THẬT (client) chạy trong Node: XHR thật tới mock 1.0.5.2 + fileUtils trên đĩa");
  const p2 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", out2], { env: sshEnv });
  check("D0 hotfix.sh phát hành 1.0.5.2 (symlink đổi nguyên tử)", p2.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.2", p2.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));
  const devRoot = path.join(tmp, "devices");
  const stP = pkgState(base, "máy @gói 1.0.5");
  const st1 = stateAfter(base, [out1], "máy @1.0.5.1");
  const target2 = stateAfter(base, [out2], "bản đích 1.0.5.2");
  const needFromPkg = changes2.changed.map((c) => c.key).sort();
  const countUrl = (list, needle) => list.filter((u) => u.indexOf(needle) >= 0).length;

  // D1. cập nhật THƯỜNG: máy mới cài GÓI → 1.0.5.2 (chỉ tải khoá khác gói)
  const dP = materializeDevice(path.join(devRoot, "pkg"), base, stP);
  const req1 = [];
  const rD1 = await runDevice(dP, { request: (r) => { req1.push(r.url); return null; } });
  check("D1 máy ở GÓI: áp xong ⇒ KHỞI ĐỘNG LẠI để nạp code mới (không thoát app)",
    rD1.restarted === true && rD1.entered !== true && rD1.crashed !== true,
    JSON.stringify({ entered: rD1.entered, restarted: rD1.restarted, timeout: rD1.timeout, crashed: rD1.crashed }));
  check("D1 máy ở GÓI: không có lỗi JS trong bộ cập nhật", rD1.errors.length === 0, rD1.errors.join(" | "));
  check("D1 máy ở GÓI: nội dung sau khi áp = ĐÚNG bản đích 1.0.5.2",
    diffContent(deviceContent(dP, base), target2.assets).length === 0, diffContent(deviceContent(dP, base), target2.assets).join(","));
  check("D1 máy ở GÓI: file trạng thái = 1.0.5.2, marker commit đã xoá",
    deviceState(dP) === "1.0.5.2" && !fs.existsSync(path.join(dP.writable, "hf_vn/_commit.json")));
  check("D1 máy ở GÓI: tmp không còn tệp đã chuyển (rename) — chỉ còn danh sách tải",
    tmpFiles(dP).filter((r) => !/_download\.json$/.test(r)).length === 0, tmpFiles(dP).join(","));
  check("D1 máy ở GÓI: chỉ tải khoá KHÁC gói (" + needFromPkg.join(",") + ")",
    JSON.stringify(needFromPkg.map((k) => countUrl(req1, "/" + k) > 0)) === JSON.stringify(needFromPkg.map(() => true)) &&
    countUrl(req1, "/src/a.js") === 0, req1.map((u) => u.replace(/^.*\/vn\//, "")).join(","));
  // ĐỐI CHỨNG DƯƠNG của "đã đúng bản thì thôi": chạy lại máy @1.0.5.2 ⇒ vào game, không tải gì
  const req1b = [];
  const rD1b = await runDevice(dP, { request: (r) => { req1b.push(r.url); return null; } });
  check("D1b máy đã ở 1.0.5.2: KHÔNG tải lại, vào game (chỉ 1 request version.manifest)",
    rD1b.entered === true && rD1b.restarted !== true && countUrl(req1b, "/version.manifest") === 1 && req1b.length === 1, req1b.join(","));

  // D1c. J425 LoginHeal: đăng nhập lỗi 2 lần liên tiếp ở bản 1.0.5.2 ⇒ lần mở sau bỏ lớp đè, tải lại SẠCH đúng bản đó.
  const ls = { hf_login_fail: "2" };
  const req1c = [];
  const rD1c = await runDevice(dP, { localStorage: ls, request: (r) => { req1c.push(r.url); return null; } });
  check("D1c LoginHeal: lỗi đăng nhập 2 lần ⇒ tự chữa: tải lại khoá đè + khởi động lại (không cần gỡ app)",
    rD1c.restarted === true && (rD1c.log || []).some((l) => /tự chữa/.test(l)) &&
    needFromPkg.every((k) => countUrl(req1c, "/" + k) > 0), req1c.map((u) => u.replace(/^.*\/vn\//, "")).join(","));
  check("D1c sau tự chữa: nội dung = ĐÚNG bản 1.0.5.2, đánh dấu đã chữa bản này, xoá bộ đếm",
    deviceState(dP) === "1.0.5.2" && diffContent(deviceContent(dP, base), target2.assets).length === 0 &&
    ls.hf_heal_ver === "1.0.5.2" && ls.hf_login_fail === undefined, JSON.stringify(ls));
  // D1d. ĐỐI CHỨNG lặp: vẫn lỗi ở cùng bản ⇒ KHÔNG chữa lần 2 (không tải lại mỗi lần mở app)
  ls.hf_login_fail = "3";
  const req1d = [];
  const rD1d = await runDevice(dP, { localStorage: ls, request: (r) => { req1d.push(r.url); return null; } });
  check("D1d đã chữa bản 1.0.5.2 rồi ⇒ không chữa lại, vào game (1 request version.manifest)",
    rD1d.entered === true && req1d.length === 1 && !(rD1d.log || []).some((l) => /tự chữa/.test(l)), req1d.join(","));
  // D1e. cờ thiếu config (code trên máy cũ) ⇒ chữa ngay, không cần chờ 2 lần
  const lsReq = { hf_heal_req: "1", hf_heal_ver: "1.0.5.1" };
  const rD1e = await runDevice(dP, { localStorage: lsReq, request: () => null });
  check("D1e ninja thiếu config (hf_heal_req) ⇒ chữa ngay lần mở sau, xoá cờ",
    rD1e.restarted === true && lsReq.hf_heal_req === undefined && lsReq.hf_heal_ver === "1.0.5.2" && deviceState(dP) === "1.0.5.2", JSON.stringify(lsReq));

  // D2. khoá RỜI lớp đè (nội dung trở về như gói) ⇒ xoá tệp đè, KHÔNG tải. ĐỐI CHỨNG ÂM: bỏ vòng xoá.
  const d1 = materializeDevice(path.join(devRoot, "v1051"), base, st1);
  check("D2 máy ở 1.0.5.1 có tệp đè src/a.js (var A = 2)", fs.existsSync(path.join(d1.writable, "hf_vn/src/a.js")));
  const req2 = [];
  const rD2 = await runDevice(d1, { request: (r) => { req2.push(r.url); return null; } });
  check("D2 bản đích không còn khoá src/a.js: KHÔNG tải, vẫn áp bản mới",
    rD2.restarted === true && countUrl(req2, "/src/a.js") === 0, req2.join(","));
  check("D2 tệp đè src/a.js đã bị xoá ⇒ engine đọc lại tệp trong gói",
    !fs.existsSync(path.join(d1.writable, "hf_vn/src/a.js")) && diffContent(deviceContent(d1, base), target2.assets).length === 0);
  // Luật "khoá target có md5 bằng gói ⇒ bỏ qua tải + xoá tệp đè, CHỈ khi manifest gói có đúng khoá đó".
  const planDev = path.join(tmp, "plandev");
  fs.mkdirSync(path.join(planDev, "hf_vn/src"), { recursive: true });
  fs.writeFileSync(path.join(planDev, "hf_vn/src/x.js"), "var X = 1;\n");
  const planOf = (targetAssets, pkgAssets, stAssets) => {
    const W = UPD.loadClient({ writableDir: planDev, bundleDir: base });
    const upd = new W.ctx.HotfixUpdater({});
    upd.target = { assets: targetAssets };
    upd.pkg = { assets: pkgAssets };
    upd.state = stAssets ? { version: "1.0.5.1", assets: stAssets } : null;
    return upd.plan();
  };
  const xmd5 = md5(Buffer.from("var X = 1;\n"));
  const pkgX = { "src/x.js": { md5: xmd5, size: 12 } };
  const stX = { "src/x.js": { md5: "cu", size: 12 } };
  const pPkgEqual = planOf(pkgX, pkgX, stX);
  check("plan: khoá target trùng ĐÚNG gói (manifest gói CÓ khoá) ⇒ không tải, xoá tệp đè",
    pPkgEqual.downloads.length === 0 && JSON.stringify(pPkgEqual.deletes) === JSON.stringify(["src/x.js"]), JSON.stringify(pPkgEqual));
  const pNoPkg = planOf(pkgX, {}, stX);
  check("plan: manifest gói KHÔNG có khoá đó ⇒ vẫn TẢI (không tin md5 ngoài gói)",
    JSON.stringify(pNoPkg.downloads) === JSON.stringify(["src/x.js"]) && pNoPkg.deletes.length === 0, JSON.stringify(pNoPkg));
  const pStale = planOf({ "src/x.js": { md5: "moi", size: 12 } }, {}, { "src/x.js": { md5: "cu", size: 12 } });
  check("plan: md5 target KHÁC trạng thái máy ⇒ tải (dù gói trùng hay không)", JSON.stringify(pStale.downloads) === JSON.stringify(["src/x.js"]), JSON.stringify(pStale));

  // D3. khoá trong writable mà bản đích KHÔNG còn ⇒ xoá. ĐỐI CHỨNG ÂM: bỏ vòng xoá.
  const dGone = materializeDevice(path.join(devRoot, "gone"), base, st1);
  const goneAbs = path.join(dGone.writable, "hf_vn/src/gone.js");
  fs.mkdirSync(path.dirname(goneAbs), { recursive: true });
  fs.writeFileSync(goneAbs, "var GONE = 1;\n");
  const stGone = readJson(path.join(dGone.writable, "hf_vn/project.manifest"));
  stGone.assets["src/gone.js"] = { md5: md5(Buffer.from("var GONE = 1;\n")), size: 14 };
  fs.writeFileSync(path.join(dGone.writable, "hf_vn/project.manifest"), JSON.stringify(stGone));
  const rD3 = await runDevice(dGone);
  check("D3 khoá chỉ có trong writable (không còn ở bản đích) bị xoá", rD3.restarted === true && !fs.existsSync(goneAbs), JSON.stringify({ restarted: rD3.restarted, errors: rD3.errors }));
  const dGone2 = materializeDevice(path.join(devRoot, "gone-neg"), base, st1);
  fs.mkdirSync(path.dirname(path.join(dGone2.writable, "hf_vn/src/gone.js")), { recursive: true });
  fs.writeFileSync(path.join(dGone2.writable, "hf_vn/src/gone.js"), "var GONE = 1;\n");
  fs.writeFileSync(path.join(dGone2.writable, "hf_vn/project.manifest"), JSON.stringify(stGone));
  const mut3 = mutateClient(tmp, "no-delete-leftover", [["if (HotfixFS.exists(this.writableDir + k)) deletes.push(k);", "void 0;"]]);
  await runDevice(dGone2, { clientFile: mut3 });
  check("ĐỐI CHỨNG ÂM D3: client bỏ vòng xoá ⇒ tệp thừa VẪN CÒN", fs.existsSync(path.join(dGone2.writable, "hf_vn/src/gone.js")));

  // D4. version.manifest 404 / TREO / JSON hỏng ⇒ vào game NGAY, không hộp thoại, không thoát app.
  const d404 = materializeDevice(path.join(devRoot, "v404"), base, pkgState(base));
  try { fs.unlinkSync(path.join(remoteRoot, "vn/current")); } catch (e) { /* chưa có */ }
  const t404 = Date.now();
  const r404 = await runDevice(d404);
  setCurrent(remoteRoot, "1.0.5.2");
  check("D4 version.manifest 404 ⇒ vào game bằng bản hiện có, nhanh (< 5 s), không thoát app",
    r404.entered === true && r404.restarted !== true && Date.now() - t404 < 5000 && deviceState(d404) === null && !r404.prompt,
    "mất " + (Date.now() - t404) + " ms · " + JSON.stringify(r404.log.slice(-2)));
  const dHang = materializeDevice(path.join(devRoot, "hang"), base, pkgState(base));
  const tHang = Date.now();
  const rHang = await runDevice(dHang, { request: (r) => (/version\.manifest$/.test(r.url) ? { action: "hang" } : null) });
  const hangMs = Date.now() - tHang;
  check("D4 máy chủ TREO: hết giờ 3 s ⇒ vào game (không watchdog 12 s, không hộp thoại chặn)",
    rHang.entered === true && hangMs >= 2800 && hangMs < 6000 && !rHang.prompt && !rHang.confirm, hangMs + " ms");
  const dBadJson = materializeDevice(path.join(devRoot, "badjson"), base, pkgState(base));
  const rBadJson = await runDevice(dBadJson, { request: (r) => (/version\.manifest$/.test(r.url) ? { action: "body", status: 200, body: "{hong json" } : null) });
  check("D4 version.manifest JSON hỏng ⇒ vào game, không tải gì", rBadJson.entered === true && deviceState(dBadJson) === null);
  // ĐỐI CHỨNG DƯƠNG: cùng máy, version.manifest TỐT ⇒ cập nhật thật (khác hẳn nhánh lỗi)
  const dGood = materializeDevice(path.join(devRoot, "good"), base, pkgState(base));
  const rGood = await runDevice(dGood);
  check("D4 đối chứng dương: version.manifest tốt ⇒ CẬP NHẬT thật (restart)", rGood.restarted === true);

  // D5. tệp sai md5 ⇒ thử lại 2 lần (tổng 3), giữ tmp, vào game, KHÔNG áp bản nửa vời.
  const dMd5 = materializeDevice(path.join(devRoot, "badmd5"), base, pkgState(base));
  const req5 = [];
  const rMd5 = await runDevice(dMd5, {
    request: (r) => { req5.push(r.url); if (/\/src\/b\.js$/.test(r.url)) return { action: "body", status: 200, body: "HONG" }; return null; }
  });
  check("D5 tệp sai md5: thử lại đúng 2 lần (3 lượt tải) rồi bỏ", countUrl(req5, "/src/b.js") === 3, "lượt: " + countUrl(req5, "/src/b.js"));
  check("D5 sai md5 ⇒ vào game bằng bản đang có, KHÔNG ghi trạng thái, KHÔNG áp tệp",
    rMd5.entered === true && rMd5.restarted !== true && deviceState(dMd5) === null && !fs.existsSync(path.join(dMd5.writable, "hf_vn/src/b.js")));
  check("D5 giữ tmp để lần sau tải tiếp", tmpFiles(dMd5).filter((r) => !/_download\.json$/.test(r)).length > 0, tmpFiles(dMd5).join(","));
  const dMd5Ok = materializeDevice(path.join(devRoot, "badmd5-ok"), base, pkgState(base));
  const req5b = [];
  const rMd5Ok = await runDevice(dMd5Ok, { request: (r) => { req5b.push(r.url); return null; } });
  check("ĐỐI CHỨNG ÂM D5: cùng tệp, byte ĐÚNG ⇒ tải 1 lần và áp thành công",
    countUrl(req5b, "/src/b.js") === 1 && rMd5Ok.restarted === true);

  // D6. mất mạng giữa chừng ⇒ giữ tmp; mở lại TẢI TIẾP (không tải lại tệp đã có đúng md5).
  const dRes = materializeDevice(path.join(devRoot, "resume"), base, pkgState(base));
  const rRes1 = await runDevice(dRes, { request: (r) => (/\/res\/img\.png$/.test(r.url) ? { action: "reset" } : null) });
  check("D6 mất mạng giữa chừng: vào game bằng bản hiện có (không thoát app), giữ tmp",
    rRes1.entered === true && rRes1.restarted !== true && tmpFiles(dRes).filter((r) => !/_download\.json$/.test(r)).length > 0, tmpFiles(dRes).join(","));
  check("D6 mất mạng: tệp đã tải đúng md5 nằm trong tmp (src/b.js)", tmpFiles(dRes).indexOf("src/b.js") >= 0);
  const req6 = [];
  const rRes2 = await runDevice(dRes, { request: (r) => { req6.push(r.url); return null; } });
  check("D6 mở lại: tải tiếp xong ⇒ khởi động lại, nội dung = bản đích",
    rRes2.restarted === true && diffContent(deviceContent(dRes, base), target2.assets).length === 0, JSON.stringify({ restarted: rRes2.restarted, errors: rRes2.errors }));
  check("D6 mở lại: KHÔNG tải lại tệp đã có trong tmp (src/b.js) — chỉ tải tệp còn thiếu",
    countUrl(req6, "/src/b.js") === 0 && countUrl(req6, "/res/img.png") === 1, req6.map((u) => u.replace(/^.*\/vn\//, "")).join(","));
  // ĐỐI CHỨNG ÂM: bỏ luật "tmp đúng md5 thì không tải lại" ⇒ mở lại tải lại từ đầu.
  const dRes3 = materializeDevice(path.join(devRoot, "resume-neg"), base, pkgState(base));
  await runDevice(dRes3, { request: (r) => (/\/res\/img\.png$/.test(r.url) ? { action: "reset" } : null) });
  const req6b = [];
  const mut6 = mutateClient(tmp, "no-tmp-reuse", [["if (this.fileMatches(tmp, want)) { cb(null); return; }", "if (false) { cb(null); return; }"]]);
  await runDevice(dRes3, { clientFile: mut6, request: (r) => { req6b.push(r.url); return null; } });
  check("ĐỐI CHỨNG ÂM D6: client bỏ luật tmp ⇒ TẢI LẠI src/b.js", countUrl(req6b, "/src/b.js") > 0);

  // D6b. J54 (đo trên Waydroid): jsb.fileUtils.getFileSize trả CHUỖI ("21880"/"-1") ⇒ so `!==` với
  // manifest (number) luôn sai ⇒ đã tải đủ vẫn báo "thiếu tệp trong tmp". Giả lập phải trả chuỗi y engine.
  const fuProbe = UPD.makeFileUtils({ writableDir: dRes.writable, bundleDir: dRes.bundle }).api;
  check("J54 giả lập getFileSize trả CHUỖI (tệp có = \"<size>\", tệp không có = \"-1\")",
    typeof fuProbe.getFileSize(path.join(dRes.writable, "hf_vn/project.manifest")) === "string" &&
    fuProbe.getFileSize("res/khong-co-tệp.js") === "-1");
  const dSize = materializeDevice(path.join(devRoot, "size-str"), base, pkgState(base));
  const rSize = await runDevice(dSize);
  check("J54 size là chuỗi vẫn áp được bản (HotfixFS.size ép về số)", rSize.restarted === true && deviceState(dSize) === "1.0.5.2",
    JSON.stringify({ restarted: rSize.restarted, entered: rSize.entered, state: deviceState(dSize) }));
  // ĐỐI CHỨNG ÂM: đúng hàm size CŨ (trả nguyên chuỗi) + so `!==` ⇒ FAIL, đúng lỗi "thiếu tệp trong tmp".
  const dSizeNeg = materializeDevice(path.join(devRoot, "size-str-neg"), base, pkgState(base));
  const mutSize = mutateClient(tmp, "old-size", [["return (isFinite(n) && n > 0) ? n : 0;", "return jsb.fileUtils.getFileSize(path) || 0;"]]);
  const rSizeNeg = await runDevice(dSizeNeg, { clientFile: mutSize });
  check("ĐỐI CHỨNG ÂM J54: client giữ size NGUYÊN CHUỖI (code cũ) ⇒ KHÔNG áp bản, báo thiếu tệp trong tmp",
    rSizeNeg.entered === true && rSizeNeg.restarted !== true && deviceState(dSizeNeg) === null &&
    (rSizeNeg.log || []).some((l) => /thiếu tệp trong tmp/.test(l)),
    JSON.stringify({ restarted: rSizeNeg.restarted, state: deviceState(dSizeNeg), log: (rSizeNeg.log || []).slice(-2) }));
  // J54: writeDataToFile trả false (máy thật trả boolean) ⇒ ghi hỏng thành LỖI TẢI, không áp bản nửa vời.
  const dWrite = materializeDevice(path.join(devRoot, "write-fail"), base, pkgState(base));
  const rWrite = await runDevice(dWrite, { failWrite: (file) => file.indexOf(path.sep + "hf_vn_tmp" + path.sep) >= 0 });
  check("J54 writeDataToFile trả false ⇒ không áp bản, vào game, không ghi trạng thái",
    rWrite.entered === true && rWrite.restarted !== true && deviceState(dWrite) === null &&
    tmpFiles(dWrite).filter((r) => !/_download\.json$/.test(r)).length === 0,
    JSON.stringify({ restarted: rWrite.restarted, state: deviceState(dWrite), tmp: tmpFiles(dWrite) }));

  // D7. CHẾT GIỮA LÚC ÁP: marker ghi trước, trạng thái ghi CUỐI ⇒ lần mở sau hoàn tất từ marker + tmp.
  const dCrash = materializeDevice(path.join(devRoot, "crash"), base, pkgState(base));
  const markerOf = (d) => path.join(d.writable, "hf_vn/_commit.json");
  const rC1 = await runDevice(dCrash, { crashAfterRename: 2 });
  check("D7 chết giữa lúc áp: đã ghi marker + chuyển 1 tệp, CHƯA ghi trạng thái",
    rC1.crashed === true && fs.existsSync(markerOf(dCrash)) && deviceState(dCrash) === null, JSON.stringify({ crashed: rC1.crashed, marker: fs.existsSync(markerOf(dCrash)), state: deviceState(dCrash) }));
  const rC2 = await runDevice(dCrash, { request: () => ({ action: "reset" }) });   // KHÔNG có mạng
  check("D7 mở lại (KHÔNG mạng): hoàn tất từ marker + tmp rồi khởi động lại",
    rC2.restarted === true && !fs.existsSync(markerOf(dCrash)) && deviceState(dCrash) === "1.0.5.2",
    JSON.stringify({ restarted: rC2.restarted, entered: rC2.entered, state: deviceState(dCrash) }));
  check("D7 sau khi hoàn tất: nội dung = bản đích", diffContent(deviceContent(dCrash, base), target2.assets).length === 0);
  // ĐỐI CHỨNG ÂM: xoá marker + tmp (như bản cũ không có marker) ⇒ mất mạng thì KHÔNG cứu được.
  const dLost = materializeDevice(path.join(devRoot, "lost"), base, pkgState(base));
  await runDevice(dLost, { crashAfterRename: 2 });
  fs.unlinkSync(markerOf(dLost));
  fs.rmSync(path.join(dLost.writable, "hf_vn_tmp"), { recursive: true, force: true });
  const rLost = await runDevice(dLost, { request: () => ({ action: "reset" }) });
  check("ĐỐI CHỨNG ÂM D7: không marker + không tmp ⇒ mở lại KHÔNG hoàn tất (vào game bằng bản cũ)",
    rLost.entered === true && deviceState(dLost) === null);

  // D8. version không mới hơn / khác bản app ⇒ vào game, không tải.
  const dSame = materializeDevice(path.join(devRoot, "same"), base, target2);
  const req8 = [];
  const rSame = await runDevice(dSame, { request: (r) => { req8.push(r.url); return null; } });
  check("D8 server không mới hơn máy ⇒ vào game, không tải tệp nào", rSame.entered === true && req8.length === 1, req8.join(","));
  const dApp = materializeDevice(path.join(devRoot, "app"), base, pkgState(base));
  const req8b = [];
  const rApp = await runDevice(dApp, { request: (r) => { req8b.push(r.url); return /version\.manifest$/.test(r.url) ? { action: "body", status: 200, body: JSON.stringify({ version: "2.0.0.1" }) } : null; } });
  check("D8 bản cập nhật của APP KHÁC (2.0.0.1) ⇒ từ chối, vào game, không tải", rApp.entered === true && req8b.length === 1 && /khác bản app|dành cho app/.test(rApp.log.join(" ")), req8b.join(","));

  // D9. manifest có khoá `../` ⇒ CLIENT từ chối toàn bộ (không ghi ra ngoài thư mục tài nguyên).
  const dEvil = materializeDevice(path.join(devRoot, "evil"), base, pkgState(base));
  const evilPm = {
    version: "1.0.5.9", packageUrl: "http://" + SERVER + "/static/hotfix/vn/",
    remoteManifestUrl: "http://" + SERVER + "/static/hotfix/vn/project.manifest",
    remoteVersionUrl: "http://" + SERVER + "/static/hotfix/vn/version.manifest",
    assets: {
      "../evil.js": { size: 8, md5: md5(Buffer.from("var EVIL")) },
      "src/../evil2.js": { size: 8, md5: md5(Buffer.from("var EVIL")) },
      "src/a.js": { size: 10, md5: md5(Buffer.from("var A = 1;\n")) }
    }
  };
  const req9 = [];
  const rEvil = await runDevice(dEvil, {
    request: (r) => {
      req9.push(r.url);
      if (/version\.manifest$/.test(r.url)) return { action: "body", status: 200, body: JSON.stringify({ version: "1.0.5.9" }) };
      if (/project\.manifest$/.test(r.url)) return { action: "body", status: 200, body: JSON.stringify(evilPm) };
      return null;
    }
  });
  check("D9 manifest có khoá '../' ⇒ client TỪ CHỐI cả bản, vào game, không tải tệp nào",
    rEvil.entered === true && req9.length === 2 && deviceState(dEvil) === null, req9.join(","));
  check("D9 không có tệp nào bị ghi ra ngoài writable (../evil.js, ../evil2.js)",
    !fs.existsSync(path.join(dEvil.writable, "hf_vn/evil.js")) && !fs.existsSync(path.join(dEvil.writable, "hf_vn/evil2.js")) &&
    !fs.existsSync(path.join(dEvil.dir, "evil.js")) && !fs.existsSync(path.join(dEvil.dir, "evil2.js")));
  // ĐỐI CHỨNG ÂM: manifest KHÔNG có khoá xấu thì client nhận (đã kiểm ở D1) — kiểm client từ chối cả key tuyệt đối
  const evilAbs = Object.assign({}, evilPm, { assets: { "/etc/passwd": { size: 1, md5: "0".repeat(32) } } });
  const dEvil2 = materializeDevice(path.join(devRoot, "evil2"), base, pkgState(base));
  const rEvil2 = await runDevice(dEvil2, {
    request: (r) => (/version\.manifest$/.test(r.url) ? { action: "body", status: 200, body: JSON.stringify({ version: "1.0.5.9" }) }
      : (/project\.manifest$/.test(r.url) ? { action: "body", status: 200, body: JSON.stringify(evilAbs) } : null))
  });
  check("ĐỐI CHỨNG ÂM D9: khoá tuyệt đối '/etc/passwd' cũng bị từ chối", rEvil2.entered === true && deviceState(dEvil2) === null);

  // D10 (J53). KHÔNG có wifi: bản NHỎ tải luôn, chỉ hỏi khi phải tải từ 5 MB; câu hỏi kèm dung lượng.
  function buildBigRelease(fromDir, dir, version, bigBytes) {
    fs.cpSync(fromDir, dir, { recursive: true });
    const pm = readJson(path.join(dir, "project.manifest"));
    const buf = Buffer.alloc(bigBytes, 0x41);
    fs.mkdirSync(path.join(dir, "res"), { recursive: true });
    fs.writeFileSync(path.join(dir, "res/big.bin"), buf);
    pm.version = version;
    pm.packageUrl = "http://" + SERVER + "/static/hotfix/vn/";
    pm.remoteManifestUrl = pm.packageUrl + "project.manifest";
    pm.remoteVersionUrl = pm.packageUrl + "version.manifest";
    pm.assets["res/big.bin"] = { md5: md5(buf), size: buf.length };
    fs.writeFileSync(path.join(dir, "project.manifest"), JSON.stringify(pm));
    fs.writeFileSync(path.join(dir, "version.manifest"), JSON.stringify({
      version: version, packageUrl: pm.packageUrl, remoteManifestUrl: pm.remoteManifestUrl, remoteVersionUrl: pm.remoteVersionUrl,
    }));
    return pm;
  }

  // D10a. không wifi + bản nhỏ (< 5 MB) ⇒ KHÔNG hỏi, tải luôn (đúng ca Claude đo trên Waydroid).
  const dSmall = materializeDevice(path.join(devRoot, "3g-small"), base, pkgState(base));
  const reqSmall = [];
  const rSmall = await runDevice(dSmall, { wifi: false, request: (r) => { reqSmall.push(r.url); return null; } });
  check("D10a không wifi + bản NHỎ (< 5 MB) ⇒ tải luôn, KHÔNG hỏi",
    rSmall.restarted === true && !rSmall.confirm && reqSmall.length > 2,
    JSON.stringify({ confirm: rSmall.confirm, requests: reqSmall.length }));
  // ĐỐI CHỨNG ÂM: bỏ ngưỡng (hỏi mọi bản khi không wifi = code cũ) ⇒ bản nhỏ VẪN bị hỏi.
  const mut10 = mutateClient(tmp, "ask-all-3g", [["if (!self.inWifi() && plan.downloads.length && needBytes >= HOTFIX_CONFIRM_BYTES) {", "if (!self.inWifi()) {"]]);
  const dSmallNeg = materializeDevice(path.join(devRoot, "3g-small-neg"), base, pkgState(base));
  const rSmallNeg = await runDevice(dSmallNeg, { wifi: false, clientFile: mut10 });
  check("ĐỐI CHỨNG ÂM D10a: bỏ ngưỡng ⇒ bản nhỏ VẪN bị hỏi (đúng lỗi J53)",
    rSmallNeg.confirm === 1, JSON.stringify({ confirm: rSmallNeg.confirm, restarted: rSmallNeg.restarted }));

  // D10b. không wifi + bản >= 5 MB ⇒ HỎI, "Không" vào game như cũ, "Có" tải + áp.
  buildBigRelease(out2, path.join(remoteRoot, "vn/releases/1.0.5.9"), "1.0.5.9", 5 * 1024 * 1024);
  setCurrent(remoteRoot, "1.0.5.9");
  const dBigNo = materializeDevice(path.join(devRoot, "3g-big-no"), base, pkgState(base));
  const reqBigNo = [];
  const rBigNo = await runDevice(dBigNo, { wifi: false, confirm3G: false, request: (r) => { reqBigNo.push(r.url); return null; } });
  check("D10b không wifi + bản 5 MB ⇒ HỎI, câu hỏi kèm dung lượng MB",
    rBigNo.confirm === 1 && /\d+[.,]\d+ MB/.test(rBigNo.confirmText || ""), rBigNo.confirmText);
  check("D10b chọn KHÔNG ⇒ vào game như cũ, không tải tệp nào (chỉ 2 request manifest)",
    rBigNo.entered === true && reqBigNo.length === 2 && deviceState(dBigNo) === null, reqBigNo.join(","));
  const dBigYes = materializeDevice(path.join(devRoot, "3g-big-yes"), base, pkgState(base));
  const rBigYes = await runDevice(dBigYes, { wifi: false, confirm3G: true, timeoutMs: 120000 });
  check("D10b chọn CÓ ⇒ tải + áp bản 5 MB bình thường",
    rBigYes.confirm === 1 && rBigYes.restarted === true && deviceState(dBigYes) === "1.0.5.9",
    JSON.stringify({ restarted: rBigYes.restarted, errors: rBigYes.errors }));

  // D10c. CÓ wifi + bản lớn ⇒ KHÔNG hỏi, tải luôn.
  const dBigWifi = materializeDevice(path.join(devRoot, "wifi-big"), base, pkgState(base));
  const rBigWifi = await runDevice(dBigWifi, { timeoutMs: 120000 });
  check("D10c CÓ wifi + bản 5 MB ⇒ KHÔNG hỏi, tải luôn", !rBigWifi.confirm && rBigWifi.restarted === true);

  // D10d. ngưỡng theo DUNG LƯỢNG (không theo số tệp): 4,5 MB mà không wifi ⇒ vẫn không hỏi.
  buildBigRelease(out2, path.join(remoteRoot, "vn/releases/1.0.5.10"), "1.0.5.10", Math.floor(4.5 * 1024 * 1024));
  setCurrent(remoteRoot, "1.0.5.10");
  const dMid = materializeDevice(path.join(devRoot, "3g-mid"), base, pkgState(base));
  const rMid = await runDevice(dMid, { wifi: false, timeoutMs: 120000 });
  check("D10d không wifi + bản 4,5 MB (< 5 MB) ⇒ KHÔNG hỏi, tải luôn", !rMid.confirm && rMid.restarted === true);
  // Dọn bản dựng thêm (không phải bản đã phát hành) rồi trả lại bản đang phát hành cho các mục sau.
  fs.rmSync(path.join(remoteRoot, "vn/releases/1.0.5.9"), { recursive: true, force: true });
  fs.rmSync(path.join(remoteRoot, "vn/releases/1.0.5.10"), { recursive: true, force: true });
  setCurrent(remoteRoot, "1.0.5.2");

  // D11. gói không có manifest (bản cũ) ⇒ không kiểm cập nhật, vào game.
  const dNoMan = materializeDevice(path.join(devRoot, "noman"), base, pkgState(base));
  fs.unlinkSync(path.join(dNoMan.bundle, "res/project.manifest"));
  const req11 = [];
  const rNoMan = await runDevice(dNoMan, { request: (r) => { req11.push(r.url); return null; } });
  check("D11 gói không có res/project.manifest ⇒ vào game, không gọi mạng", rNoMan.entered === true && req11.length === 0);

  // bộ "KIỂU CŨ" (thiếu tệp của bản trước) — dùng cho mục H
  const badRel = path.join(tmp, "outbad/vn/1.0.5.5");
  buildJ52Bundle(out2, base, badRel, "1.0.5.5", ["src/a.js"]);
  const st2 = stateAfter(base, [out1, out2], "máy @1.0.5.2");

  // ================================================================ E. LÙI BẢN = ROLL-FORWARD
  log("E. Lùi bản = ROLL-FORWARD: bản MỚI version cao hơn, lớp đè = lớp đè của bản đích (không cần gói gốc)");
  const OUT_RB = path.join(tmp, "outrollback");
  const rbBadTo = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--to", "1.0.5.99", "--out", OUT_RB], { env: sshEnv });
  check("ĐỐI CHỨNG ÂM: --rollback --to <bản không có trên VPS> ⇒ báo lỗi rõ, KHÔNG đổi gì trên VPS",
    rbBadTo.code !== 0 && /không có trên VPS/.test(rbBadTo.out) && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.2",
    rbBadTo.out.split("\n").filter((l) => /LỖI|không có trên VPS/.test(l)).join(" | ").slice(0, 160));
  check("KHÔNG có bản mới nào được tạo trên VPS khi rollback thất bại", !fs.existsSync(path.join(remoteRoot, "vn/releases/1.0.5.3")));
  const rb = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--to", "1.0.5.1", "--out", OUT_RB], { env: sshEnv });
  check("--rollback (KHÔNG cần --base) phát hành BẢN MỚI 1.0.5.3, không trỏ symlink về bản cũ",
    rb.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.3", rb.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));
  check("bộ lùi được dựng ở thư mục --out của máy dev (không ghi vào repo)",
    fs.existsSync(path.join(OUT_RB, "vn/1.0.5.3/project.manifest")));
  check("version mới cao hơn MỌI bản đã phát (1.0.5.3 > 1.0.5.2)", readJson(path.join(remoteRoot, "vn/releases/1.0.5.3/version.manifest")).version === "1.0.5.3");
  check("history trên VPS ghi bản mới (lùi bản = phát hành thật)", fs.readFileSync(path.join(remoteRoot, "vn/history"), "utf8").trim().split("\n").pop() === "1.0.5.3");
  const pm3 = readJson(path.join(remoteRoot, "vn/releases/1.0.5.3/project.manifest"));
  const pmTarget1 = readJson(path.join(out1, "project.manifest"));
  check("project.manifest của bản lùi = lớp đè của bản đích (chỉ khác version, vẫn overlay:true)",
    pm3.overlay === true && JSON.stringify(Object.assign({}, pm3, { version: "1.0.5.1" })) === JSON.stringify(pmTarget1));
  check("bộ lùi chứa ĐÚNG lớp đè của bản đích (src/a.js + ảnh), KHÔNG mang tệp của bản sau",
    fs.readFileSync(path.join(remoteRoot, "vn/releases/1.0.5.3/src/a.js"), "utf8") === "var A = 2;\n" &&
    fs.existsSync(path.join(remoteRoot, "vn/releases/1.0.5.3/res/img.png")) &&
    !fs.existsSync(path.join(remoteRoot, "vn/releases/1.0.5.3/src/b.js")));
  res = await httpGet(port, "/static/hotfix/vn/version.manifest");
  check("máy chủ phát ngay version 1.0.5.3 (không cần restart)", res.status === 200 && readJsonBytes(res.body).version === "1.0.5.3");
  const target1 = stateAfter(base, [out1], "bản đích 1.0.5.1");
  const rbCases = [
    ["máy @gói 1.0.5", pkgState(base, "máy @gói 1.0.5")],
    ["máy @1.0.5.1", stateAfter(base, [out1], "máy @1.0.5.1")],
    ["máy @1.0.5.2", stateAfter(base, [out1, out2], "máy @1.0.5.2")]
  ];
  let rbIdx = 0;
  for (const [before, stRb] of rbCases) {
    rbIdx += 1;
    const devRb = materializeDevice(path.join(devRoot, "rollback-" + rbIdx), base, stRb);
    const u = await runDevice(devRb);
    check("lùi bản: " + before + " cập nhật xong bản MỚI 1.0.5.3 (restart khi có tệp đổi)",
      (u.restarted === true || u.entered === true) && u.errors.length === 0, JSON.stringify({ restarted: u.restarted, entered: u.entered, errors: u.errors }));
    const wrong = diffContent(deviceContent(devRb, base), target1.assets);
    check("lùi bản: " + before + " sau khi áp = TOÀN BỘ nội dung bản đích 1.0.5.1",
      wrong.length === 0 && deviceState(devRb) === "1.0.5.3", (wrong.join(",") || "nội dung ok") + " · máy@" + deviceState(devRb));
    check("lùi bản: " + before + " xoá tệp thừa không còn trong bản đích (src/new.js)",
      !fs.existsSync(path.join(devRb.writable, "hf_vn/src/new.js")));
  }

  // E2: đổi bản đích bằng --to (quay lại bản 1.0.5.2 vừa phát)
  const rb2 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--to", "1.0.5.2", "--out", OUT_RB], { env: sshEnv });
  check("--rollback --to 1.0.5.2 phát hành bản 1.0.5.4 nội dung = 1.0.5.2", rb2.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.4", rb2.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));
  const stCmd = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--status"], { env: sshEnv });
  check("hotfix.sh --status đọc được bản đang phát hành + history (có bản lùi)",
    stCmd.code === 0 && /current=1\.0\.5\.4/.test(stCmd.out) && /1\.0\.5\.3/.test(stCmd.out),
    stCmd.out.split("\n")[0]);
  const st3 = stateAfter(base, [out1, out2, path.join(remoteRoot, "vn/releases/1.0.5.3")], "máy @1.0.5.3");
  const target2b = stateAfter(base, [out2], "bản đích 1.0.5.2");
  const dev34 = materializeDevice(path.join(devRoot, "v1053"), base, st3);
  const u34 = await runDevice(dev34);
  check("máy ở bản lùi 1.0.5.3 lên 1.0.5.4: áp xong, khởi động lại", u34.restarted === true && u34.errors.length === 0, JSON.stringify({ restarted: u34.restarted, errors: u34.errors }));
  check("máy ở 1.0.5.3 sau khi áp = nội dung 1.0.5.2", diffContent(deviceContent(dev34, base), target2b.assets).length === 0, diffContent(deviceContent(dev34, base), target2b.assets).join(","));

  const rbChanges = readJson(path.join(OUT_RB, "vn/1.0.5.3/changes.json"));
  check("changes.json bộ lùi: lớp đè lấy từ bộ bản đích trên VPS, không bỏ khoá nào",
    rbChanges.overlay === true && (rbChanges.droppedKeysWithoutFile || []).length === 0 && rbChanges.changedCount === 2,
    JSON.stringify({ dropped: rbChanges.droppedKeysWithoutFile, changed: rbChanges.changedCount }));
  check("changes.json của bộ lùi ghi bản đích + version mới", rbChanges.target === "1.0.5.1" && rbChanges.version === "1.0.5.3");

  // E3: dựng bộ lùi từ bản đã tải sẵn trên máy dev (--from), không cần đọc VPS (--dry-run)
  const fromCopy = path.join(tmp, "fromcopy");
  fs.cpSync(path.join(remoteRoot, "vn"), fromCopy, { recursive: true, dereference: false });
  const rbFrom = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--from", fromCopy,
    "--to", "1.0.5.1", "--out", path.join(tmp, "outfrom"), "--dry-run"],
  { env: Object.assign({}, process.env, { SSH_BIN: "/bin/false" }) });
  check("--rollback --from <bản đã tải> dựng được bộ lùi ở máy dev, --dry-run không gọi mạng",
    rbFrom.code === 0 && fs.existsSync(path.join(tmp, "outfrom/vn/1.0.5.5/project.manifest")),
    rbFrom.out.split("\n").filter((l) => /roll-forward|LỖI/.test(l)).join(" | ").slice(0, 140));

  // ================================================================ F. ĐỐI CHỨNG ÂM cơ chế CŨ
  log("F. Đối chứng âm: lùi bản bằng SYMLINK (cơ chế cũ) KHÔNG tới được máy");
  const rmRollbackCmd = run("bash", [path.join(WORK, "deploy/hotfix_remote.sh"), remoteRoot, "rollback", "vn"]);
  check("hotfix_remote.sh từ chối lệnh 'rollback' kiểu cũ (nêu rõ ROLL-FORWARD)", rmRollbackCmd.code !== 0 && /ROLL-FORWARD/.test(rmRollbackCmd.out));
  setCurrent(remoteRoot, "1.0.5.1");   // = đúng việc `hotfix.sh --rollback` CŨ làm
  const dOld = materializeDevice(path.join(devRoot, "old-symlink"), base, stateAfter(base, [out1, out2], "máy @1.0.5.2"));
  const uOld = await runDevice(dOld);
  check("ĐỐI CHỨNG ÂM (cơ chế cũ): máy đã nhận 1.0.5.2 KHÔNG cập nhật khi server lùi còn 1.0.5.1",
    uOld.entered === true && uOld.restarted !== true && deviceState(dOld) === "1.0.5.2", JSON.stringify({ entered: uOld.entered, restarted: uOld.restarted, state: deviceState(dOld) }));
  check("ĐỐI CHỨNG ÂM (cơ chế cũ): máy vẫn giữ bản hỏng (src/b.js = var B = 2, KHÔNG về bản đích)",
    fs.readFileSync(path.join(dOld.writable, "hf_vn/src/b.js"), "utf8").indexOf("var B = 2") >= 0);
  setCurrent(remoteRoot, "1.0.5.4");   // trả lại bản đang phát thật

  // ================================================================ G. đăng nhập/server không vỡ
  log("G. Đăng nhập + lệnh server vẫn chạy trên mock có bật hotfix");
  const player = await h.playAs(1, "t14");
  check("signup + Login tạo nhân vật thật", !!player.characterId);
  const info = await h.rpc("PlayerInfo", []);
  check("PlayerInfo trả dữ liệu (handler server không bị ảnh hưởng bởi hotfix)", info && info.data && typeof info.data === "object");
  const cfg = await httpGet(port, "/static/clientConfigData.json");
  check("clientConfigData.json vẫn 200", cfg.status === 200);

  // H: máy chủ thiếu tệp đã phát ⇒ 404 ⇒ không áp bản nửa vời (bộ kiểu cũ J52: manifest đủ khoá)
  log("H. Bộ phát hành KIỂU CŨ J52 (manifest đủ khoá gói ∪ lớp đè) + server thiếu tệp ⇒ 404");
  const pBad = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", badRel], { env: sshEnv });
  check("phát hành được bộ kiểu cũ (không cờ overlay ⇒ hotfix_verify kiểm tệp, không kiểm tập khoá)", pBad.code === 0, pBad.out.split("\n").filter((l) => /LỖI/.test(l)).join(" | "));
  const dOld1 = materializeDevice(path.join(devRoot, "bad-bundle"), base, stateAfter(base, [out1], "máy @1.0.5.1"));
  // Máy chủ thiếu tệp đã phát (bản phát hành hỏng/đĩa lỗi): key có trong manifest nhưng GET 404.
  fs.unlinkSync(path.join(remoteRoot, "vn/releases/1.0.5.5/src/b.js"));
  const seen = [];
  const uBad = await runDevice(dOld1, { onResponse: (url, status) => seen.push({ url: url, status: status }) });
  check("ĐỐI CHỨNG ÂM: server thiếu tệp đã phát (404) ⇒ vào game, KHÔNG áp bản nửa vời",
    uBad.entered === true && deviceState(dOld1) === "1.0.5.1" && seen.some((x) => /\/src\/b\.js$/.test(x.url) && x.status === 404),
    JSON.stringify(seen.filter((x) => x.status !== 200)));
  check("bộ phát hành ĐÚNG (1.0.5.2) thì cùng trạng thái máy tải được (đối chứng dương)", rD2.restarted === true);

  // ================================================================ E4. J59: VỀ ĐÚNG NHƯ GÓI
  log("E4. J59: --to pkg = bản MỚI có LỚP ĐÈ RỖNG (assets {}, không tệp) ⇒ máy xoá hết tệp đè, chạy code gói");
  const OUT_PKG = path.join(tmp, "outpkgrb");
  const pkgDry = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--to", "pkg", "--dry-run"],
    { env: Object.assign({}, process.env, { SSH_BIN: "/bin/false" }) });
  check("hotfix.sh --rollback --to pkg --dry-run chạy được (không gọi mạng) và nói rõ lớp đè RỖNG",
    pkgDry.code === 0 && /pkg/.test(pkgDry.out) && /lớp đè RỖNG/.test(pkgDry.out),
    pkgDry.out.split("\n").filter((l) => /pkg|RỖNG|LỖI/.test(l)).join(" | ").slice(0, 160));
  const pkgRb = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--to", "pkg", "--out", OUT_PKG], { env: sshEnv });
  check("J59 --rollback --to pkg (ssh giả) phát hành bản MỚI 1.0.5.6 cao hơn mọi bản đã phát",
    pkgRb.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.6",
    pkgRb.out.split("\n").filter((l) => /PHÁT HÀNH|RỖNG|LỖI/.test(l)).join(" | ").slice(0, 160));
  const pkgDir = path.join(remoteRoot, "vn/releases/1.0.5.6");
  const pmPkg = readJson(path.join(pkgDir, "project.manifest"));
  check("J59 manifest bản pkg: version 1.0.5.6, overlay:true, assets RỖNG {}",
    pmPkg.version === "1.0.5.6" && pmPkg.overlay === true && Object.keys(pmPkg.assets).length === 0, JSON.stringify(pmPkg.assets));
  const pkgFiles = M.walkFiles(pkgDir).map((f) => f.rel).sort();
  check("J59 bộ pkg KHÔNG có tệp nào (chỉ manifest + changes.json + .md5sums)",
    JSON.stringify(pkgFiles) === JSON.stringify([".md5sums", "changes.json", "project.manifest", "version.manifest"]), pkgFiles.join(","));
  check("J59 changes.json ghi mode rollback-pkg, đích pkg, 0 tệp",
    (() => { const c = readJson(path.join(pkgDir, "changes.json")); return c.mode === "rollback-pkg" && c.target === "pkg" && c.changedCount === 0 && c.emptyOverlay === true; })());
  const vfPkg = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), pkgDir]);
  check("J59 hotfix_verify CHẤP NHẬN bộ rỗng khi có cờ overlay", vfPkg.code === 0 && /LỚP ĐÈ RỖNG/.test(vfPkg.out), vfPkg.out.trim().slice(0, 150));
  const vfPkg2 = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), pkgDir, "--write-sums"]);
  check("J59 hotfix_verify --write-sums trên bộ rỗng không ghi dòng md5 hỏng (tệp .md5sums rỗng)",
    vfPkg2.code === 0 && fs.readFileSync(path.join(pkgDir, ".md5sums"), "utf8").trim() === "");
  const noOverlayDir = path.join(tmp, "pkgnooverlay/vn/1.0.5.6");
  fs.mkdirSync(noOverlayDir, { recursive: true });
  const pmNoOverlay = Object.assign({}, pmPkg);
  delete pmNoOverlay.overlay;
  fs.writeFileSync(path.join(noOverlayDir, "project.manifest"), JSON.stringify(pmNoOverlay));
  fs.writeFileSync(path.join(noOverlayDir, "version.manifest"), fs.readFileSync(path.join(pkgDir, "version.manifest")));
  const vfNoOverlay = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), noOverlayDir]);
  check("ĐỐI CHỨNG ÂM J59: bộ rỗng KHÔNG có cờ overlay ⇒ hotfix_verify FAIL",
    vfNoOverlay.code !== 0 && /assets/.test(vfNoOverlay.out), vfNoOverlay.out.trim().slice(0, 140));
  const pushNoOverlay = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", noOverlayDir], { env: sshEnv });
  check("ĐỐI CHỨNG ÂM J59: hotfix.sh KHÔNG đẩy bộ rỗng thiếu cờ overlay", pushNoOverlay.code !== 0);

  // ---- máy ở 1.0.5.1 (đè JS + ảnh) nhận bản rỗng: Android + iOS giả lập
  const pkgTree = M.treeFromDir(base, "vn");
  const devicePkgCases = [];
  { // Android
    const dev = materializeDevice(path.join(devRoot, "pkg-android"), base, stateAfter(base, [out1], "máy Android @1.0.5.1"));
    const req = [];
    const r = await runDevice(dev, { request: (x) => { req.push(x.url); return null; } });
    check("J59 Android @1.0.5.1 nhận bản rỗng: áp xong + khởi động lại, KHÔNG tải tệp nào",
      r.restarted === true && r.errors.length === 0 && !req.some((u) => /\/vn\/(src|res)\//.test(u)),
      JSON.stringify({ restarted: r.restarted, errors: r.errors, req: req.length }));
    check("J59 Android: tệp đè JS + ảnh BỊ XOÁ khỏi writable/hf_vn/",
      !fs.existsSync(path.join(dev.writable, "hf_vn/src/a.js")) && !fs.existsSync(path.join(dev.writable, "hf_vn/res/img.png")));
    check("J59 Android: trạng thái = 1.0.5.6 với assets RỖNG",
      deviceState(dev) === "1.0.5.6" && Object.keys(readJson(path.join(dev.writable, "hf_vn/project.manifest")).assets).length === 0);
    check("J59 Android: nội dung hiệu lực = ĐÚNG code gói (không còn bản đè)",
      diffContent(deviceContent(dev, base), pkgTree).length === 0, diffContent(deviceContent(dev, base), pkgTree).join(","));
    devicePkgCases.push(["Android", dev, base]);
  }
  { // iOS (gói thiếu 615 khoá res/BGM, Config khác md5)
    const iosBasePkg = path.join(tmp, "base-ios-pkg");
    buildIosBase(iosBasePkg, base);
    const rIosMan = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--root", iosBasePkg, "--version", "1.0.5", "--server", SERVER]);
    const dev = materializeDevice(path.join(devRoot, "pkg-ios"), iosBasePkg, stateAfter(iosBasePkg, [out1], "máy iOS @1.0.5.1"));
    const req = [];
    const r = await runDevice(dev, { request: (x) => { req.push(x.url); return null; } });
    check("J59 iOS @1.0.5.1 nhận CÙNG bản rỗng: áp xong + khởi động lại, không tải tệp nào",
      rIosMan.code === 0 && r.restarted === true && r.errors.length === 0 && !req.some((u) => /\/vn\/(src|res)\//.test(u)),
      JSON.stringify({ restarted: r.restarted, errors: r.errors }));
    check("J59 iOS: tệp đè JS + ảnh BỊ XOÁ, trạng thái = 1.0.5.6 với assets RỖNG, nội dung = code gói iOS",
      !fs.existsSync(path.join(dev.writable, "hf_vn/src/a.js")) && !fs.existsSync(path.join(dev.writable, "hf_vn/res/img.png")) &&
      deviceState(dev) === "1.0.5.6" &&
      fs.readFileSync(path.join(dev.bundle, "res/ConfigData.json"), "utf8") === fs.readFileSync(path.join(iosBasePkg, "res/ConfigData.json"), "utf8") &&
      diffContent(deviceContent(dev, iosBasePkg), M.treeFromDir(iosBasePkg, "vn")).length === 0,
      diffContent(deviceContent(dev, iosBasePkg), M.treeFromDir(iosBasePkg, "vn")).join(","));
    devicePkgCases.push(["iOS", dev, iosBasePkg]);
  }
  // "Chạy code gói": theo ĐÚNG search path sau khi main.js native sửa ⇒ engine nạp tệp TRONG GÓI.
  const ipaMainPkg = path.join(WORK, "ipa/Payload/Ninja Rebirth: Monster Reborn.app/main.js");
  if (fs.existsSync(ipaMainPkg)) {
    for (const [name, dev, baseRoot] of devicePkgCases) {
      const sp = searchPathsOf(dev, ipaMainPkg);
      const gotJs = resolveKey(sp.paths, dev, "src/a.js");
      const gotImg = resolveKey(sp.paths, dev, "res/img.png");
      check("J59 " + name + ": search path KHÔNG còn tệp đè ⇒ engine nạp code/ảnh TRONG GÓI",
        sp.error === null && !!gotJs && !!gotImg &&
        path.resolve(gotJs.abs) === path.resolve(path.join(dev.bundle, "src/a.js")) && gotJs.text === "var A = 1;\n" &&
        path.resolve(gotImg.abs) === path.resolve(path.join(dev.bundle, "res/img.png")) &&
        fs.readFileSync(gotImg.abs, "utf8") === fs.readFileSync(path.join(baseRoot, "res/img.png"), "utf8"),
        sp.error || JSON.stringify({ js: gotJs && gotJs.via, img: gotImg && gotImg.via }));
    }
  }
  // ---- mặc định: KHÔNG có bản trước trong history ⇒ --rollback tự chọn đích pkg
  const remote2 = path.join(tmp, "remote2");
  fs.mkdirSync(path.join(remote2, "vn/releases"), { recursive: true });
  fs.cpSync(path.join(remoteRoot, "vn/releases/1.0.5.1"), path.join(remote2, "vn/releases/1.0.5.1"), { recursive: true });
  fs.writeFileSync(path.join(remote2, "vn/history"), "1.0.5.1\n");
  fs.symlinkSync("releases/1.0.5.1", path.join(remote2, "vn/current"));
  const sshEnv2 = Object.assign({}, sshEnv, { HOTFIX_REMOTE_DIR: remote2 });
  const defPkg = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--out", path.join(tmp, "outdefpkg")], { env: sshEnv2 });
  check("J59 --rollback khi KHÔNG có bản trước trong history ⇒ mặc định đích pkg (phát bản mới lớp đè rỗng)",
    defPkg.code === 0 && /pkg/.test(defPkg.out) &&
    fs.readlinkSync(path.join(remote2, "vn/current")) === "releases/1.0.5.2" &&
    Object.keys(readJson(path.join(remote2, "vn/releases/1.0.5.2/project.manifest")).assets).length === 0 &&
    readJson(path.join(remote2, "vn/releases/1.0.5.2/project.manifest")).overlay === true,
    defPkg.out.split("\n").filter((l) => /pkg|PHÁT HÀNH|LỖI/.test(l)).join(" | ").slice(0, 170));
  // make.js GIỮ NGUYÊN: vẫn từ chối bản không có thay đổi so với gói (không sinh bộ rỗng qua make.js)
  const sameClient = writeClient(path.join(tmp, "same"), { "a.js": "var A = 1;\n" });
  const rNoChange = run(process.execPath, [path.join(TOOLS, "hotfix/make.js"), "--base", base, "--client", sameClient,
    "--decoded", path.join(tmp, "nodeco"), "--brand", path.join(tmp, "nobrand"), "--version", "1.0.5.7",
    "--server", SERVER, "--out", path.join(tmp, "outnochange")]);
  check("J59 make.js GIỮ NGUYÊN: từ chối khi không có tệp nào phải phát so với gói",
    rNoChange.code !== 0 && /không có tệp nào phải phát/.test(rNoChange.out), rNoChange.out.split("\n").filter((l) => /LỖI/.test(l)).join(" | ").slice(0, 140));


  // ================================================================ I. kiểm tĩnh hook phát hành
  log("I. Hook phát hành: pack.sh nhúng sửa main.js native + manifest đúng, server không còn manifest giả");
  const packSh = fs.readFileSync(path.join(WORK, "tools/pack/pack.sh"), "utf8");
  check("pack.sh gọi native_paths.js (đưa writable lên đầu search path)", packSh.indexOf("native_paths.js") >= 0);
  check("pack.sh chỉ chấp nhận main.js tìm writable/hf_vn/ (chặn tên res_* bị JS native trong .so xoá)",
    packSh.indexOf('writableRoot + "hf_vn/"') >= 0 && /FAIL: main\.js trong gói còn tìm writable\/res_/.test(packSh));
  check("pack.sh gọi manifest.js (manifest trong gói đúng md5/size)", packSh.indexOf("manifest.js") >= 0);
  const idx = fs.readFileSync(path.join(WORK, "server/index.js"), "utf8");
  check("server/index.js phục vụ qua HOTFIX.serve (không còn trả assets rỗng)", idx.indexOf("HOTFIX.serve") >= 0 && idx.indexOf("assets: {}") < 0);
  const ipaMain = path.join(WORK, "ipa/Payload/Ninja Rebirth: Monster Reborn.app/main.js");
  if (fs.existsSync(ipaMain)) {
    const cpMain = path.join(tmp, "main.native.js");
    fs.copyFileSync(ipaMain, cpMain);
    const rn = run(process.execPath, [path.join(WORK, "tools/pack/native_paths.js"), cpMain]);
    const txt = fs.readFileSync(cpMain, "utf8");
    check("native_paths.js sửa được main.js native thật (thư mục gói mẫu)", rn.code === 0 && txt.indexOf('writableRoot + "hf_vn/"') >= 0, rn.out.trim());
    check("main.js native sau sửa KHÔNG còn loại writable khỏi search path một cách vô điều kiện", /var searchPaths = \["res_vn\/", "res_common\/"\];/.test(txt) === false);
  } else {
    check("thấy main.js native của gói mẫu", false, ipaMain);
  }
  const stageRoot = path.join(tmp, "stage");
  fs.cpSync(base, stageRoot, { recursive: true });
  const rMan = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--root", stageRoot, "--version", "1.0.5", "--server", SERVER]);
  check("pack/manifest.js sinh manifest trong gói", rMan.code === 0, rMan.out.trim());
  if (rMan.code === 0) {
    const pmp = readJson(path.join(stageRoot, "res/project.manifest"));
    check("manifest trong gói có md5 đúng của bản ưu tiên (res_vn/src)", pmp.assets["src/vn_only.js"] && pmp.assets["src/vn_only.js"].md5 === md5(fs.readFileSync(path.join(stageRoot, "res_vn/src/vn_only.js"))));
    const rMan2 = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--root", stageRoot, "--version", "1.0.5", "--server", SERVER]);
    check("pack/manifest.js chạy lại vẫn PASS (idempotent)", rMan2.code === 0);
  }

  // ================================================================ J. main.js TRƯỚC KHI NẠP CODE
  log("J. main.js native: gói cài đè, cài dở (marker), SAFE MODE (đếm khởi động dở)");
  const devSafe = materializeDevice(path.join(devRoot, "safe"), base, target2);
  const boot1 = runBoot(devSafe);
  check("J máy đang có hotfix 1.0.5.2 (mới hơn gói 1.0.5): NẠP writable, bộ đếm = 1",
    boot1.skipWritable === false && boot1.count === 1 && boot1.version === "1.0.5.2", JSON.stringify(boot1));
  const boot2 = runBoot(devSafe);
  check("J mở lần 2 mà chưa vào được màn đăng nhập (bộ đếm = 2) ⇒ SAFE MODE: chạy code trong GÓI",
    boot2.skipWritable === true && boot2.reason === "safe-mode" && boot2.count === 2, JSON.stringify(boot2));
  fs.unlinkSync(path.join(devSafe.writable, "hotfix_boot.json"));   // = HotfixBoot.done() ở LogoScene
  const boot3 = runBoot(devSafe);
  check("J vào được LogoScene (bộ đếm bị xoá) ⇒ lần mở sau nạp writable bình thường", boot3.skipWritable === false && boot3.count === 1);
  // J427: iOS giết app SAU khi code gói nóng đã chạy tới màn cập nhật (tải/nạp nặng sau mỗi lần phát), 2 lần liền.
  // Trước đây ⇒ safe mode VĨNH VIỄN cho bản mới nhất ⇒ code gốc cũ + dữ liệu mới ⇒ kẹt đăng nhập tới khi gỡ app.
  {
    const counterP = path.join(devSafe.writable, "hotfix_boot.json");
    const reach = (boot) => { const w = UPD.loadClient({ writableDir: devSafe.writable, bundleDir: devSafe.bundle });
      w.ctx.window = w.ctx; w.ctx.hotfixBoot = boot; w.ctx.HotfixBoot.updaterReached(); };
    try { fs.unlinkSync(counterP); } catch (e) {}
    const k1 = runBoot(devSafe); reach(k1);             // mở, tới màn cập nhật, bị giết
    const k2 = runBoot(devSafe); reach(k2);             // mở lại, tới màn cập nhật, lại bị giết
    const k3 = runBoot(devSafe);
    check("J427 tới màn cập nhật rồi bị giết 2 lần ⇒ KHÔNG safe mode (vẫn chạy bản gói nóng)",
      k1.skipWritable === false && k2.skipWritable === false && k3.skipWritable === false && k3.count === -7, JSON.stringify([k1, k2, k3]));
    try { fs.unlinkSync(counterP); } catch (e) {}
    const n1 = runBoot(devSafe); const n2 = runBoot(devSafe);   // luật cũ: không xoá ở màn cập nhật
    check("J427 ĐỐI CHỨNG ÂM: không gọi updaterReached ⇒ lần 2 rơi safe mode (đúng lỗi 28/11)",
      n1.skipWritable === false && n2.skipWritable === true && n2.reason === "safe-mode", JSON.stringify([n1, n2]));
    reach(n2);                                            // đang safe mode: KHÔNG được xoá mốc (J56)
    const n3 = runBoot(devSafe);
    check("J427 đang safe mode thì updaterReached KHÔNG xoá mốc bản hỏng (giữ J56)", n3.skipWritable === true && n3.reason === "safe-mode", JSON.stringify(n3));
    // J468: tắt ngang TRƯỚC màn cập nhật (khoảng hở của J427)
    try { fs.unlinkSync(counterP); } catch (e) {}
    reach(runBoot(devSafe));
    const cut = []; for (let i = 0; i < 9; i++) cut.push(runBoot(devSafe));
    check("J468 bản đã chạy tốt: tắt ngang 9 lần liền trước màn cập nhật ⇒ VẪN chạy bản nóng", cut.every((b) => b.skipWritable === false), JSON.stringify(cut.map((b) => b.count)));
    const c10 = runBoot(devSafe);
    check("J468 hỏng 10 lần LIÊN TIẾP ⇒ vẫn còn safe mode bảo vệ", c10.skipWritable === true && c10.reason === "safe-mode", JSON.stringify(c10));
    fs.writeFileSync(counterP, JSON.stringify({ version: "1.0.5.1", count: -8 }));
    const o1 = runBoot(devSafe), o2 = runBoot(devSafe);
    check("J468 số âm của bản KHÁC không che bản đang chạy", o1.count === 1 && o2.skipWritable === true, JSON.stringify([o1, o2]));
    { const w = UPD.loadClient({ writableDir: devSafe.writable, bundleDir: devSafe.bundle }); fs.unlinkSync(counterP);
      w.ctx.HotfixBoot.grant("1.0.5.2", w.ctx.HotfixBoot.FRESH); }
    const f = []; for (let i = 0; i < 4; i++) f.push(runBoot(devSafe));
    check("J468 bản vừa cài: 3 lần tắt ngang vẫn chạy, lần 4 mới safe mode", f.slice(0, 3).every((b) => !b.skipWritable) && f[3].skipWritable === true, JSON.stringify(f.map((b) => b.count)));
    try { fs.unlinkSync(counterP); } catch (e) {}
  }
  fs.writeFileSync(path.join(devSafe.writable, "hotfix_boot.json"), JSON.stringify({ version: "1.0.5.2", count: 2 }));
  const stPath = path.join(devSafe.writable, "hf_vn/project.manifest");
  const stNew = readJson(stPath);
  stNew.version = "1.0.5.4";
  fs.writeFileSync(stPath, JSON.stringify(stNew));
  const boot4 = runBoot(devSafe);
  check("J bản hotfix MỚI (version khác bản bị đánh dấu hỏng) ⇒ thử lại bình thường (bộ đếm về 1)",
    boot4.skipWritable === false && boot4.count === 1 && boot4.version === "1.0.5.4", JSON.stringify(boot4));
  fs.writeFileSync(path.join(stPath), JSON.stringify(stNew));
  fs.writeFileSync(path.join(devSafe.writable, "hf_vn/_commit.json"), JSON.stringify({ version: "1.0.5.5", keys: [], state: {} }));
  const boot5 = runBoot(devSafe);
  check("J có marker cài dở ⇒ KHÔNG nạp writable (code chưa đồng bộ), bộ cập nhật sẽ hoàn tất",
    boot5.skipWritable === true && boot5.reason === "commit-marker");
  fs.unlinkSync(path.join(devSafe.writable, "hf_vn/_commit.json"));

  // gói cài đè: version trong gói MỚI HƠN trạng thái ⇒ bỏ writable + xoá cache
  const bootPkg = path.join(tmp, "bootpkg");
  fs.cpSync(base, bootPkg, { recursive: true });
  const bootPm = readJson(path.join(bootPkg, "res/project.manifest"));
  bootPm.version = "1.0.6";
  fs.writeFileSync(path.join(bootPkg, "res/project.manifest"), JSON.stringify(bootPm));
  const devOver = materializeDevice(path.join(devRoot, "over"), base, target2);
  const bOver = runBoot({ bundle: bootPkg, writable: devOver.writable });
  check("J gói 1.0.6 cài đè lên máy có cache 1.0.5.2 ⇒ BỎ writable + XOÁ tệp cache cũ",
    bOver.skipWritable === true && bOver.reason === "pkg-newer" &&
    !fs.existsSync(path.join(devOver.writable, "hf_vn/src/b.js")) && !fs.existsSync(path.join(devOver.writable, "hf_vn/project.manifest")),
    JSON.stringify(bOver));
  // ĐỐI CHỨNG ÂM: nếu gói KHÔNG mới hơn (cùng 1.0.5.2) thì vẫn nạp writable và KHÔNG xoá gì
  const devSame = materializeDevice(path.join(devRoot, "over-same"), base, target2);
  const bootPm2 = readJson(path.join(bootPkg, "res/project.manifest"));
  bootPm2.version = "1.0.5.2";
  fs.writeFileSync(path.join(bootPkg, "res/project.manifest"), JSON.stringify(bootPm2));
  const bSame = runBoot({ bundle: bootPkg, writable: devSame.writable });
  check("ĐỐI CHỨNG ÂM J: gói cùng version ⇒ vẫn nạp writable, KHÔNG xoá cache",
    bSame.skipWritable === false && fs.existsSync(path.join(devSame.writable, "hf_vn/src/b.js")), JSON.stringify(bSame));
  // gói không đọc được manifest ⇒ chạy code gói (an toàn), không bao giờ kẹt vì cache
  const devNoPkg = materializeDevice(path.join(devRoot, "nopkg"), base, target2);
  fs.unlinkSync(path.join(devNoPkg.bundle, "res/project.manifest"));
  const bNoPkg = runBoot(devNoPkg);
  check("J không đọc được res/project.manifest trong gói ⇒ chạy code GÓI (an toàn)", bNoPkg.skipWritable === true && bNoPkg.reason === "no-pkg-manifest");
  const bFresh = runBoot(materializeDevice(path.join(devRoot, "fresh"), base, pkgState(base)));
  check("J máy chưa có trạng thái hotfix ⇒ không có gì để nạp (chạy code gói)", bFresh.skipWritable === true && bFresh.reason === "no-state");

  // InitScene/LogoScene phải theo ĐÚNG quyết định của main.js
  const initSrc = fs.readFileSync(path.join(WORK, "client/src/InitScene.js"), "utf8");
  check("InitScene chỉ thêm writable khi main.js cho phép (window.hotfixBoot.skipWritable)", /hotfixBoot\.skipWritable/.test(initSrc) && /if \(!hotfixSkip\) \{/.test(initSrc));
  const logoSrc = fs.readFileSync(path.join(WORK, "client/src/modules/login/LogoScene.js"), "utf8");
  check("LogoScene xoá bộ đếm khởi động dở khi vào được màn đăng nhập", /HotfixBoot\.done\(\)/.test(logoSrc));
  check("client định nghĩa HotfixBoot.done (xoá hotfix_boot.json)",
    /HotfixBoot\s*=\s*\{[\s\S]{0,500}hotfix_boot\.json[\s\S]{0,300}done:\s*function/.test(clientSrc));

  // ================================================================ K. MỘT TẬP KHOÁ
  log("K. Tập khoá manifest trong gói: đọc cả GÓI MẪU (APK chỉ dàn dựng phần đè)");
  const kTpl = path.join(tmp, "ktpl");
  const kStage = path.join(tmp, "kstage");
  for (const [rel, data] of [["res/a.png", "A"], ["res/b.png", "B"], ["src/old.js", "var OLD = 1;\n"], ["res_vn/src/vn.js", "var VN = 1;\n"], ["main.js", "// main\n"], ["res/project.manifest", "{\"version\":\"1.0.5\",\"assets\":{}}"]]) {
    const p = path.join(kTpl, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, data);
  }
  for (const [rel, data] of [["src/new.js", "var NEW = 1;\n"], ["res/c.png", "C"]]) {
    const p = path.join(kStage, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, data);
  }
  const kApk = path.join(tmp, "ktpl.apk");
  const zipCode2 = "import zipfile,sys,os\nz=zipfile.ZipFile(sys.argv[1],'w')\nfor dp,_,fs2 in os.walk(sys.argv[2]):\n    for f in fs2:\n        p=os.path.join(dp,f); z.write(p,'assets/'+os.path.relpath(p,sys.argv[2]))\nz.close()\n";
  const rz2 = run("python3", ["-I", "-c", zipCode2, kApk, kTpl]);
  check("K dựng được gói mẫu (chỉ có res/** + src cũ) để kiểm tập khoá", rz2.code === 0, rz2.out.slice(0, 200));
  const rK0 = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--root", kStage, "--version", "1.0.5", "--server", SERVER]);
  const k0 = rK0.code === 0 ? readJson(path.join(kStage, "res/project.manifest")) : { assets: {} };
  check("ĐỐI CHỨNG ÂM K: chỉ quét thư mục dàn dựng ⇒ manifest THIẾU khoá của gói (lỗi 506 vs 3.638)",
    rK0.code === 0 && Object.keys(k0.assets).sort().join(",") === "res/c.png,src/new.js", Object.keys(k0.assets).join(","));
  const rK = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--pkg", kApk, "--root", kStage, "--version", "1.0.5", "--server", SERVER]);
  const kPm = rK.code === 0 ? readJson(path.join(kStage, "res/project.manifest")) : { assets: {} };
  check("K --pkg: manifest = tập khoá CỦA GÓI CUỐI (res/** của gói mẫu + phần đè, không có src cũ)",
    rK.code === 0 && Object.keys(kPm.assets).sort().join(",") === "res/a.png,res/b.png,res/c.png,src/new.js,src/vn.js", Object.keys(kPm.assets).join(","));
  check("K --pkg: md5 khoá res/a.png lấy từ gói mẫu (không bịa)", rK.code === 0 && kPm.assets["res/a.png"].md5 === md5(Buffer.from("A")));
  check("K chỉ bỏ src/ GỐC của gói mẫu; res_vn/src của gói mẫu vẫn có trong tập khoá", rK.code === 0 && kPm.assets["src/vn.js"] && kPm.assets["src/vn.js"].md5 === md5(Buffer.from("var VN = 1;\n")));

  // ================================================================ L. ANDROID THẬT: JS nhúng trong .so
  log("L. Android: JS nhúng trong libcocos2djs.so xoá res_*/<28 script> mỗi lần mở app ⇒ thư mục cập nhật phải khác tên");
  const dirSources = {
    "client/src/AssetsManager.js": fs.readFileSync(path.join(WORK, "client/src/AssetsManager.js"), "utf8"),
    "client/src/InitScene.js": fs.readFileSync(path.join(WORK, "client/src/InitScene.js"), "utf8"),
    "client/main.js": fs.readFileSync(path.join(WORK, "client/main.js"), "utf8"),
    "tools/pack/native_paths.js": fs.readFileSync(path.join(WORK, "tools/pack/native_paths.js"), "utf8"),
  };
  const reserved = /writableRoot\s*\+\s*"res_(en|vn|common)\b|this\.root\s*\+\s*"res_(en|vn|common)\b|"res_" \+ (this\.lang|lang)\b/;
  const badDirs = Object.keys(dirSources).filter((f) => reserved.test(dirSources[f]));
  check("L1 tĩnh: KHÔNG file nào đặt thư mục CẬP NHẬT dưới tên res_en/res_vn/res_common", badDirs.length === 0, badDirs.join(","));
  check("L1 tĩnh: AssetsManager dùng writable/hf_<lang>/ + hf_<lang>_tmp/ (có chú thích lý do libcocos2djs.so)",
    /this\.writableDir = this\.root \+ "hf_" \+ this\.lang \+ "\/"/.test(dirSources["client/src/AssetsManager.js"]) &&
    /this\.tmpDir = this\.root \+ "hf_" \+ this\.lang \+ "_tmp\/"/.test(dirSources["client/src/AssetsManager.js"]) &&
    /libcocos2djs\.so/.test(dirSources["client/src/AssetsManager.js"]));
  check("L1 tĩnh: InitScene + main.js tìm writable/hf_<lang>/ trước code gói và KHÔNG thêm writable/res_common/",
    /newPaths\.push\(writableRoot \+ "hf_" \+ curLanguage \+ "\/"\);/.test(dirSources["client/src/InitScene.js"]) &&
    dirSources["client/src/InitScene.js"].indexOf("writableRoot + \"res_common/\"") < 0 &&
    /searchPaths = \[writableRoot \+ "hf_vn\/"/.test(dirSources["client/main.js"]) &&
    dirSources["client/main.js"].indexOf("writableRoot + \"res_common/\"") < 0);
  check("L1 tĩnh: khối nhúng (native_paths.js BOOT_BLOCK/NEW) đọc trạng thái ở hf_<lang>/ và search path hf_vn/",
    PACK.BOOT_BLOCK.indexOf('var dir = "hf_" + lang + "/";') >= 0 &&
    PACK.NEW.indexOf('writableRoot + "hf_vn/"') >= 0 && PACK.NEW.indexOf('writableRoot + "res_') < 0);
  const spec = UPD.nativeSpec();
  check("L2 fixture = ĐÚNG đoạn JS native (28 script, res_en/res_vn/res_common, .js/.jsc), có LogoScene trong danh sách",
    spec.scripts.length === 28 && spec.prefixes.join(",") === "res_en/,res_vn/,res_common/" &&
    spec.exts.join(",") === ".js,.jsc" && spec.scripts.indexOf("src/modules/login/LogoScene") >= 0, spec.scripts.length + " script");

  // L3. Cập nhật MỘT tệp TRONG danh sách rồi "mở lại app" ⇒ phải CÒN và được search path ưu tiên
  const lClient = writeClient(path.join(tmp, "j55"), { "modules/login/LogoScene.js": "var LOGO = 2;\n" });
  const rL = make(base, tmp, "1.0.5.9", lClient, []);
  const outL = path.join(tmp, "out/vn/1.0.5.9");
  const changesL = rL && rL.code === 0 ? readJson(path.join(outL, "changes.json")) : { changed: [] };
  check("L3 bộ 1.0.5.9 PHÁT tệp nằm trong danh sách native xoá (src/modules/login/LogoScene.js = LOGO 2)",
    rL && rL.code === 0 && changesL.changed.map((c) => c.key).indexOf("src/modules/login/LogoScene.js") >= 0 &&
    fs.readFileSync(path.join(outL, "src/modules/login/LogoScene.js"), "utf8").indexOf("LOGO = 2") >= 0,
    changesL.changed.map((c) => c.key).join(","));
  const pL = rL && rL.code === 0 ? run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", outL], { env: sshEnv }) : { code: 1, out: "" };
  check("L3 hotfix.sh phát hành 1.0.5.9", pL.code === 0, pL.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));
  const dL = materializeDevice(path.join(devRoot, "j55"), base, target2);
  const rU = await runDevice(dL);
  check("L3 máy ở 1.0.5.2 áp 1.0.5.9 ⇒ tệp nằm ở writable/hf_vn/ (KHÔNG ghi res_vn/)",
    rU.restarted === true && fs.existsSync(path.join(dL.writable, "hf_vn/src/modules/login/LogoScene.js")) &&
    !fs.existsSync(path.join(dL.writable, "res_vn/src/modules/login/LogoScene.js")),
    JSON.stringify({ restarted: rU.restarted, errors: rU.errors }));
  const decoy = path.join(dL.writable, "res_vn/src/modules/login/LogoScene.js");
  fs.mkdirSync(path.dirname(decoy), { recursive: true });
  fs.writeFileSync(decoy, "var LOGO = 666;\n");
  const rRe = await runDevice(dL);
  check("L3 mở lại app: đoạn JS native xoá res_vn/ thật (decoy mất) nhưng tệp trong hf_vn/ VẪN CÒN",
    rRe.nativeDeleted >= 1 && !fs.existsSync(decoy) && fs.existsSync(path.join(dL.writable, "hf_vn/src/modules/login/LogoScene.js")),
    "đã xoá " + rRe.nativeDeleted + " tệp res_*");
  const ipaMain2 = path.join(WORK, "ipa/Payload/Ninja Rebirth: Monster Reborn.app/main.js");
  const spNew = searchPathsOf(dL, ipaMain2);
  const gotNew = resolveKey(spNew.paths, dL, "src/modules/login/LogoScene.js");
  check("L3 search path ưu tiên bản trong writable/hf_vn/ (engine nạp LOGO 2, không phải bản gói LOGO 1)",
    spNew.error === null && spNew.paths[0] === dL.writable + "/hf_vn/" && !!gotNew &&
    gotNew.abs === path.join(dL.writable, "hf_vn/src/modules/login/LogoScene.js") && /LOGO = 2/.test(gotNew.text),
    spNew.error || JSON.stringify(spNew.paths));

  // ĐỐI CHỨNG ÂM: để bản cập nhật trong writable/res_vn/ (cơ chế CŨ) ⇒ mở lại app là MẤT, engine nạp bản gói
  const mutOld = mutateClient(tmp, "old-res-dir", [
    ['this.root + "hf_" + this.lang + "/"', 'this.root + "res_" + this.lang + "/"'],
    ['this.root + "hf_" + this.lang + "_tmp/"', 'this.root + "res_" + this.lang + "_tmp/"'],
    ['"hf_" + this.lang + "_tmp/" + key, "hf_" + this.lang + "/" + key', '"res_" + this.lang + "_tmp/" + key, "res_" + this.lang + "/" + key'],
  ]);
  const dOld2 = materializeDevice(path.join(devRoot, "j55-neg"), base, target2);
  const rOldU = await runDevice(dOld2, { clientFile: mutOld });
  check("ĐỐI CHỨNG ÂM (dựng đúng lỗi J55): bộ cập nhật KIỂU CŨ ghi tệp vào writable/res_vn/",
    rOldU.restarted === true && fs.existsSync(path.join(dOld2.writable, "res_vn/src/modules/login/LogoScene.js")),
    JSON.stringify({ restarted: rOldU.restarted, errors: rOldU.errors }));
  const rOldRe = await runDevice(dOld2, { clientFile: mutOld });
  const spOld = searchPathsOf(dOld2, ipaMain2);
  const gotOld = resolveKey(spOld.paths, dOld2, "src/modules/login/LogoScene.js");
  check("ĐỐI CHỨNG ÂM: thư mục res_vn ⇒ mở lại app là MẤT bản cập nhật (engine nạp LOGO 1 trong gói) — cách cũ PHẢI FAIL",
    !fs.existsSync(path.join(dOld2.writable, "res_vn/src/modules/login/LogoScene.js")) && !!gotOld && /LOGO = 1/.test(gotOld.text),
    JSON.stringify({ deleted: rOldRe.nativeDeleted, via: gotOld && gotOld.via }));

  // ================================================================ M. J56 SAFE MODE BỀN
  log("M. J56: bản hotfix hỏng ⇒ safe mode BỀN (không xen kẽ hỏng/safe mode); bản sửa vẫn tới được máy");
  // "Lần 2 trở đi đều safe mode" = đúng lỗi người dùng báo trên Waydroid (1.0.9.4): xen kẽ hỏng/safe mode.
  const protectedBySafeMode = (recs) => recs.slice(1).every((r) => r.boot.skipWritable === true && r.boot.reason === "safe-mode");
  // Luật CŨ (J52) = khối boot hiện tại BỎ mốc `bad` + bỏ điều kiện dùng nó (đột biến, kiểm là đã bỏ đúng).
  function oldRuleBlock() {
    const out = [];
    let inGuard = false;
    for (const l of PACK.BOOT_BLOCK.split("\n")) {
      if (/if \(c && c\.bad === st\.version\) \{/.test(l)) { inGuard = true; continue; }
      if (inGuard) { if (/^ *\} *$/.test(l)) inGuard = false; continue; }
      if (/J56|Version KHÁC bản bị đánh dấu hỏng/.test(l)) continue;
      out.push(l.replace("; mark.bad = st.version;", ";"));
    }
    const s = out.join("\n");
    if (/c\.bad|mark\.bad/.test(s) || s.indexOf("count >= 2") < 0) throw new Error("không dựng được khối boot luật CŨ J52");
    return s;
  }
  const OLD_DONE_LINE = 'if (!HotfixBoot.runningWritable()) { cc.log("Hotfix: safe mode — giữ mốc bản hỏng, không xoá hotfix_boot.json"); return; }';
  const mutOldDone = mutateClient(tmp, "j56-old-done", [[OLD_DONE_LINE, ""]]);
  const c56 = (name, files) => writeClient(path.join(tmp, "j56-" + name), files);
  const rel56 = (v) => path.join(tmp, "out/vn/" + v);
  const cBroken1 = c56("broken1", { "b.js": "var B = 2;\n" });      // bản 1.0.9.4 "hỏng": treo lúc mở
  const rB1 = make(base, tmp, "1.0.5.10", cBroken1, []);
  const pB1 = rB1.code === 0 ? run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", rel56("1.0.5.10")], { env: sshEnv }) : { code: 1, out: "" };
  check("M phát hành bản HỎNG 1.0.5.10 (tới được máy như 1.0.9.4)", rB1.code === 0 && pB1.code === 0,
    (rB1.out + " " + pB1.out).split("\n").filter((l) => /LỖI/.test(l)).join(" | "));
  const dev56 = materializeDevice(path.join(devRoot, "j56"), base, stateAfter(base, [rel56("1.0.5.10")], "máy @1.0.5.10 hỏng"));
  check("M máy đã nhận bản hỏng (writable có src/b.js = var B = 2)", deviceState(dev56) === "1.0.5.10" &&
    /B = 2/.test(fs.readFileSync(path.join(dev56.writable, "hf_vn/src/b.js"), "utf8")));
  // Lần 1: nạp writable ⇒ code hỏng ném lỗi, treo (không tới màn đăng nhập)
  const BROKEN56 = ["1.0.5.10", "1.0.5.12"];   // version của code hỏng lúc mở (InitScene ném lỗi)
  const m1 = await openApp(dev56, { broken: BROKEN56 });
  check("M lần 1 chạy code trong WRITABLE (bản hỏng) rồi treo; bộ đếm = 1", m1.ran === "writable" &&
    m1.boot.count === 1 && m1.boot.skipWritable === false && m1.hang === true, JSON.stringify(m1.boot));
  // Lần 2..5: phải safe mode LIÊN TỤC — dù máy vào được màn đăng nhập (LogoScene gọi done())
  const m2 = await openApp(dev56, { broken: BROKEN56 });
  const m3 = await openApp(dev56, { broken: BROKEN56 });
  const m4 = await openApp(dev56, { broken: BROKEN56 });
  const m5 = await openApp(dev56, { broken: BROKEN56 });
  const seq56 = [m1, m2, m3, m4, m5];
  check("M lần 2..5 LIÊN TIẾP đều safe mode (không xen kẽ hỏng/safe mode)", protectedBySafeMode(seq56),
    seq56.map((r) => r.ran + "/" + r.boot.count + "/" + r.boot.reason).join(" "));
  check("M safe mode ghi mốc bad = version đang hỏng và KHÔNG tăng bộ đếm", m2.entered === true &&
    counterOf(dev56) && counterOf(dev56).bad === "1.0.5.10" && counterOf(dev56).count === 2, JSON.stringify(counterOf(dev56)));
  check("M vào được màn đăng nhập ở safe mode ⇒ KHÔNG xoá hotfix_boot.json (m2/m5 đều còn mốc)",
    m2.done.cleared === false && m2.done.left === true && m5.done.left === true && counterOf(dev56).bad === "1.0.5.10");
  const sp56 = searchPathsOf(dev56, ipaMain2, true);   // true = giữ mốc (đừng xoá hộ)
  const got56 = resolveKey(sp56.paths, dev56, "src/b.js");
  check("M trong safe mode engine chỉ nạp code GÓI (search path không có writable; src/b.js = bản gói)",
    sp56.error === null && sp56.paths.indexOf(dev56.writable + "/hf_vn/") < 0 && sp56.paths[0] === "res_vn/" &&
    !!got56 && /B = 1/.test(got56.text), sp56.error || JSON.stringify(sp56.paths));
  // Bản SỬA 1.0.5.11: bộ cập nhật trong safe mode vẫn kiểm + cài được
  const cFixed = c56("fixed", { "b.js": "var B = 3;\n" });
  const rFx = make(base, tmp, "1.0.5.11", cFixed, []);
  const pFx = rFx.code === 0 ? run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", rel56("1.0.5.11")], { env: sshEnv }) : { code: 1, out: "" };
  check("M phát hành bản SỬA 1.0.5.11", rFx.code === 0 && pFx.code === 0, (rFx.out + " " + pFx.out).split("\n").filter((l) => /LỖI/.test(l)).join(" | "));
  const m6 = await openApp(dev56, { broken: BROKEN56 });
  check("M trong safe mode bộ cập nhật VẪN tải + cài bản sửa (khởi động lại, trạng thái = 1.0.5.11)",
    m6.boot.reason === "safe-mode" && m6.restarted === true && deviceState(dev56) === "1.0.5.11" && m6.errors.length === 0,
    JSON.stringify({ reason: m6.boot.reason, restarted: m6.restarted, state: deviceState(dev56), errors: m6.errors }));
  check("M nội dung sau khi cài = bản sửa (writable src/b.js = var B = 3)",
    /B = 3/.test(fs.readFileSync(path.join(dev56.writable, "hf_vn/src/b.js"), "utf8")));
  const m7 = await openApp(dev56);
  check("M version KHÁC bản hỏng ⇒ THOÁT safe mode, chạy code mới trong writable (J468: bản vừa cài, bộ đếm -1)",
    m7.ran === "writable" && m7.boot.skipWritable === false && m7.boot.count === -1 && m7.boot.version === "1.0.5.11", JSON.stringify(m7.boot));
  check("M bản sửa vào được màn đăng nhập ⇒ mốc = -8 đúng version (J468)", counterOf(dev56).version === "1.0.5.11" && counterOf(dev56).count === -8 && !counterOf(dev56).bad);
  const m8 = await openApp(dev56);
  check("M lần mở sau vẫn chạy WRITABLE (không tụt về safe mode)", m8.ran === "writable" && m8.boot.count === -7 && m8.boot.version === "1.0.5.11", JSON.stringify(m8.boot));
  // Bản hỏng THỨ HAI, version MỚI (1.0.5.12) ⇒ vẫn được bảo vệ như bản hỏng đầu
  const cBroken2 = c56("broken2", { "b.js": "var B = 4;\n" });
  const rB2 = make(base, tmp, "1.0.5.12", cBroken2, []);
  const pB2 = rB2.code === 0 ? run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", rel56("1.0.5.12")], { env: sshEnv }) : { code: 1, out: "" };
  const m9 = await openApp(dev56);
  check("M phát hành bản hỏng thứ hai 1.0.5.12 và máy nhận (khởi động lại)",
    rB2.code === 0 && pB2.code === 0 && m9.restarted === true && deviceState(dev56) === "1.0.5.12",
    JSON.stringify({ restarted: m9.restarted, state: deviceState(dev56) }));
  const m10 = await openApp(dev56, { broken: BROKEN56 });
  const m11 = await openApp(dev56, { broken: BROKEN56 });
  const m12 = await openApp(dev56, { broken: BROKEN56 });
  const m13 = await openApp(dev56, { broken: BROKEN56 });
  const m14 = await openApp(dev56, { broken: BROKEN56 });
  const seq2 = [m10, m11, m12, m13, m14];
  check("M bản hỏng thứ hai: J468 thử 3 lần (treo), lần 4..5 safe mode BỀN (mốc bad = 1.0.5.12)",
    [m10, m11, m12].every((x) => x.ran === "writable" && x.hang === true) && protectedBySafeMode(seq2.slice(2)) && counterOf(dev56).bad === "1.0.5.12",
    seq2.map((r) => r.ran + "/" + r.boot.reason).join(" "));
  // ĐỐI CHỨNG ÂM: LUẬT CŨ (khối boot J52 + HotfixBoot.done luôn xoá) ⇒ xen kẽ hỏng/safe mode ⇒ PHẢI FAIL
  // Máy dựng ở ĐÚNG bản mới nhất đang phát (1.0.5.12) để bộ cập nhật không chen vào — chỉ đo luật khởi động.
  const devOld = materializeDevice(path.join(devRoot, "j56-old"), base, stateAfter(base, [rel56("1.0.5.12")], "máy @1.0.5.12 hỏng"));
  let blockOld = null, errOld = null;
  try { blockOld = oldRuleBlock(); } catch (e) { errOld = String(e && e.message ? e.message : e); }
  const oldRecs = [];
  if (blockOld) {
    oldRecs.push(await openApp(devOld, { block: blockOld, broken: ["1.0.5.12"], clientFile: mutOldDone }));
    for (let i = 0; i < 4; i += 1) oldRecs.push(await openApp(devOld, { block: blockOld, broken: ["1.0.5.12"], clientFile: mutOldDone }));
  }
  check("ĐỐI CHỨNG ÂM M: luật CŨ ⇒ lần 2 safe mode nhưng lần 3 lại nạp bản hỏng (xen kẽ) nên phép kiểm 'lần 2 trở đi đều safe mode' FAIL",
    !errOld && oldRecs.length === 5 && protectedBySafeMode(oldRecs) === false &&
    oldRecs[1].boot.reason === "safe-mode" && oldRecs[2].ran === "writable" &&
    oldRecs.filter((r) => r.ran === "writable").length >= 3,
    errOld || oldRecs.map((r) => r.ran + "/" + r.boot.count + "/" + r.boot.reason).join(" "));
  check("M tĩnh: bộ cập nhật KHÔNG bị tắt trong safe mode (màn tải không đọc skipWritable)",
    /onEnter: function\(\)[\s\S]{0,600}this\.startUpdater\(\);/.test(clientSrc.slice(clientSrc.indexOf("var AssetsManagerLoaderScene"))) &&
    clientSrc.slice(clientSrc.indexOf("var AssetsManagerLoaderScene")).indexOf("skipWritable") < 0);

  // ================================================================ N. LỚP ĐÈ cho CẢ HAI nền tảng
  log("N. J58: cùng MỘT bộ phát cho Android + iOS (gói iOS thiếu 615 khoá, Config khác md5)");
  const iosBase = path.join(tmp, "base-ios");
  buildIosBase(iosBase, base);
  const rIosMan = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--root", iosBase, "--version", "1.0.5", "--server", SERVER]);
  check("N dựng được gói iOS giả (manifest TRONG GÓI theo từng nền tảng, pack/manifest.js giữ nguyên)", rIosMan.code === 0, rIosMan.out.trim().slice(0, 120));
  const iosTree = M.treeFromDir(iosBase, "vn"), andTree = M.treeFromDir(base, "vn");
  const onlyApk = Array.from(andTree.keys()).filter((k) => !iosTree.has(k));
  const onlyIpa = Array.from(iosTree.keys()).filter((k) => !andTree.has(k));
  const diffMd5 = Array.from(iosTree.keys()).filter((k) => andTree.has(k) && andTree.get(k).md5 !== iosTree.get(k).md5);
  const cfgDiff = diffMd5.filter((k) => /^src\/Config[^\/]*\.js$/.test(k) || k === "res/ConfigData.json" || k.indexOf("res/language/") === 0);
  check("N fixture lệch ĐÚNG thật: 615 khoá chỉ ở APK (res/BGM), 2 khoá chỉ ở IPA, 39 khoá khác md5 (ConfigData+ngôn ngữ+32 src/Config*.js+4 ảnh)",
    onlyApk.length === BGM_KEYS && onlyApk.every((k) => k.indexOf("res/BGM/") === 0) &&
    onlyIpa.length === 2 && diffMd5.length === 39 && cfgDiff.length === CONFIG_JS + 1 + LANG_FILES,
    JSON.stringify({ onlyApk: onlyApk.length, onlyIpa: onlyIpa.length, diffMd5: diffMd5.length, cfg: cfgDiff.length }));

  // ---- MỘT bộ phát (sinh từ gói ANDROID), dùng cho cả hai nền tảng
  const enClient = writeClient(path.join(tmp, "en"), { "a.js": "var A = 7;\n", "ConfigActor.js": "var CA = 1;\n" });
  const rEn = make(base, tmp, "1.0.5.20", enClient, ["--lang", "en"]);
  const outEn = path.join(tmp, "out/en/1.0.5.20");
  check("N make.js sinh bộ lớp đè lang en từ gói ANDROID", rEn.code === 0, rEn.out.split("\n").filter((l) => /LỖI|CẢNH BÁO/.test(l)).join(" | "));
  const pmEn = readJson(path.join(outEn, "project.manifest"));
  const enKeys = Object.keys(pmEn.assets).sort();
  const enChanges = readJson(path.join(outEn, "changes.json"));
  check("N bộ phát CHỈ có khoá đè: không khoá res/BGM nào, có src/a.js + ảnh",
    pmEn.overlay === true && enKeys.every((k) => k.indexOf("res/BGM/") < 0) &&
    enKeys.indexOf("src/a.js") >= 0 && enKeys.indexOf("res/img.png") >= 0 &&
    JSON.stringify(enKeys) === JSON.stringify(["res/img.png", "src/a.js"]), enKeys.join(","));
  check("N tệp client không đi qua hotfix được (src/Config*.js) bị loại khỏi lớp đè + cảnh báo",
    (enChanges.excludedKeys || []).indexOf("src/ConfigActor.js") >= 0 && enKeys.indexOf("src/ConfigActor.js") < 0 && /CẢNH BÁO/.test(rEn.out),
    (enChanges.excludedKeys || []).join(","));
  const pEn = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", outEn], { env: sshEnv });
  check("N phát hành bộ lớp đè 1.0.5.20 cho lang en", pEn.code === 0 && fs.readlinkSync(path.join(remoteRoot, "en/current")) === "releases/1.0.5.20",
    pEn.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));
  const enTarget = stateAfter(base, [outEn], "bản đích en 1.0.5.20");
  const enTargetIos = stateAfter(iosBase, [outEn], "bản đích en 1.0.5.20 (iOS)");
  const enDevRoot = path.join(devRoot, "j58");
  const runEn = (dev, extra) => runDevice(dev, Object.assign({ lang: "en" }, extra || {}));
  const reqEnOf = (list) => list.map((u) => u.replace(/^.*\/en\//, "")).join(",");

  // ---- máy ANDROID
  const devA = materializeDevice(path.join(enDevRoot, "android"), base, pkgState(base, "máy Android @gói"), "en");
  const reqA = [];
  const rA = await runEn(devA, { request: (r) => { reqA.push(r.url); return null; } });
  check("N Android: áp xong bộ lớp đè ⇒ khởi động lại", rA.restarted === true && rA.errors.length === 0, JSON.stringify({ restarted: rA.restarted, errors: rA.errors }));
  const enFiles = (list) => Array.from(new Set(list.filter((u) => /\/en\/(src|res)\//.test(u)).map((u) => u.replace(/^.*\/en\//, "")))).sort();
  check("N Android: chỉ tải ĐÚNG 2 khoá đè", JSON.stringify(enFiles(reqA)) === JSON.stringify(["res/img.png", "src/a.js"]), reqEnOf(reqA));
  check("N Android: áp xong đúng nội dung (lớp đè thắng)", diffContent(deviceContent(devA, base), enTarget.assets).length === 0, diffContent(deviceContent(devA, base), enTarget.assets).join(","));

  // ---- máy iOS (gói thiếu 615 khoá res/BGM + Config khác md5)
  const devI = materializeDevice(path.join(enDevRoot, "ios"), iosBase, pkgState(iosBase, "máy iOS @gói"), "en");
  const reqI = [];
  const rI = await runEn(devI, { request: (r) => { reqI.push(r.url); return null; } });
  check("N iOS: áp ĐƯỢC cùng bộ phát đó (615 khoá chỉ có ở APK KHÔNG bị đòi tải)",
    rI.restarted === true && rI.errors.length === 0 && countUrl(reqI, "/res/BGM/") === 0, JSON.stringify({ restarted: rI.restarted, errors: rI.errors, bgm: countUrl(reqI, "/res/BGM/") }));
  check("N iOS: áp xong đúng nội dung lớp đè + Config trong gói iOS không bị đụng",
    diffContent(deviceContent(devI, iosBase), enTargetIos.assets).length === 0 &&
    fs.readFileSync(path.join(devI.bundle, "res/ConfigData.json"), "utf8") === fs.readFileSync(path.join(iosBase, "res/ConfigData.json"), "utf8") &&
    !fs.existsSync(path.join(devI.writable, "hf_en/res/ConfigData.json")),
    diffContent(deviceContent(devI, iosBase), enTargetIos.assets).join(","));
  const stI = readJson(path.join(devI.writable, "hf_en/project.manifest"));
  check("N state trong writable CHỈ giữ LỚP ĐÈ (không có 615 khoá BGM, không có Config/ngôn ngữ)",
    JSON.stringify(Object.keys(stI.assets).sort()) === JSON.stringify(enKeys), Object.keys(stI.assets).length + " khoá");

  // ---- khoá RỜI lớp đè ⇒ xoá tệp đè (engine đọc lại tệp trong gói), cả hai nền tảng
  const enClient2 = writeClient(path.join(tmp, "en2"), { "a.js": "var A = 1;\n", "b.js": "var B = 4;\n", "ConfigActor.js": "var CA = 1;\n" });
  const rEn2 = make(base, tmp, "1.0.5.21", enClient2, ["--lang", "en"]);
  const outEn2 = path.join(tmp, "out/en/1.0.5.21");
  const pEn2 = rEn2.code === 0 ? run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", outEn2], { env: sshEnv }) : { code: 1, out: rEn2.out };
  check("N phát hành 1.0.5.21 (src/a.js trở về như gói ⇒ rời lớp đè)", rEn2.code === 0 && pEn2.code === 0,
    (rEn2.out + " " + pEn2.out).split("\n").filter((l) => /LỖI/.test(l)).join(" | "));
  const reqA2 = [];
  const rA2 = await runEn(devA, { request: (r) => { reqA2.push(r.url); return null; } });
  check("N Android: khoá rời lớp đè ⇒ XOÁ tệp đè, không tải lại src/a.js",
    rA2.restarted === true && !fs.existsSync(path.join(devA.writable, "hf_en/src/a.js")) && countUrl(reqA2, "/src/a.js") === 0,
    reqEnOf(reqA2));
  check("N Android: về đúng nội dung mới", diffContent(deviceContent(devA, base), stateAfter(base, [outEn2]).assets).length === 0);
  const reqI2 = [];
  const rI2 = await runEn(devI, { request: (r) => { reqI2.push(r.url); return null; } });
  check("N iOS: như trên — xoá tệp đè + về đúng nội dung gói iOS",
    rI2.restarted === true && !fs.existsSync(path.join(devI.writable, "hf_en/src/a.js")) &&
    diffContent(deviceContent(devI, iosBase), stateAfter(iosBase, [outEn2]).assets).length === 0, reqEnOf(reqI2));

  // ---- roll-forward cho lang en: bản MỚI = lớp đè của bản đích (không cần gói gốc)
  const rbEn = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--to", "1.0.5.20", "--lang", "en", "--out", path.join(tmp, "outrben")], { env: sshEnv });
  check("N roll-forward lang en: phát bản MỚI 1.0.5.22 = lớp đè 1.0.5.20",
    rbEn.code === 0 && fs.readlinkSync(path.join(remoteRoot, "en/current")) === "releases/1.0.5.22",
    rbEn.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));
  const uA3 = await runEn(devA);
  check("N Android ở 1.0.5.21 lên bản roll-forward 1.0.5.22 = nội dung 1.0.5.20",
    uA3.restarted === true && deviceState(devA) === "1.0.5.22" &&
    diffContent(deviceContent(devA, base), stateAfter(base, [outEn]).assets).length === 0,
    JSON.stringify({ restarted: uA3.restarted, state: deviceState(devA) }));
  const uI3 = await runEn(devI);
  check("N iOS ở 1.0.5.21 lên bản roll-forward 1.0.5.22 (máy ở bản bất kỳ lên bản mới)",
    uI3.restarted === true && deviceState(devI) === "1.0.5.22" &&
    diffContent(deviceContent(devI, iosBase), stateAfter(iosBase, [outEn]).assets).length === 0, JSON.stringify({ restarted: uI3.restarted, state: deviceState(devI) }));
  const devNew = materializeDevice(path.join(enDevRoot, "fresh-ios"), iosBase, pkgState(iosBase, "máy iOS mới cài gói"), "en");
  const uNew = await runEn(devNew);
  check("N iOS mới cài gói (chưa bản nào) lên 1.0.5.22 được ngay", uNew.restarted === true &&
    diffContent(deviceContent(devNew, iosBase), stateAfter(iosBase, [outEn]).assets).length === 0,
    JSON.stringify({ restarted: uNew.restarted, errors: uNew.errors }));

  // ---- ĐỐI CHỨNG ÂM: bộ KIỂU CŨ (manifest đủ khoá gói Android) trên máy iOS PHẢI FAIL
  const j52En = buildJ52Bundle(outEn, base, path.join(tmp, "outj52/en/1.0.5.23"), "1.0.5.23", []);
  const pJ52 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", j52En], { env: sshEnv });
  check("N phát hành được bộ kiểu cũ J52 cho lang en (để đo đối chứng âm)", pJ52.code === 0, pJ52.out.split("\n").filter((l) => /LỖI/.test(l)).join(" | "));
  const devJ = materializeDevice(path.join(enDevRoot, "j52-ios"), iosBase, pkgState(iosBase, "máy iOS @gói (bộ J52)"), "en");
  const seenJ = [];
  const rJ = await runEn(devJ, { onResponse: (url, status) => seenJ.push({ url: url, status: status }) });
  const bgm404 = seenJ.filter((x) => /\/res\/BGM\//.test(x.url) && x.status === 404).length;
  check("ĐỐI CHỨNG ÂM N: bộ J52 (liệt kê đủ khoá gói ANDROID) trên máy iOS ⇒ đòi tải khoá chỉ có ở APK ⇒ 404 ⇒ KHÔNG áp bản",
    rJ.entered === true && rJ.restarted !== true && deviceState(devJ) === null && bgm404 > 0,
    JSON.stringify({ entered: rJ.entered, restarted: rJ.restarted, state: deviceState(devJ), bgm404: bgm404 }));

  // ================================================================ tổng kết
  // Dọn dẹp tay: KHÔNG dùng h.finish() (nó process.exit theo bộ đếm của harness, bỏ qua kết quả test này).
  if (h.ws) { try { h.ws.close(); } catch (e) { /* đã đóng */ } }
  await h.stopMock();
  await h.stopAdmin();
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE").catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  if (fail) console.log("FAIL: " + failures.join(" · "));
  process.exit(fail ? 1 : 0);
}

main().catch(async (e) => {
  console.error("LỖI test: " + (e && e.stack ? e.stack : e));
  try { process.exit(1); } catch (_) { /* bỏ */ }
});
