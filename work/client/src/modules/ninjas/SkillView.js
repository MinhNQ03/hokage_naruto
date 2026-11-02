/**
 * Created by Administrator on 2014/5/19.
 *
 * "伙伴技能"界面
 *
 **/
var SkillView = cc.Layer.extend({

    MAX_TIME_REMAIN: 60,      // 最大剩余时间
    MAX_SKILL_POINT: 10,       // 最大技能点数 || 20

    skillItem: null,
    timeRemain: 60,           // 技能点剩余时间
    img_remain: null,          // 剩余技能点数 图
    txt_point: [],             // 有技能点数文本
    txt_time: [],              // 无技能点数文本
    btn_buySkill: null,        // 购买技能点按钮
    point_max: false,          // 技能点达最大
    _hero: null,

    _scroll_W: null,
    _scroll_H: null,
    _scrollView: null,
    _all_content_height: null,

    _listSprite: null,
    _item_arr: null,

    _onTouch: null,

    ctor: function(hero) {
        this._super();

        this._hero = hero;

        this.point_max = false;
        if (gamePlayer.vip_lv >= 5)
            this.MAX_SKILL_POINT = 50 + gamePlayer.vip_lv - 5;

        this.img_remain = NumUnit.initImage(30, 545, resPlist.remain_skill_point, this, 0, 0);
        this.txt_point = NumUnit.initLabel(this.img_remain.x + this.img_remain.width + 5, this.img_remain.y, this, Cache.languageConfig.SkillView_pointSize, " 0  (01:00)", cc.color.WHITE, null, 0, 0, 0);
        this.txt_time = NumUnit.initLabelTwoColor(80, 535, this, 24, "01:00", cc.color.WHITE, LANSTR.SkillView_getskillpoint, gameColor.gold);
        this.txt_time[0].visible = this.txt_time[1].visible = false;
        this.btn_buySkill = NumUnit.initButtonUI(resPlist.button_skill_buy, resPlist.button_skill_buy, this.buySkill, this);
        this.btn_buySkill.setPosition(40, 547);
        this.btn_buySkill.scaleX = this.btn_buySkill.scaleY = 0.8;
        this.btn_buySkill.visible = false;
        this.addChild(this.btn_buySkill);

        this.init(hero.getSkills());
        var _this = this;
        // 获得当前技能点信息
        EventDispatcher.shared().addListener(SVRCMD.SkillUpgradeInfo, function(cmd, data) {
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            gamePlayer.skillPoint = data.data["leftCount"];
            // #160: MAX_SKILL_POINT chỉ là trần HỒI TỰ ĐỘNG của game. Điểm GM cấp VƯỢT trần vẫn hợp lệ
            // (server giữ nguyên và trừ được khi nâng kỹ năng) nên KHÔNG được kẹp về trần ở đây — chỉ
            // khi số server trả về dưới trần mới cộng thêm phần hồi theo thời gian (như cũ).
            var allSecond = 0;
            if (gamePlayer.skillPoint < _this.MAX_SKILL_POINT)
            {
                var time = data.data["lastTime"];

                allSecond = (Cache.getServerTime() - time * 1000) / 1000;
                var point = Math.floor(allSecond / _this.MAX_TIME_REMAIN);
                gamePlayer.skillPoint += point;
            }

            if (gamePlayer.skillPoint >= _this.MAX_SKILL_POINT)
            {
                _this.timeRemain = _this.MAX_TIME_REMAIN;
            } else
            {
                _this.timeRemain = _this.MAX_TIME_REMAIN - allSecond % _this.MAX_TIME_REMAIN;
            }

            // 更新计时
            _this.unschedule(_this.timeRunning);
            EventDispatcher.shared().dispatchEvent(EventConst.updateSkill);
            if (gamePlayer.skillPoint < _this.MAX_SKILL_POINT)
                _this.schedule(_this.timeRunning, 1.0);
        }, Delgate.delgate_SkillView);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SkillUpgradeInfo, []);


        // 切换hero触发
        EventDispatcher.shared().addListener(EventConst.updateHeroView, function(cmd, data) {
            _this._hero = data.link.getUnzipObj();
            for (var i = 1; i <= 4; i++)
            {
                _this.removeChildByTag(i);
            }
            _this.init(_this._hero.getSkills());
        }, Delgate.delgate_SkillView);


        // 技能点、时间更新
        EventDispatcher.shared().addListener(EventConst.updateSkill, function() {
            _this.updateSkillPoint();
        }, Delgate.delgate_SkillView);

        // 监听觉醒事件
        EventDispatcher.shared().addListener(EventConst.updateAwakenSkill, function(cmd, data) {
            _this.init(_this._hero.getSkills());
        }, Delgate.delgate_SkillView);
    },

    updateSkillPoint: function() {
        if (this.point_max)
        {
            this.point_max = false;
            this.schedule(this.timeRunning, 1.0);
        }
        if (gamePlayer.skillPoint >= this.MAX_SKILL_POINT)
        {
            this.txt_point.setString(gamePlayer.skillPoint + " (" + LANSTR.SkillView_pointfull + ")");
            this.point_max = true;
            this.img_remain.visible = true;
            this.txt_point.visible = true;
            this.txt_time[0].visible = this.txt_time[1].visible = false;
            this.btn_buySkill.visible = false;
        } else if (gamePlayer.skillPoint <= 0)
        {
            this.img_remain.visible = false;
            this.txt_point.visible = false;
            this.txt_time[0].visible = this.txt_time[1].visible = true;
            this.btn_buySkill.visible = true;
            this.txt_time[0].setString(NumUnit.getTimeString(this.timeRemain));
        } else
        {
            this.txt_point.setString(" " + gamePlayer.skillPoint + "  (" + NumUnit.getTimeString(this.timeRemain) + ")");
            this.img_remain.visible = true;
            this.txt_point.visible = true;
            this.txt_time[0].visible = this.txt_time[1].visible = false;
            this.btn_buySkill.visible = false;
        }
    },

    init: function(skills) {
        if (this._scrollView)
        {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        var hasTF = this._hero.config["skill_id_11"] != 0
        this._scroll_W = 345;
        this._scroll_H = hasTF ? 310 : 500;
        var posy = hasTF ? 0 : 22.5;

        var len = 4;
        if (this._hero.quality.quality >= Hero.QUALITY_JUEXING)
        {
            len = (skills.length - 1);
            if(hasTF)
            {
                len--;
            }
        }

        this._all_content_height = 125 * len;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, this._all_content_height));
        this._scrollView.setPosition(cc.p(17.5, posy));
        //this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this._scrollView.setTouchEnabled(true);
        this.addChild(this._scrollView, 1);

        for (var i in skills)
        {
            var index = skills[i].config.quality;
            if (index == 0 || index == 6)
                continue;
            if (this._hero.quality.quality < Hero.QUALITY_JUEXING && index == 5)
                continue;
            var skill = skills[i];
            // 觉醒功能天天、鸣人特殊处理
            if (this._hero.quality.quality >= Hero.QUALITY_JUEXING)
            {
                if (skill.config.id == 20251)
                {
                    skill.config = Config.skill[20256];
                } else if (skill.config.id == 20252)
                {
                    skill.config = Config.skill[20257];
                } else if (skill.config.id == 20253)
                {
                    skill.config = Config.skill[20258];
                } else if (skill.config.id == 20023)
                {
                    skill.config = Config.skill[20028];
                } else if (skill.config.id == 20051)
                {
                    skill.config = Config.skill[20056];
                } else if (skill.config.id == 20193)
                {
                    skill.config = Config.skill[20196];
                } else if (skill.config.id == 20263)
                {
                    skill.config = Config.skill[20266];
                } else if (skill.config.id == 20101)
                {
                    skill.config = Config.skill[20105];
                }else if(skill.config.id == 20612) {
                    skill.config = Config.skill[20616];
                }else if(skill.config.id == 20161) {
                    skill.config = Config.skill[20166];
                }else if(skill.config.id == 20624) {
                    skill.config = Config.skill[20626];
                }
            }

            this.skillItem = new SkillItem(skill, this._hero);
            this.skillItem.x = this._scrollView.width / 2;
            this.skillItem.y = this._scrollView.getInnerContainerSize().height - 62.5 - 125 * (index - 1);
            this._scrollView.addChild(this.skillItem, 1, index);
        }

        if(hasTF)
        {
            this.initTFSkill();
            this.img_remain.y = 330;
            this.txt_point.y = this.img_remain.y;
            this.txt_time[0].y = this.img_remain.y - 10;
            this.txt_time[1].y = this.img_remain.y - 10;
        }
        else{
            if(this.container ) {
                this.container.removeAllChildren();
            }

            this.img_remain.y = 545;
            this.txt_point.y = this.img_remain.y;
            this.txt_time[0].y = this.img_remain.y - 10;
            this.txt_time[1].y = this.img_remain.y - 10;
        }
    },

    initTFSkill : function(){
        // 如果已存在tfSkillContainer，则先移除
        if(this.container ) {
            this.container.removeAllChildren();
        }

        // 创建一个新的容器节点来存放所有天赋技能项
        this.container = new cc.Node();
        this.addChild(this.container );

        var skills = this._hero.getTFSkill();
        for (var i in skills)
        {
            var skill = skills[i];
            var skillItem = new SkillItemTF(skill, this._hero);
            skillItem.x = 100 + i * 190;
            skillItem.y = 480;
            this.container .addChild(skillItem, 1);
        }
    },

    // 每秒运行
    timeRunning: function() {
        this.timeRemain -= 1;
        if (this.timeRemain <= 0)
        {
            this.timeRemain = this.MAX_TIME_REMAIN;
            gamePlayer.skillPoint += 1;
            if (gamePlayer.skillPoint >= this.MAX_SKILL_POINT)
            {
                this.unschedule(this.timeRunning);
            }
            this.img_remain.visible = true;
            this.txt_point.visible = true;
            this.txt_time[0].visible = this.txt_time[1].visible = false;
            this.btn_buySkill.visible = false;
        }

        this.updateSkillPoint();
    },

    // 购买技能点
    buySkill: function() {
        var buy = new BuySkillPoint();
        cc.director.getRunningScene().addChild(buy, 5);
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_SkillView);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
        this._super();
    }
});
