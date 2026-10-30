/**
 * Created by Administrator on 2014/7/11.
 */
var Hegemony = cc.Class.extend({

    hero_info : null,
    hero_data : {},

    npc_info : null,
    npc_data : {},

    war_hero_info : null,
    war_hero_data : {},

    tower_hero_info : null,
    tower_hero_data : {},

    ctor : function () {

    },

    rander : function () {

        if(this.hero_info != "") {
            this.hero_data = JSON.parse(this.hero_info);
        } else {
            this.hero_data = {};
        }

        if(this.npc_info != "") {
            this.npc_data = JSON.parse(this.npc_info);
        } else {
            this.npc_data = {};
        }

        if(this.war_hero_info != "") {
            this.war_hero_data = JSON.parse(this.war_hero_info);
        } else {
            this.war_hero_data = {};
        }

        if(this.tower_hero_info != "") {
            this.tower_hero_data = JSON.parse(this.tower_hero_info);
        } else {
            this.tower_hero_data = {};
        }
    }
});

Hegemony.create = function () {
    var hegemony = new Hegemony();
    return hegemony;
};

var gameHegemony = Hegemony.create();