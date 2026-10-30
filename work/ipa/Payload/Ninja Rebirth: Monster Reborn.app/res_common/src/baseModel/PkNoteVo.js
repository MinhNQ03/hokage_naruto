/**
 * Created by Administrator on 2014/7/7.
 */

var PkNoteVo = cc.Class.extend({

    fight_data:"",  // 战斗数据(无)
    id:0,
    is_atk_win:0,   // 是否攻击方胜
    rank_change:0,  // 排名变化值
    create_time:0,  // 战斗时间

    atk_heros:[],
    atk_icon:0,
    atk_id:0,
    atk_lv:0,
    atk_name:"",
    atk_win_count:0,

    def_heros:[],
    def_icon:0,
    def_id:0,
    def_lv:0,
    def_name:"",
    def_win_count:0,

    icon_id:0,      // 显示敌方 icon_id
    foe_lv:0,       // 显示敌方 lv
    foe_name:"",    // 显示敌方 name
    is_win:0,       // 显示玩家 是否胜利 0 败 1 胜 -1 进攻失败(不显示变动名次)
    time_gap:"",    // PK距离时间

    ctor:function(data) {
        this.atk_heros = [];
        this.def_heros = [];

        data["id"]?this.id = data["id"]:0;
        data["fight_data"]?this.fight_data = data["fight_data"]:"";
        data["is_atk_win"]?this.is_atk_win = data["is_atk_win"]:0;
        data["rank_change"]?this.rank_change = data["rank_change"]:0;
        data["create_time"]?this.create_time = data["create_time"]:0;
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

        data["atk_icon"]?this.atk_icon = data["atk_icon"]:0;
        data["atk_id"]?this.atk_id = data["atk_id"]:0;
        data["atk_lv"]?this.atk_lv = data["atk_lv"]:0;
        data["atk_name"]?this.atk_name = data["atk_name"]:"";
        data["atk_win_count"]?this.atk_win_count = data["atk_win_count"]:0;
        if(this.atk_icon <= 0)
            this.atk_icon = 10010;

        data["def_icon"]?this.def_icon = data["def_icon"]:0;
        data["def_id"]?this.def_id = data["def_id"]:0;
        data["def_lv"]?this.def_lv = data["def_lv"]:0;
        data["def_name"]?this.def_name = data["def_name"]:"";
        data["def_win_count"]?this.def_win_count = data["def_win_count"]:0;
        if(this.def_icon <= 0)
            this.def_icon = 10010;

        this.atk_server_id = data.atk_server_id;
        this.viewer_is_attacker = data.viewer_is_attacker;
        if(Netty.isHistoryAttacker(this)) {
            this.icon_id = this.def_icon;
            this.foe_lv = this.def_lv;
            this.foe_name = this.def_name;
            this.is_win = this.is_atk_win == 1 ? 1 : -1;
        } else {
            this.icon_id = this.atk_icon;
            this.foe_lv = this.atk_lv;
            this.foe_name = this.atk_name;
            this.is_win = this.is_atk_win == 1 ? 0 : 1;
        }

        if (data.viewer_is_win !== undefined) this.is_win = Number(data.viewer_is_win) === 1 ? 1 : (Netty.isHistoryAttacker(this) ? -1 : 0);
        if (data.viewer_rank_change !== undefined) this.rank_change = Math.abs(Number(data.viewer_rank_change) || 0);

        if(data.atk_heros && data.atk_heros.length > 0) {
            var atk = JSON.parse(data.atk_heros);
            for(var i in atk) {
                var hero_atk = null;
                // Nếu chính là người chơi tấn công, dùng đối tượng Hero sống trong bộ nhớ game để đồng bộ 100% với Live
                if(Netty.isHistoryAttacker(this) && gamePlayer && gamePlayer.findHeroById) {
                    var liveHero = gamePlayer.findHeroById(atk[i].hero_id);
                    if(liveHero) {
                        hero_atk = liveHero.clone ? liveHero.clone() : liveHero;
                    }
                }
                if(!hero_atk) {
                    hero_atk = new Hero(Config.hero[atk[i].hero_id]);
                    if (atk[i] && atk[i].hasOwnProperty("has_awake")) {
                        hero_atk.has_awake = atk[i].has_awake ? 1 : 0;
                    }
                    hero_atk.initUpdate(atk[i]);
                    hero_atk.status = Hero.HERO_HAD;
                }
                this.atk_heros.push(hero_atk);
            }
        }

        if(data.def_heros && data.def_heros.length > 0) {
            var def = JSON.parse(data.def_heros);
            for(var j in def) {
                var hero_def = null;
                // Nếu chính là người chơi phòng thủ (bị người khác khiêu chiến), dùng Hero thật của người chơi
                if(this.def_id == gamePlayer.id && gamePlayer && gamePlayer.findHeroById) {
                    var liveHero = gamePlayer.findHeroById(def[j].hero_id);
                    if(liveHero) {
                        hero_def = liveHero.clone ? liveHero.clone() : liveHero;
                    }
                }
                if(!hero_def) {
                    hero_def = new Hero(Config.hero[def[j].hero_id]);
                    if (def[j] && def[j].hasOwnProperty("has_awake")) {
                        hero_def.has_awake = def[j].has_awake ? 1 : 0;
                    }
                    hero_def.initUpdate(def[j]);
                    hero_def.status = Hero.HERO_HAD;
                }
                this.def_heros.push(hero_def);
            }
        }
    }
});