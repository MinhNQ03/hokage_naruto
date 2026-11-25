/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-19
 * Time: 下午1:16
 */


var _battle_AI_shared = null;

var pixMistake = 12;

var CROWDDISTANCE = 25;

var ROUNDCOOLDOWNTIME = 24000;

var BattleAI = cc.Class.extend({

    autoCastManual: false,
    counter: 0,

    /**
     * 一些用来优化算法的缓存属性
     */


    init: function() {
    },




    /**
     * 为战斗单位生成一个想法
     * @param battleModel
     * @param unit
     * @param mature
     */
    getIdea: function(battleModel, unit, mature) {
        var idea = new BattleIdea();

        //获取可以施法，且优先级最高的技能
        var sk = null;
        var sks = unit.hero.getSkills();
        var accord = [];

        for (var i = 0; i < sks.length; i++)
        {
            //判断该技能能否满足施法条件
            sk = sks[i];

            if (sk.getLevel() == 0 || sk.status > 0)
            {
                continue;
            }

            //被动技能无法施法
            if (sk.config.getValByKey("type") == SKILLTYPE_PASSIVE)
            {
                continue;
            }


            //是否开场技能
            if (sk.config.getValByKey("type") == SKILLTYPE_ONSTART && unit.getRound() == 0)
            {
                accord.push(sks[i]);
            }

            //冷却技能：起始回合和冷却判断
            if ((sk.config.getValByKey("type") == SKILLTYPE_COOLDOWN || sk.config.getValByKey("type") == SKILLTYPE_CDRANDOMLINK || sk.config.getValByKey("type") == SKILLTYPE_SKILLLINK) && sk.config.getValByKey("start_rnd") <= unit.getRound() && sk.cooldown == 0)
            {
                accord.push(sks[i]);
            }

            //主动技能：判断是否自动施法主动技能,且能量满的情况
            if ((mature || unit.isMonster) && sk.config.getValByKey("type") == SKILLTYPE_DRIVING && unit.getPower() == unit.getMaxPower())
            {
                accord.push(sks[i]);
            }
        }


        if (accord.length === 0) return null;


        //特殊判断角色 10110 的 20114 技能（如果敌方无死亡对象则无法使用）
        if (unit.hero.config.id == 10110)
        {
            var hasDeadEm = false;
            var eg = unit.getEnemies(battleModel, false, true);
            for (var i = 0; i < eg.length; i++)
            {
                if (eg[i].getHp() <= 0)
                {
                    hasDeadEm = true;
                    break;
                }
            }
            if (!hasDeadEm)
            {
                for (var i = 0; i < accord.length; i++)
                {
                    if (accord[i].config.id == 20114)
                    {
                        accord.splice(i, 1);
                        break;
                    }
                }
            }
        }


        //特殊判断角色 三代 10410 的 20412 技能（如果友方队伍有15281的队友则无法释放）
        if (unit.hero.config.id == 10410)
        {
            var hasmonkey = false;
            var fg = unit.getFriends(battleModel);
            for (var i = 0; i < fg.length; i++)
            {
                if (fg[i].hero.config.id == 15281 && fg[i].getHp() > 0)
                {
                    hasmonkey = true;
                    break;
                }
            }
            if (hasmonkey)
            {
                for (var i = 0; i < accord.length; i++)
                {
                    if (accord[i].config.id == 20412)
                    {
                        accord.splice(i, 1);
                        break;
                    }
                }
            }
        }

        accord.sort(function(a, b) {
            return a.config.getValByKey("priority") - b.config.getValByKey("priority");
        });

        var findskill = null;
        if (unit.isUnitInSilent())
        {
            //在沉默状态,仅能使用20000以下id的技能
            while (accord.length > 0 && findskill == null)
            {
                if (accord[0].config.id < 20000)
                {
                    findskill = accord[0];
                } else
                {
                    accord.splice(0, 1);
                }
            }
        } else
        {
            findskill = accord[0];
        }

        if (!findskill)
        {
            return null;
        }

        idea.skill = findskill;

        if (idea.skill.config.getValByKey("type") == SKILLTYPE_CDRANDOMLINK)
        {
            //如果是随机链接技能，则将技能换成随机技能
            var arr = new Array();
            if (idea.skill.config.getValByKey("var_1_effect") > 0)
            {
                arr.push(idea.skill.config.getValByKey("var_1_effect"));
            }
            if (idea.skill.config.getValByKey("var_2_effect") > 0)
            {
                arr.push(idea.skill.config.getValByKey("var_2_effect"));
            }
            if (idea.skill.config.getValByKey("var_3_effect") > 0)
            {
                arr.push(idea.skill.config.getValByKey("var_3_effect"));
            }

            var rdn = unit.getRdn(arr.length);
            var newsk = new Skill(Config.skill[arr[rdn]]);
            newsk.setLevel(idea.skill.getLevel());
            newsk.status = 0;
            newsk.sourceskill = idea.skill;
            idea.skill = newsk;
        }

        //三代雷影特殊处理：当有buff 20503 时，替换 10500->10501 20501->20505（冷却也需要特殊处理）
        // J395 (A3): thêm Ippon Nukite+ 30501 (thức tỉnh) -> 30505 — bản gốc chỉ đổi 20501 nên Raikage thức tỉnh mất Hắc Lôi
        if (unit.hero.config.id == 10500 && (findskill.config.id == 10500 || findskill.config.id == 20501 || findskill.config.id == 30501))
        {
            if (unit.hasBuffById(20503))
            {
                //替换技能
                if (findskill.config.id == 10500)
                {
                    idea.skill = unit.findSkillByConfigId(10501);
                    idea.skill.sourceskill = findskill;
                }
                if (findskill.config.id == 20501)
                {
                    idea.skill = unit.findSkillByConfigId(20505);
                    idea.skill.sourceskill = findskill;
                }
                if (findskill.config.id == 30501 && unit.findSkillByConfigId(30505))
                {
                    idea.skill = unit.findSkillByConfigId(30505);
                    idea.skill.sourceskill = findskill;
                }
            }
        }

        var tobj = this.getTargets(battleModel, unit, idea.skill);

        idea.target = tobj.t;
        idea.appendTargets = tobj.ta;


        return idea;
    },

    /**
     * 寻找匹配的目标
     * @param battleModel
     * @param unit
     * @param skill
     */
    getTargets: function(battleModel, unit, skill) {
        //寻找目标
        var target = null;
        var targetAppend = [];
        switch (skill.config.getValByKey("arng"))
        {
            case SKILLARNG_SINGLE:
                //单体伤害技能
                target = unit.nearlyEnemy(battleModel, false, false);
                break;
            case SKILLARNG_RANDOM:
                var group = this.getRandomEnemy(battleModel, unit, 1, false);
                if (group.length > 0)
                {
                    target = group[0];
                } else
                {
                    target = null;
                }
                break;
            case SKILLARNG_AREALOCK:
                //单目标区域
                var ntarget = unit.nearlyEnemy(battleModel, false, false);
                if (ntarget == null)
                {
                    ntarget = unit.getEnemies(battleModel, false, false)[0];
                }
                if (!ntarget) { target = null; break; } // J421: phe kia đã chết hết (thua ở tầng tháp cao) ⇒ undefined.getCurPosition làm chết vòng khung
                var groundUnit = new BattleUnit(unit.hero, 999999, 0, true);
                groundUnit.id = -1;
                groundUnit.setCurPosition(cc.p(ntarget.getCurPosition().x, ntarget.getCurPosition().y));

                target = groundUnit;
                groundUnit.followUnit = ntarget;
                break;
            case SKILLARNG_LINEAREA:
                //直线区域
                //                targetAppend = this.findEnemyLineTargets(battleModel,unit,idea.skill,false);
                //                target = targetAppend[0];
                //                targetAppend.splice(0,1);
                var ntarget = unit.nearlyEnemy(battleModel, false, false);
                if (ntarget == null)
                {
                    ntarget = unit.getEnemies(battleModel, false, false)[0];
                }
                if (!ntarget) { target = null; break; } // J421: phe kia đã chết hết (thua ở tầng tháp cao) ⇒ undefined.getCurPosition làm chết vòng khung
                var groundUnit = new BattleUnit(unit.hero, 999999, 0, true);
                groundUnit.id = -1;
                groundUnit.setCurPosition(cc.p(unit.getCurPosition().x + (ntarget.getCurPosition().x > unit.getCurPosition().x ? 1 : -1) * skill.config.getValByKey("target_point"), 112));
                target = groundUnit;
                break;
            case SKILLARNG_MUTIRANDOMLOCK:
                targetAppend = this.getRandomEnemy(battleModel, unit, skill.config.getValByKey("lauch_num"), false);

                //特殊处理：影缝20201技能需要剔除魔免目标
                if (skill.config.id == 20201)
                {
                    for (var i = 0; i < targetAppend.length; i++)
                    {
                        var u = targetAppend[i];
                        if (u.hasMagicImmunity() || u.hasImmunity())
                        {
                            targetAppend.splice(i, 1);
                            i--;
                        }
                    }
                }

                if (targetAppend.length > 0)
                {
                    target = targetAppend[0];
                    targetAppend.splice(0, 1);
                } else
                {
                    target = null;
                    targetAppend = [];
                }
                break;
            case SKILLARNG_AREAUNLOCK:
                /* 选择最近的目标，并锁定其所在位置 */
                var ntarget = unit.nearlyEnemy(battleModel, false, false);
                if (ntarget == null)
                {
                    ntarget = unit.getEnemies(battleModel, false, false)[0];
                }
                if (!ntarget) { target = null; break; } // J421: phe kia đã chết hết (thua ở tầng tháp cao) ⇒ undefined.getCurPosition làm chết vòng khung
                var groundUnit = new BattleUnit(unit.hero, 999999, 0, true);
                groundUnit.id = -1;
                groundUnit.setCurPosition(cc.p(ntarget.getCurPosition().x, ntarget.getCurPosition().y));
                groundUnit.target = ntarget;
                groundUnit.arngtype = SKILLARNG_AREAUNLOCK;
                target = groundUnit;
                break;
            case SKILLARNG_MUTIRANDOMUNLOCK:
                //暂时无此类型
                break;
            case SKILLARNG_JUMP:
                target = unit.nearlyEnemy(battleModel, false, false);
                break;
            case SKILLARNG_ALLENEMY:
                var isatkgroup = this.isAgUnit(battleModel, unit);
                var groundUnit = new BattleUnit(unit.hero, 999999, 0, true);
                groundUnit.id = -1;
                groundUnit.setCurPosition(isatkgroup ?
                    cc.p(1280, 112) :
                    cc.p(640, 112)
                );
                target = groundUnit;
                targetAppend = unit.getAliveEnemy(battleModel, false, false).slice(0);

                groundUnit.targetAppend = targetAppend
                break;
            case SKILLARNG_ALLFRIEND:
                target = unit;
                targetAppend = unit.getAliveFriends(battleModel).slice(0);
                this.removeUnit(targetAppend, target);
                break;
            case SKILLARNG_RANDOMFRIEND:
                //特殊处理，冷静思考（20202）不能使用到召唤目标上
                if (skill.config.id == 20202)
                {
                    var fg = unit.getAliveFriends(battleModel).slice(0);
                    var rtn = [];
                    while (rtn.length < 1 && fg.length > 0)
                    {
                        var rdn = unit.getRdn(fg.length);
                        if (fg[rdn].getHp() > 0 && !fg[rdn].hasDissapear() && !fg[rdn].calledUnit)
                        {
                            rtn.push(fg[rdn]);
                        }
                        fg.splice(rdn, 1);
                    }
                    if (rtn.length > 0)
                    {
                        target = rtn[0];
                    } else
                    {
                        target = null;
                    }
                } else
                {
                    var group = this.getRandomFriend(battleModel, unit, 1, false);
                    if (group.length > 0)
                    {
                        target = group[0];
                    } else
                    {
                        target = null;
                    }
                }
                break;
            case SKILLARNG_MUTIRANDOMFRIEND:
                targetAppend = this.getRandomFriend(battleModel, unit, skill.config.getValByKey("lauch_num"), false);
                if (targetAppend.length > 0)
                {
                    target = targetAppend[0];
                    targetAppend.splice(0, 1);
                } else
                {
                    target = null;
                    targetAppend = [];
                }
                break;
            case SKILLARNG_SELF:
                target = unit;
                break;
            case SKILLARNG_FRONTFRIEND:
                var en = unit.nearlyEnemy(battleModel, false, true);
                var fr = null;
                if (en != null)
                {
                    fr = en.nearlyEnemy(battleModel, false, true);
                }
                target = fr;
                break;
            case SKILLARNG_MUTIRANDOMLOCKRPEAT:
                //                targetAppend = this.getRandomEnemyRepeat(battleModel,unit,idea.skill.config.getValByKey("lauch_num"),false);
                //                if(targetAppend.length>0){
                var isatkgroup = this.isAgUnit(battleModel, unit);
                var groundUnit = new BattleUnit(unit.hero, 999999, 0, true);
                groundUnit.id = -1;
                groundUnit.setCurPosition(isatkgroup ?
                    cc.p(-BATTLE_POSITION.x + WINSIZE.width / 4 * 3, 112) :
                    cc.p(-BATTLE_POSITION.x + WINSIZE.width / 4, 112)
                );
                target = groundUnit;
                //                }else{
                //                    target = null;
                //                    targetAppend = [];
                //                }
                break;
            case SKILLARNG_GROUNDAREA:
                var ntarget = unit.nearlyEnemy(battleModel, false, false);
                if (ntarget == null)
                {
                    ntarget = unit.getEnemies(battleModel, false, false)[0];
                }
                if (!ntarget) { target = null; break; } // J421: phe kia đã chết hết (thua ở tầng tháp cao) ⇒ undefined.getCurPosition làm chết vòng khung
                var groundUnit = new BattleUnit(unit.hero, 999999, 0, true);

                groundUnit.id = -1;
                groundUnit.setCurPosition(cc.p(unit.getCurPosition().x + skill.config.getValByKey("target_point") * (ntarget.getCurPosition().x > unit.getCurPosition().x ? 1 : -1), 112));
                target = groundUnit;
                break;
            case SKILLARNG_AREADISTANCE:
                var ntarget = unit.farestEnemy(battleModel, skill);
                if (ntarget == null)
                {
                    ntarget = unit.nearlyEnemy(battleModel, false, false);
                }
                if (ntarget == null)
                {
                    ntarget = unit.getEnemies(battleModel, false, false)[0];
                }
                if (!ntarget) { target = null; break; } // J421: phe kia đã chết hết (thua ở tầng tháp cao) ⇒ undefined.getCurPosition làm chết vòng khung
                var groundUnit = new BattleUnit(unit.hero, 999999, 0, true);
                var dir = (ntarget.getCurPosition().x > unit.getCurPosition().x ? 1 : -1);
                groundUnit.id = -1;
                groundUnit.dir = dir;


                var toadd = skill.config.getValByKey("target_point");
                ////特殊处理：小南 20362（小招）的时候，随机改成20366或20367或20368
                if (skill.config.id == 20362)
                {
                    var clonesk = skill.clone();
                    var rdn = unit.getRdn(100);
                    if (rdn > 0 && rdn <= 33)
                    {
                        clonesk.config = Config.skill[20366];
                    } else if (rdn > 33 && rdn <= 66)
                    {
                        clonesk.config = Config.skill[20367];
                    } else
                    {
                        clonesk.config = Config.skill[20368];
                    }

                    toadd = clonesk.config.getValByKey("target_point");
                }

                ////特殊处理：三代 20413（小招）的时候，随机改成20415，20416，20417
                if (skill.config.id == 20413)
                {
                    var clonesk = skill.clone();
                    var rdn = unit.getRdn(100);
                    if (rdn > 0 && rdn <= 33)
                    {
                        clonesk.config = Config.skill[20415];
                    } else if (rdn > 33 && rdn <= 66)
                    {
                        clonesk.config = Config.skill[20416];
                    } else
                    {
                        clonesk.config = Config.skill[20417];
                    }

                    toadd = clonesk.config.getValByKey("target_point");
                }

                ////特殊处理：博人 11000（小招）的时候，随机改成21008，21009，21010
                if (skill.config.id == 11000)
                {
                    var clonesk = skill.clone();
                    var rdn = unit.getRdn(100);
                    if (rdn > 0 && rdn <= 33)
                    {
                        clonesk.config = Config.skill[21008];
                    } else if (rdn > 33 && rdn <= 66)
                    {
                        clonesk.config = Config.skill[21009];
                    } else
                    {
                        clonesk.config = Config.skill[21010];
                    }

                    toadd = clonesk.config.getValByKey("target_point");
                }

                ////特殊处理：大筒木羽衣 21027（小招）的时候，随机改成21028，21029
                if (skill.config.id == 21027)
                {
                    var clonesk = skill.clone();
                    var rdn = unit.getRdn(100);
                    if (rdn > 0 && rdn <= 50)
                    {
                        clonesk.config = Config.skill[21028];
                    }
                    else
                    {
                        clonesk.config = Config.skill[21029];
                    }

                    toadd = clonesk.config.getValByKey("target_point");
                }

                ////特殊处理：成年勘九郎 21015（小招）的时候，随机改成21016，21017，21018
                if (skill.config.id == 21015)
                {
                    var clonesk = skill.clone();
                    var rdn = unit.getRdn(100);
                    if (rdn > 0 && rdn <= 33)
                    {
                        clonesk.config = Config.skill[21016];
                    } else if (rdn > 33 && rdn <= 66)
                    {
                        clonesk.config = Config.skill[21017];
                    } else
                    {
                        clonesk.config = Config.skill[21018];
                    }

                    toadd = clonesk.config.getValByKey("target_point");
                }

                skill.clonesk = clonesk;
                groundUnit.setCurPosition(ntarget.getCurPosition());
                target = groundUnit;
                break;
            case SKILLARNG_WEAKESTFRIEND:
                target = this.getWeakestFriend(battleModel, unit, false);
                break;
            case SKILLARNG_WEAKESTENEMY:
                target = this.getWeakestEnemy(battleModel, unit, false);
                break;

            case SKILLARNG_ALIES:
                //不包括自己的所有友方
                targetAppend = unit.getAliveFriends(battleModel).slice(0);
                if (targetAppend.length > 0)
                {
                    this.removeUnit(targetAppend, unit);
                }
                if (targetAppend.length > 0)
                {
                    target = targetAppend[0];
                    this.removeUnit(targetAppend, target);
                }
                if (targetAppend.length == 0)
                {
                    targetAppend = null;
                }
                break;
            case SKILLARNG_FARESTENEMY:
                //最远敌方（无视距离）
                target = unit.farestEnemy(battleModel, skill);
                break;
        }

        return { t: target, ta: targetAppend };
    },










    /**
     * 随机获取N个敌方
     * @param bm
     * @param unit
     * @param num
     * @param isfromcharm
     * @param forcechoose
     */
    getRandomEnemy: function(bm, unit, num, isfromcharm, forcechoose) {
        if (forcechoose == undefined)
        {
            forcechoose = false;
        }
        //混乱
        if (!isfromcharm && unit.hasCharmBuffer() && !forcechoose)
        {
            return this.getRandomFriend(bm, unit, num, true);
        }

        var eg = unit.getAliveEnemy(bm, false, forcechoose).slice(0);
        if (num >= eg.length)
        {
            return eg;
        }

        var rtn = [];
        while (rtn.length < num && eg.length > 0)
        {
            var rdn = unit.getRdn(eg.length);
            if (!eg[rdn].hasDissapear())
            {
                rtn.push(eg[rdn]);
            } else {
                eg.splice(rdn, 1);
            }
            eg.splice(rdn, 1);
        }

        return rtn;
    },


    getRandomEnemyRepeat: function(bm, unit, num, isfromcharm, forcechoose) {
        if (forcechoose == undefined)
        {
            forcechoose = false;
        }
        //混乱
        if (!isfromcharm && unit.hasCharmBuffer() && !forcechoose)
        {
            return this.getRandomFriend(bm, unit, num, true);
        }

        var eg = unit.getAliveEnemy(bm, false, forcechoose).slice(0);
        var rtn = [];
        if (eg.length == 0)
        {
            return rtn;
        }

        while (rtn.length < num && eg.length > 0)
        {
            var rdn = unit.getRdn(eg.length);
            if (!eg[rdn].hasDissapear())
            {
                rtn.push(eg[rdn]);
            } else {
                eg.splice(rdn, 1);
            }
        }

        return rtn;
    },

    /**
     * 从队伍中移除单位
     * @param group
     * @param unit
     */
    removeUnit: function(group, unit) {
        for (var i = 0; i < group.length; i++)
        {
            if (group[i] == unit)
            {
                group.splice(i, 1);
                break;
            }
        }
    },


    /**
     * 获取N个随机友方
     * @param bm
     * @param unit
     * @param num
     * @param isfromcharm
     */
    getRandomFriend: function(bm, unit, num, isfromcharm) {
        //        if(!isfromcharm && unit.hasCharmBuffer()){
        //            return this.getRandomEnemy(bm,unit,num,true);
        //        }

        var fg = unit.getAliveFriends(bm).slice(0);
        if (num >= fg.length)
        {
            return fg;
        }

        var rtn = [];
        while (rtn.length < num && fg.length > 0)
        {
            var rdn = unit.getRdn(fg.length);
            if (fg[rdn].getHp() > 0 && !fg[rdn].hasDissapear())
            {
                rtn.push(fg[rdn]);
            }
            fg.splice(rdn, 1);
        }

        return rtn;
    },


    /**
     * 获取目标周围被牵连的目标
     * @param bm
     * @param unit
     * @param sk
     */
    findAround: function(bm, unit, sk) {
        var rtn = [];
        var fg = unit.getAliveFriends(bm);
        var dis = sk.config.getValByKey("target_range");
        for (var i = 0; i < fg.length; i++)
        {
            var frd = fg[i];
            if (frd.hasDissapear())
            {
                continue;
            }
            if (frd == unit)
            {
                continue;
            }
            var rdis = Math.abs(frd.getCurPosition().x - unit.getCurPosition().x);
            if (rdis <= dis)
            {
                rtn.push(frd);
            }
        }
        return rtn;
    },


    /**
     * 寻找直线敌对目标
     * @param bm
     * @param unit
     * @param sk
     * @param isfromcharm
     * @param forcechoose
     */
    findEnemyLineTargets: function(bm, unit, sk, isfromcharm, forcechoose) {
        if (forcechoose == undefined)
        {
            forcechoose = false;
        }

        if (!isfromcharm && unit.hasCharmBuffer() && !forcechoose)
        {
            return this.findFriendLineTargets(bm, unit, sk, true);
        }

        var rtn = [];
        var dis = sk.config.getValByKey("target_point");

        var eg = unit.getAliveEnemy(bm, false, forcechoose);
        for (var i = 0; i < eg.length; i++)
        {
            var em = eg[i];
            var ndis = Math.abs(em.getCurPosition().x - unit.getCurPosition().x);
            if (ndis <= dis)
            {
                rtn.push(em);
            }
        }

        return rtn;
    },


    /**
     * 寻找直线友方目标
     * @param bm
     * @param unit
     * @param sk
     * @param isfromcharm
     */
    findFriendLineTargets: function(bm, unit, sk, isfromcharm) {
        var rtn = [];
        var dis = sk.config.getValByKey("target_range");

        var fg = unit.getAliveFriends(bm);
        for (var i = 0; i < fg.length; i++)
        {
            var frd = fg[i];
            var ndis = Math.abs(frd.getCurPosition().x - unit.getCurPosition().x);
            if (ndis <= dis)
            {
                rtn.push(frd);
            }
        }

        return rtn;
    },


    /**
     * 从某个方向寻找第一个友方
     * @param bm
     * @param unit
     * @param dir   1右  -1左
     */
    findFriendByDirection: function(bm, unit, dir) {
        var fg = unit.getAliveFriends(bm);
        var dis = 9999;
        var rtn = null;
        for (var i = 0; i < fg.length; i++)
        {
            if (fg[i] == unit)
            {
                continue;
            }
            if (dir == 1 && fg[i].getCurPosition().x < unit.getCurPosition().x)
            {
                continue;
            }

            if (dir == -1 && fg[i].getCurPosition().x > unit.getCurPosition().x)
            {
                continue;
            }

            if (fg[i].getCurPosition().x == unit.getCurPosition().x)
            {
                //如果在同一个x位置，则以y轴计算
                if (dir == 1 && fg[i].getCurPosition().y < unit.getCurPosition().y)
                {
                    continue;
                }

                if (dir == -1 && fg[i].getCurPosition().y > unit.getCurPosition().y)
                {
                    continue;
                }
                var thisdis = Math.abs(fg[i].getCurPosition().y - unit.getCurPosition().y);
                if (thisdis < dis)
                {
                    rtn = fg[i];
                    dis = thisdis;
                }
            } else
            {
                var thisdis = Math.abs(fg[i].getCurPosition().x - unit.getCurPosition().x);
                if (thisdis < dis)
                {
                    rtn = fg[i];
                    dis = thisdis;
                }
            }
        }

        return rtn;
    },


    /**
     * 开启/关闭 自动战斗
     * @param isOpen
     */
    autoFight: function(isOpen) {
        this.autoCastManual = isOpen;
    },


    /**
     * 当前自动战斗是否已开启
     * @returns {boolean}
     */
    isAutoFightOpen: function() {
        return this.autoCastManual;
    },


    /**
     * 是否是友方单位
     * @param unit
     * @param target
     * @param bm
     */
    isFriendUnit: function(unit, target, bm) {
        var smt = 0;
        for (var i = 0; i < bm.attackGroup.length; i++)
        {
            var un = bm.attackGroup[i];
            if (unit == un)
            {
                smt++;
            }

            if (target == un)
            {
                smt++;
            }
        }

        if (smt == 2)
        {
            return true;
        } else
        {
            return false;
        }

    },


    /**
     * 获取友方最虚弱目标
     * @param bm
     * @param unit
     * @param isfromcharm
     */
    getWeakestFriend: function(bm, unit, isfromcharm) {
        //        if(!isfromcharm && unit.hasCharmBuffer()){
        //            return this.getWeakestEnemy(bm,unit,true);
        //        }

        var fg = unit.getAliveFriends(bm);
        if (fg.length == 0)
        {
            return null;
        }
        var rtn = null;
        for (var i = 0; i < fg.length; i++)
        {
            if (rtn == null)
            {
                rtn = fg[i];
                continue;
            }

            if (rtn.getHp() / rtn.getMaxHp() > fg[i].getHp() / fg[i].getMaxHp())
            {
                rtn = fg[i];
            }
        }

        return rtn;
    },


    /**
     * 获取敌方最虚弱目标
     * @param bm
     * @param unit
     * @param isfromcharm
     * @param forcechoose
     */
    getWeakestEnemy: function(bm, unit, isfromcharm, forcechoose) {
        if (forcechoose == undefined)
        {
            forcechoose = false;
        }
        if (!isfromcharm && unit.hasCharmBuffer() && !forcechoose)
        {
            return this.getWeakestFriend(bm, unit, true);
        }

        var eg = unit.getAliveEnemy(bm, false, forcechoose);
        if (eg.length == 0)
        {
            return null;
        }
        var rtn = null;
        for (var i = 0; i < eg.length; i++)
        {
            if (rtn == null)
            {
                rtn = eg[i];
                continue;
            }

            if (rtn.getHp() / rtn.getMaxHp() > eg[i].getHp() / eg[i].getMaxHp())
            {
                rtn = eg[i];
            }
        }

        return rtn;
    },

    /**
     * 是否是进攻方单位
     * @param bm
     * @param unit
     * @returns {boolean}
     */
    isAgUnit: function(bm, unit) {
        var rtn = false;
        if (unit != null)
        {
            for (var i = 0; i < bm.attackGroup.length; i++)
            {
                if (bm.attackGroup[i] == unit)
                {
                    rtn = true;
                    break;
                }
            }
        }
        return rtn;
    },


    /**
     * 重置缓存
     */
    reset: function() {
        //        cc.log("Counter:::" + this.counter);
    }
});

BattleAI.destroyInstance = function() {
    delete _battle_AI_shared;
    _battle_AI_shared = null;
};

BattleAI.shared = function() {
    if (_battle_AI_shared == null)
    {
        _battle_AI_shared = new BattleAI();
        _battle_AI_shared.init();
    }
    return _battle_AI_shared;
}
