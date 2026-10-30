/**
 * Created by Administrator on 2014/5/19.
 */

// 使能滑动 且滑动时不触发点击事件
var ScrollMenu = cc.Menu.extend({

    ctor: function (menuItems) {
        cc.LayerRGBA.prototype.ctor.call(this);
        this._color = cc.color.WHITE;
        this.enabled = false;
        this._opacity = 255;
        this._selectedItem = null;
        this._state = -1;

        this._touchListener = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false,  // 改为 false
            onTouchBegan: this._onTouchBegan,
            onTouchMoved: this._onTouchMoved,
            onTouchEnded: this._onTouchEnded,
            onTouchCancelled: this._onTouchCancelled
        });

        if ((arguments.length > 0) && (arguments[arguments.length - 1] == null))
            cc.log("parameters should not be ending with null in Javascript");

        var argc = arguments.length, items;
        if (argc == 0) {
            items = [];
        } else if (argc == 1) {
            if (menuItems instanceof Array) {
                items = menuItems;
            }
            else items = [menuItems];
        }
        else if (argc > 1) {
            items = [];
            for (var i = 0; i < argc; i++) {
                if (arguments[i])
                    items.push(arguments[i]);
            }
        }
        this.initWithArray(items);
    },

    _onTouchMoved : function (touch, event) {
        var target = event.getCurrentTarget();
        if(target._selectedItem) // move 则设空
        {
            target._selectedItem.unselected();
            target._selectedItem = null;
        }
    }
});

ScrollMenu.create = function (menuItems) {

    var argc = arguments.length;
    if ((argc > 0) && (arguments[argc - 1] == null))
        cc.log("parameters should not be ending with null in Javascript");

    var ret;
    if (argc == 0)
        ret = new ScrollMenu();
    else if (argc == 1)
        ret = new ScrollMenu(menuItems);
    else
        ret = new ScrollMenu(Array.prototype.slice.call(arguments, 0));
    return ret;
};