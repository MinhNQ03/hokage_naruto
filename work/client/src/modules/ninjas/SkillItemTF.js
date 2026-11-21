/**
 * Created by Administrator on 2014/5/20.
 *
 *
 */

var SkillItemTF = cc.Node.extend({

    skill_bg : null,
    popup : null,
    _skill : null,
    _hero : null,
    _effect : null,

    ctor : function (skill, hero) {
        this._super();

        this._skill = skill;
        this._hero = hero;
        this.init();
    },

    init:function() {
        var skillImg  = NumUnit.initImage(0, 0, "#skill_" + this._skill.config.img_id + ".jpg");
        this.skillImg = skillImg;
        var skillFrame = NumUnit.initImage(0, 0, "#item_frame_3.png");

        this._selectImg = NumUnit.initImage(0, 0, "#icon_tf_choosed.png"); // 创建选中状态图片
        this._selectImg.setVisible(false); // 默认隐藏

        // 按住技能时提示
        var self = this;
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false,
            onTouchBegan: function (touch, event) {
                var targ = event.getCurrentTarget();
                var locationInNode = targ.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(-self.skillImg.width / 2, -self.skillImg.height / 2, self.skillImg.width, self.skillImg.height);

                if (cc.rectContainsPoint(rect, locationInNode)) {
                    // 随文字大小而变
                    var intro = NumUnit.initLabel(20, 0, null, 20, self._skill.config.intro, cc.color.WHITE, null, 260, 0, 0, 1);
                    var hei = intro.getContentSize().height;
                    var intro2 = NumUnit.initLabel(20, 0, null, 20, self._skill.getSkillIntro(), gameColor.gold, null, 260, 0, 0, 1);
                    var hei2 = intro2.getContentSize().height;
                    var curLv = self._skill.getLevel();
                    var maxLen = ConfigGlobalVar.TF_SKILL_UPGRADE_COST_SOUL.split(",").length;
                    var nextTxt = (curLv > maxLen) ? "Đã đạt cấp tối đa" : ("Cấp sau (Lv." + (curLv + 1) + "): " + self._skill.getSkillIntro(curLv + 1));
                    var intro3 = NumUnit.initLabel(20, 0, null, 20, nextTxt, gameColor.gold, null, 260, 0, 0, 1);
                    var hei3 = intro3.getContentSize().height + 6;

                    var target = cc.director.getRunningScene();
                    self.popup = NumUnit.initScale9Sprite(0,0, 300, hei + hei2 + hei3 + 40, target, 2,0,0,1);
                    var pY = self.skillImg.height;
                    if ((self._skill.config.quality == 4 || self._skill.config.quality == 5) && self.skillImg.height - hei - hei2 - hei3 < 0) {
                        pY = hei + hei2 + hei3 + 20;  // 最后一个技能 防止说明过长超出边框
                    }

                    var pos = ccui.Widget.prototype.getWorldPosition.call(self.skillImg);
                    self.popup.setPosition(pos.x + self.skillImg.width/2 + 5, pos.y + pY/2);
                    intro.y = self.popup.height - 20;
                    intro2.y = self.popup.height - hei - 20;
                    self.popup.addChild(intro);
                    self.popup.addChild(intro2);
                    intro3.y = self.popup.height - hei - hei2 - 26;
                    self.popup.addChild(intro3);

                    return true;
                }
                return false;
            },

            onTouchEnded: function () {
                if (self.popup)
                    self.popup.removeFromParent();

                self.selTFSikll()
            }
        });
        cc.eventManager.addListener(onTouch, this);

        this.addChild(skillImg);
        this.addChild(skillFrame);
        this.addChild(this._selectImg);

        NumUnit.initLabel(0, 65, this, Cache.languageConfig.SkillItem_nameSize-2, this._skill.config.name);

        this.initLearned();     // 已学时信息


        // 升级更新
        EventDispatcher.shared().addListener(EventConst.updateHero, function(cmd, data) {
            self.refreshSkill();
        }, this);
    },

    selTFSikll: function() {

        // Listen before sending, so a fast reply cannot leave the selection stale.
        var self = this;
        EventDispatcher.shared().addListener(SVRCMD.SelectTfSkill, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SelectTfSkill);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            self.refreshSkill();
            self._hero.setSelTfSkill(data.data.selTfSkill);
            // 数据更新成功后，广播更新事件，通知所有SkillItemTF更新选中状态
            EventDispatcher.shared().dispatchEvent(EventConst.updateTfSkillSelection, data.data.selTfSkill);
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SelectTfSkill, [this._hero.id, this._skill.config.id]);
    },

    initLearned:function() {
        var self = this;
        var intro_level = this._levelLabel = NumUnit.initLabel(0, -98, this, 26, "Lv." + this._skill.getLevel(), null, null, null, null, 1, 0);

        // 添加选中状态更新事件监听
        EventDispatcher.shared().addListener(EventConst.updateTfSkillSelection, function (cmd, selectedSkillId) {
            if(selectedSkillId === self._skill.config.id) {
                self.showSelectedEffect(true);  // 显示选中效果
            } else {
                self.showSelectedEffect(false); // 移除选中效果
            }
        }, this);

        var selectedSkill = this._hero.getSelTfSkill();
        this.showSelectedEffect(!!selectedSkill && selectedSkill.config.id == this._skill.config.id);

        var callBack = function()
        {
                        // NumUnit.prompts(LANSTR.SkillItem_skillfull_3);
            // 技能升级侦听
            EventDispatcher.shared().addListener(SVRCMD.UpgradeTfSkill, function (cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeTfSkill);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    return;
                }

                self.refreshSkill();
                self._skill.setLevel(data.data["skillLv"]);
                intro_level.setString("Lv." + self._skill.getLevel());
                self.updateTFLevel();

                EventDispatcher.shared().dispatchEvent(EventConst.updateSkill);
                EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.UpgradeTfSkill, [self._hero.id, this._skill.id]);
        }.bind(this);

        // 技能升级按钮
        var costSoulList = ConfigGlobalVar.TF_SKILL_UPGRADE_COST_SOUL.split(",");
        var costGoldList = ConfigGlobalVar.TF_SKILL_UPGRADE_COST_GOLD.split(",");
        var levelList = ConfigGlobalVar.TF_SKILL_UPGRADE_NEED_LEVEL.split(",");
        var lenth = costSoulList.length;
        var upBtn = new cc.MenuItemImage(resPlist.button_skill_add_up, resPlist.button_skill_add_down, function () {

            var level = this._skill.getLevel()

            if(this._hero.level < levelList[level-1])
            {
                NumUnit.prompts(LANSTR.BaMen_LevelTips);
                return;
            }

            if(level > lenth)
            {
                NumUnit.prompts(LANSTR.error_13034);
                return;
            }

            var costStr =  cc.formatStr(LANSTR.SkillTFCost, costSoulList[level-1], costGoldList[level-1]);
            var cfmMsg = costStr + "\nHiện tại Lv." + level + ": " + this._skill.getSkillIntro(level) +
                "\nLên Lv." + (level + 1) + ": " + this._skill.getSkillIntro(level + 1);
            NumUnit.confirmNew(cfmMsg, function() {
                callBack();
            }, this, 20);
        }, this);
        upBtn.setScale(0.9);

        var menu = cc.Menu.create(upBtn);
        menu.setPosition(35, -83);
        this.addChild(menu);
    },

    // Hero synchronization rebuilds talent Skill objects; both cards must bind the current ones.
    refreshSkill: function() {
        var skillId = this._skill.config.id;
        this._hero = (this._hero.link || this._hero).getUnzipObj();
        var skills = this._hero.getTFSkill() || [];
        for (var i = 0; i < skills.length; i++) {
            if (skills[i].config.id == skillId) {
                this._skill = skills[i];
                break;
            }
        }
        if (this._levelLabel) this._levelLabel.setString("Lv." + this._skill.getLevel());
        var selected = this._hero.getSelTfSkill();
        this.showSelectedEffect(!!selected && selected.config.id == skillId);
    },

    // 显示选中效果
    showSelectedEffect: function(isSelected) {
        this._selectImg.setVisible(isSelected);
    },

    updateTFLevel: function(){
        this.onEffectUp();
        this.moveNum();
    },

    // 升级飘字
    moveNum:function() {
        var intro = this._skill.config.intro3;
        var num = 0;
        if(this._skill.id == 20201) {
            num = 10/(this._skill.getLevel()+120);
            num = num.toFixed(2);
            intro = intro.replace(/0.08/ig, num);
        } else if(this._skill.id == 20134) {
            num = 100/(this._skill.getLevel()+120);
            num = num.toFixed(2);
            intro = intro.replace(/1/ig, num);
        } else if(this._skill.id == 20202) {
            num = 100/(this._skill.getLevel()+100);
            num = num.toFixed(2);
            intro = intro.replace(/1/ig, num);
        }

        var target = cc.director.getRunningScene();
        var pos = ccui.Widget.prototype.getWorldPosition.call(this.skillImg);
        var txt = NumUnit.initLabelBlack(pos.x, pos.y, target, 22, intro, gameColor.gold);

        var action1 = cc.MoveTo.create(1, cc.p(pos.x ,pos.y + 55));
        var action2 = cc.DelayTime.create(0.5);
        var action3 = cc.FadeOut.create(0.5);
        var seq = cc.Sequence.create(action2, action3, cc.CallFunc.create(function() {
            txt.removeFromParent();
        }));
        var action = cc.Spawn.create(action1, seq);
        txt.runAction(action);
    },

    // 升级效果
    onEffectUp:function() {
        if(this._effect) {
            this._effect.visible = true;
            this._effect.gotoAndPlay("effect");
        } else {
            this._effect = NumUnit.onEffectOnce(this.skillImg, 55, 55, "skeleton_skill_upgrade", "texture_skill_upgrade", "effect_skill_upgrade");
        }
    },

    onExit:function() {
        if(this._effect) {
            juggler.remove(this._effect);
            this._effect.removeFromParent();
            this._effect = null;
        }
        cc.eventManager.removeListeners(this);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
