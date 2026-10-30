/**
 * Created by YanNX on 2014/6/21.
 */

var Tween = cc.Class.extend({

    mTarget:null,

    mTransitionFunc:null,

    mTransitionName:null,

    mProperties:null,

    mStartValues:null,

    mEndValues:null,

    mOnStart:null,
    mOnUpdate:null,
    mOnRepeat:null,
    mOnComplete:null,

    mOnStartArgs:null,
    mOnUpdateArgs:null,
    mOnRepeatArgs:null,
    mOnCompleteArgs:null,

    mTotalTime:null,
    mCurrentTime:null,
    mProgress:null,
    mDelay:null,
    mRoundToInt:null,
    mNextTween:null,
    mRepeatCount:null,
    mRepeatDelay:null,
    mReverse:null,
    mCurrentCycle:null,

/** Creates a tween with a target, duration (in seconds) and a transition function.
 *  @param target the object that you want to animate
 *  @param time the duration of the Tween (in seconds)
 *  @param transition can be either a String (e.g. one of the constants defined in the
 *         Transitions class) or a function. Look up the 'Transitions' class for a
 *         documentation about the required function signature. */
    
    ctor: function (target, time, transition) {
        if(!transition)
            transition = "linear";
        this.reset(target, time, transition);

    },

    reset: function (target, time, transition) {

        this.mTarget = target;
        this.mCurrentTime = 0.0;
        this.mTotalTime = Math.max(0.0001, time);
        this.mProgress = 0.0;
        this.mDelay = this.mRepeatDelay = 0.0;
        this.mOnStart = this.mOnUpdate = this.mOnComplete = null;
        this.mOnStartArgs = this.mOnUpdateArgs = this.mOnCompleteArgs = null;
        this.mRoundToInt = this.mReverse = false;
        this.mRepeatCount = 1;
        this.mCurrentCycle = -1;

        if(typeof transition == "string"){
            this.transition = transition;
        }else if(typeof transition == "function")
        {
            this.transitionFunc = transition;
        }else
            throw new Error("Transition must be either a string or a function");

        if (this.mProperties)  this.mProperties.length = 0; else this.mProperties = [];
        if (this.mStartValues) this.mStartValues.length = 0; else this.mStartValues = [];
        if (this.mEndValues)   this.mEndValues.length = 0; else this.mEndValues = [];

        return this;

    },

    /** Animates the property of the target to a certain value. You can call this method multiple
     *  times on one tween. */
    animate: function (property, endValue) {

        if (this.mTarget == null) return; // tweening null just does nothing.
        this.mProperties.push(property);
        this.mStartValues.push(Number.NaN);
        this.mEndValues.push(endValue);
    },
    
    scaleTo: function (factor) {
        this.animate("scaleX", factor);
        this.animate("scaleY", factor);
    },
    
    moveTo: function (x, y) {
        this.animate("x", x);
        this.animate("y", y);
    },
    
    fadeTo: function (alpha) {
        this.animate("opacity", alpha);
    },
    
    update: function (time) {
        if (time == 0 || (this.mRepeatCount == 1 && this.mCurrentTime == this.mTotalTime)) return;

        var i;
        var previousTime = this.mCurrentTime;
        var restTime = this.mTotalTime - this.mCurrentTime;
        var carryOverTime = time > restTime ? time - restTime : 0.0;

        this.mCurrentTime += time;

        if (this.mCurrentTime <= 0)
            return; // the delay is not over yet
        else if (this.mCurrentTime > this.mTotalTime)
            this.mCurrentTime = this.mTotalTime;

        if (this.mCurrentCycle < 0 && previousTime <= 0 && this.mCurrentTime > 0)
        {
            this.mCurrentCycle++;
            if (this.mOnStart != null) this.mOnStart.apply(null, this.mOnStartArgs);
        }

        var ratio = this.mCurrentTime / this.mTotalTime;
        var reversed = this.mReverse && (this.mCurrentCycle % 2 == 1);
        var numProperties = this.mStartValues.length;
        this.mProgress = reversed ? this.mTransitionFunc(1.0 - ratio) : this.mTransitionFunc(ratio);

        for (i=0; i<numProperties; ++i)
        {
            if (this.mStartValues[i] != this.mStartValues[i]) // isNaN check - "isNaN" causes allocation!
                this.mStartValues[i] = this.mTarget[this.mProperties[i]];

            var startValue = this.mStartValues[i];
            var endValue = this.mEndValues[i];
            var delta = endValue - startValue;
            var currentValue = startValue + this.mProgress * delta;

            if (this.mRoundToInt) currentValue = Math.round(currentValue);
            this.mTarget[this.mProperties[i]] = currentValue;
        }

        if (this.mOnUpdate != null)
            this.mOnUpdate.apply(this, this.mOnUpdateArgs ? this.mOnUpdateArgs.unshift(time) : [time]);

        if (previousTime < this.mTotalTime && this.mCurrentTime >= this.mTotalTime)
        {
            if (this.mRepeatCount == 0 || this.mRepeatCount > 1)
            {
                this.mCurrentTime = -this.mRepeatDelay;
                this.mCurrentCycle++;
                if (this.mRepeatCount > 1) this.mRepeatCount--;
                if (this.mOnRepeat != null) this.mOnRepeat.apply(null, this.mOnRepeatArgs);
            }
            else
            {
                // save callback & args: they might be changed through an event listener
                var onComplete = this.mOnComplete;
                var onCompleteArgs = this.mOnCompleteArgs;

                // in the 'onComplete' callback, people might want to call "tween.reset" and
                // add it to another juggler; so this event has to be dispatched *before*
                // executing 'onComplete'.
//                dispatchEventWith(Event.REMOVE_FROM_JUGGLER);
                EventDispatcher.shared().dispatchEventByDelegate(this, EventConst.REMOVE_FROM_JUGGLER);
                if (onComplete != null) onComplete.apply(this, onCompleteArgs);
            }
        }

        if (carryOverTime)
            this.update(carryOverTime);
    },

    /** The end value a certain property is animated to. Throws an ArgumentError if the
    *  property is not being animated. */
    getEndValue: function(property)
    {
        var index = this.mProperties.indexOf(property);
        if (index == -1) throw new Error("The property '" + property + "' is not animated");
        else return this.mEndValues[index];
    },

    /** Indicates if the tween is finished. */
    isComplete: function() {
        return this.mCurrentTime >= this.mTotalTime && this.mRepeatCount == 1;
    },

    /** The target object that is animated. */
    target: function () {
        return this.mTarget;
    },

    /** The transition method used for the animation. @see Transitions */
    transition: function () {
        return this.mTransitionName;
    },

    setTransition: function (value) {

        this.mTransitionName = value;
        this.mTransitionFunc = Transitions.getTransition(value);

        if (this.mTransitionFunc == null)
            throw new Error("Invalid transition: " + value);
    },

    /** The actual transition function used for the animation. */
    transitionFunc: function () {
        return this.mTransitionFunc;
    },
    
    setTransitionFunc: function (value) {
        this.mTransitionName = "custom";
        this.mTransitionFunc = value;
    },

    /** The total time the tween will take per repetition (in seconds). */
    totalTime: function () {
        return this.mTotalTime;
    },

    /** The time that has passed since the tween was created (in seconds). */
    currentTime: function () {
        return this.mCurrentTime;
    },

    /** The current progress between 0 and 1, as calculated by the transition function. */
    progress: function () {
        return this.mProgress;
    },
    
    /** The delay before the tween is started (in seconds). @default 0 */
    delay: function () {
        return this.mDelay;
    },
    
    setDelay: function (value) {
        this.mCurrentTime = this.mCurrentTime + this.mDelay - value;
        this.mDelay = value;
    },


    /** The number of times the tween will be executed.
     *  Set to '0' to tween indefinitely. @default 1 */
    repeatCount: function () {
        return this.mRepeatCount;
    },

    setRepeatCount: function (value) {
        this.mRepeatCount = value;
    },

    /** The amount of time to wait between repeat cycles (in seconds). @default 0 */
    repeatDelay: function () {
        return this.mRepeatDelay;
    },
    
    setRepeatDelay: function (value) {
        this.mRepeatDelay = value;
    },

    /** Indicates if the tween should be reversed when it is repeating. If enabled,
     *  every second repetition will be reversed. @default false */
    reverse: function () {
        return this.mReverse;
    },

    setReverse: function (value) {
        this.mReverse = value;
    },

    /** Indicates if the numeric values should be cast to Integers. @default false */
    roundToInt: function () {
        return this.mRoundToInt;
    },
    
    setRoundToInt: function (value) {
        this.mRoundToInt = value;
    },

    /** A function that will be called when the tween starts (after a possible delay). */
    onStart: function () {
        return this.mOnStart;
    },
    
    setOnStart: function (value) {
        this.mOnStart = value;
    },

    /** A function that will be called each time the tween is advanced. */
    onUpdate: function () {
        return this.mOnUpdate;
    },
    
    setOnUpdate: function (value) {
        this.mOnUpdate = value;
    },

    /** A function that will be called each time the tween finishes one repetition
     *  (except the last, which will trigger 'onComplete'). */
    onRepeat: function () {
        return this.mOnRepeat;
    },
    
    setOnRepeat: function (value) {
        this.mOnRepeat = value;
    },

    /** A function that will be called when the tween is complete. */
    onComplete: function () {
        return this.mOnComplete;
    },

    setOnComplete: function (value) {
        this.mOnComplete = value;
    },

    /** The arguments that will be passed to the 'onStart' function. */
    onStartArgs: function () {
        return this.mOnStartArgs;
    },
    
    setOnStartArgs: function (value) {
        this.mOnStartArgs = value;
    },

    /** The arguments that will be passed to the 'onUpdate' function. */
    onUpdateArgs: function () {
        return this.mOnUpdateArgs;
    },

    setOnUpdateArgs: function (value) {
        this.mOnUpdateArgs = value;
    },

    /** The arguments that will be passed to the 'onRepeat' function. */
    onRepeatArgs: function () {
        return this.mOnRepeatArgs;
    },
    
    setOnRepeatArgs: function (value) {
        this.mOnRepeatArgs = value;
    },

    /** The arguments that will be passed to the 'onComplete' function. */
    onCompleteArgs: function () {
        return this.mOnCompleteArgs;
    },
    
    setOnCompleteArgs: function (value) {
        this.mOnCompleteArgs = value;
    },

    /** Another tween that will be started (i.e. added to the same juggler) as soon as
     *  this tween is completed. */
    nextTween: function () {
        return this.mNextTween;
    },
    
    setNextTween: function (value) {
        this.mNextTween = value;
    }

});


Tween.create = function (target, time, transition) {

    var tween = new Tween(target, time, transition);

    if(tween) return tween;

    return null;
};


var _pro = Tween.prototype;
cc.defineGetterSetter(_pro, "transition",_pro.transition, _pro.setTransition);
cc.defineGetterSetter(_pro, "delay",_pro.delay, _pro.setDelay);
cc.defineGetterSetter(_pro, "transitionFunc",_pro.transitionFunc, _pro.setTransitionFunc);
cc.defineGetterSetter(_pro, "repeatCount",_pro.repeatCount, _pro.setRepeatCount);
cc.defineGetterSetter(_pro, "repeatDelay",_pro.repeatDelay, _pro.setRepeatDelay);
cc.defineGetterSetter(_pro, "reverse",_pro.reverse, _pro.setReverse);
cc.defineGetterSetter(_pro, "roundToInt",_pro.roundToInt, _pro.setRoundToInt);
cc.defineGetterSetter(_pro, "onStart",_pro.onStart, _pro.setOnStart);
cc.defineGetterSetter(_pro, "onUpdate",_pro.onUpdate, _pro.setOnUpdate);
cc.defineGetterSetter(_pro, "onRepeat",_pro.onRepeat, _pro.setOnRepeat);
cc.defineGetterSetter(_pro, "onComplete",_pro.onComplete, _pro.setOnComplete);
cc.defineGetterSetter(_pro, "onStartArgs",_pro.onStartArgs, _pro.setOnStartArgs);
cc.defineGetterSetter(_pro, "onUpdateArgs",_pro.onUpdateArgs, _pro.setOnUpdateArgs);
cc.defineGetterSetter(_pro, "onRepeatArgs",_pro.onRepeatArgs, _pro.setOnRepeatArgs);
cc.defineGetterSetter(_pro, "onCompleteArgs",_pro.onCompleteArgs, _pro.setOnCompleteArgs);
cc.defineGetterSetter(_pro, "nextTween",_pro.nextTween, _pro.setNextTween);