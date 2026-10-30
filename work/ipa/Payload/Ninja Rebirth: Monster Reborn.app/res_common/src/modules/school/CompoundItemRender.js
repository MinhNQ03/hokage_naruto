/**
 * Created by chen36 on 2015/4/3.
 */
var CompoundItemRender = ccui.Layout.extend({

    _obj: null,
    _btn_item: null,
    _icon_del: null,       // 减去图标
    _del_status: false,    // 减号状态

    ctor: function(obj) {
        this._super();

        if (!obj) return;
        this._obj = obj;

        this._btn_item = ccui.Button.create();
        this._btn_item.loadTextures("equip_" + this._obj.equipData.id + ".jpg", "equip_" + this._obj.equipData.id + ".jpg", "", ccui.Widget.PLIST_TEXTURE);
        this._btn_item.addTouchEventListener(this.touchEvent, this);
        this.setSize(cc.size(this._btn_item.width, this._btn_item.height));
        this._btn_item.setPosition(this._btn_item.width / 2, this._btn_item.height / 2);
        this.addChild(this._btn_item);

        NumUnit.initImage(this._btn_item.x, this._btn_item.y, "#item_frame_" + this._obj.equipData.quality + ".png", this, 1);
        NumUnit.initLabelBlack(this._btn_item.x - this._btn_item.width / 2 + 5, this._btn_item.y - this._btn_item.height / 2 + 10, this._btn_item, 25, "Lv" + this._obj.level, null, null, 0, 0, 0);

        // 减号图片
        this._icon_del = NumUnit.initButtonUI(SchoolRes.school_choose, SchoolRes.school_choose, this.onDel, this);
        this._icon_del.setPosition(this._btn_item.width - 11, this._btn_item.height - 11);
        this.addChild(this._icon_del, 2);
        if (this._obj.bcancel)
        {
            this._icon_del.visible = true;
            this._icon_del.setEnabled(true);
            this._btn_item.setEnabled(false);
        } else
        {
            this._icon_del.visible = false;
            this._icon_del.setEnabled(false);
            this._btn_item.setEnabled(true);
        }
    },

    touchEvent: function(sender, type) {
        switch (type)
        {
            case ccui.Widget.TOUCH_BEGAN:
                this.setScale(0.7);
                break;
            case ccui.Widget.TOUCH_MOVED:
                break;
            case ccui.Widget.TOUCH_ENDED:
                this.setScale(0.8);
                this.onSelect();
                this.onPopUpPrompt();
                break;
            case ccui.Widget.TOUCH_CANCELED:
                this.setScale(0.8);
                break;
            default:
                break;
        }
    },

    // 选择装备
    onSelect: function() {
        if (CompoundView.max_level)
        {
            NumUnit.prompts(LANSTR.CompoundView_mijiyidaozuigaodengji);
            return;
        }

        if(this._obj.bcancel)
        {
            return;
        }

        this._obj.bcancel = true;
        this._btn_item.setEnabled(false);
        this._icon_del.visible = true;
        this._icon_del.setEnabled(true);
        CompoundView.use_tactics.push(this._obj.id);
        //EventDispatcher.shared().dispatchEvent(EventConst.updateCompoundTactic, [this._obj.equipData.forge_coin, this._obj.level]);
        EventDispatcher.shared().dispatchEvent(EventConst.updateCompoundTactic, [1, this._obj]);
    },

    // 取消选择
    onDel: function() {

        this._obj.bcancel = false;
        this._btn_item.setEnabled(true);
        this._icon_del.visible = false;
        this._icon_del.setEnabled(false);
        for (var i in CompoundView.use_tactics)
        {
            if (this._obj.id == CompoundView.use_tactics[i])
                CompoundView.use_tactics.splice(i, 1);
        }
        //EventDispatcher.shared().dispatchEvent(EventConst.updateCompoundTactic, [-this._obj.equipData.forge_coin, this._obj.level]);
        EventDispatcher.shared().dispatchEvent(EventConst.updateCompoundTactic, [-1, this._obj]);
    },

    /**
     * 弹出提示框
     */
    onPopUpPrompt: function() {
        if (!this._obj || !this._obj.equipData) return;
        var promptBox = PromptBoxManager.instance().getPromptContent(this._obj);
        if (promptBox)
        {
            var touchBg = cc.LayerColor.create(cc.color(0, 0, 0), WINSIZE.width, WINSIZE.height);
            touchBg.setOpacity(0);
            var curScene = cc.director.getRunningScene();
            curScene.addChild(touchBg);
            curScene.addChild(promptBox);
            var parent = this.getParent();
            var pos = parent.convertToWorldSpaceAR(this.getPosition());
            promptBox.setPosition(cc.pAdd(pos, cc.p(promptBox.width / 2 + this.width / 2 + 20, 0)));
            cc.eventManager.addListener(cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: true,
                onTouchBegan: function() {
                    return true;
                },
                onTouchEnded: function() {
                    cc.eventManager.removeListeners(touchBg);
                    touchBg.removeFromParent();
                    promptBox.removeFromParent();
                }
            }), touchBg);
        }
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
