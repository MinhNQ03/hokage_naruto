/**
 * Created by Administrator on 2014/9/18.
 */
ccui.Layout.extend = cc.Class.extend;

var WorshipChangeItemRender = ccui.Layout.extend({

    _index : null,
    _player_id : null,

    ctor : function(index, player_id) {
        this._super();

        this._index = index;
        this._player_id = player_id;
        this.init_bg();
    },

    init_bg : function() {
        var itemBg = NumUnit.initButtonUI(UnionRes.worship_select_bg, UnionRes.worship_select_bg_down, function() {
            this.onWorship();
        }, this);

        this.setSize(cc.size(itemBg.width, itemBg.height+80));
        itemBg.setPosition(itemBg.width/2, itemBg.height/2+40);
        this.addChild(itemBg);

        var btnImg = NumUnit.initImage(itemBg.x, itemBg.y, "#worship_select_icon0" + this._index +".png", this);
        var spNum = NumUnit.initLabel(itemBg.x + 40, itemBg.y - 70, this, 26, "");
        var name = NumUnit.initLabel(itemBg.x, itemBg.y - 110, this, 26, "", gameColor.gold);
        var getSp = NumUnit.initLabel(itemBg.x, itemBg.y - 150, this, 26, "", gameColor.gold);
        var cost = NumUnit.initLabel(itemBg.x, itemBg.y - 190, this, 28, "", gameColor.gold);

        if(this._index == 1)
        {
            spNum.setString(ConfigGlobalVar.WORSHIP_FREE_SP);
            name.setString(LANSTR.WorshipChangeItemRender_name);
            var getFreeSpString = cc.formatStr(LANSTR.WorshipChangeItemRender_getSp, ConfigGlobalVar.WORSHIP_FREE_SP);
            getSp.setString(getFreeSpString);
            cost.setString(LANSTR.WorshipChangeItemRender_free);
        }
        else if(this._index == 2)
        {
            spNum.setString(ConfigGlobalVar.WORSHIP_GOLD_SP);
            name.setString(LANSTR.WorshipChangeItemRender_goldworship);
            var getGoldSpString = cc.formatStr(LANSTR.WorshipChangeItemRender_getSp, ConfigGlobalVar.WORSHIP_GOLD_SP);
            getSp.setString(getGoldSpString);
            var goldImg = NumUnit.initImage(itemBg.x - 30, cost.y, UiRes.icon_gold, this);
            goldImg.setScale(0.8);
            cost.setString(ConfigGlobalVar.WORSHIP_GOLD_COST);
            cost.x = itemBg.x + 20;
        }
        else
        {
            spNum.setString(ConfigGlobalVar.WORSHIP_STONE_SP);
            name.setString(LANSTR.WorshipChangeItemRender_moneyworship);
            var getStoneSpString = cc.formatStr(LANSTR.WorshipChangeItemRender_getSp, ConfigGlobalVar.WORSHIP_STONE_SP);
            getSp.setString(getStoneSpString);
            var moneyImg = NumUnit.initImage(itemBg.x - 30, cost.y, UiRes.icon_money, this);
            moneyImg.setScale(0.8);
            cost.setString(ConfigGlobalVar.WORSHIP_STONE_COST);
            cost.x = itemBg.x + 20;
        }
    },

    onWorship : function() {
        EventDispatcher.shared().dispatchEvent(EventConst.chooseWorshipMode, [this._player_id, this._index]);
    }
});