/**
 * Created by Administrator on 2014/7/3.
 */
ccui.Layout.extend = cc.Class.extend;

var TrainChooseItem = ccui.Layout.extend({

    _grey : null,
    _id : null,

    ctor : function (index, id) {
        this._super();

        this._id = id;
        this.init_bg(index);
    },

    init_bg : function (index) {

        var itemBg = NumUnit.initButtonUI(TrainRes.training_select_bg, TrainRes.training_select_bg_down, function() {
            cc.log("goView");
            this.toTrainFightGo();
        }, this);

        this.setSize(cc.size(itemBg.width, itemBg.height+80));
        itemBg.setPosition(itemBg.width/2, itemBg.height/2+40);
        this.addChild(itemBg);

        var imageName = "#training_select_icon0" + index +".png"
        // if(index > 6) imageName = "#training_select_icon06.png"

        var btnImg = NumUnit.initImage(itemBg.x, itemBg.y, imageName, this);
        var difficultyTxt = NumUnit.initLabel(itemBg.x, itemBg.y - 70, this, 24, "", cc.color.YELLOW);
        if(index == 1)
            difficultyTxt.setString(LANSTR.TrainChooseItem_d1);
        else if(index == 2)
            difficultyTxt.setString(LANSTR.TrainChooseItem_d2);
        else if(index == 3)
            difficultyTxt.setString(LANSTR.TrainChooseItem_d3);
        else if(index == 4)
            difficultyTxt.setString(LANSTR.TrainChooseItem_d4);
        else if(index == 5)
            difficultyTxt.setString(LANSTR.TrainChooseItem_d5);
        else if(index == 6)
            difficultyTxt.setString(LANSTR.TrainChooseItem_d6);
        else if(index == 7)
            difficultyTxt.setString(LANSTR.TrainChooseItem_d7);
        else if(index == 8)
            difficultyTxt.setString(LANSTR.TrainChooseItem_d8);
        else
            difficultyTxt.setString(LANSTR.TrainChooseItem_d9);

        // 判断等级
        var lv_limit = Config.chapter[this._id].lv_limit;
        if(gamePlayer.team_lv < lv_limit)
        {
            difficultyTxt.setString(LANSTR.TrainChooseItem_weikaiqi);

            if(cc.sys.isNative)
            {// 添加遮罩
                var grey = cc.shaderCache.getProgram('gray_shader');
                btnImg.setShaderProgram(grey);
            }
        }

        //var spImg = NumUnit.initImage(itemBg.x - 20, itemBg.y - 140, UiRes.icon_food, this);
        //var spNumTxt = NumUnit.initLabel(itemBg.x + 35, spImg.y - 5, this, 24, "6", cc.color.WHITE);
    },

    toTrainFightGo : function () {

        EventDispatcher.shared().dispatchEvent(EventConst.chooseTrainChapterId, [this._id]);
    }
});