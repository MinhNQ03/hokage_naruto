/**
 * Created by Administrator on 2015/1/16.
 */
var MissionRes = {
    level_a : "#level_a.png",
    level_b : "#level_b.png",
    level_c : "#level_c.png",
    level_d : "#level_d.png",
    level_s : "#level_s.png",
    ninjamission_bg : "#ninjamission_bg.png",
    ninjamission_floor : "#ninjamission_floor.png",
    ninjamission_reward : "#ninjamission_reward.png",
    ninjamission_title_floor : "#ninjamission_title_floor.png",
    suo : "#suo.png",
    xiaodi : "#xiaodi.png"

};

var MissionHeroConfig = cc.Class.extend({
    id:null,
    hero:null,
    level:null,
    quality:null,
    isChosen:null,
    isLimited:null,

    ctor: function (data) {
        this.hero = data.config;
        this.isChosen = false;
        this.isLimited = false;
        this.level = data.level;
        this.id = data.config.id;
        this.quality = data.quality.quality;
    }
});

//是否限制英雄出战
MissionHeroConfig.isHeroLimited = false;

//任务等级
var MISSIONLEVEL_A = 4;
var MISSIONLEVEL_B = 3;
var MISSIONLEVEL_C = 2;
var MISSIONLEVEL_D = 1;
var MISSIONLEVEL_S = 5;

var MISSION_RES_A = "level_a.png";
var MISSION_RES_B = "level_b.png";
var MISSION_RES_C = "level_c.png";
var MISSION_RES_D = "level_d.png";
var MISSION_RES_S = "level_s.png";