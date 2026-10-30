/**
 * Created by Administrator on 2014/6/16.
 *
 * "扫荡"界面
 */
var MopupView = BaseLayer.extend({

    _size : null,
    _bg : null,

    _data : null,
    _id : null,
    _difficult : null,
    _count : null,
    _index : null,
    _len : null,
    _itemArr : null,
    _item_H : null,
    _extraRewardTxt : null,
    _extraRewardImg : null,
    _completeTxt : null,

    _scrollView : null,
    _specialType: false,

    ctor : function (id, difficult, count, specialType) {
        this._super();
        this._size = cc.director.getWinSize();

        this._id = id;
        this._count = count;
        this._difficult = difficult;
        this.init_bg();

        var cmd = SVRCMD.Sweep
        var args = [id, this._difficult, this._count]
        this._specialType = specialType
        if (specialType == 1) {
            cmd = SVRCMD.SweepSpecial
        } else
        if (specialType == 2) {
            cmd = SVRCMD.SweepNinja
            args = []
        }

        EventDispatcher.shared().addListener(cmd, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();

            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }
//            this.init_bg();
            this._data = data.data;
            this.init_content(data.data);
            Netty.shared().sendPackage(SVRCMD.SpInfo, []);  // 更新sp
            EventDispatcher.shared().dispatchEvent(EventConst.updateEquip);     // 更新装备、魂魄
            EventDispatcher.shared().dispatchEvent(EventConst.updateBag);       // 更新背包
            EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);  // 每日
        }, this);

        Loading.add();
        Netty.shared().sendPackage(cmd, args);   // 接口参数：关卡id(chapterId), 关卡难度， 扫荡次数
    },

    init_bg : function () {
        this._bg = NumUnit.initScale9Sprite(0, 0, 600, 550, this, 2);
        this._bg.setPosition(this._size.width/2, this._bg.height/2 + 10);
        var mopupTxt = NumUnit.initLabel(this._bg.x, this._bg.height + 25, this, 30, LANSTR.MopupView_saodang, cc.color.YELLOW);
        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 10, this._bg.y + this._bg.height/2 - 10, this, this.onClose);
    },

    init_content : function (data) {

        this._itemArr = [];
        this._itemArr = data.allItems;
        this._len = this._itemArr.length;   // 扫荡次数

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setTouchEnabled(true);
        this._scrollView.setSize(cc.size(600, 520));
        this._scrollView.setPosition(0, 10);
        this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this._bg.addChild(this._scrollView);

        this._item_H = 250;
        var innerWidth = this._scrollView.width;
        var innerHeight = this._len * this._item_H + 180 + 50; // 每次扫荡固定高度 + 额外奖励 + "扫荡完成"
        this._scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

//        for(var i = 0; i < this._len; i++)
//        {
//            var item = new MopupItemView(this._id, i, this._itemArr[i], this);
//            item.x = innerWidth/2;
////            item.y = this._scrollView.getInnerContainerSize().height - item.height/2 - item.height * i;   // 网页用
//            item.y = this._scrollView.getInnerContainerSize().height - 175 - this._item_H * i;   // 手机用
//            this._scrollView.addChild(item);
//        }

        this._index = 0;
        var _this = this;
        _this.scheduleOnce(function(){
            _this.onShowItem();
        }, 0.5);

        if (this._specialType == 2) {
            // Expedition rewards are already granted by chests; no chapter extra item.
            this._completeTxt = NumUnit.initLabel(innerWidth/2, 20, this._scrollView, 30, LANSTR.MopupView_complete, gameColor.gold);
            this._completeTxt.setVisible(false);
        } else if (this._specialType == 1) {
            // 额外奖励
            this._extraRewardTxt = NumUnit.initLabel(innerWidth/2, 200, this._scrollView, 30, LANSTR.MopupView_extrareward, gameColor.gold);
            this._extraRewardTxt.setVisible(false);

            var icon_id = 10020;
            var amount = 2;

            var item = Config.item[icon_id];
            this._extraRewardImg = NumUnit.initImageTwo(100, 110, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this._scrollView);
            NumUnit.initLabel(this._extraRewardImg.width - 20, 15, this._extraRewardImg, 26, amount * this._count, cc.color.WHITE);
            this._extraRewardImg.setVisible(false);

            this._completeTxt = NumUnit.initLabel(innerWidth/2, 20, this._scrollView, 30, LANSTR.MopupView_complete, gameColor.gold);
            this._completeTxt.setVisible(false);
        } else
        {
            // 额外奖励
            this._extraRewardTxt = NumUnit.initLabel(innerWidth/2, 200, this._scrollView, 30, LANSTR.MopupView_extrareward, gameColor.gold);
            this._extraRewardTxt.setVisible(false);

            var icon_id = null;
            var amount = null;
            if(this._difficult == 1) {
                icon_id = 10010;
                amount = 1;
            } else if(this._difficult == 2) {
                icon_id = 10010;
                amount = 2;
            } else {
                icon_id = 10020;
                amount = 1;
            }
            var item = Config.item[icon_id];
            this._extraRewardImg = NumUnit.initImageTwo(100, 110, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this._scrollView);
            NumUnit.initLabel(this._extraRewardImg.width - 20, 15, this._extraRewardImg, 26, amount * this._count, cc.color.WHITE);
            this._extraRewardImg.setVisible(false);

            this._completeTxt = NumUnit.initLabel(innerWidth/2, 20, this._scrollView, 30, LANSTR.MopupView_complete, gameColor.gold);
            this._completeTxt.setVisible(false);
        }

        EventDispatcher.shared().dispatchEvent(EventConst.updateFightGoViewInfro, [this._count, this._specialType]);
    },

    onShowItem : function() {
        var _this = this;
        var backFun = function(){
            if(_this._index >= _this._len){
                if (_this._specialType == 2) {
                    _this._completeTxt.setVisible(true);
                    return;
                }
                _this.scheduleOnce(function(){
                    _this._extraRewardTxt.setVisible(true);
                    _this.scheduleOnce(function(){
                        _this._extraRewardImg.setVisible(true);
                        _this.scheduleOnce(function() {
                            _this._completeTxt.setVisible(true);
                        }, 0.5);
                    }, 0.5);
                }, 2.0);
                return ;
            }
            _this.scheduleOnce(function(){
                _this.onShowItem();
            }, 0.5);
        };

        if (this._index >= this._len) { backFun(); return; }

        if(this._index < this._len)
        {
            var item = new MopupItemView(this._id, this._index, this._itemArr[this._index], backFun, this, this._data);
            item.x = this._scrollView.width/2;
//            item.y = this._scrollView.getInnerContainerSize().height - item.height/2 - item.height * this._index;   // 网页用
            item.y = this._scrollView.getInnerContainerSize().height - 175 - 250 * this._index;   // 手机用
            this._scrollView.addChild(item);
            // 第二个参数时间滚动到整个控件百分之(self.percent，总共是100，值越大就会移动到越下面)的位置
            this._scrollView.scrollToPercentVertical((this._index)*110/this._len, 0.5 * Math.max(1, (this._itemArr[this._index].items || this._itemArr[this._index]).length), true);

            this._index += 1;
        }
    }
});
