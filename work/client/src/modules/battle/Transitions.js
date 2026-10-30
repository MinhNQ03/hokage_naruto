/**
 * Created by YanNX on 2014/6/21.
 */

var Transitions = {} || function () {};

Transitions.sTransitions = null;

Transitions.getTransition = function (name) {

    if (Transitions.sTransitions == null) Transitions.registerDefaults();
    return Transitions.sTransitions[name];
};

Transitions.register = function (name, func) {
    if (Transitions.sTransitions == null) Transitions.registerDefaults();
    Transitions.sTransitions[name] = func;
};

Transitions.registerDefaults = function () {
    Transitions.sTransitions = {};

    Transitions.register(LINEAR, Transitions.linear);
    Transitions.register(EASE_IN, Transitions.easeIn);
    Transitions.register(EASE_OUT, Transitions.easeOut);
    Transitions.register(EASE_IN_OUT, Transitions.easeInOut);
    Transitions.register(EASE_OUT_IN, Transitions.easeOutIn);
    Transitions.register(EASE_IN_BACK, Transitions.easeInBack);
    Transitions.register(EASE_OUT_BACK, Transitions.easeOutBack);
    Transitions.register(EASE_IN_OUT_BACK, Transitions.easeInOutBack);
    Transitions.register(EASE_OUT_IN_BACK, Transitions.easeOutInBack);
    Transitions.register(EASE_IN_ELASTIC, Transitions.easeInElastic);
    Transitions.register(EASE_OUT_ELASTIC, Transitions.easeOutElastic);
    Transitions.register(EASE_IN_OUT_ELASTIC, Transitions.easeInOutElastic);
    Transitions.register(EASE_OUT_IN_ELASTIC, Transitions.easeOutInElastic);
    Transitions.register(EASE_IN_BOUNCE, Transitions.easeInBounce);
    Transitions.register(EASE_OUT_BOUNCE, Transitions.easeOutBounce);
    Transitions.register(EASE_IN_OUT_BOUNCE, Transitions.easeInOutBounce);
    Transitions.register(EASE_OUT_IN_BOUNCE, Transitions.easeOutInBounce);

};

Transitions.linear = function (ratio) {
    return ratio;
};

Transitions.easeIn = function (ratio) {
    return ratio * ratio * ratio;
};

Transitions.easeOut = function (ratio) {
    var invRatio = ratio - 1.0;
    return invRatio * invRatio * invRatio + 1;
};

Transitions.easeInOut = function (ratio) {
    return Transitions.easeCombined(Transitions.easeIn, Transitions.easeOut, ratio)
};

Transitions.easeOutIn = function (ratio) {
    return Transitions.easeCombined(Transitions.easeOut, Transitions.easeIn, ratio);
};

Transitions.easeInBack = function (ratio) {
    var s = 1.70158;
    return Math.pow(ratio, 2) * ((s + 1.0)*ratio - s);
};

Transitions.easeOutBack = function (ratio) {
    var invRatio = ratio - 1.0;
    var s = 1.70158;
    return Math.pow(invRatio, 2) * ((s + 1.0)*invRatio + s) + 1.0;
};

Transitions.easeInOutBack = function (ratio) {
    return Transitions.easeCombined(Transitions.easeInBack, Transitions.easeOutBack, ratio);
};

Transitions.easeOutInBack = function (ratio) {
    return Transitions.easeCombined(Transitions.easeOutBack, Transitions.easeInBack, ratio);
};

Transitions.easeInElastic = function (ratio) {
    if (ratio == 0 || ratio == 1) return ratio;
    else
    {
        var p = 0.3;
        var s = p/4.0;
        var invRatio = ratio - 1;
        return -1.0 * Math.pow(2.0, 10.0*invRatio) * Math.sin((invRatio-s)*(2.0*Math.PI)/p);
    }
};

Transitions.easeOutElastic = function (ratio) {
    if (ratio == 0 || ratio == 1) return ratio;
    else
    {
        var p = 0.3;
        var s = p/4.0;
        return Math.pow(2.0, -10.0*ratio) * Math.sin((ratio-s)*(2.0*Math.PI)/p) + 1;
    }
};

Transitions.easeInOutElastic = function (ratio) {
    return Transitions.easeCombined(Transitions.easeInElastic, Transitions.easeOutElastic, ratio);
};

Transitions.easeOutInElastic = function (ratio) {
    return Transitions.easeCombined(Transitions.easeOutElastic, Transitions.easeInElastic, ratio);
};
Transitions.easeInBounce = function (ratio) {
    return 1.0 - Transitions.easeOutBounce(1.0 - ratio);
};

Transitions.easeOutBounce = function (ratio) {
    var s = 7.5625;
    var p = 2.75;
    var l;
    if (ratio < (1.0/p))
    {
        l = s * Math.pow(ratio, 2);
    }
    else
    {
        if (ratio < (2.0/p))
        {
            ratio -= 1.5/p;
            l = s * Math.pow(ratio, 2) + 0.75;
        }
        else
        {
            if (ratio < 2.5/p)
            {
                ratio -= 2.25/p;
                l = s * Math.pow(ratio, 2) + 0.9375;
            }
            else
            {
                ratio -= 2.625/p;
                l =  s * Math.pow(ratio, 2) + 0.984375;
            }
        }
    }
    return l;
};

Transitions.easeInOutBounce = function (ratio) {
    return Transitions.easeCombined(Transitions.easeInBounce, Transitions.easeOutBounce, ratio);
};

Transitions.easeOutInBounce = function (ratio) {
    return Transitions.easeCombined(Transitions.easeOutBounce, Transitions.easeInBounce, ratio);
};

Transitions.easeCombined = function(startFunc, endFunc, ratio){
    if (ratio < 0.5) return 0.5 * startFunc(ratio*2.0);
    else             return 0.5 * endFunc((ratio-0.5)*2.0) + 0.5;
}



var LINEAR = "linear";
var EASE_IN = "easeIn";
var EASE_OUT = "easeOut";
var EASE_IN_OUT = "easeInOut";
var EASE_OUT_IN = "easeOutIn";
var EASE_IN_BACK = "easeInBack";
var EASE_OUT_BACK = "easeOutBack";
var EASE_IN_OUT_BACK = "easeInOutBack";
var EASE_OUT_IN_BACK = "easeOutInBack";
var EASE_IN_ELASTIC = "easeInElastic";
var EASE_OUT_ELASTIC = "easeOutElastic";
var EASE_IN_OUT_ELASTIC = "easeInOutElastic";
var EASE_OUT_IN_ELASTIC = "easeOutInElastic";
var EASE_IN_BOUNCE = "easeInBounce";
var EASE_OUT_BOUNCE = "easeOutBounce";
var EASE_IN_OUT_BOUNCE = "easeInOutBounce";
var EASE_OUT_IN_BOUNCE = "easeOutInBounce";