/**
 * Created by YanNX on 2014/6/24.
 */

var MovieClip = cc.Sprite.extend({

    mTextures: null,
    mSounds: null,
    mDurations: null,
    mStartTimes: null,

    mDefaultFrameDuration: null,
    mCurrentTime: null,
    mCurrentFrame: null,
    mLoop: null,
    mPlaying: null,

    ctor: function(textures, fps) {
        this._super();
        if (fps === undefined)
        {
            fps = 24;
        }

        cc.arrayVerifyType(textures, cc.SpriteFrame);

        if (textures.length > 0)
        {
            this.init(textures, fps);
        }
        else
        {
            throw new Error("Empty texture array");
        }

    },

    init: function(textures, fps) {
        if (fps <= 0) throw new Error("Invalid fps: " + fps);
        var numFrames = textures.length;

        this.mDefaultFrameDuration = 1.0 / fps;
        this.mLoop = true;
        this.mPlaying = true;
        this.mCurrentTime = 0.0;
        this.mCurrentFrame = 0;
        this.mTextures = textures.concat();
        this.mSounds = [];
        this.mDurations = [];
        this.mStartTimes = [];

        for (var i = 0; i < numFrames; ++i)
        {
            this.mDurations[i] = this.mDefaultFrameDuration;
            this.mStartTimes[i] = i * this.mDefaultFrameDuration;
        }
        this.setSpriteFrame(textures[0]);
    },

    // frame manipulation

    /** Adds an additional frame, optionally with a sound and a custom duration. If the
     *  duration is omitted, the default framerate is used (as specified in the constructor). */
    addFrame: function(texture, sound, duration) {

        this.addFrameAt(this.numFrames(), texture, sound, duration);
    },

    /** Adds a frame at a certain index, optionally with a sound and a custom duration. */
    addFrameAt: function(frameID, texture, sound, duration) {
        if (frameID < 0 || frameID > this.numFrames()) throw new Error("Invalid frame id");
        if (duration < 0) duration = this.mDefaultFrameDuration;

        this.mTextures.splice(frameID, 0, texture);
        this.mSounds.splice(frameID, 0, sound);
        this.mDurations.splice(frameID, 0, duration);

        if (frameID > 0 && frameID == this.numFrames())
            this.mStartTimes[frameID] = this.mStartTimes[frameID - 1] + this.mDurations[frameID - 1];
        else
            this.updateStartTimes();
    },

    /** Removes the frame at a certain ID. The successors will move down. */
    removeFrameAt: function(frameID) {
        if (frameID < 0 || frameID >= this.numFrames()) throw new Error("Invalid frame id");
        if (this.numFrames() == 1) throw new Error("Movie clip must not be empty");

        this.mTextures.splice(frameID, 1);
        this.mSounds.splice(frameID, 1);
        this.mDurations.splice(frameID, 1);

        this.updateStartTimes();
    },

    /** Returns the texture of a certain frame. */
    getFrameTexture: function(frameID) {
        if (frameID < 0 || frameID >= this.numFrames()) throw new Error("Invalid frame id");
        return this.mTextures[frameID];
    },

    /** Sets the texture of a certain frame. */
    setFrameTexture: function(frameID, texture) {
        if (frameID < 0 || frameID >= this.numFrames()) throw new Error("Invalid frame id");
        this.mTextures[frameID] = texture;
    },

    /** Returns the sound of a certain frame. */
    getFrameSound: function(frameID) {
        if (frameID < 0 || frameID >= this.numFrames()) throw new Error("Invalid frame id");
        return this.mSounds[frameID];
    },

    /** Sets the sound of a certain frame. The sound will be played whenever the frame
     *  is displayed. */
    setFrameSound: function(frameID, sound) {
        if (frameID < 0 || frameID >= this.numFrames()) throw new Error("Invalid frame id");
        this.mSounds[frameID] = sound;
    },

    /** Returns the duration of a certain frame (in seconds). */
    getFrameDuration: function(frameID) {
        if (frameID < 0 || frameID >= this.numFrames()) throw new Error("Invalid frame id");
        return this.mDurations[frameID];
    },

    /** Sets the duration of a certain frame (in seconds). */
    setFrameDuration: function(frameID, duration) {
        if (frameID < 0 || frameID >= this.numFrames()) throw new Error("Invalid frame id");
        this.mDurations[frameID] = duration;
        this.updateStartTimes();
    },

    // playback methods

    /** Starts playback. Beware that the clip has to be added to a juggler, too! */
    play: function() {
        this.mPlaying = true;
    },

    /** Pauses playback. */
    pause: function() {
        this.mPlaying = false;
    },

    /** Stops playback, resetting "currentFrame" to zero. */
    stop: function() {
        this.mPlaying = false;
        this.setCurrentFrame(0);
    },

    // helpers

    updateStartTimes: function() {
        var numFrames = this.numFrames();

        this.mStartTimes.length = 0;
        this.mStartTimes[0] = 0;

        for (var i = 1; i < numFrames; ++i)
            this.mStartTimes[i] = this.mStartTimes[(i - 1)] + this.mDurations[(i - 1)];
    },

    update: function(passedTime) {
        if (!this.mPlaying || passedTime <= 0.0) return;

        var finalFrame;
        var previousFrame = this.mCurrentFrame;
        var restTime = 0.0;
        var breakAfterFrame = false;
        var hasCompleteListener = EventDispatcher.shared().hasEventListenerByDelegate(this, EventConst.COMPLETE);
        var dispatchCompleteEvent = false;
        var totalTime = this.totalTime();

        if (this.mLoop && this.mCurrentTime >= totalTime)
        {
            this.mCurrentTime = 0.0;
            this.mCurrentFrame = 0;
        }

        if (this.mCurrentTime < totalTime)
        {
            this.mCurrentTime += passedTime;
            finalFrame = this.mTextures.length - 1;

            while (this.mCurrentTime > this.mStartTimes[this.mCurrentFrame] + this.mDurations[this.mCurrentFrame])
            {
                if (this.mCurrentFrame == finalFrame)
                {
                    if (this.mLoop && !hasCompleteListener)
                    {
                        this.mCurrentTime -= totalTime;
                        this.mCurrentFrame = 0;
                    }
                    else
                    {
                        breakAfterFrame = true;
                        restTime = this.mCurrentTime - totalTime;
                        dispatchCompleteEvent = hasCompleteListener;
                        this.mCurrentFrame = finalFrame;
                        this.mCurrentTime = totalTime;
                    }
                }
                else
                {
                    this.mCurrentFrame++;
                }

                var sound = this.mSounds[this.mCurrentFrame];
                if (sound) sound.play();
                if (breakAfterFrame) break;
            }

            // special case when we reach *exactly* the total time.
            if (this.mCurrentFrame == finalFrame && this.mCurrentTime == totalTime)
                dispatchCompleteEvent = hasCompleteListener;
        }

        if (this.mCurrentFrame != previousFrame)
            this.setSpriteFrame(this.mTextures[this.mCurrentFrame]);

        if (dispatchCompleteEvent)
            EventDispatcher.shared().dispatchEventByDelegate(this, EventConst.COMPLETE);

        if (this.mLoop && restTime > 0.0)
            this.update(restTime);
    },

    /** Indicates if a (non-looping) movie has come to its end. */
    isComplete: function() {
        return !this.mLoop && this.mCurrentTime >= this.totalTime();
    },

    // properties

    /** The total duration of the clip in seconds. */
    totalTime: function() {
        var numFrames = this.mTextures.length;
        return this.mStartTimes[(numFrames - 1)] + this.mDurations[(numFrames - 1)];
    },

    /** The time that has passed since the clip was started (each loop starts at zero). */
    currentTime: function() {
        return this.mCurrentTime;
    },

    /** The total number of frames. */
    numFrames: function() {
        return this.mTextures.length;
    },

    /** Indicates if the clip should loop. */
    getLoop: function() {
        return this.mLoop;
    },

    setLoop: function(value) {
        this.mLoop = value;
    },

    /** The index of the frame that is currently displayed. */
    currentFrame: function() {
        return this.mCurrentFrame;
    },

    setCurrentFrame: function(value) {
        this.mCurrentFrame = parseInt(value);
        this.mCurrentTime = 0.0;

        for (var i = 0; i < value; ++i)
            this.mCurrentTime += this.getFrameDuration(i);

        if (this.mTextures[this.mCurrentFrame])
        {
            this.setSpriteFrame(this.mTextures[this.mCurrentFrame]);
        } else
        {
            cc.log("缺失序列帧！！！！！！！！！！！");
        }

        if (this.mSounds[this.mCurrentFrame]) this.mSounds[this.mCurrentFrame].play();
    },

    /** The default number of frames per second. Individual frames can have different
     *  durations. If you change the fps, the durations of all frames will be scaled
     *  relatively to the previous value. */
    getFps: function() {
        return 1.0 / this.mDefaultFrameDuration;
    },

    setFps: function(value) {
        if (value <= 0) throw new Error("Invalid fps: " + value);

        var newFrameDuration = 1.0 / value;
        var acceleration = newFrameDuration / this.mDefaultFrameDuration;
        this.mCurrentTime *= acceleration;
        this.mDefaultFrameDuration = newFrameDuration;

        for (var i = 0; i < this.numFrames(); ++i)
        {
            var duration = this.mDurations[i] * acceleration;
            this.mDurations[i] = duration;
        }

        this.updateStartTimes();
    },


    /** Indicates if the clip is still playing. Returns <code>false</code> when the end
     *  is reached. */
    isPlaying: function() {
        if (this.mPlaying)
            return this.mLoop || this.mCurrentTime < this.totalTime();
        else
            return false;
    }

});

var _pro = MovieClip.prototype;
cc.defineGetterSetter(_pro, "fps", _pro.getFps, _pro.setFps);
cc.defineGetterSetter(_pro, "loop", _pro.getLoop, _pro.setLoop);
cc.defineGetterSetter(_pro, "currentFrame", _pro.currentFrame, _pro.setCurrentFrame);

MovieClip.create = function(textures, fps) {

    var mc = new MovieClip(textures, fps);
    if (mc)
        return mc;
}
