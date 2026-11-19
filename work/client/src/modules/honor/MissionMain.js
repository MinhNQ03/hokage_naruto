/**
 * Created by Administrator on 2014/6/13.
 */
var MissionMain = BaseLayer.extend({

    scrollView:null,
    scrollBg:null,
    _missions:[],       // 所有任务
    _missionH:131,      // 单个 item 的高度
    gap:10,             // 滚动条间距
    scroll_W:0,         // 滚动条宽 高
    scroll_H:0,

    ctor:function() {
        this._super();
    },

    addRes:function() {
        this._super(res_mission);
    },

    initLayer:function() {
        this._super();

        this._missions = [];
        for (var i in Config.daily_task) {
            var mission = new Mission(Config.daily_task[i]);
            mission.reach = Mission.getReach(mission.id);
            mission.amount = 0;
            this._missions[i] = mission;
        }

        this.initScrollBg();
        this.addScroll();
    },

    addScroll:function() {
        var _this = this;
        EventDispatcher.shared().addListener(EventConst.getHonorReward, function() {
            _this.initScroll();
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.DailyInfo, function(cmd, data) {
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var dailyCount = data.data["dailyCount"];
            if (dailyCount) {
                gamePlayer.card_time = Number(dailyCount.PLAYER_CARD_EXPIRE_TIME) || 0;
                gamePlayer.is_card_forever = Number(dailyCount.MONTH_CARD_FOREVER) || 0;
            }

            for(var i in _this._missions) {
                if(_this._missions[i].id == Mission.TYPE_SP) {    // 领体力
                    _this._missions[i].reach = Honor.REACH_NONE;
                    this.updateSpIntro(_this._missions[i], dailyCount);

                } else if(_this._missions[i].id == Mission.TYPE_CARD) {         // 月卡
                    if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                        _this._missions[i].reach = Honor.COMPLETE;      // 领完
                    } else if(gamePlayer.card_time * 1000 - Cache.getServerTime() > 0) {
                        _this._missions[i].reach = Honor.REACH;         // 可领
                    }
                } else if (_this._missions[i].id == Mission.TYPE_CARD_FOREVER) {
                    if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                        _this._missions[i].reach = Honor.COMPLETE;      // 领完
                    } else if(gamePlayer.is_card_forever == 1) {
                        _this._missions[i].reach = Honor.REACH;         // 可领
                    }
                } else if(_this._missions[i].id == Mission.TYPE_GOLD) {         // 黄金月卡
                    if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                        _this._missions[i].reach = Honor.COMPLETE;      // 领完
                    } else if(gamePlayer.card_gold_time * 1000 - Cache.getServerTime() > 0) {
                        _this._missions[i].reach = Honor.REACH;         // 可领
                    }
                } else if(_this._missions[i].id == Mission.TYPE_WEEK_CARD) {         // 白金周卡
                    if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                        _this._missions[i].reach = Honor.COMPLETE;      // 领完
                    } else if(gamePlayer.card_week_time * 1000 - Cache.getServerTime() > 0) {
                        _this._missions[i].reach = Honor.REACH;         // 可领
                    }
                }else if(_this._missions[i].id == Mission.TYPE_WEEK_CARD_BO) {         // 铂金周卡
                    if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                        _this._missions[i].reach = Honor.COMPLETE;      // 领完
                    } else if(gamePlayer.card_week_bo_time * 1000 - Cache.getServerTime() > 0) {
                        _this._missions[i].reach = Honor.REACH;         // 可领
                    }
                }
                else if(_this._missions[i].id == Mission.TYPE_KEY_CARD) {         // J334 Thẻ Tháng Bạch Kim
                    if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                        _this._missions[i].reach = Honor.COMPLETE;      // 领完
                    } else if(gamePlayer.card_key_time * 1000 - Cache.getServerTime() > 0) {
                        _this._missions[i].reach = Honor.REACH;         // 可领
                    }
                }
                else if(_this._missions[i].id == Mission.TYPE_PLATINA) {      // 白金月卡
                    if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                        _this._missions[i].reach = Honor.COMPLETE;      // 领完
                    } else if(gamePlayer.card_platina_time * 1000 - Cache.getServerTime() > 0) {
                        _this._missions[i].reach = Honor.REACH;         // 可领
                    }
                } else if(_this._missions[i].id == Mission.TYPE_VIP) {          // vip拿扫荡卷
                    if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                        _this._missions[i].reach = Honor.COMPLETE;      // 领完
                    } else if(gamePlayer.vip_lv > 0) {
                        _this._missions[i].reach = Honor.REACH;         // 可领
                    }
                } else {
                    if(dailyCount) {
                        if(dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + _this._missions[i].id]) {
                            _this._missions[i].reach = Honor.COMPLETE;      // 领完
                        } else {
                            var amount = dailyCount["PLAYER_DIALY_TASK_" + _this._missions[i].id];
                            if(amount) {
                                _this._missions[i].amount = amount;         // 当前完成数量
                                if (amount >= _this._missions[i].config.amount) {
                                    _this._missions[i].reach = Honor.REACH; // 可领
                                }
                            }
                        }
                    }
                }
            }

            _this.initScroll();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyInfo, []);
    },

    // 背景
    initScrollBg:function() {
        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.mission_bg);
        scrollBg.x = WINSIZE.width / 2;
        scrollBg.y = WINSIZE.height / 2 - 30;
        this.addChild(scrollBg, 1);

        this.scroll_W = scrollBg.width - 60;
        this.scroll_H = scrollBg.height - 80;

        NumUnit.initBtnClose(scrollBg.x + scrollBg.width / 2 - 10, scrollBg.y + scrollBg.height / 2 - 15, this, this.onClose, 3);
    },

    initScroll:function() {

        // 更新时先删除之前的
        if(this.scrollView) {
            this.scrollView.removeFromParent();
            this.scrollView = null;
        }

        var arr_missions = [];

        for(var id in this._missions) {
            if(this._missions[id].reach == Honor.COMPLETE || this._missions[id].reach == Honor.NOT_SEEN) {
                continue;
            }

            //appstore暂无月卡任务
            if((Cache.currentSdkName == "ios_apple" || Cache.currentSdkName=="yunding") &&
                (
                this._missions[id].id==0 ||
                this._missions[id].id==1 ||
                this._missions[id].id==17
                )){
                continue;
            }
            if(this._missions[id].reach == Honor.REACH)     // 可领取的放前面
                arr_missions.unshift(this._missions[id]);
            else
                arr_missions.push(this._missions[id]);
        }

        var len = arr_missions.length;
        if(len <= 0)
            return ;
        var all_heroH = (this._missionH + this.gap) * len;      // 全部 honors 的总高度
        if(all_heroH < this.scroll_H)
            all_heroH = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        for(var i = 0; i < len; i++) {
            var item = new HonorItemRender(arr_missions[i], SVRCMD.DailyTaskAward, this);
            item.setPosition((this.scroll_W - item.width) / 2, all_heroH - this._missionH - 5 - (this._missionH + this.gap) * i);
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
    },

    // 更新领体力信息
    updateSpIntro: function (data, dailyCount) {
        var myDate = NumUnit.getServerTimeByZone();
        var hour = myDate.getHours();
        if(hour < 14 && !(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + Mission.TYPE_SP + "_12"])) { // 12点的、且未领取
            if(data.reach == Honor.COMPLETE) {
                data.reach = Honor.REACH_NONE;
            } else {
                data.rewards[0].amount = 120;
                data.config.name = LANSTR.MissionMain_title01;
                // #142: chuỗi ngôn ngữ có "% s" (cách một dấu cách) nên cc.formatStr KHÔNG thay ⇒ màn hình in
                // nguyên "Nhận % s thể lực". Đổi về "%s" NGAY TRƯỚC formatStr (không sửa file ngôn ngữ).
                data.config.intro = cc.formatStr(String(LANSTR.MissionMain_intro01).replace(/%\s+s/g, "%s"), 120);
                if(hour >= 12) {
                    data.reach = Honor.REACH;     // 可领
                }
                return ;
            }
        }

        if(hour < 20 && !(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + Mission.TYPE_SP + "_18"])) { // 18点的、且未领取
            if(data.reach == Honor.COMPLETE) {
                data.reach = Honor.REACH_NONE;
            } else {
                data.rewards[0].amount = 60;
                data.config.name = LANSTR.MissionMain_title02;
                data.config.intro = cc.formatStr(String(LANSTR.MissionMain_intro02).replace(/%\s+s/g, "%s"), 60);
                if(hour >= 18) {
                    data.reach = Honor.REACH;     // 可领
                }
                return ;
            }
        }

        if(data.reach != Honor.COMPLETE) {
            data.rewards[0].amount = 60;
            data.config.name = LANSTR.MissionMain_title03;
            data.config.intro = cc.formatStr(String(LANSTR.MissionMain_intro03).replace(/%\s+s/g, "%s"), 60);
            if(hour >= 21) {
                if(dailyCount && dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + Mission.TYPE_SP + "_21"])   // 21点的
                    data.reach = Honor.COMPLETE;  // 领完
                else
                    data.reach = Honor.REACH;     // 可领
            }
        }
    },

    onClose:function() {
        this.parent.selectNone();
        if(MainSceneLayer.openDropMenu && this.parent.drop_menu)
            this.parent.drop_menu.openMenu();
        this._super();
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
