// J241 — lớp lỗi: id hàng trong balance_patch.rows_add KHÔNG được trùng id đã có trong ConfigData của
// BẤT KỲ gói đang phát hành (Config.js bỏ qua id đã có ⇒ máy giữ hàng cũ khác nội dung ⇒ ShopItem ném lỗi).
// (a) work/decoded ConfigData.json, (b) ConfigData giải mã từ dist/hokage-naruto-1.0.7.apk (thiếu apk ⇒ SKIP).
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const WORK = path.join(__dirname, "../..");
const patch = require(path.join(WORK, "server/balance_patch.json"));
let fail = 0, pass = 0;
function check(ok, msg) { if (ok) pass++; else fail++; console.log((ok ? "PASS " : "FAIL ") + msg); }

function idsOf(cfg) { const o = {}; for (const t in cfg) if (Array.isArray(cfg[t])) o[t] = new Set(cfg[t].map((r) => String(r && r.id))); return o; }
function compare(label, cfg) {
  const ids = idsOf(cfg);
  for (const t of Object.keys(patch.rows_add || {})) {
    const clash = (patch.rows_add[t] || []).map((r) => String(r.id)).filter((id) => ids[t] && ids[t].has(id));
    check(clash.length === 0, label + " bảng " + t + ": id thêm không trùng gói (trùng: " + (clash.join(",") || "không") + ")");
  }
}
const decoded = path.join(WORK, "decoded/res_vn/res/ConfigData.json");
if (fs.existsSync(decoded)) compare("decoded", JSON.parse(fs.readFileSync(decoded, "utf8")));
else console.log("SKIP decoded ConfigData.json không có");

const apk = path.join(WORK, "../dist/hokage-naruto-1.0.7.apk");
const apk2 = "/home/minhnq03/Downloads/game ninja tự làm/dist/hokage-naruto-1.0.7.apk";
const apkPath = [apk, apk2].find((p) => fs.existsSync(p));
if (!apkPath) console.log("SKIP apk 1.0.7 không có trên máy");
else {
  const py = `
import sys, zipfile, json
sys.path.insert(0, sys.argv[1]); import dds
keys=[dds.xxh32(s) for s in dds.KEY_STRINGS]; dds.table_for(keys)
raw=zipfile.ZipFile(sys.argv[2]).read('assets/res_vn/res/ConfigData.json')
sys.stdout.buffer.write(dds.decode(raw,keys) if raw[:3]==b'DDS' else raw)`;
  const out = execFileSync("python3", ["-I", "-c", py, path.join(WORK, "decoder"), apkPath], { maxBuffer: 1 << 29 });
  compare("apk1.0.7", JSON.parse(out.toString("utf8")));
}
console.log("PASS=" + pass + " FAIL=" + fail);
process.exit(fail ? 1 : 0);
