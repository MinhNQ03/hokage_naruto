/**
 * Created by Administrator on 2014/9/18.
 */
ccui.Layout.extend = cc.Class.extend;

var LastOnlineItemRender = ccui.Layout.extend({

    _result : null,             // 个人公会信息数据
    _obj : null,                // 公会成员信息数据

    ctor : function(result, obj) {
        this._super();

        this._result = result;
        this._obj = obj;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initButtonUI(UnionRes.guild_panel_chang, UnionRes.guild_panel_chang, function() {
            this.toReach();
        }, this);
        bg.anchorX = bg.anchorY = 0.5;
        this.addChild(bg);

        var icon = this._obj.icon;
        if(icon <= 10000)
            icon = 10010;
        var headImg = NumUnit.initImageTwo(-bg.width/2 + 50, 0, gamePlayer.getIcon(icon), gamePlayer.getFrame(icon), this);
        headImg.setScale(0.45);

        var level_floor = NumUnit.initImage(headImg.x + 50, headImg.y, UiRes.team_level, this);
//        level_floor.setScale(0.8);
        var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._obj.team_lv);
        NumUnit.initImage(level_floor.x + 10, headImg.y, UnionRes.guild_text_di, this, 0, 0);
        var name = NumUnit.initLabel(level_floor.x + 30, headImg.y, this, Cache.languageConfig.LastOnlineItemRender_name, this._obj.team_name, gameColor.gold, null, 0, 0, 0);
        if(this._obj.team_name == "" || this._obj.team_name == null) {
            name.setString(LANSTR.nonameteam);
        }

        var role = NumUnit.initLabel(bg.x - 20, bg.y, this, Cache.languageConfig.LastOnlineItemRender_roleSize, "", cc.color.YELLOW);
        if(this._obj.role == UnionConst.GROUP_ROLE_BOSS)
            role.setString(LANSTR.LastOnlineItemRender_huizhang);
        else if(this._obj.role == UnionConst.GROUP_ROLE_ELDERS)
            role.setString(LANSTR.LastOnlineItemRender_zhanglao);
        else if(this._obj.role == UnionConst.GROUP_ROLE_DARK)
            role.setString(LANSTR.LastOnlineItemRender_anbu);

        var last_txt = NumUnit.initLabel(bg.x + 100, bg.y, this,Cache.languageConfig.LastOnlineItemRender_onlineSize, LANSTR.LastOnlineItemRender_lastonline, cc.color.BLACK);
        var time = NumUnit.initLabel(bg.x + 170, bg.y, this, Cache.languageConfig.LastOnlineItemRender_onlineSize, "", cc.color.RED, null, 0,0,0);

        var myData = new Date(Cache.getServerTime());
        var today = myData.getDay();
        var lastDate = new Date(this._obj.last_signin_time*1000);
        var last_day = lastDate.getDay();
        var month = lastDate.getMonth();
        var day = lastDate.getDate();
        var h = lastDate.getHours();
        var m = lastDate.getMinutes();

        var timeString = cc.formatStr(LANSTR.LastOnlineItemRender_yueri, (month+1), day, (h<=9?"0" + h:h) + ":" + (m<=9?"0" + m:m));
        time.setString(timeString);
    },

    toReach : function() {
        var type = 0;
        var target = cc.director.getRunningScene();
        // 当为会长时
        if(this._result.playerGroup.role == UnionConst.GROUP_ROLE_BOSS) {
            if(this._obj.role == UnionConst.GROUP_ROLE_ELDERS)       // 点击长老时
                type = 1;
            else if(this._obj.role == UnionConst.GROUP_ROLE_NORMAL || this._obj.role == UnionConst.GROUP_ROLE_DARK)  // 点击普通会员时
                type = 2;
        }
        // 当为长老时
        else if (this._result.playerGroup.role == UnionConst.GROUP_ROLE_ELDERS) {
            if(this._obj.role == UnionConst.GROUP_ROLE_NORMAL || this._obj.role == UnionConst.GROUP_ROLE_DARK)  // 点击普通会员时
                type = 3;
        }

        if(type == 0)
            return;
        var popup = new ManageLookPopup(type, this._obj);
        target.addChild(popup);
    }
});