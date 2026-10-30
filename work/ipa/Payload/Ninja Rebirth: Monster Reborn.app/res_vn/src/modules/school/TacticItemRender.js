/**
 * Created by YanNX on 2015/4/15.
 */

var TacticItemRender = ccui.Layout.extend({

    index:null, //tab控制器使用
    _data:null,
    _frameImg:null,
    _selected:null, //是否选中状态
    _btnTactic:null,
    _selectedFrame:null,

    ctor : function (data) {
        this._super();
        this._data = data;
        this._selected = false;
        this.commitData();
    },

    commitData: function () {
        if(!this._data || !this._data.equipData) return;
        this._btnTactic = new ccui.Button();
        this._btnTactic.loadTextures("equip_" + this._data.equipData.id + ".jpg", "equip_" + this._data.equipData.id + ".jpg", "", ccui.Widget.PLIST_TEXTURE);
        this._btnTactic.addTouchEventListener(this.touchEvent ,this);
        this.setSize(cc.size(this._btnTactic.width, this._btnTactic.height));
        this._btnTactic.setPosition(this._btnTactic.width/2, this._btnTactic.height/2);
        this._btnTactic.setScale(0.8);
        this.addChild(this._btnTactic);

        this._selectedFrame = NumUnit.initImage(0, 0, SchoolRes.school_tactic_selected, this, -1);
        this._selectedFrame.setPosition(this._btnTactic.x, this._btnTactic.y);
        this._selectedFrame.setScale(0.8);
        this._selectedFrame.visible = false;

        this._frameImg = NumUnit.initImage(this._btnTactic.x, this._btnTactic.y,  "#item_frame_" + this._data.equipData.quality + ".png", this, 1);
        this._frameImg.setScale(0.8);
        var lvTxt = NumUnit.initLabelBlack(this._btnTactic.x - this._btnTactic.width/2 + 15, this._btnTactic.y - this._btnTactic.height/2 + 20, null, 20, "Lv" + this._data.level, null, null, 0, 0, 0);
        this.addChild(lvTxt, 2);
        var txt = NumUnit.initLabel(this._btnTactic.x, this._btnTactic.y - 48, this, Cache.languageConfig.SchoolView_select_item, this._data.equipData.name, null, null, 100, 0, 0.5, 1);
        txt.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
    },

    touchEvent:function(sender, type) {
        switch (type) {
            case ccui.Widget.TOUCH_BEGAN:
                this._frameImg.setScale(0.7);
                this._btnTactic.setScale(0.7);
                break;
            case ccui.Widget.TOUCH_MOVED:
                break;
            case ccui.Widget.TOUCH_ENDED:
                this._frameImg.setScale(0.8);
                this._btnTactic.setScale(0.8);
                this.onPopUpPrompt();
                EventDispatcher.shared().dispatchEvent(EventConst.SelectItemRender, this.index);
                break;
            case ccui.Widget.TOUCH_CANCELED:
                this._frameImg.setScale(0.8);
                this._btnTactic.setScale(0.8);
                break;
            default:
                break;
        }
    },

    setSelected: function (value) {
        if(this._selected == value) return;
        this._selected = value;
        this._selectedFrame.visible = value;
        if(value){
            EventDispatcher.shared().dispatchEvent(EventConst.TacticEquipSelect, this._data);
        }
    },
    
    getSelected: function () {
        return this._selected;
    },

    /**
     * 弹出提示框
     */
    onPopUpPrompt:function() {
        if(!this._data || !this._data.equipData) return;
        var promptBox = PromptBoxManager.instance().getPromptContent(this._data);
        if(promptBox){
            var touchBg = cc.LayerColor.create(cc.color(0,0,0), WINSIZE.width, WINSIZE.height);
            touchBg.setOpacity(0);
            var curScene = cc.director.getRunningScene();
            curScene.addChild(touchBg);
            curScene.addChild(promptBox);
            var parent = this.getParent();
            var pos = parent.convertToWorldSpaceAR(this.getPosition());
            promptBox.setPosition(cc.pAdd(pos,cc.p(promptBox.width/2+this.width/2+ 20, 0)));
            cc.eventManager.addListener(cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: true,
                onTouchBegan:function() {
                    return true;
                },
                onTouchEnded:function() {
                    cc.eventManager.removeListeners(touchBg);
                    touchBg.removeFromParent();
                    promptBox.removeFromParent();
                }
            }), touchBg);
        }
    }
});

var _pro = TacticItemRender.prototype;
cc.defineGetterSetter(_pro, "selected", _pro.getSelected, _pro.setSelected);
