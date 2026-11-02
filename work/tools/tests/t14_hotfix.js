#!/usr/bin/env node
// T14 (J49) — CẬP NHẬT NÓNG thật cho bản native: kiểm công cụ (make.js), máy chủ phát tệp, script phát
// hành/lùi bản, và phần client (qua sandbox ở t14_client.js).
//
//   PGDATABASE=ninja_test MOCK_PORT=34701 T14_SCHEMA=j80 node work/tools/tests/t14_hotfix.js
//
// Phủ những gì người dùng yêu cầu:
//   A. CLIENT (sandbox): mất mạng / tải dở / manifest hỏng / bản cũ nhiều phiên bản ⇒ không thoát app,
//      không kẹt; cache writable cũ hơn gói thì package thắng, mới hơn gói thì giữ cache; có đối chứng âm
//      bằng NGUYÊN VĂN AssetsManager.js của tag deployed-1.0.4.
//   B. make.js: manifest đúng md5/size của tệp engine nạp, chỉ gồm tệp ĐÃ ĐỔI + manifest đủ khoá; chặn
//      version bằng/nhỏ hơn gói, version khác bản app.
//   C. Máy chủ: phát version.manifest/project.manifest/tệp từ HOTFIX_DIR (symlink `current`); CHỈ phát tệp
//      có trong manifest; chặn traversal/URL mã hoá/symlink thoát thư mục; ngôn ngữ chưa phát hành ⇒ 404.
//   D. hotfix.sh: --dry-run không gọi mạng (SSH_BIN=/bin/false); đẩy + kích hoạt bằng "ssh giả"; rollback
//      về bản trước; lùi lần hai ⇒ FAIL rõ ràng; bản hỏng ⇒ không đẩy.
//   E. Không vỡ luồng đăng nhập/server (signup + Login + PlayerInfo trên mock có bật hotfix).
//
// Ghi chú môi trường: cổng/schema suy ra từ MOCK_PORT qua work/tools/ports.js (schema t<MOCK_PORT>_t14),
// ghi đè bằng T14_SCHEMA. Không đụng cổng/DB của người dùng (nhờ ports.testDatabase + guard).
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

// ------------------------------------------------------------------ dựng "gói gốc" giả (nhỏ, đủ mọi tư thế)
function buildBase(root) {
  const mk = (rel, data) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
  mk("src/a.js", "var A = 1;\n");
  mk("src/b.js", "var B = 1;\n");
  mk("res_vn/src/vn_only.js", "var VN = 1;\n");        // chỉ có bản vn (như 32 Config*.js của gói thật)
  mk("res/img.png", "PNGOLD");
  mk("res/hokage_naruto_logo.png", "LOGO");
  mkJson(path.join(root, "res/project.manifest"), {
    version: "1.0.5", packageUrl: "http://127.0.0.1:34701/static/hotfix/vn/",
    remoteManifestUrl: "http://127.0.0.1:34701/static/hotfix/vn/project.manifest",
    remoteVersionUrl: "http://127.0.0.1:34701/static/hotfix/vn/version.manifest", assets: {}, searchPaths: [],
  });
  return root;
}

function buildCurrent(tmp) {
  const mk = (rel, data) => { const p = path.join(tmp, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
  mk("client/a.js", "var A = 2;\n");                    // sửa 1 chuỗi
  mk("client/new.js", "var NEW = 1;\n");                // thêm tệp
  mk("decoded/res/img.orig.png", "PNGOLD");             // bản sao lưu của ảnh cũ
  mk("decoded/res/img.png", "PNGNEW");                  // đổi 1 ảnh
  mk("brand/hokage_naruto_logo.png", "LOGO");
  // code cũ có IP production trong mainCtrl/Cache.js không ảnh hưởng test này (make.js sửa theo server).
}

function make(base, tmp, version, extra) {
  const args = [path.join(TOOLS, "hotfix/make.js"), "--base", base, "--client", path.join(tmp, "client"),
    "--decoded", path.join(tmp, "decoded"), "--brand", path.join(tmp, "brand"),
    "--version", version, "--server", "127.0.0.1:34701", "--out", path.join(tmp, "out")].concat(extra || []);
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

async function main() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "t14-hotfix-"));
  const base = buildBase(path.join(tmp, "base"));
  buildCurrent(tmp);
  console.log("T14 hotfix — schema " + SCHEMA + ", cổng " + PORTS.mockPort(60, "T14_MOCK_PORT") + ", tmp " + tmp);

  // ================================================================ A. client (sandbox)
  log("A. Client: không thoát app / không kẹt khi lỗi cập nhật");
  CLIENT.run(t);

  // ================================================================ B. make.js
  log("B. make.js: manifest theo md5/size thật, chỉ tệp đã đổi");
  const r1 = make(base, tmp, "1.0.5.1");
  check("make.js chạy được trên gói gốc giả", r1.code === 0, r1.code ? r1.out.split("\n").slice(-4).join(" | ") : "");
  const out1 = path.join(tmp, "out/vn/1.0.5.1");
  const pm1 = JSON.parse(fs.readFileSync(path.join(out1, "project.manifest"), "utf8"));
  const vm1 = JSON.parse(fs.readFileSync(path.join(out1, "version.manifest"), "utf8"));
  check("project.manifest version = 1.0.5.1", pm1.version === "1.0.5.1");
  check("version.manifest version = project.manifest version", vm1.version === pm1.version);
  const expectKeys = ["res/hokage_naruto_logo.png", "res/img.png", "src/a.js", "src/b.js", "src/new.js", "src/vn_only.js"];
  check("manifest phủ ĐÚNG tập khoá engine nạp (gồm tệp chỉ có bản vn)", JSON.stringify(Object.keys(pm1.assets).sort()) === JSON.stringify(expectKeys), Object.keys(pm1.assets).sort().join(","));
  check("md5 của src/a.js trong manifest = md5 tệp phát đi", pm1.assets["src/a.js"].md5 === md5(fs.readFileSync(path.join(out1, "src/a.js"))));
  check("md5 của res/img.png trong manifest = md5 ảnh mới", pm1.assets["res/img.png"].md5 === md5(Buffer.from("PNGNEW")));
  const changes = JSON.parse(fs.readFileSync(path.join(out1, "changes.json"), "utf8"));
  const changedKeys = changes.changed.map((c) => c.key).sort();
  check("bộ tệp phát đi ĐÚNG tệp đã đổi (ảnh + 2 JS)", JSON.stringify(changedKeys) === JSON.stringify(["res/img.png", "src/a.js", "src/new.js"]), changedKeys.join(","));
  check("không phát tệp không đổi (src/b.js, res/hokage_naruto_logo.png)", !fs.existsSync(path.join(out1, "src/b.js")) && !fs.existsSync(path.join(out1, "res/hokage_naruto_logo.png")));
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
  check("chặn version bằng version gói", make(base, tmp, "1.0.5").code !== 0);
  check("chặn version nhỏ hơn gói", make(base, tmp, "1.0.5.0").code !== 0);
  check("chặn hotfix của bản app khác (1.0.6.1 cho gói 1.0.5)", make(base, tmp, "1.0.6.1").code !== 0);
  const rTags = run(process.execPath, [path.join(TOOLS, "hotfix/make.js"), "--base-tag", "deployed-1.0.4", "--version", "1.0.4.1", "--dist", path.join(tmp, "distrong")]);
  check("--base-tag thiếu gói trong dist ⇒ báo lỗi rõ, không bịa manifest", rTags.code !== 0 && /dist/.test(rTags.out), rTags.out.trim().split("\n")[0]);

  // base là GÓI NÉN (.apk giả) — đường xử lý khác hẳn thư mục
  fs.writeFileSync(path.join(base, "main.js"), "// main native giả\n");
  const zipPath = path.join(tmp, "base-1.0.5.apk");
  const zipCode = "import zipfile,os,sys\nz=zipfile.ZipFile(sys.argv[1],'w')\nfor dp,_,fs in os.walk(sys.argv[2]):\n    for f in fs:\n        p=os.path.join(dp,f); z.write(p,'assets/'+os.path.relpath(p,sys.argv[2]))\nz.close()\n";
  const rz = run("python3", ["-I", "-c", zipCode, zipPath, base]);
  check("dựng được gói nén giả để kiểm nhánh .apk", rz.code === 0, rz.out.slice(0, 200));
  const rPkg = run(process.execPath, [path.join(TOOLS, "hotfix/make.js"), "--base", zipPath, "--client", path.join(tmp, "client"),
    "--decoded", path.join(tmp, "decoded"), "--brand", path.join(tmp, "brand"), "--version", "1.0.5.1",
    "--server", "127.0.0.1:34701", "--out", path.join(tmp, "outpkg")]);
  check("make.js đọc gói nén (.apk) như gói thật", rPkg.code === 0, rPkg.out.split("\n").slice(-3).join(" | "));
  if (rPkg.code === 0) {
    const a = JSON.parse(fs.readFileSync(path.join(tmp, "outpkg/vn/1.0.5.1/project.manifest"), "utf8"));
    const b = JSON.parse(fs.readFileSync(path.join(out1, "project.manifest"), "utf8"));
    check("manifest từ gói nén = manifest từ thư mục (cùng md5 toàn bộ khoá)", JSON.stringify(a.assets) === JSON.stringify(b.assets));
  }

  // ================================================================ C+D. Máy chủ + phát hành
  log("C. Máy chủ: phát tệp từ HOTFIX_DIR, chặn tệp lạ/traversal");
  const remoteRoot = path.join(tmp, "remote");
  const fakeSh = path.join(tmp, "fakessh");
  fs.writeFileSync(fakeSh, '#!/usr/bin/env bash\nargs=("$@")\ncmd="${args[${#args[@]}-1]}"\nexec bash -c "$cmd"\n');
  fs.chmodSync(fakeSh, 0o755);
  const sshEnv = Object.assign({}, process.env, { SSH_BIN: fakeSh, NINJA_VPS: "127.0.0.1", HOTFIX_REMOTE_DIR: remoteRoot });
  const h = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(60, "T14_MOCK_PORT"), adminPort: PORTS.adminPort(60, "T14_ADMIN_PORT") });
  await h.prepare("t14-owner-pass");   // schema sạch + migration TRƯỚC khi dựng mock

  // D1: --dry-run không được gọi mạng (SSH_BIN=/bin/false)
  const dry = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", out1, "--dry-run"], { env: Object.assign({}, process.env, { SSH_BIN: "/bin/false" }) });
  check("hotfix.sh --dry-run chạy được với SSH_BIN=/bin/false (không gọi mạng)", dry.code === 0, dry.out.split("\n").slice(-2).join(" | "));
  check("hotfix.sh --dry-run KHÔNG tạo thư mục trên 'VPS'", !fs.existsSync(remoteRoot) || fs.readdirSync(remoteRoot).length === 0);
  const dryRb = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback", "--dry-run"], { env: Object.assign({}, process.env, { SSH_BIN: "/bin/false" }) });
  check("hotfix.sh --rollback --dry-run chạy được (không gọi mạng)", dryRb.code === 0);

  // D2: bản hỏng KHÔNG được đẩy lên
  const badPush = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", badDir], { env: sshEnv });
  check("ĐỐI CHỨNG ÂM: bộ phát hành hỏng ⇒ hotfix.sh từ chối đẩy", badPush.code !== 0 && !fs.existsSync(path.join(remoteRoot, "vn/current")));

  // D3: phát hành thật qua "ssh giả"
  const p1 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", out1], { env: sshEnv });
  check("hotfix.sh phát hành 1.0.5.1 qua ssh giả", p1.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.1", p1.out.split("\n").filter((l) => /PHÁT HÀNH|LỖI/.test(l)).join(" | "));

  // D4: phát hành bản 2 rồi lùi
  fs.writeFileSync(path.join(tmp, "client/a.js"), "var A = 3;\n");
  make(base, tmp, "1.0.5.2");
  const p2 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--dir", path.join(tmp, "out/vn/1.0.5.2")], { env: sshEnv });
  check("hotfix.sh phát hành 1.0.5.2 (symlink đổi nguyên tử)", p2.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.2");

  // C: máy chủ sau khi phát hành
  svc = await h.startMock({ HOTFIX_DIR: remoteRoot, MOCK_LOG_CMDS: "0" });
  const port = h.mockPort;
  let res = await httpGet(port, "/static/hotfix/vn/version.manifest");
  const vmSrv = JSON.parse(res.body.toString("utf8"));
  check("GET version.manifest: 200 + version 1.0.5.2 (lấy từ manifest thật, không phải hằng số)", res.status === 200 && vmSrv.version === "1.0.5.2", "status=" + res.status + " version=" + vmSrv.version);
  res = await httpGet(port, "/static/hotfix/vn/project.manifest");
  const pmSrv = JSON.parse(res.body.toString("utf8"));
  check("GET project.manifest: 200 + cùng version", res.status === 200 && pmSrv.version === "1.0.5.2");
  res = await httpGet(port, "/static/hotfix/vn/src/a.js");
  check("GET tệp đã đổi: đúng nội dung mới (var A = 3)", res.status === 200 && res.body.toString("utf8") === "var A = 3;\n", res.body.toString("utf8").trim());
  res = await httpGet(port, "/static/hotfix/vn/changes.json");
  check("tệp LẠ trong release (changes.json) bị chặn 404", res.status === 404);
  res = await httpGet(port, "/static/hotfix/vn/res/img.png");
  check("GET ảnh đã đổi: md5 khớp manifest", res.status === 200 && md5(res.body) === changes.changed.find((c) => c.key === "res/img.png").md5);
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
  // symlink thoát thư mục release
  const relVn = path.join(remoteRoot, "vn/releases/1.0.5.2");
  fs.symlinkSync("/etc/passwd", path.join(relVn, "res/evil.js"));
  const pmEvil = JSON.parse(fs.readFileSync(path.join(relVn, "project.manifest"), "utf8"));
  pmEvil.assets["res/evil.js"] = { size: fs.statSync("/etc/passwd").size, md5: "x" };
  fs.writeFileSync(path.join(relVn, "project.manifest"), JSON.stringify(pmEvil));
  res = await httpGet(port, "/static/hotfix/vn/res/evil.js");
  check("symlink trong release trỏ ra ngoài ⇒ bị chặn (realpath phải nằm trong release)", res.status === 404);
  // manifest hỏng
  const enDir = path.join(remoteRoot, "en/releases/1.0.5.2");
  fs.mkdirSync(enDir, { recursive: true });
  fs.writeFileSync(path.join(enDir, "version.manifest"), JSON.stringify({ version: "1.0.5.2" }));
  fs.writeFileSync(path.join(enDir, "project.manifest"), "{hong json");
  fs.symlinkSync("releases/1.0.5.2", path.join(remoteRoot, "en/current"));
  res = await httpGet(port, "/static/hotfix/en/project.manifest");
  check("manifest phát hành hỏng ⇒ 404 rõ ràng (không phát JSON rác)", res.status === 404);

  // D5: lùi bản — máy chủ phát bản TRƯỚC ngay, không cần restart
  const rb1 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback"], { env: sshEnv });
  check("hotfix.sh --rollback về bản trước", rb1.code === 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.1", rb1.out.split("\n").filter((l) => /LÙI|LỖI/.test(l)).join(" | "));
  res = await httpGet(port, "/static/hotfix/vn/version.manifest");
  check("sau rollback, máy chủ phát version 1.0.5.1 (không cần restart)", res.status === 200 && JSON.parse(res.body.toString("utf8")).version === "1.0.5.1");
  res = await httpGet(port, "/static/hotfix/vn/src/a.js");
  check("sau rollback, nội dung tệp quay về bản 1.0.5.1 (var A = 2)", res.status === 200 && res.body.toString("utf8") === "var A = 2;\n");
  const rb2 = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--rollback"], { env: sshEnv });
  check("ĐỐI CHỨNG ÂM: lùi lần hai (không còn bản cũ hơn) ⇒ FAIL rõ ràng, không nhảy lên bản hỏng", rb2.code !== 0 && fs.readlinkSync(path.join(remoteRoot, "vn/current")) === "releases/1.0.5.1");
  const st = run("bash", [path.join(WORK, "deploy/hotfix.sh"), "--status"], { env: sshEnv });
  check("hotfix.sh --status đọc được bản đang phát hành", st.code === 0 && /current=1\.0\.5\.1/.test(st.out), st.out.split("\n")[0]);

  // ================================================================ E. login/server không vỡ
  log("E. Đăng nhập + lệnh server vẫn chạy trên mock có bật hotfix");
  const player = await h.playAs(1, "t14");
  check("signup + Login tạo nhân vật thật", !!player.characterId);
  const info = await h.rpc("PlayerInfo", []);
  check("PlayerInfo trả dữ liệu (handler server không bị ảnh hưởng bởi hotfix)", info && info.data && typeof info.data === "object");
  const cfg = await httpGet(port, "/static/clientConfigData.json");
  check("clientConfigData.json vẫn 200", cfg.status === 200);

  // ================================================================ F. kiểm tĩnh hook phát hành
  log("F. Hook phát hành: pack.sh nhúng sửa main.js native + manifest đúng, server không còn manifest giả");
  const packSh = fs.readFileSync(path.join(WORK, "tools/pack/pack.sh"), "utf8");
  check("pack.sh gọi native_paths.js (đưa writable lên đầu search path)", packSh.indexOf("native_paths.js") >= 0);
  check("pack.sh gọi manifest.js (manifest trong gói đúng md5/size)", packSh.indexOf("manifest.js") >= 0);
  const idx = fs.readFileSync(path.join(WORK, "server/index.js"), "utf8");
  check("server/index.js phục vụ qua HOTFIX.serve (không còn trả assets rỗng)", idx.indexOf("HOTFIX.serve") >= 0 && idx.indexOf("assets: {}") < 0);
  // chạy native_paths.js trên main.js NATIVE thật của gói mẫu (bản chỉ đọc)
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
  // pack/manifest.js sinh manifest trong gói khớp md5 tệp
  const stageRoot = path.join(tmp, "stage");
  fs.cpSync(base, stageRoot, { recursive: true });
  const rMan = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--root", stageRoot, "--version", "1.0.5", "--server", "127.0.0.1:34701"]);
  check("pack/manifest.js sinh manifest trong gói", rMan.code === 0, rMan.out.trim());
  if (rMan.code === 0) {
    const pmp = JSON.parse(fs.readFileSync(path.join(stageRoot, "res/project.manifest"), "utf8"));
    const key = "src/vn_only.js";
    check("manifest trong gói có md5 đúng của bản ưu tiên (res_vn/src)", pmp.assets[key] && pmp.assets[key].md5 === md5(fs.readFileSync(path.join(stageRoot, "res_vn/src/vn_only.js"))));
    const rMan2 = run(process.execPath, [path.join(WORK, "tools/pack/manifest.js"), "--root", stageRoot, "--version", "1.0.5", "--server", "127.0.0.1:34701"]);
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
