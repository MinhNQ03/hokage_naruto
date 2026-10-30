/**
 * Created by Administrator on 2014/9/17.
 */

ccui.Layout.extend = cc.Class.extend;

var UnionMemberItemRender = ccui.Layout.extend({

    _obj : null,

    ctor : function(obj) {
        this._super();

        this._obj = obj;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(0,0, 580, 90, this, 5);

        var icon_id = this._obj.icon;
        if(icon_id == 0)
            icon_id = 10010;
        var headImg = NumUnit.initImageTwo(-bg.width/2 + 50, 0, gamePlayer.getIcon(icon_id), gamePlayer.getFrame(icon_id), this);
        headImg.setScale(0.45);

        var level_floor = NumUnit.initImage(headImg.x + 50, headImg.y, UiRes.team_level, this);
        var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._obj.team_lv);
        NumUnit.initImage(level_floor.x + 10, headImg.y, UnionRes.guild_text_di, this, 0, 0);
        var name = NumUnit.initLabel(level_floor.x + 30, headImg.y, this, 22, this._obj.team_name, gameColor.gold, null, 0, 0, 0);
        if(this._obj.team_name == "" || this._obj.team_name == null) {
            name.setString(LANSTR.nonameteam);
        }

        var role = NumUnit.initLabel(bg.x + 80, bg.y, this, 24, "", cc.color.YELLOW);
        if(this._obj.role == UnionConst.GROUP_ROLE_BOSS)
            role.setString(LANSTR.UnionMemberItemRender_huizhang);
        else if(this._obj.role == UnionConst.GROUP_ROLE_ELDERS)
            role.setString(LANSTR.UnionMemberItemRender_zhanglao);
        else if(this._obj.role == UnionConst.GROUP_ROLE_DARK)
            role.setString(LANSTR.UnionMemberItemRender_anbu);
        
        if(gamePlayer.team_lv + 3 <= this._obj.team_lv){
            // 膜拜按钮
            var worship_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.chooseWay, this);
            worship_btn.setPosition(bg.width/2 - 80, bg.y);
            this.addChild(worship_btn);
            NumUnit.initLabelYellow(bg.width/2 - 80, bg.y, this, 24, LANSTR.UnionMemberItemRender_worship);
        }
    },

    chooseWay : function() {
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            if(data.data.value >= 1) {
                NumUnit.prompts(LANSTR.UnionMemberItemRender_countyiyongwan);
                return;
            }

            var target = cc.director.getRunningScene();
            var worshipView = new WorshipChangeView(this._obj.player_id);
            target.addChild(worshipView);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["WORSHIP_COUNT"]);
    }
})