/**
 * Created with JetBrains WebStorm.
 * User: A2xm
 * Date: 14-5-13
 * Time: 下午1:48
 */

var LogoLayer = cc.Layer.extend({
    _nameTxt: null,
    _numberTxt: null,

    _nameTxt_logup: null,
    _numberTxt_logup: null,
    _numberTxt_sure: null,

    _login_sprite: null,
    _logup_sprite: null,

    ctor: function() {
        this._super();
        this.size = cc.director.getWinSize();

        // 四个 UI 不删
        cc.spriteFrameCache.addSpriteFrames(res.Ui_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Hero_head_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Hero_head_kinshiki_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Skill_ex_kinshiki_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Item_plist);
        try {
            if (res.Custom_frame_plist) {
                cc.spriteFrameCache.addSpriteFrames(res.Custom_frame_plist);
            }
        } catch (e) {
            cc.log("custom_frame load error: " + e);
        }
        cc.spriteFrameCache.addSpriteFrames(res.Equip_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Gem_new_plist);
        try { cc.spriteFrameCache.addSpriteFrames(res.Lb_frames_plist); cc.spriteFrameCache.addSpriteFrames(res.Lb_avatars_plist); cc.spriteFrameCache.addSpriteFrames(res.Lb_srv_plist); } catch (e) { cc.log("lb_reward load error: " + e); }   // T185
        try { if (res.Lb_heroes_plist && (!cc.sys.isNative || (jsb.fileUtils.isFileExist(res.Lb_heroes_plist) && jsb.fileUtils.isFileExist(res.Lb_heroes_png)))) { cc.spriteFrameCache.addSpriteFrames(res.Lb_heroes_plist); LbReward.ensureHeroes(); } } catch (e) { cc.log("lb_heroes load error: " + e); }   // J399 đầu ninja động
        try { if (!cc.sys.isNative) cc.loader.load(LbReward.sheets(), function () {}); } catch (e) { cc.log("lb_fx preload: " + e); }   // J399 khung 905–908: web nạp nền (native nạp lười ở LbReward.ensure)
        cc.spriteFrameCache.addSpriteFrames(res.Body_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Body_1_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Tactic_plist);

        cc.spriteFrameCache.addSpriteFrames(res.Landing_plist);

        this.init_bg();

        Game.initPackageName(); //初始化包名

        if (cc.sys.isNative)
        {
            var appInfo = Game.getPackageVersion();
            NumUnit.initLabel(10, WINSIZE.height - 10, this, Cache.VERSION_FONT_SIZE, appInfo, null, null, 0, 0, 0, 1);
        }

        Cache.isUseSdk = false;
        Cache.currentSdkName = null;
        this._login_sprite.setVisible(true);
    },

    /**
     * 弹出sdk登录界面
     */
    onSDKLoginPanel: function() {
        SdkManager.instance().loginSdk();
    },

    /**
     * 快速开始
     */
    quickStart: function() {
        var guestid = cc.sys.localStorage.getItem("guestid");
        var guestpwd = cc.sys.localStorage.getItem("guestpwd");
        if (!guestid)
        {
            guestid = "";
            guestpwd = "";
        }

        Netty.shared().sendHttpRequest(LoginLogic.CHECKGUESTUSER, null, function(result) {
            Loading.remove();
            if (result["err_code"])
            {
                NumUnit.prompts(result["err_msg"]);   // 帐号密码错误
                return;
            }
            var gid = result[0];
            var gpwd = result[1];
            var uid = result[2];
            var sid = result[3];
            cc.log(gid + "]]]x[[[" + gpwd + "]]]x[[[" + uid + "]]]x[[[" + sid);

            Cache.accountInfo.userId = uid;
            Cache.accountInfo.sessionKey = sid;
            Cache.accountInfo.account = gid;
            Cache.accountInfo.password = gpwd;


            cc.sys.localStorage.setItem("guestid", gid);
            cc.sys.localStorage.setItem("guestpwd", gpwd);
            if (Cache.currentSdkName == "ufo_ios" || Cache.currentSdkName == "ufo")
            {
                cc.sys.localStorage.setItem("loginType", 1);
            }

            var serverListScene = new ServerListScene();
            cc.director.runScene(serverListScene);

        }, guestid, guestpwd);

        Loading.add();
    },

    onEnter: function() {
        this._super();
        Game.logined = true;
    },

    onExit: function() {
        this._super();
    },

    init_bg: function() {
        var bg = NumUnit.initImage(this.size.width / 2, this.size.height / 2, LandingRes.landing_bg, this);
        var scale = 1;
        if (WINSIZE.height > bg.height)
        {
            scale = WINSIZE.height / bg.height;
            bg.scale = scale;
        }
        if (WINSIZE.width > bg.width)
        {
            scale = WINSIZE.width / bg.width;
            bg.scale *= scale;
        }

        this._login_sprite = cc.Sprite.create();
        this.addChild(this._login_sprite);

        this._logup_sprite = cc.Sprite.create();
        this.addChild(this._logup_sprite);
        this._logup_sprite.setVisible(false);

        // UI mới (asset người dùng gửi 11/11): chỉ đổi giao diện, giữ nguyên EditBox/handler/khoá localStorage.
        this._buildLoginV2(bg);
    },

    /** Ảnh login2_* đặt theo bề rộng thiết kế (px, thiết kế cao 640). */
    // Bề rộng gốc của từng ảnh (px): texture nạp bất đồng bộ nên không đọc được contentSize lúc dựng.
    _V2W: { "login2_btn_blue.png": 540, "login2_btn_blue_plain.png": 540, "login2_btn_orange.png": 540, "login2_divider.png": 700, "login2_emblem.png": 640, "login2_icon_lock.png": 96, "login2_icon_user.png": 96, "login2_input.png": 460, "login2_panel.png": 700 },
    _V2H: { "login2_btn_blue.png": 137, "login2_btn_blue_plain.png": 137, "login2_btn_orange.png": 122, "login2_divider.png": 52, "login2_emblem.png": 214, "login2_icon_lock.png": 94, "login2_icon_user.png": 96, "login2_input.png": 96, "login2_panel.png": 330 },

    _v2Btn: function(file, w, cb) {
        cb = cb || function() {};
        var r = cc.rect(0, 0, this._V2W[file], this._V2H[file]);
        var it = new cc.MenuItemSprite(cc.Sprite.create("res/" + file, r), cc.Sprite.create("res/" + file, r), cb, this);
        it.setScale(w / this._V2W[file]);
        return it;
    },

    _v2Img: function(parent, file, x, y, w, h) {
        var s = cc.Sprite.create("res/" + file, cc.rect(0, 0, this._V2W[file], this._V2H[file]));
        s.setPosition(x, y);
        s.setScale(w / this._V2W[file]);
        if (h) s.setScaleY(h / this._V2H[file]);
        parent.addChild(s);
        return s;
    },

    _v2Label: function(parent, str, x, y, size, anchorX, color, stroke) {
        var l = cc.LabelTTF.create(str, font.font_name, size);
        l.setAnchorPoint(anchorX === undefined ? 0.5 : anchorX, 0.5);
        l.setFontFillColor(color || cc.color(255, 240, 205));
        l.enableStroke(cc.color(35, 18, 0), stroke || 2);
        l.setPosition(x, y);
        parent.addChild(l);
        return l;
    },

    /** Chữ "đậm giả" (không có font đậm): quầng viền tối 8 hướng + 5 lớp chữ lệch ±1px cùng màu kem-vàng. */
    _v2Bold: function(parent, str, x, y, size, anchorX) {
        var cream = cc.color(255, 226, 150), dark = cc.color(35, 18, 0), i, d;
        var halo = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]];
        for (i = 0; i < halo.length; i++) {
            d = halo[i];
            this._v2Label(parent, str, x + d[0], y + d[1], size, anchorX, dark, 3);
        }
        var fill = [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]];
        for (i = 0; i < fill.length; i++) {
            d = fill[i];
            var l = cc.LabelTTF.create(str, font.font_name, size);
            l.setAnchorPoint(anchorX === undefined ? 0.5 : anchorX, 0.5);
            l.setFontFillColor(cream);
            l.setPosition(x + d[0] * 0.8, y + d[1] * 0.8);
            parent.addChild(l);
        }
    },

    /** Một hàng [icon tròn + nhãn + khung nhập]; trả về {x, y} của khung nhập để đặt EditBox. */
    _v2Row: function(parent, icon, label, y, inW) {
        var cx = this.size.width / 2;
        this._v2Img(parent, icon, cx - 200, y, 46);
        this._v2Bold(parent, label, cx - 164, y, 23, 0);
        var ix = cx + 88;
        var fld = this._v2Img(parent, "login2_input.png", ix, y, inW);
        return { x: ix, y: y, field: fld };
    },

    _v2Edit: function(parent, row, w) {
        var eb = cc.EditBox.create(cc.size(w, 46), cc.Scale9Sprite.create(res.Touming_png));
        eb.setPlaceholderFont(font.font_name, 22);
        eb.setFont(font.font_name, 26);
        eb.x = row.x - 6;
        eb.y = row.y - 1;
        eb.setDelegate(this);
        parent.addChild(eb);
        return eb;
    },

    _buildLoginV2: function(bg) {
        var W = this.size.width, cx = W / 2, cy = this.size.height / 2;
        var L = this._login_sprite, G = this._logup_sprite;

        // Logo: chữ HOKAGE NARUTO (ảnh cũ) đè lên huy hiệu mới.
        [L, G].forEach(function(p) {
            this._v2Img(p, "login2_emblem.png", cx, cy + 229, 480);
            // Ảnh logo cũ có dòng phụ đóng cứng ở đáy: chỉ lấy 150 dòng trên (chữ HOKAGE NARUTO), dòng phụ vẽ lại bên dưới huy hiệu.
            var lg = cc.Sprite.create("res/hokage_naruto_logo.png", cc.rect(0, 0, 500, 150));
            lg.setPosition(cx, cy + 228);
            lg.setScale(1.05);
            p.addChild(lg);
            this._v2Label(p, "• HUYỀN THOẠI NHẪN GIẢ •", cx, cy + 128, 17);
        }, this);

        // ===== MÀN ĐĂNG NHẬP =====
        this._v2Img(L, "login2_panel.png", cx, cy - 2, 500);
        var r1 = this._v2Row(L, "login2_icon_user.png", "Tài khoản", cy + 28, 262);
        var r2 = this._v2Row(L, "login2_icon_lock.png", "Mật khẩu", cy - 38, 262);

        this._nameTxt = this._v2Edit(L, r1, 225);
        this._nameTxt.setPlaceHolder(LANSTR.charlim4);
        this._numberTxt = this._v2Edit(L, r2, 225);
        this._numberTxt.setPlaceHolder(LANSTR.charlim6);
        this._numberTxt.setInputFlag(cc.EDITBOX_INPUT_FLAG_PASSWORD);
        this._numberTxt.setMaxLength(-1);

        // Lấy tài khoản/mật khẩu đã lưu
        if (cc.sys.localStorage.getItem("text")) this._nameTxt.setString(cc.sys.localStorage.getItem("text"));
        if (cc.sys.localStorage.getItem("password")) this._numberTxt.setString(cc.sys.localStorage.getItem("password"));

        this._v2Img(L, "login2_divider.png", cx, cy - 80, 340);

        var btn_signin = this._btnSignin = this._v2Btn("login2_btn_orange.png", 340, this.onSignin);
        btn_signin.setPosition(cx, cy - 158);
        this._v2Label(btn_signin, "Đăng nhập", this._V2W["login2_btn_orange.png"] * 0.58, this._V2H["login2_btn_orange.png"] / 2, 52);
        var btn_signup = this._btnSignup = this._v2Btn("login2_btn_blue.png", 290, this.onSignup);
        btn_signup.setPosition(cx, cy - 232);
        this._v2Label(btn_signup, "Đăng ký", this._V2W["login2_btn_blue.png"] * 0.58, this._V2H["login2_btn_blue.png"] / 2, 52);

        // "Bắt đầu ngay" giữa hai nửa đường kẻ (hành vi cũ: quickStart)
        var half = function(left, x) {
            var s = cc.Sprite.create("res/login2_divider.png", left ? cc.rect(0, 0, 270, 52) : cc.rect(430, 0, 270, 52));
            s.setScale(0.5);
            s.setPosition(x, cy - 292);
            L.addChild(s);
        };
        half(true, cx - 135 - 58);
        half(false, cx + 135 + 58);
        var ql = cc.LabelTTF.create(LANSTR.quickstart || "Quick Start", font.font_name, 26);
        ql.setFontFillColor(cc.color(255, 240, 205));
        ql.enableStroke(cc.color(35, 18, 0), 2);
        var qitem = new cc.MenuItemLabel(ql, this.quickStart, this);
        qitem.setPosition(cx, cy - 292);

        var menu = cc.Menu.create(btn_signin, btn_signup, qitem);
        menu.setPosition(0, 0);
        L.addChild(menu);

        // ===== POPUP ĐĂNG KÝ =====
        this._v2Img(G, "login2_panel.png", cx, cy - 17, 500, 262);
        var g1 = this._v2Row(G, "login2_icon_user.png", "Tài khoản", cy + 32, 262);
        var g2 = this._v2Row(G, "login2_icon_lock.png", "Mật khẩu", cy - 27, 262);
        var g3 = this._v2Row(G, "login2_icon_lock.png", "Xác nhận", cy - 86, 262);
        this._nameTxt_logup = this._v2Edit(G, g1, 225);
        this._numberTxt_logup = this._v2Edit(G, g2, 225);
        this._numberTxt_sure = this._v2Edit(G, g3, 225);
        [[this._nameTxt_logup, 0], [this._numberTxt_logup, 1], [this._numberTxt_sure, 1]].forEach(function(a) {
            a[0].setPlaceHolder(a[1] ? LANSTR.charlim6 : LANSTR.charlim4);
            if (a[1]) a[0].setInputFlag(cc.EDITBOX_INPUT_FLAG_PASSWORD);
            a[0].setMaxLength(30);
        });

        var btn_sure = this._btnSure = this._v2Btn("login2_btn_orange.png", 250, this.onSure);
        btn_sure.setPosition(cx + 135, cy - 192);
        this._v2Label(btn_sure, LANSTR.confirm, this._V2W["login2_btn_orange.png"] * 0.58, this._V2H["login2_btn_orange.png"] / 2, 52);
        var btn_cancel = this._v2Btn("login2_btn_blue_plain.png", 250, this.onCancel);
        btn_cancel.setPosition(cx - 135, cy - 192);
        this._v2Label(btn_cancel, LANSTR.cancel, this._V2W["login2_btn_blue_plain.png"] * 0.5, this._V2H["login2_btn_blue_plain.png"] / 2, 52);
        var menu_logup = cc.Menu.create(btn_sure, btn_cancel);
        menu_logup.setPosition(0, 0);
        G.addChild(menu_logup);
    },


    //    nameTextFieldEvent : function (sender, type) {
    //        switch (type) {
    //            case ccui.TextField.EVENT_ATTACH_WITH_ME:
    //                break;
    //            case ccui.TextField.EVENT_DETACH_WITH_ME:
    //                break;
    //            case ccui.TextField.EVENT_INSERT_TEXT:
    //                break;
    //            case ccui.TextField.EVENT_DELETE_BACKWARD:
    //                break;
    //            default :
    //                break;
    //        }
    //    },

    //    numTextFieldEvent : function (sender, type) {
    //        switch (type) {
    //            case ccui.TextField.EVENT_ATTACH_WITH_ME:
    //                break;
    //            case ccui.TextField.EVENT_DETACH_WITH_ME:
    //                break;
    //            case ccui.TextField.EVENT_INSERT_TEXT:
    //                break;
    //            case ccui.TextField.EVENT_DELETE_BACKWARD:
    //                break;
    //            default :
    //                break;
    //        }
    //    },

    // 注册
    onSignup: function() {
        //        if(this.onLocal())
        //            LoginLogic.getSignup();


        this._login_sprite.setVisible(false);
        this._logup_sprite.setVisible(true);
    },

    // 登陆
    onSignin: function() {
        if (this.onLocal())
            LoginLogic.getSignin();
    },

    // 取消
    onCancel: function() {
        this._login_sprite.setVisible(true);
        this._logup_sprite.setVisible(false);
    },

    // 确认
    onSure: function() {
        if (this.onSignUpLocal())
            LoginLogic.getSignup();
    },
    // 自动登录
    onAutoLogin: function() {
        // 本地储存帐号密码
        var acc = cc.sys.localStorage.getItem("text");
        var pwd = cc.sys.localStorage.getItem("password");
        if (acc != "")
        {
            Cache.accountInfo.account = acc;
            Cache.accountInfo.password = pwd;

            LoginLogic.getSignin();
        } else
        {
            cc.log("没有账号信息,自动登录失败");
        }
    },

    // 登陆储存
    onLocal: function() {
        if (!this._nameTxt.getString() || this._nameTxt.getString().length < 4 || this._nameTxt.getString() == this._nameTxt.getPlaceHolder())
        {
            NumUnit.prompts(LANSTR.charinput4);
            return false;
        } else if (!this._numberTxt.getString() || this._numberTxt.getString().length < 6 || this._numberTxt.getString() == this._numberTxt.getPlaceHolder())
        {
            NumUnit.prompts(LANSTR.charinput6);
            return false;
        }

        Cache.accountInfo.account = this._nameTxt.getString();
        Cache.accountInfo.password = this._numberTxt.getString();

        // 本地储存帐号密码
        cc.sys.localStorage.setItem("text", this._nameTxt.getString());
        cc.sys.localStorage.setItem("password", this._numberTxt.getString());

        return true;
    },

    // 注册储存
    onSignUpLocal: function() {
        if (!this._nameTxt_logup.getString() || this._nameTxt_logup.getString().length < 4 || this._nameTxt_logup.getString() == this._nameTxt_logup.getPlaceHolder())
        {
            NumUnit.prompts(LANSTR.charinput4);
            return false;
        } else if (!this._numberTxt_logup.getString() || this._numberTxt_logup.getString().length < 6 || this._numberTxt_logup.getString() == this._numberTxt_logup.getPlaceHolder())
        {
            NumUnit.prompts(LANSTR.charinput6);
            return false;
        }

        if (this._numberTxt_logup.getString() != this._numberTxt_sure.getString())
        {
            NumUnit.prompts(LANSTR.differentpwd);
            return false;
        }

        Cache.accountInfo.account = this._nameTxt_logup.getString();
        Cache.accountInfo.password = this._numberTxt_logup.getString();

        // 本地储存帐号密码
        cc.sys.localStorage.setItem("text", this._nameTxt_logup.getString());
        cc.sys.localStorage.setItem("password", this._numberTxt_logup.getString());

        return true;
    },

    onShowId: function() {
        cc.log("显示下拉账号");
        //        var popup = cc.Scale9Sprite.createWithSpriteFrameName("aboard_explain.png", cc.rect(10, 10, 180, 180));
        //        popup.width = 230;
        //        popup.height = 100;
        //        popup.anchorY = 1;
        //        popup.setPosition(this._numberTxt.x, this._nameTxt.y - 20);
        //        this.addChild(popup);
    }
});

var LogoScene = cc.Scene.extend({
    _layer: null,
    onEnter: function() {
        cc.log("============== 场景[LogoScene]已推送 ==============");
        // T14 (J52): đã vào được màn đăng nhập ⇒ lần khởi động này THÀNH CÔNG, xoá bộ đếm khởi động dở
        // của safe mode (main.js đặt; đếm >= 2 thì lần mở sau chạy code trong gói).
        if (typeof HotfixBoot !== "undefined" && HotfixBoot.done) HotfixBoot.done();
        Game.logined = false;
        this._super();

        var soundStatus = cc.sys.localStorage.getItem("Sound");
        if (soundStatus == "0")
        {
            SoundManager.setEnabled(false);
        } else
        {
            SoundManager.setEnabled(true);
        }

        SoundManager.playMusic(res.loginBgm);

        // 滤镜
        // Cosmetic only (disabled-button filter). Headless/no-WebGL must not kill scene init.
        try {
            var shader = new cc.GLProgram('res/shaders/gray.vsh', 'res/shaders/gray.fsh');
            shader.addAttribute("aVertex", cc.VERTEX_ATTRIB_POSITION);
            shader.addAttribute(cc.ATTRIBUTE_NAME_POSITION, cc.VERTEX_ATTRIB_POSITION);
            shader.addAttribute(cc.ATTRIBUTE_NAME_COLOR, cc.VERTEX_ATTRIB_COLOR);
            //shader.addAttribute(cc.ATTRIBUTE_NAME_TEX_COORD, cc.VERTEX_ATTRIB_TEX_COORDS);
            shader.link();
            shader.updateUniforms();
            cc.shaderCache.addProgram(shader, 'gray_shader');
        } catch (e) {
            cc.log("gray_shader init failed (non-fatal): " + e);
        }

        this._layer = new LogoLayer();
        this.addChild(this._layer);
        this.j456Resume();
    },

    // J456: WebMem.safeReload (web tự tải lại để giải phóng bộ nhớ / gỡ đen màn) trước đây thả người chơi về màn đăng
    // nhập (30/11 pid 157 S2 "đang chơi bị văng ra"). Cờ j456_resume (sessionStorage, ≤3 phút, dùng 1 lần) ⇒ tự đăng nhập
    // bằng tài khoản đã lưu rồi ServerListView tự vào lại server cũ. Thiếu tài khoản/lỗi ⇒ đứng ở màn đăng nhập như cũ.
    j456Resume: function() {
        if (cc.sys.isNative || typeof window === "undefined") return;
        var layer = this._layer;
        try {
            var ss = window.sessionStorage, t = +(ss && ss.getItem("j456_resume") || 0);
            if (!t) return;
            ss.removeItem("j456_resume");
            if (Date.now() - t > 180000 || !cc.sys.localStorage.getItem("text") || !cc.sys.localStorage.getItem("password")) return;
            Cache.j456Resume = true;
            this.scheduleOnce(function() { try { layer.onAutoLogin(); } catch (e) { Cache.j456Resume = false; } }, 0.3);
        } catch (e) { /* */ }
    },

    onExit: function() {
        if (Cache.isUseSdk)
        {
            SdkManager.instance().removeUnusedListers();
        }
        this._super();
    }

});
