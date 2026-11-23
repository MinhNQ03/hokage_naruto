/**
 * J136 — Popup NẠP VÍ $ bằng CHUYỂN KHOẢN ngân hàng.
 *
 * Hợp đồng lệnh (dùng chung với job server J135, KHÔNG đổi): reply `CreateOrder` khi ví THIẾU tiền là
 * DATA, không phải lỗi: {paid:0, balance, price_usd, need_vnd, content, qr_url}.
 * `qr_url` rỗng ⇒ ẩn QR, vẫn hiện nội dung + số tiền. Ví đủ tiền (paid:1) thì KHÔNG mở popup này.
 */

// Số dư ví $ dùng CHUNG với màn cửa hàng: gamePlayer.wallet_balance (ShopStone ghi khi WalletInfo về).
// `balance` là số thực 2 chữ số theo hợp đồng; popup chỉ đọc, không tự suy ra.
function walletBalanceText() {
    var n = Number(gamePlayer.wallet_balance);
    return (isFinite(n) && n >= 0) ? "Ví hiện có: " + n.toFixed(2) + "$" : "Ví hiện có: --$";
}

// Bàn phím/Sao chép: chỉ bật nút khi engine THẬT SỰ có clipboard.
// • Trình duyệt: execCommand trên textarea ẩn (cocos2d-html5 không có API clipboard riêng).
// • Android native (J143): app có lớp org.cocos2dx.javascript.ClipHelper (dex kèm gói) — gọi qua
//   jsb.reflection, CHỈ KHI gói đã cài ≥ 1.0.7 (gói cũ không có lớp này; JSB có thể để lại lỗi JNI
//   treo dù try/catch ⇒ không gọi). Gói cũ nhận cùng file JS qua cập nhật nóng ⇒ chép tay như cũ.
//   iOS: engine không có clipboard ⇒ chép tay.
var WalletClipboard = {
    _androidOk: null,
    CLIPHELPER_MIN_PKG: [1, 0, 7],

    // Phiên bản GÓI (versionName = res/project.manifest trong APK, pack.sh ghi = PACK_VERSION),
    // KHÔNG phải bản cập nhật nóng (hf_<lang>/project.manifest). Không đọc được ⇒ null.
    packageVersion: function() {
        try {
            var pkg = (typeof HotfixFS !== "undefined") ? HotfixFS.readJson("res/project.manifest") : null;
            return pkg && typeof pkg.version === "string" ? pkg.version : null;
        } catch (e) { return null; }
    },

    // So số theo từng phần (1.0.10 > 1.0.7). Chuỗi lạ/không đọc được ⇒ false (không probe).
    packageHasHelper: function() {
        var v = this.packageVersion();
        if (!v || !/^\d+(\.\d+)*$/.test(v)) return false;
        var a = v.split("."), b = this.CLIPHELPER_MIN_PKG;
        for (var i = 0; i < b.length; i++) {
            var x = parseInt(a[i] || "0", 10);
            if (x !== b[i]) return x > b[i];
        }
        return true;
    },

    androidHelper: function() {
        try {
            return !!(cc && cc.sys && cc.sys.isNative && cc.sys.os === cc.sys.OS_ANDROID &&
                typeof jsb !== "undefined" && jsb && jsb.reflection &&
                typeof jsb.reflection.callStaticMethod === "function");
        } catch (e) { return false; }
    },

    // Chỉ gọi MỘT lần: lớp thiếu thì JSB báo lỗi, không cần thử lại mỗi lần đóng/mở popup.
    androidOk: function() {
        if (this._androidOk === null) {
            this._androidOk = false;
            if (this.androidHelper() && this.packageHasHelper()) {
                try {
                    this._androidOk = !!jsb.reflection.callStaticMethod(
                        "org/cocos2dx/javascript/ClipHelper", "ok", "()Z");
                } catch (e) { this._androidOk = false; }
            }
        }
        return this._androidOk;
    },

    supported: function() {
        return this.androidOk() || this.webSupported();
    },

    webSupported: function() {
        try {
            return typeof document !== "undefined" && document && document.body &&
                typeof document.createElement === "function" &&
                typeof document.execCommand === "function";
        } catch (e) { return false; }
    },

    copy: function(text) {
        if (this.androidOk()) {
            try {
                jsb.reflection.callStaticMethod("org/cocos2dx/javascript/ClipHelper", "copy",
                    "(Ljava/lang/String;)V", String(text === undefined || text === null ? "" : text));
                return true;
            } catch (e) { return false; }
        }
        return this.webCopy(text);
    },

    webCopy: function(text) {
        if (!this.webSupported()) return false;
        try {
            var area = document.createElement("textarea");
            area.value = String(text === undefined || text === null ? "" : text);
            area.style.position = "fixed";
            area.style.left = "-1000px";
            area.style.opacity = "0";
            document.body.appendChild(area);
            area.select();
            area.setSelectionRange(0, area.value.length);
            var ok = document.execCommand("copy");
            document.body.removeChild(area);
            return !!ok;
        } catch (e) { return false; }
    }
};

var WalletPayView = BaseLayer.extend({

    _data: null,
    _qrSprite: null,
    _alive: true,

    ctor: function(data) {
        this._data = data || {};
        this._super();
        this.bgTouch = true;
        this.initPayView();
    },

    // KHÔNG override addRes: dùng sprite frame của pay.plist mà màn cửa hàng đã nạp. Nạp thêm plist
    // trùng sẽ bị BaseLayer.onExit giải phóng khi đóng popup và làm mất frame của lớp bên dưới.
    initPayView: function() {
        var data = this._data;
        var bg = this._bgPopup = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.board_explain, this);
        var W = bg.width, H = bg.height;

        NumUnit.initLabel(W / 2, H - 38, bg, 26, "Nạp ví bằng chuyển khoản", gameColor.gold);

        var qrUrl = data.qr_url ? String(data.qr_url) : "";
        // Có QR: ảnh chiếm nửa trên, phần chữ dồn xuống. Không có QR: chữ dồn lên, không để khoảng trống.
        var qrSide = 150;
        var textTop = qrUrl ? 296 : (H - 120);

        NumUnit.initLabel(W / 2, textTop, bg, 22, walletBalanceText(), cc.color.WHITE);
        NumUnit.initLabel(W / 2, textTop - 30, bg, 20, "Giá gói: " + this.priceText(data) , gameColor.gold);
        NumUnit.initLabel(W / 2, textTop - 60, bg, 22, "Cần chuyển khoản: " + this.vndText(data.need_vnd) + " VND", gameColor.orange);

        NumUnit.initLabel(W / 2, textTop - 96, bg, 18, "Nội dung chuyển khoản:", cc.color.WHITE);
        // Ô nhập native có sẵn nội dung (LUÔN hiện): chạm ⇒ iOS mở ô chỉnh, giữ tay → Chọn tất cả → Sao chép.
        // Không cho sửa: mọi thay đổi bị trả về nội dung gốc. J143: ô TO + chữ to hơn để chạm-giữ dễ trúng.
        var content = data.content ? String(data.content) : "";
        var edit = new cc.EditBox(cc.size(W - 24, 64), new cc.Scale9Sprite(UiRes.button_blue_up));
        edit.setPosition(W / 2, textTop - 136);
        edit.setFont("Arial", 28);
        edit.setFontColor(gameColor.gold);
        edit.setMaxLength(64);
        edit.setString(content);
        var lockContent = function(box) { box.setString(content); };
        edit.setDelegate({editBoxTextChanged: lockContent, editBoxEditingDidEnd: lockContent});
        bg.addChild(edit, 3);
        this._edit = edit;

        if (!WalletClipboard.supported()) {
            // iOS (và Android native không có ClipHelper): không có clipboard ⇒ chỉ đường chạm-giữ.
            NumUnit.initLabel(W / 2, textTop - 180, bg, 18, "Chạm giữ vào ô → chọn Sao chép", cc.color.WHITE);
        } else {
            var nativeCopy = WalletClipboard.androidOk();
            var copyBtn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function() {
                if (WalletClipboard.copy(content)) {
                    NumUnit.prompts(nativeCopy ? "Đã sao chép" : "Đã sao chép nội dung chuyển khoản");
                } else {
                    NumUnit.prompts("Không sao chép được, hãy chép tay nội dung");
                }
            }, this);
            copyBtn.setPosition(W / 2, textTop - 200);
            copyBtn.setScale(0.8);
            NumUnit.initLabel(copyBtn.width / 2, copyBtn.height / 2, copyBtn, 26, "Sao chép nội dung");
            var copyMenu = cc.Menu.create(copyBtn);
            copyMenu.setPosition(0, 0);
            bg.addChild(copyMenu, 3);
        }

        NumUnit.initLabel(W / 2, 56, bg, 16,
            "Chuyển khoản đúng nội dung, chụp ảnh gửi admin; tiền vào ví rồi bấm mua lại",
            cc.color.WHITE, null, W - 36, 50);

        if (qrUrl) this.loadQr(qrUrl, W / 2, H - 38 - 32 - qrSide / 2, qrSide, bg);
    },

    // "$3.00 (30.000 VND)" — thiếu trường ⇒ "--", không bịa số.
    priceText: function(data) {
        var usd = Number(data.price_usd);
        var usdText = isFinite(usd) ? "$" + usd.toFixed(2) : "--";
        var vnd = Number(data.need_vnd);
        var vndText = isFinite(vnd) ? this.vndText(vnd) + " VND" : "--";
        return usdText + " (" + vndText + ")";
    },

    // 30000 → "30.000" (nhóm nghìn). Số lẻ thì giữ phần lẻ.
    vndText: function(value) {
        var n = Number(value);
        if (!isFinite(n)) return "0";
        var s = String(Math.round(n));
        return s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    },

    // Tải ảnh QR TỪ MẠNG. Máy thật: cùng đường bộ cập nhật nóng (XHR arraybuffer → jsb.fileUtils →
    // textureCache), xem AssetsManager.js hotfixHttpGet/HotfixFS. Trình duyệt: cc.textureCache.addImage
    // (engine tự gọi cc.loader.loadImg + handleLoadedTexture).
    loadQr: function(url, x, y, side, parent) {
        var self = this;
        this._qrSpot = {x: x, y: y, side: side, parent: parent};

        if (!cc.sys.isNative) {
            this.loadTexture(url);
            return;
        }

        var path = hotfixWritableRoot() + "wallet_qr_" + this.fileName(url) + ".png";
        if (HotfixFS.exists(path)) { this.loadTexture(path); return; }
        hotfixHttpGet(this, url, 15, function(res) {
            if (!res || !res.ok) { cc.log("WalletPayView: tải QR lỗi: " + (res && res.reason)); return; }
            if (!HotfixFS.writeBytes(res.bytes, path)) { cc.log("WalletPayView: không ghi được " + path); return; }
            self.loadTexture(path);
        });
    },

    // PHẢI truyền URL/đường dẫn và nhận texture qua callback: addImage nhận ảnh HTMLImageElement
    // (không phải URL) sẽ tạo Texture2D rỗng — texture 0×0, QR không hiện.
    loadTexture: function(key) {
        if (!cc.textureCache || typeof cc.textureCache.addImage !== "function") {
            cc.log("WalletPayView: engine không có textureCache, bỏ QR");
            return;
        }
        var self = this;
        cc.textureCache.addImage(key, function(texture) {
            if (!self._alive || !texture || typeof texture !== "object") {
                cc.log("WalletPayView: tải QR lỗi: " + key);
                return;
            }
            self.showQr(texture);
        });
    },

    showQr: function(texture) {
        var spot = this._qrSpot;
        if (!spot || !spot.parent || !texture.width || !texture.height) return;
        var sprite = cc.Sprite.create(texture);
        sprite.setScale(spot.side / Math.max(sprite.width, sprite.height));
        sprite.setPosition(spot.x, spot.y);
        spot.parent.addChild(sprite, 2);
        this._qrSprite = sprite;
    },

    // Băm URL thành tên tệp ngắn (chỉ ký tự hex) — mỗi qr_url một tệp, không dùng tệp cũ của URL khác.
    fileName: function(url) {
        var s = String(url), hash = 5381;
        for (var i = 0; i < s.length; i++) hash = ((hash * 33) ^ s.charCodeAt(i)) >>> 0;
        return hash.toString(16);
    },

    onExit: function() {
        // J366: bản web — ô nội dung chuyển khoản là phần tử HTML đè trên canvas; gỡ chắc chắn khi đóng
        // (ảnh kiểm thấy chữ "NR… S3" còn nổi trên màn Lễ Hội sau khi đóng popup nạp).
        try {
            var e = this._edit; this._edit = null;
            if (e && cc.sys.isNative !== true) {
                e.setVisible(false);
                var d = e._domInputSprite && e._domInputSprite.dom;
                if (d && d.parentNode) d.parentNode.removeChild(d);
            }
        } catch (err) {}
        this._alive = false;
        this._qrSprite = null;
        this._qrSpot = null;
        this._super();
    }
});
