/**
 * Created by chen36 on 2015/4/7.
 *
 * "忍者学院奖励"界面
 */
var SchoolRewardView = BaseLayer.extend({

    _obj : null,
    _index : null,
    _type : null,       // 1代表一键完成弹出的弹窗，2代表结算界面弹出的弹窗
    _bg : null,
    _item_bg : null,
    _school_arr : null,

    ctor : function(obj, index, type) {
        this._obj = obj;
        this._index = index;
        this._type = type;
        this._super();
    },

    addRes:function() {
        this._super(res_schoolreward);
    },

    initLayer : function() {
        this._super();

        this.init_bg();
        this.init_data();
    },

    init_bg : function () {
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 20, SchoolRewardRes.school_train_result_bg, this);

        // 确定按钮
        var finish_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toFinish, this);
        finish_btn.setPosition(this._bg.x, this._bg.y - this._bg.height/2 + 50);
        NumUnit.initLabelYellow(finish_btn.width/2, finish_btn.height/2, finish_btn, 24, LANSTR.confirm);
        var menu = cc.Menu.create(finish_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        var title_img = NumUnit.initImage(this._bg.x, this._bg.y + this._bg.height/2 - 40, SchoolRewardRes.trainResult_img, this);
        NumUnit.initImage(title_img.x - 190, title_img.y - 30, SchoolRes.getItem_img, this);

        this._item_bg = NumUnit.initScale9Sprite(this._bg.x, this._bg.y + 110, 520, 100, this, 16);
    },

    init_data : function () {
        if(!this._obj)  return;

        this._school_arr = [];
        var obj1 = {index : 1, school_id : this._obj.playerSchool.school_1, school_expire_time : -1};
        var obj2 = {index : 2, school_id : this._obj.playerSchool.school_2, school_expire_time : this._obj.playerSchool.school_2_expire_time};
        var obj3 = {index : 3, school_id : this._obj.playerSchool.school_3, school_expire_time : this._obj.playerSchool.school_3_expire_time};
        var obj4 = {index : 4, school_id : this._obj.playerSchool.school_4, school_expire_time : this._obj.playerSchool.school_4_expire_time};
        var obj5 = {index : 5, school_id : this._obj.playerSchool.school_5, school_expire_time : this._obj.playerSchool.school_5_expire_time};
        this._school_arr.push(obj1);
        if(this._obj.playerSchool.school_2 > 0)
            this._school_arr.push(obj2);
        if(this._obj.playerSchool.school_3 > 0)
            this._school_arr.push(obj3);
        if(this._obj.playerSchool.school_4 > 0)
            this._school_arr.push(obj4);
        if(this._obj.playerSchool.school_5 > 0)
            this._school_arr.push(obj5);

        // 判断是否出现新课程
        var len = this._school_arr.length - 1;
        if(this._school_arr[len].index > this._index) {
            var id = this._school_arr[len].school_id;
            var newTxt = NumUnit.initLabel(this._bg.x, this._item_bg.y - 70, this, 24, LANSTR.SchoolRewardView_newLesson);
            NumUnit.initLabel(newTxt.x, newTxt.y - 190, this, 24, Config.school[id].name);
            var bodyImg = NumUnit.initImage(newTxt.x, newTxt.y - 90, "#body_" + Config.school[id].icon + ".png", this);
            bodyImg.setScale(0.4);
        }

        if(!this._obj.items) return;
        // 掉落物品
        for(var i = 0; i < this._obj.items.length; i++)
        {
            var dropItem = new FightEndDropBoxItem(this._obj.items[i]);
            dropItem.x = this._item_bg.x - this._item_bg.width/2 + 60 + i * 90;
            dropItem.y = this._item_bg.y;
            dropItem.anchorX = 0;
            dropItem.anchorY = 0;
            dropItem.setScale(0.8);
            this.addChild(dropItem);
        }
    },

    toFinish : function () {
        if(this._type == 1) {
            EventDispatcher.shared().dispatchEvent(EventConst.updateSchoolLesson, []);
            this.onClose();
        } else {
            Loading.loadRes(res_main, function () {
                cc.director.runScene(new MainScene());
            });
        }
    },

    onExit : function() {
        if(this._item_bg)
            cc.eventManager.removeListeners(this._item_bg);
        this._super();
    }
});