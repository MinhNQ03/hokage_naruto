/**
 * Created by Administrator on 2014/10/8.
 *
 * "派出佣兵-弹出选择佣兵界面"
 */
var DispatchHiresView = BaseLayer.extend({

    _playerHires : null,
    _bg : null,
    _headH:120,     // 单个头像高度
    gap:10,         // 间距
    scroll_W:0,     // 滚动条宽 高
    scroll_H:0,
    _heroArr : null,

    ctor : function(playerHires) {
        this._super();
        this.bgTouch = true;

        this._playerHires = playerHires;
        this._heroArr = [];
        this.init_bg();

        EventDispatcher.shared().addListener(SVRCMD.GetAllHeroStatus, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetAllHeroStatus);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var heros = data.data.heros;
            for(var i in heros) {
                for(var j in gamePlayer.getHeros) {
                    if(heros[i].hero_id == gamePlayer.getHeros[j].id) {
                        gamePlayer.getHeros[j].idle = heros[i].status;
                        break ;
                    }
                }
            }
            this.initScroll();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetAllHeroStatus, []);
    },

    init_bg : function() {
        var sprite = NumUnit.initScale9Sprite(0,0, 680, 500, null, 4);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        this.scroll_W = bg.width - 20;
        this.scroll_H = bg.height - 80;
    },

    initScroll : function() {
        // 排除已派出的英雄
        for(var i in gamePlayer.getHeros) {
            if(gamePlayer.getHeros[i].idle != Hero.CAMP_STATUS) {
                this._heroArr.push(gamePlayer.getHeros[i]);
            }
        }

        var len = this._heroArr.length;
        var all_heroH = (this._headH + this.gap) * Math.ceil(len/5);      // 全部 head 的总高度
        if(all_heroH < this.scroll_H)
            all_heroH = this.scroll_H;

        // T182: sắp theo LỰC CHIẾN giảm dần; ninja dưới ngưỡng (HIRE_MIN_POWER từ server) vẽ xám "Quá yếu"
        for(var pi = 0; pi < this._heroArr.length; pi++) {
            var ph = this._heroArr[pi];
            ph._hirePower = ph.getPower ? ph.getPower() : 0;
        }
        this._heroArr.sort(function(a, b) {
            if(a._hirePower != b._hirePower)
                return b._hirePower - a._hirePower;
            return b.config.id - a.config.id;
        });
        var minPower = window.HIRE_MIN_POWER || 0;

        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        scrollView.setPosition(cc.p(this._bg.x - this._bg.width / 2 + 10, this._bg.y - this._bg.height / 2 + 20));
        this.addChild(scrollView, 2);

        for(var i in this._heroArr) {
            var icon = Hero.getHeroAwakenIconId(this._heroArr[i]);
            //var icon = this._heroArr[i].config.icon;
            var id = this._heroArr[i].config.id;
            var quality = this._heroArr[i].quality.quality;
            var level = this._heroArr[i].level;

            var img = NumUnit.initImage(this.scroll_W * (i%5*3 + 2) / 16, all_heroH - this._headH / 2 - (this._headH + this.gap) * Math.floor(i/5), "#head_" + icon + ".jpg", scrollView);
            var head = NumUnit.initButtonUI("#head_quality_" + quality + ".png", "#head_quality_" + quality + ".png", this.onSelect, this);
            head.setPosition(img.x, img.y);
            head.tag = id; // id 存入 tag
            var icon_lv = NumUnit.initImage(img.x - img.width/2 + 10, img.y - img.height/2 + 10, UiRes.team_level, scrollView, 2);
            var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, level);

            if(this._heroArr[i].idle == Hero.MINING_STATUS) {   // 据点  防守中
                var grey = cc.Sprite.create();
                grey.setTextureRect(cc.rect(0, 0, 100, 100));
                grey.setColor(cc.color(0, 0, 0, 0));
                grey.setAnchorPoint(cc.p(0.5, 0.5));
                grey.setPosition(img.x, img.y);
                scrollView.addChild(grey);
                grey.setOpacity(100);

                var txt = NumUnit.initLabel(img.x, img.y + img.height/2 - 20, scrollView, 24, LANSTR.MercenaryCampViewItem_kaicaizhong, cc.color.RED);
                txt.setLocalZOrder(2);

                head.setTouchEnabled(false);
            }

            var pw = NumUnit.initLabel(img.x, img.y - img.height/2 - 8, scrollView, 18, "LC " + this._heroArr[i]._hirePower, cc.color.YELLOW);
            pw.setLocalZOrder(3);
            if(minPower > 0 && this._heroArr[i]._hirePower < minPower && this._heroArr[i].idle != Hero.MINING_STATUS) {   // T182: quá yếu
                var greyW = cc.Sprite.create();
                greyW.setTextureRect(cc.rect(0, 0, 100, 100));
                greyW.setColor(cc.color(0, 0, 0, 0));
                greyW.setAnchorPoint(cc.p(0.5, 0.5));
                greyW.setPosition(img.x, img.y);
                scrollView.addChild(greyW);
                greyW.setOpacity(100);
                var txtW = NumUnit.initLabel(img.x, img.y + img.height/2 - 20, scrollView, 24, "Quá yếu", cc.color.RED);
                txtW.setLocalZOrder(2);
                head.setTouchEnabled(false);
            }

            scrollView.addChild(head, 1);
        }
    },

    onSelect : function(targe) {
        var _this = this;
        NumUnit.confirm(LANSTR.MercenaryCampViewItem_isSure, function() {
            EventDispatcher.shared().addListener(SVRCMD.SetHire, function (cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.SetHire);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }
                cc.log("设置佣兵成功");
                EventDispatcher.shared().dispatchEvent(EventConst.dispathcHire, []);
                _this.onClose();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.SetHire, [parseInt(targe.tag)]);
        });
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
})