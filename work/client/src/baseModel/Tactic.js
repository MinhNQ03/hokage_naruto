/**
 * Created by YanNX on 2015/4/14.
 */

/**
 * 秘籍配置表
 */
var Tactic = cc.Class.extend({
    id:null,
    level:null, //等级
    heroId:null,
    status:null, //装备状态
    equipId:null,
    curExp:null, //当前经验值
    equipPos:null, //装备槽位索引
    equipData:null,

    ctor: function (data) {
        this.id = data.id;
        this.level = data.lv;
        this.curExp = data.exp;
        this.equipPos = data.pos;
        this.status = data.status;
        this.heroId = data.hero_id;
        this.equipId = data.equip_id;
        this.setEquipData();
    },
    
    updatePro: function (data) {
        if(data.hasOwnProperty("pos")){
            this.equipPos = data.pos;
        }
        if(data.hasOwnProperty("lv")) {
            this.level = data.lv;
        }
        if(data.hasOwnProperty("exp")){
            this.curExp = data.exp;
        }
        if(data.hasOwnProperty("status")){
            this.status = data.status;
        }
        if(data.hasOwnProperty("hero_id")){
            this.heroId = data.hero_id;
        }
        if(data.hasOwnProperty("equip_id")){
            this.equipId = data.equip_id;
            this.setEquipData();
        }
    },

    setEquipData: function () {
        if(!this.equipId) return;
        this.equipData = Config.equip[this.equipId];
    }
});


/**
 * 根据hero_id获取秘籍
 * @param hero_id
 */
Tactic.getTacticsByHeroId = function (hero_id) {

    var tactics = [];
    for(var i in gamePlayer.tactics){
        if(gamePlayer.tactics[i].equipData != null)
        {
            var type = gamePlayer.tactics[i].equipData.type
            if(gamePlayer.tactics[i].heroId == hero_id && type == Tactic.tacticType){
                tactics.push(gamePlayer.tactics[i]);
            }
        }        
    }
    return tactics;
};

/**
 * 根据类型获取秘籍
 * @param pos
 */
Tactic.getTacticsByPos = function (pos) {
    var tactics = [];
    for(var i in gamePlayer.tactics){
        if(gamePlayer.tactics[i].equipData != null)
        {
            var type = gamePlayer.tactics[i].equipData.type
            var posArr = gamePlayer.tactics[i].equipData.skill_pos.split("/");
            for(var j in posArr){
                if(posArr[j] == pos && !gamePlayer.tactics[i].heroId && type == Tactic.tacticType){
                    tactics.push(gamePlayer.tactics[i]);
                    break;
                }
            }
        }


    }

    return tactics;
};



/**
 * 获取秘籍属性
 * @param data
 * @param level
 */
Tactic.getTacticProperty = function(data, level) {
    if(!data || !data.equipData) return "";
    var skill_id = data.equipData.skill;
    var skill = Config.skill[skill_id];
    if(!skill) return "";
    var str = "";
    if(skill.getValByKey("var_1_effect") > 0) {
        str = Tactic.getPropertyName(skill.getValByKey("var_1_effect"));
        if(skill.getValByKey("var_1_type") == 1) {
            str += (((Math.pow(skill.getValByKey("var_1_up"),(level-1))-1)/Math.log(skill.getValByKey("var_1_up"))*skill.getValByKey("var_1_inc")
            +skill.getValByKey("var_1_base")) * 100).toFixed(1) + "%" + "\n";
        } else {
            str += Math.round((Math.pow(skill.getValByKey("var_1_up"),(level-1))-1)/Math.log(skill.getValByKey("var_1_up"))*skill.getValByKey("var_1_inc")
            +skill.getValByKey("var_1_base")) + "\n";
        }
    }
    if(skill.getValByKey("var_2_effect") > 0) {
        str += Tactic.getPropertyName(skill.getValByKey("var_2_effect"));
        if(skill.getValByKey("var_2_type") == 1) {
            str += (((Math.pow(skill.getValByKey("var_2_up"),(level-1))-1)/Math.log(skill.getValByKey("var_2_up"))*skill.getValByKey("var_2_inc")
            +skill.getValByKey("var_2_base")) * 100).toFixed(1) + "%" + "\n";
        } else {
            str += Math.round((Math.pow(skill.getValByKey("var_2_up"),(level-1))-1)/Math.log(skill.getValByKey("var_2_up"))*skill.getValByKey("var_2_inc")
            +skill.getValByKey("var_2_base")) + "\n";
        }
    }
    if(skill.getValByKey("var_3_effect") > 0) {
        str += Tactic.getPropertyName(skill.getValByKey("var_3_effect"));
        if(skill.getValByKey("var_3_type") == 1) {
            str += (((Math.pow(skill.getValByKey("var_3_up"),(level-1))-1)/Math.log(skill.getValByKey("var_3_up"))*skill.getValByKey("var_3_inc")
            +skill.getValByKey("var_3_base")) * 100).toFixed(1) + "%" + "\n";
        } else {
            str += Math.round((Math.pow(skill.getValByKey("var_3_up"),(level-1))-1)/Math.log(skill.getValByKey("var_3_up"))*skill.getValByKey("var_3_inc")
            +skill.getValByKey("var_3_base")) + "\n";
        }
    }

    return str;
};

Tactic.getPropertyName = function (index) {
    var str = "";
    switch (index)
    {
        case SKILLEFFECT_MAXHP :
            str = LANSTR.Tactic_property01;
            break;
        case SKILLEFFECT_PHYSICDMGUP :
            str = LANSTR.Tactic_property02;
            break;
        case SKILLEFFECT_PHYSICDEFUP :
            str = LANSTR.Tactic_property03;
            break;
        case SKILLEFFECT_PHYSICCRIT :
            str = LANSTR.Tactic_property04;
            break;
        case SKILLEFFECT_PHYSICDAMAGEABSORB :
            str = LANSTR.Tactic_property05;
            break;
        case SKILLEFFECT_POWER :
            str = LANSTR.Tactic_property06;
            break;
        case SKILLEFFECT_MAGICDAMAGEABSORB :
            str = LANSTR.Tactic_property07;
            break;
        case SKILLEFFECT_MAGICDEFUP :
            str = LANSTR.Tactic_property08;
            break;
        case SKILLEFFECT_MAGICDMGUP :
            str = LANSTR.Tactic_property09;
            break;
        case SKILLEFFECT_MAGICCRIT :
            str = LANSTR.Tactic_property10;
            break;
        default :
            break ;
    }
    return str;
};



/**
 * 根据技能效果类型获取属性增加值
 */
Tactic.getTacticPropertyByEffectType = function (effectType, heroId) {
    var totalDelta = 0;
    var isPercent = false;
    var equipTactics = Tactic.getTacticsByHeroId(heroId);
    for(var i in equipTactics){
        var skill_id = equipTactics[i].equipData.skill;
        var skill = Config.skill[skill_id];
        for(var j = 1;j < 4;j++){
            var effectId = skill.getValByKey("var_"+j+"_effect");
            if(effectId > 0 && effectId == effectType){
                if(skill.getValByKey("var_" + j + "_type") == 1){
                    isPercent = true;
                    totalDelta += ((Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base")) * 100;
                } else {
                    totalDelta += (Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base");
                }
            }
        }
    }

    return isPercent?(totalDelta.toFixed(1) + "%"):Math.round(totalDelta);
};

/**
 * 秘籍数组排序
 */
Tactic.onSortTactics = function (arr) {
    var expIds = [30107, 30106, 30105, 30104];
    arr.sort(function(a, b){
        var idxA = expIds.indexOf(a.equipId);
        var idxB = expIds.indexOf(b.equipId);
        if(idxA !== -1 && idxB === -1) {
            return -1;
        } else if(idxB !== -1 && idxA === -1) {
            return 1;
        } else if(idxA !== -1 && idxB !== -1) {
            return idxA - idxB;
        } else {
            if(a.level < b.level)
                return 1;
            else if(a.level > b.level)
                return -1;
            else {
                if(a.equipData.quality < b.equipData.quality)
                    return 1;
                else if(a.equipData.quality > b.equipData.quality)
                    return -1;
                else {
                    if(a.equipData.id < b.equipData.id)
                        return 1;
                    else if(a.equipData.id > b.equipData.id)
                        return -1;
                }
            }
        }
    });

    return arr;
};


Tactic.tacticType = 2
Tactic.gemType = 3
Tactic.gemPosStart = 100


/**
 * 获取所有秘籍
 */

Tactic.getAllTactics = function(){

    var tactics = [];
    for(var i in gamePlayer.tactics){
        if(gamePlayer.tactics[i].equipData != null){
            var type = gamePlayer.tactics[i].equipData.type
            if(type == Tactic.tacticType)
            {
                tactics.push(gamePlayer.tactics[i]);

            }
        }
    }

    return tactics;
};

/**
 * 获取所有宝石
 */

Tactic.getAllGems = function(){
    var gems = [];
    for(var i in gamePlayer.tactics){
        if(gamePlayer.tactics[i].equipData != null){
            var type = gamePlayer.tactics[i].equipData.type
            if(type == Tactic.gemType && !gamePlayer.tactics[i].heroId)
            {
                gems.push(gamePlayer.tactics[i]);

            }
        }
    }

    return gems;
};


/**
 * 根据hero_id获取宝石
 * @param hero_id
 */
Tactic.getGemsByHeroId = function (hero_id) {
    var tactics = [];
    for(var i in gamePlayer.tactics){
        if(gamePlayer.tactics[i].equipData != null)
        {   var type = gamePlayer.tactics[i].equipData.type
            if(gamePlayer.tactics[i].heroId == hero_id && type == Tactic.gemType){
                tactics.push(gamePlayer.tactics[i]);
            }
        }

    }
    return tactics;
};



/**
 * 根据技能效果类型获取属性增加值
 */
Tactic.getGemPropertyByEffectType = function (effectType, heroId) {
    var totalDelta = 0;
    var isPercent = false;
    var equipTactics = Tactic.getGemsByHeroId(heroId);
    for(var i in equipTactics){
        var skill_id = equipTactics[i].equipData.skill;
        var skill = Config.skill[skill_id];
        // J170: máy chưa cập nhật nóng có thể thiếu dòng skill của đá mới ⇒ bỏ qua, không TypeError.
        if (!skill) continue;
        for(var j = 1;j < 4;j++){
            var effectId = skill.getValByKey("var_"+j+"_effect");
            if(effectId > 0 && effectId == effectType){
                if(skill.getValByKey("var_" + j + "_type") == 1){
                    isPercent = true;
                    totalDelta += ((Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base")) * 100;
                } else {
                    totalDelta += (Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base");
                }
            }
        }
    }

    return isPercent?(totalDelta.toFixed(1) + "%"):Math.round(totalDelta);
};

// J170: GỘP nhiều hiệu ứng thành MỘT dòng (bạo kích = 59 vật lý + 60 ninjutsu). Trả chuỗi như trên.
Tactic.getGemPropertyByEffectTypes = function (effectTypes, heroId) {
    var total = 0, isPercent = false;
    for (var k = 0; k < effectTypes.length; k++) {
        var txt = Tactic.getGemPropertyByEffectType(effectTypes[k], heroId);
        var pct = String(txt).indexOf("%") >= 0;
        if (pct) isPercent = true;
        total += parseFloat(txt) || 0;
    }
    return isPercent ? (total.toFixed(1) + "%") : Math.round(total);
};


// 获取某种宝石
Tactic.getGemByEquipId = function(equipId){
    var gems = [];
    for(var i in gamePlayer.tactics){
        var type = gamePlayer.tactics[i].equipData.type
        if(type == Tactic.gemType && !gamePlayer.tactics[i].heroId && gamePlayer.tactics[i].equipData.id == equipId)
        {
            gems.push(gamePlayer.tactics[i]);

        }
    }

    return gems
}


/**
 * 根据技能效果类型获取属性增加值
 */
Tactic.getTacticAndGemPropertyByEffectType = function (effectType, heroId) {
    var str = ""
    var totalDelta = 0;
    var isPercent = false;
    var equipTactics = Tactic.getTacticsByHeroId(heroId);
    for(var i in equipTactics){
        var skill_id = equipTactics[i].equipData.skill;
        var skill = Config.skill[skill_id];
        for(var j = 1;j < 4;j++){
            var effectId = skill.getValByKey("var_"+j+"_effect");
            if(effectId > 0 && effectId == effectType){
                if(skill.getValByKey("var_" + j + "_type") == 1){
                    isPercent = true;
                    totalDelta += ((Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base")) * 100;
                } else {
                    totalDelta += (Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base");
                }
            }
        }
    }

    if(isPercent){
        str = "+" + (totalDelta.toFixed(1) + "%")
    }
    else{
        if(totalDelta>0) str = "+" + Math.round(totalDelta)
    }
    
    totalDelta = 0;
    isPercent = false;
    var equipTactics = Tactic.getGemsByHeroId(heroId);
    for(var i in equipTactics){
        var skill_id = equipTactics[i].equipData.skill;
        var skill = Config.skill[skill_id];
        for(var j = 1;j < 4;j++){
            var effectId = skill.getValByKey("var_"+j+"_effect");
            if(effectId > 0 && effectId == effectType){
                if(skill.getValByKey("var_" + j + "_type") == 1){
                    isPercent = true;
                    totalDelta += ((Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base")) * 100;
                } else {
                    totalDelta += (Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base");
                }
            }
        }
    }

    if(isPercent){
        str += "+" + (totalDelta.toFixed(1) + "%")
    }
    else{
        if(totalDelta>0) str += "+" + Math.round(totalDelta)
    }
    
    totalDelta = 0;
    isPercent = false;
    var hero = gamePlayer.findHeroById(heroId)
    var ninjatools = hero.getNinjaTool()
    for(var i = 1; i <= 6; i++)
    {
        var ninjatool = ninjatools[i];
        if(ninjatool)
        {
            var skill_id = ninjatool.equipData.skill;
            var skill = Config.skill[skill_id];
            for(var j = 1;j < 4;j++){
            var effectId = skill.getValByKey("var_"+j+"_effect");
            if(effectId > 0 && effectId == effectType){
                var level = 1;
                if(skill.getValByKey("var_" + j + "_type") == 1){
                    isPercent = true;
                    totalDelta += ((Math.pow(skill.getValByKey("var_"+j+"_up"),(level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base")) * 100;
                } else {
                    totalDelta += (Math.pow(skill.getValByKey("var_"+j+"_up"),(level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base");
                }
            }
        }
        }
    }

    if(isPercent){
        str += "+" + (totalDelta.toFixed(1) + "%")
    }
    else{
        if(totalDelta>0) str += "+" + Math.round(totalDelta)
    }

    return str;
};


// 获取属性值的额外加成
Tactic.getTacticExtPropertyByEffectType = function (effectType, heroId, baseValue, isShowPrecent) {
    var totalDelta = 0;
    var isPercent = false;
    var totalAdd  = 0;
    var totalPrecent = 0;
    var equipTactics = Tactic.getTacticsByHeroId(heroId);
    for(var i in equipTactics){
        var skill_id = equipTactics[i].equipData.skill;
        var skill = Config.skill[skill_id];
        for(var j = 1;j < 4;j++){
            var effectId = skill.getValByKey("var_"+j+"_effect");
            if(effectId > 0 && effectId == effectType){
                if(skill.getValByKey("var_" + j + "_type") == 1){
                    isPercent = true;
                    totalDelta += ((Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base"));
                } else {
                    totalDelta += (Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base");
                }
            }
        }
    }

    if(isPercent){
        totalPrecent += totalDelta;
    }
    else{
        totalAdd += Math.round(totalDelta);
    }
    
    totalDelta = 0;
    isPercent = false;
    var equipTactics = Tactic.getGemsByHeroId(heroId);
    for(var i in equipTactics){
        var skill_id = equipTactics[i].equipData.skill;
        var skill = Config.skill[skill_id];
        for(var j = 1;j < 4;j++){
            var effectId = skill.getValByKey("var_"+j+"_effect");
            if(effectId > 0 && effectId == effectType){
                if(skill.getValByKey("var_" + j + "_type") == 1){
                    isPercent = true;
                    totalDelta += ((Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base"));
                } else {
                    totalDelta += (Math.pow(skill.getValByKey("var_"+j+"_up"),(equipTactics[i].level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base");
                }
            }
        }
    }

    if(isPercent){
        totalPrecent += totalDelta;
    }
    else{
        totalAdd += Math.round(totalDelta);
    }
    
    totalDelta = 0;
    isPercent = false;
    var hero = gamePlayer.findHeroById(heroId)
    var ninjatools = hero.getNinjaTool()
    for(var i = 1; i <= 6; i++)
    {
        var ninjatool = ninjatools[i];
        if(ninjatool)
        {
            var skill_id = ninjatool.equipData.skill;
            var skill = Config.skill[skill_id];
            for(var j = 1;j < 4;j++){
            var effectId = skill.getValByKey("var_"+j+"_effect");
            if(effectId > 0 && effectId == effectType){
                var level = 1;
                if(skill.getValByKey("var_" + j + "_type") == 1){
                    isPercent = true;
                    totalDelta += ((Math.pow(skill.getValByKey("var_"+j+"_up"),(level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base"));
                } else {
                    totalDelta += (Math.pow(skill.getValByKey("var_"+j+"_up"),(level-1))-1)/Math.log(skill.getValByKey("var_"+j+"_up"))*skill.getValByKey("var_"+j+"_inc")
                    +skill.getValByKey("var_"+j+"_base");
                }
            }
        }
        }
    }

    if(isPercent){
        totalPrecent += totalDelta;
    }
    else{
        totalAdd += Math.round(totalDelta);
    }
    
    var totalValue = 0;
    if(isShowPrecent)
    {
        totalValue = parseInt((baseValue + totalPrecent)*100);
    }
    else{
        totalValue = parseInt(baseValue *(1+totalPrecent)) + totalAdd

    }

    return totalValue;
};
