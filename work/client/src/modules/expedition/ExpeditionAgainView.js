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

    // Thông báo khi bấm vào độ khó chưa mở. Độ khó 4/5 viết thẳng trong JS vì file ngôn ngữ
    // không đi qua được cập nhật nóng.
    LOCK_TXT_4 : "Bạn chỉ có thể chọn thử thách độ khó 'Địa Ngục' sau khi vượt qua độ khó 'Tra tấn' một lần.",
    LOCK_TXT_5 : "Bạn chỉ có thể chọn thử thách độ khó 'Ác Mộng' sau khi vượt qua độ khó 'Địa Ngục' một lần.",

    init_bg : function () {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, ExpeditionRes.crusade_again_bg, this);
        this._bg = bg;
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        NumUnit.initLabelBlack(bg.x - 250, bg.y + 100, this, 26, LANSTR.ExpeditionMain_qingxuanzenandu);

        // 5 độ khó trong cùng khung nền 722x410: nền nút rộng 197 nên phải thu nhỏ 0.6 và
        // giãn cách 130 mới không đè nhau (197*0.6 = 118 < 130).
        var BTN_SCALE = 0.6;
        var STEP = 130;
        var btn_art = [ExpeditionRes.crusade_btn_rongyi, ExpeditionRes.crusade_btn_putong,
            ExpeditionRes.crusade_btn_zemo, ExpeditionRes.crusade_btn_zemo, ExpeditionRes.crusade_btn_zemo];
        var btn_icon = [ExpeditionRes.crusade_difficult_1, ExpeditionRes.crusade_difficult_2,
            ExpeditionRes.crusade_difficult_3, ExpeditionRes.crusade_difficult_3, ExpeditionRes.crusade_difficult_3];
        var btn_txt = [null, null, null, "Địa Ngục", "Ác Mộng"];
        this._btns = [];

        for (var i = 0; i < 5; i++)
        {
            var btn = NumUnit.initButtonUI(ExpeditionRes.crusade_select_bg, ExpeditionRes.crusade_select_bg_down,
                this.chooseDifficult, this);
            btn.tab = i + 1;
            btn.setPosition(bg.x + (i - 2) * STEP, bg.y - 20);
            btn.setScale(BTN_SCALE);
            this.addChild(btn);
            this._btns.push(btn);

            var art = NumUnit.initImage(btn.x, btn.y, btn_art[i], this);
            art.setScale(BTN_SCALE);
            // i >= 3 (Địa Ngục/Ác Mộng): không dùng btn_icon[i] (đó là chữ "Khó" của Tra tấn), thay bằng chữ tên đúng vị trí icon.
            var icon = null;
            if (i < 3)
            {
                icon = NumUnit.initImage(btn.x, btn.y - 120 * BTN_SCALE, btn_icon[i], this);
                icon.setScale(BTN_SCALE);
            }
            if (i == 3)
            {
                // Địa Ngục: đỏ đậm
                art.setColor(cc.color(170, 20, 20));
            }
            else if (i == 4)
            {
                // Ác Mộng: tím
                art.setColor(cc.color(140, 40, 190));
            }

            if (btn_txt[i])
            {
                var name_color = (i == 3) ? cc.color(230, 60, 60) : cc.color(190, 90, 240);
                var name_txt = cc.LabelTTF.create(btn_txt[i], font.font_name, 22);
                name_txt.setPosition(btn.x, btn.y - 120 * BTN_SCALE);
                name_txt.setColor(name_color);
                name_txt.enableStroke(cc.color.BLACK, 3);
                this.addChild(name_txt);
            }
        }
    },

    chooseDifficult : function (sender) {
        this._index = sender.tab;
        this.toChooseResult();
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
        } else if(this._index == 4) {
            // qua độ khó 3 một lần mới mở Địa Ngục
            if(!this._data["3"] || this._data["3"] == 0) {
                NumUnit.prompts(this.LOCK_TXT_4);
                return;
            }
        } else if(this._index == 5) {
            // qua độ khó 4 (Địa Ngục) một lần mới mở Ác Mộng
            if(!this._data["4"] || this._data["4"] == 0) {
                NumUnit.prompts(this.LOCK_TXT_5);
                return;
            }
        }

        this.onClose();
        EventDispatcher.shared().dispatchEvent(EventConst.againExpedition, [this._index]);
    }
});