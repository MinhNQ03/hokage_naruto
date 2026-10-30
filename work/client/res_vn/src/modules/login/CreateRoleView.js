/**
 * Created by Administrator on 2014/8/6.
 *
 * "创建角色"界面
 */
var CreateRoleView = BaseLayer.extend({

    _inputTxt : null,

    ctor : function () {
        this._super();

//        cc.spriteFrameCache.addSpriteFrames(res.Landing_plist);
        this.init_bg();
    },

    init_bg : function() {
        var bg =  NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height - 160, 500, 230, this, 4);

        NumUnit.initLabel(30, bg.height - 40, bg, 26, LANSTR.CreateRoleView_txt, gameColor.gold, null,0,0,0);

        // 输入框
        this._inputTxt = cc.EditBox.create(cc.size(340, 50), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = bg.x - 50;
        this._inputTxt.y = bg.y + 15;
        this._inputTxt.setPlaceholderFont(font.font_name, 24);
        this._inputTxt.setFontColor(cc.color.BLACK);
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(Cache.maxPlayerNameLength);
        this.addChild(this._inputTxt);
        this._inputTxt.setFont(font.font_name, 26);

        // 随机
        var random_btn = new cc.MenuItemImage(UiRes.button_shaizi_up, UiRes.button_shaizi_down, this.onIntitle, this);
        random_btn.setPosition(bg.x + 180, this._inputTxt.y);

        // 确定
        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSure, this);
        sure_btn.setPosition(bg.x + 100, this._inputTxt.y - 80);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 30, LANSTR.confirm);

        // 取消
        var cancel_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        cancel_btn.setPosition(bg.x - 100, this._inputTxt.y - 80);
        NumUnit.initLabelYellow(cancel_btn.width/2, cancel_btn.height/2, cancel_btn, 30, LANSTR.cancel);

        var menu = cc.Menu.create(random_btn, sure_btn, cancel_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        this.onIntitle();
    },

    onIntitle : function() {
        var first_name = "";
        var first_len = Config.maleFirstname.length + Config.femaleFirstname.length;
        var first_rand = Math.floor(Math.random() * first_len);
        if(first_rand >= Config.maleFirstname.length){
            first_rand = first_rand - Config.maleFirstname.length;
            first_name = Config.femaleFirstname[first_rand].firstname;
        } else {
            first_name = Config.maleFirstname[first_rand].firstname;
        }

        var last_len = Config.lastname.length;
        var last_rand = Math.floor(Math.random() * last_len);
        var last_name = Config.lastname[last_rand].lastname;

        this._inputTxt.setString(last_name + first_name);
    },

    onSure : function() {
        if (this._inputTxt.getString() == "") {
            NumUnit.prompts(LANSTR.CreateRoleView_notnull);
            return;
        }

        if(gamePlayer.team_name == null || gamePlayer.team_name == "") {
            this.onCreate();
        } else {
            var _this = this;
            NumUnit.confirm(LANSTR.AboardView_chooseNameCost, function(){
                _this.onCreate();
            }, true, function() {
                _this.onClose();
            });
        }
    },

    onCreate:function() {
        EventDispatcher.shared().addListener(SVRCMD.CreateRole,function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CreateRole);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                this.onClose();
                return ;
            }

            if(cc.sys.isNative && Cache.isUseSdk){
                SdkManager.instance().sendNameModefied();
            }
//            isInGuildMode = false;
//            // go MainScene
//            LoginLogic.initPlayerStart();

//            gameGuide.setGuideStep(7);
//            gameGuide.onGuide(7);
            EventDispatcher.shared().dispatchEvent(EventConst.updatePlayTeamName, []);
            EventDispatcher.shared().dispatchEvent(EventConst.updateDefTeam, [gameArmy.pk_def_str]);

            this.onClose();
        }, this);

        Loading.add();
        var newName = NumUnit.replaceEmojiCharacter(this._inputTxt.getString());
        Netty.shared().sendPackage(SVRCMD.CreateRole, [newName]);
    }
})