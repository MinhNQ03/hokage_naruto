/**
 * Created by YanNX on 2014/5/22.
 */

var FightDataManager = cc.Class.extend({

    characterSkillMap: null,
    castingSoundEffectMap: null,

    /**
     * 单位重生
     * @param timepoint
     * @param unit
     */
    onRevieHandler: function(key, timepoint, unit) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        character.armature.stopAllActions();
        character.armature.runAction(cc.CallFunc.create(function() {
            this.gotoAndPlay("wait");
        }, character.armature))
    },

    /**
     * 单位假死
     * @param timepoint
     * @param unit
     */
    onPretendDeadHandler: function(key, timepoint, unit) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        character.knockout();
    },

    /**
     * 删除单位
     * @param key
     * @param unit
     */
    onKillCalledUnitHandler: function(key, unit) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;

        this.removeCharacterFromStage(character);
    },

    /**
     * 攻击力上升事件
     * @param key
     * @param timepoint
     * @param unit
     * @param num
     */
    onDamageUpHandler: function(key, timepoint, unit, num) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        this.flyNumber(character, num, 0, 3);
    },


    /**
     * 免疫或减伤事件
     * @param key
     * @param timepoint
     * @param unit
     * @param type   1:物理免疫  2魔法免疫  3无敌  4吸收  5减伤
     */
    onImmunityEventHandler: function(key, timepoint, unit, type) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        switch (type)
        {
            case 1:
                this.flyStatus(character, "#text_wuli.png");
                break;
            case 2:
                this.flyStatus(character, "#text_magic.png");
                break;
            case 3:
                this.flyStatus(character, "#text_unmatched.png");
                break;
            case 4:
                this.flyStatus(character, "#text_xishou.png");
                break;
            case 5:
                this.flyStatus(character, "#text_jianshang.png");
                break;
            case 6:
                this.flyStatus(character, "#text_shanbi.png");
                break;
            case 22:
                break;   // J414: miễn khống chế — đã báo 1 lần, các lần sau im lặng
            default:
                // J408: chữ nổi cơ chế Vĩ thú (BeastRules: 7 tụ, 8 bị cắt, 9 nổ, 11..15 axit xN, 20 mù) — chỉ hiển thị
                this.flyBeastText(character, type);
                break;
        }
    },

    flyBeastText: function(character, type) {
        var txt = null, col = null;
        if (type == 7) { txt = "Tụ Vĩ Thú Ngọc!"; col = cc.color(255, 110, 30); }
        else if (type == 8) { txt = "Bị cắt!"; col = cc.color(255, 255, 255); }
        else if (type == 9) { txt = "Vĩ Thú Ngọc!"; col = cc.color(255, 60, 40); }
        else if (type > 10 && type <= 15) { txt = "Axit x" + (type - 10); col = cc.color(110, 230, 80); }
        else if (type == 20) { txt = "Mù"; col = cc.color(190, 110, 255); }
        else if (type == 21) { txt = "MIỄN KHỐNG CHẾ"; col = cc.color(255, 215, 60); }   // J414
        if (!txt || typeof cc.LabelTTF == "undefined" || !cc.director || !cc.director.getRunningScene) return;
        var curScene = cc.director.getRunningScene();
        if (!curScene || !curScene.layer) return;
        var l = cc.LabelTTF.create(txt, "Arial", 30);
        l.setColor(col);
        l.setAnchorPoint(.5, .5);
        l.setPosition(cc.pAdd(character.getPosition(), cc.p(0, 140)));
        l.setOpacity(0);
        curScene.layer.addAnimation(l);
        juggler.delayCall(
            function() {
                juggler.tween(l, 0.4, { opacity: 255, y: l.getPosition().y + 35 }, function() {
                    juggler.tween(this.target(), .6, { opacity: 0, y: this.target().y + 40 }, function() {
                        curScene.layer.removeAnimation(this.target());
                    }).transition = EASE_IN;
                }).transition = EASE_IN;
            }, .1
        );
    },


    /**
     * 蓄力技能开始
     * @param key
     * @param timepoint
     * @param unit
     * @param skill
     */
    onStoreEnergyStart: function(key, timepoint, unit, skill) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        var skillEffectInfo = this.getSkillEffectInfo(skill.config.id);
        if (!skillEffectInfo)
        {
            cc.log("找不到技能ID為" + skill.config.id + "的技能表現配置文件！");
            return;
        }
        //施法动作
        character.actionState = KACTIONSTATE_ATTACK;
        character.armature.gotoAndPlay("store", -1, -1, 0);
        //是否为尾兽
        var isTailMonster = (character.data.hero.config.type == Hero.TROOP_TAIL);
        //释放大招时效果
        if (skill.config.getValByKey("type") == SKILLTYPE_DRIVING)
        {
            if (!unit.isMonster || (unit.isMonster && isTailMonster))
            {
                this.playActivatedSkillEffect(character, skillEffectInfo);
            }
        }
        if (skillEffectInfo.caster_sound > 0)
        {
            this.playSoundEffect(skillEffectInfo.caster_sound, skillEffectInfo.caster_sound_delay, unit.id);
        }
    },

    /**
     * 蓄力技能结束
     * @param key
     * @param timepoint
     * @param unit
     * @param skill
     */
    onStoreEnergyEnd: function(key, timepoint, unit, skill) {

    },

    /**
     * 引导技能开始
     */
    onGuideSkillBeginHandler: function(key, timepoint, unit, skill) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        var skillEffectInfo = this.getSkillEffectInfo(skill.config.id);
        if (!skillEffectInfo)
        {
            cc.log("找不到技能ID為" + skill.config.id + "的技能表現配置文件！");
            return;
        }
    },

    /**
     * 引导技能结束
     */
    onGuideSkillEndHandler: function(key, timepoint, unit, action) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;

    },


    /**
     * 被击退事件
     * @param key
     * @param timepoint
     * @param unit
     * @param topos
     */
    onPushHandler: function(key, timepoint, unit, topos) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        //关闭位置同步，将角色位移至目标位置
        character.syncDataPosition = false;
        character.hurtWithDamage();
        var mt = cc.MoveTo.create(.5, topos);
        var ea = cc.EaseOut.create(mt, 2);
        var cb = cc.CallFunc.create(function() {
            character.syncDataPosition = true;
        });
        character.runAction(cc.Sequence.create(ea, cb));
    },

    /**
     * 被击飞事件
     * @param key
     * @param timepoint
     * @param unit
     * @param topos
     */
    onPushFlyHandler: function(key, timepoint, unit, topos) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        //关闭位置同步，将角色位移至目标位置
        character.syncDataPosition = false;
        character.hurtWithDamage();
        var p1 = character.getPosition();
        var p2 = cc.p(p1.x - ((p1.x - topos.x) / 2), p1.y + 350);
        var p3 = topos;
        var cb = cc.CallFunc.create(function() {
            character.syncDataPosition = true;
        });
        var a1 = cc.BezierTo.create(.5, [p1, p2, p3]);
        character.runAction(cc.Sequence.create(a1, cb));
    },

    /**
     * 被牵引事件
     * @param key
     * @param timepoint
     * @param unit
     * @param topos
     */
    onDragHandler: function(key, timepoint, unit, topos) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        //关闭位置同步，将角色位移至目标位置
        character.syncDataPosition = false;
        character.hurtWithDamage();
        var mt = cc.MoveTo.create(.5, topos);
        var ea = cc.EaseOut.create(mt, 2);
        var cb = cc.CallFunc.create(function() {
            character.syncDataPosition = true;
        });
        character.runAction(cc.Sequence.create(ea, cb));
    },

    /**
     * 技能跳跃
     * @param key
     * @param timepoint
     * @param fromtarget        从该目标跳跃出来
     * @param act
     * @param willdely         该技能将在该时间后造成效果
     */
    onActionJumpHandler: function(key, timepoint, fromtarget, act, willdely) {
        var skillEffectInfo = this.getSkillEffectInfo(act.skill.config.id);
        var from = this.getCharacterById(fromtarget.id);
        var to = this.getCharacterById(act.target.id);
        if (!from || !to || !skillEffectInfo) return;
        if (skillEffectInfo)
        {
            var effect = SkillHelper.instance().getArmatureAnimation(skillEffectInfo.fly_effect_id, "effect");
            if (!effect) return;
            effect.gotoAndPlay("effect");
            juggler.add(effect);
            effect.setPosition(from.getPosition());
            var curScene = cc.director.getRunningScene();
            curScene.layer.addAnimation(effect);
            var tween = Tween.create(effect, willdely / 1000);
            tween.moveTo(to.getPosition().x, to.getPosition().y);
            tween.onComplete = function() {
                arguments[0].removeAnimation(this.target());
            };
            tween.onCompleteArgs = [curScene.layer];
            juggler.add(tween);
        }

    },

    /**
     * 加入新角色
     * @param key
     * @param timpoint
     * @param skilleffect
     * @param newunit
     */
    onNewUnitJoin: function(key, timpoint, actor, skill, newunit) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene) || !actor || !newunit) return;
        cc.log("新单位加入了战斗");
        var releaser = this.getCharacterById(actor.id);
        var character = this.getCharacterById(newunit.id);
        // A death-triggered resurrection can outlive its caster's display.
        var facing = releaser || character;
        var dir = !facing || facing.scaleX > 0 ? 1 : -1;
        if (character)
        {
            this.removeCharacterFromStage(character);
            character = null;
        }
        character = BaseCharacter.create(newunit);
        if (!character) {
            cc.log("[ReviveGuard] character creation failed: " + newunit.id);
            return;
        }
        curScene.layer.addCharacter(character);
        character.setScaleX(dir);
        this.reorderCharactersByAltitude();

        // Restoring the unit must not depend on an optional caster effect.
        if (!releaser || !skill) {
            cc.log("[ReviveGuard] missing caster display or skill: " + actor.id);
            return;
        }
        var skillConfig = Config.skill[skill.id];
        //外道轮回和秽土转生技能特殊处理
        if (skillConfig && skillConfig.getValByKey("var_1_effect") == SKILLEFFECT_REVIVEENEMY ||
            skillConfig && skillConfig.getValByKey("var_1_effect") == SKILLEFFECT_WAIDAOLUNHUI)
        {
            var skillEffectInfo = this.getSkillEffectInfo(skill.id);
            if (skillEffectInfo && skillEffectInfo.fly_effect_id > 0)
            {
                var flyArmature;
                try {
                    flyArmature = SkillHelper.instance().getArmatureAnimation(skillEffectInfo.fly_effect_id, "effect");
                } catch (error) {
                    cc.log("[ReviveGuard] revival visual skipped: " + error);
                    return;
                }
                if (!flyArmature) {
                    cc.log("[ReviveGuard] effect creation failed: " + skillEffectInfo.fly_effect_id);
                    return;
                }
                var desPos = cc.p(character.getPosition().x + skillEffectInfo.fly_posX * dir, character.getPosition().y + skillEffectInfo.fly_posY);
                flyArmature.setPosition(desPos);
                flyArmature.setScaleX(dir);
                flyArmature.gotoAndPlay("");
                juggler.add(flyArmature);
                //释放大招时放入单独的juggler
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(flyArmature);
                }
                releaser.addAnimation(flyArmature);
                curScene.layer._characterLayer.addChild(flyArmature, character.getLocalZOrder());
                SkillHelper.instance().onAnimationComplete(flyArmature, releaser);
            }
        }
    },

    /**
     * 战斗结束事件
     * @param key
     * @param args
     */
    onBattleEnd: function(key, args) {
        var bm = args[0];
        var allunit = bm.attackGroupBackup.concat(bm.defenceGroup);
        for (var i = 0; i < allunit.length; i++)
        {
            var unit = allunit[i];
            cc.log((i < bm.attackGroupBackup.length ? "进攻方" : "防守方") + "【" + unit.hero.config.name + "】总伤害量：" + unit.dmgTotal + "");
        }
    },

    /**
     * 移动事件
     */
    onMoveHandler: function(key, timepoint, unit, from, to) {
        var character = this.getCharacterById(unit.id);
        if (!character)
        {
            return;
        }
        character.targetPosition = to;
        character.walkWithDirection();

        if (from.x == to.x && from.y == to.y)
        {
            cc.log("[" + timepoint + "] >> 【" + unit.hero.config.name + "】被挤开了");
        } else
        {
            cc.log("[" + timepoint + "] >> 【" + unit.hero.config.name + "】正在朝" + (from.x > to.x ? "左" : "右") + " （" + to.x + "," + to.y + "）移动");
        }

    },

    /**
     * 停止事件
     */
    onStopHandler: function(key, timepoint, unit) {
        var character = this.getCharacterById(unit.id);
        if (!character)
        {
            return;
        }
        character.idle();

        cc.log("[" + timepoint + "] >> 【" + unit.hero.config.name + "】停在了（" + unit.getCurPosition().x + "," + unit.getCurPosition().y + "）");
    },

    /**
     * 施法事件
     */
    onCastHandler: function(key, timepoint, unit, action) {
        this.sweepDead(false);   // J395 (A4)
        var character = this.getCharacterById(unit.id);
        var skill = action.skill;

        // 20387 is a death notification, not a normal ultimate. Its visuals run
        // inside BattleUnit.die(); a native effect failure must not abort revival.
        if (skill && skill.config && skill.config.id == 20387) {
            if (character) this.playPainDeathEffect(character, this.getSkillEffectInfo(20387));
            return;
        }

        if (!skill || !character || (skill.config.getValByKey("type") == SKILLTYPE_PASSIVE && !(unit.willJieYin && unit.willJieYinSkillId))) return;

        var skillEffectInfo = this.getSkillEffectInfo(skill.config.id);
        if (!skillEffectInfo)
        {
            cc.log("找不到技能ID為" + skill.config.id + "的技能表現配置文件！");
            return;
        }
        //判断方向
        if (skill.config.getValByKey("arng") != SKILLARNG_ALLFRIEND && skill.config.getValByKey("arng") != SKILLARNG_MUTIRANDOMFRIEND &&
            skill.config.getValByKey("arng") != SKILLARNG_RANDOMFRIEND && skill.config.getValByKey("arng") != SKILLARNG_SELF &&
            skill.config.getValByKey("arng") != SKILLARNG_FRONTFRIEND && skill.config.getValByKey("arng") != SKILLARNG_WEAKESTFRIEND)
        {
            var direction = cc.pSub(action.target.getCurPosition(), character.getPosition());
            direction.x >= 0 ? character.scaleX = 1 : character.scaleX = -1;
        }

        //施法动作
        var index = skillEffectInfo.index;
        var isSpecialDeadSkill = (skillEffectInfo.id == 20475); //是否特殊死亡特效
        if (index > 0)
        {
            character.actionState = KACTIONSTATE_ATTACK;
            //    character.armature.gotoAndPlay("attack" + index, -1, -1, 0);
            character.armature.stopAllActions();
            character.armature.runAction(cc.callFunc(function() {
                this.gotoAndPlay("attack" + arguments[1], -1, -1, isSpecialDeadSkill ? 1 : 0);
            }, character.armature, index));
        }

        //如果是小南自爆技能（特殊处理）
        if (skillEffectInfo.id == 20365)
        {
            character.actionState = KACTIONSTATE_ATTACK;
            character.armature.stopAllActions();
            character.armature.runAction(cc.callFunc(function() {
                this.gotoAndPlay("death", -1, -1, 1);
            }, character.armature));
        }
        //是否为尾兽
        var isTailMonster = (character.data.hero.config.type == Hero.TROOP_TAIL);
        //释放大招时效果
        if (skill.config.getValByKey("type") == SKILLTYPE_DRIVING && skill.config.getValByKey("category") != SKILLCATAGORY_LAST)
        { //非蓄力技能
            if (!unit.isMonster || (unit.isMonster && isTailMonster))
            {
                this.playActivatedSkillEffect(character, skillEffectInfo);
            }
        }
        //声效
        if (skillEffectInfo.caster_sound > 0)
        {
            this.playSoundEffect(skillEffectInfo.caster_sound, skillEffectInfo.caster_sound_delay, unit.id);
        }

        //施法特效
        if (skillEffectInfo.caster_effect_id)
        {
            //            if(skillEffectInfo.fly_type){
            var flyArmature = SkillHelper.instance().getArmatureAnimation(skillEffectInfo.caster_effect_id, "effect");
            if(flyArmature)
            {
                flyArmature.setPosition(skillEffectInfo.caster_posX, skillEffectInfo.caster_posY);
                flyArmature.gotoAndPlay("effect");
                var dir = character.scaleX > 0 ? 1 : -1; //角色的方向
                flyArmature.setScaleX(dir);
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(flyArmature);
                }
                juggler.add(flyArmature);
                //释放大招时放入单独的juggler
                character.addAnimation(flyArmature, true);
                SkillHelper.instance().onAnimationComplete(flyArmature, character);
            }
            
            //            }else{
            //                var casterFrames = NumUnit.getFramesByPrefix("effect_"+skillEffectInfo.caster_effect_id);
            //                if(!casterFrames) return;
            //
            //                var castMc = MovieClip.create(casterFrames);
            //                castMc.setPosition(skillEffectInfo.caster_posX, skillEffectInfo.caster_posY);
            //                var tween = Tween.create(castMc, castMc.numFrames()/24);
            //                tween.animate("currentFrame", castMc.numFrames()- 0.001);
            //                tween.onComplete = function () {
            //                    arguments[0].removeAnimation(this.target());
            //                };
            //                tween.onCompleteArgs = [character];
            //                character.addAnimation(castMc, true);
            //                //释放大招时放入单独的juggler
            //                if(character.isReleasingSkill) {
            //                    skillJuggler.add(tween);
            //                }
            //                juggler.add(tween);
            //            }
        }

        var self = this;
        //释放飞行特效
        var playFlyEffect = function(character, skillEffectInfo) {
            if (skillEffectInfo.fly_sound > 0)
            {
                self.playSoundEffect(skillEffectInfo.fly_sound, skillEffectInfo.fly_sound_delay, null);
            }
            SkillHelper.instance().playFlyEffect(skillEffectInfo, character, action);
        };

        //复活或召唤不在目标上显示flyEffect
        if (/*skill.config.var_1_effect == SKILLEFFECT_CALL || */skill.config.getValByKey("var_1_effect") == SKILLEFFECT_REVIVEENEMY)
        {
            return;
        }

        //是否有前摇时间
        if (skillEffectInfo.caster_next_time > 0)
        {
            var delay = DelayedCall.create(function() {
                playFlyEffect(this, arguments[0]);
            }, skillEffectInfo.caster_next_time, character, [skillEffectInfo]);
            if (character.isReleasingSkill)
            {
                skillJuggler.add(delay);
            }
            juggler.add(delay);

            this.characterSkillMap[unit.id] = delay;
        } else
        {
            playFlyEffect(character, skillEffectInfo);
        }

        //如果是两个fly特效
        if (skillEffectInfo.type == SKILL_TYPE_TWOFLYEFFECT)
        {
            if (skillEffectInfo.hurt_delay > 0)
            {
                var delay = DelayedCall.create(function() {
                    SkillHelper.instance().playPointedIdEffect(this, action, arguments[0].hurt_id_1,
                        arguments[0].hurt_type_1, arguments[0].hurt_posX_1, arguments[0].hurt_posY_1, arguments[0].hurt_need_target_1, true);
                }, skillEffectInfo.hurt_delay / 1000, character, [skillEffectInfo]);
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(delay);
                }
                juggler.add(delay);
            } else
            {
                SkillHelper.instance().playPointedIdEffect(character, action, skillEffectInfo.hurt_id_1,
                    skillEffectInfo.hurt_type_1, skillEffectInfo.hurt_posX_1, skillEffectInfo.hurt_posY_1, skillEffectInfo.hurt_need_target_1, true);
            }
        }

        //如果多个fly特效，将占用所用hurt字段(鱼半藏技能特殊处理)
        if (skillEffectInfo.type == SKILL_TYPE_MULTIFLY_UPNDOWN)
        {
            if (skillEffectInfo.hurt_delay > 0)
            {
                var multiDelay = DelayedCall.create(function() {
                    SkillHelper.instance().playMultiFlyUpNDownEffect(arguments[0], this, action);
                }, skillEffectInfo.hurt_delay / 1000, character, [skillEffectInfo]);
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(multiDelay);
                }
                juggler.add(multiDelay);
            } else
            {
                SkillHelper.instance().playMultiFlyUpNDownEffect(skillEffectInfo, character, action);
            }

        }
    },


    /**
     * 打断施法事件
     * @param key
     * @param timepoint
     * @param unit
     */
    playPainDeathEffect: function(character, info) {
        if (!info || !info.caster_effect_id) return;
        var effect = null;
        try {
            effect = SkillHelper.instance().getArmatureAnimation(info.caster_effect_id, "effect");
            if (!effect) return;
            effect.setPosition(info.caster_posX, info.caster_posY);
            effect.setScaleX(character.scaleX > 0 ? 1 : -1);
            effect.gotoAndPlay("effect");
            character.addAnimation(effect, true);
            juggler.add(effect);
            SkillHelper.instance().onAnimationComplete(effect, character);
        } catch (error) {
            cc.log("[ReviveGuard] Pain death visual skipped: " + error);
            if (effect) {
                juggler.remove(effect);
                try { character.removeAnimation(effect); } catch (cleanupError) { cc.log("[ReviveGuard] " + cleanupError); }
            }
        }
    },

    onBreakCastHandler: function(key, timepoint, unit) {
        cc.log("TODO: breakcasted");

        //打断音效
        if (this.castingSoundEffectMap[unit.id])
        {
            SoundManager.stopEffect(this.castingSoundEffectMap[unit.id]);
        }
        this.onBreakFlyDelay(unit.id);
        var character = this.getCharacterById(unit.id);
        if (character)
        {
            character.clearAnimations();
            character.idle();
        }
    },

    /**
     * 飞行特效中断
     * @param id
     */
    onBreakFlyDelay: function(id) {
        if (this.characterSkillMap[id])
        {
            juggler.remove(this.characterSkillMap[id]);
            this.characterSkillMap[id] = null;
            delete this.characterSkillMap[id];
        }
    },

    /**
     * 被击事件
     */
    onHurtHandler: function(key, timepoint, unit, action) {
        this.sweepDead(false);   // J395 (A4): trước các nhánh thoát sớm (thiếu skill_effect, sát thương 0…)
        var character = this.getCharacterById(unit.id);
        //播放受击效果
        var skill = action.skill;

        if (!skill || !character) return;

        var skillEffectInfo = this.getSkillEffectInfo(skill.config.id);
        if (!skillEffectInfo)
        {
            cc.log("找不到技能ID為" + skill.config.id + "的技能表現配置文件！");
            return;
        }

        var self = this;
        var onHurt = function(dmg, isCrit) {
            //如果被打断或非攻击状态播放受击动作
            if (action.breakcast || character.actionState == KACTIONSTATE_IDLE)
            {

                if (action.breakcast)
                {
                    this.onBreakFlyDelay(character.data.id);
                    character.clearAnimations();
                }
                //受击有延迟时间（双fly特效类型特殊处理不做延迟）
                if (skillEffectInfo.hurt_delay > 0 && skillEffectInfo.type != SKILL_TYPE_TWOFLYEFFECT &&
                    skillEffectInfo.type != SKILL_TYPE_MULTIFLY_UPNDOWN)
                {
                    juggler.delayCall(function() {
                        this.updateHpBar();
                        this.hurtWithDamage();
                        self.flyNumber(this, arguments[0], arguments[1], 0);
                    }, skillEffectInfo.hurt_delay / 1000, character, [dmg, isCrit]);
                } else
                {
                    character.updateHpBar();
                    character.hurtWithDamage();
                    self.flyNumber(character, dmg, isCrit, 0);
                }
            } else
            {
                character.updateHpBar();
                self.flyNumber(character, dmg, isCrit, 0);
            }

            //死亡
            self.checkCharacterDead(character);
        };

        //遍历action技能的effect内容
        var ske = null;
        for (var i = 0; i < action.skill.effects.length; i++)
        {
            ske = action.skill.effects[i];
            //物伤
            if (ske.physicDmg > 0)
            {
                onHurt(ske.physicDmg, ske.isCritHit);
            }
            //法伤
            if (ske.magicDmg > 0)
            {
                onHurt(ske.magicDmg, ske.isCritHit);
            }
            //治疗
            if (ske.heal > 0)
            {
                character.updateHpBar();
                this.flyNumber(character, ske.heal, 0, 1);
            }
        }

        if (skillEffectInfo.type != SKILL_TYPE_NOTARGETBUTPATH && skillEffectInfo.type != SKILL_TYPE_BOTTOMNFRONT
            && skillEffectInfo.type != SKILL_TYPE_RANDOMFLYEFFECT && skillEffectInfo.type != SKILL_TYPE_GHOSTSEAL
            && skillEffectInfo.type != SKILL_TYPE_TWOFLYEFFECT && skillEffectInfo.type != SKILL_TYPE_MULTIFLY_UPNDOWN
            && skillEffectInfo.type != SKILL_TYPE_CONNECT_SPECIAL)
        {
            SkillHelper.instance().playHurtEffect(skillEffectInfo, character, action);
        }

        //无弹道有目标类型和双fly特效（特殊处理）
        if (skillEffectInfo.type == SKILL_TYPE_NOTARGETBUTPATH || skillEffectInfo.type == SKILL_TYPE_TWOFLYEFFECT
            || skillEffectInfo.type == SKILL_TYPE_CONNECT_SPECIAL)
        {
            SkillHelper.instance().playPointedHurtEffect(skillEffectInfo, character, 2);
        }

        //声效
        if (skillEffectInfo.hurt_sound && skillEffectInfo.hurt_sound != "0")
        {
            this.playSoundEffect(skillEffectInfo.hurt_sound, skillEffectInfo.hurt_sound_delay, null);
        }
    },

    /**
     * 播放音效
     * @param skillEffectInfo
     */
    playSoundEffect: function(soundId, delay, unitid) {
        var self = this;
        var sounds = soundId.split("/");
        var playSound = function(id) {
            var callback = function(effid)
            {
                if (unitid != null)
                {
                    self.castingSoundEffectMap[unitid] = effid;
                }
            }
            SoundManager.playEffect("res/soundeffect/" + id + ".mp3", false, callback);
            // if (unitid != null)
            // {
            //     self.castingSoundEffectMap[unitid] = effid;
            // }
        };
        var sound = null;
        if (sounds.length == 1)
        {
            sound = soundId;
        } else
        {
            sound = sounds[Math.floor(Math.random() * sounds.length)]
        }
        if (delay > 0)
        {
            var delayCall = DelayedCall.create(playSound, delay / 1000, this, [sound]);
            juggler.add(delayCall);
            return;
        }
        playSound(sound);
    },

    flyStatus: function(character, name) {
        var curScene = cc.director.getRunningScene();
        var sp = cc.Sprite.create(name);
        sp.setAnchorPoint(.5, .5);
        sp.setPosition(cc.pAdd(character.getPosition(), cc.p(0, 115)));
        sp.setOpacity(0);
        curScene.layer.addAnimation(sp);
        sp.setScale(.1);
        juggler.delayCall(
            function() {
                juggler.tween(sp, 0.4, { opacity: 255, scaleX: .8, scaleY: .8, y: sp.getPosition().y + 35 }, function() {
                    juggler.tween(this.target(), .5, { opacity: 0, y: this.target().y + 50 }, function() {
                        curScene.layer.removeAnimation(this.target());
                    }).transition = EASE_IN;
                }).transition = EASE_IN;
            }, .2
        );

    },


    /**
     * 掉血飘字
     * @param character
     * @param n
     * @param t
     * @param style   0红 1绿 2黄 3蓝 4白
     */
    flyNumber: function(character, n, t, style) {
        var curScene = cc.director.getRunningScene();
        n = Math.floor(n);

        var zof = "+";
        if (style == 0 || style == 4)
        {
            zof = "-";
        }

        if (style == 2 && n < 0)
        {
            zof = "-";
        }

        n = Math.abs(n);

        if (n == 0 && style == 0)
        {
            //如果掉0血，则不显示
            return;
        }

        var nb = NumUnit.initLabelBMF(0, 0, null, 30, zof + n.toString(),
            style == 0 ? font.font_red_fnt : (
                style == 1 ? font.font_green_fnt : (
                    style == 2 ? font.font_yellow_fnt : (
                        style == 3 ? font.font_blue_fnt : font.font_grey_fnt
                    )
                )
            )
        );
        nb.setAnchorPoint(0.5, 0.5);
        nb.setPosition(cc.pAdd(character.getPosition(), cc.p(0, 65)));
        nb.setOpacity(0);
        curScene.layer.addAnimation(nb);

        if (n >= 99999)
        {
            t = 1;
        }

        if (t == 0)
        {

            var yadd = 0;
            if (style == 3)
            {
                yadd = 30;
            }

            //普通
            nb.setScale(.1);
            juggler.tween(nb, 0.4, { opacity: 255, scaleX: 1, scaleY: 1, y: nb.getPosition().y + 45 - yadd }, function() {
                juggler.tween(this.target(), .5, { opacity: 0, y: this.target().y + 80 - yadd }, function() {
                    curScene.layer.removeAnimation(this.target());
                }).transition = EASE_IN;
            }).transition = EASE_IN;

        } else if (t == 1)
        {
            //暴击
            nb.setScale(.1);
            juggler.tween(nb, .2, { opacity: 255, scaleX: 1.7, scaleY: 1.7, y: nb.getPosition().y + 45 }, function() {
                juggler.tween(this.target(), .8, { opacity: 0, y: this.target().y + 80 }, function() {
                    curScene.layer.removeAnimation(this.target());
                }).transition = EASE_IN;
            }).transition = EASE_IN;
        }
    },

    /**
     * 角色死亡处理
     * @param character
     */
    /**
     * J395 (A4, theo Shinobi test "[home] VÁ F1"): client chỉ cho nhân vật ngã (checkCharacterDead) khi nhận sự kiện trúng đòn /
     * hồi-trừ máu của ĐÚNG nhân vật đó. onHurtHandler thoát sớm khi chiêu thiếu skill_effect ⇒ engine đã giết (máu <= 0) mà hình
     * vẫn đứng, còn hoạt ảnh, hết trận ăn mừng cùng phe thắng. Quét hình còn đứng có máu <= 0 rồi cho ngã như chết thường.
     * Chỉ xét máu (Konan/Danzo tung chiêu tử lúc máu = 8 không bị chạm). Giãn 0,3 s; force = lúc hết trận. Mỗi lần sửa ghi log.
     */
    sweepDead: function(force) {
        var now = Date.now();
        if (!force && this._sweepAt && now - this._sweepAt < 300) return;
        this._sweepAt = now;
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;
        var layer = curScene.layer && curScene.layer._characterLayer;
        if (!layer || typeof layer.getAllCharacters != "function") return;
        var arr = layer.getAllCharacters().slice(0);
        for (var i = 0; i < arr.length; i++)
        {
            var c = arr[i];
            if (!c || !c.data || typeof c.data.getHp != "function" || c.actionState == KACTIONSTATE_KNOCKEDOUT) continue;
            if (c.data.getHp() > 0) continue;
            cc.log("[J395-DEADSWEEP] " + (c.data.hero && c.data.hero.config ? c.data.hero.config.id : "?") + " id:" + c.data.id +
                " state:" + c.actionState + (force ? " (hết trận)" : ""));
            this.checkCharacterDead(c);
        }
    },

    checkCharacterDead: function(character) {
        if (character.data.getHp() <= 0)
        {
            character.knockout();

            this.onBreakFlyDelay(character.data.id);

            var curScene = cc.director.getRunningScene();
            if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;
            character.runAction(cc.sequence(cc.delayTime(2.5), cc.callFunc(function() {
                if (this.data && this.data.getHp() > 0) {
                    // 又活了
                    return
                }

                // Central removal also clears the unit-ID index before native disposal.
                // Late buff/hurt events must not resolve a destroyed character.
                curScene.layer.removeCharacter(this);
            }, character)));

            //声效
            if (character.data.hero.config.dead_sound != 0)
            {
                SoundManager.playEffect("res/soundeffect/" + character.data.hero.config.dead_sound + ".mp3");
            }
        }
    },

    /**
     * buff 治疗或伤害
     */
    onHealHandler: function(key, timepoint, unit, healnum) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;

        //特殊处理，判断伤害是否是白字
        var iswhfnt = false;
        if (healnum.toString().substr(healnum.toString().length - 4, 4) == "0001")
        {
            iswhfnt = true;
        }

        if (!iswhfnt)
        {
            if (healnum < 0)
            {
                this.flyNumber(character, Math.abs(healnum), 0, 1);
            } else
            {
                this.flyNumber(character, healnum, 0, 0);
            }
        } else
        {
            this.flyNumber(character, healnum, 0, 4);
        }

        //死亡
        this.checkCharacterDead(character);
        this.sweepDead(false);   // J395 (A4)
    },

    /**
     * 能量获取
     * @param key
     * @param timepoint
     * @param unit
     * @param powernum
     */
    onPowerUpHandler: function(key, timepoint, unit, powernum) {
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        this.flyNumber(character, powernum, false, 2);
    },

    /**
     * buff开始事件
     */
    onBuffStartHandler: function(key, timepoint, unit, skill) {
        //播放buff
        var character = this.getCharacterById(unit.id);
        if (!character) return;
        var effectInfo = this.getBuffEffectInfo(skill.config.id);
        if (effectInfo && effectInfo.effect_id > 0)
        {
            if (effectInfo.type)
            { //骨骼动画
                var buff = SkillHelper.instance().getArmatureAnimation(effectInfo.effect_id, "effect");
                if (!buff) return;
                juggler.add(buff);
                if (character.isReleasingSkill)
                {
                    skillJuggler.add(buff);
                }
                buff.setPosition(effectInfo.posX, effectInfo.posY);
                //                buff.gotoAndPlay("effect", -1, -1, 0);
                buff.gotoAndPlay("effect");

                character.addBuffEffect(buff, effectInfo.skill_id, effectInfo.pos_type);
            } else
            {
                var frames = NumUnit.getFramesByPrefix("effect_" + effectInfo.effect_id);
                var buffMc = MovieClip.create(frames);
                buffMc.setAnchorPoint(0.5, 0.5);
                buffMc.setPosition(effectInfo.posX, effectInfo.posY);
                if (character.isReleasingSkill)
                {
                    //释放大招时放入单独的juggler
                    skillJuggler.add(buffMc);
                }
                juggler.add(buffMc);
                character.addBuffEffect(buffMc, effectInfo.skill_id, effectInfo.pos_type);
            }
        }

        //如果buff为控制性技能，则需要表现相关buff的内容
        for (var i = 0; i < skill.effects.length; i++)
        {
            var ske = skill.effects[i];
            switch (ske.buffStatus)
            {
                //TODO
                case SKILLEFFECT_DISSAPEAR:
                case SKILLEFFECT_FROG:
                    character.armature.setVisible(false);
                    break;
                case SKILLEFFECT_ATTACKSPEEDUP:
                    //加速
                    if (ske.buffEffVal > 0)
                    {
                        this.flyStatus(character, "#text_speedup.png");
                    } else
                    {
                        this.flyStatus(character, "#text_speeddown.png");
                    }
                    break;
                case SKILLEFFECT_SILENT:
                    this.flyStatus(character, "#text_silent.png");
                    character.idle();
                    break;
                case SKILLEFFECT_CHARM:
                    this.flyStatus(character, "#text_hunluan.png");
                    character.idle();
                    break;
                case SKILLEFFECT_STUN:
                case SKILLEFFECT_SLEEP:
                case SKILLEFFECT_STUN_EXT:
                    //眩晕
                    //                flyStatus(character,"#text_vertigo.png");
                    character.idle();
                    break;
                default:
                    //                character.idle();
                    break;
            }
        }

    },

    /**
     * buff结束事件
     */
    onBuffEndHandler: function(key, timepoint, unit, skill) {
        //删除buff
        var character = this.getCharacterById(unit.id);
        if (!character) return;

        character.removeBuffEffect(skill.config ? skill.config.id : skill.id);

        //如果buff为控制性技能，则需要表现相关buff的内容
        for (var i = 0; i < skill.effects.length; i++)
        {
            var ske = skill.effects[i];
            switch (ske.buffStatus)
            {
                //TODO
                case SKILLEFFECT_DISSAPEAR:
                case SKILLEFFECT_FROG:
                    character.armature.setVisible(true);
                    break;
                default:
                    //                character.idle();
                    break;
            }
        }
    },

    /**
     * 战斗信息初始化
     */
    onBattleInit: function(key, data) {
        this.createPlayer(data[0].attackGroup);
        this.createPlayer(data[0].defenceGroup);

        this.reorderCharactersByAltitude();
    },

    /**
     * 根据Y值来进行zorder排序
     */
    reorderCharactersByAltitude: function() {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        var charactersArr = curScene.layer._characterLayer.getAllCharacters();

        charactersArr.sort(function(item1, item2) {
            if (item1.y > item2.y)
            {
                return -1;
            } else if (item1.y < item2.y)
            {
                return 1;
            } else if (item1.data.isMonster && !item2.data.isMonster)
            {
                return -1;
            }
        });

        for (var i = 0; i < charactersArr.length; ++i)
        {
            var character = charactersArr[i];
            if (character.getLocalZOrder() !== i * 10) character.setLocalZOrder(i * 10);
        }
    },

    /**
     * 将角色置灰
     * @param character
     */
    addGreyFilter: function() {

        var curScene = cc.director.getRunningScene();

        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        var charactersArr = curScene.layer._characterLayer.getAllCharacters();

        for (var i in charactersArr)
        {

            if (charactersArr[i].isReleasingSkill) continue;

            charactersArr[i].setColor(cc.color(80, 80, 80));
            charactersArr[i].setAnimationColor(cc.color(80, 80, 80));
        }
    },

    /**
     * 清除放大招状态
     */
    clearReleasingSkillStatus: function() {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        var charactersArr = curScene.layer._characterLayer.getAllCharacters();

        for (var i in charactersArr)
        {
            charactersArr[i].isReleasingSkill = false;
        }
    },

    /**
     * 除去置灰效果
     */
    clearGreyFilter: function() {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;
        var charactersArr = curScene.layer._characterLayer.getAllCharacters();

        for (var i in charactersArr)
        {
            charactersArr[i].setColor(cc.color.WHITE);
            charactersArr[i].setAnimationColor(cc.color.WHITE);
        }
    },

    _activatedSkillDelay: null,
    /**
     * 释放主动技能效果（黑屏等）
     * @param character
     */
    playActivatedSkillEffect: function(character, skillEffectInfo) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;

        curScene.layer.greyMask.setVisible(true);
        character.isReleasingSkill = true;
        var preScaleX = character.getScaleX() > 0 ? 1 : -1;
        var preScaleY = character.getScaleY() > 0 ? 1 : -1;
        character.setScaleX(preScaleX * 1.2);
        character.setScaleY(preScaleY * 1.2);

        this.clearGreyFilter();
        this.addGreyFilter();

        juggler.setPause(true);

        skillJuggler.add(character);

        if (this._activatedSkillDelay)
        {
            departJuggler.remove(this._activatedSkillDelay);
            this._activatedSkillDelay = null;
        }

        // The release must run independently of the native effects it unblocks.
        // Register it before cosmetic cleanup, which may reference a dead node.
        this._activatedSkillDelay = departJuggler.delayCall(function() {
            this._activatedSkillDelay = null;
            juggler.setPause(false);
            skillJuggler.purge();
            if (cc.director.getRunningScene() !== curScene) return;
            try { curScene.layer.greyMask.setVisible(false); }
            catch (maskError) { cc.log("[BattlePauseGuard] " + maskError); }
            try { this.clearGreyFilter(); }
            catch (tintError) { cc.log("[BattlePauseGuard] " + tintError); }
            try { this.clearReleasingSkillStatus(); }
            catch (statusError) { cc.log("[BattlePauseGuard] " + statusError); }
        }, skillEffectInfo.pause_time / 1000, this);

        departJuggler.delayCall(function() {
            if (cc.director.getRunningScene() !== curScene) return;
            try {
                this.setScaleX(arguments[0]);
                this.setScaleY(arguments[1]);
            } catch (scaleError) { cc.log("[BattlePauseGuard] " + scaleError); }
        }, skillEffectInfo.pause_time / 1000, character, [preScaleX, preScaleY]);
    },

    /**
     * 根据技能ID获取buff表现信息
     * @param id
     * @param skill_id
     */
    getBuffEffectInfo: function(skill_id) {
        if (this._buffEffectSource !== Config.buffEffect)
        {
            this._buffEffectSource = Config.buffEffect;
            this._buffEffectIndex = Object.create(null);
            for (var i in Config.buffEffect)
            {
                var row = Config.buffEffect[i];
                var key = String(row.skill_id);
                if (!(key in this._buffEffectIndex)) this._buffEffectIndex[key] = row;
            }
        }
        return this._buffEffectIndex[String(skill_id)] || null;
    },

    /**
     * 获取技能表现信息
     * @param id
     * @returns {*}
     */
    getSkillEffectInfo: function(id) {

        return Config.skillEffect[id];
        //        for(var i in Config.skillEffect){
        //            if(Config.skillEffect[i].id == id){
        //                return Config.skillEffect[i];
        //            }
        //        }
        //        return null;
    },

    /**
     * 创建角色
     * @param characters
     */
    createPlayer: function(characters, isag) {
        if (isag == undefined)
        {
            isag = 0;
        }
        var rtn = new Array();

        for (var i in characters)
        {
            var playerData = characters[i];
            playerData.isag = isag;
            var character = BaseCharacter.create(playerData);
            if (!character) continue;   // J371d: thiếu model ⇒ bỏ qua đơn vị (trước đây ném lỗi giữa vòng dựng)

            var curScene = cc.director.getRunningScene();

            curScene.layer.addCharacter(character);
            rtn.push(character);
        }

        return rtn;
    },

    /**
     * 删除角色
     * @param character
     */
    removeCharacterFromStage: function(character) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;
        curScene.layer.removeCharacter(character);
    },

    /**
     * 获取场景角色
     * @param id
     * @returns {*}
     */
    getCharacterById: function(id) {
        var curScene = cc.director.getRunningScene();
        if (!(curScene instanceof FightScene || curScene instanceof ReplayScene)) return;
        return curScene.layer._characterLayer.getCharacterById(id);
    },

    initBattle: function() {
        this.characterSkillMap = {};
        this.castingSoundEffectMap = {};

        /**
         * 移动事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onMove, this.onMoveHandler, this);
        /**
         * 停止事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onStop, this.onStopHandler, this);
        /**
         * 施法事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onCast, this.onCastHandler, this);

        /**
         * 打断施法事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onBreakCast, this.onBreakCastHandler, this);

        /**
         * 大招引导开始
         */
        EventDispatcher.shared().addListener(BattleEvent.onSkillGuild, this.onGuideSkillBeginHandler, this);

        /**
         * 大招引导结束
         */
        EventDispatcher.shared().addListener(BattleEvent.onSkillGuildEnd, this.onGuideSkillEndHandler, this);

        /**
         * 大招蓄力开始
         */
        EventDispatcher.shared().addListener(BattleEvent.onSkillGrow, this.onStoreEnergyStart, this);

        /**
         * 大招蓄力结束
         */
        EventDispatcher.shared().addListener(BattleEvent.onSkillGrowEnd, this.onStoreEnergyEnd, this);

        /**
         * 被击事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onHurt, this.onHurtHandler, this);

        /**
         * buff 治疗或伤害
         */
        EventDispatcher.shared().addListener(BattleEvent.onHeal, this.onHealHandler, this);

        /**
         * buff 能量获取
         */
        EventDispatcher.shared().addListener(BattleEvent.onPowerUp, this.onPowerUpHandler, this);

        /**
         * buff开始事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onBuffStart, this.onBuffStartHandler, this);

        /**
         * buff结束事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onBuffEnd, this.onBuffEndHandler, this);

        /**
         * 战斗信息初始化
         */
        EventDispatcher.shared().addListener(BattleEvent.BATTLELOGINITEVENT, this.onBattleInit, this);

        /**
         * 战斗结束
         */
        EventDispatcher.shared().addListener(BattleEvent.BATTLELOGENDEVENT, this.onBattleEnd, this);

        /**
         * 新单位加入战斗
         */
        EventDispatcher.shared().addListener(BattleEvent.onNewUnitJoin, this.onNewUnitJoin, this);

        /**
         * 被击退事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onPush, this.onPushHandler, this);

        /**
         * 被击飞事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onPushFly, this.onPushFlyHandler, this);

        /**
         * 被牵引事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onDrag, this.onDragHandler, this);

        /**
         * 跳跃技能
         */
        EventDispatcher.shared().addListener(BattleEvent.onActionWillJump, this.onActionJumpHandler, this);

        /**
         * 免疫或减伤事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onImmunityEvent, this.onImmunityEventHandler, this);

        /**
         * 攻击力上升事件
         */
        EventDispatcher.shared().addListener(BattleEvent.onDamageUp, this.onDamageUpHandler, this);

        /**
         * 删除单位
         */
        EventDispatcher.shared().addListener(BattleEvent.killCalledUnit, this.onKillCalledUnitHandler, this);

        /**
         * 单位假死
         */
        EventDispatcher.shared().addListener(BattleEvent.onPretendDead, this.onPretendDeadHandler, this);

        /**
         * 单位重生
         */
        EventDispatcher.shared().addListener(BattleEvent.onRevie, this.onRevieHandler, this);
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
    }

});

var _fightDataManagerInstance = null;

FightDataManager.destroyInstance = function() {
    if (_fightDataManagerInstance)
        _fightDataManagerInstance.onExit();
    delete _fightDataManagerInstance;
    _fightDataManagerInstance = null;
};

FightDataManager.instance = function() {
    if (!_fightDataManagerInstance)
    {
        _fightDataManagerInstance = new FightDataManager();
    }
    return _fightDataManagerInstance;
};

