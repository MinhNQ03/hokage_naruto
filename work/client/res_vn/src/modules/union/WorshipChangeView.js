/**
 * Created by Administrator on 2014/9/18.
 *
 * "选择膜拜种类"界面
 */
var WorshipChangeView = BaseLayer.extend({

    ctor : function(player_id) {
        this._super();

        this.init_bg(player_id);
    },

    init_bg : function(player_id) {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 700, 400, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 - 40, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 40, this, 30, LANSTR.WorshipChangeView_title);

        for(var i = 0; i < 3; i++)
        {
            var item = new WorshipChangeItemRender(i+1, player_id);
            item.x = bg.x - item.width/2 - item.width - 30 + (item.width + 30) * i;
            item.y = bg.y - 90;
            this.addChild(item);
        }

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.chooseWorshipMode, function(cmd, data) {
            _this.onClose();
        }, Delgate.delgate_CreateUnion);
    }
});