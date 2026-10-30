/**
 * Created by Administrator on 2015/1/23.
 *
 * "忍者任务-奖励界面"
 */
var MissionRewardView = BaseLayer.extend({

    bg : null,
    _expTxt:null,
    _type : null,       // 1代表一键完成弹出的弹窗，2代表结算界面弹出的弹窗
    _dropsArr:null,
    _goldTxt:null,
    _levelImg:null,
    _taskObj : null, //任务数据

    ctor : function (task_id, boxDrops, type) {
        this._type = type;
        this._dropsArr = boxDrops;
        this._taskObj = Config.task[task_id];
        this._super();
    },

    addRes:function() {
        this._super(res_missionreward);
    },

    initLayer : function () {
        this._super();

        this.bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 30, MissionRewardRes.reward_bg, this);

        var finish_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toFinish, this);
        finish_btn.setPosition(this.bg.x, this.bg.y - this.bg.height/2 + 80);
        NumUnit.initLabelYellow(finish_btn.width/2, finish_btn.height/2, finish_btn, 24, LANSTR.MissionRewardView_finish);
        var menu = cc.Menu.create(finish_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        if(Cache.currentSdkName == "vietnam" || Cache.currentSdkName == "vietnamios"){
            var rewardImg = NumUnit.initImage(this.bg.x - 70, this.bg.y + 150, MissionRewardRes.jrws, this);
            this._levelImg = NumUnit.initImage(rewardImg.x + 230, rewardImg.y + 20, MissionRewardRes.reward_level_s, this);
        }else{
            this._levelImg = NumUnit.initImage(this.bg.x - 140, this.bg.y + 170, MissionRewardRes.reward_level_s, this);
            NumUnit.initImage(this._levelImg.x + 230, this._levelImg.y - 20, MissionRewardRes.jrws, this);
        }

        NumUnit.initImage(this.bg.x - 220, this.bg.y + 90, MissionRewardRes.rwwc, this);

        var getExpImg = NumUnit.initImage(this.bg.x - 240, this.bg.y + 50, MissionRewardRes.getExp, this);
        this._expTxt = NumUnit.initLabel(getExpImg.x + 90, getExpImg.y, this, 22, 0, null, null, 0, 0, 0);

        var getItemImg = NumUnit.initImage(getExpImg.x - 32, getExpImg.y - 35, MissionRewardRes.getItem, this);

        var getGoldImg = NumUnit.initImage(this.bg.x + 100, getItemImg.y, MissionRewardRes.getGold, this);
        var goldImg = NumUnit.initImage(getGoldImg.x + 80, getGoldImg.y, UiRes.icon_gold, this);
        goldImg.setScale(0.6);
        this._goldTxt = NumUnit.initLabel(goldImg.x + 30, goldImg.y, this, 22, 0, null, null, 0, 0, 0);

        this.commitData();
    },

    commitData: function () {
        if(!this._taskObj) return;
        if(this._taskObj.lv == 1)
            this._levelImg.setSpriteFrame("reward_level_d.png");
        else if(this._taskObj.lv == 2)
            this._levelImg.setSpriteFrame("reward_level_c.png");
        else if(this._taskObj.lv == 3)
            this._levelImg.setSpriteFrame("reward_level_b.png");
        else if(this._taskObj.lv == 4)
            this._levelImg.setSpriteFrame("reward_level_a.png");
        else
            this._levelImg.setSpriteFrame("reward_level_s.png");

        this._goldTxt.string = this._taskObj.gold;
        this._expTxt.string = this._taskObj.team_exp;

        if(!this._dropsArr) return;
        this._dropsArr.sort(function(a, b){
            if(a.item_id < b.item_id)
                return -1;
            else
                return 1;
        });
        for(var i = 0; i < this._dropsArr.length; i++)
        {
            var dropItem = new FightEndDropBoxItem(this._dropsArr[i]);
            dropItem.x = this.bg.x - this.bg.width/2 + 180 + i * 105;
            dropItem.y = this.bg.y - 50;
            dropItem.anchorX = 0;
            dropItem.anchorY = 0;
            this.addChild(dropItem);
        }
    },

    toFinish : function () {
        if(this._type == 1) {
            this.onClose();
        } else {
            Loading.loadRes(res_main, function () {
                cc.director.runScene(new MainScene());
            });
        }
    }
});