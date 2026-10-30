/**
 * Created by Administrator on 2014/7/1.
 */
var Map = cc.Class.extend({

    // 已开启关卡
    mapCommonArr : null,
    mapEliteArr : null,
    mapHellArr : null,
    mapFrightArr: null,
    mapSpecial : null,

    // 所有关卡
    mapAllCommonArr : null,
    mapAllEliteArr : null,
    mapAllHellArr : null,
    mapAllFrightArr: null,

    // 忍者试炼
    mapAllSpecial : null,

    // 关卡状态
    NOTOPEN_STATUS : 0, // 未开启
    STAY_STATUS : 1,    // 待开启
    ALREADY_STATUS : 2, // 已开启
    DIFFICULT_STATUS : 4,   // 上一模式关卡未开启
    ALLOPEN_STATUS : 5,     // 通关

    commonArrLen : null,
    eliteArrLen : null,
    hellArrLen : null,

    chapterNow : 0,     // 当前待打地图 id (普通)
    lastDialogId : 0,   // 上次对话id

    ctor : function () {

        this.mapCommonArr = [];
        this.mapEliteArr = [];
        this.mapHellArr = [];
        this.mapFrightArr = [];
        this.mapSpecial = {};

        this.mapAllCommonArr = [];
        this.mapAllEliteArr = [];
        this.mapAllHellArr = [];
        this.mapAllFrightArr = [];
        this.mapAllSpecial = {};

        // 更新关卡信息
        EventDispatcher.shared().addListener(EventConst.updateChapterInfor, function(cmd, data){
            this.updateChapter(data[0], data[1]);
        }, this);

    },

    rander : function () {

        this.commonArrLen = this.mapCommonArr.length;
        this.eliteArrLen = this.mapEliteArr.length;
        this.hellArrLen = this.mapHellArr.length;
        this.frightLen = this.mapFrightArr.length;

        for (var id in Config.chapter)
        {
            var item = new Chapter(Config.chapter[id]);
            item.status = this.NOTOPEN_STATUS;
            if (id > 50010 && id < 51000) {       // 普通
                for (var i = 0; i < this.commonArrLen; i++)
                {
                    if (id == this.mapCommonArr[i].chapter_id)
                    {
                        item.status = this.ALREADY_STATUS;
                        item.star = this.mapCommonArr[i].star;
                    }
                }
                this.mapAllCommonArr.push(item);
            }
            else if (id >= 51000 && id < 52000) {       // 精英
                for (var j = 0; j < this.eliteArrLen; j++) {
                    if (id == this.mapEliteArr[j].chapter_id)
                    {
                        item.status = this.ALREADY_STATUS;
                        item.star = this.mapEliteArr[j].star;
                    }
                }
                this.mapAllEliteArr.push(item);
            }
            else if (id >= 52000 && id < 53000) {      // 英雄
                for (var u = 0; u < this.hellArrLen; u++) {
                    if (id == this.mapHellArr[u].chapter_id)
                    {
                        item.status = this.ALREADY_STATUS;
                        item.star = this.mapHellArr[u].star;
                    }
                }
                this.mapAllHellArr.push(item);
            }
            else if(id >= 53000 && id < 54000)   //噩梦
            {
                for (var u = 0; u < this.frightLen; u++) {
                    if (id == this.mapFrightArr[u].chapter_id)
                    {
                        item.status = this.ALREADY_STATUS;
                        item.star = this.mapFrightArr[u].star;
                    }
                }
                this.mapAllFrightArr.push(item);
            }
            else
            {
                if (this.mapSpecial[id]) {
                    item.star = this.mapSpecial[id].star;
                    this.mapAllSpecial[id] = item
                }
            }
        }


        if(this.commonArrLen == this.mapAllCommonArr.length) {    // 判断全通过状况
            this.mapAllCommonArr[this.commonArrLen-1].status = this.ALLOPEN_STATUS;
            this.chapterNow = this.mapAllCommonArr[this.commonArrLen-1].id;
        } else {
            this.mapAllCommonArr[this.commonArrLen].status = this.STAY_STATUS;
            this.chapterNow = this.mapAllCommonArr[this.commonArrLen].id;
        }

        if(this.eliteArrLen == this.mapAllEliteArr.length) {
            if(this.commonArrLen <= this.eliteArrLen)
                this.mapAllEliteArr[this.eliteArrLen-1].status = this.ALLOPEN_STATUS;
            else
                this.mapAllEliteArr[this.eliteArrLen-1].status = this.ALLOPEN_STATUS;
        } else {
            if(this.commonArrLen <= this.eliteArrLen)
                this.mapAllEliteArr[this.eliteArrLen].status = this.DIFFICULT_STATUS;
            else
                this.mapAllEliteArr[this.eliteArrLen].status = this.STAY_STATUS;
        }

        if(this.hellArrLen == this.mapAllHellArr.length) {
            if(this.eliteArrLen <= this.hellArrLen)
                this.mapAllHellArr[this.hellArrLen-1].status = this.ALLOPEN_STATUS;
            else
                this.mapAllHellArr[this.hellArrLen-1].status = this.ALLOPEN_STATUS;
        }
        else {
            if(this.eliteArrLen <= this.hellArrLen)
                this.mapAllHellArr[this.hellArrLen].status = this.DIFFICULT_STATUS;
            else
                this.mapAllHellArr[this.hellArrLen].status = this.STAY_STATUS;
        }


        if(this.frightLen == this.mapAllFrightArr.length) {
            if(this.hellArrLen <= this.frightLen)
                this.mapAllFrightArr[this.frightLen-1].status = this.ALLOPEN_STATUS;
            else
                this.mapAllFrightArr[this.frightLen-1].status = this.ALLOPEN_STATUS;
        }
        else {
            if(this.hellArrLen <= this.frightLen)
                this.mapAllFrightArr[this.frightLen].status = this.DIFFICULT_STATUS;
            else
                this.mapAllFrightArr[this.frightLen].status = this.STAY_STATUS;
        }
    },

    findChapter : function (id) {
        if(id > 50010 && id < 51000) {
            for(var i in this.mapAllCommonArr) {
                if(id == this.mapAllCommonArr[i].id)
                    return this.mapAllCommonArr[i];
            }
        }
        else if(id >= 51000 && id < 52000) {
            for(var i in this.mapAllEliteArr) {
                if(id == this.mapAllEliteArr[i].id)
                    return this.mapAllEliteArr[i];
            }
        }
        else if (id >= 52000 && id < 53000){
            for(var i in this.mapAllHellArr) {
                if(id == this.mapAllHellArr[i].id)
                    return this.mapAllHellArr[i];
            }
        }
        else if (id >= 53000 && id < 54000){
            for(var i in this.mapAllFrightArr) {
                if(id == this.mapAllFrightArr[i].id)
                    return this.mapAllFrightArr[i];
            }
        }
        else
        {
            return this.mapAllSpecial[id] || {}
        }

        return {};
    },

    updateChapter : function (id, starNum) {

        // 判断是否为新打的关卡
        for (var i in this.mapCommonArr) {
            if (id == this.mapCommonArr[i].chapter_id) {
                if (this.mapCommonArr[i].star < starNum)
                    this.mapCommonArr[i].star = starNum;
                this.updateMap();
                return;
            }
        }
        for(var i in this.mapEliteArr) {
            if(id == this.mapEliteArr[i].chapter_id) {
                if(this.mapEliteArr[i].star < starNum)
                    this.mapEliteArr[i].star = starNum;
                this.updateMap();
                return;
            }
        }
        for(var i in this.mapHellArr) {
            if(id == this.mapHellArr[i].chapter_id) {
                if(this.mapHellArr[i].star < starNum)
                    this.mapHellArr[i].star = starNum;
                this.updateMap();
                return;
            }
        }

        for(var i in this.mapFrightArr) {
            if(id == this.mapFrightArr[i].chapter_id) {
                if(this.mapFrightArr[i].star < starNum)
                    this.mapFrightArr[i].star = starNum;
                this.updateMap();
                return;
            }
        }

        if (this.mapSpecial[id]) {
            if (this.mapSpecial[id].star && this.mapSpecial[id].star < starNum) {
                this.mapSpecial[id].star = starNum;
                this.updateMap();
                return;
            }
        }

        var obj = {};
        obj.star = starNum;
        obj.chapter_id = id;

        if (id > 50010 && id < 51000) {
            for (var i in this.mapAllCommonArr) {
                if (id == this.mapAllCommonArr[i].id) {
                    obj.difficulty = 1;
                    this.mapCommonArr.push(obj);
                }
            }
        }
        else if (id >= 51000 && id < 52000) {
            for (var i in this.mapAllEliteArr) {
                if (id == this.mapAllEliteArr[i].id) {
                    obj.difficulty = 2;
                    this.mapEliteArr.push(obj);
                }
            }
        }
        else if (id >= 52000 && id < 53000){
            for (var i in this.mapAllHellArr) {
                if (id == this.mapAllHellArr[i].id) {
                    obj.difficulty = 3;
                    this.mapHellArr.push(obj);
                }
            }
        } 
        else if (id >= 53000 && id < 54000){
            for (var i in this.mapAllFrightArr) {
                if (id == this.mapAllFrightArr[i].id) {
                    obj.difficulty = 16;
                    this.mapFrightArr.push(obj);
                }
            }
        }
        else
        {
            this.mapSpecial[id] = obj
        }

        this.updateMap();
    },

    updateMap : function () {

        var len1 = this.mapCommonArr.length;
        var len2 = this.mapEliteArr.length;
        var len3 = this.mapHellArr.length;
        var len4 = this.mapFrightArr.length;

        for (var chapterId in Config.chapter)
        {
            if (chapterId > 50010 && chapterId < 51000) {
                for(var i = 0; i < len1; i++) {
                    if(chapterId == this.mapCommonArr[i].chapter_id) {
                        this.mapAllCommonArr[i].status = this.ALREADY_STATUS;
                        this.mapAllCommonArr[i].star = this.mapCommonArr[i].star;
                    }
                }
            } else if(chapterId < 52000 && chapterId >= 51000) {
                for(var i = 0; i < len2; i++) {
                    if(chapterId == this.mapEliteArr[i].chapter_id) {
                        this.mapAllEliteArr[i].status = this.ALREADY_STATUS;
                        this.mapAllEliteArr[i].star = this.mapEliteArr[i].star;
                    }
                }
            } else if(chapterId >= 52000 && chapterId < 53000) {
                for(var i = 0; i < len3; i++) {
                    if(chapterId == this.mapHellArr[i].chapter_id) {
                        this.mapAllHellArr[i].status = this.ALREADY_STATUS;
                        this.mapAllHellArr[i].star = this.mapHellArr[i].star;
                    }
                }
            } else if(chapterId >= 53000 && chapterId < 54000) {
                for(var i = 0; i < len4; i++) {
                    if(chapterId == this.mapFrightArr[i].chapter_id) {
                        this.mapAllFrightArr[i].status = this.ALREADY_STATUS;
                        this.mapAllFrightArr[i].star = this.mapFrightArr[i].star;
                    }
                }
            }
            else if (this.mapSpecial[chapterId]) {
                if (! this.mapAllSpecial[chapterId]) {
                    var item = new Chapter(Config.chapter[chapterId]);
                    item.star = this.mapSpecial[chapterId].star
                    this.mapAllSpecial[chapterId] = item
                } else
                {
                    this.mapAllSpecial[chapterId].star = this.mapSpecial[chapterId].star
                }
            }
        }

        if(len1 == this.mapAllCommonArr.length) {
            this.mapAllCommonArr[len1-1].status = this.ALLOPEN_STATUS;
            this.chapterNow = this.mapAllCommonArr[len1-1].id;
        } else{
            this.mapAllCommonArr[len1].status = this.STAY_STATUS;
            this.chapterNow = this.mapAllCommonArr[len1].id;
        }

        if(len2 == this.mapAllEliteArr.length) {
            this.mapAllEliteArr[len2-1].status = this.ALLOPEN_STATUS;
        } else {
            if(len1 <= len2)
                this.mapAllEliteArr[len2].status = this.DIFFICULT_STATUS;
            else
                this.mapAllEliteArr[len2].status = this.STAY_STATUS;
        }

        if(len3 == this.mapAllHellArr.length) {
            this.mapAllHellArr[len3-1].status = this.ALLOPEN_STATUS;
        } else {
            if(len2 <= len3)
                this.mapAllHellArr[len3].status = this.DIFFICULT_STATUS;
            else
                this.mapAllHellArr[len3].status = this.STAY_STATUS;
        }


        if(len4 == this.mapAllFrightArr.length) {
            this.mapAllFrightArr[len4-1].status = this.ALLOPEN_STATUS;
        } else {
            if(len3 <= len4)
                this.mapAllFrightArr[len4].status = this.DIFFICULT_STATUS;
            else
                this.mapAllFrightArr[len4].status = this.STAY_STATUS;
        }
    },

    onReset:function() {

        this.mapCommonArr = [];
        this.mapEliteArr = [];
        this.mapHellArr = [];
        this.mapFrightArr = [];
        this.mapSpecial = {};

        this.mapAllCommonArr = [];
        this.mapAllEliteArr = [];
        this.mapAllHellArr = [];
        this.mapAllSpecial = {};
        this.mapAllHellArr = [];

        MAINSCENE.currentViewStatus = null;
    }
});

Map.create = function () {
    var map = new Map();
    return map;
};

var gameMap = Map.create();
