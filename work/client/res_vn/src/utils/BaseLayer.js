/**
 * Created by Administrator on 2014/5/20.
 */

var BaseLayer = cc.Layer.extend({

    bgTouch: false,  // 点击背景是否关闭界面
    onEase: true,    // 是否要缓动
    _resPngs: null,
    _resPlist: null,
    _winsizie: null,
    _bgLayer: null,

    ctor: function() {
        this._super();
        this._resPngs = [];
        this._resPlist = [];
        this._winsizie = cc.director.getWinSize();
        this.setContentSize(this._winsizie);
        this.addMark();
        this.addRes();
        //SoundManager.playEffect(res.viewOpenBgm);
    },

    // 遮罩 屏蔽下层点击
    addMark: function() {
        //var bgLayer = cc.LayerColor.create(cc.color(0,0,0,150), WINSIZE.width, WINSIZE.height);
        var bgLayer = this._bgLayer = cc.LayerColor.create(cc.color(0, 0, 0, 150), this._winsizie.width * 1.5, this._winsizie.height * 1.5);
        bgLayer.setPosition(-this._winsizie.width / 4, -this._winsizie.height / 4);
        this.addChild(bgLayer, -2);
        var self = this;
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function() {
                return true;
            },
            onTouchEnded: function() {
                if (self.bgTouch)
                {
                    self.onClose();
                }
            }
        }), bgLayer);
    },

    // 加载资源
    addRes: function(resources) {
        if (!resources || resources.length <= 0)
        {
            this.initLayer();
            return;
        }
        var _this = this;
        Loading.add();
        cc.loader.load(resources, function() {
            for (var i in resources)
            {
                if (resources[i].indexOf(".png") >= 0)
                {
                    _this._resPngs.push(resources[i]);
                } else
                {
                    _this._resPlist.push(resources[i]);
                    cc.spriteFrameCache.addSpriteFrames(resources[i]);
                }
            }
            Loading.remove();
            _this.initLayer();
        });
    },

    initLayer: function() {
        //        if(this.onEase)
        //            this.showEase();
    },

    //    addScroll:function() {
    //
    //    },

    showEase: function() {
        this.scaleX = this.scaleY = 0.7;
        var scale = cc.ScaleTo.create(0.3, 1);
        var ease = cc.EaseBackOut.create(scale);
        var callFun = cc.CallFunc.create(this.addScroll, this);
        this.runAction(cc.Sequence.create(ease, callFun));
    },

    // 设置灰背景
    setFade: function(opa) {
        this._bgLayer.opacity = opa;
    },

    onClose: function() {
        this.removeFromParent(true);
        //SoundManager.playEffect(res.viewCloseBgm);
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        var children = this.getChildren();
        for (var i in children)
        {
            EventDispatcher.shared().removeListenerByDelgate(children[i]);
        }

        for (var k in this._resPlist)
        {
            cc.spriteFrameCache.removeSpriteFramesFromFile(this._resPlist[k]);
            cc.loader.release(this._resPlist[k]);
        }
        for (var j in this._resPngs)
        {
            cc.textureCache.removeTextureForKey(this._resPngs[j]);
            cc.loader.release(this._resPngs[j]);
        }
        //cc.textureCache.dumpCachedTextureInfo();
        if (this._bgLayer)
            cc.eventManager.removeListeners(this._bgLayer);
        this._super();
    }
});
