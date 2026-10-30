/**
 * Created by Administrator on 2014/6/12.
 */

var HonorMain = BaseLayer.extend({

    scrollView:null,
    scrollBg:null,
    sprite_select:null, // 页签选中时，加一层图在上面
    sprite_select_txt : null,
    _select:0,          // 当前选中页签
    _honors:[],         // 所有成就
    _honorH:136,        // 单个 item 的高度
    gap:10,             // 滚动条间距
    scroll_W:0,         // 滚动条宽 高
    scroll_H:0,

//    tabName:["全部", "冒险", "伙伴", "小队"],
    tabName:[],

    ctor:function() {
        this._super();
    },

    addRes:function() {
        this._super(res_mission);
    },

    initLayer:function() {
        this._super();

        this.tabName.push(LANSTR.HonorMain_tabName01);
        this.tabName.push(LANSTR.HonorMain_tabName02);
        this.tabName.push(LANSTR.HonorMain_tabName03);
        this.tabName.push(LANSTR.HonorMain_tabName04);

        this.initScrollBg();
        this.addScroll();
    },

    addScroll:function() {
        this._honors = [];

        EventDispatcher.shared().addListener(SVRCMD.ServerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ServerInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var completes = []; // 所有完成ID
            for (var name in data.data["playerInfo"]) {
                if(NumUnit.startWith(name, "PLAYER_ACHIEVEMENT_")) {
                    completes.push(name.split("_")[2]);
                }
            }

            // 区分已领奖的 所有成就
            for(var i in Config.achievement) {
                var honor = new Honor(Config.achievement[i]);
                honor.reach = Honor.REACH_NONE;
                honor.amount = 0;
                for(var j in completes) {
                    if(completes[j] == honor.id) {
                        honor.reach = Honor.COMPLETE;   // 领完
                        break ;
                    }
                }
                this._honors[i] = honor;
            }

            this.initScroll();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ServerInfo, []);

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.getHonorReward, function() {
            _this.initScroll();
        }, this);
    },

    // 背景与页签
    initScrollBg:function() {
        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.mission_bg);
        scrollBg.x = WINSIZE.width / 2 - 60;
        scrollBg.y = WINSIZE.height / 2 - 30;
        this.addChild(scrollBg, 1);

        this.scroll_W = scrollBg.width - 60;
        this.scroll_H = scrollBg.height - 80;

        NumUnit.initBtnClose(scrollBg.x + scrollBg.width / 2 - 10, scrollBg.y + scrollBg.height / 2 - 15, this, this.onClose, 3);

        // 页签
        var table_select = cc.Menu.create();
        for(var i = 0; i < 4; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = scrollBg.x + scrollBg.width / 2 + btn.width - 35;
            btn.y = scrollBg.y + scrollBg.height / 2 - 10 - 90 * (i + 1);
            btn.tag = Honor.TYPE_ALL + i;
            NumUnit.initLabel(btn.width - Cache.languageConfig.HonorMain_labelDx, btn.height / 2, btn, Cache.languageConfig.HonorMain_labelSize, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
            table_select.addChild(btn);
        }
        table_select.setPosition(0,0);
        this.addChild(table_select, 0);

        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = scrollBg.y + scrollBg.height / 2 - 10 - 90 * (this._select + 1);
        // 页签上的文字
        this.sprite_select_txt = NumUnit.initLabel(this.sprite_select.width - Cache.languageConfig.HonorMain_labelDx, this.sprite_select.height / 2, this.sprite_select, Cache.languageConfig.HonorMain_labelSize, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 3);
    },

    initScroll:function() {

        // 切换页签时先删除之前的
        if(this.scrollView) {
            this.scrollView.removeFromParent();
            this.scrollView = null;
        }

        var arr_honors = [];

        for(var i in this._honors) {
            if(this._honors[i].config.pre_id == 0 || this._honors[this._honors[i].config.pre_id].reach == Honor.COMPLETE)    // 没有前置成就 或 前一个成就完成
            {
                if(this._honors[i].reach == Honor.COMPLETE || this._honors[i].id > 90000) {       // 当前成就已领奖 或是 成就id大于90000（为星级奖励） 不加入显示
                    continue;
                }
                if((this._select == Honor.TYPE_ALL) || (this._select == this._honors[i].type)) {
                    HonorMain.updateHonorReach(i, this._honors); // 判断成就达成情况
                    if(this._honors[i].reach == Honor.REACH)
                        arr_honors.unshift(this._honors[i]);
                    else
                        arr_honors.push(this._honors[i]);
                }
            }
        }

        var len = arr_honors.length;
        var all_heroH = (this._honorH + this.gap) * len;      // 全部 honors 的总高度
        if(all_heroH < this.scroll_H)
            all_heroH = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        for(var i = 0; i < len; i++) {
            var item = new HonorItemRender(arr_honors[i], SVRCMD.ReceiveAchievement, this);
            item.setPosition((this.scroll_W - item.width) / 2, all_heroH - this._honorH - 5 - (this._honorH + this.gap) * i);
            this.scrollView.addChild(item);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        this.scrollView.setPosition(cc.p(this.scrollBg.x - this.scrollBg.width / 2 + 30, this.scrollBg.y - this.scrollBg.height / 2 + 40));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(this.scrollView, 2);

        if(len <= 0) {
            NumUnit.initLabel(this.scrollView.width/2, this.scrollView.height/2, this.scrollView, 30, LANSTR.HonorMain_wanchengsuoyou);
        }

        // 新手引导
        var _this = this;
        if(GameGuideStep == 9) {
            gameGuide.continueStep(14, this.scrollBg);
            this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
            EventDispatcher.shared().addListener(EventConst.gameGuideStepComplete, function(cmd, data){
                _this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
            }, Delgate.delgate_GameGuideStep);
        }
    },

    // 选择页签
    onTableSelect:function(btn) {
        if(this._select == btn.tag)
            return ;
        this._select = btn.tag;
        this.initScroll();
        this.sprite_select.y = this.scrollBg.y + this.scrollBg.height / 2 - 10 - 90 * (this._select + 1);
        this.sprite_select_txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

    onClose:function() {
        this.parent.selectNone();
        if(MainSceneLayer.openDropMenu && this.parent.drop_menu)
            this.parent.drop_menu.openMenu();
        this._super();
    },

    onExit:function() {
        EventDispatcher.shared().removeListener(EventConst.getHonorReward);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_GameGuideStep);
        this._super();
    }
});

// 更新成就达成情况
HonorMain.updateHonorReach = function(i, honors) {
    if(parseInt(i/1000) == 10) {    // 普通关卡
        for(var id in gameMap.mapCommonArr) {
            if(gameMap.mapCommonArr[id].chapter_id == honors[i].config.target_id) {
                honors[i].reach = Honor.REACH;
                break ;
            }
        }
    } else if(parseInt(i/1000) == 11) {     // 精英关卡
        for(var id in gameMap.mapEliteArr) {
            if(gameMap.mapEliteArr[id].chapter_id == honors[i].config.target_id) {
                honors[i].reach = Honor.REACH;
                break ;
            }
        }
    } else if(parseInt(i/1000) == 12) {     // 英雄关卡
        for(var id in gameMap.mapHellArr) {
            if(gameMap.mapHellArr[id].chapter_id == honors[i].config.target_id) {
                honors[i].reach = Honor.REACH;
                break ;
            }
        }
    } else if(parseInt(i/1000) == 30) {     // 队伍等级
        if(gamePlayer.team_lv >= honors[i].config.target_count)
            honors[i].reach = Honor.REACH;
    } else if(parseInt(i/1000) == 40) {     // 呼朋唤友
        if(gamePlayer.getHeros.length >= honors[i].config.target_count)
            honors[i].reach = Honor.REACH;
    } else if(parseInt(i/1000) == 50) {     // 召唤伙伴
        for(var id in gamePlayer.getHeros) {
            if(gamePlayer.getHeros[id].id == honors[i].config.target_id) {
                honors[i].reach = Honor.REACH;
                break ;
            }
        }
    } else if(parseInt(i/1000) == 60) {     // 进阶
        var amount = 0;
        for(var id in gamePlayer.getHeros) {
            if(gamePlayer.getHeros[id].quality.quality >= honors[i].config.target_id) {
                amount += 1;
            }
        }
        if(amount >= honors[i].config.target_count) {
            honors[i].reach = Honor.REACH;
        }
    } else if(parseInt(i/1000) == 70) {     // 竞技场排名
        if(gamePlayer.best_rank > 0 && gamePlayer.best_rank <= honors[i].config.target_count)
            honors[i].reach = Honor.REACH;
    } else if(parseInt(i/1000) == 80) {     // 战斗物资补给
        if(gamePlayer.team_lv >= honors[i].config.target_count)
            honors[i].reach = Honor.REACH;
    }
};