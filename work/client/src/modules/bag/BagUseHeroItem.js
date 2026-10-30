/**
 * Created by Administrator on 2014/6/19.
 */

ccui.Layout.extend = cc.Class.extend;

var BagUseHeroItem = ccui.Layout.extend({

    _hero: null,
    _txt_lv: null,
    _obj: null,        // 当前使用经验书
    _scrollView: null,   // 滚动条
    _effect_exp: null,
    _effect_lv: null,
    _longTouch: null,  // 长按经验书
    _longTime: 0.1,      // 长按间隔时间
    _isExpAdd: false,    // 加经验中
    _isAdd: false,       // 已经开始加经验
    _moveY: 100,         // 移动距离

    _now_level: 0,       // 当前等级
    _now_exp: 0,         // 当前经验
    _now_maxExp: 0,      // 当前最大经验
    _old_level: 0,       // 初始等级
    _old_exp: 0,         // 初始经验
    _last_level: 0,      // 吃经验前等级
    _last_exp: 0,        // 吃经验前经验
    _percent: 0,         // 最终经验
    _per: 0,             // 当前经验

    ctor: function(heros, index, obj, scroll) {
        this._super();

        this._obj = obj;
        this._hero = heros[index];
        this._scrollView = scroll;
        this._last_level = this._old_level = this._now_level = this._hero.level;
        this._last_exp = this._old_exp = this._now_exp = this._hero.exp;
        this._now_maxExp = this._hero.maxExp;

        this.anchorX = this.anchorY = 0.5;

        var itemBg = ccui.Button.create();
        itemBg.loadTextures("ninjia_kuang_up.png", "ninjia_kuang_down.png", "", ccui.Widget.PLIST_TEXTURE);
        itemBg.addTouchEventListener(this.onTouch, this);

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);

        var img_head = NumUnit.initImage(67, itemBg.height / 2, "#head_" + this._hero.config.icon + ".jpg", this);
        var img_quality = NumUnit.initImage(img_head.x, img_head.y, "#head_quality_" + this._hero.quality.quality + ".png", this);
        var name_frame = NumUnit.initImage(245, this.height - 40, resPlist.name_frame, this);
        var txt_name = NumUnit.initLabel(name_frame.width / 2, name_frame.height / 2, name_frame, Cache.languageConfig.HeroItemRender_nameSize, this._hero.config.name);
        // var pretty_line = NumUnit.initImage(txt_name.x, txt_name.y - 17, resPlist.pretty_line, name_frame);
        var icon_lv = NumUnit.initImage(img_head.x - img_head.width / 2 + 10, img_head.y - img_head.height / 2 + 10, UiRes.team_level, this, 1);
        this._txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, this._hero.level);
        icon_lv.scale = 0.8;

        NumUnit.initImage(155, itemBg.height - 40, "#hero_type_" + this._hero.config.hero_type + ".png", this); // 五行属性

        // 经验条
        var expBottom = NumUnit.initImage(itemBg.width / 2 + 60, itemBg.height / 2 - 30, resPlist.progressbar_hun_board, this);

        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(resPlist.progressbar_hun));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = expBottom.x;
        this._expTop.y = expBottom.y;
        this._expTop.midPoint = cc.p(0, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this._expTop.setPercentage(0);
        this.addNode(this._expTop);

        var percent = this._hero.exp / this._hero.maxExp * 100;
        this._expTop.setPercentage(percent);

        // 经验已满
        if ((gamePlayer.team_lv <= ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._hero.level >= ConfigGlobalVar.HERO_UPGRADE_LIMIT) ||
            (gamePlayer.team_lv > ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._hero.level >= gamePlayer.team_lv))    // 当大于10级时
        {
            if (this._hero.exp >= this._hero.maxExp)
            {
                this.getExpFull();
            }
        }
    },

    useItem: function(num) {
        if (!BagLevelUp.amount)
        {
            if (!num || num > this._obj.amount)
                return;
            else
                BagLevelUp.amount = num;
        }

        EventDispatcher.shared().addListener(SVRCMD.UseItem, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this);
            Loading.remove();

            BagLevelUp.amount = 0;
            this._percent = this._hero.exp / this._hero.maxExp * 100; // 最终经验
            if (this._percent > 100)
                this._percent = 100;

            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                this._last_level = this._old_level;
                this._last_exp = this._old_exp;

                this.stopAllActions();
                this.unschedule(this.upExp);
                this._isLonging = false;
                this._longTouch = false;
                this._expTop.setPercentage(this._percent);
                return;
            }

            this._old_level = this._hero.level;
            this._old_exp = this._hero.exp;
            if (!this._isExpAdd)
            {
                this._expTop.setPercentage(this._percent);
            }

            this.updateExp()

            // EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UseItem, [this._obj.id, this._hero.id, BagLevelUp.amount]);
    },

    onTouch: function(sender, type) {
        switch (type)
        {
            case ccui.Widget.TOUCH_BEGAN:
                this._longTouch = true;

                var delay = cc.DelayTime.create(1.0);
                var callfun = cc.CallFunc.create(this.setLongTouch, this);
                this.runAction(cc.Sequence.create(delay, callfun));
                break;
            case ccui.Widget.TOUCH_MOVED:
                if (this._moveY == 100)
                    this._moveY = this._scrollView.getInnerContainer().getPosition().y;
                if (Math.abs(this._moveY - this._scrollView.getInnerContainer().getPosition().y) > 20)
                {
                    this._longTouch = false;
                }
                break;
            case ccui.Widget.TOUCH_ENDED:
                this._moveY = 100;

                if (!this._isLonging)
                    this.useExpBook(this._obj.id);
                this.stopAllActions();
                this._longTouch = false;
                this._isLonging = false;
                break;
            case ccui.Widget.TOUCH_CANCELED:
                this._moveY = 100;

                this.stopAllActions();
                this._longTouch = false;
                this._isLonging = false;
                this.useItem();
                break;
            default:
                break;
        }
    },

    // 长按
    setLongTouch: function() {
        if (this._longTouch)
        {
            this._isLonging = true;
            this.useExpBook(this._obj.id);

            var delay = cc.DelayTime.create(this._longTime);
            var callfun = cc.CallFunc.create(this.setLongTouch, this);
            this.runAction(cc.Sequence.create(delay, callfun));
        } else
        {
            this._isLonging = false;
            this.stopAllActions();

            this.useItem();
        }
    },

    // 更新经验
    updateExp: function() {
        this.onExpEffect();

        this._percent = this._now_exp / this._now_maxExp * 100; // 最终经验
        if (this._percent > 100)
            this._percent = 100;

        if (this._isExpAdd)  // 正在缓增长
            return;

        this._isExpAdd = true;
        this._per = this._last_exp / Config.heroLevel[this._last_level].upg_exp * 100; // 初始经验
        // 经验缓增长
        this.schedule(this.upExp, 0.02);
    },

    upExp: function() {
        this._per += 12.0;
        if (this._per >= this._percent && this._last_level >= this._now_level)
        {
            this._per = this._percent;
            this._last_exp = this._now_exp;
            this._last_level = this._now_level;
            this.unschedule(this.upExp);
            this._isExpAdd = false;
            if (this._now_exp == this._now_maxExp)
            {   // 经验最大
                this.getExpFull();
            }
        } else if (this._per >= 100)
        {
            this._per = 0;
            this._last_level++;
            this.upLevel();
        }

        this._expTop.setPercentage(this._per);
    },

    // 升级
    upLevel: function() {
        this._txt_lv.setString(this._last_level);
        this.onLevelEffect();
    },

    // 更新经验效果
    onExpEffect: function() {
        if (this._effect_exp)
        {
            this._effect_exp.visible = true;
            this._effect_exp.gotoAndPlay("effect");
        } else
        {
            this._effect_exp = NumUnit.onEffectOnce(this, 67, 65, "skeleton_hero_up_1", "texture_hero_up_1", "effect_hero_up_1");
        }
    },

    // 更新等级效果
    onLevelEffect: function() {
        if (this._effect_lv)
        {
            this._effect_lv.visible = true;
            this._effect_lv.gotoAndPlay("effect");
        } else
        {
            this._effect_lv = NumUnit.onEffectOnce(this, 67, 55, "skeleton_hero_up_2", "texture_hero_up_2", "effect_hero_up_2");
        }
    },

    // 经验已满
    getExpFull: function() {
        NumUnit.initLabel(this._expTop.x, this._expTop.y - 2, this, 20, LANSTR.BagUseHeroItem_expfull);
        this._expTop.initWithSprite(cc.Sprite.create(resPlist.progressbar_hun_full));
        this._expTop.setPercentage(100);

        // 加遮罩
        var grey = cc.Sprite.create();
        grey.setTextureRect(cc.rect(0, 0, 321, 126));
        grey.setColor(cc.color(0, 0, 0, 100));
        grey.setOpacity(100);
        grey.setAnchorPoint(cc.p(0, 0));
        grey.setPosition(5, 5);
        this.addNode(grey);
    },

    // 使用经验书
    useExpBook: function(id) {
        // 长按时经验条太慢，手动设
        this._per = this._percent;
        if (this._last_level < this._now_level)
        {
            this._last_level = this._now_level;
            this.upLevel();
        }

        this._last_level = this._now_level;

        if ((gamePlayer.team_lv <= ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._now_level >= ConfigGlobalVar.HERO_UPGRADE_LIMIT) ||
            (gamePlayer.team_lv > ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._now_level >= gamePlayer.team_lv))    // 当大于10级时
        {
            if (this._now_exp >= this._now_maxExp)
            {
                this._longTouch = false;
                NumUnit.prompts(LANSTR.BagUseHeroItem_addexpprompt);
                return;
            }
        }
        if (this._obj.amount <= BagLevelUp.amount)
        {
            this._longTouch = false;
            NumUnit.prompts(this._obj.config.name + LANSTR.BagUseHeroItem_yiyongguang);
            return;
        }

        // 当前使用物品数量
        BagLevelUp.amount++;

        // 将经验循环赋予hero
        var allExp = Config.expItem[id].add_exp;
        while (allExp > 0)
        {
            var exp_need = this._now_maxExp - this._now_exp;
            if (allExp - exp_need >= 0)
            {
                if ((gamePlayer.team_lv <= ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._now_level >= ConfigGlobalVar.HERO_UPGRADE_LIMIT) ||
                    (gamePlayer.team_lv > ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._now_level >= gamePlayer.team_lv))
                {
                    this._now_exp = Config.heroLevel[this._now_level].upg_exp;
                    allExp = 0;
                } else
                {
                    this._now_exp = 0;
                    this._now_level += 1;
                    this._now_maxExp = Config.heroLevel[this._now_level].upg_exp;
                    allExp -= exp_need;
                }
            } else
            {
                this._now_exp += allExp;
                allExp = 0;
            }
        }

        this.useItem(1);
    },

    onExit: function() {
        if (this._effect_exp)
        {
            juggler.remove(this._effect_exp);
        }
        if (this._effect_lv)
        {
            juggler.remove(this._effect_lv);
        }
        this._super();
    }
});
