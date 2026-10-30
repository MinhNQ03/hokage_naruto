/**
 * Created by Administrator on 2014/10/8.
 */

var ShowHiresSkill = cc.Layer.extend({

    skillItem : null,
    _hero : null,

    _scroll_W : null,
    _scroll_H : null,
    _scrollView : null,
    _all_content_height : null,

    ctor : function (hero) {
        this._super();

        this._hero = hero;
        this.init(hero.getSkills());
    },

    init:function (skills) {
        if(this._scrollView) {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        this._scroll_W = 345;
        this._scroll_H = 500;

        var len = 4;
        if(this._hero.quality.quality >= Hero.QUALITY_JUEXING) {
            len = (skills.length - 1);
        }
        this._all_content_height = 125 * len;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, this._all_content_height));
        this._scrollView.setPosition(cc.p(17.5, 22.5));
        //this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this._scrollView.setTouchEnabled(true);
        this.addChild(this._scrollView, 1);

        for(var i in skills)
        {
            var index = skills[i].config.quality;
            if(index == 0)
                continue;
            if(this._hero.quality.quality < Hero.QUALITY_JUEXING && index == 5)
                continue;
            var skill = skills[i];
            // 觉醒功能天天、鸣人特殊处理
            if(this._hero.quality.quality >= Hero.QUALITY_JUEXING)
            {
                if(skill.config.id == 20251) {
                    skill.config = Config.skill[20256];
                } else if(skill.config.id == 20252) {
                    skill.config = Config.skill[20257];
                } else if(skill.config.id == 20253) {
                    skill.config = Config.skill[20258];
                } else if(skill.config.id == 20023) {
                    skill.config = Config.skill[20028];
                }else if(skill.config.id == 20612) {
                    skill.config = Config.skill[20616];
                }else if(skill.config.id == 20161) {
                    skill.config = Config.skill[20166];
                }else if(skill.config.id == 20624) {
                    skill.config = Config.skill[20626];
                }

            }

            this.skillItem = new ShowHiresSkillItem(skill, this._hero);
            this.skillItem.x = this._scrollView.width/2;
            this.skillItem.y = this._scrollView.getInnerContainerSize().height - 62.5 - 125 * (index - 1);
            this._scrollView.addChild(this.skillItem, 1, index);
        }
    }
});

// 各个技能
var ShowHiresSkillItem = cc.Layer.extend({

    skill_bg : null,
    popup : null,
    _skill : null,
    _hero : null,

    ctor : function (skill, hero) {
        this._super();

        this._skill = skill;
        this._hero = hero;
        this.init();
    },

    init:function() {
        // 当是鸣人已觉醒时，技能图标特殊处理
        if(this._hero.config.id == 10020 && this._hero.quality.quality >= Hero.QUALITY_JUEXING
            && (this._skill.config.img_id == 20021 || this._skill.config.img_id == 20022)) {
            var skillImg = this._skillImg = NumUnit.initImage(57, 56, "#skill_" + (parseInt(this._skill.config.img_id) + 5) + ".jpg");
        } else {
            var skillImg = this._skillImg = NumUnit.initImage(57, 56, "#skill_" + this._skill.config.img_id + ".jpg");
        }
        var skillFrame = NumUnit.initImage(57, 56, "#item_frame_3.png");

        if(this._skill.config.quality == 1 || this._skill.config.quality == 3 || this._skill.config.quality == 5)
            this.skill_bg = NumUnit.initImage(0, 0, resPlist.skill_floor_light, this);
        else
            this.skill_bg = NumUnit.initImage(0, 0, resPlist.skill_floor_grey, this);

        if (this._skill.status != 0) {
            this.skill_bg = NumUnit.initImage(0, 0, resPlist.skill_floor_grey, this);
            if(cc.sys.isNative) {
                var s = cc.shaderCache.getProgram('gray_shader');
                skillImg.setShaderProgram(s);
                skillFrame.setShaderProgram(s);
            } else {
                skillImg.color = cc.color.GRAY;
                skillFrame.color = cc.color.GRAY;
            }
        }
        this.skill_bg.addChild(skillImg);
        this.skill_bg.addChild(skillFrame);

        var intro_name = NumUnit.initLabel(120, this.skill_bg.height - 10, this.skill_bg, Cache.languageConfig.ShowHiresSkill_nameSize, this._skill.config.name, null, null, 125, 0, 0, 1);
        NumUnit.initImage(180, 45, resPlist.pretty_line, this.skill_bg, -1);

        // 按住技能时提示
        var self = this;
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false,
            onTouchBegan: function (touch, event) {
                var targ = event.getCurrentTarget();
                var locationInNode = targ.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(-self.skill_bg.width / 2, -self.skill_bg.height / 2, self.skill_bg.width, self.skill_bg.height);

                if (cc.rectContainsPoint(rect, locationInNode)) {
                    // 随文字大小而变
                    var intro = NumUnit.initLabel(20, 0, null, 20, self._skill.config.intro, cc.color.WHITE, null, 260, 0, 0, 1);
                    var hei = intro.getContentSize().height;
                    var intro2 = NumUnit.initLabel(20, 0, null, 20, self._skill.getSkillIntro(), gameColor.gold, null, 260, 0, 0, 1);
                    var hei2 = intro2.getContentSize().height;

                    var target = cc.director.getRunningScene();
                    self.popup = NumUnit.initScale9Sprite(0,0, 300, hei + hei2 + 40, target, 2,0,0,1);
                    var pY = self.skill_bg.height;
                    if ((self._skill.config.quality == 4 || self._skill.config.quality == 5) && self.skill_bg.height - hei - hei2 < 0) {
                        pY = hei + hei2 + 20;  // 最后一个技能 防止说明过长超出边框
                    }

                    var pos = ccui.Widget.prototype.getWorldPosition.call(self.skill_bg);
                    self.popup.setPosition(pos.x + self.skill_bg.width/2 + 5, pos.y + pY/2);
                    intro.y = self.popup.height - 20;
                    intro2.y = self.popup.height - hei - 20;
                    self.popup.addChild(intro);
                    self.popup.addChild(intro2);

                    return true;
                }
                return false;
            },

            onTouchEnded: function () {
                if (self.popup)
                    self.popup.removeFromParent();
            }
        });
        cc.eventManager.addListener(onTouch, this);

        // 未学时信息
        if (this._skill.status > 0) {
            var intro = "";
            if (this._skill.status == Hero.RANK_MAX)           intro = LANSTR.SkillItem_max;
            else if (this._skill.status == Hero.RANK_HIGHT)    intro = LANSTR.SkillItem_hight;
            else if (this._skill.status == Hero.RANK_MIDDLE)   intro = LANSTR.SkillItem_middle;
            else if (this._skill.status == Hero.RANK_LOW)      intro = LANSTR.SkillItem_low;

            NumUnit.initLabel(intro_name.x, 22, this.skill_bg, Cache.languageConfig.ShowHiresSkill_introSize, intro, null, null, 0, 0, 0);
        } else {
            // 已学时信息
            NumUnit.initLabel(120, 22, this.skill_bg, 26, "Lv." + this._skill.getLevel(), null, null, 0,0,0);
        }
    },

    onExit:function() {
        cc.eventManager.removeListeners(this);
        this._super();
    }
});