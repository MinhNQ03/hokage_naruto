/**
 * Created by Administrator on 2014/8/6.
 */
var MaskLayer = cc.Layer.extend({

    _isButton : null,
    _touchmoved : null,
    _window_x : null,
    _window_y : null,
    _window_width : null,
    _window_height : null,
    _bHand : null,
    _func : null,
    _bText : null,
    _text_x : null,
    _text_y : null,
    _text : null,
    _bskip : null,

    _window : null,
    _sprite : null,

    _area : null,

    ctor : function(isButton, window_x, window_y, window_width, window_height, bHand, func, bText, text_x, text_y, text, bskip) {
        this._super();

        if(bText === undefined)
            bText = false;
        if(text_x == undefined)
            text_x = 0;
        if(text_y === undefined)
            text_y = 0;
        if(text == undefined)
            text = "";
        if(bskip == undefined)
            bskip = false;

        this._isButton = isButton;
        this._window_x = window_x;
        this._window_y = window_y;
        this._window_width = window_width;
        this._window_height = window_height;
        this._bHand = bHand;
        this._func = func;
        this._bText = bText;
        this._text_x = text_x;
        this._text_y = text_y;
        this._text = text;
        this._bskip = bskip;

        this.init_bg();
    },

    init_bg : function() {

        var window = this._window = cc.Scale9Sprite.create(res.Touming_png, cc.rect(5, 5, 10, 10));
        window.width = this._window_width;
        window.height = this._window_height;
        window.x = this._window_x;
        window.y = this._window_y;
        window.setAnchorPoint(0, 0);
        this.addChild(window);

        var before_position = null;
        var _this = this;
        var onTouch = cc.EventListener.create({
            event : cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches : false,
            onTouchBegan : function(touch, event) {
                _this._touchmoved = false;
                var target = event.getCurrentTarget();
                before_position = touch.getLocation();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var s = target.getContentSize();
                var rect = cc.rect(0, 0, s.width, s.height);

                if(cc.rectContainsPoint(rect, locationInNode))
                    return true;
                return false;
            },
            onTouchEnded : function(touch, event) {
                var target = event.getCurrentTarget();
                var end_position = touch.getLocation();

                if(_this._isButton){
                    _this._touchmoved = false;
                } else {
                    var distance = cc.pDistance(before_position, end_position);
                    if(distance >= 15){
                        _this._touchmoved = true;
                    }
                }

                if(_this._touchmoved){
                    return;
                }
                _this._touchmoved = false;
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var s = target.getContentSize();
                var rect = cc.rect(0, 0, s.width, s.height);

                if(cc.rectContainsPoint(rect, locationInNode))
                {
                    var layer = cc.director.getRunningScene().layer;
                    if(layer)
                        layer.onResume();

                    if(_this._func) {
                        _this._func();
                    }
//                    _this.removeFromParent();
                }

            }
        });
        cc.eventManager.addListener(onTouch, window);

        var sprite = this._sprite = cc.Sprite.create();
        this.addChild(sprite);
        sprite.setPosition(0, 0);

        var leftLayer = cc.LayerColor.create(cc.color(0, 0, 0, 1));
        leftLayer.width = this._window_x;
        leftLayer.height = this._window_height;
        leftLayer.x = 0;
        leftLayer.y = this._window_y;
        sprite.addChild(leftLayer);

        var rightLayer = cc.LayerColor.create(cc.color(0, 0, 0, 1));
        rightLayer.width = WINSIZE.width - this._window_x - this._window_width;
        rightLayer.height = this._window_height;
        rightLayer.x = this._window_x + this._window_width;
        rightLayer.y = this._window_y;
        sprite.addChild(rightLayer);

        var upLayer = cc.LayerColor.create(cc.color(0, 0, 0, 1));
        upLayer.width = WINSIZE.width;
        upLayer.height = this._window_y;
        upLayer.x = 0;
        upLayer.y = 0;
        sprite.addChild(upLayer);

        var downLayer = cc.LayerColor.create(cc.color(0, 0, 0, 1));
        downLayer.width = WINSIZE.width;
        downLayer.height = WINSIZE.height - this._window_y - this._window_height;
        downLayer.x = 0;
        downLayer.y = this._window_y + this._window_height;
        sprite.addChild(downLayer);

        var onSpriteTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,

            onTouchBegan:function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(window.x, window.y, window.width, window.height);

                if(cc.rectContainsPoint(rect, locationInNode))
                    return false;
                return true;
            },
            onTouchEnded:function() {

            }
        });
        cc.eventManager.addListener(onSpriteTouch, sprite);

        if(this._bHand)
            this.addHand();         // 添加引导手势
        if(this._bText)
            this.addExplain();      // 添加引导说明
        if(this._bskip)
            this.addSkip();         // 添加引导跳过
    },

    addHand : function() {
        this._area = DragonBonesNode.create("skeleton_guide_area", "texture_guide_area", "effect_guide_area");
        if(this._area) {
            this._area.setPosition(this._window_x + this._window_width/2, this._window_y + this._window_height/2);
            this.addChild(this._area);

            this._area.gotoAndPlay("effect");
            departJuggler.add(this._area);
        }

        var arrows = NumUnit.initImage(this._area.x, this._area.y, UiRes.arrowsPointer, this, 0, 0, 1);
        var a2 = cc.MoveBy.create(0.5, cc.p(15, -15));
        var action2 = cc.RepeatForever.create(cc.Sequence.create(a2, a2.reverse()));
        arrows.runAction(action2);
    },

    addExplain : function() {
        var bg = NumUnit.initImage(this._text_x, this._text_y, UiRes.guideBg, this);
        var str = NumUnit.initLabel(175, 60, bg, 24, this._text, gameColor.guide_text, null, 240, 50, 0);
    },

    addSkip : function() {
        var skip_btn = new cc.MenuItemImage(UiRes.skip, UiRes.skip, this.toSkip, this);
        skip_btn.setPosition(WINSIZE.width - skip_btn.width/2, skip_btn.height/2);
        var menu = cc.Menu.create(skip_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    toSkip : function() {
        GameGuideStep++;
        EventDispatcher.shared().dispatchEvent(EventConst.skipGuide, []);
        this.removeFromParent(true);
    },

    onExit : function() {
        if(this._area) {
            departJuggler.remove(this._area);
        }
        if(this._window)
            cc.eventManager.removeListeners(this._window);
        if(this._sprite)
            cc.eventManager.removeListeners(this._sprite);
        this._super();
    }
});