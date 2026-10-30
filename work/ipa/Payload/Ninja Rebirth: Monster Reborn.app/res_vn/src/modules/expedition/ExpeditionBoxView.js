/**
 * Created by Administrator on 2014/7/10.
 *
 * "忍界争霸-开启宝箱"界面
 */
var ExpeditionBoxView = BaseLayer.extend({

    _size : null,
    _dropsArr:null,
    _chapter_id : null,

    ctor : function (obj, chapter_id, boxDrops, isWin) {
        this._super();
        this._dropsArr = boxDrops;
        this._size = cc.director.getWinSize();
        this._chapter_id = chapter_id;

        if(isWin) {
            this.init_get();
        } else {
            this.init_look();
        }
    },

    init_get : function() {

        var bg = NumUnit.initScale9Sprite(this._size.width/2, this._size.height/2, 500, 260, this);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 28, LANSTR.ExpeditionBoxView_sure);
        var menu_sure = cc.Menu.create(sure_btn);
        menu_sure.x = bg.x;
        menu_sure.y = bg.y - bg.height/2 + 50;
        this.addChild(menu_sure);

        NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 40, this, 28, LANSTR.ExpeditionBoxView_reward, gameColor.gold);

        if(!this._dropsArr) return;


        var item_width = 50;

        this._dropsArr.sort(function(a, b) {
            if(a.type == BOXDROPTYPE_GOLD && b.type != BOXDROPTYPE_GOLD){
                return -1;
            } else if (a.type != BOXDROPTYPE_GOLD && b.type == BOXDROPTYPE_GOLD){
                return 1;
            } else {
                return b.type - a.type;
            }
        });

        var obj = {};
        for(var i = 0; i < this._dropsArr.length; i++)
        {
            if(obj[this._dropsArr[i].box_id]){
                obj[this._dropsArr[i].box_id].amount += this._dropsArr[i].amount;
            } else {
                obj[this._dropsArr[i].box_id] = this._dropsArr[i];
            }
        }

        var arr = [];
        for(var k in obj) {
            arr.push(obj[k]);
        }

        var len = arr.length;
        for(var i = 0; i < len; i++)
        {
            var boxItemView = new ExpeditionBoxItem(arr[i]);
            this.addChild(boxItemView);
            boxItemView.x = 50*(len - i - 1) + item_width * (len - i - 1) + item_width/2 + (this._size.width/2 - item_width*len);
            boxItemView.y = bg.y;
        }
    },

    init_look : function() {

        this.bgTouch = true;

        var bg = NumUnit.initScale9Sprite(this._size.width/2, this._size.height/2, 240, 120, this);

        // 获得奖励物品信息
        var box_id_arr = [];
        for(var i in Config.chapter_box[this._chapter_id])
        {
            box_id_arr.push(Config.chapter_box[this._chapter_id][i].box_id);
        }
        var mystery_box_arr = [];
        for(var j = 0; j < box_id_arr.length; j++)
        {
            var index = box_id_arr[j];
            for(var u in Config.box_drop[index])
            {
                if(index == Config.box_drop[index][u].box_id)
                    mystery_box_arr.push(Config.box_drop[index][u]);
            }
        }

        var goldTxt = "";
        for(var i = 0; i < mystery_box_arr.length; i++)
        {
            if(mystery_box_arr[i].type == BOXDROPTYPE_GOLD)
                goldTxt = mystery_box_arr[i].amount;
        }

        var goldImg = NumUnit.initImage(bg.x - 80, bg.y + 30, UiRes.icon_gold, this);
        goldImg.setScale(0.8);
        NumUnit.initLabel(bg.x + 50, goldImg.y, this, 22, goldTxt);

        var mysteryImg = NumUnit.initImage(goldImg.x, bg.y - 30, ExpeditionRes.icon_mystery, this);
        mysteryImg.setScale(0.8);
        NumUnit.initLabel(bg.x + 50, mysteryImg.y, this, 22, LANSTR.ExpeditionBoxView_mystery);
    }
});