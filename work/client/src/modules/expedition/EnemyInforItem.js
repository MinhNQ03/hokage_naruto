/**
 * Created by Administrator on 2014/7/9.
 */
ccui.Layout.extend = cc.Class.extend;

var EnemyInforItem = ccui.Layout.extend({

    _grey : null,
    _dieTxt : null,
    _bloodNum : null,

    ctor : function (hero_id, obj) {
        this._super();

        var hero = new Hero(Config.hero[hero_id]);
        var icon_id = Hero.getHeroAwakenIconId(hero);

        var img = NumUnit.initImageTwo(0, 0, "#head_" + icon_id + ".jpg", "#head_quality_" + obj.npc_quality +".png", null);

        this.setSize(cc.size(img.width, img.height));
        this.addNode(img);

        var icon_lv = NumUnit.initImage(-img.width/2 + 15, -img.height/2 + 15, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, obj.npc_lv);
        icon_lv.scale = 0.8;

        var monster = MonsterUnitGenerater.gen(hero_id, obj.npc_quality, obj.npc_lv, 0);
        MonsterUnitGenerater.applyMul(monster, obj.npc_mul);
        var maxhp = monster.getMaxHp();
        monster = null;

        if(gameHegemony.npc_info != "") {   // 有打过此关卡 且没有打赢
            if(gameHegemony.npc_data[hero_id]) {
                this._bloodNum = gameHegemony.npc_data[hero_id].hp;
            }
        } else {
            this._bloodNum = maxhp;
        }

        var floor = NumUnit.initImage(0, this.height/2 - 15, ExpeditionRes.bar_panel_80x10, this);
        var blood = cc.ProgressTimer.create(cc.Sprite.create(ExpeditionRes.bar_green_80x10));
        blood.setType(cc.ProgressTimer.TYPE_BAR);
        blood.x = floor.x;
        blood.y = floor.y;
        blood.midPoint = cc.p(0, 0.5);
        blood.barChangeRate = cc.p(1, 0);
        blood.setPercentage(0);
        this.addNode(blood);
        var percent = this._bloodNum / maxhp * 100;
        blood.setPercentage(percent);

        // 遮罩
        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 100, 100));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0.5, 0.5));
        this.addNode(this._grey);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        this._dieTxt = NumUnit.initLabel(0, this.height/2 - 20, this, 24, LANSTR.EnemyInforItem_die, cc.color.RED);
        this._dieTxt.setVisible(false);

        // 是否阵亡
        if(this._bloodNum <= 0) {
            floor.setVisible(false);
            blood.setVisible(false);
            this._grey.setVisible(true);
            this._dieTxt.setVisible(true);
        }

        if(obj.is_win){
            floor.setVisible(false);
            blood.setVisible(false);
            this._grey.setVisible(true);
            this._dieTxt.setVisible(true);
        }
    }
});