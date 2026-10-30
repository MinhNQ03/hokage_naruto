/**
 * Created by Administrator on 2014/10/18.
 *
 * "查看我方玩家防守队伍"弹窗
 */
var MyPlayerPopup = BaseLayer.extend({

    ctor : function(obj) {
        this._super();

        var denfend_arr = JSON.parse(obj);

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 600, 150, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2, bg.y + bg.height/2, this, this.onClose);

        for(var i = 0; i < denfend_arr.length; i++)
        {
            var icon_id = Hero.getIconByHeroIdNQuality(denfend_arr[i].hero_id, denfend_arr[i].quality);
            var headImg = NumUnit.initImageTwo(bg.x - bg.width/2 + 80 + 90*i, bg.y, "#head_" + icon_id + ".jpg", "#head_quality_" + denfend_arr[i].quality + ".png", this);
            headImg.setScale(0.8);
            var level_floor = NumUnit.initImage(headImg.x - headImg.width/2 + 20, headImg.y - headImg.height/2 + 20, UiRes.team_level, this);
            var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, denfend_arr[i].lv);
        }
    }
});