/**
 * Created by chen36 on 2015/4/29.
 *
 * "失落之塔——主界面"
 */
var NOEndTowerView = BaseLayer.extend({

    _data : null,
    _isshow : null,     // 是否显示守关英雄
    _bopen : null,      // 是否已开启过宝箱
    _layerData : null,
    _sprite : null,
    _bg : null,
    _challenge_btn : null,
    _upone_btn : null,
    _floor_title : null,
    _keeper_head : null,
    _keeper_lv : null,
    _keeper_name : null,
    _reset_txt : null,
    _max_txt : null,
    _animationHeroArr : null,       // 忍者待机动画
    _up_btn : null,
    _down_btn : null,
    _time : null,
    _def_arr : null,
    _showReward : null, // 显示宝箱界面
    _startId : 85000, // 无尽之塔起始id
    _difficult : 10,  // 无尽之塔类型

    ctor : function (data, difficult) {
        this._data = data;   
        this._towerVc = data.tower_vc || null;   // J359: Bí đỏ rương Tháp Vô Cực
        this._towerEx = data.tower_ex || null;   // quà rương Tháp mở rộng (11-14), server gửi
        this._maxLayer = this._data.max_layer;            
        this._bopen = data.status == 0;
        this._isshow = this._bopen;
        this._difficult = difficult;
        this._startId = Chapter.GetNoendTowerDifficultStartId(this._difficult)
        this._super();
        NOEndTowerView.SelectDiffcult = difficult;
    },

    addRes : function() {
        this._super(res_losttower);
    },

    initLayer : function () {
        this._super();
            

        this._animationHeroArr = [];

        this.init_bg();
        this.commitData();

        // 打开宝箱
        EventDispatcher.shared().addListener(EventConst.LostOpenBox, function(cmd, data) {
            this._data = data;
            this._bopen = data.status == 0;
            this._isshow = this._bopen;

        }, this);

        EventDispatcher.shared().addListener(SVRCMD.NoEndTowerInfo, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this._data = data.data;
            this._bopen = this._data.status == 0;
            this._isshow = this._bopen;
            this.commitData();
        }, this);
    },

    init_bg : function() {
        // 背景
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 20, LostTowerRes.losttower_bg, this);
        // 标题图
        NumUnit.initImage(this._bg.x - this._bg.width/2 + 167, this._bg.y + 24, LostTowerRes.losttower_txt, this);

        // 回退键
        var back_btn = new cc.MenuItemImage(LostTowerRes.losttower_back_btn, LostTowerRes.losttower_back_btn, function () {
            SoundManager.playEffect(res.sndBtnBack);
            this.onClose();
        }, this);
        var menu_back = cc.Menu.create(back_btn);
        menu_back.setPosition(this._bg.x - this._bg.width/2 + 163, this._bg.y + this._bg.height/2 - 105);
        this.addChild(menu_back);


        // 刷新按钮
        var refresh_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onRefresh, this);
        refresh_btn.setPosition(this._bg.x + 280, this._bg.y + 150);
        NumUnit.initLabelYellow(refresh_btn.width/2, refresh_btn.height/2, refresh_btn, 26, LANSTR.LostTowerView_Refresh);
        refresh_btn.scale = 0.9

        this.refresh_txt = NumUnit.initLabel(this._bg.x+130, this._bg.y + 107, this, 22, LANSTR.LostTowerView_Refresh_Text + "0", null, null, null, null, 0);
        this.refresh_txt.setLocalZOrder(1)
        // J338b: Tháp Mở rộng (11-14) cũng có 1 lượt/tháng nên cũng hiện dòng đếm lượt — chữ do
        // initRefreshInfo đặt ("Lượt làm mới tháng này: N", KHÔNG có chữ "miễn phí"). Tháp 10 giữ
        // chữ cũ LANSTR.LostTowerView_Refresh_Text ("Làm mới miễn phí tháng này: N").
        

        // 规则按钮
        var rule_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRule, this);
        rule_btn.setPosition(this._bg.x - 220, this._bg.y - 210);
        NumUnit.initLabelYellow(rule_btn.width/2, rule_btn.height/2, rule_btn, 26, LANSTR.LostTowerView_ruleTxt);

        // 排行按钮
        var rank_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRank, this);
        rank_btn.setPosition(this._bg.x, rule_btn.y);
        NumUnit.initLabelYellow(rank_btn.width/2, rank_btn.height/2, rank_btn, 26, LANSTR.NoEnd_Rank_Text);

        // 挑战按钮
        this._challenge_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toChallenge, this);
        this._challenge_btn.setPosition(this._bg.x + 220, rule_btn.y);
        NumUnit.initLabelYellow(this._challenge_btn.width/2, this._challenge_btn.height/2, this._challenge_btn, 26, LANSTR.LostTowerView_challengeTxt);
        this._challenge_btn.setVisible(false);

        // 往上一层
        this._upone_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toUpOne, this);
        this._upone_btn.setPosition(this._challenge_btn.x, rule_btn.y);
        NumUnit.initLabelYellow(this._upone_btn.width/2, this._upone_btn.height/2, this._upone_btn, 26, LANSTR.LostTowerView_wangshangyiceng);
        this._upone_btn.setVisible(false);

        //跳过
        var jump_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_up, this.toJump, this);
        jump_btn.setPosition(this._bg.x + 220, rule_btn.y + 70);
        NumUnit.initLabelYellow(jump_btn.width/2, jump_btn.height/2-10, jump_btn, 24, "Skip");

        var img_stone = NumUnit.initImage(jump_btn.width/2 -20, 45, UiRes.icon_money, jump_btn);
        img_stone.scaleX = img_stone.scaleY = 0.35;

        NumUnit.initLabelYellow(jump_btn.width/2-5, jump_btn.height/2+10, jump_btn, 20, ConfigGlobalVar.NOEND_TOWER_SKIP_COST_COIN, null, null, null, null, 0);

        this._jump_btn = jump_btn;

        var menu_btn = cc.Menu.create(rule_btn, rank_btn, this._challenge_btn, this._upone_btn, jump_btn, refresh_btn);
        menu_btn.setPosition(0, 0);
        this.addChild(menu_btn, 1);


        // 层数
        this._floor_title = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 - 70, this, 36, "", cc.color.YELLOW);
        // 守关信息
        var keep_bg = NumUnit.initScale9Sprite(this._bg.x, this._bg.y + 130, 710, 100, this, 16);
        NumUnit.initImage(this._bg.x - 300, keep_bg.y, LostTowerRes.losttower_keep_txt, this);
        var keeper_name_bg = NumUnit.initImage(this._bg.x - 70, keep_bg.y, UiRes.war_team_bg, this);
        this._keeper_name = NumUnit.initLabel(this._bg.x - 130, keep_bg.y, this, Cache.languageConfig.Lost_teamName, "", null, null, 0, 0, 0);
        // var keep_lv_bg = NumUnit.initImage(this._bg.x - 150, keep_bg.y, LostTowerRes.losttower_lv_bg, this);
        // this._keeper_lv = NumUnit.initLabel(keep_lv_bg.width/2, keep_lv_bg.height/2, keep_lv_bg, 24, "");

        this._sprite = cc.Sprite.create();
        this._sprite.setPosition(0, 0);
        this.addChild(this._sprite);

        // 重置倒计时
        // var reset_bg = NumUnit.initScale9Sprite(this._bg.x, this._bg.y - 220, 200, 60, this, 9);
        // this._reset_txt = NumUnit.initLabel(reset_bg.x, reset_bg.y + 12, this, Cache.languageConfig.Lost_ResetTxt, "");
        // this._max_txt = NumUnit.initLabel(this._reset_txt.x, reset_bg.y - 12, this, Cache.languageConfig.Lost_ResetTxt, "");

        // // 翻页向上
        // this._up_btn = new cc.MenuItemImage(LostTowerRes.losttower_paging_btn, LostTowerRes.losttower_paging_btn, this.toUp, this);
        // this._up_btn.setPosition(this._bg.x + this._bg.width/2 - 170, this._bg.y + 80);

        // // 翻页向下
        // this._down_btn = new cc.MenuItemImage(LostTowerRes.losttower_paging_btn, LostTowerRes.losttower_paging_btn, this.toDown, this);
        // this._down_btn.setPosition(this._up_btn.x, this._bg.y - 30);
        // this._down_btn.setScaleY(-1);

        // var menu_page = cc.Menu.create(this._up_btn, this._down_btn);
        // menu_page.setPosition(0, 0);
        // this.addChild(menu_page);
        this.initRefreshInfo()
    },

    initRefreshInfo: function(){

        // J338b: hỏi lại RuleVars ngay (giá làm mới tháp 11-14 = `tower_ex.refresh_kc`) để hộp giá
        // dùng số đang chạy; chưa kịp có reply thì RuleText.DEFAULTS giữ số mặc định của server.
        if (typeof RuleText !== "undefined" && RuleText.refresh) RuleText.refresh(true);
        EventDispatcher.shared().addListener(SVRCMD.ServerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ServerInfo);
            var errorcode = pkgReader.getPkgError(data);
            Loading.remove();
            if (errorcode)
            {
                return;
            }

            var playerInfo = data.data["playerInfo"];
            var refreshId = Chapter.GetNoendTowerRefreshId(this._difficult);
            var count = playerInfo["PLAYER_GOODS2_COUNT_ID_"+refreshId] || 0

            if(playerInfo["PLAYER_GOODS2_COUNT_ID_TIME_"+refreshId]){
                var resetTime = new Date(playerInfo["PLAYER_GOODS2_COUNT_ID_TIME_"+refreshId]*1000);
                var resetMonth = resetTime.getMonth()
                var time_now = new Date(Cache.getServerTime());
                var curMonth = time_now.getMonth()
                if(resetMonth != curMonth){
                    count = 0;
                }

            }

            // J452 (luật bản gốc): Tháp Vô Cực mỗi tháng 2 lượt — lượt 1 miễn phí, lượt 2 trả
            // {tower_vc_refresh_kc} KC; Tháp Mở rộng 1 lượt. Tháng mới về 0, không cộng dồn.
            var isVc = this._difficult == Chapter.DIFFICULT_NOENDTOWER_10;
            this._count = count;
            this.left = (isVc ? 2 : 1) - count
            this.left = this.left < 0 ? 0 : this.left
            // J338b: Tháp Mở rộng (11-14) TỐN `tower_ex.refresh_kc` Kim cương MỖI lần làm mới — RuleText.js:137
            // "Tháp mở rộng chỉ làm mới bằng kim cương … (không có lượt làm mới miễn phí)" + người dùng 19/11.
            // Số đọc từ RuleVars (server/rule_vars.js tower_ex_refresh_kc); chưa có vars ⇒ RuleText.DEFAULTS.
            // Tháp Vô Cực (10) KHÔNG đổi: giá theo dòng ConfigData (0) + hộp xác nhận miễn phí ở onRefresh.
            if (isVc) {
                var vk = Number(RuleText.fmt("{tower_vc_refresh_kc}"));
                if (isNaN(vk)) vk = Number(RuleText.DEFAULTS.tower_vc_refresh_kc);
                this._good = { price_type: 2, price: count === 0 ? 0 : vk, note: "Lượt trả KC: tối đa 1 lần/tháng (sau lượt miễn phí)" };
                if (count === 0) this.refresh_txt.setString(LANSTR.LostTowerView_Refresh_Text + 1) // còn 1 lượt miễn phí (+1 lượt KC ở hộp giá)
                else this.refresh_txt.setString("Làm mới " + vk + " KC tháng này: " + this.left)
            } else {
                var kc = Number(RuleText.fmt("{tower_ex_refresh_kc}"));
                if (isNaN(kc)) kc = Number(RuleText.DEFAULTS.tower_ex_refresh_kc);
                this._good = { price_type: 2, price: kc };
                this.refresh_txt.setString("Lượt làm mới tháng này: " + this.left)
            }

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ServerInfo, []);
    },

    commitData : function() {
        if(!this._data)
            return;

        // if(this._layerData.has_pass == 0 || this._layerData.layer == 35) {
        //     this._up_btn.setVisible(false);
        // } else {
        //     this._up_btn.setVisible(true);
        // }

        // if(this._layerData.layer == 1) {
        //     this._down_btn.setVisible(false);
        // } else {
        //     this._down_btn.setVisible(true);
        // }

        if(this._sprite) {
            this._sprite.removeAllChildren();
        }

        // this._keeper_head = NumUnit.initImageTwo(this._bg.x - 210, this._bg.y + 130, gamePlayer.getIcon(this._layerData.player_icon), gamePlayer.getFrame(this._layerData.player_icon), this._sprite);
        // this._keeper_head.setScale(0.56);
        // this._keeper_lv.setString(this._layerData.player_lv);
        // var name = this._layerData.player_name;
        // if(name == "") {
        //     name = LANSTR.nonameteam;
        // }
        // this._keeper_name.setString(name);
        // var maxStr = cc.formatStr(LANSTR.LostTowerView_jinrikaifangdao, this._data.max);
        // this._max_txt.setString(maxStr);

        // // 重置倒计时
        // if(this._data.refreshTime >= (24*3600)) {
        //     this._reset_txt.setString(LANSTR.LostTowerView_sundayreset);
        // } else {
        //     this._time = Cache.getServerTime()/1000 + this._data.refreshTime;
        //     this.onCountdown();
        //     this.schedule(this.onCountdown, 0.5);
        // }

        // 防守阵容
        this._def_arr = [];
        var index = this._bopen ? this._data.layer + 1 : this._data.layer
        var id = this._startId + index

        // The next chapter is absent after claiming the last configured floor.
        // Keep rank/reset/back available without loading an undefined NPC group.
        if (this._bopen && !Config.chapter[id]) {
            for (var last = 0; last < this._animationHeroArr.length; last++) {
                juggler.remove(this._animationHeroArr[last]);
                this._animationHeroArr[last].removeFromParent();
            }
            this._animationHeroArr = [];
            if (this._showReward) {
                this._showReward.removeFromParent();
                this._showReward = null;
            }
            this._def_arr = [];
            this._floor_title.setString('Đã vượt ' + this._data.layer + ' tầng');
            this._challenge_btn.setVisible(false);
            this._upone_btn.setVisible(false);
            this._jump_btn.setVisible(false);
            return;
        }

        var floorStr = cc.formatStr(LANSTR.LostTowerView_dijiceng, index);
        this._floor_title.setString(floorStr);

        for (var index in Config.chapter_npc[id][this._difficult])
        {
            this._def_arr = Config.chapter_npc[id][this._difficult][index];
        }

        this._def_arr.sort(function(a, b){
            if(Config.skill[a.hero_id].getValByKey("target_point") > Config.skill[b.hero_id].getValByKey("target_point")){
                return -1;
            }else if(Config.skill[a.hero_id].getValByKey("target_point") < Config.skill[b.hero_id].getValByKey("target_point")){
                return 1;
            }else{
                return b.hero_id - a.hero_id;
            }
        });
        for(var i = 0; i < this._def_arr.length; i++) {
            var icon_id = Hero.getIconByHeroIdNQuality(this._def_arr[i].hero_id, this._def_arr[i].hero_quality);
            var headImg = NumUnit.initImageTwo(this._bg.x + 67*i - 195, this._bg.y + 135, "#head_" + icon_id + ".jpg", "#head_quality_" + this._def_arr[i].hero_quality + ".png", this._sprite);
            headImg.setScale(0.6);
            var level_floor = NumUnit.initImage(headImg.x - headImg.width/2 + 40, headImg.y - headImg.height/2 + 40, UiRes.team_level, this._sprite);
            level_floor.setScale(0.7);
            var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._def_arr[i].hero_level);
        }

        // 删除动画
        for(var u = 0; u < this._animationHeroArr.length; u++) {
            juggler.remove(this._animationHeroArr[u]);
            this._animationHeroArr[u].removeFromParent();
        }
        this._animationHeroArr = [];

        // 删除宝箱界面
        if(this._showReward) {
            this._showReward.removeFromParent();
            this._showReward = null;
        }

        if(this._isshow) {    // 未挑战过：显示防守阵容全身像
            this._challenge_btn.setVisible(true);
            this._upone_btn.setVisible(false);
            for(var i = 0; i < this._def_arr.length; i++) {
                this.showHeroBody(i, this._def_arr[i]);
            }
        } else {                                // 已挑战过：显示奖励宝箱
            this._challenge_btn.setVisible(false);
            this._upone_btn.setVisible(true);
            this.showRewardBoxes();
        }

        this._jump_btn.setVisible(this._isshow && this._maxLayer > this._data.layer);
    },
   

    // 显示防守阵容全身像
    showHeroBody : function (i, hero) {
        var _this = this;
        var icon_id = Hero.getIconByHeroIdNQuality(_this._def_arr[i].hero_id, _this._def_arr[i].quality);
        cc.loader.load(["res/character/skeleton_" + icon_id + ".json", "res/character/texture_" + icon_id + ".json", "res/character/texture_" + icon_id + ".png"], function(){
            if(_this._def_arr[i].hero_id != hero.hero_id)
                return ;

            if(i >= 5)
                return;

            var armatureHero = DragonBonesNode.create("skeleton_" + icon_id, "texture_" + icon_id, "character_" + icon_id);
            if(!armatureHero)
                return ;

            // 已加载过的人物存起来
            //var isLoad = false;
            //for(var i in _this._herosId) {
            //    if(_this._herosId[i] == hero.config.icon) {
            //        isLoad = true;
            //        break;
            //    }
            //}
            //
            //if(!isLoad) {
            //    _this._herosId.push(hero.config.icon);
            //    _this._herosRes.push("res/character/texture_"+ hero.config.icon + ".png")
            //}

            armatureHero.setPosition(_this._bg.x - 260 + 130*i, _this._bg.y - 120);
            _this.addChild(armatureHero);
            armatureHero.gotoAndPlay("wait");
            juggler.add(armatureHero);

            _this._animationHeroArr.push(armatureHero);
        });

    },

    // 显示奖励宝箱
    showRewardBoxes : function () {
        this._showReward = new NoEndRewardBoxItem(this._data.layer + this._startId, this._difficult, this._towerEx, this._towerVc);
        this._showReward.setPosition(this._bg.x, this._bg.y - 50);
        this.addChild(this._showReward, 1);
    },


    // 往上一层
    toUpOne : function () {
        if(!this._bopen) {
            NumUnit.prompts(LANSTR.LostTowerView_weilingqujiangli);
            return;
        }

        this.commitData();

        //this.updateLayer(this._layerData.layer + 1);
    },

    // 获取指定塔层数据
    // updateLayer : function (layer) {
    //     EventDispatcher.shared().addListener(SVRCMD.GetTowerLayer, function(cmd, data) {
    //         EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetTowerLayer);
    //         Loading.remove();
    //         var errorcode = pkgReader.getPkgError(data);
    //         if(errorcode) {
    //             return;
    //         }

    //         this._isshow = false;
    //         if(data.data.layer.has_pass == 0) {
    //             this._isshow = true;
    //         }
    //         this._layerData = data.data.layer;
    //         this.commitData();

    //     }, this);

    //     Loading.add();
    //     Netty.shared().sendPackage(SVRCMD.GetTowerLayer, [layer]);
    // },

    // 规则界面
    toRule : function () {
        var rule = new NoEndRuleView(this._difficult);
        this.addChild(rule, 3);
    },

    // 挑战
    toChallenge : function () {
        if (!Config.chapter[this._startId + this._data.layer + 1]) return;
        if(this._def_arr.length > 5) {
            NumUnit.prompts(LANSTR.LostTowerView_fangshoushujuchucuo);
            return;
        }
        // EventDispatcher.shared().addListener(SVRCMD.CheckTowerTime, function(cmd, data) {
        //     EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CheckTowerTime);
        //     Loading.remove();
        //     var errorcode = pkgReader.getPkgError(data);
        //     if(errorcode) {
        //         return;
        //     }

        //     var layer = new LostTowerEmbattleView(this._data.layer.heros, this._data.tower.heros);
        //     this.addChild(layer, 3);
        // }, this);

        // Loading.add();
        // Netty.shared().sendPackage(SVRCMD.CheckTowerTime, []);

            var layer = new NoEndEmbattleView(this._startId + this._data.layer+1, this._difficult,this._data.layer);
            this.addChild(layer, 3);
    },

    toRank : function()
    {
       EventDispatcher.shared().addListener(SVRCMD.NoEndTowerRank,function(cmd,data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NoEndTowerRank);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var layer = new NoEndRankView(data.data);
            this.addChild(layer, 2);

            }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.NoEndTowerRank, [this._difficult]);
        
    },

    toJump : function()
    {

        EventDispatcher.shared().addListener(SVRCMD.NoEndSkipLayer,function(cmd,data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NoEndSkipLayer);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this._data = data.data;
            this._maxLayer = this._data.max_layer;
            this._bopen =false; // this._data.status == 0;
            this._isshow = this._bopen;
            this.commitData();

            }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.NoEndSkipLayer, [this._difficult]);
    },

    onRefresh : function(){
        if (this.left <= 0) {
            if (this._difficult == Chapter.DIFFICULT_NOENDTOWER_10) NumUnit.prompts("Tháng này đã hết lượt: Tháp Vô Cực mỗi tháng 1 lần miễn phí + 1 lần trả KC!");
            else NumUnit.prompts("Mỗi tháp chỉ được làm mới 1 lần mỗi tháng!");
            return;
        }
        if(!this._good) {
            NumUnit.prompts(LANSTR.LostTowerNotFresh)
            return ;
        }

        var _this = this
        var refreshId = Chapter.GetNoendTowerRefreshId(this._difficult);
        var callBack = function(){
            EventDispatcher.shared().addListener(SVRCMD.BuyGoods2, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuyGoods2);
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }

                _this.initRefreshInfo()
                // J338b: delegate phải là VIEW, không phải hộp thoại — NOEndTowerRefreshDlg.toBuy gọi
                // `_callBack()` rồi `onClose()` ngay, nên nếu đăng ký theo hộp thoại thì listener bị xoá
                // trước khi gói BuyGoods2 về (chữ "Lượt làm mới" đứng yên ở 1).
            }, _this);

            Netty.shared().sendPackage(SVRCMD.BuyGoods2, [refreshId]);
        }

        // J338b: Tháp Mở rộng (11-14) luôn đi đường TRẢ KIM CƯƠNG (hộp NOEndTowerRefreshDlg hiện giá
        // `tower_ex.refresh_kc`), KHÔNG dùng hộp xác nhận miễn phí của Tháp Vô Cực (tháp 10).
        var isExTower = this._difficult != Chapter.DIFFICULT_NOENDTOWER_10;
        // J452: hộp miễn phí CHỈ cho lượt 1 của Tháp Vô Cực; lượt 2 đi hộp giá KC bên dưới.
        if(this.left > 0 && !isExTower && !this._count) {

            NumUnit.confirmNew(LANSTR.LostTowerView_Remind_Tips, function() {
                callBack();
            }, this, 22);
        }
        else{
            if(gamePlayer.getPrice(this._good.price_type) < this._good.price) {
                NumUnit.prompts(ConfigGoods2.getPriceName(this._good.price_type) + LANSTR.ShopSp_buzu);
                return ;
            }

            var layer = new NOEndTowerRefreshDlg(callBack, this._good)
            this.addChild(layer,5)

            //callBack();
        }

    },

    onExit : function () {
        // 删除动画
        for(var u = 0; u < this._animationHeroArr.length; u++) {
            juggler.remove(this._animationHeroArr[u]);
            this._animationHeroArr[u].removeFromParent();
        }
        this._animationHeroArr = [];
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

NOEndTowerView.SelectDiffcult = 11;