// 宝石合成

var PartnerGemCompound = BaseLayer.extend({
    ctor: function(data) {
        this.bgTouch = true
        this._super();
        this.initBg(data)
    },


    initBg: function(data) {

        this.data = data
        var forgeData = Config.equip[data.equipData.forge_id]

        var bg =NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height/2, resPlist.gem_board, this);
        var tactic = NumUnit.initImage(bg.width/2, bg.height -70, "#equip_" + forgeData.id + ".jpg", bg);
        NumUnit.initImage(tactic.width/2, tactic.height/2,  "#item_frame_" + forgeData.quality + ".png", tactic);
        tactic.scale = 0.8

        //NumUnit.initBtnClose(bg.width, bg.height - 10, bg, this.onClose, 4, this);
        NumUnit.initLabel(bg.width/2, tactic.y - 60, bg, 22, forgeData.name,  cc.color(0, 0, 0, 255));

        var str =  data.equipData.name+ " (" + data.equipData.forge_amount + "/" + Tactic.getGemByEquipId(data.equipData.id).length  +")"
        NumUnit.initLabel(bg.width/2, tactic.y - 90, bg, 22, cc.formatStr(LANSTR.GemCompoudNeed, str),  cc.color(0, 0, 0, 255));

        if(data.equipData.forge_item_id > 0) // 合成需要消耗额外的道具
        {
            var item  = Config.item[data.equipData.forge_item_id]
            var itemImage = NumUnit.initImage(bg.width/2- 40, tactic.y - 120, "#item_" + item.icon_id+ ".jpg", bg);
            NumUnit.initImage(itemImage.width/2, itemImage.height/2,  "#item_frame_" + item.quality + ".png", itemImage);
            itemImage.setScale(0.3)
            NumUnit.initLabel(bg.width/2- 15, tactic.y - 122, bg, 24, data.equipData.forge_item_amount,  cc.color(0, 0, 0, 255), null, null, null, 0);
        }
        else
        {
            var img_gold = NumUnit.initImage(bg.width/2- 50, tactic.y - 120, UiRes.icon_gold, bg);
            img_gold.setScale(0.5)
            NumUnit.initLabel(bg.width/2- 30, tactic.y - 120, bg, 22, data.equipData.forge_coin,  cc.color(0, 0, 0, 255), null, null, null, 0);
        }


        var upgrde = NumUnit.initButtonUI(resPlist.btn_yijian_2, resPlist.btn_yijian_1, this.onUpdateGrade, this);
        upgrde.setPosition(80, 60);
        bg.addChild(upgrde, 0);
        NumUnit.initLabelBlack(upgrde.width/2, upgrde.height/2, upgrde, 22, LANSTR.SchoolView_hecheng);

        var updateAll = NumUnit.initButtonUI(resPlist.btn_yijian_2, resPlist.btn_yijian_1, this.onUpdateGradeAll, this);
        updateAll.setPosition(280, 60);
        bg.addChild(updateAll, 0);
        NumUnit.initLabelBlack(updateAll.width/2, updateAll.height/2, updateAll, 20, LANSTR.CompoundAll);
    },


    onUpdateGrade: function()
    {
        this.onUpdateGem(0)

    },

    onUpdateGradeAll: function()
    {
        this.onUpdateGem(1)
    },

    onUpdateGem: function(type){
        if (this._gemPending) return;
        if(Tactic.getGemByEquipId(this.data.equipData.id).length < this.data.equipData.forge_amount)
        {
            NumUnit.prompts(LANSTR.error_44008)
            return
        }

        this._gemPending = true;
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeGem);
        EventDispatcher.shared().addListener(SVRCMD.UpgradeGem, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeGem);
            this._gemPending = false;
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }

            EventDispatcher.shared().dispatchEvent(EventConst.updateGem);
            this.onClose()
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UpgradeGem, [this.data.equipId, type]);

    }
});
