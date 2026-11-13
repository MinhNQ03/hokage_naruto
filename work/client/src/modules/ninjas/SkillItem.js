/**
 * Created by Administrator on 2014/5/20.
 *
 *
 */

var SkillItem = cc.Layer.extend({

    skill_bg : null,
    popup : null,
    _skill : null,
    _hero : null,
    _skill_gold : 0,
    _effect : null,
    _skillImg : null,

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

        var intro_name = NumUnit.initLabel(120, this.skill_bg.height - 10, this.skill_bg, Cache.languageConfig.SkillItem_nameSize, this._skill.config.name, null, null, 125, 0, 0, 1);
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

            var targe_intro = NumUnit.initLabel(intro_name.x, 22, this.skill_bg, Cache.languageConfig.SkillItem_introSize, intro, null, null, 0, 0, 0);

            EventDispatcher.shared().addListener(EventConst.updateHero, function () {
                if (self._skill.status == 0) {
                    EventDispatcher.shared().removeListenerByDelgate(this, EventConst.updateHero);
                    targe_intro.removeFromParent();
                    skillImg.removeFromParent();
                    skillFrame.removeFromParent();
                    skillImg = NumUnit.initImage(55, 55, "#skill_" + this._skill.config.img_id + ".jpg", this.skill_bg);
                    skillFrame = NumUnit.initImage(55, 55, "#item_frame_3.png", this.skill_bg);
                    self.initLearned();
                }
            }, this);
        } else {
            this.initLearned();     // 已学时信息
        }

        // 升级更新
        EventDispatcher.shared().addListener(EventConst.updateHero, function(cmd, data) {
            if(self._hero.link)
                self._hero = self._hero.link.getUnzipObj();
            else
                self._hero = self._hero.getUnzipObj();
        }, Delgate.delgate_SkillItem);  // 不可改为 this ｜ 与上个 EventConst.updateHero 冲突
    },

    initLearned:function() {
        var self = this;

        this._skill_gold = this._skill.getUpGold();
        var intro_level = NumUnit.initLabel(120, 22, this.skill_bg, 22, "Lv." + this._skill.getLevel(), null, null, 0,0,0);
        // Giá vàng nằm giữa chữ Lv và nút "Nhanh" (hàng dưới), căn quanh x = skill_bg.width - 113.
        var up_gold = NumUnit.initLabel(this.skill_bg.width - 122, 20, this.skill_bg, 20, this._skill_gold);
        var img_gold = NumUnit.initImage(0, up_gold.y, UiRes.icon_gold, this.skill_bg);
        img_gold.scaleX = img_gold.scaleY = 0.45;
        var layoutGold = function () { img_gold.x = up_gold.x - up_gold.width / 2 - 12; };
        layoutGold();

        if(gamePlayer.gold < self._skill_gold)
            up_gold.color = cc.color.RED;
        else
            up_gold.color = cc.color.WHITE;

        EventDispatcher.shared().addListener(SVRCMD.PlayerAttr, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            if(gamePlayer.gold < self._skill.getUpGold())
                up_gold.color = cc.color.RED;
            else
                up_gold.color = cc.color.WHITE;
        }, this);

        // Gửi nâng kỹ năng n cấp (n = 1 cho nút +) và xử lý phản hồi (server mới nhận tham số 3 = số cấp).
        var sendUpgrade = function (n) {
        // 技能升级侦听
        EventDispatcher.shared().addListener(SVRCMD.UpgradeSkill, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_SkillItem, SVRCMD.UpgradeSkill);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            self._skill.setLevel(data.data["skillLv"]);
            intro_level.setString("Lv." + self._skill.getLevel());
            self.updateUpBtn();

            self._skill_gold = self._skill.getUpGold();
            up_gold.setString(self._skill_gold);
            if(gamePlayer.gold < self._skill_gold)
                up_gold.color = cc.color.RED;
            else
                up_gold.color = cc.color.WHITE;

            layoutGold();

            gamePlayer.skillPoint = data.data["leftCount"];
            self.onEffectUp();
            self.moveNum();

            EventDispatcher.shared().dispatchEvent(EventConst.updateSkill);
            EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
        }, Delgate.delgate_SkillItem);

        Loading.add();
        if (n > 1)
            Netty.shared().sendPackage(SVRCMD.UpgradeSkill, [self._hero.id, self.getUpdateSkillId(), n]);
        else
            Netty.shared().sendPackage(SVRCMD.UpgradeSkill, [self._hero.id, self.getUpdateSkillId()]);
        };

        // Cấp tối đa (đích) theo đúng các luật trần của nút +: max_level + cấp ninja theo phẩm chất.
        var maxTargetLevel = function () {
            var q = self._skill.config.quality;
            var cap = 100000;
            var mx = Number(self._skill.config.max_level) || 0;
            if (mx > 0) cap = Math.min(cap, mx);
            if (q == 1 || q == 2) cap = Math.min(cap, self._hero.level);
            else if (q == 3) cap = Math.min(cap, self._hero.level - 20);
            else if (q == 4) cap = Math.min(cap, self._hero.level - 40);
            return cap;
        };

        // Nút "Tăng nhanh": chọn số cấp 1..N (N theo điểm kỹ năng, trần cấp, vàng cộng dồn).
        var quickBtn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, function () {
            var lv0 = self._skill.getLevel();
            var byCap = maxTargetLevel() - lv0;
            var n = Math.min(gamePlayer.skillPoint, byCap);
            var gold = 0, byGold = 0, i, row;
            for (i = 0; i < n; i++) {
                row = Config.skillLevel[lv0 + i];
                if (!row || !row[self._skill.config.quality]) break;
                var pr = row[self._skill.config.quality].price;
                if (gold + pr > gamePlayer.gold) break;
                gold += pr;
                byGold++;
            }
            if (gamePlayer.skillPoint <= 0) {
                NumUnit.prompts(LANSTR.SkillItem_skillpoint);
                self.buySkill();
                return;
            }
            if (byCap <= 0) {
                NumUnit.prompts("Kỹ năng đã đạt cấp tối đa hiện tại");
                return;
            }
            if (byGold <= 0) {
                NumUnit.prompts(LANSTR.SkillItem_goldbuzu);
                self.buyGold();
                return;
            }
            QtyPicker.open({
                title: "Tăng nhanh kỹ năng",
                min: 1,
                max: byGold,
                value: byGold,
                format: function (k) { return "+" + k + " cấp"; },
                preview: function (k) {
                    var g = 0;
                    for (var j = 0; j < k; j++)
                        g += Config.skillLevel[lv0 + j][self._skill.config.quality].price;
                    return "Lên Lv " + (lv0 + k) + "\nTốn " + g + " vàng, " + k + " điểm kỹ năng";
                },
                onConfirm: function (k) {
                    sendUpgrade(k);
                }
            });
        }, this);
        // Nút xanh ~92x46 cạnh nút "+", chữ "Nhanh" cỡ 20 (bù scale để chữ giữ cỡ thật).
        var qs = Math.min(80 / quickBtn.width, 42 / quickBtn.height);
        quickBtn.setScale(qs);
        var qLbl = NumUnit.initLabel(quickBtn.width / 2, quickBtn.height / 2, quickBtn, 20, "Nhanh", cc.color.WHITE);
        qLbl.setScale(1 / qs);

        // 技能升级按钮
        var upBtn = new cc.MenuItemImage(resPlist.button_skill_add_up, resPlist.button_skill_add_down, function () {

            if(GameGuideStep == 11) {
                gameGuide.setGuideStep(12);
                EventDispatcher.shared().dispatchEvent(EventConst.gameGuideStepComplete, [12]);
            }

            if (gamePlayer.skillPoint <= 0) {
                NumUnit.prompts(LANSTR.SkillItem_skillpoint);
                self.buySkill();
//                SoundManager.playEffect(res.selectNotBgm);
                return;
            }
            if (gamePlayer.gold < self._skill_gold) {
                NumUnit.prompts(LANSTR.SkillItem_goldbuzu);
                self.buyGold();
//                SoundManager.playEffect(res.selectNotBgm);
                return;
            }

            // Trần cấp theo config `skill.max_level` (#148): server chặn cùng luật, đây chỉ báo trước
            // và làm xám nút nâng. max_level = 0/thiếu thì giữ nguyên luật theo cấp ninja bên dưới.
            var skillMaxLv = Number(self._skill.config.max_level) || 0;
            if (skillMaxLv > 0 && self._skill.getLevel() >= skillMaxLv) {
                NumUnit.prompts("Kỹ năng này đã đạt cấp tối đa");
                return ;
            }

            // 等级达上限
            if((self._skill.config.quality == 1 || self._skill.config.quality == 2) && self._skill.getLevel() >= self._hero.level) {
                NumUnit.prompts(LANSTR.SkillItem_skillfull_1);
                return ;
            } else if(self._skill.config.quality == 3 && self._skill.getLevel() + 20 >= self._hero.level) {
                NumUnit.prompts(LANSTR.SkillItem_skillfull_3);
                return ;
            } else if(self._skill.config.quality == 4 && self._skill.getLevel() + 40 >= self._hero.level) {
                NumUnit.prompts(LANSTR.SkillItem_skillfull_4);
                return ;
            }


            sendUpgrade(1);
        }, this);

        var menu = cc.Menu.create(upBtn, quickBtn);
        menu.setPosition(this.skill_bg.width - 45, this.skill_bg.height - 40);
        // Nút Nhanh nằm ngay dưới nút "+" (hàng dưới), giá vàng dời sang trái nút.
        quickBtn.setPosition(-2, 24 - (this.skill_bg.height - 40));
        this.skill_bg.addChild(menu);
        this._upBtn = upBtn;
        this._quickBtn = quickBtn;
        this.updateUpBtn();
    },

    // Nút nâng cấp phải "xám" khi kỹ năng đã đạt trần (max_level của config hoặc trần theo cấp ninja) —
    // cùng luật với đoạn kiểm trong listener bấm nút (#148).
    updateUpBtn : function()
    {
        if(!this._upBtn) return;
        var maxLv = Number(this._skill.config.max_level) || 0;
        var full = maxLv > 0 && this._skill.getLevel() >= maxLv;
        this._upBtn.setColor(full ? cc.color.GRAY : cc.color.WHITE);
        if (this._quickBtn) this._quickBtn.setColor(full ? cc.color.GRAY : cc.color.WHITE);
    },

    getUpdateSkillId : function()
    {
        var config = this._hero.config
        if(config.skill_id_1 == this._skill.id || (config.skill_id_6 == this._skill.id))
        {
            var skill1 = this._hero._severSkills[1] || 0
            var skill6 = this._hero._severSkills[6] || 0
            
            return skill6 > skill1 ? config.skill_id_6 : config.skill_id_1;
        }
        else
        {
            return this._skill.id
        }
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
        var pos = ccui.Widget.prototype.getWorldPosition.call(this._skillImg);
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
            this._effect = NumUnit.onEffectOnce(this.skill_bg, 55, 55, "skeleton_skill_upgrade", "texture_skill_upgrade", "effect_skill_upgrade");
        }
    },

    // 购买技能点
    buySkill:function() {
        var buy = new BuySkillPoint();
        cc.director.getRunningScene().addChild(buy, 5);
    },

    // 买金币
    buyGold:function() {
        var shop = new ShopGold();
        cc.director.getRunningScene().addChild(shop, 5);
    },

    onExit:function() {
        if(this._effect) {
            juggler.remove(this._effect);
            this._effect.removeFromParent();
            this._effect = null;
        }
        cc.eventManager.removeListeners(this);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_SkillItem);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
