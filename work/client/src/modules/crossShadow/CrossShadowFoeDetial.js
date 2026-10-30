/**
 * Created by Administrator on 2014/12/9.
 *
 * "英雄榜每个item弹窗界面"
 */
var CrossShadowFoeDetial = BaseLayer.extend({

    _bg : null,

    ctor : function(obj, data){
        this._super();
        this.bgTouch = true;

        var sprite = NumUnit.initScale9Sprite(0,0, 560, 500, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        var img_head = NumUnit.initImageTwo(110, bg.height - 60,gamePlayer.getIcon(data.icon), gamePlayer.getFrame(data.icon), bg);
        img_head.scaleX = img_head.scaleY = 0.6;
        var level_floor = NumUnit.initImage(img_head.x + 80, img_head.y, UiRes.team_level, bg);
        NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, data.player_lv);
        level_floor.scaleX = level_floor.scaleY = 0.9;
        var name = data.player_name;
        if(name.length <= 0)
            name = LANSTR.nonameteam;
        NumUnit.initLabel(img_head.x + 120, img_head.y, bg, 24, name, null,null,0,0,0);

        var txt_rank = NumUnit.initLabel(70, bg.height - 130, bg, 24, LANSTR.ShadowFoeDetial_shangcijiesuanrank, gameColor.orange, null, 0,0,0);
        var txt_win_count = NumUnit.initLabel(txt_rank.x, txt_rank.y - 35, bg, 24, LANSTR.PkFoeDetial_win, gameColor.orange, null, 0,0,0);

        var num_rank = NumUnit.initLabel(260, txt_rank.y, bg, 30, data.rank, null, null, 0,0,0);
        var num_win_count = NumUnit.initLabel(num_rank.x, txt_win_count.y, bg, 24, obj.win_count, null, null, 0,0,0);


        this._teamNum = obj.team_num

        var scroll_W = this._bg.width - 20
        var itemH = 90
        var scroll_H = this._bg.height - 200;
        var tabgap = 3

        var all_itemH = (itemH + tabgap) * this._teamNum - tabgap  // 全部 items 的总高度

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0.5, 0))
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_itemH));
        scrollView.setPosition(this._bg.width/2, 10);
        this._bg.addChild(scrollView);

        var x = 0
        var posy = all_itemH  - itemH / 2
        for(var n = 0; n < this._teamNum; n++)
        {
            var item = this.createOneItem(n, obj, data.rank);
            item.x = x
            item.y = posy 
            posy = posy - tabgap - itemH
            scrollView.addChild(item)
        }

    },

    createOneItem : function(index, data, rank)
    {
        var node = cc.Node.create();
        node.setContentSize(cc.size(this._bg.width - 20, 90))
        var posy = 0
        var image = "tean_" + (index+1)
        NumUnit.initImage(50, posy, ShadowRes[image], node);

        var rankShowList = [1, 50, 500, 600, 700, 800, 900]

        var showTeam = this._teamNum == 7 ? 2 : 1

        var def_heros = null;
        if(data["def_heros_" + (index+1)].length > 0) {
            def_heros = JSON.parse(data["def_heros_" + (index + 1)]);
        }
        if(index + 1 > showTeam) 
        {
            for(var i = 0; i < 5; i++) {
                NumUnit.initImage(130+90*i, posy, ShadowRes.unknown, node);
            }
        } else {
            if(def_heros) {
                for (var i = 0; i < def_heros.length; i++) {
                    var icon_id = Hero.getIconByHeroIdNQuality(def_heros[i].hero_id, def_heros[i].quality);
                    var headImg = NumUnit.initImageTwo(130 + 90*i, posy, "#head_" + icon_id + ".jpg", "#head_quality_" + def_heros[i].quality + ".png", node, 0, 0.5, 0.5);
                    headImg.setScale(0.75);
                    var floor = NumUnit.initImage(20, 20, UiRes.team_level, headImg);
                    NumUnit.initLabel(floor.width/2, floor.height/2, floor, 24, def_heros[i].lv);


                    var hero = def_heros[i]
                    if(hero.bagate_level && hero.bagate_level> 0){
                        NumUnit.initImage(headImg.width-15, headImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), headImg);
                    }
                    else{
                        NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
                    }
                }
            }
        }

        return node

    },

    onShowheadItem : function (def_heros, i, yy) {

        var icon_id = Hero.getIconByHeroIdNQuality(def_heros[i].hero_id, def_heros[i].quality);
        var headImg = NumUnit.initImageTwo(130 + 90*i, this._bg.y - yy, "#head_" + icon_id + ".jpg", "#head_quality_" + def_heros[i].quality + ".png", this._bg, 0,0.5,0.5);
        headImg.setScale(0.75);
        var floor = NumUnit.initImage(20, 20, UiRes.team_level, headImg);
        NumUnit.initLabel(floor.width/2, floor.height/2, floor, 24, def_heros[i].lv);
        //NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[def_heros[i].beast], null, null,0,0,1,1);
        var hero = def_heros[i]
        if(hero.bagate_level && hero.bagate_level> 0){
            NumUnit.initImage(headImg.width-15, headImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), headImg);
        }
        else{
            NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
        }
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});