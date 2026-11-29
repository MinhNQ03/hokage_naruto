/**
 * Created by Administrator on 2014/12/9.
 */

ccui.Layout.extend = cc.Class.extend;

var CrossBossSetHeroItem = ccui.Layout.extend({

    _hero: null,
    _choosedImg: null,
    _grey: null,

    ctor: function(hero) {
        this._super();

        this._hero = hero;


        this.anchorX = this.anchorY = 0.5;

        var icon_id = Hero.getHeroAwakenIconId(this._hero);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", function() {
            cc.log(this._hero.config.name);
            this.onClickFrame();
        }, this);

        // J435 (web): đầu skin tải ảnh bất đồng bộ ⇒ lần đầu nút cỡ 0 ⇒ ô lệch nửa ô. Cỡ ô cố định 100.
        var cw = itemBg.width >= 1 ? itemBg.width : 100, ch = itemBg.height >= 1 ? itemBg.height : 100;
        this.setSize(cc.size(cw, ch));
        itemBg.setPosition(cw / 2, ch / 2);
        this.addChild(itemBg);

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, this._hero.level);
        icon_lv.scale = 0.8;

        var kuangImg = NumUnit.initImage(itemBg.x, itemBg.y, "#head_quality_" + this._hero.quality.quality + ".png", this);

        var beast = 0
        for (id in this._hero.beasts)
        {
            ++beast;
        }

        if(this._hero.bagate_level && this._hero.bagate_level> 0){
            NumUnit.initImage(kuangImg.width-15, kuangImg.height-15, NumUnit.getBamenSprite(this._hero.bagate_level), kuangImg);
        }
        else{
            NumUnit.initLabelYellow(kuangImg.width - 5, kuangImg.height - 5, kuangImg, 26, Tails.TAILS_NUM[beast], null, null, 0, 0, 1, 1);
        }



        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 114, 114));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0, 0));
        this._grey.setPosition(-8, -8);
        this.addNode(this._grey, 2);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);


        this._choosedImg = NumUnit.initImage(this.width - 20, this.height / 2 - 20, MapRes.icon_choosed, this);
        this._choosedImg.setVisible(false);

        if (this._hero.ischoosed)
        {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        }

        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, function(cmd, data) {
            this.updateItemStatus(data);
        }, this);
    },

    onClickFrame: function() {
        EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._hero]);
    },

    updateItemStatus: function(data) {
        var index = data[0];
        var obj = data[1];
        if(obj.id != this._hero.id) return
        //this._hero = obj;

        if (obj.ischoosed)
        {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        }
        else
        {
            this._grey.setVisible(false);
            this._choosedImg.setVisible(false);
        }
    },

    onExit: function() {
        EventDispatcher.shared().removeListener(EventConst.updateHeroChoosedStatus);
        this._super();
    }
});
