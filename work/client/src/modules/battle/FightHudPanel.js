/**
 * Created by YanNX on 2014/7/19.
 */

var FightHudPanel = cc.Layer.extend({

    _data:null,
    _baList:null,

    init: function () {
        if(this._super()){

            this._baList = [];
            var board_bg = NumUnit.initImage(0, 0, UiFightRes.board_fight, this, 0, 0, 0);
            this.setContentSize(board_bg.width, board_bg.height);

            return true;
        }
        return false;
    },

    setData: function (data) {
        this._data = data;
        this.commitData();
    },

    commitData: function () {
        var length = this._data.length;
        var sp = (this.width - length*100) / length;

        for(var i = 0; i < this._data.length; i++)
        {
            // 头僝
            var av = new BattleAvatar();
            if(i == 0) {
                av.setTag(100);
            }

            var icon_id = Hero.getHeroAwakenIconId(this._data[i].hero);

            av.initWith("#head_" + icon_id + ".jpg",this._data[i],function(){
                var uid = this.unit.id;

                if(this.unit.skillcatagroy==0 && this.unit.getPower() < this.unit.getMaxPower()){
                    return;
                }

                var bmg = BattleManager.shared();
                var timepoint = bmg.battleTime();
                if(bmg.isBattleInRunning)
                {
                    bmg.pushBattleRecord(2, this.unit.id, timepoint)
                    // isProbe=true：点击探测可放，不推进战斗随机数
                    if ((this.unit.canCastSkill(bmg,timepoint,true) || this.unit.skillcatagroy>0) &&
                        (!this.unit.hasFaintBuff(timepoint) || this.unit.skillcatagroy>0)) {
                        // this.unit.castSkill(bmg,timepoint);
                        this.particle.resetSystem();
                        SoundManager.playEffect("res/soundeffect/cast_skill.mp3");

                        if (bmg.clientSkillCastList) {
                            bmg.clientSkillCastList.push({"unit_id":this.unit.id})
                        }
                    }
                }
            });
            this.addChild(av);
            this._baList.push(av);
            av.setPosition(cc.p(100*(length - i - 1) + sp*(length - i -1) + sp/2, 65));
        }
    },

    getAvatar:function(){
        return this.getChildByTag(100);
    },

    getAvatarByUnitid:function(uid)
    {
        var rtn = null;
        for(var i=0;i<this._baList.length;i++){
            var av = this._baList[i];
            if(av.unit.id == uid){
                rtn = av;
                break;
            }
        }
        return rtn;
    },

    resetBaSound: function () {
        for(var i=0;i<this._baList.length;i++){
            var av = this._baList[i];
            av.soundplayed = false;
        }
    }
});


FightHudPanel.create = function () {
    var panel = new FightHudPanel();
    if(panel && panel.init()){
        return panel;
    }
    return null;
}
