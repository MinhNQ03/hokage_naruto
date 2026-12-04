/**
 * Created with WebStorm.
 * User: A2XM
 * Date: 14-8-20
 * Time: 上午9:33
 */

// T14 (J52): CẬP NHẬT NÓNG bằng XHR + jsb.fileUtils. KHÔNG dùng bộ tải của engine (AssetsManager/Downloader):
// trên Waydroid thật getState() đứng ở DOWNLOADING_VERSION quá 30 s, không có request nào tới server,
// không có event nào. Các API đã kiểm chạy được trên engine thật (chỉ dùng những API này):
//   cc.loader.getXMLHttpRequest() (responseType "arraybuffer"), jsb.fileUtils.writeDataToFile,
//   getDataFromFile, renameFile, writeStringToFile, removeFile, createDirectory, getFileSize,
//   purgeCachedEntries, cc.loader.loadJs.
//
// Version có hai loại, so sánh theo từng phần số (thiếu phần = 0):
//   • version GÓI  = version app, pack.sh đặt res/project.manifest trong gói = version app ("1.0.5");
//   • version hotfix do work/tools/hotfix/make.js sinh = "<version app>.<n>" ("1.0.5.3").
// Hotfix chỉ dùng cho ĐÚNG bản app (3 phần đầu bằng nhau) — app cũ vẫn chạy code của gói.
//
// Trạng thái máy: manifest trong GÓI (res/project.manifest) + các tệp đã tải trong
// writable/hf_<lang>/ (manifest trạng thái cùng thư mục). Bản đang chạy = bản ghi trong manifest
// trạng thái, không phải bản trong gói.
var HotfixVersion = {
    parts: function(v) {
        var out = [], raw = String(v == null ? "" : v).split(".");
        for (var i = 0; i < raw.length; i++) {
            var n = parseInt(raw[i], 10);
            out.push(isNaN(n) ? 0 : n);
        }
        return out;
    },
    compare: function(a, b) {
        var pa = HotfixVersion.parts(a), pb = HotfixVersion.parts(b);
        var n = Math.max(pa.length, pb.length);
        for (var i = 0; i < n; i++) {
            var x = pa[i] || 0, y = pb[i] || 0;
            if (x !== y) return x > y ? 1 : -1;
        }
        return 0;
    },
    appPart: function(v) { return HotfixVersion.parts(v).slice(0, 3).join("."); }
};

// Câu báo tiếng Việt: LANSTR của bản phát hành là tiếng Anh/Trung. Không bao giờ để người chơi thấy
// màn hình đứng hoặc app tự thoát.
var HOTFIX_TEXT = {
    checking: "Đang kiểm tra bản cập nhật…",
    downloading: "Đang tải bản cập nhật",
    failed: "Không cập nhật được. Vào game bằng bản hiện có.",
    fetching: "Không kết nối được máy chủ cập nhật. Vào game bằng bản hiện có.",
    corrupted: "Bản cập nhật tải về bị lỗi. Vào game bằng bản hiện có.",
    retry: "Tải bản cập nhật lỗi, thử lại lần ",
    updated: "Đã tải xong bản cập nhật, đang vào game…",
    outdated: "Bản cập nhật cần bản game mới hơn. Vào game bằng bản hiện có.",
    bootFailed: "Không nạp được game. Hãy đóng rồi mở lại ứng dụng.",
    applying: "Đang cài bản cập nhật…",
    stale: "Bản cập nhật không đọc được. Vào game bằng bản hiện có."
};

// Giới hạn thời gian: version 3 s (hết giờ là vào game ngay), mỗi tệp 30 s.
var HOTFIX_VERSION_TIMEOUT = 3;
var HOTFIX_MANIFEST_TIMEOUT = 10;
var HOTFIX_FILE_TIMEOUT = 30;
var HOTFIX_PARALLEL = 3;
var HOTFIX_RETRY = 2;          // thử lại 2 lần (tổng 3 lượt)
var HOTFIX_CONFIRM_BYTES = 5 * 1024 * 1024;   // J53: chỉ hỏi khi không có wifi VÀ phải tải từ 5 MB

// J57: MỘT chỗ kiểm nền tảng — chỉ máy thật (native) mới có jsb.fileUtils. Trả về jsb.fileUtils khi
// chạy native, null trên web/trình duyệt (bản test local chạy Chrome không có jsb) ⇒ mọi chỗ dùng phải
// thoát sớm, KHÔNG được ném ReferenceError.
function hotfixNative() {
    try {
        // Nhánh native: có jsb + fileUtils. Nhánh web: không có gì.
        if (cc.sys && cc.sys.isNative) {
            return (typeof jsb !== "undefined" && jsb && jsb.fileUtils) ? jsb.fileUtils : null;
        } else {
            return null;
        }
    } catch (e) { return null; }
}

// Thư mục writable luôn có "/" ở cuối (iOS/Android trả về có sẵn; giữ hàm này để không ghép sai).
function hotfixWritableRoot() {
    var fs = hotfixNative();
    if (!fs) return "";
    try {
        var w = fs.getWritablePath();
        if (!w) return "";
        return w.charAt(w.length - 1) === "/" ? w : w + "/";
    } catch (e) { return ""; }
}

// MD5 thuần JS (không có crypto trong JSB): dùng để kiểm tệp tải về và tệp trong tmp. Hiệu năng:
// tệp 2 MB ~0,15 s (test tools/tests/t14_hotfix.js kiểm cả md5 chuẩn lẫn thời gian).
var HotfixMD5 = (function() {
    var SHIFT = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    var K = [];
    for (var i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;

    function rol(x, c) { return (x << c) | (x >>> (32 - c)); }
    function hexLE(x, out) {
        for (var i = 0; i < 4; i++) {
            var b = (x >>> (i * 8)) & 255;
            var h = b.toString(16);
            out.push(h.length === 1 ? "0" + h : h);
        }
    }

    return {
        hash: function(bytes) {
            var len = bytes.length >>> 0;
            var total = ((len + 9 + 63) >> 6) << 6;   // +1 byte 0x80 + 8 byte độ dài
            var buf = new Uint8Array(total);
            buf.set(bytes);
            buf[len] = 128;
            var bitsLo = (len * 8) >>> 0;
            var bitsHi = len >= 536870912 ? Math.floor(len / 536870912) : 0;
            for (var i = 0; i < 4; i++) {
                buf[total - 8 + i] = (bitsLo >>> (i * 8)) & 255;
                buf[total - 4 + i] = (bitsHi >>> (i * 8)) & 255;
            }
            var a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
            var M = new Int32Array(16);
            for (var off = 0; off < total; off += 64) {
                for (var j = 0; j < 16; j++) {
                    M[j] = buf[off + j * 4] | (buf[off + j * 4 + 1] << 8) |
                           (buf[off + j * 4 + 2] << 16) | (buf[off + j * 4 + 3] << 24);
                }
                var A = a0, B = b0, C = c0, D = d0;
                for (var k = 0; k < 64; k++) {
                    var F, g;
                    if (k < 16) { F = (B & C) | (~B & D); g = k; }
                    else if (k < 32) { F = (D & B) | (~D & C); g = (5 * k + 1) & 15; }
                    else if (k < 48) { F = B ^ C ^ D; g = (3 * k + 5) & 15; }
                    else { F = C ^ (B | ~D); g = (7 * k) & 15; }
                    var tmp = D;
                    D = C;
                    C = B;
                    B = (B + rol((A + F + K[k] + M[g]) | 0, SHIFT[(k >> 4) * 4 + (k & 3)])) | 0;
                    A = tmp;
                }
                a0 = (a0 + A) | 0;
                b0 = (b0 + B) | 0;
                c0 = (c0 + C) | 0;
                d0 = (d0 + D) | 0;
            }
            var hex = [];
            hexLE(a0, hex); hexLE(b0, hex); hexLE(c0, hex); hexLE(d0, hex);
            return hex.join("");
        }
    };
})();

// UTF-8 tay (JSB 3.12 không chắc có TextEncoder/TextDecoder).
var HotfixBytes = {
    encode: function(text) {
        var s = String(text == null ? "" : text), out = [], i = 0;
        while (i < s.length) {
            var c = s.charCodeAt(i++);
            if (c >= 0xd800 && c <= 0xdbff && i < s.length) {
                var c2 = s.charCodeAt(i);
                if (c2 >= 0xdc00 && c2 <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00); i++; }
            }
            if (c < 0x80) out.push(c);
            else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
            else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
            else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        }
        return new Uint8Array(out);
    },
    decode: function(bytes) {
        var out = [], i = 0, n = bytes.length;
        while (i < n) {
            var c = bytes[i++];
            if (c < 0x80) out.push(String.fromCharCode(c));
            else if (c < 0xe0) out.push(String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63)));
            else if (c < 0xf0) {
                var c3 = ((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
                out.push(String.fromCharCode(c3));
            } else {
                var cp = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
                cp -= 0x10000;
                out.push(String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023)));
            }
        }
        return out.join("");
    },
    // getDataFromFile trả Uint8Array (hoặc ArrayBuffer tuỳ engine): chuẩn hoá về Uint8Array.
    toU8: function(data) {
        if (!data) return null;
        if (data instanceof Uint8Array) return data;
        try { return new Uint8Array(data); } catch (e) { return null; }
    }
};

// Bọc ĐÚNG các API fileUtils đã kiểm trên engine thật (API khác không dùng — máy thật không có).
var HotfixFS = {
    // Máy thật: getFileSize trả CHUỖI ("21880"), file không có = "-1" ⇒ phải ép về số, nếu không
    // mọi phép so sánh size (fileMatches) luôn sai. Không hữu hạn hoặc âm ⇒ 0 (coi như không có tệp).
    // J57: mọi hàm dưới đây thoát sớm trên web/trình duyệt — không chạm jsb, không ném lỗi.
    size: function(path) {
        var fs = hotfixNative();
        if (!fs) return 0;
        try {
            var n = Number(fs.getFileSize(path));
            return (isFinite(n) && n > 0) ? n : 0;
        } catch (e) { return 0; }
    },
    exists: function(path) { return HotfixFS.size(path) > 0; },
    readBytes: function(path) {
        var fs = hotfixNative();
        if (!fs) return null;
        try { return HotfixBytes.toU8(fs.getDataFromFile(path)); } catch (e) { return null; }
    },
    readText: function(path) {
        var b = HotfixFS.readBytes(path);
        return b ? HotfixBytes.decode(b) : null;
    },
    readJson: function(path) {
        var text = HotfixFS.readText(path);
        if (!text) return null;
        try { return JSON.parse(text); } catch (e) { return null; }
    },
    writeBytes: function(bytes, path) {
        // Máy thật: writeDataToFile trả boolean — ghi hỏng PHẢI thành lỗi tải, không coi như xong.
        var fs = hotfixNative();
        if (!fs) return false;
        try { return !!fs.writeDataToFile(bytes, path); } catch (e) { return false; }
    },
    writeText: function(text, path) { return HotfixFS.writeBytes(HotfixBytes.encode(text), path); },
    remove: function(path) {
        var fs = hotfixNative();
        if (!fs) return false;
        try { fs.removeFile(path); return true; } catch (e) { return false; }
    },
    mkdirp: function(dir) {
        // Máy thật: createDirectory trả boolean — trả đúng kết quả.
        var fs = hotfixNative();
        if (!fs) return false;
        try { return !!fs.createDirectory(dir); } catch (e) { return false; }
    },
    // renameFile(dir, oldName, newName): cùng một "dir" nhưng oldName/newName được phép có thư mục con,
    // nên chuyển được hf_<lang>_tmp/src/a.js → hf_<lang>/src/a.js (cùng ổ đĩa).
    rename: function(dir, oldName, newName) {
        var fs = hotfixNative();
        if (!fs) return false;
        try { return !!fs.renameFile(dir, oldName, newName); } catch (e) { return false; }
    },
    purge: function() {
        var fs = hotfixNative();
        if (!fs) return;
        try { fs.purgeCachedEntries(); } catch (e) { /* không có cache */ }
    }
};

// J425: TỰ CHỮA lỗi đăng nhập do trạng thái trên máy (thay cho "xoá app tải lại").
// 28/11 apk01test iOS 1.0.7.120: server trả GetHeros đúng (cùng dữ liệu, client mới vào làng bình thường) nhưng máy
// ném lỗi ⇒ kẹt "Có lỗi khi hiển thị dữ liệu", diag không tới server, chỉ gỡ app mới hết. HotfixBoot chỉ bắt lỗi
// TRƯỚC màn đăng nhập; LoginHeal bắt lỗi TRONG lượt đăng nhập (trước khi vào làng):
//  • lưu chẩn đoán vào máy, gửi bù khi có kết nối (lần này không mất stack nữa);
//  • lỗi listener lúc đăng nhập ≥ 2 lần mở app liên tiếp, hoặc ninja thiếu config (code trên máy cũ) ⇒ lần mở sau
//    bỏ lớp gói nóng trên máy và tải lại SẠCH (= cài lại app), tối đa 1 lần cho mỗi bản gói nóng (không lặp).
var LoginHeal = {
    KEY_N: "hf_login_fail", KEY_REQ: "hf_heal_req", KEY_VER: "hf_heal_ver", KEY_D: "hf_login_diag",
    inGame: false,
    get: function(k) { try { return cc.sys.localStorage.getItem(k); } catch (e) { return null; } },
    set: function(k, v) {
        try { if (v === null) cc.sys.localStorage.removeItem(k); else cc.sys.localStorage.setItem(k, String(v)); } catch (e) {}
    },
    count: function() { var n = parseInt(LoginHeal.get(LoginHeal.KEY_N), 10); return isNaN(n) ? 0 : n; },
    // Lỗi trong lượt đăng nhập. req=true ⇒ bằng chứng code trên máy cũ (ninja thiếu config) ⇒ chữa ngay lần mở sau.
    // J427: err (đối tượng lỗi, tuỳ chọn) ⇒ gửi kèm câu lỗi + 5 dòng stack đã bỏ đường dẫn máy (biết File.js:dòng).
    fail: function(msg, req, err) {
        try { cc.log("[LoginHeal] " + msg + (err && err.stack ? "\n" + err.stack : "")); } catch (e0) {}
        var pk = { k: "lerr", errs: ["key=login" + (LoginHeal.inGame ? "" : "-pre"), String(msg).slice(0, 200)], late: 1,
            ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.osVersion) };
        try { var st = HotfixFS.readJson(hotfixWritableRoot() + "hf_vn/project.manifest"); if (st && st.version) pk.hf = st.version; } catch (e1) {}
        try {
            if (err && typeof EventDispatcher !== "undefined" && EventDispatcher.diagPack) {
                var d = EventDispatcher.diagPack("login", err);
                pk.msg = d.msg; pk.errs = pk.errs.concat(d.errs.slice(1, 6));
                if (d.sc) pk.sc = d.sc; if (d.uid) pk.uid = d.uid;
            }
        } catch (e2) {}
        LoginHeal.set(LoginHeal.KEY_D, JSON.stringify(pk));
        if (req || /nocfg/.test(String(msg))) LoginHeal.set(LoginHeal.KEY_REQ, 1);
        if (!LoginHeal.inGame && !LoginHeal._counted) { LoginHeal._counted = 1; LoginHeal.set(LoginHeal.KEY_N, LoginHeal.count() + 1); }
        LoginHeal.send();
    },
    send: function() {
        try {
            var s = LoginHeal.get(LoginHeal.KEY_D);
            if (!s || typeof Netty === "undefined" || !Netty.shared().isConnected() || typeof Cache === "undefined" || !Cache.currentPlayerId) return;
            Netty.shared().sendPackage("ClientDiag", JSON.parse(s));
            LoginHeal.set(LoginHeal.KEY_D, null);
        } catch (e) {}
    },
    // Đã vào làng: lượt đăng nhập này ổn ⇒ xoá bộ đếm (giữ cờ REQ — thiếu config vẫn cần chữa), gửi bù chẩn đoán cũ.
    ok: function() { LoginHeal.inGame = true; LoginHeal.set(LoginHeal.KEY_N, null); LoginHeal.send(); },
    needHeal: function(stVersion) {
        if (!hotfixNative()) return false;
        var want = LoginHeal.count() >= 2 || !!LoginHeal.get(LoginHeal.KEY_REQ);
        return want && LoginHeal.get(LoginHeal.KEY_VER) !== String(stVersion || "");
    },
    healed: function(stVersion) {
        LoginHeal.set(LoginHeal.KEY_VER, String(stVersion || ""));
        LoginHeal.set(LoginHeal.KEY_N, null);
        LoginHeal.set(LoginHeal.KEY_REQ, null);
    }
};

// Khoá manifest phải là đường dẫn tương đối an toàn. Từ chối "../", đường dẫn tuyệt đối, "\", NUL,
// ký tự lạ: manifest của server không được trỏ ra ngoài thư mục tài nguyên (test có ca "../").
function hotfixSafeKey(key) {
    if (typeof key !== "string" || !key || key.length > 512) return false;
    if (key.charAt(0) === "/" || key.indexOf("\\") >= 0 || key.indexOf("\0") >= 0) return false;
    if (!/^[A-Za-z0-9_.\-\/]+$/.test(key)) return false;
    var parts = key.split("/");
    for (var i = 0; i < parts.length; i++) {
        if (parts[i] === "" || parts[i] === "." || parts[i] === "..") return false;
    }
    return true;
}

function hotfixSafeAssets(assets) {
    if (!assets || typeof assets !== "object") return false;
    for (var key in assets) {
        if (!hotfixSafeKey(key)) return false;
        var a = assets[key];
        if (!a || typeof a.md5 !== "string" || !/^[0-9a-f]{32}$/.test(a.md5)) return false;
        if (typeof a.size !== "number" || a.size < 0) return false;
    }
    return true;
}

// Một request: responseType "arraybuffer" qua cc.loader.getXMLHttpRequest + hẹn giờ của scene.
function hotfixHttpGet(scene, url, timeoutSec, cb) {
    var finished = false;
    var xhr = null;
    var timer = function() {
        if (finished) return;
        finished = true;
        try { if (xhr && xhr.abort) xhr.abort(); } catch (e) { /* đã đóng */ }
        cb({ ok: false, reason: "timeout" });
    };
    var done = function(res) {
        if (finished) return;
        finished = true;
        try { scene.unschedule(timer); } catch (e) { /* chưa hẹn */ }
        cb(res);
    };
    try {
        xhr = cc.loader.getXMLHttpRequest();
        xhr.open("GET", url, true);
        try { xhr.responseType = "arraybuffer"; } catch (e) { cc.log("Hotfix: không đặt được responseType: " + e); }
        try { xhr.timeout = timeoutSec * 1000; } catch (e) { /* engine cũ */ }
        xhr.onreadystatechange = function() {
            if (xhr.readyState !== 4) return;
            var status = 0;
            try { status = xhr.status; } catch (e) { /* đã đóng */ }
            if (status !== 200) { done({ ok: false, reason: "http " + status }); return; }
            var body = null;
            try { body = xhr.response; } catch (e) { body = null; }
            // responseType "arraybuffer" là điều kiện đã kiểm trên máy thật; nếu engine trả chuỗi thì
            // không dùng được (không giải mã ngược được dữ liệu nhị phân) ⇒ coi như lỗi tải.
            if (!body || typeof body === "string") { done({ ok: false, reason: "response" }); return; }
            var bytes = HotfixBytes.toU8(body);
            if (!bytes) { done({ ok: false, reason: "empty" }); return; }
            done({ ok: true, bytes: bytes });
        };
        xhr.onerror = function() { done({ ok: false, reason: "network" }); };
        xhr.ontimeout = timer;
        scene.scheduleOnce(timer, timeoutSec);
        xhr.send();
    } catch (e) {
        done({ ok: false, reason: "exception " + e });
    }
}

// Bộ cập nhật: kiểm version → tải vào writable/hf_<lang>_tmp/ → áp bằng rename (marker commit trước,
// file trạng thái CUỐI CÙNG) → khởi động lại. Mọi lỗi chỉ dừng cập nhật rồi vào game bằng bản đang có.
function HotfixUpdater(scene) {
    this.scene = scene;
    // J478: lớp gói nóng LUÔN là hf_vn (main.js/HotfixBoot cũng chỉ biết hf_vn); ngôn ngữ chỉ đổi chữ.
    this.lang = "vn";
    this.root = hotfixWritableRoot();
    // J55: KHÔNG dùng writable/res_<lang>/ — đoạn JS nhúng trong libcocos2djs.so của gói Android xoá
    // res_en/ res_vn/ res_common/ (28 script × .js/.jsc) mỗi lần mở app ⇒ bản cập nhật sẽ biến mất.
    this.writableDir = this.root + "hf_" + this.lang + "/";
    this.tmpDir = this.root + "hf_" + this.lang + "_tmp/";
    this.statePath = this.writableDir + "project.manifest";
    this.markerPath = this.writableDir + "_commit.json";
    this.tmpListPath = this.tmpDir + "_download.json";
    this.entered = false;
    this.pkg = null;
    this.state = null;
    this.target = null;
}

HotfixUpdater.prototype.enter = function(text) {
    if (this.entered) return;
    this.entered = true;
    if (text) cc.log("Hotfix: " + text);
    this.scene.loadGame();
};

HotfixUpdater.prototype.setProgress = function(percent, text) {
    try { this.scene.setHotfixProgress(percent, text); } catch (e) { /* UI chưa có */ }
};

// Nội dung tệp trong writable đã đúng md5/size của `a`?
HotfixUpdater.prototype.fileMatches = function(path, a) {
    if (HotfixFS.size(path) !== a.size) return false;
    var b = HotfixFS.readBytes(path);
    if (!b) return false;
    return HotfixMD5.hash(b) === a.md5;
};

HotfixUpdater.prototype.start = function() {
    var self = this;
    try {
        // 0. Manifest trong gói = bản đang có khi máy chưa nhận hotfix. Không có/hỏng ⇒ không cập nhật.
        var pkg = HotfixFS.readJson("res/project.manifest");
        if (!pkg || typeof pkg.version !== "string" || !hotfixSafeAssets(pkg.assets)) {
            cc.log("Hotfix: manifest trong gói thiếu/hỏng — bỏ kiểm tra cập nhật.");
            this.enter();
            return;
        }
        this.pkg = pkg;
        var st = HotfixFS.readJson(this.statePath);
        if (st && (typeof st.version !== "string" || !hotfixSafeAssets(st.assets))) st = null;
        // Gói vừa cài đè (mới hơn trạng thái): bỏ trạng thái cũ + xoá tệp nó đã ghi (main.js cũng làm).
        if (st && HotfixVersion.compare(pkg.version, st.version) > 0) {
            cc.log("Hotfix: gói " + pkg.version + " mới hơn cache " + st.version + " — xoá cache cũ.");
            this.dropState(st);
            st = null;
        }
        // J425: lượt đăng nhập trước hỏng vì trạng thái trên máy ⇒ bỏ lớp gói nóng, tải lại sạch (LoginHeal).
        if (LoginHeal.needHeal(st ? st.version : "")) {
            cc.log("Hotfix: tự chữa — lỗi đăng nhập lặp lại với bản " + (st ? st.version : "gói") + " ⇒ xoá lớp gói nóng, tải lại sạch.");
            LoginHeal.healed(st ? st.version : "");
            if (st) this.dropState(st);
            HotfixFS.remove(this.markerPath);
            HotfixFS.remove(this.tmpListPath);
            st = null;
        }
        this.state = st;
        // 1. Marker của lần áp dở: hoàn tất ngay bằng tmp (không cần mạng).
        var marker = HotfixFS.readJson(this.markerPath);
        if (marker && marker.state && marker.keys) {
            cc.log("Hotfix: hoàn tất lần cài dở " + marker.version + " từ " + this.tmpDir);
            if (this.completeApply(marker)) {
                this.setProgress(100, HOTFIX_TEXT.updated);
                this.entered = true;
                HotfixFS.remove(this.tmpListPath);
                this.scene.reloadJsEnterGame();     // code trong writable vừa đổi ⇒ nạp lại
                return;
            }
            cc.log("Hotfix: tmp của lần cài dở chưa đủ — sẽ tải tiếp.");
        }
        // 2. version.manifest: 404/lỗi/hết giờ/JSON hỏng ⇒ vào game ngay, không làm phiền.
        var versionUrl = this.versionUrl();
        hotfixHttpGet(this.scene, versionUrl, HOTFIX_VERSION_TIMEOUT, function(res) {
            if (!res.ok) {
                cc.log("Hotfix: không có bản cập nhật (" + res.reason + ") — vào game.");
                self.enter();
                return;
            }
            var remote = null;
            try { remote = JSON.parse(HotfixBytes.decode(res.bytes)); } catch (e) { remote = null; }
            if (!remote || typeof remote.version !== "string") {
                cc.log("Hotfix: version.manifest hỏng — vào game.");
                self.enter();
                return;
            }
            self.onRemoteVersion(remote.version);
        });
    } catch (e) {
        cc.log("Hotfix: lỗi không mong đợi — vào game: " + e);
        this.enter();
    }
};

HotfixUpdater.prototype.versionUrl = function() {
    var base = (typeof Cache !== "undefined" && Cache.defaultHotfix) ? Cache.defaultHotfix : "";
    if (base && base.charAt(base.length - 1) !== "/") base += "/";
    return base + "static/hotfix/" + this.lang + "/version.manifest";
};

HotfixUpdater.prototype.currentVersion = function() {
    return this.state ? this.state.version : this.pkg.version;
};

HotfixUpdater.prototype.onRemoteVersion = function(remoteVersion) {
    var self = this;
    var current = this.currentVersion();
    // App khác bản: hotfix của bản app khác không được cài lên máy này.
    if (HotfixVersion.appPart(remoteVersion) !== HotfixVersion.appPart(this.pkg.version)) {
        cc.log("Hotfix: bản " + remoteVersion + " không dành cho app " + this.pkg.version + " — bỏ qua.");
        this.enter(HOTFIX_TEXT.outdated);
        return;
    }
    // Không mới hơn bản đang chạy ⇒ vào game (version chỉ tăng).
    if (HotfixVersion.compare(remoteVersion, current) <= 0) {
        cc.log("Hotfix: bản trong máy " + current + " không cũ hơn server " + remoteVersion + " — vào game.");
        this.enter();
        return;
    }
    this.setProgress(0, cc.formatStr(HOTFIX_TEXT.downloading + " — bản %s", remoteVersion));
    var manifestUrl = this.versionUrl().replace(/version\.manifest$/, "project.manifest");
    hotfixHttpGet(this.scene, manifestUrl, HOTFIX_MANIFEST_TIMEOUT, function(res) {
        if (!res.ok) {
            cc.log("Hotfix: không tải được project.manifest (" + res.reason + ") — vào game.");
            self.enter(HOTFIX_TEXT.fetching);
            return;
        }
        var target = null;
        try { target = JSON.parse(HotfixBytes.decode(res.bytes)); } catch (e) { target = null; }
        if (!target || typeof target.version !== "string" || !hotfixSafeAssets(target.assets)) {
            cc.log("Hotfix: project.manifest hỏng hoặc có khoá không an toàn — vào game.");
            self.enter(HOTFIX_TEXT.stale);
            return;
        }
        if (HotfixVersion.compare(target.version, remoteVersion) !== 0) {
            cc.log("Hotfix: version.manifest (" + remoteVersion + ") ≠ project.manifest (" + target.version + ") — vào game.");
            self.enter(HOTFIX_TEXT.stale);
            return;
        }
        self.target = target;
        // J53: tính plan() MỘT lần rồi dùng cho cả câu hỏi và lúc tải — không tính lại.
        // Bọc try/catch: lỗi bất ngờ khi tính kế hoạch KHÔNG được để màn tải kẹt.
        var plan = null, needBytes = 0;
        try {
            plan = self.plan();
            needBytes = self.planBytes(plan);
        } catch (e) {
            cc.log("Hotfix: lỗi tính kế hoạch cập nhật (" + (e && e.message ? e.message : e) + ") — vào game.");
            self.enter();
            return;
        }
        // Không có wifi MỚI hỏi, và chỉ khi phải tải từ 5 MB (bản vài KB tải luôn, không chặn người chơi).
        if (!self.inWifi() && plan.downloads.length && needBytes >= HOTFIX_CONFIRM_BYTES) {
            // Giữ đúng hành vi cũ: hỏi trước khi tải bằng 3G; "Không" ⇒ vào game. Kèm dung lượng.
            var mb = (needBytes / (1024 * 1024)).toFixed(1);
            NumUnit.confirm((LANSTR.using3G || "Bạn đang dùng 3G") + " — " + mb + " MB",
                function() { self.beginDownload(plan); }, true,
                function() { self.enter(); });
            return;
        }
        self.scene.scheduleOnce(function() { self.beginDownload(plan); }, 0.2);
    });
};

HotfixUpdater.prototype.inWifi = function() {
    try { return this.scene.inWifi(); } catch (e) { return true; }
};

HotfixUpdater.prototype.tmpPath = function(key) { return this.tmpDir + key; };

HotfixUpdater.prototype.packageUrl = function() {
    var u = this.target ? this.target.packageUrl : null;
    if (typeof u === "string" && u) return u.charAt(u.length - 1) === "/" ? u : u + "/";
    return this.versionUrl().replace(/version\.manifest$/, "");
};

// Các tệp phải tải/xoá. J58: project.manifest phát đi CHỈ chứa LỚP ĐÈ (tệp khác gói gốc) nên:
//   • chỉ duyệt khoá trong target — KHÔNG lấy manifest gói để quyết định "khoá nào phải tải" (trước
//     đây khoá chỉ có ở gói Android, vd res/BGM/*.mp3, bị đòi tải trên iPhone ⇒ 404 ⇒ không áp được);
//   • tải khi md5 KHÁC trạng thái trong máy;
//   • khoá của trạng thái cũ mà target không còn ⇒ xoá tệp đè để engine đọc lại tệp trong gói;
//   • khoá target trùng ĐÚNG tệp trong gói (chỉ tin khi manifest gói CÓ khoá đó) ⇒ không tải, xoá tệp
//     đè. State trong writable vì thế chỉ giữ lớp đè thật.
HotfixUpdater.prototype.plan = function() {
    var target = this.target.assets, pkgAssets = this.pkg.assets, stAssets = this.state ? this.state.assets : null;
    var downloads = [], deletes = [];
    for (var key in target) {
        var a = target[key];
        var pkgA = pkgAssets[key];
        if (pkgA && pkgA.md5 === a.md5) {
            // Bản đích trùng GÓI: xoá tệp đè (nếu có) ⇒ engine đọc lại tệp trong gói, không tải.
            if (HotfixFS.exists(this.writableDir + key)) deletes.push(key);
            continue;
        }
        var stA = stAssets ? stAssets[key] : null;
        if (stA && stA.md5 === a.md5) continue;          // bản trong máy đã đúng khoá này
        downloads.push(key);
    }
    if (stAssets) {
        for (var k in stAssets) {
            if (target[k]) continue;                     // khoá bản đích không còn ⇒ bỏ tệp đè
            if (HotfixFS.exists(this.writableDir + k)) deletes.push(k);
        }
    }
    downloads.sort();
    deletes.sort();
    return { downloads: downloads, deletes: deletes };
};

// Tổng dung lượng các tệp PHẢI TẢI của plan (a.size của target) — dùng cho ngưỡng hỏi 3G.
HotfixUpdater.prototype.planBytes = function(plan) {
    var assets = this.target ? this.target.assets : {}, total = 0;
    for (var i = 0; i < plan.downloads.length; i++) {
        var a = assets[plan.downloads[i]];
        var n = a && a.size ? Number(a.size) : 0;
        if (isFinite(n) && n > 0) total += n;
    }
    return total;
};

HotfixUpdater.prototype.beginDownload = function(plan) {
    var self = this;
    try {
        if (!plan) plan = this.plan();
        this.deletes = plan.deletes;
        if (!plan.downloads.length) {
            // Không có tệp phải tải: chỉ xoá tệp đè/cũ rồi ghi trạng thái mới.
            if (plan.deletes.length) {
                this.applyPlan(plan.downloads);
                return;
            }
            if (this.writeState(this.target)) {
                cc.log("Hotfix: máy đã đúng bản " + this.target.version + " — cập nhật trạng thái.");
            }
            this.enter();
            return;
        }
        this.tmpList = this.readTmpList(this.target.version);
        this.downloadKeys = plan.downloads.slice();
        this.pending = plan.downloads.slice();
        this.total = plan.downloads.length;
        this.done = 0;
        this.failed = null;
        this.active = 0;
        this.setProgress(0, cc.formatStr(HOTFIX_TEXT.downloading + " — bản %s", this.target.version));
        for (var i = 0; i < HOTFIX_PARALLEL; i++) this.nextDownload();
    } catch (e) {
        cc.log("Hotfix: lỗi khi chuẩn bị tải — vào game: " + e);
        this.enter();
    }
};

HotfixUpdater.prototype.readTmpList = function(version) {
    var list = HotfixFS.readJson(this.tmpListPath);
    var keys = [];
    if (list && list.version === version && list.keys && list.keys.length !== undefined) {
        for (var i = 0; i < list.keys.length; i++) if (hotfixSafeKey(list.keys[i])) keys.push(list.keys[i]);
    } else if (list && list.keys && list.version !== version) {
        // Tmp của bản khác: xoá các tệp đã tải của bản cũ (không có API xoá thư mục).
        for (var j = 0; j < list.keys.length; j++) {
            if (hotfixSafeKey(list.keys[j])) HotfixFS.remove(this.tmpPath(list.keys[j]));
        }
        HotfixFS.remove(this.tmpListPath);
    }
    return keys;
};

HotfixUpdater.prototype.saveTmpList = function(version, keys) {
    HotfixFS.mkdirp(this.tmpDir);
    HotfixFS.writeText(JSON.stringify({ version: version, keys: keys }), this.tmpListPath);
};

HotfixUpdater.prototype.nextDownload = function() {
    var self = this;
    if (this.failed) {
        if (this.active <= 0) this.onDownloadFailed();
        return;
    }
    if (!this.pending.length) {
        if (this.active <= 0) this.onDownloadDone();
        return;
    }
    var key = this.pending.shift();
    this.active += 1;
    if (this.tmpList.indexOf(key) < 0) this.tmpList.push(key);
    this.saveTmpList(this.target.version, this.tmpList);
    this.downloadOne(key, function(err) {
        self.active -= 1;
        self.done += 1;
        self.setProgress(self.total ? Math.floor(self.done * 100 / self.total) : 100,
            HOTFIX_TEXT.downloading + " " + (self.total ? Math.floor(self.done * 100 / self.total) : 100) + "%");
        if (err && !self.failed) self.failed = { key: key, reason: err };
        self.nextDownload();
    });
};

// Tải 1 khoá: file trong tmp đã đúng md5 ⇒ không tải lại (mở lại tải tiếp). Sai md5/size ⇒ thử lại 2 lần.
HotfixUpdater.prototype.downloadOne = function(key, cb) {
    var self = this;
    var want = this.target.assets[key];
    var tmp = this.tmpPath(key);
    if (this.fileMatches(tmp, want)) { cb(null); return; }
    HotfixFS.mkdirp(this.tmpDir + key.replace(/[^\/]+$/, ""));
    var left = HOTFIX_RETRY;
    var attempt = function() {
        var url = self.packageUrl() + encodeURI(key).replace(/#/g, "%23");
        hotfixHttpGet(self.scene, url, HOTFIX_FILE_TIMEOUT, function(res) {
            if (!res.ok) {
                if (left > 0) { left -= 1; self.setProgress(self.percent(), HOTFIX_TEXT.retry + (HOTFIX_RETRY - left) + "…"); attempt(); return; }
                cb(res.reason);
                return;
            }
            if (res.bytes.length !== want.size || HotfixMD5.hash(res.bytes) !== want.md5) {
                if (left > 0) { left -= 1; self.setProgress(self.percent(), HOTFIX_TEXT.retry + (HOTFIX_RETRY - left) + "…"); attempt(); return; }
                cb("md5/size");
                return;
            }
            if (!HotfixFS.writeBytes(res.bytes, tmp)) { cb("write"); return; }
            cb(null);
        });
    };
    attempt();
};

HotfixUpdater.prototype.percent = function() {
    return this.total ? Math.floor(this.done * 100 / this.total) : 0;
};

HotfixUpdater.prototype.onDownloadFailed = function() {
    // Giữ nguyên tmp (mở lại tải tiếp), vào game bằng bản đang có — không hộp thoại chặn, không thoát app.
    cc.log("Hotfix: tải lỗi (" + (this.failed ? this.failed.key + ": " + this.failed.reason : "") + ") — giữ tmp, vào game.");
    this.enter(HOTFIX_TEXT.failed);
};

HotfixUpdater.prototype.onDownloadDone = function() {
    this.applyPlan(this.downloadKeys || []);
};

// Áp bản: kiểm tmp đủ → ghi marker → xoá tệp cũ → rename từng tệp → ghi trạng thái → xoá marker.
HotfixUpdater.prototype.applyPlan = function(keys) {
    var self = this;
    var target = this.target;
    var downloads = keys || [];
    try {
        // Chỉ áp khi TẢI ĐỦ: mọi khoá cần tải phải có tmp đúng md5.
        for (var i = 0; i < downloads.length; i++) {
            var key = downloads[i];
            if (!target.assets[key]) continue;
            if (!this.fileMatches(this.tmpPath(key), target.assets[key])) {
                cc.log("Hotfix: thiếu tệp trong tmp (" + key + ") — không áp, vào game.");
                this.enter(HOTFIX_TEXT.failed);
                return;
            }
        }
        var marker = {
            version: target.version,
            keys: downloads.slice(),
            deletes: (this.deletes || []).slice(),
            state: target
        };
        if (!this.writeMarker(marker)) {
            cc.log("Hotfix: không ghi được marker commit — không áp, vào game.");
            this.enter(HOTFIX_TEXT.failed);
            return;
        }
        if (!this.completeApply(marker)) {
            cc.log("Hotfix: chuyển tệp thất bại — lần mở sau hoàn tất từ marker + tmp.");
            this.enter(HOTFIX_TEXT.failed);
            return;
        }
        this.setProgress(100, HOTFIX_TEXT.updated);
        HotfixFS.remove(this.tmpListPath);
        // Có thay đổi code ⇒ khởi động lại để nạp code mới (xoá script đã cache như code cũ).
        this.entered = true;
        this.scene.reloadJsEnterGame();
    } catch (e) {
        cc.log("Hotfix: lỗi khi áp bản — vào game: " + e);
        this.enter();
    }
};

HotfixUpdater.prototype.writeMarker = function(marker) {
    HotfixFS.mkdirp(this.writableDir);
    if (!HotfixFS.writeText(JSON.stringify(marker), this.writableDir + "_commit.new")) return false;
    return HotfixFS.rename(this.writableDir, "_commit.new", "_commit.json");
};

HotfixUpdater.prototype.writeState = function(state) {
    HotfixFS.mkdirp(this.writableDir);
    if (!HotfixFS.writeText(JSON.stringify(state), this.writableDir + "project.manifest.new")) return false;
    if (!HotfixFS.rename(this.writableDir, "project.manifest.new", "project.manifest")) return false;
    // J468: CHỈ khi version đổi — ghi lại cùng version không được xoá mốc bản hỏng (J56).
    if (!this.state || this.state.version !== state.version) HotfixBoot.grant(state.version, HotfixBoot.FRESH);
    return true;
};

// Chuyển tệp của marker từ tmp sang writable. Idempotent: tệp đã sang (đúng md5) thì bỏ qua, nên
// chết giữa chừng rồi mở lại vẫn hoàn tất được. `deletes` luôn làm lại từ đầu (removeFile vô hại).
HotfixUpdater.prototype.completeApply = function(marker) {
    var state = marker.state;
    if (!state || typeof state.version !== "string" || !hotfixSafeAssets(state.assets)) return false;
    var keys = marker.keys || [], deletes = marker.deletes || [];
    for (var d = 0; d < deletes.length; d++) {
        if (hotfixSafeKey(deletes[d])) HotfixFS.remove(this.writableDir + deletes[d]);
    }
    var moved = 0;
    for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (!hotfixSafeKey(key) || !state.assets[key]) { return false; }
        var dest = this.writableDir + key;
        if (this.fileMatches(dest, state.assets[key])) continue;         // đã chuyển xong ở lần trước
        var src = this.tmpPath(key);
        if (!this.fileMatches(src, state.assets[key])) return false;     // tmp hỏng/thiếu
        HotfixFS.mkdirp(dest.replace(/[^\/]+$/, ""));
        HotfixFS.remove(dest);
        if (!HotfixFS.rename(this.root, "hf_" + this.lang + "_tmp/" + key, "hf_" + this.lang + "/" + key)) return false;
        moved += 1;
    }
    if (!this.writeState(state)) return false;
    HotfixFS.remove(this.markerPath);
    HotfixFS.purge();
    cc.log("Hotfix: đã cài " + state.version + " (" + moved + " tệp chuyển, " + keys.length + " khoá).");
    return true;
};

// Bỏ trạng thái cũ + tệp nó đã ghi (gói mới hơn / trạng thái hỏng).
HotfixUpdater.prototype.dropState = function(st) {
    if (st && st.assets) {
        for (var key in st.assets) {
            if (hotfixSafeKey(key)) HotfixFS.remove(this.writableDir + key);
        }
    }
    HotfixFS.remove(this.statePath);
};

// Xoá bộ đếm khởi động dở (gọi khi đã vào được màn đăng nhập — LogoScene).
// J56: CHỈ xoá khi lần mở này đang chạy CODE TRONG WRITABLE. Ở safe mode (main.js bỏ writable, chạy code
// gói) mà xoá thì lần sau nạp lại đúng bản hotfix vừa hỏng ⇒ hỏng ↔ safe mode xen kẽ (lỗi 1.0.9.4).
var HotfixBoot = {
    counterPath: function() { return hotfixWritableRoot() + "hotfix_boot.json"; },
    done: function() {
        // J57: web/trình duyệt không có jsb ⇒ không làm gì (LogoScene gọi trên web là no-op).
        var fs = hotfixNative();
        if (!fs) { cc.log("Hotfix: web — không có jsb, bỏ qua hotfix_boot.json"); return; }
        if (!HotfixBoot.runningWritable()) { cc.log("Hotfix: safe mode — giữ mốc bản hỏng, không xoá hotfix_boot.json"); return; }
        // J468: KHÔNG xoá mốc mà ghi số ÂM cho đúng bản đang chạy. main.js (trong gói, không sửa nóng được) chỉ cộng 1
        // mỗi lần mở và bỏ bản nóng khi >= 2; mở tắt ngang 1-2 lần trước màn cập nhật từng bỏ bản tốt VĨNH VIỄN ⇒ chạy
        // code gốc thiếu ninja 11070 ⇒ kẹt đăng nhập. Bản đã chạy tốt: 10 lần mở hỏng LIÊN TIẾP mới vào safe mode.
        var b = HotfixBoot.bootInfo();
        if (!HotfixBoot.grant(b && b.version, HotfixBoot.PROVEN)) {
            try { fs.removeFile(HotfixBoot.counterPath()); } catch (e) { /* chưa có */ }
        }
    },
    PROVEN: 8,       // bản đã tới được màn cập nhật
    FRESH: 2,        // bản vừa cài, chưa chạy lần nào: 4 lần mở hỏng mới bỏ
    grant: function(version, n) {
        var fs = hotfixNative();
        if (!fs || typeof version !== "string" || !version) return false;
        try { return !!fs.writeStringToFile(JSON.stringify({ version: version, count: -n }), HotfixBoot.counterPath()); }
        catch (e) { return false; }
    },
    // Quyết định của main.js native (chạy TRƯỚC mọi JS của game), window.hotfixBoot.
    bootInfo: function() {
        try {
            if (typeof window !== "undefined" && window.hotfixBoot) return window.hotfixBoot;
            if (typeof hotfixBoot !== "undefined" && hotfixBoot) return hotfixBoot;
        } catch (e) { /* không có */ }
        return null;
    },
    // J427: gọi ở màn cập nhật (AssetsManagerLoaderScene.onEnter). Code gói nóng đã chạy tới đây ⇒ lớp gói nóng
    // KHÔNG hỏng lúc khởi động ⇒ xoá bộ đếm NGAY (không chờ LogoScene). iOS hay giết app lúc tải/nạp nặng sau mỗi
    // lần phát ⇒ 2 lần bị giết = main.js (trong gói, không sửa nóng được) đánh dấu bản MỚI NHẤT "hỏng" VĨNH VIỄN
    // ⇒ chạy code gốc cũ với dữ liệu server mới ⇒ kẹt "Có lỗi khi hiển thị dữ liệu" tới khi gỡ app (28/11 id 32,
    // 17). Đang safe mode thì KHÔNG đụng (giữ luật J56). Không bao giờ chặn startUpdater.
    updaterReached: function() {
        var b = HotfixBoot.bootInfo();
        cc.log("Hotfix: boot " + (b ? (b.reason + " v=" + b.version + " count=" + b.count) : "không có hotfixBoot"));
        if (HotfixBoot.runningWritable()) HotfixBoot.done();
    },
    runningWritable: function() {
        var b = HotfixBoot.bootInfo();
        return !!(b && b.skipWritable === false);
    }
};

var AssetsManagerLoaderScene = cc.Sprite.extend({
    _progress: null,
    _percent: 0,
    _progressBar: null,
    _entered: false,

    ctor: function() {
        this._super();
        this._progress = NumUnit.initLabel(cc.winSize.width / 2, 165, this, 24, HOTFIX_TEXT.checking, cc.color.BLACK);
        var progressBarBg = NumUnit.initImage(this._progress.x, this._progress.y - 50, "#progress_bar_bg.png", this);
        this._progressBar = new cc.ProgressTimer(cc.Sprite.create("#progress_bar.png"));
        this._progressBar.setType(cc.ProgressTimer.TYPE_BAR);
        this._progressBar.midPoint = cc.p(0, 0.5);
        this._progressBar.barChangeRate = cc.p(1, 0);
        this._progressBar.x = progressBarBg.x;
        this._progressBar.y = progressBarBg.y;
        this.addChild(this._progressBar);
    },

    onEnter: function() {
        this._super();
        // Bản web không có jsb: vào game luôn, không kiểm tra cập nhật.
        if (cc.sys.isNative && typeof jsb !== "undefined" && jsb.fileUtils) {
            // J427: xem chú thích ở HotfixBoot.updaterReached
            try { HotfixBoot.updaterReached(); } catch (eB) { cc.log("HotfixBoot.updaterReached: " + eB); }
            languageWritablePath = hotfixWritableRoot() + "hf_vn/"; // J478
            this.startUpdater();
            return;
        } else {
            this.loadGame();
        }
    },

    startUpdater: function() {
        try {
            this._progressBar.percentage = 0;
            this._updater = new HotfixUpdater(this);
            this._updater.start();
        } catch (e) {
            cc.log("Hotfix: không khởi động được bộ cập nhật — vào game: " + e);
            this.loadGame();
        }
    },

    setHotfixProgress: function(percent, text) {
        this._percent = percent;
        try { this._progressBar.percentage = percent; } catch (e) { /* UI chưa có */ }
        if (text) { try { this._progress.setString(text); } catch (e) { /* UI chưa có */ } }
    },

    /**
     * 更新失败: KHÔNG thoát app, KHÔNG treo — báo tiếng Việt rồi vào game bằng code đang có.
     */
    updateFailed: function(errorMsg) {
        var text = (typeof errorMsg === "string" && errorMsg) ? errorMsg : HOTFIX_TEXT.failed;
        cc.log("Hotfix: " + text);
        this.setHotfixProgress(this._percent, text);
        if (this._entered) return;
        var that = this;
        this.scheduleOnce(function() { that.loadGame(); }, 1);
    },

    /**
     * 重新加载js文件登录游戏
     */
    reloadJsEnterGame: function() {
        if (this._entered) return;
        this._entered = true;
        Loading.add();
        try { SdkManager.instance().logout(); } catch (e) { cc.log("logout: " + e); }
        try {
            cc.game.restart();
        } catch (e) {
            cc.log("Không restart được, nạp lại code ngay: " + e);
            this._entered = false;
            this.loadGame();
        }
    },

    /**
     * 清理加载过的js
     */
    cleanCachedScript: function() {
        cc.log("清理加载的js文件!");
        try {
            if (!cc.sys.cleanScript) return;
            var cleans = ["src/Files.js"].concat(jsFiles);
            for (var i in cleans)
            {
                cc.sys.cleanScript(cleans[i]);
            }
            cc.sys.garbageCollect();
        } catch (e) { cc.log("cleanScript: " + e); }
    },

    /**
     * 进入游戏: code hiện có (trong gói hoặc bản cập nhật đã tải xong).
     */
    loadGame: function() {
        if (this._entered) return;
        this._entered = true;
        cc.log("进入游戏！");
        this.cleanCachedScript();
        var that = this;
        cc.loader.loadJs(["src/Files.js"], function(err) {
            if (err) { that.bootFailed(err); return; }
            cc.loader.loadJs(jsFiles, function(err2) {
                if (err2) { that.bootFailed(err2); return; }
                Loading.remove();
                try { Game.start(); } catch (e) { that.bootFailed(e); }
            });
        });
    },

    // Không nạp được cả code có sẵn: báo rõ, không im lặng.
    bootFailed: function(err) {
        cc.log("Không nạp được code game: " + err);
        try {
            if (NumUnit.prompts) NumUnit.prompts(HOTFIX_TEXT.bootFailed);
        } catch (e) { /* không có UI */ }
    },

    onExit: function() {
        cc.log("AssetsManager::onExit");
        cc.eventManager.removeListeners(this);
        this._super();
    },

    /**
     * 检查wifi状态
     */
    inWifi: function() {
        try {
            if (cc.sys.isNative && cc.sys.os == cc.sys.OS_ANDROID)
            {
                return (jsb.reflection.callStaticMethod(Cache.NATIVA_CLALL_CLASS, "IsWifiConnected", "()I") > 0);
            }
            if (cc.sys.isNative && cc.sys.os == cc.sys.OS_IOS)
            {
                return (jsb.reflection.callStaticMethod("RootViewController", "isInWifi") == 1);
            }
        } catch (e) {
            cc.log("Không kiểm được wifi: " + e);
        }
        return true;
    }
});
