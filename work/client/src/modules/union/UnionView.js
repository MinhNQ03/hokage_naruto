/**
 * Created by Administrator on 2014/9/16.
 */
var UnionView = BaseLayer.extend({

    _data: null,                   // 个人公会信息数据
    _group_members: null,          // 公会成员数组信息数据
    _sprite: null,
    _bg: null,
    _joinLayer: null,
    _createLayer: null,
    _findLayer: null,
    _iconImg: null,

    _select: 0,     // 当前选择的页签
    _sprite_select: null,
    _sprite_select_txt: null,

    //    tabName : ["加入公会", "创建公会", "查找公会"],
    tabName: [],

    _member_num: null,
    _scrollView: null,
    _union_intro: null,

    ctor: function(data) {
        this._data = data;
        this._super();
    },

    addRes: function() {
        this._super(res_union);
    },

    initLayer: function() {
        this._super();

        this.tabName.push(LANSTR.UnionView_tabName01);
        this.tabName.push(LANSTR.UnionView_tabName02);
        this.tabName.push(LANSTR.UnionView_tabName03);

        //        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, UnionRes.union_bg, this);
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose);
        //        var title = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 - 30, this, 30, LANSTR.UnionView_title);

        if (this._data.playerGroup)
        {
            this.init_union();        // 已加入公会
        } else
        {
            this.init_free();           // 未加入公会
        }

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.createUnion, function(cmd, data) {

            EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.PlayerGroupInfo);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }

                _this._data = data.data;
                _this.init_union();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);

        }, Delgate.delgate_CreateUnion);

        // 监听解散公会
        EventDispatcher.shared().addListener(EventConst.dissolveUnion, function(cmd, data) {
            _this.init_free();
        }, Delgate.delgate_CreateUnion);
    },

    ///////////////////////////////*********未加入公会界面**********/////////////////////////////////

    init_free: function() {
        if (this._sprite)
        {
            this._sprite.removeFromParent();
            this._sprite = null;
        }

        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, UnionRes.guild_intoguild_panel, this._sprite);
        //        NumUnit.initBtnBack(50, WINSIZE.height-50, this._sprite, this.onClose);

        // 三个按钮页签
        var tablt_select = cc.Menu.create();
        for (var i = 0; i < UnionConst.TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onTableSelect, this);
            btn.x = this._bg.x - 260 + 260 * i;
            btn.y = this._bg.y + 160;
            btn.tag = UnionConst.TAB_JOIN + i;
            NumUnit.initLabelYellow(btn.width / 2, btn.height / 2, btn, Cache.languageConfig.UnionView_labelSize, this.tabName[i]);
            tablt_select.addChild(btn);
        }
        tablt_select.setPosition(0, 0);
        this._sprite.addChild(tablt_select);

        // 选中页签时加一层假的覆盖其上
        this._sprite_select = NumUnit.initImage(this._bg.x - 260 + 260 * this._select, this._bg.y + 160, UiRes.button_middle_choose, this._sprite);
        this._sprite_select_txt = NumUnit.initLabelYellow(this._sprite_select.width / 2, this._sprite_select.height / 2, this._sprite_select, Cache.languageConfig.UnionView_labelSize, this.tabName[this._select]);

        this.init_data();
        this.onShowLayer();
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.onShowLayer();
        this._sprite_select.x = this._bg.x - 260 + 260 * this._select;
        this._sprite_select_txt.setString(this.tabName[this._select]);
    },

    init_data: function() {
        this._joinLayer = new JoinUnionView();
        this._sprite.addChild(this._joinLayer);
        this._createLayer = new CreateUnionView();
        this._sprite.addChild(this._createLayer);
        this._findLayer = new FindUnionView();
        this._sprite.addChild(this._findLayer);
    },

    onShowLayer: function() {
        if (this._select == UnionConst.TAB_JOIN)
        {
            this._joinLayer.setVisible(true);
            this._createLayer.setVisible(false);
            this._findLayer.setVisible(false);
        }
        else if (this._select == UnionConst.TAB_CREATE)
        {
            this._joinLayer.setVisible(false);
            this._createLayer.setVisible(true);
            this._findLayer.setVisible(false);
        }
        else
        {
            this._joinLayer.setVisible(false);
            this._createLayer.setVisible(false);
            this._findLayer.setVisible(true);
        }
    },

    ///////////////////////////////*********已加入公会界面**********/////////////////////////////////

    init_union: function() {
        if (this._sprite)
        {
            this._sprite.removeFromParent();
            this._sprite = null;
        }

        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, UnionRes.guild_mainpanel, this._sprite);
        //        NumUnit.initBtnBack(50, WINSIZE.height-50, this._sprite, this.onClose);

        EventDispatcher.shared().addListener(SVRCMD.GroupMembers, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupMembers);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this._group_members = data.data.members;
            // 对公会成员排序
            this._group_members.sort(function(a, b) {
                if (a.role < b.role)
                    return -1;
                else if (a.role > b.role)
                    return 1;
                else
                {
                    if (a.team_lv < b.team_lv)
                        return 1;
                    else if (a.team_lv > b.team_lv)
                        return -1;
                    else
                    {
                        if (a.player_id < b.player_id)
                            return 1;
                        else
                            return -1;
                    }
                }
            });
            this.init_content();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GroupMembers, [this._data.playerGroup.group_id]);
    },

    init_content: function() {

        this._iconImg = NumUnit.initImageTwo(this._bg.x - 360, this._bg.y + 150, "#equip_" + this._data.group.icon + ".jpg", "#item_frame_3.png", this._sprite);
        this._iconImg.setScale(0.7);
        NumUnit.initImage(this._iconImg.x + 130, this._iconImg.y + 15, UnionRes.guild_text_di, this._sprite);
        var union_name = NumUnit.initLabel(this._iconImg.x + 130, this._iconImg.y + 15, this._sprite, 24, this._data.group.name, cc.color.WHITE);
        var unionIdString = cc.formatStr(LANSTR.UnionView_unionid, this._data.group.id);
        var union_id = NumUnit.initLabel(this._iconImg.x + 50, this._iconImg.y - 20, this._sprite, 20, unionIdString, cc.color.WHITE, null, 0, 0, 0);
        var memberNumString = cc.formatStr(LANSTR.UnionView_member, this._group_members.length, this._data.group.capacity);
        this._member_num = NumUnit.initLabel(union_id.x, union_id.y - 25, this._sprite, 20, memberNumString, cc.color.WHITE, null, 0, 0, 0);

        // 公会日志按钮
        var log_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toLookLog, this);
        log_btn.setPosition(this._bg.x + 120, this._bg.y + 130);
        NumUnit.initLabelWithStrParser(log_btn.width / 2, log_btn.height / 2, log_btn, LANSTR.UnionView_log, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);
        var menu_log = cc.Menu.create(log_btn);
        menu_log.setPosition(0, 0);
        this._sprite.addChild(menu_log);

        // 公会公告
        var union_declaration = NumUnit.initLabelWithStrParser(this._bg.x + 250, this._bg.y + 190, this._sprite, LANSTR.UnionView_xuanyan, null, gameColor.gold, null, 0, 0, 0);
        var noticeTxt = this._data.group.notice;
        if (noticeTxt.length > 32)
            noticeTxt = this._data.group.notice.substring(0, 32);   // 取字符串第0-25
        this._union_intro = NumUnit.initLabel(union_declaration.x, union_declaration.y - 15, this._sprite, Cache.languageConfig.UnionView_introSize, noticeTxt, cc.color.WHITE, null, 160, 0, 0, 1);

        var hire_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toHireGround, this);
        hire_btn.setPosition(this._bg.x + 320, this._bg.y + 10);
        NumUnit.initImage(hire_btn.width / 2 - 60, hire_btn.height / 2 + 5, UnionRes.guild_yongbing, hire_btn);
        NumUnit.initLabelWithStrParser(hire_btn.width / 2 + 15, hire_btn.height / 2, hire_btn, LANSTR.UnionView_hire, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        var worship_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toWorshipView, this);
        worship_btn.setPosition(hire_btn.x, hire_btn.y - 70);
        //        NumUnit.initImage(worship_btn.width/2 - 30, worship_btn.height/2, UnionRes.guild_yongbing, worship_btn);
        NumUnit.initLabelWithStrParser(worship_btn.width / 2, worship_btn.height / 2, worship_btn, LANSTR.UnionView_worship, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        var war_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toWar, this);
        war_btn.setPosition(hire_btn.x, hire_btn.y - 140);
        NumUnit.initImage(war_btn.width / 2 - 50, war_btn.height / 2, UnionRes.guild_fight, war_btn);
        NumUnit.initLabelWithStrParser(war_btn.width / 2 + 15, war_btn.height / 2, war_btn, LANSTR.UnionView_war, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        var shop_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toUnionShop, this);
        shop_btn.setPosition(hire_btn.x, hire_btn.y - 210);
        NumUnit.initImage(shop_btn.width / 2 - 50, shop_btn.height / 2, UnionRes.guild_icon, shop_btn);
        NumUnit.initLabelWithStrParser(shop_btn.width / 2 + 20, shop_btn.height / 2, shop_btn, LANSTR.UnionView_shop, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        var cs_war_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toCSWar, this);
        cs_war_btn.setPosition(hire_btn.x, hire_btn.y - 280);
        NumUnit.initImage(cs_war_btn.width / 2 - 50, cs_war_btn.height / 2-2, UnionRes.guild_fight_cs, cs_war_btn);
        NumUnit.initLabelWithStrParser(cs_war_btn.width / 2 + 17, cs_war_btn.height / 2, cs_war_btn, LANSTR.UnionView_cross_war, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        var menu = cc.Menu.create(hire_btn, worship_btn, war_btn, shop_btn, cs_war_btn);
        menu.setPosition(0, 23);
        this._sprite.addChild(menu);

        // T183b: Boss Guild (chỉ khi đã có bang — init_union chỉ chạy khi đã vào bang)
        var boss_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toGuildBoss, this);
        boss_btn.setPosition(this._bg.x - 52, this._bg.y + 125);
        NumUnit.initImage(boss_btn.width / 2 - 50, boss_btn.height / 2, UnionRes.guild_fight, boss_btn);
        NumUnit.initLabelWithStrParser(boss_btn.width / 2 + 15, boss_btn.height / 2, boss_btn, "Boss Guild", null, null, null, null, null, null, null, gameColor.btn_yellow, 3);
        var menu_boss = cc.Menu.create(boss_btn);
        menu_boss.setPosition(0, 0);
        this._sprite.addChild(menu_boss);
        if (window.GuildBossAfter)     // vừa đánh xong: mở lại Boss Guild + bảng kết quả
        {
            var gbAfter = window.GuildBossAfter;
            window.GuildBossAfter = null;
            this.scheduleOnce(function() { GuildBossUtil.open(this, gbAfter); }, 0.1);
        }

        //        // 当从公会战斗中出来直接进入
        //        if(MAINSCENE.currentViewStatus == MAINSCENE.WAR_VIEW) {
        //            this.toWar();
        //        }

        if (this._data.playerGroup)    // 只有会长、长老可以看到
        {
            // 公会管理按钮
            var manage_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toManage, this);
            manage_btn.setPosition(this._bg.x + 120, this._bg.y + 190);
            NumUnit.initLabelYellow(manage_btn.width / 2, manage_btn.height / 2, manage_btn, 24, LANSTR.UnionView_manage);
            var menu_manage = cc.Menu.create(manage_btn);
            menu_manage.setPosition(0, 0);
            this._sprite.addChild(menu_manage);
        }

        // 公会成员列表
        this.memberScroll();

        var _this = this;
        // 更新公会成员列表
        EventDispatcher.shared().addListener(EventConst.updateUnionMain, function() {

            EventDispatcher.shared().addListener(SVRCMD.GroupMembers, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.GroupMembers);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }

                _this._group_members = data.data.members;
                // 对公会成员排序
                _this._group_members.sort(function(a, b) {
                    if (a.role < b.role)
                        return -1;
                    else if (a.role > b.role)
                        return 1;
                    else
                    {
                        if (a.team_lv < b.team_lv)
                            return 1;
                        else if (a.team_lv > b.team_lv)
                            return -1;
                        else
                        {
                            if (a.player_id < b.player_id)
                                return 1;
                            else
                                return -1;
                        }
                    }
                });
                var memberNumString = cc.formatStr(LANSTR.UnionView_member, data.data.members.length, _this._data.group.capacity);
                _this._member_num.setString(memberNumString);
                _this.memberScroll();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.GroupMembers, [_this._data.playerGroup.group_id]);

        }, Delgate.delgate_CreateUnion);

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.chooseWorshipMode, function(cmd, data) {
            _this.toWorship(data);
        }, Delgate.delgate_CreateUnion);

        // 更新公会公告
        EventDispatcher.shared().addListener(EventConst.updateUnionNotice, function(cmd, data) {
            if (_this._union_intro)
            {
                _this._union_intro.removeFromParent();
                _this._union_intro = null;
            }
            var noticeTxt = data[0];
            if (noticeTxt.length > 32)
                noticeTxt = data[0].substring(0, 32);   // 取字符串第0-20
            _this._union_intro = NumUnit.initLabel(union_declaration.x, union_declaration.y - 15, _this._sprite, 20, noticeTxt, cc.color.WHITE, null, 160, 0, 0, 1);
        }, Delgate.delgate_CreateUnion);

        // 更新公会图标
        EventDispatcher.shared().addListener(EventConst.updateUnionIcon, function(cmd, data) {
            if (_this._iconImg)
            {
                _this._iconImg.removeFromParent();
                _this._iconImg = null;
            }
            _this._iconImg = NumUnit.initImageTwo(_this._bg.x - 360, _this._bg.y + 150, "#equip_" + data[0] + ".jpg", "#item_frame_3.png", _this._sprite);
            _this._iconImg.setScale(0.7);
        }, Delgate.delgate_CreateUnion);
    },

    memberScroll: function() {
        if (this._scrollView)
        {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        var len = this._group_members.length;
        var all_content_height = 100 * len;
        var scroll_W = 580;
        var scroll_H = 330;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(scroll_W, scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(scroll_W, all_content_height));
        this._scrollView.setPosition(cc.p(this._bg.x - 400, this._bg.y - 250));
        //        this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this._scrollView.setTouchEnabled(true);
        this._sprite.addChild(this._scrollView);

        for (var i = 0; i < len; i++)
        {
            var item = new UnionMemberItemRender(this._group_members[i]);
            item.x = this._scrollView.width / 2;
            item.y = this._scrollView.getInnerContainerSize().height - 50 - 100 * i;
            this._scrollView.addChild(item);
        }
    },

    toLookLog: function() {
        cc.log("公会日志");
        EventDispatcher.shared().addListener(SVRCMD.GroupEventLogs, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupEventLogs);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var logView = new UnionLogView(data.data.logs);
            this._sprite.addChild(logView, 1);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GroupEventLogs, []);
    },

    toManage: function() {
        cc.log("公会管理");
        var manage = new UnionManageView(this._data, this._group_members);
        this._sprite.addChild(manage, 1);
    },

    toGuildBoss: function() {
        MAINSCENE.currentViewStatus = MAINSCENE.UINION_VIEW;
        GuildBossUtil.open(this);
    },

    toHireGround: function() {
        cc.log("佣兵营地");

        var groupHires = [];
        var playerHires = [];
        var playerHiresEx = [];
        EventDispatcher.shared().addListener(SVRCMD.GetPlayerHireEx, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetPlayerHireEx);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }
            playerHiresEx = data.data.hires;
            Netty.shared().sendPackage(SVRCMD.GetGroupHires, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.GetGroupHires, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupHires);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }
            groupHires = data.data.hires;
            Netty.shared().sendPackage(SVRCMD.GetPlayerHires, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.GetPlayerHires, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetPlayerHires);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            playerHires = data.data.hires;
            window.HIRE_MIN_POWER = Number(data.data.min_power) || 0;   // T182: ngưỡng lực chiến tối thiểu để cho thuê
            var layer = new MercenaryCampView(groupHires, playerHires, playerHiresEx);
            this._sprite.addChild(layer, 1);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetPlayerHireEx, []);
    },

    toWorshipView: function() {
        EventDispatcher.shared().addListener(SVRCMD.GetWorShipGold, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetWorShipGold);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            cc.log("膜拜奖励");
            var layer = new WorshipView(data.data);
            this._sprite.addChild(layer, 1);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetWorShipGold, []);
    },

    toWar: function() {
        cc.log("公会战");
        var resource = null;
        var groupStatus = null;
        EventDispatcher.shared().addListener(SVRCMD.GetGroupResource, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupResource);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }
            resource = data.data.resource;
            Netty.shared().sendPackage(SVRCMD.GroupStatus, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetGroupResource, []);

        EventDispatcher.shared().addListener(SVRCMD.GroupStatus, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupStatus);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }
            groupStatus = data.data.status;
            Netty.shared().sendPackage(SVRCMD.GroupFightStatus, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.GroupFightStatus, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupFightStatus);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            var war = new UnionWarView(this._data, data.data, groupStatus, resource);
            this._sprite.addChild(war, 1);
        }, this);


    },

    toCSWar: function() {
        Netty.withCrossAccess("guild_war", this, function() { this.openCrossWarAfterAccess(); });
    },

    openCrossWarAfterAccess: function() {
        cc.log("公会战");
        var resource = null;
        var groupStatus = null;
        EventDispatcher.shared().addListener(SVRCMD.GetGroupResource, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupResource);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }
            resource = data.data.resource;
            Netty.shared().sendPackage(SVRCMD.GroupStatus, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetGroupResource, []);

        EventDispatcher.shared().addListener(SVRCMD.GroupStatus, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupStatus);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }
            groupStatus = data.data.cs_status;
            Netty.shared().sendPackage(SVRCMD.CsGroupFightStatus, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.CsGroupFightStatus, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsGroupFightStatus);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            var war = new CrossUnionWarView(this._data, data.data, groupStatus, resource);
            this._sprite.addChild(war, 1);
        }, this);


    },

    toUnionShop: function() {
        cc.log("公会商店");
        var shop = new ShopNinja(ShopType.SHOP_UNION, ConfigGoods2.ID_SHOP_UNION);
        this._sprite.addChild(shop, 1);
    },

    toWorship: function(result) {
        EventDispatcher.shared().addListener(SVRCMD.Worship, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Worship);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            cc.log("膜拜");
            // 弹出奖励界面
            var reward = new WorshipRewardView(result[1]);
            this._sprite.addChild(reward, 1);

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.Worship, [result[0], result[1]]);
    },

    onExit: function() {
        this._group_members = null;
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_CreateUnion);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
        this._super();
    }
});

/**
 * 公会战战斗场景
 */
var UnionWarScene = cc.Scene.extend({

    onEnter: function() {
        this._super();
        var layer = new JoinWarView();
        this.addChild(layer);
        this.scheduleUpdate();
        SoundManager.playMusic(res.unionbg);
    },

    update: function(dt) {
        this._super(dt);
        juggler.update(dt);
    },

    onExit: function() {
        juggler.purge();
        Loading.removeRes(res_war);
        cc.audioEngine.stopMusic(false);
        cc.eventManager.removeAllListeners();
        this._super();
    }

})

/**
 * 跨服公会战战斗场景
 */
var CrossUnionWarScene = cc.Scene.extend({

    onEnter: function() {
        this._super();
        var layer = new CrossJoinWarView();
        this.addChild(layer);
        this.scheduleUpdate();
        SoundManager.playMusic(res.cross_unionbg);
    },

    update: function(dt) {
        this._super(dt);
        juggler.update(dt);
    },

    onExit: function() {
        juggler.purge();
        Loading.removeRes(res_war);
        cc.audioEngine.stopMusic(false);
        cc.eventManager.removeAllListeners();
        this._super();
    }

})

// Guild development UI. Kept inline in UnionView so existing client loaders work.
var GuildGrowthView = BaseLayer.extend({
    _busy: false,
    _content: null,
    ctor: function() {
        this._super();
        this._busy = false;
        this._content = null;
        var self = this;
        NumUnit.initBtnClose(WINSIZE.width / 2 + 430, WINSIZE.height / 2 + 270, this, function() { self.onClose(); });
        this.request('GuildGrowthInfo', []);
    },
    request: function(command, params) {
        if (this._busy) return;
        this._busy = true;
        var self = this;
        EventDispatcher.shared().addListener(command, function(cmd, packet) {
            EventDispatcher.shared().removeListenerByDelgate(self, command);
            self._busy = false;
            Loading.remove();
            if (pkgReader.getPkgError(packet)) return;
            self.renderGrowth(packet.data);
        }, this);
        Loading.add();
        Netty.shared().sendPackage(command, params);
    },
    renderGrowth: function(data) {
        if (this._content) this._content.removeFromParent(true);
        var content = this._content = cc.Node.create(), self = this;
        this.addChild(content);
        var x = WINSIZE.width / 2, y = WINSIZE.height / 2;
        NumUnit.initScale9Sprite(x, y, 900, 570, content, 2);
        NumUnit.initBtnClose(x + 430, y + 270, content, function() { self.onClose(); });
        function label(dx, dy, size, text) { return NumUnit.initLabelYellow(x + dx, y + dy, content, size, text); }
        function button(dx, dy, title, enabled, callback) {
            var b = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, callback, self);
            b.setPosition(x + dx, y + dy); b.setEnabled(enabled);
            NumUnit.initLabelYellow(b.width / 2, b.height / 2, b, 20, title);
            var m = cc.Menu.create(b); m.setPosition(0, 0); content.addChild(m);
        }
        label(0, 240, 28, 'PHÁT TRIỂN BANG - Cấp ' + data.level + '/' + data.maxLevel);
        label(0, 198, 22, data.expRequired ? 'EXP: ' + data.exp + '/' + data.expRequired : 'Bang đã đạt cấp tối đa');
        label(0, 163, 22, 'Quỹ kỹ năng: ' + data.fund + ' | Cống hiến của bạn: ' + data.contribution);
        label(0, 125, 18, 'Đóng góp mỗi lần nhận EXP / quỹ / cống hiến tương ứng. Reset lượt lúc 00:00 giờ VN.');
        ['gold', 'diamond'].forEach(function(kind, i) {
            var d = data.donations[kind], title = kind === 'gold' ? 'Vàng' : 'KC', dx = i ? 220 : -220;
            label(dx, 93, 19, d.cost + ' ' + title + ': +' + d.exp + ' EXP');
            label(dx, 68, 18, '+' + d.fund + ' quỹ / +' + d.contribution + ' cống hiến');
            button(dx, 29, 'Góp ' + title + ' (' + d.left + '/' + d.limit + ')', d.left > 0, function() {
                if (self._busy) return;
                NumUnit.confirm('Đóng góp ' + d.cost + ' ' + title + ' cho bang?', function() { self.request('GuildDonate', [kind]); }, self);
            });
        });
        data.skills.forEach(function(s, i) {
            var rowY = -34 - i * 62;
            label(-200, rowY, 21, s.name + ' cấp ' + s.level + '/' + s.cap + ': +' + s.percent + '%');
            button(210, rowY, s.level >= s.cap ? 'Đạt giới hạn' : 'Nâng: ' + s.cost + ' quỹ', true, function() {
                if (self._busy) return;
                if (!data.canUpgrade) { NumUnit.prompts('Chỉ bang chủ được nâng kỹ năng bang.'); return; }
                if (s.level >= s.cap) { NumUnit.prompts('Kỹ năng đã đạt giới hạn. Cần tăng cấp bang để nâng tiếp.'); return; }
                if (data.fund < s.cost) { NumUnit.prompts('Chưa đủ quỹ bang: cần ' + s.cost + ', hiện có ' + data.fund + '.'); return; }
                NumUnit.confirm('Dùng ' + s.cost + ' quỹ nâng ' + s.name + ' lên cấp ' + (s.level + 1) + '?', function() { self.request('GuildSkillUpgrade', [s.key, s.level]); }, self);
            });
        });
        label(0, -218, 18, 'HP / Công vật lý + thuật / Thủ vật lý + thuật: mỗi cấp +1%, áp dụng PvE và PvP.');
    }
});
