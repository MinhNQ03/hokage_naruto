/**
 * Created by Administrator on 2014/12/8.
 *
 * "挑战界面"
 */
var Cross3v3ChallengeView = BaseLayer.extend({

    _bg : null,
    _data : null,       // 挑战对手组
    _myDataInfo : null,
    _foeItem : null,
    _foeData : null,

    ctor : function(data, myDataInfo) {
        this._super();
        this._data = data;
        this._myDataInfo = myDataInfo;
        this._foeItem = [];
        this._foeData = [];

        for(var i in this._data) {
            this._foeData.push(this._data[i]);
        }
        // 排序
        this._foeData.sort(function(foe_1,foe_2) {
            if(foe_1.rank < foe_2.rank) {
                return -1;
            } else {
                return 1;
            }
        });

        this.init_bg();
    },

    init_bg : function () {
        var bg = this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, ShadowRes.opponent_bg, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        // 换一批
        var exchange_btn = new cc.MenuItemImage(UiRes.button_yellow_up, UiRes.button_yellow_down, this.toExchange, this);
        exchange_btn.setPosition(bg.x, bg.y - bg.height/2 + 60);
        NumUnit.initLabelYellow(exchange_btn.width/2, exchange_btn.height/2, exchange_btn, 24, LANSTR.ChallengeView_huanyipi);
        var menu_exchange = cc.Menu.create(exchange_btn);
        menu_exchange.setPosition(0,0);
        this.addChild(menu_exchange);

        this.updateFoeData();
    },

    // 换一批
    toExchange : function() {
        cc.log("换一批");
        EventDispatcher.shared().addListener(SVRCMD.CrossMatch3v3ArenaFighters, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossMatch3v3ArenaFighters);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            this._data = data.data;
            this._foeData = [];

            for(var i in this._data) {
                this._foeData.push(this._data[i]);
            }
            // 排序
            this._foeData.sort(function(foe_1,foe_2) {
                if(foe_1.rank < foe_2.rank) {
                    return -1;
                } else {
                    return 1;
                }
            });
            this.updateFoeData();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossMatch3v3ArenaFighters, []);
    },

    // 更新 敌方数据
    updateFoeData : function () {
        for(var i = 0; i < 3; i++) {
            if(this._foeItem[i]) {
                this._foeItem[i].removeFromParent();
                this._foeItem[i] = null;
            }
            if(this._foeData[i]) {
                this._foeItem[i] = new Cross3v3ChallengeItemRender(this._foeData[i], this._myDataInfo);
                this._foeItem[i].setPosition(this._bg.x - 240 + i*240, this._bg.y + 40);
                this.addChild(this._foeItem[i]);
            }
        }
    },

    onExit : function () {
        this._foeItem = null;
        this._foeData = null;
        this._super();
    }
})