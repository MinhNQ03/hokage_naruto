/**
 * Created by Administrator on 2014/7/16.
 */

var Tails = cc.Class.extend({
    id: 0,
    level: 0,
    exp: 0,
    config: null,            //技能配置信息

    ctor:function(config) {
        this.config = config;
        this.id = config.id;
        this.level = config.level;
    }
});

Tails.getProperty = function(data) {
    var str = [];
    if(data.hp > 0)
        str.push(LANSTR.hp_m + data.hp + "\n");
    if(data.atk > 0)
        str.push(LANSTR.atk_m + data.atk + "\n");
    if(data.def > 0)
        str.push(LANSTR.def_m + data.def + "\n");
    if(data.mp > 0)
        str.push(LANSTR.mp_m + data.mp + "\n");
    if(data.mp_def > 0)
        str.push(LANSTR.mp_def_m + data.mp_def + "\n");
    if(data.cri > 0)
        str.push(LANSTR.cri_m + data.cri + "\n");
    if(data.mp_cri > 0)
        str.push(LANSTR.mp_cri_m + data.mp_cri + "\n");

    return str;
};

Tails.TAILS_ID_ONE = 30001; // 一尾ID

Tails.MAX_LEVEL = 10;

Tails.TAILS_NUM = ["", LANSTR.num_01, LANSTR.num_02, LANSTR.num_03, LANSTR.num_04, LANSTR.num_05, LANSTR.num_06, LANSTR.num_07, LANSTR.num_08, LANSTR.num_09];

//Tails.TAILS_NAME = ["一\n尾", "二\n尾", "三\n尾", "四\n尾", "五\n尾", "六\n尾", "七\n尾", "八\n尾", "九\n尾"];
//    Tails.TAILS_NAME = [LANSTR.Tails_Name_01, LANSTR.Tails_Name_02, LANSTR.Tails_Name_03, LANSTR.Tails_Name_04, LANSTR.Tails_Name_05, LANSTR.Tails_Name_06, LANSTR.Tails_Name_07, LANSTR.Tails_Name_08, LANSTR.Tails_Name_09];
