/**
 * Created by chen36 on 2015/4/15.
 *
 * "秘籍合成-选择升级秘籍界面"
 */
var CompoundSelectTacticView = BaseLayer.extend({

    _tactic_arr : null,
    _bg:null,
    _item_bg : null,
    _itemH:140,     // 单个头像高度114 + 魂魄数字高度24
    gap:10,         // 间距
    scroll_W:0,     // 滚动条宽 高
    scroll_H:0,
    _scrollView : null,

    _upPageBtn : null,      // 上一页按钮
    _downPageBtn : null,    // 下一页按钮
    _totalPage : null,      // 总页数
    _currentPage : null,    // 当前页数
    _totalData : null,      // 秘籍总数据
    _curData : null,        // 当前页秘籍数据
    _pageTxt : null,        // 页码

    ctor : function (data) {

        this._tactic_arr = [];
        var tactics = Tactic.getAllTactics()
        var expScrollIds = [30104, 30105, 30106, 30107];
        for(var i in tactics) {
            if(data.id != tactics[i].id && expScrollIds.indexOf(tactics[i].equipId) === -1)
                this._tactic_arr.push(tactics[i]);
        }
        Tactic.onSortTactics(this._tactic_arr);

        this._currentPage = 1;
        this._totalPage = Math.ceil(this._tactic_arr.length / 20);
        this._totalData = [];
        var arr;
        for(var j = 0; j < this._totalPage; j++) {
            arr= [];
            var len = 20;
            if(j == (this._totalPage -1)) {
                len = this._tactic_arr.length - 20*(this._totalPage -1);
            }
            for(var i = 0; i < len; i++) {
                arr.push(this._tactic_arr[j*20+i]);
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

        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, SchoolRewardRes.school_select_bg, this);
        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 10, this._bg.y + this._bg.height/2 - 10, this, this.onClose);

        this._item_bg = NumUnit.initScale9Sprite(this._bg.x, this._bg.y, 500, 400, this, 16);

        this.scroll_W = this._bg.width - 150;
        this.scroll_H = this._bg.height - 120;

        NumUnit.initLabel(this._bg.width / 2, this._bg.height - 35, this._bg, 28, LANSTR.SchoolSelectTacticView_xuanzemiji);

        // 上一页
        this._upPageBtn = new cc.MenuItemImage(SchoolRes.school_btn_Left, SchoolRes.school_btn_Left_down, this.onUpPage, this);
        this._upPageBtn.setPosition(this._bg.x - 285, this._bg.y);
        this._upPageBtn.setVisible(false);
        // 下一页
        this._downPageBtn = new cc.MenuItemImage(SchoolRes.school_btn_Left, SchoolRes.school_btn_Left_down, this.onDownPage, this);
        this._downPageBtn.setPosition(this._bg.x + 285, this._upPageBtn.y);
        this._downPageBtn.setScaleX(-1);
        this._downPageBtn.setVisible(false);

        var menu = cc.Menu.create(this._upPageBtn, this._downPageBtn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        // 页码
        this._pageTxt = NumUnit.initLabel(this._bg.x, this._bg.y - this._bg.height/2 + 30, this, 24, "", null, null, 0, 0);

        this.initScroll();
    },

    initScroll : function () {

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        this._scrollView.setPosition(this._bg.x - this._bg.width / 2 + 75, this._bg.y - this._bg.height / 2 + 60);
        this.addChild(this._scrollView, 2);

        this.setData();
    },

    setData: function () {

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

        this._scrollView.removeAllChildren();
        var len = this._curData.length;
        if(len <= 0)
            return ;

        var all_itemH = (this._itemH + this.gap) * Math.ceil(len/4);
        if(all_itemH < this.scroll_H)
            all_itemH = this.scroll_H;
        this._scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_itemH));

        for(var i in this._curData) {
            var img = NumUnit.initButtonUI("#equip_" + this._curData[i].equipData.id + ".jpg", "#equip_" + this._curData[i].equipData.id + ".jpg", this.onSelect, this);
            img.setPosition(this.scroll_W * (i%4*3 + 2) / 13, all_itemH - 57 - (this._itemH + this.gap) * Math.floor(i/4));
            img.tag = this._curData[i].id; // icon 存入 tag
            this._scrollView.addChild(img);
            NumUnit.initImage(img.x, img.y, "#item_frame_" + this._curData[i].equipData.quality + ".png", this._scrollView, 1);
            var hero_name = "";
            for(var u in gamePlayer.getHeros) {
                if(this._curData[i].heroId == gamePlayer.getHeros[u].config.id)
                    hero_name = gamePlayer.getHeros[u].config.name;
            }
            var heroNameTxt = NumUnit.initLabelBlack(img.x, img.y + img.height/2 - 15, null, 20, hero_name);
            this._scrollView.addChild(heroNameTxt, 1);
            var lvTxt = NumUnit.initLabelBlack(img.x - img.width/2 + 5, img.y - img.height/2 + 10, null, 25, "Lv" + this._curData[i].level, null, null, 0, 0, 0);
            this._scrollView.addChild(lvTxt, 2);
            var txt = NumUnit.initLabel(img.x, img.y - 52, this._scrollView, Cache.languageConfig.SchoolView_select_item2, this._curData[i].equipData.name, null, null, 100, 0, 0.5, 1);
            txt.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        }
    },

    onSelect : function (targe) {
        var selectTactic = null;
        for(var i in this._curData) {
            if(targe.tag == this._curData[i].id) {
                selectTactic = this._curData[i];
                break;
            }
        }
        if(!selectTactic)
            return;
        EventDispatcher.shared().dispatchEvent(EventConst.chooseTactic, selectTactic);
        this.onClose();
    },

    /**
     * 上一页
     */
    onUpPage : function () {
        this._currentPage--;
        this._curData = this._totalData[(this._currentPage-1)];
        this.setData();
    },

    /**
     * 下一页
     */
    onDownPage : function () {
        this._currentPage++;
        this._curData = this._totalData[(this._currentPage-1)];
        this.setData();
    },

    onExit:function (){
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});