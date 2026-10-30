var _activitySdkInstance = null;
var ActivityDataManager = cc.Class.extend({
    envetList: {},
    goldZhuanData: null,
    itemZhuanData: null,
    stoneZhuanData: null,
    faceBookData : null,
    isGetData: false,

    // 获取活动数据
    getActiveData: function() {
        this.isGetData = false
        this.isGetDFaceBookData = false

        this.reqFaceBookData()
        EventDispatcher.shared().addListener(SVRCMD.GetAllEvents, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetAllEvents);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this.envetList = data.data["events"];
            this.getZuanPanData()
        }, this);

        Netty.shared().sendPackage(SVRCMD.GetAllEvents, []);
    },

    // 获取转盘数据
    getZuanPanData: function() {
        // Server returns groups; find the wheel by its type, not array index.
        var list = [];
        var now = Cache.getServerTime();
        for (var key in this.envetList) {
            var group = this.envetList[key];
            if (!group || typeof group.length !== "number") { continue; }
            for (var i = 0; i < group.length; i++) {
                var activity = group[i];
                if (activity && Number(activity.types) === 101 &&
                    now >= activity.from_time * 1000 && now <= activity.to_time * 1000) {
                    list.push(activity);
                }
            }
        }
        this.goldZhuanData = null;
        this.itemZhuanData = null;
        this.stoneZhuanData = null;
        if (!list.length) { this.isGetData = true; return; }
        EventDispatcher.shared().addListener(SVRCMD.LuckyInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.LuckyInfo);
            if (pkgReader.getPkgError(data) || !data.data || !data.data.luckys || !data.data.items) {
                this.isGetData = true;
                return;
            }
            var manager = this;
            var info = data.data;
            var index = 0;
            // Replies have no activity ID, so request player counters sequentially.
            var loadNext = function() {
                if (index >= list.length) { manager.isGetData = true; return; }
                var activity = list[index++];
                var basic = info.luckys[activity.id];
                var items = info.items[activity.id];
                if (!basic || !items || !items.length) { loadNext(); return; }
                EventDispatcher.shared().addListener(SVRCMD.PlayerLuckyInfo, function(cmd, response) {
                    EventDispatcher.shared().removeListenerByDelgate(manager, SVRCMD.PlayerLuckyInfo);
                    if (!pkgReader.getPkgError(response) && response.data) {
                        manager.setZhuanPanData({ basic: basic, items: items,
                            consume: response.data, to_time: activity.to_time });
                    }
                    loadNext();
                }, manager);
                Netty.shared().sendPackage(SVRCMD.PlayerLuckyInfo, [activity.id]);
            };
            loadNext();
        }, this);
        Netty.shared().sendPackage(SVRCMD.LuckyInfo, []);
    },
    setZhuanPanData: function(data) {
        if (!data.basic) { return }
        if (data.basic.gold_enable)
        {
            this.goldZhuanData = data
        }
        if (data.basic.item_enable)
        {
            this.itemZhuanData = data
        }
        if (data.basic.stone_enable)
        {
            this.stoneZhuanData = data
        }
    },

    // 获取金币转盘数据
    getGoldZhuan: function() {
        return this.goldZhuanData
    },

    setGoldZhuan: function(data) {
        this.goldZhuanData = data
    },


    // 获取道具转盘数据
    getItemZhuan: function() {
        return this.itemZhuanData
    },

    setItemZhuan: function(data) {
        this.itemZhuanData = data
    },

    // 获取砖石道具数据
    getStoneZhuan: function() {
        return this.stoneZhuanData
    },

    setStoneZhuan: function(data) {
        this.stoneZhuanData = data
    },


    // 是否 加载数据完成
    isGetDataDone: function() {
        return this.isGetData && this.isGetDFaceBookData
    },

    // 重置数据
    onReset: function() {
        this.envetList = {}
        this.goldZhuanData = null;
        this.itemZhuanData = null;
        this.stoneZhuanData = null;
        this.isGetData = false;
        this.isGetDFaceBookData = false;
    },

    // 获取facebook 相关数据
    reqFaceBookData : function()
    {
        EventDispatcher.shared().addListener(SVRCMD.GetFaceBookUrl, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetFaceBookUrl);
            this.isGetDFaceBookData = true
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this.faceBookData = data.data
        }, this);

        Netty.shared().sendPackage(SVRCMD.GetFaceBookUrl, []);
    },

    getFaceBookData : function()
    {
        return this.faceBookData
    },

});

ActivityDataManager.instance = function() {
    if (!_activitySdkInstance)
    {
        _activitySdkInstance = new ActivityDataManager();
    }
    return _activitySdkInstance;
};
