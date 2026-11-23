/**
 * Created by Administrator on 2014/12/9.
 *
 * "每场对战记录组"界面
 */
var CrossNotesView = BaseLayer.extend({

    _bg : null,
    _data : null,

    ctor : function(data) {
        this._super();
        this._data = data;

        this.init_bg();
    },

    init_bg : function () {
        var bg = this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 940, 600, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var atk_arr = [];
        var win_arr = [];
        var def_arr = [];
        var teamNumMax = 7
        for(var n = 0; n < teamNumMax; n++)
        {
            var index = n + 1
            if(this._data["is_atk_win_"+index] && this._data["is_atk_win_"+index] != 0 && this._data["is_atk_win_"+index] != 3)
            {
                atk_arr.push(CrossNotesView.heros(this._data["atk_heros_"+index]));
                def_arr.push(CrossNotesView.heros(this._data["def_heros_"+index]));
                win_arr.push(this._data["is_atk_win_"+index])
            }
        }
        // J391: dòng 7v7 lưu trước bản sửa server có is_atk_win_N = 0 hết (khuôn 3 ván Lôi Đài) ⇒ không ván nào
        // ⇒ màn trống/đen. Vẫn hiện MỘT ván theo kết quả chung; nút xem gửi [id, 1] ⇒ server trả biên bản chung đã lưu.
        if (win_arr.length === 0) {
            atk_arr.push(CrossNotesView.heros(this._data["atk_heros_1"]));
            def_arr.push(CrossNotesView.heros(this._data["def_heros_1"]));
            win_arr.push(Number(this._data.is_atk_win) === 1 ? 1 : 2);
        }

        // for(var i = 0; i < win_arr.length; i++)
        // {
        //     var item = new CrossNotesViewItemRender(i, this._data, atk_arr[i], def_arr[i], win_arr[i]);
        //     this.addChild(item);
        //     item.x = this._bg.x;
        //     item.y = bg.y + bg.height/2 - 20 - i*190;
        // }



        var scroll_W = this._bg.width - 20
        var itemH = 220
        var scroll_H = this._bg.height - 20;
        var tabgap = 5

        var all_itemH = (itemH + tabgap) * win_arr.length- tabgap  // 全部 items 的总高度

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0.5, 0.5))
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_itemH));
        scrollView.setPosition(this._bg.width/2, this._bg.height/2);
        this._bg.addChild(scrollView);

        var x = scroll_W / 2
        var posy = all_itemH 

        for(var i = 0; i < win_arr.length; i++)
        {
            var item = new CrossNotesViewItemRender(i, this._data, atk_arr[i], def_arr[i], win_arr[i]);
            item.x = x
            item.y = posy 
            posy = posy - tabgap - itemH
            scrollView.getInnerContainer().addChild(item)
        }

    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});
// J391: cột ninja của một ván — JSON hỏng/CSV cũ ⇒ [] (trước JSON.parse ném ⇒ cả màn Lịch sử không dựng).
CrossNotesView.heros = function(raw) {
    try { var a = JSON.parse(raw || "[]"); return Array.isArray(a) ? a.filter(function(h) { return h && h.hero_id; }) : []; } catch (e) { return []; }
};
