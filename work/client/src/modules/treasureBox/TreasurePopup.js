/**
 * Created by Administrator on 2014/7/11.
 */

var TreasurePopup = BaseLayer.extend({

    _index:0,           // 当前显示物品序列
    _boxTag:1,          // 当前打开宝箱类型
    _heroSouls:null,
    _btn_ok:null,
    _btn_again:null,
    _box_show:null,     // 卷轴特效
    _light_item:null,   // 所有物品特效 蓝、紫品质
    _btn_see : null,

    ctor:function(items, heroSouls, boxTag, btn_see, bag_use) {
        this.onEase = false;
        this._super();

        this._heroSouls = heroSouls;
        this._boxTag = boxTag;
        this._btn_see = btn_see;
        this._light_item = [];

        var btn_ok = this._btn_ok = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onCloseFrame, this);
        btn_ok.setPosition(WINSIZE.width/2, 50);
        btn_ok.setVisible(false);
        NumUnit.initLabelYellow(btn_ok.width/2, btn_ok.height/2, btn_ok, 30, LANSTR.TreasurePopup_sure);
        var menu = cc.Menu.create(btn_ok);
        menu.setPosition(0, 0);
        this.addChild(menu, 1);

        if(GameGuideStep > 4 && !bag_use) {
            btn_ok.x = WINSIZE.width / 2 - 150;
            var btn_again = this._btn_again = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function() {
                this.buyAgain(items.length);
            }, this);
            btn_again.setPosition(WINSIZE.width/2 + 150, 50);
            btn_again.setVisible(false);
            menu.addChild(btn_again);
            // T281: rương Chiến Thuật 1 lượt ra 10 món nhưng vẫn là "mua 1 lần" (server tính 1 lần phí)
            if(items.length == 10 && boxTag != BoxType.MYSTER_BOX)
                NumUnit.initLabelYellow(btn_again.width/2, btn_again.height/2, btn_again, Cache.languageConfig.TreasurePopup_btnagain, LANSTR.TreasurePopup_buyagainten);
            else
                NumUnit.initLabelYellow(btn_again.width/2, btn_again.height/2, btn_again, Cache.languageConfig.TreasurePopup_btnagain, LANSTR.TreasurePopup_buyagainone);
        }

        var imgs = [];          // 所有物品
        var img = null;
        var itemData = null;    // 物品信息

        var xx = WINSIZE.width/2;
        var yy = WINSIZE.height - 180;

        // 打乱排序
        var len = items.length;
        if(len > 1) {
            var item = items[len-1];
            var index = Math.floor(Math.random()*len);
            items[len-1] = items[index];
            items[index] = item;
        }

        for(var i in items) {
            var data = items[i];
            if(!data) {
                NumUnit.prompts(LANSTR.TreasurePopup_nofend);
                this.onClose();
                return ;
            }

            var name_label = null;

            if(data.type == BOXDROPTYPE_ITEM)          // 道具
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initImageTwo(xx, yy, "#item_" + itemData.icon_id + ".jpg", "#item_frame_" + itemData.quality + ".png", this, 2);
                img.tag = itemData.quality;
                name_label = NumUnit.initLabel(img.width/2, Cache.languageConfig.TreasurePopup_namePosY, img, Cache.languageConfig.TreasurePopup_nameSize, itemData.name, null, null, 140);
            }
            else if(data.type == BOXDROPTYPE_SOUL)     // 英雄魂魄
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initClippingImage(xx, yy, "#head_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, this, 2);
                img.tag = itemData.quality;
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
                name_label = NumUnit.initLabel(img.width/2, Cache.languageConfig.TreasurePopup_namePosY, img, Cache.languageConfig.TreasurePopup_nameSize, itemData.name, null, null, 140);
            }
            else if(data.type == BOXDROPTYPE_CHIP)     // 忍术碎片
            {
                itemData = gamePlayer.findItem(data.item_id);
                img = NumUnit.initClippingImage(xx, yy, "#equip_" + itemData.icon_id + ".jpg", "#bag_hun_iconlevel_" + itemData.quality + ".png", UiRes.hun_mask, this, 2);
                img.tag = itemData.quality;
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
                name_label = NumUnit.initLabel(img.width/2, Cache.languageConfig.TreasurePopup_namePosY, img, Cache.languageConfig.TreasurePopup_nameSize, itemData.name, null, null, 140);
            }
            else if(data.type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
            {
                itemData = Config.equip[data.item_id];
                img = NumUnit.initImageTwo(xx, yy, "#equip_" + itemData.img_id + ".jpg", "#item_frame_" + itemData.quality + ".png", this, 2);
                img.tag = itemData.quality;
                name_label = NumUnit.initLabel(img.width/2, Cache.languageConfig.TreasurePopup_namePosY, img, Cache.languageConfig.TreasurePopup_nameSize, itemData.name, null, null, 140);
            }
            else if(data.type == BOXDROPTYPE_HERO)     // 英雄
            {
                itemData = new Hero(Config.hero[data.item_id]);
                img = NumUnit.initImageTwo(xx, yy, "#head_" + itemData.config.icon + ".jpg", "#head_quality_" + itemData.quality.quality + ".png", this, 2);
                img.tag = data.item_id; // hero_id 记下 id > 4
                name_label = NumUnit.initLabel(img.width/2, Cache.languageConfig.TreasurePopup_namePosY, img, Cache.languageConfig.TreasurePopup_heroSize, itemData.config.name,null, null, 140);
            }

            if(name_label){
                name_label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
            }

            // 物品数量
            if(items[i].amount > 1)
                NumUnit.initLabel(img.width - 10, 15, img, Cache.languageConfig.TreasurePopup_heroSize, items[i].amount, null, null, 0,0,1);

            img.scaleX = img.scaleY = 0.2;
            img.setVisible(false);
            imgs.push(img);
        }

        this._index = 0;

        if(this._boxTag == BoxType.BRONZE_BOX) {
            NumUnit.initLabel(WINSIZE.width/2, WINSIZE.height-50, this, 28, LANSTR.TreasurePopup_tiantang, gameColor.gold);
        } else if(this._boxTag == BoxType.GOLD_BOX) {
            NumUnit.initLabel(WINSIZE.width/2, WINSIZE.height-50, this, 28, LANSTR.TreasurePopup_dongli, gameColor.gold);
        } else if(this._boxTag == BoxType.MYSTER_BOX) {
            NumUnit.initLabel(WINSIZE.width/2, WINSIZE.height-50, this, 28, LANSTR.TreasurePopup_zhanshu, gameColor.gold);
        } else if(this._boxTag == BoxType.BOREN_SHOP) {
            NumUnit.initLabel(WINSIZE.width/2, WINSIZE.height-50, this, 28, "", gameColor.gold);
        }

        this._box_show = DragonBonesNode.create("skeleton_box_show", "texture_box_show", "effect_box_show");
        if(this._box_show) {
            this._box_show.setPosition(WINSIZE.width/2, WINSIZE.height-180);
            this.addChild(this._box_show);

            this._box_show.gotoAndPlay("effect", -1,-1,1);
            juggler.add(this._box_show);
        }

        this.scheduleOnce(function() {
            this.showItems(imgs);
        }, 0.6);

        // 删除引导层
//        if(GameGuideStep == 2 || GameGuideStep == 3) {
        if(GameGuideStep == 3 || GameGuideStep == 4) {
            EventDispatcher.shared().dispatchEvent(EventConst.deleteMaskLayer, []);
        }
    },

    showItems:function(imgs) {
        var _this = this;
        var backFun = function() {

            if(_this._index >= imgs.length) {
                _this._btn_ok.setVisible(true);
                if(_this._btn_again)
                    _this._btn_again.setVisible(true);
                return ;
            }

            _this.showItems(imgs);
        };

        imgs[this._index].setVisible(true);

        var moveto = null;
        if(imgs.length == 1)
            moveto = cc.MoveTo.create(0.2, cc.p(WINSIZE.width/2, WINSIZE.height/2 - 50));
        else
            moveto = cc.MoveTo.create(0.2, cc.p(WINSIZE.width/2 + 150*(_this._index%5 - 2), WINSIZE.height/2 - 20 - 130*Math.floor(_this._index/5)));

        var scaleto = null;
        if(imgs[this._index].tag > 4)   // 是英雄 (头像较大)
            scaleto = cc.ScaleTo.create(0.2, 0.88, 0.88);
        else
            scaleto = cc.ScaleTo.create(0.2, 1.0, 1.0);

        var rotate = cc.RotateBy.create(0.2, 360);

        var callBack = cc.CallFunc.create(function() {

            if(imgs[this._index].tag == 3) {
                this._light_item[this._index] = NumUnit.onEffectforever(this, imgs[this._index].x, imgs[this._index].y, "skeleton_open_box_blue", "texture_open_box_blue", "effect_open_box_blue");
                this._light_item[this._index].scale = 0.7;
            } else if(imgs[this._index].tag == 4) {
                this._light_item[this._index] = NumUnit.onEffectforever(this, imgs[this._index].x, imgs[this._index].y, "skeleton_open_box_purple", "texture_open_box_purple", "effect_open_box_purple");
                this._light_item[this._index].scale = 0.7;
            }

            // 为英雄时
            if(imgs[this._index].tag > 10 && Config.hero[imgs[this._index].tag]) {
                var delay = cc.delayTime(0.4);
                var addFun = cc.callFunc(function() {
                    var hero = new Hero(Config.hero[imgs[this._index].tag]);
                    hero.initSkill();
                    var showHero = new BoxShowHero(hero, function(){

//                    if(GameGuideStep == 2)
//                        gameGuide.setGuideStep(3);
//                    else if(GameGuideStep == 3)
//                        gameGuide.setGuideStep(4);

                        backFun();
                    });
                    this.addChild(showHero, 5);
                    for(var i in this._heroSouls) {
                        if(hero.id == this._heroSouls[i]) {
                            showHero.toSoul();
                            break ;
                        }
                    }
                    this._index += 1;
                }, this);

                this.runAction(cc.sequence(delay, addFun));
                return ;
            }

            this._index += 1;

            backFun();
        }, this);

        var spawn = cc.Spawn.create(moveto, scaleto, rotate);
        imgs[this._index].runAction(cc.Sequence.create(spawn, callBack));

        // 设置引导步骤
//        if(GameGuideStep == 2)
//            gameGuide.setGuideStep(3);
//        else if(GameGuideStep == 3)
//            gameGuide.setGuideStep(4);
    },

    // 再买十本
    buyAgain: function(len) {
        if(len < 10)
            len = 1;
        this.onClose();

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BuyBox, [this._boxTag, len]);
    },

    onCloseFrame:function(){
        if(GameGuideStep == 3)
            gameGuide.onGuide(3, this._btn_see);

        EventDispatcher.shared().dispatchEvent(EventConst.updateBag);
        this.onClose();
    },

    onExit:function() {
        if(this._box_show)
            juggler.remove(this._box_show);
        for(var i in this._light_item) {
            if(this._light_item[i])
                juggler.remove(this._light_item[i]);
        }

        this._light_item = null;
        this._super();
    }
});