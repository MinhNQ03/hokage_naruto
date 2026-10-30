/**
 * Created by Administrator on 2014/5/20.
 */

ccui.Layout.extend = cc.Class.extend;

var HeroItemRender = ccui.Layout.extend({

    littleEquips:null,
    _hero : null,
    _txt_soul : null,
    _tail_ball : null,  // 尾兽小球
    _index : 0,

    /**
     * creates a new menu item image
     * @hero    Hero
     * @target  主场景
     */
    ctor:function(heros, index, target) {
        this._super();

        this.littleEquips = [];
        this._hero = heros[index];
        this.anchorX = this.anchorY = 0.5;

        var _this = this;
        var itemBg = NumUnit.initButtonUI(resPlist.ninjia_kuang_up, resPlist.ninjia_kuang_down, function() {
            cc.log(_this._hero.config.name);

            if(_this._hero.status == Hero.HERO_HAD) {       // 已获得，打开界面
                var partner = new PartnerMain(heros, index);
                target.addChild(partner, 20); // 加至主场景 res_main
            } else {              // 未获得，魂魄满时召唤，刷新忍者列表
                if(_this._hero.soul >= _this._hero.config.sum_soul)
                {
                    EventDispatcher.shared().addListener(SVRCMD.Hero, function(cmd, data) {
                        var errorcode = pkgReader.getPkgError(data);
                        if (errorcode) {
                            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Hero);
                            Loading.remove();
                            return;
                        }
                        // 查看是否是未召唤英雄
                        if(_this._hero.id != data.data.hero.hero_id) {
                            return ;
                        }
                        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Hero);
                        EventDispatcher.shared().dispatchEvent(EventConst.callSoul, data);
                    }, this);

                    EventDispatcher.shared().addListener(SVRCMD.UseItem,function(cmd,data) {
                        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UseItem);
                        var errorcode = pkgReader.getPkgError(data);
                        if (errorcode) {
                            Loading.remove();
                            return;
                        }
                        this.updateTailsInfo();
                    }, this);

                    Loading.add();
                    Netty.shared().sendPackage(SVRCMD.UseItem, [gamePlayer.findSoulID(_this._hero.id), _this._hero.id, _this._hero.config.sum_soul]);
                } else {
                    var coming = new SoulComingView(_this._hero);
                    target.addChild(coming, 20);
                }
            }

        }, this);

//        this.setContentSize(cc.size(itemBg.width, itemBg.height));
        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);

        var icon_id = Hero.getHeroAwakenIconId(_this._hero);

        var img_head = NumUnit.initImage(67, itemBg.height/2, "#head_" + icon_id + ".jpg", this);
        var img_quality = NumUnit.initImage(img_head.x, img_head.y, "#head_quality_" + _this._hero.quality.quality + ".png", this);
        var name_frame = NumUnit.initImage(245, this.height - 40, resPlist.name_frame, this);
        var txt_name = NumUnit.initLabel(name_frame.width/2, name_frame.height/2, name_frame, Cache.languageConfig.HeroItemRender_nameSize, this._hero.config.name);
        //var pretty_line = NumUnit.initImage(txt_name.x, txt_name.y - 17, resPlist.pretty_line, name_frame);
        var icon_lv = NumUnit.initImage(img_head.x-img_head.width/2+10, img_head.y-img_head.height/2+10, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._hero.level);
        icon_lv.scale = 0.8;

        NumUnit.initImage(155, itemBg.height-40, "#hero_type_" + this._hero.config.hero_type + ".png", this); // 五行属性

        // 更新等级
        EventDispatcher.shared().addListener(EventConst.updateHero, function() {
            txt_lv.setString(_this._hero.level);
            img_quality.setSpriteFrame("head_quality_" + _this._hero.quality.quality + ".png");
        }, this);

        // 根据是否获得 显示不同
        if(this._hero.status == Hero.HERO_HAD) {
            this.updateEquip();
            this.updateTails();

            // 穿装备时更新
            EventDispatcher.shared().addListener(EventConst.updateEquip, function() {
                this._hero._equips = this._hero.link._equips;
                this.updateEquip();
                this.updateTails();
            }, this);

            EventDispatcher.shared().addListener(SVRCMD.UpgradeQuality,function(cmd,data){
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }
                if(this._hero.link)
                    this._hero = this._hero.link.getUnzipObj();
                else
                    this._hero = this._hero.getUnzipObj();
            },this);

        } else {
            var per = this._hero.soul / this._hero.config.sum_soul * 100;

            var hunBottom = NumUnit.initImage(220, 30, resPlist.progressbar_hun_board, this);

            if(per >= 100) {
                per = 100;
                NumUnit.initLabelLight(hunBottom.x, hunBottom.y + 25, this, 20, LANSTR.HeroItemRender_kezhaohuan);
            }

            var hunTop = cc.ProgressTimer.create(cc.Sprite.create(resPlist.progressbar_hun));
            hunTop.setType(cc.ProgressTimer.TYPE_BAR);
            hunTop.x = hunBottom.x;
            hunTop.y = hunBottom.y;
            hunTop.midPoint = cc.p(0, 0.5);
            hunTop.barChangeRate = cc.p(1, 0);
            hunTop.setPercentage(per);
            this.addNode(hunTop);

            this._txt_soul = NumUnit.initLabel(220, 30, this, 20, LANSTR.HeroItemRender_soul + this._hero.soul + "/" + this._hero.config.sum_soul);

            // 扫荡时 物品更新
            EventDispatcher.shared().addListener(EventConst.updateEquip, function() {
                _this._hero.soul = gamePlayer.findSoulNum(_this._hero.id);
                _this._txt_soul.setString(LANSTR.HeroItemRender_soul + _this._hero.soul + "/" + _this._hero.config.sum_soul);
                hunTop.setPercentage(this._hero.soul / this._hero.config.sum_soul * 100);

                if(_this._hero.soul >= _this._hero.config.sum_soul) {
                    NinjaMainLayer.needUpdate = true;   // 刷新伙伴界面
                }
            }, this);
        }
    },

    // 更新装备
    updateEquip:function() {

        if(this.littleEquips.length > 0) {
            for(var index in this.littleEquips) {
                this.littleEquips[index].removeAllChildren(true);
            }
        } else {
            this.littleEquips = [];
            for(var i = 1; i <= 6; i++) {
                this.littleEquips[i] = NumUnit.initImage(108 + i * 33, 25, resPlist.kuang_little, this, 2);
            }
        }


        var equips = this._hero.getEquip()
        if(equips)
        {
            for(var i = 1; i <= 6; i++) {
                var equip = this._hero.getEquip()[i];
                if(equip.status != Equip.EQUIP_NONE) {
                    var icon = NumUnit.initImageTwo(this.littleEquips[i].width/2, this.littleEquips[i].height/2, "#equip_" + equip.config.img_id + ".jpg", "#item_frame_" + equip.config.quality + ".png", this.littleEquips[i]);
                    icon.scaleX = icon.scaleY = 0.3;
                } else {
                    if((gamePlayer.findEquipNum(equip.id) || gamePlayer.findForgeResult(equip)) && this._hero.quality.quality <= Hero.QUALITY_AWAKENTWO) {
                        if(equip.config.level > this._hero.level || equip.config.quality > this._hero.quality.quality)
                            NumUnit.initImage(this.littleEquips[i].width/2, this.littleEquips[i].height/2, resPlist.add_blue, this.littleEquips[i]);
                        else
                            NumUnit.initImage(this.littleEquips[i].width/2, this.littleEquips[i].height/2, resPlist.add_green, this.littleEquips[i]);
                    }
                }
            }
        }
    },

    // 尾兽小圆圈
    updateTails:function() {
        if(!this._tail_ball) {
            this._tail_ball = cc.Node.create();
            this._tail_ball.setPosition(145, 58);
            this.addNode(this._tail_ball, 1);
        }
        
        this._tail_ball.removeAllChildren(true);

        for(var i = 0; i < 9; i++) {
            if(!this._hero.beasts[Tails.TAILS_ID_ONE + i])
                break ;
            var ball = NumUnit.initImage(20*i, 0, resPlist.tails_icon, this._tail_ball);
            ball.scale = 0.2;
        }
    },

    // 合成新英雄时 尾兽更新
    updateTailsInfo:function() {
        EventDispatcher.shared().addListener(SVRCMD.BeastInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BeastInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            var beasts = data.data["Beasts"];
            for (var id in beasts) {
                for (var hero_id in gamePlayer.getHeros) {
                    var hero = gamePlayer.getHeros[hero_id];
                    if (hero.id == id) {
                        hero.beasts = [];
                        for (var i in beasts[id]) {
                            hero.beasts[beasts[id][i]["beast_id"]] = new Tails(Config.beast[beasts[id][i]["beast_id"]][beasts[id][i]["lv"]]);
                            hero.beasts[beasts[id][i]["beast_id"]].exp = beasts[id][i]["exp"];
                        }
                        break;
                    }
                }
            }

            EventDispatcher.shared().dispatchEvent(EventConst.updateNinjaView);
        }, this);

        Netty.shared().sendPackage(SVRCMD.BeastInfo, []);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }

});