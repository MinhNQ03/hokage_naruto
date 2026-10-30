/**
 * Created by Administrator on 2014/5/27.
 */
var FightGoNpcItem = cc.Layer.extend({

    popup : null,

    ctor : function (obj) {
        this._super();

        this.init(obj);
    },

    init : function (obj) {
        var icon_id = Hero.getHeroAwakenIconId(obj);

        var npcImg = NumUnit.initImageTwo(0, 0, "#head_" + icon_id + ".jpg", "#head_quality_" + obj.quality + ".png", this, 1);

        // 按住npc图标时 显示提示
        var _this = this;
        var onTouch = cc.EventListener.create({
            event : cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches : true, // 只会触发一个
            onTouchBegan : function (touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(-npcImg.width/2, -npcImg.height/2, npcImg.width, npcImg.height);

                if(cc.rectContainsPoint(rect, locationInNode))
                {
                    var txt_name = NumUnit.initLabel(20, 0, null, 20, obj.config.name + "\n", cc.color.WHITE, null, 0, 0, 0, 1);
                    var txt_level = NumUnit.initLabel(txt_name.getContentSize().width + 30, 0, null, 20, "Lv." + obj.level, cc.color.WHITE, null, 0, 0, 0, 1);
                    var hei0 = txt_name.getContentSize().height;
                    var intro = NumUnit.initLabel(20, 0, null, 20, obj.config.intro, cc.color.WHITE, null, 260, 0, 0, 1);
                    var hei = intro.getContentSize().height;
                    var intro2 = NumUnit.initLabel(20, 0, null, 20, obj.config.intro2, gameColor.gold, null, 260, 0, 0, 1);
                    var hei2 = intro2.getContentSize().height;

                    var scene = cc.director.getRunningScene();
                    var pos = npcImg.convertToWorldSpaceAR(cc.p(0, 0));
                    var hh = pos.y + npcImg.height/2 + 10;
                    _this.popup = NumUnit.initScale9Sprite(pos.x, 0, 300, hei0 + hei + hei2 + 40, scene, 2, 30);
                    _this.popup.y = hh + _this.popup.height/2;
                    if(_this.popup.height > WINSIZE.height - hh)
                        _this.popup.y = WINSIZE.height - _this.popup.height / 2 - 10;

                    txt_name.y = txt_level.y = _this.popup.height - 20;
                    intro.y = _this.popup.height - hei0 - 20;
                    intro2.y = _this.popup.height - hei0 - hei - 20;
                    _this.popup.addChild(txt_name);
                    _this.popup.addChild(txt_level);
                    _this.popup.addChild(intro);
                    _this.popup.addChild(intro2);

                    return true;
                }
                return false;
            },

            onTouchEnded : function (touch, event) {
                if(_this.popup) {
                    _this.popup.removeFromParent();
                    _this.popup = null;
                }
            }
        });
        cc.eventManager.addListener(onTouch, this);
    },

    onExit : function() {
        cc.eventManager.removeListeners(this);
        this._super();
    }
});