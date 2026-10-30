/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-23
 * Time: 上午9:34
 */

var ConfigHeroQuality = cc.Class.extend({
    hero_id: 0,  // 英雄id
    quality: 0,  // 1-10阶段分别对应：下忍、中忍、中忍+1、上忍、上忍+1、上忍+2、影、影+1、影+2、影+3  // 1,3,6,10
    hp: 0,  // 血
    hp_inc: 0,  // 血成长
    atk: 0,  // 攻
    atk_inc: 0,  // 攻成长
    def: 0,  // 防
    def_inc: 0,  // 防成长
    mp: 0,  // 查克拉
    mp_inc: 0,  // 查克拉成长
    mpdef: 0,  // 查克拉防御
    mpdef_inc: 0,  // 查克拉防御成长
    equip_1: 0,  // 所需装备1
    equip_2: 0,  // 所需装备2
    equip_3: 0,  // 所需装备3
    equip_4: 0,  // 所需装备4
    equip_5: 0,  // 所需装备5
    equip_6: 0,  // 所需装备6
    cri: 0,  // 暴击
    mp_cri: 0,  // 法术暴击
    nullValue:null
});
