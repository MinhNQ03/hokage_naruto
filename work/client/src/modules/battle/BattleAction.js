/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-20
 * Time: 上午10:51
 *
 *  基本战斗动作
 *
 */

var BattleAction = cc.Class.extend({
    /**
     * 发起者
     */
    actor:null,

    /**
     * 目标
     */
    target:null,


    /**
     * 附加目标
     */
    appendTargets:null,


    /**
     * 使用技能
     */
    skill:null,


    /**
     * 是否是施法者的施法动作
     */
    casterAction:false,


    /**
     * 跳跃技能（作用完后会继续跳跃至下一个目标直至值为0）
      */
    jumpAction:0,
    jumpDirction:0,


    /**
     * 是否播放受击动作
     */
    breakcast:false,


    /**
     * 地板动作位置
     */
    groundPos:null,


    /**
     * 是否是分裂的action
     */
    isCopyAction:false,

    /**
     * 是否是克隆action
     */
    isCloneAction:false,


    /**
     * 伤害提升的数值
     */
    dmgUpvalue:0,


    dmgUpPersent:1,

    explodeMode:false,              //自杀模式的action



    clone:function(){
        var rtn = new BattleAction();
        rtn.actor = this.actor;
        rtn.target = this.target;
        this.appendTargets?rtn.appendTargets = this.appendTargets.slice(0):null;
        this.skill?rtn.skill = this.skill.clone():null;
        rtn.casterAction = this.casterAction;
        rtn.breakcast = this.breakcast;
        rtn.groundPos = this.groundPos;
        rtn.isCopyAction = this.isCopyAction;
        rtn.jumpAction = this.jumpAction;
        rtn.jumpDirction = this.jumpDirction;
        rtn.isCloneAction = true;
        rtn.dmgUpvalue = this.dmgUpvalue;
        rtn.dmgUpPersent = this.dmgUpPersent;
        rtn.explodeMode = this.explodeMode;
        return rtn;
    }
});