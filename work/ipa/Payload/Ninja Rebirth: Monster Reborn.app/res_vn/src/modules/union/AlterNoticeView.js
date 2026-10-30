/**
 * Created by Administrator on 2014/9/18.
 *
 * "修改公告"界面
 */
var AlterNoticeView = BaseLayer.extend({

    _notice : null,

    ctor : function() {
        this._super();

        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 700, 200, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 - 40, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabelWithStrParser(bg.x, bg.y + bg.height/2 - 40, this,LANSTR.AlterNoticeView_title);

        // 输入框
//        var input_bg = NumUnit.initScale9Sprite(bg.x, bg.y + 20, 500, 250, this, 1);
        this._inputTxt = cc.EditBox.create(cc.size(400, 50), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = bg.x - 90;
        this._inputTxt.y = bg.y - 30;
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(50);
        this.addChild(this._inputTxt);
        this._inputTxt.setFont(font.font_name, 30);
        this._inputTxt.setFontColor(cc.color.BLACK);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toSureAlter, this);
        sure_btn.setPosition(bg.x + 200, this._inputTxt.y);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 30, LANSTR.AlterNoticeView_sure);
        var menu = cc.Menu.create(sure_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    toSureAlter : function() {
        if(this._inputTxt.getString() == "") {
            NumUnit.prompts(LANSTR.AlterNoticeView_notnull);
            return;
        }
        EventDispatcher.shared().addListener(SVRCMD.SetGroupNotice, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SetGroupNotice);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            cc.log("修改设置成功");
            EventDispatcher.shared().dispatchEvent(EventConst.updateUnionNotice, [this._inputTxt.getString()]);
            this.onClose();
            NumUnit.prompts(LANSTR.AlterNoticeView_succeed);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SetGroupNotice, [this._inputTxt.getString()]);
    }
});