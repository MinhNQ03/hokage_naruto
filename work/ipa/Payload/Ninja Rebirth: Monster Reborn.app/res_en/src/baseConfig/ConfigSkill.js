/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-19
 * Time: 下午5:48
 */

/**
 * 技能类型
 */
var SKILLTYPE_PASSIVE = 1;                       //被动技能
var SKILLTYPE_DRIVING = 2;                       //主动技能
var SKILLTYPE_RATE = 3;                          //概率技能
var SKILLTYPE_COOLDOWN = 4;                      //冷却技能
var SKILLTYPE_ONSTART = 5;                       //开局技能
var SKILLTYPE_CDRANDOMLINK = 6;                  //冷却随机连接
var SKILLTYPE_SKILLLINK = 7;                     //固定链接


/**
 * 大招使用类型
 * @type {number}
 */
var SKILLCATAGORY_CLICK = 1;                      //单击施法
var SKILLCATAGORY_LAST = 2;                       //蓄力施法
var SKILLCATAGORY_CHOOSE = 3;                     //选择施法
var SKILLCATAGORY_RANDOM = 4;                     //施法后随机产生作用
var SKILLCATAGORY_GUIDE = 5;                      //引导施法
var SKILLCATAGORY_NOACTGUIDE = 6;                 //无动作引导

/**
 * 技能目标类型
 */
var SKILLARNG_SINGLE = 1;                         //单体攻击
var SKILLARNG_RANDOM = 2;                         //随机单体
var SKILLARNG_AREALOCK = 3;                       //单体范围
var SKILLARNG_LINEAREA = 4;                       //直线范围
var SKILLARNG_MUTIRANDOMLOCK = 5;                 //随机多目标
var SKILLARNG_AREAUNLOCK = 6;                     //范围
var SKILLARNG_MUTIRANDOMUNLOCK = 7;               //多目标未锁定
var SKILLARNG_JUMP = 8;                           //弹射
var SKILLARNG_ALLENEMY = 9;                       //所有敌方
var SKILLARNG_ALLFRIEND = 10;                     //所有友方
var SKILLARNG_RANDOMFRIEND = 11;                  //随机单友方
var SKILLARNG_MUTIRANDOMFRIEND = 12;              //随机多友方
var SKILLARNG_SELF = 13;                          //自己
var SKILLARNG_FRONTFRIEND = 14;                   //友方最靠前
var SKILLARNG_MUTIRANDOMLOCKRPEAT = 15;           //可重复随机多目标
var SKILLARNG_GROUNDAREA = 16;                    //地面范围
var SKILLARNG_AREADISTANCE = 17;                  //最大施法距离范围
var SKILLARNG_WEAKESTFRIEND = 18;                 //友方最虚弱
var SKILLARNG_WEAKESTENEMY = 19;                  //敌方最虚弱
var SKILLARNG_ALIES = 20;                         //所有友方（不包括自己）
var SKILLARNG_FARESTENEMY = 21;                   //最远敌方

/**
 * 技能作用类型
 */
var SKILLEFFECT_PHYSICDAMAGE = 1;                 //物伤
var SKILLEFFECT_MAGICDAMAGE = 2;                  //法伤
var SKILLEFFECT_MAXHP = 3;                        //血上限
var SKILLEFFECT_MAGICDMGUP = 4;                   //法攻
var SKILLEFFECT_STUN = 5;                         //眩晕
var SKILLEFFECT_PUSH = 6;                         //推开
var SKILLEFFECT_PHYSICDMGUP = 7;                  //物攻
var SKILLEFFECT_PHYSICDEFUP = 8;                  //物防
var SKILLEFFECT_MAGICDEFUP = 9;                   //法防
var SKILLEFFECT_DOGEUP = 10;                      //闪
var SKILLEFFECT_ATTACKSPEEDUP = 11;               //攻击速度
var SKILLEFFECT_PHYSICDAMAGEABSORB = 12;          //物理伤害吸收
var SKILLEFFECT_DAMAGEIMMUNITY = 13;              //伤害免疫
var SKILLEFFECT_SILENT = 14;                      //沉默
var SKILLEFFECT_FEEDBACK = 15;                    //反伤
var SKILLEFFECT_CHARM = 16;                       //混乱
var SKILLEFFECT_REVIVE = 17;                      //重生
var SKILLEFFECT_CALL = 18;                        //召唤
var SKILLEFFECT_HEALPERTIME = 19;                 //血恢复每阶段
var SKILLEFFECT_POWER = 20;                       //能量增长
var SKILLEFFECT_HEAL = 21;                        //治疗
var SKILLEFFECT_DISSAPEAR = 22;                   //消失
var SKILLEFFECT_STOP = 23;                        //定身
var SKILLEFFECT_MAGICDAMAGEABSORB = 24;           //查克拉免伤
var SKILLEFFECT_FIREDAMAGE = 25;                  //火伤
var SKILLEFFECT_FIRED = 26;                       //点燃
var SKILLEFFECT_FROG = 27;                        //变青蛙
var SKILLEFFECT_DAMAGEAPPEND = 28;                //伤害附加
var SKILLEFFECT_DRAG = 29;                        //牵引
var SKILLEFFECT_DAMAGECOPY = 30;                  //共生（目标将被复制自身受到伤害）
var SKILLEFFECT_DAMAGETOHEAL = 31;                //伤害转恢复
var SKILLEFFECT_VAMPIRE = 32;                     //吸血
var SKILLEFFECT_UNDEAD = 33;                      //不死
var SKILLEFFECT_JIAOJI = 34;                      //鲛肌
var SKILLEFFECT_SHUILAO = 35;                     //水牢
var SKILLEFFECT_MAGICHEAL = 36;                   //医疗查克拉
var SKILLEFFECT_MAGICFEEL = 37;                   //查克拉感知
var SKILLEFFECT_DAMAGESHEILD = 38;                //伤害吸收盾
var SKILLEFFECT_KNOCFLY = 39;                     //击飞
var SKILLEFFECT_MPSTEAL = 40;                     //查克拉能量吸取
var SKILLEFFECT_WAIDAOLUNHUI = 41;                //外道轮回
var SKILLEFFECT_SLEEP = 42;                       //睡眠
var SKILLEFFECT_SHUANGSHIQUAN = 43;               //双狮拳
var SKILLEFFECT_REVIVEENEMY= 44;                  //复活敌方
var SKILLEFFECT_PHYSICDMGPERTIME = 45;            //物伤每阶段
var SKILLEFFECT_MAGICDMGPERTIME = 46;             //法伤每阶段
var SKILLEFFECT_POWERPERTIME = 47;                //能量恢复每阶段
var SKILLEFFECT_DMGUPWHENKILL = 48;               //每敌方死亡增加攻击力
var SKILLEFFECT_KILL = 49;                        //斩杀
var SKILLEFFECT_JIEYIN = 50;                      //被动 全体解印
var SKILLEFFECT_POWERKILL = 51;                   //额外增加查克拉
var SKILLEFFECT_HEALEFFECT = 52;                  //治疗效果
var SKILLEFFECT_POWERLIMIT = 53;                  //能量收集限制
var SKILLEFFECT_BUFFLIMIT = 54;                   //有利buff效果限制
var SKILLEFFECT_VALUELIMIT = 55;                  //数值抑制（该buff有效时，除了物理伤害其他效果均减少一定值）
var SKILLEFFECT_DMGCOLLECTER = 56;                //伤害收集者（该buff有效时，收集伤害成为真实伤害且在大招时发出）
var SKILLEFFECT_HUGDRAG = 57;                     //抱拉
var SKILLEFFECT_SHANBI = 58;                      //闪避
var SKILLEFFECT_PHYSICCRIT = 59;                  //物理暴击
var SKILLEFFECT_MAGICCRIT = 60;                   //魔法暴击
var SKILLEFFECT_LETHAL = 61;                      //致死效果
var SKILLEFFECT_ACTIVE = 62;                      //主动解印
var SKILLEFFECT_JIEYIN_DANTI = 63;                //被动 单体 解印
var SKILLEFFECT_BREAK_IMMUNITY = 64;              //破解免疫
var SKILLEFFECT_STUN_EXT = 65;                    //眩晕(不能移除控制)
var SKILLEFFECT_JIEYIN_DANTI_EX = 66;             //强力单体解控
var SKILLEFFECT_PUSH_IMMUNE = 67;                  //防击飞 击退
var SKILLEFFECT_MAXHP_EX = 68;                        //血上限加强版


/**
 * 蓄力大招蓄力影响类型
 */
var SKILLEFFECTPOWDERTYPE_DMAGE = 1;              //伤害加成
var SKILLEFFECTPOWDERTYPE_TARGETNUM = 2;          //目标数目
var SKILLEFFECTPOWDERTYPE_DISTANCE = 3;           //攻击距离
var SKILLEFFECTPOWDERTYPE_DMAGETIME = 4;          //攻击次数
var SKILLEFFECTPOWDERTYPE_DMAGEPERSENT = 5;       //百分比伤害

var hasSkCfgCacheList = new Array();

var clearSkillCacheList = function(){
    while(hasSkCfgCacheList.length>0){
        hasSkCfgCacheList[0].clearCache();
        hasSkCfgCacheList.splice(0,1);
    }
};


var cfgEncryiptCols = ["type","priority","category","arng","lauch_num","var_1_effect","var_2_effect","var_3_effect",
    "start_rnd","cd_rnd","max_time","dam_time"/*,"mutidam_time"*/,"target_point","target_range","power_type",
    "power_var", "dam_times","hit_recover_time","muti_target_time", "var_1_type","var_2_type","var_3_type",
    "var_1_rat","var_1_rat_inc","var_1_base","var_1_inc","var_2_rat","var_2_rat_inc","var_2_base",
    "var_2_inc","var_3_rat","var_3_rat_inc","var_3_base","var_3_inc","time","time_inc","var_1_up", "var_2_up"
];

var ConfigSkill = cc.Class.extend({
    id: 0,  // 忍术等级
    name: "",  // 忍术名称
    intro: "",  // 介绍
    intro2: "",  // 描述2
    intro3: "",  // 描述3
    img_id: "",  // 图表id
    max_level: 0,  // 最大等级
    type: 0,  // 1=被动2=主动技能3=概率释放4=冷却释放5=开局释放6=冷却释放随机7=链接技能释放
    priority: 0,  // 1、2、3技能同时冷却时的优先级。大招为0
    category: 0,  // 1=点击释放2=点击蓄力释放3=点击选择释放4=点击随机释放5=点击引导释放6=无动作引导
    init_skp: 0,  // 技能学习消耗基础值
    time: 0,  // 时间
    time_inc: 0,  // 时间成长值
    arng: 0,  // 攻击效果范围 1=当前单体目标，2=随机目标，3=区域目标锁定，4=直线区域目标，5=随机多目标锁定 ，6=区域目标未锁定，7=随机多目标未锁定，8=弹射9=所有敌方目标10=所有友方目标11=随机友方目标12=随机友方多目标13=自己，14=友方最前目标15=可重复随机多目标16=范围地面17=最大距离范围目标18=最虚弱友方目标19=敌方最虚弱目标
    lauch_num: 0,  // 弹射次数或随机多目标数目
    var_1_rat: 0,  // point_1的几率
    var_1_rat_inc: 0,  // point_1几率递增
    var_1_base: 0,  // 效果1基础值(或因子)
    var_1_inc: 0,  // 效果1增加值
    var_1_effect: 0,  // Effect类型,0没有效果1物理血伤害2查伤害3血上限增长4查攻增长5眩晕6后退距离7攻增长8防增长9查防增长10闪避11速度增长12物理免伤13无敌14沉默15反伤16混乱17复活18召唤19每阶段生命回复20查能量增长21血增长22消失23定身24查克拉免伤25火伤害26引燃27变蛙28附加伤害29牵引30共生31受伤转回复32吸血33不死34鲛肌35水牢36医疗查克拉37查克拉感知38伤害吸收盾39击飞40查克拉能量吸取41外道轮回42睡眠43双狮拳44复活敌方45每阶段物理伤害46每阶段法术伤害47每阶段能量回复48忍刀收集者
    var_1_type: 0,  // var_1类型，0值，1因子
    var_2_rat: 0,  // point2发生几率
    var_2_rat_inc: 0,  // poing2发生几率递增
    var_2_base: 0,  // 效果2基础值(或因子)
    var_2_inc: 0,  // 效果2增加值
    var_2_effect: 0,  // Effect类型,0没有效果1物理血伤害2查伤害3血上限增长4查攻增长5眩晕6后退距离7攻增长8防增长9查防增长10闪避11速度增长12物理免伤13无敌14沉默15反伤16混乱17复活18召唤19每阶段生命回复20查能量增长21血增长22消失23定身24查克拉免伤25火伤害26引燃27变蛙28附加伤害29牵引30共生31受伤转回复32吸血33不死34鲛肌35水牢36医疗查克拉37查克拉感知38伤害吸收盾39击飞40查克拉能量吸取41外道轮回42睡眠43双狮拳44复活敌方45每阶段物理伤害46每阶段法术伤害47每阶段能量回复48忍刀收集者
    var_2_type: 0,  // var_2类型，0值，1因子
    var_3_rat: 0,  // point3发生几率
    var_3_rat_inc: 0,  // poing3发生几率递增
    var_3_base: 0,  // 效果3基础值(或因子)
    var_3_inc: 0,  // 效果3增加值
    var_3_effect: 0,  // Effect类型,0没有效果1物理血伤害2查伤害3血上限增长4查攻增长5眩晕6后退距离7攻增长8防增长9查防增长10闪避11速度增长12物理免伤13无敌14沉默15反伤16混乱17复活18召唤19每阶段生命回复20查能量增长21血增长22消失23定身24查克拉免伤25火伤害26引燃27变蛙28附加伤害29牵引30共生31受伤转回复32吸血33不死34鲛肌35水牢36医疗查克拉37查克拉感知38伤害吸收盾39击飞40查克拉能量吸取41外道轮回42睡眠43双狮拳44复活敌方45每阶段物理伤害46每阶段法术伤害47每阶段能量回复48忍刀收集者
    var_3_type: 0,  // var_3类型，0值，1因子
    start_rnd: 0,  // 释放回合数（第几回合释放）
    cd_rnd: 0,  // 冷却回合数
    t_img_id1: 0,  // 选择触发后图标1
    Nextid1: 0,  // 选择或随机释放对应ID1
    t_img_id2: 0,  // 选择触发后图标2
    Nextid2: 0,  // 选择或随机释放对应ID2
    t_img_id3: 0,  // 选择触发后图标3
    Nextid3: 0,  // 选择或随机释放对应ID3
    max_time: 0,  // 最大蓄力时间单位秒
    dam_time: 0,  // 伤害触发时间单位毫秒10000以上为弹道，余数为准备时间。20000以上为不可打断技能
    mutidam_time: 0,  // 多次伤害，触发延时时间单位毫秒
    target_point: 0,  // 作用距离点
    target_range: 0,  // 作用区域大小
    power_type: 0,  // 蓄力影响类型，1=伤害加成，2=随机目标数，3=距离，4=攻击次数
    power_var: 0,  // 数值按照类型影响
    dam_times: 0,  // 伤害次数
    quality: 0,  // 技能质量
    hit_recover_time: 0,  // 硬直时间
    muti_target_time: 0,  // 多目标延迟时间

    var_1_up: 0,  //效果1成长值
    var_2_up: 0,
    var_3_up: 0,

    nullValue:null,

    discryptObj:null,

    isEncryptMode:true,

    getValByKey:function(key)
    {
        var rtn;
        if(this.isEncryptMode && BattleManager.shared() && BattleManager.shared().isBattleInRunning && BattleManager.shared().replaydata){
            this.isEncryptMode = false;
        }

        if(!this.isEncryptMode){
            //如果是在录像，则建立缓存不再加密查询
            if(this.discryptObj){
                return this.discryptObj[key];
            }
        }

        if(!this.isColinEncript(key)){
            rtn = this[key];
        }else{
            rtn = ConfigSkill.decodeValue(this[key]);
        }

        if(!this.isEncryptMode){
            this.discryptObj = this.getDisCryptObj();
            if(!this.ispushtoCache){
                this.ispushtoCache = true;
                hasSkCfgCacheList.push(this);
            }
        }

        return rtn;
    },

    getDisCryptObj:function(){
        var rtn = new ConfigSkill();
        rtn.id = this.id;
        rtn.name = this.name;
        rtn.intro  = this.intro;
        rtn.intro2  = this.intro2;
        rtn.intro3  = this.intro3;
        rtn.img_id  = this.img_id;
        rtn.max_level  = this.max_level;
        rtn.type  = parseFloat(zip_inflate(this["type"]));
        rtn.priority  = parseFloat(zip_inflate(this["priority"]));
        rtn.category  = parseFloat(zip_inflate(this["category"]));
        rtn.init_skp  = this.init_skp;
        rtn.time = parseFloat(zip_inflate(this["time"]));
        rtn.time_inc  = parseFloat(zip_inflate(this["time_inc"]));
        rtn.arng = parseFloat(zip_inflate(this["arng"]));
        rtn.lauch_num = parseFloat(zip_inflate(this["lauch_num"]));
        rtn.var_1_rat = parseFloat(zip_inflate(this["var_1_rat"]));
        rtn.var_1_rat_inc = parseFloat(zip_inflate(this["var_1_rat_inc"]));
        rtn.var_1_base = parseFloat(zip_inflate(this["var_1_base"]));
        rtn.var_1_inc = parseFloat(zip_inflate(this["var_1_inc"]));
        rtn.var_1_effect = parseFloat(zip_inflate(this["var_1_effect"]));
        rtn.var_1_type = parseFloat(zip_inflate(this["var_1_type"]));
        rtn.var_2_rat = parseFloat(zip_inflate(this["var_2_rat"]));
        rtn.var_2_rat_inc = parseFloat(zip_inflate(this["var_2_rat_inc"]));
        rtn.var_2_base = parseFloat(zip_inflate(this["var_2_base"]));
        rtn.var_2_inc  = parseFloat(zip_inflate(this["var_2_inc"]));
        rtn.var_2_effect = parseFloat(zip_inflate(this["var_2_effect"]));
        rtn.var_2_type = parseFloat(zip_inflate(this["var_2_type"]));
        rtn.var_3_rat = parseFloat(zip_inflate(this["var_3_rat"]));
        rtn.var_3_rat_inc = parseFloat(zip_inflate(this["var_3_rat_inc"]));
        rtn.var_3_base = parseFloat(zip_inflate(this["var_3_base"]));
        rtn.var_3_inc = parseFloat(zip_inflate(this["var_3_inc"]));
        rtn.var_3_effect = parseFloat(zip_inflate(this["var_3_effect"]));
        rtn.var_3_type = parseFloat(zip_inflate(this["var_3_type"]));
        rtn.start_rnd = parseFloat(zip_inflate(this["start_rnd"]));
        rtn.cd_rnd = parseFloat(zip_inflate(this["cd_rnd"]));
        rtn.t_img_id1 = this.t_img_id1;
        rtn.Nextid1 = this.Nextid1;
        rtn.t_img_id2 = this.t_img_id2;
        rtn.Nextid2 = this.Nextid2;
        rtn.t_img_id3 = this.t_img_id3;
        rtn.Nextid3 = this.Nextid3;
        rtn.max_time = parseFloat(zip_inflate(this["max_time"]));
        rtn.dam_time = parseFloat(zip_inflate(this["dam_time"]));
        rtn.mutidam_time = this["mutidam_time"];
        rtn.target_point = parseFloat(zip_inflate(this["target_point"]));
        rtn.target_range = parseFloat(zip_inflate(this["target_range"]));
        rtn.power_type = parseFloat(zip_inflate(this["power_type"]));
        rtn.power_var = parseFloat(zip_inflate(this["power_var"]));
        rtn.dam_times = parseFloat(zip_inflate(this["dam_times"]));
        rtn.quality = this.quality;
        rtn.hit_recover_time = parseFloat(zip_inflate(this["hit_recover_time"]));
        rtn.muti_target_time = parseFloat(zip_inflate(this["muti_target_time"]));
        rtn.var_1_up = parseFloat(zip_inflate(this["var_1_up"]));
        rtn.var_2_up = parseFloat(zip_inflate(this["var_2_up"]));
        rtn.var_3_up = this["var_3_up"];
        return rtn;
    },

    setValByKey:function(key, value) {
        if(!this.isColinEncript(key)){
            this[key] = value;
            return;
        }
        value = parseFloat(value);
        this[key] = zip_deflate(value);
    },

    isColinEncript:function(key){
        return ConfigSkill.encryptedColumn(key);
    },

    clearCache:function(){
        this.discryptObj = null;
        this.ispushtoCache = false;
        this.isEncryptMode = true;
        delete this.ispushtoCache;
    }
});

// Bounded value cache keyed by the exact encoded source, not by skill ID.
// Changed configuration therefore never reuses a previous decoded value.
(function(){
    var columns=Object.create(null), cache=Object.create(null), entries=0;
    for(var i=0;i<cfgEncryiptCols.length;i++) columns[cfgEncryiptCols[i]]=true;
    ConfigSkill.encryptedColumn=function(key){return columns[key] === true;};
    ConfigSkill.decodeValue=function(encoded){
        if(typeof encoded !== 'string') return parseFloat(zip_inflate(encoded));
        if(Object.prototype.hasOwnProperty.call(cache,encoded)) return cache[encoded];
        var value=parseFloat(zip_inflate(encoded));
        if(entries>=4096){cache=Object.create(null);entries=0;}
        cache[encoded]=value;entries++;
        return value;
    };
})();
