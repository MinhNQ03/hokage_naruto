/**
 * Created by Administrator on 2014/6/12.
 */

//ID，图标ID，名称，描述，成就类别，成就目标类型，成就目标对象，成就目标数量，奖励类型1，奖励物品id1,奖励数量1，奖励类型2，奖励物品id2,奖励数量2,奖励类型3，奖励物品id3,奖励数量3
var ConfigHonor = cc.Class.extend({
    id:0,
    icon_id:0,
    name:"",
    intro:"",
    pre_id:0,   // 开启该成就的上个 成就ID
    target_type:0,
    target_id:0,
    target_count:0,
    item1_type:0,
    item1_id:0,
    item1_count:0,
    item2_type:0,
    item2_id:0,
    item2_count:0,
    item3_type:0,
    item3_id:0,
    item_3_count:0,
    target_quality:0
});