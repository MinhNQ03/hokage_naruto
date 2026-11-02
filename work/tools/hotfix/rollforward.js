// T14 (J49b) — LUẬT CHUNG của bộ cập nhật nóng: bộ phát hành phải cài được từ BẤT KỲ trạng thái máy
// nào (gói gốc hoặc một bản đã phát trước đó), và "lùi bản" phải là ROLL-FORWARD (version cao hơn).
//
// Vì sao: client AssetsManager.js (checkNet) chỉ tải khi version server MỚI HƠN version trong máy
// ("không để bản cũ đè code mới hơn"), và AssetsManager chỉ tải khoá có md5 KHÁC manifest trong máy.
// Nên:
//   1) bộ phát hành phải chứa MỌI khoá mà một máy ở bất kỳ bản đã phát nào cần tải để về bản này —
//      không chỉ khoá đổi so với GÓI (tệp đổi ở bản trước rồi bản này trả về như gói vẫn phải có);
//   2) "lùi bản" = phát bản MỚI có version cao hơn mọi version đã từng phát, nội dung = bản đích.
//
// Tệp mà bản cập nhật sửa hỏng thì máy KHÔNG tự cứu được (chạy trước/trong bộ nạp code ⇒ app chết
// trước khi AssetsManager kịp chạy): main.js + bộ nạp. Cảnh báo RÕ khi bộ phát hành đụng các tệp này.
const fs = require("fs");
const path = require("path");
const M = require("./manifest");

const BOOT_CRITICAL = ["main.js", "AssetsManager.js", "InitScene.js", "Files.js"];

function bootCritical(keys) {
  return Array.from(keys || []).filter((k) => BOOT_CRITICAL.indexOf(path.posix.basename(String(k))) >= 0);
}

// assets của manifest (object) → Map khoá → {md5, size}. Nhận cả Map.
function asMap(assets) {
  if (assets instanceof Map) return assets;
  const m = new Map();
  for (const k of Object.keys(assets || {})) {
    const a = assets[k] || {};
    m.set(k, { md5: String(a.md5 == null ? "" : a.md5), size: Number(a.size || 0) });
  }
  return m;
}

// Một bản ĐÃ PHÁT HÀNH = một "trạng thái máy" có thể có: manifest của nó là local manifest của máy
// đã nhận bản đó. Chỉ cần project.manifest (danh sách khoá + md5), không cần tệp.
function readRelease(dir, name) {
  const p = path.join(dir, "project.manifest");
  if (!fs.existsSync(p)) throw new Error("không thấy " + p + " (cần project.manifest của bản đã phát hành)");
  let json;
  try { json = JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { throw new Error("project.manifest hỏng JSON: " + p); }
  if (!json || typeof json.assets !== "object") throw new Error("project.manifest không có assets: " + p);
  return { name: name || String(json.version || path.basename(dir)), version: String(json.version || path.basename(dir)), dir: dir, assets: asMap(json.assets), manifest: json };
}

// Khoá cần PHÁT ĐI: khoá của bản đích mà TỒN TẠI một trạng thái máy (states) thiếu nó hoặc có md5 khác.
// Trả { keys: [...], why: Map key → [tên trạng thái cần tải] } — `why` để in log/báo cáo.
function plan(target, states) {
  const keys = [];
  const why = new Map();
  for (const [key, a] of target) {
    const from = [];
    for (const st of states) {
      const b = st.assets.get(key);
      if (!b || b.md5 !== a.md5) from.push(st.name);
    }
    if (from.length) { keys.push(key); why.set(key, from); }
  }
  keys.sort();
  return { keys: keys, why: why };
}

// Khoá có trong một bản đã phát nhưng KHÔNG có ở bản đích: AssetsManager không xoá hộ, nên máy đang ở
// bản đó vẫn giữ tệp thừa. Nếu GÓI có tệp thì đưa khoá đó vào manifest với md5 của gói (máy ghi đè lại
// đúng nội dung gói); gói cũng không có thì không cứu được (tệp thừa không được nạp vì code bản đích
// không tham chiếu — ghi rõ trong changes.json + log).
function leftovers(target, states) {
  const extra = new Set();
  for (const st of states) for (const key of st.assets.keys()) if (!target.has(key)) extra.add(key);
  return Array.from(extra).sort();
}

// Ghi bộ cập nhật: `assets` là manifest ĐÍCH (mọi khoá), `needed` là khoá phải có tệp trong bộ,
// `contentOf(key)` trả Buffer (hoặc null nếu không có nguồn → báo lỗi rõ, KHÔNG ghi gì).
function write(opts) {
  const { outDir, version, lang, server, assets, needed, contentOf } = opts;
  const bufs = new Map();
  const missing = [];
  for (const key of Array.from(needed || []).sort()) {
    const buf = contentOf(key);
    if (!buf) { missing.push(key); continue; }
    const a = assets.get(key);
    if (a && String(a.md5).toLowerCase() !== M.md5Buffer(buf)) { missing.push(key); continue; }
    bufs.set(key, buf);
  }
  if (missing.length) return { missing: missing, outDir: outDir };
  fs.mkdirSync(outDir, { recursive: true });
  let bytes = 0;
  for (const [key, buf] of bufs) {
    const dest = path.join(outDir, key);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    bytes += buf.length;
  }
  const w = M.writeManifests(outDir, { tree: assets, version: version, server: server, lang: lang });
  return { missing: [], outDir: outDir, keys: w.keys, files: Array.from(bufs.keys()), bytes: bytes };
}

module.exports = { BOOT_CRITICAL, bootCritical, asMap, readRelease, plan, leftovers, write };
