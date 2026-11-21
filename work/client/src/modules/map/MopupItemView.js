/**
 * Created by Administrator on 2014/6/16.
 */
var MopupItemView = ccui.Widget.extend({

    _size : null,
    _func : null,
    _target : null,
    _indexItem : null,
    _data : null,

    ctor : function (id, index, arr, func, target, data) {
        this._super();
        this._size = cc.size(600, 250);

        this._func = func;
        this._target = target;
        this._data = data;

        this.init_data(id, index, arr);
    },

    init_data : function (id, index, arr) {

        // Tranh Ba returns per-wave totals; chapter sweeps still return arrays.
        var round = arr && !Array.isArray(arr) && Array.isArray(arr.items) ? arr : null;
        arr = round ? round.items : (Array.isArray(arr) ? arr : []);
        var rewardExp = round ? round.exp : this._data.exp;
        var rewardGold = round ? round.gold : this._data.gold;

        var NumTxt = NumUnit.initLabel(0, 160, this, 28, "", cc.color.WHITE);
        NumTxt.setString(LANSTR.MopupItemView_di + (index + 1) + LANSTR.MopupItemView_zhan);

        // 掉落团队经验 与 金钱
        var goldImg = ccui.ImageView.create();
        goldImg.loadTexture("icon_gold.png", ccui.Widget.PLIST_TEXTURE);
        goldImg.x = 50;
        goldImg.y = NumTxt.y - 60;
        this.addChild(goldImg);

        var expTxt = NumUnit.initLabel(-200, goldImg.y, this, 28, "", cc.color.YELLOW, null, 0, 0, 0);
        //expTxt.setString("EXP：  " + Config.chapter[id].team_exp);
        expTxt.setString("EXP：  " + (rewardExp || 0));
        var goldTxt = NumUnit.initLabel(goldImg.x + 30, expTxt.y, this, 28, "", cc.color.YELLOW, null, 0, 0, 0);
        //goldTxt.setString("：  " + Config.chapter[id].coin);
        goldTxt.setString("：  " + (rewardGold || 0));

        // Gop theo type+item_id (khong mutate du lieu server); vang (type 4) cong vao nhan vang.
        var obj = {};
        var order = [];
        var extraGold = 0;
        for(var i = 0; i < arr.length; i++)
        {
            var e = arr[i];
            if(!e) continue;
            if(e.type == BOXDROPTYPE_GOLD) { extraGold += (e.amount || 0); continue; }
            var key = e.type + "_" + e.item_id;
            if(obj[key]){
                obj[key].amount += e.amount;
            } else {
                obj[key] = {type : e.type, item_id : e.item_id, amount : e.amount};
                order.push(key);
            }
        }
        if(extraGold > 0)
            goldTxt.setString("：  " + ((rewardGold || 0) + extraGold));

        // 固定掉落为空
        if(order.length == 0){
            NumUnit.initLabel(-250, goldImg.y - 100, this, 30, LANSTR.MopupItemView_noneitem, cc.color.YELLOW, null, 0, 0, 0);
            if (this._func) this._func.call();
            return;
        }

//        var n = 0;
//        for(var j in obj)
//        {
//            var rewardItem = new MopupRewardItem(obj[j], target);
//            rewardItem.x = -200 + n * 120;
//            rewardItem.y = goldImg.y - 100;
//            rewardItem.anchorX = 0;
//            rewardItem.anchorY = 0;
//            this.addChild(rewardItem);
//            n++;
//        }

        var item_arr = order;
        this._indexItem = 0;
        var _this = this;
        this.scheduleOnce(function(){
            _this.showItem(obj, item_arr);
        }, 0.5);

    },

    showItem : function(obj, arr) {
        var _this = this;
        var backFun = function() {
            if(_this._indexItem >= arr.length)
            {
                if(_this._func)
                    _this._func.call();
                return;
            }
            _this.scheduleOnce(function(){
                _this.showItem(obj, arr);
            }, 0.5);
        };

        if(this._indexItem < arr.length)
        {
            var index = arr[this._indexItem];
            var rewardItem = new MopupRewardItem(obj[index], this._target);
            rewardItem.x = -200 + this._indexItem * 110;
            rewardItem.y = 100 - 100;
            rewardItem.anchorX = 0;
            rewardItem.anchorY = 0;
            this.addChild(rewardItem);

            this._indexItem += 1;
            backFun();
        }
    }
});