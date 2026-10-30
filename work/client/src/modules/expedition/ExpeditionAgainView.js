/**
 * Created by chen36 on 2015/10/9.
 *
 * "忍界争霸-重新开始界面"
 */
var ExpeditionAgainView = BaseLayer.extend({

    _data : null,
    _index : null,

    ctor : function () {
        this._super();

        EventDispatcher.shared().addListener(SVRCMD.GetNinjaPassData, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetNinjaPassData);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            this._data = data.data;
            this._index = 0;
            this.init_bg();

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetNinjaPassData, []);
    },

    init_bg : function () {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, ExpeditionRes.crusade_again_bg, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        NumUnit.initLabelBlack(bg.x - 250, bg.y + 100, this, 26, LANSTR.ExpeditionMain_qingxuanzenandu);

        // 难度按钮
        var easy_btn = NumUnit.initButtonUI(ExpeditionRes.crusade_select_bg, ExpeditionRes.crusade_select_bg_down, function() {
            this._index = 1;
            this.toChooseResult();
        }, this);
        easy_btn.setPosition(bg.x - 220, bg.y - 20);
        this.addChild(easy_btn);


        var common_btn = NumUnit.initButtonUI(ExpeditionRes.crusade_select_bg, ExpeditionRes.crusade_select_bg_down, function() {
            this._index = 2;
            this.toChooseResult();
        }, this);
        common_btn.setPosition(bg.x, easy_btn.y);
        this.addChild(common_btn);


        var torment_btn = NumUnit.initButtonUI(ExpeditionRes.crusade_select_bg, ExpeditionRes.crusade_select_bg_down, function() {
            this._index = 3;
            this.toChooseResult();
        }, this);
        torment_btn.setPosition(bg.x + 220, easy_btn.y);
        this.addChild(torment_btn);


        NumUnit.initImage(easy_btn.x, easy_btn.y, ExpeditionRes.crusade_btn_rongyi, this);
        NumUnit.initImage(common_btn.x, common_btn.y, ExpeditionRes.crusade_btn_putong, this);
        NumUnit.initImage(torment_btn.x, torment_btn.y, ExpeditionRes.crusade_btn_zemo, this);
        NumUnit.initImage(easy_btn.x, easy_btn.y - 120, ExpeditionRes.crusade_difficult_1, this);
        NumUnit.initImage(common_btn.x, common_btn.y - 120, ExpeditionRes.crusade_difficult_2, this);
        NumUnit.initImage(torment_btn.x, torment_btn.y - 120, ExpeditionRes.crusade_difficult_3, this);
    },

    toChooseResult : function () {
        cc.log("选择难度");

        if(this._index == 2) {
            if(this._data["1"] == 0) {
                NumUnit.prompts(LANSTR.ExpeditionMain_weitongguanrongyi);
                return;
            }
        } else if(this._index == 3) {
            if(this._data["1"] == 0 || this._data["2"] == 0) {
                NumUnit.prompts(LANSTR.ExpeditionMain_weitongguanputong);
                return;
            }
        }

        this.onClose();
        EventDispatcher.shared().dispatchEvent(EventConst.againExpedition, [this._index]);
    }
});