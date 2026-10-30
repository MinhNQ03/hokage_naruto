/**
 * Created by Administrator on 2014/6/24.
 */

var UpgradeNeedView = BaseLayer.extend({

    _hero:null,
    scrollBg:null,

    ctor: function(hero) {
        this._super();
        this.bgTouch = true;
        this._hero = hero;

        var bg = this.bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.heroqulity_board, this);
        this.page_now = hero.quality.quality-1
        this.initPageView()
        this.pageView.scrollToPage(this.page_now);  // 只滚动页面
        this.updatePage();  // 更新页面
    },

    createOnePage: function(data){
        var layer = ccui.Layout.create();
        layer.setContentSize(this.bg.getContentSize())
        var bgWidth = this.bg.getContentSize().width 
        var bgHeight = this.bg.getContentSize().height

        var quality_name = NumUnit.initImage(bgWidth/2 - 80, bgHeight - 40, "#ninja_level_" + data.quality + ".png", layer);
        NumUnit.initImage(quality_name.x + 80, quality_name.y, UiRes.levelup_up_red, layer);
        NumUnit.initImage(quality_name.x + 160, quality_name.y, "#ninja_level_" +(data.quality+1) + ".png", layer);
        var quality = Config.heroQuality[data.quality][this._hero.id]

        // 装备
        for(var i = 1; i <= 6; i++)
        {
            var key = "equip_" + i
            var equip = quality[key]
            var config = Config.equip[equip]
            if(config)
            {
                var str_name = "#equip_" + config.img_id + ".jpg";
                var x = 60 + 60 * (i-1)
                var equipimage = NumUnit.initImage(x, bgHeight - 95, str_name, layer);
                equipimage.setScale(0.6)
            }

        }


        // 魂魄
        if(data.need_soul > 0)
        {
            var soul = gamePlayer.findSoul(this._hero.id);
            var img_head = NumUnit.initClippingImage(bgWidth/2 - 60, bgHeight- 170, "#head_" + this._hero.config.icon + ".jpg", "#bag_hun_iconlevel_" + soul.quality + ".png", UiRes.hun_mask, layer);
            img_head.setScale(0.8)
            NumUnit.initLabel(img_head.x + 60, img_head.y, layer, 28, gamePlayer.findSoulNum(this._hero.id) + "/" + data.need_soul, cc.color.BLACK, null, null, null, 0);
        }

        //尾兽
        if(data.need_fruit > 0)
        {
            var icon = NumUnit.initImage(bgWidth/2 - 60, bgHeight - 255, resPlist.tails_icon, layer);
            NumUnit.initLabel(icon.width/2, icon.height/2, icon, 22, LANSTR["Tails_Name_0" + data.need_fruit]);
            NumUnit.initLabel(icon.x + 60, icon.y, layer, 28, data.need_fruit + "-" + data.fruit_level, cc.color.BLACK, null, null, null, 0);
        }

        //需要道具
        var equip_arr = data.need_item.split(",");
        var needItem = data.need_item != "0"

        if (data.type == 1) //觉醒+1
        {
            equip_arr = []
            equip_arr.push(this._hero.config.awake_equip_id);
            needItem = true
        }
        else if(data.type == 2)//觉醒+1
        {
            equip_arr = this._hero.config.awake2_equip_ids.split(",");
            needItem = true
        }

        if (needItem && equip_arr != "")
        {
            var itemList = {}
            for (var j = 0; j < equip_arr.length; j++)
            {
                var key = equip_arr[j]
                if(!itemList[key])
                {
                    itemList[key] = 1
                }
                else
                {
                    itemList[key]++
                }
            }


            var x = 60
            for (var k in itemList)
            {
                var equip_id = k
                var equip = Config.equip[equip_id]
                if(equip)
                {
                    var numStr = gamePlayer.findEquipNum(equip_id) + "/" + itemList[k]
                    var equipimage = NumUnit.initImage(x, bgHeight/2 - 55, "#equip_" + equip.img_id + ".jpg", layer);
                    equipimage.setScale(0.7)
                    var qualityImage = NumUnit.initImage(x, equipimage.y, "#item_frame_" + equip.quality + ".png", layer);
                    qualityImage.setScale(0.7)
                    NumUnit.initLabel(equipimage.x, equipimage.y - 50, layer, 22, numStr, cc.color.BLACK);
                    x = x + 75
                }

            }
        }


        // 技能
        if(data.new_skill > 0)
        {
            var key = "skill_id_" + data.new_skill
            var skillId = Config.hero[this._hero.id][key]
            var skill = Config.skill[skillId]

            if(skill)
            {
                var skillFrame = NumUnit.initImage(110, 100, "#item_frame_3.png", layer);
                var skillImg = NumUnit.initImage(110, skillFrame.y, "#skill_" + skill.img_id + ".jpg", layer);
                NumUnit.initLabel(skillImg.x + 65, skillImg.y, layer, 28, skill.name, cc.color.BLACK, null, null, null, 0);
            }

        }

        return layer
    },

    initPageView: function()
    {
        this.pageView = ccui.PageView.create();
        this.pageView.setSize(this.bg.getContentSize());
        this.pageView.setPosition(0, 0);
        this.bg.addChild(this.pageView, 0);

        this._totalPage = 0
        for (var k in Config.hero_quality_up)
        {
            var data = Config.hero_quality_up[k]
            var canAwake = this._hero.config.can_awake == AWAKE_YES

            if(data.is_open == 1 && ((!canAwake && k < Hero.QUALITY_LIUDAO) || canAwake))
            {
                var page = this.createOnePage(data)
                this.pageView.addPage(page);
                this._totalPage ++ 
            }

        }

        this.pageView.addEventListener(this.pageViewEvent.bind(this));
        this.pageView.getInnerContainer().forceDoLayout()
        this.pageView.getInnerContainer().requestDoLayout()
        this.pageView.forceDoLayout()
        this.pageView.requestDoLayout()

        this.updatePage();
        this.pageView.scrollToPage(this.page_now);  // 只滚动页面
    },


    pageViewEvent: function(sender, type) {
        switch (type)
        {
            case ccui.PageView.EVENT_TURNING:
            case ccui.ScrollView.EVENT_AUTOSCROLL_ENDED:

                var pageView = sender;

                var page = pageView.getCurrentPageIndex();
                if (this.page_now != page)
                {     // 防止单击也触发
                    this.page_now = page;
                    this.updatePage();
                }
                break;
            default:
                break;
        }
    },

    updatePage: function() {
        // if (this.page_now == 0)
        // {
        //     this.leftBtn.visible = false;
        // } else
        // {
        //     this.leftBtn.visible = true;
        // }
        // if (this.page_now == this._map_grow.length - 1)
        // {
        //     this.rightBtn.visible = false;
        // } else
        // {
        //     this.rightBtn.visible = true;
        // }

        this.updatePageDot(this.page_now + 1);
    },

    // 更新地图下方页数显示（圆点）(参数为当前所在页数)
    updatePageDot: function(pageIndex) {
        if (this._pageDotView)
        {
            this._pageDotView.removeFromParent();
            this._pageDotView = null;
        }

        this._pageDotView = cc.Sprite.create();
        this._pageDotView.setPosition(this.bg.width/2 - this._totalPage * 11, 35);
        this.bg.addChild(this._pageDotView, 4);

        var n = this._totalPage; // 总页数
        var index = n - pageIndex;
        var width = n * 22; // 整体宽度
        var sp = 6;
        for (var i = 0; i < n; i++)
        {
            NumUnit.initImage(16 * (n - i - 1) + sp * (n - i - 1) + sp / 2 + 10, 0, UiFightRes.page_normal, this._pageDotView);
        }
        NumUnit.initImage(16 * (n - index - 1) + sp * (n - index - 1) + sp / 2 + 10, 0, UiFightRes.page_select, this._pageDotView);
    }



});