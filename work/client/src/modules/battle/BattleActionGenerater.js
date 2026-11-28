/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-20
 * Time: 上午10:55
 *
 *  战斗动作生成器
 *
 */


var LOCUSSPEED = 1800;                     //飞行道具飞行速度
var STIFFTIME = 300;                        //受击硬直时间
var PUSHSTIFFTIME = 800;                    //击退、击飞、牵引硬直时间
var DRAGDISTANCE = 50;                      //牵引至目标的最近距离
var NEWUNITIDBEGIN = 100000000000;          //召唤或者复活增加的ID值
var NEWUNITIHTZS = 20000000000;             //复活敌方需要额外增加的id;


var J247_KILL_HP_RATIO = 0.15;  // J247: Bijudama+ kết liễu dưới 15% máu
var J247_DEF_STACK_MAX = 10;   // J247: trần cộng dồn giảm thủ Hanzo (10 tầng x 5% = 50% thủ gốc)
var BattleActionGenerater = cc.Class.extend({

    /**
     * 生成一个战斗动作
     * @param actor             施法者
     * @param idea              想法
     * @param attackGroup       进攻队伍
     * @param defenceGroup      防守队伍
     * @param timepoint         发生时间点
     * @returns {Array}
     */
    generate: function(actor, idea, attackGroup, defenceGroup, timepoint) {
        var rtn = [];

        if (idea.target != null)
        {
            var ba = this.generateLogic(actor, idea, idea.target, idea.appendTargets, timepoint, attackGroup, defenceGroup, 0, null);
            if (ba != null)
            {
                rtn.push(ba);
            }
        }


        //为额外的目标发配技能影响，此action不返回施法者动作记录
        if (idea.appendTargets && idea.appendTargets.length > 0 && idea.target.id != -1)
        {
            for (var i = 0; i < idea.appendTargets.length; i++)
            {
                this.generateLogic(actor, idea, idea.appendTargets[i], null, timepoint, attackGroup, defenceGroup, i + 1, ba.linkRdn);
            }
        }

        return rtn;
    },

    /**
     * 为施法者生成一个battleAction
     * @param actor
     * @param idea
     * @param target
     * @param appendTargets
     * @param timepoint
     * @param ag
     * @param dg
     * @param ind                        多目标技能发射延时（依次增加）
     * @param actRdn                        随机链接技能的随机值
     * @returns {BattleAction}
     */
    generateLogic: function(actor, idea, target, appendTargets, timepoint, ag, dg, ind, actRdn) {
        var sk = idea.skill;
        var cfg = sk.config;

        var ba = new BattleAction();
        ba.actor = actor;
        ba.target = target;
        ba.appendTargets = appendTargets;
        ba.skill = idea.skill;
        ba.casterAction = true;
        if (target.id == -1)
        {
            //地板技能
            ba.groundPos = target.getCurPosition();
            BattleManager.shared().groundGrounp.push(target);
        }

        //特殊处理：迪达拉自爆技能（当技能id为20311时，判断actor血量是否小于等于10%，是则提高50%的伤害(标志位)，并且在动作完成时杀死迪达拉）
        // J395 (A3): Tự Nổ+ 30311 (thức tỉnh) -> Tự Nổ 2+ 30315 như 20311 -> 20315 — giữ ngưỡng/hệ số GỐC (20% máu, +50%)
        if (sk.config.id == 20311 || (sk.config.id == 30311 && Config.skill[30315]))
        {
            var hpper = actor.getHp() / actor.getMaxHp();
            if (hpper <= .2)
            {
                var clonesk = sk.clone();
                clonesk.config = Config.skill[sk.config.id == 30311 ? 30315 : 20315];
                ba.explodeMode = true;
                ba.skill = clonesk;
                sk = clonesk;
            }
        }

        //特殊处理：佩恩大招 20381（大招）的时候，随机改成20385或20386
        if (sk.config.id == 20381)
        {
            var clonesk = sk.clone();
            var rdn = actor.getRdn(100);
            if (actRdn != null)
            {
                rdn = actRdn;
            }
            if (rdn < 50)
            {
                clonesk.config = Config.skill[20385];
            } else
            {
                clonesk.config = Config.skill[20386];
            }
            ba.linkRdn = rdn;
            ba.skill = clonesk;
            sk = clonesk;
            cfg = sk.config;
        }


        //特殊处理：小南 20362（小招）的时候，随机改成20366或20367或20368
        //特殊处理：三代 20413（小招）的时候，随机换成20415，20416，20417中的一个
        //特殊处理：博人 11000（小招）的时候，随机改成21008，21009，21010
        //特殊处理：成年勘九郎 21015（小招）的时候，随机改成21016，21017，21018
        //特殊处理：大筒木羽衣 21027（小招）的时候，随机改成21028，21029
        if ((sk.config.id == 20362 || sk.config.id == 20413 || sk.config.id == 11000 || sk.config.id == 21015 || sk.config.id == 21027) && sk.clonesk)
        {
            var sourcesk = sk;
            var clonesk = sk.clonesk;
            ba.linkRdn = rdn;
            ba.skill = clonesk;
            sk.clonesk = null;
            sk = clonesk;
            sk.sourceskill = sourcesk;
            cfg = sk.config;
        }


        var o1 = this.isEffectEffcted(actor, cfg, sk, "1");
        var o2 = this.isEffectEffcted(actor, cfg, sk, "2");
        var o3 = this.isEffectEffcted(actor, cfg, sk, "3");


        if (o1 || o2 || o3)
        {
            //如果有效果触发,将技能复制并push至目标受攻击堆栈，返回施法BattleAction
            var effsk = ba.skill.clone();
            var efba = new BattleAction();

            //没有计算移除影响时间，在实际产生影响时计算（因为需要判断改效果的类型）
            var skdamdelay = this.getSkillDelayDamtime(actor, target, cfg);
            if (o1)
            {
                effsk.effects[0].isactive = true;
                //当前时间 + 技能本身效果产生延时 + 间隔产生时间 - 大招暂停时间
                //effsk.effects[0].startCountPoint = timepoint + skdamdelay + ind*cfg.getValByKey("mutidam_time") - sk.castpause;
                //现在大招不暂停战斗系统，因此不需要再减暂停时间
                effsk.effects[0].startCountPoint = timepoint + skdamdelay + ind * cfg.getValByKey("muti_target_time");

            }

            if (o2)
            {
                effsk.effects[1].isactive = true;
                //            effsk.effects[1].startCountPoint = timepoint + skdamdelay + ind*cfg.getValByKey("mutidam_time") - sk.castpause;
                //现在大招不暂停战斗系统，因此不需要再减暂停时间
                effsk.effects[1].startCountPoint = timepoint + skdamdelay + ind * cfg.getValByKey("muti_target_time");
            }

            if (o3)
            {
                effsk.effects[2].isactive = true;
                //            effsk.effects[2].startCountPoint = timepoint + skdamdelay + ind*cfg.getValByKey("mutidam_time") - sk.castpause;
                //现在大招不暂停战斗系统，因此不需要再减暂停时间
                effsk.effects[2].startCountPoint = timepoint + skdamdelay + ind * cfg.getValByKey("muti_target_time");
            }
            efba.actor = actor;
            efba.target = target;
            efba.skill = effsk;
            efba.casterAction = false;
            if (ba.explodeMode)
            {
                efba.explodeMode = true;
            }

            //如果是跳跃技能，则需要告知跳跃次数
            if (cfg.getValByKey("arng") == SKILLARNG_JUMP)
            {
                efba.jumpAction = cfg.getValByKey("lauch_num");
            }


            target.addBattleAction(efba);

            //施法增加能量(仅对第一目标使用时增加，附加目标计算时不增加能量）
            if ((cfg.getValByKey("type") == SKILLTYPE_RATE || cfg.getValByKey("type") == SKILLTYPE_COOLDOWN || cfg.getValByKey("type") == SKILLTYPE_ONSTART) && appendTargets != null)
            {
                //            actor.setPower(actor.getPower()+10);
                actor.setPower(actor.getPower() + 7);
            }


            //如果是共生则多复制一个到施法者身上（特殊处理）,并将目标的共生buff删除
            if ((cfg.getValByKey("var_1_effect") == SKILLEFFECT_DAMAGECOPY ||
                cfg.getValByKey("var_2_effect") == SKILLEFFECT_DAMAGECOPY ||
                cfg.getValByKey("var_3_effect") == SKILLEFFECT_DAMAGECOPY
            ) && appendTargets != null)
            {

                //如果目标有无敌或消失，则不起作用
                if (target.hasImmunity())
                {
                    for (var ii = 0; ii < target.actions.length; ii++)
                    {
                        if (target.actions[ii] == efba)
                        {
                            target.actions.splice(ii, 1);
                            break;
                        }
                    }
                } else
                {
                    var has = false;
                    var efbacp = efba.clone();
                    if (cfg.getValByKey("var_1_effect") != SKILLEFFECT_DAMAGECOPY)
                    {
                        efbacp.skill.effects[0] = BattleSkillEffect.newOneUnit();
                    } else
                    {
                        efbacp.skill.effects[0].feedbackTarget = target;
                        efba.skill.effects[0].buffStatus = 0;
                        has = true;
                    }
                    if (cfg.getValByKey("var_2_effect") != SKILLEFFECT_DAMAGECOPY)
                    {
                        efbacp.skill.effects[1] = BattleSkillEffect.newOneUnit();
                    } else
                    {
                        efbacp.skill.effects[1].feedbackTarget = target;
                        efba.skill.effects[1].buffStatus = 0;
                        has = true;
                    }
                    if (cfg.getValByKey("var_3_effect") != SKILLEFFECT_DAMAGECOPY)
                    {
                        efbacp.skill.effects[2] = BattleSkillEffect.newOneUnit();
                    } else
                    {
                        efbacp.skill.effects[2].feedbackTarget = target;
                        efba.skill.effects[2].buffStatus = 0;
                        has = true;
                    }
                    if (has)
                    {
                        efbacp.casterAction = false;
                        actor.addBattleAction(efbacp);
                    }
                }
            }

            //特殊处理：查克拉感知，如果是主动大招，则为所有的有感知buff单位加查克拉
            if ((sk.config.getValByKey("type") == SKILLTYPE_DRIVING) && appendTargets != null)
            {
                var allunit = ag.concat(dg);
                for (var i = 0; i < allunit.length; i++)
                {
                    var unit = allunit[i];
                    var mfske = unit.hasMagicFeel();
                    if (mfske != null)
                    {
                        var poweradd = 0;
                        if (mfske.buffEffVal2 == 0)
                        {
                            poweradd = mfske.buffEffVal;
                        } else
                        {
                            poweradd = unit.getMaxPower() * mfske.buffEffVal;
                        }
                        var realadd = unit.setPower(unit.getPower() + poweradd);

                        if (realadd > 0)
                        {
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onPowerUp, timepoint, unit, realadd);

                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onPowerUp, [timepoint, unit, realadd]);
                            }

                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >>【" + unit.hero.config.name + "(id:" + unit.id + ",x:" + unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + ")】获得了 " + poweradd + " 点能量");
                            }
                        }

                    }
                }
            }



            //将已使用的技能设置冷却
            if (appendTargets != null)
            {
                if (sk.sourceskill != null)
                {
                    sk.sourceskill.cooldown += sk.sourceskill.config.getValByKey("cd_rnd");
                } else
                {
                    sk.cooldown += sk.config.getValByKey("cd_rnd");
                }
            }

            // 主动大招释放后消耗全部能量，防止无限连发大招
            if (sk.config.getValByKey("type") == SKILLTYPE_DRIVING)
            {
                actor.setPower(0);
                if (typeof DuyenBattle != "undefined") DuyenBattle.onUlt(BattleManager.shared(), actor, timepoint);   // J390d duyên: trigger "ult" (đường ulti chính)
            }


            //将其他技能的冷却轮减1
            if (appendTargets != null)
            {
                for (var i = 0; i < actor.hero.getSkills().length; i++)
                {
                    var ele = actor.hero.getSkills()[i];
                    if (ele == (sk.sourceskill == null ? sk : sk.sourceskill))
                    {
                        continue;
                    }

                    ele.cooldown--;
                    if (ele.cooldown < 0)
                    {
                        ele.cooldown = 0;
                    }
                }
            }

            return ba;
        }
        return null;
    },

    /**
     * 判断这个技能的效果是否会产生
     * @param actor
     * @param cfg
     * @param sk
     * @param effindex
     * @returns {boolean}
     */
    isEffectEffcted: function(actor, cfg, sk, effindex) {

        //特殊处理：卡卡西大招雷切（如果未达蓄力满值，则不触发第二个效果-眩晕）
        if (cfg.id == 20051 && !actor.skillcatagroyIsMaxCast && effindex == 2)
        {
            return false;
        }

        var rate = Math.floor((cfg.getValByKey("var_" + effindex + "_rat") +
            (sk.getLevel() - 1) * cfg.getValByKey("var_" + effindex + "_rat_inc")) * 100);
        var isEffected = false;
        if (rate >= 100)
        {
            return true;
        }
        if (rate == 0)
        {
            return false;
        }

        this.isInRate(actor, rate, 100);
        return isEffected;
    },

    /**
     * 判断一个随机数是否在指定范围内
     * @param actor
     * @param rate
     * @param toprate
     * @returns {boolean}
     */
    isInRate: function(actor, rate, toprate) {
        var rdn = actor.getRdn(toprate);
        return rdn <= rate;
    },

    /**
     * 计算技能对战斗单位本身造成的伤害 (如果是第一次计算，需计算技能的移除时间）
     * @param unit
     * @param timepoint
     * @param bm
     */
    countSkillEffect: function(unit, timepoint, bm) {
        var acts = unit.actions;
        var rtn = [];
        var ac;


        var len = acts.length;
        for (var i = 0; i < len; i++)
        {
            var isoneactive = false;

            if (acts[i] && acts[i].skill.effects[0].startCountPoint <= timepoint && acts[i].skill.effects[0].isactive && !acts[i].skill.effects[0].doEffStarted)
            {
                ac = this.countSkillEffectByAction(acts[i], 1, bm, timepoint);
                isoneactive = true;
            }

            if (acts[i] && acts[i].target && acts[i].target.getHp() > 0)
            {
                if (acts[i] && acts[i].skill.effects[1].startCountPoint <= timepoint && acts[i].skill.effects[1].isactive && !acts[i].skill.effects[1].doEffStarted)
                {
                    ac = this.countSkillEffectByAction(acts[i], 2, bm, timepoint);
                    isoneactive = true;
                }
                if (acts[i] && acts[i].skill.effects[2].startCountPoint <= timepoint && acts[i].skill.effects[2].isactive && !acts[i].skill.effects[2].doEffStarted)
                {
                    ac = this.countSkillEffectByAction(acts[i], 3, bm, timepoint);
                    isoneactive = true;
                }
            }

            if (isoneactive)
            {
                if (ac != null && unit.id > 0)
                {
                    rtn.push(ac);
                }
            }


            //特殊：如果有全体解印，需要解除debuff并广播解印技能的onHurt消息
            if (acts[i] && acts[i].target && (acts[i].target.hero.config.id == 10410 || acts[i].target.hero.config.id == 10570 || acts[i].target.hero.config.id == 10640 || acts[i].target.hero.config.id == 10790 || acts[i].target.hero.config.id == 10810 || acts[i].target.hero.config.id == 10820 || acts[i].target.hero.config.id == 17000 || acts[i].target.hero.config.id == 17001) && acts[i].target.hasDebuff())
            {
                var jysk = acts[i].target.hasJieYin();
                if (jysk)
                {
                    acts[i].target.willJieYin = true;
                    acts[i].target.willJieYinSkillId = jysk.id
                }
            }

            //特殊：如果有单体解印，需要解除debuff并广播解印技能的onHurt消息
            if (acts[i] && acts[i].target && (acts[i].target.hero.config.id == 10830 || acts[i].target.hero.config.id == 10840 || acts[i].target.hero.config.id == 10860 || acts[i].target.hero.config.id == 10880 || acts[i].target.hero.config.id == 10900 || acts[i].target.hero.config.id == 10930 || acts[i].target.hero.config.id == 10940 || acts[i].target.hero.config.id == 10960 ||
                acts[i].target.hero.config.id == 10970 || acts[i].target.hero.config.id == 11000 || acts[i].target.hero.config.id == 11060 || acts[i].target.hero.config.id == 11020) && acts[i].target.hasDebuff())
            {
                var jysk = acts[i].target.hasJieYinDanTi();
                if (jysk) // 单体解控
                {
                    acts[i].target.willJieYin = true;
                    acts[i].target.willJieYinSkillId = jysk.id
                }
            }

            //特殊：如果有强力单体解控，需要解除debuff并广播解印技能的onHurt消息
            if (acts[i] && acts[i].target && (acts[i].target.hero.config.id == 11040 || acts[i].target.hero.config.id == 11060) && acts[i].target.hasDebuffEx())
            {
                var jysk = acts[i].target.hasJieYinDanTiEx();
                if (jysk) // 强力单体解控
                {
                    acts[i].target.willJieYin = true;
                    acts[i].target.willJieYinSkillId = jysk.id
                }
            }


            //清空已过时的技能影响。若3个效果已全部超时，则此action已完成使命，可以删除
            if (acts[i] && acts[i].skill.effects[0].doEffStarted && acts[i].skill.effects[0].removePoint <= timepoint)
            {
                acts[i].skill.effects[0].isactive = false;
                delete acts[i].skill.effects[0].limited;
                //如果是改变数值的buff，则需要相应恢复原数值
                this.resumeBuff(acts[i].target, acts[i].skill.effects[0], timepoint, acts[i].skill);
            }
            if (acts[i] && acts[i].skill.effects[1].doEffStarted && acts[i].skill.effects[1].removePoint <= timepoint)
            {
                acts[i].skill.effects[1].isactive = false;
                delete acts[i].skill.effects[1].limited;
                this.resumeBuff(acts[i].target, acts[i].skill.effects[1], timepoint, acts[i].skill);
            }
            if (acts[i] && acts[i].skill.effects[2].doEffStarted && acts[i].skill.effects[2].removePoint <= timepoint)
            {
                acts[i].skill.effects[2].isactive = false;
                delete acts[i].skill.effects[2].limited;
                this.resumeBuff(acts[i].target, acts[i].skill.effects[2], timepoint, acts[i].skill);
            }

            var delarr = null;
            if (acts[i] &&
                acts[i].skill.effects[0].isactive == false && acts[i].skill.effects[0].removePoint <= timepoint &&
                acts[i].skill.effects[1].isactive == false && acts[i].skill.effects[1].removePoint <= timepoint &&
                acts[i].skill.effects[2].isactive == false && acts[i].skill.effects[2].removePoint <= timepoint
            )
            {
                delarr = acts.splice(i, 1);
                i--;
            }

            if (delarr && delarr.length > 0)
            {
                var odelact = delarr[0];
                var thecfg = odelact.skill.config;

                //如果是跳跃技能，则重置并且跳至最近友方目标
                if (thecfg.getValByKey("arng") == SKILLARNG_JUMP)
                {

                    var delact = odelact.clone();

                    var delsk = delact.skill;
                    var delcfg = delsk.config;


                    var oldtar = delact.target;
                    if (delact.jumpAction > 0)
                    {
                        delact.jumpAction--;
                        for (var j = 0; j < delsk.effects.length; j++)
                        {
                            var eff = delsk.effects[j];
                            if (eff.startCountPoint > 0)
                            {
                                eff.isactive = true;
                                eff.doEffStarted = false;
                                eff.startCountPoint = timepoint + delcfg.getValByKey("muti_target_time");
                                eff.removePoint = 0;
                                eff.physicDmg = 0;
                                eff.magicDmg = 0;
                            }
                        }

                        var tar = delact.target;
                        var thedir = delact.jumpDirction;
                        if (thedir == 0)
                        {
                            var isagu = BattleAI.shared().isAgUnit(bm, tar);
                            thedir = isagu ? -1 : 1;
                            delact.jumpDirction = thedir;
                        }
                        var newtar = BattleAI.shared().findFriendByDirection(bm, tar, thedir);
                        if (newtar != null)
                        {
                            newtar.addBattleAction(delact);
                            delact.target = newtar;
                        } else
                        {
                            thedir = 0 - thedir;
                            delact.jumpDirction = thedir;
                            newtar = BattleAI.shared().findFriendByDirection(bm, tar, thedir);
                            if (newtar != null)
                            {
                                newtar.addBattleAction(delact);
                                delact.target = newtar;
                            }
                        }

                        EventDispatcher.shared().dispatchEvent(BattleEvent.onActionWillJump, timepoint, oldtar, delact, delcfg.getValByKey("muti_target_time"));

                        var bmg = BattleManager.shared();
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onActionWillJump, [timepoint, oldtar, delact, delcfg.getValByKey("muti_target_time")]);
                        }
                    }
                }
            }
        }

        return rtn;
    },


    /**
     * 计算action对战斗单位的影响
     * @param act
     * @param effindex
     * @param bm
     * @param timepoint
     */
    // J261: duyên ra trận triệu hồi — chỉ số = pct × chỉ số chủ; không tính thắng/thua (calledUnit); cờ noPowerGain.
    spawnDuyenUnit: function(bm, owner, e, pct, fid, timepoint) {
        var etar = owner.nearlyEnemy(bm, false, false);
        if (etar == null) etar = owner.getEnemies(bm, false, false)[0];
        if (!etar) return null;
        var monster = MonsterUnitGenerater.gen(e.hero, e.quality || 1, owner.hero.level || 1, false);
        monster._maxhp = owner._maxhp * pct;
        monster.setHp(monster._maxhp);
        monster.physicDmg = owner.physicDmg * pct;
        monster.physicDef = owner.physicDef * pct;
        monster.magicDmg = owner.magicDmg * pct;
        monster.magicDef = owner.magicDef * pct;
        monster.id = owner.id + NEWUNITIDBEGIN + (bm.addedId);
        bm.addedId += 20;
        monster.physicCirt = 0;
        monster.magicCirt = 0;
        monster.calledUnit = true;
        monster.duyenBond = fid;
        monster.noPowerGain = !!e.no_power_gain;
        owner.getFriends(bm).push(monster);
        monster.setCurPosition(cc.p(owner.getCurPosition().x + (owner.getCurPosition().x < etar.getCurPosition().x ? 60 : -60), owner.getCurPosition().y));
        monster.stiffpoint = timepoint + 1000;
        if (Config.skill[25002] && monster.hero.config.id == 15261)
        {
            var ba = new BattleAction();
            ba.actor = monster;
            ba.target = monster;
            ba.skill = new Skill(Config.skill[25002]);
            ba.skill.setLevel(1);
            ba.skill.effects[0].buffStatus = Config.skill[25002].getValByKey("var_1_effect");
            ba.skill.effects[0].isactive = true;
            ba.skill.effects[0].startCountPoint = timepoint;
            ba.skill.effects[0].removePoint = _timemax_;
            ba.skill.effects[0].doEffStarted = false;
            monster.addBattleAction(ba);
        }
        var sk = new Skill(Config.skill[20282] || Config.skill[Config.hero[e.hero].id]);
        sk.setLevel(1);
        EventDispatcher.shared().dispatchEvent(BattleEvent.onNewUnitJoin, timepoint, owner, sk, monster);
        var bmg = BattleManager.shared();
        if (bmg.replaydata) bmg.replaydata.pushAction(timepoint, BattleEvent.onNewUnitJoin, [timepoint, owner, sk, monster]);
        return monster;
    },

    // J408: bọc — đơn vị không có beastRule đi thẳng vào hàm gốc (không đổi kết quả)
    countSkillEffectByAction: function(act, effindex, bm, timepoint) {
        var bt = act.target, ba = act.actor;
        if ((bt && bt.hero && bt.hero.beastRule) || (ba && ba.hero && ba.hero.beastRule) || BeastRules.current) {
            return BeastRules.count(this, this._countSkillEffectByActionBase, arguments);
        }
        return this._countSkillEffectByActionBase(act, effindex, bm, timepoint);
    },

    _countSkillEffectByActionBase: function(act, effindex, bm, timepoint) {
        var actor = act.actor;
        var sk = act.skill;
        var cfg = sk.config;
        var target = act.target;
        var ske = sk.effects[effindex - 1];
        var dmgpersentup = 1;

        var vareffect = cfg.getValByKey("var_" + effindex + "_effect");

        // J247(d): Bijudama+ (30175) kết liễu mục tiêu dưới 15% máu — skill chỉ có 3 ô hiệu ứng (đã dùng hết) nên KILL xử lý ở đây, ngưỡng hằng J247_KILL_HP_RATIO, trước khi tính sát thương
        if (effindex == 1 && cfg.id == 30175 && target.hero && target.getHp() > 0 && target.id != -1)
        {
            var kthr = J247_KILL_HP_RATIO;
            if (target.hero.config.type == Hero.TROOP_TAIL)
            {
                kthr = kthr / 2;
            }
            if (target.getHp() / target.getMaxHp() < kthr && (this.magicBuffCounter(actor, target, bm, timepoint, 0)).v != -2)
            {
                target.setHp(0);
                EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, target, 99999);
                if (BattleManager.shared().replaydata)
                {
                    BattleManager.shared().replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, target, 99999]);
                }
                var kr = target.hasRevie();
                if (kr && kr.buffStatus == SKILLEFFECT_REVIVE)
                {
                    kr.buffStatus = 0;
                    kr.removePoint = timepoint;
                }
            }
        }

        // J247(a): Hanzo 30481/30483/30485 — mỗi lần trúng giảm thêm 5% thủ vật lý + chakra GỐC của mục tiêu, cộng dồn đến hết trận
        // (không gỡ theo thời gian; theo từng mục tiêu). Trần J247_DEF_STACK_MAX tầng = 50% thủ gốc để thủ không xuống âm.
        if (effindex == 1 && (cfg.id == 30481 || cfg.id == 30483 || cfg.id == 30485) && target.hero && target.j247DefStacks < J247_DEF_STACK_MAX)
        {
            target.j247DefStacks++;
            target.physicDef = Math.max(0, target.physicDef - target.hero.physicDef * 0.05);
            target.magicDef = Math.max(0, target.magicDef - target.hero.magicDef * 0.05);
        }


        //特殊处理：伤害收集者
        if (cfg.getValByKey("type") == 2 && actor.collectDmg > 0)
        {
            //如果该招是大招，则将收集伤害泄出
            if (target.id == -1)
            {
                //如果是木桩，则将伤害泄给木桩目标
                target.collectDmg = Math.floor(actor.collectDmg);
                target.collectDmgActor = actor;
            } else
            {
                if (target.hero.config.id == 16301)
                {
                    //三尾只受1点伤害
                    actor.collectDmg = 1;
                }

                target.willKillHp = actor.collectDmg;
                target.willKillHpPoint = timepoint + _battle_runningout_split * 20;
                //累计伤害
                actor.dmgTotal += actor.collectDmg;

                if (BattleManager.shared().openlog)
                {
                    cc.log("【" + target.hero.config.name + "】受到了收集伤害：" + actor.collectDmg);
                }
            }
            actor.collectDmg = 0;
        }

        /*
         * 地板单位，则复制动作给相应目标，并且从地板列表中删除，不再计算
         */
        if (target.id == -1 && !target.isActionsCopied)
        {
            if (target.followUnit != null)
            {
                target.setCurPosition(target.followUnit.getCurPosition());
                target.followUnit = null;
            }

            BattleManager.shared().removeGroundUnit(target);
            var eg = actor.getAliveEnemy(bm, false, false);
            if (eg.length > 0)
            {
                var arng = cfg.getValByKey("arng");


                var rangeeff = 0; //蓄力增加的影响范围
                //特殊技能对目标的处理
                if (actor.skillcatagroy > 0)
                {
                    switch (actor.skillcatagroypowertype)
                    {
                        //增加伤害
                        case SKILLEFFECTPOWDERTYPE_DMAGE:
                            if (vareffect == SKILLEFFECT_PHYSICDAMAGE)
                            {
                                stat_add(ske, "physicDmg", actor.skillcatagroyappendValue);
                            } else
                            {
                                stat_add(ske, "magicDmg", actor.skillcatagroyappendValue);
                            }
                            act.dmgUpvalue = actor.skillcatagroyappendValue;
                            break;
                        //增加目标数量
                        case SKILLEFFECTPOWDERTYPE_TARGETNUM:
                            break;
                        //增加影响范围
                        case SKILLEFFECTPOWDERTYPE_DISTANCE:
                            rangeeff = actor.skillcatagroyappendValue;
                            break;
                        case SKILLEFFECTPOWDERTYPE_DMAGETIME:
                            break;
                        case SKILLEFFECTPOWDERTYPE_DMAGEPERSENT:
                            //                        if(vareffect == SKILLEFFECT_PHYSICDAMAGE){
                            //                            ske.physicDmg *= (1.0+(actor.skillcatagroyappendValue/100));
                            //                        }else{
                            //                            ske.magicDmg *= (1.0+(actor.skillcatagroyappendValue/100));
                            //                        }
                            dmgpersentup = (1.0 + (actor.skillcatagroyappendValue / 100));
                            act.dmgUpPersent = dmgpersentup;
                            break;

                    }
                }
                switch (arng)
                {
                    case SKILLARNG_AREALOCK:
                    case SKILLARNG_AREAUNLOCK:
                    case SKILLARNG_GROUNDAREA:
                    case SKILLARNG_AREADISTANCE:
                        //如果是区域，则计算当前技能能够影响哪些目标
                        var dis = cfg.getValByKey("target_range") + rangeeff;
                        for (var i = 0; i < eg.length; i++)
                        {
                            var e = eg[i];
                            var rdis = Math.floor(Math.abs(e.getCurPosition().x - target.getCurPosition().x));
                            if (rdis <= dis)
                            {
                                var na = act.clone();
                                na.target = e;
                                e.addBattleAction(na);

                                if (target.collectDmg > 0)
                                {
                                    if (e.hero.config.id == 16301)
                                    {
                                        //三尾仅受1点伤害
                                        target.collectDmg = 1;
                                    }
                                    e.willKillHp = target.collectDmg;
                                    e.willKillHpPoint = timepoint + _battle_runningout_split * 20;

                                    if (target.collectDmgActor)
                                    {
                                        target.collectDmgActor.dmgTotal += target.collectDmg;
                                    }

                                    if (BattleManager.shared().openlog)
                                    {
                                        cc.log("【" + e.hero.config.name + "】受到了收集伤害：" + target.collectDmg);
                                    }
                                }
                            }
                        }
                        break;
                    case SKILLARNG_MUTIRANDOMLOCKRPEAT:
                        //随机可重复多目标
                        var targetsAppend = new Array();
                        targetsAppend = BattleAI.shared().getRandomEnemyRepeat(bm, actor, cfg.getValByKey("lauch_num"), false, true);
                        for (var i = 0; i < targetsAppend.length; i++)
                        {
                            var na = act.clone();
                            na.skill.effects[effindex - 1].startCountPoint += (cfg.getValByKey("muti_target_time") * i + sk.castpause);
                            na.target = targetsAppend[i];
                            na.skill.effects[effindex - 1].isactive = true;
                            na.skill.effects[effindex - 1].doEffStarted = false;
                            targetsAppend[i].addBattleAction(na);

                            if (target.collectDmg > 0)
                            {
                                if (targetsAppend[i].hero.config.id == "16301")
                                {
                                    //三尾仅受1点伤害
                                    target.collectDmg = 1;
                                }

                                targetsAppend[i].willKillHp = target.collectDmg;
                                targetsAppend[i].willKillHpPoint = timepoint + _battle_runningout_split * 20;

                                if (target.collectDmgActor)
                                {
                                    target.collectDmgActor.dmgTotal += target.collectDmg;
                                }

                                if (BattleManager.shared().openlog)
                                {
                                    cc.log("【" + targetsAppend[i].hero.config.name + "】受到了收集伤害：" + target.collectDmg);
                                }
                            }
                        }
                        break;

                    case SKILLARNG_LINEAREA:
                        //移动地板单位
                        if (rangeeff > 0)
                        {
                            if (actor.getCurPosition().x < target.getCurPosition().x)
                            {
                                target.setCurPosition(cc.p(target.getCurPosition().x + rangeeff, target.getCurPosition().y));
                            } else
                            {
                                target.setCurPosition(cc.p(target.getCurPosition().x - rangeeff, target.getCurPosition().y));
                            }
                        }
                        //直线类型，目标和发起之间的目标全中
                        var dis = cfg.getValByKey("target_point") + rangeeff;
                        //移动木桩到正确的位置
                        if (target.getCurPosition().x > actor.getCurPosition().x)
                        {
                            target.getCurPosition().x = (actor.getCurPosition().x + dis);
                        } else if (target.getCurPosition().x < actor.getCurPosition().x)
                        {
                            target.getCurPosition().x = (actor.getCurPosition().x - dis);
                        } else
                        {

                        }
                        var ctarget = actor.nearlyEnemy(bm, false, true);
                        if (ctarget)
                        {
                            target.setCurPosition(ctarget.getCurPosition());
                        }
                        //发起者和木桩的方向 1 向右，-1向左
                        if (actor.getCurPosition().x < target.getCurPosition().x)
                        {
                            dir = 1;
                        } else
                        {
                            dir = -1;
                        }

                        for (var i = 0; i < eg.length; i++)
                        {
                            var e = eg[i];
                            var rdis = Math.floor(Math.abs(e.getCurPosition().x - actor.getCurPosition().x));
                            if (rdis <= dis && ((dir == 1 && e.getCurPosition().x > actor.getCurPosition().x)
                                || (dir == -1 && e.getCurPosition().x < actor.getCurPosition().x)
                            ))
                            {
                                var na = act.clone();
                                na.target = e;
                                na.skill.effects[effindex - 1].isactive = true;
                                na.skill.effects[effindex - 1].doEffStarted = false;
                                e.addBattleAction(na);


                                if (target.collectDmg > 0)
                                {
                                    if (e.hero.config.id == "16301")
                                    {
                                        //三尾仅受1点伤害
                                        target.collectDmg = 1;
                                    }
                                    e.willKillHp = target.collectDmg;
                                    e.willKillHpPoint = timepoint + _battle_runningout_split * 20;

                                    if (target.collectDmgActor)
                                    {
                                        target.collectDmgActor.dmgTotal += target.collectDmg;
                                    }

                                    if (BattleManager.shared().openlog)
                                    {
                                        cc.log("【" + e.hero.config.name + "】受到了收集伤害：" + target.collectDmg);
                                    }
                                }
                            }
                        }

                        break;
                    case SKILLARNG_ALLENEMY:
                        for (var i = 0; i < eg.length; i++)
                        {
                            var e = eg[i];
                            var na = act.clone();
                            na.target = e;
                            e.addBattleAction(na);

                            if (target.collectDmg > 0)
                            {
                                if (e.hero.config.id == "16301")
                                {
                                    //三尾仅受1点伤害
                                    target.collectDmg = 1;
                                }
                                e.willKillHp = target.collectDmg;
                                e.willKillHpPoint = timepoint + _battle_runningout_split * 20;

                                if (target.collectDmgActor)
                                {
                                    target.collectDmgActor.dmgTotal += target.collectDmg;
                                }

                                if (BattleManager.shared().openlog)
                                {
                                    cc.log("【" + e.hero.config.name + "】受到了收集伤害：" + target.collectDmg);
                                }
                            }
                        }
                        break;
                }
            }
            target.isActionsCopied = true;
            if (target.collectDmg > 0)
            {
                target.collectDmg = 0;
            }

            //计算完毕，如果是大招带来的地板目标，则清空大招数值
            if (actor.skillcatagroy > 0)
            {
                actor.resetSkillGrow();
            }
            return null;
        }


        var effval = 0;

        //技能效果值计算
        if (cfg.id < 50000 || cfg.id >= 60000)
        {
            //普通技能
            if (cfg.getValByKey("var_" + effindex + "_type") == 0)
            {
                effval = (cfg.getValByKey("var_" + effindex + "_base") + (sk.getLevel() - 1) * cfg.getValByKey("var_" + effindex + "_inc"));
            } else
            {
                effval = (cfg.getValByKey("var_" + effindex + "_base") + (sk.getLevel() - 1) * cfg.getValByKey("var_" + effindex + "_inc"));
            }
        } else
        {
            //学院技能
            effval = (Math.pow(cfg.getValByKey("var_" + effindex + "_up"), (sk.getLevel() - 1)) - 1)
                / Math.log(cfg.getValByKey("var_" + effindex + "_up")) * cfg.getValByKey("var_" + effindex + "_inc")
                + cfg.getValByKey("var_" + effindex + "_base");
        }



        //========特殊技能成长处理============
        if (cfg.id == 20134)
        {
            effval = 0;
            for (var i = 1; i <= sk.getLevel(); i++)
            {
                effval += 1 / (i + 120);
            }
            effval = Math.floor(effval * 1000) * 0.001;
            effval += cfg.getValByKey("var_" + effindex + "_base");
        }

        if (cfg.id == 20202)
        {
            effval = 0;
            for (var i = 1; i <= sk.getLevel(); i++)
            {
                effval += 100 / (i + 100);
            }
            effval = Math.floor(effval * 1000) * 0.001;
            effval += cfg.getValByKey("var_" + effindex + "_base");
        }
        //===================================

        var efftime = 0;
        efftime = (cfg.getValByKey("time") +
            (sk.getLevel() - 1) * cfg.getValByKey("time_inc"));


        //免疫效果
        var imm = false;


        //========特殊技能成长处理(时间效果)============
        if (cfg.id == 20201)
        {
            efftime = 0;
            for (var i = 1; i <= sk.getLevel(); i++)
            {
                efftime += 10000 / (i + 120);
            }

            efftime += cfg.getValByKey("time");

            efftime = Math.floor(efftime * 100) * 0.01;
        }
        //===================================


        //判断是否是多次伤害
        if (effindex == 1 && (
            vareffect != SKILLEFFECT_PHYSICDMGPERTIME &&
            vareffect != SKILLEFFECT_MAGICDMGPERTIME &&
            vareffect != SKILLEFFECT_POWERPERTIME
        ) &&
            !act.isCopyAction && cfg.getValByKey("dam_times") > 1)
        {
            var cptimes = cfg.getValByKey("dam_times") - 1;

            var timesplit = 0;
            var timeaddtion = 0;
            var tsarr = [];
            if (isNaN(cfg.getValByKey("mutidam_time")))
            {
                tsarr = cfg.getValByKey("mutidam_time").split("\/");
            } else
            {
                timesplit = cfg.getValByKey("mutidam_time");
            }

            for (var i = 0; i < cptimes; i++)
            {
                var cpa = act.clone();

                if (tsarr.length > 0)
                {
                    timeaddtion += parseInt(tsarr[i]);
                }
                //仅在计算第一个effect的时候复制，因此需要计算3个effect的时间
                cpa.skill.effects[0].startCountPoint = ske.startCountPoint +
                    (tsarr.length > 0 ? (timeaddtion) : (timesplit * (i + 1)));
                cpa.skill.effects[1].startCountPoint = ske.startCountPoint +
                    (tsarr.length > 0 ? (timeaddtion) : (timesplit * (i + 1)));
                cpa.skill.effects[2].startCountPoint = ske.startCountPoint +
                    (tsarr.length > 0 ? (timeaddtion) : (timesplit * (i + 1)));

                if (cpa.skill.effects[0].removePoint > 0)
                {
                    cpa.skill.effects[0].removePoint = ske.removePoint +
                        (tsarr.length > 0 ? (timeaddtion) : (timesplit * (i + 1)));
                }
                if (cpa.skill.effects[1].removePoint > 0)
                {
                    cpa.skill.effects[1].removePoint = ske.removePoint +
                        (tsarr.length > 0 ? (timeaddtion) : (timesplit * (i + 1)));
                }
                if (cpa.skill.effects[2].removePoint > 0)
                {
                    cpa.skill.effects[2].removePoint = ske.removePoint +
                        (tsarr.length > 0 ? (timeaddtion) : (timesplit * (i + 1)));
                }

                cpa.skill.effects[0].buffStatus = cfg.getValByKey("var_1_effect");
                cpa.skill.effects[0].isactive = true;
                cpa.skill.effects[0].doEffStarted = false;
                cpa.skill.effects[1].buffStatus = cfg.getValByKey("var_2_effect");
                cpa.skill.effects[1].isactive = true;
                cpa.skill.effects[1].doEffStarted = false;
                cpa.skill.effects[2].buffStatus = cfg.getValByKey("var_3_effect");
                cpa.skill.effects[2].isactive = true;
                cpa.skill.effects[2].doEffStarted = false;


                //特殊处理，如果是以下ID,仅在最后一个拷贝放置第三个SkillEffect
                if (cfg.id == 20341 && i < (cptimes - 1))
                {
                    act.skill.effects[2] = BattleSkillEffect.newOneUnit();
                    cpa.skill.effects[2] = BattleSkillEffect.newOneUnit();
                }

                cpa.isCopyAction = true;
                target.addBattleAction(cpa);
            }
        }


        //特殊处理（20421色诱术对女角色无效）
        if (sk.config.id == 20421)
        {
            if (vareffect == SKILLEFFECT_CHARM && target.isFemale())
            {
                vareffect = SKILLEFFECT_PHYSICDAMAGE;
                efftime = 0;
            }
        }



        var vlske = actor.hasValueLimit();
        var acthasvl = null;
        if (vlske && vareffect != SKILLEFFECT_PHYSICDAMAGE && sk.config.id != 20453)
        {
            //当有数值抑制buff时，数字减少
            if (vlske.buffEffVal2 == 0)
            {
                effval += vlske.buffEffVal;
                acthasvl = { "t": 0, "v": vlske.buffEffVal };
            } else
            {
                effval = effval * (1 + vlske.buffEffVal);
                acthasvl = { "t": 1, "v": (1 + vlske.buffEffVal) };
            }
        }

        //无效效果
        if (vareffect == 0)
        {

        }
        //物伤
        else if (vareffect == SKILLEFFECT_PHYSICDAMAGE)
        {
            ske.buffStatus = SKILLEFFECT_PHYSICDAMAGE;

            var isshanbi = false;
            //检查目标是否闪避的buff，有则闪避
            var ske5 = target.hasShanbi();
            if (ske5 != null)
            {
                //有伤转回复
                var rdn = target.getRdn(100);
                if (rdn <= ske5.buffEffVal2)
                {
                    isshanbi = true;
                }
            }

            if (isshanbi)
            {
                ske.physicDmg = 0;
                ske.immunityType = 6;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 6);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 6]);
                }
            } else
            {

                var apd = actor.physicDmg;
                if (acthasvl)
                {
                    if (acthasvl.t == 0)
                    {
                        apd += acthasvl.v;
                    } else
                    {
                        apd *= acthasvl.v;
                    }
                }
                if (cfg.getValByKey("var_" + effindex + "_type") == 0)
                {
                    stat_add(ske, "physicDmg", (apd + actor.physicDmgAppendOnlyABattle + effval) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times")));
                } else if (cfg.getValByKey("var_" + effindex + "_type") == 1)
                {
                    stat_add(ske, "physicDmg", (apd * effval + actor.physicDmgAppendOnlyABattle) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times")));
                }

                stat_add(ske, "physicDmg", act.dmgUpvalue);
                stat_add(ske, "physicDmg", act.dmgUpPersent * ske.physicDmg - ske.physicDmg);

                ske.physicDmg -= Math.max(target.physicDef, 0) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
                if (ske.physicDmg <= 0)
                {
                    ske.physicDmg = 1;
                }
                //检查物免buff
                var pcObj = this.physicBuffCounter(actor, target, bm, timepoint, ske.physicDmg);
                var pc = pcObj.v;

                var cancrit = this.canCrit(actor, actor.physicCirt * 100, true);

                if (pc == -1)
                {
                    //物理免疫
                    ske.physicDmg = 0;
                    ske.immunityType = 1;
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 1);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 1]);
                    }
                } else if (pc == -2)
                {
                    //无敌
                    ske.physicDmg = 0;
                    ske.immunityType = 3;
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 3);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 3]);
                    }
                } else
                {

                    //计算最终伤害（物理伤害 - （ 物理防御 + 物理防御加成 + 物理免伤））
                    if (pcObj.n)
                    {
                        ske.physicDmg -= (pc) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
                    } else
                    {
                        ske.physicDmg -= pc;
                    }

                    //如果物防大于伤害，则仅造成1点伤害
                    if (ske.physicDmg < 1 && !target.allxishou)
                    {
                        ske.physicDmg = 1;
                    }

                    if (target.allxishou == true)
                    {
                        ske.physicDmg = 0;
                        target.allxishou = false;
                    }

                    if (cancrit)
                    {
                        stat_add(ske, "physicDmg", 2 * ske.physicDmg - ske.physicDmg);
                        ske.isCritHit = true;
                    }
                    if (typeof DuyenBattle != "undefined") DuyenBattle.hitMod(actor, target, ske, "physicDmg");   // J390 duyên: ST gây ra / GST / ST nhận thêm
                }

                var dmgtoheal = false;
                //检查目标是否有伤转回复的buff，有则免伤且回复相应血量
                var ske4 = target.hasDmgToHeal();
                if (ske4 != null)
                {
                    //有伤转回复
                    var rdn = target.getRdn(100);
                    if (rdn <= ske4.buffEffVal2)
                    {
                        dmgtoheal = true;
                    }
                }


                //检查血伤是否超过10%，是则打断该角色正在施法的技能,并使角色进入受创硬直 (蓄力状态不受打断）
                if (ske.physicDmg > target.getMaxHp() / 15 && !dmgtoheal)
                {
                    //伤害不再打断技能
                    //            this.breakCast(bm,target,timepoint,act);
                    target.stiffpoint = timepoint + STIFFTIME;
                }



                //检查目标是否有反伤buff，有则需要给施法者也造成伤害
                var ske2 = target.hasFeedBack();
                if (ske2 != null)
                {
                    //有反伤，给施法者反弹
                    var dmg = 0;
                    if (ske2.buffEffVal2 == 0)
                    {
                        dmg = ske2.buffEffVal;
                    } else
                    {
                        dmg = ske2.buffEffVal * ske.physicDmg;
                    }
                    dmg = Math.floor(dmg);
                    ske.feedbackDmg = dmg;
                    ske.feedbackTarget = actor;
                    //特殊：猴子和三尾只被反弹1点伤害
                    if (actor.hero.config.id == 15281 || actor.hero.config.id == 16301)
                    {
                        dmg = 1;
                    }
                    if (dmg > 0)
                    {
                        //检查被反者是否有伤转回buff
                        var isadth = false;
                        var fsske = actor.hasDmgToHeal();
                        if (fsske != null)
                        {
                            var ardn = actor.getRdn(100);
                            if (ardn <= fsske.buffEffVal2)
                            {
                                isadth = true;
                            }
                        }
                        if (isadth)
                        {
                            var realheal = actor.healHp(dmg * fsske.buffEffVal);
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, actor, -Math.floor(realheal));

                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, actor, -Math.floor(realheal)]);
                            }

                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >>【" + actor.hero.config.name + "(id:" + actor.id + ",x:" + actor.getCurPosition().x + ",y:" + actor.getCurPosition().y + ")】受到了 ==" + realheal + "== 点治疗");
                            }
                        } else
                        {

                            actor.killHp(dmg);

                            //检查目标是否有不死
                            if (actor.getHp() <= 0)
                            {
                                this.undeadActive(actor, timepoint);
                            }

                            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, actor, Math.floor(dmg));

                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, actor, Math.floor(dmg)]);
                            }


                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >>【" + actor.hero.config.name + "(id:" + actor.id + ",x:" + actor.getCurPosition().x + ",y:" + actor.getCurPosition().y + ")】受到了 ==" + Math.abs(dmg) + "== 点伤害");
                            }


                        }

                    }
                }

                //检查目标是否有共生buff，有则需要共生目标也造成伤害
                var ske3 = target.hasDmgCopy();
                if (ske3 != null)
                {
                    //有共生，复制伤害给目标
                    var dmg = 0;
                    if (ske3.buffEffVal2 == 0)
                    {
                        dmg = ske3.buffEffVal;
                    } else
                    {
                        dmg = ske3.buffEffVal * ske.physicDmg;
                    }
                    dmg = Math.floor(dmg);
                    ske.feedbackDmg = dmg;
                    ske.feedbackTarget = ske3.feedbackTarget;
                    if (dmg > 0 && ske.feedbackTarget)
                    {
                        //特殊：三尾仅受1点共生伤害
                        if (ske.feedbackTarget.hero.config.id == 16301)
                        {
                            dmg = 1;
                        }

                        //检查被反者是否有伤转回buff
                        var isadth = false;
                        var gschkske = ske.feedbackTarget.hasDmgToHeal();
                        if (gschkske != null)
                        {
                            var ardn = ske.feedbackTarget.getRdn(100);
                            if (ardn <= gschkske.buffEffVal2)
                            {
                                isadth = true;
                            }
                        }
                        if (isadth)
                        {
                            var realheal = ske.feedbackTarget.healHp(dmg * gschkske.buffEffVal);
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, ske.feedbackTarget, -Math.floor(realheal));

                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, ske.feedbackTarget, -Math.floor(realheal)]);
                            }
                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >>【" + ske.feedbackTarget.hero.config.name + "(id:" + ske.feedbackTarget.id + ",x:" +
                                    ske.feedbackTarget.getCurPosition().x + ",y:" + ske.feedbackTarget.getCurPosition().y + ")】受到了 ==" + (realheal) + "== 点治疗");
                            }
                        } else
                        {
                            if (ske.feedbackTarget.getHp() > 0)
                            {
                                ske.feedbackTarget.killHp(dmg);
                                if (ske.feedbackTarget.getHp() <= 0)
                                {
                                    this.undeadActive(ske.feedbackTarget, timepoint);
                                }

                                EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, ske.feedbackTarget, Math.floor(dmg));

                                var bmg = BattleManager.shared();
                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, ske.feedbackTarget, Math.floor(dmg)]);
                                }
                                if (bmg && bmg.openlog)
                                {
                                    cc.log("[" + timepoint + "] >>【" + ske.feedbackTarget.hero.config.name + "(id:" + ske.feedbackTarget.id + ",x:" +
                                        ske.feedbackTarget.getCurPosition().x + ",y:" + ske.feedbackTarget.getCurPosition().y + ")】受到了 ==" + (dmg) + "== 点共生伤害");
                                }
                            }
                        }

                    }
                }

                //检查施法者是否有伤害加成
                var appenddmg = actor.hasDamageAppend();
                if (appenddmg && pc != -2)
                {
                    if (target.hero.config.id == "16301")
                    {
                        //三尾仅受1点伤害
                        appenddmg.buffEffVal = 1;
                    }
                    target.willKillHp = appenddmg.buffEffVal;
                    target.willKillHpPoint = timepoint + _battle_runningout_split * 20;

                    actor.dmgTotal += appenddmg.buffEffVal;
                }

                var appendPowerdmg = actor.hasPowerAppend();
                if (appendPowerdmg && pc != -2)
                {
                    target.willAddPower = appendPowerdmg.buffEffVal;
                    target.willAddPowerPoint = timepoint + _battle_runningout_split * 20;

                    //特殊：宁次八卦六十四掌打蓝效果需要0.4系数
                    if (cfg.id == 20221)
                    {
                        target.willAddPower *= 0.4;
                    }
                }


                //ske.physicDmg += appenddmg;

                //计算被影响后血量,如果有伤转回复则回复
                if (dmgtoheal)
                {
                    var realheal = target.healHp(ske.physicDmg * ske4.buffEffVal);
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, target, -Math.floor(realheal));


                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, target, -Math.floor(realheal)]);
                    }
                    if (bmg && bmg.openlog)
                    {
                        cc.log("[" + timepoint + "] >>【" + target.hero.config.name + "(id:" + target.id + ",x:" +
                            target.getCurPosition().x + ",y:" + target.getCurPosition().y + ")】将 ==" + (realheal) + "== 伤害转化为治疗");
                    }

                    ske.physicDmg = 0;
                } else
                {
                    target.killHp(ske.physicDmg);
                    if (typeof DuyenBattle != "undefined") DuyenBattle.afterHit(actor, target, ske.physicDmg, timepoint);   // J390 duyên: hút máu / giảm hồi máu
                    if (typeof DuyenBattle != "undefined" && ske.physicDmg > 0) DuyenBattle.onHit(actor, target, act, timepoint);   // J401 duyên: trigger "hit" (mỗi N đòn trúng)

                    //检查目标是否有伤害收集，有则收集之
                    var dc = target.hasDmgCollecter();
                    if (dc)
                    {
                        var fval = 0;
                        if (dc.buffEffVal2 == 0)
                        {
                            fval = dc.buffEffVal;
                        } else
                        {
                            fval = ske.physicDmg * dc.buffEffVal;
                        }
                        fval = Math.floor(Math.abs(fval));
                        target.collectDmg += fval;

                        EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 4);
                        var bmg = BattleManager.shared();
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 4]);
                        }
                    }

                    //检查目标是否有不死
                    if (target.getHp() <= 0)
                    {
                        this.undeadActive(target, timepoint);
                    }

                    //检查施法者是否有吸血buff
                    var vske = actor.hasVampire();
                    if (vske != null)
                    {
                        var vheal = ske.physicDmg * (vske.buffEffVal);
                        var realheal = actor.healHp(vheal);
                        EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, actor, -Math.floor(realheal));

                        var bmg = BattleManager.shared();
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, actor, -Math.floor(realheal)]);
                        }

                        if (bmg && bmg.openlog)
                        {
                            cc.log("[" + timepoint + "] >>【" + actor.hero.config.name + "(id:" + actor.id + ",x:" +
                                actor.getCurPosition().x + ",y:" + actor.getCurPosition().y + ")】受到了 ==" + (realheal) + "== 点治疗");
                        }
                    }


                    //检查目标是否有医疗查克拉，有则将伤害转治疗平均分给队友
                    var mhske = target.hasMagicHeal();
                    if (mhske != null)
                    {
                        var alldmg = ske.physicDmg * mhske.buffEffVal;
                        var friends = target.getAliveFriends(bm);
                        BattleAI.shared().removeUnit(friends, target);

                        if (friends.length > 0)
                        {
                            //特殊处理：香磷的技能，当此效果触发时，发动技能20355
                            var linkaction = new BattleAction();
                            linkaction.casterAction = true;
                            linkaction.actor = target;
                            var tgr = friends.slice(0);
                            linkaction.target = tgr[0];
                            tgr.splice(0, 1);
                            if (tgr.length > 0)
                            {
                                linkaction.appendTargets = tgr;
                            }
                            linkaction.skill = target.findSkillByConfigId(20355);
                            linkaction.skill.effects[0].buffStatus = SKILLEFFECT_HEAL;
                            linkaction.skill.effects[0].isactive = true;
                            linkaction.skill.effects[0].startCountPoint = timepoint;
                            linkaction.skill.effects[0].removePoint = 0;
                            linkaction.skill.effects[0].doEffStarted = false;
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, target, linkaction);
                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onCast, [timepoint, target, linkaction]);
                            }

                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >> 【" + target.hero.config.name + "(id:" + target.id + ",x:" + target.getCurPosition().x + ",y:" +
                                    target.getCurPosition().y + ")】施放了链接法术 - " + linkaction.skill.config.name);
                            }


                            if (friends.length > 0)
                            {
                                var healnum = Math.floor(alldmg / friends.length);
                                for (var i = 0; i < friends.length; i++)
                                {
                                    if (friends[i] == target)
                                    {
                                        continue;
                                    }
                                    var lacti = linkaction.clone();
                                    lacti.casterAction = false;
                                    lacti.target = friends[i];
                                    lacti.skill.effects[0].heal = healnum;
                                    linkaction.skill.effects[0].startCountPoint = timepoint
                                        + this.getSkillDelayDamtime(target, friends[i], lacti.skill.config);
                                    friends[i].addBattleAction(lacti);
                                }
                            }
                        }

                    }


                    //检查是否有死亡加攻buff
                    if (target.getHp() <= 0)
                    {
                        var agroup = actor.getAliveFriends(bm);
                        for (var i = 0; i < agroup.length; i++)
                        {
                            var ele = agroup[i];
                            if (ele.getHp() <= 0)
                            {
                                continue;
                            }
                            var dmk = ele.hasDMGupWhenKill();
                            if (dmk != null)
                            {
                                ele.physicDmgAppendOnlyABattle += dmk.buffEffVal;
                                // J247(e): Kẻ Sưu Tập Nhẫn Đao+ (30344) — mỗi lần hạ 1 địch thêm 1 tầng: +5% chí mạng vật lý (công +1500 do hiệu ứng 48 ở trên), cộng dồn đến hết trận
                                if (ele.hasBuffById(30344))
                                {
                                    ele.j247KillStacks++;
                                }
                            }
                        }
                    }
                }
            }
        }

        //法伤 或 火伤 或 双狮拳（将查克拉作为附加伤害的技能）
        else if (vareffect == SKILLEFFECT_MAGICDAMAGE ||
            vareffect == SKILLEFFECT_FIREDAMAGE ||
            vareffect == SKILLEFFECT_SHUANGSHIQUAN
        )
        {
            ske.buffStatus = vareffect;


            var isshanbi = false;
            //检查目标是否闪避的buff，有则闪避
            var skeshanbi = target.hasShanbi();
            if (skeshanbi != null)
            {
                //有伤转回复
                var rdn = target.getRdn(100);
                if (rdn <= skeshanbi.buffEffVal2)
                {
                    isshanbi = true;
                }
            }

            if (isshanbi)
            {
                ske.magicDmg = 0;
                ske.immunityType = 6;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 6);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 6]);
                }
            } else
            {

                var amd = actor.magicDmg;
                // if (acthasvl)
                // {
                //     if (acthasvl.t == 0)
                //     {
                //         amd += acthasvl.v;
                //     } else
                //     {
                //         amd *= acthasvl.v;
                //     }
                // }
                //特殊处理：双狮拳
                if (ske.buffStatus == SKILLEFFECT_SHUANGSHIQUAN)
                {
                    stat_add(ske, "magicDmg", (amd + actor.getPower() * (effval) + effval + actor.magicDmgAppendOnlyABattle) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times")));
                    ske.buffEffVal = effval;
                } else
                {
                    if (cfg.getValByKey("var_" + effindex + "_type") == 0)
                    {
                        stat_add(ske, "magicDmg", (amd + effval + actor.magicDmgAppendOnlyABattle) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times")));
                    } else if (cfg.getValByKey("var_" + effindex + "_type") == 1)
                    {
                        stat_add(ske, "magicDmg", (amd * effval + actor.magicDmgAppendOnlyABattle) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times")));
                    }
                }



                //特殊处理，三代的技能20417发动后，需要额外发一招 20418
                if (cfg.id == 20417 && effindex == 1)
                {
                    var lskill = new Skill(Config.skill[20418]);
                    lskill.setLevel(sk.getLevel());
                    var linkaction = new BattleAction();
                    linkaction.casterAction = false;
                    linkaction.actor = actor;
                    var tobj = BattleAI.shared().getTargets(bm, actor, lskill);
                    if (tobj.t.id == -1)
                    {
                        linkaction.target = target;
                        target.addBattleAction(linkaction)
                    } else
                    {
                        linkaction.target = tobj.t;
                        tobj.t.addBattleAction(linkaction);
                    }
                    var leffv = 0;
                    if (lskill.config.getValByKey("var_1_type") == 0)
                    {
                        leffv = (lskill.config.getValByKey("var_1_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"));
                    } else
                    {
                        leffv = (cfg.getValByKey("var_1_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"));
                    }
                    var leffv2 = 0;
                    if (lskill.config.getValByKey("var_2_type") == 0)
                    {
                        leffv2 = (lskill.config.getValByKey("var_2_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                    } else
                    {
                        leffv2 = (cfg.getValByKey("var_2_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"))
                    }
                    lskill.effects[0].buffStatus = cfg.getValByKey("var_1_effect");
                    lskill.effects[0].startCountPoint = timepoint;
                    lskill.effects[0].removePoint = 0;
                    lskill.effects[0].isactive = true;
                    lskill.effects[0].doEffStarted = false; //设置false才能进行一次计算
                    lskill.effects[0].buffEffVal = leffv;
                    lskill.effects[1].buffStatus = cfg.getValByKey("var_2_effect");
                    lskill.effects[1].startCountPoint = timepoint;
                    lskill.effects[1].removePoint = 0;
                    lskill.effects[1].isactive = true;
                    lskill.effects[1].doEffStarted = false; //设置false才能进行一次计算
                    lskill.effects[1].buffEffVal = leffv2;

                    linkaction.skill = lskill;
                }


                //特殊处理：木叶丸技能20423触发的时候，额外触发20425
                if (cfg.id == 20423 && effindex == 1)
                {
                    var lskill = new Skill(Config.skill[20425]);
                    lskill.setLevel(sk.getLevel());
                    var linkaction = new BattleAction();
                    linkaction.casterAction = false;
                    linkaction.actor = actor;
                    var tobj = BattleAI.shared().getTargets(bm, actor, lskill);
                    if (tobj.t.id == -1)
                    {
                        linkaction.target = target;
                        target.addBattleAction(linkaction)
                    } else
                    {
                        linkaction.target = tobj.t;
                        tobj.t.addBattleAction(linkaction);
                    }
                    var leffv = 0;
                    if (lskill.config.getValByKey("var_1_type") == 0)
                    {
                        leffv = (lskill.config.getValByKey("var_1_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"));
                    } else
                    {
                        leffv = (cfg.getValByKey("var_1_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"))
                    }
                    var leffv2 = 0;
                    if (lskill.config.getValByKey("var_2_type") == 0)
                    {
                        leffv2 = (lskill.config.getValByKey("var_2_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                    } else
                    {
                        leffv2 = (cfg.getValByKey("var_2_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"))
                    }
                    lskill.effects[0].buffStatus = cfg.getValByKey("var_1_effect");
                    lskill.effects[0].startCountPoint = timepoint;
                    lskill.effects[0].removePoint = 0;
                    lskill.effects[0].isactive = true;
                    lskill.effects[0].doEffStarted = false; //设置false才能进行一次计算
                    lskill.effects[0].buffEffVal = leffv;
                    lskill.effects[1].buffStatus = cfg.getValByKey("var_2_effect");
                    lskill.effects[1].startCountPoint = timepoint;
                    lskill.effects[1].removePoint = 0;
                    lskill.effects[1].isactive = true;
                    lskill.effects[1].doEffStarted = false; //设置false才能进行一次计算
                    lskill.effects[1].buffEffVal = leffv2;

                    linkaction.skill = lskill;
                }


                //特殊处理：佐助技能20031触发的时候，额外触发20035
                // J395 (A3): Chidori+ 30031 (thức tỉnh) kích Chidori 2+ 30035 — bản gốc chỉ có 20031 nên Sasuke thức tỉnh mất Chidori 2
                var chidori2 = cfg.id == 20031 ? 20035 : (cfg.id == 30031 ? (Config.skill[30035] ? 30035 : 20035) : 0);
                if (chidori2 && effindex == 1 && Config.skill[chidori2])
                {
                    var lskill = new Skill(Config.skill[chidori2]);
                    lskill.setLevel(sk.getLevel());
                    var linkaction = new BattleAction();
                    linkaction.casterAction = false;
                    linkaction.actor = actor;
                    var tobj = BattleAI.shared().getTargets(bm, actor, lskill);
                    if (tobj.t.id == -1)
                    {
                        linkaction.target = tobj.t;
                        tobj.t.addBattleAction(linkaction);
                        var bmg = BattleManager.shared();
                        if (bmg)
                        {
                            bmg.groundGrounp.push(tobj.t);
                        }
                    } else
                    {
                        linkaction.target = tobj.t;
                        tobj.t.addBattleAction(linkaction);
                    }
                    var leffv = 0;
                    if (lskill.config.getValByKey("var_1_type") == 0)
                    {
                        leffv = (lskill.config.getValByKey("var_1_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"));
                    } else
                    {
                        leffv = (cfg.getValByKey("var_1_base") +
                            (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"))
                    }
                    lskill.effects[0].buffStatus = cfg.getValByKey("var_1_effect");
                    lskill.effects[0].startCountPoint = timepoint;
                    lskill.effects[0].removePoint = 0;
                    lskill.effects[0].isactive = true;
                    lskill.effects[0].doEffStarted = false; //设置false才能进行一次计算
                    lskill.effects[0].buffEffVal = leffv;

                    linkaction.skill = lskill;
                }


                //特殊处理：山椒鱼半藏20481触发时，将计算debuff累加伤害
                if (cfg.id == 20481 && effindex == 1)
                {
                    var lethallv = target.hasLethal(SKILLEFFECT_LETHAL);
                    if (lethallv > 0)
                    {
                        ske.magicDmg = ske.magicDmg * (lethallv / 2 + 1);
                        //移除目标的debuff
                        target.removeLethalBuff();
                    }
                }

                stat_add(ske, "magicDmg", act.dmgUpvalue);
                stat_add(ske, "magicDmg", act.dmgUpPersent * ske.magicDmg - ske.magicDmg);


                ske.magicDmg -= Math.max(target.magicDef, 0) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));

                if(acthasvl)
                {
                    if (acthasvl.t == 0)
                    {
                        ske.magicDmg += acthasvl.v;
                    } else
                    {
                        ske.magicDmg *= acthasvl.v;
                    }
                }

                if (ske.magicDmg <= 0)
                {
                    ske.magicDmg = 1;
                }
                //检查魔免buff
                var mcObj = this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg);
                var mc = mcObj.v;
                var cancrit = this.canCrit(actor, actor.magicCirt * 100, false);

                if (mc == -1)
                {
                    ske.magicDmg = 0;
                    ske.immunityType = 2;
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 2);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 2]);
                    }

                } else if (mc == -2)
                {
                    ske.magicDmg = 0;
                    ske.immunityType = 3;
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 3);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 3]);
                    }
                } else
                {
                    //计算最终伤害（魔法伤害-魔法防御）
                    if (mcObj.n)
                    {
                        ske.magicDmg -= (mc) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
                    } else
                    {
                        ske.magicDmg -= mc;
                    }
                    if (vareffect == SKILLEFFECT_FIREDAMAGE)
                    {
                        //如果有点燃buff，则伤害加倍
                        if (target.hasFiredBuff())
                        {
                            stat_add(ske, "magicDmg", 2 * ske.magicDmg - ske.magicDmg);
                        }
                    }
                    //如果魔防大于伤害，则仅造成1点伤害
                    if (ske.magicDmg < 1 && !target.allxishou)
                    {
                        ske.magicDmg = 1;
                    }

                    if (target.allxishou)
                    {
                        ske.magicDmg = 0;
                        target.allxishou = false;
                    }

                    if (cancrit)
                    {
                        stat_add(ske, "magicDmg", 2 * ske.magicDmg - ske.magicDmg);
                        ske.isCritHit = true;
                    }
                    if (typeof DuyenBattle != "undefined") DuyenBattle.hitMod(actor, target, ske, "magicDmg");   // J390 duyên: ST gây ra / GST / ST nhận thêm
                }

                var dmgtoheal = false;
                //检查目标是否有伤转回复的buff，有则免伤且回复相应血量
                var ske4 = target.hasDmgToHeal();
                if (ske4 != null)
                {
                    //有伤转回复
                    var rdn = target.getRdn(100);
                    if (rdn <= ske4.buffEffVal2)
                    {
                        dmgtoheal = true;
                    }
                }



                //检查血伤是否超过10%，是则打断该角色正在施法的技能，并使角色进入硬直状态
                if (ske.magicDmg > target.getMaxHp() / 15 && !dmgtoheal)
                {
                    //伤害不再打断技能
                    //            this.breakCast(bm,target,timepoint,act);
                    target.stiffpoint = timepoint + STIFFTIME;
                }

                //检查目标是否有反伤buff，有则需要给施法者也造成伤害
                var ske2 = target.hasFeedBack();
                if (ske2 != null)
                {
                    //有反伤，给施法者反弹
                    var dmg = 0;
                    if (ske2.buffEffVal2 == 0)
                    {
                        dmg = ske2.buffEffVal;
                    } else
                    {
                        dmg = ske2.buffEffVal * ske.magicDmg;
                    }
                    dmg = Math.floor(dmg);
                    ske.feedbackDmg = dmg;
                    ske.feedbackTarget = actor;
                    //特殊：猴子和三尾只被反弹1点伤害
                    if (actor.hero.config.id == 15281 || actor.hero.config.id == 16301)
                    {
                        dmg = 1;
                    }
                    if (dmg > 0)
                    {
                        //检查被反者是否有伤转回buff
                        var isadth = false;
                        var fsske = actor.hasDmgToHeal();
                        if (fsske != null)
                        {
                            var ardn = actor.getRdn(100);
                            if (ardn <= fsske.buffEffVal2)
                            {
                                isadth = true;
                            }
                        }
                        if (isadth)
                        {
                            var realheal = actor.healHp(dmg * fsske.buffEffVal);
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, actor, -Math.floor(realheal));


                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, actor, -Math.floor(realheal)]);
                            }
                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >>【" + actor.hero.config.name + "(id:" + actor.id + ",x:" +
                                    actor.getCurPosition().x + ",y:" + actor.getCurPosition().y + ")】受到了 ==" + (realheal) + "== 点治疗");
                            }
                        } else
                        {
                            actor.killHp(dmg);
                            if (actor.getHp() <= 0)
                            {
                                this.undeadActive(actor, timepoint);
                            }

                            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, actor, Math.floor(dmg));

                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, actor, Math.floor(dmg)]);
                            }

                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >>【" + actor.hero.config.name + "(id:" + actor.id + ",x:" +
                                    actor.getCurPosition().x + ",y:" + actor.getCurPosition().y + ")】受到了 ==" + (dmg) + "== 点伤害");
                            }

                        }

                    }
                }

                //检查目标是否有共生buff，有则需要共生目标也造成伤害
                var ske3 = target.hasDmgCopy();
                if (ske3 != null)
                {
                    //有共生，复制伤害给目标
                    var dmg = 0;
                    if (ske3.buffEffVal2 == 0)
                    {
                        dmg = ske3.buffEffVal;
                    } else
                    {
                        dmg = ske3.buffEffVal * ske.magicDmg;
                    }
                    dmg = Math.floor(dmg);
                    ske.feedbackDmg = dmg;
                    ske.feedbackTarget = ske3.feedbackTarget;
                    if (dmg > 0 && ske.feedbackTarget)
                    {
                        //特殊：三尾仅受1点共生伤害
                        if (ske.feedbackTarget.hero.config.id == 16301)
                        {
                            dmg = 1;
                        }

                        //检查被反者是否有伤转回buff
                        var isadth = false;
                        var gschkske = ske.feedbackTarget.hasDmgToHeal();
                        if (gschkske != null)
                        {
                            var ardn = ske.feedbackTarget.getRdn(100);
                            if (ardn <= gschkske.buffEffVal2)
                            {
                                isadth = true;
                            }
                        }
                        if (isadth)
                        {
                            var realheal = ske.feedbackTarget.healHp(dmg * gschkske.buffEffVal);
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, ske.feedbackTarget, -Math.floor(realheal));

                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, ske.feedbackTarget, -Math.floor(realheal)]);
                            }
                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >>【" + ske.feedbackTarget.hero.config.name + "(id:" + ske.feedbackTarget.id + ",x:" +
                                    ske.feedbackTarget.getCurPosition().x + ",y:" + ske.feedbackTarget.getCurPosition().y + ")】受到了 ==" + (realheal) + "== 点治疗");
                            }
                        } else
                        {
                            if (ske.feedbackTarget.getHp() > 0)
                            {
                                ske.feedbackTarget.killHp(dmg);
                                //检查目标是否有不死
                                if (ske.feedbackTarget.getHp() <= 0)
                                {
                                    this.undeadActive(ske.feedbackTarget, timepoint);
                                }

                                EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, ske.feedbackTarget, Math.floor(dmg));

                                var bmg = BattleManager.shared();
                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, ske.feedbackTarget, Math.floor(dmg)]);
                                }
                                if (bmg && bmg.openlog)
                                {
                                    cc.log("[" + timepoint + "] >>【" + ske.feedbackTarget.hero.config.name + "(id:" + ske.feedbackTarget.id + ",x:" +
                                        ske.feedbackTarget.getCurPosition().x + ",y:" + ske.feedbackTarget.getCurPosition().y + ")】受到了 ==" + ((dmg)) + "== 点共生伤害");
                                }
                            }
                        }

                    }
                }


                //检查施法者是否有伤害加成
                var appenddmg = actor.hasDamageAppend();
                if (appenddmg && mc != -2)
                {
                    if (target.hero.config.id == "16301")
                    {
                        //三尾仅受1点伤害
                        appenddmg.buffEffVal = 1;
                    }
                    target.willKillHp = appenddmg.buffEffVal;
                    target.willKillHpPoint = timepoint + _battle_runningout_split * 20;

                    actor.dmgTotal += appenddmg.buffEffVal;
                }

                var appendPowerdmg = actor.hasPowerAppend();
                if (appendPowerdmg && mc != -2 && mc != -1)
                {
                    target.willAddPower = appendPowerdmg.buffEffVal;
                    target.willAddPowerPoint = timepoint + _battle_runningout_split * 20;

                    //特殊：宁次八卦六十四掌打蓝效果需要0.4系数
                    if (cfg.id == 20221)
                    {
                        target.willAddPower *= 0.4;
                    }
                }


                //            ske.magicDmg += appenddmg;

                //计算血量
                if (dmgtoheal)
                {
                    var realheal = target.healHp(ske.magicDmg);
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, target, -Math.floor(realheal));

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, target, -Math.floor(realheal)]);
                    }
                    if (bmg && bmg.openlog)
                    {
                        cc.log("[" + timepoint + "] >>【" + target.hero.config.name + "(id:" + target.id + ",x:" +
                            target.getCurPosition().x + ",y:" + target.getCurPosition().y + ")】将 ==" + (realheal) + "== 伤害转化为治疗");
                    }

                    ske.magicDmg = 0;
                } else
                {
                    //特殊处理：迪达拉自爆技能（当技能id为20311时，判断actor血量是否小于等于10%，是则提高50%的伤害(标志位)，并且在动作完成时杀死迪达拉）
                    if (sk.config.id == 20315 || sk.config.id == 30315)   // J395 (A3)
                    {
                        if (act.explodeMode)
                        {
                            stat_add(ske, "magicDmg", 1.5 * ske.magicDmg - ske.magicDmg);
                            if (actor.getHp() > 0)
                            {
                                actor.setHp(0);
                                EventDispatcher.shared().dispatchEvent(BattleEvent.killCalledUnit, actor);
                                var bmg = BattleManager.shared();
                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.killCalledUnit, [actor]);
                                }
                            }
                        }
                    }


                    target.killHp(ske.magicDmg);
                    if (typeof DuyenBattle != "undefined") DuyenBattle.afterHit(actor, target, ske.magicDmg, timepoint);   // J390 duyên: hút máu / giảm hồi máu
                    if (typeof DuyenBattle != "undefined" && ske.magicDmg > 0) DuyenBattle.onHit(actor, target, act, timepoint);   // J401 duyên: trigger "hit" (mỗi N đòn trúng)
                    //检查目标是否有不死
                    if (target.getHp() <= 0)
                    {
                        this.undeadActive(target, timepoint);
                    }

                    //检查施法者是否有吸血buff(不再起作用了)
                    //                var vske = actor.hasVampire();
                    //                if(vske!=null){
                    //                    var vheal = ske.magicDmg * (vske.buffEffVal);
                    //                    var realheal = actor.healHp(vheal);
                    //                    EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal,timepoint,actor,-Math.floor(realheal));
                    //
                    //                    var bmg = BattleManager.shared();
                    //                    if(bmg.replaydata){
                    //                        bmg.replaydata.pushAction(timepoint,BattleEvent.onHeal,[timepoint,actor,-Math.floor(realheal)]);
                    //                    }
                    //                    if(bmg && bmg.openlog){
                    //                        cc.log("["+timepoint+"] >>【" + actor.hero.config.name+ "(id:"+actor.id + ",x:"+
                    //                            actor.getCurPosition().x+",y:"+actor.getCurPosition().y+")】受到了 =="+(realheal)+"== 点治疗");
                    //                    }
                    //                }

                    //检查目标是否有鲛肌（将伤害的百分比转化成法伤）
                    var jjske = target.hasJiaoJi();
                    if (jjske != null)
                    {
                        var md = ske.magicDmg * (jjske.buffEffVal);
                        stat_add(target, "magicDmg", md);
                        EventDispatcher.shared().dispatchEvent(BattleEvent.onDamageUp, timepoint, target, md);


                        var bmg = BattleManager.shared();
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onDamageUp, [timepoint, target, md]);
                        }
                    }

                    //检查目标是否有医疗查克拉，有则将伤害转治疗平均分给队友
                    var mhske = target.hasMagicHeal();
                    if (mhske != null)
                    {
                        var alldmg = ske.magicDmg * mhske.buffEffVal;
                        var friends = target.getAliveFriends(bm);
                        BattleAI.shared().removeUnit(friends, target);

                        if (friends.length > 0)
                        {
                            //特殊处理：香磷的技能，当此效果触发时，发动技能20355
                            var linkaction = new BattleAction();
                            linkaction.casterAction = true;
                            linkaction.actor = target;
                            var tgr = friends.slice(0);
                            linkaction.target = tgr[0];
                            tgr.splice(0, 1);
                            if (tgr.length > 0)
                            {
                                linkaction.appendTargets = tgr;
                            }
                            linkaction.skill = target.findSkillByConfigId(20355);
                            linkaction.skill.effects[0].buffStatus = SKILLEFFECT_HEAL;
                            linkaction.skill.effects[0].isactive = true;
                            linkaction.skill.effects[0].startCountPoint = timepoint;
                            linkaction.skill.effects[0].removePoint = 0;
                            linkaction.skill.effects[0].doEffStarted = false;
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, target, linkaction);
                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onCast, [timepoint, target, linkaction]);
                            }

                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >> 【" + target.hero.config.name + "(id:" + target.id + ",x:" + target.getCurPosition().x + ",y:" +
                                    target.getCurPosition().y + ")】施放了链接法术 - " + linkaction.skill.config.name);
                            }


                            if (friends.length > 0)
                            {
                                var healnum = Math.floor(alldmg / friends.length);
                                for (var i = 0; i < friends.length; i++)
                                {
                                    if (friends[i] == target)
                                    {
                                        continue;
                                    }
                                    var lacti = linkaction.clone();
                                    lacti.casterAction = false;
                                    lacti.target = friends[i];
                                    lacti.skill.effects[0].heal = healnum;
                                    linkaction.skill.effects[0].startCountPoint = timepoint
                                        + this.getSkillDelayDamtime(target, friends[i], lacti.skill.config);
                                    friends[i].addBattleAction(lacti);
                                }
                            }
                        }

                    }


                    //检查是否有死亡加攻buff
                    if (target.getHp() <= 0)
                    {
                        var agroup = actor.getAliveFriends(bm);
                        for (var i = 0; i < agroup.length; i++)
                        {
                            var ele = agroup[i];
                            if (ele.getHp() <= 0)
                            {
                                continue;
                            }
                            var dmk = ele.hasDMGupWhenKill();
                            if (dmk != null)
                            {
                                ele.physicDmgAppendOnlyABattle += dmk.buffEffVal;
                                // J247(e): Kẻ Sưu Tập Nhẫn Đao+ (30344) — mỗi lần hạ 1 địch thêm 1 tầng: +5% chí mạng vật lý (công +1500 do hiệu ứng 48 ở trên), cộng dồn đến hết trận
                                if (ele.hasBuffById(30344))
                                {
                                    ele.j247KillStacks++;
                                }
                            }
                        }
                    }
                }
            }
        }

        //血上限
        else if (vareffect == SKILLEFFECT_MAXHP || vareffect == SKILLEFFECT_MAXHP_EX)
        {
            ske.buffStatus = vareffect;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
            //如果尚未为buff增加效果则增加（猴子不受此buff影响）
            if (!ske.doEffStarted && target.hero.config.id != 15281)
            {
                if (ske.buffEffVal2 == 0)
                {
                    target.setMaxHp(target.getMaxHp() + effval);
                    target.setHp(target.getHp() + effval);
                } else
                {
                    target.setMaxHp(target.getMaxHp() * (1 + effval));
                    target.setHp(target.getHp() * (1 + effval));
                }
            }
        }

        //法攻
        else if (vareffect == SKILLEFFECT_MAGICDMGUP)
        {
            ske.buffStatus = SKILLEFFECT_MAGICDMGUP;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
            //如果尚未为buff增加效果则增加
            if (!ske.doEffStarted)
            {
                if (cfg.id == 30172)
                {
                    // J247(e): Di Chuyển Chakra+ — +500 công chakra mỗi lần dùng, CỘNG DỒN đến hết trận (buff vĩnh viễn: không hết hạn, không bị gỡ, không trừ lại khi buff kết thúc)
                    stat_add(target, "magicDmg", effval);
                    ske.buffEffVal = 0;
                    ske.removePoint = _timemax_;
                }
                else if (ske.buffEffVal2 == 0)
                {
                    stat_add(target, "magicDmg", effval);
                } else
                {
                    stat_add(target, "magicDmg", (1 + effval) * target.magicDmg - target.magicDmg);
                }
            }


            //特殊处理，团臧的技能20471发动后，需要额外发一招 20476
            if (cfg.id == 20471 && effindex == 2)
            {
                var lskill = new Skill(Config.skill[20476]);
                lskill.setLevel(sk.getLevel());
                var linkaction = new BattleAction();
                linkaction.casterAction = false;
                linkaction.actor = actor;
                var tobj = BattleAI.shared().getTargets(bm, actor, lskill);
                tobj.t.addBattleAction(linkaction);
                linkaction.target = tobj.t;
                if (tobj.t.id == -1)
                {
                    BattleManager.shared().groundGrounp.push(tobj.t);
                }
                var leffv = 0;
                if (lskill.config.getValByKey("var_1_type") == 0)
                {
                    leffv = (lskill.config.getValByKey("var_1_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"));
                } else
                {
                    leffv = (cfg.getValByKey("var_1_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"))
                }
                var leffv2 = 0;
                if (lskill.config.getValByKey("var_2_type") == 0)
                {
                    leffv2 = (lskill.config.getValByKey("var_2_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                } else
                {
                    leffv2 = (cfg.getValByKey("var_2_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                }
                lskill.effects[0].buffStatus = cfg.getValByKey("var_1_effect");
                lskill.effects[0].startCountPoint = timepoint;
                lskill.effects[0].removePoint = 0;
                lskill.effects[0].isactive = true;
                lskill.effects[0].doEffStarted = false; //设置false才能进行一次计算
                lskill.effects[0].buffEffVal = leffv;
                lskill.effects[1].buffStatus = cfg.getValByKey("var_2_effect");
                lskill.effects[1].startCountPoint = timepoint;
                lskill.effects[1].removePoint = 0;
                lskill.effects[1].isactive = true;
                lskill.effects[1].doEffStarted = false; //设置false才能进行一次计算
                lskill.effects[1].buffEffVal = leffv2;

                linkaction.skill = lskill;
            }
        }

        //眩晕
        else if (vareffect == SKILLEFFECT_STUN || vareffect == SKILLEFFECT_STUN_EXT)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcImmune())   // J414
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }

            } else
            {
                // var rate = (cfg.getValByKey("var_" + effindex + "_base") + cfg.getValByKey("var_" + effindex + "_inc") * (sk.getLevel() - 1)) * 100;
                // var rdn = target.getRdn(100);
                // if (rdn <= rate)
                // {

                //     ske.buffStatus = SKILLEFFECT_STUN;
                //     ske.breakcast = true;
                //     //打断施法
                //     this.breakCast(bm, target, timepoint, null);
                // }
                // else{
                //     ske.buffStatus = 0;
                //     ske.isactive = false;
                // }


                ske.buffStatus = vareffect;
                ske.breakcast = true;
                //打断施法
                this.breakCast(bm, target, timepoint, null);
            }
        }
        // 免被击退和击飞
        else if(vareffect == SKILLEFFECT_PUSH_IMMUNE){
            ske.buffStatus = vareffect;
        }
        //击退或击飞
        else if (vareffect == SKILLEFFECT_PUSH || vareffect == SKILLEFFECT_KNOCFLY)
        {

            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;
            if (mc == -1 || mc == -2 || target.hasPushImmune()) //防击退
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 2);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 2]);
                }

            } else
            {
                ske.buffStatus = cfg.getValByKey("var_" + effindex + "_effect");
                ske.pushDistance += effval;
                var dir = (actor.getCurPosition().x > target.getCurPosition().x) ? -1 : 1;
                var topos = cc.p(target.getCurPosition().x + (dir * effval), target.getCurPosition().y);

                //判断是否会被边缘卡住
                var lside = ((battleMap.width - WINSIZE.width) / 2);
                var rside = (battleMap.width - lside);
                var inscreen = ((target.getCurPosition().x >= lside) && (target.getCurPosition().x <= rside));
                if (inscreen)
                {
                    var toposoutscr = ((topos.x < lside) || (topos.x > rside));
                    if (toposoutscr)
                    {
                        if (topos.x < lside)
                        {
                            topos.x = lside;
                        } else if (topos.x > rside)
                        {
                            topos.x = rside;
                        }
                    }
                }

                //先广播击退或击飞的事件，避免视图同步位置
                var evt = cfg.getValByKey("var_" + effindex + "_effect") == SKILLEFFECT_PUSH ? BattleEvent.onPush : BattleEvent.onPushFly;
                EventDispatcher.shared().dispatchEvent(evt, timepoint, target, topos);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, evt, [timepoint, target, topos]);
                }


                //设置击飞硬直
                target.pushstiffpoint = timepoint + PUSHSTIFFTIME;


                //设置位置
                target.setCurPosition(topos);

                //打断施法
                ske.breakcast = true;
                this.breakCast(bm, target, timepoint, null);


                //清空以此人为目标的单位想法（以防单位跟过去施法）
                if (target)
                    var allunit = bm.attackGroup.concat(bm.defenceGroup);
                for (var i = 0; i < allunit.length; i++)
                {
                    var theunit = allunit[i];
                    if (theunit.idea != null && theunit.idea.target == target)
                    {
                        theunit.removeIdea();
                    }
                }
            }
        }

        //物攻
        else if (vareffect == SKILLEFFECT_PHYSICDMGUP)
        {
            ske.buffStatus = SKILLEFFECT_PHYSICDMGUP;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
            if (effval < 0 && (target.hasImmunity() || target.hasMagicImmunity()))
            {
                imm = true;
            }
            //如果尚未为buff增加效果则增加
            if (!ske.doEffStarted && !imm)
            {
                if (ske.buffEffVal2 == 0)
                {
                    stat_add(target, "physicDmg", effval);
                } else
                {
                    stat_add(target, "physicDmg", (1 + effval) * target.physicDmg - target.physicDmg);
                }
            }

            //特殊处理，凯的技能20401发动后，需要额外发一招 20405
            // 漩涡面麻（10890）技能20895或30895发动后 需要额外发一招20896
            if ((cfg.id == 20401 || cfg.id == 20895 || cfg.id == 30895 ) && effindex == 2)
            {
                var skillId = 0;
                if(cfg.id == 20401)
                {
                    skillId = 20405;
                }
                else if(cfg.id == 20895 || cfg.id == 30895)
                {
                    skillId = 20896;
                }

                var lskill = new Skill(Config.skill[skillId]);
                lskill.setLevel(sk.getLevel());
                var linkaction = new BattleAction();
                linkaction.casterAction = false;
                linkaction.actor = actor;
                var tobj = BattleAI.shared().getTargets(bm, actor, lskill);
                tobj.t.addBattleAction(linkaction);
                linkaction.target = tobj.t;
                if (tobj.t.id == -1)
                {
                    BattleManager.shared().groundGrounp.push(tobj.t);
                }
                var leffv = 0;
                if (lskill.config.getValByKey("var_1_type") == 0)
                {
                    leffv = (lskill.config.getValByKey("var_1_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"));
                } else
                {
                    leffv = (cfg.getValByKey("var_1_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"))
                }
                var leffv2 = 0;
                if (lskill.config.getValByKey("var_2_type") == 0)
                {
                    leffv2 = (lskill.config.getValByKey("var_2_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                } else
                {
                    leffv2 = (cfg.getValByKey("var_2_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                }
                lskill.effects[0].buffStatus = cfg.getValByKey("var_1_effect");
                lskill.effects[0].startCountPoint = timepoint;
                lskill.effects[0].removePoint = 0;
                lskill.effects[0].isactive = true;
                lskill.effects[0].doEffStarted = false; //设置false才能进行一次计算
                lskill.effects[0].buffEffVal = leffv;
                lskill.effects[1].buffStatus = cfg.getValByKey("var_2_effect");
                lskill.effects[1].startCountPoint = timepoint;
                lskill.effects[1].removePoint = 0;
                lskill.effects[1].isactive = true;
                lskill.effects[1].doEffStarted = false; //设置false才能进行一次计算
                lskill.effects[1].buffEffVal = leffv2;

                linkaction.skill = lskill;
            }
        }

        //物防
        else if (vareffect == SKILLEFFECT_PHYSICDEFUP)
        {
            ske.buffStatus = SKILLEFFECT_PHYSICDEFUP;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
            if (effval < 0 && (target.hasImmunity() || target.hasMagicImmunity()))
            {
                imm = true;
            }
            //如果尚未为buff增加效果则增加
            if (!ske.doEffStarted && !imm)
            {
                if (ske.buffEffVal2 == 0)
                {
                    stat_add(target, "physicDef", effval);
                } else
                {
                    stat_add(target, "physicDef", (1 + effval) * target.physicDef - target.physicDef);
                }
            }
        }

        //法防
        else if (vareffect == SKILLEFFECT_MAGICDEFUP)
        {
            ske.buffStatus = SKILLEFFECT_MAGICDEFUP;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
            if (effval < 0 && (target.hasImmunity() || target.hasMagicImmunity()))
            {
                imm = true;
            }
            //如果尚未为buff增加效果则增加
            if (!ske.doEffStarted && !imm)
            {
                if (ske.buffEffVal2 == 0)
                {
                    stat_add(target, "magicDef", effval);
                } else
                {
                    stat_add(target, "magicDef", (1 + effval) * target.magicDef - target.magicDef);
                }
            }
        }

        //闪避
        else if (vareffect == SKILLEFFECT_DOGEUP)
        {
            //不会有闪避
        }

        //攻击速度
        else if (vareffect == SKILLEFFECT_ATTACKSPEEDUP)
        {
            ske.buffStatus = SKILLEFFECT_ATTACKSPEEDUP;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");

            if (effval < 0 && (target.hasImmunity() || target.hasMagicImmunity()))
            {
                imm = true;
            }

            //如果尚未为buff增加效果则增加
            if (!ske.doEffStarted && !imm)
            {
                var oldspeed = target.attackSpeed;
                if (cfg.getValByKey("var_" + effindex + "_type") == 0)
                {
                    target.attackSpeed += effval;
                } else
                {
                    target.attackSpeed = target.attackSpeed * (1 + ske.buffEffVal);
                }

                //攻击速度改变，需要重新计算冷却时间
                if (target.roundCoolDown > 0)
                {
                    var rc = target.roundCoolDown;
                    var newrc = Math.floor(rc * (oldspeed / target.attackSpeed));
                    target.roundCoolDown = newrc;
                }
            }
        }

        //物理伤害吸收
        else if (vareffect == SKILLEFFECT_PHYSICDAMAGEABSORB)
        {
            ske.buffStatus = SKILLEFFECT_PHYSICDAMAGEABSORB;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");



            //再不斩（已觉醒）特殊，技能20061发动后，需要额外发一招 20066，等级随同20065
            if (actor.hero.has_awake && cfg.id == 20061 && effindex == 2 && actor == target)
            {
                var lskill = new Skill(Config.skill[20066]);
                lskill.setLevel(actor.hero.getSkillLevelBySkillConfigId(20065));
                var linkaction = new BattleAction();
                linkaction.casterAction = false;
                linkaction.actor = actor;
                var tobj = BattleAI.shared().getTargets(bm, actor, lskill);
                tobj.t.addBattleAction(linkaction);
                linkaction.target = tobj.t;
                if (tobj.t.id == -1)
                {
                    BattleManager.shared().groundGrounp.push(tobj.t);
                }
                var leffv = 0;
                if (lskill.config.getValByKey("var_1_type") == 0)
                {
                    leffv = (lskill.config.getValByKey("var_1_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"));
                } else
                {
                    leffv = (cfg.getValByKey("var_1_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"))
                }
                var leffv2 = 0;
                if (lskill.config.getValByKey("var_2_type") == 0)
                {
                    leffv2 = (lskill.config.getValByKey("var_2_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                } else
                {
                    leffv2 = (cfg.getValByKey("var_2_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                }
                lskill.effects[0].buffStatus = cfg.getValByKey("var_1_effect");
                lskill.effects[0].startCountPoint = timepoint;
                lskill.effects[0].removePoint = 0;
                lskill.effects[0].isactive = true;
                lskill.effects[0].doEffStarted = false; //设置false才能进行一次计算
                lskill.effects[0].buffEffVal = leffv;
                lskill.effects[1].buffStatus = cfg.getValByKey("var_2_effect");
                lskill.effects[1].startCountPoint = timepoint;
                lskill.effects[1].removePoint = 0;
                lskill.effects[1].isactive = true;
                lskill.effects[1].doEffStarted = false; //设置false才能进行一次计算
                lskill.effects[1].buffEffVal = leffv2;

                linkaction.skill = lskill;
            }
        }

        //伤害免疫
        else if (vareffect == SKILLEFFECT_DAMAGEIMMUNITY)
        {
            ske.buffStatus = SKILLEFFECT_DAMAGEIMMUNITY;
            ske.buffEffVal = effval;

            //去除不利buff
            target.removeAllDebuff();

            //特殊处理，千人柱间的技能30881发动后，需要额外发一招 30886
            if (cfg.id == 30881 && effindex == 2)
            {
                var lskill = new Skill(Config.skill[20886]);
                lskill.setLevel(sk.getLevel());
                var linkaction = new BattleAction();
                linkaction.casterAction = false;
                linkaction.actor = actor;
                var tobj = BattleAI.shared().getTargets(bm, actor, lskill);
                tobj.t.addBattleAction(linkaction);
                linkaction.target = tobj.t;
                if (tobj.t.id == -1)
                {
                    BattleManager.shared().groundGrounp.push(tobj.t);
                }
                var leffv = 0;
                if (lskill.config.getValByKey("var_1_type") == 0)
                {
                    leffv = (lskill.config.getValByKey("var_1_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"));
                } else
                {
                    leffv = (cfg.getValByKey("var_1_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_1_inc"))
                }
                var leffv2 = 0;
                if (lskill.config.getValByKey("var_2_type") == 0)
                {
                    leffv2 = (lskill.config.getValByKey("var_2_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                } else
                {
                    leffv2 = (cfg.getValByKey("var_2_base") +
                        (lskill.getLevel() - 1) * lskill.config.getValByKey("var_2_inc"));
                }
                lskill.effects[0].buffStatus = cfg.getValByKey("var_1_effect");
                lskill.effects[0].startCountPoint = timepoint;
                lskill.effects[0].removePoint = 0;
                lskill.effects[0].isactive = true;
                lskill.effects[0].doEffStarted = false; //设置false才能进行一次计算
                lskill.effects[0].buffEffVal = leffv;
                lskill.effects[1].buffStatus = cfg.getValByKey("var_2_effect");
                lskill.effects[1].startCountPoint = timepoint;
                lskill.effects[1].removePoint = 0;
                lskill.effects[1].isactive = true;
                lskill.effects[1].doEffStarted = false; //设置false才能进行一次计算
                lskill.effects[1].buffEffVal = leffv2;
                linkaction.skill = lskill;
            }
        }

        //沉默
        else if (vareffect == SKILLEFFECT_SILENT)
        {

            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcImmune())   // J414
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }

            } else
            {
                ske.buffStatus = SKILLEFFECT_SILENT;
                ske.buffEffVal = effval;
                ske.breakcast = true;
                this.breakCast(bm, target, timepoint, null);
            }
        }

        //反伤buff
        else if (vareffect == SKILLEFFECT_FEEDBACK)
        {
            ske.buffStatus = SKILLEFFECT_FEEDBACK;
            ske.buffEffVal = effval;
            //反伤类型 0:固定反伤值  1:反伤百分比
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
        }


        //混乱
        else if (vareffect == SKILLEFFECT_CHARM)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcImmune())   // J414
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }

            } else
            {
                ske.buffStatus = SKILLEFFECT_CHARM;
                ske.buffEffVal = effval;
                ske.breakcast = true;
                this.breakCast(bm, target, timepoint, null);
                target.idea = null;
            }
        }

        //重生
        else if (vareffect == SKILLEFFECT_REVIVE)
        {
            //被动这里不处理
        }

        //召唤
        else if (vareffect == SKILLEFFECT_CALL)
        {
            ske.buffStatus = SKILLEFFECT_CALL;

            var monster = MonsterUnitGenerater.gen(cfg.getValByKey("var_" + effindex + "_base"),
                cfg.getValByKey("var_" + effindex + "_inc"), sk.getLevel(), false);

            // 召唤怪物加本体属性的百分比
            if(cfg.getValByKey("var_1_up") != 0)
            {
                var precent = cfg.getValByKey("var_1_up") + (sk.getLevel() - 1) * cfg.getValByKey("var_2_up")

                monster._maxhp = monster._maxhp + actor._maxhp * precent
                monster.setHp(monster._maxhp)
                monster.physicDmg = monster.physicDmg + actor.physicDmg * precent
                monster.physicDef = monster.physicDef + actor.physicDef * precent
                monster.magicDmg = monster.magicDmg + actor.magicDmg * precent
                monster.magicDef = monster.magicDef + actor.magicDef * precent
            }

            monster.id = actor.id + NEWUNITIDBEGIN + (bm.addedId);
            bm.addedId += 20;
            monster.physicCirt = 0;
            monster.magicCirt = 0;
            monster.calledUnit = true;
            var fg = actor.getFriends(bm);
            fg.push(monster);

            var etar = actor.nearlyEnemy(bm, false, false);
            if (etar == null)
            {
                etar = actor.getEnemies(bm, false, false)[0];
            }

            // J424: phe địch vừa chết hết (trận sắp kết thúc) ⇒ etar undefined từng ném lỗi giữa vòng khung
            // (tháp mở rộng 13 đứng hình, không gửi AfterNoEndTowerFight). Không có địch thì đặt về phía trước.
            var etarX = etar ? etar.getCurPosition().x : actor.getCurPosition().x + 1;
            monster.setCurPosition(cc.p(actor.getCurPosition().x + (
                actor.getCurPosition().x < etarX ?
                    60 : -60
            )
                , actor.getCurPosition().y));
            monster.stiffpoint = timepoint + 1000;

            ske.newUnit = monster;


            //白绝添加一个25002的buff
            if (Config.skill[25002] && monster.hero.config.id == 15261)
            {
                var ba = new BattleAction();
                ba.actor = monster;
                ba.target = monster;
                ba.skill = new Skill(Config.skill[25002]);
                ba.skill.setLevel(1);
                ba.skill.effects[0].buffStatus = Config.skill[25002].getValByKey("var_1_effect");
                ba.skill.effects[0].isactive = true;
                ba.skill.effects[0].startCountPoint = timepoint;
                ba.skill.effects[0].removePoint = _timemax_;
                ba.skill.effects[0].doEffStarted = false;
                monster.addBattleAction(ba);
            }

            EventDispatcher.shared().dispatchEvent(BattleEvent.onNewUnitJoin, timepoint, actor, sk, monster);

            var bmg = BattleManager.shared();
            if (bmg.replaydata)
            {
                bmg.replaydata.pushAction(timepoint, BattleEvent.onNewUnitJoin, [timepoint, actor, sk, monster]);
            }

        }

        //血恢复每阶段
        else if (vareffect == SKILLEFFECT_HEALPERTIME)
        {
            ske.buffStatus = SKILLEFFECT_HEALPERTIME;
            ske.buffEffVal = effval;

            if (cfg.getValByKey("var_" + effindex + "_type") == 0)
            {
                ske.dmgpertime = effval;
            } else
            {
                ske.dmgpertime = effval * actor.magicDmg;//target.getMaxHp();
            }
            ske.dmgpertimelast = efftime;
            ske.dmgpertimetype = 2;

            var perdm = 0;
            perdm = ske.dmgpertime / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
            perdm = Math.floor(perdm);
            var spl = efftime / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));


            target.hpresume = 0 - perdm; //治疗是负数
            target.hpresumeSplit = spl;
            target.hpresumeLast = timepoint + efftime;
        }

        //能量增长
        else if (vareffect == SKILLEFFECT_POWER)
        {
            ske.buffStatus = SKILLEFFECT_POWER;
            //获取能量
            if (effval < 0 && target.hero && target.hero.energyGuard) effval = 0;   // J384: Boss Guild miễn giảm năng lượng
            ske.powerGain += effval;

            //计算能量
            var realadd = target.setPower(target.getPower() + sk.effects[effindex - 1].powerGain);

            if (realadd != 0)
            {
                EventDispatcher.shared().dispatchEvent(BattleEvent.onPowerUp, timepoint, target, realadd);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onPowerUp, [timepoint, target, realadd]);
                }
                if (bmg && bmg.openlog)
                {
                    cc.log("[" + timepoint + "] >>【" + target.hero.config.name + "(id:" + target.id + ",x:" + target.getCurPosition().x + ",y:" +
                        target.getCurPosition().y + ")】获得了 " + sk.effects[effindex - 1].powerGain + " 点能量");
                }
            }
        }

        //治疗
        else if (vareffect == SKILLEFFECT_HEAL)
        {
            ske.buffStatus = SKILLEFFECT_HEAL;

            var healtimes = 3; //治疗的法伤倍数

            //特殊处理：丁次
            if (sk.config.id == 20212)
            {
                healtimes = 1;
            }

            //特殊处理：香磷的治疗倍数为0
            if (sk.config.id == 20355)
            {
                healtimes = 0;
            }

            var amd = actor.magicDmg;
            if (acthasvl)
            {
                if (acthasvl.t == 0)
                {
                    amd += acthasvl.v;
                } else
                {
                    amd *= acthasvl.v;
                }
            }

            if (cfg.getValByKey("var_" + effindex + "_type") == 0)
            {
                ske.heal += (amd * healtimes + effval + actor.magicDmgAppendOnlyABattle) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
            } else if (cfg.getValByKey("var_" + effindex + "_type") == 1)
            {
                ske.heal += (amd * healtimes * effval + actor.magicDmgAppendOnlyABattle) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
            }

            //计算血量
            var realheal = target.healHp(ske.heal);
            ske.heal = realheal;
        }

        //消失
        else if (vareffect == SKILLEFFECT_DISSAPEAR)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2)
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 2);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 2]);
                }

            } else
            {
                ske.buffStatus = SKILLEFFECT_DISSAPEAR;
                ske.buffEffVal = effval;
                ske.breakcast = true;
                this.breakCast(bm, target, timepoint, null);
            }
        }

        //定身
        else if (vareffect == SKILLEFFECT_STOP)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcImmune())   // J414
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }

            } else
            {
                ske.buffStatus = SKILLEFFECT_STOP;
                ske.buffEffVal = effval;
                ske.breakcast = true;
                this.breakCast(bm, target, timepoint, null);
            }
        }

        //法伤吸收
        else if (vareffect == SKILLEFFECT_MAGICDAMAGEABSORB)
        {
            ske.buffStatus = SKILLEFFECT_MAGICDAMAGEABSORB;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
        }

        //点燃
        else if (vareffect == SKILLEFFECT_FIRED)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2)
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 2);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 2]);
                }

            } else
            {
                ske.buffStatus = SKILLEFFECT_FIRED;
                ske.buffEffVal = effval;
            }
        }

        //变青蛙
        else if (vareffect == SKILLEFFECT_FROG)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcImmune())   // J414
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }
            } else
            {
                ske.buffStatus = SKILLEFFECT_FROG;
                ske.buffEffVal = effval;
                ske.breakcast = true;
                this.breakCast(bm, target, timepoint, null);
            }
        }

        //伤害附加
        else if (vareffect == SKILLEFFECT_DAMAGEAPPEND)
        {
            //被动无需这里处理
            //            ske.buffStatus = SKILLEFFECT_DAMAGEAPPEND;
            //            ske.buffEffVal = effval;
        }

        //牵引
        else if (vareffect == SKILLEFFECT_DRAG)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcGuard() || target.hasCcImmune())   // J384/J414: miễn kéo
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }
            } else
            {
                ske.buffStatus = cfg.getValByKey("var_" + effindex + "_effect");
                ske.pushDistance += effval;
                ske.breakcast = true;

                var dir = (actor.getCurPosition().x > target.getCurPosition().x) ? 1 : -1;
                var topos = cc.p(target.getCurPosition().x + (dir * effval), target.getCurPosition().y);

                //判断此位置是否超过施法者队伍最近目标的位置，是则以此目标+50的位置为终点(不管是否是魅惑状态均选择敌方)
                var nealytarget = target.nearlyEnemy(bm, false, true);
                if (nealytarget == null)
                {
                    nealytarget = target.getEnemies(bm, false, true)[0];
                }

                if (nealytarget == null) {
                    // 有可能是地板对象，或者是召唤出来的对象
                    if (target.id == -1) {
                        if (target.targetAppend)
                            nealytarget = target.targetAppend[0]
                    }
                }

                if (target.getCurPosition().x > nealytarget.getCurPosition().x)
                {
                    if (topos.x <= nealytarget.getCurPosition().x + DRAGDISTANCE)
                    {
                        topos.x = nealytarget.getCurPosition().x + DRAGDISTANCE;
                    }
                } else
                {
                    if (topos.x >= nealytarget.getCurPosition().x - DRAGDISTANCE)
                    {
                        topos.x = nealytarget.getCurPosition().x - DRAGDISTANCE;
                    }
                }

                //不能牵引超过施法者本身
                if (dir == 1 && topos.x > actor.getCurPosition().x)
                {
                    topos.x = actor.getCurPosition().x - DRAGDISTANCE;
                } else if (dir == -1 && topos.x < actor.getCurPosition().x)
                {
                    topos.x = actor.getCurPosition().x + DRAGDISTANCE;
                }


                //先广播击退或击飞的事件，避免视图同步位置
                EventDispatcher.shared().dispatchEvent(BattleEvent.onDrag, timepoint, target, topos);
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onDrag, [timepoint, target, topos]);
                }

                //设置击飞硬直
                target.pushstiffpoint = timepoint + PUSHSTIFFTIME;

                //设置位置
                target.setCurPosition(topos);

                //打断施法
                this.breakCast(bm, target, timepoint, null);
            }
        }

        //共生
        else if (vareffect == SKILLEFFECT_DAMAGECOPY)
        {
            //已在施法时处理
            ske.buffStatus = 0;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
        }

        else if (vareffect == SKILLEFFECT_DAMAGETOHEAL)
        {
            //被动技能，无需在这里处理
        }

        //吸血
        else if (vareffect == SKILLEFFECT_VAMPIRE)
        {
            //被动技能，无需这里处理
        }

        //不死
        else if (vareffect == SKILLEFFECT_UNDEAD)
        {
            //被动技能，无需这里处理
        }

        //鲛肌
        else if (vareffect == SKILLEFFECT_JIAOJI)
        {
            //被动技能无需处理
        }

        //水牢
        else if (vareffect == SKILLEFFECT_SHUILAO)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcImmune())   // J414
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }
            } else
            {
                ske.buffStatus = SKILLEFFECT_SHUILAO;
                ske.buffEffVal = effval;
                ske.breakcast = true;
                this.breakCast(bm, target, timepoint, null);
            }
        }

        //医疗查克拉（受到的伤害转移成治疗平均分配给队友）
        else if (vareffect == SKILLEFFECT_MAGICHEAL)
        {
            //被动技能，无需处理
        }

        //查克拉感知（有人发技能则为自身增加查克拉）
        else if (vareffect == SKILLEFFECT_MAGICFEEL)
        {
            //被动技能无需处理
        }

        //伤害吸收盾
        else if (vareffect == SKILLEFFECT_DAMAGESHEILD)
        {
            ske.buffStatus = SKILLEFFECT_DAMAGESHEILD;
            ske.buffEffVal = effval;

            //特殊处理，如果防御力超过9000，则只能吸收5点
            if (target.physicDef >= 9000)
            {
                ske.buffEffVal = 5;
            }
            //特殊处理，如果防御力超过9000，则只能吸收5点
            if (target.magicDef >= 9000)
            {
                ske.buffEffVal = 5;
            }

            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
        }

        //查克拉偷取
        else if (vareffect == SKILLEFFECT_MPSTEAL)
        {
            ske.buffStatus = SKILLEFFECT_MPSTEAL;
            ske.buffEffVal = effval;

            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || (target.hero && target.hero.energyGuard))   // J384: Boss Guild miễn hút năng lượng
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 2);
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 2]);
                }
            } else
            {

                if (target.getPower() < effval)
                {
                    effval = target.getPower();
                }

                if (effval > 0)
                {
                    //扣掉查克拉
                    target.setPower(target.getPower() - effval);

                    //                //增加施法者查克拉
                    //                actor.setPower(actor.getPower()+effval);


                    EventDispatcher.shared().dispatchEvent(BattleEvent.onPowerUp, timepoint, target, -effval);
                    //                EventDispatcher.shared().dispatchEvent(BattleEvent.onPowerUp,timepoint,actor,effval);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onPowerUp, [timepoint, target, -effval]);
                        //                    bmg.replaydata.pushAction(timepoint,BattleEvent.onPowerUp,[timepoint,actor,effval]);
                    }


                    //增加查克拉需要计算弹道
                    actor.willAddPower = effval;
                    actor.willAddPowerPoint = timepoint + 1300;

                }
            }
        }


        //外道轮回（死亡后为队友回复一定量的血）
        else if (vareffect == SKILLEFFECT_WAIDAOLUNHUI)
        {
            //被动技能无需处理
        }

        //睡眠
        else if (vareffect == SKILLEFFECT_SLEEP)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcImmune())   // J414
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }
            } else
            {
                ske.buffStatus = SKILLEFFECT_SLEEP;
                ske.buffEffVal = effval;
                ske.breakcast = true;
                this.breakCast(bm, target, timepoint, null);
            }
        }

        //复活敌方
        else if (vareffect == SKILLEFFECT_REVIVEENEMY)
        {
            ske.buffStatus = SKILLEFFECT_REVIVEENEMY;
            ske.buffEffVal = effval;

            var deadtarget = null;
            var fg = target.getFriends(bm);
            for (var fgi = 0; fgi < fg.length; fgi++)
            {
                if (fg[fgi].getHp() <= 0)
                {
                    deadtarget = fg[fgi];
                    break;
                }
            }

            if (deadtarget != null)
            {
                //复活的时候id为原单位加 [NEWUNITIDBEGIN] ,如果复活单位已经是复活过的，则原id复活
                var revivetarget = deadtarget.clone((deadtarget.id > NEWUNITIDBEGIN ? deadtarget.id : deadtarget.id + NEWUNITIDBEGIN + NEWUNITIHTZS));
                revivetarget.physicCirt = 0;
                revivetarget.magicCirt = 0;
                revivetarget.calledUnit = true;
                revivetarget.hero.has_awake = deadtarget.hero.has_awake;

                var sklist = revivetarget.hero.getSkills();
                for (var i = 0; i < sklist.length; i++)
                {
                    if (sklist[i].config && sklist[i].config.id > 20000)
                    {
                        sklist.splice(i, 1);
                        i--;
                    }
                }

                revivetarget.setMaxHp(Math.floor(revivetarget.getMaxHp() * effval));
                revivetarget.setHp(revivetarget.getMaxHp());

                revivetarget.stiffpoint = timepoint + 1000;
                var eg = target.getEnemies(bm, false, true);
                eg.push(revivetarget);

                //将尸体从队伍移除
                BattleAI.shared().removeUnit(fg, deadtarget);

                ske.newUnit = revivetarget;

                //添加一个20115的buff
                if (Config.skill[20115])
                {
                    var ba = new BattleAction();
                    ba.actor = revivetarget;
                    ba.target = revivetarget;
                    ba.skill = new Skill(Config.skill[20115]);
                    ba.skill.setLevel(1);
                    ba.skill.effects[1].buffStatus = Config.skill[20115].getValByKey("var_1_effect");
                    ba.skill.effects[1].isactive = true;
                    ba.skill.effects[1].startCountPoint = timepoint;
                    ba.skill.effects[1].removePoint = 0;
                    ba.skill.effects[1].doEffStarted = false;
                    revivetarget.addBattleAction(ba);
                }



                EventDispatcher.shared().dispatchEvent(BattleEvent.onNewUnitJoin, timepoint, actor, sk, revivetarget);
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onNewUnitJoin, [timepoint, actor, sk, revivetarget]);
                }
            }

        }

        //物伤每阶段
        else if (vareffect == SKILLEFFECT_PHYSICDMGPERTIME)
        {
            //检查物免buff
            var pcObj = this.physicBuffCounter(actor, target, bm, timepoint, ske.magicDmg);
            var pc = pcObj.v;

            if (pc < 0)
            {
                ske.buffStatus = 0;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 1);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 1]);
                }
            } else
            {
                ske.buffStatus = SKILLEFFECT_PHYSICDMGPERTIME;
                ske.buffEffVal = effval;

                var apd = actor.physicDmg;
                // if (acthasvl)
                // {
                //     if (acthasvl.t == 0)
                //     {
                //         apd += acthasvl.v;
                //     } else
                //     {
                //         apd *= acthasvl.v;
                //     }
                // }

                if (cfg.getValByKey("var_" + effindex + "_type") == 0)
                {
                    ske.dmgpertime = Math.max(effval + apd - pc - target.physicDef, 1);
                } else
                {
                    ske.dmgpertime = effval * (apd - pc - target.physicDef); //target.getMaxHp();
                }

                if (acthasvl)
                {
                    if (acthasvl.t == 0)
                    {
                        ske.dmgpertime += acthasvl.v;
                    } else
                    {
                        ske.dmgpertime *= acthasvl.v;
                    }
                }

                ske.dmgpertime = Math.max(ske.dmgpertime, 1);


                ske.dmgpertimelast = efftime;
                ske.dmgpertimetype = 0;

                var perpdmg = 0;
                perpdmg = ske.dmgpertime / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
                perpdmg = Math.floor(perpdmg);
                perpdmg = Math.max(perpdmg, 1);
                var spl = efftime / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));


                target.hpresume = perpdmg;
                target.hpresumeSplit = spl;
                target.hpresumeLast = timepoint + efftime;
                target.hpresumeJump = (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
                target.hpresumeIsPhysicDmg = true;
                target.hpresumefromAction = act;
            }
        }

        //法伤每阶段
        else if (vareffect == SKILLEFFECT_MAGICDMGPERTIME)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2)
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 2);
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 2]);
                }
            } else
            {
                ske.buffStatus = SKILLEFFECT_MAGICDMGPERTIME;
                ske.buffEffVal = effval;


                var amd = actor.magicDmg;
                // if (acthasvl)
                // {
                //     if (acthasvl.t == 0)
                //     {
                //         amd += acthasvl.v;
                //     } else
                //     {
                //         amd *= acthasvl.v;
                //     }
                // }

                var permdmg = 0;
                if (cfg.getValByKey("var_" + effindex + "_type") == 0)
                {
                    ske.dmgpertime = Math.max(effval + amd - mc - target.magicDef, 1);
                } else
                {
                    ske.dmgpertime = effval * (amd - mc - target.magicDef); //effval * target.getMaxHp();
                }

                if (acthasvl)
                {
                    if (acthasvl.t == 0)
                    {
                        ske.dmgpertime += acthasvl.v;
                    } else
                    {
                        ske.dmgpertime *= acthasvl.v;
                    }
                }

                ske.dmgpertime = Math.max(ske.dmgpertime, 1);

                ske.dmgpertimelast = efftime;
                ske.dmgpertimetype = 1;


                permdmg = (ske.dmgpertime) / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
                permdmg = Math.floor(permdmg);
                permdmg = Math.max(1, permdmg);
                var spl = efftime / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));


                target.hpresume = permdmg;
                target.hpresumeSplit = spl;
                target.hpresumeLast = timepoint + efftime;
                target.hpresumeJump = (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
                target.hpresumeIsPhysicDmg = false;
                target.hpresumefromAction = act;

                //如果施法者有附加伤害，则需要在每个伤害后面附加该伤害的算数平均值
                var ssske = actor.hasDamageAppend();
                if (ssske)
                {
                    var allappend = ssske.buffEffVal;
                    var perappdm = allappend / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));

                    if (target.hero.config.id == "16301")
                    {
                        //三尾仅受1点伤害
                        allappend = (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
                    }

                    target.hpresumeByAppend = perappdm;

                    actor.dmgTotal += allappend;
                }
            }
        }


        //能量回复每阶段
        else if (vareffect == SKILLEFFECT_POWERPERTIME)
        {
            ske.buffStatus = SKILLEFFECT_POWERPERTIME;
            ske.buffEffVal = effval;

            if (cfg.getValByKey("var_" + effindex + "_type") == 0)
            {
                ske.dmgpertime = effval;
            } else
            {
                ske.dmgpertime = effval * target.getMaxPower();
            }
            ske.dmgpertimelast = efftime;
            ske.dmgpertimetype = 3;

            var permdmg = 0;
            permdmg = ske.dmgpertime / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));
            permdmg = Math.floor(permdmg);
            var spl = efftime / (cfg.getValByKey("dam_times") <= 0 ? 1 : cfg.getValByKey("dam_times"));


            if (!(target.hero && target.hero.energyGuard && permdmg < 0))   // J384: Boss Guild miễn bị hút (permdmg<0) năng lượng theo thời gian
            {
                target.mpresume = 0 - permdmg;
                target.mpresumeSplit = spl;
                target.mpresumeLast = timepoint + efftime;
                target.mpresumefromAction = act;
            }
        }

        else if (vareffect == SKILLEFFECT_DMGUPWHENKILL)
        {
            //被动技能无需处理
        }



        //斩杀
        else if (vareffect == SKILLEFFECT_KILL)
        {
            ske.buffStatus = SKILLEFFECT_KILL;
            ske.buffEffVal = effval;

            var per = target.getHp() / target.getMaxHp();

            if (target.hero.config.type == Hero.TROOP_TAIL)
            {
                effval = effval / 2;
            }

            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (per <= effval && mc != -2)
            {
                target.setHp(0);
                var dmg = 99999;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, target, Math.floor(dmg));

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, target, Math.floor(dmg)]);
                }

                if (bmg && bmg.openlog)
                {
                    cc.log("[" + timepoint + "] >>【" + target.hero.config.name + "(id:" + target.id + ",x:" + target.getCurPosition().x + ",y:" + target.getCurPosition().y + ")】受到了 ==" + Math.abs(dmg) + "== 点伤害(被斩杀）");
                }


                //如果角色有不死buff则去掉不死buff
                var theske = target.hasRevie();
                if (theske && theske.buffStatus == SKILLEFFECT_REVIVE)
                {
                    theske.buffStatus = 0;
                    theske.removePoint = timepoint;
                }
            }
        }



        //解印
        else if (vareffect == SKILLEFFECT_JIEYIN)
        {
            //被动技能无需处理
        }


        //打掉查克拉
        else if (vareffect == SKILLEFFECT_POWERKILL)
        {
            //被动无需处理
        }


        //治疗效果
        else if (vareffect == SKILLEFFECT_HEALEFFECT)
        {
            ske.buffStatus = SKILLEFFECT_HEALEFFECT;
            ske.buffEffVal = effval;
            //效果类型 0:固定反伤值  1:反伤百分比
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
        }

        //能量收集限制
        else if (vareffect == SKILLEFFECT_POWERLIMIT)
        {
            ske.buffStatus = SKILLEFFECT_POWERLIMIT;
            ske.buffEffVal = effval;
            //效果类型 0:固定反伤值  1:反伤百分比
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
        }

        //buff抑制
        else if (vareffect == SKILLEFFECT_BUFFLIMIT)
        {
            //buff效果限制
            ske.buffStatus = SKILLEFFECT_BUFFLIMIT;
            ske.buffEffVal = effval;

            if (target.hasMagicImmunity() || target.hasImmunity())
            {
                ske.buffStatus = 0;
                ske.buffEffVal = 0;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 2);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 2]);
                }
            } else
            {
                //最大血量
                var maxhpobj = target.hasBuff(SKILLEFFECT_MAXHP);
                if (maxhpobj && maxhpobj.ske.buffEffVal > 0)
                {
                    var ohp = target.getHp();
                    this.resumeBuff(target, maxhpobj.ske, timepoint, maxhpobj.sk);
                    var nhp = target.getHp();
                    maxhpobj.ske.isactive = false;
                    maxhpobj.ske.limited = true;
                    maxhpobj.ske.maxhpresume = (ohp - nhp);
                }

                //物攻
                var phatk = target.hasBuff(SKILLEFFECT_PHYSICDMGUP);
                if (phatk && phatk.ske.buffEffVal > 0)
                {
                    var ov = target.physicDmg;
                    this.resumeBuff(target, phatk.ske, timepoint, phatk.sk);
                    var nv = target.physicDmg;
                    phatk.ske.isactive = false;
                    phatk.ske.limited = true;
                    phatk.ske.pdmgresume = (ov - nv);
                }

                //物防
                var phdef = target.hasBuff(SKILLEFFECT_PHYSICDEFUP);
                if (phdef && phdef.ske.buffEffVal > 0)
                {
                    var ov = target.physicDef;
                    this.resumeBuff(target, phdef.ske, timepoint, phdef.sk);
                    var nv = target.physicDef;
                    phdef.ske.isactive = false;
                    phdef.ske.limited = true;
                    phdef.ske.pdefresume = (ov - nv);
                }

                //法攻
                var mgdmg = target.hasBuff(SKILLEFFECT_MAGICDMGUP);
                if (mgdmg && mgdmg.ske.buffEffVal > 0)
                {
                    var ov = target.magicDmg;
                    this.resumeBuff(target, mgdmg.ske, timepoint, mgdmg.sk);
                    var nv = target.magicDmg;
                    mgdmg.ske.isactive = false;
                    mgdmg.ske.limited = true;
                    mgdmg.ske.mdmgresume = (ov - nv);
                }

                //法防
                var mgdef = target.hasBuff(SKILLEFFECT_MAGICDEFUP);
                if (mgdef && mgdef.ske.buffEffVal > 0)
                {
                    var ov = target.magicDef;
                    this.resumeBuff(target, mgdef.ske, timepoint, mgdef.sk);
                    var nv = target.magicDef;
                    mgdef.ske.isactive = false;
                    mgdef.ske.limited = true;
                    mgdef.ske.mdefresume = (ov - nv);
                }

                //攻击速度
                var atkspd = target.hasBuff(SKILLEFFECT_ATTACKSPEEDUP);
                if (atkspd && atkspd.ske.buffEffVal > 0)
                {
                    var ov = target.attackSpeed;
                    this.resumeBuff(target, atkspd.ske, timepoint, atkspd.sk);
                    var nv = target.attackSpeed;
                    atkspd.ske.isactive = false;
                    atkspd.ske.limited = true;
                    atkspd.ske.atkspresume = (ov - nv);
                }


                var thebuff = null;

                //物伤吸收
                thebuff = target.hasBuff(SKILLEFFECT_PHYSICDAMAGEABSORB);
                if (thebuff && thebuff.ske.buffEffVal > 0)
                {
                    thebuff.ske.isactive = false;
                    thebuff.ske.limited = true;
                }

                //法伤吸收
                thebuff = null;
                thebuff = target.hasBuff(SKILLEFFECT_MAGICDAMAGEABSORB);
                if (thebuff && thebuff.ske.buffEffVal > 0)
                {
                    thebuff.ske.isactive = false;
                    thebuff.ske.limited = true;
                }

                //盾
                thebuff = null;
                thebuff = target.hasBuff(SKILLEFFECT_DAMAGESHEILD);
                if (thebuff)
                {
                    thebuff.ske.isactive = false;
                    thebuff.ske.limited = true;
                }


                //复活敌方
                thebuff = null;
                thebuff = target.hasBuff(SKILLEFFECT_REVIVEENEMY);
                if (thebuff)
                {
                    thebuff.ske.isactive = false;
                    thebuff.ske.limited = true;
                }

                //能量限制
                thebuff = null;
                thebuff = target.hasBuff(SKILLEFFECT_POWERLIMIT);
                if (thebuff)
                {
                    thebuff.ske.isactive = false;
                    thebuff.ske.limited = true;
                }


                //能量限制
                thebuff = null;
                thebuff = target.hasBuff(SKILLEFFECT_HEALEFFECT);
                if (thebuff)
                {
                    thebuff.ske.isactive = false;
                    thebuff.ske.limited = true;
                }
            }
        }


        //数值抑制
        else if (vareffect == SKILLEFFECT_VALUELIMIT)
        {
            ske.buffStatus = SKILLEFFECT_VALUELIMIT;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
        }

        //伤害收集
        else if (vareffect == SKILLEFFECT_DMGCOLLECTER)
        {
            ske.buffStatus = SKILLEFFECT_DMGCOLLECTER;
            ske.buffEffVal = effval;
            ske.buffEffVal2 = cfg.getValByKey("var_" + effindex + "_type");
        }


        //抱拉（把目标拉到自己身后）
        else if (vareffect == SKILLEFFECT_HUGDRAG)
        {
            //检查魔免buff
            var mc = (this.magicBuffCounter(actor, target, bm, timepoint, ske.magicDmg)).v;

            if (mc == -1 || mc == -2 || target.hasCcGuard() || target.hasCcImmune())   // J384/J414: miễn kéo
            {
                ske.buffStatus = 0;
                ske.isactive = false;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, this.ccFx(target, timepoint));
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, this.ccFx(target, timepoint)]);
                }
            } else
            {
                ske.buffStatus = cfg.getValByKey("var_" + effindex + "_effect");
                ske.breakcast = true;

                var dir = (actor.getCurPosition().x > target.getCurPosition().x) ? 1 : -1;
                var topos = cc.p(actor.getCurPosition().x + (dir * 90), actor.getCurPosition().y);


                //设置击飞硬直
                target.pushstiffpoint = timepoint + PUSHSTIFFTIME / 4;

                //设置位置
                target.setCurPosition(topos);

                //打断施法
                this.breakCast(bm, target, timepoint, null);
            }
        }


        else if (vareffect == SKILLEFFECT_SHANBI)
        {
            //被动技能无需处理
        }

        else if (vareffect == SKILLEFFECT_PHYSICCRIT)
        {
            //被动技能无需处理
        }

        else if (vareffect == SKILLEFFECT_MAGICCRIT)
        {
            //被动技能无需处理
        }

        //致死打击
        else if (vareffect == SKILLEFFECT_LETHAL)
        {
            //如果已有致死buff，则刷新旧buff并且叠加一层
            ske.buffStatus = SKILLEFFECT_LETHAL;
            //ske.buffEffVal2 = 1;
            //var hasbuff = target.hasLethal(sk);
            //if(hasbuff != null){
            //    hasbuff.ske.buffEffVal2 += 1;
            //    hasbuff.ske.removePoint = 0;
            //    this.setSkillEndTime(hasbuff.sk,efftime,effindex,target,timepoint);
            //
            //    //该效果不再计算
            //    ske.buffEffVal2 = 0;
            //    ske.doEffStarted = true;
            //    ske.removePoint = 1;
            //    ske.isactive = false;
            //}
        }
        // 主动解印
        else if(vareffect == SKILLEFFECT_ACTIVE){
            if(target.id == actor.id){
                target.removeAllDebuff()
            }
            else{

                //解印几率
                var rate = (cfg.getValByKey("var_1_base") + (sk.getLevel() - 1) * cfg.getValByKey("var_1_inc")) * 100;
                var rdn = target.getRdn(100);
                if(rdn < rate){
                    target.removeAllDebuff()
                }

            }

        }
        // 破除无敌
        else if(vareffect == SKILLEFFECT_BREAK_IMMUNITY){
            if(target.hasDamageImmunity()){
                target.removeDamageImmunityBuff();
            }
        }




        //计算该技能持续时间并设置进技能影响
        if (!ske.doEffStarted && !imm)
        {
            this.setSkillEndTime(sk, efftime, effindex, target, timepoint);
        }

        //检查是否被击杀，如果是则为施法者增加能量30点
        if (target.id > 0 && target.getHp() <= 0 && !target.powerSended)
        {
            var add = target.hero.config.dead_power || 30
            var realadd = actor.setPower(actor.getPower() + add);

            target.powerSended = true;

            // 检查目标是否有重生，有则复活并将buff设置为消失，持续1秒
            var hasrevie = target.hasRevie();
            if (hasrevie != null)
            {
                // 广播一条假死信息
                EventDispatcher.shared().dispatchEvent(BattleEvent.onPretendDead, timepoint, target);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onPretendDead, [timepoint, target]);
                }

                if (bmg && bmg.openlog)
                {
                    cc.log("[" + timepoint + "] >>【" + target.hero.config.name + "】已假死");
                }

                var durTime = (hasrevie.skillid == 20326) ? 3000 : 1000
                var dmgmaked = target.dmgTotal;
                hasrevie.startCountPoint = 0;
                target.reset(true);
                target.dmgTotal = dmgmaked;
                target.stiffpoint += timepoint + durTime;

                if (hasrevie.buffEffVal2 == 0)
                {
                    target.setHp(hasrevie.buffEffVal);
                } else
                {
                    target.setHp(hasrevie.buffEffVal * target.getMaxHp());
                }
                hasrevie.revive = true;

                // 重生后直接改变buff为消失buff，持续一秒
                hasrevie.startCountPoint = 0;
                hasrevie.removePoint = timepoint + durTime;
                hasrevie.isactive = true;
                hasrevie.doEffStarted = true;
                hasrevie.buffStatus = SKILLEFFECT_DISSAPEAR;

                var ba = new BattleAction();
                ba.actor = target;
                ba.target = target;
                ba.skill = new Skill(Config.skill[hasrevie.skillid]);
                ba.skill.effects[0] = hasrevie;
                target.addBattleAction(ba);
            }

            // 打断该施法者的施法
            this.breakCast(bm, target, timepoint, null);

            // 飞段觉醒 复活造成伤害
            if(hasrevie != null &&
                hasrevie.skillid == 20326)
            {
                var cfg = Config.skill[20327];
                var eg = target.getAliveEnemy(BattleManager.shared().battleModle, false, true);
                var egall = eg.slice(0);
                var castaction = new BattleAction();
                castaction.casterAction = true;
                castaction.actor = target;
                if (eg == null || eg.length == 0)
                {
                    eg = target.getEnemies(bm, false, true);
                }
                castaction.target = eg[0];
                eg.splice(0, 1);
                castaction.appendTargets = eg;
                castaction.skill = new Skill(cfg);

                EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, target, castaction);
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onCast, [timepoint, target, castaction]);
                }

                // 添加第四个技能
                var list = []
                list.push(target.hero.getSkillBySkillConfigId(20324))
                list.push(target.hero.getSkillBySkillConfigId(20323))
                target.addTacticValue()
                target.addPassiveActionByList(list)

                var ba = new BattleAction();
                ba.actor = target;
                ba.skill = new Skill(cfg);
                ba.skill.setLevel(target.findSkillByConfigId(20326).getLevel());
                ba.appendTargets = null;
                ba.casterAction = false;
                // 生成一个或多个SkillEffect用于计算buff产生的效果
                var sk = ba.skill;
                for (var k = 1; k <= 3; k++)
                {
                    var cfg = sk.config;
                    if (cfg.getValByKey("var_" + k + "_effect") > 0)
                    {
                        var effval = 0;
                        if (cfg.getValByKey("var_" + k + "_type") == 0)
                        {
                            effval = (cfg.getValByKey("var_" + k + "_base") + (sk.getLevel() - 1) * cfg.getValByKey("var_" + k + "_inc"));
                        } else
                        {
                            effval = (cfg.getValByKey("var_" + k + "_base") + (sk.getLevel() - 1) * cfg.getValByKey("var_" + k + "_inc"));
                        }

                        var efftime = 0;
                        efftime = (cfg.getValByKey("time") + (sk.getLevel() - 1) * cfg.getValByKey("time_inc"));

                        var ske = BattleSkillEffect.newOneUnit();
                        ske.buffStatus = cfg.getValByKey("var_" + k + "_effect");
                        var dt = sk.config.getValByKey("dam_time");
                        if (dt > 10000 && dt < 20000)
                        {
                            dt -= 10000;
                        }
                        if (dt > 20000)
                        {
                            dt -= 20000;
                        }
                        ske.startCountPoint = timepoint + dt;
                        ske.removePoint = 0;
                        ske.isactive = true;
                        ske.doEffStarted = false; //设置false才能进行一次计算
                        ske.buffEffVal = effval;
                        sk.effects[k - 1] = ske;
                    }
                }

                for (var kk = 0; kk < egall.length; kk++)
                {
                    if (ba.target == null)
                    {
                        ba.target = egall[kk];
                    }
                    var baclone = ba.clone();
                    baclone.target = egall[kk];
                    egall[kk].addBattleAction(baclone);
                }
            }

            if (realadd > 0)
            {
                EventDispatcher.shared().dispatchEvent(BattleEvent.onPowerUp, timepoint, actor, add);
                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onPowerUp, [timepoint, actor, add]);
                }

                if (bmg && bmg.openlog)
                {
                    cc.log("[" + timepoint + "] >>【" + actor.hero.config.name + "(id:" + actor.id + ",x:" + actor.getCurPosition().x + ",y:" +
                        actor.getCurPosition().y + ")】获得了 30(击杀" + target.hero.config.name + "id:" + target.id + "奖励) 点能量");
                }
            }
        }

        //累计总伤害
        if (ske.physicDmg > 0)
        {
            actor.dmgTotal += ske.physicDmg;
        }
        if (ske.magicDmg > 0)
        {
            actor.dmgTotal += ske.magicDmg;
        }

        ske.doEffStarted = true;

        //如果目标免疫，则直接设置action过期
        if (imm)
        {
            ske.doEffStarted = false;
            ske.isactive = false;
            ske.removePoint = 1;
        }

        //增加被打击者能量,仅第一层effect,及不益action产生能量
        // J261: unit duyên (noPowerGain, vd Zetsu của Orochimaru's Gang) đánh KHÔNG làm tăng nộ địch
        if (effindex == 1 && !actor.noPowerGain && !act.isCopyAction && cfg.getValByKey("type") != SKILLTYPE_PASSIVE && ske.immunityType == 0
            && (
                vareffect == SKILLEFFECT_PHYSICDAMAGE ||
                vareffect == SKILLEFFECT_MAGICDAMAGE ||
                vareffect == SKILLEFFECT_FIREDAMAGE ||
                vareffect == SKILLEFFECT_PHYSICDMGPERTIME ||
                vareffect == SKILLEFFECT_MAGICDMGPERTIME
            )
        )
        {
            //        target.setPower(target.getPower()+5);
            target.setPower(target.getPower() + 4);
        }

        return act;
    },

    /**
     * 计算技能的持续时间
     * @param sk
     * @param last
     * @param effindex
     * @param unit
     * @param timepoint
     */
    setSkillEndTime: function(sk, last, effindex, unit, timepoint) {
        var skcef = sk.config.getValByKey("var_" + effindex + "_effect");

        if ((last == 0 && sk.effects[effindex - 1].removePoint == 0) || (
            skcef == SKILLEFFECT_PHYSICDAMAGE ||
            skcef == SKILLEFFECT_MAGICDAMAGE ||
            skcef == SKILLEFFECT_HEAL ||
            skcef == SKILLEFFECT_FIREDAMAGE ||
            skcef == SKILLEFFECT_POWER ||
            skcef == SKILLEFFECT_MPSTEAL ||
            skcef == SKILLEFFECT_SHUANGSHIQUAN ||
            skcef == SKILLEFFECT_DRAG ||
            skcef == SKILLEFFECT_PUSH ||
            skcef == SKILLEFFECT_KNOCFLY
        ))
        {
            //非持续技能，结束时间等于开始时间
            sk.effects[effindex - 1].removePoint = sk.effects[effindex - 1].startCountPoint;
        } else if (sk.effects[effindex - 1].removePoint == 0)
        {
            //持续技能，结束时间等于开始加维持时间
            var hmi = false;
            if (sk.config.getValByKey("arng") != SKILLARNG_SELF)
            {
                hmi = unit.hasMagicImmunity();
            }

            //无敌类型的技能无视魔免
            if (sk.config.getValByKey("var_1_effect") == SKILLEFFECT_DAMAGEIMMUNITY
                || sk.config.getValByKey("var_2_effect") == SKILLEFFECT_DAMAGEIMMUNITY
                || sk.config.getValByKey("var_3_effect") == SKILLEFFECT_DAMAGEIMMUNITY
            )
            {
                hmi = false;
            }

            if (hmi && hmi != sk.effects[effindex - 1])
            {
                //检查目标是否有魔免，有则不上此buff
                sk.effects[effindex - 1].removePoint = 1;
                sk.effects[effindex - 1].isactive = false;
            } else
            {
                sk.effects[effindex - 1].removePoint = sk.effects[effindex - 1].startCountPoint + last;
                //广播buff开始
                if (effindex > 1 && sk.effects[effindex - 1].isactive && sk.effects[effindex - 1].immunityType == 0)
                {
                    //第一个效果不会是buff
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffStart, timepoint, unit, sk);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffStart, [timepoint, unit, sk]);
                    }
                    if (bmg && bmg.openlog)
                    {
                        cc.log("[" + timepoint + "] >>【" + unit.hero.config.name + "(id:" + unit.id + ",x:" + unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + ")】受到了技能 ==" + sk.config.name + "== 的BUFF影响");
                    }
                }
            }

        }
    },

    /**
     * 计算从发招到目标中招的间隔时间
     * @param actor
     * @param target
     * @param configskill
     * @returns {*}
     */
    getSkillDelayDamtime: function(actor, target, configskill) {
        /*
         *  延时说明  <10000 表示延时时间
         *           >10000 <20000 轨迹技能，表示准备时间
         *           >20000 无法被打断的技能，表示延时时间
         * */


        var rtn = configskill.getValByKey("dam_time");
        var cfgske = Config.skillEffect[configskill.id];

        var ls = LOCUSSPEED;
        if (cfgske)
        {
            ls = cfgske.fly_speed;
        }

        if (configskill.getValByKey("dam_time") >= 10000 && configskill.getValByKey("dam_time") < 20000)
        {
            //轨迹技能，需要计算轨迹飞行时间
            var distance = Math.abs(actor.getCurPosition().x - target.getCurPosition().x);
            var locustime = distance / ls * 1000;
            rtn = configskill.getValByKey("dam_time") + locustime - 10000;
        }
        if (configskill.getValByKey("dam_time") > 20000)
        {
            //无法打断的技能
            rtn = configskill.getValByKey("dam_time") - 20000;
        }
        return rtn;
    },

    /**
     * 打断施法者的施法
     * @param bm
     * @param caster
     * @param timepoint
     * @param act
     */
    breakCast: function(bm, caster, timepoint, act) {
        var rtn = null;
        var alltarget = bm.attackGroup.concat(bm.defenceGroup);
        var bmg = BattleManager.shared();
        if (bmg.groundGrounp && bmg.groundGrounp.length > 0)
        {
            alltarget = alltarget.concat(bmg.groundGrounp);
        }

        if (act != null)
        {
            //当被打断单位正在蓄力时，不播放受击动作（由伤害带来的打断）
            if (caster.skillcatagroy == SKILLCATAGORY_LAST)
            {
                act.breakcast = false;
            } else
            {
                act.breakcast = true;
            }
        } else
        {
            //如果是buff带来的打断，需要清除动作
            if (caster.inSkillPowerStatus)
            {
                caster.resetSkillGrow();
            }
            if (caster.inSkillGuildStatus)
            {
                caster.resetSkillGuild();
            }
        }

        //蓄力状态受击（非buff影响 act!=null），直接发招且进入受击硬直，非蓄力状态打断施法者想法
        if (caster.inSkillPowerStatus && act != null)
        {
            caster.skillcatagroyMaxTo = timepoint;
        } else
        {
            caster.removeIdea();
        }


        if (caster.movingToTarget)
        {
            caster.stopMove();
        }

        //遍历所有单位，查找单位身上该施法者的技能效果，如果尚未产生则打断产生
        for (var i = 0; i < alltarget.length; i++)
        {
            var target = alltarget[i];


            // -2 是因为需要判断是否有持续效果的技能 -1:hpresumefromAction, -2mpresumefromAction
            for (var j = -2; j < target.actions.length; j++)
            {

                var action = null;
                if (j >= 0 && j < target.actions.length)
                {
                    action = target.actions[j];
                } else if (j == -1)
                {
                    action = target.hpresumefromAction;
                } else if (j == - 2)
                {
                    action = target.mpresumefromAction;
                }

                if (action == null)
                {
                    continue;
                }

                //如果该动作是由施法者产生
                if (action.actor == caster)
                {
                    var skill = action.skill;
                    //该类型技能无法打断 20000+延时时间
                    if (skill.config.getValByKey("dam_time") >= 20000)
                    {
                        continue;
                    }

                    //特殊：香磷的恢复技能无法打断
                    if (skill.config.id == 20355)
                    {
                        continue;
                    }

                    //特殊：飞段复活技能无法打断
                    if (skill.config.id == 20326)
                    {
                        continue;
                    }

                    // J247(c): Konoha Senpuu (Rock Lee) 20072/30072 không thể bị ngắt chiêu — choáng/đẩy/gián đoạn không huỷ đòn đã tung
                    if (skill.config.id == 20072 || skill.config.id == 30072)
                    {
                        continue;
                    }

                    var rmthisact = false;
                    for (var k = 0; k < skill.effects.length; k++)
                    {
                        var effect = skill.effects[k];
                        //如果尚未产生效果才打断
                        if (effect.startCountPoint && !effect.doEffStarted)
                        {
                            //
                            var timelessed = effect.startCountPoint - timepoint;

                            //如果尚未激活的话，需要判断是否是轨迹技能，是则需要判断飞行道具是否已飞出
                            if (skill.config.getValByKey("dam_time") > 10000 && skill.config.getValByKey("dam_time") < 20000)
                            {
                                //飞行道具,判断道具是否已飞出
                                //计算飞行道具的飞行时间
                                var distance = Math.abs(caster.getCurPosition().x - target.getCurPosition().x);

                                var ls = LOCUSSPEED;

                                var cfgske = Config.skillEffect[skill.config.id];
                                if (cfgske)
                                {
                                    ls = cfgske.fly_speed;
                                }

                                var flyingtime = distance / ls * 1000;

                                //如果当前时间点 比 影响时间点去掉飞行时间的点（开始飞行时间点）靠前，说明尚未飞行，则打断
                                if (timepoint < (effect.startCountPoint - flyingtime))
                                {
                                    if (j > 0 && j < target.actions.length && j >= 0)
                                    {
                                        rmthisact = true;
                                    } else if (j == -1)
                                    {
                                        target.hpresume = 0;
                                        target.hpresumeLast = 0;
                                        target.hpresumeSplit = 0;
                                        target.hpresumeCD = 0;
                                        target.hpresumefromAction = null;
                                    } else if (j == -2)
                                    {
                                        target.mpresume = 0;
                                        target.mpresumeLast = 0;
                                        target.mpresumefromAction = null;
                                        target.mpresumeSplit = 0;
                                        target.mpresumeCD = 0;
                                    }
                                    EventDispatcher.shared().dispatchEvent(BattleEvent.onBreakCast, timepoint, caster);

                                    if (bmg.replaydata)
                                    {
                                        bmg.replaydata.pushAction(timepoint, BattleEvent.onBreakCast, [timepoint, caster]);
                                    }
                                    rtn = skill;
                                }
                            } else
                            {
                                //非飞行道具，打断
                                if (j >= 0)
                                {
                                    rmthisact = true;
                                } else if (j == -1)
                                {
                                    target.hpresume = 0;
                                    target.hpresumeLast = 0;
                                    target.hpresumeSplit = 0;
                                    target.hpresumeCD = 0;
                                    target.hpresumefromAction = null;
                                } else if (j == -2)
                                {
                                    target.mpresume = 0;
                                    target.mpresumeLast = 0;
                                    target.mpresumefromAction = null;
                                    target.mpresumeSplit = 0;
                                    target.mpresumeCD = 0;
                                }
                                EventDispatcher.shared().dispatchEvent(BattleEvent.onBreakCast, timepoint, caster);

                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onBreakCast, [timepoint, caster]);
                                }

                                rtn = skill;
                                if (action.isCopyAction || action.isCloneAction)
                                {
                                    rtn = null;
                                }
                            }
                        } else
                        {
                            //如果已产生效果，则需要判断技能是否是读条技能，是则打断
                            if (skill.config.getValByKey("category") == SKILLCATAGORY_GUIDE)
                            {
                                EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, timepoint, target, skill);

                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffEnd, [timepoint, target, skill]);
                                }

                                if (j < target.actions.length && j >= 0)
                                {
                                    rmthisact = true;
                                } else if (j == -1)
                                {
                                    target.hpresume = 0;
                                    target.hpresumeLast = 0;
                                    target.hpresumeSplit = 0;
                                    target.hpresumeCD = 0;
                                    target.hpresumefromAction = null;
                                } else if (j == -2)
                                {
                                    target.mpresume = 0;
                                    target.mpresumeLast = 0;
                                    target.mpresumefromAction = null;
                                    target.mpresumeSplit = 0;
                                    target.mpresumeCD = 0;
                                }

                                EventDispatcher.shared().dispatchEvent(BattleEvent.onBreakCast, timepoint, caster);

                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onBreakCast, [timepoint, caster]);
                                }

                                EventDispatcher.shared().dispatchEvent(BattleEvent.onSkillGuildEnd, timepoint, caster, action);

                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onSkillGuildEnd, [timepoint, caster, action]);
                                }

                                caster.inSkillGuildStatus = false;
                                caster.skillguildTo = 0;
                            }

                        }
                    }

                    if (rmthisact)
                    {
                        target.actions.splice(j, 1);
                        j--;
                        if (bmg && bmg.openlog)
                        {
                            cc.log("[" + timepoint + "]" + caster.hero.config.name + "的技能[" + skill.config.name + "]被打断了");
                        }
                    }
                }
            }
        }

        return rtn;
    },

    /**
     * 检查是否有物理相关的buff
     * @param actor
     * @param target
     * @param bm
     * @param timepoint
     * @param damage
     * @return -1 物理免疫 0无相关buff  >0 物理免伤或防御增长
     */
    physicBuffCounter: function(actor, target, bm, timepoint, damage) {
        var rtn = 0;
        var needsp = true;
        if (target.actions.length == 0)
        {
            return 0;
        }
        var iswudi = false;
        var isimmunity = false;
        var allxishou = false;

        var changeEff = [];     //需要变更数值的buff,在确定没有无敌的情况下最终一起计算
        var changeEffVal = [];

        var hasBufflimit = target.hasBuffLimit();

        for (var i = 0; i < target.actions.length; i++)
        {
            var ac = target.actions[i];
            var sk = ac.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];

                if (!ske.isactive)
                {
                    continue;
                }

                if (ske.buffStatus == SKILLEFFECT_DAMAGEIMMUNITY || ske.buffStatus == SKILLEFFECT_DISSAPEAR)
                {
                    iswudi = true;
                    ske.immunityType = 3;
                    isimmunity = true;
                    break;
                }


                if (ske.buffStatus == SKILLEFFECT_PHYSICDAMAGEABSORB && ske.buffEffVal2 == 1 && ske.buffEffVal == 1)
                {
                    isimmunity = true;
                    ske.immunityType = 1;
                    break;
                }

                //没有物理免疫的情况下计算其他buff
                if (!isimmunity && !hasBufflimit)
                {
                    //物防buff 或 物免伤buff
                    if (ske.buffStatus == SKILLEFFECT_PHYSICDAMAGEABSORB)
                    {
                        var num;
                        if (ske.buffEffVal2 == 0)
                        {
                            num = ske.buffEffVal;
                            needsp = true;
                        } else
                        {
                            num = ske.buffEffVal * damage;
                            needsp = false;
                        }
                        var dm = sk.config.getValByKey("dam_times");
                        rtn += (num / (dm == 0 ? 1 : dm));

                        if (num > 0)
                        {
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 5);

                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 5]);
                            }
                        }
                    }

                    if (ske.buffStatus == SKILLEFFECT_DAMAGESHEILD)
                    {
                        EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 4);
                        var bmg = BattleManager.shared();
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 4]);
                        }

                        //如果是伤害吸收，则需要减掉盾的hp
                        if (damage < ske.buffEffVal)
                        {
                            //如果盾的血大于伤害，则返回全部吸收
                            rtn = damage;
                            changeEff.push(ske);
                            changeEffVal.push(ske.buffEffVal - damage);
                            allxishou = true;
                            break;
                        } else
                        {
                            //如果盾的血量无法支持全部吸收，则减掉当前盾的免伤
                            rtn += ske.buffEffVal;

                            //伤害仅剩下去掉免伤的部分
                            damage -= ske.buffEffVal;

                            changeEff.push(ske);
                            changeEffVal.push(0);
                        }

                    }
                }
            }
        }

        rtn = Math.ceil(rtn);

        if (isimmunity)
        {
            rtn = -1;
            if (iswudi)
            {
                rtn = -2;
            }
        } else
        {
            //如果没有免疫buff，则改变buff状态值
            for (var i = 0; i < changeEff.length; i++)
            {
                changeEff[i].buffEffVal = changeEffVal[i];

                //如果伤害吸收已失效，则删除之
                if (changeEff[i].buffEffVal == 0)
                {
                    changeEff[i].removePoint = timepoint;
                }
            }
            //            if(rtn<0){
            //                //防御已被减成负数
            //                rtn = 0;
            //            }
        }


        if (allxishou)
        {
            target.allxishou = true;
        }

        return { v: rtn, n: needsp };
    },

    /**
     * 检查是否有魔法相关buff
     * @param actor
     * @param target
     * @param bm
     * @param timepoint
     * @param damage
     * @return -1 魔法免疫 0无相关buff  >0 魔法免伤或魔防增长
     */
    // J414: mã chữ nổi khi đòn khống chế bị chặn. Không cờ cc_immune ⇒ 2 (cũ). Có cờ ⇒ 21 (MIỄN KHỐNG CHẾ) đúng 1 lần/trận, sau đó 22 (không hiện).
    ccFx: function(target, timepoint) {
        if (!target.hasCcImmune()) return 2;
        if (target.__ccFxT === timepoint) return target.__ccFxV;
        target.__ccFxT = timepoint;
        target.__ccFxV = target.__ccTele ? 22 : 21;
        target.__ccTele = true;
        return target.__ccFxV;
    },

    magicBuffCounter: function(actor, target, bm, timepoint, damage) {
        if (target.actions.length == 0)
        {
            return 0;
        }

        if (actor == target)
        {
            //对自己发的技能不魔免
            return 0;
        }

        var rtn = 0;
        var needsp = true;
        var iswudi = false;
        var isimmunity = false;
        var allxishou = false;

        var changeEff = [];     //需要变更数值的buff,在确定没有无敌的情况下最终一起计算
        var changeEffVal = [];

        var hasBufflimit = target.hasBuffLimit();

        for (var i = 0; i < target.actions.length; i++)
        {
            var ac = target.actions[i];
            var sk = ac.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];

                if (!ske.isactive)
                {
                    continue;
                }

                if (ske.buffStatus == SKILLEFFECT_DAMAGEIMMUNITY || ske.buffStatus == SKILLEFFECT_DISSAPEAR)
                {
                    isimmunity = true;
                    ske.immunityType = 3;
                    iswudi = true;
                    break;
                }

                if (ske.buffStatus == SKILLEFFECT_MAGICDAMAGEABSORB && ske.buffEffVal2 == 1 && ske.buffEffVal == 1)
                {
                    isimmunity = true;
                    ske.immunityType = 2;
                    break;
                }

                //没有伤害免疫的情况下计算其他buff
                if (!isimmunity && !hasBufflimit)
                {
                    //法防buff 或 法免伤buff
                    if (ske.buffStatus == SKILLEFFECT_MAGICDAMAGEABSORB)
                    {
                        var num;
                        if (ske.buffEffVal2 == 0)
                        {
                            num = ske.buffEffVal;
                            needsp = true;
                        } else
                        {
                            num = ske.buffEffVal * damage;
                            needsp = false;
                        }

                        var dm = sk.config.getValByKey("dam_times");
                        rtn += (num / (dm == 0 ? 1 : dm));

                        if (rtn > 0)
                        {
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 5);
                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 5]);
                            }
                        }
                    }

                    if (ske.buffStatus == SKILLEFFECT_DAMAGESHEILD)
                    {
                        EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, target, 4);

                        var bmg = BattleManager.shared();
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, target, 4]);
                        }

                        //如果是伤害吸收，则需要减掉盾的hp
                        if (damage < ske.buffEffVal)
                        {
                            //如果盾的血大于伤害，则返回全部吸收
                            rtn = damage;
                            changeEff.push(ske);
                            changeEffVal.push(ske.buffEffVal - damage);
                            allxishou = true;
                            break;
                        } else
                        {
                            //如果盾的血量无法支持全部吸收，则减掉当前盾的免伤
                            rtn += ske.buffEffVal;

                            //伤害仅剩下去掉免伤的部分
                            damage -= ske.buffEffVal;

                            changeEff.push(ske);
                            changeEffVal.push(0);
                        }

                    }
                }
            }
        }

        rtn = Math.ceil(rtn);

        if (isimmunity)
        {
            rtn = -1;
            if (iswudi)
            {
                rtn = -2;
            }
        } else
        {
            //如果没有免疫buff，则改变buff状态值
            for (var i = 0; i < changeEff.length; i++)
            {
                changeEff[i].buffEffVal = changeEffVal[i];
                //如果伤害吸收已失效，则删除之
                if (changeEff[i].buffEffVal == 0)
                {
                    changeEff[i].removePoint = timepoint;
                }
            }
            //            if(rtn<0){
            //                //防御已被减成负数
            //                rtn = 0;
            //            }
        }

        if (allxishou)
        {
            target.allxishou = true;
        }

        return { v: rtn, n: needsp };
    },

    /**
     * 判断暴击
     * @param actor
     * @param rate
     * @returns {boolean}
     */
    canCrit: function(actor, rate, isPhyisc) {
        var rdn = actor.getRdn(100);
        if (isPhyisc)
        {
            rate += actor.hasPhysicCrit() * 100;
        } else
        {
            rate += actor.hasMagicCrit() * 100;
        }
        if (rdn < rate)
        {
            return true;
        }
        return false;
    },

    /**
     * 恢复buff带来的影响
     * @param target
     * @param ske
     * @param timepoint
     * @param skill
     */
    resumeBuff: function(target, ske, timepoint, skill) {

        var bs = ske.buffStatus;
        //最大血量buff
        if (bs == SKILLEFFECT_MAXHP || bs == SKILLEFFECT_MAXHP_EX)
        {
            if (ske.buffEffVal2 == 0)
            {
                target.setMaxHp(target.getMaxHp() - ske.buffEffVal);
                target.setHp(Math.max(target.getHp() - ske.buffEffVal, 1));
            } else
            {
                target.setMaxHp(target.getMaxHp() / (1 + ske.buffEffVal));
                target.setHp(Math.max(target.getHp() / (1 + ske.buffEffVal), 1));
            }
        }

        //法攻
        else if (bs == SKILLEFFECT_MAGICDMGUP)
        {
            if (ske.buffEffVal2 == 0)
            {
                target.magicDmg -= ske.buffEffVal;
            } else
            {
                var toles = (1 + ske.buffEffVal);
                if (toles == 0)
                {
                    target.magicDmg = target.hero.magicDmg;
                } else
                {
                    target.magicDmg /= (1 + ske.buffEffVal);
                }
            }
        }

        //法防
        else if (bs == SKILLEFFECT_MAGICDEFUP)
        {
            if (ske.buffEffVal2 == 0)
            {
                target.magicDef -= ske.buffEffVal;
            } else
            {
                var toles = (1 + ske.buffEffVal);
                if (toles == 0)
                {
                    target.magicDef = target.hero.magicDef;
                } else
                {
                    target.magicDef /= (1 + ske.buffEffVal);
                }
            }
        }

        //物攻
        else if (bs == SKILLEFFECT_PHYSICDMGUP)
        {
            if (ske.buffEffVal2 == 0)
            {
                target.physicDmg -= ske.buffEffVal;
            } else
            {
                var toles = (1 + ske.buffEffVal);
                if (toles == 0)
                {
                    target.physicDmg = target.hero.physicDmg;
                } else
                {
                    target.physicDmg /= (1 + ske.buffEffVal);
                }
            }
        }

        //物防
        else if (bs == SKILLEFFECT_PHYSICDEFUP)
        {
            if (ske.buffEffVal2 == 0)
            {
                target.physicDef -= ske.buffEffVal;
            } else
            {
                var toles = (1 + ske.buffEffVal);
                if (toles == 0)
                {
                    target.physicDef = target.hero.physicDef;
                } else
                {
                    target.physicDef /= toles;
                }
            }
        }

        //攻击速度
        else if (bs == SKILLEFFECT_ATTACKSPEEDUP)
        {
            var oldspeed = target.attackSpeed;
            if (ske.buffEffVal2 == 0)
            {
                target.attackSpeed -= ske.buffEffVal;
            } else
            {
                target.attackSpeed = target.attackSpeed / (1 + ske.buffEffVal);
            }

            //攻击速度改变，需要重新计算冷却时间
            if (target.roundCoolDown > 0)
            {
                var rc = target.roundCoolDown;
                var newrc = Math.floor(rc * (oldspeed / target.attackSpeed));
                target.roundCoolDown = newrc;
            }
        }

        //不死
        else if (bs == SKILLEFFECT_UNDEAD)
        {
            //被动技能，无需处理
        }


        //恢复buff限制
        else if (bs == SKILLEFFECT_BUFFLIMIT)
        {
            var acts = target.actions;
            for (var i = 0; i < acts.length; i++)
            {
                var ssssk = acts[i].skill;
                for (var j = 1; j <= 3; j++)
                {
                    var theske = ssssk.effects[j - 1];
                    if (!theske.isactive && theske.limited)
                    {
                        theske.isactive = true;
                        delete theske.limited;
                        if (theske.maxhpresume && theske.maxhpresume > 0)
                        {
                            target.setMaxHp(target.getMaxHp() + theske.maxhpresume);
                            target.setHp(target.getHp() + theske.maxhpresume);
                        }
                        if (theske.pdmgresume && theske.pdmgresume > 0)
                        {
                            stat_add(target, "physicDmg", theske.pdmgresume);
                        }
                        if (theske.pdefresume && theske.pdefresume > 0)
                        {
                            stat_add(target, "physicDef", theske.pdefresume);
                        }
                        if (theske.mdmgresume && theske.mdmgresume > 0)
                        {
                            stat_add(target, "magicDmg", theske.mdmgresume);
                        }
                        if (theske.mdefresume && theske.mdefresume > 0)
                        {
                            stat_add(target, "magicDef", theske.mdefresume);
                        }
                        if (theske.atkspresume && theske.atkspresume > 0)
                        {
                            target.attackSpeed += theske.atkspresume;
                        }
                    }
                }
            }
        }

        //广播buff消失(如果时间不等则表示是buff非一次性效果)
        if (ske.startCountPoint < ske.removePoint)
        {
            var bmg = BattleManager.shared();
            //特殊处理，如果是20324的技能，则换成20325广播
            if (skill.config.id == 20324)
            {
                var skillclone = skill.clone();
                skillclone.config = Config.skill[20325];
                skillclone.id = 20325;
                EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, timepoint, target, skillclone);

                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffEnd, [timepoint, target, skillclone]);
                }

            } else
            {

                //检查target身上是否有另一个同id的技能buff，有则不广播失效事件
                var hassamebuff = target.hasSameBuff(skill);

                if (!hassamebuff)
                {
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, timepoint, target, skill);
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffEnd, [timepoint, target, skill]);
                    }
                } else
                {
                    if (bmg && bmg.openlog)
                    {
                        cc.log("buffID:" + skill.config.id + "buff已过期，但因有相同buff存在而不广播");
                    }
                }
            }

            //如果是魅惑类型的buff,则需要清空单位想法
            if (bs == SKILLEFFECT_CHARM)
            {
                target.removeIdea();
            }

            if (bmg && bmg.openlog)
            {
                cc.log("[" + timepoint + "] >>【" + target.hero.config.name + "(id:" + target.id + ")】受到的BUFF技能 == " + skill.config.name + " == 已过期（自然）");
            }
        }

    },

    /**
     * 移除消失的buff
     * @param unit
     */
    removeDissapearBuff: function(unit) {
        var acts = unit.actions;
        if (acts.length == 0)
        {
            return;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            var isthisact = false;
            var ske = null;
            for (var j = 0; j < sk.effects.length; j++)
            {
                ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_DISSAPEAR)
                {
                    isthisact = true;
                    break;
                }
            }

            if (isthisact)
            {
                unit.actions.splice(i, 1);
                break;
            }
        }
    },


    undeadActive: function(actor, timepoint) {
        var udske = actor.hasUnDead();
        if (udske != null)
        {
            if (udske.removePoint >= _timemax_)
            {
                //如果有不死buff,则将buff移除时间设置制不死buff结束时间，并在移除时杀死目标
                var topos = udske.buffEffVal2 + timepoint;
                udske.removePoint = topos;

                var bmg = BattleManager.shared();
                if (bmg && bmg.openlog)
                {
                    cc.log(actor.hero.config.name + "触发了不死，持续到" + topos);
                }

                //设置该buff的其他到期时间
                for (var i = 0; i < actor.actions.length; i++)
                {
                    var act = actor.actions[i];
                    var sk = act.skill;
                    var isudsk = false;
                    for (var j = 0; j < sk.effects.length; j++)
                    {
                        var ske = sk.effects[j];
                        if (ske.isactive && ske.buffStatus == SKILLEFFECT_UNDEAD)
                        {
                            isudsk = true;
                            break;
                        }
                    }

                    if (isudsk)
                    {
                        if (sk.effects[0].isactive)
                        {
                            sk.effects[0].removePoint = topos;
                        }
                        if (sk.effects[1].isactive)
                        {
                            sk.effects[1].removePoint = topos;
                        }
                        if (sk.effects[2].isactive)
                        {
                            sk.effects[2].removePoint = topos;
                        }
                    }
                }



                //20325 抛此buffid用于表现
                var playsk = new Skill(Config.skill[20325]);
                EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffStart, timepoint, actor, playsk);

                var bmg = BattleManager.shared();
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffStart, [timepoint, actor, playsk]);
                }
            }
            actor.setHp(8);
            actor.alreadyDead = false;
        }
    }
});

var actionGeneraterInstance = null;

BattleActionGenerater.instance = function() {

    if (!actionGeneraterInstance)
    {
        actionGeneraterInstance = new BattleActionGenerater();
    }
    return actionGeneraterInstance;
}

BattleActionGenerater.destroyInstance = function() {

    delete actionGeneraterInstance;
    actionGeneraterInstance = null;
};


