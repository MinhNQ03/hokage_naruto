/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-19
 * Time: 下午5:48
 */

var ConfigHero = cc.Class.extend({
    id: 0,  // 英雄id
    name: "",  // 名字
    intro: "",  // 介绍
    intro2: "",  // 能力介绍
    icon: "",  // 图标
    sum_soul: 0,  // 召唤所需魂魄数
    hero_type: 0,  // 1=土，2=风，3=火，4=水，5=体。决定战斗方式和AI类型。
    skill_id_1: 0,  // 技能id 1 释放大招的技能
    skill_id_2: 0,  // 技能id 2
    skill_id_3: 0,  // 技能id 3
    skill_id_4: 0,  // 技能id 4
    skill_id_5: 0,  // 技能id 5
    skill: 0,  // 忍
    body: 0,  // 体
    phantom: 0,  // 幻
    smart: 0,  // 贤
    strength: 0,  // 力
    speed: 0,  // 速
    vigour: 0,  // 精
    seal: 0,  // 印
    type: 0,  // 站位1前排2中排3后排
    dead_sound: 0,  // 死亡音效
    can_awake : 0,  // 0代表不能觉醒，1代表可以觉醒
    awake_task_ids : 0,
    awake_equip_id : 0,
    nullValue:null
});


/**
 * 动作状态
 *
 */

var KACTIONSTATE_IDLE = 1;
var KACTIONSTATE_WALK = 2;
var KACTIONSTATE_HURT = 3;
var KACTIONSTATE_ATTACK = 4;
var KACTIONSTATE_KNOCKEDOUT = 5;
var KACTIONSTATE_PAUSE = 6;
var KACTIONSTATE_WIN = 7;
var KACTIONSTATE_SKILL = 8;

/**
 * 0代表不能觉醒，1代表可以觉醒
 *
 */
var AWAKE_NO = 0;
var AWAKE_YES = 1;
