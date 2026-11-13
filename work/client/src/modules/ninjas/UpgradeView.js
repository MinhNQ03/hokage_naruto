/**
 * Created by Administrator on 2014/5/19.
 *
 * "伙伴升级"界面
 **/
var UpgradeView = BaseLayer.extend({

    _hero:null,
    _last_level:0,  // 吃经验前等级
    _last_exp:0,    // 吃经验前经验
    _isExpAdd:false,// 加经验中
    _select_id:0,   // 当前选中经验书ID
    _old_level:0,   // 初始等级
    _old_exp:0,     // 初始经验
    _percent:0,     // 最终经验
    _per:0,         // 当前经验

    _bg:null,
    _expTop:null,
    _expBottom:null,
    _levelTxt:null,
    _hpTxt:null,
    _atkTxt:null,
    _defTxt:null,
    _mpAtkTxt:null,
    _mpDefTxt:null,
    _txtExpMax:null,  // 经验已满文本
    armatureHero:null,
    _selectItem:null,
    _longTouch:false,   // 长按经验书
    _isLonging:false,   // 正在长按
    _longTime:0.1,      // 长按间隔时间

    _effect_exp:null,       // 经验书effect
    _effect_hero_exp:null,  // 人物吃经验书effect
    _effect_hero_lv:null,   // 人物升级effect

    expBookNum:null,  // 经验书数量
    expBookBtn:null,  // 经验书按钮
    useBookId:0,      // 使用经验书ID
    useBookNum:0,     // 使用经验书数量

    ctor:function(hero) {
        this._super();
        this.bgTouch = true;
        this._hero = hero;
        this._last_level = this._old_level = hero.level;
        this._last_exp = this._old_exp = hero.exp;
        this.useOneLevelUpdate = false

        this.expBookNum = [];
        this.expBookBtn = [];

        this.init();
    },

    init:function () {

        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.ninjia_baseboard, this);

        // 经验条
        this._expBottom = NumUnit.initImage(bg.width / 2 - 20, 185, resPlist.ninja_exp_floor, bg);

        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(resPlist.ninja_exp));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = this._expBottom.x + 2;
        this._expTop.y = this._expBottom.y - 7;
        this._expTop.midPoint = cc.p(0, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this._expTop.setPercentage(this._hero.exp / this._hero.maxExp * 100);
        bg.addChild(this._expTop, 1);

        this._levelTxt = NumUnit.initLabel(this._expBottom.x - 140, this._expBottom.y - 10, bg, 24, this._hero.level, gameColor.orange);
        this._txtExpMax = NumUnit.initLabel(this._expBottom.x, this._expBottom.y-8, bg, 22, LANSTR.UpgradeView_expfull, cc.color.RED);
        if(this._hero.level < gamePlayer.team_lv || this._hero.exp < this._hero.maxExp) {
            this._txtExpMax.visible = false;
        }
        this._levelTxt.setLocalZOrder(2);
        this._txtExpMax.setLocalZOrder(2);

        // 伙伴属性
        //var icon_hp = NumUnit.initImage(100, 250, resPlist.icon_hp, bg);
        var icon_hp = NumUnit.initLabel(60, 250, bg, Cache.languageConfig.UpgradeView_atk, LANSTR.UpgradeView_hp, gameColor.gold);
        var floor_hp = NumUnit.initImage(icon_hp.x + 57, icon_hp.y, resPlist.atk_floor, bg);
        //var icon_atk = NumUnit.initImage(icon_hp.x + 120, 270, resPlist.icon_atk, bg);
        var icon_atk = NumUnit.initLabel(icon_hp.x + 130, 270, bg, Cache.languageConfig.UpgradeView_atk, LANSTR.UpgradeView_atk, gameColor.gold);
        var floor_atk = NumUnit.initImage(icon_atk.x + 75, icon_atk.y, resPlist.atk_floor, bg);
        //var icon_def = NumUnit.initImage(icon_atk.x + 120, icon_atk.y, resPlist.icon_def, bg);
        var icon_def = NumUnit.initLabel(icon_atk.x + 150, icon_atk.y, bg, Cache.languageConfig.UpgradeView_atk, LANSTR.UpgradeView_def, gameColor.gold);
        var floor_def = NumUnit.initImage(icon_def.x + 75, icon_atk.y, resPlist.atk_floor, bg);
        //var icon_mp_atk = NumUnit.initImage(icon_atk.x, icon_atk.y - 40, resPlist.icon_atk, bg);
        var icon_mp_atk = NumUnit.initLabel(icon_atk.x, icon_atk.y - 40, bg, Cache.languageConfig.UpgradeView_atk, LANSTR.UpgradeView_mp_atk, gameColor.gold);
        var floor_mp_atk = NumUnit.initImage(icon_mp_atk.x + 75, icon_mp_atk.y, resPlist.atk_floor, bg);
        //var icon_mp_def = NumUnit.initImage(icon_def.x, icon_def.y - 40, resPlist.icon_def, bg);
        var icon_mp_def = NumUnit.initLabel(icon_def.x, icon_def.y - 40, bg, Cache.languageConfig.UpgradeView_atk, LANSTR.UpgradeView_mp_def, gameColor.gold);
        var floor_mp_def = NumUnit.initImage(icon_mp_def.x + 75, icon_mp_def.y, resPlist.atk_floor, bg);
        this._hpTxt = NumUnit.initLabel(floor_hp.width/2, floor_hp.height/2, floor_hp, 22, this._hero.quality.hp + this._hero.quality.hp_inc * (this._hero.level-1));
        this._atkTxt = NumUnit.initLabel(floor_atk.width/2, floor_atk.height/2, floor_atk, 22, this._hero.quality.atk + this._hero.quality.atk_inc * (this._hero.level-1));
        this._defTxt = NumUnit.initLabel(floor_def.width/2, floor_def.height/2, floor_def, 22, this._hero.quality.def + this._hero.quality.def_inc * (this._hero.level-1));
        this._mpAtkTxt = NumUnit.initLabel(floor_mp_atk.width/2, floor_mp_atk.height/2, floor_mp_atk, 22, this._hero.quality.mp + this._hero.quality.mp_inc * (this._hero.level-1));
        this._mpDefTxt = NumUnit.initLabel(floor_mp_def.width/2, floor_mp_def.height/2, floor_mp_def, 22, this._hero.quality.mpdef + this._hero.quality.mpdef_inc * (this._hero.level-1));

        // 姓名
        var name_floor = NumUnit.initImage(bg.width / 2 - 40, 330, resPlist.ninja_name, bg);
        NumUnit.initLabel(name_floor.width / 2, name_floor.height / 2, name_floor, 24, this._hero.config.name);
        NumUnit.initImage(name_floor.x - 90, name_floor.y, "#hero_type_" + this._hero.config.hero_type + ".png", bg, 1);
        NumUnit.initImage(bg.width / 2 + 100, name_floor.y, "#ninja_level_" + this._hero.quality.quality + ".png", bg, 1);

        // 忍者动画
        var _this = this;
        var icon_id = Hero.getHeroAwakenIconId(this._hero);

        this.armatureHero = DragonBonesNode.create("skeleton_"+ icon_id, "texture_"+ icon_id, "character_"+ icon_id);
        if(this.armatureHero) {
            this.armatureHero.setPosition(bg.width/2, 380);
            bg.addChild(this.armatureHero);
            this.armatureHero.gotoAndPlay("wait");
            juggler.add(this.armatureHero);

            // 忍者动作还原
            var animationEnd = function (event) {
                if(event.getMovementID() != 'wait'){
                    _this.armatureHero.gotoAndPlay("wait");
                }
            };

            if(cc.sys.isNative) {
                var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
                _this.armatureHero.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, _this.armatureHero);
            }else{
                _this.armatureHero.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
            }

            var onTouch = cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: true, // true 只会触发一个
                onTouchBegan: function (touch, event) {
                    var target = event.getCurrentTarget();

                    var locationInNode = target.convertToNodeSpace(touch.getLocation());
                    var rect = cc.rect(-50, 0, 100, 170);  // w:100 h:170

                    if (cc.rectContainsPoint(rect, locationInNode)) {
                        return true;
                    }
                    return false;
                },
                onTouchEnded: function (touch, event) {
                    var inx = Math.floor(Math.random()*6);
                    _this.armatureHero.gotoAndPlay(Hero.ACTION_NAME[inx]);
                }
            });

            cc.eventManager.addListener(onTouch, _this.armatureHero);
        }

        // 各种经验书按钮
        var i = 0;
        for(var id in Config.expItem) {
            this.addExpBtn(Config.expItem[id], i);
            i++;
        }


        var onceUpgradeBtn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.OneceupgradeLevel, this);
        onceUpgradeBtn.setPosition(425, 70);
        NumUnit.initLabelBlue(onceUpgradeBtn.width / 2, onceUpgradeBtn.height / 2, onceUpgradeBtn, 20, LANSTR.OneceUpdate);

        this.menu = cc.Menu.create(onceUpgradeBtn);
        this.menu.setPosition(0, 0);
        this._bg.addChild(this.menu, 1);


        NumUnit.initLabel(bg.width/2 - 30, 140, bg, 22, LANSTR.UpgradeView_addexp);

        // 关闭按钮
        NumUnit.initBtnClose(bg.width - 20, bg.height - 20, bg, this.onClose, 1, this);

        var useExpItem = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true, // true 只会触发一个
            onTouchBegan: function (touch, event) {
                // Mỗi ô sách là một nút riêng: id sách lấy từ chính node vừa chạm (addExpBtn gắn
                // img_exp.tag = data.id). Trước đây chỉ ô sách ĐẦU có listener và vùng bấm tính theo
                // offset (index-1)*120 nên bấm ô sách thứ 2/3 không có gì xảy ra (#106).
                var target = event.getCurrentTarget();
                // Kiểm điểm chạm nằm TRONG ô sách (trước đây chạm bất kỳ đâu cũng dùng sách).
                var lp = target.convertToNodeSpace(touch.getLocation());
                if (!cc.rectContainsPoint(cc.rect(0, 0, target.width, target.height), lp))
                    return false;
                var id = parseInt(target.tag);
                if (!id || !_this.expBookNum[id])
                    return false;
                if (parseInt(_this.expBookNum[id].getString()) <= 0) {
                    NumUnit.prompts(LANSTR.UpgradeView_noexpbook || "Đã hết sách EXP");
                    return false;
                }

                _this._select_id = id;
                _this._longTouch = true;

                if(!_this.useExpBook(_this._select_id))
                    return false;

                var delay = cc.DelayTime.create(1.0);
                var callfun = cc.CallFunc.create(_this.setLongTouch, _this);
                _this.runAction(cc.Sequence.create(delay, callfun));
                return true;
            },
            onTouchEnded: function (touch, event) {
                _this.stopAllActions();
                _this._longTouch = false;
                _this._isLonging = false;
                Loading.add();
                Netty.shared().sendPackage(SVRCMD.UseItem, [_this.useBookId, _this._hero.id, _this.useBookNum]);
            },
            onTouchCancelled: function(touch, event) {
                _this.stopAllActions();
                _this._longTouch = false;
                _this._isLonging = false;
                Loading.add();
                Netty.shared().sendPackage(SVRCMD.UseItem, [_this.useBookId, _this._hero.id, _this.useBookNum]);
            }
        });

        // Gắn listener cho TỪNG ô sách EXP (mỗi ô một bản sao listener).
        for(var bid in this.expBookBtn) {
            if (this.expBookBtn[bid])
                cc.eventManager.addListener(useExpItem.clone(), this.expBookBtn[bid]);
        }

        // 使用经验书
        EventDispatcher.shared().addListener(SVRCMD.UseItem,function(cmd,data) {
            Loading.remove();
            _this._percent = _this._hero.exp / _this._hero.maxExp * 100;
            if(_this._percent > 100)
                _this._percent = 100;

            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                _this.stopAllActions();
                _this.unschedule(_this.upExp);

                _this._last_level = _this._old_level;
                _this._last_exp = _this._old_exp;
                _this.updateQuality(_this._last_level);

                _this._isLonging = false;
                _this._longTouch = false;
                _this._expTop.setPercentage(_this._percent);
                return;
            }

            _this.useBookNum = 0;
            if(data.data){
                var itemId  = data.data.use_item_id
                _this.expBookNum[itemId].setString(gamePlayer.findItemNum(itemId));
            }

            _this._old_level = _this._hero.level;
            _this._old_exp = _this._hero.exp;
            if(!_this._isExpAdd) {
                _this._expTop.setPercentage(_this._percent);
            }

            if(_this.useOneLevelUpdate) _this.updateUi()

        }, Delgate.delgate_UpgradeView);
    },

    // 长按
    setLongTouch:function() {
        if(this._longTouch) {
            this._isLonging = true;
            this.useExpBook(this._select_id);

            var delay = cc.DelayTime.create(this._longTime);
            var callfun = cc.CallFunc.create(this.setLongTouch, this);
            this.runAction(cc.Sequence.create(delay, callfun));
        } else {
            this._isLonging = false;
            this.stopAllActions();
            Loading.add();
            Netty.shared().sendPackage(SVRCMD.UseItem, [this.useBookId, this._hero.id, this.useBookNum]);
        }
    },

    // 更新经验
    updateExp:function() {
        this._percent = this._hero.exp / this._hero.maxExp * 100; // 最终经验
        if(this._percent > 100)
            this._percent = 100;

        if(this._isExpAdd)  // 正在缓增长
            return ;

        this._isExpAdd = true;
        this._per = this._last_exp / Config.heroLevel[this._last_level].upg_exp * 100; // 初始经验
        // 经验缓增长
        this.schedule(this.upExp, 0.02);
    },

    upExp:function() {
        this._per += 8.0;
        if(this._per >= this._percent && this._last_level >= this._hero.level) {
            this._per = this._percent;
            this._last_exp = this._hero.exp;
            this._last_level = this._hero.level;
            this.unschedule(this.upExp);
            this._isExpAdd = false;
            if(this._hero.exp == this._hero.maxExp) {   // 经验最大
                this._txtExpMax.visible = true;
            }
        } else if(this._per >= 100) {
            this._per = 0;
            this._last_level++;
            this.upLevel();
        }

        this._expTop.setPercentage(this._per);
    },

    // 升级显示升级字
    upLevel:function() {
        var txt = NumUnit.initLabel(400, 200, this._bg, 26, LANSTR.UpgradeView_up, cc.color.GREEN);
        var move = cc.MoveBy.create(0.3, cc.p(0, 40));
        var fade = cc.FadeTo.create(0.5, 0);
        var callback = cc.CallFunc.create(function() { txt.removeFromParent(); });
        txt.runAction(cc.Sequence.create(move, fade, callback));

        this.updateQuality(this._last_level);

        if(this._effect_hero_lv) {
            this._effect_hero_lv.visible = true;
            this._effect_hero_lv.gotoAndPlay("effect");
        } else {
            this._effect_hero_lv = NumUnit.onEffectOnce(this._bg, this._bg.width/2, 380, "skeleton_hero_up_4", "texture_hero_up_4", "effect_hero_up_4");
            this._effect_hero_lv.setLocalZOrder(1);
        }
    },

    // 更新显示属性
    updateQuality:function(lv) {
        this._levelTxt.setString(lv);
        this._hpTxt.setString(this._hero.quality.hp + this._hero.quality.hp_inc * (lv-1));
        this._atkTxt.setString(this._hero.quality.atk + this._hero.quality.atk_inc * (lv-1));
        this._defTxt.setString(this._hero.quality.def + this._hero.quality.def_inc * (lv-1));
        this._mpAtkTxt.setString(this._hero.quality.mp + this._hero.quality.mp_inc * (lv-1));
        this._mpDefTxt.setString(this._hero.quality.mpdef + this._hero.quality.mpdef_inc * (lv-1));
    },

    // 添加经验书按钮
    addExpBtn:function(data, index) {

        var img_exp = NumUnit.initImage(90 + index*110, 70, "#item_" + data.icon_id + ".jpg", this._bg);
        var frame = NumUnit.initImage(img_exp.width/2, img_exp.height/2, "#item_frame_" + data.quality + ".png", img_exp);
        img_exp.tag = data.id;
        frame.tag = 100;

        var amount = gamePlayer.findItemNum(data.id);
        if(amount <= 0) {
            if(cc.sys.isNative) {
                var s = cc.shaderCache.getProgram('gray_shader');
                img_exp.setShaderProgram(s);
                frame.setShaderProgram(s);
            } else {
                img_exp.color = cc.color.GRAY;
                frame.color = cc.color.GRAY;
            }
        }

        this.expBookBtn[data.id] = img_exp;
        this.expBookNum[data.id] = NumUnit.initLabel(img_exp.width-10, 10, img_exp, 26, amount, null, null, 0,0,1);
    },

    // 使用经验书
    useExpBook:function(id) {
        this.useOneLevelUpdate = false
        // 长按时经验条太慢，手动设
        this._per = this._percent;
        if(this._last_level < this._hero.level) {
            this._last_level = this._hero.level;
            this.upLevel();
        }
        this._last_level = this._hero.level;

        if((gamePlayer.team_lv <= ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._hero.level >= ConfigGlobalVar.HERO_UPGRADE_LIMIT) ||
            (gamePlayer.team_lv > ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._hero.level >= gamePlayer.team_lv)) {
            if(this._hero.exp >= this._hero.maxExp) {
                this._longTouch = false;
                NumUnit.prompts(LANSTR.UpgradeView_upfull);
                return false;
            }
        }

        var num = parseInt(this.expBookNum[id].getString()) - 1;
        if(num < 0) {
            this._longTouch = false;
            return false;
        }

        this.expBookNum[id].setString(num);
        this.useBookId = id;
        this.useBookNum++;

        if(num <= 0) {
            this._longTouch = false;

            var frame = this.expBookBtn[id].getChildByTag(100);
            if(cc.sys.isNative) {
                var s = cc.shaderCache.getProgram('gray_shader');
                this.expBookBtn[id].setShaderProgram(s);
                frame.setShaderProgram(s);
            } else {
                this.expBookBtn[id].color = cc.color.GRAY;
                frame.color = cc.color.GRAY;
            }
        }

        this._selectItem = this.expBookBtn[id];

        // 将经验循环赋予hero
        var allExp = Config.expItem[id].add_exp;
        while(allExp > 0) {
            var exp_need = this._hero.maxExp - this._hero.exp;
            if(allExp - exp_need >= 0) {
                if((gamePlayer.team_lv <= ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._hero.level >= ConfigGlobalVar.HERO_UPGRADE_LIMIT) ||
                    (gamePlayer.team_lv > ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._hero.level >= gamePlayer.team_lv)) {
                    this._hero.exp = Config.heroLevel[this._hero.level].upg_exp;
                    allExp = 0;
                } else {
                    this._hero.exp = 0;
                    this._hero.level += 1;
                    this._hero.maxExp = Config.heroLevel[this._hero.level].upg_exp;
                    allExp -= exp_need;
                }
            } else {
                this._hero.exp += allExp;
                allExp = 0;
            }
        }

        this.updateExp();

        if(this._effect_exp) {
            this._effect_exp.setPosition(this._selectItem.x, this._selectItem.y);
            this._effect_exp.visible = true;
            this._effect_exp.gotoAndPlay("effect");
        } else {
            this._effect_exp = NumUnit.onEffectOnce(this._bg, this._selectItem.x, this._selectItem.y, "skeleton_hero_up_1", "texture_hero_up_1", "effect_hero_up_1");
            this._effect_exp.setLocalZOrder(1);
            this._effect_exp.scaleX = this._effect_exp.scaleY = 0.85;
        }

        if(this._effect_hero_exp) {
            this._effect_hero_exp.visible = true;
            if(!this._isLonging)
                this._effect_hero_exp.gotoAndPlay("effect");
        } else {
            this._effect_hero_exp = NumUnit.onEffectOnce(this._bg, this._bg.width/2, 380, "skeleton_hero_up_3", "texture_hero_up_3", "effect_hero_up_3");
            this._effect_hero_exp.setLocalZOrder(1);
        }

        NinjaMainLayer.needUpdate = true;

        return true;
    },


    OneceupgradeLevel : function()
    {
        if((gamePlayer.team_lv <= ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._hero.level >= ConfigGlobalVar.HERO_UPGRADE_LIMIT) ||
            (gamePlayer.team_lv > ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._hero.level >= gamePlayer.team_lv)) {
            if(this._hero.level > gamePlayer.team_lv || this._hero.exp >= this._hero.maxExp) {
                NumUnit.prompts(LANSTR.UpgradeView_upfull);
                return ;
            }
        }

        // Chọn CẤP ĐÍCH bằng QtyPicker: từ cấp hiện tại + 1 tới cấp tối đa đạt được bằng tổng sách đang có.
        var self = this;
        var hero = this._hero;
        var cap = Math.max(parseInt(ConfigGlobalVar.HERO_UPGRADE_LIMIT) || 0, gamePlayer.team_lv);
        var books = [];
        var totalExp = 0;
        for (var id in Config.expItem) {
            var cnt = gamePlayer.findItemNum(id);
            if (cnt > 0) {
                books.push({ id: Number(id), add: Config.expItem[id].add_exp, num: cnt, name: Config.expItem[id].name });
                totalExp += Config.expItem[id].add_exp * cnt;
            }
        }
        if (books.length <= 0) {
            NumUnit.prompts(LANSTR.UpgradeView_noexpbook || "Đã hết sách EXP");
            return;
        }
        books.sort(function(a, b) { return b.add - a.add; });   // sách lớn trước

        // Exp cần để ninja lên ĐÚNG cấp lv (exp dư về 0 ở cấp đó).
        function expToLevel(lv) {
            var need = hero.maxExp - hero.exp;
            for (var l = hero.level + 1; l < lv; l++)
                need += Config.heroLevel[l].upg_exp;
            return need;
        }
        var maxLv = hero.level;
        while (maxLv < cap && Config.heroLevel[maxLv + 1] && expToLevel(maxLv + 1) <= totalExp)
            maxLv++;

        function addTo(out, b, n) {
            for (var k = 0; k < out.length; k++) {
                if (out[k].id == b.id) { out[k].n += n; return; }
            }
            out.push({ id: b.id, n: n, name: b.name });
        }
        function usedOf(out, b) {
            for (var k = 0; k < out.length; k++) if (out[k].id == b.id) return out[k].n;
            return 0;
        }
        // Phân bổ sách cho cấp đích: sách lớn trước theo floor, phần dư bù bằng sách NHỎ nhất đủ.
        function plan(lv) {
            var need = expToLevel(lv);
            var out = [];
            var i, left, take;
            for (i = 0; i < books.length && need > 0; i++) {
                var n = Math.min(books[i].num, Math.floor(need / books[i].add));
                if (n > 0) {
                    addTo(out, books[i], n);
                    need -= n * books[i].add;
                }
            }
            // Dư: 1 cuốn của sách nhỏ nhất còn lại mà đủ phủ phần dư.
            for (i = books.length - 1; i >= 0 && need > 0; i--) {
                if (books[i].num - usedOf(out, books[i]) > 0 && books[i].add >= need) {
                    addTo(out, books[i], 1);
                    need = 0;
                }
            }
            // Không có 1 cuốn đủ: thêm nhiều cuốn từ sách nhỏ nhất còn lại.
            for (i = books.length - 1; i >= 0 && need > 0; i--) {
                left = books[i].num - usedOf(out, books[i]);
                take = Math.min(left, Math.ceil(need / books[i].add));
                if (take > 0) {
                    addTo(out, books[i], take);
                    need -= take * books[i].add;
                }
            }
            return out;
        }

        QtyPicker.open({
            title: "Tăng Cấp Nhanh",
            min: hero.level + 1,
            max: maxLv,
            value: maxLv,
            emptyMsg: "Không đủ sách EXP để lên cấp tiếp theo",
            format: function(lv) { return "Lv " + lv; },
            preview: function(lv) {
                var p = plan(lv), parts = [];
                for (var i = 0; i < p.length; i++) parts.push(p[i].n + "x " + p[i].name);
                return "Dùng " + parts.join(", ");
            },
            onConfirm: function(lv) {
                var p = plan(lv);
                for (var i = 0; i < p.length; i++)
                    Netty.shared().sendPackage(SVRCMD.UseItem, [p[i].id, self._hero.id, p[i].n]);
                self.useOneLevelUpdate = true;
            }
        });
    },

    updateUi: function()
    {
        var hero = this._hero.link.getUnzipObj();
        var times =  hero.level - this._hero.level > 10 ? 10 : hero.level - this._hero.level;

        if(times == 0)
        {
            if (this._hero.maxExp - this._hero.exp <= 0)
                return
        } else if (times < 0) {
            return
        }

        var _this = this
        var updateLevel = function()
        {
            var txt = NumUnit.initLabel(400, 200, _this._bg, 26, LANSTR.UpgradeView_up, cc.color.GREEN);
            var move = cc.MoveBy.create(0.3, cc.p(0, 40));
            var fade = cc.FadeTo.create(0.5, 0);
            var callback = cc.CallFunc.create(function() { txt.removeFromParent(); });
            txt.runAction(cc.Sequence.create(move, fade, callback));

            if(_this._effect_hero_lv) {
                _this._effect_hero_lv.gotoAndPlay("effect");
            } else {
                _this._effect_hero_lv = NumUnit.onEffectOnce(_this._bg, _this._bg.width/2, 380, "skeleton_hero_up_4", "texture_hero_up_4", "effect_hero_up_4");
                _this._effect_hero_lv.setLocalZOrder(1);
            }

        }

        var actionList = []
        for(var i = 0; i < times; i++ )
        {
            actionList.push(cc.DelayTime.create(0.3))
            var callFun = cc.CallFunc.create(updateLevel);
            actionList.push(callFun)
        }

        if (actionList.length > 0) {
            this.runAction(cc.Sequence.create(actionList));
        }



        this._hero.exp = hero.exp;
        this._hero.level = hero.level;
        this._hero.maxExp = hero.maxExp

        for (var i = 0; i < micol.length; i++)
        {
            var key = micol[i]
            this._hero[key] = hero[key]
        }


        this.updateQuality(hero.level)
        this._percent = hero.exp / hero.maxExp * 100;
        if(this._percent > 100)
            this._percent = 100;

        this._expTop.setPercentage(this._percent)
        if(hero.exp == hero.maxExp) {   // 经验最大
                this._txtExpMax.visible = true;
        }
    },


    onClose:function() {
        EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
        EventDispatcher.shared().dispatchEvent(EventConst.updateEquip);
        this._super();
    },

    onExit:function() {
        juggler.remove(this.armatureHero);
        if(this._effect_exp) {
            juggler.remove(this._effect_exp);
        }
        if(this._effect_hero_exp) {
            juggler.remove(this._effect_hero_exp);
        }
        if(this._effect_hero_lv) {
            juggler.remove(this._effect_hero_lv);
        }
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_UpgradeView);

        if(this.armatureHero)
            cc.eventManager.removeListeners(this.armatureHero);
        if(this.expBookBtn[EXPITEM.EXP_1])
            cc.eventManager.removeListeners(this.expBookBtn[EXPITEM.EXP_1]);
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);

        this.expBookNum = null;
        this.expBookBtn = null;
        this.useBookNum = null;
        this._super();
    }
});


var EXPITEM = {};
EXPITEM.EXP_1 = 10010;  // 亲热天堂
EXPITEM.EXP_2 = 10020;  // 亲热动力
EXPITEM.EXP_3 = 10030;  // 亲热战术
