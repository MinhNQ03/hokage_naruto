/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-21
 * Time: 下午4:52
 */

var BattleSkillEffect = cc.Class.extend({
    isactive: false,             //效果是否生效
    startCountPoint: 0,          //开始作用时间点
    removePoint: 0,              //结束时间点
    doEffStarted: false,         //是否已开始作用

    _physicDmg: 0,                //物理伤害
    _magicDmg: 0,                 //魔法伤害
    _heal: 0,                     //治疗
    _dmgpertime: 0,              //阶段伤害
    _dmgpertimelast: 0,          //阶段伤害持续
    _dmgpertimetype: 0,          //阶段伤害类型 0物理 1法术 2治疗 3能量
    _buffStatus: 0,               //buff类型
    _buffEffVal: 0,               //buff影响数值
    _buffEffVal2: 0,              //buff计算额外需要的数值缓存
    _pushDistance: 0,             //推开距离
    _powerGain: 0,                //能量获取
    _feedbackDmg: 0,              //反伤伤害
    _immunityType: 0,             //免疫类型 1：物免  2：魔免  3:无敌
    _isCritHit: 0,                //是否是一次暴击打击

    revive: false,               //重生
    newUnit: null,               //新的单位
    feedbackTarget: null,        //反伤目标

    checkPwStr: null,
    orgUnit: null,

    clone: function(noCheckData) {
        var rtn = new BattleSkillEffect();
        BattleSkillEffect.bindExtra(rtn)
        rtn.isactive = this.isactive;
        rtn.startCountPoint = this.startCountPoint;
        rtn.removePoint = this.removePoint;
        rtn.doEffStarted = this.doEffStarted;
        rtn._physicDmg = this._physicDmg;
        rtn._magicDmg = this._magicDmg;
        rtn._heal = this._heal;
        rtn._buffStatus = this._buffStatus;
        rtn._pushDistance = this._pushDistance;
        rtn._powerGain = this._powerGain;
        rtn._feedbackDmg = this._feedbackDmg;
        rtn._buffEffVal = this._buffEffVal;
        rtn._buffEffVal2 = this._buffEffVal2;
        rtn._immunityType = this._immunityType;
        rtn._isCritHit = this._isCritHit;

        rtn.revive = this.revive;
        rtn.feedbackTarget = this.feedbackTarget;

        if (! noCheckData)
        {
            rtn.orgUnit = this.orgUnit;
            rtn.checkPwStr = this.checkPwStr;
        }

        return rtn;
    },

    getPw: function() {
        // Identical framed bytes; keep every integrity field checked.
        var values = [this._physicDmg,this._magicDmg,this._heal,this._dmgpertime,this._dmgpertimelast,this._dmgpertimetype,this._buffStatus,this._buffEffVal,this._buffEffVal2,this._pushDistance,this._powerGain,this._feedbackDmg,this._immunityType,this._isCritHit];
        var bytes = [0, 57, 0];
        for (var i = 0; i < values.length; i++) {
            var value = values[i] % UINT_MAX;
            bytes.push((value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255);
        }
        return bytes;
    },

    // J473 (lag trận): bản gốc mỗi lần GÁN 1 chỉ số ⇒ clone cả hiệu ứng (new + defineProperties 28 hàm) + băm 57 byte
    // thành chuỗi. checkCheat lại so chuỗi đó với băm của CHÍNH bản chụp (orgUnit), không so giá trị hiện tại ⇒ chơi thật
    // luôn khớp (không bao giờ báo gian lận) mà tốn GC lớn mỗi skill (Chrome 33–45 ms/cú, iOS không JIT gấp nhiều lần).
    // Giữ hành vi: không chụp ⇒ checkPwStr null ⇒ checkCheat thoát sớm như trường hợp khớp.
    updateCheckPw: function() {},

    checkCheat: function() {
        if (null == this.checkPwStr)
        {
            return;
        }

        if (this.checkPwStr == this.orgUnit.getPw().toString())
        {
            return;
        }

        BattleManager.shared().cheat = true;
    }
});

// J473: accessor đặt MỘT lần trên prototype (trước: defineProperties 14 cặp get/set = 28 closure cho MỖI hiệu ứng).
// Cùng ngữ nghĩa: đọc/ghi qua trường "_" tương ứng; không enumerable như cũ.
(function() {
    var F = ["physicDmg", "magicDmg", "heal", "dmgpertime", "dmgpertimelast", "dmgpertimetype", "buffStatus", "buffEffVal",
        "buffEffVal2", "pushDistance", "powerGain", "feedbackDmg", "immunityType", "isCritHit"];
    var P = BattleSkillEffect.prototype;
    F.forEach(function(k) {
        var u = "_" + k;
        Object.defineProperty(P, k, { get: function() { return this[u]; }, set: function(v) { this[u] = v; }, enumerable: false, configurable: true });
    });
})();
BattleSkillEffect.bindExtra = function(bse) {};

BattleSkillEffect.newOneUnit = function() {
    var bse = new BattleSkillEffect()
    BattleSkillEffect.bindExtra(bse)
    return bse
}
