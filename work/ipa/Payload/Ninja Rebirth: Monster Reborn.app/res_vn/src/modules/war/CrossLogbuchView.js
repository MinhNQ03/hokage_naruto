/**
 * Created by Administrator on 2014/10/17.
 *
 * "战况"界面
 */
var CrossLogbuchView = BaseLayer.extend({

    _bg : null,
    _select : 0,
    tabName : [],
    _defend_arr : [],        // 防守战况列表
    _attack_arr : [],        // 攻击战况列表
    _defendLayer : null,        // 防守战况界面
    _attackLayer : null,        // 进攻战况界面
    _sprite_select : null,
    _sprite_select_txt:null,

    ctor : function(myGroupId, history_arr) {
        this._super();
//        this.bgTouch = true;

        this._attack_arr = [];
        this._defend_arr = [];
        for(var i = 0; i < history_arr.length; i++)
        {
            if(myGroupId == history_arr[i].atk_group_id) {
                this._attack_arr.push(history_arr[i]);
            } else {
                this._defend_arr.push(history_arr[i]);
            }
        }

        this.tabName.push(LANSTR.LogbuchView_tabName01);
        this.tabName.push(LANSTR.LogbuchView_tabName02);
        this.init_bg();
    },

    init_bg : function() {
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 30, UnionRes.war_floor, this);
        NumUnit.initBtnClose(this._bg.x + this._bg.width / 2 - 10, this._bg.y + this._bg.height / 2 - 10, this, this.onClose);

        // 页签
        var tablt_select = cc.Menu.create();
        for(var i = 0; i < 2; i++)
        {
            var btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onTableSelect, this);
            btn.x = this._bg.x - 100 + 200 * i;
            btn.y = this._bg.y + this._bg.height/2 - 80;
            btn.tag = WarConst.TAB_ATTACK + i;
            NumUnit.initLabelYellow(btn.width/2, btn.height/2, btn, Cache.languageConfig.LogbuchView_labelSize, this.tabName[i]);
            tablt_select.addChild(btn);
        }
        tablt_select.setPosition(0, 0);
        this.addChild(tablt_select);

        // 选中
        this._sprite_select = NumUnit.initImage(this._bg.x - 100 + 200 * this._select, this._bg.y + this._bg.height/2 - 80, UiRes.button_middle_choose, this);
        this._sprite_select_txt = NumUnit.initLabelYellow(this._sprite_select.width/2, this._sprite_select.height/2, this._sprite_select, Cache.languageConfig.LogbuchView_labelSize, this.tabName[this._select]);

        this.init_data();
        this.onShowLayer();
    },

    // 选择页签
    onTableSelect : function (btn) {
        if(this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.onShowLayer();
        this._sprite_select.x = this._bg.x - 100 + 200 * this._select;
        this._sprite_select_txt.setString(this.tabName[this._select]);
    },

    init_data : function() {
        this._attackLayer = new CrossLogbuchAttackView(this._attack_arr);
        this.addChild(this._attackLayer);
        this._defendLayer = new CrossLogbuchAttackView(this._defend_arr);
        this.addChild(this._defendLayer);
    },

    onShowLayer : function() {
        if(this._select == WarConst.TAB_ATTACK) {
            this._attackLayer.setVisible(true);
            this._defendLayer.setVisible(false);
        } else {
            this._attackLayer.setVisible(false);
            this._defendLayer.setVisible(true);
        }
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._attack_arr = [];
        this._defend_arr = [];
        this._super();
    }
});