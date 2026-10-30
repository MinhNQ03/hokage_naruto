/**
 * Created by Administrator on 2014/9/10.
 */
ccui.Layout.extend = cc.Class.extend;

var FightEndDefenceDataItem = ccui.Layout.extend({

    _obj : null,
    _maxdmgTotal : null,
    _txt : null,
    _dmgTotal : 0,
    _expTop : null,

    ctor : function(obj, maxdmgTotal) {
        this._super();
        this._obj = obj;
        this._maxdmgTotal = maxdmgTotal;

        var icon_id = Hero.getHeroAwakenIconId(obj.hero);

        var headImg = NumUnit.initImageTwo(220, 0, "#head_" + icon_id + ".jpg", "#head_quality_" + obj.hero.quality.quality + ".png", this);
        headImg.setScale(0.6);
        var icon_lv = NumUnit.initImage(headImg.x-headImg.width/2 + 30, headImg.y-headImg.height/2 + 30, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, obj.hero.level);
        icon_lv.setScale(0.5);

        this._txt = NumUnit.initLabel(headImg.x - 130, headImg.y + 10, this, 26, this._dmgTotal);

        // 伤害条
        var expBottom = NumUnit.initImage(headImg.x - 140, headImg.y - 20, FightEndRes.shuju_panel, this);
        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(FightEndRes.shuju_bar_red));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = expBottom.x;
        this._expTop.y = expBottom.y;
        this._expTop.midPoint = cc.p(1, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this._expTop.setPercentage(0);
        this.addNode(this._expTop);

        this.onCountdown();
        this.schedule(this.onCountdown, 0.02);
    },

    onCountdown : function() {
        if(this._dmgTotal < this._obj.dmgTotal) {
            this._dmgTotal += Math.max(1,this._obj.dmgTotal*0.02);
            this._dmgTotal = this._dmgTotal > this._obj.dmgTotal ? this._obj.dmgTotal : this._dmgTotal;
            this._txt.setString(Math.floor(this._dmgTotal));
        } else {
            this.unschedule(this.onCountdown);
        }

        this._percent = this._dmgTotal / this._maxdmgTotal * 100;
        this._expTop.setPercentage(this._percent);
    },

    onExit : function () {
        this.unschedule(this.onCountdown);
        this._super();
    }
});