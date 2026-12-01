/**
 * Created by Administrator on 2014/6/16.
 *
 * "战斗结束"界面
 */

/**
 * "Ải tiếp" + "Auto ải" (chỉ cốt truyện thường/tinh anh/anh hùng — cùng dải id với Map.js: 50011..52999).
 * Trạng thái chỉ sống trong phiên (biến toàn cục, không lưu).
 *   auto  : Auto ải đang BẬT.   run : cờ "vào ải kế ngay" cho FightGoView.   start : cờ "bấm Chiến luôn" cho FightEmbattleView.
 * Mọi đường dừng gọi NextStage.fail(): thua, hết thể lực, hết lượt ngày, lỗi server, ải khoá/hết ải, tạm dừng/thoát.
 */
var NextStage = {
    auto : false,
    run : false,
    start : false,
    fail : function (msg) {
        var was = this.auto || this.run || this.start;
        this.auto = false; this.run = false; this.start = false; this.keepAutoSkill = false;
        if (was && msg) NumUnit.prompts(msg);
    },
    // Trả {id, why}: id = ải kế tiếp có thể vào, hoặc null + lý do ("none" | "locked" | "level" | "mode").
    // Khoá theo đúng MapMain.touchEvent: status NOTOPEN/DIFFICULT = khoá, lv_limit > team_lv = khoá.
    find : function (id) {
        var arr = null;
        if (id > 50010 && id < 51000) arr = gameMap.mapAllCommonArr;
        else if (id >= 51000 && id < 52000) arr = gameMap.mapAllEliteArr;
        else if (id >= 52000 && id < 53000) arr = gameMap.mapAllHellArr;
        if (!arr) return {id: null, why: "mode"};
        for (var i = 0; i < arr.length; i++) {
            if (arr[i].id == id) {
                var nx = arr[i + 1];
                if (!nx) return {id: null, why: "none"};
                if (nx.status == gameMap.NOTOPEN_STATUS || nx.status == gameMap.DIFFICULT_STATUS) return {id: null, why: "locked"};
                if (nx.config.lv_limit > gamePlayer.team_lv) return {id: null, why: "level"};
                return {id: nx.id, why: ""};
            }
        }
        return {id: null, why: "none"};
    }
};

var FightEndView = BaseLayer.extend({

    _size : null,
    _isFirst3Star : false,
    _func : null,
    _shadowFightCount : null,       // 影之竞技场剩余战斗场次

    battlestar:1,
    gold:0,
    heroexp:0,
    bm:null,
    _setAttackGroup : null,
    costsp:0,
    drops:null,
    group:null,
    chapter_id:null,
    goldNum : 0,
    goldTxt : null,
    _index : null,
    _indexItem : null,

    _effect_light:null,
    _effect_star:null,

    ctor : function (first3star, func, shadowFightCount) {
        this._super();

        this._isFirst3Star = first3star; // false || undefine
        this._func = func;
        this._shadowFightCount = shadowFightCount;
        this._size = cc.director.getWinSize();
    },

    setStar:function(st){
        this.battlestar = st;
    },
    setGold:function(g){
        this.gold = g;
    },
    setHeroExp:function(exp){
        this.heroexp = exp;
    },
    setBm : function(bm) {
        this.bm = bm;
    },
    setAttackGroup:function(setAttackGroup){
        this._setAttackGroup = setAttackGroup;
    },
    setCostSp:function(sp){
        this.costsp = sp;
    },
    setDrop:function(drop){
        this.drops = drop;
    },

    setGroup:function(g){
        this.group = g;
    },
    setChapterId:function(chapter_id){
        this.chapter_id = chapter_id;
    },

    refreshView:function(result){
        // 记录此时关卡id
        mapMainChapterId = this.chapter_id;

        if(result == Cache.WIN_STAR || result == Cache.WIN_WORD){
            this.init_win(result);
        } else if(result == Cache.FAIl) {
            this.init_fail();
        }
    },

    // 挑战失败
    init_fail : function () {
        NextStage.fail();

        var title_fail = NumUnit.initImage(this._size.width/2 - 50, this._size.height - 130, FightEndRes.title_failed, this, 1);
        title_fail.scale = 0;

        var scaleto = cc.scaleTo(0.2, 1);
        scaleto.easing(cc.easeBackOut());
        var delay1 = cc.delayTime(0.2);
        var delay2 = cc.delayTime(0.4);
        var callfun1 = cc.callFunc(function() {
            this._effect_light = NumUnit.onEffectforever(this, this._size.width/2-50, this._size.height - 130, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");
        }, this);
        var callfun2 = cc.callFunc(function() {
            var skill_up_img = NumUnit.initImage(title_fail.x - 200, this._size.height/2 - 100, FightEndRes.fight_failed_skilllevelup, this);
            var level_up_img = NumUnit.initImage(title_fail.x + 200, skill_up_img.y, FightEndRes.fight_failed_levelup, this);

            var data_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onDataView, this);
            data_btn.setPosition(title_fail.x + title_fail.width/2 + 100, title_fail.y - title_fail.height/2 + 50);
            NumUnit.initLabelYellow(data_btn.width/2, data_btn.height/2, data_btn, 30, LANSTR.FightEndView_shuju);

            var exit_btn = new cc.MenuItemImage(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onClose, this);
            exit_btn.setPosition(this._size.width/2 + 410, 150);

            var menu = cc.Menu.create(data_btn, exit_btn);
            menu.setPosition(0, 0);
            this.addChild(menu);
        }, this);

        title_fail.runAction(cc.sequence(scaleto, delay1, callfun1, delay2, callfun2));
    },

    // 胜利
    init_win : function (result) {
        var callfun1 = cc.callFunc(function() {
            this._effect_light = NumUnit.onEffectforever(this, this._size.width/2-120, this._size.height - 120, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");
        }, this);

        var callfun2 = cc.callFunc(function() {
            var barImg = NumUnit.initImage(this._size.width/2 - 120, this._size.height - 220, FightEndRes.fight_bar, this, 0);
            var levelImg = NumUnit.initImage(barImg.x - 250, barImg.y - 20, FightEndRes.lv, this, 1);
            var levelTxt = NumUnit.initLabel(barImg.x - 220, levelImg.y, null, 30, gamePlayer.team_lv, cc.color.YELLOW, null, 0, 0, 0);
            this.addChild(levelTxt, 1);
            var expImg = NumUnit.initImage(barImg.x - 100, levelImg.y , FightEndRes.EXP, this, 1);
            var expTxt = NumUnit.initLabel(expImg.x + 40, levelImg.y, null, 30, "+"+this.costsp, cc.color.YELLOW, null, 0, 0, 0);
            this.addChild(expTxt, 1);
            var goldImg = NumUnit.initImage(barImg.x + 50, levelImg.y , UiRes.icon_gold, this, 1);
            this.goldTxt = NumUnit.initLabel(goldImg.x + 40, levelImg.y, null, 30, "+0", cc.color.YELLOW, null, 0, 0, 0);
            this.addChild(this.goldTxt, 1);
            if(this._isFirst3Star && this.chapter_id < 55000) {
                NumUnit.initLabel(this.goldTxt.x + 85, this.goldTxt.y, this, 30, "×3", cc.color.YELLOW, null,0,0,0);
                NumUnit.initLabel(this._size.width/2-120, this._size.height-195, this, 30, LANSTR.FightEndView_first3star, cc.color.YELLOW);
            }

            var data_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onDataView, this);
            data_btn.setPosition(barImg.x + 295, levelImg.y);
            NumUnit.initLabelYellow(data_btn.width/2, data_btn.height/2, data_btn, 30, LANSTR.FightEndView_shuju);
            var data_menu = cc.Menu.create(data_btn);
            data_menu.setPosition(0, 0);
            this.addChild(data_menu, 1);

            // 玩家队伍列表
            this._index = 0;
            this.showHero();

            // 掉落物品列表
            if(this.drops != null) {
                var obj = {};
                for(var i = 0; i < this.drops.length; i++)
                {
                    if(obj[this.drops[i].item_id]){
                        obj[this.drops[i].item_id].amount += this.drops[i].amount;
                    } else {
                        obj[this.drops[i].item_id] = this.drops[i];
                    }
                }

                var arr = [];
                for(var k in obj) {
                    arr.push(k);
                }
                this._indexItem = 0;
                var _this = this;
                this.scheduleOnce(function() {
                    _this.showItem(obj, arr);
                }, 1.0);
            }

            if(result != Cache.WIN_WORD) {
                var again_btn = new cc.MenuItemImage(UiRes.button_replay_up, UiRes.button_replay_down, this.onAgain, this);
                again_btn.setPosition(this._size.width - 150, 420);
                var again_menu = cc.Menu.create(again_btn);
                again_menu.setPosition(0, 0);
                this.addChild(again_menu);

                // 更新关卡信息
                EventDispatcher.shared().dispatchEvent(EventConst.updateChapterInfor, [this.chapter_id, this.battlestar]);
            }

            if(result == Cache.WIN_STAR && this.chapter_id) {
                this.initNextStage();   // sau updateChapterInfor để trạng thái ải kế đã cập nhật
            }

            var exit_btn = new cc.MenuItemImage(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onClose, this);
            exit_btn.setPosition(this._size.width - 150, 150);
            var exit_menu = cc.Menu.create(exit_btn);
            exit_menu.setPosition(0, 0);
            this.addChild(exit_menu);

            // 定时器
            var time = 14 / this.gold;
            if(time <= 0.016)
                time = 0.016;
            this.schedule(this.onCountdown, time);

        }, this);


        if(result == Cache.WIN_WORD){
            var title_win = NumUnit.initImage(this._size.width/2 - 120, this._size.height - 120, FightEndRes.title_win, this, 1);
            title_win.scale = 0;

            var scaleto = cc.scaleTo(0.2, 1);
            scaleto.easing(cc.easeBackOut());
            var delay1 = cc.delayTime(0.2);
            var delay2 = cc.delayTime(0.4);
            title_win.runAction(cc.sequence(scaleto, delay1, callfun1, delay2, callfun2));

        } else {
            this._effect_star = DragonBonesNode.create("skeleton_fight_end_" + this.battlestar, "texture_fight_end_" + this.battlestar, "effect_fight_end_" + this.battlestar);
            if(this._effect_star) {
                this._effect_star.setPosition(this._size.width/2-120, this._size.height-120);
                this.addChild(this._effect_star, 1);

                this._effect_star.gotoAndPlay("effect", -1,-1,1);
                juggler.add(this._effect_star);
            }

            var delay3 = cc.delayTime(0.8);
            var delay4 = cc.delayTime(0.4);
            this.runAction(cc.sequence(delay3, callfun1, delay4, callfun2));
        }
    },

    // ---- Ải tiếp / Auto ải ----
    initNextStage : function () {
        // Đang hướng dẫn tân thủ (GameGuide.js:164: GameGuideStep >= 12 = xong) ⇒ KHÔNG có "Ải tiếp"/"Auto ải":
        // hướng dẫn cần người chơi về làng sau ải 50011/50013/50022 (onExit đặt bước 7/9/11: trang bị, kỹ năng);
        // Auto nhảy ải làm lệch bước ⇒ iOS toast "Có lỗi khi hiển thị dữ liệu" ở màn Ninja (người dùng 12/11).
        if (typeof GameGuideStep === "undefined" || GameGuideStep < 12) {
            NextStage.auto = false; NextStage.run = false;
            // Báo người chơi vì sao chưa có nút (người dùng 12/11) — cùng chỗ/kiểu chữ với _autoTip bên dưới.
            var tip = NumUnit.initLabel(this._size.width - 245, this._size.height - 120, this, 22, "Hoàn thành hướng dẫn tân thủ\nđể mở Ải tiếp / Auto ải", cc.color.YELLOW, null, 0, 0);
            tip.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
            return;
        }
        var nx = NextStage.find(this.chapter_id);
        this._nextId = nx.id;
        var W = this._size.width, y = this._size.height - 120;     // dải trống phía trên nút chơi lại, dưới thanh tiền tệ
        var self = this;
        var mk = function (x, text, cb) {
            var b = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, cb, self);
            b.setPosition(x, y);
            b._lbl = NumUnit.initLabelYellow(b.width / 2, b.height / 2, b, 24, text);
            return b;
        };
        this._nextBtn = mk(W - 150, "Ải tiếp", this.onNextStage);
        this._autoBtn = mk(W - 345, "", this.onToggleAuto);
        var menu = cc.Menu.create(this._nextBtn, this._autoBtn);
        menu.setPosition(0, 0);
        this.addChild(menu, 2);
        this._autoTip = NumUnit.initLabel(W - 345, y - 48, this, 22, "", cc.color.YELLOW, null, 0, 0, 0);
        if (!this._nextId) NextStage.auto = false;      // hết ải / khoá: Auto tự tắt
        this._nextBtn.setColor(this._nextId ? cc.color(255, 255, 255) : cc.color(120, 120, 120));
        this.refreshAuto();
        if (NextStage.auto && this._nextId) {
            this._autoLeft = 1.5;
            this.schedule(this.onAutoTick, 0.1);
        }
    },

    refreshAuto : function () {
        if (!this._autoBtn) return;
        var on = NextStage.auto && !!this._nextId;
        this._autoBtn._lbl.setString(on ? "Auto ải: BẬT" : "Auto ải: TẮT");
        this._autoBtn.setColor(on ? cc.color(255, 255, 255) : cc.color(120, 120, 120));
        if (!on) this._autoTip.setString("");
    },

    onAutoTick : function (dt) {
        if (!NextStage.auto) { this.unschedule(this.onAutoTick); return; }
        this._autoLeft -= dt;
        if (this._autoLeft <= 0) {
            this.unschedule(this.onAutoTick);
            this._autoTip.setString("");
            this.goNextStage();
            return;
        }
        this._autoTip.setString("Vào ải sau " + Math.max(0, this._autoLeft).toFixed(1) + "s");
    },

    onToggleAuto : function () {
        if (!this._nextId) {
            NextStage.auto = false;
            this.refreshAuto();
            NumUnit.prompts(this._nextWhy());
            return;
        }
        NextStage.auto = !NextStage.auto;
        this.unschedule(this.onAutoTick);
        this.refreshAuto();
        if (NextStage.auto) {
            this._autoLeft = 1.5;
            this.schedule(this.onAutoTick, 0.1);
        }
    },

    _nextWhy : function () {
        var w = NextStage.find(this.chapter_id).why;
        if (w == "none") return "Đây là ải cuối của chế độ này";
        if (w == "level") return "Chưa đủ cấp để vào ải tiếp";
        return "Ải tiếp chưa mở";
    },

    onNextStage : function () {
        if (!this._nextId) {
            NumUnit.prompts(this._nextWhy());
            return;
        }
        this.unschedule(this.onAutoTick);
        this.goNextStage();
    },

    // Dọn y như onExit (juggler + schedule) và TRẢ TỐC ĐỘ ĐỒNG HỒ VỀ 1 trước khi rời cảnh trận.
    // LỖI 2 (J149): cc.director.getScheduler() là đồng hồ CHUNG của director; BattleManager.setSpeed(3)
    // (BattleManager.js:107-115) chỉ được đặt lại ở nút tốc độ trong FightScene (FightScene.js:440-448),
    // nên rời trận bằng "Ải tiếp"/"Auto ải" để nguyên timeScale=3 ⇒ Loading/MainScene/cảnh kế chạy x3
    // (hẹn giờ + animation chồng nhau) ⇒ native iOS văng ở lần chuyển cảnh thứ 2.
    // KHÔNG dùng setSpeed(1): setSpeed ghi đè cả BATTLE_SPEED (BattleManager.js:108-109) là lựa chọn
    // người chơi; resetActionSpeed(1) chỉ đụng timeScale. FightScene.js:405-407 tự áp lại BATTLE_SPEED
    // khi trận mới bắt đầu ⇒ lựa chọn x3 vẫn được nhớ đúng như game vốn làm.
    _cleanupFight : function () {
        if (this._effect_light) { juggler.remove(this._effect_light); this._effect_light = null; }
        if (this._effect_star) { juggler.remove(this._effect_star); this._effect_star = null; }
        this.unschedule(this.onCountdown);
        this.unschedule(this.onAutoTick);
        if (typeof BattleManager !== "undefined" && BattleManager.shared)
            BattleManager.shared().resetActionSpeed(1);
    },

    // Chuyển cảnh HOÃN sang khung kế: goNextStage được gọi từ schedule của CHÍNH node sắp bị huỷ
    // (onAutoTick) — runScene/Loading.loadRes trong callback schedule của node thuộc cảnh sắp huỷ làm
    // native iOS văng. setTimeout không gắn node nào nên an toàn (chỉ dùng biến toàn cục).
    _leaveTo : function (res, mkScene) {
        this._cleanupFight();
        setTimeout(function () {
            Loading.loadRes(res, function () {
                cc.director.runScene(mkScene());
            });
        }, 0);
    },

    // Vào ải kế bằng đúng đường của "Chơi lại": MainScene → FightGoView(ải kế) → onNext → FightEmbattleView (đội đã chọn trong gameArmy.common_str) → BeforeFight.
    goNextStage : function () {
        // Giữ "Auto tung skill" của trận này sang trận kế (BattleAI bị huỷ khi rời FightScene, FightScene.js:1874).
        try { NextStage.keepAutoSkill = !!BattleManager.shared().ai.isAutoFightOpen(); } catch (e) { NextStage.keepAutoSkill = false; }
        NextStage.run = true;
        mapMainChapterId = this._nextId;
        mapMainIsAgain = true;
        this._leaveTo(res_main, function () { return new MainScene(); });
    },

    onCountdown : function () {
        this.goldNum += Math.max(7, Math.ceil(this.gold / 60));   // J462: quà lớn (30k) đếm +7/khung mất ~70 s
        if(this.goldNum >= this.gold)
        {
            this.unschedule(this.onCountdown);
            this.goldNum = this.gold;
        }

        this.goldTxt.setString("+"+this.goldNum);
    },

    showHero : function () {
        var _this = this;
        var backFun = function(){
            if(this._index >= _this.group.length)
                return;
            _this.scheduleOnce(function() {
                _this.showHero();
            }, 0.2);
        };

        if(this._index < this.group.length && !this.group[this._index].calledUnit)
        {
            var heroItem = new FightEndHeroItem(this.group[this._index], this.heroexp, this.group);
            heroItem.x = this._size.width/2 - 120 - 240 + this._index*135;
            heroItem.y = this._size.height - 220 - 130;
            this.addChild(heroItem, 0);

            this._index += 1;
            backFun();
        }
    },

    showItem : function(obj, arr) {
        var _this = this;
        var backFun = function() {
            if(_this._indexItem >= arr.length)
                return;
            _this.scheduleOnce(function(){
                _this.showItem(obj, arr);
            }, 0.2);
        };

        if(this._indexItem < arr.length)
        {
            var index = arr[this._indexItem];
            var dropItem = new FightEndDropBoxItem(obj[index]);
            dropItem.x = this._size.width/2 - 120 - 250 + this._indexItem*105;
            dropItem.y = this._size.height - 220 - 330;
            this.addChild(dropItem, 1);

            this._indexItem += 1;
            backFun();
        }
    },

    // 输出数据界面
    onDataView : function() {
        this.unschedule(this.onAutoTick);
        NextStage.auto = false; this.refreshAuto();
        var layer = new FightEndDataView(this.bm);
        this.addChild(layer, 10);
    },

    onAgain : function () {
        NextStage.fail();
        mapMainIsAgain = true;
        this._leaveTo(res_main, function () { return new MainScene(); });
    },

    onClose:function() {
        NextStage.fail();
        // 影之竞技场 若还有下一场战斗录像 则返回
        if(this._func && this._shadowFightCount > 0) {
            this._func();
            return;
        }

        if(MAINSCENE.currentViewStatus == MAINSCENE.WAR_VIEW) {
            this._leaveTo(res_war, function () { return new UnionWarScene(); });
            return;
        }

        if(MAINSCENE.currentViewStatus == MAINSCENE.CROSS_WAR_VIEW) {
            this._leaveTo(res_war, function () { return new CrossUnionWarScene(); });
            return;
        }


        this._leaveTo(res_main, function () { return new MainScene(); });
    },

    onExit : function () {
        // 设置引导步骤数
        if(this.chapter_id == 50011 && (GameGuideStep == 5 || GameGuideStep == 6)) {
            gameGuide.setGuideStep(7);
        } else if(this.chapter_id == 50013 && GameGuideStep == 8) {
            gameGuide.setGuideStep(9);
        } else if(this.chapter_id == 50022 && GameGuideStep == 10) {
            gameGuide.setGuideStep(11);
        }

        this._cleanupFight();
        this._super();
    }
});