/**
 * Created by Administrator on 2014/6/24.
 *
 * "提示弹窗"
 */
var Confirm = BaseLayer.extend({

    _size : null,
    _msg : null,
    _ensureBtn : null,
    _cancelBtn : null,
    _isShowCancelBtn : null,

    // function
    _confirm_func : null,
    _cancel_func : null,
    _customConfirmBtn : null,
    _customCancelBtn : null,

    ctor : function (msg, func, showCancelBtn, cancelFunc, customSureBtn, customCancelBtn) {
        this._super();
        this._size = cc.director.getWinSize();

        this._msg = msg;
        this._confirm_func = func;
        this._isShowCancelBtn = showCancelBtn;
        this._cancel_func = cancelFunc;
        this._customCancelBtn = customCancelBtn;
        this._customConfirmBtn = customSureBtn;

        this.init_bg();
    },

    init_bg : function () {
        var bg = NumUnit.initScale9Sprite(this._size.width/2, this._size.height/2, 450, 300, this, 2);
        var txt = NumUnit.initLabel(this._size.width/2, 380, this, 28, this._msg, cc.color.WHITE, null, 300, 0);

        // 确定按钮
        if(this._customConfirmBtn)
        {
            this._ensureBtn = NumUnit.initButtonUI(this._customConfirmBtn.normal, this._customConfirmBtn.selected, this.onEnsureFrame, this);
        }
        else
        {
            this._ensureBtn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onEnsureFrame, this);
        }
        this.addChild(this._ensureBtn);

        if(this._isShowCancelBtn)
        {
            // 取消按钮
            if (this._customCancelBtn)
            {
                this._cancelBtn = NumUnit.initButtonUI(this._customCancelBtn.normal, this._customCancelBtn.selected, this.onCancelFrame, this);
            }
            else
            {
                this._cancelBtn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onCancelFrame, this);
            }
            this._cancelBtn.x = bg.x - 100;
            this._cancelBtn.y = 240;
            this.addChild(this._cancelBtn);

            this._ensureBtn.x = bg.x + 100;
            this._ensureBtn.y = this._cancelBtn.y;
            NumUnit.initLabelYellow(this._cancelBtn.x, this._cancelBtn.y, this, 30, this._customCancelBtn? this._customCancelBtn.label:LANSTR.Confirm_cancel);
        }
        else
        {
            this._ensureBtn.x = this._size.width/2;
            this._ensureBtn.y = 240;
        }

        NumUnit.initLabelYellow(this._ensureBtn.x, this._ensureBtn.y, this, 30, this._customConfirmBtn ? this._customConfirmBtn.label:LANSTR.Confirm_sure);
    },

    onEnsureFrame : function () {
        this.onClose();
        if(this._confirm_func)
            this._confirm_func.apply();
    },

    onCancelFrame : function () {
        this.onClose();
        if(this._cancel_func)
            this._cancel_func.apply();
    }
});


/**
 * 提示弹窗 new
 * 字体大小设置，居中 左对齐
 */
var ConfirmNew = BaseLayer.extend({

    _targe : null,
    _size : null,
    _msg : null,
    _ensureBtn : null,
    _cancelBtn : null,
    _isShowCancelBtn : null,

    // function
    _confirm_func : null,
    _cancel_func : null,

    ctor : function (msg, func, targe, size, showCancelBtn, cancelFunc) {
        this._super();

        this._msg = msg;
        this._confirm_func = func;
        this._targe = targe;
        this._size = size;
        this._isShowCancelBtn = showCancelBtn;
        this._cancel_func = cancelFunc;

        this.init_bg();
    },

    init_bg : function () {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 450, 300, this, 2);

        // 中间字的内容
        var txt = NumUnit.initLabel(WINSIZE.width/2, 380, this, this._size, this._msg, cc.color.WHITE, null, 380);
        txt.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);

        // 确定按钮
        this._ensureBtn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onEnsureFrame, this);
        this.addChild(this._ensureBtn);

        if(this._isShowCancelBtn)
        {
            // 取消按钮
            this._cancelBtn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onCancelFrame, this);
            this._cancelBtn.x = bg.x - 100;
            this._cancelBtn.y = 240;
            this.addChild(this._cancelBtn);
            NumUnit.initLabelYellow(this._cancelBtn.x, this._cancelBtn.y, this, 28, LANSTR.Confirm_cancel);

            this._ensureBtn.x = bg.x + 100;
            this._ensureBtn.y = this._cancelBtn.y;
        }
        else
        {
            this._ensureBtn.x = WINSIZE.width/2;
            this._ensureBtn.y = 240;
        }

        NumUnit.initLabelYellow(this._ensureBtn.x, this._ensureBtn.y, this, 28, LANSTR.Confirm_sure);
    },

    onEnsureFrame : function () {
        this.onClose();
        if(this._confirm_func)
            this._confirm_func.call(this._targe);
    },

    onCancelFrame : function () {
        this.onClose();
        if(this._cancel_func)
            this._cancel_func.call(this._targe);
    }
});
