/**
 * Created by chen36 on 2015/8/26.
 *
 * "觉醒界面"
 */
var AwakenView = BaseLayer.extend({

    //_target : null,
    _hero: null,
    _bg: null,
    _task_txt: null,
    _consume_txt: null,
    _goBtn: null,
    _completeTxt: null,
    _armlet: null,
    _equip: null,
    //_task : null,
    _markingImg: null,
    _current_task_id: null,
    _bOwnEquip: null,

    ctor: function(hero) {
        this._super();
        //this._target = target;
        this._hero = hero;
        this._bOwnEquip = false;

        this.init_bg();
        this.init_data();

        // 更新界面信息
        EventDispatcher.shared().addListener(EventConst.updateAwakenView, this.updateAwakenView, this);
    },

    init_bg: function() {
        this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.awaken_bg, this);
        NumUnit.initImage(this._bg.x, this._bg.y + this._bg.height / 2 - 60, resPlist.awaken_title, this);
        NumUnit.initBtnClose(this._bg.x + this._bg.width / 2 - 80, this._bg.y + this._bg.height / 2 - 30, this, this.onClose);

        // 觉醒说明
        NumUnit.initLabel(this._bg.x, this._bg.y + 120, this, 26, LANSTR.AwakenView_juexingshuoming, null, null, 680, 60);
        // 任务
        var task_txt0 = NumUnit.initLabel(this._bg.x - 180, this._bg.y + 50, this, 26, LANSTR.AwakenView_wanchengrenwu, null, null, null, null, 0);
        this._task_txt = NumUnit.initLabel(this._bg.x - 130, this._bg.y + 15, this, 26, "", null, null, null, null, 0);
        // 消耗说明
        this._consume_txt = NumUnit.initLabel(task_txt0.x, this._bg.y - 50, this, 26, LANSTR.AwakenView_xiaohaoshuoming, null, null, null, null, 0);

        // 已完成
        this._completeTxt = NumUnit.initLabel(this._bg.x + 280, this._task_txt.y + 15, this, 26, LANSTR.AwakenView_yiwancheng, cc.color.RED);
        this._completeTxt.setVisible(false);

        // 前往按钮
        this._goBtn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.goTask, this);
        this._goBtn.setPosition(this._bg.x + 280, this._task_txt.y + 15);
        NumUnit.initLabelWithStrParser(this._goBtn.width / 2, this._goBtn.height / 2, this._goBtn, LANSTR.AwakenView_qianwang, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);
        this._goBtn.setVisible(false);

        // 觉醒按钮
        var awaken_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toAwaken, this);
        awaken_btn.setPosition(this._bg.x, this._bg.y - this._bg.height / 2 + 130);
        NumUnit.initLabelWithStrParser(awaken_btn.width / 2, awaken_btn.height / 2, awaken_btn, LANSTR.AwakenView_awakenbtnTxt, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);

        var menu = cc.Menu.create(this._goBtn, awaken_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    init_data: function() {

        // 获取任务
        var task_arr = this._hero.config.awake_task_ids.split("/");
        var task_id = task_arr[task_arr.length - 1];
        var task = Config.task[task_id];
        if (!task)
            return;

        EventDispatcher.shared().addListener(SVRCMD.GetHeroAwakeTasks, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetHeroAwakeTasks);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var bgoBtn = false; // 是否显示前往按钮
            this._current_task_id = 0;
            for (var i in data.data)
            {
                if (data.data[i] == 0)
                {   // 0代表没有完成任务，1代表完成任务
                    bgoBtn = true;
                    this._current_task_id = i;
                    break;
                }
            }

            if (bgoBtn)
            {  // 如果没有完成过任务
                this._goBtn.setVisible(true);
            } else
            {
                this._completeTxt.setVisible(true);
            }

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetHeroAwakeTasks, [this._hero.config.id]);


        // 头像
        var img_head = NumUnit.initImage(this._bg.x - 250, this._bg.y, "#head_" + this._hero.config.icon + ".jpg", this);
        var img_quality = NumUnit.initImage(img_head.x, img_head.y, "#head_quality_" + this._hero.quality.quality + ".png", this);
        var icon_lv = NumUnit.initImage(img_head.x - img_head.width / 2 + 10, img_head.y - img_head.height / 2 + 10, UiRes.team_level, this);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, this._hero.level);
        icon_lv.scale = 0.8;

        this._task_txt.setString(task.name);

        // 臂章icon按钮
        this._equip = Config.equip[this._hero.config.awake_equip_id];
        if (!this._equip)
            return;
        var str_name = "#equip_" + this._equip.img_id + ".jpg";
        var iconBtn = new cc.MenuItemImage(str_name, str_name, this.equipComing, this);
        iconBtn.setPosition(this._consume_txt.x + this._consume_txt.getContentSize().width + 50, this._bg.y - 50);
        iconBtn.setScale(0.7);
        NumUnit.initImage(iconBtn.width / 2, iconBtn.height / 2, "#item_frame_" + this._equip.quality + ".png", iconBtn); // 品质边框

        var menu = cc.Menu.create(iconBtn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        // 是否已有臂章 对勾 标识
        this._markingImg = NumUnit.initImage(iconBtn.x + 30, iconBtn.y - 20, resPlist.awaken_making, this);
        this._markingImg.setVisible(false);

        // 判断是否有该臂章
        for (var i = 0; i < gamePlayer.equips.length; i++)
        {
            if (this._hero.config.awake_equip_id == gamePlayer.equips[i].config.id)
            {
                this._markingImg.setVisible(true);
                this._bOwnEquip = true;
            }
        }
    },

    goTask: function() {
        cc.log("前往任务界面");

        var task = Config.task[this._current_task_id];
        if (!task)
            return;
        var layer = new AwakenTaskView(this._hero, task.name);
        this.addChild(layer);
    },

    equipComing: function() {
        if (this._bOwnEquip)
            return;

        cc.log("装备合成界面");
        var layer = new AwakenEquipView(this._equip);
        this.addChild(layer);
    },

    toAwaken: function() {
        cc.log("觉醒");

        // 判断是否满足觉醒条件
        if (!this._bOwnEquip || this._goBtn.visible)
        {
            NumUnit.prompts(LANSTR.AwakenView_nojuexing);
            return;
        }

        if (this._hero.quality.quality == Hero.QUALITY_JUEXING - 1)
        {
            // 觉醒
            if (gamePlayer.findSoulNum(this._hero.id) < 200)
            {
                NumUnit.prompts(LANSTR.PartnerMain_awaken_quality_hun);
                return;
            }
        }

        EventDispatcher.shared().addListener(SVRCMD.UpgradeQuality, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeQuality);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            if (this._hero.link)
                this._hero = this._hero.link.getUnzipObj();
            else
                this._hero = this._hero.getUnzipObj();

            this.onClose();
            var target = cc.director.getRunningScene();
            var layer = new AwakenGetView(this._hero);
            target.addChild(layer, 3);

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UpgradeQuality, [this._hero.config.id]);
    },

    // 更新觉醒界面
    updateAwakenView: function() {
        this._bOwnEquip = false;

        // 判断是否有该臂章
        for (var i = 0; i < gamePlayer.equips.length; i++)
        {
            if (this._hero.config.awake_equip_id == gamePlayer.equips[i].config.id)
            {
                this._markingImg.setVisible(true);
                this._bOwnEquip = true;
            }
        }

        // 判断觉醒任务是否完成
        //EventDispatcher.shared().addListener(SVRCMD.GetHeroAwakeTasks, function(cmd, data) {
        //    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetHeroAwakeTasks);
        //    Loading.remove();
        //    var errorcode = pkgReader.getPkgError(data);
        //    if(errorcode) {
        //        return;
        //    }
        //
        //    var bgoBtn = false; // 是否显示前往按钮
        //    this._current_task_id = 0;
        //    for(var i in data.data) {
        //        if(data.data[i] == 0) {   // 0代表没有完成任务，1代表完成任务
        //            bgoBtn = true;
        //            this._current_task_id = i;
        //            break;
        //        }
        //    }
        //
        //    if(bgoBtn) {  // 如果没有完成过任务
        //        this._goBtn.setVisible(true);
        //    } else {
        //        this._completeTxt.setVisible(true);
        //    }
        //
        //}, this);
        //
        //Loading.add();
        //Netty.shared().sendPackage(SVRCMD.GetHeroAwakeTasks, [this._hero.config.id]);
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
