/**
 * Created by Administrator on 2014/7/3.
 *
 * "狩猎森林"主界面
 */
var TrainMainLayer = BaseLayer.extend({

    _size : null,
    _targe : null,
    _tomorrow : null,
    _day : null,
    _hour : null,
    _grey : null,
    _forest_open_day : null,    // 狩猎之森开放日
    _rain_open_day : null,      // 雨之国开放日

    _forest_btn : null,
    _rain_btn : null,

    _bOpenActivity : null,      // 是否活动期间都开放

    ctor : function (targe) {
        this._size = cc.director.getWinSize();
        MAINSCENE.currentViewStatus = MAINSCENE.TRAIN_VIEW;

        this._targe = targe;
        this.onEase = false;
        this._super();
    },

    addRes:function() {
        this._super(res_Train);
    },

    initLayer : function () {
        this._super();

        EventDispatcher.shared().addListener(SVRCMD.HasSepcialChapterOpenInEvent, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.HasSepcialChapterOpenInEvent);
            Loading.remove();
            var errorcode = pkgReader.getErrorCode(data);
            if(errorcode){
                return;
            }

            this._bOpenActivity = data.data.hasOpenInEvent;
            if(this._bOpenActivity)
                this.init_bg();
            else {
                this.init_bg();
                this.init_data();
            }

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.HasSepcialChapterOpenInEvent, [Config.chapter[55041].difficult]);
    },

    init_bg : function () {
        var bg = NumUnit.initImage(this._size.width/2, this._size.height/2 - 40, TrainRes.huodong_bg, this);
        NumUnit.initBtnBack(50, this._size.height-50, this, this.onClose);

        var forest_bg = NumUnit.initImage(this._size.width/2 - 190, this._size.height/2 - 10, TrainRes.train_bg_01, this);
        var rain_bg = NumUnit.initImage(this._size.width/2 + 180, forest_bg.y, TrainRes.train_bg_02, this);

        var forest_name_bg = NumUnit.initImage(forest_bg.x, forest_bg.y - 180, TrainRes.beast_name_bg, this);
        var rain_name_bg = NumUnit.initImage(rain_bg.x, forest_name_bg.y, TrainRes.beast_name_bg, this);

        NumUnit.initImage(forest_name_bg.width/2, forest_name_bg.height/2, TrainRes.train_slzs, forest_name_bg);
        NumUnit.initImage(rain_name_bg.width/2, rain_name_bg.height/2, TrainRes.train_yzg, rain_name_bg);

        this._forest_btn = new cc.MenuItemImage(TrainRes.training_icon_forest, TrainRes.training_icon_forest, this.toForestChooseDifficulty, this);
        this._forest_btn.setPosition(forest_bg.x, forest_bg.y);

        this._rain_btn = new cc.MenuItemImage(TrainRes.training_icon_rain, TrainRes.training_icon_rain, this.toRainChooseDifficulty, this);
        this._rain_btn.setPosition(rain_bg.x, rain_bg.y);

        if(this._bOpenActivity) {
            var menu_btn = cc.Menu.create(this._forest_btn, this._rain_btn);
            menu_btn.setPosition(0, 0);
            this.addChild(menu_btn);
        }

    },

    init_data : function () {
        this._grey = cc.shaderCache.getProgram('gray_shader');

        // 设置遮罩
        if(cc.sys.isNative) // 在手机或C++上
        {
            this.rainGrey();
            this.forestGrey();
        }
        else
        {
            var forest_down_img = cc.Sprite.create(TrainRes.training_icon_forest);
            forest_down_img.color = cc.color.GRAY;
            this._forest_btn.setSelectedImage(forest_down_img);
            var forest_up_img = cc.Sprite.create(TrainRes.training_icon_forest);
            forest_up_img.color = cc.color.GRAY;
            this._forest_btn.setNormalImage(forest_up_img);

            var rain_down_img = cc.Sprite.create(TrainRes.training_icon_rain);
            rain_down_img.color = cc.color.GRAY;
            this._rain_btn.setSelectedImage(rain_down_img);
            var rain_up_img = cc.Sprite.create(TrainRes.training_icon_rain);
            rain_up_img.color = cc.color.GRAY;
            this._rain_btn.setNormalImage(rain_up_img);
        }
        this._forest_open_day = Config.chapter[55041].open_weekday.split("/");
        this._rain_open_day = Config.chapter[55031].open_weekday.split("/");

        //var myDate = new Date(Cache.getServerTime());
        //根据时区获取服务器时间
        var myDate = new Date(Cache.getServerTimeByZone());
        this._day = myDate.getDay();
        this._hour = myDate.getHours();
        if(this._day == 0)
            this._day = 7;
        for(var i = 0; i < this._forest_open_day.length; i++)
        {
            if((parseInt(this._forest_open_day[i])+1) == 8 && this._hour < 5)
                this._forest_open_day[i] = 0;
            if((this._day == this._forest_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._forest_open_day[i])+1) && this._hour < 5) ){//|| (this._day == 7 && this._hour >= 5) || (this._day == 1 && this._hour < 5)) {
                if(cc.sys.isNative) {
                    if(this._forest_btn){
                        this._forest_btn.removeFromParent();
                        this._forest_btn = null;
                    }
                    this._forest_btn = new cc.MenuItemImage(TrainRes.training_icon_forest, TrainRes.training_icon_forest, this.toForestChooseDifficulty, this);
                    this._forest_btn.setPosition(this._size.width/2 - 190, this._size.height/2 - 10);
                } else {
                    forest_down_img.color = cc.color.WHITE;
                    forest_up_img.color = cc.color.WHITE;
                }
            }
        }
        for(var i = 0; i < this._rain_open_day.length; i++)
        {
            if((parseInt(this._rain_open_day[i])+1) == 8 && this._hour < 5)
                this._rain_open_day[i] = 0;
            if((this._day == this._rain_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._rain_open_day[i])+1) && this._hour < 5)){// || (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5)) {
                if(cc.sys.isNative) {
                    if(this._rain_btn){
                        this._rain_btn.removeFromParent();
                        this._rain_btn = null;
                    }
                    this._rain_btn = new cc.MenuItemImage(TrainRes.training_icon_rain, TrainRes.training_icon_rain, this.toRainChooseDifficulty, this);
                    this._rain_btn.setPosition(this._size.width/2 + 180, this._size.height/2 - 10);
                } else {
                    rain_down_img.color = cc.color.WHITE;
                    rain_up_img.color = cc.color.WHITE;
                }
            }
        }

        // 最后add 是防止手机上无法对重新new的按钮之前add
        var menu_btn = cc.Menu.create(this._forest_btn, this._rain_btn);
        menu_btn.setPosition(0, 0);
        this.addChild(menu_btn);
    },

    forestGrey : function() {
        var forest_down_img = cc.Sprite.create(TrainRes.training_icon_forest);
        forest_down_img.setShaderProgram(this._grey);
        this._forest_btn.setSelectedImage(forest_down_img);
        var forest_up_img = cc.Sprite.create(TrainRes.training_icon_forest);
        forest_up_img.setShaderProgram(this._grey);
        this._forest_btn.setNormalImage(forest_up_img);
    },

    rainGrey : function() {
        var rain_down_img = cc.Sprite.create(TrainRes.training_icon_rain);
        rain_down_img.setShaderProgram(this._grey);
        this._rain_btn.setSelectedImage(rain_down_img);
        var rain_up_img = cc.Sprite.create(TrainRes.training_icon_rain);
        rain_up_img.setShaderProgram(this._grey);
        this._rain_btn.setNormalImage(rain_up_img);
    },

    toForestChooseDifficulty : function () {
        if(!this._bOpenActivity) {
            for(var i = 0; i < this._forest_open_day.length; i++) {
                if((parseInt(this._forest_open_day[i])+1) == 8 && this._hour < 5)
                    this._forest_open_day[i] = 0;
                if((this._day == this._forest_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._forest_open_day[i])+1) && this._hour < 5)){// || (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5)) {
                    var layer = new TrainChooseView(this._targe, TrainConst.TRAIN_FOREST, 55041);
                    this.addChild(layer);
                    return;
                }
            }
            var layer = new PromptPopup(TrainConst.TRAIN_FOREST);
            this.addChild(layer);
        } else {
            var layer = new TrainChooseView(this._targe, TrainConst.TRAIN_FOREST, 55041);
            this.addChild(layer);
        }
    },

    toRainChooseDifficulty : function () {
        if(!this._bOpenActivity) {
            for (var i = 0; i < this._rain_open_day.length; i++) {
                if ((parseInt(this._rain_open_day[i]) + 1) == 8 && this._hour < 5)
                    this._rain_open_day[i] = 0;
                if ((this._day == this._rain_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._rain_open_day[i]) + 1) && this._hour < 5)) {// || (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5)) {
                    var layer = new TrainChooseView(this._targe, TrainConst.TRAIN_RAIN, 55031);
                    this.addChild(layer);
                    return;
                }
            }
            var layer = new PromptPopup(TrainConst.TRAIN_RAIN);
            this.addChild(layer);
        } else {
            var layer = new TrainChooseView(this._targe, TrainConst.TRAIN_RAIN, 55031);
            this.addChild(layer);
        }
    },

    onExit:function() {
        mapMainChapterId = null;
        mapMainIsAgain = false;

        this._super();
    }
});