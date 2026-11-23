/**
 * Created by YanNX on 2014/7/18.
 */

/**
 * 技能类型
 * @type {number}
 */
var SKILL_TYPE_NORMAL = 0; //普通有飞行目标类型
var SKILL_TYPE_NOTARGETBUTPATH = 1; //无目标有弹道类型
var SKILL_TYPE_NOTARGETORPATH = 2; //无目标无弹道类型
var SKILL_TYPE_BOTTOMNFRONT = 3; //特殊全屏技能类型（fly配定点最上层, hurt最下层）
var SKILL_TYPE_SHADOWRESTRAIN = 4; //影子束缚术
var SKILL_TYPE_MULTITARGETS_FLYEFFECT = 5; //多目标飞行特效(无目标无弹道类型)
var SKILL_TYPE_RANDOMFLYEFFECT = 6; //多个飞行特效随机
var SKILL_TYPE_FLYFRONT = 7; //飞行特效最上层
var SKILL_TYPE_NORMAL_REVERSED = 8; //普通飞行目标（倒转：从目标飞向施法者）
var SKILL_TYPE_GHOST = 9; //特殊佩恩饿鬼道技能
var SKILL_TYPE_SAKURA = 10; //小樱飞手掌技能
var SKILL_TYPE_GHOSTSEAL = 11; //三代尸鬼封印技能
var SKILL_TYPE_CUBEFLYEFFECT = 12; //土影立方体技能
var SKILL_TYPE_TWOFLYEFFECT = 13; //水影喷雾等两个fly特效
var SKILL_TYPE_MULTITARGETSASYNCHRONOUSLY = 14; //多目标弹道异步施放（一尾大）
var SKILL_TYPE_MULTIFLY_UPNDOWN = 15; //多个fly特效,将占用所有hurt字段（山椒鱼半藏）
var SKILL_TYPE_FLYDOWN = 16; //飞行特效最下层
var SKILL_TYPE_CONNECT_SPECIAL = 17; //水影特效双方连接

var _skillHelperInstance = null;

var SkillHelper = cc.Class.extend({
    /**
     * 播放飞行特效
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playFlyEffect: function(skillEffectInfo, character, action) {
        skillEffectInfo = this.skinFxInfo(skillEffectInfo, character); // J366: skin ⇒ hiệu ứng riêng
        //飞行特效
        if (skillEffectInfo.fly_effect_id)
        {

            switch (skillEffectInfo.type)
            {

                case SKILL_TYPE_NORMAL:
                    this.playNormalFlyEffect(skillEffectInfo, action, character);
                    break;
                case SKILL_TYPE_NOTARGETBUTPATH:
                    this.playNoTargetButPathFlyEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_NOTARGETORPATH:
                    this.playNoTargetNoPathFlyEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_BOTTOMNFRONT:
                    this.playBottomNFrontEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_SHADOWRESTRAIN:
                    this.playShadowRestrainEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_MULTITARGETS_FLYEFFECT:
                    this.playMultiTargetsFlyEffects(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_FLYFRONT:
                    this.playFlyFrontEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_NORMAL_REVERSED:
                    this.playNormalFlyEffect(skillEffectInfo, action, character, true);
                    break;
                case SKILL_TYPE_GHOST:
                    this.playSpecialGhostSkill(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_SAKURA:
                    this.playSpecialFlyHand(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_GHOSTSEAL:
                    this.playGhostSealEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_CUBEFLYEFFECT:
                    this.playCubeFlyEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_TWOFLYEFFECT:
                    this.playTwoFlyEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_MULTITARGETSASYNCHRONOUSLY:
                    this.playMultiTargetsAsynchronously(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_MULTIFLY_UPNDOWN:
                    this.playTwoFlyEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_FLYDOWN:
                    this.playFlyDownEffect(skillEffectInfo, character, action);
                    break;
                case SKILL_TYPE_CONNECT_SPECIAL:
                    this.playSpecialConnectEffect(skillEffectInfo, character, action);
                    break;
            }
        }
        if (skillEffectInfo.type == SKILL_TYPE_RANDOMFLYEFFECT)
        {
            this.playRandomFlyEffect(skillEffectInfo, character, action);
        }
    },

    /**
     * 水影连接特效特殊技能
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playSpecialConnectEffect: function(skillEffectInfo, character, action) {
        var flySpriteArr = [];
        var zorder = character.getLocalZOrder() + 2;
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
        var curScene = cc.director.getRunningScene();
        flySpriteArr.push(action.target);

        if (action.appendTargets && action.appendTargets.length) //多个攻击目标
        {
            flySpriteArr = flySpriteArr.concat(action.appendTargets);
        }
        var self = this;
        var createEffect = function(character, skillEffectInfo) {
            var casterEffect = self.getArmatureAnimation(skillEffectInfo.hurt_id_1, "effect");
            if (casterEffect)
            {
                var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
                casterEffect.gotoAndPlay("");
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(casterEffect);
                }
                juggler.add(casterEffect);
                casterEffect.setScaleX(dir);
                var desPos = cc.pAdd(character.getPosition(), cc.p(skillEffectInfo.hurt_posX_1 * dir, skillEffectInfo.hurt_posY_1));
                character.addAnimation(casterEffect);
                curScene.layer._animationLayer.addChild(casterEffect, zorder); //为了保证特效在人物层之上
                casterEffect.setPosition(desPos);
                return casterEffect;
            }
            return null;
        };
        var casterEffect = createEffect(character, skillEffectInfo);

        for (var i in flySpriteArr)
        {
            if (skillEffectInfo.fly_type)
            {
                var target = FightDataManager.instance().getCharacterById(flySpriteArr[i].id);
                if (!target) continue;
                var targetDir = target.scaleX > 0 ? 1 : -1; //角色的方向
                var desPos = cc.pAdd(flySpriteArr[i].getCurPosition(), cc.p(skillEffectInfo.fly_posX * targetDir, skillEffectInfo.fly_posY));
                var curPos = cc.pAdd(character.getPosition(), cc.p(skillEffectInfo.fly_posX * dir, skillEffectInfo.fly_posY));
                var distance = cc.pDistance(desPos, curPos);
                //使用骨骼特效
                var effectId = skillEffectInfo.fly_effect_id;
                var flyArmature = this.getArmatureAnimation(effectId, "effect");
                if (!flyArmature) continue;
                flyArmature.setPosition(curPos);
                flyArmature.setRotation(-Math.atan2(desPos.y - curPos.y, desPos.x - curPos.x) * 180 / Math.PI);
                flyArmature.setScaleX(distance / 346);
                character.addAnimation(flyArmature);
                curScene.layer._animationLayer.addChild(flyArmature, zorder - 1); //为了保证特效在人物层之上并在施法特效之后

                juggler.add(flyArmature);
                //释放大招时放入单独的juggler
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(flyArmature);
                }

                flyArmature.gotoAndPlay("");
                var hurtEffect = createEffect(target, skillEffectInfo);

                this.onAnimationComplete(flyArmature, character, function() {
                    arguments[0].removeAnimation(arguments[2]);
                    arguments[1].removeAnimation(arguments[3]);
                }, [target, character, hurtEffect, casterEffect]);
            }
        }

    },


    /**
     * 飞行特效在最下层
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playFlyDownEffect: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        var desPos = null;
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向

        if (skillEffectInfo.fly_type)
        {
            //上层
            var effectId = skillEffectInfo.fly_effect_id;
            if (effectId > 0)
            {
                var flyArmature = this.getArmatureAnimation(effectId, "effect");
                if (flyArmature)
                {
                    flyArmature.setAnchorPoint(0.5, 0.5);
                    desPos = cc.p(action.target.getCurPosition().x + skillEffectInfo.fly_posX * dir, action.target.getCurPosition().y + skillEffectInfo.fly_posY);
                    flyArmature.setPosition(desPos);
                    flyArmature.setScaleX(dir > 0 ? 1 : -1);

                    flyArmature.gotoAndPlay("");
                    juggler.add(flyArmature);
                    //释放大招时放入单独的juggler
                    if (character.isReleasingSkill)
                    {
                        skillJuggler.add(flyArmature);
                    }
                    character.addAnimation(flyArmature);
                    curScene.layer._animationDownLayer.addChild(flyArmature);
                    this.onAnimationComplete(flyArmature, character);
                }
            }
        }
    },

    /**
     * 山椒鱼半藏特殊技能（hurt字段特效作为上下两层）
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playMultiFlyUpNDownEffect: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        var desPos = null;
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向

        if (skillEffectInfo.fly_type)
        {
            //上层
            var effectId = skillEffectInfo.hurt_id_1;
            if (effectId > 0)
            {
                var flyArmature = this.getArmatureAnimation(effectId, "effect");
                if (flyArmature)
                {
                    flyArmature.setAnchorPoint(0.5, 0.5);
                    desPos = cc.p(action.target.getCurPosition().x + skillEffectInfo.fly_posX * dir, action.target.getCurPosition().y + skillEffectInfo.hurt_posY_1);
                    flyArmature.setPosition(desPos);
                    flyArmature.setScaleX(dir > 0 ? 1 : -1);

                    flyArmature.gotoAndPlay("");
                    juggler.add(flyArmature);
                    //释放大招时放入单独的juggler
                    if (character.isReleasingSkill)
                    {
                        skillJuggler.add(flyArmature);
                    }
                    character.addAnimation(flyArmature);
                    curScene.layer._animationLayer.addChild(flyArmature);
                    this.onAnimationComplete(flyArmature, character);
                }
            }

            //下层
            effectId = skillEffectInfo.hurt_id_2;
            if (effectId > 0)
            {
                var downArmature = this.getArmatureAnimation(effectId, "effect");
                if (downArmature)
                {
                    desPos = cc.p(action.target.getCurPosition().x + skillEffectInfo.hurt_posX_1 * dir, action.target.getCurPosition().y + skillEffectInfo.hurt_posY_2);
                    downArmature.setPosition(desPos);
                    downArmature.setScaleX(dir > 0 ? 1 : -1);

                    downArmature.gotoAndPlay("");
                    juggler.add(downArmature);
                    //释放大招时放入单独的juggler
                    if (character.isReleasingSkill)
                    {
                        skillJuggler.add(downArmature);
                    }
                    character.addAnimation(downArmature);
                    curScene.layer._animationDownLayer.addChild(downArmature);
                    this.onAnimationComplete(downArmature, character);
                }
            }
        }
    },

    /**
     * 多目标弹道异步施放特效
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playMultiTargetsAsynchronously: function(skillEffectInfo, character, action) {
        var repeatTimes = parseFloat(zip_inflate(action.skill.config.dam_times));
        var intervalTime = parseFloat(zip_inflate(action.skill.config.mutidam_time));
        this.playNormalFlyEffect(skillEffectInfo, action, character);
        if (repeatTimes - 1 > 0)
        {
            var delayCall = DelayedCall.create(this.playNormalFlyEffect, intervalTime / 1000, this, [skillEffectInfo, action, character]);
            delayCall.repeatCount = repeatTimes - 1;
            juggler.add(delayCall);
            //释放大招时放入单独的juggler
            if (character.isReleasingSkill)
            {
                skillJuggler.add(delayCall);
            }
        }
    },


    /**
     * 有两个fly特效时
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playTwoFlyEffect: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
        var effectId = skillEffectInfo.fly_effect_id;
        var desPos = cc.p(character.x + skillEffectInfo.fly_posX * dir, character.y + skillEffectInfo.fly_posY);
        var targetPos = action.target.getCurPosition();
        var angle = -Math.atan2(targetPos.y - desPos.y, targetPos.x - desPos.x) * 180 / Math.PI;
        var distance = cc.pDistance(targetPos, desPos);

        if (skillEffectInfo.fly_type)
        {
            var flyArmature = this.getArmatureAnimation(effectId, "effect");
            if (!flyArmature) return;

            if (angle < -90 || angle > 90)
            {
                flyArmature.setScaleY(-1);
            }
            flyArmature.setRotation(angle);
            flyArmature.setScaleX(distance / 410);

            flyArmature.gotoAndPlay("");
            juggler.add(flyArmature);
            //释放大招时放入单独的juggler
            if (character.isReleasingSkill)
            {
                skillJuggler.add(flyArmature);
            }

            character.addAnimation(flyArmature);
            curScene.layer._characterLayer.addChild(flyArmature, character.getLocalZOrder());
            this.onAnimationComplete(flyArmature, character);

            flyArmature.setPosition(desPos);
        } else
        {
            var frames = NumUnit.getFramesByPrefix("effect_" + skillEffectInfo.fly_effect_id);
            if (!frames) return;
            var effect = MovieClip.create(frames);
            effect.setScaleX(dir);
            effect.setPosition(desPos);
            character.addAnimation(effect);
            curScene.layer._characterLayer.addChild(effect, character.getLocalZOrder());

            if (angle < -90 || angle > 90)
            {
                effect.setScaleY(-1);
            }
            effect.setRotation(angle);

            var tween = Tween.create(effect, effect.numFrames() / 24);
            tween.animate("currentFrame", effect.numFrames() - 0.001);
            tween.onComplete = function() {
                arguments[0].removeAnimation(this.target());
            };
            tween.onCompleteArgs = [character];
            juggler.add(tween);
            //释放大招时放入单独的juggler
            if (character.isReleasingSkill)
            {
                skillJuggler.add(tween);
            }
        }
    },

    /**
     * 土影大招立方体飞行特效
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playCubeFlyEffect: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
        var effectId = skillEffectInfo.fly_effect_id;
        var flySpriteArr = [];
        flySpriteArr.push(action.target);
        if (action.appendTargets && action.appendTargets.length) //多个攻击目标
        {
            flySpriteArr = flySpriteArr.concat(action.appendTargets);
        }

        for (var i in flySpriteArr)
        {

            var desPos = cc.pSub(flySpriteArr[i].getCurPosition(), cc.p(0, 60));
            var curPos = cc.pAdd(character.getPosition(), cc.p(skillEffectInfo.fly_posX * dir, skillEffectInfo.fly_posY));

            var cube = cc.Sprite.create("#effect_" + effectId + ".png");
            cube.scale = 0.1;
            cube.setPosition(curPos);
            var route_type = skillEffectInfo.fly_route_type;
            var flyTime = cc.pDistance(curPos, desPos) / skillEffectInfo.fly_speed;
            character.addAnimation(cube);
            curScene.layer._characterLayer.addChild(cube, character.getLocalZOrder());
            var tween = this.getTweenByRouteType(route_type, cube, flyTime, desPos);
            tween.animate("rotation", 360);
            tween.animate("scale", 0.6);
            tween.onComplete = function() {
                arguments[0].removeAnimation(this.target());
            };
            tween.onCompleteArgs = [character];
            juggler.add(tween);
            //释放大招时放入单独的juggler
            if (character.isReleasingSkill)
            {
                skillJuggler.add(tween);
            }
        }
    },

    /**
     * 尸鬼封尽技能
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playGhostSealEffect: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        var target = FightDataManager.instance().getCharacterById(action.target.id);
        if (!target) return;
        var dir = target.scaleX > 0 ? 1 : -1; //角色的方向
        var effectId = skillEffectInfo.fly_effect_id;
        if (effectId > 0)
        {
            var flyArmature = this.getArmatureAnimation(effectId, "effect");
            if (flyArmature)
            {
                flyArmature.gotoAndPlay("");
                juggler.add(flyArmature);
                //释放大招时放入单独的juggler
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(flyArmature);
                }
                flyArmature.setScaleX(dir);

                var desPos = cc.p(action.target.getCurPosition().x + skillEffectInfo.fly_posX * dir, action.target.getCurPosition().y + skillEffectInfo.fly_posY);
                character.addAnimation(flyArmature);
                curScene.layer._characterLayer.addChild(flyArmature, target.getLocalZOrder() - 1);
                this.onAnimationComplete(flyArmature, character);

                flyArmature.setPosition(desPos);
            }
        }
        var frontEffect = skillEffectInfo.hurt_id_1;
        if (frontEffect > 0)
        {
            var frontArmature = this.getArmatureAnimation(frontEffect, "effect");
            if (frontArmature)
            {
                frontArmature.gotoAndPlay("");
                juggler.add(frontArmature);
                //释放大招时放入单独的juggler
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(frontArmature);
                }
                frontArmature.setScaleX(dir);

                var desPos = cc.p(action.target.getCurPosition().x + skillEffectInfo.hurt_posX_1 * dir, action.target.getCurPosition().y + skillEffectInfo.hurt_posY_1);
                character.addAnimation(frontArmature);
                curScene.layer._characterLayer.addChild(frontArmature, target.getLocalZOrder());
                this.onAnimationComplete(frontArmature, character);
                frontArmature.setPosition(desPos);
            }
        }
    },

    /**
     * 小樱特殊飞掌技能
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playSpecialFlyHand: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        var target = FightDataManager.instance().getCharacterById(action.target.id);
        if (!target) return;
        var dir = target.scaleX > 0 ? 1 : -1; //角色的方向
        var effectId = skillEffectInfo.fly_effect_id;
        if (effectId > 0)
        {
            var desPos = action.target.getCurPosition();
            var curPos = cc.p(character.getPosition().x + skillEffectInfo.fly_posX * dir, character.getPosition().y + skillEffectInfo.fly_posY);
            var flySprite = cc.Sprite.create("#effect_" + skillEffectInfo.fly_effect_id + "_01.png");
            var flyTime = cc.pDistance(curPos, desPos) / skillEffectInfo.fly_speed;
            flySprite.scale = 0.5;
            flySprite.setPosition(curPos);
            character.addAnimation(flySprite);
            curScene.layer._characterLayer.addChild(flySprite, character.getLocalZOrder());

            var tween = Tween.create(flySprite, flyTime);
            tween.moveTo(desPos.x, desPos.y);
            tween.animate("scale", 1);
            tween.onComplete = function() {
                arguments[0].removeAnimation(this.target());
            };
            juggler.add(tween);
            //释放大招时放入单独的juggler
            if (character.isReleasingSkill)
            {
                skillJuggler.add(tween);
            }
            tween.onCompleteArgs = [character];
        }
    },

    /**
     * 播放特殊佩恩饿鬼道技能
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playSpecialGhostSkill: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        var target = FightDataManager.instance().getCharacterById(action.target.id);
        if (!target) return;
        var dir = target.scaleX > 0 ? 1 : -1; //角色的方向

        if (skillEffectInfo.fly_type)
        {
            var effectId = skillEffectInfo.fly_effect_id;
            if (effectId > 0)
            {
                var curPos = cc.pAdd(target.getPosition(), cc.p(skillEffectInfo.fly_posX * dir, skillEffectInfo.fly_posY));
                var flyEffect = this.getArmatureAnimation(effectId, "effect");
                var desPos = cc.p(character.x, character.y);

                flyEffect.setPosition(curPos);
                flyEffect.gotoAndPlay("effect");
                flyEffect.setScaleX(character.scaleX);

                juggler.add(flyEffect);
                //释放大招时放入单独的juggler
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(flyEffect);
                }

                var self = this;
                var onComplete = function() {
                    var tween = self.getTweenByRouteType(route_type, flyEffect, flyTime, desPos);
                    tween.onComplete = function() {
                        arguments[0].removeAnimation(this.target());
                        var buffEffect = SkillHelper.instance().getArmatureAnimation(2021, "effect");
                        if (buffEffect)
                        {
                            buffEffect.gotoAndPlay("effect");
                            buffEffect.setPosition(cc.p(0, -60));
                            juggler.add(buffEffect);
                            //释放大招时放入单独的juggler
                            if (arguments[0].isReleasingSkill)
                            {
                                skillJuggler.add(buffEffect);
                            }
                            arguments[0].addAnimation(buffEffect, true);
                            SkillHelper.instance().onAnimationComplete(buffEffect, arguments[0]);
                        }
                    };
                    tween.onCompleteArgs = [character];
                    juggler.add(tween);
                    //释放大招时放入单独的juggler
                    if (character.isReleasingSkill)
                    {
                        skillJuggler.add(tween);
                    }
                };

                var route_type = skillEffectInfo.fly_route_type;
                var flyTime = cc.pDistance(curPos, desPos) / skillEffectInfo.fly_speed;
                character.addAnimation(flyEffect);
                curScene.layer._characterLayer.addChild(flyEffect, target.getLocalZOrder());
                if (cc.sys.isNative)
                {
                    var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.COMPLETE, onComplete);
                    flyEffect.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, flyEffect);
                } else
                {
                    flyEffect.addEventListener(dragonBones.events.AnimationEvent.COMPLETE, onComplete);
                }
            }
        }
    },

    /**
     * fly特效一直在最上层
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playFlyFrontEffect: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        var desPos = null;
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向

        if (skillEffectInfo.fly_type)
        {
            //上层
            var effectId = skillEffectInfo.fly_effect_id;
            if (effectId > 0)
            {
                var flyArmature = this.getArmatureAnimation(effectId, "effect");
                if (flyArmature)
                {
                    flyArmature.setAnchorPoint(0.5, 0.5);
                    desPos = cc.p(action.target.getCurPosition().x + skillEffectInfo.fly_posX * dir, action.target.getCurPosition().y + skillEffectInfo.fly_posY);
                    flyArmature.setPosition(desPos);
                    flyArmature.setScaleX(dir > 0 ? 1 : -1);

                    flyArmature.gotoAndPlay("");
                    juggler.add(flyArmature);
                    //释放大招时放入单独的juggler
                    if (character.isReleasingSkill)
                    {
                        skillJuggler.add(flyArmature);
                    }
                    character.addAnimation(flyArmature);
                    curScene.layer._animationLayer.addChild(flyArmature);
                    this.onAnimationComplete(flyArmature, character);
                }
            }
        }
    },

    /**
     * 播放无目标有弹道飞行特效
     * @param skillEffectInfo
     * @param character
     */
    playNoTargetButPathFlyEffect: function(skillEffectInfo, character, action) {
        var desPos = action.target.getCurPosition();
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
        var curScene = cc.director.getRunningScene();
        var curPos = cc.p(character.getPosition().x + skillEffectInfo.fly_posX * dir, character.getPosition().y + skillEffectInfo.fly_posY);

        var flySprite = null;
        if (skillEffectInfo.fly_type)
        {
            flySprite = this.getArmatureAnimation(skillEffectInfo.fly_effect_id, "effect");
            flySprite.gotoAndPlay("");
        } else
        {
            var flyFrames = NumUnit.getFramesByPrefix("effect_" + skillEffectInfo.fly_effect_id);
            flySprite = MovieClip.create(flyFrames);
        }
        flySprite.setPosition(curPos);
        flySprite.setRotation(-Math.atan2(desPos.y - curPos.y, desPos.x - curPos.x) * 180 / Math.PI);
        var flyTime = cc.pDistance(curPos, desPos) / skillEffectInfo.fly_speed;
        juggler.add(flySprite);
        //释放大招时放入单独的juggler
        if (character.isReleasingSkill)
        {
            skillJuggler.add(flySprite);
        }
        character.addAnimation(flySprite);
        curScene.layer._characterLayer.addChild(flySprite, character.getLocalZOrder());

        var tween = Tween.create(flySprite, flyTime);
        tween.moveTo(desPos.x, desPos.y);
        var self = this;
        tween.onComplete = function() {
            arguments[0].removeAnimation(this.target());
            self.playPointedHurtEffect(arguments[1], arguments[2], 1, arguments[3]);
        };
        juggler.add(tween);
        //释放大招时放入单独的juggler
        if (character.isReleasingSkill)
        {
            skillJuggler.add(tween);
        }
        tween.onCompleteArgs = [character, skillEffectInfo, character, action];
    },

    /**
     * 播放特殊全屏技能（fly在最上层，hurt在最下层）
     */
    playBottomNFrontEffect: function(skillEffectInfo, character, action) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        var desPos = null;
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向

        if (skillEffectInfo.fly_type)
        {
            //上层
            var effectId = skillEffectInfo.fly_effect_id;
            if (effectId > 0)
            {
                var flyArmature = this.getArmatureAnimation(effectId, "effect");
                if (flyArmature)
                {
                    flyArmature.setAnchorPoint(0.5, 0.5);
                    desPos = cc.p(action.target.getCurPosition().x + skillEffectInfo.fly_posX * dir, action.target.getCurPosition().y + skillEffectInfo.fly_posY);
                    flyArmature.setPosition(desPos);
                    flyArmature.setScaleX(dir > 0 ? 1 : -1);

                    flyArmature.gotoAndPlay("");
                    juggler.add(flyArmature);
                    //释放大招时放入单独的juggler
                    if (character.isReleasingSkill)
                    {
                        skillJuggler.add(flyArmature);
                    }
                    character.addAnimation(flyArmature);
                    curScene.layer._animationLayer.addChild(flyArmature);
                    this.onAnimationComplete(flyArmature, character);
                }
            }

            //下层
            effectId = skillEffectInfo.hurt_id_1;
            if (effectId > 0)
            {
                var downArmature = this.getArmatureAnimation(effectId, "effect");
                if (downArmature)
                {
                    desPos = cc.p(action.target.getCurPosition().x + skillEffectInfo.hurt_posX_1 * dir, action.target.getCurPosition().y + skillEffectInfo.hurt_posY_1);
                    downArmature.setPosition(desPos);
                    downArmature.setScaleX(dir > 0 ? 1 : -1);

                    downArmature.gotoAndPlay("");
                    juggler.add(downArmature);
                    //释放大招时放入单独的juggler
                    if (character.isReleasingSkill)
                    {
                        skillJuggler.add(downArmature);
                    }
                    character.addAnimation(downArmature);
                    curScene.layer._animationDownLayer.addChild(downArmature);
                    this.onAnimationComplete(downArmature, character);
                }
            }
        }
    },

    /**
     * 播放无目标无弹道飞行特效
     * @param skillEffectInfo
     * @param character
     */
    playNoTargetNoPathFlyEffect: function(skillEffectInfo, character, action) {
        var offsetX = skillEffectInfo.fly_posX;
        var offsetY = skillEffectInfo.fly_posY;
        var effectType = skillEffectInfo.fly_type;
        var effectId = skillEffectInfo.fly_effect_id;
        var needTarget = skillEffectInfo.fly_need_target;
        this.playPointedIdEffect(character, action, effectId, effectType, offsetX, offsetY, needTarget);
    },

    /**
     * 播放指定id特效（只限无目标无弹道飞行特效）
     * @param character
     * @param action
     * @param effectId
     * @param effectType
     * @param offsetX
     * @param offsetY
     * @param needTarget
     * @param isAlwaysTop 是否总在最上层
     */
    playPointedIdEffect: function(character, action, effectId, effectType, offsetX, offsetY, needTarget, isAlwaysTop) {
        var curScene = cc.director.getRunningScene();
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向

        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;
        var desPos = null;
        var target = FightDataManager.instance().getCharacterById(action.target.id);

        if (effectType)
        {
            //使用骨骼特效
            var flyArmature = this.getArmatureAnimation(effectId, "effect");
            if (!flyArmature) return;

            flyArmature.gotoAndPlay("");
            juggler.add(flyArmature);
            //释放大招时放入单独的juggler
            if (character.isReleasingSkill)
            {
                skillJuggler.add(flyArmature);
            }
            flyArmature.setScaleX(dir);

            desPos = cc.p(action.target.getCurPosition().x + offsetX * dir, action.target.getCurPosition().y + offsetY);
            character.addAnimation(flyArmature);
            if (isAlwaysTop)
            { //是否显示在最上层
                curScene.layer._animationLayer.addChild(flyArmature);
            } else
            {
                curScene.layer._characterLayer.addChild(flyArmature, target ? target.getLocalZOrder() : character.getLocalZOrder());
            }
            this.onAnimationComplete(flyArmature, character);

            flyArmature.setPosition(desPos);
            return;
        }

        var frames = NumUnit.getFramesByPrefix("effect_" + effectId);
        if (!frames) return;
        var effect = MovieClip.create(frames);

        if (needTarget)
        {
            desPos = cc.p(action.target.getCurPosition().x + offsetX * dir, action.target.getCurPosition().y + skillEffectInfo.fly_posY);
        } else
        {//如果不需要目标直接加在施法者身上
            desPos = cc.pAdd(character.getPosition(), cc.p(offsetX * dir, offsetY));
        }

        effect.setScaleX(dir);
        effect.setPosition(desPos);
        character.addAnimation(effect);
        if (isAlwaysTop)
        { //是否显示在最上层
            curScene.layer._animationLayer.addChild(effect);
        } else
        {
            curScene.layer._characterLayer.addChild(effect, target ? target.getLocalZOrder() : character.getLocalZOrder());
        }

        var tween = Tween.create(effect, effect.numFrames() / 24);
        tween.animate("currentFrame", effect.numFrames() - 0.001);
        tween.onComplete = function() {
            arguments[0].removeAnimation(this.target());
        };
        tween.onCompleteArgs = [character];
        juggler.add(tween);
        //释放大招时放入单独的juggler
        if (character.isReleasingSkill)
        {
            skillJuggler.add(tween);
        }

    },

    /**
     * 发送多目标飞行特效
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playMultiTargetsFlyEffects: function(skillEffectInfo, character, action) {
        var desPos = null;
        var flySpriteArr = [];
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
        var curScene = cc.director.getRunningScene();

        if (action.target.id > 0)
        {
            flySpriteArr.push(action.target);
        }
        if (action.appendTargets && action.appendTargets.length) //多个攻击目标
        {
            flySpriteArr = flySpriteArr.concat(action.appendTargets);
        }
        var armaturesTemp = [];
        for (var i in flySpriteArr)
        {
            if (skillEffectInfo.fly_type)
            {
                //使用骨骼特效
                var effectId = skillEffectInfo.fly_effect_id;
                var flyArmature = this.getArmatureAnimation(effectId, "effect");
                if (!flyArmature) continue;
                var target = FightDataManager.instance().getCharacterById(flySpriteArr[i].id);
                if (!target) continue;
                desPos = cc.p(flySpriteArr[i].getCurPosition().x + skillEffectInfo.fly_posX * dir, flySpriteArr[i].getCurPosition().y + skillEffectInfo.fly_posY);
                flyArmature.setScaleX(dir);
                flyArmature.setPosition(desPos);
                flyArmature.gotoAndPlay("");
                juggler.add(flyArmature);
                //释放大招时放入单独的juggler
                if (target.isReleasingSkill)
                {
                    skillJuggler.add(flyArmature);
                }
                target.addAnimation(flyArmature);
                curScene.layer._characterLayer.addChild(flyArmature, target.getLocalZOrder());
                armaturesTemp.push({ effect: flyArmature, target: target });

                var onComplete = function(event) {
                    var target = null;
                    if (cc.sys.isNative)
                    {
                        target = event.getArmature();
                    } else
                    {
                        target = event.getArmature().getDisplay().getParent();
                    }
                    for (var key in armaturesTemp)
                    {
                        if (armaturesTemp[key].effect == target)
                        {
                            armaturesTemp[key].effect.visible = false;
                            juggler.delayCall(function() {
                                this.removeAnimation(arguments[0]);
                            }, 0.1, armaturesTemp[key].target, [armaturesTemp[key].effect]);
                            delete armaturesTemp[key];
                            break;
                        }
                    }
                };
                if (cc.sys.isNative)
                {
                    var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, onComplete);
                    flyArmature.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, flyArmature);
                } else
                {
                    flyArmature.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, onComplete);
                }
            }
        }
    },

    /**
     * 多个飞行特效随机
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playRandomFlyEffect: function(skillEffectInfo, character, action) {
        var desPos = null;
        var flySpriteArr = [];
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
        flySpriteArr.push(action.target);
        var curScene = cc.director.getRunningScene();

        if (action.appendTargets && action.appendTargets.length) //多个攻击目标
        {
            flySpriteArr = flySpriteArr.concat(action.appendTargets);
        }
        var armaturesTemp = [];
        for (var i in flySpriteArr)
        {
            var index = Math.floor(Math.random() * 2) + 1;
            if (skillEffectInfo["hurt_type_" + index])
            {
                //使用骨骼特效
                var effectId = skillEffectInfo["hurt_id_" + index];
                var flyArmature = this.getArmatureAnimation(effectId, "effect");
                if (!flyArmature) continue;
                var target = FightDataManager.instance().getCharacterById(flySpriteArr[i].id);
                if (!target) continue;
                desPos = cc.p(flySpriteArr[i].getCurPosition().x + skillEffectInfo["hurt_posX_" + index] * dir, flySpriteArr[i].getCurPosition().y + skillEffectInfo["hurt_posY_" + index]);
                flyArmature.setPosition(desPos);
                flyArmature.gotoAndPlay("");
                juggler.add(flyArmature);
                //释放大招时放入单独的juggler
                if (target.isReleasingSkill)
                {
                    skillJuggler.add(flyArmature);
                }
                flyArmature.setScaleX(dir);
                target.addAnimation(flyArmature);
                curScene.layer._characterLayer.addChild(flyArmature, target.getLocalZOrder());

                armaturesTemp.push({ effect: flyArmature, target: target });

                var onComplete = function(event) {
                    var target = null;
                    if (cc.sys.isNative)
                    {
                        target = event.getArmature();
                    } else
                    {
                        target = event.getArmature().getDisplay().getParent();
                    }
                    for (var key in armaturesTemp)
                    {
                        if (armaturesTemp[key].effect == target)
                        {
                            juggler.delayCall(function() {
                                this.removeAnimation(arguments[0]);
                            }, 0.1, armaturesTemp[key].target, [armaturesTemp[key].effect]);
                            delete armaturesTemp[key];
                            break;
                        }
                    }
                };

                if (cc.sys.isNative)
                {
                    var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, onComplete);
                    flyArmature.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, flyArmature);
                } else
                {
                    flyArmature.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, onComplete);
                }
            }
        }
    },


    /**
     * 释放正常飞行特效
     * @param skillEffectInfo
     * @param action
     * @param character
     * @param isreversed 是否轨迹倒转
     */
    playNormalFlyEffect: function(skillEffectInfo, action, character, isreversed) {

        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
        var curScene = cc.director.getRunningScene();

        if (skillEffectInfo.fly_need_target) //是否需要目标
        {
            var flySpriteArr = [];
            flySpriteArr.push(action.target);
            if (action.appendTargets && action.appendTargets.length) //多个攻击目标
            {
                flySpriteArr = flySpriteArr.concat(action.appendTargets);
            }

            for (var i in flySpriteArr)
            {
                var desPos = cc.pSub(flySpriteArr[i].getCurPosition(), cc.p(40 * dir, 0));
                //如果是佐井放蛇和迪达拉放蜘蛛（目标点放脚下）
                if (skillEffectInfo.id == 20303 || skillEffectInfo.id == 20312)
                {
                    desPos = cc.pSub(desPos, cc.p(-40 * dir, 60));
                }
                var curPos = cc.pAdd(character.getPosition(), cc.p(skillEffectInfo.fly_posX * dir, skillEffectInfo.fly_posY));
                //交换位置（从目标飞到施法者）
                if (isreversed)
                {
                    var tempPos = curPos;
                    curPos = desPos;
                    desPos = tempPos;
                    delete tempPos;
                }
                var flyEffect = null;

                if (skillEffectInfo.fly_type)
                {
                    flyEffect = this.getArmatureAnimation(skillEffectInfo.fly_effect_id, "effect");
                    if (!flyEffect) continue;
                    flyEffect.gotoAndPlay("");
                } else
                {
                    var flyFrames = NumUnit.getFramesByPrefix("effect_" + skillEffectInfo.fly_effect_id);
                    if (!flyFrames) continue;
                    flyEffect = MovieClip.create(flyFrames);
                }

                flyEffect.setPosition(curPos);
                var angle = -Math.atan2(desPos.y - curPos.y, desPos.x - curPos.x) * 180 / Math.PI;
                if (angle < -90 || angle > 90)
                {
                    flyEffect.setScaleY(-1);
                }
                flyEffect.setRotation(angle);

                juggler.add(flyEffect);
                //释放大招时放入单独的juggler
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(flyEffect);
                }

                var route_type = skillEffectInfo.fly_route_type;
                var flyTime = cc.pDistance(curPos, desPos) / skillEffectInfo.fly_speed;
                character.addAnimation(flyEffect);
                curScene.layer._characterLayer.addChild(flyEffect, character.getLocalZOrder());
                var tween = this.getTweenByRouteType(route_type, flyEffect, flyTime, desPos);
                tween.onComplete = function() {
                    arguments[0].removeAnimation(this.target());
                };
                tween.onCompleteArgs = [character];
                juggler.add(tween);
                //释放大招时放入单独的juggler
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(tween);
                }
            }

        }
        else if (skillEffectInfo.fly_type)
        {
            //使用骨骼特效
            var effectId = skillEffectInfo.fly_effect_id;
            var flyArmature = this.getArmatureAnimation(effectId, "effect");
            if (!flyArmature) return;
            flyArmature.setPosition(character.getPosition().x + (skillEffectInfo.fly_posX * dir), character.getPosition().y + skillEffectInfo.fly_posY);
            flyArmature.setScaleX(dir > 0 ? 1 : -1)
            this.onAnimationComplete(flyArmature, curScene.layer);
            juggler.add(flyArmature);
            //释放大招时放入单独的juggler
            if (character.isReleasingSkill)
            {
                skillJuggler.add(flyArmature);
            }

            flyArmature.gotoAndPlay("");
            curScene.layer.addAnimation(flyArmature);
        }
    },

    getTweenByRouteType: function(route_type, flyEffect, flyTime, desPos) {
        var tween = Tween.create(flyEffect, flyTime);
        switch (route_type)
        {
            case 2:
                var p1 = flyEffect.getPosition();
                var p2 = cc.p(p1.x - ((p1.x - desPos.x) / 2), p1.y + 350);
                var p3 = desPos;
                var bezier = cc.bezierTo(flyTime, [p1, p2, p3]);
                bezier.startWithTarget(flyEffect);
                tween.animate("rotation", 90);
                var onUpdate = function() {
                    bezier.step(arguments[0]);
                };
                tween.onUpdate = onUpdate;
                break;
            case 1:
            default:
                tween.moveTo(desPos.x, desPos.y);
                break;
        }
        return tween;
    },

    /**
     * 影子束缚术
     * @param skillEffectInfo
     * @param character
     * @param action
     */
    playShadowRestrainEffect: function(skillEffectInfo, character, action) {
        var flySpriteArr = [];
        var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
        var curScene = cc.director.getRunningScene();
        flySpriteArr.push(action.target);

        if (action.appendTargets && action.appendTargets.length) //多个攻击目标
        {
            flySpriteArr = flySpriteArr.concat(action.appendTargets);
        }

        for (var i in flySpriteArr)
        {
            if (skillEffectInfo.fly_type)
            {
                var target = FightDataManager.instance().getCharacterById(flySpriteArr[i].id);
                if (!target) continue;
                var desPos = cc.pSub(flySpriteArr[i].getCurPosition(), cc.p(0, 60));
                var curPos = cc.pAdd(character.getPosition(), cc.p(skillEffectInfo.fly_posX * dir, -60));
                var distance = cc.pDistance(desPos, curPos);
                //使用骨骼特效
                var effectId = skillEffectInfo.fly_effect_id;
                var flyArmature = this.getArmatureAnimation(effectId, "effect");
                if (!flyArmature) continue;
                flyArmature.setPosition(curPos);
                flyArmature.setRotation(-Math.atan2(desPos.y - curPos.y, desPos.x - curPos.x) * 180 / Math.PI);
                flyArmature.setScaleX(distance / 410);
                target.addBuffEffect(flyArmature, skillEffectInfo.id);
                flyArmature.removeFromParent(false);

                juggler.add(flyArmature);
                //释放大招时放入单独的juggler
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(flyArmature);
                }

                flyArmature.gotoAndPlay("effect", -1, -1, 1);
                curScene.layer._animationDownLayer.addChild(flyArmature);
            }
        }
    },

    /**
     * 播放受击效果
     * @param skillEffectInfo
     * @param character
     */
    playHurtEffect: function(skillEffectInfo, character, action) {
        // J366: hiệu ứng trúng đòn theo NGƯỜI RA CHIÊU (character ở đây là mục tiêu)
        // J391: phát lại (ReplayScene) dựng action từ biên bản KHÔNG có actor ⇒ suy người ra chiêu từ mã chiêu.
        var casterCh = this.hurtCaster(action, character);
        try {
            if (casterCh) skillEffectInfo = this.skinFxInfo(skillEffectInfo, casterCh);
        } catch (e) { }
        var i = 1;
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        do
        {
            if (skillEffectInfo["hurt_id_" + i] && skillEffectInfo["hurt_id_" + i] > 0)
            {
                this.playPointedHurtEffect(skillEffectInfo, character, i, action);
            } else
            {
                break;
            }
        }
        while (i++);
        // J366: skin Haku ⇒ tuyết rơi tại mục tiêu
        try {
            // J391: mục tiêu là NHÂN VẬT trên màn (character, toạ độ _characterLayer) — action.target là đơn vị dữ liệu
            // (toạ độ logic, không có data.id) ⇒ tuyết từng rơi sai chỗ / không hiện.
            if (casterCh && typeof SkinHitSnow !== "undefined" && character && character.getPosition) {
                SkinHitSnow.burst(casterCh, character, character.getPosition());
            }
        } catch (e) { }
    },

    /**
     * J391: nhân vật RA CHIÊU của một đòn trúng. Trận thật: action.actor. Phát lại: biên bản onHurt chỉ có
     * mục tiêu + mã chiêu ⇒ tìm nhân vật sở hữu chiêu đó (mã chiêu thuộc riêng một ninja), ưu tiên phe đối
     * diện mục tiêu (gương: 2 bên cùng ninja). Không tìm được ⇒ null (bỏ hiệu ứng skin, giữ hiệu ứng gốc).
     */
    hurtCaster: function(action, character) {
        try {
            var fdm = FightDataManager.instance();
            if (action && action.actor && action.actor.id) return fdm.getCharacterById(action.actor.id) || null;
            var sid = action && action.skill && action.skill.config && action.skill.config.id;
            if (!sid) return null;
            var sc = cc.director.getRunningScene();
            var arr = (sc && sc.layer && sc.layer._characterLayer && sc.layer._characterLayer.getAllCharacters()) || [];
            var atk = {}, bm = sc.bm, i, j;
            if (bm && bm.attackGroup) for (i = 0; i < bm.attackGroup.length; i++) if (bm.attackGroup[i]) atk[bm.attackGroup[i].id] = 1;
            var tAtk = !!(character && character.data && atk[character.data.id]), any = null;
            for (i = 0; i < arr.length; i++) {
                var ch = arr[i], h = ch && ch.data && ch.data.hero;
                if (!h || ch === character || typeof h.getSkills !== "function") continue;
                var sk = h.getSkills() || [], has = false;
                for (j = 0; j < sk.length; j++) if (sk[j] && sk[j].config && Number(sk[j].config.id) === Number(sid)) { has = true; break; }
                if (!has) continue;
                if (!bm || !!atk[ch.data.id] !== tAtk) return ch;
                if (!any) any = ch;
            }
            return any;
        } catch (e) { return null; }
    },

    /**
     * 播放指定索引受击特效
     * @param skillEffectInfo
     * @param character
     */
    playPointedHurtEffect: function(skillEffectInfo, character, index, action) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        var effectId = skillEffectInfo["hurt_id_" + index];

        if (!skillEffectInfo["hurt_type_" + index]) //序列帧类型
        {
            var hurtFrames = NumUnit.getFramesByPrefix("effect_" + effectId);
            if (!hurtFrames) return;

            var hurtMc = new MovieClip(hurtFrames);
            var tween = Tween.create(hurtMc, hurtMc.numFrames() / 24);
            tween.animate("currentFrame", hurtMc.numFrames() - 0.001);
            tween.onComplete = function() {
                arguments[0].removeAnimation(this.target());
            };

            if (character.isReleasingSkill)
            {
                skillJuggler.add(tween);
            }
            juggler.add(tween);

            var desPos = null;
            //受击特效是否需要目标
            if (skillEffectInfo["hurt_need_target_" + index])
            {
                hurtMc.setScaleX(-1);
                desPos = cc.p(skillEffectInfo["hurt_posX_" + index], skillEffectInfo["hurt_posY_" + index]);
                character.addAnimation(hurtMc, true, skillEffectInfo["hurt_zorder_" + index]);
            } else
            {
                hurtMc.setScaleX(character.scaleX);
                desPos = cc.p(action.target.getCurPosition().x, action.target.getCurPosition().y);
                character.addAnimation(hurtMc);
                curScene.layer._characterLayer.addChild(hurtMc, character.getLocalZOrder());
            }
            hurtMc.setPosition(desPos);
            tween.onCompleteArgs = [character];
        } else
        {
            //使用骨骼特效
            var hurtArmature = this.getArmatureAnimation(effectId, "effect");
            if (!hurtArmature) return;
            hurtArmature.gotoAndPlay("");
            if (character.isReleasingSkill)
            {
                skillJuggler.add(hurtArmature);
            }
            juggler.add(hurtArmature);

            //受击特效是否需要目标
            if (skillEffectInfo["hurt_need_target_" + index])
            {
                hurtArmature.setScaleX(-1);
                desPos = cc.p(skillEffectInfo["hurt_posX_" + index], skillEffectInfo["hurt_posY_" + index]);
                character.addAnimation(hurtArmature, true, skillEffectInfo["hurt_zorder_" + index]);
            } else
            {
                hurtArmature.setScaleX(character.scaleX);
                desPos = cc.p(action.target.getCurPosition().x, action.target.getCurPosition().y);
                character.addAnimation(hurtArmature);
                curScene.layer._characterLayer.addChild(hurtArmature, character.getLocalZOrder());
            }
            hurtArmature.setPosition(desPos);
            this.onAnimationComplete(hurtArmature, character);
        }
    },

    /**
     * 特效播放完成后删除
     * @param effect
     * @param parent
     */
    onAnimationComplete: function(effect, parent, onCompleteCallBack, callBackArgs) {
        var onComplete = function(event) {
            var target = null;
            if (cc.sys.isNative)
            {
                target = event.getArmature();
            } else
            {
                target = event.getArmature().getDisplay().getParent();
            }
            target.visible = false;
            target.stopAllActions();
            target.runAction(cc.callFunc(function() {
                this.removeAnimation(arguments[0]);
            }, parent, [target]));
            if (onCompleteCallBack)
            {
                onCompleteCallBack.apply(null, callBackArgs);
            }
        };

        if (cc.sys.isNative)
        {
            var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, onComplete);
            effect.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, effect);
        } else
        {
            effect.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, onComplete);
        }
    },

    /**
     * 获取骨骼特效
     * @param effectId
     * @param prefix
     * @returns {*|dragonBones.Armature}
     */
    /**
     * J366: người ra chiêu mặc skin có bộ hiệu ứng riêng (Hero.SKIN_FX) ⇒ bản sao skillEffectInfo với id "<id>s<skin>".
     * Mọi lỗi/thiếu dữ liệu ⇒ trả nguyên bản gốc.
     */
    skinFxInfo: function(info, caster) {
        try {
            var hero = caster && caster.data && caster.data.hero;
            if (!info || !hero || !hero.skinWear || typeof Hero.getSkinFxId !== "function") return info;
            var keys = ["fly_effect_id", "hurt_id_1", "hurt_id_2", "caster_effect_id"], out = null;
            for (var i = 0; i < keys.length; i++) {
                var v = info[keys[i]], m = v ? Hero.getSkinFxId(hero, v) : v;
                if (m !== v) {
                    if (!out) { out = {}; for (var k in info) out[k] = info[k]; }
                    out[keys[i]] = m;
                }
            }
            return out || info;
        } catch (e) { return info; }
    },

    getArmatureAnimation: function(effectId, prefix) {
        if (typeof effectId === "string" && /^\d+s\d+$/.test(effectId)) {
            // id skin: thiếu file/nạp lỗi ⇒ lùi về hiệu ứng gốc
            var sk = null;
            try { sk = DragonBonesNode.create("skeleton_" + prefix + "_" + effectId, "texture_" + prefix + "_" + effectId, prefix + "_" + effectId, prefix + "_" + effectId); } catch (e) { sk = null; }
            if (sk) return sk;
            // J366: trận không nạp sẵn bộ s<skin> (NumUnit preload chỉ biết id gốc) ⇒ nạp nền để lần ra chiêu sau dùng hiệu ứng skin
            try {
                var base = "res/character/", stem = prefix + "_" + effectId;
                if (!SkillHelper._skinFxLoading) SkillHelper._skinFxLoading = {};
                if (!SkillHelper._skinFxLoading[stem] && cc.loader && cc.loader.load) {
                    SkillHelper._skinFxLoading[stem] = 1;
                    cc.loader.load([base + "skeleton_" + stem + ".json", base + "texture_" + stem + ".json", base + "texture_" + stem + ".png"], function() { });
                }
            } catch (e1) { }
            effectId = effectId.replace(/s\d+$/, "");
        }
        return DragonBonesNode.create("skeleton_" + prefix + "_" + effectId, "texture_" + prefix + "_" + effectId, prefix + "_" + effectId, prefix + "_" + effectId);
    }

});


SkillHelper.instance = function() {
    if (!_skillHelperInstance)
    {
        _skillHelperInstance = new SkillHelper();
    }
    return _skillHelperInstance;
};

SkillHelper.destroyInstance = function() {
    delete _skillHelperInstance;
    _skillHelperInstance = null;
};
