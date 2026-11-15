// J241 — lớp lỗi: id hàng trong balance_patch.rows_add KHÔNG được trùng id đã có trong ConfigData của
// BẤT KỲ gói đang phát hành (Config.js bỏ qua id đã có ⇒ máy giữ hàng cũ khác nội dung ⇒ ShopItem ném lỗi).
// (a) work/decoded ConfigData.json, (b) ConfigData giải mã từ dist/hokage-naruto-1.0.7.apk (thiếu apk ⇒ SKIP).
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const WORK = path.join(__dirname, "../..");
const patch = require(path.join(WORK, "server/balance_patch.json"));
let fail = 0, pass = 0;
function check(ok, msg) { if (ok) pass++; else fail++; console.log((ok ? "PASS " : "FAIL ") + msg); }

const rowKeys = (t, rk) => (rk || {})[t] || ["id"];
const keyOf = (t, r, rk) => rowKeys(t, rk).map((k) => String(r && r[k])).join(":");
function idsOf(cfg, rk) { const o = {}; for (const t in cfg) if (Array.isArray(cfg[t])) o[t] = new Set(cfg[t].map((r) => keyOf(t, r, rk))); return o; }
// trả về danh sách {table, key} va chạm giữa rows_add của p và cfg
function findClashes(p, cfg) {
  const ids = idsOf(cfg, p.row_keys), out = [];
  for (const t of Object.keys(p.rows_add || {}))
    for (const r of p.rows_add[t] || []) { const k = keyOf(t, r, p.row_keys); if (ids[t] && ids[t].has(k)) out.push({ table: t, key: k }); }
  return out;
}
function compare(label, cfg) {
  for (const t of Object.keys(patch.rows_add || {})) {
    const clash = findClashes({ row_keys: patch.row_keys, rows_add: { [t]: patch.rows_add[t] } }, cfg).map((c) => c.key);
    check(clash.length === 0, label + " bảng " + t + " (khoá " + rowKeys(t, patch.row_keys).join("+") + "): khoá thêm không trùng gói (trùng: " + (clash.join(",") || "không") + ")");
  }
}
// Đối chứng đỏ: dữ liệu giả có shop id 55 (đã có trong apk) phải bị phát hiện, báo đúng khoá.
{
  const fakeCfg = { shop: [{ id: 55 }], hero_quality: [{ hero_id: 1, quality: 2 }] };
  const c1 = findClashes({ rows_add: { shop: [{ id: 55 }, { id: 56 }] } }, fakeCfg);
  check(c1.length === 1 && c1[0].key === "55", "tự kiểm: shop id 55 trùng bị phát hiện, đúng khoá");
  const c2 = findClashes({ row_keys: patch.row_keys, rows_add: { hero_quality: [{ hero_id: 1, quality: 2 }, { hero_id: 1, quality: 3 }] } }, fakeCfg);
  check(c2.length === 1 && c2[0].key === "1:2", "tự kiểm: khoá ghép hero_quality 1:2 trùng bị phát hiện");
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
