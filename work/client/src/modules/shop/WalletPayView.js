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

// Bàn phím/Sao chép: chỉ bật nút khi engine THẬT SỰ có clipboard. Trình duyệt: execCommand trên
// textarea ẩn (cocos2d-html5 không có API clipboard riêng). Máy thật: không có API nào đã kiểm trong
// client (không nơi nào gọi jsb clipboard) ⇒ ẩn nút, nội dung CK hiện chữ to để người chơi chép tay.
var WalletClipboard = {
    supported: function() {
        try {
            return typeof document !== "undefined" && document && document.body &&
                typeof document.createElement === "function" &&
                typeof document.execCommand === "function";
        } catch (e) { return false; }
    },

    copy: function(text) {
        if (!this.supported()) return false;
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
        // Không cho sửa: mọi thay đổi bị trả về nội dung gốc.
        var content = data.content ? String(data.content) : "";
        var edit = new cc.EditBox(cc.size(W - 40, 50), new cc.Scale9Sprite(UiRes.button_blue_up));
        edit.setPosition(W / 2, textTop - 136);
        edit.setFont("Arial", 26);
        edit.setFontColor(gameColor.gold);
        edit.setMaxLength(64);
        edit.setString(content);
        var lockContent = function(box) { box.setString(content); };
        edit.setDelegate({editBoxTextChanged: lockContent, editBoxEditingDidEnd: lockContent});
        bg.addChild(edit, 3);

        if (!WalletClipboard.supported()) {
            NumUnit.initLabel(W / 2, textTop - 180, bg, 16, "Chạm vào ô, giữ tay → Sao chép", cc.color.WHITE);
        } else {
            var copyBtn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function() {
                if (WalletClipboard.copy(content)) NumUnit.prompts("Đã sao chép nội dung chuyển khoản");
                else NumUnit.prompts("Không sao chép được, hãy chép tay nội dung");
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
        this._alive = false;
        this._qrSprite = null;
        this._qrSpot = null;
        this._super();
    }
});
