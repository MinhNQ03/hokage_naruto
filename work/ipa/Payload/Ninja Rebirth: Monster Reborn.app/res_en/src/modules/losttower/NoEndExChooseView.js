/**
 * Created by chen36 on 2015/10/9.
 *
 * "无尽之塔扩展界面"
 */
var NoEndExChooseView = BaseLayer.extend({

    ctor : function (target) {
        this._target = target
        this._super();
    },

    initLayer : function () {
        this._super();
        this.init_bg();
    },

    init_bg : function () {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, LostTowerRes.tower_select2, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);


        var btn_1 = NumUnit.initButtonUI(UiRes.button_blue_up, UiRes.button_blue_down, function() {
            this._index = 1;
            this.toChooseResult();
        }, this);

        btn_1.setPosition(bg.x - 245, bg.y - 145);
        NumUnit.initLabelWithStrParser(btn_1.width/2, btn_1.height/2, btn_1, LANSTR.AwakenView_qianwang,null, null, null, null, null,null,null,gameColor.btn_blue, 3);
        this.addChild(btn_1);

        var btn_2 = NumUnit.initButtonUI(UiRes.button_blue_up, UiRes.button_blue_down, function() {
            this._index = 2;
            this.toChooseResult();
        }, this);

        btn_2.setPosition(btn_1.x + 160, btn_1.y);
        NumUnit.initLabelWithStrParser(btn_2.width/2, btn_2.height/2, btn_2, LANSTR.AwakenView_qianwang,null, null, null, null, null,null,null,gameColor.btn_blue, 3);
        this.addChild(btn_2);

        var btn_3 = NumUnit.initButtonUI(UiRes.button_blue_up, UiRes.button_blue_down, function() {
            this._index = 3;
            this.toChooseResult();
        }, this);

        btn_3.setPosition(btn_2.x + 165, btn_1.y);
        NumUnit.initLabelWithStrParser(btn_3.width/2, btn_3.height/2, btn_3, LANSTR.AwakenView_qianwang,null, null, null, null, null,null,null,gameColor.btn_blue, 3);
        this.addChild(btn_3);

        var btn_4 = NumUnit.initButtonUI(UiRes.button_blue_up, UiRes.button_blue_down, function() {
            this._index = 4;
            this.toChooseResult();
        }, this);

        btn_4.setPosition(btn_3.x + 160, btn_1.y);
        NumUnit.initLabelWithStrParser(btn_4.width/2, btn_4.height/2, btn_4, LANSTR.AwakenView_qianwang,null, null, null, null, null,null,null,gameColor.btn_blue, 3);
        this.addChild(btn_4);

        var titleY = 465;
        NumUnit.initLabel(btn_1.x, titleY, this, 22, LANSTR.NoEndTowerEX_Name1);
        NumUnit.initLabel(btn_2.x, titleY, this, 22, LANSTR.NoEndTowerEX_Name2);
        NumUnit.initLabel(btn_3.x, titleY, this, 22, LANSTR.NoEndTowerEX_Name3);
        NumUnit.initLabel(btn_4.x, titleY, this, 22, LANSTR.NoEndTowerEX_Name4);
    },

    addRes : function() {
        this._super(res_losttower);
    },

    toChooseResult : function () {
        cc.log("选择难度");
        var difficult = Chapter.DIFFICULT_NOENDTOWER_11;
        if(this._index == 4)
        {
            difficult = Chapter.DIFFICULT_NOENDTOWER_14;
        }
        else if (this._index == 3) {
            difficult = Chapter.DIFFICULT_NOENDTOWER_13;
        }
        else if (this._index == 2)
        {
            difficult = Chapter.DIFFICULT_NOENDTOWER_12;
        }

        Loading.add(LANSTR.Loading_txt, 0.1);
        EventDispatcher.shared().removeListener(SVRCMD.NoEndTowerInfo)
        Netty.shared().sendPackage(SVRCMD.NoEndTowerInfo, [difficult]);

        EventDispatcher.shared().addListener(SVRCMD.NoEndTowerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NoEndTowerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            var layer = new NOEndTowerView(data.data, difficult);
            this.addChild(layer, tagMain.ABOARD_LAYER);
        }, this._target);

        this.onClose();
    },

    // 普通
    chooseCoommon : function()
    {
        var curLayerData = null;
        EventDispatcher.shared().addListener(SVRCMD.PlayerTowerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerTowerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            curLayerData = data.data;
            if (data.data.tower.cur_layer > 1)
            {
                // 为了获取上一层宝箱是否开启过
                if (data.data.layer.has_pass == 1 && data.data.layer.layer == 35)
                    Netty.shared().sendPackage(SVRCMD.GetTowerLayer, [35]);
                else
                    Netty.shared().sendPackage(SVRCMD.GetTowerLayer, [(data.data.tower.cur_layer - 1)]);
            } else
            {
                Loading.remove();
                var layer = new LostTowerView(data.data, true, true, null);
                this.addChild(layer, tagMain.ABOARD_LAYER);
            }
        }, this._target);

        Loading.add(LANSTR.Loading_txt, 0.1);
        Netty.shared().sendPackage(SVRCMD.PlayerTowerInfo, []);

        EventDispatcher.shared().addListener(SVRCMD.GetTowerLayer, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetTowerLayer);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var isshow = false;  // 是否显示守关英雄
            var bopen = false;   // 是否已开启过宝箱
            if (data.data.layer.box_1_id == 0 || data.data.layer.box_2_id == 0
                || data.data.layer.box_3_id == 0 || data.data.layer.box_4_id == 0)
            {
                isshow = true;
                bopen = true;
            }

            if (curLayerData.layer.has_pass == 1)
            {
                isshow = false;
            }

            var layer = null;
            if (bopen)
            {
                layer = new LostTowerView(curLayerData, isshow, bopen, curLayerData.layer);
            } else
            {
                layer = new LostTowerView(curLayerData, isshow, bopen, data.data.layer);
            }
            this.addChild(layer, tagMain.ABOARD_LAYER);
        }, this._target);
    },

    // 无尽
    chooseWujin : function()
    {
        var difficult = Chapter.DIFFICULT_NOENDTOWER_10;

        Loading.add(LANSTR.Loading_txt, 0.1);
        EventDispatcher.shared().removeListener(SVRCMD.NoEndTowerInfo)
        Netty.shared().sendPackage(SVRCMD.NoEndTowerInfo, [difficult]);

        EventDispatcher.shared().addListener(SVRCMD.NoEndTowerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NoEndTowerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            var layer = new NOEndTowerView(data.data, difficult);
            this.addChild(layer, tagMain.ABOARD_LAYER);
        }, this._target);
    },

    chooseExt : function()
    {
        var difficult = Chapter.DIFFICULT_NOENDTOWER_14;

        Loading.add(LANSTR.Loading_txt, 0.1);
        EventDispatcher.shared().removeListener(SVRCMD.NoEndTowerInfo)
        Netty.shared().sendPackage(SVRCMD.NoEndTowerInfo, [difficult]);

        EventDispatcher.shared().addListener(SVRCMD.NoEndTowerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NoEndTowerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            var layer = new NOEndTowerView(data.data, difficult);
            this.addChild(layer, tagMain.ABOARD_LAYER);
        }, this._target);
    }

});
