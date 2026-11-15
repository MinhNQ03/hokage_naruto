/**
 * Created with JetBrains WebStorm.
 * User: a2xm
 * Date: 14-6-10
 * Time: 10:52
 * To change this template use File | Settings | File Templates.
 */

var MonsterUnitGenerater = MonsterUnitGenerater || {};
var UnitGenerater = UnitGenerater || {};

MonsterUnitGenerater.gen = function(heroid,quality,level,isboss,hasawake){

    if ((hasawake == undefined && quality >= Hero.QUALITY_JUEXING) || hasawake=="1" || hasawake == 1)
    {
        hasawake = true
    }
    else
    {
        hasawake = false
    }



    var cfg = Config.hero[heroid];
    var hero = new Hero(cfg);
    var qty = Config.heroQuality[quality][heroid];

    hero.maxhp = qty.hp + (level - 1) * qty.hp_inc;
    hero.level = level;
    hero.physicDmg = qty.atk + (level - 1) * qty.atk_inc;
    hero.physicDef = qty.def + (level - 1) * qty.def_inc;
    hero.power = 0;
    hero.has_awake = hasawake;

    //如果没有大招的小怪，把能量值放大以防止该单位发大招
    hero.maxPower = heroid>15000?99999999:100;
    hero.power = heroid>15000?0:40;

    if(cfg.type == Hero.TROOP_TAIL){
        //尾兽
        hero.maxPower = 100;
    }



    hero.magicDmg = qty.mp + (level - 1) * qty.mp_inc;
    hero.magicDef = qty.mpdef + (level - 1) * qty.mpdef_inc;
    hero.physicCirt = qty.cri;
    hero.magicCirt = qty.mp_cri;
    hero.quality = qty;

    var skill0 = new Skill(Config.skill[Config.hero[heroid].id]);
    skill0.setLevel(1);
    hero.addSkill(skill0);

    if(Config.skill[Config.hero[heroid].skill_id_1]){
        var cfg = Config.skill[Config.hero[heroid].skill_id_1]
        var skill1 = new Skill(cfg);
        skill1.setLevel(Math.min(level, cfg.max_level));
        hero.addSkill(skill1);
    }


    if(quality>=2 && Config.hero[heroid].skill_id_2 > 0)
    {
        var cfg = Config.skill[Config.hero[heroid].skill_id_2]
        var skill2 = new Skill(cfg);
        skill2.setLevel(Math.min(level, cfg.max_level));
        hero.addSkill(skill2);
    }


    if(quality>=4 && Config.hero[heroid].skill_id_3 > 0){
        var cfg = Config.skill[Config.hero[heroid].skill_id_3]
        var skill3 = new Skill(cfg);
        skill3.setLevel(Math.min(level - 20, cfg.max_level));
        hero.addSkill(skill3);
    }

    if(quality>=7 && Config.hero[heroid].skill_id_4 > 0){
        var cfg = Config.skill[Config.hero[heroid].skill_id_4]
        var skill4 = new Skill(cfg);
        skill4.setLevel(Math.min(level - 50, cfg.max_level));
        hero.addSkill(skill4);
    }

    hero.installAwakenSkill();

    var rtn = new BattleUnit(hero,hero.maxhp,hero.power);
    rtn.isMonster = true;
    rtn.isboss = isboss==1;



    return rtn;
};

MonsterUnitGenerater.applyMul = function(unit, mul) {
    mul = Number(mul);
    if (!unit || !(mul > 1) || !isFinite(mul)) return unit;

    var hp = unit.getHp();
    unit.hero.maxhp *= mul;
    unit.setMaxHp(unit.getMaxHp() * mul);
    unit.setHp(hp * mul);

    var stats = ["physicDmg", "magicDmg", "physicDef", "magicDef"];
    for (var i = 0; i < stats.length; i++) {
        unit.hero[stats[i]] *= mul;
        unit[stats[i]] *= mul;
    }
    return unit;
};

/**
 * 创建一个玩家BattleUnit
 * @param obj
 * @returns {BattleUnit}
 *
 * ex:
 * obj = {
       "heroId":10010,
       "heroQuality":7,
       "hp":100,
       "maxhp":100,
       "level":52,
       "physicDmg":1,
       "physicDef":1,
       "mp":1,
       "magicDmg":1,
       "magicDef":1,
       "physicCirt":1,
       "magicCirt":1,
       "skill_1":1,
       "skill_2":1,
       "skill_3":1,
       "skill_4":1,
       "isMonster":0,
       "isBoss":0,
       // 秘籍技能ID
       "secret_1_id":0,
       "secret_2_id":0,
       "secret_3_id":0,
       "secret_4_id":0,
       "secret_5_id":0,
       "secret_6_id":0,
       "secret_1_lv":0,
       "secret_2_lv":0,
       "secret_3_lv":0,
       "secret_4_lv":0,
       "secret_5_lv":0,
       "secret_6_lv":0
  	}
 */

UnitGenerater.gen = function genUnit(obj){
    var heroid =  obj["heroId"];
    var quality = obj["heroQuality"];
    var cfghero = Config.hero[heroid];
    var qty = Config.heroQuality[quality][heroid];
    var hero = new Hero(cfghero);

    hero.maxhp = obj["maxhp"];
    hero.level = obj["level"];
    hero.physicDmg = obj["physicDmg"];
    hero.physicDef = obj["physicDef"];
    hero.power = 0;

    hero.maxPower = heroid>15000?99999999:100;
    hero.power = heroid>15000?obj["mp"]:40;

    hero.magicDmg = obj["magicDmg"];
    hero.magicDef = obj["magicDef"];
    hero.physicCirt = obj["physicCirt"];
    hero.magicCirt = obj["magicCirt"];
    hero.has_awake = obj["has_awake"];
    hero.quality = qty;
    hero.bagate_level = obj["bagate_level"] || 0;

    hero.initMaxSeverSkills(obj)

    var skill0 = new Skill(Config.skill[Config.hero[heroid].id]);
    skill0.setLevel(1);
    hero.addSkillNoSort(skill0);

    if(Config.skill[Config.hero[heroid].skill_id_1]){
        var skill1 = new Skill(Config.skill[Config.hero[heroid].skill_id_1]);
        skill1.setLevel(obj["skill_1"]);
        hero.addSkillNoSort(skill1);
    }

    if(quality>=2 && Config.hero[heroid].skill_id_2 > 0)
    {
        var skill2 = new Skill(Config.skill[Config.hero[heroid].skill_id_2]);
        skill2.setLevel(obj["skill_2"]);
        hero.addSkillNoSort(skill2);
    }

    if(quality>=4 && Config.hero[heroid].skill_id_3 > 0){
        var skill3 = new Skill(Config.skill[Config.hero[heroid].skill_id_3]);
        skill3.setLevel(obj["skill_3"]);
        hero.addSkillNoSort(skill3);
    }

    if(quality>=7 && Config.hero[heroid].skill_id_4 > 0){
        var skill4 = new Skill(Config.skill[Config.hero[heroid].skill_id_4]);
        skill4.setLevel(obj["skill_4"]);
        hero.addSkillNoSort(skill4);
    }

    if(quality>=12 && Config.hero[heroid].skill_id_5 > 0){
        var skill5 = new Skill(Config.skill[Config.hero[heroid].skill_id_5]);
        skill5.setLevel(obj["skill_5"]);
        hero.addSkillNoSort(skill5);
    }

    //觉醒技能
    if(hero.has_awake == 1){
        if(hero.config.id == 10020){
            //鸣人
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 10020){
                    hero._skills[i].config = Config.skill[10021];
                }
                if(hero.getSkills()[i].config.id == 20021){
                    hero._skills[i].config = Config.skill[20026];
                }
                if(hero.getSkills()[i].config.id == 20022){
                    hero._skills[i].config = Config.skill[20027];
                }
                if(hero.getSkills()[i].config.id == 20023){
                    hero._skills[i].config = Config.skill[20028];
                }
            }
        }

        if(hero.config.id == 10030){
            //佐助
            var nlv = 1;
            var sk = null;
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 10030){
                    sk = hero._skills[i];
                    sk.config = Config.skill[10031];
                }
                if(hero.getSkills()[i].config.id == 20036){
                    nlv = Math.max(1, hero.getSkills()[i].getLevel());
                }
            }
            sk.setLevel(nlv);
        }

        if(hero.config.id == 10250){
            //天天
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 10250){
                    hero._skills[i].config = Config.skill[10251];
                }
                if(hero.getSkills()[i].config.id == 20251){
                    hero._skills[i].config = Config.skill[20256];
                }
                if(hero.getSkills()[i].config.id == 20252){
                    hero._skills[i].config = Config.skill[20257];
                }
                if(hero.getSkills()[i].config.id == 20253){
                    hero._skills[i].config = Config.skill[20258];
                }
            }
        }


        if(hero.config.id == 10190){
            //白
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 20193){
                    hero._skills[i].config = Config.skill[20196];
                }
            }
        }


        if(hero.config.id == 10050){
            //卡卡西
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 20051){
                    hero._skills[i].config = Config.skill[20056];
                }
            }
        }

        if(hero.config.id == 10260){
            //手鞠
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 20263){
                    hero._skills[i].config = Config.skill[20266];
                }
            }
        }


        if(hero.config.id == 10100){
            //自来也
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 20101){
                    hero._skills[i].config = Config.skill[20105];
                }
            }
        }

        if(hero.config.id == 10610){
            // 止水
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 20612){
                    hero._skills[i].config = Config.skill[20616];
                }
            }
        }

        if(hero.config.id == 10640){
            // 红
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 20643){
                    hero._skills[i].config = Config.skill[20647];
                }
            }
        }

        if(hero.config.id == 10160){
            //阿飞
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 20161){
                    hero._skills[i].config = Config.skill[20166];
                }
            }
        }

        if(hero.config.id == 10620){
            //大和
            for(var i=0;i<hero.getSkills().length;i++){
                if(hero.getSkills()[i].config.id == 20624){
                    hero._skills[i].config = Config.skill[20626];
                }
            }
        }
    }


    // 替换技能
    hero.initReplaceSeverSkill(obj)
    hero.sortSkill()

    // 天赋技能
    hero.initServerTFSkill(obj)

    var _tacticSkills = new Array();
    for(var i=1;i<=6;i++){
        if(obj["secret_"+i+"_id"]>0 && obj["secret_"+i+"_lv"]>0){
            _tacticSkills.push({cfg:Hero.resolveTacticSkillConfig(obj["secret_"+i+"_id"]),level:obj["secret_"+i+"_lv"]});
        }
    }

    for(var i=1;i<=6;i++){
        if(obj["secret_"+ (i+100) +"_id"]>0 && obj["secret_"+(i+100)+"_lv"]>0){
            _tacticSkills.push({cfg:Hero.resolveTacticSkillConfig(obj["secret_"+(i+100)+"_id"]),level:obj["secret_"+(i+100)+"_lv"]});
        }
    }

    for(var i=1;i<=6;i++){
        var ninja_tool = obj["ninja_tool_"+ i];
        if(ninja_tool && ninja_tool > 0){

            var ninja_tool_cfg = Config.ninja_tool[ninja_tool];
            _tacticSkills.push({cfg:Config.skill[ninja_tool_cfg.skill],level:1});
        }
    }

    hero._tacticSkills = _tacticSkills;




    var rtn = new BattleUnit(hero,obj["hp"],obj["mp"],false);
    rtn.isMonster = obj["isMonster"];
    rtn.isboss = obj["isBoss"];

    return rtn;
}
