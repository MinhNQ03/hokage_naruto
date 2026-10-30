/**
 * Created by YanNX on 2015/1/29.
 */

ccui.Layout.extend = cc.Class.extend;

var MissionHeroItemRender = ccui.Layout.extend({

    _data:null,
    _grey : null,
    _levelTxt:null,
    _limitTxt : null,
    _choosedImg : null,

    ctor : function () {
        this._super();
        this._data = null;
        this.anchorX = this.anchorY = 0.5;
        this.setSize(cc.size(100, 100));

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, this, 1);
        this._levelTxt = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, "");
        icon_lv.scale = 0.8;

        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 114, 114));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0, 0));
        this._grey.setPosition(-8, -8);
        this.addNode(this._grey, 2);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        this._choosedImg = NumUnit.initImage(this.width - 20, this.height/2 - 20, MapRes.icon_choosed, this, 2);
        this._choosedImg.setVisible(false);

        this._limitTxt = NumUnit.initLabel(0, 0, null, Cache.languageConfig.MissionHero_limit, LANSTR.MissionEmbattleView_limittxt, cc.color.RED);
        this.addChild( this._limitTxt, 3);
        this._limitTxt.setVisible(false);

        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, this.updateItemStatus, this);
    },

    setData: function (data) {
        this._data = data;
        this.commitData();
    },

    commitData: function () {
        if(!this._data) return;

        var icon_id = Hero.getIconByHeroIdNQuality(this._data.id, this._data.quality);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", this.onClickFrame, this);
        itemBg.setPosition(itemBg.width/2, itemBg.height/2);
        this.addChild(itemBg);

        this._limitTxt.setPosition(itemBg.x, itemBg.y + itemBg.height/2 - 25);

        var kuangImg = NumUnit.initImage(itemBg.x, itemBg.y, "#head_quality_" + this._data.quality + ".png", this);

        // 切换页签时判断
        if(this._data.isChosen)
        {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        }

        // 有限制忍者判断
        if(MissionHeroConfig.isHeroLimited && !this._data.isLimited) {
            this._grey.setVisible(true);
            this._limitTxt.setVisible(true);
        }
        this._levelTxt.string = this._data.level;
    },

    onClickFrame : function () {
        //不可出战
        if(MissionHeroConfig.isHeroLimited && !this._data.isLimited) return;
        EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._data]);
    },

    updateItemStatus : function () {
        if(this._data.isChosen)
        {
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        }
        else
        {
            this._grey.setVisible(false);
            this._choosedImg.setVisible(false);
        }

        if(MissionHeroConfig.isHeroLimited && !this._data.isLimited) {
            this._grey.setVisible(true);
            this._limitTxt.setVisible(true);
        }
    },

    onExit : function () {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }


});