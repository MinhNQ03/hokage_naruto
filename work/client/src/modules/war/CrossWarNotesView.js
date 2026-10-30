/**
 * Created by Administrator on 2014/12/9.
 *
 * "每场对战记录组"界面
 */
var CrossWarNotesView = BaseLayer.extend({

    _bg : null,
    _data : null,

    ctor : function(data) {
        this._super();
        this._data = data;

    },

    addRes:function() {
        this._super(res_pk);
    },

    initLayer : function(){
        this.init_bg();
    },


    init_bg : function () {
        var bg = this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 940, 600, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var atk_arr = [];
        var win_arr = [];
        var def_arr = [];
        var teamNumMax = 5
        var  winList = this._data.is_atk_win.split(",")
        for(var n = 0; n < teamNumMax; n++)
        {
            var index = n + 1
            if(winList[n])
            {
                if(this._data["atk_heros"+index] != "")
                {
                    var atk_hero = JSON.parse(this._data["atk_heros"+index]);
                    atk_arr.push(atk_hero);
                }

                if(this._data["def_heros"+index] != "")
                {
                    var def_hero = JSON.parse(this._data["def_heros"+index]);
                    def_arr.push(def_hero); 
                }

                if(this._data["def_heros"+index] != "")
                {
                    win_arr.push(winList[n])
                }
 
            }
        }


        var scroll_W = this._bg.width - 20
        var itemH = 220
        var scroll_H = this._bg.height - 20;
        var tabgap = 5

        var all_itemH = (itemH + tabgap) * win_arr.length- tabgap  // 全部 items 的总高度

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0.5, 0.5))
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_itemH));
        scrollView.setPosition(this._bg.width/2, this._bg.height/2);
        this._bg.addChild(scrollView);

        var x = scroll_W / 2
        var posy = all_itemH 

        for(var i = 0; i < win_arr.length; i++)
        {
            var item = new CrossWarNotesViewItem(i, this._data, atk_arr[i], def_arr[i], win_arr[i]);
            item.x = x
            item.y = posy 
            posy = posy - tabgap - itemH
            scrollView.getInnerContainer().addChild(item)
        }

    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});