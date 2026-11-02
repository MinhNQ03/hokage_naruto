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
const CLIENT = require("../hotfix/client_check");
const M = require("../hotfix/manifest");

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
function buildBase(root) {
  const mk = (rel, data) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
  mk("src/a.js", "var A = 1;\n");
  mk("src/b.js", "var B = 1;\n");
  mk("res_vn/src/vn_only.js", "var VN = 1;\n");        // chỉ có bản vn (như 32 Config*.js của gói thật)
  mk("res/img.png", "PNGOLD");
  mk("res/hokage_naruto_logo.png", "LOGO");
  mkJson(path.join(root, "res/project.manifest"), {
    version: "1.0.5", packageUrl: "http://" + SERVER + "/static/hotfix/vn/",
    remoteManifestUrl: "http://" + SERVER + "/static/hotfix/vn/project.manifest",
    remoteVersionUrl: "http://" + SERVER + "/static/hotfix/vn/version.manifest", assets: {}, searchPaths: [],
  });
  return root;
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
  return dir;
}

function buildDecoded(tmp) {
  const mk = (rel, data) => { const p = path.join(tmp, "decoded", rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
  mk("res/img.orig.png", "PNGOLD");                     // bản sao lưu của ảnh cũ (quy ước pack.sh)
  mk("res/img.png", "PNGNEW");                          // đổi 1 ảnh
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

// ------------------------------------------------------------------ MÔ PHỎNG MÁY NGƯỜI CHƠI
// Trạng thái máy = manifest trong writable/res_<lang>/ (version + md5 từng khoá) + nội dung tệp đang có.
const META = (rel) => rel === "project.manifest" || rel === "version.manifest" || rel === "changes.json" || rel === ".md5sums";

function pkgState(baseRoot, name) {
  const tree = M.treeFromDir(baseRoot, "vn");
  const assets = new Map(), content = new Map();
  for (const [key, a] of tree) {
    assets.set(key, { md5: a.md5, size: a.size });
    content.set(key, fs.readFileSync(path.join(baseRoot, a.rel)));
  }
  const pm = readJson(path.join(baseRoot, "res/project.manifest"));
  return { name: name || "máy @gói", version: String(pm.version), assets: assets, content: content };
}

// Máy đã nhận các bản trong `relDirs` (theo thứ tự): manifest = manifest bản cuối, nội dung = gói + tệp
// của từng bản đè lên (giống hệt việc AssetsManager ghi tệp vào writable/res_vn/).
function stateAfter(baseRoot, relDirs, name) {
  const st = pkgState(baseRoot);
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

// Áp ĐÚNG luật client: không tải khi version server ≤ version trong máy; ngược lại tải mọi khoá có md5
// khác manifest trong máy (`force` bỏ luật version — chỉ dùng cho đối chứng âm).
async function machineUpdate(st, port, opts) {
  const force = !!(opts && opts.force);
  const vres = await httpGet(port, "/static/hotfix/vn/version.manifest");
  if (vres.status !== 200) return { updated: false, reason: "không có bản phát hành (" + vres.status + ")", needed: [], bad: [] };
  const remoteVersion = String(readJsonBytes(vres.body).version || "");
  if (!force && M.compareVersion(remoteVersion, st.version) <= 0) {
    return { updated: false, reason: "server " + remoteVersion + " ≤ máy " + st.version + " ⇒ KHÔNG cập nhật", needed: [], bad: [], remoteVersion: remoteVersion };
  }
  const pres = await httpGet(port, "/static/hotfix/vn/project.manifest");
  const pm = readJsonBytes(pres.body);
  const assets = new Map();
  for (const [k, a] of Object.entries(pm.assets || {})) assets.set(k, { md5: String(a.md5), size: Number(a.size) });
  const needed = [], bad = [];
  for (const [key, a] of assets) {
    const local = st.assets.get(key);
    if (local && local.md5 === a.md5) continue;
    needed.push(key);
    const got = await httpGet(port, "/static/hotfix/vn/" + key);
    if (got.status !== 200) { bad.push({ key: key, status: got.status }); continue; }
    const gotMd5 = md5(got.body);
    if (gotMd5 !== a.md5) { bad.push({ key: key, status: 200, md5: gotMd5, want: a.md5 }); continue; }
    st.content.set(key, got.body);
  }
  if (bad.length) return { updated: false, reason: "tải tệp hỏng/404", needed: needed, bad: bad, remoteVersion: remoteVersion };
  st.assets = assets;
  st.version = remoteVersion;
  return { updated: true, needed: needed, bad: [], remoteVersion: remoteVersion };
}
function readJsonBytes(buf) { return JSON.parse(buf.toString("utf8")); }

// So trạng thái máy với bản đích: khoá nào sai nội dung, khoá thừa (không có trong manifest đích).
function diffState(st, target) {
  const wrong = [];
  for (const [key, a] of target.assets) {
    const buf = st.content.get(key);
    if (!buf || md5(buf) !== a.md5) wrong.push(key);
  }
  const extra = Array.from(st.assets.keys()).filter((k) => !target.assets.has(k));
  return { wrong: wrong, extra: extra };
}

// Bộ "KIỂU CŨ" = make.js chỉ phát tệp ĐỔI SO VỚI GÓI: manifest vẫn liệt kê đủ khoá (make.js cũ ghi cả
// cây) nhưng KHÔNG có tệp src/a.js vì bản này trả a về như gói — đúng thứ gây 404 ở máy đang ở bản trước.
function buildBadBundle(fromDir, dir, version) {
  fs.mkdirSync(dir, { recursive: true });
  const pm = readJson(path.join(fromDir, "project.manifest"));
  fs.writeFileSync(path.join(dir, "project.manifest"), JSON.stringify(Object.assign({}, pm, { version: version })));
  fs.writeFileSync(path.join(dir, "version.manifest"), JSON.stringify({
    version: version, packageUrl: pm.packageUrl, remoteManifestUrl: pm.remoteManifestUrl, remoteVersionUrl: pm.remoteVersionUrl,
  }));
  for (const f of M.walkFiles(fromDir)) {
    if (META(f.rel) || f.rel === "src/a.js") continue;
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
  CLIENT.run(t);

  // ================================================================ B. make.js
  log("B. make.js: chỉ phát tệp PHẢI PHÁT, bộ cài được từ MỌI bản đã phát");
  let clientDir = writeClient(tmp, { "a.js": "var A = 2;\n" });
  const r1 = make(base, tmp, "1.0.5.1", clientDir, ["--no-prev"]);
  check("make.js chạy được trên gói gốc giả (bản đầu tiên: --no-prev)", r1.code === 0, r1.code ? r1.out.split("\n").slice(-4).join(" | ") : "");
  const out1 = path.join(tmp, "out/vn/1.0.5.1");
  const pm1 = readJson(path.join(out1, "project.manifest"));
  const vm1 = readJson(path.join(out1, "version.manifest"));
  check("project.manifest version = 1.0.5.1", pm1.version === "1.0.5.1");
  check("version.manifest version = project.manifest version", vm1.version === pm1.version);
  const expectKeys = ["res/hokage_naruto_logo.png", "res/img.png", "src/a.js", "src/b.js", "src/vn_only.js"];
  check("manifest phủ ĐÚNG tập khoá engine nạp (gồm tệp chỉ có bản vn)", JSON.stringify(Object.keys(pm1.assets).sort()) === JSON.stringify(expectKeys), Object.keys(pm1.assets).sort().join(","));
  check("md5 của src/a.js trong manifest = md5 tệp phát đi", pm1.assets["src/a.js"].md5 === md5(fs.readFileSync(path.join(out1, "src/a.js"))));
  check("md5 của res/img.png trong manifest = md5 ảnh mới", pm1.assets["res/img.png"].md5 === md5(Buffer.from("PNGNEW")));
  const changes1 = readJson(path.join(out1, "changes.json"));
  const changed1 = changes1.changed.map((c) => c.key).sort();
  check("bộ 1.0.5.1 ĐÚNG tệp đã đổi (ảnh + 1 JS)", JSON.stringify(changed1) === JSON.stringify(["res/img.png", "src/a.js"]), changed1.join(","));
  check("không phát tệp không đổi (src/b.js, logo)", !fs.existsSync(path.join(out1, "src/b.js")) && !fs.existsSync(path.join(out1, "res/hokage_naruto_logo.png")));
  check("manifest KHÔNG chứa tệp chỉ có ở bản web (work/client/res khác)", Object.keys(pm1.assets).indexOf("res/aboard.png") < 0);
  const vf1 = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), out1, "--write-sums"]);
  check("hotfix_verify PASS trên bộ hợp lệ", vf1.code === 0, vf1.out.trim().slice(0, 120));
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
  check("chặn version bằng version gói", make(base, tmp, "1.0.5", clientDir, ["--no-prev"]).code !== 0);
  check("chặn version nhỏ hơn gói", make(base, tmp, "1.0.5.0", clientDir, ["--no-prev"]).code !== 0);
  check("chặn hotfix của bản app khác (1.0.6.1 cho gói 1.0.5)", make(base, tmp, "1.0.6.1", clientDir, ["--no-prev"]).code !== 0);
  const rNoPrev = make(base, tmp, "1.0.5.8", clientDir, ["--out", path.join(tmp, "fresh")]);
  check("thiếu danh sách bản đã phát ⇒ BÁO LỖI rõ (không sinh bộ không cài được từ bản trước)", rNoPrev.code !== 0 && /--no-prev/.test(rNoPrev.out) && /--prev/.test(rNoPrev.out), rNoPrev.out.trim().split("\n")[0]);
  const rPrevHigh = make(base, tmp, "1.0.5.1", clientDir, ["--prev", out1]);
  check("chặn version không lớn hơn bản đã phát (version chỉ được tăng)", rPrevHigh.code !== 0 && /LỚN HƠN|không nhỏ hơn/.test(rPrevHigh.out), rPrevHigh.out.trim().split("\n")[0]);
  const rTags = run(process.execPath, [path.join(TOOLS, "hotfix/make.js"), "--base-tag", "deployed-1.0.4", "--version", "1.0.4.1", "--dist", path.join(tmp, "distrong")]);
  check("--base-tag thiếu gói trong dist ⇒ báo lỗi rõ, không bịa manifest", rTags.code !== 0 && /dist/.test(rTags.out), rTags.out.trim().split("\n")[0]);

  // ---- 1.0.5.2: a.js TRẢ VỀ như gói, b.js đổi, thêm tệp mới src/new.js
  clientDir = writeClient(tmp, { "a.js": "var A = 1;\n", "b.js": "var B = 2;\n", "new.js": "var NEW = 1;\n" });
  const r2 = make(base, tmp, "1.0.5.2", clientDir, ["--prev", out1]);
  check("make.js 1.0.5.2 đọc được bản trước (--prev)", r2.code === 0, r2.code ? r2.out.split("\n").slice(-4).join(" | ") : "");
  const out2 = path.join(tmp, "out/vn/1.0.5.2");
  const changes2 = readJson(path.join(out2, "changes.json"));
  const changed2 = changes2.changed.map((c) => c.key).sort();
  check("bộ 1.0.5.2 có CẢ src/a.js (máy ở 1.0.5.1 cần tải lại bản đã về như gói)",
    changed2.indexOf("src/a.js") >= 0 && fs.existsSync(path.join(out2, "src/a.js")), changed2.join(","));
  check("nội dung src/a.js trong bộ 1.0.5.2 = nội dung GÓI (var A = 1)", fs.readFileSync(path.join(out2, "src/a.js"), "utf8") === "var A = 1;\n");
  check("changes.json ghi rõ tệp chỉ cần vì bản trước (neededForPrev)", (changes2.neededForPrev || []).indexOf("src/a.js") >= 0, (changes2.neededForPrev || []).join(","));
  check("bộ 1.0.5.2 KHÔNG phát tệp không đổi (src/vn_only.js, logo)", !fs.existsSync(path.join(out2, "src/vn_only.js")) && !fs.existsSync(path.join(out2, "res/hokage_naruto_logo.png")));
  const vf4 = run(process.execPath, [path.join(WORK, "deploy/hotfix_verify.js"), out2, "--write-sums"]);
  check("hotfix_verify PASS trên bộ 1.0.5.2", vf4.code === 0, vf4.out.trim().slice(0, 120));

  // ---- cảnh báo tệp KHỞI ĐỘNG
  const bootClient = writeClient(tmp + "/boot", { "AssetsManager.js": "// bản sửa bộ nạp\n", "a.js": "var A = 9;\n" });
  const rBoot = run(process.execPath, [path.join(TOOLS, "hotfix/make.js"), "--base", base, "--client", bootClient,
    "--decoded", path.join(tmp, "decoded"), "--brand", path.join(tmp, "brand"), "--version", "1.0.5.6",
    "--server", SERVER, "--out", path.join(tmp, "outboot"), "--no-prev"]);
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
    "--server", SERVER, "--out", path.join(tmp, "outpkg"), "--no-prev"]);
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
  check("tệp thường trong release của lang khác vẫn phát được (đối chứng dương)", res.status === 200);
  // manifest hỏng
  const frDir = path.join(remoteRoot, "fr/releases/1.0.5.1");
  fs.mkdirSync(frDir, { recursive: true });
  fs.writeFileSync(path.join(frDir, "version.manifest"), JSON.stringify({ version: "1.0.5.1" }));
  fs.writeFileSync(path.join(frDir, "project.manifest"), "{hong json");
  fs.symlinkSync("releases/1.0.5.1", path.join(remoteRoot, "fr/current"));
  res = await httpGet(port, "/static/hotfix/fr/project.manifest");
  check("manifest phát hành hỏng ⇒ 404 rõ ràng (không phát JSON rác)", res.status === 404);

  // ================================================================ D. MÔ PHỎNG MÁY
  log("D. Mô phỏng máy: bộ 1.0.5.2 phải cài được từ GÓI và từ 1.0.5.1");
  const p2 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", out2], { env: sshEnv });
  check("hotfix.sh phát hành 1.0.5.2 (symlink đổi nguyên tử)", p2.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.2");
  const stP = pkgState(base, "máy @gói 1.0.5");
  const st1 = stateAfter(base, [out1], "máy @1.0.5.1");
  const st2 = stateAfter(base, [out1, out2], "máy @1.0.5.2");
  const target2 = stateAfter(base, [out2], "bản đích 1.0.5.2");
  const uP2 = await machineUpdate(stP, port);
  const needFromPkg = changes2.changed.filter((c) => !c.fromPrev).map((c) => c.key).sort();
  check("máy ở GÓI tải được 1.0.5.2: mọi tệp cần tải GET 200 đúng md5",
    uP2.bad.length === 0 && JSON.stringify(uP2.needed.slice().sort()) === JSON.stringify(needFromPkg),
    uP2.needed.join(",") + " · cần:" + needFromPkg.join(",") + " · hỏng:" + JSON.stringify(uP2.bad));
  check("máy ở GÓI sau khi áp = nội dung 1.0.5.2", JSON.stringify(diffState(stP, target2).wrong) === "[]", diffState(stP, target2).wrong.join(","));
  const u12 = await machineUpdate(st1, port);
  check("máy ở 1.0.5.1 lên 1.0.5.2: tải được src/a.js (bản đã về như gói) — 200 đúng md5",
    u12.bad.length === 0 && u12.needed.indexOf("src/a.js") >= 0, u12.needed.join(","));
  check("máy ở 1.0.5.1 sau khi áp = nội dung 1.0.5.2", JSON.stringify(diffState(st1, target2).wrong) === "[]", diffState(st1, target2).wrong.join(","));
  // Bộ "KIỂU CŨ" (make.js không biết bản trước ⇒ thiếu src/a.js): dựng đúng tình huống J49b phải sửa rồi
  // phát hành như một bản thường để mô phỏng máy bắt được 404.
  const badRel = path.join(tmp, "outbad/vn/1.0.5.5");
  buildBadBundle(out2, badRel, "1.0.5.5");

  // ================================================================ E. LÙI BẢN = ROLL-FORWARD
  log("E. Lùi bản = ROLL-FORWARD: bản MỚI version cao hơn, nội dung = bản đích");
  const OUT_RB = path.join(tmp, "outrollback");
  const rbNoBase = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--to", "1.0.5.1", "--out", OUT_RB], { env: sshEnv });
  check("ĐỐI CHỨNG ÂM: --rollback thiếu --base (cần tệp trong gói) ⇒ báo lỗi rõ, KHÔNG đổi gì trên VPS",
    rbNoBase.code !== 0 && /--base/.test(rbNoBase.out) && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.2",
    rbNoBase.out.split("\n").filter((l) => /LỖI|cần --base/.test(l)).join(" | ").slice(0, 160));
  check("KHÔNG có bản mới nào được tạo trên VPS khi rollback thất bại", !fs.existsSync(path.join(remoteRoot, "vn/releases/1.0.5.3")));
  const rb = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--to", "1.0.5.1", "--base", base, "--out", OUT_RB], { env: sshEnv });
  check("--rollback phát hành BẢN MỚI 1.0.5.3 (không trỏ symlink về bản cũ)", rb.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.3", rb.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));
  check("bộ lùi được dựng ở thư mục --out của máy dev (không ghi vào repo)",
    fs.existsSync(path.join(OUT_RB, "vn/1.0.5.3/project.manifest")));
  check("version mới cao hơn MỌI bản đã phát (1.0.5.3 > 1.0.5.2)", readJson(path.join(remoteRoot, "vn/releases/1.0.5.3/version.manifest")).version === "1.0.5.3");
  check("history trên VPS ghi bản mới (lùi bản = phát hành thật)", fs.readFileSync(path.join(remoteRoot, "vn/history"), "utf8").trim().split("\n").pop() === "1.0.5.3");
  const pm3 = readJson(path.join(remoteRoot, "vn/releases/1.0.5.3/project.manifest"));
  const pmTarget1 = readJson(path.join(out1, "project.manifest"));
  check("project.manifest của bản lùi = manifest bản đích (chỉ khác version)",
    JSON.stringify(Object.assign({}, pm3, { version: "1.0.5.1" })) === JSON.stringify(pmTarget1));
  check("bộ lùi chứa tệp mà BẢN SAU đã đổi và bản đích trùng gói (src/b.js = nội dung gói)",
    fs.readFileSync(path.join(remoteRoot, "vn/releases/1.0.5.3/src/b.js"), "utf8") === "var B = 1;\n");
  check("bộ lùi chứa tệp của bản đích (src/a.js = var A = 2)",
    fs.readFileSync(path.join(remoteRoot, "vn/releases/1.0.5.3/src/a.js"), "utf8") === "var A = 2;\n");
  res = await httpGet(port, "/static/hotfix/vn/version.manifest");
  check("máy chủ phát ngay version 1.0.5.3 (không cần restart)", res.status === 200 && readJsonBytes(res.body).version === "1.0.5.3");
  const target1 = stateAfter(base, [out1], "bản đích 1.0.5.1");
  for (const st of [pkgState(base, "máy @gói 1.0.5"), stateAfter(base, [out1], "máy @1.0.5.1"), stateAfter(base, [out1, out2], "máy @1.0.5.2")]) {
    const before = st.name;
    const u = await machineUpdate(st, port);
    check("lùi bản: " + before + " → mọi tệp cần tải GET 200 đúng md5", u.bad.length === 0 && u.updated, u.bad.length ? JSON.stringify(u.bad) : "cần " + u.needed.length + " tệp");
    const d = diffState(st, target1);
    check("lùi bản: " + before + " sau khi áp = TOÀN BỘ nội dung bản đích 1.0.5.1",
      d.wrong.length === 0 && st.version === "1.0.5.3", (d.wrong.join(",") || "nội dung ok") + " · máy@" + st.version);
    check("lùi bản: " + before + " chỉ còn tệp thừa đã ghi rõ giới hạn (" + (d.extra.join(",") || "không có") + ")", d.extra.every((k) => k === "src/new.js"));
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
  const u34 = await machineUpdate(st3, port);
  check("máy ở bản lùi 1.0.5.3 lên 1.0.5.4: mọi tệp cần tải GET 200 đúng md5", u34.bad.length === 0 && u34.updated, JSON.stringify(u34.bad));
  check("máy ở 1.0.5.3 sau khi áp = nội dung 1.0.5.2", JSON.stringify(diffState(st3, target2b).wrong) === "[]", diffState(st3, target2b).wrong.join(","));

  const rbChanges = readJson(path.join(OUT_RB, "vn/1.0.5.3/changes.json"));
  check("changes.json ghi rõ giới hạn: khoá chỉ có ở bản sau mà gói không có (tệp thừa không nạp)",
    (rbChanges.unrepairableKeys || []).indexOf("src/new.js") >= 0, (rbChanges.unrepairableKeys || []).join(","));
  check("changes.json của bộ lùi ghi bản đích + version mới", rbChanges.target === "1.0.5.1" && rbChanges.version === "1.0.5.3");

  // E3: dựng bộ lùi từ bản đã tải sẵn trên máy dev (--from), không cần đọc VPS (--dry-run)
  const fromCopy = path.join(tmp, "fromcopy");
  fs.cpSync(path.join(remoteRoot, "vn"), fromCopy, { recursive: true, dereference: false });
  const rbFrom = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--from", fromCopy,
    "--to", "1.0.5.1", "--base", base, "--out", path.join(tmp, "outfrom"), "--dry-run"],
  { env: Object.assign({}, process.env, { SSH_BIN: "/bin/false" }) });
  check("--rollback --from <bản đã tải> dựng được bộ lùi ở máy dev, --dry-run không gọi mạng",
    rbFrom.code === 0 && fs.existsSync(path.join(tmp, "outfrom/vn/1.0.5.5/project.manifest")),
    rbFrom.out.split("\n").filter((l) => /roll-forward|LỖI/.test(l)).join(" | ").slice(0, 140));

  // ================================================================ F. ĐỐI CHỨNG ÂM cơ chế CŨ
  log("F. Đối chứng âm: lùi bản bằng SYMLINK (cơ chế cũ) KHÔNG tới được máy");
  const rmRollbackCmd = run("bash", [path.join(WORK, "deploy/hotfix_remote.sh"), remoteRoot, "rollback", "vn"]);
  check("hotfix_remote.sh từ chối lệnh 'rollback' kiểu cũ (nêu rõ ROLL-FORWARD)", rmRollbackCmd.code !== 0 && /ROLL-FORWARD/.test(rmRollbackCmd.out));
  setCurrent(remoteRoot, "1.0.5.1");   // = đúng việc `hotfix.sh --rollback` CŨ làm
  const stOld = stateAfter(base, [out1, out2], "máy @1.0.5.2 (đã nhận bản hỏng)");
  const uOld = await machineUpdate(stOld, port);
  check("ĐỐI CHỨNG ÂM (cơ chế cũ): máy đã nhận 1.0.5.2 KHÔNG cập nhật khi server lùi còn 1.0.5.1",
    uOld.updated === false && /≤/.test(uOld.reason), uOld.reason);
  check("ĐỐI CHỨNG ÂM (cơ chế cũ): máy vẫn giữ bản hỏng (src/b.js = var B = 2, KHÔNG về bản đích)",
    diffState(stOld, target1).wrong.indexOf("src/b.js") >= 0, diffState(stOld, target1).wrong.join(","));
  const stForce = stateAfter(base, [out1, out2], "máy @1.0.5.2 (ép lùi)");
  const uForce = await machineUpdate(stForce, port, { force: true });
  check("ĐỐI CHỨNG ÂM (cơ chế cũ): nếu CHO PHÉP lùi version thì tải tệp bản sau đã đổi ⇒ 404",
    uForce.bad.some((b) => b.key === "src/b.js" && b.status === 404), JSON.stringify(uForce.bad));
  setCurrent(remoteRoot, "1.0.5.4");   // trả lại bản đang phát thật

  // ================================================================ G. đăng nhập/server không vỡ
  log("G. Đăng nhập + lệnh server vẫn chạy trên mock có bật hotfix");
  const player = await h.playAs(1, "t14");
  check("signup + Login tạo nhân vật thật", !!player.characterId);
  const info = await h.rpc("PlayerInfo", []);
  check("PlayerInfo trả dữ liệu (handler server không bị ảnh hưởng bởi hotfix)", info && info.data && typeof info.data === "object");
  const cfg = await httpGet(port, "/static/clientConfigData.json");
  check("clientConfigData.json vẫn 200", cfg.status === 200);

  // H: bộ "kiểu cũ" (thiếu tệp bản trước đã đổi) phải bị mô phỏng máy bắt được
  log("H. Bộ phát hành KIỂU CŨ (thiếu tệp của bản trước) ⇒ máy báo 404 (đối chứng âm của luật J49b)");
  const pBad = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", badRel], { env: sshEnv });
  check("phát hành bộ kiểu cũ (1.0.5.5 thiếu src/a.js) để kiểm", pBad.code === 0, pBad.out.split("\n").filter((l) => /LỖI/.test(l)).join(" | "));
  const stOld1 = stateAfter(base, [out1], "máy @1.0.5.1");
  const uBad = await machineUpdate(stOld1, port);
  check("ĐỐI CHỨNG ÂM: bộ KIỂU CŨ (thiếu tệp src/a.js) ⇒ máy ở 1.0.5.1 tải src/a.js bị 404 (đúng lỗi J49b)",
    uBad.bad.some((b) => b.key === "src/a.js" && b.status === 404), JSON.stringify(uBad.bad));
  check("bộ phát hành ĐÚNG (1.0.5.2) thì cùng trạng thái máy tải được (đối chứng dương)", u12.bad.length === 0);

  // ================================================================ I. kiểm tĩnh hook phát hành
  log("I. Hook phát hành: pack.sh nhúng sửa main.js native + manifest đúng, server không còn manifest giả");
  const packSh = fs.readFileSync(path.join(WORK, "tools/pack/pack.sh"), "utf8");
  check("pack.sh gọi native_paths.js (đưa writable lên đầu search path)", packSh.indexOf("native_paths.js") >= 0);
  check("pack.sh gọi manifest.js (manifest trong gói đúng md5/size)", packSh.indexOf("manifest.js") >= 0);
  const idx = fs.readFileSync(path.join(WORK, "server/index.js"), "utf8");
  check("server/index.js phục vụ qua HOTFIX.serve (không còn trả assets rỗng)", idx.indexOf("HOTFIX.serve") >= 0 && idx.indexOf("assets: {}") < 0);
  const ipaMain = path.join(WORK, "ipa/Payload/Ninja Rebirth: Monster Reborn.app/main.js");
  if (fs.existsSync(ipaMain)) {
    const cpMain = path.join(tmp, "main.native.js");
    fs.copyFileSync(ipaMain, cpMain);
    const rn = run(process.execPath, [path.join(WORK, "tools/pack/native_paths.js"), cpMain]);
    const txt = fs.readFileSync(cpMain, "utf8");
    check("native_paths.js sửa được main.js native thật (thư mục gói mẫu)", rn.code === 0 && txt.indexOf('writableRoot + "res_vn/"') >= 0, rn.out.trim());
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
