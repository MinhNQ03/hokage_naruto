// J468: máy kẹt safe mode (chạy code gốc mãi) phải tự thoát nhờ server. Chạy code cập nhật trong gói + khối boot main.js thật.
//   node work/tools/tests/t468_unstick.js [AssetsManager.js của gói 1.0.7]
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), vm = require("vm"), crypto = require("crypto");
const UPD = require("../hotfix/updater_runner"), PACK = require("../pack/native_paths");
const clientFile = process.argv[2] || UPD.CLIENT;
const T = fs.mkdtempSync(path.join(os.tmpdir(), "t468-"));
const put = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const J = JSON.stringify, V = "1.0.7.135", code = "var x=1;\n";
const asset = { "src/A.js": { md5: crypto.createHash("md5").update(code).digest("hex"), size: code.length } };
const man = (v) => J({ packageUrl: "", remoteManifestUrl: "", remoteVersionUrl: "", version: v, assets: asset, searchPaths: [] });
const rel = path.join(T, "hf/vn/releases", V);
put(path.join(rel, "version.manifest"), J({ version: V })); put(path.join(rel, "project.manifest"), man(V)); put(path.join(rel, "src/A.js"), code);
fs.symlinkSync("releases/" + V, path.join(T, "hf/vn/current"));
process.env.HOTFIX_DIR = path.join(T, "hf");
const HF = require("../../server/hotfix_store");
let pass = 0, fail = 0, files = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
function device(name) {
  const d = { bundle: path.join(T, name, "bundle"), writable: path.join(T, name, "w") };
  put(path.join(d.bundle, "res/project.manifest"), J({ version: "1.0.7", assets: {} }));
  put(path.join(d.writable, "hf_vn/project.manifest"), man(V)); put(path.join(d.writable, "hf_vn/src/A.js"), code);
  put(path.join(d.writable, "hotfix_boot.json"), J({ version: V, count: 2, bad: V }));
  return d;
}
function boot(d) {
  UPD.nativeBootCleanup(d.writable);
  const ctx = { jsb: { fileUtils: UPD.makeFileUtils({ writableDir: d.writable, bundleDir: d.bundle }).api }, Uint8Array, JSON, Math, parseInt, isNaN, String };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(PACK.BOOT_BLOCK, ctx); return ctx.hotfixBoot;
}
(async () => {
  const srv = http.createServer((q, r) => { if (/\.js$/.test(q.url)) files++; if (!HF.serve(q, r, q.url.split("?")[0])) { r.statusCode = 404; r.end(); } });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + srv.address().port + "/";
  const open = (d) => UPD.runUpdater({ bundleDir: d.bundle, writableDir: d.writable, lang: "vn", serverUrl: url, timeoutMs: 15000, clientFile });
  const d = device("a");
  ok(boot(d).reason === "safe-mode", "máy bị đánh dấu hỏng ⇒ safe mode (chạy code gốc)");
  let r = await open(d);
  ok(r.entered && !r.restarted && boot(d).reason === "safe-mode", "ĐỐI CHỨNG: không có bản sửa ⇒ mở lại vẫn kẹt mãi");
  HF.unlock("10.9.9.9"); r = await open(d);
  ok(!r.restarted, "mở khoá IP khác ⇒ máy này không đổi gì");
  HF.unlock("::ffff:127.0.0.1"); files = 0;
  ok(boot(d).reason === "safe-mode", "lần mở sau vẫn bắt đầu ở safe mode");
  r = await open(d);
  ok(r.restarted === true, "bộ cập nhật áp bản mở khoá và tự khởi động lại code");
  ok(files === 1, "chỉ tải 1 tệp vài byte, không tải lại gói nóng (" + files + ")");
  const b = boot(d);
  ok(b.skipWritable === false && b.reason === "ok", "sau đó chạy code mới (" + b.reason + " v=" + b.version + ")");
  ok(fs.readFileSync(path.join(d.writable, "hf_vn/src/A.js"), "utf8") === code, "tệp gói nóng còn nguyên");
  r = await open(d);
  ok(r.entered && !r.restarted, "lần mở kế không khởi động lại thừa");
  const d2 = device("b"); fs.unlinkSync(path.join(d2.writable, "hotfix_boot.json"));
  await open(d2); ok(boot(d2).skipWritable === false, "máy khoẻ chung IP vẫn chạy code mới");
  const h = boot(d2); ok(/^1\.0\.7\.135\.\d+$/.test(h.version), "bản kế 1.0.7.136 vẫn mới hơn " + h.version);
  srv.close(); fs.rmSync(T, { recursive: true, force: true });
  console.log("t468: " + pass + " PASS, " + fail + " FAIL"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log(e); process.exit(1); });
