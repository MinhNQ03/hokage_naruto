/**
 * Created by Administrator on 2014/7/21.
 */

var TeamLevelUpView = BaseLayer.extend({

    _bg : null,

    ctor:function(last_lv, last_sp) {
        this._super();
        this.bgTouch = true;

        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width/2, WINSIZE.height/2, UiRes.levelup_panel, this);
        this._effect_light = NumUnit.onEffectforever(bg, bg.width/2, bg.height, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose, 3);

        var title = NumUnit.initImage(bg.width/2, bg.height, UiRes.levelup_team, bg, 1);

        // 小队等级
        var floor_1 = NumUnit.initImage(bg.width/2, bg.height - 120, UiRes.levelup_textpanel, bg, 1);
        var txt_1 = NumUnit.initLabel(100, floor_1.y, bg, 30, LANSTR.TeamLevelUpView_level, gameColor.gold, 0,0,0,0);
        var num_old_1 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, txt_1.y, bg, 28, last_lv, null,null,0,0,0);
        var point_1 = NumUnit.initImage(num_old_1.x + num_old_1.getContentSize().width + 30, txt_1.y, UiRes.levelup_up_green, bg, 2);
        var num_1 = NumUnit.initLabel(point_1.x + 30, txt_1.y, bg, 28, gamePlayer.team_lv, null,null,0,0,0);
        txt_1.setLocalZOrder(2);
        num_old_1.setLocalZOrder(2);
        num_1.setLocalZOrder(2);

        // 当前体力
        var txt_2 = NumUnit.initLabel(txt_1.x, txt_1.y - 50, bg, 30, LANSTR.TeamLevelUpView_sp, gameColor.gold, 0,0,0,0);
        var num_old_2 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, txt_2.y, bg, 28, last_sp, null,null,0,0,0);
        var point_2 = NumUnit.initImage(num_old_2.x + num_old_2.getContentSize().width + 30, txt_2.y, UiRes.levelup_up_green, bg, 2);
        var num_2 = NumUnit.initLabel(point_2.x + 30, txt_2.y, bg, 28, gamePlayer.sp, null,null,0,0,0);
        txt_2.setLocalZOrder(2);
        num_old_2.setLocalZOrder(2);
        num_2.setLocalZOrder(2);

        // 体力上限
        var floor_3 = NumUnit.initImage(bg.width/2, txt_2.y - 50, UiRes.levelup_textpanel, bg, 1);
        var txt_3 = NumUnit.initLabel(txt_2.x, txt_2.y - 50, bg, 30, LANSTR.TeamLevelUpView_splimit, gameColor.gold, 0,0,0,0);
        var num_old_3 = NumUnit.initLabel(txt_3.x + txt_3.getContentSize().width, txt_3.y, bg, 28, Config.level[last_lv].init_sp, null,null,0,0,0);
        var point_3 = NumUnit.initImage(num_old_3.x + num_old_3.getContentSize().width + 30, txt_3.y, UiRes.levelup_up_green, bg, 2);
        var num_3 = NumUnit.initLabel(point_3.x + 30, txt_3.y, bg, 28, Config.level[gamePlayer.team_lv].init_sp, null,null,0,0,0);
        txt_3.setLocalZOrder(2);
        num_old_3.setLocalZOrder(2);
        num_3.setLocalZOrder(2);

        // 英雄等级上限
        var txt_4 = NumUnit.initLabel(txt_3.x, txt_3.y - 50, bg, 30, LANSTR.TeamLevelUpView_heromaxlevel, gameColor.gold, 0,0,0,0);
        var num_old_4 = NumUnit.initLabel(txt_4.x + txt_4.getContentSize().width, txt_4.y, bg, 28, last_lv, null,null,0,0,0);
        if(gamePlayer.team_lv <= parseInt(ConfigGlobalVar.HERO_UPGRADE_LIMIT))
            num_old_4.setString(ConfigGlobalVar.HERO_UPGRADE_LIMIT);
        var point_4 = NumUnit.initImage(num_old_4.x + num_old_4.getContentSize().width + 30, txt_4.y, UiRes.levelup_up_green, bg, 2);
        var num_4 = NumUnit.initLabel(point_4.x + 30, txt_4.y, bg, 28, gamePlayer.team_lv, null,null,0,0,0);
        if(gamePlayer.team_lv <= parseInt(ConfigGlobalVar.HERO_UPGRADE_LIMIT))
            num_4.setString(ConfigGlobalVar.HERO_UPGRADE_LIMIT);
        txt_4.setLocalZOrder(2);
        num_old_4.setLocalZOrder(2);
        num_4.setLocalZOrder(2);
    },

    onExit:function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        if(this._effect_light)
            juggler.remove(this._effect_light);
        EventDispatcher.shared().dispatchEvent(EventConst.TeamLvUp);
        this._super();
    }
});