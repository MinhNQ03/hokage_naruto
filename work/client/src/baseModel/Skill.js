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
    getSkillIntro:function(lv) {
        var L = (lv === undefined || lv === null) ? this.getLevel() : lv;
        var result = this.config.intro2;

        var v;
        var s;
        var t;
        var r;

        var n = 0;
        if(this.id == 20201) {
            n = this.config.getValByKey('time') / 1000;
            for(var i = 1; i <= L; i++) {
                n += 10/(i+120);
            }
            s = n.toFixed(2);
            result = result.replace(/\$\{time\}/ig, s);
        } else if(this.id == 20134) {
            n = this.config.getValByKey('var_1_base')*100;
            for(var i = 1; i <= L; i++) {
                n += 100/(i+120);
            }
            s = n.toFixed(2) + "%";
            result = result.replace(/\$\{var_1\}/ig, s);
        } else if(this.id == 20202) {
            n = this.config.getValByKey('var_1_base');
            for(var i = 1; i <= L; i++) {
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

                v = base + inc * (L - 1);
                t = rat + rat_inc * (L - 1);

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
            v = time + time_inc * (L - 1);
            s = (v/1000).toFixed(2);
            result = result.replace(/\$\{time\}/ig, s);
        }

        // J489: kỹ năng "+" (thức tỉnh bậc 12–16) thường giữ NGUYÊN câu intro2 của bản thường dù số liệu khác
        // (dữ liệu gốc, Shinobi cũng vậy) ⇒ người chơi tưởng nâng cấp không có tác dụng. Tự sinh dòng chênh lệch.
        try {
            var plusNote = Skill.plusNote(this, L);
            if (plusNote) result += "\n" + plusNote;
        } catch (e) { }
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

// J489: dòng "Nâng cấp +" = chênh lệch số liệu bản + so với bản thường mà câu mô tả KHÔNG thể hiện.
Skill.EFFECT_VN = {1:"Sát thương vật lý",2:"Sát thương chakra",3:"HP tối đa",4:"ATK chakra",5:"Choáng",6:"Đẩy lùi",
    7:"ATK vật lý",8:"DEF vật lý",9:"DEF chakra",10:"Né tránh",11:"Tốc đánh",12:"Hấp thụ ST vật lý",13:"Miễn sát thương",
    14:"Câm lặng",15:"Phản sát thương",16:"Hỗn loạn",17:"Hồi sinh",18:"Triệu hồi",19:"Hồi máu theo lượt",20:"Chakra",
    21:"Hồi máu",22:"Biến mất",23:"Bất động",24:"Hấp thụ ST chakra",25:"Sát thương hoả",26:"Thiêu đốt",27:"Biến ếch",
    28:"Sát thương cộng thêm",29:"Kéo về",30:"Cộng sinh sát thương",31:"Chuyển ST thành hồi máu",32:"Hút máu",33:"Bất tử",
    36:"Hồi chakra",37:"Cảm tri chakra",38:"Khiên hấp thụ",39:"Hất tung",40:"Hút chakra",42:"Ngủ",
    45:"ST vật lý theo lượt",46:"ST chakra theo lượt",47:"Hồi chakra theo lượt",48:"Tăng ATK khi hạ địch",49:"Kết liễu",
    51:"Chakra cộng thêm",52:"Hiệu quả hồi máu",53:"Giới hạn hồi chakra",54:"Chặn buff có lợi",55:"Áp chế chỉ số",
    58:"Né tránh",59:"Chí mạng vật lý",60:"Chí mạng chakra",61:"Đòn chí tử",62:"Giải khống chế",63:"Giải khống chế",
    64:"Xuyên miễn nhiễm",65:"Choáng (không thể giải)",66:"Giải khống chế mạnh",67:"Chống hất tung/đẩy lùi",68:"HP tối đa"};
// Hiệu ứng khống chế/trạng thái: chỉ nêu tên, không có con số ý nghĩa.
Skill.EFFECT_NOVAL = {18:1,5:1,6:1,13:1,14:1,16:1,17:1,22:1,23:1,27:1,29:1,33:1,39:1,42:1,62:1,63:1,64:1,65:1,66:1,67:1};
Skill.plusBaseCfg = function(sk) {
    var id = Number(sk && sk.id) || 0;
    var org = Number(sk.orgSkillId) || 0;
    if (org && org !== id && Config.skill[org]) return Config.skill[org];
    if (id >= 30000 && id < 40000 && Config.skill[id - 10000]) return Config.skill[id - 10000];
    return null;
};
Skill.plusNote = function(sk, L) {
    var A = Skill.plusBaseCfg(sk), B = sk && sk.config;
    if (!A || !B || A === B) return "";
    return Skill.plusDiff(A, B, L);
};
Skill.plusDiff = function(A, B, L) {
    var g = function(c, k) { var v = Number(c.getValByKey(k)); return isNaN(v) ? 0 : v; };
    var txt = String(B.getValByKey("intro2") || "");
    var has = function(tok) { return txt.indexOf("${" + tok + "}") >= 0; };
    var name = function(e) { return Skill.EFFECT_VN[e] || ("hiệu ứng " + e); };
    var fmt = function(c, i) {
        var v = g(c, "var_" + i + "_base") + g(c, "var_" + i + "_inc") * (L - 1);
        if (g(c, "var_" + i + "_type") == 0) return { v: v, s: String(Math.abs(Math.round(v * 100) / 100.0)) };
        return { v: v, s: Math.abs(Math.round(v * 100)) + "%" };
    };
    var out = [];
    for (var i = 1; i <= 3; i++) {
        var ea = g(A, "var_" + i + "_effect"), eb = g(B, "var_" + i + "_effect");
        var fa = fmt(A, i), fb = fmt(B, i);
        if (eb === 0) { if (ea !== 0) out.push("Bỏ " + name(ea)); continue; }
        if (ea !== eb) {
            var line = (ea === 0 ? "Thêm " : name(ea) + " → ") + name(eb);
            if (!Skill.EFFECT_NOVAL[eb] && fb.v !== 0) line += " " + (fb.v < 0 ? "-" : "+") + fb.s;
            out.push(line);
            continue;
        }
        // Triệu hồi: giá trị = id phân thân, `var_N_up` = độ mạnh phân thân ⇒ chỉ báo "mạnh hơn".
        if ((eb == 18 && fa.v !== fb.v) || g(A, "var_" + i + "_up") !== g(B, "var_" + i + "_up")) { out.push(name(eb) + " mạnh hơn"); continue; }
        if (fa.s !== fb.s && !has("var_" + i) && !Skill.EFFECT_NOVAL[eb])
            out.push(name(eb) + ": " + (fa.v < 0 ? "-" : "") + fa.s + " → " + (fb.v < 0 ? "-" : "") + fb.s);
        var ra = g(A, "var_" + i + "_rat") + g(A, "var_" + i + "_rat_inc") * (L - 1);
        var rb = g(B, "var_" + i + "_rat") + g(B, "var_" + i + "_rat_inc") * (L - 1);
        if (Math.round(ra * 100) !== Math.round(rb * 100) && !has("var_" + i + "_rat"))
            out.push("Hệ số " + name(eb) + ": " + Math.round(ra * 100) + "% → " + Math.round(rb * 100) + "%");
    }
    var num = function(k, label, unit, better) {
        var a = g(A, k), b = g(B, k);
        if (a === b) return;
        out.push(label + ": " + a + (unit || "") + " → " + b + (unit || ""));
    };
    num("lauch_num", "Số lượng mục tiêu/đòn");
    num("dam_times", "Số lần gây sát thương");
    num("cd_rnd", "Hồi chiêu", " lượt");
    num("start_rnd", "Tung chiêu từ lượt");
    var ta = g(A, "time") + g(A, "time_inc") * (L - 1), tb = g(B, "time") + g(B, "time_inc") * (L - 1);
    if (ta !== tb && !has("time")) out.push("Thời gian: " + (ta / 1000) + "s → " + (tb / 1000) + "s");
    if (g(A, "target_range") !== g(B, "target_range") || g(A, "arng") !== g(B, "arng") || g(A, "target_point") !== g(B, "target_point"))
        out.push("Đổi vùng/tầm đánh");
    if (g(B, "hit_recover_time") < g(A, "hit_recover_time") || g(B, "mutidam_time") < g(A, "mutidam_time"))
        out.push("Ra đòn nhanh hơn");
    if (!out.length) return "";
    return "Nâng cấp +: " + out.join("; ") + ".";
};
