/**
 * Created by Administrator on 2014/12/8.
 *
 * "排行榜"界面
 */
var CrossBossRankView = BaseLayer.extend({

    _tableView:null,
    _ranks:null,        // 所有排名信息
    _len:0,

    _itemH:106,         // 单个 item 的高度
    gap:8,              // 滚动条间距
    scrollBg : null,
    scroll_W : null,
    scroll_H : null,
    tabName :{
    },

    ctor : function(ranks, myDataInfo, rankList) {
        this.tabName = {}
        this._select = myDataInfo.boss_lv
        this._myDataInfo = myDataInfo
        this._rankList = rankList
        this._ranks = ranks
        this._super();
        this.initTab()
    },

    // 初值数据
    updateData: function(ranks)
    {
        if(this.scrollView)
        {
            this.scrollView.removeAllChildren();
        }

        for(var i = 0; i < ranks.length; i++) {
            var rank = ranks[i];
            rank.rank = i+1;
        }

        this._ranks = ranks;


        // 排序
        // this._ranks.sort(function(foe_1,foe_2) {
        //     if(foe_1.rank < foe_2.rank) {
        //         return -1;
        //     } else {
        //         return 1;
        //     }
        // });

        var scale = 0.8
        var scrollBg = this._scrollBg
        this.scroll_W = (scrollBg.width - 40)*scale;
        this.scroll_H = scrollBg.height - 90;

        var len = this._ranks.length;
        if(len <= 0)
            return;

        var all_itemH = (this._itemH + this.gap) * len;      // 全部 items 的总高度
        if(all_itemH < this.scroll_H)
            all_itemH = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setAnchorPoint(cc.p(0.5, 0))
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_itemH));
        this.scrollView.setPosition(this.scrollBg.x, this.scrollBg.y - this.scrollBg.height / 2);
        this.addChild(this.scrollView, 2);

        for(var i = 0; i < len; i++) {
            var item = new CrossBossRankItemRender(this._ranks[i], this._select);
            item.setPosition((this.scroll_W - item.width) / 2, all_itemH - this._itemH - (this._itemH + this.gap) * i);
            this.scrollView.addChild(item);
        }
    },

    // 自己数据
    initLayer: function()
    {
        var scale = 0.8
        this.bgScale = scale
        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.shop_mainpanel);
        scrollBg.x = WINSIZE.width / 2 + 40;
        scrollBg.y = WINSIZE.height / 2 - 20;
        this.addChild(scrollBg, 2);
        scrollBg.scaleX = scale
        scrollBg.scaleY = 1.05
        this._scrollBg = scrollBg

        NumUnit.initImage(scrollBg.width / 2, scrollBg.height - 27, resPlist.pvp_rank_title, scrollBg);
        NumUnit.initBtnClose(scrollBg.x + scrollBg.width *scale / 2 - 10, scrollBg.y + scrollBg.height / 2 - 10, this, this.onClose, 3);

        var x = this.scrollBg.x - this.scrollBg.width/2 * this.bgScale - 60;
        var myInfoNode = cc.Node.create();
        this.addChild(myInfoNode, 2)
        myInfoNode.setPosition(x, this.scrollBg.width/2 + 65)

        var level = NumUnit.initLabel(180, 3, myInfoNode, 28, "Lv:" + this._myDataInfo.min_lv + "~" + this._myDataInfo.max_lv, null, null, 0,0,0);
        var txt_rank_my = NumUnit.initImage(400, 2, resPlist.txt_rank_my, myInfoNode, 2, 0);       // 我的排名
        this._txt_rank_my = NumUnit.initLabelBMF(txt_rank_my.x + 97, txt_rank_my.y+10, myInfoNode, 16, this._myDataInfo.rank || "9999", font.font_rank_fnt, 0);

        this.updateData(this._ranks)
    },

    // 页签
    initTab:function() {

        var scroll_W = 154
        var itemH = 74
        var scroll_H = this.scrollBg.height - 50;

        var len = this._rankList.length;
        if(len <= 0)
            return;

        var all_itemH = (itemH + this.gap) * this._rankList.length;      // 全部 items 的总高度
        if(all_itemH < scroll_H)
            all_itemH = scroll_H;

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0.5, 0))
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_itemH));
        var x = this.scrollBg.x - this.scrollBg.width/2 * this.bgScale - 35;
        scrollView.setPosition(x, this.scrollBg.y - this.scrollBg.height / 2);
        this.addChild(scrollView, 1);

        var offy = 0
        for(var n = 0; n < this._rankList.length; n++)
        {
            var data = this._rankList[n]
            var tag = data.lv
            var btn = NumUnit.initButtonUI(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.scaleX = -1;
            btn.x = btn.getContentSize().width / 2
            btn.y = all_itemH  - itemH / 2 - (itemH + this.gap) * n
            btn.tag = tag;

            this.tabName[tag] = data.min_lv + "~" + data.max_lv

            var txt = NumUnit.initLabelBlack(btn.x - 5, btn.y, scrollView, Cache.languageConfig.ShopNinja_labelSize, this.tabName[btn.tag], null, null, 110);       // 页签上的文字
            txt.setLocalZOrder(4);

            if(this._select == tag)
            {
                this.addSelectImge(scrollView, btn);

                offy = (itemH + this.gap) * (this._rankList.length - 1 - n)
                offy = offy > (all_itemH - scroll_H) ? all_itemH - scroll_H : offy
            }

            scrollView.addChild(btn);
        }

        var onUpdate = function()
        {

            scrollView.getInnerContainer().setPosition(0, -offy)
        }

        this.scheduleOnce(onUpdate, 0.1);
    },

    addSelectImge: function(node, btn)
    {
        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.scaleX = -1
        this.sprite_select.setPosition(btn.getPosition())

        // 页签上的文字
        this.selectedLabel = NumUnit.initLabelBlack(this.sprite_select.x-Cache.languageConfig.ShopNinja_labelDx+10, this.sprite_select.y, node, Cache.languageConfig.ShopNinja_labelSize, this.tabName[this._select], gameColor.gold2, null, 110);
        node.addChild(this.sprite_select, 5);
        this.selectedLabel.setLocalZOrder(6);
    },

    // 选择页签
    onTableSelect:function(btn) {
        if(this._select == btn.tag)
            return ;
        this._select = btn.tag;

        this.sprite_select.setPosition(btn.getPosition())
        this.selectedLabel.setPosition(this.sprite_select.x-Cache.languageConfig.ShopNinja_labelDx+10, this.sprite_select.y)
        this.selectedLabel.setString(this.tabName[this._select])

        // 重新创建页面
        EventDispatcher.shared().addListener(SVRCMD.CrossBossRank, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossBossRank);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            this.updateData(data.data.ranks);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossBossRank, [this._select]);
    },

    onExit : function() {
        this._ranks = null;
        this._super();
    }
});
