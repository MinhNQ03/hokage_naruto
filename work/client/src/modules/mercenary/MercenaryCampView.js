/**
 * Created by Administrator on 2014/9/28.
 *
 * "佣兵营地"界面
 */
var MercenaryCampView = BaseLayer.extend({

    _groupHires : null,
    _playerHires : null,

    bg : null,
    _sprite : null,
    _dispatch_txt : null,
    _hireLimit : 0,         // 可派出佣兵数量上限
    _scroll_W : null,
    _scroll_H : null,
    _all_scroll_height : null,
    _myScrollView : null,
    _allScrollView : null,


    _select : 0,            // 当前选中页签
    sprite_select : null,   // 页签选中时，加一层图在上面

//    tabName : ["我的佣兵", "所有佣兵"],
    tabName : [],

    ctor : function(groupHires, playerHires, playerHiresEx) {
        this._super();

        this.tabName.push(LANSTR.MercenaryCampView_tabName01);
        this.tabName.push(LANSTR.MercenaryCampView_tabName02);

        this._groupHires = groupHires;
        this._playerHires = playerHires;
        for(var i = 0; i < playerHiresEx.length; i++) {
            this._groupHires.push(playerHiresEx[i]);
        }

        // 佣兵按先品质、后等级、最后id排列
        this._groupHires.sort(function(a, b) {
            var hero1 = JSON.parse(a.hero);
            var hero2 = JSON.parse(b.hero);
            if(hero1.quality < hero2.quality)
                return 1;
            else if(hero1.quality > hero2.quality)
                return -1;
            else {
                if(a.hero_lv < b.hero_lv)
                    return 1;
                else if(a.hero_lv > b.hero_lv)
                    return -1;
                else {
                    if(a.hero_id < b.hero_id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

        var vip_lv = gamePlayer.vip_lv;
        if(vip_lv > 15)
            vip_lv = 15;
        this._hireLimit = 2 + Math.floor(vip_lv/5);

        this.init_bg();
        this.myMercenary();

        var _this = this;
        // 监听点击派出佣兵弹出界面
        EventDispatcher.shared().addListener(EventConst.clickDispatchHires, function(cmd, data) {
            _this.toDispatch();
        }, Delgate.delgate_MercenaryCampView);

        // 监听派出佣兵
        EventDispatcher.shared().addListener(EventConst.dispathcHire, function(cmd, data) {
            EventDispatcher.shared().addListener(SVRCMD.GetPlayerHires, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.GetPlayerHires);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode){
                    return;
                }
                _this._playerHires = data.data.hires;
                _this._dispatch_txt.setString(LANSTR.MercenaryCampView_yipaichu + _this._playerHires.length + "/" + this._hireLimit);
                _this.init_myScroll();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.GetPlayerHires, []);
        }, Delgate.delgate_MercenaryCampView);
    },

    init_bg : function() {
        var bg = this.bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, UiRes.guild_panel_middle, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 + 20, 600, 44, this, 7);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 + 20, this, 30, LANSTR.MercenaryCampView_title, cc.color.YELLOW);

        // 页签
        var table_select = cc.Menu.create();
        for(var i = 0; i < 2; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.hire_tap_up, resPlist.hire_tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = bg.x + bg.width/2 + btn.width - 40;
            btn.y = this.bg.y + this.bg.height/2 - 85 * (i + 1);
            btn.tag = UnionConst.MERCENARY_MY + i;
            NumUnit.initLabelBlack(btn.width - 25, btn.height/2, btn, 24, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
            table_select.addChild(btn);
        }
        table_select.setPosition(0, 0);
        this.addChild(table_select, 0);

        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.hire_tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select % 1000 + 1);
        // 页签上的文字
        this.sprite_select.txt = NumUnit.initLabelBlack(this.sprite_select.width - 25, this.sprite_select.height / 2, this.sprite_select, 24, this.tabName[0], gameColor.gold2, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);
    },

    // 选择页签
    onTableSelect:function(btn) {
        if(this._select == btn.tag)
            return ;
        this._select = btn.tag;
        if(this._select == UnionConst.MERCENARY_MY)
            this.myMercenary();
        else if(this._select == UnionConst.MERCENARY_ALL)
            this.allMercenary();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._select + 1);
        this.sprite_select.txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

///////////////////////////////////////////////// 我的佣兵界面 /////////////////////////////////////////////////////////////////////////////////////////
    myMercenary : function() {
        if(this._sprite) {
            this._sprite.removeFromParent();
            this._sprite = null;
            this._myScrollView = null;
        }
        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        this._dispatch_txt = NumUnit.initLabel(this.bg.x, this.bg.y + this.bg.height/2 - 50, this._sprite, 26, LANSTR.MercenaryCampView_yipaichu + this._playerHires.length + "/" + this._hireLimit);
        NumUnit.initLabel(this.bg.x, this._dispatch_txt.y - 30, this._sprite, 20, LANSTR.MercenaryCampView_intro);

        var explain_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onExplain, this);
        explain_btn.setPosition(this.bg.x - 250, this._dispatch_txt.y);
        NumUnit.initLabelWithStrParser(explain_btn.width/2, explain_btn.height/2, explain_btn, LANSTR.MercenaryCampView_explain, null, null, null, 0, 0, null, null, gameColor.btn_yellow, 3);

        var dispatch_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toDispatch, this);
        dispatch_btn.setPosition(this.bg.x + 250, this._dispatch_txt.y);
        NumUnit.initLabelWithStrParser(dispatch_btn.width/2, dispatch_btn.height/2, dispatch_btn, LANSTR.MercenaryCampView_dispatch, null, null, null, 0, 0, null, null, gameColor.btn_yellow, 3);

        var menu = cc.Menu.create(explain_btn, dispatch_btn);
        menu.setPosition(0, 0);
        this._sprite.addChild(menu);

        this._scroll_W = 690;
        this._scroll_H = 330;
        this.init_myScroll();
    },

    init_myScroll : function() {
        if(this._myScrollView) {
            this._myScrollView.removeFromParent();
            this._myScrollView = null;
        }

        // 按派出时间排序
        this._playerHires.sort(function(obj1, obj2) {
            if(obj1.hire_time > obj2.hire_time)
                return 1;
            else
                return -1;
        })

        var len = this._hireLimit;
        var all_content_height = 150 * len;

        this._myScrollView = ccui.ScrollView.create();
        this._myScrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._myScrollView.setTouchEnabled(true);
        this._myScrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._myScrollView.setInnerContainerSize(cc.size(this._scroll_W, all_content_height));
        this._myScrollView.setPosition(cc.p(this.bg.x - this._scroll_W/2, this.bg.y - 200));
        this._sprite.addChild(this._myScrollView);

        for(var i = 0; i < len; i++)
        {
            var item = new MercenaryCampViewItem(this._playerHires[i]);
            item.x = this._myScrollView.width/2;
            item.y = this._myScrollView.getInnerContainerSize().height - 75 - 150 * i;
            this._myScrollView.addChild(item);
        }
    },

    onExplain : function() {
        var layer = new MercenaryExplainView();
        this.addChild(layer, 3);
    },

    toDispatch : function() {
        if(this._playerHires.length >= this._hireLimit){
            NumUnit.prompts(LANSTR.MercenaryCampViewItem_yidashangxian);
            return;
        }
        cc.log("派出佣兵-弹出选择佣兵界面");
        var layer = new DispatchHiresView(this._playerHires);
        this.addChild(layer, 3);
    },

///////////////////////////////////////////////// 所有佣兵界面 /////////////////////////////////////////////////////////////////////////////////////////
    allMercenary : function() {
        if(this._sprite) {
            this._sprite.removeFromParent();
            this._sprite = null;
            this._allScrollView = null;
        }
        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        NumUnit.initLabel(WINSIZE.width/2, WINSIZE.height/2 + 200, this._sprite, 30, LANSTR.MercenaryCampView_all, gameColor.gold);

        this._scroll_W = 650;
        this._scroll_H = 380;
        this.init_allScroll();
    },

    init_allScroll : function() {
        if(this._allScrollView) {
            this._allScrollView.removeFromParent();
            this._allScrollView = null;
        }

        var itemH = 210;
        var len = this._groupHires.length;
        var all_content_height = itemH * (Math.ceil(len/3));
        if(all_content_height < this._scroll_H)
            all_content_height = this._scroll_H;

        this._allScrollView = ccui.ScrollView.create();
        this._allScrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._allScrollView.setTouchEnabled(true);
        this._allScrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._allScrollView.setInnerContainerSize(cc.size(this._scroll_W, all_content_height));
        this._allScrollView.setPosition(cc.p(this.bg.x - this._scroll_W/2, this.bg.y - 220));
        this._sprite.addChild(this._allScrollView);

        for(var i = 0; i < len; i++)
        {
            var item = new UnionAllHiresItem(this._groupHires[i]);
            var index = i % 3;
            if(index == 0)
                item.x = this._scroll_W / 6;
            else if(index == 1)
                item.x = this._scroll_W / 6 * 3;
            else
                item.x = this._scroll_W / 6 * 5;
            item.y = this._allScrollView.getInnerContainerSize().height - itemH/2 - itemH * parseInt(i/3);
            this._allScrollView.addChild(item);
        }

    },

    onExit : function () {
        this._groupHires = null;
        this._playerHires = null;
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_MercenaryCampView);
        this._super();
    }
});