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
        cc.spriteFrameCache.addSpriteFrames(res.Item_plist);
        try {
            if (res.Custom_frame_plist) {
                cc.spriteFrameCache.addSpriteFrames(res.Custom_frame_plist);
            }
        } catch (e) {
            cc.log("custom_frame load error: " + e);
        }
        cc.spriteFrameCache.addSpriteFrames(res.Equip_plist);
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

        var qstart = NumUnit.initButtonUI(UiRes.button_big_up, UiRes.button_big_down, this.quickStart, this);
        this.addChild(qstart);
        qstart.setPosition(WINSIZE.width * (1 / 2), 80);
        NumUnit.initLabelYellow(qstart.x, qstart.y, this, 30, LANSTR.quickstart || "Quick Start");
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

        NumUnit.initImage(bg.x, bg.y, LandingRes.kuang_landing, this._login_sprite);
        NumUnit.initImage(bg.x, bg.y + 190, "res/hokage_naruto_logo.png", this._login_sprite);
        //        NumUnit.initImage(bg.x - 320, bg.y - 40, LandingRes.landing_naruto, this);
        //        NumUnit.initImage(bg.x + 330, bg.y - 60, LandingRes.landing_zuozu, this);

        // 注册
        var btn_signup = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSignup, this);
        btn_signup.setPosition(this.size.width / 2 - 100, this.size.height / 2 - 110);
        NumUnit.initLabelWithStrParser(btn_signup.width / 2, btn_signup.height / 2, btn_signup, LANSTR.reg, null, null, null, 0, 0, null, null, gameColor.btn_yellow, 3);

        // 立即登录
        var btn_signin = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSignin, this);
        btn_signin.setPosition(this.size.width / 2 + 100, btn_signup.y);
        NumUnit.initLabelWithStrParser(btn_signin.width / 2, btn_signin.height / 2, btn_signin, LANSTR.login, null, null, null, 0, 0, null, null, gameColor.btn_yellow, 3);

        // 账号
        var name_bg = NumUnit.initImage(this.size.width / 2 + 25, this.size.height / 2 + 67, LandingRes.kuang_landing_text, this._login_sprite);
        //        var id_txt = NumUnit.initLabel(this.size.width/2 - 100, name_bg.y, this, 30, "账号：", cc.color.WHITE);
        this._nameTxt = cc.EditBox.create(cc.size(150, 50), cc.Scale9Sprite.create(res.Touming_png));
        this._nameTxt.setPlaceholderFont(font.font_name, 24);
        this._nameTxt.setPlaceHolder(LANSTR.charlim4);
        this._nameTxt.x = this.size.width / 2 + 20;
        this._nameTxt.y = name_bg.y;
        this._nameTxt.setDelegate(this);
        //        this._nameTxt.setMaxLength(12);
        this._login_sprite.addChild(this._nameTxt);
        //        this._nameTxt = ccui.TextField.create();
        //        this._nameTxt.setMaxLengthEnabled(true);
        //        this._nameTxt.setMaxLength(12);
        //        this._nameTxt.setTouchEnabled(true);
        //        this._nameTxt.fontName = "Arial";
        //        this._nameTxt.fontSize = 30;
        //        this._nameTxt.placeHolder = "4-12位字符";
        //        this._nameTxt.x = this.size.width/2 + 10;
        //        this._nameTxt.y = name_bg.y;
        //        this._nameTxt.addEventListenerTextField(this.nameTextFieldEvent, this);
        //        this.addChild(this._nameTxt);

        // 密码
        var num_bg = NumUnit.initImage(name_bg.x, name_bg.y - 70, LandingRes.kuang_landing_text, this._login_sprite);
        //        var num_txt = NumUnit.initLabel(id_txt.x, num_bg.y, this, 30, "密码：", cc.color.WHITE);
        this._numberTxt = cc.EditBox.create(cc.size(230, 50), cc.Scale9Sprite.create(res.Touming_png));
        this._numberTxt.setPlaceholderFont(font.font_name, 24);
        this._numberTxt.setPlaceHolder(LANSTR.charlim6);
        this._numberTxt.setInputFlag(cc.EDITBOX_INPUT_FLAG_PASSWORD);
        this._numberTxt.x = this.size.width / 2 + 60;
        this._numberTxt.y = num_bg.y;
        this._numberTxt.setDelegate(this);
        this._numberTxt.setMaxLength(-1);
        //        this._numberTxt.setMaxLength(30);
        this._login_sprite.addChild(this._numberTxt);
        //        this._numberTxt = ccui.TextField.create();
        //        this._numberTxt.setMaxLengthEnabled(true);
        //        this._numberTxt.setMaxLength(16);
        //        this._numberTxt.setTouchEnabled(true);
        //        this._numberTxt.fontName = "Arial";
        //        this._numberTxt.fontSize = 30;
        //        this._numberTxt.placeHolder = "6-16位字符";
        //        this._numberTxt.x = this.size.width/2 + 50;
        //        this._numberTxt.y = num_bg.y;
        //        this._numberTxt.addEventListenerTextField(this.numTextFieldEvent, this);
        //        this.addChild(this._numberTxt);

        // 获取本地帐号密码
        if (cc.sys.localStorage.getItem("text"))
        {
            this._nameTxt.setString(cc.sys.localStorage.getItem("text"));
        }

        if (cc.sys.localStorage.getItem("password"))
        {
            this._numberTxt.setString(cc.sys.localStorage.getItem("password"));
        }



        this._nameTxt.setFont(font.font_name, 30);
        this._numberTxt.setFont(font.font_name, 30);

        // 账号下拉
        //        var btn_down = new cc.MenuItemImage(LandingRes.button_xiaola_up, LandingRes.button_xiaola_down, this.onShowId, this);
        //        btn_down.setPosition(name_bg.x + 105, name_bg.y);

        var menu = cc.Menu.create(btn_signup, btn_signin);
        menu.setPosition(0, 0);
        this._login_sprite.addChild(menu);

        ///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

        NumUnit.initImage(this.size.width / 2, this.size.height / 2, LandingRes.kuang_login, this._logup_sprite);
        // 账号
        var name_bg_logup = NumUnit.initImage(this.size.width / 2 + 25, this.size.height / 2 + 120, LandingRes.kuang_landing_text, this._logup_sprite);
        //        var id_txt = NumUnit.initLabel(this.size.width/2 - 100, name_bg_logup.y, this, 30, "账号：", cc.color.WHITE);
        //this._nameTxt_logup = cc.EditBox.create(cc.size(150, 50), cc.Scale9Sprite.createWithSpriteFrameName(LandingRes.kuang_landing_text, cc.rect(15, 15, 10, 10)));
        this._nameTxt_logup = cc.EditBox.create(cc.size(150, 50), cc.Scale9Sprite.create(res.Touming_png));
        this._nameTxt_logup.setPlaceholderFont(font.font_name, 24);
        this._nameTxt_logup.setPlaceHolder(LANSTR.charlim4);
        this._nameTxt_logup.x = this.size.width / 2 + 20;
        this._nameTxt_logup.y = name_bg_logup.y;
        this._nameTxt_logup.setDelegate(this);
        this._nameTxt_logup.setMaxLength(30);
        this._logup_sprite.addChild(this._nameTxt_logup);

        // 密码
        var num_bg = NumUnit.initImage(name_bg_logup.x, name_bg_logup.y - 65, LandingRes.kuang_landing_text, this._logup_sprite);
        //        var num_txt = NumUnit.initLabel(id_txt.x, num_bg.y, this, 30, "密码：", cc.color.WHITE);
        this._numberTxt_logup = cc.EditBox.create(cc.size(230, 50), cc.Scale9Sprite.create(res.Touming_png));
        this._numberTxt_logup.setPlaceholderFont(font.font_name, 24);
        this._numberTxt_logup.setPlaceHolder(LANSTR.charlim6);
        this._numberTxt_logup.setInputFlag(cc.EDITBOX_INPUT_FLAG_PASSWORD);
        this._numberTxt_logup.x = this.size.width / 2 + 60;
        this._numberTxt_logup.y = num_bg.y;
        this._numberTxt_logup.setDelegate(this);
        this._numberTxt_logup.setMaxLength(30);
        this._logup_sprite.addChild(this._numberTxt_logup);

        // 确认 — nhãn vẽ bằng chữ, KHÔNG dùng ảnh `sure_txt` trong atlas (ảnh đó là chữ Trung
        // "确认密码" đóng cứng, không sửa được atlas ở work/decoded): #110.
        NumUnit.initLabel(name_bg_logup.x - 165, name_bg_logup.y - 130, this._logup_sprite, 30, "Xác nhận:", cc.color.WHITE);
        var sure_bg = NumUnit.initImage(name_bg_logup.x, name_bg_logup.y - 130, LandingRes.kuang_landing_text, this._logup_sprite);
        this._numberTxt_sure = cc.EditBox.create(cc.size(230, 50), cc.Scale9Sprite.create(res.Touming_png));
        this._numberTxt_sure.setPlaceholderFont(font.font_name, 24);
        this._numberTxt_sure.setPlaceHolder(LANSTR.charlim6);
        this._numberTxt_sure.setInputFlag(cc.EDITBOX_INPUT_FLAG_PASSWORD);
        this._numberTxt_sure.x = this.size.width / 2 + 60;
        this._numberTxt_sure.y = sure_bg.y;
        this._numberTxt_sure.setDelegate(this);
        this._numberTxt_sure.setMaxLength(30);
        this._logup_sprite.addChild(this._numberTxt_sure);

        this._nameTxt_logup.setFont(font.font_name, 30);
        this._numberTxt_logup.setFont(font.font_name, 30);
        this._numberTxt_sure.setFont(font.font_name, 30);

        // 确认
        var btn_sure = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSure, this);
        btn_sure.setPosition(this.size.width / 2 + 100, this.size.height / 2 - 110);
        NumUnit.initLabelYellow(btn_sure.width / 2, btn_sure.height / 2, btn_sure, 30, LANSTR.confirm);

        // 取消
        var btn_cancel = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onCancel, this);
        btn_cancel.setPosition(this.size.width / 2 - 100, btn_sure.y);
        NumUnit.initLabelYellow(btn_cancel.width / 2, btn_cancel.height / 2, btn_cancel, 30, LANSTR.cancel);

        var menu_logup = cc.Menu.create(btn_sure, btn_cancel);
        menu_logup.setPosition(0, 0);
        this._logup_sprite.addChild(menu_logup);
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
    },

    onExit: function() {
        if (Cache.isUseSdk)
        {
            SdkManager.instance().removeUnusedListers();
        }
        this._super();
    }

});
