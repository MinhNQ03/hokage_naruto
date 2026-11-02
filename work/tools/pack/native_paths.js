#!/usr/bin/env node
// T14 (J49/J52) — sửa main.js NATIVE lấy từ gói mẫu (pack.sh chép vào gói) để bản cập nhật nóng NẠP
// ĐƯỢC và KHÔNG BAO GIỜ KHOÁ CHẾT MÁY NGƯỜI CHƠI.
//
// Gói mẫu lọc MỌI đường dẫn dưới getWritablePath() khỏi search path:
//     var searchPaths = ["res_vn/", "res_common/"];
//     ... if (previousPaths[p].indexOf(writable) !== 0 ...)   ← bỏ writable
// nên code cập nhật tải về writable/res_<lang>/ không bao giờ được nạp. Nay đặt writable lên ĐẦU —
// NHƯNG chỉ khi quyết định dưới đây cho phép (main.js chạy TRƯỚC mọi tệp JS của game):
//   • gói vừa được cài đè (version trong res/project.manifest MỚI HƠN version trạng thái trong
//     writable/hf_<lang>/project.manifest) ⇒ KHÔNG nạp writable + xoá các tệp cache cũ;
//   • có marker commit dở (writable chưa đồng bộ) ⇒ KHÔNG nạp writable, bộ cập nhật sẽ hoàn tất;
//   • SAFE MODE: đếm số lần mở game KHÔNG tới được màn đăng nhập (LogoScene xoá bộ đếm). Đếm >= 2 ⇒
//     lần này chạy code trong GÓI và bỏ qua writable, vẫn cho kiểm cập nhật để nhận bản sửa. Bản
//     hotfix làm hỏng khởi động vì thế không khoá chết máy; bản version KHÁC bản bị đánh dấu hỏng
//     (hoặc gói mới) thì thử lại bình thường.
//   • J56: khi đếm >= 2 ghi LUÔN `bad = version đang hỏng` vào hotfix_boot.json, và mọi lần mở sau mà
//     `bad === version` thì ở safe mode VĨNH VIỄN cho bản đó (không tăng/không xoá) — trước đây mốc bị xoá
//     khi vào được màn đăng nhập nên máy xen kẽ hỏng/safe mode. Bản sửa có version khác ⇒ thử lại.
//
//   node work/tools/pack/native_paths.js <main.js đã dàn dựng>
const fs = require("fs");

const OLD = '        var searchPaths = ["res_vn/", "res_common/"];';

// Khối tự chứa (ES5): chỉ dùng jsb.fileUtils + Uint8Array. Test tools/tests/t14_hotfix.js chạy CHÍNH
// khối này trong VM với fileUtils giả trên đĩa thật (cùng nguồn với thứ nhúng vào main.js).
const BOOT_BLOCK = [
  '        // T14 (J52): quyết định có nạp code trong writable không — TRƯỚC khi setSearchPaths.',
  '        var hotfixBoot = (function (fu) {',
  '            function toU8(data) {',
  '                if (!data) return null;',
  '                if (data.length !== undefined) return data;',
  '                try { return new Uint8Array(data); } catch (e) { return null; }',
  '            }',
  '            function utf8(bytes) {',
  '                var out = "", i = 0, n = bytes.length;',
  '                while (i < n) {',
  '                    var c = bytes[i++];',
  '                    if (c < 128) out += String.fromCharCode(c);',
  '                    else if (c < 224) out += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63));',
  '                    else if (c < 240) out += String.fromCharCode(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));',
  '                    else {',
  '                        var cp = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);',
  '                        cp -= 65536;',
  '                        out += String.fromCharCode(55296 + (cp >> 10), 56320 + (cp & 1023));',
  '                    }',
  '                }',
  '                return out;',
  '            }',
  '            function fileSize(path) {',
  '                // Máy thật: getFileSize trả CHUỖI (thiếu tệp = "-1") ⇒ ép về số trước khi so/ tính.',
  '                try {',
  '                    var n = Number(fu.getFileSize(path));',
  '                    return (isFinite(n) && n > 0) ? n : 0;',
  '                } catch (e) { return 0; }',
  '            }',
  '            function readText(path) {',
  '                try {',
  '                    if (!(fileSize(path) > 0)) return null;',
  '                    var b = toU8(fu.getDataFromFile(path));',
  '                    return b ? utf8(b) : null;',
  '                } catch (e) { return null; }',
  '            }',
  '            function readJson(path) {',
  '                var text = readText(path);',
  '                if (!text) return null;',
  '                try { return JSON.parse(text); } catch (e) { return null; }',
  '            }',
  '            function parts(v) {',
  '                var raw = String(v == null ? "" : v).split(".");',
  '                var out = [];',
  '                for (var i = 0; i < raw.length; i++) { var n = parseInt(raw[i], 10); out.push(isNaN(n) ? 0 : n); }',
  '                return out;',
  '            }',
  '            function cmp(a, b) {',
  '                var pa = parts(a), pb = parts(b), n = Math.max(pa.length, pb.length);',
  '                for (var i = 0; i < n; i++) {',
  '                    var x = pa[i] || 0, y = pb[i] || 0;',
  '                    if (x !== y) return x > y ? 1 : -1;',
  '                }',
  '                return 0;',
  '            }',
  '            var out = { skipWritable: false, reason: "ok", version: "", lang: "vn" };',
  '            try {',
  '                var w = fu.getWritablePath() || "";',
  '                if (!w) { out.skipWritable = true; out.reason = "no-writable"; return out; }',
  '                if (w.charAt(w.length - 1) !== "/") w += "/";',
  '                out.root = w;',
  '                var lang = "vn", pref = readText(w + "client-language.txt");',
  '                if (pref) {',
  '                    pref = pref.replace(/^\\s+|\\s+$/g, "");',
  '                    if (pref === "en" || pref === "vn") lang = pref;',
  '                }',
  '                out.lang = lang;',
  '                // J55: KHÔNG dùng res_<lang>/ — JS nhúng trong libcocos2djs.so (Android) xoá res_en/',
  '                // res_vn/ res_common/ (28 script × .js/.jsc) mỗi lần mở app, nên bản cập nhật phải nằm',
  '                // trong thư mục khác tên: writable/hf_<lang>/.',
  '                var dir = "hf_" + lang + "/";',
  '                // Manifest trong GÓI (bản code đi kèm app) — không đọc qua writable vì chưa nạp nó.',
  '                var pkg = readJson("res/project.manifest");',
  '                if (!pkg || typeof pkg.version !== "string" || !pkg.assets) {',
  '                    out.skipWritable = true; out.reason = "no-pkg-manifest";',
  '                    return out;',
  '                }',
  '                out.pkgVersion = pkg.version;',
  '                var st = readJson(w + dir + "project.manifest");',
  '                if (!st || typeof st.version !== "string" || !st.assets) {',
  '                    out.skipWritable = true; out.reason = "no-state";',
  '                    return out;',
  '                }',
  '                out.version = st.version;',
  '                // Cài dở: code trong writable chưa đồng bộ ⇒ chạy code gói, bộ cập nhật hoàn tất từ marker.',
  '                if (fileSize(w + dir + "_commit.json") > 0) {',
  '                    out.skipWritable = true; out.reason = "commit-marker";',
  '                    return out;',
  '                }',
  '                // Gói vừa được cài đè: bản trong writable cũ hơn ⇒ xoá tệp cache rồi bỏ writable.',
  '                if (cmp(st.version, pkg.version) < 0) {',
  '                    for (var key in st.assets) {',
  '                        try { fu.removeFile(w + dir + key); } catch (e) { /* không có */ }',
  '                    }',
  '                    try { fu.removeFile(w + dir + "project.manifest"); } catch (e) { /* không có */ }',
  '                    out.skipWritable = true; out.reason = "pkg-newer";',
  '                    return out;',
  '                }',
  '                // SAFE MODE: bộ đếm khởi động dở (xoá khi vào được màn đăng nhập).',
  '                var c = readJson(w + "hotfix_boot.json");',
  '                // J56: version NÀY đã hỏng ⇒ mọi lần mở sau ở safe mode, không tăng/không xoá mốc.',
  '                if (c && c.bad === st.version) {',
  '                    out.count = (typeof c.count === "number") ? c.count : 2;',
  '                    out.skipWritable = true; out.reason = "safe-mode";',
  '                    return out;',
  '                }',
  '                // Version KHÁC bản bị đánh dấu hỏng (bản sửa, cao hơn) ⇒ thoát safe mode, thử lại bình thường.',
  '                var count = (c && c.version === st.version && typeof c.count === "number") ? c.count : 0;',
  '                count += 1;',
  '                out.count = count;',
  '                var mark = { version: st.version, count: count };',
  '                if (count >= 2) { out.skipWritable = true; out.reason = "safe-mode"; mark.bad = st.version; }',
  '                try { fu.writeStringToFile(JSON.stringify(mark), w + "hotfix_boot.json"); } catch (e) { /* đĩa lỗi */ }',
  '            } catch (e) { out.skipWritable = true; out.reason = "exception"; }',
  '            return out;',
  '        })(jsb.fileUtils);',
  '        if (typeof window !== "undefined") window.hotfixBoot = hotfixBoot;',
].join("\n");

const NEW = [
  '        // T14 (J49/J55): bản cập nhật nóng nằm ở writable/hf_<lang>/ — phải tìm TRƯỚC code trong gói,',
  '        // nhưng CHỈ khi hotfixBoot cho phép (gói mới hơn cache / cài dở / safe mode ⇒ chạy code gói).',
  '        // Không dùng writable/res_<lang>/ (JS nhúng trong libcocos2djs.so xoá res_* mỗi lần mở app) và',
  '        // không thêm writable/res_common/ (bộ cập nhật không ghi vào đó).',
  '        var writableRoot = writable ? (writable.charAt(writable.length - 1) === "/" ? writable : writable + "/") : "";',
  '',
  BOOT_BLOCK,
  '',
  '        var searchPaths = [];',
  '        if (!hotfixBoot.skipWritable) {',
  '            searchPaths.push(writableRoot + "hf_vn/");',
  '        }',
  '        searchPaths.push("res_vn/", "res_common/");',
].join("\n");

function apply(src, file) {
  if (src.indexOf('writableRoot + "hf_vn/"') >= 0) {
    return { code: 0, changed: false, message: "[native-paths] " + file + ": đã có writable/hf_<lang>/ trong search path (giữ nguyên)" };
  }
  if (src.indexOf(OLD) < 0) {
    return { code: 1, changed: false, message: "LỖI: không thấy dòng search path cũ trong " + file + " — main.js mẫu đã đổi, cập nhật native_paths.js" };
  }
  const out = src.replace(OLD, NEW);
  if (out.indexOf('writableRoot + "hf_vn/"') < 0 || out.indexOf("hotfixBoot") < 0) {
    return { code: 1, changed: false, message: "LỖI: sửa main.js không thành công" };
  }
  return { code: 0, changed: true, src: out, message: "[native-paths] " + file + ": writable/hf_<lang>/ được tìm trước code trong gói (có kiểm tra safe mode)" };
}

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error("dùng: node native_paths.js <main.js>"); process.exit(2); }
  const res = apply(fs.readFileSync(file, "utf8"), file);
  console.log(res.message);
  if (res.code) process.exit(res.code);
  if (res.changed) fs.writeFileSync(file, res.src);
}

module.exports = { OLD, NEW, BOOT_BLOCK, apply };
