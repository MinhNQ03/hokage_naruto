/**
 * Created by Administrator on 2014/12/9.
 */

var ActiveProcess = BaseLayer.extend({

    _bg:null,

    ctor:function(data, last_recharge_time, daily_recharge) {
        this._super();

        //var bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.mission_popup, this);
        var bg = this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 515, 250, this, 15);
        if(data.types == ActiveView.TYPE_ITEM_EXCHANGE && data.items_need.length > 1) {
            bg.height = 250 + 55*(data.items_need.length - 1);
        }
        NumUnit.initBtnClose(bg.x + bg.width/2, bg.y + bg.height/2, this, this.onClose);

        // 活动进度
        var last_time = 0;
        var txt_last_time = "";
        var xx = 60;

        var arr = data.conditions.split(",");
        var condition = arr[0];

        switch (data.types)
        {
            case ActiveView.TYPE_TOTAL_RECHARG:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_all_recharge, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_DAY_RECHARG:
                if(last_recharge_time > 0) {
                    last_time = new Date(last_recharge_time*1000);
                    txt_last_time = last_time.getFullYear() + "-" + (last_time.getMonth() + 1) + "-" + last_time.getDate() + " " + NumUnit.getTimeAll(last_recharge_time*1000);
                } else {
                    txt_last_time = LANSTR.none;
                }
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 60, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_day_lian, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_today_recharge, gameColor.gold, daily_recharge, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 60, bg, 26, LANSTR.activity_last_recharge, gameColor.gold, txt_last_time, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_TIMES_RECHARG:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_all_times, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_TOTAL_TIMES_RECHARG:
                if(last_recharge_time > 0) {
                    last_time = new Date(last_recharge_time*1000);
                    txt_last_time = last_time.getFullYear() + "-" + (last_time.getMonth() + 1) + "-" + last_time.getDate() + " " + NumUnit.getTimeAll(last_recharge_time*1000);
                } else {
                    txt_last_time = LANSTR.none;
                }
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 60, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_day_lei, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_today_recharge, gameColor.gold, daily_recharge, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 60, bg, 26, LANSTR.activity_last_recharge, gameColor.gold, txt_last_time, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_STONE_COST:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_lei_stone, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_GOLD_COST:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_lei_gold, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_LOGIN_DAYS:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 40, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2, bg, 26, LANSTR.activity_lei_login, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 40, bg, 26, LANSTR.activity_lv_now, gameColor.gold, gamePlayer.team_lv, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_BOX_TEN:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_lei_box_ten, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_BOX_HUN:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_lei_box_hun, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_ITEM_COST:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_lei_item_cost, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_ITEM_GET:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_lei_item_get, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_PK_TIMES:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_lei_pk_times, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_VIP_REWARD:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 40, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2, bg, 26, LANSTR.activity_lei_login, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 40, bg, 26, LANSTR.activity_vip_lv_now, gameColor.gold, gamePlayer.vip_lv, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_RECHARGE_N_TIMES:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_all_times, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_ITEM_EXCHANGE:
                NumUnit.initLabelTwoColor(xx, bg.height - 65, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                var txt_exchange = NumUnit.initLabel(xx, bg.height - 105, bg, 26, LANSTR.activity_exchange_require, gameColor.gold, null, 0,0,0,0.5);
                NumUnit.initLabel(txt_exchange.x + txt_exchange.width + 10, txt_exchange.y, bg, 26, "VIP " + data.exchange_vip, null,null,0,0,0);
                var index = 1;
                for(var i in data.items_need) {
                    Activity.getImage(data.items_need[i], txt_exchange.x + txt_exchange.width + 30, txt_exchange.y - 55*index, this._bg);
                    index++;
                }
                NumUnit.initLabelTwoColor(xx, txt_exchange.y - 55*(data.items_need.length + 1), bg, 26, LANSTR.activity_has_exchange, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
            case ActiveView.TYPE_BUY_SP:
            case ActiveView.TYPE_BUY_GOLD:
            case ActiveView.TYPE_DARK_ARENA_COUNT:
            case ActiveView.TYPE_LUCKY_COUNT:
            case ActiveView.TYPE_PLUNDER_COUNT:
            case ActiveView.TYPE_SCHOOL_COUNT:
                NumUnit.initLabelTwoColor(xx, bg.height/2 + 20, bg, 26, LANSTR.activity_id_text, gameColor.gold, data.id, cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelTwoColor(xx, bg.height/2 - 20, bg, 26, LANSTR.activity_all_times, gameColor.gold, data.process, cc.color.WHITE, 0, 0.5);
                break ;
        }
    }
});