/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-19
 * Time: 下午4:13
 */

var BattleUnit = cc.Class.extend({
    id: 0,
    hero: null,              //英雄对象
    _hp: 0,                   //当前血量
    _maxhp: 0,                //最大血量
    physicDmg: 0,            //物理攻击力
    physicDef: 0,            //物理防御力
    _power: 0,                //当前能量
    _maxPower: 0,             //最大能量
    magicDmg: 0,             //渣攻
    magicDef: 0,             //渣防
    moveSpeed: 300,          //移动速度（300像素每秒）
    attackRange: 0,          //攻击距离
    attackSpeed: 0,          //攻击速度
    powerSpeed: 0,           //能量速度
    curPosition: null,       //当前位置
    roundCoolDown: 0,        //回合冷却时间（用于确定单位行动的时间）
    idea: null,              //当前想法
    nextidea: null,          //可能的下一个想法
    movingToTarget: false,   //正在向目标移动
    _round: 0,               //活动回合
    actions: null,             //被击中的action列表
    randoms: null,             //随机种子
    randomsRec: null,          //随机种子记录列表
    stiffpoint: 0,           //硬直时间点
    pushstiffpoint: 0,       //击退击飞牵引硬直
    hpresume: 0,             //间隔伤害或恢复
    hpresumeByAppend: 0,     //附加间隔伤害
    hpresumeSplit: 0,        //间隔伤害或恢复的间隔时间
    hpresumeLast: 0,         //间隔持续时间
    hpresumefromAction: null,//间隔技能发起者
    hpresumeCD: 0,           //间隔冷却
    hpresumeIsPhysicDmg: true,//间隔是否物理伤害
    hpresumeJump: 0,         //间隔作用次数
    mpresume: 0,             //间隔能量增加或减少
    mpresumeSplit: 0,        //间隔能量增加或减少间隔时间
    mpresumeLast: 0,         //间隔持续时间
    mpresumefromAction: null,//间隔技能发起者
    mpresumeCD: 0,           //间隔冷却
    isMonster: false,        //是否NPC（是则固定自动发大招）
    isBoss: false,           //是否boss（用于分配掉落）
    isActionsCopied: false,  //地板技能，是否已发放标志
    isCastingSkill: 0,       //技能硬直 0 默认值，>0发到哪个时间点（与硬直时间相同原理）
    crowd: 0,                //挤兑y轴移动值
    physicCirt: 0,           //物爆
    magicCirt: 0,            //法爆

    inSkillPowerStatus: false,   //是否正在蓄力
    skillcatagroy: 0,             //大招施法类型 1点击释放  2蓄力  3选择   4随机   5持续引导  6非持续引导
    skillcatagroypowertype: 0,   //蓄力类型 1伤害 2距离 3目标数 4伤害次数 5百分比伤害
    skillcatagroyMaxTo: 0,        //大招生效时间
    skillcatagroypoint: 0,        //蓄力开始时间点
    skillcatagroyappendType: 0,   //该大招附加类型
    skillcatagroyappendValue: 0,  //该大招附加值
    skillcatagroyIsMaxCast: false, //是否已蓄达最大值


    inSkillGuildStatus: false,   //是否在引导
    skillguildTo: 0,

    female: -1,


    //掉落相关
    dropItem: null,
    dropMoney: 0,


    physicDmgAppendOnlyABattle: 0,   //单场战斗附加物伤
    magicDmgAppendOnlyABattle: 0,    //单场战斗附加法伤
    j247DefStacks: 0,
    j247KillStacks: 0,
    j247ChakraStacks: 0,
    noPowerGain: false,   // J261: đòn của unit này không tăng nộ địch
    duyenBond: 0,         // J261: id duyên đã triệu hồi unit này
    duyenBase: null,
    duyenGain: null,


    powerSended: false,              //能量是否已发放（多目标时只发放一次）


    beginGuild: false,               //是否刚开始引导


    dmgTotal: 0,                    //总输出伤害

    followUnit: null,                //跟随目标

    dispearbuff: null,              //是否有消失buff

    outbattle: false,                //已死亡，清出战场标志


    clearActionIn: 0,                //在某个时间点清除action

    arngtype: 0,                     //选择目标的类型

    killPoint: 0,                    //自杀时间

    hpnum: 0,                         //位移数量
    hpdir: 1,                         //位移方向
    mpnum: 0,
    mpdir: 1,
    collectDmg: 0,                   //伤害收集量

    alreadyDead: false,              //死亡标志位

    calledUnit: false,               //召唤标识位


    processcount: 0,

    lastGetCrowedTime: 0,
    lastGetCrowed: null,


    friendgroup: null,
    enemygroup: null,


    /**
     *
     * @param hero          英雄对象
     * @param hp            当前血量
     * @param power         当前能量
     */
    ctor: function(hero, hp, power, isgroundunit) {
        if (isgroundunit == undefined)
        {
            isgroundunit = false;
        }
        if ((hero.link == null && typeof (hero.maxhp) == "string") || (hero.id > Hero.Hire_ID_BASE && !isgroundunit))
        {
            hero = hero.getUnzipObj();
        }
        this.id = hero.id;
        this.hero = hero;
        if (hero.beastRule) BeastRules.onCreate(this);   // J408

        this.setMaxHp(hero.maxhp);
        this.setCurPosition(cc.p(0, 0));

        //兼容加密数据
        if (isNaN(hp))
        {
            this.setHp(zip_inflate(hp));
        } else
        {
            this.setHp(hp);
        }

        this.physicDmg = hero.physicDmg;
        this.physicDef = hero.physicDef;

        this.setMaxPower(hero.maxPower);
        this.setPower(power);

        this.magicDmg = hero.magicDmg;
        this.magicDef = hero.magicDef;
        this.attackRange = hero.attackRange;
        this.attackSpeed = hero.attackSpeed + NumUnit.getBamenAddSpeed(hero.bagate_level || 0);
        this.powerSpeed = hero.powerSpeed;
        this.physicCirt = hero.physicCirt;
        this.magicCirt = hero.magicCirt;
        this.actions = [];
        this.randoms = [];
        this.randomsRec = [];

        //如果是香磷,则增加一个回血的技能用于被攻击时的查克拉回血
        if (this.hero.config.id == 10350 || this.hero.config.id == 10920)
        {
            var skills = this.hero.getSkills();
            for (var i in skills)
            {
                if (skills[i].id == 20355)
                    return;
            }
            var linkskill = new Skill(Config.skill[20355]);
            linkskill.setLevel(1);
            this.hero.addSkillNoSort(linkskill);
        }

        //如果是佩恩增加另一个万象天引技能
        if (this.hero.config.id == 10380)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20386)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[20386]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }

        //如果是红增加另一个无敌技能
        if (this.hero.config.id == 10640  && this.hero.has_awake)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20646)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[20646]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }

        //如果是六道鸣人增加另一个无敌技能
        if (this.hero.config.id == 10810  && this.hero.has_awake)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20816)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[20816]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }

        //如果是六道鸣人品质15以后 新增一个技能20817
        if (this.hero.config.id == 10810  && this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKENONE)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20817)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[20817]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }



        //如果是水门增加另一个全体吸血技能
        if (this.hero.config.id == 10820 && this.hero.quality.quality >= Hero.RANK_MAX)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20826)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[20826]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }

        //如果是阿修罗 品质15 新增一个技能20846
        if (this.hero.config.id == 10840  && this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKENONE)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20846)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[20846]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }

        //如果是阿修罗 品质16 新增一个技能20847
        if (this.hero.config.id == 10840  && this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKETWO)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20847)
                    return;
            }

            var linkskill2 = new Skill(Config.skill[20847]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }


        //如果是中级佐助 增加20837
        if (this.hero.config.id == 10830)
        {
            if(this.hero.quality.quality >= Hero.RANK_MAX)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20837)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20837]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

            if(this.hero.quality.quality >= Hero.RANK_HIGHT)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20836)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20836]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

        }

        //如果是因陀罗 增加20869
        if (this.hero.config.id == 10860)
        {

            if(this.hero.quality.quality >= Hero.RANK_MAX)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20869)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20869]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

        }

        //如果是独行佐助 增加20946
        if (this.hero.config.id == 10940)
        {

            if(this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKENONE)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20946)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20946]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

        }

        //如果是千人柱间 增加20887 20888
        if (this.hero.config.id == 10880)
        {

            if(this.hero.quality.quality >= Hero.RANK_MAX)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20887)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20887]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);


                for (var j in skills2)
                {
                    if (skills2[j].id == 20888)
                        return;
                }

                var linkskill1 = new Skill(Config.skill[20888]);
                linkskill1.setLevel(1);
                this.hero.addSkillNoSort(linkskill1);
            }
        }

        //如果是辉夜 增加20906
        if (this.hero.config.id == 10900)
        {

            if(this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKENONE)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20906)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20906]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

        }

        //如果是花火 品质7以后 新增一个技能20956
        if (this.hero.config.id == 10950  && this.hero.quality.quality >= Hero.RANK_MAX)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20956)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[20956]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }


        //如果是成年鸣人 新加技能
        if (this.hero.config.id == 10960)
        {
            if(this.hero.quality.quality >= Hero.RANK_MAX)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20966)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20966]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

            if(this.hero.quality.quality >= Hero.QUALITY_JUEXING)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20967)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20967]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

        }

        //如果是果心居士 品质7以后 新增一个技能20976
        if (this.hero.config.id == 10970)
        {

            if(this.hero.quality.quality >= Hero.RANK_MAX)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20976)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20976]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

            if(this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKETWO)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 20977)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[20977]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }
        }

        //如果是迪鲁达 品质7以后 新增一个技能 20996 20997
        if (this.hero.config.id == 10990  && this.hero.quality.quality >= Hero.RANK_MAX)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 20996)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[20996]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);

            var linkskill3 = new Skill(Config.skill[20997]);
            linkskill3.setLevel(1);
            this.hero.addSkillNoSort(linkskill3);
        }

        //蒲式 新增一个技能 21036
        if (this.hero.config.id == 11030  && this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKETWO)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 21036)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[21036]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }



        //如果是博人 品质7以后 新增一个技能 21006，21007
        if (this.hero.config.id == 11000)
        {
            if(this.hero.quality.quality >= Hero.RANK_MAX)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 21007)
                        return;
                }
                var linkskill3 = new Skill(Config.skill[21007]);
                linkskill3.setLevel(1);
                this.hero.addSkillNoSort(linkskill3);

                var linkskill4 = new Skill(Config.skill[21000]);
                linkskill4.setLevel(1);
                this.hero.addSkillNoSort(linkskill4);
            }

            if(this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKETWO)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 21006)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[21006]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }
        }


        //如果是 重离子鸣人11060在品质7时，新增额外技能21066，品质15时新增技能21067，品质16新增技能21068，品质17新增技能21069
        if (this.hero.config.id == 11060)
        {
            if(this.hero.quality.quality >= Hero.RANK_MAX)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 21066)
                        return;
                }
                var linkskill3 = new Skill(Config.skill[21066]);
                linkskill3.setLevel(1);
                this.hero.addSkillNoSort(linkskill3);

            }

            if(this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKENONE)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 21067)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[21067]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

            if(this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKETWO)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 21068)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[21068]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }

            if(this.hero.quality.quality >= Hero.QUALITY_SUPER_AWAKETHERR)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 21069)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[21069]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }
        }

        //如果是大筒木羽衣 品质7以后 新增一个技能 21026，21027
        if (this.hero.config.id == 11020)
        {
            if(this.hero.quality.quality >= Hero.RANK_MAX)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 21026)
                        return;
                }
                var linkskill3 = new Skill(Config.skill[21026]);
                linkskill3.setLevel(1);
                this.hero.addSkillNoSort(linkskill3);

            }

            if(this.hero.quality.quality >= Hero.QUALITY_AWAKENTWO)
            {
                var skills2 = this.hero.getSkills();
                for (var j in skills2)
                {
                    if (skills2[j].id == 21027)
                        return;
                }
                var linkskill2 = new Skill(Config.skill[21027]);
                linkskill2.setLevel(1);
                this.hero.addSkillNoSort(linkskill2);
            }
        }

        //如果是大筒木一式增加另一个无敌技能
        if (this.hero.config.id == 11040  && this.hero.quality.quality >= Hero.RANK_MAX)
        {
            var skills2 = this.hero.getSkills();
            for (var j in skills2)
            {
                if (skills2[j].id == 21046)
                    return;
            }
            var linkskill2 = new Skill(Config.skill[21046]);
            linkskill2.setLevel(1);
            this.hero.addSkillNoSort(linkskill2);
        }

        //如果是三代雷影，则增加两个链接技能
        if (this.hero.config.id == 10500)
        {
            var skills3 = this.hero.getSkills();
            var h1 = false, h2 = false, hlv1 = 1, hlv2 = 1;
            var h3 = false, hlv3 = 0;   // J395 (A3): thức tỉnh — Ippon Nukite+ 30501 cũng có bản Hắc Lôi 30505 (Config có, code gốc bỏ sót)
            for (var k in skills3)
            {
                if (skills3[k].id == 10501)
                {
                    h1 = true;
                }
                if (skills3[k].id == 20505)
                {
                    h2 = true;
                }
                if (skills3[k].id == 10500)
                {
                    hlv1 = skills3[k].getLevel();
                }
                if (skills3[k].id == 20501)
                {
                    hlv2 = skills3[k].status > 0 ? 0 : skills3[k].getLevel();
                }
                if (skills3[k].id == 30505)
                {
                    h3 = true;
                }
                if (skills3[k].id == 30501)
                {
                    hlv3 = skills3[k].status > 0 ? 0 : skills3[k].getLevel();
                }
            }


            if (!h1)
            {
                var l1 = new Skill(Config.skill[10501]);
                l1.setLevel(hlv1);
                this.hero.addSkill(l1);
            }
            if (!h2)
            {
                var l2 = new Skill(Config.skill[20505]);
                l2.setLevel(hlv2);
                this.hero.addSkill(l2);
            }
            // J395 (A3): chỉ khi đã mở 30501 (hlv3 > 0) — Raikage chưa thức tỉnh không có thêm chiêu nào.
            if (!h3 && hlv3 > 0 && Config.skill[30505])
            {
                var l3 = new Skill(Config.skill[30505]);
                l3.setLevel(hlv3);
                this.hero.addSkill(l3);
            }
        }
    },

    killHp: function(n) {
        //特殊：三尾伤害始终为1
        if (this.hero.config.id == 16301 && n > 0)
        {
            n = 1;
        }
        this.setHp(this.getHp() - n);
        if (this.getHp() <= 0)
        {
            this.setHp(0);
            if (!this.alreadyDead)
            {
                this.alreadyDead = true;
                this.die();
            }
        }
    },

    healHp: function(n) {
        if (this.alreadyDead)
        {
            return;
        }
        if (this.duyenAH && typeof DuyenBattle != "undefined") n = DuyenBattle.healMul(this, n);   // J390 duyên: giảm hồi máu


        //特殊：猴子只被治疗1点
        if (this.hero.config.id == 15281 && n > 0)
        {
            this.setHp(this.getHp() + 1);
            return 1;
        }

        //判断是否有治疗效果变化
        var list = this.hasHealEffect();
        if (list && list.length > 0)
        {
            for (var i = 0; i < list.length; i++)
            {
                var sk = list[i];
                for (var j = 0; j < sk.effects.length; j++)
                {
                    var ske = sk.effects[j];
                    if (ske.isactive && ske.buffStatus == SKILLEFFECT_HEALEFFECT)
                    {
                        if (ske.buffEffVal2 == 0)
                        {
                            n += (ske.buffEffVal);
                        } else
                        {
                            n *= (1 + ske.buffEffVal);
                        }
                    }
                }

            }
        }
        this.setHp(this.getHp() + n);
        return n;
    },


    getHp: function() {
        var hp = this._hp.hp;
        var rtn = 0

        if(this.hpnum == 2){
            rtn = this.hpdir ? hp / 4 : hp * 4;
        }
        else{
            rtn = this.hpdir ? hp / 2 : hp * 2;
        }

        rtn /= 100;
        return rtn;
    },

    setHp: function(hp) {
        if (isNaN(hp))
        {
            return;
        }
        hp = Math.floor(hp * 100) * 0.01;
        if (hp > this.getMaxHp())
        {
            hp = this.getMaxHp();
        }
        if (hp <= 0)
        {
            hp = 0;
        }

        this.hpdir ? this.hpdir = 0 : this.hpdir = 1;
        this.hpnum = Math.floor(Math.random() * 2) + 1;
        hp *= 100;

        if(this.hpnum == 2){
            hp = this.hpdir ? hp * 4 : hp / 4;
        }
        else{
            hp = this.hpdir ? hp * 2 : hp / 2;
        }

        var newObj = new Object();
        newObj.hp = hp;
        this._hp = newObj;
    },
    getMaxHp: function() {
        var rtn = this._maxhp;
        return rtn;
    },
    setMaxHp: function(mhp) {
        mhp = Math.floor(mhp);
        this._maxhp = mhp;
    },
    getPower: function() {
        var power = this._power.power;
        var rtn = this.mpdir ? power >> this.mpnum : power << this.mpnum;
        rtn /= 100;
        return rtn;
    },

    setPower: function(power) {
        var oldpower = this.getPower();
        var realadd = power - oldpower;
        if (power > oldpower)
        {
            realadd = power - this.getPower();
            var list = this.hasPowerLimitBuff();
            if (list && list.length > 0)
            {
                for (var i = 0; i < list.length; i++)
                {
                    var ske = list[i];
                    if (ske.isactive)
                    {
                        if (ske.buffEffVal2 == 0)
                        {
                            realadd += (ske.buffEffVal);
                        } else
                        {
                            realadd *= (1 + ske.buffEffVal);
                        }
                    }
                }
            }

            if (realadd < 0)
            {
                realadd = 0;
            }

            power = oldpower + realadd;
        }

        power = Math.floor(power);

        if (power > this.getMaxPower())
        {
            power = this.getMaxPower();
        }
        if (power <= 0)
        {
            power = 0;
        }
        this.mpdir ? this.mpdir = 0 : this.mpdir = 1;
        this.mpnum = Math.floor(Math.random() * 2) + 1;
        power *= 100;
        power = this.mpdir ? power << this.mpnum : power >> this.mpnum;

        var newObj = new Object();
        newObj.power = power;
        this._power = newObj;

        return realadd;
    },
    getMaxPower: function() {
        if (this._maxPower < 100)
        {
            this._maxPower = 100;
        }
        var rtn = this._maxPower;
        return rtn;
    },
    setMaxPower: function(mmp) {
        mmp = Math.floor(mmp);
        this._maxPower = mmp;
    },

    die: function() {

        var bmg = BattleManager.shared();
        var bm = bmg.battleModle;
        var timepoint = bmg.battleTime();
        var bag = BattleActionGenerater.instance();

        //清除该角色带来的光环Action
        if (bmg && bm)
        {
            var allunit = bm.attackGroup.concat(bm.defenceGroup);
            for (var i = 0; i < allunit.length; i++)
            {
                var unit = allunit[i];
                if (unit == this)
                {
                    continue;
                }
                var acts = unit.actions;
                for (var j = 0; j < acts.length; j++)
                {
                    var act = acts[j];
                    if (act.actor == this && act.skill.config.getValByKey("type") == SKILLTYPE_PASSIVE)
                    {
                        act.skill.effects[0].removePoint > 0 ? act.skill.effects[0].removePoint = timepoint : null;
                        act.skill.effects[1].removePoint > 0 ? act.skill.effects[1].removePoint = timepoint : null;
                        act.skill.effects[2].removePoint > 0 ? act.skill.effects[2].removePoint = timepoint : null;
                    }
                }
            }
        }



        //特殊处理，影缝20201如果角色死亡，判断是否有影缝，有则需要判断其他队友是否有影缝，无则打断影缝技能（用于恢复影缝施法者行动，避免卡硬直 - 因为已经没有影缝目标了）
        var yfact = this.hasStopBuffer();
        if (bmg && yfact != null)
        {
            var fg = this.getAliveFriends(bmg.battleModle);
            var has = false;
            for (var i = 0; i < fg.length; i++)
            {
                var u = fg[i];
                if (u.hasStopBuffer())
                {
                    has = true;
                    break;
                }
            }

            if (!has)
            {
                bag.breakCast(bmg.battleModle, yfact.actor, bmg.battleTime(), null);
            }
        }



        //特殊处理：佩恩 外道轮回(随机复活N个友方）
        var lhske = this.hasWaidaolunhui();
        if (lhske != null)
        {
            if (bmg)
            {
                if (bm)
                {
                    var isag = bmg.isAgUnit(this);
                    var deadfg = new Array();
                    var fg = new Array();
                    if (isag)
                    {
                        fg = bm.attackGroup;
                    } else
                    {
                        fg = bm.defenceGroup;
                    }
                    if (fg == null || fg.length == 0)
                    {
                        if (isag)
                        {
                            fg = bm.attackGroup;
                        } else
                        {
                            fg = bm.defenceGroup;
                        }
                    }

                    for (var i = 0; i < fg.length; i++)
                    {
                        if (fg[i] == this)
                        {
                            continue;
                        }
                        if (fg[i].getHp() <= 0 && !fg[i].calledUnit)
                        {
                            deadfg.push(fg[i]);
                        }
                    }

                    if (deadfg.length > 0)
                    {
                        // J392: mỗi ninja chỉ tung Ngoại Đạo Luân Hồi MỘT lần mỗi trận. Trước: người được hồi sinh nạp lại bị
                        // động (reset + addPassiveAction) ⇒ Pain ↔ Hagoromo (Gudodama+ 31024) hồi sinh nhau tới hết giờ
                        // (prod 23/11 biên bản 11455140: 9 lần; sim j392 trung bình 9,5, tối đa 19). Cờ nằm trên đơn vị nên
                        // giữ qua lần hồi sinh; trận mới dựng đơn vị mới ⇒ cờ trống.
                        this.lunhuiUsed = true;
                        //随机复活N个友方
                        var revieNum = lhske.config.getValByKey("lauch_num");
                        if (!revieNum)
                        {
                            revieNum = 1;
                        }

                        var skill = new Skill(Config.skill[20387]);
                        var action = new BattleAction();
                        action.skill = skill;
                        action.actor = this;
                        action.target = deadfg[0];
                        var dfgcpy = deadfg.slice(0).splice(0, 1);
                        action.appendTargets = dfgcpy;
                        action.casterAction = true;

                        EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, this, action);
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onCast, [timepoint, this, action]);
                        }

                        if (bmg && bmg.openlog)
                        {
                            cc.log("[" + timepoint + "] >>【" + this.hero.config.name + "(id:" + this.id + ",x:" +
                                this.getCurPosition().x + ",y:" + this.getCurPosition().y + ")】施放了外道轮回");
                        }


                        while (revieNum > 0 && deadfg.length > 0)
                        {
                            var rdnnum = this.getRdn(deadfg.length);
                            var revunit = deadfg[rdnnum];
                            deadfg.splice(rdnnum, 1);
                            revieNum--;


                            revunit.reset(true);
                            if (lhske.buffEffVal2 == 0)
                            {
                                revunit.setHp(lhske.buffEffVal);
                            } else
                            {
                                revunit.setHp(lhske.buffEffVal * revunit.getMaxHp());
                            }

                            revunit.addTacticValue();
                            revunit.addPassiveAction();
                            revunit.alreadyDead = false;

                            // J395 (A2): LUÔN đặt lại cờ "đã xử lý cái chết" — bản gốc chỉ khi có hồi sinh riêng (Kakuzu) ⇒ ninja được
                            // Luân Hồi hồi sinh mà chết lần hai: người hạ không +năng lượng, giả chết (hasRevie) bị bỏ qua.
                            revunit.powerSended = false;

                            var infg = false;
                            fg = this.getFriends(bm);
                            for (var j = 0; j < fg.length; j++)
                            {
                                if (fg[j] == revunit)
                                {
                                    infg = true;
                                    break;
                                }
                            }
                            if (!infg)
                            {
                                fg.push(revunit);
                            }

                            var sk = this.findWaidaoLunhuiSkill();
                            revunit.stiffpoint = timepoint + 1000;
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onNewUnitJoin, timepoint, this, sk, revunit);

                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onNewUnitJoin, [timepoint, this, sk, revunit]);
                            }
                        }
                    }

                }
            }
        }


        //特殊处理：小南 10360 死亡后会使用技能20365（1点血进入消失状态，广播oncast,cast完毕之后设置角色死亡并广播killUnit）
        if (this.hero.config.id == 10360 && this.killPoint == 0 && !this.calledUnit)
        {
            var cfg = Config.skill[20365];
            this.setHp(8);
            //为小南添加一个消失buff防止被选中
            var buf = new BattleAction();
            buf.skill = new Skill(Config.skill[20053]);
            buf.skill.effects[0].isactive = true;
            buf.skill.effects[0].startCountPoint = timepoint - _battle_runningout_split;
            buf.skill.effects[0].removePoint = _timemax_;
            buf.skill.effects[0].buffStatus = SKILLEFFECT_DISSAPEAR;
            buf.skill.effects[0].doEffStarted = true;
            buf.skill.effects[0].buffEffVal = 0;
            buf.target = this;
            buf.actor = this;
            this.addBattleAction(buf);

            //设置小南的自杀时间
            this.killPoint = timepoint + cfg.getValByKey("hit_recover_time");

            //广播发招
            var eg = this.getAliveEnemy(bm, false, true);
            var egall = eg.slice(0);
            var castaction = new BattleAction();
            castaction.casterAction = true;
            castaction.actor = this;
            if (eg == null || eg.length == 0)
            {
                eg = this.getEnemies(bm, false, true);
            }
            castaction.target = eg[0];
            eg.splice(0, 1);
            castaction.appendTargets = eg;
            castaction.skill = new Skill(cfg);

            EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, this, castaction);
            if (bmg.replaydata)
            {
                bmg.replaydata.pushAction(timepoint, BattleEvent.onCast, [timepoint, this, castaction]);
            }
            if (bmg && bmg.openlog)
            {
                cc.log("[" + timepoint + "] >>【小南(id:" + this.id + ",x:" +
                    this.getCurPosition().x + ",y:" + this.getCurPosition().y + ")】自爆了");
            }


            //为每个敌方添加一个action
            var ba = new BattleAction();
            ba.actor = this;
            ba.skill = new Skill(Config.skill[20365]);
            ba.skill.setLevel(this.findSkillByConfigId(20361).getLevel());
            ba.appendTargets = null;
            ba.casterAction = false;
            //生成一个或多个SkillEffect用于计算buff产生的效果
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

        var deadSealSkill = this.findSkillByConfigId(20474); //团藏死亡技能
        //特殊处理：团藏 10470 死亡后会使用技能 20475（1点血进入消失状态，广播oncast,cast完毕之后设置角色死亡并广播killUnit）
        if (this.hero.config.id == 10470 && this.killPoint == 0 && !this.calledUnit && deadSealSkill && !deadSealSkill.status)
        {
            var cfg = Config.skill[20475];
            this.setHp(8);
            //为团藏添加一个消失buff防止被选中
            var buf = new BattleAction();
            buf.skill = new Skill(Config.skill[20053]);
            buf.skill.effects[0].isactive = true;
            buf.skill.effects[0].startCountPoint = timepoint - _battle_runningout_split;
            buf.skill.effects[0].removePoint = _timemax_;
            buf.skill.effects[0].buffStatus = SKILLEFFECT_DISSAPEAR;
            buf.skill.effects[0].doEffStarted = true;
            buf.skill.effects[0].buffEffVal = 0;
            buf.target = this;
            buf.actor = this;
            this.addBattleAction(buf);

            //设置团藏的自杀时间
            this.killPoint = timepoint + cfg.getValByKey("hit_recover_time");

            //广播发招
            var eg = this.getAliveEnemy(bm, false, true);
            var egall = eg.slice(0);
            var castaction = new BattleAction();
            castaction.casterAction = true;
            castaction.actor = this;
            if (eg == null || eg.length == 0)
            {
                eg = this.getEnemies(bm, false, true);
            }
            castaction.target = eg[0];
            eg.splice(0, 1);
            castaction.appendTargets = eg;
            castaction.skill = new Skill(cfg);

            EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, this, castaction);
            if (bmg.replaydata)
            {
                bmg.replaydata.pushAction(timepoint, BattleEvent.onCast, [timepoint, this, castaction]);
            }
            if (bmg && bmg.openlog)
            {
                cc.log("[" + timepoint + "] >>【团藏(id:" + this.id + ",x:" +
                    this.getCurPosition().x + ",y:" + this.getCurPosition().y + ")】使用了里四象封印");
            }


            //为每个敌方添加一个action
            var ba = new BattleAction();
            ba.actor = this;
            ba.skill = new Skill(Config.skill[20475]);
            ba.skill.setLevel(this.findSkillByConfigId(20474).getLevel());
            ba.appendTargets = null;
            ba.casterAction = false;
            //生成一个或多个SkillEffect用于计算buff产生的效果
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
    },

    clone: function(newid) {
        if (newid == undefined)
        {
            newid = this.id;
        }
        var rtn = new BattleUnit(this.hero.clone(), this.getHp(), this.getPower());
        rtn.id = newid;
        rtn.setHp(this.getHp());
        rtn.setMaxHp(this.getMaxHp());
        rtn.physicDmg = this.physicDmg;
        rtn.physicDef = this.physicDef;
        rtn.setPower(this.getPower());
        rtn.setMaxPower(this.getMaxPower());
        rtn.magicDmg = this.magicDmg;
        rtn.magicDef = this.magicDef;
        rtn.moveSpeed = this.moveSpeed;
        rtn.attackRange = this.attackRange;
        rtn.attackSpeed = this.attackSpeed;
        rtn.powerSpeed = this.powerSpeed;
        rtn.curPosition = this.curPosition;
        rtn.stiffpoint = this.stiffpoint;
        rtn.pushstiffpoint = this.pushstiffpoint;
        rtn.isCastingSkill = this.isCastingSkill;
        rtn.crowd = this.crowd;


        //        rtn.roundCoolDown = 0;
        //        rtn.idea = null;
        //        rtn.movingToTarget = false;
        //        rtn._round = 0;
        //        rtn.actions = [];
        //        rtn.randoms = [];
        //        rtn.randomsRec = [];
        //        rtn.stiffpoint = 0;
        return rtn;
    },

    addBattleAction: function(ba) {
        if (this.getHp() <= 0)
        {
            return;
        }
        this.actions.push(ba);
    },

    removeBattleAction: function(ba) {
        if (this.actions.length == 0)
        {
            return;
        }

        for (var i = 0; i < this.actions.length; i++)
        {
            if (this.actions[i] == ba)
            {
                this.actions.splice(i, 1);
                break;
            }
        }
    },

    findSkillByConfigId: function(id) {
        var rtn = null;
        var sks = this.hero.getSkills();
        for (var i = 0; i < sks.length; i++)
        {
            if (sks[i].config.id == id)
            {
                rtn = sks[i];
                break;
            }
        }

        if(!rtn)
        {
            for (var i = 0; i < sks.length; i++)
            {
                if (sks[i].orgSkillId == id)
                {
                    rtn = sks[i];
                    break;
                }
            }
        }
        return rtn;
    },

    findActionByConfigId: function(id) {
        var rtn = null;
        var acts = this.actions;
        for (var i = 0; i < acts.length; i++)
        {
            if (acts[i].skill.config.id == id)
            {
                rtn = acts[i];
                break;
            }
        }
        return rtn;
    },

    /**
     * 设置战斗单位当前位置
     * @param pos
     */
    setCurPosition: function(pos) {
        if (pos && (isNaN(pos.x) || isNaN(pos.y)))
        {
            return;
        }
        var npos = cc.p(Math.floor(pos.x), Math.floor(pos.y));
        this.curPosition = npos;
    },


    /**
     * 获取当前单位位置
     * @returns {null}
     */
    getCurPosition: function() {
        //var rtn = cc.p(Math.floor(this.curPosition.x*100)/100,Math.floor(this.curPosition.y*100)/100);
        return this.curPosition;
    },

    /**
     * 停止移动
     */
    stopMove: function() {
        this.movingToTarget = false;
    },

    /**
     * 回合递增
     */
    roundIncrease: function() {
        this._round++;
        if (this.attackSpeed <= 0)
        {
            this.attackSpeed = 1.0;
        }
        this.roundCoolDown = (4000 - this.attackSpeed * 150);
        if (this.__br || this.hero.beastRule) BeastRules.onRound(this);   // J408
    },


    /**
     * 获取角色已行动回合
     * @returns {number}
     */
    getRound: function() {
        return this._round;
    },

    /**
    * 添加秘籍属性
    */
    addTacticValue: function()
    {

        var list = []
        for (var i = 0; i < this.hero._tacticSkills.length; i++)
        {
            if (!Hero.gemSkillEnabled(this.hero, this.hero._tacticSkills[i].cfg)) continue;
            var sk = new Skill(this.hero._tacticSkills[i].cfg);
            sk.setLevel(this.hero._tacticSkills[i].level);
            list.push(sk);
        }

        this.addPassiveActionByList(list);
    },

    /**
     * 添加被动技能
     */
    addPassiveAction: function() {
        var list = this.hero.getSkills().slice(0);
        this.addPassiveActionByList(list);
    },

    /**
    * 通过列表添加被动 动作
    **/
    addPassiveActionByList: function(list) {
        var bmg = BattleManager.shared();
        if (!bmg)
        {
            return;
        }

        for (var j = 0; j < list.length; j++)
        {
            var sk = list[j];
            if (sk.config.getValByKey("type") == SKILLTYPE_PASSIVE && sk.status == 0)
            {
                var tobj = BattleAI.shared().getTargets(bmg.battleModle, this, sk);

                //有被动技能，生成一个BattleAction附加在作用单位身上，作用时间无限长
                var ba = new BattleAction();
                ba.actor = this;
                ba.casterAction = false;
                ba.target = tobj.t;
                ba.appendTargets = tobj.ta;
                ba.skill = sk;
                //生成一个或多个SkillEffect用于计算buff产生的效果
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
                        ske.startCountPoint = cfg.getValByKey("var_" + k + "_effect") == SKILLEFFECT_REVIVE ? _timemax_ : 0;
                        ske.removePoint = _timemax_;
                        ske.isactive = true;
                        ske.doEffStarted = false; //设置false才能进行一次计算
                        ske.buffEffVal = effval;

                        /**
                         * 一些特殊buff需要额外设置计算参数
                         */
                        //如果是共生
                        if (ske.buffStatus == SKILLEFFECT_DAMAGECOPY)
                        {
                            //表示共生伤害是值的基数是否因子
                            ske.buffEffVal2 = (cfg.getValByKey("var_" + k + "_rat") +
                                cfg.getValByKey("var_" + k + "_rat_inc") * (sk.getLevel() - 1)) * 100;
                        }

                        //如果是伤转回复 闪避
                        if (ske.buffStatus == SKILLEFFECT_DAMAGETOHEAL || ske.buffStatus == SKILLEFFECT_SHANBI
                        )
                        {
                            //表示伤转回复、闪避、暴击的几率
                            ske.buffEffVal2 = (cfg.getValByKey("var_" + k + "_rat") +
                                cfg.getValByKey("var_" + k + "_rat_inc") * (sk.getLevel() - 1)) * 100;
                        }

                        //如果是不死
                        if (ske.buffStatus == SKILLEFFECT_UNDEAD)
                        {
                            //表示不死持续时间（非buff持续时间）
                            ske.buffEffVal2 = efftime;
                        }

                        //如果是查克拉感知
                        if (ske.buffStatus == SKILLEFFECT_MAGICFEEL)
                        {
                            //表示感知增加能量的基数是否因子
                            ske.buffEffVal2 = cfg.getValByKey("var_" + k + "_type");
                        }

                        //外道轮回
                        if (ske.buffStatus == SKILLEFFECT_WAIDAOLUNHUI)
                        {
                            //表示回复血量是值还是因子
                            ske.buffEffVal2 = cfg.getValByKey("var_" + k + "_type");
                        }

                        //重生
                        if (ske.buffStatus == SKILLEFFECT_REVIVE)
                        {
                            //表示回复血量是值还是因子
                            ske.buffEffVal2 = cfg.getValByKey("var_" + k + "_type");
                        }

                        //数值抑制
                        if (ske.buffStatus == SKILLEFFECT_VALUELIMIT || ske.buffStatus == SKILLEFFECT_DMGCOLLECTER)
                        {
                            //表示抑制量是值还是因子
                            ske.buffEffVal2 = cfg.getValByKey("var_" + k + "_type");
                        }

                        //物理、法术伤害吸收
                        if (ske.buffStatus == SKILLEFFECT_PHYSICDAMAGEABSORB ||
                            ske.buffStatus == SKILLEFFECT_MAGICDAMAGEABSORB ||
                            ske.buffStatus == SKILLEFFECT_DAMAGEAPPEND ||
                            ske.buffStatus == SKILLEFFECT_POWERKILL
                        )
                        {
                            //表示吸收是值还是因子
                            ske.buffEffVal2 = cfg.getValByKey("var_" + k + "_type");
                        }


                        sk.effects[k - 1] = ske;
                    }
                }

                if (tobj.t && tobj.t.id > 0)
                {
                    tobj.t.addBattleAction(ba);
                }
                if (tobj.ta && tobj.ta.length > 0)
                {
                    for (var l = 0; l < tobj.ta.length; l++)
                    {
                        var bac = ba.clone();
                        bac.appendTargets ? bac.appendTargets.length = 0 : null;
                        bac.target = tobj.ta[l];
                        bac.casterAction = false;
                        tobj.ta[l].addBattleAction(bac);
                    }
                }
            }
        }
    },


    getRdn: function(rate) {
        var rtn = 0;
        if (BattleManager.shared().randomNode) {
            rtn = BattleManager.shared().randomNode.random(0, rate - 1)
        } else
        {
            rtn = Math.floor(Math.random() * rate);
        }

        // cc.log("Rdn"+BattleManager.shared().randomNode.count+":" + rate + "/" + rtn)

        return rtn;
    },

    reset: function(clearactions) {
        this.roundCoolDown = 0;
        this.nextidea = null;
        this.movingToTarget = false;
        this._round = 0;
        if (clearactions)
        {
            this.actions.length = 0;
            this.clearActionIn = 0;
        }
        this.stiffpoint = 0;
        this.pushstiffpoint = 0;
        this.attackSpeed = this.hero.attackSpeed;

        this.resetHpresume();
        this.resetMpresume();

        this.hero.maxhp ? this.setMaxHp(this.hero.maxhp) : null;

        this.isCastingSkill = 0;
        this.crowd = 0;

        this.inSkillPowerStatus = false;

        this.resetSkillGrow();

        this.physicDmgAppendOnlyABattle = 0;
        this.magicDmgAppendOnlyABattle = 0;
        this.j247DefStacks = 0;
        this.j247KillStacks = 0;
        this.j247ChakraStacks = 0;

        this.inSkillGuildStatus = false;
        this.skillguildTo = 0;
        this.followUnit = null;
        //        this.dmgTotal = 0;
        this.collectDmg = 0;

        this.removeIdea();

        for (var i = 0; i < this.hero.getSkills().length; i++)
        {
            this.hero.getSkills()[i].reset();
        }

        this.resetToDefaultProperty();

        this.enemygroup = null;
        this.friendgroup = null;
    },

    resetToDefaultProperty: function() {
        this.physicDmg = this.hero.physicDmg;
        this.physicDef = this.hero.physicDef;
        this.magicDmg = this.hero.magicDmg;
        this.magicDef = this.hero.magicDef;
        this.attackSpeed = this.hero.attackSpeed;
        this.physicCirt = this.hero.physicCirt;
        this.j247DefStacks = 0;
        this.j247KillStacks = 0;
        this.j247ChakraStacks = 0;
        this.magicCirt = this.hero.magicCirt;
        this.alreadyDead = false;
    },

    resetHpresume: function() {
        this.hpresume = 0;
        this.hpresumeByAppend = 0;
        this.hpresumeSplit = 0;
        this.hpresumeLast = 0;
        this.hpresumefromAction = null;
        this.hpresumeCD = 0;
        this.hpresumeIsPhysicDmg = true;
        this.hpresumeJump = 0;
    },

    resetMpresume: function() {
        this.mpresume = 0;
        this.mpresumeLast = 0;
        this.mpresumeSplit = 0;
        this.mpresumefromAction = null;
        this.mpresumeCD = 0;
    },

    resetSkillGrow: function() {
        this.skillcatagroy = 0;
        this.skillcatagroyMaxTo = 0;
        this.skillcatagroypoint = 0;
        this.skillcatagroyIsMaxCast = false;
        this.skillcatagroyappendType = 0;
        this.skillcatagroyappendValue = 0;
        this.skillcatagroypowertype = 0;
        this.inSkillPowerStatus = false;
    },

    resetSkillGuild: function() {
        this.skillguildTo = 0;
        this.inSkillGuildStatus = false;
    },

    removeIdea: function() {
        if (this.skillcatagroy > 0)
        {
            return;
        }
        if (this.idea)
        {
            this.idea.dispose();
            this.idea = null;
        }
    },
    /**
     * 是否有某id buff
     * @returns {null}
     */
    hasBuffById: function(skillid) {
        var rtn = false;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return false;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            if (sk.config.id == skillid)
            {
                rtn = true;
                break;
            }
        }
        if (this.hasBuffLimit())
        {
            return false;
        }
        return rtn;
    },

    /**
     * 是否有反伤buff
     * @returns {null}
     */
    hasFeedBack: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return rtn;
        }


        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_FEEDBACK)
                {
                    rtn = ske;
                }
            }
        }
        if (rtn && this.hasBuffLimit())
        {
            return null;
        }
        return rtn;
    },

    /**
     * 是否有buff
     * @returns {null}
     */
    hasBuff: function(buffeffect) {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return rtn;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == buffeffect)
                {
                    rtn = { ske: ske, sk: sk };
                    break;
                }
            }
        }
        return rtn;
    },

    hasLethal: function() {
        var rtn = 0;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return rtn;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_LETHAL)
                {
                    rtn++;
                    break;
                }
            }
        }

        return rtn;
    },

    /**
     * 是否有治疗影响效果
     * @returns {null}
     */
    hasHealEffect: function() {
        var rtn = [];
        var acts = this.actions;
        if (acts == null)
        {
            return null;
        }
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            var thissk = false;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_HEALEFFECT)
                {
                    thissk = true;
                    break;
                }
            }
            if (thissk)
            {
                rtn.push(sk);
            }
        }

        return rtn;
    },


    /**
     * 是否有同生buff
     * @return rtn
     */
    hasDmgCopy: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                //                if(ske.isactive && ske.buffStatus == SKILLEFFECT_DAMAGECOPY){
                if (ske.isactive && sk.config.getValByKey("var_" + (j + 1) + "_effect") == SKILLEFFECT_DAMAGECOPY)
                {
                    rtn = ske;
                }
            }
        }

        return rtn;
    },


    /**
     * 是否有点燃buff
     * @return rtn
     */
    hasFiredBuff: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_FIRED)
                {
                    rtn = ske;
                }
            }
        }

        return rtn;
    },

    /**
     * 是否有无敌
     * @return rtn
     */
    hasImmunity: function() {
        if (BeastRules.current && BeastRules.immune(this)) return true;   // J408
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && (ske.buffStatus == SKILLEFFECT_DAMAGEIMMUNITY || ske.buffStatus == SKILLEFFECT_DISSAPEAR))
                {
                    rtn = ske;
                }
            }
        }
        return rtn;
    },

    /**
     * 是否有伤害免疫
     * @return rtn
     */
    hasDamageImmunity: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_DAMAGEIMMUNITY)
                {
                    rtn = ske;
                    return rtn;
                }
            }
        }
        return rtn;
    },

    /**
     * 移除魔免buff
     */
    removeDamageImmunityBuff: function() {
        var acts =  this.actions;
        var newActions = [];
        var bmg = BattleManager.shared();
        var timepoint = bmg.battleTime();
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var has = false;
            var sk = act.skill;
            for (var j = 0; j < act.skill.effects.length; j++)
            {
                var ske = act.skill.effects[j];
                if(ske.isactive && ske.buffStatus == SKILLEFFECT_DAMAGEIMMUNITY)
                {
                    has = true;
                    break;
                }
            }

            if (!has)
            {
                newActions.push(act);

            }
            else{
                //广播Debuff消失
                if (bmg && bmg.isBattleInRunning)
                {
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, timepoint, this, sk);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffEnd, [timepoint, this, sk]);
                    }

                }
            }
        }

        this.actions = newActions;

    },


    /**
     * 是否有打掉查克拉
     * @returns {*}
     */
    hasPowerAppend: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_POWERKILL)
                {
                    rtn = ske;
                }
            }
        }

        if (rtn && rtn.buffEffVal < 0 && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },

    /**
     * 是否有伤害附加
     * @return rtn
     */
    hasDamageAppend: function() {
        var rtn = null;
        var maxske = 0;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_DAMAGEAPPEND)
                {
                    //                    rtn += ske.buffEffVal;
                    if (ske.buffEffVal > maxske)
                    {
                        maxske = ske.buffEffVal;
                        rtn = ske;
                    }
                }
            }
        }

        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },

    /**
     * 是否有伤转回复
     * @return rtn
     */
    hasDmgToHeal: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_DAMAGETOHEAL)
                {
                    rtn = ske;
                    break;
                }
            }
        }

        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },

    /**
     * J170: action này có phải kỹ năng của ĐÁ (equip.type 3) không — để chặn trần phần cộng từ đá.
     * @returns {boolean}
     */
    isGemAction: function(act) {
        return !!(act && act.skill && typeof Hero != "undefined" && Hero.isGemSkillConfig && Hero.isGemSkillConfig(act.skill.config));
    },

    /**
     * 是否有吸血buff
     * @returns rtn
     */
    hasVampire: function() {
        var rtn = null, gemEffect = null, gemValue = 0;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_VAMPIRE)
                {
                    // J170: phần hút máu cộng từ ĐÁ bị chặn ở `Hero.GEM_CAP.vampire` (kỹ năng không bị cắt).
                    if (this.isGemAction(act)) {
                        gemEffect = ske;
                        gemValue += ske.buffEffVal;
                        continue;
                    }
                    if (rtn == null)
                    {
                        rtn = ske;
                    } else
                    {
                        if (rtn.buffEffVal < ske.buffEffVal)
                        {
                            rtn = ske;
                        }
                    }
                }
            }
        }

        if (gemEffect) {
            var value = Math.min(gemValue, Hero.gemCap(this.hero, 'vampire'));
            if (!rtn || value > rtn.buffEffVal) {
                rtn = gemEffect.clone(true);
                rtn.buffEffVal = value;
            }
        }
        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },

    /**
     * 是否有重生buff 或 复活buff
     * @returns {null}
     */
    hasRevie: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && (ske.buffStatus == SKILLEFFECT_REVIVE ||
                    ske.buffStatus == SKILLEFFECT_REVIVEENEMY  ||
                    (ske.buffStatus == SKILLEFFECT_CALL && sk.config && sk.config.getValByKey("type") != SKILLTYPE_PASSIVE)
                ))
                {
                    rtn = ske;
                    rtn.skillid = sk.config.id;
                    break;
                }
            }
        }

        // if (rtn && rtn.buffStatus == SKILLEFFECT_REVIVE && this.hasBuffLimit())
        // {
        //     return null;
        // }

        return rtn;
    },

    /**
     * 检查是否有不死buff
     * @returns {null}
     */
    hasUnDead: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_UNDEAD)
                {
                    rtn = ske;
                    break;
                }
            }
        }

        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },

    /**
     * 是否有 鲛肌 buff
     * @returns {null}
     */
    hasJiaoJi: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_JIAOJI)
                {
                    rtn = ske;
                    break;
                }
            }
        }

        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },



    /**
     * 是否有 闪避 buff
     * @returns {null}
     */
    // J408: bọc hasShanbi — né theo ngữ cảnh đòn của Vĩ thú (BeastRules.current = null ngoài trận Vĩ thú ⇒ trả nguyên)
    hasShanbi: function() {
        var own = this._hasShanbiBase();
        return BeastRules.current ? BeastRules.shanbi(this, own) : own;
    },

    _hasShanbiBase: function() {
        var rtn = null, gemEffect = null, gemChance = 0;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_SHANBI)
                {
                    // J170: né tránh cộng từ ĐÁ bị chặn ở `Hero.GEM_CAP.dodge` (đơn vị % như buffEffVal2).
                    if (this.isGemAction(act)) {
                        gemEffect = ske;
                        gemChance += ske.buffEffVal2;
                    } else rtn = ske;
                    break;
                }
            }
        }

        if (gemEffect) {
            var chance = Math.min(gemChance, Hero.gemCap(this.hero, 'dodge') * 100);
            if (!rtn || chance > rtn.buffEffVal2) {
                rtn = gemEffect.clone(true);
                rtn.buffEffVal2 = chance;
            }
        }
        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },


    /**
     * 是否有 物理暴击 buff
     * @returns {null}
     */
    hasPhysicCrit: function() {
        var rtn = 0;
        var gem = 0;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_PHYSICCRIT)
                {
                    // J170: tách phần cộng từ ĐÁ để chặn trần, phần từ kỹ năng cộng nguyên.
                    if (this.isGemAction(act)) gem += ske.buffEffVal;
                    else rtn += ske.buffEffVal;
                }
            }
        }
        if (gem > 0) rtn += Math.min(gem, Hero.gemCap(this.hero, 'crit'));

        rtn += this.j247KillStacks * 0.05;   // J247(e): tầng chí mạng của Kẻ Sưu Tập Nhẫn Đao+ (30344)

        if (this.hasBuffLimit())
        {
            return 0;
        }

        return rtn;
    },

    hasMagicCrit: function() {
        var rtn = 0;
        var gem = 0;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_MAGICCRIT)
                {
                    // J170: tách phần cộng từ ĐÁ để chặn trần, phần từ kỹ năng cộng nguyên.
                    if (this.isGemAction(act)) gem += ske.buffEffVal;
                    else rtn += ske.buffEffVal;
                }
            }
        }
        if (gem > 0) rtn += Math.min(gem, Hero.gemCap(this.hero, 'crit'));

        if (this.hasBuffLimit())
        {
            return 0;
        }

        return rtn;
    },


    /**
     * 是否有医疗查克拉
     * @returns {null}
     */
    hasMagicHeal: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_MAGICHEAL)
                {
                    rtn = ske;
                    break;
                }
            }
        }
        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },

    /**
     * 是否有查克拉感知
     * @returns {null}
     */
    hasMagicFeel: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_MAGICFEEL)
                {
                    rtn = ske;
                    break;
                }
            }
        }
        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },


    /**
     * 是否有魔免
     * @returns {null}
     */
    hasMagicImmunity: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_MAGICDAMAGEABSORB
                    && sk.config.getValByKey("var_" + (j + 1) + "_type") == 1 && sk.config.getValByKey("var_" + (j + 1) + "_base") == 1
                )
                {
                    rtn = ske;
                    break;
                }
            }
        }

        return rtn;
    },


    /**
     * 是否有影缝
     * @returns BattleAction
     */
    hasStopBuffer: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_STOP)
                {
                    rtn = act;
                    break;
                }
            }
        }

        return rtn;
    },


    /**
     * 是否有魅惑
     * @returns BattleAction
     */
    hasCharmBuffer: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        var len = acts.length;
        for (var i = 0; i < len; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < 3; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_CHARM)
                {
                    rtn = ske;
                    break;
                }
            }
        }

        return rtn;
    },

    /**
     * 是否有外道轮回buff
     * @returns {null}
     */
    hasWaidaolunhui: function() {
        var rtn = null;
        if (this.lunhuiUsed) return null;   // J392: đã tung Luân Hồi trong trận này
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }


        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_WAIDAOLUNHUI)
                {
                    rtn = ske;
                    rtn.config = sk.config;
                    break;
                }
            }
        }

        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },

    findWaidaoLunhuiSkill: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_WAIDAOLUNHUI)
                {
                    rtn = sk;
                    break;
                }
            }
        }

        return rtn;
    },

    /**
     * 是否有敌方死亡增加攻击力的buff
     * @returns {null}
     */
    hasDMGupWhenKill: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }


        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_DMGUPWHENKILL)
                {
                    rtn = ske;
                    break;
                }
            }
        }
        if (rtn && this.hasBuffLimit())
        {
            return null;
        }

        return rtn;
    },


    /**
     * 是否有抑制buff效果的debuff
     * @returns {null}
     */
    hasBuffLimit: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_BUFFLIMIT)
                {
                    rtn = ske;
                    break;
                }
            }
        }
        return rtn;
    },

    /**
     * 是否有抑制数值效果的buff
     * @returns {null}
     */
    hasValueLimit: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_VALUELIMIT)
                {
                    rtn = ske;
                    break;
                }
            }
        }
        return rtn;
    },


    /**
     * 是否有伤害收集的buff
     * @returns {null}
     */
    hasDmgCollecter: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_DMGCOLLECTER)
                {
                    rtn = ske;
                    break;
                }
            }
        }
        return rtn;
    },

    /**
     * 是否有消失buff
     * @returns {null}
     */
    hasDissapear: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < 3; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_DISSAPEAR)
                {
                    rtn = ske;
                    break;
                }
            }
            if (rtn)
            {
                break;
            }
        }
        return rtn;
    },

    /**
     * 是否有解印的buff
     * @returns {null}
     */
    hasJieYin: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_JIEYIN)
                {
                    rtn = sk;
                    break;
                }
            }
        }

        return rtn;
    },

    /**
     * 是否有单体解印的buff
     * @returns {null}
     */
    hasJieYinDanTi: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_JIEYIN_DANTI)
                {
                    rtn = sk;
                    break;
                }
            }
        }

        return rtn;
    },

     /**
     * 是否有强力单体解控的buff
     * @returns {null}
     */
    hasJieYinDanTiEx: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_JIEYIN_DANTI_EX)
                {
                    rtn = sk;
                    break;
                }
            }
        }

        return rtn;
    },

    /**
     * 是否有防击退和击飞的buff
     * @returns {null}
     */
    // J384: cờ cc_guard của Hero (Boss Guild) ⇒ miễn đẩy lùi/kéo/bay; không cờ ⇒ false (hành vi cũ)
    hasCcGuard: function() {
        return !!(this.hero && this.hero.ccGuard);
    },

    // J414: cờ cc_immune (Huyết Nguyệt mức 7+) ⇒ miễn MỌI khống chế cứng; không cờ ⇒ false (hành vi cũ)
    hasCcImmune: function() {
        return !!(this.hero && this.hero.ccImmune);
    },

    hasPushImmune: function() {
        if (this.hasCcGuard()) return true;   // J384
        if (this.hasCcImmune()) return true;  // J414
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_PUSH_IMMUNE)
                {
                    rtn = sk;
                    break;
                }
            }
        }

        return rtn;
    },

    /**
     * 是否有不益buff
     * @returns {*}
     */
    hasDebuff: function() {
        var rtn = false;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var iii = 0; iii < acts.length; iii++)
        {
            var act = acts[iii];
            var sk = act.skill;
            for (var jjj = 0; jjj < sk.effects.length; jjj++)
            {
                var ske = sk.effects[jjj];
                if (ske.isactive && sk.config.getValByKey("type") != SKILLTYPE_PASSIVE && ske.removePoint < _timemax_ && ((
                    ske.buffStatus == SKILLEFFECT_STUN ||
                    ske.buffStatus == SKILLEFFECT_SILENT ||
                    ske.buffStatus == SKILLEFFECT_CHARM ||
                    ske.buffStatus == SKILLEFFECT_DISSAPEAR ||
                    ske.buffStatus == SKILLEFFECT_STOP ||
                    ske.buffStatus == SKILLEFFECT_FROG ||
                    ske.buffStatus == SKILLEFFECT_SHUILAO ||
                    ske.buffStatus == SKILLEFFECT_SLEEP ||
                    ske.buffStatus == SKILLEFFECT_BUFFLIMIT
                )
                    || (
                        (ske.buffStatus == SKILLEFFECT_MAXHP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDMGUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDMGUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDEFUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDEFUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_ATTACKSPEEDUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDAMAGEABSORB && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDAMAGEABSORB && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_HEALEFFECT && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_POWERLIMIT && ske.buffEffVal < 0)
                    )

                    || (
                        ske.buffStatus == SKILLEFFECT_DAMAGECOPY && ske.feedbackTarget == this
                    )

                ))
                {
                    rtn = true;
                    break;
                }
            }
        }

        if (rtn == null)
        {
            if (this.hpresume < 0 || this.mpresume < 0)
            {
                rtn = true;
            }
        }

        return rtn;
    },


    /**
     * 是否有不益buff（SKILLEFFECT_STUN_EXT 特殊眩晕）
     * @returns {*}
     */
    hasDebuffEx: function() {
        var rtn = false;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var iii = 0; iii < acts.length; iii++)
        {
            var act = acts[iii];
            var sk = act.skill;
            for (var jjj = 0; jjj < sk.effects.length; jjj++)
            {
                var ske = sk.effects[jjj];
                if (ske.isactive && sk.config.getValByKey("type") != SKILLTYPE_PASSIVE && ske.removePoint < _timemax_ && ((
                    ske.buffStatus == SKILLEFFECT_STUN ||
                    ske.buffStatus == SKILLEFFECT_SILENT ||
                    ske.buffStatus == SKILLEFFECT_CHARM ||
                    ske.buffStatus == SKILLEFFECT_DISSAPEAR ||
                    ske.buffStatus == SKILLEFFECT_STOP ||
                    ske.buffStatus == SKILLEFFECT_FROG ||
                    ske.buffStatus == SKILLEFFECT_SHUILAO ||
                    ske.buffStatus == SKILLEFFECT_SLEEP ||
                    ske.buffStatus == SKILLEFFECT_BUFFLIMIT ||
                    ske.buffStatus ==SKILLEFFECT_STUN_EXT
                )
                    || (
                        (ske.buffStatus == SKILLEFFECT_MAXHP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDMGUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDMGUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDEFUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDEFUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_ATTACKSPEEDUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDAMAGEABSORB && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDAMAGEABSORB && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_HEALEFFECT && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_POWERLIMIT && ske.buffEffVal < 0)
                    )

                    || (
                        ske.buffStatus == SKILLEFFECT_DAMAGECOPY && ske.feedbackTarget == this
                    )

                ))
                {
                    rtn = true;
                    break;
                }
            }
        }

        if (rtn == null)
        {
            if (this.hpresume < 0 || this.mpresume < 0)
            {
                rtn = true;
            }
        }

        return rtn;
    },

    removeLethalBuff: function() {
        for (var i = 0; i < this.actions.length; i++)
        {
            var act = this.actions[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_LETHAL)
                {
                    ske.removePoint = 1;
                }
            }
        }
    },

    /**
     * 移除所有不益buff
     */
    removeAllDebuff: function() {
        if (this.__br) BeastRules.onCleanse(this);   // J408
        var acts = this.actions;
        if (acts.length == 0)
        {
            return;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            var has = false;
            var ischardebuff = false;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.removePoint < _timemax_ && ((
                    ske.buffStatus == SKILLEFFECT_STUN ||
                    ske.buffStatus == SKILLEFFECT_SILENT ||
                    ske.buffStatus == SKILLEFFECT_CHARM ||
                    ske.buffStatus == SKILLEFFECT_DISSAPEAR ||
                    ske.buffStatus == SKILLEFFECT_STOP ||
                    ske.buffStatus == SKILLEFFECT_FROG ||
                    ske.buffStatus == SKILLEFFECT_SHUILAO ||
                    ske.buffStatus == SKILLEFFECT_SLEEP ||
                    ske.buffStatus == SKILLEFFECT_BUFFLIMIT ||
                    ske.buffStatus == SKILLEFFECT_VALUELIMIT
                )
                    || (
                        (ske.buffStatus == SKILLEFFECT_MAXHP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDMGUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDMGUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDEFUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDEFUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_ATTACKSPEEDUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDAMAGEABSORB && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDAMAGEABSORB && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_HEALEFFECT && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_POWERLIMIT && ske.buffEffVal < 0)
                    )

                    || (
                        sk.config.getValByKey("var_" + (j + 1) + "_effect") == SKILLEFFECT_DAMAGECOPY && act.actor != this
                    )

                ))
                {
                    has = true;

                    if (ske.buffStatus == SKILLEFFECT_CHARM)
                    {
                        ischardebuff = true;
                    }

                    if (sk.config.getValByKey("var_" + (j + 1) + "_effect") == SKILLEFFECT_DAMAGECOPY && act.actor != this)
                    {
                        this.removeGongshengBuff(act.actor);
                    }
                }
            }
            if (has)
            {
                var bmg = BattleManager.shared();
                var timepoint = bmg.battleTime();
                var theba = acts[i];
                acts.splice(i, 1);

                if (ischardebuff)
                {
                    this.removeIdea();
                }
                if (theba && theba.skill.effects[0].doEffStarted)
                {
                    theba.skill.effects[0].isactive = false;
                    BattleActionGenerater.instance().resumeBuff(theba.target, theba.skill.effects[0], timepoint, theba.skill);
                }
                if (theba && theba.skill.effects[1].doEffStarted)
                {
                    theba.skill.effects[1].isactive = false;
                    BattleActionGenerater.instance().resumeBuff(theba.target, theba.skill.effects[1], timepoint, theba.skill);
                }
                if (theba && theba.skill.effects[2].doEffStarted)
                {
                    theba.skill.effects[2].isactive = false;
                    BattleActionGenerater.instance().resumeBuff(theba.target, theba.skill.effects[2], timepoint, theba.skill);
                }


                //广播Debuff消失
                if (bmg && bmg.isBattleInRunning)
                {
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, timepoint, this, sk);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffEnd, [timepoint, this, sk]);
                    }

                }
            }
        }

        if (this.hpresume < 0)
        {
            this.resetHpresume();
        }

        if (this.mpresume < 0)
        {
            this.resetMpresume();
        }
    },

    removeAllDebuffEx: function() {
        var acts = this.actions;
        if (acts.length == 0)
        {
            return;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            var has = false;
            var ischardebuff = false;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];

                if (ske.isactive && ske.removePoint < _timemax_ && ((
                    ske.buffStatus == SKILLEFFECT_STUN ||
                    ske.buffStatus == SKILLEFFECT_SILENT ||
                    ske.buffStatus == SKILLEFFECT_CHARM ||
                    ske.buffStatus == SKILLEFFECT_DISSAPEAR ||
                    ske.buffStatus == SKILLEFFECT_STOP ||
                    ske.buffStatus == SKILLEFFECT_FROG ||
                    ske.buffStatus == SKILLEFFECT_SHUILAO ||
                    ske.buffStatus == SKILLEFFECT_SLEEP ||
                    ske.buffStatus == SKILLEFFECT_BUFFLIMIT ||
                    ske.buffStatus == SKILLEFFECT_VALUELIMIT ||
                    ske.buffStatus ==SKILLEFFECT_STUN_EXT
                )
                    || (
                        (ske.buffStatus == SKILLEFFECT_MAXHP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDMGUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDMGUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDEFUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDEFUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_ATTACKSPEEDUP && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_PHYSICDAMAGEABSORB && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_MAGICDAMAGEABSORB && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_HEALEFFECT && ske.buffEffVal < 0) ||
                        (ske.buffStatus == SKILLEFFECT_POWERLIMIT && ske.buffEffVal < 0)
                    )

                    || (
                        sk.config.getValByKey("var_" + (j + 1) + "_effect") == SKILLEFFECT_DAMAGECOPY && act.actor != this
                    )

                ))
                {
                    has = true;

                    if (ske.buffStatus == SKILLEFFECT_CHARM)
                    {
                        ischardebuff = true;
                    }

                    if (sk.config.getValByKey("var_" + (j + 1) + "_effect") == SKILLEFFECT_DAMAGECOPY && act.actor != this)
                    {
                        this.removeGongshengBuff(act.actor);
                    }
                }
            }
            if (has)
            {
                var bmg = BattleManager.shared();
                var timepoint = bmg.battleTime();
                var theba = acts[i];
                acts.splice(i, 1);

                if (ischardebuff)
                {
                    this.removeIdea();
                }
                if (theba && theba.skill.effects[0].doEffStarted)
                {
                    theba.skill.effects[0].isactive = false;
                    BattleActionGenerater.instance().resumeBuff(theba.target, theba.skill.effects[0], timepoint, theba.skill);
                }
                if (theba && theba.skill.effects[1].doEffStarted)
                {
                    theba.skill.effects[1].isactive = false;
                    BattleActionGenerater.instance().resumeBuff(theba.target, theba.skill.effects[1], timepoint, theba.skill);
                }
                if (theba && theba.skill.effects[2].doEffStarted)
                {
                    theba.skill.effects[2].isactive = false;
                    BattleActionGenerater.instance().resumeBuff(theba.target, theba.skill.effects[2], timepoint, theba.skill);
                }


                //广播Debuff消失
                if (bmg && bmg.isBattleInRunning)
                {
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, timepoint, this, sk);

                    var bmg = BattleManager.shared();
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffEnd, [timepoint, this, sk]);
                    }

                }
            }
        }

        if (this.hpresume < 0)
        {
            this.resetHpresume();
        }

        if (this.mpresume < 0)
        {
            this.resetMpresume();
        }
    },

    /**
     * 移除飞段身上共生技能的弹射到自身的buff
     */
    removeGongshengBuff: function(sunit) {
        if (sunit.hero.config.id != 10320)
        {
            return;
        }

        var acts = sunit.actions;
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var has = false;
            for (var j = 0; j < act.skill.effects.length; j++)
            {
                var ske = act.skill.effects[j];
                if (ske.feedbackTarget == this)
                {
                    has = true;
                }
            }

            if (has)
            {
                acts.splice(i, 1);
                break;
            }
        }

    },


    /**
     * 获取导致消失buff的技能
     * @returns {null}
     */
    getDissapearSkill: function() {
        var rtn = null;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_DISSAPEAR)
                {
                    rtn = sk;
                    break;
                }
            }
            if (rtn)
            {
                break;
            }
        }

        return rtn;
    },

    /**
     * 是否有不可发大招的buff
     * @returns {null}
     */
    hasFaintBuff: function(timepoint) {

        var rtn = false;
        var acts = this.actions;
        if (acts.length == 0)
        {
            return false;
        }

        if (this.pushstiffpoint > 0)
        {
            return true;
        }


        var len = acts.length;
        for (var i = 0; i < len; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < 3; j++)
            {
                var ske = sk.effects[j];
                if (!ske.isactive)
                {
                    continue;
                }
                if (ske.buffStatus == SKILLEFFECT_DISSAPEAR ||
                    ske.buffStatus == SKILLEFFECT_STUN ||
                    ske.buffStatus == SKILLEFFECT_STOP ||
                    ske.buffStatus == SKILLEFFECT_SHUILAO ||
                    ske.buffStatus == SKILLEFFECT_FROG ||
                    ske.buffStatus == SKILLEFFECT_SLEEP ||
                    ske.buffStatus == SKILLEFFECT_STUN_EXT
                )
                {
                    rtn = true;
                    break;
                }
            }
            if (rtn)
            {
                break;
            }
        }
        return rtn;
    },


    /**
     * 是否有相同的buff在身上
     * @param skill
     * @returns {boolean}
     */
    hasSameBuff: function(skill) {
        var rtn = false;
        var thisidnum = 0;
        for (var i = 0; i < this.actions.length; i++)
        {
            var act = this.actions[i];
            if (act.skill == skill)
            {
                continue;
            }
            var actisactive = false;
            for (var k = 0; k < 3; k++)
            {
                if (act.skill.effects[k].isactive && !actisactive)
                {
                    actisactive = true;
                }
            }
            if (actisactive && act.skill.config.id == skill.config.id)
            {
                thisidnum++;
            }
        }
        if (thisidnum >= 1)
        {
            rtn = true;
        }
        return rtn;
    },

    hasPowerLimitBuff: function() {
        var rtn = [];
        var acts = this.actions;

        if (acts == null)
        {
            return null;
        }
        if (acts.length == 0)
        {
            return null;
        }
        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            var hasske = null;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && ske.buffStatus == SKILLEFFECT_POWERLIMIT)
                {
                    hasske = ske;
                    break;
                }
            }

            if (hasske)
            {
                rtn.push(hasske);
            }
        }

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
            if (this.hero && this.hero.config.id == womanHero[i])
            {
                this.female = 1;
                break;
            }
        }
        return this.female == 1;
    },


    dispose: function() {
        this.actions = null;
        this.randoms = null;
        this.randomsRec = null;
    },

    onProcess: function(bmg, timepoint, processSplit) {

        var unit = this;
        var bm = bmg.battleModle;
        var ag = bm.attackGroup;
        var dg = bm.defenceGroup;
        var bag = BattleActionGenerater.instance();
        //地板目标跟踪目标
        if (unit.id == -1)
        {
            if (unit.followUnit != null)
            {
                unit.setCurPosition(unit.followUnit.getCurPosition());
            }
        }

        if (unit.clearActionIn > 0 && unit.clearActionIn <= timepoint)
        {
            unit.clearActionIn = 0;
            unit.actions.length = 0;
        }


        //单位即将解印
        if (unit.willJieYin)
        {

            var jyact = unit.findActionByConfigId(unit.willJieYinSkillId);
            var jysk = unit.hasJieYin();

            //有解印buff且已冷却(全体)
            if (jysk && jysk.cooldown == 0)
            {
                //解印几率
                var rate = (jysk.config.getValByKey("var_1_base") +
                    (jysk.getLevel() - 1) * jysk.config.getValByKey("var_1_inc")) * 100;

                // var arng = jysk.config.getValByKey("arng");

                // // 对自己解控
                // if(arng == 13){
                //     var rdn = unit.getRdn(100);
                //     var u = unit;
                //     if (u.getHp() > 0)
                //     {
                //         if (jyact && rdn < rate)
                //         {
                //             var clonejyact = jyact.clone();
                //             clonejyact.target = u;
                //             clonejyact.actor = u;
                //             u.removeAllDebuff();
                //             u.stiffpoint = timepoint + jysk.config.getValByKey("hit_recover_time");


                //             //需要广播一个onHurt事件来播放特效
                //             //                                    EventDispatcher.shared().dispatchEvent(BattleEvent.onHurt, timepoint, u, clonejyact);
                //             EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, u, clonejyact);
                //             var bmg = BattleManager.shared();
                //             if (bmg.replaydata)
                //             {
                //                 bmg.replaydata.pushAction(timepoint, BattleEvent.onHurt, [timepoint, u, clonejyact]);
                //             }

                //             if (bmg && bmg.openlog)
                //             {
                //                 cc.log("[" + timepoint + "] >> 【" + u.hero.config.name + "(id:" + u.id + ",x:" + u.getCurPosition().x + ",y:" +
                //                     u.getCurPosition().y + ")】施放了解印");
                //             }
                //         }
                //     }
                // }
                // 全体解控
                var fg = unit.getFriends(bm);
                for (var j = 0; j < fg.length; j++)
                {
                    var rdn = unit.getRdn(100);
                    var u = fg[j];
                    if (u.getHp() > 0)
                    {
                        if (jyact && (u == unit || rdn < rate))
                        {
                            var clonejyact = jyact.clone();
                            clonejyact.target = u;
                            clonejyact.actor = u;
                            u.removeAllDebuff();
                            if (u == unit)
                            {
                                u.stiffpoint = timepoint + jysk.config.getValByKey("hit_recover_time");
                            }


                            //需要广播一个onHurt事件来播放特效
                            //                                    EventDispatcher.shared().dispatchEvent(BattleEvent.onHurt, timepoint, u, clonejyact);
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, u, clonejyact);
                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHurt, [timepoint, u, clonejyact]);
                            }

                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >> 【" + u.hero.config.name + "(id:" + u.id + ",x:" + u.getCurPosition().x + ",y:" +
                                    u.getCurPosition().y + ")】施放了解印");
                            }
                        }
                    }
                }

                //增加解印冷却
                jysk.cooldown += jysk.config.getValByKey("cd_rnd");
            }


            // 单体解控
            if(!jysk)
            {
                var jyact = unit.findActionByConfigId(unit.willJieYinSkillId);
                jysk = unit.hasJieYinDanTi();
                if (jysk && jysk.cooldown == 0)
                {
                    //解印几率
                    var rate = (jysk.config.getValByKey("var_1_base") +
                        (jysk.getLevel() - 1) * jysk.config.getValByKey("var_1_inc")) * 100;

                    // 对自己解控
                    var rdn = unit.getRdn(100);
                    var u = unit;
                    if (u.getHp() > 0)
                    {
                        if (jyact && rdn < rate)
                        {
                            var clonejyact = jyact.clone();
                            clonejyact.target = u;
                            clonejyact.actor = u;
                            u.removeAllDebuff();
                            u.stiffpoint = timepoint + jysk.config.getValByKey("hit_recover_time");


                            //需要广播一个onHurt事件来播放特效
                            //                                    EventDispatcher.shared().dispatchEvent(BattleEvent.onHurt, timepoint, u, clonejyact);
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, u, clonejyact);
                            var bmg = BattleManager.shared();
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHurt, [timepoint, u, clonejyact]);
                            }

                            if (bmg && bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >> 【" + u.hero.config.name + "(id:" + u.id + ",x:" + u.getCurPosition().x + ",y:" +
                                    u.getCurPosition().y + ")】施放了解印");
                            }
                        }
                    }

                    //增加解印冷却
                    jysk.cooldown += jysk.config.getValByKey("cd_rnd");
                }
                else{
                    // 强力单体解控
                    jysk = unit.hasJieYinDanTiEx();
                    if (jysk && jysk.cooldown == 0)
                    {
                        //解印几率
                        var rate = (jysk.config.getValByKey("var_1_base") +
                            (jysk.getLevel() - 1) * jysk.config.getValByKey("var_1_inc")) * 100;

                        // 对自己解控
                        var rdn = unit.getRdn(100);
                        var u = unit;
                        if (u.getHp() > 0)
                        {
                            if (jyact && rdn < rate)
                            {
                                var clonejyact = jyact.clone();
                                clonejyact.target = u;
                                clonejyact.actor = u;
                                u.removeAllDebuffEx();
                                u.stiffpoint = timepoint + jysk.config.getValByKey("hit_recover_time");


                                //需要广播一个onHurt事件来播放特效
                                //                                    EventDispatcher.shared().dispatchEvent(BattleEvent.onHurt, timepoint, u, clonejyact);
                                EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, u, clonejyact);
                                var bmg = BattleManager.shared();
                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onHurt, [timepoint, u, clonejyact]);
                                }

                                if (bmg && bmg.openlog)
                                {
                                    cc.log("[" + timepoint + "] >> 【" + u.hero.config.name + "(id:" + u.id + ",x:" + u.getCurPosition().x + ",y:" +
                                        u.getCurPosition().y + ")】施放了解印");
                                }
                            }
                        }

                        //增加解印冷却
                        jysk.cooldown += jysk.config.getValByKey("cd_rnd");
                    }
                }

            }
            delete unit.willJieYin;
        }



        //如果单位需要自杀
        if (unit.killPoint > 0 && unit.killPoint <= timepoint)
        {
            unit.actions.length = 0;
            unit.setHp(0);
            EventDispatcher.shared().dispatchEvent(BattleEvent.killCalledUnit, unit);
            if (bmg.replaydata)
            {
                bmg.replaydata.pushAction(timepoint, BattleEvent.killCalledUnit, [unit]);
            }
            if (bmg.openlog)
            {
                cc.log("[" + timepoint + "] 【" + unit.hero.config.name + "】已自杀");
            }
            unit.killPoint = 0;
        }


        if (unit.getHp() <= 0 && !unit.outbattle)
        {
            var hasrevie = unit.hasRevie();
            if (hasrevie == null) {
                unit.outbattle = true;
                unit.setPower(0);
                unit.reset(false);
                // 延迟3秒清除actions
                unit.clearActionIn = timepoint + 3000;

                if (unit.isMonster && unit.dropMoney > 0)
                {
                    EventDispatcher.shared().dispatchEvent(EventConst.moneyDroped, unit.dropMoney);
                    unit.dropMoney = 0;
                }
                if (unit.isMonster && unit.dropItem && unit.dropItem.length > 0)
                {
                    EventDispatcher.shared().dispatchEvent(EventConst.itemDroped, unit.dropItem.slice(0), unit);
                    unit.dropItem.length = 0;
                }
            } else {
                var acts = unit.actions;
                for (var i = 0; i < acts.length; i++)
                {
                    var act = acts[i];
                    var sk = act.skill;
                    for (var j = 0; j < sk.effects.length; j++)
                    {
                        var ske = sk.effects[j];
                        if (ske.buffStatus == SKILLEFFECT_REVIVE && ske.startCountPoint >= _timemax_ &&
                            ske.isactive && !ske.doEffStarted && sk.config.id == 20326) {
                            sk.effects[j].startCountPoint = timepoint
                            break;
                        }
                    }
                }
            }
        } else if (unit.getHp() <= 0)
        {
            return;
        }


        if (unit.willKillHp > 0 && unit.willKillHpPoint > 0 && unit.willKillHpPoint <= timepoint)
        {
            if (unit.getHp() - unit.willKillHp<= 0)
            {
                var hasrevie = unit.hasRevie(); //复活不能杀死
                if(hasrevie)
                {
                    //免疫 ，去掉伤害debuff
                    unit.resetHpresume();
                }
                else{

                    var sk = unit.getDissapearSkill();
                    if(sk != null && sk.config.getValByKey("var_1_effect") == SKILLEFFECT_REVIVE) // 等待复活不能杀
                    {

                    }
                    else{
                        //直接对目标进行伤害杀伤（无视防御）
                        unit.killHp(unit.willKillHp);
                        bag.undeadActive(unit, timepoint);
                    }
                }
            }
            else
            {
                // J395 (A1, giống Hồi Ức / Shinobi test): sát thương đánh kèm (effect 28 DAMAGEAPPEND, 56 thu sát thương,
                // hpresumeByAppend) trước chỉ trừ máu khi đủ giết ⇒ đòn không giết hiện số mà máu không giảm (Kiba, Sai,
                // Shisui, Kashin Koji, Boruto, Shimon Gai...). Nay trừ cả khi không giết; Tam Vĩ 16301 vẫn chỉ nhận 1.
                unit.killHp(unit.willKillHp);
            }
            if (unit.hero.config.id == 16301)
            {
                //三尾只受1点伤害
                unit.willKillHp = 1;
            }

            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, unit, (unit.willKillHp + (0.0000001)));

            if (bmg.replaydata)
            {
                bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, unit, (unit.willKillHp + (0.0000001))]);
            }

            if (bmg.openlog)
            {
                cc.log("[" + timepoint + "] >>【" + unit.hero.config.name + "(id:" + unit.id + ",x:" +
                    unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + "," + unit.getHp() + "/" + unit.getMaxHp() + ")】受到了 " + unit.willKillHp + "附加伤害");
            }
            unit.willKillHp = 0;
            unit.willKillHpPoint = 0;
        }


        if (unit.willAddPowerPoint > 0 && unit.willAddPowerPoint <= timepoint)
        {
            var realadd = unit.setPower(unit.getPower() + unit.willAddPower);
            if (realadd != 0)
            {
                EventDispatcher.shared().dispatchEvent(BattleEvent.onPowerUp, timepoint, unit, realadd);

                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onPowerUp, [timepoint, unit, realadd]);
                }

                if (bmg.openlog)
                {
                    cc.log("[" + timepoint + "] >>【" + unit.hero.config.name + "(id:" + unit.id + ",x:" +
                        unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + "," + unit.getHp() + "/" + unit.getMaxHp() + ")】能量变化（偷取或被偷取）： " + realadd);
                }
            }
            unit.willAddPower = 0;
            unit.willAddPowerPoint = 0;
        }

        //如果单位有消失的debuff
        var disske = unit.hasDissapear();
        if (disske != null)
        {
            if (disske.removePoint <= timepoint)
            {
                var sk = unit.getDissapearSkill();
                if (sk)
                {
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, timepoint, unit, sk);
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffEnd, [timepoint, unit, sk]);
                    }

                    bag.removeDissapearBuff(unit);
                    if (bmg.openlog)
                    {
                        cc.log("[" + timepoint + "] >>【" + unit.hero.config.name + "】受到的BUFF技能 == " + sk.config.name + " == 已过期");
                    }

                    //特殊处理，如果是复生buff消失，表示此单位马上复活,广播复活消息
                    if (sk.config.getValByKey("var_1_effect") == SKILLEFFECT_REVIVE)
                    {
                        //广播一条假死重生的信息
                        EventDispatcher.shared().dispatchEvent(BattleEvent.onRevie, timepoint, unit);
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onRevie, [timepoint, unit]);
                        }
                        if (bmg.openlog)
                        {
                            cc.log("[" + timepoint + "] >>【" + unit.hero.config.name + "】已重生");
                        }
                    }
                }


                // 检查是否有过期的action,有则移除
                // var acts = unit.actions;
                // for (var k = 0; k < acts.length; k++)
                // {
                //     var act = acts[k];
                //     var rmthisact = false;
                //     for (var kk = 0; kk < act.skill.effects.length; kk++)
                //     {
                //         var eff = act.skill.effects[kk];
                //         if (eff.isactive && eff.removePoint <= timepoint)
                //         {
                //             rmthisact = true;
                //             break;
                //         }
                //     }
                //     if (rmthisact)
                //     {
                //         EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, timepoint, unit, act.skill);
                //         if (bmg.replaydata)
                //         {
                //             bmg.replaydata.pushAction(timepoint, BattleEvent.onBuffEnd, [timepoint, unit, act.skill]);
                //         }
                //         acts.splice(k, 1);
                //         k--;
                //     }
                // }
                if (unit.hpresumefromAction != null)
                {
                    if (unit.hpresumeLast <= timepoint)
                    {
                        unit.resetHpresume();
                    }
                }
                if (unit.mpresumefromAction != null)
                {
                    if (unit.mpresumeLast <= timepoint)
                    {
                        unit.resetMpresume();
                    }
                }

            } else
            {
                return;
            }
        }


        //检查硬直
        if (unit.stiffpoint > 0 && unit.stiffpoint <= timepoint)
        {
            unit.stiffpoint = 0;
        }
        if (unit.pushstiffpoint > 0 && unit.pushstiffpoint <= timepoint)
        {
            unit.pushstiffpoint = 0;
        }
        if (unit.isCastingSkill > 0 && unit.isCastingSkill <= timepoint)
        {
            unit.isCastingSkill = 0;
        }


        //检查单位能量是否能发大招
        if (bmg._runningout > 0 || unit.isMonster || bmg.replaydata || bmg.isCheck())
        {
            if (! unit.isMonster && bmg.isCheck())
            {
                // 不是怪物
                // 处于检查逻辑中

                if (bmg.checkPara)
                {
                    // 检查是否到了使用技能时机
                    var useList = []
                    for (var i = 0; i < bmg.checkPara.skillCastList.length; ++i) {
                        if (bmg.checkPara.skillCastList[i].timepoint <= timepoint) {
                            if (bmg.checkPara.skillCastList[i].unit_id == unit.id)
                            {
                                useList.push(i)
                                var useSkillData = bmg.checkPara.skillCastList[i]
                                if (useSkillData.type == 2)
                                {
                                    // type=2 仅为客户端 UI 探测记录，不回放 canCastSkill：
                                    // getIdea 会消耗 SCRandom，与客户端墙钟 onbeat 穿插时序不一致，会导致校验分叉
                                } else
                                {
                                    // 使用技能
                                    unit.castSkill(bmg, useSkillData.timepoint);
                                }
                            }
                        } else {
                            break;
                        }
                    }

                    // 删除已经处理的列表
                    for (var i = useList.length - 1; i >= 0; --i) {
                        bmg.checkPara.skillCastList.splice(useList[i], 1)
                    }
                }
            } else
            if (unit.getPower() == unit.getMaxPower())
            {
                unit.castSkill(bmg, timepoint);
            }
        }

        if (bmg.clientSkillCastList &&
            bmg.clientSkillCastList.length > 0 &&
            bmg.clientSkillCastList[0].unit_id == unit.id)
        {
            var useSkillData = bmg.clientSkillCastList.shift()
            unit.castSkill(bmg, timepoint);

            if (bmg.skillCastList)
            {
                // 记录真正使用技能的时间
                bmg.pushBattleRecord(1, unit.id, timepoint)
            }
        }

        var inlist = false;
        //检查大招列表，如果有人在发大招，此人若不在列表则忽略
        if (bmg.castingBigSkill.length > 0)
        {
            for (var j = 0; j < bmg.castingBigSkill.length; j++)
            {
                if (unit == bmg.castingBigSkill[j])
                {
                    inlist = true;
                    break;
                }
            }
            //暂停所有单位，需要延迟其身上的action
            var acts = unit.actions;
            for (var k = 0; k < acts.length; k++)
            {
                var isactionskillincastinglist = false;
                if (acts[k].skill.effects)
                {
                    for (var n = 0; n < bmg.castingBigSkillIds.length; n++)
                    {
                        var casting = bmg.castingBigSkillIds[n];
                        if (casting == acts[k].skill.config.id)
                        {
                            isactionskillincastinglist = true;
                        }
                    }

                    //如果该action是正在发的大招的列表中，则不延迟
                    if (isactionskillincastinglist)
                    {
                        continue;
                    }

                    for (var kk = 0; kk < acts[k].skill.effects.length; kk++)
                    {
                        var eff = acts[k].skill.effects[kk];
                        //如果这个非大招action已经激活且尚未生效，则延长其生效时间
                        if (eff.isactive && !eff.doEffStarted)
                        {
                            eff.startCountPoint += processSplit;
                        } else if (eff.isactive && eff.doEffStarted)
                        {
                            eff.removePoint += processSplit;
                        }
                    }
                }
            }
            //延长间隔技能的时间点
            if (unit.hpresumeLast > 0)
            {
                unit.hpresumeLast += processSplit;
                unit.hpresumeCD += processSplit;
            }

            if (unit.mpresumeLast > 0)
            {
                unit.mpresumeLast += processSplit;
                unit.mpresumeCD += processSplit;
            }

            //延长硬直时间
            if (unit.stiffpoint > 0)
            {
                unit.stiffpoint += processSplit;
            }

            if (unit.pushstiffpoint > 0)
            {
                unit.pushstiffpoint += processSplit;
            }

            if (unit.isCastingSkill > 0)
            {
                unit.isCastingSkill += processSplit;
            }

            //延长蓄力时间
            if (unit.skillcatagroyMaxTo > 0)
            {
                unit.skillcatagroyMaxTo += processSplit;
                unit.skillcatagroypoint += processSplit;
            }

            //延长引导时间
            if (unit.skillguildTo > 0)
            {
                unit.skillguildTo += processSplit;
            }
        }

        //单位被击中逻辑计算（如果有人在发大招暂停中，则这些大招依然需要处理逻辑）
        if (unit.actions.length > 0)
        {
            var actlist = bag.countSkillEffect(unit, timepoint, bm);
            if (actlist.length > 0)
            {
                var actlentotal = actlist.length;
                for (var aclen = 0; aclen < actlentotal; aclen++)
                {
                    if (bmg.openlog)
                    {
                        cc.log("[" + timepoint + "] >> 【" + unit.hero.config.name + "(id:" + unit.id + ",x:" +
                            unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + ")】被技能 ==" + actlist[aclen].skill.config.name + "== 影响，(" + Math.floor(unit.getHp()) + "/" + Math.floor(unit.getMaxHp()) + ") 物伤：" + actlist[aclen].skill.effects[0].physicDmg +
                            "(" + actlist[aclen].skill.effects[1].physicDmg + "," + actlist[aclen].skill.effects[2].physicDmg + ")" +
                            " 法伤：" + actlist[aclen].skill.effects[0].magicDmg + "(" + actlist[aclen].skill.effects[1].magicDmg + "," + actlist[aclen].skill.effects[2].magicDmg + ")" + " 治疗：" + actlist[aclen].skill.effects[0].heal
                        );
                    }

                    //特殊处理（解印不广播事件）
                    if (actlist[aclen].skill.config.id == 20414 || actlist[aclen].skill.config.id == 20574 || actlist[aclen].skill.config.id == 20645 || actlist[aclen].skill.config.id == 20794)
                    {
                        continue;
                    }

                    EventDispatcher.shared().dispatchEvent(BattleEvent.onHurt, timepoint, unit, actlist[aclen]);
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onHurt, [timepoint, unit, actlist[aclen]]);
                    }

                }
            }

            //判断单位身上是否有持续造成伤害（治疗）
            if (unit.hpresumeLast > 0 && unit.hpresumeLast > timepoint)
            {
                if (unit.hpresumeCD == 0)
                {
                    //间隔时间已到，计算效果
                    unit.hpresumeCD = unit.hpresumeSplit;
                    //计算免伤
                    if (unit.hpresume > 0)
                    {
                        //伤害
                        var pc = 0;
                        var def = 0;
                        if (unit.hpresumeIsPhysicDmg)
                        {
                            def = unit.physicDef;
                            var pcObj = bag.physicBuffCounter(unit.hpresumefromAction.actor, unit, bm, timepoint, unit.hpresume);
                            pc = pcObj.v;
                            if (pc == -1)
                            {
                                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, unit, 1);
                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, unit, 1]);
                                }
                            }
                        } else
                        {
                            def = unit.magicDef;
                            var pcObj = bag.magicBuffCounter(unit.hpresumefromAction.actor, unit, bm, timepoint, unit.hpresume);
                            pc = pcObj.v;
                            if (pc == -1)
                            {
                                EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, unit, 2);
                                if (bmg.replaydata)
                                {
                                    bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, unit, 2]);
                                }
                            }
                        }

                        if (pc == -2)
                        {
                            EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, unit, 3);
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, unit, 3]);
                            }
                        }

                        if (pc == -1 || pc == -2)
                        {
                            //免疫 ，去掉伤害debuff
                            unit.resetHpresume();
                        } else
                        {
                            //计算最终伤害（伤害 - （ 防御 + 防御加成 + 免伤）/ 作用次数）
                            var dmg = unit.hpresume;// - ((Math.max(def,0) + pc)/unit.hpresumeJump);
                            if (dmg <= 0)
                            {
                                dmg = 1;
                            }
                            unit.killHp(dmg);

                            if (unit.hpresumeByAppend > 0)
                            {
                                unit.willKillHp = unit.hpresumeByAppend;
                                unit.willKillHpPoint = timepoint + _battle_runningout_split * 20;
                            }

                            if (unit.getHp() <= 0)
                            {
                                bag.undeadActive(unit, timepoint);
                            }

                            EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, unit, Math.floor(dmg));
                            if (bmg.replaydata)
                            {
                                bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, unit, Math.floor(dmg)]);
                            }

                            if (bmg.openlog)
                            {
                                cc.log("[" + timepoint + "] >>【" + unit.hero.config.name + "(id:" + unit.id + ",x:" +
                                    unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + ")】受到了 ==" + (dmg) + "== 点伤害");
                            }


                            //累计总伤害
                            if (dmg > 0 && unit.hpresumeIsPhysicDmg)
                            {
                                unit.hpresumefromAction.actor.dmgTotal += dmg;
                            }
                            if (dmg > 0 && !unit.hpresumeIsPhysicDmg)
                            {
                                unit.hpresumefromAction.actor.dmgTotal += dmg;
                            }
                        }
                    } else if (unit.hpresume < 0)
                    {
                        //治疗
                        var realheal = unit.healHp(0 - unit.hpresume);
                        EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, timepoint, unit, -Math.floor(realheal));
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onHeal, [timepoint, unit, -Math.floor(realheal)]);
                        }
                        if (bmg.openlog)
                        {
                            cc.log("[" + timepoint + "] >>【" + unit.hero.config.name + "(id:" + unit.id + ",x:" +
                                unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + ")】受到了 ==" + (realheal) + "== 点治疗");
                        }
                    }
                }
                unit.hpresumeCD = Math.max(0, unit.hpresumeCD - processSplit);
            } else if (unit.hpresumeLast > 0 && unit.hpresumeLast <= timepoint)
            {
                unit.resetHpresume();
            }


            //判断单位身上是否有持续造成能量补充（损耗）的技能
            if (unit.mpresumeLast > 0 && unit.mpresumeLast > timepoint)
            {
                if (unit.mpresumeCD == 0)
                {
                    //间隔时间已到，计算效果
                    unit.mpresumeCD = unit.mpresumeSplit;
                    unit.setPower(unit.getPower() - unit.mpresume);
                }
                unit.mpresumeCD = Math.max(0, unit.mpresumeCD - processSplit);
            } else if (unit.mpresumeLast > 0 && unit.mpresumeLast <= timepoint)
            {
                unit.mpresume = 0;
                unit.mpresumeSplit = 0;
                unit.mpresumeLast = 0;
                unit.mpresumeCD = 0;
                unit.mpresumefromAction = null;
            }


            if (unit.getHp() <= 0)
            {
                //如果作用后战斗单位已死亡，则忽略
                if (unit.isMonster && unit.dropMoney > 0)
                {
                    EventDispatcher.shared().dispatchEvent(EventConst.moneyDroped, unit.dropMoney);
                    unit.dropMoney = 0;
                }
                if (unit.isMonster && unit.dropItem && unit.dropItem.length > 0)
                {
                    EventDispatcher.shared().dispatchEvent(EventConst.itemDroped, unit.dropItem.slice(0), unit);
                    unit.dropItem.length = 0;
                }
                return;
            }
        }


        //如果有人在发大招，且该单位不再大招列表内，则忽略其他逻辑
        if (bmg.castingBigSkill.length > 0 && !inlist)
        {
            return;
        }

        //单位回合冷却
        if (unit.roundCoolDown > 0 && bmg.castingBigSkill.length == 0)
        {
            unit.roundCoolDown -= processSplit;
            if (unit.roundCoolDown < 0)
            {
                unit.roundCoolDown = 0;
            }
        }


        //判断单位是否在蓄力
        if (unit.inSkillPowerStatus)
        {
            //如果在蓄力，判断蓄力时间是否已到最大值
            if (timepoint >= unit.skillcatagroyMaxTo)
            {
                //已到最大值，自动释放
                //计算蓄力带来的增益
                var last = unit.skillcatagroyMaxTo - unit.skillcatagroypoint;
                var upto = Math.floor(last / 1000);

                if (last >= unit.idea.skill.config.getValByKey("max_time"))
                {
                    unit.skillcatagroyIsMaxCast = true;
                }

                //计算增益数值
                unit.skillcatagroyappendValue = upto * unit.idea.skill.config.getValByKey("power_var");
                unit.inSkillPowerStatus = false;

                EventDispatcher.shared().dispatchEvent(BattleEvent.onSkillGrowEnd, timepoint, unit, unit.idea.skill);
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onSkillGrowEnd, [timepoint, unit, unit.idea.skill]);
                }
            }
        }


        //判断单位是否在引导
        if (unit.inSkillGuildStatus)
        {
            //如果在引导，判断引导时间是否已到
            if (timepoint >= unit.skillguildTo)
            {
                //已到最大值，清除引导
                unit.inSkillGuildStatus = false;
                unit.skillguildTo = 0;
            }
        }


        if (!this.canUnitAction(bmg, timepoint, false))
        {
            //单位是否在蓄力，是则不清空想法
            if (unit.inSkillPowerStatus || unit.inSkillGuildStatus)
            {

            } else
            {
                //如果单位无法做动作，则忽略
                unit.removeIdea();
                if (unit.movingToTarget)
                {
                    unit.stopMove();
                }
            }

            //如果是刚开始引导，则继续逻辑action计算（可以行动）
            if (unit.beginGuild)
            {
                unit.beginGuild = false;
            } else
            {
                return;
            }

        }


        if (bmg.lossTarget(timepoint))
        {
            bmg.stopAllMovingUnit();
            return;
        }

        if (unit.hasCharmBuffer() && unit.getAliveFriends(bmg.battleModle).length == 1)
        {
            return;
        }


        if (unit.idea && (unit.idea.target == null || unit.idea.target.hasDissapear()))
        {
            unit.removeIdea();
            //找不到目标，忽略
            return;
        }

        var getAction = false;
        var cantouchtarget = false;
        //移动逻辑
        if (unit.movingToTarget)
        {
            if (unit.pushstiffpoint > 0)
            {
                unit.pushstiffpoint = 0;
                unit.removeIdea();
            }

            if (unit.stiffpoint > 0)
            {
                //上次硬直结束，重置硬直时间,清空想法进入下次轮询
                unit.stiffpoint = 0;
                unit.removeIdea();
            }

            if (unit.isCastingSkill > 0)
            {
                //上次发招结束，重置发招时间,清空想法进入下次轮询
                unit.isCastingSkill = 0;
                unit.removeIdea();
            }

            if (unit.idea == null)
            {
                unit.stopMove();
                return;
            }

            var target = unit.idea.target;

            if (target.getHp() <= 0)
            {
                //如果目标已死，则清空想法并进入下一轮
                unit.removeIdea();
                if (unit.movingToTarget)
                {
                    unit.stopMove();
                }
                return;
            }


            var pos = cc.p(unit.getCurPosition().x, unit.getCurPosition().y);
            var movedirx = 1;
            var losstarget = false;

            if (target.id == -1 || target == unit || bmg.isAgUnit(unit) == bmg.isAgUnit(target))
            {
                var mtar = unit.nearlyEnemy(bm, false, false);
                if (mtar == null)
                {
                    losstarget = true;
                } else
                {
                    movedirx = mtar.getCurPosition().x >= unit.getCurPosition().x ? 1.0 : -1.0;
                }
            } else
            {
                movedirx = target.getCurPosition().x >= unit.getCurPosition().x ? 1.0 : -1.0;
            }

            if (losstarget)
            {
                unit.removeIdea();
                if (unit.movingToTarget)
                {
                    unit.stopMove();
                }
                return;
            }

            var movedis = (processSplit / 1000 * unit.moveSpeed) * movedirx;
            movedis = (Math.floor(movedis * 100)) / 100;
            var newpos = cc.p(
                pos.x + movedis,
                pos.y
            );

            //                cc.log("本次移动距离：("+ processSplit + ")" + movedis);
            unit.setCurPosition(newpos);
            unit.lastposx = newpos.x;


            //判断此新的位置是否以能满足施法距离
            cantouchtarget = this.canTouchTarget(bmg, unit.idea.target, unit.idea.skill);
            if (cantouchtarget)
            {
                //如果已满足范围内，则停止移动，生成记录并准备进行攻击
                if (unit.movingToTarget)
                {
                    unit.stopMove();
                }
                getAction = true;
            }
        }


        if (unit.roundCoolDown > 0)
        {
            //如果战斗单位还在回合冷却，则判断单位目标是否还存活，如果目标死亡需要新想法且进行移动
            if (unit.idea && unit.idea.target.getHp() <= 0)
            {
                //目标已死亡，检查战斗是否结束
                var isend = bmg.checkBattleEnd();
                if (!isend)
                {
                    //目标已死亡，清空想法并停止移动，下个轮询执行新的想法
                    unit.stopMove();
                    unit.removeIdea();
                    return;
                }
            }

            //如果目标正在被挤开,则设置y轴挤开动作
            if (unit.crowd != 0)
            {
                unit.setCurPosition(cc.p(unit.getCurPosition().x, unit.getCurPosition().y + (unit.crowd > 0 ? -2 : 2)));
                var dir = 1;
                if (unit.crowd > 0)
                {
                    dir = 1;
                } else
                {
                    dir = -1;
                }
                unit.crowd += (unit.crowd > 0 ? -2 : 2);
                if (dir == 1 && unit.crowd < 0)
                {
                    unit.crowd = 0;
                }
                if (dir == -1 && unit.crowd > 0)
                {
                    unit.crowd = 0;
                }
            }


            //如果有目标且在技能范围内，则返回（回合时间未到）
            if (unit.idea && cantouchtarget)
            {
                if (unit.movingToTarget)
                {
                    //如果正在移动，则停止移动
                    unit.stopMove();
                } else
                {
                    //如果不在移动且没被挤开，则判断是否有伙伴跟自己挤在一起，有则挤开伙伴且广播其移动消息
                    if (unit.crowd == 0)
                    {
                        var crowdfriends = this.getFriendCrowded(bm, timepoint);
                        var clen = crowdfriends.length;
                        if (clen > 0)
                        {
                            for (var jj = 0; jj < clen; jj++)
                            {
                                var f = crowdfriends[jj];
                                if (f.crowd == 0)
                                {
                                    if (unit.id > f.id)
                                    {
                                        f.crowd = -20;
                                    } else
                                    {
                                        f.crowd = 20;
                                    }
                                }
                            }
                        }
                    }

                }
                return;
            }
            getAction = false;
        }


        //如果单位不在移动
        if (!unit.movingToTarget && unit.id > 0)
        {
            //如果不在移动，则判断是否有想法
            if (unit.idea == null)
            {
                //如果战斗单位目前没有想法，则由AI分配一个想法
                unit.idea = bmg.getIdea(unit, false);
            }

            if (unit.idea == null || unit.idea.target == null || unit.idea.skill == null)
            {
                unit.idea = null;
                //找不到目标或无法施法
                return;
            }

            //判断该想法技能是否需要移动靠近
            if (!this.canTouchTarget(bmg, unit.idea.target, unit.idea.skill))
            {
                //需要靠近，生成一条移动记录
                unit.movingToTarget = true;
            } else
            {
                //如果已经在作用范围以内，则施法并生成一条战斗记录
                unit.stopMove();
                if (unit.roundCoolDown <= 0)
                {
                    getAction = true;
                }
            }
        }

        if (unit.id == -1)
        {
            return;
        }




        //施法者出手
        if (getAction)
        {
            //再次检查单位能量是否能发大招
            if (bmg._runningout > 0 || unit.isMonster || bmg.replaydata || bmg.isCheck())
            {
                if (! unit.isMonster && bmg.isCheck())
                {
                    // none
                } else
                if (unit.getPower() == unit.getMaxPower())
                {
                    unit.castSkill(bmg, timepoint);
                }
            }

            //判断目标是否依然存活 或者 是地板目标
            if ((unit.idea.target.getHp() > 0 && unit.idea.target.id > 0) || unit.idea.target.id == -1)
            {
                //特殊处理（当跨过木桩时将木桩位置前调避免回头）
                if (unit.idea.target.id == -1)
                {
                    var nt = unit.nearlyEnemy(bm, false, false);
                    if ((nt.getCurPosition().x > unit.getCurPosition().x && unit.idea.target.getCurPosition().x < unit.getCurPosition().x)
                    )
                    {
                        unit.idea.target.setCurPosition(cc.p(unit.getCurPosition().x + 1, unit.getCurPosition().y));
                    }

                    if ((nt.getCurPosition().x < unit.getCurPosition().x && unit.idea.target.getCurPosition().x > unit.getCurPosition().x)
                    )
                    {
                        unit.idea.target.setCurPosition(cc.p(unit.getCurPosition().x - 1, unit.getCurPosition().y));
                    }

                }


                //存活，对目标进行动作
                var actions = bag.generate(unit, unit.idea, ag, dg, timepoint);
                unit.stopMove();
                if (unit.idea && unit.idea.target && actions.length > 0)
                {
                    EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, unit, actions[0]);
                    if (bmg.replaydata)
                    {
                        bmg.replaydata.pushAction(timepoint, BattleEvent.onCast, [timepoint, unit, actions[0]]);
                    }

                    if (bmg.openlog)
                    {
                        cc.log("[" + timepoint + "] >> 【" + unit.hero.config.name + "(id:" + unit.id + ",x:" + unit.getCurPosition().x + ",y:" +
                            unit.getCurPosition().y + ")】对【" + unit.idea.target.hero.config.name + "(id:" + unit.idea.target.id + ",x:" +
                            unit.idea.target.getCurPosition().x + ",y:" + unit.idea.target.getCurPosition().y + ")】施放了法术 - " + actions[0].skill.config.name);
                    }

                    //特殊处理：20417技能发出的时候，需要同时发20418
                    if (actions[0] && actions[0].skill && actions[0].skill.config.id == 20417)
                    {
                        var copyact = actions[0].clone();
                        copyact.skill.config = Config.skill[20418];
                        EventDispatcher.shared().dispatchEvent(BattleEvent.onCast, timepoint, unit, copyact);
                        if (bmg.replaydata)
                        {
                            bmg.replaydata.pushAction(timepoint, BattleEvent.onCast, [timepoint, unit, copyact]);
                        }
                        if (bmg.openlog)
                        {
                            cc.log("[" + timepoint + "] >> 【" + unit.hero.config.name + "(id:" + unit.id + ",x:" + unit.getCurPosition().x + ",y:" +
                                unit.getCurPosition().y + ")】对【" + unit.idea.target.hero.config.name + "(id:" + unit.idea.target.id + ",x:" +
                                unit.idea.target.getCurPosition().x + ",y:" + unit.idea.target.getCurPosition().y + ")】施放了法术 - " + copyact.skill.config.name);
                        }

                    }
                }

                //将施法者动作移出action列表（此action非受影响action，因此需要移除）
                var acts = unit.actions;
                for (var jjj = 0; jjj < acts.length; jjj++)
                {
                    if (acts[jjj].casterAction)
                    {
                        acts.splice(jjj, 1);
                        jjj--;
                    }
                }

                //添加技能硬直
                if (unit.idea.skill.config.getValByKey("type") != SKILLTYPE_PASSIVE)
                {
                    unit.isCastingSkill = timepoint + unit.idea.skill.config.getValByKey("hit_recover_time");
                }
            }

            unit.roundIncrease();
            //清空目标，下次行动重新定位目标
            unit.removeIdea();
        }
    },

    /**
     * 释放大招
     * @param unitid                单位id
     */
    castSkill: function(bmg, timepoint) {
        var unit = this;
        var bm = bmg.battleModle;
        var bag = BattleActionGenerater.instance();
        if (unit.inSkillPowerStatus)
        {
            //正在蓄力,设置为当前时间，下次轮询则会释放该技能
            unit.skillcatagroyMaxTo = timepoint;
            return;
        }

        var cancast = this.canCastSkill(bmg, timepoint);

        if (cancast && !unit.isMonster)
        {
            //需要打断正在释放的技能，并重置该技能的冷却（下次轮询使用该技能）
            var sk = bag.breakCast(bm, unit, timepoint, null);
            if (sk != null)
            {
                for (var i = 0; i < unit.hero.getSkills().length; i++)
                {
                    if (unit.hero.getSkills()[i].config.id == sk.config.id)
                    {
                        unit.hero.getSkills()[i].cooldown = 0;
                    } else
                    {
                        //除了普攻外其他技能冷却+2（大招-1，被打断-1）
                        if (unit.hero.getSkills()[i].config.id > 20000)
                        {
                            unit.hero.getSkills()[i].cooldown += 2;
                        }
                    }
                }
            }
        }

        if (cancast)
        {
            unit.idea = unit.nextidea;
            unit.nextidea = null;
            //技能表现信息（取暂停时间）
            var skillEffectInfo = FightDataManager.instance().getSkillEffectInfo(unit.idea.skill.config.id);
            if (!skillEffectInfo)
            {
                if (bmg.openlog)
                {
                    cc.log("找不到技能ID为" + unit.idea.skill.config.id + "的技能表现配置！");
                }
                return;
            }
            unit.idea.skill.castpause = unit.isMonster ? 0 : skillEffectInfo.pause_time; //如果是怪物暂停时间为0
            //如果是尾兽也需要暂停
            if (unit.hero.config.type == Hero.TROOP_TAIL)
            {
                unit.idea.skill.castpause = skillEffectInfo.pause_time;
            }
            unit.roundCoolDown = 0;
            unit.stiffpoint = 0;
            unit.pushstiffpoint = 0;
            unit.isCastingSkill = 0;

            //如果是蓄力大招，则让单位进入蓄力硬直
            if (unit.idea.skill.config.getValByKey("category") == SKILLCATAGORY_LAST)
            {
                unit.skillcatagroypowertype = unit.idea.skill.config.getValByKey("power_type");
                unit.skillcatagroy = SKILLCATAGORY_LAST;
                unit.skillcatagroyMaxTo = timepoint + unit.idea.skill.config.getValByKey("max_time");
                unit.skillcatagroypoint = timepoint;
                unit.skillcatagroyappendType = unit.idea.skill.config.getValByKey("power_type");
                unit.skillcatagroyappendValue = unit.idea.skill.config.getValByKey("power_var");
                unit.inSkillPowerStatus = true;
                if (unit.movingToTarget)
                {
                    unit.stopMove();
                }
                EventDispatcher.shared().dispatchEvent(BattleEvent.onSkillGrow, timepoint, unit, unit.idea.skill);
                if (bmg.openlog)
                {
                    cc.log("[" + timepoint + "]【" + unit.hero.config.name + "（id:" + unit.id + ",x:" + unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + "）】开始蓄力：" + unit.idea.skill.config.name);
                }
            }


            //如果是引导大招，则让单位进入引导状态
            if (unit.idea.skill.config.getValByKey("category") == SKILLCATAGORY_GUIDE)
            {
                unit.skillguildTo = timepoint + unit.idea.skill.config.getValByKey("dam_time") + unit.idea.skill.config.getValByKey("time") + (unit.idea.skill.getLevel() - 1) * unit.idea.skill.config.getValByKey("time_inc");
                unit.inSkillGuildStatus = true;
                unit.beginGuild = true;

                if (unit.movingToTarget)
                {
                    unit.stopMove();
                }

                EventDispatcher.shared().dispatchEvent(BattleEvent.onSkillGuild, timepoint, unit, unit.idea.skill);
                if (bmg.replaydata)
                {
                    bmg.replaydata.pushAction(timepoint, BattleEvent.onSkillGuild, [timepoint, unit, unit.idea.skill]);
                }
                if (bmg.openlog)
                {
                    cc.log("[" + timepoint + "]【" + unit.hero.config.name + "（id:" + unit.id + ",x:" + unit.getCurPosition().x + ",y:" + unit.getCurPosition().y + "）】开始引导技能：" + unit.idea.skill.config.name);
                }
            }

            unit.setPower(0);
            if (typeof DuyenBattle != "undefined") DuyenBattle.onUlt(bmg, unit, timepoint);   // J390 duyên: trigger "ult"
        }

        if (cancast && unit.idea.skill.castpause > 0)
        {
            bmg.castingBigSkill.push(unit);
            bmg.castingBigSkillIds.push(unit.idea.skill.config.id);
            bmg.castingBigSkillRemoveOnPoint.push(timepoint + unit.idea.skill.castpause);
        }

        if (cancast)
        {
            if (bmg.openlog)
            {
                cc.log("[" + bm + "]" + unit.hero.config.name + "(id:" + unit.id + ") 使用了大招：" + unit.idea.skill.config.name + ",暂停时间：" + unit.idea.skill.castpause);
            }
        }
    },


    /**
     * 战斗单位是否在沉默或混乱中（无法使用技能）
     * @param unit
     * @returns int
     */
    isUnitInSilent: function() {
        var unit = this;
        var rtn = 0;
        var acts = unit.actions;
        var len = acts.length;
        for (var i = 0; i < len; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < 3; j++)
            {
                var ske = sk.effects[j];
                if (ske.isactive && (ske.buffStatus == SKILLEFFECT_SILENT || ske.buffStatus == SKILLEFFECT_CHARM))
                {
                    rtn = ske.buffStatus;
                    break;
                }
            }
            if (rtn)
            {
                break;
            }
        }
        return rtn;
    },


    /**
     * 能否发大招
     * @param bmg
     * @param timepoint
     * @param isProbe 为 true 时仅作 UI/可放探测：getIdea 可能消耗 SCRandom，探测结束后恢复种子，避免污染战斗随机流
     */
    canCastSkill: function(bmg, timepoint, isProbe) {
        var cancast = false;
        var unit = this;

        //单位能量未满
        if (unit.getPower() != unit.getMaxPower() && !unit.inSkillPowerStatus && !unit.inSkillGuildStatus)
        {
            return false;
        }

        //沉默状态
        if (unit.isUnitInSilent() > 0)
        {
            return false;
        }

        //被控状态不可发
        if (unit.hasFaintBuff(timepoint))
        {
            return false;
        }

        //击飞硬直不可发
        if (unit.pushstiffpoint >= timepoint)
        {
            return false;
        }

        // 探测与真正施法共用 getIdea；探测时 push/pop 随机状态，避免污染战斗随机流
        var randomNode = bmg.randomNode;
        if (isProbe && randomNode)
        {
            randomNode.pushState();
        }

        try
        {
            unit.nextidea = bmg.getIdea(unit, true);

            if (this.canTouchTarget(bmg, unit.nextidea.target, unit.nextidea.skill))
            {
                cancast = true;
            }
        }
        finally
        {
            if (isProbe && randomNode)
            {
                randomNode.popState();
            }
        }

        return cancast;
    },

    /**
     * 单位能否行动
     * @param unit
     * @param isFromCheck       是否是从能发大招过来的查询
     * @returns {boolean}
     */
    canUnitAction: function(bmg, timepoint, isFromCheck) {

        var rtn = true;
        var unit = this;

        if (isFromCheck == undefined)
        {
            isFromCheck = false;
        }

        if (!isFromCheck)
        {
            //被击硬直
            if (unit.stiffpoint >= timepoint)
            {
                return false;
            }
            //发技能硬直
            if (unit.isCastingSkill >= timepoint)
            {
                return false;
            }
            //蓄力硬直
            if (unit.inSkillPowerStatus)
            {
                return false;
            }

            //引导法术中
            if (unit.inSkillGuildStatus)
            {
                return false;
            }
        }


        //击飞硬直
        if (unit.pushstiffpoint >= timepoint)
        {
            return false;
        }

        rtn = !unit.hasFaintBuff(timepoint);


        return rtn;
    },

    /**
     * 获取拥挤的队友
     * @param unit
     * @param bm
     * @returns {Array}
     */
    getFriendCrowded: function(bm, timepoint) {
        if (timepoint - this.lastGetCrowedTime < 200)
        {
            return [];
        }
        var fs = this.getAliveFriends(bm);
        var rtn = new Array();
        var len = fs.length;
        for (var i = 0; i < len; i++)
        {
            //if(fs[i].crowd>0 || fs[i]==unit || !fs[i].canUnitAction(BattleManager.shared(),BattleManager.shared().battleTime(),false) || fs[i].movingToTarget){
            if (fs[i].crowd > 0 || fs[i] == this || fs[i].movingToTarget)
            {
                continue;
            }
            if (Math.abs(fs[i].curPosition.x - this.curPosition.x) < CROWDDISTANCE &&
                Math.abs(fs[i].curPosition.y - this.curPosition.y) < CROWDDISTANCE
            )
            {
                rtn.push(fs[i]);
            }
        }
        this.lastGetCrowedTime = timepoint;
        this.lastGetCrowed = rtn;
        return rtn;
    },


    /**
     * 寻找离自己最近的敌人
     * @param bm
     * @param unit
     * @param isfromcharm
     * @param forcechoose
     */
    nearlyEnemy: function(bm, isfromcharm, forcechoose) {
        var unit = this;
        if (forcechoose == undefined)
        {
            forcechoose = false;
        }
        //如果在混乱状态
        if (!isfromcharm && unit.hasCharmBuffer() && !forcechoose)
        {
            return this.nearlyFriend(bm, unit, true, false);
        }

        var eg = this.getAliveEnemy(bm, false, forcechoose);
        var rtn = null;


        for (var i = 0; i < eg.length; i++)
        {
            //如果已消失则无法选中
            if (eg[i].hasDissapear())
            {
                continue;
            }

            if (rtn == null)
            {
                rtn = eg[i];
                continue;
            }
            var distoeg = Math.abs(unit.getCurPosition().x - eg[i].getCurPosition().x);
            var distortn = Math.abs(unit.getCurPosition().x - rtn.getCurPosition().x);

            //与最近目标的位置是否在误差内，是则计算y轴，否则选择更近的那个
            if (Math.abs(distortn - distoeg) <= pixMistake)
            {
                //在误差范围内的目标，算同一个距离，判断y轴，大的为目标
                if (eg[i].getCurPosition().y >= rtn.getCurPosition().y)
                {
                    rtn = eg[i];
                }
            } else
            {
                //不在误差范围，选择近的那个
                if (distoeg < distortn)
                {
                    rtn = eg[i];
                }
            }
        }
        return rtn;
    },

    /**
     * 寻找离自己最近的友方
     * @param bm
     * @param unit
     * @param isfromcharm
     * @param forcechoose
     */
    nearlyFriend: function(bm, isfromcharm, forcechoose) {
        var unit = this;
        if (forcechoose == undefined)
        {
            forcechoose = false;
        }
        //如果在混乱状态
        if (!isfromcharm && unit.hasCharmBuffer() && !forcechoose)
        {
            return this.nearlyEnemy(bm, isfromcharm, false);
        }

        var fg = unit.getFriends(bm);
        var rtn = null;

        for (var i = 0; i < fg.length; i++)
        {
            if (fg[i] == unit)
            {
                continue;
            }
            //如果已消失则无法选中
            if (fg[i].hasDissapear())
            {
                continue;
            }
            if (fg[i].getHp() <= 0)
            {
                continue;
            }
            if (rtn == null)
            {
                rtn = fg[i];
                continue;
            }
            var distofg = Math.abs(unit.getCurPosition().x - fg[i].getCurPosition().x);
            var distortn = Math.abs(unit.getCurPosition().x - rtn.getCurPosition().x);

            //与最近目标的位置是否在误差内，是则计算y轴，否则选择更近的那个
            if (Math.abs(distortn - distofg) <= pixMistake)
            {
                //在误差范围内的目标，算同一个距离，判断y轴，大的为目标
                if (fg[i].getCurPosition().y > rtn.getCurPosition().y)
                {
                    rtn = fg[i];
                }
            } else
            {
                //不在误差范围，选择近的那个
                if (distofg < distortn)
                {
                    rtn = fg[i];
                }
            }
        }

        return rtn;
    },

    /**
     * 获取活着的敌方
     * @param bm
     * @param unit
     * @param isfromcharm
     * @param forcechoose
     */
    getAliveEnemy: function(bm, isfromcharm, forcechoose) {
        var unit = this;
        if (forcechoose == undefined)
        {
            forcechoose = false;
        }
        //混乱，返回友方
        if (!isfromcharm && unit.hasCharmBuffer() && !forcechoose)
        {
            return this.getAliveFriends(bm);
        }

        var alle = unit.getEnemies(bm, isfromcharm, true);
        var rtn = new Array();
        var elen = alle.length;
        for (var i = 0; i < elen; i++)
        {
            if (alle[i].getHp() > 0 && !alle[i].hasDissapear())
            {
                rtn.push(alle[i]);
            }
        }

        return rtn;
    },

    /**
     * 获取活着的友方
     * @param bm
     * @param unit
     * @param isfromcharm
     */
    getAliveFriends: function(bm) {
        var unit = this;
        var allf = unit.getFriends(bm);
        var rtn = new Array();
        for (var i = 0; i < allf.length; i++)
        {
            if (allf[i].getHp() > 0 && !allf[i].hasDissapear())
            {
                rtn.push(allf[i]);
            }
        }
        return rtn;
    },


    /**
     * 获取所有友方
     * @param bm
     * @param unit
     * @param isfromcharm
     */
    getFriends: function(bm) {
        if (this.friendgroup)
        {
            return this.friendgroup;
        }

        var unit = this;
        var ag = bm.attackGroup;
        var dg = bm.defenceGroup;
        var rtn = null;

        for (var i = 0; i < ag.length; i++)
        {
            if (ag[i] == unit)
            {
                rtn = ag;
                break;
            }
        }

        if (rtn == null)
        {
            for (var i = 0; i < dg.length; i++)
            {
                if (dg[i] == unit)
                {
                    rtn = dg;
                    break;
                }
            }
        }

        if (rtn == null)
        {
            //特殊！！当找不到地方队伍时，可能是原id被转生id变化了，因此无法找到队伍，需要到备份队伍内寻找匹配
            for (var i = 0; i < bm.attackGroupBackup.length; i++)
            {
                if (bm.attackGroupBackup[i] == unit)
                {
                    rtn = ag;
                    break;
                }
            }
            if (rtn == null)
            {
                for (var i = 0; i < bm.defenceGroupBackup.length; i++)
                {
                    if (bm.defenceGroupBackup[i] == unit)
                    {
                        rtn = dg;
                        break;
                    }
                }
            }
        }

        this.friendgroup = rtn;
        return rtn||[];
    },



    /**
     * 获取敌方队伍
     * @param bm
     * @param unit
     * @param isfromcharm
     * @param forcechoose
     * @returns {null}
     */
    getEnemies: function(bm, isfromcharm, forcechoose) {
        if ((!isfromcharm || forcechoose) && this.enemygroup)
        {
            return this.enemygroup;
        }

        var unit = this;

        if (forcechoose == undefined)
        {
            forcechoose = false;
        }

        //混乱，返回友方
        if (!isfromcharm && unit.hasCharmBuffer() && !forcechoose)
        {
            return unit.getFriends(bm);
        }

        if (this.enemygroup)
        {
            return this.enemygroup;
        }

        var ag = bm.attackGroup;
        var dg = bm.defenceGroup;
        var rtn = null;

        var alen = ag.length;
        for (var i = 0; i < alen; i++)
        {
            if (ag[i] == unit)
            {
                rtn = dg;
                break;
            }
        }

        if (rtn == null)
        {
            var dlen = dg.length;
            for (var i = 0; i < dlen; i++)
            {
                if (dg[i] == unit)
                {
                    rtn = ag;
                    break;
                }
            }
        }
        if (rtn == null)
        {
            //特殊！！当找不到地方队伍时，可能是原id被转生id变化了，因此无法找到队伍，需要到备份队伍内寻找匹配
            for (var i = 0; i < bm.attackGroupBackup.length; i++)
            {
                if (bm.attackGroupBackup[i] == unit)
                {
                    rtn = dg;
                    break;
                }
            }

            if (rtn == null)
            {
                for (var i = 0; i < bm.defenceGroupBackup.length; i++)
                {
                    if (bm.defenceGroupBackup[i] == unit)
                    {
                        rtn = ag;
                        break;
                    }
                }
            }
        }
        //        cc.assert(rtn!=null,"错误：找不到敌方队伍");
        this.enemygroup = rtn;
        return rtn || [];
    },



    /**
     * 寻找范围内最远的敌人
     * @param bm
     * @param unit
     * @param skill
     */
    farestEnemy: function(bm, skill) {
        var unit = this;
        var eg = unit.getEnemies(bm, false, true);
        var rtn = null;
        var dis = 0;
        var cfg = skill.config;

        for (var i = 0; i < eg.length; i++)
        {
            if (eg[i].getHp() <= 0 || eg[i].hasDissapear())
            {
                continue;
            }
            var ndis = Math.abs(unit.getCurPosition().x - eg[i].getCurPosition().x);
            if (ndis >= dis && ndis <= cfg.getValByKey("target_point"))
            {
                rtn = eg[i];
                dis = ndis;
            }
        }

        return rtn;
    },



    /**
     * 是否在施法范围内
     * @param actor     施法者
     * @param target    目标
     * @param skill     技能
     */
    canTouchTarget: function(bmg, target, skill) {
        var actor = this;

        if (actor == null || target == null)
        {
            return false;
        }
        var t = target;

        if (t.id == -1 && skill.config.getValByKey("category") == SKILLCATAGORY_LAST && actor.skillcatagroy > 0)
        {
            return true;
        }

        if (t.id == -1 || bmg.isAgUnit(t) == bmg.isAgUnit(actor))
        {
            var gt = null;
            if (t.id == -1 && t.followUnit != null)
            {
                //如果是木桩且有跟随目标，则跟随之
                gt = t;
            }
            t = actor.nearlyEnemy(bmg.battleModle, false, false);
            if (gt != null && t)
            {
                gt.setCurPosition(t.getCurPosition());
            }
        }

        if (t == null)
        {
            //没有目标可以选中
            return false;
        }

        var ap = actor.curPosition.x;
        var tp = t.curPosition.x;
        var rtn = false;

        var dis = Math.abs(ap - tp);
        //需要判断是否因为蓄力带来的距离附加值
        if (dis > 0 && dis <= (skill.config.getValByKey("target_point") +
            (actor.skillcatagroypowertype == SKILLEFFECTPOWDERTYPE_DISTANCE ? actor.skillcatagroyappendValue : 0)))
        {
            rtn = true;
        } else
        {
            if (actor.skillcatagroypowertype == SKILLEFFECTPOWDERTYPE_DISTANCE)
            {
                t = actor.nearlyEnemy(bmg.battleModle, false, false);
            }
            if (t == null)
            {
                return false;
            }
            ap = actor.curPosition.x;
            tp = t.curPosition.x;
            dis = Math.abs(ap - tp);
            if (dis <= (skill.config.getValByKey("target_point") +
                (actor.skillcatagroypowertype == SKILLEFFECTPOWDERTYPE_DISTANCE ? actor.skillcatagroyappendValue : 0)))
            {
                rtn = true;
            }
        }
        return rtn;
    },

    checkCheat: function() {
        if (this.physicDmg == this.getMaxHp())
        {
            return true;
        }
        if (this.magicDmg == this.getMaxHp())
        {
            return true;
        }
        if (this.physicDef == this.getMaxHp())
        {
            return true;
        }
        if (this.magicDef == this.getMaxHp())
        {
            return true;
        }
        return false;
    },

    checkCheat2: function() {
        var acts = this.actions;
        if (acts.length == 0)
        {
            return;
        }

        for (var i = 0; i < acts.length; i++)
        {
            var act = acts[i];
            var sk = act.skill;
            for (var j = 0; j < sk.effects.length; j++)
            {
                var ske = sk.effects[j];
                ske.checkCheat()
            }
        }
    }
});

/* J473 OPT_PATCHES BEGIN — sinh bởi tools/battle/client_opt_sync.js, KHÔNG sửa tay */
/* SKILLEX */
(function(){
  var P = BattleActionGenerater.prototype;
  var JY_ALL = {}, JY_ONE = {}, JY_EX = {};
  function set(o, a){ for (var i = 0; i < a.length; i++) o[a[i]] = 1; }
  set(JY_ALL, [10410, 10570, 10640, 10790, 10810, 10820, 17000, 17001]);
  set(JY_ONE, [10830, 10840, 10860, 10880, 10900, 10930, 10940, 10960, 10970, 11000, 11060, 11020]);
  set(JY_EX, [11040, 11060]);
  P.countSkillEffect = function(unit, timepoint, bm) {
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
            if (acts[i] && acts[i].target && JY_ALL[acts[i].target.hero.config.id] === 1 && acts[i].target.hasDebuff())
            {
                var jysk = acts[i].target.hasJieYin();
                if (jysk)
                {
                    acts[i].target.willJieYin = true;
                    acts[i].target.willJieYinSkillId = jysk.id
                }
            }

            //特殊：如果有单体解印，需要解除debuff并广播解印技能的onHurt消息
            if (acts[i] && acts[i].target && JY_ONE[acts[i].target.hero.config.id] === 1 && acts[i].target.hasDebuff())
            {
                var jysk = acts[i].target.hasJieYinDanTi();
                if (jysk) // 单体解控
                {
                    acts[i].target.willJieYin = true;
                    acts[i].target.willJieYinSkillId = jysk.id
                }
            }

            //特殊：如果有强力单体解控，需要解除debuff并广播解印技能的onHurt消息
            if (acts[i] && acts[i].target && JY_EX[acts[i].target.hero.config.id] === 1 && acts[i].target.hasDebuffEx())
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
  };
})();
/* DEBUFF */
(function(){
  var U = BattleUnit.prototype;
  var ST = {}, NEG = {};
  function set(o){ for (var i = 1; i < arguments.length; i++) { var v = arguments[i]; if (typeof v === 'number') o[v] = 1; } }
  set(ST, SKILLEFFECT_STUN, SKILLEFFECT_SILENT, SKILLEFFECT_CHARM, SKILLEFFECT_DISSAPEAR, SKILLEFFECT_STOP,
    SKILLEFFECT_FROG, SKILLEFFECT_SHUILAO, SKILLEFFECT_SLEEP, SKILLEFFECT_BUFFLIMIT);
  set(NEG, SKILLEFFECT_MAXHP, SKILLEFFECT_MAGICDMGUP, SKILLEFFECT_PHYSICDMGUP, SKILLEFFECT_PHYSICDEFUP, SKILLEFFECT_MAGICDEFUP,
    SKILLEFFECT_ATTACKSPEEDUP, SKILLEFFECT_PHYSICDAMAGEABSORB, SKILLEFFECT_MAGICDAMAGEABSORB, SKILLEFFECT_HEALEFFECT, SKILLEFFECT_POWERLIMIT);
  U.hasDebuff = function() {
    var acts = this.actions;
    if (acts.length == 0) { return null; }
    var self = this;
    for (var i = 0; i < acts.length; i++) {
      var sk = acts[i].skill;
      var effs = sk.effects;
      var passive = -1;
      for (var j = 0; j < effs.length; j++) {
        var ske = effs[j];
        if (!ske.isactive) { continue; }
        if (passive < 0) { passive = (sk.config.getValByKey("type") == SKILLTYPE_PASSIVE) ? 1 : 0; }
        if (passive) { continue; }
        if (ske.removePoint < _timemax_) {
          var bs = ske.buffStatus;
          if (ST[bs] === 1) { return true; }
          if (NEG[bs] === 1 && ske.buffEffVal < 0) { return true; }
          if (bs == SKILLEFFECT_DAMAGECOPY && ske.feedbackTarget === self) { return true; }
        }
      }
    }
    return false;
  };
})();
/* J473 OPT_PATCHES END */
