/**
 * Created by Administrator on 2014/8/5.
 *
 * "新手引导"
 */
var GameGuideStep = 0;
var GuideSmallSteps = 0;
var bGuideReleaseSkill = false;

var GameGuide = cc.Class.extend({

    _step: null,
    _resPngs: null,
    _resPlist: null,
    mask: null,

    // 新手引导开关 false:引导， true:跳过新手引导
    //    _bGuide : true,
    _bGuide: false,

    ctor: function() {
        var _this = this;
        EventDispatcher.shared().addListener(EventConst.deleteMaskLayer, function(cmd, data) {
            _this.deleteMaskLayer();
        }, this);
    },

    // 删除引导层
    deleteMaskLayer: function() {
        if (this.mask)
        {
            this.mask.removeFromParent();
            this.mask = null;
        }
    },

    /**
     * 按引导步骤引导
     * @param index
     */
    onGuide: function(index, guideItem) {
        cc.log("index==", index, "guideItem ==>>", guideItem)
        if (this._bGuide || index >= 12)
            return;

        if (guideItem == undefined)
            guideItem = null;

        var target = cc.director.getRunningScene();
        GameGuideStep = index;
        if (this.mask)
        {
            this.mask.removeFromParent();
            this.mask = null;
        }

        var _this = this;
        var backFun = function(guideItem) {
            GameGuideStep++;
            _this.setGuideStep(GameGuideStep);
            _this.onGuide(GameGuideStep, guideItem);
        };

        switch (GameGuideStep)
        {
            case 0:
                cc.log("进入新手关卡");
                break;
            case 1:
                cc.log("获得初始英雄（小李）");
                var hero = new Hero(Config.hero[10070]);
                hero.initSkill();
                var showHero = new BoxShowHero(hero, function() {
                    backFun(guideItem);
                });
                target.addChild(showHero);
                break;
            case 2:
                cc.log("点击宝箱");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - 70, pos.y - 70, 140, 140, true, null, true, 400, WINSIZE.height / 2, LANSTR.GameGuide_mijishangdian);
                target.addChild(this.mask);
                break;
            case 3:
                cc.log("点击召唤黄金宝箱");
                GuideSmallSteps = 2;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, null, true, 400, WINSIZE.height / 2, LANSTR.GameGuide_qinredongli);
                target.addChild(this.mask);
                break;
            case 4:
                cc.log("弹出《凯》对话");
                var arr = [];
                for (var i = 13; i < 14; i++)
                {
                    arr.push(Config.dialog[50001][1][i]);
                }

                var fightDialog = new FightDialog(arr, function() {
                    backFun(guideItem);
                }, false);
                target.addChild(fightDialog);
                break;
            case 5:
                cc.log("点击主线任务");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - 100, pos.y - 80, 200, 160, true, function() {
                    if (_this.mask)
                    {
                        _this.mask.removeFromParent();
                        _this.mask = null;
                    }
                }, true, 350, WINSIZE.height / 2 + 150, LANSTR.GameGuide_zhuxianrenwu);
                target.addChild(this.mask);
                break;
            case 6:
                cc.log("针对变态、乱斗版本给奖励");
                // this.mask = new AbnormalRewardView();
                // target.addChild(this.mask);
                break;
            case 7:     // 第一场战斗结束后，引导穿装备
                cc.log("点击菜单");
                GuideSmallSteps = 9;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, function() {
                    //                    _this.continueStep(9, guideItem);
                }, true, WINSIZE.width / 2 - 120, WINSIZE.height / 2 - 30, LANSTR.GameGuide_caidan);
                target.addChild(this.mask);
                break;
            case 8:
                break;
            case 9:
                cc.log("引导领取成就：小樱魂魄");
                GuideSmallSteps = 13;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, function() {
                    //                    _this.continueStep(13, guideItem);
                }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_getReward);
                target.addChild(this.mask);
                break;
            case 10:
                break;
            case 11:
                cc.log("引导技能");
                GuideSmallSteps = 15;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, function() {
                    //                    _this.continueStep(15, guideItem);
                }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_upskill);
                target.addChild(this.mask);
                break;
            default:
                break;
        }
    },

    continueStep: function(value, guideItem) {
        if (this._bGuide || GameGuideStep >= 12)
            return;

        var target = cc.director.getRunningScene();

        if (guideItem == undefined)
            return;

        if (this.mask)
        {
            this.mask.removeFromParent();
            this.mask = null;
        }

        var index = value;
        var _this = this;
        var backFun = function(guideItem) {
            index += 1;
            _this.continueStep(index, guideItem);
        };

        switch (index)
        {
            case 0:
                cc.log("点击青铜宝箱");
                GuideSmallSteps = 1;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, null, true, 400, WINSIZE.height / 2, LANSTR.GameGuide_qinretiantang);
                break;
            case 1:
                cc.log("免费领取一个");
                GuideSmallSteps = 2;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 185, guideItem.width - 10, guideItem.height - 10, true, null, true, 700, WINSIZE.height / 2, LANSTR.GameGuide_freeget);
                break;
            case 2:
                cc.log("免费领取一个");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 185, guideItem.width - 10, guideItem.height - 10, true, null, true, 400, WINSIZE.height / 2 + 200, LANSTR.GameGuide_freeget);
                break;
            case 3:
                cc.log("点击第一关");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 40, true, null, true, 400, WINSIZE.height / 2 + 20, LANSTR.GameGuide_diyiguan);
                break;
            case 4:
                cc.log("点击开始");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, null, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_start);
                break;
            case 5:
                cc.log("点击伙伴出战1");
                GuideSmallSteps = 6;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, null, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_huobanchuzhan);
                break;
            case 6:
                cc.log("点击伙伴出战2");
                GuideSmallSteps = 7;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - guideItem.width * pivot.x + 135, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, null, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_huobanchuzhan);
                break;
            case 7:
                cc.log("点击伙伴出战3");
                GuideSmallSteps = 8;
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - guideItem.width * pivot.x + 265, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, null, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_huobanchuzhan);
                break;
            case 8:
                cc.log("点击出战");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, function() {
                    if (_this.mask)
                    {
                        _this.mask.removeFromParent();
                        _this.mask = null;
                    }
                }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_chuzhan);
                break;
            case 9:
                cc.log("点击伙伴按钮");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 40, pos.y - guideItem.height * pivot.y - 85, 75, 80, true, null, true, WINSIZE.width / 2 - 120, WINSIZE.height / 2 - 30, LANSTR.GameGuide_huobanbtn);
                break;
            case 10:
                cc.log("点击第一个伙伴");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - guideItem.width * pivot.x + 50, pos.y - guideItem.height * pivot.y + 350, 310, 110, true, null, true, WINSIZE.width / 2, WINSIZE.height / 2 - 30, LANSTR.GameGuide_firsthuoban);
                break;
            case 11:
                cc.log("点击第一个装备栏");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, null, true, 400, WINSIZE.height / 2, LANSTR.GameGuide_firstequip);
                break;
            case 12:
                cc.log("点击装备");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, function() {
                    if (_this.mask)
                    {
                        _this.mask.removeFromParent();
                        _this.mask = null;
                    }
                }, true, 400, WINSIZE.height / 2, LANSTR.GameGuide_equip);
                break;
            case 13:
                cc.log("点击成就按钮");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 40, pos.y - guideItem.height * pivot.y - 415, 75, 80, true, null, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_chengjiubtn);
                break;
            case 14:
                cc.log("领取奖励吧");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - guideItem.width * pivot.x + 60, pos.y - guideItem.height * pivot.y + 330, 640, 125, true, function() {
                    if (_this.mask)
                    {
                        _this.mask.removeFromParent();
                        _this.mask = null;
                    }
                    if (GameGuideStep == 9)
                    {
                        gameGuide.setGuideStep(10);
                    }
                }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_getjiangliba);
                break;
            case 15:
                cc.log("点击伙伴按钮。");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 40, pos.y - guideItem.height * pivot.y - 85, 75, 80, true, null, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_huoban02);
                break;
            case 16:
                cc.log("选择一个伙伴。");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(false, pos.x - guideItem.width * pivot.x + 50, pos.y - guideItem.height * pivot.y + 350, 310, 110, true, null, true, WINSIZE.width / 2, WINSIZE.height / 2 - 30, LANSTR.GameGuide_diyigehuoban);
                break;
            case 17:
                cc.log("点击技能按钮");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, function() {
                    backFun(guideItem);
                }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_skillbtn);
                break;
            case 18:
                cc.log("点击加号升级。");
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5 - 288, pos.y - guideItem.height * pivot.y + 428, 50, 50, true, function() {
                    // Ninja có kỹ năng thiên phú (Susanoo…) đẩy danh sách kỹ năng xuống: ô cố định này rơi vào
                    // icon thiên phú chứ không phải nút "+" của SkillItem ⇒ không bao giờ lên bước 12, hướng
                    // dẫn hiện lại mãi (user 155, Hagoromo). Chạm ô hướng dẫn là chốt xong hướng dẫn.
                    if (GameGuideStep == 11) {
                        _this.setGuideStep(12);
                        EventDispatcher.shared().dispatchEvent(EventConst.gameGuideStepComplete, [12]);
                    }
                    if (_this.mask)
                    {
                        _this.mask.removeFromParent();
                        _this.mask = null;
                    }
                }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_jiahaoshengji);
                break;
            default:
                break;
        }
        target.addChild(this.mask);
    },

    getGuideStep: function(func) {
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.GetLastGuide, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.GetLastGuide);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                var step = (gamePlayer && gamePlayer.level > 1) ? 12 : 0;
                GameGuideStep = step;
                if (func) func(step);
                return;
            }

            var step = (data && data.data && data.data.lastGuideId !== undefined) ? data.data.lastGuideId : null;
            if (step === null || step === undefined) {
                var local = cc.sys.localStorage.getItem("game_guide_step_" + Cache.currentPlayerId);
                step = local !== null ? parseInt(local) : ((gamePlayer && gamePlayer.level > 1) ? 12 : 0);
            }
            if (Cache.currentPlayerId) {
                cc.sys.localStorage.setItem("game_guide_step_" + Cache.currentPlayerId, step);
            }
            GameGuideStep = step;
            if (func)
                func(step);
        }, this);

        Netty.shared().sendPackage(SVRCMD.GetLastGuide, []);
    },

    setGuideStep: function(step) {
        var _this = this;
        GameGuideStep = step;
        if (Cache.currentPlayerId) {
            cc.sys.localStorage.setItem("game_guide_step_" + Cache.currentPlayerId, step);
        }
        EventDispatcher.shared().addListener(SVRCMD.SetLastGuide, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.SetLastGuide);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            cc.log("接收步骤：", step);
            GameGuideStep = step;
        }, this);

        cc.log("发送步骤：", step);
        Netty.shared().sendPackage(SVRCMD.SetLastGuide, [step]);
    },

    /**
     * 第一次引导 不参与引导步骤
     *
     */

    // 获取引导结果
    getGuideResult: function(key, func) {
        var _this = this;
        var localKey = "game_guide_var_" + key + "_" + Cache.currentPlayerId;
        EventDispatcher.shared().addListener(SVRCMD.Get, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.Get);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                var localVal = cc.sys.localStorage.getItem(localKey);
                var fallback = localVal !== null ? (parseInt(localVal) != 0) : ((gamePlayer && gamePlayer.level > 1) ? true : false);
                if (func) func(fallback);
                return;
            }

            var result = null;
            if (data && data.data && data.data.value !== undefined) {
                result = (data.data.value != 0);
            } else {
                var localVal = cc.sys.localStorage.getItem(localKey);
                if (localVal !== null && localVal !== undefined) {
                    result = (parseInt(localVal) != 0);
                } else {
                    result = (gamePlayer && gamePlayer.level > 1) ? true : false;
                }
            }

            if (Cache.currentPlayerId) {
                cc.sys.localStorage.setItem(localKey, result ? 1 : 0);
            }

            if (func)
                func(result);
        }, this);

        Netty.shared().sendPackage(SVRCMD.Get, [key]);
    },

    // 设置引导结果
    setGuideResult: function(key, value) {
        var _this = this;
        var localKey = "game_guide_var_" + key + "_" + Cache.currentPlayerId;
        if (Cache.currentPlayerId) {
            cc.sys.localStorage.setItem(localKey, value);
        }
        EventDispatcher.shared().addListener(SVRCMD.Set, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.Set);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
        }, this);

        Netty.shared().sendPackage(SVRCMD.Set, [key, value]);
    },

    // 第一次有任何一个英雄魂魄凑满时，引导召唤英雄
    onGuideCallHero: function(num, guideItem) {

        if (this._bGuide)
            return;
        if (guideItem == undefined)
            return;

        var target = cc.director.getRunningScene();

        if (this.mask)
        {
            this.mask.removeFromParent();
            this.mask = null;
        }

        var _this = this;
        var backFun = function(guideItem) {
            num += 1;
            _this.onGuideCallHero(num, guideItem);
        };

        //        var mask = null;
        switch (num)
        {
            case 0:
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 5, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, function() {
                    backFun(guideItem);
                }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_callhero01);
                break;
            case 1:
                var pivot = guideItem.getAnchorPoint();
                var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
                this.mask = new MaskLayer(true, pos.x - guideItem.width * pivot.x + 40, pos.y - guideItem.height * pivot.y - 85, 75, 80, true, function() {
                    backFun(guideItem);
                }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_callhero02);
                break;
            case 2:
                this.mask = new MaskLayer(false, WINSIZE.width / 2 - 390, 400, 310, 110, true, function() {
                    if (_this.mask)
                    {
                        _this.mask.removeFromParent();
                        _this.mask = null;
                    }
                }, true, WINSIZE.width / 2, WINSIZE.height / 2 - 30, LANSTR.GameGuide_callhero03);
                break;
            default:
                break;
        }
        target.addChild(this.mask);
    },

    // 队伍成员大于等于4个时，进入关卡前引导添加忍者到作战队伍中
    onGuideToEmbattle: function(i, guideItem) {
        if (this._bGuide || GameGuideStep >= 12 || (gamePlayer && gamePlayer.level > 1))
            return;
        if (guideItem == undefined)
            return;

        // 先 xoá mask trước đó: mask cũ còn trên màn thì không ai xoá nữa (this.mask bị ghi đè) và
        // nó nuốt mọi click ngoài cửa sổ của nó ⇒ hai mask chặn lẫn nhau (xem #105).
        this.deleteMaskLayer();

        var _this = this;
        var pivot = guideItem.getAnchorPoint();
        var pos = guideItem.convertToWorldSpaceAR(cc.p(0, 0));
        var target = cc.director.getRunningScene();
        this.mask = new MaskLayer(false, pos.x - guideItem.width * pivot.x + 5 + i * 130, pos.y - guideItem.height * pivot.y + 5, guideItem.width - 10, guideItem.height - 10, true, function() {
            if (_this.mask)
            {
                _this.mask.removeFromParent();
                _this.mask = null;
            }
        }, true, WINSIZE.width / 2, WINSIZE.height / 2, LANSTR.GameGuide_toembattle);
        target.addChild(_this.mask);
    },

    // 战队升到10级后，解锁竞技场，引导点击竞技场
    onGuideToPk: function() {

        if (this._bGuide)
            return;

        var target = cc.director.getRunningScene();
        var mask = new MaskLayer(true, 0, 0, WINSIZE.width, WINSIZE.height, false, function() {
            if (mask)
            {
                mask.removeFromParent();
                mask = null;
            }
        }, true, 300, WINSIZE.height / 2 + 200, LANSTR.GameGuide_topk);
        target.addChild(mask, 40);
    },

    // 开放主线任务精英模式
    onGuideToElite: function() {
        if (this._bGuide)
            return;
        var target = cc.director.getRunningScene();
        var mask = new MaskLayer(true, 0, 0, WINSIZE.width, WINSIZE.height, false, function() {
            if (mask)
            {
                mask.removeFromParent();
                mask = null;
            }
        }, true, 300, WINSIZE.height / 2 + 200, LANSTR.GameGuide_toElite);
        target.addChild(mask, 40);
    },

    // 开放主线任务英雄模式和竞技场
    onGuideToHero: function() {
        if (this._bGuide)
            return;
        var target = cc.director.getRunningScene();
        var mask = new MaskLayer(true, 0, 0, WINSIZE.width, WINSIZE.height, false, function() {
            if (mask)
            {
                mask.removeFromParent();
                mask = null;
            }
        }, true, 300, WINSIZE.height / 2 + 200, LANSTR.GameGuide_toHero);
        target.addChild(mask, 40);
    },

    // 开放狩猎森林
    onGuideToForest: function() {
        if (this._bGuide)
            return;
        var target = cc.director.getRunningScene();
        var mask = new MaskLayer(true, 0, 0, WINSIZE.width, WINSIZE.height, false, function() {
            if (mask)
            {
                mask.removeFromParent();
                mask = null;
            }
        }, true, 300, WINSIZE.height / 2 + 200, LANSTR.GameGuide_toforest);
        target.addChild(mask, 40);
    },

    // 开放友情系统和神秘商人系统
    onGuideToFriendship: function() {
        if (this._bGuide)
            return;
        var target = cc.director.getRunningScene();
        var mask = new MaskLayer(true, 0, 0, WINSIZE.width, WINSIZE.height, false, function() {
            if (mask)
            {
                mask.removeFromParent();
                mask = null;
            }
            //        }, true, 300, WINSIZE.height/2 + 200, "友情系统已开放。\n神秘商人系统已开放。")
        }, true, 300, WINSIZE.height / 2 + 200, LANSTR.GameGuide_tofriendship);
        target.addChild(mask, 40);
    },

    // 开放尾兽系统
    onGuideToMonster: function() {
        if (this._bGuide)
            return;
        var target = cc.director.getRunningScene();
        var mask = new MaskLayer(true, 0, 0, WINSIZE.width, WINSIZE.height, false, function() {
            if (mask)
            {
                mask.removeFromParent();
                mask = null;
            }
        }, true, 300, WINSIZE.height / 2 + 200, LANSTR.GameGuide_tomonster);
        target.addChild(mask, 40);
    },

    // 开放忍者试炼
    onGuideToTrials: function() {
        if (this._bGuide)
            return;
        var target = cc.director.getRunningScene();
        var mask = new MaskLayer(true, 0, 0, WINSIZE.width, WINSIZE.height, false, function() {
            if (mask)
            {
                mask.removeFromParent();
                mask = null;
            }
        }, true, 300, WINSIZE.height / 2 + 200, LANSTR.GameGuide_totrials);
        target.addChild(mask, 40);
    },

    // 开放忍界争霸和六道商人系统
    onGuideToNinjaFight: function() {
        if (this._bGuide)
            return;
        var target = cc.director.getRunningScene();
        var mask = new MaskLayer(true, 0, 0, WINSIZE.width, WINSIZE.height, false, function() {
            if (mask)
            {
                mask.removeFromParent();
                mask = null;
            }
        }, true, 300, WINSIZE.height / 2 + 200, LANSTR.GameGuide_toninjafight);
        target.addChild(mask, 40);
    },

    reset: function() {
        this.mask = null;
    }
});



GameGuide.create = function() {
    var guide = new GameGuide();
    return guide;
};

var gameGuide = GameGuide.create();
