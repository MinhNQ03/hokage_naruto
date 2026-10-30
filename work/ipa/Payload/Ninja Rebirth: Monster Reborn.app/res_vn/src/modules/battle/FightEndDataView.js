/**
 * Created by Administrator on 2014/9/10.
 *
 * "输出伤害"界面
 */

var FightEndDataView = BaseLayer.extend({

    bm : null,

    ctor : function(bm) {
        this._super();
        this.bm = bm;

        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 600, 520, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 35, bg.y + bg.height/2 - 35, this, this.onClose);

        var attack_txt = NumUnit.initLabelWithStrParser(bg.x - 120, bg.y + 220, this, LANSTR.FightEndDataView_wofang, null, cc.color.YELLOW, null, 200, 0, 0.5);
        var attack_export = NumUnit.initLabelWithStrParser(attack_txt.x, attack_txt.y - 26, this, LANSTR.FightEndDataView_shuchushanghai, null, cc.color.YELLOW, null, 200, 0, 0.5);
        var defense_txt = NumUnit.initLabelWithStrParser(bg.x + 110, attack_txt.y, this, LANSTR.FightEndDataView_difang, null, cc.color.YELLOW, null, 200, 0, 0.5);
        var defense_export = NumUnit.initLabelWithStrParser(defense_txt.x, attack_export.y, this, LANSTR.FightEndDataView_shuchushanghai, null, cc.color.YELLOW, null, 200, 0, 0.5);

        var dmgTotal_arr = [];
        for(var i = 0; i < this.bm.attackGroupBackup.length; i++) {
            dmgTotal_arr.push(this.bm.attackGroupBackup[i].dmgTotal);
        }
        for(var i = 0; i < this.bm.defenceGroupBackup.length; i++) {
            dmgTotal_arr.push(this.bm.defenceGroupBackup[i].dmgTotal);
        }
        dmgTotal_arr.sort(function(obj1, obj2){
            if(obj1 < obj2)
                return 1;
            else
                return -1;
        });

        // 我方列表
        for(var i = 0; i < this.bm.attackGroupBackup.length; i++)
        {
            var attack_item = new FightEndAttackDataItem(this.bm.attackGroupBackup[i], Math.max(1, dmgTotal_arr[0] || 0));
            this.addChild(attack_item);
            attack_item.x = bg.x - bg.width/2 + 60;
            attack_item.y = bg.y + 120 - i * 80;
        }

        // 敌方列表
        for(var i = 0; i < this.bm.defenceGroupBackup.length; i++)
        {
            var def_item = new FightEndDefenceDataItem(this.bm.defenceGroupBackup[i], Math.max(1, dmgTotal_arr[0] || 0));
            this.addChild(def_item);
            def_item.x = bg.x + 20;
            def_item.y = bg.y + 120 - i * 80;
        }
    }

});