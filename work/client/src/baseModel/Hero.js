/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-19
 * Time: 下午5:45
 *
 * 英雄基本对象
 */


var womanHero = [10040, 10080, 10130, 10250, 10260, 10350, 10360, 10390, 10190, 15231, 15232, 15233, 10450, 10490, 10590, 10640, 10650, 10670, 10720, 10730, 10950, 10900, 10790, 10870];
//var mikey = "XMCHANGEITAPASSWORDKEY";
var micol = [
    "hp", "maxhp", "physicDmg", "physicDef", "magicDmg", "magicDef", "attackSpeed", "physicCirt", "magicCirt", "exp"
];

var Hero = cc.Class.extend({
    id: 0,
    config: null,    //ConfigHero
    quality: null,   //ConfigHeroQuality
    beasts: null,    // 尾兽信息
    beast: 0,        // 现有几尾兽（PK敌方用）
    status: 0,       // 是否获得 0 无， 1 有
    soul: 0,         // 当前魂魄数
    level: 1,
    exp: 0,
    maxExp: 0,
    maxhp: 0,
    physicDmg: 0,
    ccImmune: 0,      // J414: Vĩ thú Huyết Nguyệt mức 7+ miễn khống chế (data.cc_immune), mặc định 0 = hành vi cũ
    ccGuard: 0,       // J384: Boss Guild miễn đẩy lùi/kéo (data.cc_guard), mặc định 0 = hành vi cũ
    beastRule: 0,     // J408: Vĩ thú làm boss (data.beast_rule = hero id Vĩ thú), 0 = không có cơ chế (hành vi cũ)
    energyGuard: 0,   // J384: Boss Guild miễn bị hút/giảm năng lượng (data.energy_guard), mặc định 0
    physicDef: 0,
    maxPower: 100,
    magicDmg: 0,
    magicDef: 0,
    attackSpeed: 0,
    powerSpeed: 0,
    attackRange: 0,
    physicCirt: 0,
    magicCirt: 0,
    _skills: [], //带入 战斗技能
    _equips: null,
    isboss: false,
    has_awake: 0,  // 0未觉醒，1已觉醒

    ischoosed: false,

    link: null,
    _tacticSkills: null,

    idle: 0, // 0闲置，1守营，2采矿
    bagate_level:0, // 八门等级

    female: -1,
    // 秘籍技能ID
    secret_1_id: null,
    secret_2_id: null,
    secret_3_id: null,
    secret_4_id: null,
    secret_5_id: null,
    secret_6_id: null,
    secret_1_lv: null,
    secret_2_lv: null,
    secret_3_lv: null,
    secret_4_lv: null,
    secret_5_lv: null,
    secret_6_lv: null,
    _severSkills: [], // 容错有些技能（比如没有技能6，现在是技能1是0，技能6是有数据） 六道+1时候
    _tfSkill:[],

    ctor: function(cfg) {
        this.config = cfg;
        this.id = cfg.id;
        this.attackSpeed = cfg.speed;
        this.quality = Config.heroQuality[1][this.id];
        this._skills = [];
        this.beasts = [];
        this._equips = [];
        this._tacticSkills = [];
        this.secret_1_id = 0;
        this.secret_2_id = 0;
        this.secret_3_id = 0;
        this.secret_4_id = 0;
        this.secret_5_id = 0;
        this.secret_6_id = 0;
        this.secret_1_lv = 0;
        this.secret_2_lv = 0;
        this.secret_3_lv = 0;
        this.secret_4_lv = 0;
        this.secret_5_lv = 0;
        this.secret_6_lv = 0;
        this._severSkills = [];
        this.bagate_level = 0;
        this._ninjatools = [];
    },

    clone: function(newid) {
        if (newid == undefined)
        {
            newid = this.id;
        }
        var rtn = new Hero(this.config);
        rtn.id = newid;
        rtn.maxhp = this.maxhp;
        rtn.exp = this.exp;
        rtn.level = this.level;
        rtn.physicDmg = this.physicDmg;
        rtn.ccGuard = this.ccGuard;           // J384
        rtn.ccImmune = this.ccImmune;         // J414
        rtn.energyGuard = this.energyGuard;   // J384
        rtn.beastRule = this.beastRule;       // J408
        rtn.physicDef = this.physicDef;
        rtn.maxExp = this.maxExp;
        rtn.maxPower = this.maxPower;
        rtn.magicDmg = this.magicDmg;
        rtn.magicDef = this.magicDef;
        rtn.attackSpeed = this.attackSpeed;
        rtn.powerSpeed = this.powerSpeed;
        rtn.attackRange = this.attackRange;
        rtn.physicCirt = this.physicCirt;
        rtn.magicCirt = this.magicCirt;
        rtn._skills = this._skills.slice(0);
        rtn.quality = this.quality;
        rtn.has_awake = this.has_awake ? 1 : 0;
        rtn.skinWear = this.skinWear;   // J391: clone làm rơi skin ⇒ PvE/tháp/map hiện mô hình + hiệu ứng mặc định
        rtn._tacticSkills = this._tacticSkills.slice(0);
        rtn.gem_caps = this.gem_caps;
        rtn.new_gems_enabled = this.new_gems_enabled;

        return rtn;
    },

    // 已存在时更新
    update: function(data) {
        this.updateQuality(data);
        if (data.quality)
        {
            this.updateSkill(data);
            this.addEquip(data);
        }

        this.updateNinjaTool(data)
    },

    // 初始创建时
    initUpdate: function(data) {
        // Phải gán has_awake TRƯỚC initSkill → installAwakenSkill, nếu không replay arena mất skill thức tỉnh
        if (data && data.hasOwnProperty("has_awake")) {
            this.has_awake = data.has_awake ? 1 : 0;
        }
        this.updateQuality(data);
        this.initSkill(data);
        this.addEquip(data);
        this.updateNinjaTool(data)
        this.initTactics(data);
    },

    /**
     * 初始化秘籍技能
     * @param data
     */
    initTactics: function(data) {
        for (var i = 1; i < 7; i++)
        {
            var skill_id = data["secret_" + i + "_id"];
            if (skill_id > 0)
            {
                // J170: config thiếu ⇒ bỏ qua bí kíp đó thay vì ném lỗi (xem resolveTacticSkillConfig).
                var cfg = Hero.resolveTacticSkillConfig(skill_id);
                if (cfg) this._tacticSkills.push({cfg: cfg, level: data["secret_" + i + "_lv"]});
            }
        }

        this.updateNinjaToolTactics()
    },


    // 忍者道具更新秘籍
    updateNinjaToolTactics: function()
    {
        // 忍者道具
        for (var i = 1; i <= 6; i++)
        {
            var tool = this._ninjatools[i];
            if (tool)
            {
                var skill_id = tool.equipData.skill
                var skill = { cfg: Config.skill[skill_id], level: 1, isNinjaTool: true};
                this._tacticSkills.push(skill);
            }
        }
    },

    addSkill: function(skill) {
        this._skills.push(skill);
        this._skills.sort(function(a, b) {
            return a.config.getValByKey("priority") - b.config.getValByKey("priority");
        });
    },

    addSkillNoSort: function(skill)
    {
        this._skills.push(skill);
    },

    sortSkill: function()
    {
        this._skills.sort(function(a, b) {
            return a.config.getValByKey("priority") - b.config.getValByKey("priority");
        });
    },

    getSkills: function() {
        return this._skills;
    },

    getTacticSkills: function() {
        return this._tacticSkills;
    },

    initMaxSkills : function(data)
    {
        this.saveSeverSkill(data)

        for (var i = 1; i <= 5; i++)
        {
             if (data && data["skill_" + i + "_lv"] != null)
             {
                var oldlevel = data["skill_" + i + "_lv"]
                var newlevel = data["skill_" + (i+5) + "_lv"]
                var maxLevel = newlevel > oldlevel ? newlevel : oldlevel;

                data["skill_" + i + "_lv"] = maxLevel
                data["skill_" + (i + 5) + "_lv"] = maxLevel
             }
        }
    },

    saveSeverSkill: function(data)
    {
        for (var i = 1; i <= 10; i++)
        {
             if (data && data["skill_" + i + "_lv"] != null)
             {
                this._severSkills[i] = data["skill_" + i + "_lv"]
             }
         }

    },

    initSkill: function(data) {
        this.initMaxSkills(data)
        var skill0 = new Skill(Config.skill[this.config.id]); // 普攻
        skill0.setLevel(1);
        this._skills[0] = skill0;

        for (var i = 1; i <= 5; i++)
        {
            if (!Config.skill[this.config["skill_id_" + i]])
            {
                continue;
            }


            var skill = new Skill(Config.skill[this.config["skill_id_" + i]]);
            if (data && data["skill_" + i + "_lv"] > 0)
            {    // 服务器返回技能等级为0是未解锁
                skill.setLevel(data["skill_" + i + "_lv"]);
                skill.status = 0;
            } else
            {
                skill.setLevel(1);
                skill.status = Hero.RANK_LEVEL[i - 1];      // 解锁条件
            }
            this._skills[i] = skill;
        }

        this.installAwakenSkill();
        this.initReplaceSkill(data);
        this.initTFSkill(data);
        this.applyQualityGate();
    },

    /**
     * J206: quality_gate trong balance_patch.json — hàng kỹ năng có số vá (% sát thương, kết liễu...)
     * CHỈ dùng số vá khi tướng ĐẠT phẩm `min_q`; dưới mốc thì dùng lại các trường `below` (số cố định
     * gốc). Mốc phẩm bám dữ liệu (hero_quality_up: q12 thay ô 1 = ulti 30026/30751, q14 thay ô 3 =
     * 30023), KHÔNG if theo id tướng. Bản sao config chỉ thuộc tướng này, Config.skill dùng chung
     * không bị sửa; nâng phẩm giữa phiên thì trả lại hàng đã vá.
     */
    applyQualityGate: function() {
        var gate = (typeof BALANCE_PATCH !== "undefined" && BALANCE_PATCH) ? BALANCE_PATCH.quality_gate : null;
        if (!gate) return;
        var q = (this.quality && this.quality.quality) ? this.quality.quality : 0;
        for (var i = 0; i < this._skills.length; i++) {
            var sk = this._skills[i];
            if (!sk || !sk.config) continue;
            var base = sk.config.gateBase || sk.config;
            var g = gate[String(base.id)];
            if (!g || !g.below) continue;
            if (q >= (g.min_q || 0)) {
                if (base !== sk.config) sk.config = base;
                continue;
            }
            var cfg = Object.create(base);
            cfg.discryptObj = null;
            cfg.ispushtoCache = false;
            cfg.gateBase = base;
            for (var k in g.below) {
                if (!Object.prototype.hasOwnProperty.call(g.below, k)) continue;
                // Cột trong cfgEncryiptCols lưu giá trị ĐÃ MÃ HOÁ (zip_deflate) — phải ghi qua
                // setValByKey thì getValByKey mới giải ra đúng số; ghi thẳng sẽ ra -1/null.
                if (typeof cfg.setValByKey === "function") cfg.setValByKey(k, g.below[k]);
                else cfg[k] = g.below[k];
            }
            sk.config = cfg;
        }
    },

    installAwakenSkill: function() {
        //觉醒的特殊处理
        if (this.has_awake)
        {
            if (this.config.id == 10020)
            {
                //鸣人
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 10020)
                    {
                        this._skills[i].config = Config.skill[10021];
                    }
                    if (this.getSkills()[i].config.id == 20021)
                    {
                        this._skills[i].config = Config.skill[20026];
                    }
                    if (this.getSkills()[i].config.id == 20022)
                    {
                        this._skills[i].config = Config.skill[20027];
                    }
                    if (this.getSkills()[i].config.id == 20023)
                    {
                        this._skills[i].config = Config.skill[20028];
                    }
                }
            }

            if (this.config.id == 10030)
            {
                //佐助
                var nlv = 1;
                var sk = null;
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 10030)
                    {
                        sk = this._skills[i];
                        sk.config = Config.skill[10031];
                    }
                    if (this.getSkills()[i].config.id == 20036)
                    {
                        nlv = Math.max(1, this.getSkills()[i].getLevel());
                    }
                }
                sk.setLevel(nlv);
            }

            if (this.config.id == 10250)
            {
                //天天
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 10250)
                    {
                        this._skills[i].config = Config.skill[10251];
                    }
                    if (this.getSkills()[i].config.id == 20251)
                    {
                        this._skills[i].config = Config.skill[20256];
                    }
                    if (this.getSkills()[i].config.id == 20252)
                    {
                        this._skills[i].config = Config.skill[20257];
                    }
                    if (this.getSkills()[i].config.id == 20253)
                    {
                        this._skills[i].config = Config.skill[20258];
                    }
                }
            }


            if (this.config.id == 10190)
            {
                //白
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 20193)
                    {
                        this._skills[i].config = Config.skill[20196];
                    }
                }
            }


            if (this.config.id == 10050)
            {
                //卡卡西
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 20051)
                    {
                        this._skills[i].config = Config.skill[20056];
                    }
                }
            }

            if (this.config.id == 10260)
            {
                //手鞠
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 20263)
                    {
                        this._skills[i].config = Config.skill[20266];
                    }
                }
            }

            if (this.config.id == 10100)
            {
                //自来也
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 20101)
                    {
                        this._skills[i].config = Config.skill[20105];
                    }
                }
            }

            if (this.config.id == 10610)
            {
                //止水
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 20612)
                    {
                        this._skills[i].config = Config.skill[20616];
                    }
                }
            }

            if (this.config.id == 10160)
            {
                // 啊飞
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 20161)
                    {
                        this._skills[i].config = Config.skill[20166];
                    }
                }
            }

            if (this.config.id == 10640)
            {
                //红
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 20643)
                    {
                        this._skills[i].config = Config.skill[20647];
                    }
                }
            }

            if (this.config.id == 10620)
            {
                //大和
                for (var i = 0; i < this.getSkills().length; i++)
                {
                    if (this.getSkills()[i].config.id == 20624)
                    {
                        this._skills[i].config = Config.skill[20626];
                    }
                }
            }
        }

    },

    initReplaceSkill: function(heroData)
    {
        for (var k in Config.hero_quality_up)
        {
            var quilityData = Config.hero_quality_up[k]
            if(quilityData.is_open == 1 &&  quilityData.del_skill > 0 && k < this.quality.quality)
            {
                var level = heroData["skill_" + quilityData.new_skill + "_lv"] || 0

                if (level == 0 ||this.config["skill_id_" + quilityData.new_skill] == 0 || !Config.skill[this.config["skill_id_" + quilityData.new_skill]])
                {
                    continue;
                }
                var orgSkill = this._skills[quilityData.del_skill]
                var skill = new Skill(Config.skill[this.config["skill_id_" + quilityData.new_skill]]);
                skill.setLevel(level);
                skill.status = 0;      // 解锁条件
                skill.orgSkillId = orgSkill.id
                this._skills[quilityData.del_skill] = skill;
            }

        }

    },

    initTFSkill: function(heroData) {
        if(!this.config["skill_id_11"] || this.config["skill_id_11"] == 0)
        {
            return;
        }

        this._tfSkill = [];

        var skill_11 = new Skill(Config.skill[this.config["skill_id_11"]]);
        skill_11.setLevel(heroData.skill_11_lv);
        skill_11.status = 0;      // 解锁条件
        this._tfSkill.push(skill_11);

        var skill_12 = new Skill(Config.skill[this.config["skill_id_12"]]);
        skill_12.setLevel(heroData.skill_12_lv);
        skill_12.status = 0;      // 解锁条件
        this._tfSkill.push(skill_12);

        // BattleUnit appends auxiliary skills after the five regular skills.
        // Remove talents by identity; slot 6 may contain an auxiliary skill.
        for (var i = this._skills.length - 1; i >= 6; i--) {
            var current = this._skills[i];
            if (!current || current.config.id == this.config.skill_id_11 || current.config.id == this.config.skill_id_12) {
                this._skills.splice(i, 1);
            }
        }
        var selTf = heroData.sel_tf_skill;
        this._selTfSkill = null;
        if (selTf != this.config.skill_id_11 && selTf != this.config.skill_id_12) {
            return;
        }
        var tfSkill = this.config.skill_id_11 == selTf ? skill_11 : skill_12;
        this._skills.push(tfSkill);
        this._selTfSkill = tfSkill;
    },

    getTFSkill: function(){
        return this._tfSkill;
    },

    setSelTfSkill : function(skillId){
        var selected = null;
        for (var i = 0; i < (this._tfSkill || []).length; i++) {
            if (this._tfSkill[i].config.id == skillId) {
                selected = this._tfSkill[i];
                break;
            }
        }
        // A talent switch must update the actual battle skill list as well as its marker.
        for (var j = this._skills.length - 1; j >= 0; j--) {
            var skill = this._skills[j];
            if (skill && (skill.config.id == this.config.skill_id_11 || skill.config.id == this.config.skill_id_12)) {
                this._skills.splice(j, 1);
            }
        }
        this._selTfSkill = selected;
        if (selected) this._skills.push(selected);
    },
    getSelTfSkill: function(){
        return this._selTfSkill;
    },

    initMaxSeverSkills : function(data)
    {
        for (var i = 1; i <= 5; i++)
        {
             if (data && data["skill_" + i] != null)
             {
                var oldlevel = data["skill_" + i]
                var newlevel = data["skill_" + (i+5)]
                var maxLevel = newlevel > oldlevel ? newlevel : oldlevel;

                data["skill_" + i] = maxLevel
                data["skill_" + (i + 5)] = maxLevel
             }
        }
    },

    initReplaceSeverSkill: function(data)
    {
        for (var k in Config.hero_quality_up)
        {
            var quilityData = Config.hero_quality_up[k]
            if(quilityData.is_open == 1 &&  quilityData.del_skill > 0 && k < this.quality.quality)
            {
                var level = data["skill_" + quilityData.new_skill] || 0

                if (level == 0 || this.config["skill_id_" + quilityData.new_skill] == 0 || !Config.skill[this.config["skill_id_" + quilityData.new_skill]])
                {
                    continue;
                }
                var orgSkillId = this.config["skill_id_"+ quilityData.del_skill]
                var skill = new Skill(Config.skill[this.config["skill_id_" + quilityData.new_skill]]);
                skill.setLevel(level);
                skill.status = 0;      // 解锁条件
                skill.orgSkillId = orgSkillId
                this._skills[quilityData.del_skill] = skill;
            }

        }
    },

    initServerTFSkill: function(heroData) {
        if(!heroData.sel_tf_skill || heroData.sel_tf_skill == 0)
        {
            return;
        }

        var selTf = heroData.sel_tf_skill;
        var tfSkillLv = this.config["skill_id_11"] == selTf ? heroData["skill_11"] : heroData["skill_12"];
        var tfSkill = new Skill(Config.skill[selTf]);
        tfSkill.setLevel(tfSkillLv);
        tfSkill.status = 0;      // 解锁条件

        this._skills.push(tfSkill);
        this._selTfSkill = tfSkill;
    },


    updateSkill: function(data) {
        this.initMaxSkills(data)
        for (var i in this._skills)
        {
            var index = this._skills[i].config.quality;
            if (index == 0 || index == 6)
                continue;
            if (data["skill_" + index + "_lv"] > 0)
            {        // >0 技能解锁
                this._skills[i].setLevel(data["skill_" + index + "_lv"]);
                this._skills[i].status = 0;
            } else
            {
                this._skills[i].setLevel(1);
                this._skills[i].status = Hero.RANK_LEVEL[index - 1];      // 解锁条件
            }
        }

        this.initReplaceSkill(data)
        this.initTFSkill(data);
        this.applyQualityGate();
    },

    updateNinjaTool: function(data) {

        if(data.ninja_tool_1 != undefined)
        {
            this._ninjatools = [];
            this._ninjatools[1] = data.ninja_tool_1 > 0 ? new NinjaTool(Config.ninja_tool[data.ninja_tool_1]) : null;
            this._ninjatools[2] = data.ninja_tool_2 > 0 ? new NinjaTool(Config.ninja_tool[data.ninja_tool_2]) : null;
            this._ninjatools[3] = data.ninja_tool_3 > 0 ? new NinjaTool(Config.ninja_tool[data.ninja_tool_3]) : null;
            this._ninjatools[4] = data.ninja_tool_4 > 0 ? new NinjaTool(Config.ninja_tool[data.ninja_tool_4]) : null;
            this._ninjatools[5] = data.ninja_tool_5 > 0 ? new NinjaTool(Config.ninja_tool[data.ninja_tool_5]) : null;
            this._ninjatools[6] = data.ninja_tool_6 > 0 ? new NinjaTool(Config.ninja_tool[data.ninja_tool_6]) : null;
        }

    },

    getNinjaTool : function(){
        return this._ninjatools || []
    },


    addEquip: function(data) {
        if(this.quality.quality >= Hero.QUALITY_MAX_QUALITY)
        {
            this._equips = null
            return
        }
        else
        {
            this._equips = [];
            this._equips[1] = new Equip(Config.equip[this.quality.equip_1]);
            this._equips[2] = new Equip(Config.equip[this.quality.equip_2]);
            this._equips[3] = new Equip(Config.equip[this.quality.equip_3]);
            this._equips[4] = new Equip(Config.equip[this.quality.equip_4]);
            this._equips[5] = new Equip(Config.equip[this.quality.equip_5]);
            this._equips[6] = new Equip(Config.equip[this.quality.equip_6]);
        }


        this.updateStatus(data);
    },

    updateStatus: function(data) {
        this._equips[1].status = data.equip_1;
        this._equips[2].status = data.equip_2;
        this._equips[3].status = data.equip_3;
        this._equips[4].status = data.equip_4;
        this._equips[5].status = data.equip_5;
        this._equips[6].status = data.equip_6;
    },

    getEquip: function() {
        return this._equips;
    },

    // 计算战斗力  // 血*0.1+攻*0.6+防*0.3+查克拉*0.6+查克拉防*0.3+暴击*25+法术暴击*25+技能总等级*4

    getPower: function() {
        var unzipobj = null;

        if (this.link)
        {
            unzipobj = this;
        } else
        {
            unzipobj = this.getUnzipObj();
        }

        var power = unzipobj.maxhp * 0.1 + unzipobj.physicDmg * 0.6 + unzipobj.physicDef * 0.3 + unzipobj.magicDmg * 0.6 + unzipobj.magicDef * 0.3 + unzipobj.physicCirt * 25 + unzipobj.magicCirt * 25 + this.getAllSKillLevel() * 4;

        // 秘籍附加战斗力
        for (var i = 0; i < unzipobj._tacticSkills.length; i++)
        {
            if(!unzipobj._tacticSkills[i].isNinjaTool && Hero.gemSkillEnabled(unzipobj, unzipobj._tacticSkills[i].cfg))
            {
                var level = unzipobj._tacticSkills[i].level;
                var quality = unzipobj._tacticSkills[i].cfg.quality;
                var tactic = Config.equip_level[level][quality];

                if(tactic)
                {
                    power += tactic.fight_value;
                }
            }

        }


        // 忍者道具战力
        for(var i = 1; i <= 6; i++)
        {
            if(this._ninjatools[i])
            {
                var tool = this._ninjatools[i];
                power += tool.equipData.fight_value;
            }

        }

        // Display/ranking only: combat applies these buffs separately at battle start.
        power += Hero.getGemStatPower(unzipobj);
        return parseInt(power);
    },

    // 获得所有技能等级之和
    getAllSKillLevel: function() {
        var num = 0;
        for (var i in this._skills)
        {
            var index = this._skills[i].config.quality;
            if (index == 0)
                continue;
            if (this._skills[i].status == 0)
                num += this._skills[i].getLevel();
        }

        return num;
    },

    getSkillLevelBySkillConfigId: function(id) {
        var rtn = 0;
        for (var i in this._skills)
        {
            if (this._skills[i].config.id == id)
            {
                rtn = this._skills[i].getLevel();
                break;
            }
        }
        return rtn;
    },

    getSkillBySkillConfigId: function(id) {
        var rtn = null;
        for (var i in this._skills)
        {
            if (this._skills[i].config.id == id)
            {
                rtn = this._skills[i];
                break;
            }
        }
        return rtn;
    },

    updateQuality: function(data) {
        if (data.hasOwnProperty("gem_caps")) this.gem_caps = data.gem_caps;
        if (data.hasOwnProperty("new_gems_enabled")) this.new_gems_enabled = data.new_gems_enabled;
        if (data.beast)
        {
            this.beast = data.beast;
            for (var i = 0; i < micol.length; i++)
            {
                if ("beast" == micol[i])
                {
                    this["beast"] = zip_deflate(this["beast"]);
                }
            }
        }
        if (data.lv)
        {
            this.level = data.lv;
            for (var i = 0; i < micol.length; i++)
            {
                if ("level" == micol[i])
                {
                    this["level"] = zip_deflate(this["level"]);
                }
            }
        }

        this.maxExp = Config.heroLevel[this.level].upg_exp;

        if (data.hasOwnProperty("exp"))
        {
            this.exp = data.exp > this.maxExp ? this.maxExp : data.exp;
            for (var i = 0; i < micol.length; i++)
            {
                if ("exp" == micol[i])
                {
                    this["exp"] = zip_deflate(this["exp"]);
                }
            }
        }

        if (data.atk !== undefined)
        {
            this.physicDmg = data.atk;
            for (var i = 0; i < micol.length; i++)
            {
                if ("physicDmg" == micol[i])
                {
                    this["physicDmg"] = zip_deflate(this["physicDmg"]);
                }
            }
        }
        // J384: hai cờ riêng của Boss Guild (guild_boss.js teamFor); không có cờ ⇒ giữ nguyên hành vi cũ
        if (data.cc_guard !== undefined) this.ccGuard = data.cc_guard ? 1 : 0;
        if (data.cc_immune !== undefined) this.ccImmune = data.cc_immune ? 1 : 0;   // J414
        if (data.energy_guard !== undefined) this.energyGuard = data.energy_guard ? 1 : 0;
        if (data.beast_rule !== undefined) this.beastRule = Number(data.beast_rule) || 0;   // J408
        if (data.def !== undefined)
        {
            this.physicDef = data.def;
            for (var i = 0; i < micol.length; i++)
            {
                if ("physicDef" == micol[i])
                {
                    this["physicDef"] = zip_deflate(this["physicDef"]);
                }
            }
        }
        if (data.hp !== undefined)
        {
            this.maxhp = data.hp;
            for (var i = 0; i < micol.length; i++)
            {
                if ("maxhp" == micol[i])
                {
                    this["maxhp"] = zip_deflate(this["maxhp"]);
                }
            }
        }
        if (data.mp !== undefined)
        {
            this.magicDmg = data.mp;
            for (var i = 0; i < micol.length; i++)
            {
                if ("magicDmg" == micol[i])
                {
                    this["magicDmg"] = zip_deflate(this["magicDmg"]);
                }
            }
        }
        if (data.mp_def !== undefined)
        {
            this.magicDef = data.mp_def;
            for (var i = 0; i < micol.length; i++)
            {
                if ("magicDef" == micol[i])
                {
                    this["magicDef"] = zip_deflate(this["magicDef"]);
                }
            }
        }

        if (data.cri !== undefined)
        {
            this.physicCirt = parseFloat(data.cri.toFixed(2));
            for (var i = 0; i < micol.length; i++)
            {
                if ("physicCirt" == micol[i])
                {
                    this["physicCirt"] = zip_deflate(this["physicCirt"]);
                }
            }
        }
        if (data.mp_cri !== undefined)
        {
            this.magicCirt = parseFloat(data.mp_cri.toFixed(2));
            for (var i = 0; i < micol.length; i++)
            {
                if ("magicCirt" == micol[i])
                {
                    this["magicCirt"] = zip_deflate(this["magicCirt"]);
                }
            }
        }

        if (typeof (this.attackSpeed) == "number" && this.attackSpeed > 0)
        {
            for (var i = 0; i < micol.length; i++)
            {
                if ("attackSpeed" == micol[i])
                {
                    this["attackSpeed"] = zip_deflate(this["attackSpeed"]);
                }
            }
        }

        if (data.quality)
        {
            this.quality = Config.heroQuality[data.quality][data.hero_id];
        }
        // J366: skin đang mặc (server gửi `skin` khi hệ thống Skin bật) ⇒ mô hình trong trận (Hero.getModelId).
        if (data.skin !== undefined) this.skinWear = Number(data.skin) || 0;

        if (data.bagate_level)
        {
            this.bagate_level = data.bagate_level;
            for (var i = 0; i < micol.length; i++)
            {
                if ("bagate_level" == micol[i])
                {
                    this["bagate_level"] = zip_deflate(this["bagate_level"]);
                }
            }
        }
    },

    getUnzipObj: function() {
        //未拥有
        if (this.status == Hero.HERO_NONE)
        {
            return this;
        }
        var rtn = new Hero(this.config);
        for (var n in this)
        {
            if (n == "__instanceId")
            {
                continue;
            }
            for (var i = 0; i < micol.length; i++)
            {
                if (n == micol[i])
                {
                    rtn[n] = zip_inflate(this[n]);
                    break;
                } else
                {
                    rtn[n] = this[n];
                }
            }
        }
        rtn.link = this;
        return rtn;
    },

    isFemale: function() {
        if (this.female >= 0)
        {
            return this.female == 1;
        }
        this.female = 0;
        for (var i = 0; i < womanHero.length; i++)
        {
            if (this.config.id == womanHero[i])
            {
                this.female = 1;
                break;
            }
        }
        return this.female == 1;
    },

    dataClone: function(obj) {
        this.id = obj.id;
        this.maxhp = obj.maxhp;
        this.level = obj.level;
        this.physicDmg = obj.physicDmg;
        this.physicDef = obj.physicDef;
        this.maxPower = obj.maxPower ? obj.maxPower : 100;
        this.magicDmg = obj.magicDmg;
        this.magicDef = obj.magicDef;
        this.attackSpeed = obj.attackSpeed;
        this.powerSpeed = obj.powerSpeed;
        this.attackRange = obj.attackRange;
        this.physicCirt = obj.physicCirt;
        this.magicCirt = obj.magicCirt;
        this.has_awake = obj.has_awake;
        if (obj.skinWear !== undefined) this.skinWear = obj.skinWear;   // J391
        this.quality = Config.heroQuality[obj.quality.split("_")[0]][obj.quality.split("_")[1]];
        this._skills = new Array();
        for (var i = 0; i < obj._skills.length; i++)
        {
            var nsk = new Skill(Config.skill[obj._skills[i].config]);
            nsk.dataClone(obj._skills[i]);
            this._skills.push(nsk);
        }
    }
});

// J365b: các icon này KHÔNG có model thức tỉnh (icon+1) trong res/character — quân triệu hồi/phân thân/thú thông linh nhận phẩm thức tỉnh của người gọi ⇒ dùng model gốc (lỗi màn đen xem lại LSV 7v7).
Hero.NO_AWAKEN_MODEL = {"10381":1,"10541":1,"10621":1,"10961":1,"15201":1,"15211":1,"15231":1,"15241":1,"15251":1,"15261":1,"15271":1,"15281":1,"15313":1,"16101":1,"16201":1,"16301":1,"16401":1,"16501":1,"17020":1,"17030":1,"17070":1,"17080":1,"18005":1};

// 获取英雄觉醒icon_id(传hero)
Hero.getBaseAwakenIconId = function(hero) {
    var icon_id = hero.config.icon;
    if (hero.quality.quality >= Hero.QUALITY_JUEXING && !Hero.NO_AWAKEN_MODEL[String(hero.config.icon)])
    {
        icon_id = (parseInt(hero.config.icon) + 1).toString();
    }
    return icon_id;
};

// J415: chân dung theo skin đang mặc. Trả "<id>s<skin>" nếu skin có ảnh đầu (Hero.SKIN_HEADS) và frame "head_<id>s<skin>.jpg"
// dựng được từ res/skin_art/heads/head_<id>s<skin>.png (nạp lười, 100x100); mọi lỗi ⇒ id gốc. Chỉ dùng cho tên "#head_<id>.jpg" —
// mô hình/skeleton dùng getBaseAwakenIconId (getModelId) để khỏi thành "10710s1s1".
Hero.SKIN_HEADS = { "10190s1": 1, "10191s1": 1, "10710s1": 1, "10711s1": 1, "11000s1": 1, "11001s1": 1 };
// J435c (web): textureCache.addImage trên web là BẤT ĐỒNG BỘ ⇒ frame từ texture chưa nạp ⇒ ô/nút đầu cỡ 0 ở MỌI màn
// (Đấu trường, Tranh Bá…) lần đầu mở. Chỉ đăng ký frame khi texture ĐÃ nạp; chưa nạp ⇒ trả false (dùng đầu gốc) và nạp nền.
Hero._skinHeadReg = function(key) {
    var frame = "head_" + key + ".jpg";
    if (cc.spriteFrameCache.getSpriteFrame(frame)) return true;
    var tex = cc.textureCache.addImage("res/skin_art/heads/head_" + key + ".png");
    if (!tex) return false;
    var reg = function() {
        if (!cc.spriteFrameCache.getSpriteFrame(frame))
            cc.spriteFrameCache.addSpriteFrame(new cc.SpriteFrame(tex, cc.rect(0, 0, 100, 100)), frame);
    };
    if (typeof tex.isLoaded === "function" && !tex.isLoaded()) {
        if (!tex._j435wait && tex.addEventListener) { tex._j435wait = 1; tex.addEventListener("load", reg); }
        return false;
    }
    reg();
    return true;
};
// Nạp sẵn 6 đầu skin khi vào làng ⇒ mở màn chọn ninja là có ngay đầu skin.
Hero.preloadSkinHeads = function() {
    try { for (var k in Hero.SKIN_HEADS) Hero._skinHeadReg(k); } catch (e) { /* bỏ */ }
    // Cùng gốc: khung avatar tĩnh 801..811 (Player.getFrame dựng frame từ tệp rời) ⇒ nạp sẵn để nút dùng khung không cỡ 0.
    try { var l = []; for (var f = 801; f <= 811; f++) l.push("res/avatar_frames/" + f + ".png"); cc.loader.load(l, function() {}); } catch (e2) { /* bỏ */ }
};
Hero.getHeroAwakenIconId = function(hero) {
    var base = Hero.getBaseAwakenIconId(hero);
    try {
        var w = Number(hero && hero.skinWear), key = base + "s" + w;
        if (!w || !Hero.SKIN_HEADS[key]) return base;
        var frame = "head_" + key + ".jpg";
        if (!cc.spriteFrameCache.getSpriteFrame(frame) && !Hero._skinHeadReg(key)) return base;
        return cc.spriteFrameCache.getSpriteFrame(frame) ? key : base;
    } catch (e) { return base; }
};

// J366: mã MÔ HÌNH trong trận = mã thức tỉnh + hậu tố skin nếu có bộ hình skin (res/character/*_<id>s<skin>).
// KHÔNG gộp vào getHeroAwakenIconId: hàm đó còn làm tên icon đầu (#head_<id>.jpg) ở >80 chỗ.
Hero.SKIN_MODELS = { "10190s1": 1, "10191s1": 1, "10560s1": 1, "10560s2": 1, "10560s3": 1, "10561s1": 1, "10561s2": 1, "10561s3": 1, "10650s1": 1, "10651s1": 1, "10710s1": 1, "10711s1": 1, "10960s1": 1, "10961s1": 1, "11000s1": 1, "11001s1": 1 };   // J409: + Black Zetsu s1-3, Rin, Toneri, Naruto Hokage, Boruto (Tsunade 10790 chưa bật: skin thiếu attack6 của 10791)
Hero.getModelId = function(hero) {
    var id = Hero.getBaseAwakenIconId(hero);
    var w = hero && Number(hero.skinWear);
    return (w && Hero.SKIN_MODELS[id + "s" + w]) ? id + "s" + w : id;
};

// J366: hiệu ứng chiêu của skin (res/character/*_effect_<id>s<skin>): chỉ id có trong bảng này mới đổi; thiếu ⇒ giữ id gốc.
Hero.SKIN_HIT_SNOW = { "10190s1": 1, "10191s1": 1, "10710s1": 1, "10711s1": 1, "11000s1": 1, "11001s1": 1 };   // J366: skin có tuyết rơi khi đòn trúng (SkinHitSnow)
Hero.SKIN_FX = { "1036s1": 1, "1037s1": 1, "1038s1": 1, "1048s1": 1 };
// J409: skin băng (Boruto Băng Tuyết): shader res/skin_shaders/ice_skin.* trên mọi mảnh thân; không có GLProgram/shaderCache
// (canvas, native thiếu API) hoặc compile lỗi ⇒ tint cc.color fallback. Bỏ slot "shadow" và slot tên "x_*".
Hero.SKIN_ICE = { "11000s1": [180, 225, 255], "11001s1": [180, 225, 255] };
Hero.getSkinIceProgram = function() {
    if (Hero._skinIceProgram !== undefined) return Hero._skinIceProgram;
    Hero._skinIceProgram = null;
    try {
        if (!cc.GLProgram || !cc.shaderCache || (cc._renderType !== undefined && cc._renderType !== cc.game.RENDER_TYPE_WEBGL && !cc.sys.isNative)) return null;
        var pr = new cc.GLProgram("res/skin_shaders/ice_skin.vsh", "res/skin_shaders/ice_skin.fsh");
        pr.addAttribute(cc.ATTRIBUTE_NAME_POSITION, cc.VERTEX_ATTRIB_POSITION);
        pr.addAttribute(cc.ATTRIBUTE_NAME_COLOR, cc.VERTEX_ATTRIB_COLOR);
        pr.addAttribute(cc.ATTRIBUTE_NAME_TEX_COORD, cc.VERTEX_ATTRIB_TEX_COORDS);
        if (pr.link() === false) return null;
        pr.updateUniforms();
        cc.shaderCache.addProgram(pr, "skin_ice_j409");
        Hero._skinIceProgram = pr;
    } catch (e) { Hero._skinIceProgram = null; }
    return Hero._skinIceProgram;
};
// model: "11000s1". Gọi từ DragonBonesNode.create (mọi nơi dựng mô hình: trận, phát lại, màn ninja, xem trước skin).
Hero.applySkinIce = function(node, model) {
    var rgb = Hero.SKIN_ICE[model];
    if (!rgb || !node || node._skinIceModel === model || !node.getArmature) return node;
    try {
        var arm = node.getArmature(), pr = Hero.getSkinIceProgram();
        if (!arm || !arm.getSlots) return node;
        arm.getSlots().forEach(function(slot) {
            var nm = String(slot.name || "");
            if (nm === "shadow" || nm.indexOf("x_") === 0 || !slot.getDisplayList) return;
            slot.getDisplayList().forEach(function(d) {
                if (!d) return;
                try {
                    if (pr && d.setShaderProgram) { d.setShaderProgram(pr); if (d.setColor) d.setColor(cc.color(255, 255, 255)); }
                    else if (d.setColor) d.setColor(cc.color(rgb[0], rgb[1], rgb[2]));
                } catch (e1) { try { if (d.setColor) d.setColor(cc.color(rgb[0], rgb[1], rgb[2])); } catch (e2) { } }
            });
        });
        node._skinIceModel = model;
    } catch (e) { }
    return node;
};
Hero.getSkinFxId = function(hero, fxId) {
    try {
        var w = hero && Number(hero.skinWear);
        if (w && fxId && Hero.SKIN_FX[fxId + "s" + w]) return fxId + "s" + w;
    } catch (e) { }
    return fxId;
};

Hero.getIconByHeroIdNQuality = function(heroId, quality) {
    var heroConfig = Config.hero[parseInt(heroId)];
    if (!heroConfig) return null;
    var icon_id = heroConfig.icon;
    if (quality >= Hero.QUALITY_JUEXING)
    {
        icon_id = (parseInt(icon_id) + 1).toString();
    }
    return icon_id;
};

Hero.createMercenaryHero = function(obj) {
    var hero = MonsterUnitGenerater.gen(obj.hero_id, obj.quality, obj.lv, 0);
    hero.hero.ischoosed = false;
    hero.hero.status = Hero.HERO_HAD;
    hero.hero.idle = Hero.CAMP_STATUS;
    hero.hero.id = obj.player_id * Hero.Hire_ID_BASE + obj.hero_id;
    hero.hero.attackSpeed = zip_deflate(hero.hero.attackSpeed);
    hero.hero.magicCirt = zip_deflate(obj.mp_cri);
    hero.hero.magicDef = zip_deflate(obj.mp_def);
    hero.hero.magicDmg = zip_deflate(obj.mp);
    hero.hero.physicCirt = zip_deflate(obj.cri);
    hero.hero.physicDef = zip_deflate(obj.def);
    hero.hero.physicDmg = zip_deflate(obj.atk);

    hero.hero.has_awake = obj.has_awake;

    hero.hero.maxhp = zip_deflate(obj.hp);
    hero.setMaxHp(obj.hp);

    hero.hero.hp = zip_deflate(obj.hp);
    hero.setHp(obj.hp);

    //            hero.hero.maxhp = zip_deflate(obj.maxhp);
    hero.hero.exp = zip_deflate(obj.exp);
    hero.hero.maxExp = gamePlayer.levelCfg(obj.lv).upg_exp;
    //var skill_lv = 0;
    //for(var j = 1; j < 5; j++)
    //{
    //    for(var u = 0; u < hero.hero._skills.length; u++)
    //    {
    //        skill_lv = 0;
    //        if(hero.hero._skills[u].config.quality == j) {
    //            if(j == 1)
    //                skill_lv = obj.skill_1_lv;
    //            else if(j == 2)
    //                skill_lv = obj.skill_2_lv;
    //            else if(j == 3)
    //                skill_lv = obj.skill_3_lv;
    //            else
    //                skill_lv = obj.skill_4_lv;
    //        }
    //        if(skill_lv == undefined)
    //            skill_lv = 0;
    //
    //        if(skill_lv>0){
    //            hero.hero._skills[u].setLevel(skill_lv);
    //            hero.hero._skills[u].status = 0;
    //        }
    //    }
    //}

    hero.hero.initSkill(obj);

    return hero.hero;
};

Hero.TYPE_EARTH = 1;  //土
Hero.TYPE_WIND = 2;   //风
Hero.TYPE_FIRE = 3;   //火
Hero.TYPE_WATER = 4;  //水
Hero.TYPE_BODY = 5;   //体

Hero.EQUIP_WOOD = 1;        //木
Hero.EQUIP_FIRE = 2;        //火
Hero.EQUIP_WATER = 3;       //水
Hero.EQUIP_EARTH = 4;       //土
Hero.EQUIP_WIND = 5;        //风
Hero.EQUIP_THUNDER = 6;     //雷

Hero.TROOP_ALL = 0;         //所有排
Hero.TROOP_FRONT = 1;       //前排
Hero.TROOP_MIDDLE = 2;      //中排
Hero.TROOP_LAST = 3;        //后排
Hero.TROOP_HIRE = 4;        //佣兵
Hero.TROOP_TAIL = 5;        //尾兽

Hero.RANK_LOW = 1;          //下忍
Hero.RANK_MIDDLE = 2;       //中忍
Hero.RANK_HIGHT = 4;        //上忍
Hero.RANK_MAX = 7;          //影
//Hero.QUALITY_MAX = 11;
Hero.QUALITY_LIUDAO = 11;   // 六道
Hero.QUALITY_JUEXING = 12;  // 六道 + 1
Hero.QUALITY_AWAKENONE = 13;// 觉醒 + 1
Hero.QUALITY_AWAKENTWO = 14;// 觉醒 + 2
Hero.QUALITY_SUPER_AWAKENONE = 15;// 超觉醒 + 1
Hero.QUALITY_SUPER_AWAKETWO = 16;// 超觉醒 + 2
Hero.QUALITY_SUPER_AWAKETHERR = 17;// 超觉醒 + 3
Hero.QUALITY_MAX_QUALITY = 17

// 忍者等级
Hero.RANK_LEVEL = [Hero.RANK_LOW, Hero.RANK_MIDDLE, Hero.RANK_HIGHT, Hero.RANK_MAX, Hero.QUALITY_JUEXING];
Hero.QUALITY_NAME = ["", LANSTR.ninja_low, LANSTR.ninja_middle, LANSTR.ninja_middle + "+1", LANSTR.ninja_hight, LANSTR.ninja_hight + "+1", LANSTR.ninja_hight + "+2", LANSTR.ninja_ying, LANSTR.ninja_ying + "+1", LANSTR.ninja_ying + "+2", LANSTR.ninja_ying + "+3", LANSTR.ninja_liudao, LANSTR.ninja_liudao + "+1"];


Hero.ACTION_NAME = ["win", "attack1", "attack2", "attack3", "attack4"];

Hero.HERO_NONE = 0;         //未获得
/**
 * Ngọc (gem_1..6_id/lv) của ninja ĐỊCH: chép đúng __gems trong server/battle/engine_node.js (nguồn chuẩn PvP).
 * Gọi NGAY SAU hero.initUpdate(rec). Chèn vào _tacticSkills trước phần tử isNinjaTool đầu tiên (không có thì cuối), giữ thứ tự 1..6.
 */
Hero.applyFoeGems = function(hero, rec) {
    var gems = [];
    for (var i = 1; i <= 6; i++) if (rec['gem_' + i + '_id'] > 0 && rec['gem_' + i + '_lv'] > 0) {
        // J170: config thiếu (máy chưa cập nhật nóng) ⇒ BỎ QUA viên đó, không chèn `cfg: null`.
        var equipment = Config.equip[rec['gem_' + i + '_id']];
        if (hero.new_gems_enabled === false && equipment && Number(equipment.skill_pos) >= 4) continue;
        var cfg = Hero.resolveTacticSkillConfig(rec['gem_' + i + '_id']);
        if (!cfg) continue;
        gems.push({cfg: cfg, level: rec['gem_' + i + '_lv']});
    }
    if (!gems.length) return;
    var t = hero._tacticSkills, at = t.length;
    for (var j = 0; j < t.length; j++) if (t[j].isNinjaTool) { at = j; break; }
    Array.prototype.splice.apply(t, [at, 0].concat(gems));
};

Hero.HERO_HAD = 1;          //已获得

Hero.TF_SKILL_INDEX = 6;    // 天赋技能位置

Hero.IDLE_STATUS = 0;       // 闲置
Hero.CAMP_STATUS = 1;       // 公会  派遣中
Hero.MINING_STATUS = 2;     // 据点  防守中
Hero.Hire_ID_BASE = 100000; // 佣兵id基数（用于判定英雄是否为佣兵）
Hero.heroLimit1 = [10010,10020,10030,10040,10050,10070,10080,10100,10130,10180,10200,
10210,10220,10230,10250,10270,10300,10390,10400,10410,10420,10460,10470,10540,10550,10610,10620,10640,10650,10740,10750,10760,10790,10810] //仅限木叶
Hero.heroLimit2 = [10060,10090,10170,10190,10240,10260,10430,10440,10450,10480,10490,10500,10510,10530,10600,10630,10670,10680,10690,10770,10820,10830] //仅限其他忍村
Hero.heroLimit3 = [10110,10120,10140,10150,10160,10280,10290,10310,10320,10330,10340,10350,10360,10370,10380,10520,10560,10570,10590,10660,10700,10710,10720,10730,10780,10800] // 仅限晓和其他组织

/** Resolve database equipment IDs and legacy replay skill IDs to the same secret buff.
 *  J170: config thiếu (máy chưa cập nhật nóng mà server đã bật đá mới) ⇒ trả null để nơi gọi BỎ QUA,
 *  không ném lỗi làm chết màn Ngọc / trận. */
Hero.resolveTacticSkillConfig = function(id) {
    var equipment = Config.equip[id];
    // Secret equipment IDs can collide with unrelated combat skill IDs.
    var config = equipment && (equipment.type == 2 || equipment.type == 3) ? Config.skill[equipment.skill] : Config.skill[id];
    return config || null;
};

/** J170: trần TỔNG tỉ lệ cộng từ ĐÁ (không cắt kỹ năng) — khớp `work/server/secrets_store.js GEM_CAP`. */
Hero.GEM_CAP = {crit: 0.4, dodge: 0.4, vampire: 0.3};
Hero.gemCap = function(hero, key) {
    var value = hero && hero.gem_caps && hero.gem_caps[key];
    return value !== undefined && value !== null && isFinite(Number(value))
        ? Math.max(0, Number(value)) : Hero.GEM_CAP[key];
};
Hero.gemSkillEnabled = function(hero, cfg) {
    return !(hero && hero.new_gems_enabled === false && Hero.isGemSkillConfig(cfg)
        && (cfg.getValByKey('var_1_effect') == 59 || cfg.getValByKey('var_1_effect') == 60 || cfg.getValByKey('var_1_effect') == 58 || cfg.getValByKey('var_1_effect') == 32));
};
/** id skill của trang bị NGỌC (type 3), dựng lại khi Config.equip đổi (balance patch). */
Hero.gemSkillIds = function() {
    if (Hero._gemEquipSource !== Config.equip) {
        Hero._gemEquipSource = Config.equip;
        Hero._gemSkillIds = {};
        for (var id in Config.equip) {
            var equip = Config.equip[id];
            if (equip && equip.type == 3) Hero._gemSkillIds[equip.skill] = true;
        }
    }
    return Hero._gemSkillIds;
};
/** cfg này có phải kỹ năng của NGỌC không — BattleUnit dùng để áp trần riêng cho phần cộng từ đá. */
Hero.isGemSkillConfig = function(cfg) {
    return !!(cfg && cfg.id !== undefined && Hero.gemSkillIds()[cfg.id]);
};

/** Value only the gem bonuses on the unbuffed hero sheet; never mutate combat stats. */
Hero.getGemStatPower = function(hero) {
    Hero.gemSkillIds();
    var fields = {3: 'maxhp', 4: 'magicDmg', 7: 'physicDmg', 8: 'physicDef', 9: 'magicDef'};
    // J170: 59/60 = bạo kích — cộng dồn tỉ lệ (không nhân), có trần `Hero.GEM_CAP.crit`; khớp
    // `hero_snapshot.gemStatPower` phía server để chiến lực 2 bên bằng nhau.
    var rateFields = {59: 'physicCirt', 60: 'magicCirt'};
    var weights = {maxhp: 0.1, magicDmg: 0.6, physicDmg: 0.6, physicDef: 0.3, magicDef: 0.3, physicCirt: 25, magicCirt: 25};
    var values = {}, key;
    for (key in weights) values[key] = hero[key];
    var critGain = {physicCirt: 0, magicCirt: 0};
    var tactics = hero._tacticSkills || [];
    for (var i = 0; i < tactics.length; i++) {
        var tactic = tactics[i], cfg = tactic.cfg;
        if (tactic.isNinjaTool || !cfg || !Hero._gemSkillIds[cfg.id] || !Hero.gemSkillEnabled(hero, cfg)) continue;
        for (var j = 1; j <= 3; j++) {
            var prefix = 'var_' + j + '_';
            var effect = cfg.getValByKey(prefix + 'effect');
            // Match BattleUnit.addPassiveActionByList, including linear level growth.
            var amount = cfg.getValByKey(prefix + 'base') + (tactic.level - 1) * cfg.getValByKey(prefix + 'inc');
            if (rateFields[effect]) { critGain[rateFields[effect]] += amount; continue; }
            var field = fields[effect];
            if (!field || (field == 'maxhp' && hero.config && hero.config.id == 15281)) continue;
            if (cfg.getValByKey(prefix + 'type') == 0) values[field] += amount;
            else values[field] *= 1 + amount;
        }
    }
    for (key in critGain) if (critGain[key]) values[key] += Math.min(critGain[key], Hero.gemCap(hero, 'crit'));
    var power = 0;
    for (key in weights) power += (values[key] - hero[key]) * weights[key];
    return power;
};
