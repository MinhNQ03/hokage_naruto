/**
 * Created by chen36 on 2015/8/28.
 *
 * "觉醒前往任务二次确认框"
 */
var AwakenTaskView = BaseLayer.extend({

    _hero : null,
    _taskName : null,

    ctor : function (hero, taskName) {
        this._super();

        this._hero = hero;
        this._taskName = taskName;

        this.init_bg();
    },

    init_bg : function () {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.awaken_task_bg, this);

        var sure_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.goTask, this);
        sure_btn.setPosition(bg.x - 80, bg.y - 50);
        NumUnit.initLabelWithStrParser(sure_btn.width/2, sure_btn.height/2, sure_btn, LANSTR.AwakenTaskView_sure, null,null,null,null,null,null,null,gameColor.btn_yellow,3);

        var cancel_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onClose, this);
        cancel_btn.setPosition(bg.x + 80, sure_btn.y);
        NumUnit.initLabelWithStrParser(cancel_btn.width/2, cancel_btn.height/2, cancel_btn, LANSTR.AwakenTaskView_cancel, null,null,null,null,null,null,null,gameColor.btn_yellow,3);

        var menu = cc.Menu.create(sure_btn, cancel_btn);
        menu.setPosition(0,0);
        this.addChild(menu);

        NumUnit.initLabelWithStrParser(bg.x, bg.y + 30, this, LANSTR.AwakenTaskView_shuoming, [this._taskName], null,null, 350, null);
    },

    goTask : function () {
        cc.log("打开任务界面");

        EventDispatcher.shared().addListener(SVRCMD.GenerateAwakeTask, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GenerateAwakeTask);
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                Loading.remove();
                return;
            }

            Netty.shared().sendPackage(SVRCMD.TaskInfo, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GenerateAwakeTask, [this._hero.config.id]);

        EventDispatcher.shared().addListener(SVRCMD.TaskInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.TaskInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            this.onClose();
            var target = cc.director.getRunningScene();
            var mission = new MissionView(data.data);
            target.addChild(mission, 3);
        }, this);
    }
});