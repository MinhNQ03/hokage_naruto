/**
 * Created by Administrator on 2014/8/6.
 *
 * "新手关卡"
 */
var NewbieGuideLayer = cc.Layer.extend({
    unit_lmk: null,
    unit_zly: null,
    unit_mr: null,
    unit_tt: null,
    unit_xy: null,
    def0: null,
    def1: null,
    def2: null,
    def3: null,
    def_b: null,

    mask: null,


    ctor: function() {
        this._super();
        this.initData();
    },

    initData: function() {

        var bm = BattleManager.shared().battleModle;

        this.unit_lmk = bm.attackGroup[0];
        this.unit_mr = bm.attackGroup[1];
        this.unit_zly = bm.attackGroup[2];
        this.unit_tt = bm.attackGroup[3];
        this.unit_xy = bm.attackGroup[4];

        this.def0 = bm.defenceGroup[0];
        this.def1 = bm.defenceGroup[1];
        this.def2 = bm.defenceGroup[2];
        this.def3 = bm.defenceGroup[3];
        this.def_b = bm.defenceGroup[4];

        this.unit_lmk.physicCirt = this.unit_zly.physicCirt = this.unit_mr.physicCirt = this.unit_tt.physicCirt = this.unit_xy.physicCirt = 0;
        this.unit_lmk.magicCirt = this.unit_zly.magicCirt = this.unit_mr.magicCirt = this.unit_tt.magicCirt = this.unit_xy.magicCirt = 0;

        this.unit_lmk.hero.getSkills()[3].status = 1;
        this.unit_zly.hero.getSkills()[3].status = 1;
        this.unit_zly.hero.getSkills()[2].status = 1;
        this.unit_mr.hero.getSkills()[3].status = 1;
        this.unit_tt.hero.getSkills()[2].status = 1;
        this.unit_tt.hero.getSkills()[3].status = 1;
        this.unit_xy.hero.getSkills()[2].status = 1;
        this.unit_xy.hero.getSkills()[3].status = 1;

        this.unit_lmk.setMaxHp(50000);
        this.unit_xy.setMaxHp(50000);
        this.unit_mr.setMaxHp(50000);
        this.unit_zly.setMaxHp(50000);
        this.unit_tt.setMaxHp(50000);

        this.unit_lmk.setHp(50000);
        this.unit_xy.setHp(50000);
        this.unit_mr.setHp(50000);
        this.unit_zly.setHp(50000);
        this.unit_tt.setHp(50000);


        this.def0.attackSpeed = 4;
        this.def1.attackSpeed = 4;

        this.def0.hero.getSkills()[0].status = 1;
        this.def0.hero.getSkills()[2].status = 1;
        this.def1.hero.getSkills()[0].status = 1;
        this.def1.hero.getSkills()[1].status = 1;
        this.def2.hero.getSkills()[1].status = 1;
        this.def3.hero.getSkills()[2].status = 1;
        this.def3.hero.getSkills()[3].status = 1;
        this.def_b.hero.getSkills()[3].status = 1;

        this.def2.actions.splice(0, 1);

        this.def_b.setMaxHp(50000);
    },

    guideProcess: function(guideItem) {
        var _this = this;

        if (this.mask)
        {
            this.mask.removeFromParent();
            this.mask = null;
        }

        var pivot = guideItem.getAnchorPoint();
        var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));

        if (this.unit_lmk.movingToTarget == false && this.unit_lmk.curPosition.x >= 850 && newbieGuideStep == 0)   // 开场对白
        {
            this.onPause();
            this.onDialog(0, 2, null);

            newbieGuideStep = 1;
            this.unit_mr.setPower(50);
            this.def_b.setHp(this.def_b.getMaxHp());
        }
        if (this.unit_mr.getPower() > 60 && newbieGuideStep == 1)              // 鸣人释放大招
        {
            this.onPause();
            this.onDialog(2, 3, function() {
                _this.mask = new MaskLayer(true, pos.x - 1 * 147, 90, 100, 100, true, null);
                _this.addChild(_this.mask);
            });

            newbieGuideStep = 2;

            this.unit_lmk.setHp(this.unit_lmk.getMaxHp());
            this.unit_lmk.setPower(10);
            this.unit_zly.setPower(10);
            this.unit_mr.setPower(100);
            this.unit_tt.setPower(50);
            this.def_b.setPower(0);
        }
        if (this.unit_tt.getPower() > 60 && newbieGuideStep == 2)              // 天天释放大招
        {
            this.onPause();
            this.onDialog(3, 4, function() {
                _this.mask = new MaskLayer(true, pos.x - 3 * 147, 90, 100, 100, true, null);
                _this.addChild(_this.mask);
            });

            newbieGuideStep = 3;

            this.unit_lmk.setHp(this.unit_lmk.getMaxHp() - 100);
            this.unit_lmk.setPower(10);
            this.unit_zly.setPower(70);
            this.unit_mr.setPower(10);
            this.unit_tt.setPower(100);
            this.unit_xy.setPower(20);

            this.def0.setPower(0);
            this.def1.setPower(0);
            this.def2.setPower(0);
            this.def3.setPower(0);
            this.def_b.setPower(0);
        }
        if (this.unit_zly.getPower() >= 90 && newbieGuideStep == 3)             // 自来也放大招
        {
            this.onPause();
            this.onDialog(4, 5, function() {
                _this.mask = new MaskLayer(true, pos.x - 2 * 147, 90, 100, 100, true, null);
                _this.addChild(_this.mask);
            });

            newbieGuideStep = 4;

            this.unit_zly.setPower(100);
            this.unit_lmk.setHp(this.unit_lmk.getMaxHp() - 200);
            this.unit_lmk.setPower(20);
            this.unit_xy.setPower(30);

            this.def2.setHp(8000);
            this.def3.setHp(10000);
            this.def2.setPower(70);
            this.def3.setPower(20);
            this.def_b.setPower(20);

            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, BattleManager.shared().battleTime(), this.def0, 300);
            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, BattleManager.shared().battleTime(), this.def1, 380);
            //            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, BattleManager.shared().battleTime(), this.def2, 500);
            //            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, BattleManager.shared().battleTime(), this.def3, 430);

            this.def0.setHp(300);
            this.def1.setHp(380);
            //            this.def2.setHp(0);
            //            this.def3.setHp(0);
        }
        if (this.def2.getPower() >= 90 && newbieGuideStep == 4)                   // 角都放大招
        {
            this.onPause();
            this.onDialog(5, 6, null);
            this.unit_lmk.setHp(this.unit_lmk.getMaxHp() - 250);
            this.unit_mr.setHp(this.unit_mr.getMaxHp() - 550);
            this.unit_tt.setHp(this.unit_tt.getMaxHp() - 1000);
            this.unit_xy.setHp(this.unit_xy.getMaxHp() - 1500);
            this.unit_zly.setHp(this.unit_zly.getMaxHp() - 800);

            this.unit_lmk.setPower(20);
            this.unit_mr.setPower(30);
            this.unit_tt.setPower(15);
            this.unit_xy.setPower(10);
            this.unit_zly.setPower(40);

            //            this.def2.isMonster = false;
            //            BattleManager.shared().castSkill(this.def2.id);
            this.def2.setHp(6000);
            this.def3.setHp(8000);
            this.def2.setPower(100);
            this.def3.setPower(85);
            this.def_b.setPower(20);

            newbieGuideStep = 5;
        }
        if (this.def3.getPower() >= 90 && newbieGuideStep == 5)                   // 阿飞放大招
        {
            newbieGuideStep = 6;

            this.unit_lmk.setHp(this.unit_lmk.getMaxHp() - 500);
            this.unit_mr.setHp(this.unit_mr.getMaxHp() - 800);
            this.unit_tt.setHp(this.unit_tt.getMaxHp() - 1500);
            this.unit_xy.setHp(this.unit_xy.getMaxHp() - 2000);
            this.unit_zly.setHp(this.unit_zly.getMaxHp() - 120);

            this.unit_lmk.setPower(20);
            this.unit_mr.setPower(30);
            this.unit_tt.setPower(15);
            this.unit_xy.setPower(10);
            this.unit_zly.setPower(30);

            this.def3.setHp(1000);
            this.def3.setPower(100);
            this.def_b.setPower(60);
        }
        if (this.def_b.getPower() >= 90 && newbieGuideStep == 6)                // 斑释放大招
        {
            newbieGuideStep = 7;

            this.unit_lmk.setHp(this.unit_lmk.getMaxHp() - 250);
            this.unit_xy.setHp(this.unit_xy.getMaxHp() - 1500);

            this.def_b.isMonster = false;
            this.def_b.setPower(100);
            this.def_b.castSkill(BattleManager.shared(), BattleManager.shared().battleTime());
            this.unit_zly.setHp(100);
            this.unit_mr.setHp(150);
            this.unit_tt.setHp(200);
            this.unit_lmk.setPower(40);
        }
        if (this.unit_tt.getHp() <= 0 && newbieGuideStep == 7)                 // 李洛克释放大招
        {
            this.scheduleOnce(function() {
                _this.onPause();
                _this.onDialog(6, 8, function() {
                    _this.mask = new MaskLayer(true, pos.x, 90, 100, 100, true, null);
                    _this.addChild(_this.mask);
                    _this.unit_lmk.setPower(100);
                    _this.unit_lmk.roundCoolDown = 0;

                    _this.def3.setHp(300);
                    _this.def_b.setHp(15000);
                });

            }, 3.0);
            newbieGuideStep = 8;
        }
        if (this.def_b.getHp() <= 14500 && newbieGuideStep == 8)
        {
            this.onPause();
            this.onDialog(8, 12, function() {
                _this.onDarkening();
                return;
            });
        }
    },

    // 场景变暗
    onDarkening: function() {
        var blackLayer = cc.LayerColor.create(cc.color(0, 0, 0, 0));
        this.addChild(blackLayer);
        blackLayer.opacity = 0;


        var isguest = (Cache.accountInfo.account.indexOf("guest_") >= 0);

        var action = cc.FadeIn.create(3.0);
        var callfun = cc.CallFunc.create(function() {
            var guochang = DragonBonesNode.create("skeleton_guochang", "texture_guochang", "effect_guochang");
            if (guochang)
            {
                guochang.setPosition(0, WINSIZE.height);
                this.addChild(guochang, 1);
                guochang.gotoAndPlay("effect");
                departJuggler.add(guochang);
            }

            SoundManager.stopAllSound();

            var blackLayer1 = cc.LayerColor.create(cc.color(0, 0, 0, 255));
            this.addChild(blackLayer1, 2);
            var fade = cc.FadeOut.create(2.0);
            blackLayer1.runAction(fade);


            /*
            if(isguest){
                var layer = new ChangePassword();
                this.addChild(layer,2);

                var that = this;
                EventDispatcher.shared().addListener("_guestid_changed_success_",function(){
                    EventDispatcher.shared().removeListenerByDelgate(that);

                    that.scheduleOnce(function(){
                        that.onDialog(12, 13, function(){

                            gameGuide.setGuideStep(1);
                            isInGuildMode = false;
                            // go MainScene
                            Loading.add();
                            LoginLogic.initPlayerStart();
                        }, 0);
                    }, 3.0);

                },this);
                EventDispatcher.shared().addListener("_guestid_changed_cancelled_",function(){
                    EventDispatcher.shared().removeListenerByDelgate(that);

                    NumUnit.confirm(LANSTR.change_password_later,function(){
                        that.scheduleOnce(function(){
                            that.onDialog(12, 13, function(){

                                gameGuide.setGuideStep(1);
                                isInGuildMode = false;
                                // go MainScene
                                Loading.add();
                                LoginLogic.initPlayerStart();
                            }, 0);
                        }, 3.0);
                    },false);

                },this);
            }*/

        }, this);

        blackLayer.runAction(cc.Sequence.create(action, callfun));

        //if(!isguest){
        var _this = this;
        this.scheduleOnce(function() {
            _this.onDialog(12, 13, function() {

                if (Cache.isUseSdk)
                {
                    SdkManager.instance().newChapterSuccess();
                }
                gameGuide.setGuideStep(1);
                isInGuildMode = false;
                // go MainScene
                Loading.add();
                LoginLogic.initPlayerStart();
            }, 0);
        }, 7.0);
        //}
    },

    onPause: function() {
        var layer = cc.director.getRunningScene().layer;
        if (layer)
            layer.onPauseDialog();
        else
            return;
    },

    onDialog: function(current, arriveNum, func, opa) {
        var arr = [];
        for (var i = current; i < arriveNum; i++)
        {
            arr.push(Config.dialog[50001][1][i]);
        }

        var fightDialog = new FightDialog(arr, func, false);
        this.addChild(fightDialog, 3);
        if (opa !== undefined)
            fightDialog.setFade(opa);
    }
});
