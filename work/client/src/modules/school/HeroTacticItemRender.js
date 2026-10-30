/**
 * Created by YanNX on 2015/4/15.
 */

var HeroTacticItemRender =  ccui.Layout.extend({

    _pos:null,
    _data:null,
    _frameImg:null,
    _levelTxt:null,
    _selectBtn:null,
    _tacticImg:null,

    ctor : function (pos) {
        this._super();
        this._pos = pos;
        this._selectBtn = ccui.Button.create();
        this._selectBtn.setPosition(this._selectBtn.width/2, this._selectBtn.height/2);
        this._selectBtn.addTouchEventListener(this.touchEvent ,this);
        this.setSize(cc.size(this._selectBtn.width, this._selectBtn.height));
        this._selectBtn.loadTextures("school_tactic_"+this._pos+".png", "school_tactic_down_"+this._pos +".png", "", ccui.Widget.PLIST_TEXTURE);
        this.addChild(this._selectBtn);
    },
    
    setData: function (data) {
        this._data = data;
        this.commitData();
    },

    commitData: function () {
        if(!this._data || !this._data.equipData) {
            if(this._frameImg)
                this._frameImg.removeFromParent();
            if(this._tacticImg)
                this._tacticImg.removeFromParent();
            if(this._levelTxt)
                this._levelTxt.removeFromParent();
            this._frameImg = null;
            this._levelTxt = null;
            this._tacticImg = null;
            return;
        }
        if(!this._tacticImg){
            this._tacticImg = NumUnit.initImage(0, 6, "#equip_" + this._data.equipData.id + ".jpg", this);
            this._tacticImg.setScale(0.7);
        }
        this._tacticImg.setSpriteFrame("equip_" + this._data.equipData.id + ".jpg");
        if(!this._frameImg){
            this._frameImg = NumUnit.initImage(this._tacticImg.x, this._tacticImg.y,  "#item_frame_" + this._data.equipData.quality + ".png", this, 1);
            this._frameImg.setScale(0.7);
        }
        this._frameImg.setSpriteFrame("item_frame_" + this._data.equipData.quality + ".png");
        if(!this._levelTxt){
            this._levelTxt = NumUnit.initLabelBlack(this._frameImg.x - this._frameImg.width/2 + 25, this._frameImg.y - this._frameImg.height/2 + 30, null, 20, "Lv" + this._data.level, null, null, 0, 0, 0);
            this.addChild(this._levelTxt, 2);
        }
        this._levelTxt.string = "Lv" + this._data.level;
    },

    touchEvent:function(sender, type) {
        switch (type) {
            case ccui.Widget.TOUCH_BEGAN:
                break;
            case ccui.Widget.TOUCH_MOVED:
                break;
            case ccui.Widget.TOUCH_ENDED:
                this.onSelect();
                break;
            case ccui.Widget.TOUCH_CANCELED:
                break;
            default:
                break;
        }
    },

    // 点击秘籍
    onSelect:function() {
        EventDispatcher.shared().dispatchEvent(EventConst.TacticSelect, this._pos, this._data);
    }

});
