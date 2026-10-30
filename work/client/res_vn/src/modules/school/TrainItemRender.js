/**
 * Created by chen36 on 2015/4/2.
 */
ccui.Layout.extend = cc.Class.extend;

var TrainItemRender = ccui.Layout.extend({

    _obj : null,
    _school_arr : null,
    _data : null,
    _bg : null,
    _nameTxt : null,
    _costTxt : null,
    _costImg : null,
    _finish_btn : null,
    _finishTxt : null,
    _finish_img : null,
    _finishCostTxt : null,
    _nextTxt : null,
    _chapterData : null,
    _nowTime : null,
    _gap_time : null,
    _timeTxt : null,
    _cur_course : null,     // 当前课程序号
    _course_arr : null,    // 有效课程数组

    ctor : function(obj, school_arr) {
        this._super();
        this._obj = obj;
        this._school_arr = school_arr;
        this._cur_course = 0;
        this._course_arr = [];

        this.init_bg();
        this.commitData();
    },

    init_bg : function () {
        this._bg = NumUnit.initScale9Sprite(0, 0, 230, 410, this, 16);

        // 显示剪影
        if(!this._obj) {
            NumUnit.initImage(0, 0, SchoolRes.school_sketch, this);
            return;
        }

        // 开始训练
        var start_btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toStart, this);
        start_btn.setPosition(0, this._bg.y - this._bg.height/2 + 110);
        this.addChild(start_btn);
        NumUnit.initLabelWithStrParser(start_btn.width/2, start_btn.height/2, start_btn, LANSTR.SchoolView_kaishixunlian, null,null,null, 0,0,0.5,0.5, gameColor.btn_yellow, 3);

        // 立刻完成
        this._finish_btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onFinish, this);
        this._finish_btn.setPosition(start_btn.x, start_btn.y - 70);
        this.addChild(this._finish_btn);
        this._finishTxt = NumUnit.initLabelWithStrParser(this._finish_btn.width/2 - 30, this._finish_btn.height/2, this._finish_btn, LANSTR.SchoolView_likewancheng, null,null,null, 0,0,0.5,0.5, gameColor.btn_yellow, 3);
        this._finish_img = NumUnit.initImage(this._finish_btn.width - 30, this._finishTxt.y, UiRes.icon_money, this._finish_btn);
        this._finish_img.setScale(0.5);
        this._finishCostTxt = NumUnit.initLabelYellow(this._finishTxt.x + 60, this._finishTxt.y, this._finish_btn, 20, "");
        this._nextTxt = NumUnit.initLabelWithStrParser(this._finish_btn.width/2, this._finish_btn.height/2 - 15, this._finish_btn, LANSTR.SchoolView_100jinjie, null,null,null, 0,0,0.5,0.5, gameColor.btn_yellow, 3);

        this._finish_btn.setVisible(false);
        this._finishTxt.setVisible(false);
        this._finish_img.setVisible(false);
        this._finishCostTxt.setVisible(false);
        this._nextTxt.setVisible(false);

        this._nameTxt = NumUnit.initLabel(0, start_btn.y + 75, this, 24, "");
        this._costTxt = NumUnit.initLabel(- 20, start_btn.y + 45, this, 22, "");
        this._costImg = NumUnit.initImage(this._costTxt.x + this._costTxt.width/2 + 60, this._costTxt.y, UiRes.icon_gold, this);
        this._costImg.setScale(0.6);
    },

    commitData : function () {
        if(!this._obj)
            return;

        // 课程信息
        this._data = Config.school[this._obj.school_id];
        // 课程关卡数据
        this._chapterData = Config.chapter[this._data.chapter_id];

        // 半身像
        var bodyImg = NumUnit.initImage(0, 80, "#body_" + this._data.icon + ".png", this);
        bodyImg.setScale(0.4);

        // 判断是否有倒计时
        if(this._obj.school_expire_time > 0){
            NumUnit.initImage(0, 180, UiRes.war_text_bg, this);
            this._nowTime = Cache.getServerTime()/1000;
            this._gap_time = this._obj.school_expire_time - this._nowTime;
            this._timeTxt = NumUnit.initLabel(0, 180, this, 24, "");
            this.onCountdown();
            this.schedule(this.onCountdown,.5);
        }

        this._finishCostTxt.setString(this._data.quick_complete_stone);
        this._nameTxt.setString(this._data.name);
        this._costTxt.setString(this._data.training_cost);

        if(this._data.cost_type == 1) {
            this._costImg.setSpriteFrame("icon_gold.png");
        } else if(this._data.cost_type == 2) {
            this._costImg.setSpriteFrame("icon_money.png");
        }

        // 立刻完成消耗大于0时，显示立刻完成按钮
        if(this._data.quick_complete_stone > 0) {
            this._finish_btn.setVisible(true);
            this._finishTxt.setVisible(true);
            this._finish_img.setVisible(true);
            this._finishCostTxt.setVisible(true);
            this._nextTxt.setVisible(true);
        }

        if(this._obj.index < 5) {
            this._finishTxt.y = this._finish_btn.height/2 + 12;
            this._finish_img.y = this._finishTxt.y;
            this._finishCostTxt.y = this._finishTxt.y;
            this._nextTxt.setVisible(true);
        } else {
            this._nextTxt.setVisible(false);
        }


        for(var i = 0; i < this._school_arr.length; i++) {
            if(this._school_arr[i])
                this._course_arr.push(this._school_arr[i]);
        }
        for(var j = 0; j < this._course_arr.length; j++) {
            if(this._obj.index == this._course_arr[j].index)
                this._cur_course = j+1;
        }
    },

    onCountdown : function () {
        if(this._gap_time <= 0) {
            this.unschedule(this.onCountdown);
            EventDispatcher.shared().dispatchEvent(EventConst.updateSchoolLesson, []);
            return;
        }

        this._nowTime = Cache.getServerTime()/1000;
        this._gap_time = this._obj.school_expire_time - this._nowTime;
        var m = parseInt(this._gap_time / 60);
        var s = parseInt(this._gap_time % 60);
        var show_time = (m > 9 ? m : ("0" + m)) + ":" + (s > 9 ? s : ("0" + s));
        this._timeTxt.setString(show_time);
    },

    toStart : function() {
        cc.log("开始训练");

        var target = cc.director.getRunningScene();

        // 判断金币或钻石
        if(this._data.cost_type == 1) { // 金币
            if(gamePlayer.gold < this._data.training_cost) {
                NumUnit.confirm(LANSTR.TrainItemRender_jinbibuzubuy, function(){
                    var shop = new ShopGold();
                    target.addChild(shop);
                });
                return;
            }
        } else if(this._data.cost_type == 2) {  // 钻石
            if(gamePlayer.stone < this._data.training_cost) {
                NumUnit.confirm(LANSTR.FightGoView_zuanshibuzushifoubuy, function(){
                    var shop = new ShopStone();
                    target.addChild(shop);
                });
                return;
            }
        }

        // 体力判断
        if(gamePlayer.sp < this._chapterData.cost_sp) {
            NumUnit.confirm(LANSTR.FightGoView_buysp, function(){
                var shop = new ShopSp();
                target.addChild(shop);
            });
            return;
        }

        var _this = this;
        // 判断是否弹出提示框信息（重新训练较基础的课程会使较高级的课程消失，确认吗？）
        if(this._cur_course <= (this._course_arr.length - 2)) {
            NumUnit.confirm(LANSTR.TrainItemRender_kechengxiaoshi, function() {
                _this.byGold();
            });
        } else {
            this.byGold();
        }
    },

    byGold : function () {
        var target = cc.director.getRunningScene();
        // 是否可以不战斗直接完成判断
        if(this._data.need_fight == 0 || gamePlayer.vip_lv >= ConfigGlobalVar.SCHOOL_NOT_FIGHT_VIP_LV) {    // 0为直接过，1为要打关卡
            EventDispatcher.shared().addListener(SVRCMD.CompleteSchoolWithoutFight, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CompleteSchoolWithoutFight);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode){
                    return;
                }

                var reward = new SchoolRewardView(data.data, this._obj.index, 1);
                target.addChild(reward);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.CompleteSchoolWithoutFight, [this._obj.index]);

            return;
        }

        // 进入布阵界面
        var layer = new FightEmbattleView(this._chapterData.id, this._chapterData.difficult, this._obj.index);
        target.addChild(layer);
    },

    // 钻石立刻完成
    onFinish : function() {
        //if(gamePlayer.vip_lv < ConfigGlobalVar.SCHOOL_SWEEP_NEED_VIP){
        //    var limitString = cc.formatStr(LANSTR.TrainItemRender_duiwudengjixudadaoji, ConfigGlobalVar.SCHOOL_SWEEP_NEED_VIP);
        //    NumUnit.prompts(limitString);
        //    return;
        //}

        var target = cc.director.getRunningScene();

        // 判断金币和钻石
        //if(this._data.cost_type == 1) { // 金币
        //    if(gamePlayer.gold < this._data.training_cost) {
        //        NumUnit.confirm(LANSTR.TrainItemRender_jinbibuzubuy, function(){
        //            var shop = new ShopGold();
        //            target.addChild(shop);
        //        });
        //        return;
        //    }
        //    if(gamePlayer.stone < this._data.quick_complete_stone) {
        //        NumUnit.confirm(LANSTR.FightGoView_zuanshibuzushifoubuy, function(){
        //            var shop = new ShopStone();
        //            target.addChild(shop);
        //        });
        //        return;
        //    }
        //} else if(this._data.cost_type == 2) {  // 钻石
            if(gamePlayer.stone < this._data.quick_complete_stone) {
                NumUnit.confirm(LANSTR.FightGoView_zuanshibuzushifoubuy, function(){
                    var shop = new ShopStone();
                    target.addChild(shop);
                });
                return;
            }
        //}

        // 判断体力
        if(gamePlayer.sp < this._chapterData.cost_sp) {
            NumUnit.confirm(LANSTR.FightGoView_buysp, function(){
                var shop = new ShopSp();
                target.addChild(shop);
            });
            return;
        }

        var _this = this;
        // 判断是否弹出提示框信息（重新训练较基础的课程会使较高级的课程消失，确认吗？）
        if(this._cur_course <= (this._course_arr.length - 2)) {
            NumUnit.confirm(LANSTR.TrainItemRender_kechengxiaoshi, function() {
                _this.byStone();
            });
        } else {
            this.byStone();
        }
    },

    byStone : function () {
        var target = cc.director.getRunningScene();

        EventDispatcher.shared().addListener(SVRCMD.SchoolSweep, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SchoolSweep);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode){
                return;
            }
            cc.log("立刻完成");
            var reward = new SchoolRewardView(data.data, this._obj.index, 1);
            target.addChild(reward);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SchoolSweep, [this._obj.index]);
    },

    onExit : function() {
        this.unschedule(this.onCountdown);
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});