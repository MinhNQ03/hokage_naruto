/**
 * Created by chen36 on 2015/7/22.
 *
 * "活动界面右侧item"
 */
var ActivityItemRender = cc.Layer.extend({

    _data: null,
    _expTop: null,
    _total: null,

    _get_btn: null,
    _yetGet_btn: null,

    ctor: function(data) {
        this._super();

        this._data = data;
        this.init_bg();
    },

    init_bg: function() {
        var bg = NumUnit.initImage(0, 0, resPlist.activity_content, this);

        var intor = NumUnit.initLabel(-bg.width / 2 + 15, bg.height / 2 - 13, this, 22, this._data.intro, gameColor.gold, null, 360, 90, 0, 1);

        // 进度条
        var expBottom = NumUnit.initImage(185, 20, resPlist.activity_plan_bg, this);
        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(resPlist.activity_plan));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = expBottom.x;
        this._expTop.y = expBottom.y;
        this._expTop.midPoint = cc.p(0, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this.addChild(this._expTop);

        // 奖励详情按钮
        var details_btn = NumUnit.initButtonUI(resPlist.activity_details, resPlist.activity_details, this.toDetails, this);
        details_btn.setPosition(expBottom.x - 55, -30);
        this.addChild(details_btn);
        // 立即领取按钮
        this._get_btn = NumUnit.initButtonUI(resPlist.activity_get, resPlist.activity_get, this.toGetReward, this);
        this._get_btn.setPosition(expBottom.x + 55, details_btn.y);
        this.addChild(this._get_btn);
        this._get_btn.setVisible(false);
        // 已领取按钮
        this._yetGet_btn = NumUnit.initButtonUI(resPlist.activity_getyet, resPlist.activity_getyet, function() {
            NumUnit.prompts(LANSTR.ActivityItemRender_yetget);
        }, this);
        this._yetGet_btn.setPosition(expBottom.x + 55, details_btn.y);
        this.addChild(this._yetGet_btn);
        this._yetGet_btn.setVisible(false);
        // 立即参与按钮
        var join_btn = NumUnit.initButtonUI(resPlist.activity_join, resPlist.activity_join, this.toJoin, this);
        join_btn.setPosition(this._get_btn.x, details_btn.y);
        this.addChild(join_btn);
        join_btn.setVisible(false);

        var arr = this._data.conditions.split(",");
        if (this._data.types == ActiveView.TYPE_ITEM_EXCHANGE)
        {
            var arr_2 = arr[0].split(";");
            this._total = arr_2[0];
        } else if (this._data.types == ActiveView.TYPE_ONLY_SHOW)
        {
            expBottom.setVisible(false);
            this._expTop.setVisible(false);
            details_btn.setVisible(false);
            this._get_btn.setVisible(false);
            join_btn.setVisible(false);
        } else if (this._data.types == ActiveView.TYPE_ZUAN_PAN || this._data.types == ActiveView.TYPE_ZUAN_TREE)
        {
            join_btn.setPosition(185, 0);
        } else
        {
            this._total = arr[0];
        }

        var process_txt = NumUnit.initLabel(this._expTop.x, this._expTop.y, this, 24, this._data.process + "/" + this._total, null, null, null, null, 0.5, 0.5);
        process_txt.setVisible(false);
        if (!this._total)
        {
            this._expTop.setPercentage(0);
        } else
        {
            this._expTop.setPercentage(this._data.process / this._total * 100);
        }

        // 判断是否完成
        if (this._data.types != ActiveView.TYPE_ONLY_SHOW)
        {
            process_txt.setVisible(true);

            if (this._data.process >= this._total)
            {      // 已完成
                this._get_btn.setVisible(true);
                var lv = parseInt(arr[1]);
                if (this._data.types == ActiveView.TYPE_VIP_REWARD)
                { // 如果是VIP登录活动，要判断玩家VIP等级
                    if (gamePlayer.vip_lv < lv)
                        this._get_btn.setColor(cc.color.GRAY);
                } else if (this._data.types == ActiveView.TYPE_LOGIN_DAYS)
                { // 如果是小队等级登录活动，要判断玩家小队等级
                    if (gamePlayer.team_lv < lv)
                        this._get_btn.setColor(cc.color.GRAY);
                }
            } else
            {    // 未完成
                if (this._data.types == ActiveView.TYPE_TOTAL_RECHARG || this._data.types == ActiveView.TYPE_DAY_RECHARG
                    || this._data.types == ActiveView.TYPE_TIMES_RECHARG || this._data.types == ActiveView.TYPE_TOTAL_TIMES_RECHARG
                    || this._data.types == ActiveView.TYPE_RECHARGE_N_TIMES)
                {
                    join_btn.setVisible(true);
                } else
                {
                    if (this._data.types == ActiveView.TYPE_ITEM_EXCHANGE)
                    {
                        this._get_btn.setVisible(true);
                    } else
                    {
                        this._get_btn.setVisible(true);
                        this._get_btn.setColor(cc.color.GRAY);
                    }
                }
            }
        }

        // 是否已领取
        if (this._data.has_received == 1)
        {
            this._get_btn.setVisible(false);
            this._yetGet_btn.setVisible(true);
        }

        // 转盘特殊处理
        if (this._data.types == ActiveView.TYPE_ZUAN_PAN || this._data.types == ActiveView.TYPE_ZUAN_TREE)
        {
            expBottom.setVisible(false);
            this._expTop.setVisible(false);
            process_txt.setVisible(false);
            details_btn.setVisible(false);
            this._get_btn.setVisible(false);
            join_btn.setVisible(true);
        }

        if (this._data.items)
        {
            // 显示奖励图标
            var scale = 0.55;
            {
                // 奖励
                var scroll_W = 340;
                var scroll_H = 100;
                var len = this._data.items.length;

                // J204: cc.ScrollView cũ bật/tắt GL_SCISSOR riêng ⇒ phá clip của danh sách cha trên web.
                // Đủ chỗ (đa số dòng) ⇒ node thường, không cuộn/không clip; dài hơn khung ⇒ ccui.ScrollView ngang.
                // J288: dòng $800 "Nạp Mỗi Ngày" có 8 quà (thêm khung động 903) ⇒ dài hơn khung ⇒ rơi vào nhánh
                // ccui.ScrollView + SCISSOR, mà trên web nhánh đó phá clip danh sách cha ⇒ CẢ DẢI QUÀ BIẾN MẤT
                // (người dùng: "mốc 800$ không add hình cái khung"). Trên web: KHÔNG cuộn ngang, THU NHỎ dải
                // cho vừa khung (scale = min(0.55, scroll_W/contentW)) ⇒ mọi quà luôn thấy đủ. Native giữ nguyên.
                var contentW = len * 80 + 20;
                if (!cc.sys.isNative)
                    scale = Math.min(scale, scroll_W / Math.max(contentW, 1));
                var viewW = scroll_W / scale;
                var award_scroll = null;
                var award_box = null;
                // T223: iOS/Android dùng Y NGUYÊN code gốc (cc.ScrollView native không có lỗi scissor của web);
                // nhánh mới chỉ cho web. T204/T222 đổi trên native ⇒ hàng quà lệch xuống (ảnh iPhone 14/11).
                if (cc.sys.isNative)
                {
                    award_scroll = cc.ScrollView.create();
                    award_scroll.setDirection(cc.SCROLLVIEW_DIRECTION_HORIZONTAL);
                    award_scroll.setViewSize(cc.size(scroll_W / scale, scroll_H));
                    award_scroll.setContentSize(cc.size(Math.max(contentW, scroll_W / scale), scroll_H));
                    award_box = award_scroll;
                } else if (contentW <= viewW)
                {
                    award_scroll = new cc.Node();
                    award_box = award_scroll;
                } else
                {
                    award_scroll = ccui.ScrollView.create();
                    award_scroll.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
                    award_scroll.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
                    award_scroll.setAnchorPoint(cc.p(0, 0));   // ccui mặc định 0.5,0.5; cc.ScrollView cũ là 0,0
                    award_scroll.setSize(cc.size(viewW, scroll_H));
                    award_scroll.setInnerContainerSize(cc.size(contentW, scroll_H));
                    award_box = award_scroll;
                }
                // T222: GIỮ đúng -32 của bản gốc (cc.ScrollView anchor 0,0). T204 đổi -44 ⇒ cả hàng quà mọi
                // hoạt động lệch xuống 12px, đè tiêu đề dòng dưới, mất số lượng (ảnh người dùng 14/11).
                award_scroll.setPosition(intor.x, details_btn.y - 32);
                this.addChild(award_scroll);

                for(var i = 0; i < len; i++) {
                    var item = new ActiveItem(this._data.items[i]);
                    item.setPosition(i * 80 + 40, 55);
                    award_box.addChild(item);
                }

                award_scroll.scale = scale;
            }
        }

    },

    // 奖励详情
    toDetails: function() {
        var target = cc.director.getRunningScene();
        var layer = new RewardDetailsView(this._data);
        target.addChild(layer);
    },

    // 立即领取
    toGetReward: function() {
        if (this._data.types == ActiveView.TYPE_ITEM_EXCHANGE)
        {
            EventDispatcher.shared().dispatchEvent(EventConst.getActiveReward, [this._data]);
        } else
        {
            if (this._data.process >= this._total)
            {
                var arr = this._data.conditions.split(",");
                var lv = parseInt(arr[1]);
                if (this._data.types == ActiveView.TYPE_VIP_REWARD)
                { // 如果是VIP登录活动，要判断玩家VIP等级
                    if (gamePlayer.vip_lv < lv)
                    {
                        NumUnit.prompts(LANSTR.ActivityItemRender_VIPdengjibugou);
                        return;
                    }
                } else if (this._data.types == ActiveView.TYPE_LOGIN_DAYS)
                { // 如果是小队等级登录活动，要判断玩家小队等级
                    if (gamePlayer.team_lv < lv)
                    {
                        NumUnit.prompts(LANSTR.ActivityItemRender_xiaoduiPdengjibugou);
                        return;
                    }
                }
                EventDispatcher.shared().dispatchEvent(EventConst.getActiveReward, [this._data]);
                this._get_btn.setVisible(false);
                this._yetGet_btn.setVisible(true);
            } else
            {
                NumUnit.prompts(LANSTR.ActivityItemRender_noget);
            }
        }
    },

    // 立即参与
    toJoin: function() {
        var target = cc.director.getRunningScene();
        if (this._data.types == ActiveView.TYPE_ZUAN_PAN || this._data.types == ActiveView.TYPE_ZUAN_TREE)
        {

            Loading.add();
            EventDispatcher.shared().addListener(SVRCMD.LuckyInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.LuckyInfo);
                var errorCode = pkgReader.getPkgError(data);
                if (errorCode)
                {
                    Loading.remove();
                    return;
                }
                var lotteryId = this._data.id;
                var lotteryData = { basic: data.data.luckys[lotteryId], items: data.data.items[lotteryId], consume: null };
                EventDispatcher.shared().addListener(SVRCMD.PlayerLuckyInfo, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerLuckyInfo);
                    Loading.remove();
                    var errorCode = pkgReader.getPkgError(data);
                    if (errorCode)
                    {
                        return;
                    }
                    lotteryData.consume = data.data;
                    var target = cc.director.getRunningScene();
                    var layer = null;
                    if (this._data.types == ActiveView.TYPE_ZUAN_PAN)
                    {
                        layer = new LotteryView(lotteryData);
                    } else
                    {
                        layer = new TreeView(lotteryData);
                    }
                    target.addChild(layer);
                }, this);
                Netty.shared().sendPackage(SVRCMD.PlayerLuckyInfo, [lotteryId]);
            }, this);
            Netty.shared().sendPackage(SVRCMD.LuckyInfo, []);

        } else
        {
            var shop = new ShopStone();
            target.addChild(shop);
        }
        EventDispatcher.shared().dispatchEvent(EventConst.ActiveViewColse, []);
    }

});
