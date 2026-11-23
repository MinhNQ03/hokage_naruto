/**
 * Created by Administrator on 2014/8/13.
 */
var SettingsView = BaseLayer.extend({

    _voice_btn : null,
    _voiceImg : null,
    _voiceTxt : null,
    _target : null,

    ctor : function(target) {
        this._super();

        this._target = target;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 + 50, resPlist.set_bg, this);
        NumUnit.initImage(bg.x, bg.y + bg.height/2 - 30, resPlist.title_bg, this);
        NumUnit.initImage(bg.x, bg.y + bg.height/2 - 30, resPlist.set_title, this);

        NumUnit.initBtnClose(bg.x + bg.width/2 - 20, bg.y + bg.height/2 - 20, this, this.onClose);

        var _scrollView = ccui.ScrollView.create();
        _scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        _scrollView.setSize(cc.size(bg.width, bg.height * (3/4)));
        _scrollView.setInnerContainerSize(cc.size(bg.width, bg.height * 2));
        _scrollView.setPosition(cc.p((WINSIZE.width - bg.width)/2, (WINSIZE.height - bg.height)/2 + 75));
        this.addChild(_scrollView);

        var btnpos = [0, 100, 200, 300, 400];
        var posi = 0;

        // 声音
        this._voice_btn = NumUnit.initButtonUI(resPlist.button_long_up, resPlist.button_long_down, this.toSetVoice, this);
        this._voice_btn.setPosition(0, btnpos[posi++]);
        this._voiceImg = NumUnit.initImage(this._voice_btn.width/2-Cache.languageConfig.SettingView_voiceImgDX, this._voice_btn.height/2, resPlist.voice_open, this._voice_btn);
        this._voiceTxt = NumUnit.initLabelYellow(this._voice_btn.width/2 + Cache.languageConfig.SettingView_voiceTxtDX, this._voice_btn.height/2, this._voice_btn, 24, "", null, null, 0, 0, 0);
        if(SoundManager.isEnabled) {    // 声音开时
            this._voiceImg.setSpriteFrame("voice_open.png");
            this._voiceTxt.setString(LANSTR.SettingsView_voice_open);
            SoundManager.setEnabled(true);

        } else {
            this._voiceImg.setSpriteFrame("voice_close.png");
            this._voiceTxt.setString(LANSTR.SettingsView_voice_close);
            SoundManager.setEnabled(false);
        }

        var isguest = (Cache.accountInfo.account.indexOf("guest_")>=0);
        /*if(Cache.currentSdkName == "ios_apple" || Cache.currentSdkName == "yunding" || isguest){
            // 修改密码
            var exchange_btn = NumUnit.initButtonUI(resPlist.button_long_up, resPlist.button_long_down, this.toChangePassword, this);
            exchange_btn.setPosition(0, btnpos[posi++]);
            NumUnit.initImage(exchange_btn.width/2-Cache.languageConfig.SettingView_exchangeImgDX, exchange_btn.height/2, resPlist.exchange_icon, exchange_btn);
            NumUnit.initLabelYellow(exchange_btn.width/2 + Cache.languageConfig.SettingView_exchangeTxtDX, exchange_btn.height/2, exchange_btn, 24, (isguest?LANSTR.SettingsView_change_account:LANSTR.SettingsView_change_password), null, null, 0, 0, 0);
        }else{
            */
            // 兑换码
            var exchange_btn = NumUnit.initButtonUI(resPlist.button_long_up, resPlist.button_long_down, this.toExchange, this);
            exchange_btn.setPosition(0, btnpos[posi++]);
            NumUnit.initImage(exchange_btn.width/2-Cache.languageConfig.SettingView_exchangeImgDX, exchange_btn.height/2, resPlist.exchange_icon, exchange_btn);
            NumUnit.initLabelYellow(exchange_btn.width/2 + Cache.languageConfig.SettingView_exchangeTxtDX, exchange_btn.height/2, exchange_btn, 24, LANSTR.SettingsView_exchangeTxt, null, null, 0, 0, 0);
        //}

        // 黑名单
        var blacklist_btn = NumUnit.initButtonUI(resPlist.button_long_up, resPlist.button_long_down, this.toRemoveBlacklist, this);
        blacklist_btn.setPosition(0, btnpos[posi++]);
        NumUnit.initImage(blacklist_btn.width/2-Cache.languageConfig.SettingView_blackImgDX, blacklist_btn.height/2, resPlist.blackList_icon, blacklist_btn);
        NumUnit.initLabelYellow(blacklist_btn.width/2 + Cache.languageConfig.SettingView_blackTxtDX, blacklist_btn.height/2, blacklist_btn, 24, LANSTR.SettingsView_blacklistTxt, null, null, 0, 0, 0);

        // J393: nút Sửa mật mã (bản gốc tắt vì đổi mật khẩu đi qua SDK nhà phát hành; bản mình không có SDK).
        // Chỉ tài khoản thường — khách chưa có mật khẩu tự đặt. updateBtns tự nối nút này vào cuối danh sách.
        this._pwdBtn = null;
        if (!isguest) {
            this._pwdBtn = NumUnit.initButtonUI(resPlist.button_long_up, resPlist.button_long_down, this.toChangePassword, this);
            NumUnit.initImage(this._pwdBtn.width/2-Cache.languageConfig.SettingView_exchangeImgDX, this._pwdBtn.height/2, resPlist.exchange_icon, this._pwdBtn);
            NumUnit.initLabelYellow(this._pwdBtn.width/2 + Cache.languageConfig.SettingView_exchangeTxtDX, this._pwdBtn.height/2, this._pwdBtn, 24, LANSTR.SettingsView_change_password, null, null, 0, 0, 0);
        }

        var menu = null;
        // ufo版本添加登出功能
        if(Cache.currentSdkName == "ufo_ios" || Cache.currentSdkName == "ufo") {
            var logout_btn = NumUnit.initButtonUI(resPlist.button_long_up, resPlist.button_long_down, this.toLogoutAccount, this);
            logout_btn.setPosition(0, btnpos[posi++]);
            NumUnit.initImage(logout_btn.width/2-Cache.languageConfig.SettingView_blackImgDX, logout_btn.height/2, resPlist.blackList_icon, logout_btn);
            NumUnit.initLabelYellow(logout_btn.width/2 + Cache.languageConfig.SettingView_blackTxtDX, logout_btn.height/2, logout_btn, 24, LANSTR.SettingsView_blacklistTxt, null, null, 0, 0, 0);

            //当前是否为游客登录，游客登录添加绑定按钮
            var bind_btn = NumUnit.initButtonUI(resPlist.button_long_up, resPlist.button_long_down, this.toBindAccount, this);
            bind_btn.setPosition(0, btnpos[posi++]);
            NumUnit.initImage(bind_btn.width/2-Cache.languageConfig.SettingView_blackImgDX, bind_btn.height/2, resPlist.blackList_icon, bind_btn);
            NumUnit.initLabelYellow(bind_btn.width/2 + Cache.languageConfig.SettingView_blackTxtDX, bind_btn.height/2, bind_btn, 24, LANSTR.SettingsView_blacklistTxt, null, null, 0, 0, 0);

            var loginType = cc.sys.localStorage.getItem("loginType");
            if(loginType != "" && loginType == 1){
                this.updateBtns(_scrollView, [this._voice_btn, exchange_btn, blacklist_btn, logout_btn, bind_btn], bg.width);
            }else {
                this.updateBtns(_scrollView, [this._voice_btn, exchange_btn, blacklist_btn, logout_btn], bg.width);
            }
        }else{

            if(MUL_LANGUAGE)
            {
                var language_btn = NumUnit.initButtonUI(resPlist.button_long_up, resPlist.button_long_down, this.changeLanguage, this);
                language_btn.setPosition(0, btnpos[posi++]);
                NumUnit.initImage(language_btn.width/2-Cache.languageConfig.SettingView_blackImgDX, language_btn.height/2, resPlist.exchange_icon, language_btn);
                NumUnit.initLabelYellow(language_btn.width/2 + Cache.languageConfig.SettingView_blackTxtDX, language_btn.height/2, language_btn, 24, LANSTR.change_language, null, null, 0, 0, 0);
                this.updateBtns(_scrollView, [language_btn, this._voice_btn, exchange_btn, blacklist_btn], bg.width)
            }
            else
            {
                this.updateBtns(_scrollView, [this._voice_btn, exchange_btn, blacklist_btn], bg.width)
            }
        }
        //menu.setPosition(bg.width/2, 0);
        //this.addChild(menu);

        // 变态版增加修改密码
        /*
        if(Cache.currentSdkName == "biantai") {
            // 修改密码
            var exchange_btn2 = new cc.MenuItemImage(resPlist.button_long_up, resPlist.button_long_down, this.toChangePassword, this);
            exchange_btn2.setPosition(bg.x, bg.y + 20);
            NumUnit.initImage(exchange_btn2.width/2-Cache.languageConfig.SettingView_exchangeImgDX, exchange_btn2.height/2, resPlist.exchange_icon, exchange_btn2);
            NumUnit.initLabelYellow(exchange_btn2.width/2 + Cache.languageConfig.SettingView_exchangeTxtDX, exchange_btn2.height/2, exchange_btn2, 24, (isguest?LANSTR.SettingsView_change_account:LANSTR.SettingsView_change_password));
            menu.addChild(exchange_btn2);

            exchange_btn.y = bg.y - 60;
            blacklist_btn.y = bg.y - 140;
        }
        */
    },

    updateBtns : function(scroll, btns, bWidth){
        if (this._pwdBtn && btns.indexOf(this._pwdBtn) < 0) btns = btns.concat([this._pwdBtn]); // J393
        if(btns.length > 0) {
            var offset = btns[0].height + 20;
            scroll.setInnerContainerSize(cc.size(bWidth, btns.length * offset));
            for (var i = 0; i < btns.length; i++) {
                scroll.addChild(btns[i]);
                btns[i].setPosition(bWidth / 2, btns.length * offset - (i * offset) - 50);
            }
        };
    },

    // 声音开关
    toSetVoice : function() {
        if(!SoundManager.isEnabled) {    // 声音开时
            this._voiceImg.setSpriteFrame("voice_open.png");
            this._voiceTxt.setString(LANSTR.SettingsView_voice_open);
            SoundManager.setEnabled(true);
            SoundManager.playMusic(res.mainbgm);
        } else {
            this._voiceImg.setSpriteFrame("voice_close.png");
            this._voiceTxt.setString(LANSTR.SettingsView_voice_close);
            SoundManager.setEnabled(false);
        }
    },

    // 兑换码
    toExchange : function() {
        var layer = new ExchangeView(this._target);
        this.addChild(layer);
    },

    // 聊天黑名单
    toRemoveBlacklist : function() {
        var layer = new BlacklistView();
        this.addChild(layer);
    },

    // 登出账号
    toLogoutAccount: function(){
      //根据当前的登录方式，分别处理登出
        var loginType = cc.sys.localStorage.getItem("loginType");
        cc.log("当前登录方式: " + loginType);
        if(loginType != ""){
            cc.sys.localStorage.removeItem("loginType");
            if(loginType == 1 || loginType == 2){
                //游客登录 || 账密登录
                SdkManager.instance().logoutSuccess();
            }else if(loginType == 3){
                //FB登录
                // jsb chỉ có trên native; trên web gọi thẳng = ReferenceError (nút chết/văng)
                if (cc.sys.isNative) jsb.reflection.callStaticMethod("SDKTool", "logoutShareSdk");
                SdkManager.instance().logoutSuccess();
            }
        }
    },
    // 绑定按钮
    toBindAccount: function(){
        //解除facebook授权.
        if (cc.sys.isNative) jsb.reflection.callStaticMethod("SDKTool", "logoutShareSdk");
        //登录facebook
        SdkManager.instance().loginSdk(1);
        //将信息发送给服务端
        //对绑定结果进行处理,绑定成功或失败
    },
    // 修改密码
    toChangePassword : function() {
        var layer = new ChangePassword();
        this.addChild(layer);
    },

    changeLanguage : function()
    {
        var layer = new ChangeLanguageView();
        this.addChild(layer);
    }
});