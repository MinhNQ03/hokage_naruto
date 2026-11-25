/**
 * Created by YanNX on 2015/1/30.
 */

var LotteryView = BaseLayer.extend({

    _data: null,
    _ruleTxt: null, // 活动规则
    _titleTxt: null,
    _tabItem: null, //道具页签
    _tabCoin: null, //金币页签
    _tabItems: null,
    _endIndex: null, //抽中奖品索引
    _rollTimes: null,
    _mPreIndex: null,
    _awardLogs: null, //玩家获奖记录数组
    _awardItems: null, //当前转盘奖品数组
    _tabDiamond: null, //钻石页签
    _curTabIndex: null, //当前页签
    _consumeIcon: null,
    _endRewardLog: null, //抽中奖励记录
    _drawMaxTimes: null, //当前可抽次数
    _circleCenter: null,
    _curDrawTimes: null, //当前已抽次数
    _mCurrentTime: null,
    _selectedGrids: null, //选中格子数组
    _selectedIndex: null, //当前选中索引
    _mCurrentIndex: null,
    _allAwardItems: null,
    _isRollStarted: null, //抽奖开始状态
    _curLotteryData: null,
    _ruleScrollView: null,
    _awardContainer: null, //奖品显示层
    _btnStartDownImg: null,
    _awardRecordList: null, //获奖记录滚动条
    _lotteryTimesTxt: null, //抽奖次数文本
    _consumeAmountTxt: null, //消耗数量文本
    _isGoldBuyEnabled: null, //是否支持金币抽奖
    _isItemBuyEnabled: null, //是否支持道具抽奖
    _lotteryConsumeTxt: null, //抽奖消耗文本
    _isDiamondBuyEnabled: null, //是否支持钻石抽奖
    _touchDisableLayer: null, //触摸屏蔽层
    _disCount: 90, // 10连折扣
    _endRewardLogs: null, //抽中奖励记录

    ctor: function(data) {
        this._data = data;
        this._tabItems = [];
        this._awardLogs = [];
        this._awardItems = [];
        this._mCurrentTime = 0;
        this._selectedGrids = [];
        this._allAwardItems = [];
        this._isRollStarted = false;
        this._allAwardItems = this._data.items;
        this._curLotteryData = this._data.basic;
        this._super();
    },

    updateData: function(data) {
        this._data = data;
        this._allAwardItems = this._data.items;
        this._curLotteryData = this._data.basic;

        if (!this._data || !this._curLotteryData || !this._allAwardItems) return;
        if (this._curLotteryData.gold_enable)
        {
            this._isGoldBuyEnabled = true;
        }
        if (this._curLotteryData.item_enable)
        {
            this._isItemBuyEnabled = true;
        }
        if (this._curLotteryData.stone_enable)
        {
            this._isDiamondBuyEnabled = true;
        }
    },

    addRes: function() {
        this._super(res_lottery);
    },

    initLayer: function() {
        this._super();
        "use strict";
        var title_bg = NumUnit.initImage(WINSIZE.width / 2 - 80, WINSIZE.height / 2 + 270, LotteryConst.res_lottery_bg, this);
        var name = this._data.basic.name.split(";");
        this._titleTxt = NumUnit.initLabel(title_bg.width / 2, title_bg.height / 2, title_bg, 28, name[1]);
        //背景
        var turnTable = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, LotteryConst.res_turntable, this);

        // x10
        NumUnit.initImage(WINSIZE.width / 2+35, 25, resPlist.lottery_turntable_x10, turnTable);

        //圆点
        this._circleCenter = cc.p(turnTable.x - 110, turnTable.y - 13);
        //奖励容器
        this._awardContainer = cc.Sprite.create();
        this.addChild(this._awardContainer, 3);
        //关闭按钮
        NumUnit.initBtnClose(turnTable.x + turnTable.width / 2 - 80, turnTable.y + turnTable.height / 2 - 60, this, this.onClose, 2, this);

        for (var i = 0; i < 12; i++)
        {
            var angle = cc.degreesToRadians(LotteryConst.perAngle * i + 15);
            var posX = LotteryConst.itemRadius * Math.cos(angle) + this._circleCenter.x;
            var posY = LotteryConst.itemRadius * Math.sin(angle) + this._circleCenter.y;
            var frame = NumUnit.initImage(posX, posY, LotteryConst.res_reward_frame, this, 2);
            var gPosX = LotteryConst.gridRadius * Math.cos(angle) + this._circleCenter.x;
            var gPosY = LotteryConst.gridRadius * Math.sin(angle) + this._circleCenter.y;
            var grid = NumUnit.initImage(gPosX, gPosY, LotteryConst.res_grid_selected, this, 1);
            grid.rotation = 360 - (LotteryConst.perAngle * i + 15);
            this._selectedGrids.push({ grid: grid, frame: frame, isSelected: false });
        }

        //开始按钮选中图片
        this._btnStartDownImg = NumUnit.initImage(this._circleCenter.x, this._circleCenter.y, LotteryConst.res_btn_begin_down, this);
        this._btnStartDownImg.visible = false;

        //开始按钮监听
        var self = this;
        var isMoving = false;
        var posNow = null;
        var btn_start_rect = cc.rect(this._circleCenter.x - 80, this._circleCenter.y - 80, 160, 160);
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false,
            onTouchBegan: function(touch, event) {
                isMoving = false;
                if (self._isRollStarted)
                    return false;
                var target = event.getCurrentTarget();
                posNow = target.convertToNodeSpace(touch.getLocation());

                if (cc.rectContainsPoint(btn_start_rect, posNow))
                {
                    return true;
                }
                return false;
            },
            onTouchMoved: function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                if (Math.abs(locationInNode.x - posNow.x) > 10)
                    isMoving = true;
            },
            onTouchEnded: function() {
                if (isMoving)
                    return;
                self.startRoll();
            }
        });

        cc.eventManager.addListener(onTouch, this);

        //页签
        this._tabDiamond = new cc.MenuItemImage(LotteryConst.res_lottery_diamond_unselected, LotteryConst.res_diamond_selected, this.onSelectTab, this);
        this._tabDiamond.setPosition(this._circleCenter.x - 274, this._circleCenter.y - 74);
        this._tabItems.push(this._tabDiamond);
        this._tabItem = new cc.MenuItemImage(LotteryConst.res_lottery_item_unselected, LotteryConst.res_item_selected, this.onSelectTab, this);
        this._tabItem.setPosition(this._circleCenter.x - 254, this._circleCenter.y + 124);
        this._tabItems.push(this._tabItem);
        this._tabCoin = new cc.MenuItemImage(LotteryConst.res_lottery_coin_unselected, LotteryConst.res_coin_selected, this.onSelectTab, this);
        this._tabCoin.setPosition(this._circleCenter.x - 276, this._circleCenter.y + 22);
        this._tabItems.push(this._tabCoin);
        var tabMenu = new cc.Menu([this._tabDiamond, this._tabItem, this._tabCoin]);
        tabMenu.setPosition(0, 0);
        this.addChild(tabMenu);
        NumUnit.initImage(this._circleCenter.x - 260, this._circleCenter.y + 22, LotteryConst.res_label_txt, this);

        //默认初始选中格子
        this._selectedIndex = 0;
        this.updateSelectedGrid();
        //抽奖次数文本
        this._lotteryTimesTxt = NumUnit.initLabelBlack(this._circleCenter.x, this._circleCenter.y + 50, this, 20, "", cc.color.WHITE);
        //抽奖消耗文本
        this._lotteryConsumeTxt = NumUnit.initLabelBlack(this._circleCenter.x, this._circleCenter.y - 50, this, 14, LANSTR.LotteryView_consumeTxt, cc.color.WHITE);
        //抽奖消耗数量文本
        this._consumeAmountTxt = NumUnit.initLabelBlack(this._circleCenter.x, this._circleCenter.y - 75, this, 20, "", cc.color.WHITE, null, null, null, 0, 0.5);
        //消耗物品icon
        this._consumeIcon = cc.Sprite.create();
        this._consumeIcon.setPosition(this._circleCenter.x - 20, this._circleCenter.y - 75);
        this.addChild(this._consumeIcon, 4);

        var happyImg = NumUnit.initImage(this._circleCenter.x + 330, this._circleCenter.y + 205, LotteryConst.res_lottery_title, this);
        // 玩家获奖记录
        NumUnit.initImage(happyImg.x + 20, happyImg.y - 45, LotteryConst.res_label_record, this);
        // 活动规则
        // Nội dung khối "Quy tắc" CHỈ có từ server (`basic.descble`, phần sau dấu "$"/"%"). Mock chỉ gửi
        // một câu không có dấu phân cách nên trước đây vẫn vẽ tiêu đề + khung rỗng ⇒ người chơi thấy
        // "Quy tắc:" trống như màn lỗi (#127). Không có nguồn luật trong config/ngôn ngữ ⇒ KHÔNG bịa
        // luật: không có nội dung thì không vẽ khối này (LotteryView.ruleText).
        var rule = LotteryView.ruleText(this._data.basic);
        if (rule)
        {
            var ruleImg = NumUnit.initImage(happyImg.x - 20, happyImg.y - 225, LotteryConst.res_label_rules, this);

            // 规则滚动条
            this._ruleScrollView = ccui.ScrollView.create();
            this._ruleScrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
            this._ruleScrollView.setTouchEnabled(true);
            this._ruleScrollView.setSize(cc.size(220, 180));
            this._ruleScrollView.setPosition(ruleImg.x - 65, ruleImg.y - 200);
            this.addChild(this._ruleScrollView);
            this._ruleTxt = NumUnit.initLabel(5, 0, this._ruleScrollView, 18, rule, cc.color.WHITE, null, 0, 0, 0, 1);
            this._ruleTxt.setDimensions(cc.size(210, 0));
            var posHeight = Math.max(this._ruleTxt.height, 180);
            this._ruleTxt.setPosition(cc.p(5, posHeight));
            this._ruleScrollView.setInnerContainerSize(cc.size(220, posHeight));
        }

        // 玩家获奖滚动条
        this._awardRecordList = ccui.ListView.create();
        this._awardRecordList.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._awardRecordList.setTouchEnabled(true);
        this._awardRecordList.setSize(cc.size(300, 140));
        this._awardRecordList.x = this._circleCenter.x + 255;
        this._awardRecordList.y = this._circleCenter.y + 5;
        this.addChild(this._awardRecordList);

        this._touchDisableLayer = new cc.LayerColor(cc.color(0, 0, 0, 1));
        this.addChild(this._touchDisableLayer, 5);
        this._touchDisableLayer.visible = false;
        var layer = this._touchDisableLayer;
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function() {
                if (!layer.visible) return false;
                return true;
            }
        }), this._touchDisableLayer);


        // 10连按钮
        var btn = NumUnit.initButtonUI(UiRes.button_blue_up, UiRes.button_blue_down, function() {
            this.Drawx10();
        }, this);
        btn.setScale(0.9)

        btn.setPosition(WINSIZE.width / 2+200, 25);
        NumUnit.initLabel(btn.width/2, btn.height/2, btn, 26, (100 - this._disCount) + "%off",  cc.color.BLACK)
        turnTable.addChild(btn);

        // J420: nút Skip vòng quay (port Shinobi r0009) — xanh = bật, đỏ = tắt, chỉ trong phiên
        this._skipAnimation = false;
        this._skipButton = NumUnit.initButtonUI(UiRes.button_blue_up, UiRes.button_blue_down, this.toggleSkip, this);
        var skip = this._skipButton;
        skip.setScale(0.9);
        var skipWidth = skip.width * 0.9, discountWidth = btn.width * 0.9;
        var skipX = turnTable.width - 12 - skipWidth / 2;
        skip.setPosition(skipX, 25);
        btn.setPosition(skipX - skipWidth / 2 - 16 - discountWidth / 2, 25);
        this._skipLabel = NumUnit.initLabel(skip.width / 2, skip.height / 2, skip, 26, "Skip", cc.color.BLACK);
        turnTable.addChild(skip);
        this.updateSkipColor();

        this.commitData();
    },

    updateSkipColor: function() {
        this._skipButton.setColor(this._skipAnimation ? cc.color(75, 230, 75) : cc.color(245, 65, 65));
    },

    toggleSkip: function() {
        if (this._isRollStarted) return;
        this._skipAnimation = !this._skipAnimation;
        this.updateSkipColor();
    },

    commitData: function() {
        if (!this._data || !this._curLotteryData || !this._allAwardItems) return;
        if (this._curLotteryData.gold_enable)
        {
            this._isGoldBuyEnabled = true;
        } else
        {
            this._tabCoin.setColor(cc.color.BLACK);
        }
        if (this._curLotteryData.item_enable)
        {
            this._isItemBuyEnabled = true;
        } else
        {
            this._tabItem.setColor(cc.color.BLACK);
        }
        if (this._curLotteryData.stone_enable)
        {
            this._isDiamondBuyEnabled = true;
        } else
        {
            this._tabDiamond.setColor(cc.color.BLACK);
        }
        //默认初始页签
        if (this._isItemBuyEnabled)
        {
            this._curTabIndex = LotteryConst.tab_item_index;
            this._tabItem.selected();
        } else
        {
            if (this._isGoldBuyEnabled)
            {
                this._curTabIndex = LotteryConst.tab_coin_index;
                this._tabCoin.selected();
            } else
            {
                this._curTabIndex = LotteryConst.tab_diamond_index;
                this._tabDiamond.selected();

            }
        }

        EventDispatcher.shared().addListener(SVRCMD.LuckyLogs, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.LuckyLogs);
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode)
            {
                return;
            }
            this._awardLogs = data.data.logs;
            this.updateAwardLog();
        }, this);

        Netty.shared().sendPackage(SVRCMD.LuckyLogs, [this._curLotteryData.id]);

        // 时时动态
        EventDispatcher.shared().addListener(SVRCMD.Lantern, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var lantern = data.data && data.data.lantern;
            if (!lantern || !lantern.params) return;
            if (lantern.params[2] == gamePlayer.id)
                return;

            if (data.data.lantern.type != 12)    // 12为抽奖类型
                return;
            var lantern = data.data.lantern
            if (!lantern) return
            var obj = {};
            obj.player_name = lantern.params[0];
            var item = Config.item[lantern.params[1]] || Config.equip[lantern.params[1]]
            obj.item = (item && item.name) || "";


            var logSprite = this.createLogItem(obj);
            this._awardRecordList.pushBackCustomItem(logSprite);
            this._awardRecordList.refreshView();
            this._awardRecordList.jumpToPercentVertical(100);
        }, this);

        this.updateTabSelect();
    },

    /**
     * 更新获奖名单
     */
    updateAwardLog: function() {
        for (var i = 0; i < this._awardLogs.length; i++)
        {
            var log = this._awardLogs[i];
            var logSprite = this.createLogItem(log);
            this._awardRecordList.pushBackCustomItem(logSprite);
        }
        this._awardRecordList.refreshView();
        this._awardRecordList.jumpToPercentVertical(100);
    },

    getRewardIntro: function(rewardData, itemId) {
        var intro = "";
        if (!rewardData) { return ""; }
        switch (rewardData.item_type)
        {
            case ActiveItem.TYPE_ITEM:
                var item = Config.item[itemId]|| ""
                var intro = (item && item.name) || "";
                intro = LANSTR.item + " " + intro;
                break
            case ActiveItem.TYPE_EQUIP:
                var item = Config.equip[itemId]|| ""
                var intro = (item && item.name) || "";
                intro = LANSTR.item + " " + intro;
                break;
            case ActiveItem.TYPE_GOLD:
                intro = LANSTR.gold;
                break;
            case ActiveItem.TYPE_STONE:
                intro = LANSTR.stone;
                break;
            case ActiveItem.TYPE_SP:
                intro = LANSTR.sp;
                break;
            case ActiveItem.TYPE_PK:
                intro = LANSTR.ninjacoin;
                break;
            case ActiveItem.TYPE_PK2:
                intro = LANSTR.shadowcoin;
                break;
            case ActiveItem.TYPE_WORLD:
                intro = LANSTR.warcoin;
                break;
            case ActiveItem.TYPE_UNION:
                intro = LANSTR.unioncoin;
                break;
            case ActiveItem.TYPE_TEAMEXP:
                intro = LANSTR.GiftView_teamexp;
                break;
        }
        return intro;
    },

    /**
     * 获取奖励icon
     * @param reward
     * @returns {cc.Sprite}
     */
    getRewardIcon: function(reward) {
        var iconImg = null;
        var rewardSprite = cc.Sprite.create();
        switch (reward.item_type)
        {
            case ActiveItem.TYPE_ITEM:
                var item = Config.item[reward.item_id];
                iconImg = NumUnit.getIconImageByData(item);
                if (iconImg) {
                    rewardSprite.addChild(iconImg);
                    PromptBoxManager.instance().addPrompBoxToTarget(rewardSprite, item);
                }
                break;
            case ActiveItem.TYPE_EQUIP:
                var equip = Config.equip[reward.item_id];
                iconImg = NumUnit.getIconImageByData(equip);
                if (iconImg) {
                    rewardSprite.addChild(iconImg);
                    PromptBoxManager.instance().addPrompBoxToTarget(rewardSprite, equip);
                }
                break;
            case ActiveItem.TYPE_GOLD:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), rewardSprite);
                break;
            case ActiveItem.TYPE_STONE:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), rewardSprite);
                break;
            case ActiveItem.TYPE_SP:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP), rewardSprite);
                break;
            case ActiveItem.TYPE_PK:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), rewardSprite);
                break;
            case ActiveItem.TYPE_PK2:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), rewardSprite);
                break;
            case ActiveItem.TYPE_WORLD:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR), rewardSprite);
                break;
            case ActiveItem.TYPE_UNION:
                iconImg = NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_UNION), rewardSprite);
                break;
            case ActiveItem.TYPE_TEAMEXP:
                iconImg = NumUnit.initImage(0, 0, UiRes.icon_exp, rewardSprite);
                break;
        }
        if (!iconImg) {
            NumUnit.initLabel(0, 0, rewardSprite, 14, "#" + reward.item_id);
        }
        // 数量
        if (reward.item_amount)
        {
            NumUnit.initLabelBlack((iconImg ? iconImg.x : 0) + 10, -34, rewardSprite, 24, "×" + reward.item_amount, cc.color.WHITE);
        }
        return rewardSprite;
    },

    /**
     * 选中页签
     * @param target
     */
    onSelectTab: function(target) {
        if (target.isSelected()) return;
        var lotteryData = null
        switch (target)
        {
            case this._tabDiamond:
                lotteryData = ActivityDataManager.instance().getStoneZhuan()
                lotteryData && this.updateData(lotteryData)
                if (!this._isDiamondBuyEnabled)
                {
                    NumUnit.prompts(LANSTR.LotteryView_diamondNotSupported);
                    return;
                }
                this._curTabIndex = LotteryConst.tab_diamond_index;
                break;
            case this._tabItem:
                lotteryData = ActivityDataManager.instance().getItemZhuan()
                lotteryData && this.updateData(lotteryData)
                if (!this._isItemBuyEnabled)
                {
                    NumUnit.prompts(LANSTR.LotteryView_itemNotSupported);
                    return;
                }
                this._curTabIndex = LotteryConst.tab_item_index;
                break;
            case this._tabCoin:
                lotteryData = ActivityDataManager.instance().getGoldZhuan()
                lotteryData && this.updateData(lotteryData)
                if (!this._isGoldBuyEnabled)
                {
                    NumUnit.prompts(LANSTR.LotteryView_coinNotSupported);
                    return;
                }
                this._curTabIndex = LotteryConst.tab_coin_index;
                break;
        }
        for (var i in this._tabItems)
        {
            this._tabItems[i].unselected();
            this._tabItems[i].setColor(cc.color.BLACK);
        }
        target.setColor(cc.color.WHITE)
        target.selected();

        this.updateTabSelect();
    },

    /**
     * 更新页签数据
     */
    updateTabSelect: function() {
        this._awardItems.length = 0;
        var i;
        for (i = 0; i < this._allAwardItems.length; i++)
        {
            if (this._allAwardItems[i].lucky_type == this._curTabIndex)
            {
                this._awardItems.push(this._allAwardItems[i]);
            }
        }
        if (!this._awardItems.length) return;
        this._awardContainer.removeAllChildren();
        for (i = 0; i < this._awardItems.length; i++)
        {
            var reward = this._awardItems[i];
            var rewardSprite = this.getRewardIcon(reward);
            rewardSprite.setScale(0.7);
            reward.index = i;
            var angle = cc.degreesToRadians(LotteryConst.perAngle * i + 15);
            var posX = LotteryConst.itemRadius * Math.cos(angle) + this._circleCenter.x;
            var posY = LotteryConst.itemRadius * Math.sin(angle) + this._circleCenter.y;
            rewardSprite.setPosition(cc.p(posX, posY));
            this._awardContainer.addChild(rewardSprite);
        }
        this.updateConsumeTxt();

    },

    /**
     * 更新抽奖次数和消耗文本
     */
    updateConsumeTxt: function() {
        this._consumeIcon.removeAllChildren();
        if (this._curTabIndex == LotteryConst.tab_coin_index)
        {
            this._curDrawTimes = this._data.consume.gold;
            this._drawMaxTimes = this._curLotteryData.gold_limit;
            NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), this._consumeIcon);
            this._consumeAmountTxt.string = this._curLotteryData.gold_cost;
        } else if (this._curTabIndex == LotteryConst.tab_item_index)
        {
            this._curDrawTimes = this._data.consume.item;
            this._drawMaxTimes = this._curLotteryData.item_limit;
            var itemIcon = NumUnit.getIconImageByData(Config.item[this._curLotteryData.item_id]);
            if (itemIcon) {
                itemIcon.setScale(0.6);
                this._consumeIcon.addChild(itemIcon);
            } else {
                NumUnit.initLabel(0, 0, this._consumeIcon, 14, "#" + this._curLotteryData.item_id);
            }
            this._consumeAmountTxt.string = "x" + this._curLotteryData.item_amount;
        } else if (this._curTabIndex == LotteryConst.tab_diamond_index)
        {
            this._curDrawTimes = this._data.consume.stone;
            this._drawMaxTimes = this._curLotteryData.stone_limit;
            NumUnit.initImage(0, 0, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), this._consumeIcon);
            this._consumeAmountTxt.string = this._curLotteryData.stone_cost;
        }

        this._consumeIcon.setScale(0.5);
        this._lotteryTimesTxt.string = LANSTR.LotteryView_countTxt + this._curDrawTimes;
    },

    /**
     * 更新当前选中格子
     */
    updateSelectedGrid: function() {
        var selectedItem = this._selectedGrids[this._selectedIndex];
        if (!selectedItem) return;
        for (var i in this._selectedGrids)
        {
            var item = this._selectedGrids[i];
            item.grid.visible = false;
            item.frame.visible = false;
            item.isSelected = false;
        }
        selectedItem.isSelected = true;
        selectedItem.grid.visible = true;
        selectedItem.frame.visible = true;
    },

    /**
     * 开始抽奖
     */
    startRoll: function() {
        if (this._curDrawTimes >= this._drawMaxTimes)
        {
            NumUnit.prompts(LANSTR.LotteryView_timesLimit);
            return;
        }
        if (this._curTabIndex == LotteryConst.tab_coin_index)
        {
            if (gamePlayer.gold < this._curLotteryData.gold_cost)
            {
                NumUnit.prompts(LANSTR.LotteryView_coinNotEnough);
                return;
            }
        }
        if (this._curTabIndex == LotteryConst.tab_diamond_index)
        {
            if (gamePlayer.stone < this._curLotteryData.stone_cost)
            {
                NumUnit.prompts(LANSTR.LotteryView_diamondNotEnough);
                return;
            }
        }
        if (this._curTabIndex == LotteryConst.tab_item_index)
        {
            if (gamePlayer.findItemNum(this._curLotteryData.item_id) < this._curLotteryData.item_amount)
            {
                NumUnit.prompts(LANSTR.LotteryView_itemNotEnough);
                return;
            }
        }
        EventDispatcher.shared().addListener(SVRCMD.Lucky, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Lucky);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode)
            {
                return;
            }
            this._isRollStarted = true;
            this._mPreIndex = 0;
            this._mCurrentTime = 0;
            this._mCurrentIndex = 0;
            this._endRewardLog = data.data.logs[0];

            this._endIndex = this.getRewardItem(this._endRewardLog.seq).index; //抽中奖品索引
            this._btnStartDownImg.visible = true;
            this._touchDisableLayer.visible = true;
            this._rollTimes = LotteryConst.gridMaxIndex - this._endIndex + 1 + this._selectedIndex + LotteryConst.gridSum * 3;
            if (this._skipAnimation) {
                this._selectedIndex = this._endIndex;
                this.updateSelectedGrid();
                this.onRollEnd();
            } else this.schedule(this.updateGrid);

            Netty.shared().sendPackage(SVRCMD.PlayerLuckyInfo, [this._curLotteryData.id]);

        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.Lucky, [this._curLotteryData.id, this._curTabIndex, 1]);

        EventDispatcher.shared().addListener(SVRCMD.PlayerLuckyInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerLuckyInfo);
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode)
            {
                return;
            }
            this._data.consume = data.data;
            this.updateConsumeTxt();
        }, this);
    },


    // 10 连
    Drawx10: function() {
        if(this._isRollStarted)
            return;

        if (this._curDrawTimes + 10 > this._drawMaxTimes)
        {
            NumUnit.prompts(LANSTR.LotteryView_timesLimit);
            return;
        }

        if (this._curTabIndex == LotteryConst.tab_coin_index)
        {
            if (gamePlayer.gold < (this._curLotteryData.gold_cost * 10 * this._disCount / 100))
            {
                NumUnit.prompts(LANSTR.LotteryView_coinNotEnough);
                return;
            }
        }
        if (this._curTabIndex == LotteryConst.tab_diamond_index)
        {
            if (gamePlayer.stone < (this._curLotteryData.stone_cost * 10 * this._disCount / 100))
            {
                NumUnit.prompts(LANSTR.LotteryView_diamondNotEnough);
                return;
            }
        }
        if (this._curTabIndex == LotteryConst.tab_item_index)
        {
            if (gamePlayer.findItemNum(this._curLotteryData.item_id) < (this._curLotteryData.item_amount* 10 * this._disCount / 100))
            {
                NumUnit.prompts(LANSTR.LotteryView_itemNotEnough);
                return;
            }
        }
        EventDispatcher.shared().addListener(SVRCMD.Lucky, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Lucky);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode)
            {
                return;
            }

            this._endRewardLogs = data.data.logs;
            if(this._endRewardLogs)
            {

                this._isRollStarted = true;
                this._mPreIndex = 0;
                this._mCurrentTime = 0;
                this._mCurrentIndex = 0;
                this._endRewardLog = data.data.logs[0];

                this._endIndex = this.getRewardItem(this._endRewardLog.seq).index; //抽中奖品索引
                this._btnStartDownImg.visible = true;
                this._touchDisableLayer.visible = true;
                this._rollTimes = LotteryConst.gridMaxIndex - this._endIndex + 1 + this._selectedIndex + LotteryConst.gridSum * 3;
                if (this._skipAnimation) {
                    this._selectedIndex = this._endIndex;
                    this.updateSelectedGrid();
                    this.onDrawx10End();
                } else this.schedule(this.updateGridX10);
            }


            Netty.shared().sendPackage(SVRCMD.PlayerLuckyInfo, [this._curLotteryData.id]);
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.Lucky, [this._curLotteryData.id, this._curTabIndex, 10]);

        EventDispatcher.shared().addListener(SVRCMD.PlayerLuckyInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerLuckyInfo);
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode)
            {
                return;
            }
            this._data.consume = data.data;
            this.updateConsumeTxt();
        }, this);
    },

    /**
     * 每帧调用更新抽奖
     * @param dt
     */
    updateGrid: function(dt) {
        this._mCurrentTime += dt;
        if (this._mCurrentTime >= LotteryConst.totalTime)
        {
            this._mCurrentTime = LotteryConst.totalTime;
        }

        var ratio = this._mCurrentTime / LotteryConst.totalTime;
        var radians = ratio * Math.PI / 2;
        this._mCurrentIndex = Math.floor(this._rollTimes * Math.sin(radians));
        var dIndex = this._mCurrentIndex - this._mPreIndex;
        if (dIndex > 0)
        {
            this._selectedIndex -= dIndex;
            if (this._selectedIndex < 0)
            {
                this._selectedIndex += LotteryConst.gridSum;
            }
            this._mPreIndex = this._mCurrentIndex;
            this.updateSelectedGrid();
        }

        if (this._mCurrentIndex >= this._rollTimes)
        {
            this._selectedIndex = this._endIndex;
            this._mCurrentIndex = this._rollTimes;
            this.updateSelectedGrid();
            this.onRollEnd();
        }
    },


    /**
     * 每帧调用更新抽奖
     * @param dt
     */
    updateGridX10: function(dt) {
        this._mCurrentTime += dt;
        if (this._mCurrentTime >= LotteryConst.totalTime)
        {
            this._mCurrentTime = LotteryConst.totalTime;
        }

        var ratio = this._mCurrentTime / LotteryConst.totalTime;
        var radians = ratio * Math.PI / 2;
        this._mCurrentIndex = Math.floor(this._rollTimes * Math.sin(radians));
        var dIndex = this._mCurrentIndex - this._mPreIndex;
        if (dIndex > 0)
        {
            this._selectedIndex -= dIndex;
            if (this._selectedIndex < 0)
            {
                this._selectedIndex += LotteryConst.gridSum;
            }
            this._mPreIndex = this._mCurrentIndex;
            this.updateSelectedGrid();
        }

        if (this._mCurrentIndex >= this._rollTimes)
        {
            this._selectedIndex = this._endIndex;
            this._mCurrentIndex = this._rollTimes;
            this.updateSelectedGrid();
        }

        if(this._mCurrentIndex == this._rollTimes - 1)
        {
            this.onDrawx10End();
        }
    },


    /**
     * 抽奖结束
     */
    onRollEnd: function() {
        this._isRollStarted = false;
        this._btnStartDownImg.visible = false;
        this._touchDisableLayer.visible = false;
        this.unschedule(this.updateGrid);
        if (!this._skipAnimation) Loading.add();
        var showReward = function() {
            Loading.remove();
            var target = cc.director.getRunningScene();
            var rewardData = this.getRewardItem(this._endRewardLog.seq);
            var rewardIcon = this.getRewardIcon(rewardData);

            var intro = this.getRewardIntro(rewardData, this._endRewardLog.item)
            var rewardView = new LotteryRewardView(rewardIcon, intro);
            target.addChild(rewardView, NumUnit.topZ());
        };
        if (this._skipAnimation) showReward.call(this);
        else this.scheduleOnce(showReward, 0.8);

        var logSprite = this.createLogItem(this._endRewardLog);
        this._awardRecordList.pushBackCustomItem(logSprite);
        this._awardRecordList.refreshView();
        this._awardRecordList.jumpToPercentVertical(100);
    },


    /**
     * 10连抽奖结束
     */
    onDrawx10End: function() {
        this._isRollStarted = false;
        this._btnStartDownImg.visible = false;
        this._touchDisableLayer.visible = false;
        this.unschedule(this.updateGridX10);
        if (!this._skipAnimation) Loading.add();
        var showReward = function() {
            Loading.remove();

            var rewardList = [];
            for(var i = 0; i < this._endRewardLogs.length; i++)
            {
                var rewadLog = this._endRewardLogs[i];
                var rewardData = this.getRewardItem(rewadLog.seq);
                var rewardIcon = this.getRewardIcon(rewardData);
                var intro = this.getRewardIntro(rewardData, rewadLog.item)

                var reward = {}
                reward.icon = rewardIcon;
                reward.item = intro;
                rewardList.push(reward)
            }

            var target = cc.director.getRunningScene();
            var rewardView = new LotteryRewardViewX10(rewardList);
            target.addChild(rewardView, NumUnit.topZ());
        };
        if (this._skipAnimation) showReward.call(this);
        else this.scheduleOnce(showReward, 0.2);

        // var logSprite = this.createLogItem(this._endRewardLog);
        // this._awardRecordList.pushBackCustomItem(logSprite);
        // this._awardRecordList.refreshView();
        // this._awardRecordList.jumpToPercentVertical(100);
    },

    createLogItem: function(log) {
        var logLayout = ccui.Layout.create();
        var name = log.player_name;
        if (!log.player_name)
        {
            name = LANSTR.AboardView_txt_name;
        }
        var nameStr = cc.formatStr(LANSTR.LotteryView_congratulation, name);

        var rewardData = this.getRewardItem(log.seq)
        var intro = this.getRewardIntro(rewardData, log.item)

        var rewardItem = NumUnit.initLabel(0, 0, logLayout, 15, intro, gameColor.gold, null, null, null, 0, 0);
        rewardItem.setDimensions(cc.size(200, 0));
        var congratulationTxt = NumUnit.initLabel(0, rewardItem.height + 5, logLayout, 12, nameStr, cc.color.WHITE, null, null, null, 0, 0);
        logLayout.setContentSize(300, congratulationTxt.height + rewardItem.height + 10);
        return logLayout;
    },

    /**
     * 获取中奖物品
     * @returns {*}
     */
    getRewardItem: function(seq) {
        for (var i = 0; i < this._awardItems.length; i++)
        {
            var reward = this._awardItems[i];
            if (seq == reward.seq)
            {
                return reward;
            }
        }
    },

    onExit: function() {
        this._super();
        cc.eventManager.removeListeners(this);
        EventDispatcher.shared().removeListenerByDelgate(this);
    }

});

/**
 * Nội dung mục "Quy tắc" của vòng quay, đọc từ `basic.descble` của SERVER (LuckyInfo): phần SAU dấu
 * phân cách "$" (hoặc "%"), ";" = xuống dòng. Không có dấu phân cách / không có chuỗi ⇒ "" (không vẽ
 * khối rỗng — #127). Chỗ duy nhất đọc `descble`, giữ nguyên định dạng client đã dùng.
 */
LotteryView.ruleText = function (basic) {
    if (!basic || typeof basic.descble !== "string")
        return "";
    var parts = basic.descble.split("$");
    if (parts.length < 2)
        parts = basic.descble.split("%");
    if (parts.length < 2)
        return "";
    return String(parts[1] || "").replace(/;/ig, "\n");
};
