
// 忍者道具合成

var PartnerNinjaToolUpgrade = BaseLayer.extend({
    ctor: function(data) {
        this.bgTouch = true
        this._super();
        this.initBg(data)
    },


    initBg: function(data) {

        this.data = data
        this.toolNum = this.getNinjaToolsNum();
        //var forgeData = Config.equip[data.equipData.id]

        var icon_id = this.data.equipData.img_id
        //icon_id = 40102

        var bg =NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height/2, resPlist.tool_aboard2, this);
        var tactic = NumUnit.initImage(110, bg.height -83, "#equip_" + icon_id + ".jpg", bg);
        NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + this.data.equipData.quality + ".png", tactic);
        tactic.scale = 0.7
        NumUnit.initLabel(tactic.x, tactic.y + 48, bg, 22, this.data.equipData.name,  cc.color(255, 255, 255, 255));


        NumUnit.initImage(bg.width/2, bg.height -83, "#levelup_up_big.png", bg);

        var targetItem = Config.ninja_tool[this.data.equipData.target_item]
        var tar_icon_id = targetItem.img_id
        tactic = NumUnit.initImage(530, bg.height -83, "#equip_" + tar_icon_id + ".jpg", bg);
        NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + targetItem.quality + ".png", tactic);
        tactic.scale = 0.7


        var startx = 170
        tactic = NumUnit.initImage(startx, bg.height -190, "#equip_" + icon_id + ".jpg", bg);
        NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + this.data.equipData.quality + ".png", tactic);
        tactic.scale = 0.65
        NumUnit.initLabel(tactic.x, tactic.y + 45, bg, 22, this.data.equipData.name,  cc.color(255, 255, 255, 255));
        // var str =  data.equipData.forge_amount + "/" + (this.toolNum -1)
        // NumUnit.initLabel(tactic.x, tactic.y - 50, bg, 22, str,  cc.color(255, 255, 255, 255));

        var color = (this.toolNum -1) >= data.equipData.forge_amount ? cc.color.WHITE : cc.color.RED;
        NumUnit.initLabelTwoColor(tactic.x-3, tactic.y - 50, bg, 22, (this.toolNum), color, "/"+(data.equipData.forge_amount+1), cc.color.WHITE, 0.5, 0.5);

        startx += 100

        //data.equipData.forge_item = "10140,10;10250,15;10420,20"

        if(data.equipData.forge_item != "0") // 合成需要消耗额外的道具
        {
            var itemList = data.equipData.forge_item.split(";")

            var count = itemList.length;

            for(var i = 0; i < itemList.length; i++)
            {
                var arr = itemList[i].split(",")
                var item  = Config.item[arr[0]]
                var itemImage = NumUnit.initImage(startx, tactic.y, "#item_" + item.icon_id+ ".jpg", bg);
                NumUnit.initImage(itemImage.width/2, itemImage.height/2,  "#item_frame_" + item.quality + ".png", itemImage);
                itemImage.setScale(0.65)
                var owned = gamePlayer.findItemNum(Number(arr[0]));
                NumUnit.initLabel(itemImage.x, itemImage.y - 50, bg, 24, owned + "/" + arr[1], owned >= Number(arr[1]) ? cc.color.WHITE : cc.color.RED);
                startx += 100
            }
            
        }


        var img_gold = NumUnit.initImage(bg.width/2-150, tactic.y - 90, UiRes.icon_gold, bg);
        img_gold.setScale(0.5)
        NumUnit.initLabel(img_gold.x+20, img_gold.y, bg, 22, data.equipData.forge_coin,  cc.color(255, 255, 255, 255), null, null, null, 0);


        var img_gem = NumUnit.initImage(bg.width/2+75, tactic.y - 90, UiRes.icon_money, bg);
        img_gem.setScale(0.5)
        NumUnit.initLabel(img_gem.x+20, img_gem.y, bg, 22, data.equipData.forge_stone,  cc.color(255, 255, 255, 255), null, null, null, 0);

        var upgrde = NumUnit.initButtonUI(resPlist.btn_yijian_2, resPlist.btn_yijian_1, this.onUpdateGrade, this);
        upgrde.setPosition(bg.width/2, 60);
        bg.addChild(upgrde, 0);
        NumUnit.initLabelBlack(upgrde.width/2, upgrde.height/2, upgrde, 22, LANSTR.SchoolView_hecheng);
    },

    getNinjaToolsNum : function(){
        var data = gamePlayer.getNinjiaTools();
        var num = 0;
        for(var i = 0; i < data.length; i++)
        {
            var tool = data[i];
            if(tool.equipData.forge_id == this.data.equipData.forge_id)
            {
                num += tool.amount
            }
        }

        return num
    },

    getNinjaTools : function(){
        var data = gamePlayer.getNinjiaTools();
        var tools = [];
        var needNum = this.data.equipData.forge_amount
        var itemList = ""
        var count = 0
        for(var i = 0; i < data.length; i++)
        {
            var tool = data[i];
            if(tool.equipData.forge_id == this.data.equipData.forge_id)
            {
                for(var j = 0; j < tool.amount; j++)
                {
                    if(count != 0)
                    {
                        itemList += "," + tool.id
                    }
                    else
                    {
                        itemList = "" + tool.id
                    }
                    count++

                    if(count >= needNum)
                    {
                        break;
                    }
                }

                if(count >= needNum)
                {
                    break;
                }
            }
        }

        return itemList
    },


    onUpdateGrade: function()
    {
        if(this.toolNum < this.data.equipData.forge_amount+1)
        {
            NumUnit.prompts(LANSTR.error_68000)
            return
        }

        var itemlist = this.getNinjaTools();

        EventDispatcher.shared().addListener(SVRCMD.UpgradeNinjaTool, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeNinjaTool);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }

            var layer = new PartnerNinjaToolPopup(data.data.items)
            var target = cc.director.getRunningScene();
            target.addChild(layer, 200)

            EventDispatcher.shared().dispatchEvent(EventConst.updateNinjaTool);
            this.onClose()
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UpgradeNinjaTool, [this.data.equipData.id, itemlist]);
    }

});
