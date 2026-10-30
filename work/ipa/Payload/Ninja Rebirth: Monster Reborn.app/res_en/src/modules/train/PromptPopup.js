/**
 * Created by Administrator on 2014/7/4.
 *
 * "活动提示弹窗"
 */
var PromptPopup = BaseLayer.extend({

    _size : null,
    _status : null,
    _popupBg : null,

    ctor : function(status){
        this._super();

        this._size = cc.director.getWinSize();
        this._status = status;
        this.bgTouch = true;

        var sprite = NumUnit.initScale9Sprite(0,0, 400, 220, null, 2);
        var popupBg = this._popupBg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2 - 10, sprite, this);

        var name = NumUnit.initLabel(popupBg.width/2, popupBg.height - 35, popupBg, 28, "", cc.color.YELLOW);
        var txt = NumUnit.initLabel(20, 155, popupBg, 22, "", cc.color.WHITE, null, 360, 0, 0, 1);
        var reward = NumUnit.initLabel(20, 100, popupBg, 22, "", cc.color.WHITE, null, 360, 0, 0, 1);
        var suggest = NumUnit.initLabel(20, 170, popupBg, 22, "", cc.color.WHITE, null, 360, 0, 0, 1);


        switch (this._status)
        {
            case TrainConst.TRAIN_FOREST:   // 狩猎之森
                name.setString(LANSTR.PromptPopup_shoulie);
                reward.setString(LANSTR.PromptPopup_shouleireward);
                break;
            case TrainConst.TRAIN_RAIN:     // 雨之国
                name.setString(LANSTR.PromptPopup_rain);
                reward.setString(LANSTR.PromptPopup_rainreward);
                break;
            case TrainConst.TRIALS_WATERFALL:   // 真实瀑布
                popupBg.height = 270;
                name.setString(LANSTR.PromptPopup_pubu);
                name.y = popupBg.height - 35;
                suggest.setString(LANSTR.PromptPopup_pubujianyi);
                suggest.y = popupBg.height - 60;
                reward.setString(LANSTR.PromptPopup_pubureward);
                break;
            case TrainConst.TRIALS_PALACE:      // 蛤蟆神殿
                popupBg.height = 270;
                name.setString(LANSTR.PromptPopup_hama);
                name.y = popupBg.height - 35;
                suggest.setString(LANSTR.PromptPopup_hamajianyi);
                suggest.y = popupBg.height - 60;
                reward.setString(LANSTR.PromptPopup_hamareward);
                break;
            case TrainConst.TRIALS_WOMAN:       // 女忍者之道
                popupBg.height = 270;
                name.setString(LANSTR.PromptPopup_woman);
                name.y = popupBg.height - 35;
                suggest.setString(LANSTR.PromptPopup_womanjianyi);
                suggest.y = popupBg.height - 60;
                reward.setString(LANSTR.PromptPopup_womanreward);
                break;
            case TrainConst.BEAST_01:           // 一尾
                name.setString(LANSTR.PromptPopup_weishou01);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            case TrainConst.BEAST_02:           // 二尾
                name.setString(LANSTR.PromptPopup_weishou02);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            case TrainConst.BEAST_03:           // 三尾
                name.setString(LANSTR.PromptPopup_weishou03);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            case TrainConst.BEAST_04:           // 四尾
                name.setString(LANSTR.PromptPopup_weishou04);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            case TrainConst.BEAST_05:           // 五尾
                name.setString(LANSTR.PromptPopup_weishou05);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            case TrainConst.BEAST_06:           // 六尾
                name.setString(LANSTR.PromptPopup_weishou06);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            case TrainConst.BEAST_07:           // 七尾
                name.setString(LANSTR.PromptPopup_weishou07);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            case TrainConst.BEAST_08:           // 八尾
                name.setString(LANSTR.PromptPopup_weishou08);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            case TrainConst.BEAST_09:           // 九尾
                name.setString(LANSTR.PromptPopup_weishou09);
                reward.setString(LANSTR.PromptPopup_weishoureward);
                break;
            default :
                break;
        }

        txt.setString(this.getChapterOpeningDate(this._status + 1));
    },

    /**
     * 获取开启时间
     * @param chapterId
     * @returns {string}
     */
    getChapterOpeningDate: function (chapterId) {
        var chapterData = Config.chapter[chapterId];
        if(!chapterData) return "";
        var open_day = chapterData.open_weekday.split("/"); // 开放日
        var length = open_day.length;
        var str = LANSTR.PromptPopup_everyweek;
        for(var i = 0;i < length;i++){
            var char = NumUnit.numToWeek(open_day[i]);
            if((i+1)!= length){
                str += char + ", ";
            }else{
                str += char;
            }
        }
        str += LANSTR.PromptPopup_openingtime;
        return str;
    },

    onExit:function (){
        if(this._popupBg)
            cc.eventManager.removeListeners(this._popupBg);
        this._super();
    }
});
