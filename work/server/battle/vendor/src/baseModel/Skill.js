/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-19
 * Time: 下午5:45
 */

var Skill = cc.Class.extend({
    id:0,
    config:null,            //技能配置信息
    level:1,                //技能等级
    status:0,               //是否可学 0 是 >0 否 且何等级可学

    /**
     * 战场使用属性列表
     */
    cooldown:0,             //冷却（回合）

    castpause:0,            //大招暂停战斗系统的时间

    effects:null,             //技能将作用堆栈,固定3个 对象为 BattleSkillEffect

    sourceskill:null,          //链接技能来源（非链接技能则为null）
    orgSkillId : 0,        // 升级前替换的原始id

    ctor:function(config){
        this.config = config;
        this.id = config.id;
        this.orgSkillId = this.id
        this.effects = new Array();
        this.effects.push(BattleSkillEffect.newOneUnit());
        this.effects.push(BattleSkillEffect.newOneUnit());
        this.effects.push(BattleSkillEffect.newOneUnit());
    },

    clone:function(){
        var rtn = new Skill(this.config);
        rtn.id = this.id;
        rtn.orgSkillId = this.orgSkillId
        rtn.level = this.level;
        rtn.status = this.status;
        rtn.cooldown = this.cooldown;
        rtn.castpause = this.castpause;
        rtn.effects[0] = this.effects[0].clone();
        rtn.effects[1] = this.effects[1].clone();
        rtn.effects[2] = this.effects[2].clone();
        rtn.sourceskill = this.sourceskill;
        return rtn;
    },

    dataClone:function(obj){
        this.id = obj.id;
        this.orgSkillId = obj.orgSkillId
        this.level = obj.level;
        this.cooldown = 0;
        this.castpause = 0;
        this.status = (obj.status == undefined ? 0 : obj.status);
        this.sourceskill = null;
    },

    // 技能升级金钱
    getUpGold:function() {
        return Config.skillLevel[this.getLevel()][this.config.quality].price;
    },

    setLevel:function(n){
        n = parseInt(n);
        this.level = zip_deflate(n);
    },

    getLevel:function(){
        var rtn = Skill.decodeLevel(this.level);
        return rtn;
    },

    // 技能说明
    getSkillIntro:function() {
        var result = this.config.intro2;

        var v;
        var s;
        var t;
        var r;

        var n = 0;
        if(this.id == 20201) {
            n = this.config.getValByKey('time') / 1000;
            for(var i = 1; i <= this.getLevel(); i++) {
                n += 10/(i+120);
            }
            s = n.toFixed(2);
            result = result.replace(/\$\{time\}/ig, s);
        } else if(this.id == 20134) {
            n = this.config.getValByKey('var_1_base')*100;
            for(var i = 1; i <= this.getLevel(); i++) {
                n += 100/(i+120);
            }
            s = n.toFixed(2) + "%";
            result = result.replace(/\$\{var_1\}/ig, s);
        } else if(this.id == 20202) {
            n = this.config.getValByKey('var_1_base');
            for(var i = 1; i <= this.getLevel(); i++) {
                n += 100/(i+100);
            }
            s = n.toFixed(2);
            result = result.replace(/\$\{var_1\}/ig, s);
        } else {
            for(var i = 1; i <= 3; i++) {
                //var effect = this.config["var_" + i + "_effect"];
                var type = this.config.getValByKey("var_" + i + "_type");
                var rat = this.config.getValByKey("var_" + i + "_rat");
                var rat_inc = this.config.getValByKey("var_" + i + "_rat_inc");
                var base = this.config.getValByKey("var_" + i + "_base");
                var inc = this.config.getValByKey("var_" + i + "_inc");

                v = base + inc * (this.getLevel() - 1);
                t = rat + rat_inc * (this.getLevel() - 1);

                if (type == 0) {
                    if(this.id == 20342)    // 水月技能
                        s = Math.round(v * 100) / 100.0;
                    else
                        s = Math.abs(Math.round(v * 100) / 100.0);
                } else {
                    s = Math.abs(Math.round(v * 100)) + "%";
                }

                r = Math.abs(Math.round(t * 100)) + "%";

                if(i == 1) {
                    result = result.replace(/\$\{var_1_rat\}/ig, r);
                    result = result.replace(/\$\{var_1\}/ig, s);
                } else if(i == 2) {
                    result = result.replace(/\$\{var_2_rat\}/ig, r);
                    result = result.replace(/\$\{var_2\}/ig, s);
                } else if(i == 3) {
                    result = result.replace(/\$\{var_3_rat\}/ig, r);
                    result = result.replace(/\$\{var_3\}/ig, s);
                }
            }

            var time = this.config.getValByKey('time');
            var time_inc = this.config.getValByKey('time_inc');
            v = time + time_inc * (this.getLevel() - 1);
            s = (v/1000).toFixed(2);
            result = result.replace(/\$\{time\}/ig, s);
        }

        return result;
    },

    reset:function(){
        this.cooldown = 0;
        this.castpause = 0;
        this.sourceskill = null;
        this.effects = new Array();
        this.effects.push(BattleSkillEffect.newOneUnit());
        this.effects.push(BattleSkillEffect.newOneUnit());
        this.effects.push(BattleSkillEffect.newOneUnit());
    },

    dispose: function () {
        this.sourceskill = null;
        this.effects = null;
    }
});

// Cache exact encoded inputs without adding enumerable fields to battle models.
Skill._levelCache = Object.create(null);
Skill._levelCacheSize = 0;
Skill.decodeLevel = function(encoded) {
    if (typeof encoded !== "string" && typeof encoded !== "number")
        return parseInt(zip_inflate(encoded));
    var key = typeof encoded + ":" + encoded;
    if (Object.prototype.hasOwnProperty.call(Skill._levelCache, key)) return Skill._levelCache[key];
    var value = parseInt(zip_inflate(encoded));
    if (Skill._levelCacheSize >= 4096) {
        Skill._levelCache = Object.create(null);
        Skill._levelCacheSize = 0;
    }
    Skill._levelCache[key] = value;
    Skill._levelCacheSize++;
    return value;
};
