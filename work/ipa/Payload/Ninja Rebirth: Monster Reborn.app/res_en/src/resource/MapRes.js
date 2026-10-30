/**
 * Created by Administrator on 2014/6/5.
 */
var MapRes = {
    aboard_chapter_map: "#aboard_chapter_map_0.png",
    map_frame_elite: "#map_frame_elite.png",
    map_frame_hell: "#map_frame_hell.png",
    board_choosed: "#board_choosed.png",
    board_choosed_frame: "#board_choosed_frame.png",
    board_fight_choose: "#board_fight_choose.png",
    icon_choosed: "#icon_choosed.png",
    icon_fight_up: "#icon_fight_up.png",
    icon_fight_down: "#icon_fight_down.png",
    map: "#map.jpg",
    Map_fightgo_bg: "#Map_fightgo_bg.png",
    map_starpanel: "#map_starpanel.png",
    icon_star_little: "#icon_star_little.png",
    card_shaodang: "#card_shaodang.png",
    consumeTxt: "#consumeTxt.png",
    enemyTxt: "#enemyTxt.png",
    getTxt: "#getTxt.png",
    intro_bg: "#intro_bg.png",
    name_floor_3: "#name_floor_3.png",
    map_box: "#map_box.png",
    map_box_open: "#map_box_open.png",
    map_box_light: "#map_box_light.png",
    map_star_bg: "#map_star_bg.png",
    map_star_exp: "#map_star_exp.png",
    map_guang: "#map_guang.png",
    MapBox_bg: "#MapBox_bg.png",
    MapBox_bjg: "#MapBox_bjg.png",
    MapBox_guangbiao: "#MapBox_guangbiao.png",

    star_reward_title_01: "#star_reward_title_01.png",
    star_reward_title_02: "#star_reward_title_02.png",
    star_reward_title_03: "#star_reward_title_03.png",
    star_reward_title_04: "#star_reward_title_04.png",
    star_reward_title_05: "#star_reward_title_05.png",
    star_reward_title_06: "#star_reward_title_06.png",
    star_reward_title_07: "#star_reward_title_07.png",
    star_reward_title_08: "#star_reward_title_08.png",
    star_reward_title_09: "#star_reward_title_09.png",
    star_reward_title_10: "#star_reward_title_10.png",
    star_reward_title_11: "#star_reward_title_11.png",
    star_reward_title_12: "#star_reward_title_12.png",
    star_reward_title_13: "#star_reward_title_13.png",
    star_reward_title_14: "#star_reward_title_14.png"


};

/**
 * 战斗英雄配置
 */
var FightHeroConfig = cc.Class.extend({
    id: null,
    hero: null,
    level: null,
    origin: null,
    quality: null,
    isChosen: null,
    costGold: null, //雇佣兵消耗金币
    playerName: null, //雇佣兵所属玩家

    ctor: function(data) {
        this.origin = data;
        this.isChosen = false;
        this.hero = data.config;
        this.level = data.level;
        this.id = data.id;
        this.quality = data.quality.quality;
        this.bagate_level = data.bagate_level || 0

        var beast = 0
        for (id in data.beasts)
        {
            ++beast;
        }

        this.beast = beast
    }
});
