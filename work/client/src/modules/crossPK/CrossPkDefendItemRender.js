/**
 * Created by Administrator on 2014/12/8.
 */
ccui.Layout.extend = cc.Class.extend;

var CrossPkDefendItemRender = ccui.Layout.extend({

    _index : null,
    _def_id_arr : null,
    _def_arr : null,
    _isBan : false,

    // J304b: `isBan` = hàng này là hàng CẤM (1v1 chỉ có 1 đội thủ, hàng 2 là cấm — RuleText.js
    // CS_PkExplain_rule điều 2-3 / vn.json CS_PK_SetView_team2 = "Cấm 1"). Server gửi CSV cấm ở
    // `def_heros_2` (cross_arena.js rowFromCard).
    ctor : function(index, def_id_arr, isBan) {
        this._super();
        this._index = index;
        this._isBan = !!isBan;
        this._def_id_arr = def_id_arr;
        this._def_arr = [];

        for(var i in this._def_id_arr) {
            for(var u in gamePlayer.getHeros) {
                if(this._def_id_arr[i] == gamePlayer.getHeros[u].config.id)
                    this._def_arr.push(gamePlayer.getHeros[u]);
            }
        }

        // 排序
        this._def_arr.sort(function(a, b){
            if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                return -1;
            }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                return 1;
            }else{
                return b.config.id - a.config.id;
            }
        });

        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initImage(0, 0, ShadowRes.shadow_defend_floor, this);
        var bg = NumUnit.initImage(bg.width/2, bg.height / 2, ShadowRes.shadow_defend_floor, bg);

        var str = ShadowRes[this.getTeamRes(this._index + 1)]
        NumUnit.initImage(54, bg.height / 2, str, bg);

        if(this._def_arr) {
            for(var i = 0; i < this._def_arr.length; i++) {
                var icon_id = Hero.getHeroAwakenIconId(this._def_arr[i]);
                var headImg = NumUnit.initImageTwo(-120 + 81*i, 0, "#head_" + icon_id + ".jpg", "#head_quality_" + this._def_arr[i].quality.quality + ".png", this, 0,0.5,0.5);
                headImg.setScale(0.7);
            }
        }

        // J304b: hàng CẤM phải TRÔNG KHÁC hàng đội — khung đỏ + chữ nói rõ, không thì người chơi tưởng
        // đang chọn 2 đội mà chỉ đánh 1 (lỗi hay bị báo). Chữ để dưới khung nền cho khỏi đè đầu ninja.
        this.drawKindLabel(bg);
    },

    drawKindLabel : function(bg) {
        var w = bg ? bg.width : 400, h = bg ? bg.height : 120;
        if (this._isBan) {
            var frame = cc.LayerColor.create(cc.color(200, 30, 30, 70), w, h);
            // LayerColor BỎ QUA anchor ⇒ (0,0) là GÓC DƯỚI-TRÁI của hàng; hàng vẽ quanh tâm (0,0)
            // nên phải đặt góc dưới-trái = (-w/2, -h/2), nếu không khung lệch lên-phải.
            frame.setPosition(-w / 2, -h / 2);
            this.addChild(frame, -1);
            NumUnit.initLabel(0, -h / 2 - 14, this, 18, "Ninja bị cấm (đối thủ không được dùng)",
                cc.color.RED, null, 0, 0, 0.5, 0.5);
        } else {
            NumUnit.initLabel(0, -h / 2 - 14, this, 18, "Đội thủ", cc.color.WHITE, null, 0, 0, 0.5, 0.5);
        }
    },

    getTeamRes:function(index){
        if(index == 1){
            return "tean_1";
        }
        else{
            return "tean_ban_" + (index - 1)
        }

    }
});

