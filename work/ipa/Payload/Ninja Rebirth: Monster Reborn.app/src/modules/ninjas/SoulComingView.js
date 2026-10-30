/**
 * Created by Administrator on 2014/6/24.
 */

var SoulComingView = BaseLayer.extend({

    _hero:null,
    scrollBg:null,

    ctor: function(hero) {
        this._super();
        this.bgTouch = true;
        this._hero = hero;

        var bg = this.scrollBg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.hun_coming_bg, this);

        NumUnit.initLabel(bg.width / 2, bg.height - 50, bg, 28, hero.config.name, cc.color.RED);
        var soul = gamePlayer.findSoul(hero.id);
        var img_head = NumUnit.initClippingImage(70, 420, "#head_" + hero.config.icon + ".jpg", "#bag_hun_iconlevel_" + soul.quality + ".png", UiRes.hun_mask, bg);
        NumUnit.initImage(20, img_head.height - 20, UiRes.bag_icon_hun, img_head);
        img_head.scaleX = img_head.scaleY = 0.6;
        NumUnit.initLabel(img_head.x + 40, img_head.y, bg, 26, LANSTR.SoulComingView_huodetujing, gameColor.orange,null,0,0,0);

        NumUnit.initImage(bg.width/2, 380, resPlist.hun_coming_line, bg, 1);

        var btn = new cc.MenuItemImage(UiRes.button_big_up, UiRes.button_big_down, this.onClose, this);
        var menu = cc.Menu.create(btn);
        menu.setPosition(bg.width / 2, 50);
        bg.addChild(menu);
        NumUnit.initLabelYellow(btn.width / 2, btn.height / 2, btn, 30, LANSTR.SoulComingView_sure);

        this.initScroll();
    },

    initScroll:function() {
        var soul = gamePlayer.findSoul(this._hero.id);
        var IDs = soul.drop_chapters.split("/");

        if(IDs[0] == 0) {
            NumUnit.initLabel(this.scrollBg.x, this.scrollBg.y + 50, this, 26, LANSTR.SoulComingView_notdrop, gameColor.orange);
            return ;
        }

        var chapters = [];
        for(var i in IDs) {
            if(parseInt(IDs[i]) < 100)
                chapters.push(parseInt(IDs[i]));
            else
                chapters.push(Config.chapter[IDs[i]]);
        }
        var len = chapters.length;
        if(len <= 0)
            return ;

        for(var i in chapters) {
            var item = new ComingItemRender(chapters[i], this);
            item.setPosition(this.scrollBg.width/2, 340 - i*80);
            this.scrollBg.addChild(item);
        }
    },

    onExit : function() {
        if(this.scrollBg)
            cc.eventManager.removeListeners(this.scrollBg);
        this._super();
    }
});