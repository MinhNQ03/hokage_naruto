/**
 * Created by Administrator on 2014/7/9.
 *
 * "敌方信息"弹窗
 */

var EnemyInforView = BaseLayer.extend({

    _size : null,
    _targe : null,
    _obj : null,
    _chapter_id : null,
    _npc_arr : [],
    _groupHires : [],
    _data : null,

    ctor : function (targe, obj, chapter_id, groupHires, data) {
        this._super();
        this._size = cc.director.getWinSize();

        this._targe = targe;
        this._obj = obj;
        this._chapter_id = chapter_id;
        this._groupHires = groupHires;
        this._data = data;

        this._npc_arr = obj["npc"].split(",");

        this.init_bg();
    },

    init_bg : function () {
        var bg = NumUnit.initScale9Sprite(this._size.width/2, this._size.height/2, 650, 250, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 35, bg.y + bg.height/2 - 35, this, this.onClose);

        // 小队头像
        var icon = Config.hero[this._npc_arr[0]].icon;
        var teamHeadImg = NumUnit.initImageTwo(this._size.width/2 - 260, this._size.height/2 + 65, gamePlayer.getIcon(icon), gamePlayer.getFrame(icon), this);
        teamHeadImg.setScale(0.6);

        var level_floor = NumUnit.initImage(teamHeadImg.x + 70, teamHeadImg.y, UiRes.team_level, this);
        var foe_level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._obj.npc_lv);

        var nameTxt = NumUnit.initLabel(level_floor.x + 30, teamHeadImg.y, this, 24, this._obj.npc_name, cc.color.WHITE, null, 0, 0, 0);
        var countTxt = NumUnit.initLabel(this._size.width/2 + 80, teamHeadImg.y, this, 24, "(" + this._obj.wave +"/" + EXPEDITIONCONST.CHAPTER_TOTAL_NUM + ")");

        // 布阵按钮
        var start_btn = new cc.MenuItemImage(UiRes.resume_battle_up, UiRes.resume_battle_down, this.toEmbattle, this);
        start_btn.setScale(0.8);
        var menu_start = cc.Menu.create(start_btn);
        menu_start.setPosition(this._size.width/2 + 250, this._size.height/2 - 30);
        this.addChild(menu_start);
        menu_start.setVisible(false);

        if(!this._obj.is_win){
            menu_start.setVisible(true);
        }

        // 显示队伍
        for(var i = 0; i < this._npc_arr.length; i++)
        {
            var item = new EnemyInforItem(this._npc_arr[i], this._obj);
            item.x = this._size.width/2 - 255 + i * 100;
            item.y = this._size.height/2 - 35;
            item.setScale(0.8);
            this.addChild(item);
        }
    },

    // 布阵
    toEmbattle : function (){
        cc.log("进入布阵界面");
        var layer = new ExpeditionEmbattleView(this._obj, this._chapter_id, this._groupHires, this._data);
        this._targe.addChild(layer, 101);
    },

    onExit : function() {
        this._npc_arr = [];
        this._groupHires = [];
        this._super();
    }
});