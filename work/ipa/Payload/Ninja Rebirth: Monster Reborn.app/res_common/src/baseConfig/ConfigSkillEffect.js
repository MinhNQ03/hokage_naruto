/**
 * Created by YanNX on 2014/7/2.
 */


var ConfigSkillEffect = cc.Class.extend({
    id: 0,  //
    type: 0,  // 技能效果类型：0：普通1：无目标有弹道2：无目标无弹道3：FLY在上，HURT在下4：影缝5FLY多目标
    index: 0,  // 动作序列索引
    caster_effect_id: 0,  // 施法特效ID
    caster_posX: 0,  // 施法特效偏移值X
    caster_posY: 0,  // 施法特效偏移值Y
    caster_next_time: 0,  // 施法间隔时间（单位：秒）
    caster_sound: 0,  // 施法音频ID
    fly_effect_id: 0,  // 飞行特效ID
    fly_posX: 0,  // 飞行特效偏移值X
    fly_posY: 0,  // 飞行特效偏移值Y
    fly_need_target: 0,  // 飞行特效是否需要目标，0：否。1：是
    fly_route_type: 0,  // 飞行特效轨迹类型（暂无用）
    fly_speed: 0,  // 飞行速度
    fly_type: 0,  // 飞行特效是否龙骨动画。0：否。1：是
    fly_sound: 0,  // 飞行音频ID
    hurt_id_1: 0,  // 受伤特效1ID
    hurt_posX_1: 0,  // 受伤特效1偏移值X
    hurt_posY_1: 0,  // 受伤特效1偏移值Y
    hurt_need_target_1: 0,  // 受伤特效1是否需要目标，0：否。1：是
    hurt_type_1: 0,  // 受伤特效1是否龙骨动画。0：否。1：是
    hurt_zorder_1: 0,  // 受伤特效1层级。0：上层。1底层
    hurt_id_2: 0,  // 受伤特效2ID
    hurt_posX_2: 0,  // 受伤特效2偏移值X
    hurt_posY_2: 0,  // 受伤特效2偏移值Y
    hurt_need_target_2: 0,  // 受伤特效2是否需要目标，0：否。1：是
    hurt_type_2: 0,  // 受伤特效2是否龙骨动画。0：否。1：是
    hurt_zorder_2: 0,  // 受伤特效2层级。0：上层。1：底层
    hurt_sound: 0,  // 受伤音频ID
    hurt_sound_delay: 0,  //
    fly_sound_delay: 0,  //
    caster_sound_delay: 0,  //施法音效延迟
    pause_time:0, //大招暂停时间
    hurt_delay:0 //受伤延迟时间
});

ConfigSkillEffect.create = function (data) {

    var info = new ConfigSkillEffect();
    info.id = data.id;
    info.type =data.type;
    info.index= data.index;
    info.caster_effect_id = data.caster_effect_id;
    info.caster_posX = data.caster_posX;
    info.caster_posY = data.caster_posY;
    info.caster_next_time = data.caster_next_time;
    info.fly_effect_id= data.fly_effect_id;
    info.fly_posX = data.fly_posX;
    info.fly_posY = data.fly_posY;
    info.fly_need_target = data.fly_need_target;
    info.fly_route_type = data.fly_route_type;
    info.fly_speed = data.fly_speed;
    info.fly_type = data.fly_type;
    info.hurt_id_1 = data.hurt_id_1;
    info.hurt_posX_1 = data.hurt_posX_1;
    info.hurt_posY_1 = data.hurt_posY_1;
    info.hurt_need_target_1 = data.hurt_need_target_1;
    info.hurt_type_1 = data.hurt_type_1;
    info.hurt_zorder_1 = data.hurt_zorder_1;
    info.hurt_id_2 = data.hurt_id_2;
    info.hurt_posX_2 = data.hurt_posX_2;
    info.hurt_posY_2 = data.hurt_posY_2;
    info.hurt_need_target_2 = data.hurt_need_target_2;
    info.hurt_type_2 = data.hurt_type_2;
    info.hurt_zorder_2 = data.hurt_zorder_2;
    info.caster_sound = data.caster_sound;
    info.fly_sound = data.fly_sound;
    info.hurt_sound = data.hurt_sound;
    info.hurt_sound_delay = data.hurt_sound_delay;
    info.fly_sound_delay = data.fly_sound_delay;
    info.caster_sound_delay = data.caster_sound_delay;
    info.pause_time = data.pause_time;
    info.hurt_delay = data.hurt_delay;

    return info;
}

var ConfigBuffEffect = cc.Class.extend({

    id:null,
    type:null,
    buff_id:null,
    skill_id:null,
    effect_id:null,
    pos_type:null,
    posX:null,
    posY:null

});

ConfigBuffEffect.create = function (data) {

    var info = new ConfigBuffEffect();
    info.id = data.id;
    info.buff_id = data.buff_id;
    info.skill_id = data.skill_id;
    info.pos_type = data.pos_type;
    info.effect_id = data.effect_id;
    info.type = data.type;
    info.posX = data.posX;
    info.posY = data.posY;

    return info;
}