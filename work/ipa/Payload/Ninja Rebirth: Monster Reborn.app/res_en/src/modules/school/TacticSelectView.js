/**
 * Created by YanNX on 2015/4/16.
 */

var TacticSelectView = BaseLayer.extend({

    _bg:null,
    _gap:null,
    _data:null,
    _itemH:null,     // 单个头像高度114 + 魂魄数字高度24
    _scroll_W:null,     // 滚动条宽 高
    _scroll_H:null,
    _scrollView:null,
    _tabController:null,  //选项卡控制器
    _itemRendersArr:null,
    _curSelectTactic:null,

    _upPageBtn : null,      // 上一页按钮
    _downPageBtn : null,    // 下一页按钮
    _totalPage : null,      // 总页数
    _currentPage : null,    // 当前页数
    _totalData : null,      // 秘籍总数据
    _curData : null,        // 当前页秘籍数据
    _pageTxt : null,        // 页码

    ctor: function (data) {
        this._gap = 10;
        this._itemH = 130;
        this._data = data;

        this._currentPage = 1;
        this._totalPage = Math.ceil(this._data.length / 20);
        if(this._totalPage < 1)
            this._totalPage = 1;
        this._totalData = [];
        var arr;
        for(var j = 0; j < this._totalPage; j++) {
            arr= [];
            var len = 20;
            if(j == (this._totalPage -1)) {
                len = this._data.length - 20*(this._totalPage -1);
            }
            for(var i = 0; i < len; i++) {
                arr.push(this._data[j*20+i]);
            }
            this._totalData.push(arr);
        }
        this._curData = this._totalData[(this._currentPage-1)];

        this._super();
    },

    addRes:function() {
        this._super(res_schoolreward);
    },

    initLayer : function() {
        this._super();

        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 20, SchoolRewardRes.school_select_bg, this);
        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 10, this._bg.y + this._bg.height/2 - 10, this, this.onClose);
        var title_img = NumUnit.initImage(this._bg.x, this._bg.y + this._bg.height/2 - 40, SchoolRewardRes.school_tactic_title, this);

        this._item_bg = NumUnit.initScale9Sprite(this._bg.x, this._bg.y + 15, 480, 340, this, 16);

        // 确定按钮
        var finish_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down,  this.onTacticEquip, this);
        finish_btn.setPosition(this._bg.x + 130, this._bg.y - this._bg.height/2 + 50);
        NumUnit.initLabelYellow(finish_btn.width/2, finish_btn.height/2, finish_btn, 24, LANSTR.confirm);
        // 卸下按钮
        var discharge_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onDischargeTactic, this);
        discharge_btn.setPosition(this._bg.x - 130, finish_btn.y);
        NumUnit.initLabelYellow(discharge_btn.width/2, discharge_btn.height/2, discharge_btn, 24, LANSTR.TacticSelectView_discharge);
        // 上一页
        this._upPageBtn = new cc.MenuItemImage(SchoolRes.school_btn_Left, SchoolRes.school_btn_Left_down, this.onUpPage, this);
        this._upPageBtn.setPosition(this._bg.x - 280, this._bg.y);
        this._upPageBtn.setVisible(false);
        // 下一页
        this._downPageBtn = new cc.MenuItemImage(SchoolRes.school_btn_Left, SchoolRes.school_btn_Left_down, this.onDownPage, this);
        this._downPageBtn.setPosition(this._bg.x + 280, this._upPageBtn.y);
        this._downPageBtn.setScaleX(-1);
        this._downPageBtn.setVisible(false);

        var menu = cc.Menu.create(finish_btn, discharge_btn, this._upPageBtn, this._downPageBtn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        // 页码
        this._pageTxt = NumUnit.initLabel(this._bg.x, finish_btn.y, this, 24, "", null, null, 0, 0);

        //滚动条
        this._scroll_W = 520;
        this._scroll_H = 340;
        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setAnchorPoint(cc.p(0.5, 0.5));
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setPosition(this._item_bg.x, this._item_bg.y);
        this.addChild(this._scrollView, 2);
        //选项卡控制器
        this._tabController = new TabController();
        this.addChild(this._tabController);

        this.setData(this._curData);

        EventDispatcher.shared().addListener(EventConst.TacticEquipSelect, this.tacticEquipSelect, this);
    },

    setData: function (data) {
        if(!data) return;

        if(this._totalPage > 1){
            if(this._currentPage == 1) {
                this._upPageBtn.setVisible(false);
                this._downPageBtn.setVisible(true);
            } else if(this._currentPage == this._totalPage) {
                this._upPageBtn.setVisible(true);
                this._downPageBtn.setVisible(false);
            } else {
                this._upPageBtn.setVisible(true);
                this._downPageBtn.setVisible(true);
            }
        }

        this._pageTxt.setString(this._currentPage + "/" + this._totalPage);

        this._itemRendersArr = [];
        this._scrollView.removeAllChildren();
        if(!data.length){
            NumUnit.initLabel(this._item_bg.x, this._item_bg.y, this, 22, LANSTR.TacticSelectView_noTacticCanEquip);
        }
        var all_itemH = (this._itemH + this._gap) * Math.ceil(data.length/4);
        if(all_itemH < this._scroll_H)
            all_itemH = this._scroll_H;
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_itemH));

        for(var i =0;i < data.length;i++){
            var tactic = new TacticItemRender(data[i]);
            tactic.index = i;
            this._itemRendersArr.push(tactic);
            tactic.setAnchorPoint(cc.p(0.5, 0.5));
            tactic.setPosition(this._scroll_W * (i%4*3 + 2) / 13, all_itemH - 50 - (this._itemH + this._gap) * Math.floor(i/4));
            this._scrollView.addChild(tactic);
        }

        this._tabController.setProvider(this._itemRendersArr);
    },

    /**
     * 秘籍装备选中
     */
    tacticEquipSelect: function (event, data) {
        this._curSelectTactic = data;
    },

    /**
     * 装备秘籍
     */
    onTacticEquip: function () {
        if(!this._curSelectTactic) {
            this.onClose();
            return;
        }
        EventDispatcher.shared().dispatchEvent(EventConst.TacticEquip, this._curSelectTactic);
        this.onClose();
    },

    /**
     * 卸下秘籍
     */
    onDischargeTactic: function () {
        EventDispatcher.shared().dispatchEvent(EventConst.TacticDischarge);
        this.onClose();
    },

    /**
     * 上一页
     */
    onUpPage : function () {
        this._currentPage--;
        this._curData = this._totalData[(this._currentPage-1)];
        this.setData(this._curData);
    },

    /**
     * 下一页
     */
    onDownPage : function () {
        this._currentPage++;
        this._curData = this._totalData[(this._currentPage-1)];
        this.setData(this._curData);
    },

    onExit: function () {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }

});