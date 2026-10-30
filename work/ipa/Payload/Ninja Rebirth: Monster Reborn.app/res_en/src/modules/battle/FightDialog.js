/**
 * Created by Administrator on 2014/8/4.
 */

var FightDialog = BaseLayer.extend({

    _datas: null,
    _func: null,
    _index: 0,   // 当前第 N 条对话

    _floor: null,
    _txt_name: null,
    _txt_talk: null,
    _img_head: null,

    ctor: function(datas, func, autoClick) {
        this._super();

        this._index = 0;
        this._datas = datas;
        this._func = func;

        this.addDialog();

        var _this = this;
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function() {
                return true;
            },
            onTouchEnded: function() {
                _this.addDialog();
            }
        }), this);

        if (autoClick)
        {
            // 自动战斗，尝试自动点击
            this.schedule(this.onAutoDialog, 2);
        }
    },

    onAutoDialog: function() {
        this.addDialog();
    },

    addDialog: function() {
        var data = this._datas[this._index];

        if (!data)
        {
            if (this._func)
            {
                this._func.apply();
            }
            else
            {
                var curScene = cc.director.getRunningScene();
                if (curScene instanceof FightScene)
                {
                    curScene.layer.onResume();//SetLastDialog
                }
            }
            Netty.shared().sendPackage(SVRCMD.SetLastDialog, [this._datas[0].character_id * 10 + this._datas[0].wave]);
            this.onClose();
            return;
        }

        if (this._floor)
        {
            this._floor.removeFromParent();
            this._txt_name.removeFromParent();
            this._txt_talk.removeFromParent();
        }
        if (this._img_head)
        {
            this._img_head.removeFromParent();
            this._img_head = null;
        }

        this._floor = NumUnit.initImage(WINSIZE.width / 2, 0, UiRes.talk_frame, this, 0, 0.5, 0);
        this._txt_name = NumUnit.initLabel(WINSIZE.width / 2 - 243, 200, this, 28, data.hero_name);
        this._txt_talk = NumUnit.initLabel(WINSIZE.width / 2 - 388, 130, this, 28, data.text, null, null, 780, 0, 0, 1);

        var aa = cc.spriteFrameCache.getSpriteFrame("body_" + data.img_id + ".png");
        if (data.img_id > 0 && aa)
            this._img_head = NumUnit.initImage(WINSIZE.width / 2 - 300, 215, "#body_" + data.img_id + ".png", this, -1, 0.5, 0);

        if (data.position == 2)
        {
            this._floor.scaleX = -1;
            this._txt_name.x = WINSIZE.width / 2 + 243;
            if (this._img_head)
            {
                this._img_head.scaleX = -1;
                this._img_head.x = WINSIZE.width / 2 + 300;
            }
        }

        this._index++;
    },

    onExit: function() {
        this.unschedule(this.onAutoDialog)
        cc.eventManager.removeListeners(this);
        this._super();
    }
});
