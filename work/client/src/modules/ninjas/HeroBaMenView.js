/**
 * Created by Administrator on 2014/6/16.
 */

var HeroBaMenView = BaseLayer.extend({

    _hero:null,
    _bg:null,

    ctor:function(hero) {
        this._super();
        this._hero = hero;

        this.init();
        this.addArmatureHero(hero)
    },

    init:function () {

        var bg  = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.ninjia_baseboard, this);
        NumUnit.initBtnClose(bg.width - 10, bg.height - 10, bg, this.onClose, 0, this);
        this._bg = bg

        var bamenBg = NumUnit.initImage(bg.width/2 + 70, bg.height/2 + 135,  "#bamen.png", bg);

        this.sprite1 = NumUnit.initImage(bamenBg.width/2 + 105, bamenBg.height - 20,  "#bamen_icon_1.png", bamenBg);
        this.sprite2 = NumUnit.initImage(bamenBg.width/2 + 110, bamenBg.height - 62,  "#bamen_icon_2.png", bamenBg);
        this.sprite3 = NumUnit.initImage(bamenBg.width/2 - 105, bamenBg.height - 33,  "#bamen_icon_3.png", bamenBg);
        this.sprite4 = NumUnit.initImage(bamenBg.width/2 - 110, bamenBg.height - 70,  "#bamen_icon_4.png", bamenBg);
        this.sprite5 = NumUnit.initImage(bamenBg.width/2 - 105, bamenBg.height - 110,  "#bamen_icon_5.png", bamenBg);
        this.sprite6 = NumUnit.initImage(bamenBg.width/2 - 105, bamenBg.height - 153,  "#bamen_icon_6.png", bamenBg);
        this.sprite7 = NumUnit.initImage(bamenBg.width/2 + 105, bamenBg.height - 150,  "#bamen_icon_7.png", bamenBg);
        this.sprite8 = NumUnit.initImage(bamenBg.width/2 + 105, bamenBg.height - 105,  "#bamen_icon_8.png", bamenBg);

        // 升级道具
        var level = this._hero.bagate_level;
        var data = Config.bamen[level+1]

        this.leveltext = NumUnit.initLabel(bg.width/2 + 50, bg.height/2 + 250, bg, 26, "lv."+level, cc.color.WHITE, null, null, null, 0);

        // 下级升级属性
        //this.addprotext = NumUnit.initLabel(bg.width/2 + 70, bg.height/2 + 28, bg, 20, "AK+10", cc.color.WHITE);

        // 魂魄
        // var soul = gamePlayer.findSoul(this._hero.id);
        // var img_head = NumUnit.initClippingImage(bg.width/2 - 180, bg.height/2-10, "#head_" + this._hero.config.icon + ".jpg", "#bag_hun_iconlevel_" + soul.quality + ".png", UiRes.hun_mask, bg);
        // img_head.setScale(0.6)
        // this.soulcount = NumUnit.initLabel(img_head.x + 40, img_head.y-20, bg, 22, data.soul, cc.color.WHITE, null, null, null, 0);
        
        if(data){
            // 道具
            var item = Config.item[data.item_id];
            var itemImage = NumUnit.initImageTwo(bg.width/2 - 160, bg.height/2-170, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", bg);
            itemImage.setScale(0.45)
            this.soulcount = NumUnit.initLabel(itemImage.x + 30, itemImage.y-15, bg, 22, data.item_count, cc.color.WHITE, null, null, null, 0);

            // 金币
            var img_gold = NumUnit.initImage(bg.width/2-30, itemImage.y, UiRes.icon_gold, bg);
            img_gold.scaleX = img_gold.scaleY = 0.8;
            this.goldcount = NumUnit.initLabel(img_gold.x + 25, img_gold.y-15, bg, 22, data.gold, cc.color.WHITE, null, null, null, 0);

            // 钻石
            var img_stone = NumUnit.initImage(bg.width/2+140, img_gold.y, UiRes.icon_money, bg);
            img_stone.scaleX = img_stone.scaleY = 0.7;
            this.stonecount = NumUnit.initLabel(img_stone.x + 25, img_stone.y-15, bg, 22, data.stone, cc.color.WHITE, null, null, null, 0);

        }
        

        var updateBtn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, function() {
            this.updateLevel();
        }, this);
        this.updateBtn = updateBtn
        updateBtn.setPosition(bg.width/2, bg.height/2 - 240);
        bg.addChild(updateBtn)
        NumUnit.initLabelYellow(updateBtn.width/2, updateBtn.height/2, updateBtn, 26, LANSTR.BaMen_Update, cc.color.WHITE);

        var hp = 0
        var atk = 0
        var chak = 0
        var def = 0
        var chadef = 0
        var speed = 0
        this.hptext = NumUnit.initLabel(bg.width/2 - 170, bg.height/2 - 10, bg, 24, "HP+"+hp, cc.color.WHITE, null, null, null, 0);
        this.deftext = NumUnit.initLabel(bg.width/2+ 40, bg.height/2 - 10, bg, 24, "DEF+"+def, cc.color.WHITE, null, null, null, 0);

        this.atktext = NumUnit.initLabel(bg.width/2 - 170, bg.height/2 - 50, bg, 24, "ATK+"+atk, cc.color.WHITE, null, null, null, 0);
        this.cdeftext = NumUnit.initLabel(bg.width/2+ 40, bg.height/2 - 50, bg, 24, "C_DEF+"+chadef, cc.color.WHITE, null, null, null, 0);

        this.catktext = NumUnit.initLabel(bg.width/2 - 170, bg.height/2 - 90, bg, 24, "C_ATK+"+chak, cc.color.WHITE, null, null, null, 0);
        this.speedtext = NumUnit.initLabel(bg.width/2+ 40, bg.height/2 - 90, bg, 24, "SPEED+"+ Math.floor(speed*100) /100, cc.color.WHITE, null, null, null, 0);
        this.UpdateInfo();
    },

    // 更新忍者动画
    addArmatureHero: function(hero) {
        if (this.armatureHero)
        {
            juggler.remove(this.armatureHero);
            this.armatureHero.removeFromParent();
            this.armatureHero = null;
        }

        var icon_id = Hero.getHeroAwakenIconId(hero);

        var _this = this;

        _this.armatureHero = DragonBonesNode.create("skeleton_" + icon_id, "texture_" + icon_id, "character_" + icon_id);
        if (!_this.armatureHero)
            return;

        _this.armatureHero.setPosition(100, _this._bg.height/2 + 60);
        _this.armatureHero.scaleX = _this.armatureHero.scaleY = 1;
        _this._bg.addChild(_this.armatureHero, 1);
        _this.armatureHero.gotoAndPlay("wait");

        // 忍者动作还原
        var animationEnd = function(event) {
            if (event.getMovementID() != 'wait')
            {
                _this.armatureHero.gotoAndPlay("wait");
            }
        };

        juggler.add(_this.armatureHero);

        if (DragonBonesNode.hasNativeArmature())
        {
            var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
            _this.armatureHero.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, _this.armatureHero);
        } else
        {
            _this.armatureHero.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
        }
    },

    // 更新信息
    UpdateInfo: function(){
        var level = this._hero.bagate_level;
        var data = Config.bamen[level+1];
        this.leveltext.setString("lv."+level)

        if(data){
            this.soulcount.setString(data.item_count);
            this.goldcount.setString(data.gold);
            this.stonecount.setString(data.stone);
        }
        if(level >= 200){
            if(this.soulcount) this.soulcount.setVisible(false)
            if(this.goldcount) this.soulcount.setVisible(false)
            if(this.stonecount) this.soulcount.setVisible(false)
            this.updateBtn.setVisible(false)
        }

        //this.addprotext.setString(this.getNextLevelPro(data))

        var hp = 0
        var atk = 0
        var chak = 0
        var def = 0
        var chadef = 0
        var speed = 0
        for(var i = 1; i <= level; i++){
            var bamenData = Config.bamen[i]
            if(bamenData){
                hp += bamenData.hp;
                atk += bamenData.atk;
                chak += bamenData.chak;
                def += bamenData.def;
                chadef += bamenData.chadef;
                speed += bamenData.speed;
            }
        }

        this.hptext.setString("HP+"+hp)
        this.deftext.setString("DEF+"+def)
        this.atktext.setString("ATK+"+atk)
        this.cdeftext.setString("C_DEF+"+chadef)
        this.catktext.setString("C_ATK+"+chak)
        this.speedtext.setString("SPEED+"+ Math.floor(speed*100) /100)

        var index = Math.ceil(level/25)

        for(var i = 1; i <= 8; i++){
            if(i <= index){
                this["sprite"+i].setVisible(true);
            }
            else{
                this["sprite"+i].setVisible(false);
            }
        }

    },

    getNextLevelPro:function(data){
        var str = ""
        if(data.hp > 0) str += "HP+"+data.hp+"  "
        if(data.def > 0) str += "DEF+"+data.def+"  "
        if(data.atk > 0) str += "ATK+"+data.atk+"  "
        if(data.chadef > 0) str += "C_DEF+"+data.chadef+"  "
        if(data.chak > 0) str += "C_ATK+"+data.chak+"  "
        if(data.speed > 0) str += "SPEED+"+Math.floor(data.speed*100) /100+"  "

        return str;
    },

    // 修炼
    updateLevel:function(){
        // if(this._hero.bagate_level >= this._hero.level){
        //     NumUnit.prompts(LANSTR.BaMen_LevelTips);        
        //     return
        // }

        var _this  = this
        EventDispatcher.shared().addListener(SVRCMD.UpgradeBaMen, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeBaMen);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }

            _this.refreshInfo()
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UpgradeBaMen, [this._hero.id, this._hero.bagate_level+1]);
    },

    refreshInfo: function(){
        if(this._effect_hero_lv) {
            this._effect_hero_lv.visible = true;
            this._effect_hero_lv.gotoAndPlay("effect");
        } else {
            this._effect_hero_lv = NumUnit.onEffectOnce(this._bg, 100, this._bg.height/2 + 60, "skeleton_hero_up_4", "texture_hero_up_4", "effect_hero_up_4");
            this._effect_hero_lv.setLocalZOrder(1);
        }

        if (this._hero.link)
             this._hero = this._hero.link.getUnzipObj();
        else
            this._hero = this._hero.getUnzipObj();

        this.UpdateInfo();
        this.armatureHero.gotoAndPlay("win");
    },

    onExit: function(){
        EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
        if (this.armatureHero)
        {
            juggler.remove(this.armatureHero);
            this.armatureHero.removeFromParent();
            this.armatureHero = null;
        }

        if(this._effect_hero_lv) {
            juggler.remove(this._effect_hero_lv);
        }

        this._bamenList = []
    }
});