/**
 * Created by Administrator on 2014/7/10.
 */
ccui.Layout.extend = cc.Class.extend;

var ExpeditionEmbattleHeroItem = ccui.Layout.extend({

    _hero : null,
    _choosedImg : null,
    _grey : null,
    _die_txt : null,
    _hpBg : null,
    _powerBg : null,
    _hpImg : null,
    _powerImg : null,

    ctor : function (hero) {
        this._super();

        this._hero = hero;
        this.anchorX = this.anchorY = 0.5;

        var icon_id = Hero.getHeroAwakenIconId(this._hero.hero);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", function() {
            if(this._hero.getHp() <= 0)
                return;
            cc.log(this._hero.hero.config.name);
            this.onClickFrame();
        }, this);

        // J435 (web): ảnh đầu thức tỉnh tải chậm lần đầu ⇒ nút rộng/cao 0 ⇒ ô bị đẩy lên nửa ô, thanh máu lệch. Cỡ ô cố định.
        var cw = itemBg.width >= 1 ? itemBg.width : 100, ch = itemBg.height >= 1 ? itemBg.height : 100;
        this.setSize(cc.size(cw, ch));
        itemBg.setPosition(cw/2, ch/2);
        this.addChild(itemBg);

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._hero.hero.level);
        icon_lv.scale = 0.8;

        var kuangImg = NumUnit.initImage(itemBg.x, itemBg.y, "#head_quality_" + this._hero.hero.quality.quality + ".png", this);

        // 血条
        this._hpBg = NumUnit.initImage(this.width/2, this.height - 10, ExpeditionRes.bar_panel_80x10, this);
        this._hpImg = cc.ProgressTimer.create(cc.Sprite.create(ExpeditionRes.bar_green_80x10));
        this._hpImg.setType(cc.ProgressTimer.TYPE_BAR);
        this._hpImg.x = this._hpBg.x;
        this._hpImg.y = this._hpBg.y;
        this._hpImg.midPoint = cc.p(0, 0.5);
        this._hpImg.barChangeRate = cc.p(1, 0);
        this._hpImg.setPercentage(0);
        this.addNode(this._hpImg);
        var hp_percent = this._hero.getHp() / this._hero.getMaxHp() * 100;
        this._hpImg.setPercentage(hp_percent);

        // 能量条
        this._powerBg = NumUnit.initImage(this.width/2, this.height - 20, ExpeditionRes.bar_panel_80x10, this);
        this._powerImg = cc.ProgressTimer.create(cc.Sprite.create(ExpeditionRes.bar_yellow_80x10));
        this._powerImg.setType(cc.ProgressTimer.TYPE_BAR);
        this._powerImg.x = this._powerBg.x;
        this._powerImg.y = this._powerBg.y;
        this._powerImg.midPoint = cc.p(0, 0.5);
        this._powerImg.barChangeRate = cc.p(1, 0);
        this._powerImg.setPercentage(0);
        this.addNode(this._powerImg);
        var power_percent = this._hero.getPower() / this._hero.getMaxPower() * 100;
        this._powerImg.setPercentage(power_percent);

        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 114, 114));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0, 0));
        this._grey.setPosition(-8, -8);
        this.addNode(this._grey, 2);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        this._choosedImg = NumUnit.initImage(this.width - 20, this.height/2 - 20, MapRes.icon_choosed, this);
        this._choosedImg.setVisible(false);

        this._die_txt = NumUnit.initLabel(this.width/2, this.height - 20, this, 26, LANSTR.ExpeditionEmbattleHeroItem_die, cc.color.RED);
        this._die_txt.setVisible(false);

        // 读取本地信息时判断
//        if(army) {
//            for(var i in army) {
//                if(this._hero.hero.config.id == army[i].hero.config.id) {
//                    this._hero.hero.ischoosed = true;
//                    this._grey.setVisible(true);
//                    this._choosedImg.setVisible(true);
//                }
//            }
//        }

        // 切换页签时判断
        if(this._hero.hero.ischoosed)
        {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        }

        // 判断是否阵亡
        if(this._hero.getHp() <= 0)
        {
            this._grey.setVisible(true);
            this._die_txt.setVisible(true);
            this._choosedImg.setVisible(false);
            this._hero.hero.ischoosed = false;
        }

        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, function(cmd, data) {
            this.updateItemStatus();
        }, this);
    },

    onClickFrame : function () {
        EventDispatcher.shared().dispatchEvent(EventConst.expeditionChooseHero, [this._hero]);
    },

    updateItemStatus : function () {
        if(this._hero.hero.ischoosed) {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        } else {
            this._grey.setVisible(false);
            this._choosedImg.setVisible(false);
        }

        // 判断是否阵亡
        if(this._hero.getHp() <= 0) {
            this._grey.setVisible(true);
            this._die_txt.setVisible(true);
        }
    },

    onExit : function () {
        EventDispatcher.shared().removeListenerByDelgate(this, EventConst.updateHeroChoosedStatus);
        this._super();
    }
});
