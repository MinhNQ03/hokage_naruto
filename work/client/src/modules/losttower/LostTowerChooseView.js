/**
 * Created by chen36 on 2015/10/9.
 *
 * "失落之塔——主界面"
 */
var LostTowerChooseView = BaseLayer.extend({

    ctor : function (target) {
        this._target = target
        this._super();
    },

    initLayer : function () {
        this._super();
        this.init_bg();
    },

    init_bg : function () {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, LostTowerRes.tower_select, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);


        // 难度按钮
        var easy_btn = NumUnit.initButtonUI(LostTowerRes.losttower_select_bg, LostTowerRes.losttower_select_bg_down, function() {
            this._index = 1;
            this.toChooseResult();
        }, this);
        easy_btn.setPosition(bg.x - 220, bg.y - 20);
        this.addChild(easy_btn);


        var common_btn = NumUnit.initButtonUI(LostTowerRes.losttower_select_bg, LostTowerRes.losttower_select_bg_down, function() {
            this._index = 2;
            this.toChooseResult();
        }, this);
        common_btn.setPosition(bg.x, easy_btn.y);
        this.addChild(common_btn);


        var ext_btn = NumUnit.initButtonUI(LostTowerRes.losttower_select_bg, LostTowerRes.losttower_select_bg_down, function() {
            this._index = 3;
            this.toChooseResult();
        }, this);
        ext_btn.setPosition(bg.x+220, easy_btn.y);
        this.addChild(ext_btn);


        // var torment_btn = NumUnit.initButtonUI(LostTowerRes.losttower_select_bg, LostTowerRes.losttower_select_bg_down, function() {
        //     this._index = 3;
        //     this.toChooseResult();
        // }, this);
        // torment_btn.setPosition(bg.x + 220, easy_btn.y);
        // this.addChild(torment_btn);


        NumUnit.initImage(easy_btn.x, easy_btn.y, LostTowerRes.losttower_btn_rongyi, this);
        NumUnit.initImage(common_btn.x, common_btn.y, LostTowerRes.losttower_btn_zemo, this);
        NumUnit.initImage(ext_btn.x, ext_btn.y, LostTowerRes.losttower_btn_putong, this);
        //NumUnit.initImage(torment_btn.x, torment_btn.y, LostTowerRes.crusade_btn_zemo, this);
        // NumUnit.initImage(easy_btn.x, easy_btn.y - 120, LostTowerRes.crusade_difficult_1, this);
        // NumUnit.initImage(common_btn.x, common_btn.y - 120, LostTowerRes.crusade_difficult_2, this);
        //NumUnit.initImage(torment_btn.x, torment_btn.y - 120, LostTowerRes.crusade_difficult_3, this);
    },

    addRes : function() {
        this._super(res_losttower);
    },

    toChooseResult : function () {
        cc.log("选择难度");

        this.onClose();
        if(this._index == 3)
        {
            this.chooseExt()
        }
        else if(this._index == 2) {
            this.chooseWujin()
        } else
        {
            this.chooseCoommon()
        }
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

        var layer = new NoEndExChooseView(this._target);
        this._target.addChild(layer, tagMain.ABOARD_LAYER);

    }

});
