/**
 * Created by Administrator on 2014/7/10.
 */

var ShopItem = cc.Class.extend({

    id:0,
    boxDropId:0,    // 掉落物品ID
    onSell:true,    // 是否正在销售
    discount:1,     // 打折

    name:"",
    price:"",
    price_type:0,
    type: 0,        // 掉落类型，1=道具，2=忍术（装备），3=英雄，4=金币，5=铜钱，6=英雄魂魄，7=忍术碎片
    item_id: 0,     // 道具、忍术、英雄、魂魄、忍术碎片的id
    amount: 0,      // 数量

    shop:null,
    box:null,

    ctor:function(info) {
        var response = info.split("_");
        this.id = parseInt(response[0]);
        this.boxDropId = parseInt(response[1]);
        this.shop = Config.shop[this.id];
        this.box = Config.box_drop[this.shop.box_id][this.boxDropId] || {};

        this.name = this.shop.name;
        this.price = this.shop.price;
        this.price_type = this.shop.price_type;
        this.type = this.box.type || 0;
        this.item_id = this.box.item_id || 0;
        this.amount = this.box.amount;
    }
});