
var ChangeLanguageView = BaseLayer.extend({

    _itemArr: null,
    _title: "",
    _need_name: "",
    scroll_W: 0,         // 滚动条宽 高
    scroll_H: 0,
    _curSelect: null,

    ctor: function(arr, title, need_name) {
        this._super();

        this._itemArr = arr;
        this._title = title;
        this._need_name = need_name;
        this.languageList = ["en", "vn"]

        this._languageListStr =
        {
            "zh": "中文简体",
            "tw": "中文繁體",
            "en": "English",
            "vn": "Tiếng việt nam",
            "in": "indonesia",
            "th": "ไทย]"
        }



        this.init_bg();
    },

    init_bg: function() {
        var bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.change_frame, this);


        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onOk, this);
        sure_btn.setPosition(bg.x - 90, bg.y - bg.height / 2 + 50);
        NumUnit.initLabelYellow(sure_btn.width / 2, sure_btn.height / 2, sure_btn, 24, LANSTR.ExchangeRewardView_sure);

        var cancel_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        cancel_btn.setPosition(bg.x + 90, bg.y - bg.height / 2 + 50);
        NumUnit.initLabelYellow(cancel_btn.width / 2, cancel_btn.height / 2, cancel_btn, 24, LANSTR.ExchangeView_cancel);
        var menu = cc.Menu.create(sure_btn, cancel_btn);

        menu.setPosition(0, 0);
        this.addChild(menu);

        this.txt = NumUnit.initLabel(0, 0, null, 26, "")
        this.txt.setPosition(bg.x, sure_btn.y + 45)
        this.addChild(this.txt)

        this.scroll_W = bg.width - 60;
        this.scroll_H = bg.height - 140;

        var scrollView = ccui.ScrollView.create();
        scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        var len = this.languageList.length;
        var all_height = sure_btn.height * len;
        if (all_height < this.scroll_H)
            all_height = this.scroll_H;

        var xx = this.scroll_W / 2;
        var yy = all_height - 30;

        for (var i = 0; i < this.languageList.length; i++)
        {
            var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.selectLanguage, this);
            var lanCode = this.languageList[i]
            btn.setPosition(xx, yy);
            btn.setTag(i)
            NumUnit.initLabelYellow(btn.width / 2, btn.height / 2, btn, 24, this._languageListStr[lanCode], null, null, 0, 0, 0.5);
            yy -= btn.height;
            scrollView.addChild(btn)
        }



        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_height));
        scrollView.setPosition(cc.p(bg.x - this.scroll_W / 2, bg.y - this.scroll_H / 2 + 50));
        this.addChild(scrollView);
    },

    selectLanguage: function(sender) {
        var tag = sender.getTag()
        var languageCode = this.languageList[tag]
        this.txt.setString(LANSTR.cur_language + this._languageListStr[languageCode])
        this._curSelect = languageCode
    },

    onOk: function() {
        if (this._curSelect)
        {
            var selected = this._curSelect;
            if (selected !== "en" && selected !== "vn") return;
            cc.sys.localStorage.setItem("cur_curLanguage", selected);
            if (cc.sys.isNative) {
                var path = jsb.fileUtils.getWritablePath() + "client-language.txt";
                if (!jsb.fileUtils.writeStringToFile(selected, path)) {
                    NumUnit.prompts(selected === "en" ? "Could not save language. Please try again." : "Không lưu được ngôn ngữ. Vui lòng thử lại.");
                    return;
                }
            }
            // Restart the JS runtime after this UI callback has completed.
            this.scheduleOnce(function() { cc.game.restart(); }, 0.1);
        }

    }
});
