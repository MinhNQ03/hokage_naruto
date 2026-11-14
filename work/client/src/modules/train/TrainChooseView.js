/**
 * Created by Administrator on 2014/7/3.
 */
var TrainChooseView = BaseLayer.extend({

    _size : null,
    _targe : null,
    _train_id : null,
    _id : null,
    _count : null,
    _time : null,
    _timeTxt : null,
    _gap_time : null,
    _nowTime : null,
    _justTime : null,
    _cd_time : null,
    _prompt : null,
    _per_day_count : null,      // 每天可挑战次数
    _multiple : null,           // 关卡倍数

    ctor : function (targe, train_id, id) {
        this._super();
        this._size = cc.director.getWinSize();

        this._targe = targe;
        this._train_id = train_id;
        this._id = id;

        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 30, TrainRes.change_bg, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 30, bg.y + bg.height/2 - 30, this, this.onClose);
        NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 + 200, TrainRes.heng, this);
        NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 + 200, TrainRes.change_title, this);
        this._bg = bg

        var spCostTxt = NumUnit.initLabel(WINSIZE.width/2 + bg.width/2 - 110, this._size.height/2 + 150, this, 24, LANSTR.TrainChooseView_stamina, null, null, 0,0,1);
        var spNumTxt = NumUnit.initLabel(spCostTxt.x, spCostTxt.y, this, 24, Config.chapter[this._id].cost_sp, null, null, 0,0,0);
        var spImg = NumUnit.initImage(spNumTxt.x + spNumTxt.getContentSize().width + 25, spCostTxt.y, UiRes.icon_food, this);
        spImg.setScale(0.7);

        var _this = this
        var requestDailyData = function() {
            // 获取每日信息
            EventDispatcher.shared().addListener(SVRCMD.DailyInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.DailyInfo);
                var errorcode = pkgReader.getErrorCode(data);
                if(errorcode) {
                    Loading.remove();
                    if(errorcode == ERRORCODE.SEVER_ERROR) {
                        cc.log(pkgReader.getErrorMsg(data));
                    }
                    return ;
                }

                var dailyCount = data.data["dailyCount"];
                _this._count = dailyCount ? (dailyCount["CHAPTER_DIFFICULT_" + parseInt(id/10)] ? dailyCount["CHAPTER_DIFFICULT_" + parseInt(id/10)] : 0) : 0;
                //            var myDate = new Date();
                _this._nowTime = Cache.getServerTime()/1000;
                _this._justTime = dailyCount ? (dailyCount["SPECIAL_CHAPTER_TIME_" + parseInt(id/10)] ? dailyCount["SPECIAL_CHAPTER_TIME_" + parseInt(id/10)] : 0) : 0;
                _this._time = _this._nowTime - _this._justTime;

                var difficult = Config.chapter[_this._id].difficult;
                Netty.shared().sendPackage(SVRCMD.GetChapterPerDayCountMulti, [difficult]);
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.DailyInfo, []);

            EventDispatcher.shared().addListener(SVRCMD.GetChapterPerDayCountMulti, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.GetChapterPerDayCountMulti);
                Loading.remove();
                var errorcode = pkgReader.getErrorCode(data);
                if(errorcode){
                    return;
                }

                _this._multiple = data.data.multi + 1;
                _this.init_bg();
            }, _this);
        }

        requestDailyData();

        EventDispatcher.shared().addListener(EventConst.chooseTrainChapterId, function(cmd, data) {
            this.toTrainFightGo(data[0]);
        }, this);

        EventDispatcher.shared().addListener(EventConst.updateFightGoViewInfro, function(cmd, data) {
            if (data[1] == 1) {
                // 特殊任务扫荡
                requestDailyData();
            }
        }, Delgate.delgate_TrainChooseView);
    },

    init_bg : function () {
        if(gamePlayer.vip_lv >= 4 && Config.chapter[this._id].difficult == 5)
            this._per_day_count = (Config.chapter[this._id].per_day_count + 1) * this._multiple - this._count;
        else
            this._per_day_count = (Config.chapter[this._id].per_day_count) * this._multiple - this._count;

        var promptString = cc.formatStr(LANSTR.TrainChooseView_shengyu, this._per_day_count);
        if (this._prompt) {
            this._prompt.removeFromParent();
            this._prompt = null
        }

        this._prompt = NumUnit.initLabel(this._size.width/2 - 330, this._size.height/2 + 150, this, 24, promptString, null,null,0,0,0);

        if(this._per_day_count <= 0){
            this._prompt.setString(LANSTR.TrainChooseView_countyiyongwan);
        }

        if (!this._chaptersBuilt) {
        this._chaptersBuilt = true;
        var j = 0;
        var count = this._id > 55050 ? 7 : 9
        if(count > 6)
        {
            // 创建滚动条
            var scroll_H = 390
            var all_itemH = scroll_H + 200
            var scrollView = ccui.ScrollView.create();
            scrollView.setAnchorPoint(cc.p(0.5, 0.5))
            scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
            scrollView.setSize(cc.size(this._bg.width, scroll_H));
            scrollView.setInnerContainerSize(cc.size(this._bg.width, all_itemH));
            var x = this._size.width/2
            scrollView.setPosition(x, WINSIZE.height/2 - 90);
            this.addChild(scrollView);

            for(var u = 0; u < 3; u++)
            {
                for(var i = 0; i < 3; i++)
                {
                    j++;
                    if(j > count) {
                        break;
                    }

                    var chapterId = this._train_id + (j)
                    if(!Config.chapter[chapterId])
                    {
                        continue
                    }
                    Config.chapter[this._id]
                    var item = new TrainChooseItem(j, chapterId);
                    item.x =  (item.width + 40)*i + item.width / 2 - 10;
                    item.y =  all_itemH - 200 * u - 220
                    scrollView.addChild(item);
                }
            }

        }
        else
        {
            for(var u = 0; u < 2; u++)
            {
                for(var i = 0; i < 3; i++)
                {
                    j++;
                    if(j > count) {
                        break;
                    }

                    var chapterId = this._train_id + (j)
                    if(!Config.chapter[chapterId])
                    {
                        continue
                    }

                    var item = new TrainChooseItem(j, chapterId);
                    item.x = this._size.width/2 - item.width*1.5 + (item.width + 40)*i - 40;
                    item.y = WINSIZE.height/2 - 100 - 200 * u;
                    this.addChild(item);
                }
            }


        }


        } // Build chapter buttons once; DailyInfo refresh only changes the counter and timer.
        this.unschedule(this.onCountdown);
        this._gap_time = 0;
        if (this._timeTxt) {
            this._timeTxt.removeFromParent();
            this._timeTxt = null;
        }
        // CD时间
        if(gamePlayer.vip_lv < 11)
        {
            this._cd_time = Config.chapter[this._id].cd_time;
            this._gap_time = this._cd_time - this._time;
            if(this._gap_time > 0 && this._per_day_count > 0)
            {
                this._timeTxt = NumUnit.initLabel(this._size.width/2, this._size.height/2 + 150, this, 24, "");
                //this._prompt.x = this._size.width / 2 + 200;
                this.onCountdown();
                this.schedule(this.onCountdown,.5);
            }
        }
    },

    onCountdown : function () {
        this._nowTime = Cache.getServerTime()/1000;
        this._time = this._nowTime - this._justTime;
        this._gap_time = Math.max(0, this._cd_time - this._time);
        if(this._gap_time <= 0) {
            this.unschedule(this.onCountdown);
            if (this._timeTxt) this._timeTxt.setVisible(false);
            return;
        }
        var m = parseInt(this._gap_time / 60);
        var s = parseInt(this._gap_time % 60);
        var show_time = (m > 9 ? m : ("0" + m)) + ":" + (s > 9 ? s : ("0" + s));
        this._timeTxt.setString(LANSTR.TrainChooseView_next + show_time);
    },

    toTrainFightGo : function (id) {
        // 判断次数
        if(this._per_day_count <= 0) {
            NumUnit.prompts(LANSTR.TrainChooseView_countyiyongwan);
            return;
        }
        // 判断冷却时间
        if(this._gap_time > 0) {
            NumUnit.prompts(LANSTR.TrainChooseView_cdtime);
            return;
        }
        // 判断等级
        var lv_limit = Config.chapter[id].lv_limit;
        if(gamePlayer.team_lv < lv_limit) {
            var limitString = cc.formatStr(LANSTR.TrainChooseView_lvdadao, lv_limit);
            NumUnit.prompts(limitString);
            return;
        }

        var difficult = Config.chapter[id].difficult;
        var layer = new FightGoView(id, this._targe, difficult, this._per_day_count);
        this.addChild(layer);
    },

    onExit: function () {
        this.unschedule(this.onCountdown);
        EventDispatcher.shared().removeListener(EventConst.chooseTrainChapterId);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_TrainChooseView);
        this._super();
    }
});
