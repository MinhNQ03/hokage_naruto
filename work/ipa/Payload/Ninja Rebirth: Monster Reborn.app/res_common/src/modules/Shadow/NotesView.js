/**
 * Created by Administrator on 2014/12/9.
 *
 * "每场对战记录组"界面
 */
var NotesView = BaseLayer.extend({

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
        var atk_hero_1 = JSON.parse(this._data.atk_heros_1);
        var atk_hero_2 = JSON.parse(this._data.atk_heros_2);
        var atk_hero_3 = JSON.parse(this._data.atk_heros_3);
        atk_arr.push(atk_hero_1);
        atk_arr.push(atk_hero_2);
        atk_arr.push(atk_hero_3);

        var def_arr = [];
        var def_hero_1 = JSON.parse(this._data.def_heros_1);
        var def_hero_2 = JSON.parse(this._data.def_heros_2);
        var def_hero_3 = JSON.parse(this._data.def_heros_3);
        def_arr.push(def_hero_1);
        def_arr.push(def_hero_2);
        def_arr.push(def_hero_3);

        var win_arr = [];
        win_arr.push(this._data.is_atk_win_1);
        win_arr.push(this._data.is_atk_win_2);
        if(this._data.is_atk_win_3 != 0)
            win_arr.push(this._data.is_atk_win_3);

        for(var i = 0; i < win_arr.length; i++)
        {
            var item = new NotesViewItemRender(i, this._data, atk_arr[i], def_arr[i], win_arr[i]);
            this.addChild(item);
            item.x = this._bg.x;
            item.y = bg.y + bg.height/2 - 20 - i*190;
        }
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});