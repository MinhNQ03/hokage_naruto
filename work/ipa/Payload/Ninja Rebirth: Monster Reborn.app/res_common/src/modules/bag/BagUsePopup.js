/**
 * Created by Administrator on 2014/6/19.
 *
 * "背包使用"弹窗界面
 */
var BagUsePopupLayer = BaseLayer.extend({

    scroll_W:0,     // 滚动条宽 高
    scroll_H:0,
    _heroH: 136,     // 单个 hero item 的高度
    gap: 10,         // 滚动条各元素间距

    arr_getHeros:null,   // 已得忍者
    scrollView: null,

    _obj : null,

    ctor : function (obj) {
        this._super();

        this._obj = obj;
        this.arr_getHeros = [];
        for(var i in gamePlayer.getHeros) {
            this.arr_getHeros.push(gamePlayer.getHeros[i].getUnzipObj());
        }
        BagLevelUp.amount = 0;

        // 英雄按先品质、后等级、最后id排列
        this.arr_getHeros.sort(function(a, b){
            if(a.quality.quality < b.quality.quality)
                return 1;
            else if(a.quality.quality > b.quality.quality)
                return -1;
            else
            {
                if(a.level < b.level)
                    return 1;
                else if(a.level > b.level)
                    return -1;
                else
                {
                    if(a.config.id < b.config.id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

        this.init_bg();
        this.initNinja();
    },

    init_bg : function () {
        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.ninjia_bg);
        scrollBg.x = WINSIZE.width / 2;
        scrollBg.y = WINSIZE.height / 2 - 30;
        this.addChild(scrollBg, 1);

        this.scroll_W = scrollBg.width - 60;
        this.scroll_H = scrollBg.height - 50;

        NumUnit.initBtnClose(scrollBg.x + scrollBg.width/2 - 10, scrollBg.y + scrollBg.height/2 - 10, this, this.onClose, 1);
    },

    // 按类型显示忍者
    initNinja:function() {
        var get_num = this.arr_getHeros.length;   // 已得忍者数
        var heroH = this._heroH;            // 单个 hero item 的高度
        var all_heroH = (heroH + this.gap) * (Math.ceil(get_num / 2));  // 全部 heroes 的总高度

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        this.scrollView.setPosition(cc.p(this.scrollBg.x - this.scrollBg.width / 2 + 30, this.scrollBg.y - this.scrollBg.height / 2 + 25));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);

        for (var i = 0; i < get_num; i++) {
            var getHero = new BagUseHeroItem(this.arr_getHeros, i, this._obj, this.scrollView);
            if (i % 2 == 0)
                getHero.x = this.scroll_W / 4;
            else
                getHero.x = this.scroll_W / 4 * 3;
            getHero.y = this.scrollView.getInnerContainerSize().height - heroH / 2 - (heroH + this.gap) * parseInt(i / 2); // 从上往下排, 最后一个 pos(0,0)

            this.scrollView.addChild(getHero, 2);
        }

        this.addChild(this.scrollView, 2);
    },

    onExit:function() {
        BagLevelUp.amount = 0;
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_UpgradeView);
        this._super();
    }
});

// 背包经验书使用
var BagLevelUp = {};
BagLevelUp.amount = 0;  // 总使用数量