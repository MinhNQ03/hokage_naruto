/**
 * Created by Administrator on 2014/10/16.
 *
 * "公会战参战"界面
 */
var CrossJoinWarView = BaseLayer.extend({

    _myData : null,         // 我方公会信息
    _opponentData : null,   // 对方公会信息
    _battleData : null,     // 双方战斗信息
    _personData : null,     // 自己个人战斗信息
    _role : null,           // 自己的角色

    _bg : null,
    _goldTxt : null,        // 获得金币
    _warTxt : null,         // 获得帮贡
    _myInte : null,         // 我方积分
    _oppositeInte : null,   // 对方积分
    _attackNum : null,      // 进攻次数
    _my_btn : null,         // 查看我方按钮
    _opposite_btn : null,   // 查看对方按钮
    _friendlyImg : null,    // 友军
    _enemyImg : null,       // 敌军

    _myScrollView : null,   // 我方列表
    _oppositeScrollView : null, // 对方列表
    _itemrenders:null,

    btn_chat : null,        // 聊天按钮
    menu_chat : null,
    isOpenChat : false,
    mark_chat : null,       // 私聊红点标记

    ctor : function() {
        this._super();

        cc.spriteFrameCache.addSpriteFrames(res.War_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Union_plist);
        cc.spriteFrameCache.addSpriteFrames(res.Chat_plist);
        //cc.spriteFrameCache.addSpriteFrames(res.Fight_map_main_plist);
        //cc.spriteFrameCache.addSpriteFrames(res.MainScene_plist);

        var bg = this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, WarRes.war_bg_kuang, this, 1);
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, function(){
            MAINSCENE.currentViewStatus = MAINSCENE.UINION_VIEW;
            Loading.loadRes(res_main, function () {
                cc.director.runScene(new MainScene());
            });
        }, 1);

        EventDispatcher.shared().addListener(SVRCMD.CsGroupFightInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsGroupFightInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }
            this._myData = data.data;
            Netty.shared().sendPackage(SVRCMD.CsOpponentInfo, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CsGroupFightInfo, []);

        // 获取对方公会信息
        EventDispatcher.shared().addListener(SVRCMD.CsOpponentInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsOpponentInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }
            this._opponentData = data.data;
            Netty.shared().sendPackage(SVRCMD.CsBattleInfo, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.CsBattleInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsBattleInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }
            this._battleData = data.data;
            Netty.shared().sendPackage(SVRCMD.CsGetGroupFighter, []);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.CsGetGroupFighter, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsGetGroupFighter);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this._personData = data.data.fighter;
            this._role = data.data.fighter.role;
            this.init_content();
        }, this);

//        this._myData = myData;
//        this._opponentData = opponentData;
//        this._battleData = battleData;
//        this._personData = personData;
//        this._role = role;

        // 监听公会战的状态
        EventDispatcher.shared().addListener(SVRCMD.CsGroupFightStatus, function(cmd, data) {
            if(data.data.status == WarConst.GROUP_FIGHT_STATUS_OVER || data.data.status == WarConst.GROUP_FIGHT_STATUS_FREE) {
                NumUnit.confirm(LANSTR.JoinWarView_wartimeyidao, function() {
                    MAINSCENE.currentViewStatus = MAINSCENE.CROSS_WAR_VIEW;
                    Loading.loadRes(res_main, function () {
                        cc.director.runScene(new MainScene());
                    });
                }, false);

            }
        }, this);
    },

    init_content : function() {
        this._itemrenders = [];
        this.init_bg();
        this.init_oppositeScroll();
        this.init_myScroll();
        this._myScrollView.setVisible(false);

        // 告知服务器 公会战界面已打开
        gameGuide.setGuideResult("openCsGroupFight", 1);
    },

    init_bg : function() {
        NumUnit.initScale9Sprite(this._bg.x - this._bg.width/2 + 120, this._bg.y + this._bg.height/2 - 70, 220, 120, this, 11, 1);
        // 奖励
        var rewardString = cc.formatStr(LANSTR.JoinWarView_reward, ConfigGlobalVar.CS_GROUP_FIGHT_WIN_MILIT);
        var reward = NumUnit.initLabel(this._bg.x - this._bg.width/2 + 120, this._bg.y + this._bg.height/2 - 40, null, 22, rewardString);
        this.addChild(reward, 1);

        var goldImg = NumUnit.initImage(reward.x - 30, reward.y - 30, UiRes.icon_gold, this, 1);
        goldImg.setScale(0.5);
        this._goldTxt = NumUnit.initLabel(goldImg.x + 50, goldImg.y, null, 22, this._personData.gold);
        this.addChild(this._goldTxt, 1);

        var warImg = NumUnit.initImage(goldImg.x, reward.y - 60, UiRes.icon_union_cs, this, 1);
        warImg.setScale(0.8);
        this._warTxt = NumUnit.initLabel(this._goldTxt.x, warImg.y, null, 22, this._personData.group_point);
        this.addChild(this._warTxt, 1);

        // 积分规则
        var rule_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.ruleView, this);
        rule_btn.setPosition(this._bg.x + this._bg.width/2 - 110, this._bg.y - this._bg.height/2 + 160);
        NumUnit.initLabelWithStrParser(rule_btn.width/2, rule_btn.height/2, rule_btn,LANSTR.JoinWarView_rule,null,null,null,null,null,null,null,gameColor.btn_yellow,3);
        var menu_rule = cc.Menu.create(rule_btn);
        menu_rule.setPosition(0, 0);
        this.addChild(menu_rule, 1);

        NumUnit.initScale9Sprite(this._bg.x, this._bg.y + this._bg.height/2 - 110, 320, 180, this, 11, 1);
        var vs_txt = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 - 60, null, 30, "VS");
        this.addChild(vs_txt, 1);

        // 我方公会
        var myIconImg = NumUnit.initImageTwo(vs_txt.x - 80, vs_txt.y, "#equip_" + this._myData.group.icon + ".jpg", "#item_frame_3.png", this, 1);
        myIconImg.setScale(0.5);
        var serverLabel = NumUnit.initLabel(myIconImg.x, myIconImg.y - 40, null, 22, "S" + this._myData.server_id);
        this.addChild(serverLabel, 1);
        var myName = NumUnit.initLabel(myIconImg.x, myIconImg.y - 65, null, 22, this._myData.group.name);
        this.addChild(myName, 1);
        var myInteString = NumUnit.stringParser(LANSTR.UnionWarView_jifen, this._battleData.point.point);
        this._myInte = NumUnit.initLabel(myIconImg.x, myIconImg.y - 92, null, 22, myInteString);
        this.addChild(this._myInte, 1);

        // 对方公会
        var oppositeIconImg = NumUnit.initImageTwo(vs_txt.x + 80, vs_txt.y, "#equip_" + this._opponentData.group.icon + ".jpg", "#item_frame_3.png", this, 1);
        oppositeIconImg.setScale(0.5);
        serverLabel = NumUnit.initLabel(oppositeIconImg.x, oppositeIconImg.y - 40, null, 22, "S" + this._opponentData.group.server_id);
        this.addChild(serverLabel, 1);
        var oppositeName = NumUnit.initLabel(oppositeIconImg.x, oppositeIconImg.y - 65, null, 22, this._opponentData.group.name);
        this.addChild(oppositeName, 1);
        var oppositeInteString = NumUnit.stringParser(LANSTR.UnionWarView_jifen, this._battleData.targetPoint.point);
        this._oppositeInte = NumUnit.initLabel(oppositeIconImg.x, oppositeIconImg.y - 92, null, 22, oppositeInteString);
        this.addChild(this._oppositeInte, 1);

        // 进攻次数
        var total_count = 1;
        var fightAtkArr = ConfigGlobalVar.CS_GROUP_FIGHT_ATK_COUNT.split(",");
        total_count = parseInt(fightAtkArr[this._role-1]);
        var attackNumString = cc.formatStr(LANSTR.JoinWarView_attack, this._personData.atk_count, total_count);
        this._attackNum = NumUnit.initLabel(this._bg.x, vs_txt.y - 120, null, 22, attackNumString);
        this.addChild(this._attackNum, 1);

        // 战况按钮
        var logbuch_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toLookLogbuch, this);
        logbuch_btn.setPosition(this._bg.x + this._bg.width/2 - logbuch_btn.width/2 - 20, this._bg.y - this._bg.height/2 + 80);
        NumUnit.initLabelWithStrParser(logbuch_btn.width/2, logbuch_btn.height/2, logbuch_btn,LANSTR.JoinWarView_zhankuang,null,null,null,null,null,null,null,gameColor.btn_yellow,3);
        var menu_logbuch = cc.Menu.create(logbuch_btn);
        menu_logbuch.setPosition(0, 0);
        this.addChild(menu_logbuch, 1);

        // 查看我方按钮
        this._my_btn = new cc.MenuItemImage(WarRes.war_btn_left, WarRes.war_btn_left, this.LookMyUnion, this);
        this._my_btn.setPosition(this._bg.x + this._bg.width/2 - this._my_btn.width/2, this._bg.y);
        var menu_my = cc.Menu.create(this._my_btn);
        menu_my.setPosition(0, 0);
        this.addChild(menu_my, 1);

        // 查看对方按钮
        this._opposite_btn = new cc.MenuItemImage(WarRes.war_btn_right, WarRes.war_btn_right, this.LookOppositeUnion, this);
        this._opposite_btn.setPosition(this._bg.x + this._bg.width/2 - this._opposite_btn.width/2, this._bg.y);
        var menu_opposite = cc.Menu.create(this._opposite_btn);
        menu_opposite.setPosition(0, 0);
        this.addChild(menu_opposite, 1);
        this._opposite_btn.setVisible(false);

        this._friendlyImg = NumUnit.initImage(this._my_btn.x - 30, this._bg.y + this._bg.height/2 - 50, WarRes.friendly, this, 1);
        this._enemyImg = NumUnit.initImage(this._friendlyImg.x, this._friendlyImg.y, WarRes.enemy, this, 1);
        this._friendlyImg.setVisible(false);

        // 聊天按钮
        this.btn_chat = new cc.MenuItemImage(ChatRes.chat_up, ChatRes.chat_down, this.openChatView, this);
        this.btn_chat.setPosition(this.btn_chat.width/2, WINSIZE.height/2);
        this.menu_chat = cc.Menu.create(this.btn_chat);
        this.menu_chat.setPosition(0,0);
        this.addChild(this.menu_chat, 1);

        this.mark_chat = NumUnit.initImage(this.btn_chat.width - 15, this.btn_chat.height - 15, UiRes.icon_red, null);
        this.btn_chat.addChild(this.mark_chat, 3);
        this.mark_chat.setVisible(false);

        // 聊天红点标记
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            if(data.data) {
                if(data.data.chat.send_to > 0)
                    _this.mark_chat.setVisible(true);
            }
        }, this);

        EventDispatcher.shared().addListener(EventConst.updatePrivateMark, function(cmd, data) {
            _this.mark_chat.setVisible(data[0]);
        }, this);

        // 初始请求是否有新私聊消息(有加红点)
        EventDispatcher.shared().addListener(SVRCMD.ChatMessage, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChatMessage);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            if(data.data.chats.length > 0) {
                if(gameArmy.private_chat_create_time < data.data.chats[0].create_time)
                    this.mark_chat.setVisible(true);
            }
        }, this);
        Netty.shared().sendPackage(SVRCMD.ChatMessage, [ChatConst.TYPE_PRIVATE]);

        // 监听更新战斗数据
        EventDispatcher.shared().addListener(SVRCMD.CsDynamicBattleInfo, this.onItemRenderUpdate, this);
    },

    // 聊天
    openChatView : function() {
        if(!this.isOpenChat)
        {
            EventDispatcher.shared().addListener(SVRCMD.BlackList, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BlackList);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }

                this.btn_chat.setNormalImage(cc.Sprite.create(ChatRes.chat_back_up));
                this.btn_chat.setSelectedImage(cc.Sprite.create(ChatRes.chat_back_down));
                this.btn_chat.initWithCallback(null);   // 防止重复触发

                this.chatView = new ChatView(this, data.data.blacks, true);
                this.chatView.setPosition(-this.chatView.width/2+6, this.btn_chat.height/2);
                this.btn_chat.addChild(this.chatView, 2);

                //this.menu_chat.setLocalZOrder(tagMain.DROP_MENU + 1);

                var action1 = cc.MoveTo.create(0.3, cc.p(this.chatView.width+this.btn_chat.width/2-6, this.btn_chat.y));
                var _this = this;
                this.btn_chat.runAction(cc.Sequence.create(action1, cc.CallFunc.create(function(){
                    _this.chatView.getChatViewData();
                }, this)));

                this.isOpenChat = true;
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.BlackList, []);
        }
        else
        {
            this.btn_chat.setNormalImage(cc.Sprite.create(ChatRes.chat_up));
            this.btn_chat.setSelectedImage(cc.Sprite.create(ChatRes.chat_down));

            var action2 = cc.MoveTo.create(0.3, cc.p(this.btn_chat.width/2, this.btn_chat.y));
            var _this = this;
            this.btn_chat.runAction(cc.Sequence.create(action2, cc.CallFunc.create(function(){
                if(_this.chatView){
                    _this.chatView.removeFromParent(true);
                    _this.chatView = null;
                }
                //_this.menu_chat.setLocalZOrder(tagMain.PLAYER_ICON);
                _this.btn_chat.initWithCallback(_this.openChatView.bind(_this));
            }, this)));

            this.isOpenChat = false;
        }
    },

    /**
     * 更新战斗数据
     */
    onItemRenderUpdate: function (cmd, data) {
        var errorcode = pkgReader.getPkgError(data);
        if(errorcode) {
            return ;
        }

//        this._battleData = data.data;
        // 更新积分
        for(var i = 0; i < data.data.pointInfo.length; i++) {
            if(this._myData.group.id == data.data.pointInfo[i].group_id)
            {
                var myInteString = NumUnit.stringParser(LANSTR.UnionWarView_jifen, data.data.pointInfo[i].point);
                this._myInte.setString(myInteString);
            }
            if(this._opponentData.group.id == data.data.pointInfo[i].group_id)
            {
                var oppositeInteString = NumUnit.stringParser(LANSTR.UnionWarView_jifen, data.data.pointInfo[i].point);
                this._oppositeInte.setString(oppositeInteString);
            }
        }

        // item状态改变 和 星星数量改变
        if(this._myData.group.id == data.data.status.group_id)
        {
            var player_id = data.data.status.player_id;
            var itemrender = this.getItemRenderById(player_id);
            if(itemrender == null) {
                cc.log("itemrender为null");
                return;
            }
            itemrender.data.star = data.data.status.star;
            itemrender.star = data.data.status.star;
            itemrender.data.last_atk_time = data.data.status.last_atk_time;
            itemrender.last_atk_time = data.data.status.last_atk_time;
        }
        if(this._opponentData.group.id == data.data.status.group_id)
        {
            var player_id = data.data.status.player_id;
            var itemrender = this.getItemRenderById(player_id);
            if(itemrender == null) {
                cc.log("itemrender为null");
                return;
            }
            itemrender.data.star = data.data.status.star;
            itemrender.star = data.data.status.star;
            itemrender.data.last_atk_time = data.data.status.last_atk_time;
            itemrender.last_atk_time = data.data.status.last_atk_time;
        }
    },

    /**
     * 根据id获取相对应的itemrender
     * @param id
     * @returns {*}
     */
    getItemRenderById: function (player_id) {
        for(var i =0;i < this._itemrenders.length;i++){
            if(this._itemrenders[i].data.player_id == player_id)
                return this._itemrenders[i];
        }
        return null;
    },

    LookMyUnion : function() {
        cc.log("查看我方公会队伍");
        this._oppositeScrollView.setVisible(false);
        this._myScrollView.setVisible(true);
        this._my_btn.setVisible(false);
        this._opposite_btn.setVisible(true);
        this._friendlyImg.setVisible(true);
        this._enemyImg.setVisible(false);
    },

    LookOppositeUnion : function() {
        cc.log("查看对方公会队伍");
        this._oppositeScrollView.setVisible(true);
        this._myScrollView.setVisible(false);
        this._my_btn.setVisible(true);
        this._opposite_btn.setVisible(false);
        this._friendlyImg.setVisible(false);
        this._enemyImg.setVisible(true);
    },

    // 对方公会队伍
    init_oppositeScroll : function() {
        var len = 1;// 地图张数
        if(this._opponentData.opponent.length >= 7) {
            len = 1 + Math.ceil((this._opponentData.opponent.length - 6)/9) + 1;
        }

        this._oppositeScrollView = ccui.ScrollView.create();
        this._oppositeScrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._oppositeScrollView.setTouchEnabled(true);
        this._oppositeScrollView.setSize(cc.size(885, 588));
        this._oppositeScrollView.x = WINSIZE.width/2 - this._oppositeScrollView.width/2;
        this._oppositeScrollView.y = 21.5;
        this.addChild(this._oppositeScrollView);
        this._oppositeScrollView.setInnerContainerSize(cc.size(885, 588*len));

        // 火影山
        NumUnit.initImage(150, this._oppositeScrollView.getInnerContainerSize().height - 120, WarRes.war_map_head, this._oppositeScrollView, 1);

        for(var i = 0; i < len; i++)
        {
            var imageView = NumUnit.initImage(0, 0, "#war_map.png", this._oppositeScrollView, 0, 0, 0);
            imageView.y = 588 * (len - 1 - i) + 3 * (i-1);
            imageView.texture.setAliasTexParameters();
        }

        var head_arr = [];  // 会长和长老数组
        var opponent_arr = [];  // 普通会员数组
        for(var i = 0; i < this._opponentData.opponent.length; i++)
        {
            if(this._opponentData.opponent[i].role == UnionConst.GROUP_ROLE_BOSS || this._opponentData.opponent[i].role == UnionConst.GROUP_ROLE_ELDERS) {
                for(var u in this._battleData.targetLineupStatus) {
                    if(this._opponentData.opponent[i].player_id == this._battleData.targetLineupStatus[u].player_id) {
                        head_arr.push(this._opponentData.opponent[i]);
                    }
                }
            } else if(this._opponentData.opponent[i].role == UnionConst.GROUP_ROLE_DARK || this._opponentData.opponent[i].role == UnionConst.GROUP_ROLE_NORMAL) {
                for(var u in this._battleData.targetLineupStatus) {
                    if(this._opponentData.opponent[i].player_id == this._battleData.targetLineupStatus[u].player_id) {
                        opponent_arr.push(this._opponentData.opponent[i]);
                    }
                }
            }
        }

        head_arr.sort(function(a, b) {
            if(a.role < b.role)
                return -1;
            else if(a.role > b.role)
                return 1;
            else {
                if(a.lv < b.lv)
                    return 1;
                else if(a.lv > b.lv)
                    return -1;
                else {
                    if(a.player_id < b.player_id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

        opponent_arr.sort(function(a, b) {
            if(a.lv < b.lv)
                return 1;
            else if(a.lv > b.lv)
                return -1;
            else {
                if(a.player_id < b.player_id)
                    return -1;
                else
                    return 1;
            }
        });

        // 会长和长老
        for(var i = 0; i < head_arr.length; i++)
        {
            var item = new CrossOpponentItemRender(this._opponentData.group.id, head_arr[i], this._battleData, this._personData, this._role, this._opponentData.group.server_id);
            item.x = OpponentHeadMapContent[i].x;
            item.y = this._oppositeScrollView.getInnerContainerSize().height - OpponentHeadMapContent[i].y;
            this._oppositeScrollView.addChild(item, 1);
            this._itemrenders.push(item);
        }

        // 暗部和普通会员
        for(var i = 0; i < opponent_arr.length; i++)
        {
            var item = new CrossOpponentItemRender(this._opponentData.group.id, opponent_arr[i], this._battleData, this._personData, this._role, this._opponentData.group.server_id);
            item.x = OpponentMapContent[i].x;
            item.y = this._oppositeScrollView.getInnerContainerSize().height - OpponentMapContent[i].y;
            this._oppositeScrollView.addChild(item, 1);
            this._itemrenders.push(item);
        }
    },

    // 我方公会队伍
    init_myScroll : function() {
        var len = 1;    // 地图张数
        if(this._myData.opponent.length >= 7) {
            len = 1 + Math.ceil((this._myData.opponent.length - 6)/9) + 1;
        }

        this._myScrollView = ccui.ScrollView.create();
        this._myScrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._myScrollView.setTouchEnabled(true);
        this._myScrollView.setSize(cc.size(885, 588));
        this._myScrollView.x = WINSIZE.width/2 - this._myScrollView.width/2;
        this._myScrollView.y = 21.5;
        this.addChild(this._myScrollView);
        this._myScrollView.setInnerContainerSize(cc.size(885, 588*len));

        // 火影山
        NumUnit.initImage(150, this._myScrollView.getInnerContainerSize().height - 120, WarRes.war_map_head, this._myScrollView, 1);

        for(var i = 0; i < len; i++)
        {
            var imageView = NumUnit.initImage(0, 0, "#war_map.png", this._myScrollView, 0, 0, 0);
            imageView.y = 588 * (len - 1 - i) + 3 * (i-1);;
            imageView.texture.setAliasTexParameters();
        }

        var head_arr = [];  // 会长和长老数组
        var my_arr = [];  // 普通会员数组
        for(var i = 0; i < this._myData.opponent.length; i++)
        {
            if(this._myData.opponent[i].role == UnionConst.GROUP_ROLE_BOSS || this._myData.opponent[i].role == UnionConst.GROUP_ROLE_ELDERS) {
                for(var u in this._battleData.lineupStatus) {
                    if(this._myData.opponent[i].player_id == this._battleData.lineupStatus[u].player_id) {
                        head_arr.push(this._myData.opponent[i]);
                    }
                }
            } else if(this._myData.opponent[i].role == UnionConst.GROUP_ROLE_DARK || this._myData.opponent[i].role == UnionConst.GROUP_ROLE_NORMAL) {
                for(var u in this._battleData.lineupStatus) {
                    if(this._myData.opponent[i].player_id == this._battleData.lineupStatus[u].player_id) {
                        my_arr.push(this._myData.opponent[i]);
                    }
                }
            }
        }

        head_arr.sort(function(a, b) {
            if(a.role < b.role)
                return -1;
            else if(a.role > b.role)
                return 1;
            else {
                if(a.lv < b.lv)
                    return 1;
                else if(a.lv > b.lv)
                    return -1;
                else {
                    if(a.player_id < b.player_id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

        my_arr.sort(function(a, b) {
            if(a.lv < b.lv)
                return 1;
            else if(a.lv > b.lv)
                return -1;
            else {
                if(a.player_id < b.player_id)
                    return -1;
                else
                    return 1;
            }
        });

        // 会长和长老
        for(var i = 0; i < head_arr.length; i++)
        {
            var item = new CrossMyItemRender(this._myData.group.id, head_arr[i], this._battleData.lineupStatus);
            item.x = MyHeadMapContent[i].x;
            item.y = this._myScrollView.getInnerContainerSize().height - MyHeadMapContent[i].y;
            this._myScrollView.addChild(item, 1);
            this._itemrenders.push(item);
        }

        // 暗部和普通会员
        for(var i = 0; i < my_arr.length; i++)
        {
            var item = new CrossMyItemRender(this._myData.group.id, my_arr[i], this._battleData.lineupStatus);
            item.x = MyMapContent[i].x;
            item.y = this._myScrollView.getInnerContainerSize().height - MyMapContent[i].y;
            this._myScrollView.addChild(item, 1);
            this._itemrenders.push(item);
        }
    },

    ruleView : function() {
        var layer = new CrossIntegralRuleView();
        this.addChild(layer, 1);
    },

    toLookLogbuch : function() {
        cc.log("查看战况");
        EventDispatcher.shared().addListener(SVRCMD.CsGroupFightHistorys, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsGroupFightHistorys);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }
            var layer = new CrossLogbuchView(this._myData.group.id, data.data.history);
            this.addChild(layer, 1);
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CsGroupFightHistorys, []);
    },

    onExit : function() {
        // 告知服务器 已关掉公会战界面
        gameGuide.setGuideResult("openCsGroupFight", 0);

        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
})