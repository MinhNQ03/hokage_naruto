/**
 * Created by Administrator on 2014/12/12.
 */

var ChangePassword = BaseLayer.extend({

    _old_acc:null,
    _old_txt : null,        // 旧密码
    _new_txt : null,        // 新密码
    _new_txt_2 : null,      // 新密码2
    isguest:false,

    ctor:function() {
        this._super();

        if(Cache.accountInfo.account.indexOf("guest")>=0){
            this.isguest = true;
        }


        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2+30, 450, 420, this, 2);

        if(this.isguest){
            NumUnit.initLabel(30, 380, bg, 28, LANSTR.SettingsView_new_account, gameColor.gold, null, 0,0,0);
        }else{
            NumUnit.initLabel(30, 380, bg, 28, LANSTR.SettingsView_old_password, gameColor.gold, null, 0,0,0);
        }
        NumUnit.initLabel(30, 260, bg, 28, LANSTR.SettingsView_new_password, gameColor.gold, null, 0,0,0);


        if(this.isguest){
            //旧账号
            var old_acc = NumUnit.initImage(bg.width/2, 320, UiRes.kuang_change_text, bg);
            this._old_acc = cc.EditBox.create(cc.size(270, 50), cc.Scale9Sprite.create(res.Touming_png));
            this._old_acc.setPosition(old_acc.x, old_acc.y);
            this._old_acc.setPlaceholderFont(font.font_name, 20);
            this._old_acc.setPlaceHolder(LANSTR.SettingsView_new_account);
            this._old_acc.setDelegate(this);
            this._old_acc.setMaxLength(19);
            this._old_acc.setString(Cache.accountInfo.account);
            bg.addChild(this._old_acc);
            this._old_acc.setFont(font.font_name, 30);
        }else{
            // 旧密码
            var old_txt = NumUnit.initImage(bg.width/2, 320, UiRes.kuang_change_text, bg);
            this._old_txt = cc.EditBox.create(cc.size(270, 50), cc.Scale9Sprite.create(res.Touming_png));
            this._old_txt.setPosition(old_txt.x, old_txt.y);
            this._old_txt.setPlaceholderFont(font.font_name, 20);
            this._old_txt.setPlaceHolder(LANSTR.SettingsView_old_password);
            this._old_txt.setDelegate(this);
            this._old_txt.setMaxLength(19);
            bg.addChild(this._old_txt);
            this._old_txt.setFont(font.font_name, 30);
        }

        var new_txt = NumUnit.initImage(bg.width/2, 200, UiRes.kuang_change_text, bg);
        this._new_txt = cc.EditBox.create(cc.size(270, 50), cc.Scale9Sprite.create(res.Touming_png));
        this._new_txt.setPosition(new_txt.x, new_txt.y);
        this._new_txt.setPlaceholderFont(font.font_name, 20);
        this._new_txt.setPlaceHolder(LANSTR.SettingsView_new_password); // J393
        this._new_txt.setDelegate(this);
        this._new_txt.setMaxLength(19);
        this._new_txt.setInputFlag(cc.EDITBOX_INPUT_FLAG_PASSWORD);
        bg.addChild(this._new_txt);
        this._new_txt.setFont(font.font_name, 30);

        var new_txt_2 = NumUnit.initImage(bg.width/2, 120, UiRes.kuang_change_text, bg);
        this._new_txt_2 = cc.EditBox.create(cc.size(270, 50), cc.Scale9Sprite.create(res.Touming_png));
        this._new_txt_2.setPosition(new_txt_2.x, new_txt_2.y);
        this._new_txt_2.setPlaceholderFont(font.font_name, 20);
        this._new_txt_2.setPlaceHolder(LANSTR.SettingsView_new_password_2); // J393
        this._new_txt_2.setDelegate(this);
        this._new_txt_2.setMaxLength(19);
        this._new_txt_2.setInputFlag(cc.EDITBOX_INPUT_FLAG_PASSWORD);
        bg.addChild(this._new_txt_2);
        this._new_txt_2.setFont(font.font_name, 30);

        var cancel_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        cancel_btn.setPosition(bg.width/2 - 100, 45);
        NumUnit.initLabelYellow(cancel_btn.width/2, cancel_btn.height/2, cancel_btn, 30, LANSTR.ExchangeView_cancel);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toChange, this);
        sure_btn.setPosition(bg.width/2 + 100, cancel_btn.y);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 30, LANSTR.ExchangeView_sure);

        var menu = cc.Menu.create(cancel_btn, sure_btn);
        menu.setPosition(0, 0);
        bg.addChild(menu);
    },

    onClose:function(){
        this._super();
        EventDispatcher.shared().dispatchEvent("_guestid_changed_cancelled_");
    },

    toChange:function() {
        // J393: phím Enter của bàn phím Android chèn "\n" vào ô ⇒ mật khẩu cũ "sai", hoặc mật khẩu mới dính ký tự
        // vô hình rồi không đăng nhập lại được (gặp trên Waydroid). Bỏ ký tự xuống dòng trước khi kiểm/gửi.
        [this._old_acc, this._old_txt, this._new_txt, this._new_txt_2].forEach(function (b) {
            if (b && /[\r\n]/.test(b.getString())) b.setString(b.getString().replace(/[\r\n]+/g, ""));
        });
        if(this._old_acc && (!this._old_acc.getString() || this._old_acc.getString().length < 4 || this._old_acc.getString() == this._old_acc.getPlaceHolder())) {
            NumUnit.prompts(LANSTR.charinput4);
            return;
        }

        if(this._old_txt && (!this._old_txt.getString() || this._old_txt.getString().length < 6 || this._old_txt.getString() == this._old_txt.getPlaceHolder())) {
            NumUnit.prompts(LANSTR.charinput6);
            return;
        }
        if(!this._new_txt.getString() || this._new_txt.getString().length < 6 || this._new_txt.getString() == this._new_txt.getPlaceHolder()) {
            NumUnit.prompts(LANSTR.charinput6);
            return;
        }
        if(!this._new_txt_2.getString() || this._new_txt_2.getString().length < 6 || this._new_txt_2.getString() == this._new_txt_2.getPlaceHolder()) {
            NumUnit.prompts(LANSTR.charinput6);
            return;
        }
        if(this._new_txt.getString() != this._new_txt_2.getString()) {
            NumUnit.prompts(LANSTR.different_password);
            return ;
        }

        if(this._old_acc && (this._old_acc.getString().indexOf("guest")>=0)) {
            NumUnit.prompts(LANSTR.erroraccount);
            return;
        }

        var _this = this;

        if(this.isguest){
            Netty.shared().sendHttpRequest(LoginLogic.CHANGE_USERNAME, null, function (result) {
                Loading.remove();

                if(result == 1){
                    EventDispatcher.shared().dispatchEvent("_guestid_changed_success_");
                    cc.sys.localStorage.removeItem("guestid");
                    cc.sys.localStorage.removeItem("guestpwd");

                    cc.sys.localStorage.setItem("text",_this._old_acc.getString());
                    cc.sys.localStorage.setItem("password",_this._new_txt.getString());

                    Cache.accountInfo.account = _this._old_acc.getString();
                    Cache.accountInfo.password = _this._new_txt.getString();
                }


                if(result["err_code"]){
                    NumUnit.prompts(result["err_msg"]);   // 帐号密码错误
                    return;
                }

                if(result == 1) {
                    NumUnit.prompts(LANSTR.change_password_success);
                    _this.onClose();
                } else {
                    NumUnit.prompts(LANSTR.change_password_fail);
                }

            }, Cache.accountInfo.account,Cache.accountInfo.password,_this._old_acc.getString(),_this._new_txt.getString());

        }else{
            Netty.shared().sendHttpRequest(LoginLogic.CHANGE_PASSWORD, null, function (result) {
                Loading.remove();
                if(result["err_code"]){
                    NumUnit.prompts(result["err_msg"]);   // 帐号密码错误
                    return;
                }

                if(result == 1) {
                    NumUnit.prompts(LANSTR.change_password_success);

                    cc.sys.localStorage.setItem("password",_this._new_txt.getString());
                    Cache.accountInfo.password = _this._new_txt.getString();
                    // J393: server huỷ mọi phiên cũ khi đổi mật khẩu ⇒ lấy phiên mới ngay, để đổi server/nhân vật
                    // (gửi Login bằng sessionKey đang giữ) không bị "Phiên đăng nhập không hợp lệ".
                    Netty.shared().sendHttpRequest(LoginLogic.SIGNIN, function(){}, function (r) {
                        Loading.remove();
                        if (r && !r.err_code && r[0] && r[1]) {
                            Cache.accountInfo.userId = r[0];
                            Cache.accountInfo.sessionKey = r[1];
                        }
                    }, Cache.accountInfo.account, Cache.accountInfo.password);
                    _this.onClose();
                } else {
                    NumUnit.prompts(LANSTR.change_password_fail);
                }
            }, Cache.accountInfo.account, this._old_txt.getString(), this._new_txt.getString());

        }

        Loading.add();
    }
});