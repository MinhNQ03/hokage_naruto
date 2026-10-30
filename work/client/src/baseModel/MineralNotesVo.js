/**
 * Created by Administrator on 2014/10/16.
 */

var MineralNotesVo = cc.Class.extend({

    id:0,
    foe_icon:0,     // 敌方 icon_id
    foe_lv:0,       // 敌方 lv
    foe_name:"",    // 敌方 name
    my_icon:0,      // 我方 icon_id
    my_lv:0,        // 我方 lv
    my_name:"",     // 我方 name
    is_win:0,       // 显示玩家 是否胜利 (data["is_win"] 是进攻方，所以 0 win, 1 lose)
    type:0,         // 据点类型
    treasure_id:0,  // 据点id
    create_time:0,  // 战斗时间
    time_gap:"",    // PK距离时间

    atk_heros:null,
    def_heros:null,

    ctor:function(data) {

        this.id = data["id"]?data["id"]:0;
        this.type = data["types"]?data["types"]:1;
        this.foe_lv = data["atk_lv"]?data["atk_lv"]:"";
        this.foe_icon = data["atk_icon"]?data["atk_icon"]:"";
        this.foe_name = data["atk_name"]?data["atk_name"]:"";
        this.my_lv = data["def_lv"]?data["def_lv"]:"";
        this.my_icon = data["def_icon"]?data["def_icon"]:"";
        this.my_name = data["def_name"]?data["def_name"]:"";
        this.treasure_id = data["treasure_id"]?data["treasure_id"]:0;
        this.create_time = data["create_time"]?data["create_time"]:0;

        var gap = (Cache.getServerTime() - this.create_time * 1000) / 1000;
        if(gap < 60) {
            this.time_gap = Math.floor(gap) + LANSTR.secondbefore;
        } else if(gap < 3600) {
            this.time_gap = Math.floor(gap/60) + LANSTR.minutebefore;
        } else if(gap < 3600*24) {
            this.time_gap = Math.floor(gap/3600) + LANSTR.hourbefore;
        } else {
            this.time_gap = LANSTR.onedaybefore;
        }

        if(data["is_win"] == 1)
            this.is_win = 0;
        else
            this.is_win = 1;

        this._teamData = data;
        this.atk_heros = [];
        this.def_heros = [];
    },

    loadTeams:function() {
        var data = this._teamData;
        if (!data) return;
        this._teamData = null;
        var parseTeam = function(raw) {
            try {
                var team = JSON.parse(raw || "[]");
                return Array.isArray(team) ? team : [];
            } catch (e) { return []; }
        };
        this.atk_heros = [];
        this.def_heros = [];

        if(data.atk_heros && data.atk_heros.length > 0) {
            var atk = parseTeam(data.atk_heros);
            for(var i in atk) {
                var hero_atk = new Hero(Config.hero[atk[i].hero_id]);
                hero_atk.initUpdate(atk[i]);
                hero_atk.status = Hero.HERO_HAD;
                this.atk_heros.push(hero_atk);
            }
        }

        if(data.def_heros && data.def_heros.length > 0) {
            var def = parseTeam(data.def_heros);
            for(var j in def) {
                var hero_def = new Hero(Config.hero[def[j].hero_id]);
                hero_def.initUpdate(def[j]);
                hero_def.status = Hero.HERO_HAD;
                this.def_heros.push(hero_def);
            }
        }
    }
});