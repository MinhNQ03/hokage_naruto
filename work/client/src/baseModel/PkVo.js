/**
 * Created by Administrator on 2014/7/4.
 */

var PkVo = cc.Class.extend({
    rank:0,
    icon:0,
    win_count:0,    // 胜利次数
    player_lv:1,
    player_name:"",
    player_id:0,
    fighter_id:0,
    fight_value:0,
    server_id:1,
    atk_heros:[],
    def_heros:[],
    info_cmd:"",        // J131: lệnh mở chi tiết của chế độ (BXH Limited gửi LimitedArenaPlayerInfo)

    lastFightTime:0,    // 上次PK时间
    fightCount:0,       // 剩余次数

    ctor:function(data) {

        this.atk_heros = [];
        this.def_heros = [];

        data["rank"]?this.rank = data["rank"]:0;
        data["icon"]?this.icon = data["icon"]:10010;
        data["win_count"]?this.win_count = data["win_count"]:0;
        data["player_lv"]?this.player_lv = data["player_lv"]:0;
        data["player_name"]?this.player_name = data["player_name"]:"";
        data["player_id"]?this.player_id = data["player_id"]:0;
        data["fighter_id"]?this.fighter_id = data["fighter_id"]:0;
        data["fight_value"]?this.fight_value = data["fight_value"]:0;
        data["server_id"] ? this.server_id = data["server_id"]:1;
        data["info_cmd"] ? this.info_cmd = data["info_cmd"] : "";
        if(this.icon <= 0)
            this.icon = 10010;

        if(data.atk_heros && data.atk_heros.length > 0) {
            var atk = JSON.parse(data.atk_heros);
//            for(var i in atk) {
//                var hero_atk = new Hero(Config.hero[atk[i].hero_id]);
//                hero_atk.initUpdate(atk[i]);
//                hero_atk.status = Hero.HERO_HAD;
//                this.atk_heros.push(hero_atk);
//            }

            for(var i in atk) {
                for(var j in gamePlayer.getHeros) {
                    if(atk[i].hero_id == gamePlayer.getHeros[j].id) {
                        this.atk_heros.push(gamePlayer.getHeros[j]);
                        break ;
                    }
                }
            }
        }

        if(data.def_heros && data.def_heros.length > 0) {
            var def = JSON.parse(data.def_heros);
//            for(var j in def) {
//                var hero_def = new Hero(Config.hero[def[j].hero_id]);
//                hero_def.initUpdate(def[j]);
//                hero_def.status = Hero.HERO_HAD;
//                this.def_heros.push(hero_def);
//            }

            for(var i in def) {
                var found = false;
                for(var j in gamePlayer.getHeros) {
                    if(def[i].hero_id == gamePlayer.getHeros[j].id) {
                        var heroData = gamePlayer.getHeros[j];
                        this.def_heros.push(heroData);
                        found = true;
                        break ;
                    }
                }
                // T307: không khớp danh sách ninja trên máy này ⇒ dựng từ bản ghi server (như updateDefHeros),
                // không để trống — trống thì PkView đóng màn gửi đội rỗng đè đội thủ đặt ở máy khác.
                if (!found && def[i] && Config.hero[def[i].hero_id]) {
                    try {
                        var hero_def = new Hero(Config.hero[def[i].hero_id]);
                        hero_def.initUpdate(def[i]);
                        hero_def.status = Hero.HERO_HAD;
                        this.def_heros.push(hero_def);
                    } catch (e) {}
                }
            }
        }
    },

    // 更新防守阵容
    updateDefHeros:function(heros) {
        if(heros && heros.length > 0) {
            this.def_heros = [];
            var def = JSON.parse(heros);
            for(var j in def) {
                var hero_def = new Hero(Config.hero[def[j].hero_id]);
                hero_def.initUpdate(def[j]);
                hero_def.status = Hero.HERO_HAD;
                this.def_heros.push(hero_def);
            }
        }
    }
});

PkVo.TEAM_ATK = 1;  // 攻击阵容
PkVo.TEAM_DEF = 2;  // 防守阵容
PkVo.UNION_WAR = 3; // 公会战阵容