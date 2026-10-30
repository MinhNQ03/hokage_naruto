/**
 * Created with JetBrains WebStorm.
 * User: a2xm
 * Date: 14-6-16
 * Time: 13:55
 * To change this template use File | Settings | File Templates.
 */

var BattleAvatar = cc.Sprite.extend({
    bloodbar:null,
    powerbar:null,
    unit:null,
    frm:null,
    //curfrm:0,
    menu_head:null,
    btn_head:null,
    img_frame:null,
    head_floor:null,
    blood_bg:null,
    energy_bg:null,

    tohpper:100,
    tompper:100,
    callbackfun:null,
    soundplayed:false,
    effect_head_fire:null,
    effect_head_blood:null,
    effect_head_energy:null,
    effect_head_keep:null,
    effectGesture : null,
    bEnergy : false,
    isOpacity : false,

    ctor:function(){
        this._super();
    },

    initWith:function(source,unit,callback){
        this.unit = unit;
        this.callbackfun = callback;

        // 头像底座
        this.head_floor = NumUnit.initImage(-17, -15, UiRes.kuang_ninja, this, 0, 0, 0);

        // 头像
        var sprite1 = cc.Sprite.create(source);
        var sprite2 = cc.Sprite.create(source);
        this.btn_head = cc.MenuItemSprite.create(sprite1, sprite2, function(){
            var chapter_id = BattleManager.shared().battleModle.chapterid;
            if(chapter_id >= 50011 && chapter_id <= 50018){
                if(_this.bEnergy && bGuideReleaseSkill == false) {
                    bGuideReleaseSkill = true;
                    gameGuide.setGuideResult("releaseSkill", 1);
                }
            }
            this.callbackfun.call(this);
        }, this);
        this.menu_head = cc.Menu.create(this.btn_head);
        this.menu_head.setPosition(this.btn_head.width/2, this.btn_head.height/2);
        this.addChild(this.menu_head);

        this.img_frame = NumUnit.initImage(this.btn_head.width/2, this.btn_head.height/2, "#head_quality_" + this.unit.hero.quality.quality + ".png", this.btn_head);

        // 当为佣兵时
        if(unit.hero.id > Hero.Hire_ID_BASE) {
            NumUnit.initImage(20, this.btn_head.height - 20, UiRes.icon_hire, this.btn_head);
        }

        // 血条
        this.blood_bg = NumUnit.initImage(this.btn_head.width/2, -25, "#progressbar_blood_board.png", this.btn_head);
        this.bloodbar = cc.ProgressTimer.create(cc.Sprite.create(UiFightRes.progressbar_blood));
        this.bloodbar.setType(cc.ProgressTimer.TYPE_BAR);
        this.bloodbar.x = this.blood_bg.x;
        this.bloodbar.y = this.blood_bg.y;
        this.bloodbar.midPoint = cc.p(0, 0.5);   //进度条动画的起始位置，默认是图片的中点。如果想从头开始加载，必须改成（0，y）
        this.bloodbar.barChangeRate = cc.p(1, 0);    //沿x轴方向加载，y轴不变
        this.bloodbar.setPercentage(100);
        this.bloodbar.touchEnabled = false;
        this.btn_head.addChild(this.bloodbar);

        // 技能条
        this.energy_bg = NumUnit.initImage(this.btn_head.width/2, -45, "#progressbar_blood_board.png", this.btn_head);
        this.powerbar = cc.ProgressTimer.create(cc.Sprite.create(UiFightRes.progressbar_energy));
        this.powerbar.setType(cc.ProgressTimer.TYPE_BAR);
        this.powerbar.x = this.energy_bg.x;
        this.powerbar.y = this.energy_bg.y;
        this.powerbar.midPoint = cc.p(0, 0.5);   //进度条动画的起始位置，默认是图片的中点。如果想从头开始加载，必须改成（0，y）
        this.powerbar.barChangeRate = cc.p(1, 0);    //沿x轴方向加载，y轴不变
        this.powerbar.setPercentage(0);
        this.powerbar.touchEnabled = false;
        this.btn_head.addChild(this.powerbar);

        if(this.unit){
            this.scheduleUpdate();
            this.schedule(this.onbeat,.2);
        }

        this.particle = cc.ParticleSystem.create("res/bigskill.plist");
        this.particle.stopSystem();
        this.addChild(this.particle);
        this.particle.setAnchorPoint(0.5, 0.5);
        this.particle.setPosition(50, 50);
//        this.particle.stop();

        // 监听引导手势
        var _this = this;
        EventDispatcher.shared().addListener(EventConst.battleGuideGesture, function(cmd, data){
            if(_this.effectGesture) {
                _this.effectGesture.visible = false;
                bGesture = false;
            }
        }, this);
    },

    onEnter:function(){
        this._super();
        this.syncBarImmd();
        EventDispatcher.shared().addListener(BattleEvent.onNewUnitJoin,function(key, timpoint, actor, skill, newunit){
            if(newunit.id == this.unit.id){
                this.unit = newunit;
                this.schedule(this.onbeat);
                this.scheduleUpdate();

                if(this.getOpacity()!=255){
                    this.setOpacity(255);
                    this.menu_head.setOpacity(255);
                    this.img_frame.setOpacity(255);
                    this.head_floor.setOpacity(255);
                    this.blood_bg.setOpacity(255);
                    this.energy_bg.setOpacity(255);
                }
            }
        },this);
    },

    update:function(dt){
        this.tohpper = Math.floor(this.unit.getHp() / this.unit.getMaxHp() * 100);
        this.tompper = Math.floor(this.unit.getPower() / this.unit.getMaxPower() * 100);

        if(this.tohpper!=Math.floor(this.bloodbar.getPercentage())){
            if(this.bloodbar.getPercentage()<this.tohpper){
                this.bloodbar.setPercentage(this.bloodbar.getPercentage()+1);
            }else{
                this.bloodbar.setPercentage(this.bloodbar.getPercentage()-1);
            }
        }

        if(this.tompper!=Math.floor(this.powerbar.getPercentage())){
            if(this.powerbar.getPercentage()<this.tompper){
                this.powerbar.setPercentage(this.powerbar.getPercentage()+1);
            }else{
                this.powerbar.setPercentage(this.powerbar.getPercentage()-2);
            }
        }


//        this.bloodbar.setPercentage(this.unit.getHp() / this.unit.getMaxHp() * 100);
//        this.powerbar.setPercentage(this.unit.getPower() / this.unit.getMaxPower() * 100);
    },

    setPersetHMImmd:function(){
        this.bloodbar.setPercentage(this.unit.getHp() / this.unit.getMaxHp() * 100);
        this.powerbar.setPercentage(this.unit.getPower() / this.unit.getMaxPower() * 100);
    },

    syncBarImmd:function(){
        this.bloodbar.setPercentage(Math.floor(this.unit.getHp() / this.unit.getMaxHp() * 100));
        this.powerbar.setPercentage(Math.floor(this.unit.getPower() / this.unit.getMaxPower() * 100));
    },

    onbeat:function(){

        if(this.unit.getHp() <= 0){
            this.closeFlashFrame(0);
            if(this.getOpacity()!=100){
                this.setOpacity(100);
                this.menu_head.setOpacity(100);
                this.img_frame.setOpacity(100);
                this.head_floor.setOpacity(100);
                this.blood_bg.setOpacity(100);
                this.energy_bg.setOpacity(100);
            }
            this.unit.setPower(0);
            this.bloodbar.setPercentage(0);
            this.powerbar.setPercentage(0);
            this.unscheduleUpdate();
            this.unschedule(this.onbeat);
            return;
        }

        var curScene = cc.director.getRunningScene();

        if(!BattleManager.shared().isBattleInRunning && ((curScene instanceof FightScene) || (curScene instanceof ReplayScene))){
            this.closeFlashFrame(0);
            return;
        }

        if(this.unit.getHp() / this.unit.getMaxHp() * 100 <= 20){
            this.flashFrame(1);
        }else{
            this.closeFlashFrame(1);
        }

        if(this.unit.getPower() == this.unit.getMaxPower()){
            var bmg = BattleManager.shared();
            if(bmg.isBattleInRunning){
                var timepoint = bmg.battleTime()
                bmg.pushBattleRecord(2, this.unit.id, timepoint)
                // isProbe=true：仅 UI 探测可放，不推进战斗随机数
                if(this.unit.canCastSkill(bmg,timepoint,true)){
                    this.bEnergy = true;
                    this.flashFrame(2);

                    //满能量音效
                    if(BattleManager.shared().isBattleInRunning && this.unit.getPower() == this.unit.getMaxPower() && !this.soundplayed){
                        SoundManager.playEffect("res/soundeffect/fullpower.mp3");
                        this.soundplayed = true;
                    }

                    if(this.unit.getPower() != this.unit.getMaxPower()){
                        this.soundplayed = false;
                    }

                    if(BattleManager.shared().ai.isAutoFightOpen()){
                        this.callbackfun.call(this);
                    }
                }else{
                    this.closeFlashFrame(2);
                }
            }
        }else{
            this.closeFlashFrame(2);
        }

        if(this.unit.inSkillPowerStatus){
            this.flashFrame(3);
        }else{
            this.closeFlashFrame(3);
        }
    },

    /**
     * 闪框，1没血 2大招 3聚招
     * @param n
     */
    flashFrame:function(n){
        switch (n){
            case 1:
                this.onHeadBlood();
                break;
            case 2:
                this.onHeadFire();
                this.onHeadEnergy();
                // 是否第一次引导释放大招
//                var result = false;
//                var _this = this;
//                gameGuide.getGuideResult("releaseSkill", function(value) {
//                    result = value;
                // 新手引导(普通关卡1-8关)点击释放大招引导
                var chapter_id = BattleManager.shared().battleModle.chapterid;
                if(chapter_id >= 50011 && chapter_id <= 50018 && GameGuideStep < 12 && (!gamePlayer.level || gamePlayer.level <= 1))
                {
                    if(!bGesture && !bGuideReleaseSkill)
                    {
                        this.onGuideGesture();
                        bGuideReleaseSkill = true;
                        gameGuide.setGuideResult("releaseSkill", 1);
                    }
                }
//                });
                break;
            case 3:
                this.onHeadEnergy();
                this.onHeadKeep();
                break;
        }
    },

    /**
     * 关闭闪框
     */
    closeFlashFrame:function(n){
        switch (n) {
            case 1 :
                if(this.effect_head_blood)
                    this.effect_head_blood.visible = false;
                break ;
            case 2 :
                if(this.effect_head_fire)
                    this.effect_head_fire.visible = false;
                if(this.effect_head_energy)
                    this.effect_head_energy.visible = false;
                break ;
            case 3 :
                if(this.effect_head_energy && !this.effect_head_fire)
                    this.effect_head_energy.visible = false;
                if(this.effect_head_keep)
                    this.effect_head_keep.visible = false;
                break ;
            default :
                if(this.effect_head_blood)
                    this.effect_head_blood.visible = false;
                if(this.effect_head_fire)
                    this.effect_head_fire.visible = false;
                if(this.effect_head_energy)
                    this.effect_head_energy.visible = false;
                if(this.effect_head_keep)
                    this.effect_head_keep.visible = false;
                break ;
        }
    },

    /**
     * 闪框特效 能量满 down
     */
    onHeadFire:function() {
        if(this.effect_head_fire) {
            this.effect_head_fire.visible = true;
//            this.effect_head_fire.gotoAndPlay("effect");
//            departJuggler.add(this.effect_head_fire);
            return ;
        }
        this.effect_head_fire = DragonBonesNode.create("skeleton_fight_fire_head", "texture_fight_fire_head", "effect_fight_fire_head");
        if(this.effect_head_fire) {
            this.effect_head_fire.setPosition(this.btn_head.width/2-2, this.btn_head.height/2+20);
            this.addChild(this.effect_head_fire, -2);

            this.effect_head_fire.gotoAndPlay("effect");
            departJuggler.add(this.effect_head_fire);
        }
    },

    /**
     * 闪框特效 能量满 up
     */
    onHeadEnergy:function() {
        if(this.effect_head_energy) {
            this.effect_head_energy.visible = true;
//            this.effect_head_energy.gotoAndPlay("effect");
//            departJuggler.add(this.effect_head_energy);
            return ;
        }
        this.effect_head_energy = DragonBonesNode.create("skeleton_fight_energy_light", "texture_fight_energy_light", "effect_fight_energy_light");
        if(this.effect_head_energy) {
            this.effect_head_energy.setPosition(this.btn_head.width/2, this.btn_head.height/2);
            this.addChild(this.effect_head_energy, 2);

            this.effect_head_energy.gotoAndPlay("effect");
            departJuggler.add(this.effect_head_energy);
        }
    },

    /**
     * 闪框特效 聚能
     */
    onHeadKeep:function() {
        if(this.effect_head_keep) {
            this.effect_head_keep.visible = true;
//            this.effect_head_keep.gotoAndPlay("effect");
//            departJuggler.add(this.effect_head_keep);
            return ;
        }
        this.effect_head_keep = DragonBonesNode.create("skeleton_fight_hero_keep", "texture_fight_hero_keep", "effect_fight_hero_keep");
        if(this.effect_head_keep) {
            this.effect_head_keep.setPosition(this.btn_head.width/2, this.btn_head.height/2);
            this.addChild(this.effect_head_keep, 3);

            this.effect_head_keep.gotoAndPlay("effect");
            departJuggler.add(this.effect_head_keep);
        }
    },

    /**
     * 闪框特效 没血
     */
    onHeadBlood:function() {
        if(this.effect_head_blood) {
            this.effect_head_blood.visible = true;
//            this.effect_head_blood.gotoAndPlay("effect");
//            departJuggler.add(this.effect_head_blood);
            return ;
        }
        this.effect_head_blood = DragonBonesNode.create("skeleton_fight_blood_light", "texture_fight_blood_light", "effect_fight_blood_light");
        if(this.effect_head_blood) {
            this.effect_head_blood.setPosition(this.btn_head.width/2, this.btn_head.height/2);
            this.addChild(this.effect_head_blood, 1);

            this.effect_head_blood.gotoAndPlay("effect");
            departJuggler.add(this.effect_head_blood);
        }
    },

    /**
     * 引导特效
     */
    onGuideGesture : function() {
        bGesture = true;
        if(this.effectGesture) {
            this.effectGesture.visible = true;
            this.effectGesture.gotoAndPlay("effect");
            departJuggler.add(this.effectGesture);
            return ;
        }
        this.effectGesture = DragonBonesNode.create("skeleton_guide_area", "texture_guide_area", "effect_guide_area");
        if(this.effectGesture) {
            this.effectGesture.setPosition(this.btn_head.width/2, this.btn_head.height/2);
            this.addChild(this.effectGesture, 4);

            this.effectGesture.gotoAndPlay("effect");
            departJuggler.add(this.effectGesture);

            var arrows = NumUnit.initImage(0, 0, UiRes.arrowsPointer, this.effectGesture, 0, 0, 1);
            var a2 = cc.MoveBy.create(0.5, cc.p(15, -15));
            var action2 = cc.RepeatForever.create(cc.Sequence.create(a2, a2.reverse()));
            arrows.runAction(action2);
        }
    },

    onExit:function() {
        if(this.effect_head_fire) {
            departJuggler.remove(this.effect_head_fire);
        }
        if(this.effect_head_energy) {
            departJuggler.remove(this.effect_head_energy);
        }
        if(this.effect_head_blood) {
            departJuggler.remove(this.effect_head_blood);
        }
        if(this.effect_head_keep) {
            departJuggler.remove(this.effect_head_keep);
        }
        if(this.effectGesture) {
            departJuggler.remove(this.effectGesture);
            bGesture = false;
        }
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
