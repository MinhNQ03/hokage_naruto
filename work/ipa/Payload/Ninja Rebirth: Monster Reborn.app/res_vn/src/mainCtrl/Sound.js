/**
 * Created with JetBrains WebStorm.
 * User: a2xm
 * Date: 14-7-4
 * Time: 16:54
 * To change this template use File | Settings | File Templates.
 */

var SoundManager = {};

SoundManager.isEnabled = false;
SoundManager.isBgmEnabled = false;
SoundManager.isSoundEnabled = false;

SoundManager.currentBgm = null;
cc.audioEngine.setMusicVolume(0.7);

SoundManager.setBgmEnabled = function(value) {
    //    if(SoundManager.isEnabled) {
    if (SoundManager.isBgmEnabled != value)
    {
        SoundManager.isBgmEnabled = value;
        if (value && SoundManager.currentBgm)
        {
            cc.audioEngine.playMusic(SoundManager.currentBgm, true);
        } else
        {
            cc.audioEngine.stopMusic(false);
        }
    }
    //    }
};

SoundManager.setSoundEnable = function(value) {
    //    if(SoundManager.isEnabled) {
    if (SoundManager.isSoundEnabled != value)
    {
        SoundManager.isSoundEnabled = value;
        if (!value)
        {
            cc.audioEngine.stopAllEffects();
        }
    }
    //    }
};

SoundManager.setEnabled = function(value) {
    if (SoundManager.isEnabled != value)
    {
        SoundManager.isEnabled = value;
        SoundManager.setBgmEnabled(value);
        SoundManager.setSoundEnable(value);
        if (value)
        {
            cc.sys.localStorage.setItem("Sound", 1);
        } else
        {
            cc.sys.localStorage.setItem("Sound", 0);
        }
    }
};

SoundManager.playMusic = function(path, loop) {
    if (cc.sys.isNative && !jsb.fileUtils.isFileExist(path)) return;
    if (loop == undefined)
    {
        loop = true;
    }
    
    if (SoundManager.isEnabled && SoundManager.isBgmEnabled)
    {
        SoundManager.currentBgm = path;
        cc.audioEngine.playMusic(SoundManager.currentBgm, loop);
    }
};

SoundManager.playEffect = function(path, loop, callback) {
    if (cc.sys.isNative && !jsb.fileUtils.isFileExist(path)) return;
    var effid = 0;
    if (loop == undefined)
    {
        loop = false;
    }
    if (SoundManager.isEnabled && SoundManager.isSoundEnabled)
    {
      //  cc.audioEngine.preloadEffect(path)
        if (cc.loader.cache[path])
        {
            effid = cc.audioEngine.playEffect(path, loop);
            callback && callback(effid);
            return
        }

        cc.loader.load(path, function(err) {
                if (err) return;
                effid = cc.audioEngine.playEffect(path, loop);
                callback && callback(effid);
        });
    }
};

SoundManager.stopEffect = function(effid) {
    if (SoundManager.isEnabled && SoundManager.isSoundEnabled)
    {
        cc.audioEngine.stopEffect(effid);
    }
}

SoundManager.stopAllSound = function() {
    cc.audioEngine.stopMusic(false);
    cc.audioEngine.stopAllEffects();
};

