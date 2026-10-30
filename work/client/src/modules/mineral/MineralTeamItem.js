/**
 * Created by Administrator on 2014/10/13.
 */

ccui.Layout.extend = cc.Class.extend;

var MineralTeamItem = ccui.Layout.extend({

    _hero : null,
    _choosedImg : null,
    _isDefault : false,  // 属于默认阵容
    _defTxt : null,
    _sendTxt : null,
    _grey : null,
    _lockImg : null,
    _type : null,

    ctor : function (hero, army, type) {
        this._super();

        this._hero = hero;
        this._type = type;
        this.anchorX = this.anchorY = 0.5;

        var icon_id = Hero.getHeroAwakenIconId(this._hero);

        var itemBg = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", function() {
            cc.log(this._hero.config.name);
            this.onClickFrame();
        }, this);

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width/2, itemBg.height/2);
        this.addChild(itemBg);

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._hero.level);
        icon_lv.scale = 0.8;

        var kuangImg = NumUnit.initImage(itemBg.x, itemBg.y, "#head_quality_" + this._hero.quality.quality + ".png", this);

        this._grey = new cc.LayerColor(cc.color(0,0,0,100), 114, 114);
        this._grey.setPosition(-8, -8);
        this.addChild(this._grey, 3);
        this._grey.visible = false;
        this._lockImg = NumUnit.initImage(this.width - 22, this.height - 22, resPlist.lock, this, 4);
        this._lockImg.setScale(0.55);
        this._lockImg.visible = false;

        this._choosedImg = NumUnit.initImage(this.width - 20, this.height/2 - 20, MapRes.icon_choosed, this, 2);
        this._choosedImg.visible = false;

        this._defTxt = NumUnit.initLabel(this.width/2, 20, this, Cache.languageConfig.MineralView_defing, LANSTR.Mineral_defing, cc.color.RED);
        this._sendTxt = NumUnit.initLabel(this.width/2, 20, this, Cache.languageConfig.MineralView_defing, LANSTR.Mineral_sending, cc.color.RED);
        this._defTxt.setLocalZOrder(2);
        this._sendTxt.setLocalZOrder(2);
        this._defTxt.visible = false;
        this._sendTxt.visible = false;

        // 掠夺 都可以选择
        if(this._type == MineralData.TYPE_PLUNDER)
            this._isDefault = true;

        // 默认阵容
        if(army) {
            for(var i in army) {
                if(this._hero.id == army[i].id) {
                    this._isDefault = true;
                    this._hero.ischoosed = true;
                    this._grey.setVisible(true);
                    this._choosedImg.setVisible(true);
                    break ;
                }
            }
        }

        // 非默认阵容
        if(!this._isDefault) {
            if(this._hero.idle == Hero.CAMP_STATUS) { // 派遣中
                this._grey.setVisible(true);
                this._sendTxt.setVisible(true);
            } else if(this._hero.idle == Hero.MINING_STATUS) { // 防守中
                this._grey.setVisible(true);
                this._defTxt.setVisible(true);
            }
        }

        // 更新被item被选中状态
        EventDispatcher.shared().addListener(EventConst.updateHeroChoosedStatus, function(cmd, data) {
            this.updateItemStatus();
        }, this);
        EventDispatcher.shared().addListener(SVRCMD.Hero, function(cmd, packet) {
            if (pkgReader.getPkgError(packet)) return;
            var hero = packet.data && packet.data.hero;
            if (hero && hero.hero_id == this._hero.id && hero.status >= 0) {
                this._hero.idle = hero.status;
                this.updateItemStatus();
            }
        }, this);
        this.updateItemStatus();
    },

    onClickFrame : function () {
        if(!this._isDefault && this._hero.idle == Hero.CAMP_STATUS) {
            NumUnit.prompts(LANSTR.Mineral_issendingerror);
        } else if(!this._isDefault && this._hero.idle == Hero.MINING_STATUS) {
            var treasure_id = 0;
            for(var i in MineralData.heros) {
                if(MineralData.heros[i].hero_id == this._hero.id) {
                    treasure_id = MineralData.heros[i].treasure_id;
                }
            }
            if(treasure_id == 0) {
                NumUnit.prompts(LANSTR.Mineral_nofindherohold);
                return ;
            }

            var _this = this;
            NumUnit.confirm(LANSTR.Mineral_isdefback, function() {
                EventDispatcher.shared().addListener(SVRCMD.HeroRecall, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.HeroRecall);
                    var errorcode = pkgReader.getPkgError(data);
                    Loading.remove();
                    if (errorcode) {
                        return;
                    }
                    for(var i in MineralData.heros) {
                        if(MineralData.heros[i].hero_id == _this._hero.id) {
                            MineralData.heros.splice(i, 1);
                            break ;
                        }
                    }
                    _this._hero.idle = Hero.IDLE_STATUS;
                    _this.updateItemStatus();
                }, _this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.HeroRecall, [treasure_id, _this._hero.id]);
            }, true);

        } else {
            EventDispatcher.shared().dispatchEvent(EventConst.chooseHero, [this._hero]);
        }
    },

    updateItemStatus : function () {
        this._grey.setVisible(false);
        this._choosedImg.setVisible(false);
        this._sendTxt.setVisible(false);
        this._defTxt.setVisible(false);
        this._lockImg.setVisible(!this._isDefault &&
            (this._hero.idle == Hero.CAMP_STATUS || this._hero.idle == Hero.MINING_STATUS));

        if(this._hero.ischoosed) {     // 正常选择
            this._grey.setVisible(true);
            this._choosedImg.setVisible(true);
        } else if(!this._isDefault) {
            if(this._hero.idle == Hero.CAMP_STATUS) { // 派遣中
                this._grey.setVisible(true);
                this._sendTxt.setVisible(true);
            } else if(this._hero.idle == Hero.MINING_STATUS) { // 防守中
                this._grey.setVisible(true);
                this._defTxt.setVisible(true);
            }
        }
    },

    onExit : function () {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});