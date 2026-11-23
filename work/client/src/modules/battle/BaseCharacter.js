/**
 * Created by YanNX on 2014/5/13.
 */

/*
 基本战斗角色*/

var ORDINARY_BLOODBAR_ALTITUDE = 70;
var TAILS_BLOODBAR_ALTITUDE = 140;

var BaseCharacter = cc.Sprite.extend({

    //states
    actionState: null,
    _isReleasingSkill: null, //是否在放绝招状态

    //attributes
    hitPoints: null,
    armature: null,
    damage: null,

    //measurements
    centerToSides: null,
    centerToBottom: null,

    //同步数据模型位置开关
    syncDataPosition: true,

    //data
    data: null,
    _animationsArr: null,
    _buffEffectArr: null,

    //container
    _bloodLayer: null,
    _bloodDelay: null,
    bloodbar: null,

    bossEffectBg: null,

    /**
     * 帧频相关
     */
    frameRate: 24,
    lastRef: 0,
    lastupdate: 0,

    //action methods
    idle: function() {
        if (this.actionState != KACTIONSTATE_IDLE && this.actionState != KACTIONSTATE_KNOCKEDOUT)
        {
            this.actionState = KACTIONSTATE_IDLE;
            //            this.armature.gotoAndPlay("wait");
            this.armature.stopAllActions();
            this.armature.runAction(cc.CallFunc.create(function() {
                this.gotoAndPlay("wait");
            }, this.armature))
        }

    },

    walk: function() {
        if (this.actionState != KACTIONSTATE_WALK && this.actionState != KACTIONSTATE_KNOCKEDOUT)
        {
            this.actionState = KACTIONSTATE_WALK;
            //            this.armature.gotoAndPlay("run");
            this.armature.stopAllActions();
            this.armature.runAction(cc.CallFunc.create(function() {
                this.gotoAndPlay("run");
            }, this.armature))
        }
    },

    /**
     * 设置所有特效颜色（大招置灰）
     * @param color
     */
    setAnimationColor: function(color) {
        for (var i = 0; i < this._animationsArr.length; i++)
        {
            this._animationsArr[i].setColor(color);
        }
    },

    hurtWithDamage: function() {
        if (this.actionState != KACTIONSTATE_KNOCKEDOUT)
        {
            this.actionState = KACTIONSTATE_HURT;
            //            this.armature.gotoAndPlay("hit");
            this.armature.stopAllActions();
            this.armature.runAction(cc.CallFunc.create(function() {
                this.gotoAndPlay("hit");
            }, this.armature))
        }
    },

    knockout: function() {
        this.actionState = KACTIONSTATE_KNOCKEDOUT;
        this.armature.setVisible(true);
        this.armature.stopAllActions();
        //        this.armature.gotoAndPlay("death", -1, -1, 1);
        this.armature.runAction(cc.CallFunc.create(function() {
            this.gotoAndPlay("death", -1, -1, 1);
        }, this.armature));
        this.clearBuffEffect();
        this._bloodLayer.setVisible(false);
        SoundManager.playEffect("res/deadSound/dead_" + this.data.hero.config.id + ".mp3");
    },

    win: function() {
        // J395 (A4): nhân vật đã chết trong engine (máu <= 0) không ăn mừng — cho ngã như chết thường.
        if (this.data && typeof this.data.getHp == "function" && this.data.getHp() <= 0)
        {
            if (this.actionState != KACTIONSTATE_KNOCKEDOUT) FightDataManager.instance().checkCharacterDead(this);
            return;
        }
        if (this.actionState != KACTIONSTATE_WIN)
        {
            this.actionState = KACTIONSTATE_WIN;
            //            this.armature.gotoAndPlay("win");
            this.armature.stopAllActions();
            this.armature.runAction(cc.CallFunc.create(function() {
                this.gotoAndPlay("win");
            }, this.armature))
        }
    },

    /**
     * 根据方向移动位置
     */
    walkWithDirection: function() {

        //如果正在被推开，不响应
        if (!this.syncDataPosition)
        {
            return;
        }
        this.walk();

        //如果目标位置正被挤开，不做转向判断
        if (this.data.crowd != 0)
        {
            return;
        }

        if (this.actionState == KACTIONSTATE_WALK)
        {
            var direction = cc.pSub(this.targetPosition, this.getPosition());
            if (!direction) return;

            if (direction.x > 0)
            {
                this.scaleX = 1;
            } else if (direction.x < 0)
            {
                this.scaleX = -1;
            }
        }

    },

    addBuffEffect: function(effect, id, zOrder) {
        if (this._buffEffectArr[id])
        {
            this.removeBuffEffect(id, true);
        }
        this.addChild(effect, zOrder ? 1 : -2);
        this._buffEffectArr[id] = effect;
    },

    removeBuffEffect: function(id, dispose) {
        if (this._buffEffectArr[id])
        {
            juggler.remove(this._buffEffectArr[id]);
            juggler.removeTweens(this._buffEffectArr[id]);
            skillJuggler.remove(this._buffEffectArr[id]);
            skillJuggler.removeTweens(this._buffEffectArr[id]);
            this._buffEffectArr[id].visible = false;
            this._buffEffectArr[id].removeFromParent(dispose ? dispose : true);
            this._buffEffectArr[id] = null;
            delete this._buffEffectArr[id];
        }
    },

    /**
     * 清除所有BUFF特效
     */
    clearBuffEffect: function() {
        if (this.bossEffectBg)
        {
            juggler.remove(this.bossEffectBg);
            this.bossEffectBg.removeFromParent();
            this.bossEffectBg = null;
        }

        for (var i in this._buffEffectArr)
        {
            juggler.remove(this._buffEffectArr[i]);
            juggler.removeTweens(this._buffEffectArr[i]);
            skillJuggler.remove(this._buffEffectArr[i]);
            skillJuggler.removeTweens(this._buffEffectArr[i]);
            this._buffEffectArr[i].removeFromParent();
            this._buffEffectArr[i] = null;
            delete this._buffEffectArr[i];
        }
        this._buffEffectArr = {};
    },

    /**
     * 增加特效
     * @param effect
     */
    addAnimation: function(effect, isAdd, isDownLayer) {
        if (isAdd)
        {
            if (isDownLayer) //是否放置在底层
            {
                this.addChild(effect, -1);
            } else
            {
                this.addChild(effect);
            }
        }
        this._animationsArr.push(effect);
    },

    /**
     * 删除特效
     * @param effect
     */
    removeAnimation: function(effect) {
        var index = this._animationsArr.indexOf(effect);
        if (index >= 0)
        {
            this._animationsArr.splice(index, 1);
            juggler.remove(effect);
            juggler.removeTweens(effect);
            skillJuggler.remove(effect);
            skillJuggler.removeTweens(effect);
            effect.removeFromParent();
        }
    },

    /**
     * 清除所有特效
     */
    clearAnimations: function() {
        while (this._animationsArr.length > 0)
        {
            this.removeAnimation(this._animationsArr[0]);
        }
    },

    ctor: function(data) {
        this.data = data;
        this._super();
    },

    init: function() {
        var bRec = false;
        if (this._super())
        {

            this._animationsArr = [];
            this._buffEffectArr = {};

            this.setCascadeColorEnabled(true);
            this.setCascadeOpacityEnabled(true);

            var modelId = Hero.getModelId(this.data.hero)
            var dragonBonesNode = DragonBonesNode.create("skeleton_" + modelId, "texture_" + modelId, "character_" + modelId);
            // J365b: thiếu model thức tỉnh ⇒ thử model gốc
            if (!dragonBonesNode && String(modelId) !== String(this.data.hero.config.icon)) {
                modelId = this.data.hero.config.icon;
                dragonBonesNode = DragonBonesNode.create("skeleton_" + modelId, "texture_" + modelId, "character_" + modelId);
            }
            // J371d: model chưa nạp (vd Thông Linh Thú 18003–18005 gọi giữa trận) ⇒ không dựng nhân vật thay vì ném
            // "Cannot read properties of null (reading 'setPosition')"; create() trả null, nơi gọi đã bỏ qua null.
            if (!dragonBonesNode) {
                cc.log("[BaseCharacter] thiếu model skeleton_" + modelId);
                return false;
            }
            this.armature = dragonBonesNode;
            this.armature.setPosition(0, -65);

            var self = this;
            var armatureEventFuc = function(event) {
                var name = event.getMovementID();
                if (name.indexOf("attack") == 0 || name == "hit")
                {
                    self.idle();
                }
            };
            if (cc.sys.isNative)
            {
                var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, armatureEventFuc);
                this.armature.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, dragonBonesNode);
            } else
            {
                this.armature.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, armatureEventFuc);
            }

            this.centerToSides = this.data.centerToSides;
            this.setPosition(this.data.getCurPosition());
            this.targetPosition = cc.p();

            //            NumUnit.initImage(this.armature.x, this.armature.y, UiFightRes.shadow_hero, this, -1);    // 阴影

            // 如果是boss 加特效
            if (this.data.isboss)
            {
                this.bossEffectBg = DragonBonesNode.create("skeleton_effect_boss_halo", "texture_effect_boss_halo", "effect_boss_halo");
                this.addChild(this.bossEffectBg);
                this.bossEffectBg.setPosition(this.armature.x, this.armature.y);
                this.bossEffectBg.gotoAndPlay("wait");
                juggler.add(this.bossEffectBg);
            }

            this.addChild(dragonBonesNode);

            this.actionState = KACTIONSTATE_IDLE;
            this.armature.gotoAndPlay("wait");
            this._isReleasingSkill = false;

            //血条
            this._bloodLayer = cc.Sprite.create();
            this.addChild(this._bloodLayer);
            if (this.data.hero.config.type == Hero.TROOP_TAIL)
            {
                this._bloodLayer.setPosition(cc.p(0, TAILS_BLOODBAR_ALTITUDE));
            } else
            {
                this._bloodLayer.setPosition(cc.p(0, ORDINARY_BLOODBAR_ALTITUDE));
            }
            var blood_bg = cc.Sprite.create("#bar_panel.jpg");
            blood_bg.setPosition(0, 0);
            blood_bg.touchEnabled = false;

            var isag = false;
            if (BattleManager.shared().isBattleInRunning)
            {
                isag = BattleManager.shared().isAgUnit(this.data);
                this.data.isag = isag;
            } else
            {
                var curScene = cc.director.getRunningScene();
                if (curScene instanceof ReplayScene)
                {
                    isag = curScene.layer.isAgUnit(this.data);
                } else
                {
                    isag = this.data.isag;
                }
            }

            var bar = isag ? cc.Sprite.create("#bar_green.png") : cc.Sprite.create("#bar_red.png");
            bar.setCascadeOpacityEnabled(true);
            this.bloodbar = cc.ProgressTimer.create(bar);
            this.bloodbar.setCascadeOpacityEnabled(true);
            this.bloodbar.setAnchorPoint(cc.p(0, 0));
            this.bloodbar.setType(cc.ProgressTimer.TYPE_BAR);
            this.bloodbar.x = blood_bg.x;
            this.bloodbar.y = blood_bg.y;
            this.bloodbar.midPoint = cc.p(0, 0.5);   //进度条动画的起始位置，默认是图片的中点。如果想从头开始加载，必须改成（0，y）
            this.bloodbar.barChangeRate = cc.p(1, 0);    //沿x轴方向加载，y轴不变
            this.bloodbar.setPercentage(100);
            this.bloodbar.touchEnabled = false;
            blood_bg.addChild(this.bloodbar);

            this._bloodLayer.addChild(blood_bg);
            this._bloodLayer.setCascadeOpacityEnabled(true);
            this._bloodLayer.setVisible(false);

            bRec = true;
        }

        return bRec;
    },

    /**
     * 同步位置
     * @param dt
     */
    update: function(dt) {
        if (this.syncDataPosition)
        {
            if (this.data.movingToTarget)
            {
                if (this.data.viewScale != undefined && this.data.viewScale != 0)
                {
                    this.scaleX = this.data.viewScale;
                } else if (this.actionState != KACTIONSTATE_WALK)
                {
                    if (this.data.idea && this.data.idea.target)
                    {
                        var t = this.data.idea.target;
                        if (t.id == -1 || t.id == this.data.id)
                        {
                            t = this.data.nearlyEnemy(BattleManager.shared().battleModle, false, false);
                            if (t == null)
                            {
                                t = this.data.getAliveEnemy(BattleManager.shared().battleModle, false, false)[0];
                            }
                        }
                        if (t)
                        {
                            if (t.getCurPosition().x > this.data.getCurPosition().x)
                            {
                                this.scaleX = 1;
                            } else if (t.getCurPosition().x < this.data.getCurPosition().x)
                            {
                                this.scaleX = -1;
                            }
                        }
                    }
                }
                this.walk();
            } else
            {
                if (this.actionState == KACTIONSTATE_WALK)
                {
                    this.idle();
                }
            }
            var currentPosition = this.data.getCurPosition();
            if (this.x !== currentPosition.x || this.y !== currentPosition.y) this.setPosition(currentPosition);
        }
        if (this.armature)
        {
            if (this.frameRate >= 24)
            {
                this.armature.update(dt);
            } else
            {
                if (this.lastRef <= 0)
                {
                    this.lastRef = 0;
                    this.armature.update(dt);
                    this.lastRef += Math.floor(1000 / this.frameRate);
                }

                this.lastRef -= this.lastupdate == 0 ? 0 : (Cache.getServerTime() - this.lastupdate);
            }
        }

        this.lastupdate = Cache.getServerTime();
    },

    /**
     * 更新血条
     *
     */
    updateHpBar: function() {
        if (this.actionState == KACTIONSTATE_KNOCKEDOUT) return;
        //同步血条
        juggler.removeTweens(this._bloodLayer);
        this._bloodLayer.setVisible(true);
        //        juggler.tween(this._bloodLayer, 1, {opacity:255});
        //        this._bloodLayer.stopAllActions();
        if (this._bloodDelay)
            juggler.remove(this._bloodDelay);
        this._bloodDelay = juggler.delayCall(function() {
            //            juggler.tween(this, 0.2, {opacity:0});
            this.setVisible(false);
        }, 1, this._bloodLayer);

        this.bloodbar.setPercentage(this.data.getHp() / this.data.getMaxHp() * 100);
    },

    onExit: function() {
        this.clearBuffEffect();
        juggler.removeTweens(this._bloodLayer);
        if (this._bloodDelay)
        {
            juggler.remove(this._bloodDelay);
        }
        this._super();
    },

    getIsReleasingSkill: function() {
        return this._isReleasingSkill;
    },

    setFrameRate: function(fr) {
        this.frameRate = fr;
    },

    setIsReleasingSkill: function(value) {
        if (this._isReleasingSkill == value) return;
        this._isReleasingSkill = value;
        if (value)
        {
            for (var i in this._animationsArr)
            {
                if (juggler.containsTweens(this._animationsArr[i])) continue;
                skillJuggler.add(this._animationsArr[i]);
            }
            for (i in this._buffEffectArr)
            {
                if (juggler.containsTweens(this._buffEffectArr[i])) continue;
                skillJuggler.add(this._buffEffectArr[i]);
            }
        }
    }

});

BaseCharacter.create = function(data) {
    var chara = new BaseCharacter(data);
    if (chara && chara.init())
    {
        return chara;
    }
    return null;
};

var _pro = BaseCharacter.prototype;
cc.defineGetterSetter(_pro, "isReleasingSkill", _pro.getIsReleasingSkill, _pro.setIsReleasingSkill);
