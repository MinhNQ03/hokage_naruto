/**
 * Created by Administrator on 2014/9/18.
 *
 * "成员管理"界面
 */

var MemberManageView = BaseLayer.extend({

    _result : null,             // 个人公会信息数据
    _group_members : null,      // 公会成员数组信息数据
    _bg : null,
    _memberNum : null,

    _select : 0,
    _sprite_select : null,
    _sprite_select_txt : null,

    _onlineLayer : null,
    _livelyLayer : null,
    _challengeLayer : null,

//    tabName : ["最后上线时间", "七日贡献活跃", "团本挑战次数"],
    tabName : [],

    ctor : function(result, group_members) {
        this._super();

        this._result = result;
        this._group_members = group_members;

        this.tabName.push(LANSTR.MemberManageView_tabName01);
        this.tabName.push(LANSTR.MemberManageView_tabName02);
        this.tabName.push(LANSTR.MemberManageView_tabName03);

        this.init_bg();
        this.init_menu();
//        this.init_data();
    },

    init_bg : function() {
        var bg = this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, UiRes.guild_panel_middle, this);
        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 10, this._bg.y + this._bg.height/2 - 10, this, this.onClose);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 + 20, 600, 44, this, 7);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 + 20, this, 30, LANSTR.MemberManageView_title, cc.color.YELLOW);

        var mermberNumString = cc.formatStr(LANSTR.MemberManageView_menbernum, this._group_members.length, this._result.group.capacity);
        this._memberNum = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 - 40, this, 26, mermberNumString);
    },

    init_menu : function() {
        var tablt_select = cc.Menu.create();
//        for(var i = 0; i < 3; i++)
        for(var i = 0; i < 1; i++)
        {
            var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onTableSelect, this);
            btn.x = this._bg.x - 250 + 250 * i;
            btn.y = this._bg.y + 150;
            btn.tag = UnionConst.MANAGE_ONLINETIME + i;
            NumUnit.initLabelYellow(btn.width/2, btn.height/2, btn, Cache.languageConfig.MemberManageView_labelSize, this.tabName[i]);
            tablt_select.addChild(btn);
        }
        tablt_select.setPosition(0, 0);
        this.addChild(tablt_select);

        // 选中页签时加一层假的覆盖其上
        this._sprite_select = NumUnit.initImage(this._bg.x - 250 + 250 * this._select, this._bg.y + 150, UiRes.button_middle_choose, this);
        this._sprite_select_txt = NumUnit.initLabelYellow(this._sprite_select.width/2, this._sprite_select.height/2, this._sprite_select,  Cache.languageConfig.MemberManageView_labelSize, this.tabName[this._select]);

        this.init_data();
        this.onShowLayer();
    },

    // 选择页签
    onTableSelect : function (btn) {
        if(this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.onShowLayer();
        this._sprite_select.x = this._bg.x - 250 + 250 * this._select;
        this._sprite_select_txt.setString(this.tabName[this._select]);
    },

    init_data : function() {

        cc.log("最后上线时间");
        this._onlineLayer = new LastOnlineView(this._result, this._group_members);
        this.addChild(this._onlineLayer);
//        this._createLayer = new CreateUnionView();
//        this.addChild(this._createLayer);
//        this._findLayer = new FindUnionView();
//        this.addChild(this._findLayer);
    },

    onShowLayer : function() {

    },

    onExit : function() {
        this._group_members = null;
        this._super();
    }
});