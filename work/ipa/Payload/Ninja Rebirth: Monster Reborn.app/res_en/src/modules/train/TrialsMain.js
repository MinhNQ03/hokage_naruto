/**
 * Created by Administrator on 2014/7/4.
 *
 * "忍者试炼"主界面
 */
var TrialsMainLayer = BaseLayer.extend({

    _size : null,
    _targe : null,
    _day : null,
    _hour : null,
    _grey : null,

    _waterfall_btn : null,
    _palace_btn : null,
    _woman_btn : null,

    _effect_water : null,       // 水特效
    _effect_smoke : null,       // 烟特效

    _waterfall_open_day : null,     // 真实瀑布开放日
    _palace_open_day : null,        // 蛤蟆神殿开放日
    _woman_open_day : null,         // 女忍者之道开放日

    _bOpenActivity : null,          // 是否活动期间都开放

    ctor : function (targe) {
        this._size = cc.director.getWinSize();
        MAINSCENE.currentViewStatus = MAINSCENE.TRIALS_VIEW;

        this._targe = targe;
        this._effect_smoke = [];
        //this.onEase = false;
        this._super();
    },

    addRes:function() {
        this._super(res_trials);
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
        Netty.shared().sendPackage(SVRCMD.HasSepcialChapterOpenInEvent, [Config.chapter[55001].difficult]);
    },

    init_bg : function () {
        var bg = NumUnit.initImage(this._size.width/2, this._size.height/2 - 40, TrainRes.huodong_bg, this);
        NumUnit.initBtnBack(50, this._size.height-50, this, this.onClose);

        var waterfall_bg = NumUnit.initImage(this._size.width/2 - 250, this._size.height/2 - 10, TrainRes.beast_bg_01, this);
        var palace_bg = NumUnit.initImage(this._size.width/2, waterfall_bg.y, TrainRes.beast_bg_01, this);
        var woman_bg = NumUnit.initImage(this._size.width/2 + 250, waterfall_bg.y, TrainRes.beast_bg_02, this);
        waterfall_bg.setScale(0.9);
        palace_bg.setScale(0.9);
        woman_bg.setScale(0.9);

        var waterfall_name_bg = NumUnit.initImage(waterfall_bg.x, waterfall_bg.y - 180, TrainRes.beast_name_bg, this);
        var palace_name_bg = NumUnit.initImage(palace_bg.x, waterfall_name_bg.y, TrainRes.beast_name_bg, this);
        var woman_name_bg = NumUnit.initImage(woman_bg.x, waterfall_name_bg.y, TrainRes.beast_name_bg, this);

        NumUnit.initImage(waterfall_name_bg.width/2, waterfall_name_bg.height/2, TrainRes.zspb, waterfall_name_bg);
        NumUnit.initImage(palace_name_bg.width/2, palace_name_bg.height/2, TrainRes.hmsd, palace_name_bg);
        NumUnit.initImage(woman_name_bg.width/2, woman_name_bg.height/2, TrainRes.nrzzd, woman_name_bg);

        this._waterfall_btn = new cc.MenuItemImage(TrainRes.practice_icon_01, TrainRes.practice_icon_01, this.toWaterfall, this);
        this._waterfall_btn.setPosition(this._size.width/2 - 250, this._size.height/2 - 30);

        this._palace_btn = new cc.MenuItemImage(TrainRes.practice_icon_02, TrainRes.practice_icon_02, this.toPalace, this);
        this._palace_btn.setPosition(this._size.width/2, this._waterfall_btn.y);

        this._woman_btn = new cc.MenuItemImage(TrainRes.practice_icon_03, TrainRes.practice_icon_03, this.toWoman, this);
        this._woman_btn.setPosition(this._size.width/2 + 250, this._waterfall_btn.y);

        if(this._bOpenActivity) {
            var menu_btn = cc.Menu.create(this._waterfall_btn, this._palace_btn, this._woman_btn);
            menu_btn.setPosition(0, 0);
            this.addChild(menu_btn);
        }

    },

    init_data : function () {

        this._grey = cc.shaderCache.getProgram('gray_shader');

        // 设置遮罩
        if(cc.sys.isNative) // 在手机或C++上
        {
            this.waterfallGrey();
            this.palaceGrey();
            this.womanGrey();
        }
        else
        {
            var waterfall_down_img = cc.Sprite.create(TrainRes.practice_icon_01);
            waterfall_down_img.color = cc.color.GRAY;
            this._waterfall_btn.setSelectedImage(waterfall_down_img);
            var waterfall_up_img = cc.Sprite.create(TrainRes.practice_icon_01);
            waterfall_up_img.color = cc.color.GRAY;
            this._waterfall_btn.setNormalImage(waterfall_up_img);

            var palace_down_img = cc.Sprite.create(TrainRes.practice_icon_02);
            palace_down_img.color = cc.color.GRAY;
            this._palace_btn.setSelectedImage(palace_down_img);
            var palace_up_img = cc.Sprite.create(TrainRes.practice_icon_02);
            palace_up_img.color = cc.color.GRAY;
            this._palace_btn.setNormalImage(palace_up_img);

            var woman_down_img = cc.Sprite.create(TrainRes.practice_icon_03);
            woman_down_img.color = cc.color.GRAY;
            this._woman_btn.setSelectedImage(woman_down_img);
            var woman_up_img = cc.Sprite.create(TrainRes.practice_icon_03);
            woman_up_img.color = cc.color.GRAY;
            this._woman_btn.setNormalImage(woman_up_img);
        }

        this._waterfall_open_day = Config.chapter[55001].open_weekday.split("/");
        this._palace_open_day = Config.chapter[55011].open_weekday.split("/");
        this._woman_open_day = Config.chapter[55021].open_weekday.split("/");

        //var myDate = new Date(Cache.getServerTime());
        //根据时区获取服务器时间
        var myDate = new Date(Cache.getServerTimeByZone());
        this._day = myDate.getDay();
        this._hour = myDate.getHours();
        if(this._day == 0)
            this._day = 7;
        for(var i = 0; i < this._waterfall_open_day.length; i++)
        {
            if((parseInt(this._waterfall_open_day[i])+1) == 8 && this._hour < 5)
                this._waterfall_open_day[i] = 0;
            if((this._day == this._waterfall_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._waterfall_open_day[i])+1) && this._hour < 5) )//|| (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5))
            {
                if(cc.sys.isNative) {
                    if(this._waterfall_btn) {
                        this._waterfall_btn.removeFromParent();
                        this._waterfall_btn = null;
                    }
                    this._waterfall_btn = new cc.MenuItemImage(TrainRes.practice_icon_01, TrainRes.practice_icon_01, this.toWaterfall, this);
                    this._waterfall_btn.setPosition(this._size.width/2 - 250, this._size.height/2 - 30);
                } else {
                    waterfall_down_img.color = cc.color.WHITE;
                    waterfall_up_img.color = cc.color.WHITE;
                }

                if(!this._effect_water) {
                    this._effect_water = NumUnit.onEffectforever(this, this._waterfall_btn.x+8, this._waterfall_btn.y-22, "skeleton_training_water", "texture_training_water", "effect_training_water");
                    this._effect_water.setLocalZOrder(1);
                }
            }
        }

        var isPalaceOpen = false; //是否神殿开启
        for(var i = 0; i < this._palace_open_day.length; i++)
        {
            if((parseInt(this._palace_open_day[i])+1) == 8 && this._hour < 5)
                this._palace_open_day[i] = 0;
            if((this._day == this._palace_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._palace_open_day[i])+1) && this._hour < 5))// || (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5))
            {
                if(cc.sys.isNative) {
                    if(this._palace_btn) {
                        this._palace_btn.removeFromParent();
                        this._palace_btn = null;
                    }
                    this._palace_btn = new cc.MenuItemImage(TrainRes.practice_icon_02, TrainRes.practice_icon_02, this.toPalace, this);
                    this._palace_btn.setPosition(this._size.width/2, this._size.height/2 - 30);
                } else {
                    palace_down_img.color = cc.color.WHITE;
                    palace_up_img.color = cc.color.WHITE;
                }

                isPalaceOpen = true;
            }
        }

        if(isPalaceOpen){
            if(this._effect_smoke.length <= 0) {
                this.schedule(this.addSmoke, 2, null, 2);
                this.addSmoke();
            }
        }

        for(var i = 0; i < this._woman_open_day.length; i++)
        {
            if((parseInt(this._woman_open_day[i])+1) == 8 && this._hour < 5)
                this._woman_open_day[i] = 0;
            if((this._day == this._woman_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._woman_open_day[i])+1) && this._hour < 5)){// || (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5)) {
                if(cc.sys.isNative) {
                    if(this._woman_btn) {
                        this._woman_btn.removeFromParent();
                        this._woman_btn = null;
                    }
                    this._woman_btn = new cc.MenuItemImage(TrainRes.practice_icon_03, TrainRes.practice_icon_03, this.toWoman, this);
                    this._woman_btn.setPosition(this._size.width/2 + 250, this._size.height/2 - 30);
                } else {
                    woman_down_img.color = cc.color.WHITE;
                    woman_up_img.color = cc.color.WHITE;
                }
            }
        }

        // 最后add 是防止手机上无法对重新new的按钮之前add
        var menu_btn = cc.Menu.create(this._waterfall_btn, this._palace_btn, this._woman_btn);
        menu_btn.setPosition(0, 0);
        this.addChild(menu_btn);
    },

    // 加烟
    addSmoke:function() {
        for(var j = 0; j < 4; j++) {
            this.addSmokeEffect(j);
        }
    },

    addSmokeEffect:function(index) {
        var xx = Math.random()*60 - 30 + this._palace_btn.x;
        var yy = Math.random()*20 - 50 + this._palace_btn.y;
        var callback = null;
        var _this = this;
        if(this._effect_smoke[index]) {
            callback = function() {
                _this._effect_smoke[index].setPosition(xx, yy);
                _this._effect_smoke[index].gotoAndPlay("effect");
                _this._effect_smoke[index].visible = true;
            };
        } else {
            callback = function() {
                _this._effect_smoke[index] = NumUnit.onEffectOnce(_this, xx, yy, "skeleton_training_smoke", "texture_training_smoke", "effect_training_smoke");
                _this._effect_smoke[index].setLocalZOrder(1);
            };
        }
        this.unschedule(callback);
        this.scheduleOnce(callback, 0.5*index);
    },

    waterfallGrey : function () {
        var waterfall_down_img = cc.Sprite.create(TrainRes.practice_icon_01);
        waterfall_down_img.setShaderProgram(this._grey);
        this._waterfall_btn.setSelectedImage(waterfall_down_img);
        var waterfall_up_img = cc.Sprite.create(TrainRes.practice_icon_01);
        waterfall_up_img.setShaderProgram(this._grey);
        this._waterfall_btn.setNormalImage(waterfall_up_img);
    },

    palaceGrey : function () {
        var palace_down_img = cc.Sprite.create(TrainRes.practice_icon_02);
        palace_down_img.setShaderProgram(this._grey);
        this._palace_btn.setSelectedImage(palace_down_img);
        var palace_up_img = cc.Sprite.create(TrainRes.practice_icon_02);
        palace_up_img.setShaderProgram(this._grey);
        this._palace_btn.setNormalImage(palace_up_img);
    },

    womanGrey : function() {
        var woman_down_img = cc.Sprite.create(TrainRes.practice_icon_03);
        woman_down_img.setShaderProgram(this._grey);
        this._woman_btn.setSelectedImage(woman_down_img);
        var woman_up_img = cc.Sprite.create(TrainRes.practice_icon_03);
        woman_up_img.setShaderProgram(this._grey);
        this._woman_btn.setNormalImage(woman_up_img);
    },

    toWaterfall : function () {
        if(!this._bOpenActivity) {
            for(var i = 0; i < this._waterfall_open_day.length; i++) {
                if((parseInt(this._waterfall_open_day[i])+1) == 8 && this._hour < 5)
                    this._waterfall_open_day[i] = 0;
                if((this._day == this._waterfall_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._waterfall_open_day[i])+1) && this._hour < 5))// || (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5))
                {
                    var layer = new TrainChooseView(this._targe, TrainConst.TRIALS_WATERFALL, 55001);
                    this.addChild(layer, 2);
                    return;
                }
            }
            var layer = new PromptPopup(TrainConst.TRIALS_WATERFALL);
            this.addChild(layer, 2);
        } else {
            var layer = new TrainChooseView(this._targe, TrainConst.TRIALS_WATERFALL, 55001);
            this.addChild(layer, 2);
        }
    },

    toPalace : function () {
        if(!this._bOpenActivity) {
            for (var i = 0; i < this._palace_open_day.length; i++) {
                if ((parseInt(this._palace_open_day[i]) + 1) == 8 && this._hour < 5)
                    this._palace_open_day[i] = 0;
                if ((this._day == this._palace_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._palace_open_day[i]) + 1) && this._hour < 5))// || (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5))
                {
                    var layer = new TrainChooseView(this._targe, TrainConst.TRIALS_PALACE, 55011);
                    this.addChild(layer, 2);
                    return;
                }
            }
            var layer = new PromptPopup(TrainConst.TRIALS_PALACE);
            this.addChild(layer, 2);
        } else {
            var layer = new TrainChooseView(this._targe, TrainConst.TRIALS_PALACE, 55011);
            this.addChild(layer, 2);
        }
    },

    toWoman : function () {
        if(!this._bOpenActivity) {
            for(var i = 0; i < this._woman_open_day.length; i++) {
                if((parseInt(this._woman_open_day[i])+1) == 8 && this._hour < 5)
                    this._woman_open_day[i] = 0;
                if((this._day == this._woman_open_day[i] && this._hour >= 5) || (this._day == (parseInt(this._woman_open_day[i])+1) && this._hour < 5))// || (this._day == 0 && this._hour >= 5) || (this._day == 1 && this._hour < 5))
                {
                    var layer = new TrainChooseView(this._targe, TrainConst.TRIALS_WOMAN, 55021);
                    this.addChild(layer, 2);
                    return;
                }
            }
            var layer = new PromptPopup(TrainConst.TRIALS_WOMAN);
            this.addChild(layer, 2);
        } else {
            var layer = new TrainChooseView(this._targe, TrainConst.TRIALS_WOMAN, 55021);
            this.addChild(layer, 2);
        }
    },

    onExit:function() {
        if(this._effect_water) {
            juggler.remove(this._effect_water);
        }
        for(var i = 0; i < this._effect_smoke.length; i++) {
            if(this._effect_smoke[i])
                juggler.remove(this._effect_smoke[i]);
        }
        this._effect_smoke = null;
        mapMainChapterId = null;
        mapMainIsAgain = false;
        this._super();
    }
});