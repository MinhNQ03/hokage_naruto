/**
 * Created by Administrator on 2014/6/13.
 */

var Item = cc.Class.extend({
    id:0,
    config:null,            //物品配置信息
    type:0,                 //物品类型

    amount:0,               //物品数量
    bag_type:0,             //背包类型

    ctor:function(config) {
        this.config = config;
        this.id = config.id;
        this.type = config.item_type;
    }
});
