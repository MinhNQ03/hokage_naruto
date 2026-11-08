/**
 * Created by Administrator on 2014/7/11.
 */

var ConfigBox = cc.Class.extend({
    id: 0,
    name: "",
    price_type: 0,  // 类型
    open_price: 0   // 值
});

var BoxType = {};
BoxType.BRONZE_BOX = 1;     //青铜宝箱
BoxType.GOLD_BOX = 2;       //黄金宝箱
BoxType.MYSTER_BOX = 3;     //神秘宝箱
BoxType.BOREN_SHOP = 4;     //博人兑换