/**
 * Created by chen36 on 2015/1/30.
 *
 */
ccui.Layout.extend = cc.Class.extend;

var BeastItemRender = ccui.Layout.extend({

    day : null,
    hour : null,
    _status:null,
    sprite : null,
    _index : null,
    _targe : null,
    _tails : null,
    chapter_id : null,

    _bOpenActivity : null,          // 是否活动期间都开放

    ctor : function(index, targe, bOpenActivity) {
        this._super();
        this._index = index;
        this._targe = targe;
        this._bOpenActivity = bOpenActivity;
        this.init_bg();
    },

    init_bg : function () {
        var bg = null;
        var i = this._index % 3;
        if(i == 0)
            bg = NumUnit.initImage(0, 30, TrainRes.beast_bg_01, this);
        else
            bg = NumUnit.initImage(0, 30, TrainRes.beast_bg_02, this);

        var name_bg = NumUnit.initImage(0, -160, TrainRes.beast_name_bg, this);
        var name = NumUnit.initImage(name_bg.width/2, name_bg.height/2, "#beast_name_0" + (this._index+1) + ".png", name_bg);

        this.sprite = cc.Sprite.create();
        this.sprite.setPosition(0, 0);
        this.addChild(this.sprite);

        //if(this._index+1 == 3){ //三尾特殊判断
        //    this._status = TrainConst.STATUS_INACTIVE;
        //    var special = DragonBonesNode.create("skeleton_tails_" + (this._index+1), "texture_tails_" + (this._index+1), "effect_tails_" + (this._index+1));
        //    if(!special) return;
        //    special.setPosition(0, -50);
        //    this.sprite.addChild(special, 0);
        //    special.setScale(0.4);
        //    special.gotoAndPlay("effect");
        //    special.setColor(cc.color.GRAY);
        //}

        var _this = this;
        var isMoving = false;
        var posNow = null;
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false,
            onTouchBegan: function (touch, event) {
                isMoving = false;
                var target = event.getCurrentTarget();
                posNow = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(_this.sprite.x - 100, _this.sprite.y - 100, 200, 200);

                if(cc.rectContainsPoint(rect, posNow)) {
                    return true;
                }
                return false;
            },
            onTouchMoved : function (touch, event) {
                var target = event.getCurrentTarget();
                var location = target.convertToNodeSpace(touch.getLocation());
                if(Math.abs(location.x - posNow.x) > 10) {
                    isMoving = true;
                }
            },
            onTouchEnded : function () {
                if(isMoving)
                    return;

                // 如果在活动开放期间，关卡全部开放，不受星期限制
                if(_this._bOpenActivity)
                    _this.goChooseActivity();
                else
                    _this.goChoose();
            }
        });
        cc.eventManager.addListener(onTouch, this);

        this.commitData();
    },

    commitData: function () {
        this.chapter_id = 55040 + (this._index+1)*10 + 1;
        var chapterData = Config.chapter[this.chapter_id];
        if(!chapterData) return;

        this._status = TrainConst.STATUS_NOTOPEN;
        var open_day = chapterData.open_weekday.split("/"); // 开放日
        //var myDate = new Date(Cache.getServerTime());
        //根据时区获取服务器时间
        var myDate = new Date(Cache.getServerTimeByZone());
        this.day = myDate.getDay();
        this.hour = myDate.getHours();
        if(this.day == 0)
            this.day = 7;
        for(var i = 0; i < open_day.length; i++)
        {
            if((parseInt(open_day[i])+1) == 8 && this.hour < 5)
                open_day[i] = 0;
            if((this.day == open_day[i] && this.hour >= 5) || (this.day == (parseInt(open_day[i])+1) && this.hour < 5) )
            {
                this._status = TrainConst.STATUS_OPEN;
                break;
            }
        }

        // 如果在活动开放期间，关卡全部开放，不受星期限制
        if(this._bOpenActivity)
            this._status = TrainConst.STATUS_OPEN;

        var effect = DragonBonesNode.create("skeleton_tails_" + (this._index+1), "texture_tails_" + (this._index+1), "effect_tails_" + (this._index+1));
        this._tails = effect;
        if(!effect) return;
        effect.setPosition(0, -50);
        this.sprite.addChild(effect, 0);
        effect.setScale(0.4);
        effect.gotoAndPlay("effect");

        if(this._status == TrainConst.STATUS_OPEN){
            juggler.add(effect);
        }else{
            effect.setColor(cc.color.GRAY);
        }

    },

    goChoose : function () {
        if(this._status == TrainConst.STATUS_INACTIVE) {
            NumUnit.prompts(LANSTR.BeastItemRender_weikaifang);
            return;
        }

        var moster_type = 55040 + (this._index+1)*10;

        if(this._status == TrainConst.STATUS_OPEN){
            var chooseLayer = new TrainChooseView(this._targe, moster_type, this.chapter_id);
            this._targe.addChild(chooseLayer, 14);
            return;
        }
        var layer = new PromptPopup(moster_type);
        this._targe.addChild(layer, 30);
    },

    goChooseActivity : function () {
        var moster_type = 55040 + (this._index+1)*10;
        if(this._status == TrainConst.STATUS_OPEN){
            var chooseLayer = new TrainChooseView(this._targe, moster_type, this.chapter_id);
            this._targe.addChild(chooseLayer, 14);
            return;
        }
    },

    onExit : function () {
        if(this._tails) {
            juggler.remove(this._tails);
        }
        cc.eventManager.removeListener(this);
        this._super();
    }
});
