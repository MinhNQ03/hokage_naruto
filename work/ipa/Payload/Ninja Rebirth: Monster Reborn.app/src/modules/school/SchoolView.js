/**
 * Created by chen36 on 2015/4/2.
 *
 * "忍者学院主界面"
 */
var SchoolView = BaseLayer.extend({

    _bg: null,
    _select: 0,            // 当前选择的页签
    _sprite_select: null,
    _sprite_select_txt: null,
    tabName: [],

    _trainLayer: null,
    _inlayLayer: null,
    _compoundLayer: null,


    ctor: function() {
        this._super();
    },

    addRes: function() {
        this._super(res_school);
    },

    initLayer: function() {
        this._super();
        MAINSCENE.currentViewStatus = MAINSCENE.SCHOOL_VIEW;

        this.tabName.push(LANSTR.SchoolView_tabName01);
        this.tabName.push(LANSTR.SchoolView_tabName02);
        this.tabName.push(LANSTR.SchoolView_tabName03);

        this.init_bg();
        this.init_data();
    },

    init_bg: function() {
        this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2 - 20, resPlist.mainScene_bg, this);
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose);

        // 规则按钮
        var rule_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.toRuleView, this);
        rule_btn.setPosition(this._bg.x + 360, this._bg.y + 220);
        NumUnit.initLabelBlue(rule_btn.width / 2, rule_btn.height / 2, rule_btn, 26, LANSTR.SchoolView_guize);
        var menu = cc.Menu.create(rule_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        // 三个按钮页签
        var tablt_select = cc.Menu.create();
        for (var i = 0; i < SchoolConst.SCHOOL_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(SchoolRes.school_tab_up, SchoolRes.school_tab_down, this.onTableSelect, this);
            btn.x = this._bg.x - 360 + 180 * i;
            btn.y = this._bg.y + 220;
            btn.tag = SchoolConst.TAB_TRAIN + i;
            NumUnit.initLabelYellow(btn.width / 2, btn.height / 2, btn, Cache.languageConfig.SchoolView_tab_up, this.tabName[i]);
            tablt_select.addChild(btn);
        }
        tablt_select.setPosition(0, 0);
        this.addChild(tablt_select);

        // 选中页签时加一层假的覆盖其上
        this._sprite_select = NumUnit.initImage(this._bg.x - 360 + 180 * this._select, this._bg.y + 220, SchoolRes.school_tab_down, this);
        this._sprite_select_txt = NumUnit.initLabelYellow(this._sprite_select.width / 2, this._sprite_select.height / 2, this._sprite_select, Cache.languageConfig.SchoolView_tab_down, this.tabName[this._select]);
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.onShowLayer();
        this._sprite_select.x = this._bg.x - 360 + 180 * this._select;
        this._sprite_select_txt.setString(this.tabName[this._select]);
    },

    init_data: function() {
        var playerSchool = null;
        EventDispatcher.shared().addListener(SVRCMD.PlayerSchoolInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerSchoolInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            playerSchool = data.data.playerSchool;

            this._trainLayer = new TrainView(playerSchool);
            this.addChild(this._trainLayer);
            this._inlayLayer = new InlayView();
            this.addChild(this._inlayLayer);
            this._compoundLayer = new CompoundView();
            this.addChild(this._compoundLayer);
            this.onShowLayer();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerSchoolInfo, []);


    },

    onShowLayer: function() {
        if (this._select == SchoolConst.TAB_TRAIN)
        {
            this._trainLayer.setVisible(true);
            this._inlayLayer.setVisible(false);
            this._compoundLayer.setVisible(false);
        } else if (this._select == SchoolConst.TAB_INLAY)
        {
            this._trainLayer.setVisible(false);
            this._inlayLayer.setVisible(true);
            this._compoundLayer.setVisible(false);
        } else
        {
            this._trainLayer.setVisible(false);
            this._inlayLayer.setVisible(false);
            this._compoundLayer.setVisible(true);
        }
    },

    // 规则说明
    toRuleView: function() {
        var rule = new SchoolRuleView();
        this.addChild(rule);
    }
});
