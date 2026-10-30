/**
 * Created by Administrator on 2014/9/16.
 *
 * "创建公会"界面
 */
var CreateUnionView = cc.Layer.extend({

    _inputTxt : null,
    _iconImg : null,
    _icon_id : null,

    ctor : function() {
        this._super();

        this.init_bg();
    },

    init_bg : function() {
        var name = NumUnit.initLabel(WINSIZE.width/2 - 180, WINSIZE.height/2 + 50, this, 30, LANSTR.CreateUnionView_name, gameColor.gold);

        // 输入框
//        var input_bg = NumUnit.initImage(WINSIZE.width/2 + 80, name.y, UnionRes.union_kuang, this);
        this._inputTxt = cc.EditBox.create(cc.size(250, 50),  cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = WINSIZE.width/2 + 80;
        this._inputTxt.y = name.y;
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(Cache.maxUnionNameLength);
        this.addChild(this._inputTxt);
        this._inputTxt.setFont(font.font_name, 30);
        this._inputTxt.setFontColor(cc.color.BLACK);

        var icon = NumUnit.initLabel(name.x, WINSIZE.height/2 - 70, this, 30, LANSTR.CreateUnionView_icon, gameColor.gold);

        this._icon_id = 20806;
        this._iconImg = NumUnit.initImageTwo(icon.x + 180, icon.y, "#equip_" + this._icon_id + ".jpg", "#item_frame_3.png", this);

        // 修改按钮
        var amend_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toChangeCoin, this);
        amend_btn.setPosition(WINSIZE.width/2 + 180, icon.y);
        NumUnit.initLabelYellow(amend_btn.width/2, amend_btn.height/2, amend_btn, 24, LANSTR.CreateUnionView_amend);
        var menu_amend = cc.Menu.create(amend_btn);
        menu_amend.setPosition(0, 0);
        this.addChild(menu_amend);

        var cost = NumUnit.initLabel(name.x, WINSIZE.height/2 - 170, this, 30, LANSTR.CreateUnionView_cost, gameColor.gold);
        NumUnit.initImage(cost.x + 120, cost.y, UnionRes.guild_text_di, this, 0, 0);
        var moneyimg = NumUnit.initImage(cost.x + 150, cost.y, UiRes.icon_money, this);
        moneyimg.setScale(0.7);
        NumUnit.initLabel(moneyimg.x + 50, cost.y, this, 26, ConfigGlobalVar.CREATE_GROUP_STONE);

        // 创建公会
        var create_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toCreateUnion, this);
        create_btn.setPosition(amend_btn.x, cost.y);
        NumUnit.initLabelYellow(create_btn.width/2, create_btn.height/2, create_btn, Cache.languageConfig.UnionView_create, LANSTR.CreateUnionView_create);
        var menu_create = cc.Menu.create(create_btn);
        menu_create.setPosition(0, 0);
        this.addChild(menu_create);

        // 更新公会图标
        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateUnionIcon, function(cmd, data) {
            if(_this._iconImg) {
                _this._iconImg.removeFromParent();
                _this._iconImg = null;
            }
            _this._icon_id = data[0];
            _this._iconImg = NumUnit.initImageTwo(icon.x + 150, icon.y, "#equip_" + _this._icon_id + ".jpg", "#item_frame_3.png", _this);
        }, Delgate.delgate_CreateUnionView);
    },

    toChangeCoin : function() {
        cc.log("修改图标");

        var coin = new ChangeCoinView();
        this.addChild(coin);
    },

    toCreateUnion : function() {
//        if(cc.sys.isNative) {
            if (this._inputTxt.getString() == "") {
                NumUnit.prompts(LANSTR.CreateUnionView_namenull);
                return;
            }
//        } else {
//            if(this._inputTxt.getString().length == 0) {
//                NumUnit.prompts(LANSTR.CreateUnionView_namenull);
//                return;
//            }
//        }

        if(gamePlayer.stone < ConfigGlobalVar.CREATE_GROUP_STONE) {
            NumUnit.prompts(LANSTR.CreateUnionView_zuanshibuzu);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.CreateGroup,function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CreateGroup);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            NumUnit.prompts(LANSTR.CreateUnionView_createsucceed);
            EventDispatcher.shared().dispatchEvent(EventConst.createUnion, []);
        }, this);

        Loading.add();
        var unionName = NumUnit.replaceEmojiCharacter(this._inputTxt.getString());
        Netty.shared().sendPackage(SVRCMD.CreateGroup, [unionName, parseInt(this._icon_id)]);
    },

    onExit : function() {
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_CreateUnionView);
        this._super();
    }
})