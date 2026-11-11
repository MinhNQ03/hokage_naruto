/**
 * Created by Administrator on 2014/5/23.
 *
 * '闯关'界面
 */
var FightGoView = BaseLayer.extend({

    size: null,
    bg: null,
    _targe: null,
    _id: null,
    _difficult: null,
    _count: null,  // 今日已挑战次数
    _resetCount: null, // 今日已重置次数
    _lastCount: null,  // 今日剩余可挑战次数
    _surplus_num_txt: null,
    _mopupBg: null,
    _menu_mopup: null,
    _saodangjuan: null,
    _mopup_num: null,  // 扫荡劵数量
    _cardImg: null,
    _mopupTxtOnce: null,
    _mopupTxtMore: null,
    _moreNum: null,    // 多次扫荡的次数
    _buy_btn: null,
    _per_day_count: null, //

    common_btn: null,
    img_select: null, // 页签选中时，加一层图在上面
    img_select_txt: null,
    btn_select: null, // 当前选中页签
    //    tabName : ["普通", "精英", "英雄"],
    tabName: [],
    _panel: null,

    btn_next: null,

    _multiple: null,   // 关卡倍数

    ctor: function(id, targe, difficult, per_day_count) {
        this._super();
        this.size = cc.director.getWinSize();

        this._id = id;
        this._targe = targe;
        this._difficult = difficult;
        this.btn_select = this.getTabIndex(difficult);

        this._per_day_count = per_day_count || 0
        this.tabName = []

        this.tabName.push(LANSTR.FightGoView_tabName01);
        this.tabName.push(LANSTR.FightGoView_tabName02);
        this.tabName.push(LANSTR.FightGoView_tabName03);
        this.tabName.push(LANSTR.MapMainLayer_tabName04);

        

        this.init_bg();
        this.init_data();

        //        //获取每日信息
        //        EventDispatcher.shared().addListener(SVRCMD.DailyInfo, function(cmd, data) {
        //            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyInfo);
        //            Loading.remove();
        //
        //            var errorcode = pkgReader.getErrorCode(data);
        //            if(errorcode){
        //                if(errorcode == ERRORCODE.SEVER_ERROR) {
        //                    cc.log(pkgReader.getErrorMsg(data));
        //                }
        //                return;
        //            }
        //
        //            var dailyCount = data.data["dailyCount"];
        //            this._count = dailyCount ? (dailyCount["CHAPTER_DIFFICULT_" + id + "_" + this._difficult] ? dailyCount["CHAPTER_DIFFICULT_" + id + "_" + this._difficult] : 0) : 0;
        //            this._resetCount = dailyCount ? (dailyCount["CHAPTER_RESET_COUNT_" + id + "_" + this._difficult] ? dailyCount["CHAPTER_RESET_COUNT_" + id + "_" + this._difficult] : 0) : 0;
        //            this.init_content(id);
        //        }, this);
        //
        //        Loading.add();
        //        Netty.shared().sendPackage(SVRCMD.DailyInfo, []);

        var _this = this;
        // 更新闯关界面信息
        EventDispatcher.shared().addListener(EventConst.updateFightGoViewInfro, function(cmd, data) {
            if (data[1] == 1) {
                // 特殊任务扫荡
                _this.updateViewInfoSepcial(data[0]);
                _this.onClose();
            } else
                _this.updataViewInfro(data[0]);
        }, Delgate.delgate_FightGoView);
        // 更新关卡重置次数
        EventDispatcher.shared().addListener(EventConst.updateResetCount, function(cmd, data) {
            _this._resetCount = data[0];
        }, Delgate.delgate_FightGoView);

        // 新手引导: Chỉ kích hoạt ở ải 50011 nếu là tân thủ chưa xong bước 5
        if (this._id == 50011 && GameGuideStep == 5 && (!gamePlayer.level || gamePlayer.level <= 1))
        {
            gameGuide.continueStep(4, this.btn_next);
        }
    },

    init_bg: function() {
        this.bg = NumUnit.initImage(this.size.width / 2, this.size.height / 2 - 30, MapRes.Map_fightgo_bg, this);
        // 回退按钮
        NumUnit.initBtnBack(50, this.size.height - 50, this, this.onClose, 1);

        // 前进按钮
        this.btn_next = new cc.MenuItemImage(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onNext, this);
        var menu_next = cc.Menu.create(this.btn_next);
        menu_next.x = this.bg.x + this.bg.width / 2 - this.btn_next.width / 2 - 40;
        menu_next.y = this.bg.y - this.bg.height / 2 + this.btn_next.height / 2 + 40;
        this.addChild(menu_next);

        if (this._id > 50001 && this._id < 54000)
        {
            // 普通页签
            this.common_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
            this.common_btn.x = this.bg.x + 150;
            this.common_btn.y = this.bg.y + 232;
            this.common_btn.tag = MAPCONST.TAB_COMMON;
            NumUnit.initLabelWithStrParser(this.common_btn.width / 2, this.common_btn.height / 2, this.common_btn, LANSTR.FightGoView_tabName01, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字

            // 精英页签
            var elite_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
            elite_btn.x = this.common_btn.x + 104;
            elite_btn.y = this.common_btn.y;
            elite_btn.tag = MAPCONST.TAB_ELITE;
            NumUnit.initLabelWithStrParser(elite_btn.width / 2, elite_btn.height / 2, elite_btn, LANSTR.FightGoView_tabName02, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字

            // 英雄页签
            var hell_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
            hell_btn.x = this.common_btn.x + 208;
            hell_btn.y = this.common_btn.y;
            hell_btn.tag = MAPCONST.TAB_HELL;
            NumUnit.initLabelWithStrParser(hell_btn.width / 2, hell_btn.height / 2, hell_btn, LANSTR.FightGoView_tabName03, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字

            var fright_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
            fright_btn.x = this.common_btn.x + 312;
            fright_btn.y = this.common_btn.y;
            fright_btn.tag = MAPCONST.TAB_FRIGHT;
            NumUnit.initLabelWithStrParser(fright_btn.width / 2, fright_btn.height / 2, fright_btn, LANSTR.MapMainLayer_tabName04, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字

            //fright_btn.setVisible(false)
            var menu_tabs = cc.Menu.create(this.common_btn, elite_btn, hell_btn, fright_btn);
            menu_tabs.x = 0;
            menu_tabs.y = 0;
            this.addChild(menu_tabs, 2);

            // 选中页签时加一层假的覆盖其上
            this.img_select = cc.Sprite.create(UiRes.button_small_blue_choose);
            this.img_select.x = this.common_btn.x + this.btn_select * 104;
            this.img_select.y = this.common_btn.y;
            // 页签上的文字
            var tabName = NumUnit.stringParser(this.tabName[this.btn_select]);
            this.img_select_txt = NumUnit.initLabelBlue(this.img_select.width / 2, this.img_select.height / 2, this.img_select, Cache.languageConfig.FightGoView_labelSize, tabName, cc.color.YELLOW);
            this.addChild(this.img_select, 2);

            // 页签上的遮罩
            if (gamePlayer.team_lv < 5)
            {
                var elite_down_img = cc.Sprite.create(UiRes.button_small_blue_down);
                elite_down_img.color = cc.color.GRAY;
                elite_btn.setSelectedImage(elite_down_img);
                var elite_up_img = cc.Sprite.create(UiRes.button_small_blue_up);
                elite_up_img.color = cc.color.GRAY;
                elite_btn.setNormalImage(elite_up_img);
                NumUnit.initLabelWithStrParser(elite_btn.width / 2, elite_btn.height / 2, elite_btn, LANSTR.FightGoView_tabName02, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字
            }
            if (gamePlayer.team_lv < 10)
            {
                var hell_down_img = cc.Sprite.create(UiRes.button_small_blue_down);
                hell_down_img.color = cc.color.GRAY;
                hell_btn.setSelectedImage(hell_down_img);
                var hell_up_img = cc.Sprite.create(UiRes.button_small_blue_up);
                hell_up_img.color = cc.color.GRAY;
                hell_btn.setNormalImage(hell_up_img);
                NumUnit.initLabelWithStrParser(hell_btn.width / 2, hell_btn.height / 2, hell_btn, LANSTR.FightGoView_tabName03, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字
            }
        }
    },

    getDiffcult: function(index)
    {
        var difficult = index + 1;
        if(index == 3)
        {
            difficult = Chapter.DIFFICULT_FRIGHT;
        }

        return difficult;
    }, 

    getTabIndex: function(difficult)
    {
        var index = difficult - 1;
        if(difficult == Chapter.DIFFICULT_FRIGHT)
        {
            index = 3;
        }

        return index;
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this.btn_select == btn.tag)
            return;

        // 判断页签是否开启
        if (btn.tag == MAPCONST.TAB_ELITE && gamePlayer.team_lv < ConfigGlobalVar.DIFF_2_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.FightGoView_jingyingguanka + ConfigGlobalVar.DIFF_2_OPEN_LV + LANSTR.FightGoView_jikaifang);
            //            SoundManager.playEffect(res.selectNotBgm);
            return;
        }
        else if (btn.tag == MAPCONST.TAB_HELL && gamePlayer.team_lv < ConfigGlobalVar.DIFF_3_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.FightGoView_yingxiongguanka + ConfigGlobalVar.DIFF_3_OPEN_LV + LANSTR.FightGoView_jikaifang);
            //            SoundManager.playEffect(res.selectNotBgm);
            return;
        }

        var diff_value = btn.tag - this.btn_select; // 选择的页签 - 原页签 的值（用来计算id）
        var chapter_id = this._id + (diff_value * 1000);

        // 判断关卡是否可以打
        if (gameMap.findChapter(chapter_id).status == gameMap.NOTOPEN_STATUS || gameMap.findChapter(chapter_id).status == gameMap.DIFFICULT_STATUS)
        {
            NumUnit.prompts(LANSTR.FightGoView_weikaiqi);
            return;
        }

        cc.log("切换页签！！");

        this.btn_select = btn.tag;
        this._difficult = this.getDiffcult(btn.tag);
        this._id = chapter_id;
        this.img_select.x = this.common_btn.x + this.btn_select * 104;
        var tabName = NumUnit.stringParser(this.tabName[this.btn_select]);
        this.img_select_txt.setString(tabName);

        // 更改闯关信息
        this.init_data();
    },

    init_data: function() {
        //获取每日信息
        EventDispatcher.shared().addListener(SVRCMD.ChapterCountInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChapterCountInfo);
            var errorcode = pkgReader.getErrorCode(data);
            if (errorcode)
            {
                Loading.remove();
                if (errorcode == ERRORCODE.SEVER_ERROR)
                {
                    cc.log(pkgReader.getErrorMsg(data));
                }
                return;
            }

            this._count = data.data.todayCount;
            this._resetCount = data.data.resetCount;

            Netty.shared().sendPackage(SVRCMD.GetChapterPerDayCountMulti, [this._difficult]);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ChapterCountInfo, [this._id, this._difficult]);

        EventDispatcher.shared().addListener(SVRCMD.GetChapterPerDayCountMulti, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetChapterPerDayCountMulti);
            Loading.remove();
            var errorcode = pkgReader.getErrorCode(data);
            if (errorcode)
            {
                return;
            }

            this._multiple = data.data.multi + 1;
            this.init_content(this._id);
        }, this);
    },

    init_content: function(id) {
        if (this._panel)
        {
            this._panel.removeFromParent();
            this._panel = null;
        }

        this._panel = cc.Layer.create();
        this.addChild(this._panel, 3);
        this._panel.setPosition(0, 0);

        // 关卡名
        var title = NumUnit.initLabel(this.bg.x - 260, this.bg.height - 30, this._panel, Cache.languageConfig.FightGoView_titleSize, String(Config.chapter[id].name), cc.color.YELLOW);
        // 关卡简介
        var intro_bg = NumUnit.initImage(this.bg.x, this.bg.height - 60, MapRes.intro_bg, this._panel, 0, 0.5, 1);
        var intro = NumUnit.initLabel(this.bg.x - this.bg.width / 2 + 50, this.bg.height - 70, this._panel, 24, String(Config.chapter[id].intro), cc.color.WHITE, "", this.bg.width - 80, 0, 0, 1);
        if (intro.height >= 30)
            intro_bg.scaleY = 2;

        // 体力消耗
        NumUnit.initImage(this.bg.x - this.bg.width / 2 + 125, title.y - 165, MapRes.name_floor_3, this._panel);
        var sp_txt = NumUnit.initImage(this.bg.x - this.bg.width / 2 + 115, title.y - 160, MapRes.consumeTxt, this._panel);
        var sp_img = NumUnit.initImage(this.bg.x - this.bg.width / 2 + 230, sp_txt.y, UiRes.icon_food, this._panel);
        var sp_num_txt = NumUnit.initLabel(sp_img.x + 60, sp_txt.y, this._panel, 28, "x" + Config.chapter[id].cost_sp, cc.color.YELLOW);

        if (id > 50001 && id < 54000)
        {
            // 今日剩余次数
            var surplus_txt = NumUnit.initLabelWithStrParser(this.bg.x - 120, sp_txt.y, this._panel, LANSTR.FightGoView_surplus_txt, null, cc.color.YELLOW, null, 0, 0, 0);
            this._surplus_num_txt = NumUnit.initLabel(surplus_txt.x + Cache.languageConfig.FightGoView_surplusDx, surplus_txt.y, this._panel, Cache.languageConfig.FightGoView_surplusSize, "", cc.color.YELLOW, null, 0, 0, 0);
            this._lastCount = Config.chapter[id].per_day_count * this._multiple - this._count;
            if (this._lastCount < 0)
                this._lastCount = 0;
            this._surplus_num_txt.setString(this._lastCount + " / " + Config.chapter[id].per_day_count * this._multiple);

            // 重置按钮
            var _this = this;
            this._buy_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, function() {
                _this.buyFightCount(_this._resetCount);
            }, this._panel);
            this._buy_btn.setPosition(this.bg.x + this.bg.width / 2 - 250, surplus_txt.y);
            NumUnit.initLabelYellow(this._buy_btn.width / 2, this._buy_btn.height / 2, this._buy_btn, Cache.languageConfig.FightGoView_chongzhi, LANSTR.FightGoView_chongzhi);
            var menu_buy = cc.Menu.create(this._buy_btn);
            menu_buy.setPosition(0, 0);
            this._panel.addChild(menu_buy);
            this._buy_btn.setVisible(false);

            if (this._lastCount <= 0)
            {
                this._buy_btn.setVisible(true);
            }

            // 星星
            for (var i = 0; i < 3; i++)
            {
                NumUnit.initImage(this.bg.x - 50 + i * 60, title.y, UiRes.icon_star_dark, this._panel, 1);
            }
            if (gameMap.findChapter(id).star)
            {
                var starNum = gameMap.findChapter(id) ? gameMap.findChapter(id).star : 1;
                for (var i = 0; i < starNum; i++)
                {
                    NumUnit.initImage(this.bg.x - 50 + i * 60, title.y, UiRes.icon_star_light, this._panel, 2);
                }
            }

            this._cardImg = NumUnit.initImage(this.bg.x + this.bg.width / 2 - 105, 270, MapRes.card_shaodang, this._panel);
            this._mopup_num = NumUnit.initLabel(this.bg.x + this.bg.width / 2 - 90, 327, this._panel, 26, gamePlayer.findItemNum(40010), cc.color.WHITE);

            // 扫荡一次
            var mopup_btn = new cc.MenuItemImage(
                UiRes.button_small_up,
                UiRes.button_small_down,
                function() {
                    //                    if(gamePlayer.findItemNum(40010) <= 0){
                    //                        NumUnit.prompts(LANSTR.FightGoView_meiyousaodangjuan);
                    //                        return;
                    //                    }
                    if (gameMap.findChapter(id).star < 3)
                    {
                        NumUnit.prompts(LANSTR.FightGoView_weimansanxing);
                        return;
                    }
                    if (this._lastCount <= 0)
                    {
                        NumUnit.prompts(LANSTR.FightGoView_tiaozhancishu);
                        return;
                    }
                    if (gamePlayer.sp < gameMap.findChapter(id).config.cost_sp)
                    {
                        var targe = cc.director.getRunningScene();
                        NumUnit.confirm(LANSTR.FightGoView_buysp, function() {
                            var shop = new ShopSp();
                            targe.addChild(shop, 27);
                        });
                        return;
                    }
                    if (gamePlayer.findItemNum(40010) <= 0)
                    {
                        if (gamePlayer.vip_lv >= 5)
                        {
                            var _this = this;
                            var stone = 5;
                            if (gamePlayer.stone >= stone)
                            {
                                NumUnit.confirm(LANSTR.FightGoView_meiyoushiyong + stone + LANSTR.FightGoView_zuanshisaodang, function() {
                                    var layer = new MopupView(id, _this._difficult, 1);
                                    _this._targe.addChild(layer, 27); // 加至主场景 res_main
                                });
                            } else
                            {
                                var targe = cc.director.getRunningScene();
                                NumUnit.confirm(LANSTR.FightGoView_zuanshibuzushifoubuy, function() {
                                    var shop = new ShopStone();
                                    targe.addChild(shop, 27);
                                });
                            }
                        } else
                        {
                            NumUnit.prompts(LANSTR.FightGoView_meiyousaodangjuan);
                        }
                        return;
                    }
                    cc.log("扫荡");
                    var layer = new MopupView(id, this._difficult, 1);
                    this._targe.addChild(layer, 27); // 加至主场景 res_main
                }, this);
            mopup_btn.setPosition(this.bg.x + this.bg.width / 2 - 105, 205);
            this._mopupTxtOnce = NumUnit.initLabelWithStrParser(mopup_btn.width / 2, mopup_btn.height / 2, mopup_btn, LANSTR.FightGoView_mopupTxtOnce, null, null, null, 0, 0, null, null, gameColor.btn_yellow, 3);

            // 扫荡多次
            if (this._lastCount < gamePlayer.findItemNum(40010))
            {
                if (this._lastCount >= 10)
                    this._moreNum = 10;
                else
                    this._moreNum = this._lastCount;
            } else
            {
                if (gamePlayer.findItemNum(40010) >= 10)
                    this._moreNum = 10;
                else if (gamePlayer.findItemNum(40010) > 0 && gamePlayer.findItemNum(40010) < 10)
                    this._moreNum = gamePlayer.findItemNum(40010);
                else
                {
                    if (this._lastCount <= 10)
                        this._moreNum = this._lastCount;
                    else
                        this._moreNum = 10;
                }
            }
            var mopup_more_btn = new cc.MenuItemImage(
                UiRes.button_small_up,
                UiRes.button_small_down,
                function() {
                    //                    if(gamePlayer.findItemNum(40010) <= 0){
                    //                        NumUnit.prompts(LANSTR.FightGoView_meiyousaodangjuan);
                    //                        return;
                    //                    }
                    if (gameMap.findChapter(id).star < 3)
                    {
                        NumUnit.prompts(LANSTR.FightGoView_weimansanxing);
                        return;
                    }
                    if (this._lastCount <= 0)
                    {
                        NumUnit.prompts(LANSTR.FightGoView_tiaozhancishu);
                        return;
                    }
                    if (gamePlayer.sp < (gameMap.findChapter(id).config.cost_sp) * this._moreNum)
                    {
                        var targe = cc.director.getRunningScene();
                        NumUnit.confirm(LANSTR.FightGoView_buysp, function() {
                            var shop = new ShopSp();
                            targe.addChild(shop, 27);
                        });
                        return;
                    }
                    if (gamePlayer.findItemNum(40010) <= 0)
                    {
                        if (gamePlayer.vip_lv >= 5)
                        {
                            var _this = this;
                            var stone = 5 * this._moreNum;
                            if (gamePlayer.stone >= stone)
                            {
                                NumUnit.confirm(LANSTR.FightGoView_meiyoushiyong + stone + LANSTR.FightGoView_zuanshisaodang, function() {
                                    var layer = new MopupView(id, _this._difficult, _this._moreNum);
                                    _this._targe.addChild(layer, 27); // 加至主场景 res_main
                                });
                            } else
                            {
                                var targe = cc.director.getRunningScene();
                                NumUnit.confirm(LANSTR.FightGoView_zuanshibuzushifoubuy, function() {
                                    var shop = new ShopStone();
                                    targe.addChild(shop, 27);
                                });
                            }
                        } else
                        {
                            NumUnit.prompts(LANSTR.FightGoView_meiyousaodangjuan);
                        }
                        return;
                    }
                    cc.log("扫荡" + this._moreNum + "次");
                    var layer = new MopupView(id, this._difficult, this._moreNum);
                    this._targe.addChild(layer, 27);
                }, this);
            mopup_more_btn.setPosition(mopup_btn.x, mopup_btn.y + 65);
            this._mopupTxtMore = NumUnit.initLabelWithStrParser(mopup_more_btn.width / 2, mopup_more_btn.height / 2, mopup_more_btn, LANSTR.FightGoView_saodang, [this._moreNum], null, null, 0, 0, null, null, gameColor.btn_yellow, 3);

            this._menu_mopup = cc.Menu.create(mopup_btn, mopup_more_btn);
            this._menu_mopup.setPosition(0, 0);
            this._panel.addChild(this._menu_mopup);

            if (gameMap.findChapter(id).star < 3)
            {
                this._cardImg.visible = false;
                this._menu_mopup.visible = false;
                this._mopup_num.visible = false;
            }
        }

        if (this._difficult == Chapter.DIFFICULT_TRIAL ||
            this._difficult == Chapter.DIFFICULT_TRAIN ||
            this._difficult == Chapter.DIFFICULT_TAILS) {
            // 忍者试炼
            // 获取星星数量

            // 底板和道具数量
            this._cardImg = NumUnit.initImage(this.bg.x + this.bg.width / 2 - 105, 270, MapRes.card_shaodang, this._panel);
            this._mopup_num = NumUnit.initLabel(this.bg.x + this.bg.width / 2 - 90, 327, this._panel, 26, gamePlayer.findItemNum(ConfigGlobalVar.SWEEP_SPECIAL_COST_ITEM_ID), cc.color.WHITE);

            // 扫荡一次
            var mopup_btn = new cc.MenuItemImage(
                UiRes.button_small_up,
                UiRes.button_small_down,
                function() {
                    if (gameMap.findChapter(id).star < 3)
                    {
                        NumUnit.prompts(LANSTR.FightGoView_weimansanxing);
                        return;
                    }
                    if (this._per_day_count <= 0)
                    {
                        NumUnit.prompts(LANSTR.FightGoView_tiaozhancishu);
                        return;
                    }
                    if (gamePlayer.sp < gameMap.findChapter(id).config.cost_sp)
                    {
                        var targe = cc.director.getRunningScene();
                        NumUnit.confirm(LANSTR.FightGoView_buysp, function() {
                            var shop = new ShopSp();
                            targe.addChild(shop, 27);
                        });
                        return;
                    }
                    if (gamePlayer.findItemNum(ConfigGlobalVar.SWEEP_SPECIAL_COST_ITEM_ID) < ConfigGlobalVar.SWEEP_SPECIAL_COST_ITEM_NUM)
                    {
                        if (gamePlayer.vip_lv >= 5)
                        {
                            var _this = this;
                            var stone = ConfigGlobalVar.SWEEP_SPECIAL_COST_STONE_NUM;
                            if (gamePlayer.stone >= stone)
                            {
                                NumUnit.confirm(LANSTR.FightGoView_meiyoushiyong + stone + LANSTR.FightGoView_zuanshisaodang, function() {
                                    var layer = new MopupView(id, _this._difficult, 1, 1);
                                    _this._targe.addChild(layer, 27); // 加至主场景 res_main
                                });
                            } else
                            {
                                var targe = cc.director.getRunningScene();
                                NumUnit.confirm(LANSTR.FightGoView_zuanshibuzushifoubuy, function() {
                                    var shop = new ShopStone();
                                    targe.addChild(shop, 27);
                                });
                            }
                        } else
                        {
                            NumUnit.prompts(LANSTR.FightGoView_meiyousaodangjuan);
                        }
                        return;
                    }
                    cc.log("特殊扫荡");
                    var layer = new MopupView(id, this._difficult, 1, 1);
                    this._targe.addChild(layer, 27); // 加至主场景 res_main
                }, this);
            mopup_btn.setPosition(this.bg.x + this.bg.width / 2 - 105, 270);
            this._mopupTxtOnce = NumUnit.initLabelWithStrParser(mopup_btn.width / 2, mopup_btn.height / 2, mopup_btn, LANSTR.FightGoView_mopupTxtOnce, null, null, null, 0, 0, null, null, gameColor.btn_yellow, 3);

            this._menu_mopup = cc.Menu.create(mopup_btn);
            this._menu_mopup.setPosition(0, 0);
            this._panel.addChild(this._menu_mopup);

            // 消耗提示
            this._menu_intro = NumUnit.initLabel(this.bg.x + this.bg.width / 2 - 88, 215, this._panel, 24, cc.formatStr(LANSTR.Saodangquan_cost, ConfigGlobalVar.SWEEP_SPECIAL_COST_ITEM_NUM), cc.color.YELLOW, "", this._cardImg.width + 20, 0, 0.5, 1);

            var starNum = gameMap.findChapter(id) ? gameMap.findChapter(id).star : 0;
            if (starNum == null || starNum < 3) {
                this._cardImg.visible = false;
                this._menu_mopup.visible = false;
                this._mopup_num.visible = false;
                this._menu_intro.visible = false;
            }
        }

        // 敌方阵容
        NumUnit.initImage(this.bg.x - this.bg.width / 2 + 125, sp_txt.y - 125, MapRes.name_floor_3, this._panel);
        var enemy_txt = NumUnit.initImage(sp_txt.x, sp_txt.y - 120, MapRes.enemyTxt, this._panel);

        var wave_arr = [];
        for (var index in Config.chapter_npc[id][this._difficult])
        {
            wave_arr = Config.chapter_npc[id][this._difficult][index];
        }

        wave_arr.sort(function(obj1, obj2) {
            if (obj1.isboss < obj2.isboss)
                return -1;
            else
                return 1;
        });
        var hero_arr = [];
        for (var i = 0; i < wave_arr.length; i++)
        {
            var hero = new Hero(Config.hero[wave_arr[i].hero_id]);
            hero.quality = wave_arr[i].hero_quality;
            hero.isboss = wave_arr[i].isboss;
            hero.level = wave_arr[i].hero_level;
            hero_arr.push(hero);
        }

        var len = hero_arr.length;
        for (var i = 0; i < len; i++)
        {
            var npcItem = new FightGoNpcItem(hero_arr[i]);
            npcItem.anchorX = 0;
            npcItem.anchorY = 0;
            this._panel.addChild(npcItem, 3);

            if (hero_arr[i].isboss)
            {    // 为boss
                npcItem.setScale(1.1);
                npcItem.x = this.bg.x - this.bg.width / 2 + 240 + i * 105 + 10;
                npcItem.y = this.bg.y - 35;
            } else
            {
                npcItem.setScale(0.9);
                npcItem.x = this.bg.x - this.bg.width / 2 + 240 + i * 105;
                npcItem.y = this.bg.y - 45;
            }
        }

        // 可能获得
        NumUnit.initImage(this.bg.x - this.bg.width / 2 + 125, sp_txt.y - 255, MapRes.name_floor_3, this._panel);
        var get_txt = NumUnit.initImage(sp_txt.x, sp_txt.y - 250, MapRes.getTxt, this._panel);

        var box_id_arr = [];
        for (var i in Config.chapter_box[id])
        {
            box_id_arr.push(Config.chapter_box[id][i].box_id);
        }

        var box_arr = [];
        for (var j = 0; j < box_id_arr.length; j++)
        {
            for (var index in Config.box_drop[box_id_arr[j]])
            {
                if (box_id_arr[j] == Config.box_drop[box_id_arr[j]][index].box_id)
                    box_arr.push(Config.box_drop[box_id_arr[j]][index]);
            }
        }

        var len = box_arr.length;
        var list = []
        var lenTemp = len > 5 ? 5 : len // 如果列表大于5个，则只显示后5个

        for (var i = 0; i < lenTemp; i++)
        {
            list[i] = box_arr[i]
        }

        list.sort(function(a, b) {
            if (a.item_id < b.item_id)
                return -1;
            else
                return 1;
        });
        for (var i = 0; i < list.length; i++)
        {
            var dropItem = new FightGoDropItem(list[i]);
            dropItem.x = this.bg.x - this.bg.width / 2 + 240 + i * 105;
            dropItem.y = this.bg.y - 180;
            dropItem.anchorX = 0;
            dropItem.anchorY = 0;
            this._panel.addChild(dropItem, 4);
        }
    },

    // "Ải tiếp"/"Auto ải": KHÔNG chạy ngay trong ctor. Ctor chạy trong callback Netty của MapMainLayer khi
    // cc.director.getRunningScene() vẫn là Loading.loadscene (utils/Loading.js) ⇒ Loading.add()/runScene(
    // FightScene) chồng lên cảnh sắp cleanup ⇒ native iOS văng ở màn chọn ninja ải kế. Chờ layer vào cảnh
    // (onEnter) + cảnh onEnterTransitionDidFinish + 1 khung; chỉ chạy 1 lần; rời màn thì huỷ.
    onEnter: function() {
        this._super();
        if (this._autoNextHooked) return;
        this._autoNextHooked = true;
        if (NextStage.run) {       // từ màn thắng: "Ải tiếp"/"Auto ải" — qua đúng onNext (kiểm thể lực + lượt ngày)
            NextStage.run = false;
            NextStage.start = true;
            this._autoNextArmed = true;
            this._autoNextWait = 0;
            this.schedule(this._autoNextTick, 0);
        }
    },

    _autoNextTick: function() {
        if (!this._autoNextArmed) { this.unschedule(this._autoNextTick); return; }
        var p = this.getParent(), sc = cc.director.getRunningScene();
        var entered = this._isTransitionFinished || (p && p._isTransitionFinished) || (sc && sc._isTransitionFinished);
        this._autoNextWait = this._autoNextWait + 1;
        // _lastCount chỉ có sau khi server trả ChapterCountInfo (sendPackage ở initView) — chưa có thì
        // onNext thấy null <= 0 ⇒ NextStage.fail() ⇒ mất BeforeFight. Chờ dữ liệu, chặn trên ~5s.
        if (!entered && this._autoNextWait < 3) return;                    // cảnh chưa vào xong
        if (this._lastCount === null && this._autoNextWait < 300) return;  // chưa có số lượt còn lại
        this._autoNextArmed = false;
        this.unschedule(this._autoNextTick);
        if (!this.isRunning() || !p) { NextStage.fail(); return; }     // người chơi đã rời màn
        this.onNext();
    },

    // 更新界面上相关信息（如：挑战剩余次数、扫荡劵数量等）
    updataViewInfro: function(value) {
        this._lastCount = this._lastCount - value;
        if (this._lastCount < 0)
            this._lastCount = 0;
        this._surplus_num_txt.setString(this._lastCount + " / " + Config.chapter[this._id].per_day_count * this._multiple);
        this._mopup_num.setString(gamePlayer.findItemNum(40010));

        if (gameMap.findChapter(this._id).star < 3)
        {
            this._cardImg.visible = false;
            this._menu_mopup.visible = false;
            this._mopup_num.visible = false;
        }

        // 如果剩余次数为0，则显示购买按钮
        if (this._lastCount <= 0)
        {
            this._buy_btn.setVisible(true);
        } else
        {
            this._buy_btn.setVisible(false);
        }

        if (this._lastCount < gamePlayer.findItemNum(40010))
        {
            if (this._lastCount >= 10)
                this._moreNum = 10;
            else
                this._moreNum = this._lastCount;
        } else
        {
            if (gamePlayer.findItemNum(40010) >= 10)
                this._moreNum = 10;
            else if (gamePlayer.findItemNum(40010) > 0 && gamePlayer.findItemNum(40010) < 10)
                this._moreNum = gamePlayer.findItemNum(40010);
            else
            {
                if (this._lastCount <= 10)
                    this._moreNum = this._lastCount;
                else
                    this._moreNum = 10;
            }
        }
        this._mopupTxtMore.string = NumUnit.stringParser(LANSTR.FightGoView_saodang, this._moreNum);
    },

    updateViewInfoSepcial: function(value) {
        this._mopup_num.setString(gamePlayer.findItemNum(40010));
    },

    // 购买次数
    buyFightCount: function(resetCount) {
        var data = Config.goods2[9201][resetCount + 1];
        if (!data)
        {
            NumUnit.prompts(LANSTR.FightGoView_chongzhiyongwan);
            return;
        }
        var need_vip_lv = data.need_vip_lv;
        if (gamePlayer.vip_lv < need_vip_lv)
        {
            NumUnit.prompts(LANSTR.FightGoView_VIPdadao + need_vip_lv + LANSTR.FightGoView_caikechongzhi);
            return;
        }

        var layer = new BuyFightCountView(this._id, this._difficult, resetCount);
        this._targe.addChild(layer, 27);
    },

    onNext: function() {
        var chapterData = Config.chapter[this._id];
        if (!chapterData) { NextStage.fail(); return; }
        if (this._id > 50001 && this._id < 54000)
        {
            // 剩余次数判断
            if (this._lastCount <= 0)
            {
                NextStage.fail();
                NumUnit.prompts(LANSTR.FightGoView_tiaozhancishuyiman);
                return;
            }
        }
        // 体力判断
        if (gamePlayer.sp < chapterData.cost_sp)
        {
            NextStage.fail();
            var targe = cc.director.getRunningScene();
            NumUnit.confirm(LANSTR.FightGoView_buysp, function() {
                var shop = new ShopSp();
                targe.addChild(shop, 27);
            });
            return;
        }

        if (chapterData.difficult == Chapter.DIFFICULT_NORMAL || chapterData.difficult == Chapter.DIFFICULT_ELITE
            || chapterData.difficult == Chapter.DIFFICULT_HERO || chapterData.difficult == Chapter.DIFFICULT_FRIGHT)   // 55000以下为正常战斗
        {
            var layer = new FightEmbattleView(this._id, this._difficult);
            this._targe.addChild(layer, 26); // 加至主场景 res_main
            if (NextStage.start) {      // "Ải tiếp"/"Auto ải": vào trận luôn với đội đang chọn
                NextStage.start = false;
                layer.autoStart();
            }
        }
        else if (chapterData.difficult == Chapter.DIFFICULT_TRAIN || chapterData.difficult == Chapter.DIFFICULT_TAILS)   //55030-60000以内为活动战斗狩猎森林、讨伐尾兽
        {
            var layer = new EmbattlePanel(this._id, this._difficult);
            var target = cc.director.getRunningScene();
            target.addChild(layer);
        }
        else if (chapterData.difficult == Chapter.DIFFICULT_TRIAL)   // 55000-55030以内为活动战斗忍者试炼
        {
            var layer = new TrialsEmbattleView(this._id, this._difficult);
            var target = cc.director.getRunningScene();
            target.addChild(layer);
        }
    },

    onClose: function() {
        NinjaMainLayer.seeEquip = false;
        this._super();
    },

    onExit: function() {
        this._autoNextArmed = false;    // rời màn trước khung hoãn ⇒ huỷ "vào ải kế"
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_FightGoView);
        this._super();
    }
});
