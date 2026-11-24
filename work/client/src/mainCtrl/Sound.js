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

// Âm thanh dựng đường dẫn theo ID (vd "res/deadSound/dead_" + hero id) mà KHÔNG phải file nào cũng
// có: 72/125 NPC trong `chapter_npc` không có file chết. Trên web engine thử 5 định dạng (mp3/ogg/
// wav/mp4/m4a) → 5 request 404 + EncodingError/NotSupportedError mỗi lần đơn vị chết (#109). Hỏi trước
// bằng HEAD rồi ghi nhớ kết quả; thiếu file thì BỎ QUA, không nạp, không để engine ném.
SoundManager._fileExists = {};
SoundManager._fileProbing = {};
SoundManager.probeFile = function(path) {
    if (SoundManager._fileExists[path] !== undefined) return SoundManager._fileExists[path];
    if (SoundManager._fileProbing[path]) return false;
    SoundManager._fileProbing[path] = true;
    var finish = function(ok) {
        SoundManager._fileExists[path] = !!ok;
        delete SoundManager._fileProbing[path];
    };
    if (typeof fetch === "function")
    {
        fetch(path, { method: "HEAD" }).then(function(res) { finish(res && res.ok); }, function() { finish(false); });
    }
    else
    {
        finish(true);       // không có fetch: giữ hành vi cũ, để engine tự thử
    }
    return false;
};
SoundManager.fileReady = function(path) {
    var known = SoundManager._fileExists[path];
    if (known !== undefined) return known;
    if (typeof fetch !== "function") return true;   // không dò được (native JSB): giữ hành vi cũ
    SoundManager.probeFile(path);
    return false;           // web: lần đầu chưa biết, bỏ lượt phát này (lần sau dùng kết quả đã nhớ)
};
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
    if (!SoundManager.fileReady(path)) return;      // web: file thiếu thì bỏ qua, không nạp (#109)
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
    if (!SoundManager.fileReady(path)) return;      // web: file thiếu thì bỏ qua, không nạp (#109)
    try { WebMem.touchFx(path); } catch (eM) { /* J405: dọn âm thanh LRU trên web */ }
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

