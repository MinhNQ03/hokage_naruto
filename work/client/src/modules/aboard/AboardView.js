/**
 * Created by Administrator on 2014/5/28.
 */

var AboardView = BaseLayer.extend({

    _target : null,
    _bg : null,
    _btn_close : null,
    txt_name : null,
    txt_union_my : null,    // 所属公会
    txt_union_id : null,    // 公会ID
    btn_out : null,
    _group:null,            // 公会信息

    ctor:function(target) {
        this._super();

        this._target = target;
    },

    initLayer:function() {
        this._super();

        var bg = this._bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2, 670, 380, this, 4);
        this._btn_close = NumUnit.initBtnClose(bg.x + bg.width / 2 - 10, bg.y + bg.height / 2 - 10, this, this.onClose, 2);

        EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this._group = data.data;
            this.initTeam();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);
    },

    initTeam:function() {
        var bg = this._bg;

        // 若有公会
        if (this._group["playerGroup"]) {
            bg.width = 670;
            bg.height = 500;
            this._btn_close.y = bg.y + bg.height / 2 - 10;

            var line_2 = NumUnit.initImage(bg.width/2, 100, UiRes.normal_line, bg);
            line_2.scaleX = 3;
        }

        var line_1 = NumUnit.initImage(bg.width/2, bg.height - 280, UiRes.normal_line, bg);
        line_1.scaleX = 3;

        var img_head = NumUnit.initImage(120, bg.height - 70, gamePlayer.getIcon(), bg);
        img_head.scale = 0.75;
        var img_kuang = NumUnit.initImage(img_head.x, img_head.y, gamePlayer.getFrame(), bg);
        img_kuang.scale = 0.75;

        var name_floor = NumUnit.initImage(img_head.x + 200, img_head.y, UiRes.name_frame_normal, bg);
        name_floor.scaleX = 2;
        name_floor.scaleY = 2.5;
        var txt_name = NumUnit.initLabel(name_floor.x, name_floor.y, bg, Cache.languageConfig.Aboard_name, gamePlayer.team_name);
        if(gamePlayer.team_name == null || gamePlayer.team_name == "") {
            txt_name.setString(LANSTR.AboardView_txt_name);
        }

        var team_level = NumUnit.initLabel(230, bg.height - 150, bg, 26, LANSTR.AboardView_team_level, gameColor.team_gold, null, 0,0,0);
        var team_exp = NumUnit.initLabel(team_level.x, team_level.y - 35, bg, 26, LANSTR.AboardView_team_exp, gameColor.team_gold, null, 0,0,0);
        var team_max_level = NumUnit.initLabel(team_exp.x, team_exp.y - 35, bg, 26, LANSTR.AboardView_team_max_level, gameColor.team_gold, null, 0,0,0);
        // J86 #161: nhãn luôn là "ID: " — ID hiện cho người chơi là ID NHÂN VẬT (characters.id, đúng số
        // gamePlayer.id mà Login trả), không phải ID tài khoản. Câu gốc trong tệp ngôn ngữ là
        // "ID Tài khoản: " (có dấu hai chấm + khoảng trắng, cùng dạng "Cấp đội: " ở dòng trên); tệp ngôn
        // ngữ nằm trong gói nên câu này đổi ngay tại đây, chỉ bỏ chữ "Tài khoản" và GIỮ dấu câu.
        var player_id = NumUnit.initLabel(team_max_level.x, team_max_level.y - 35, bg, 26, "ID: ", gameColor.team_gold, null, 0,0,0);

        var txt_level = NumUnit.initLabel(team_level.x + team_level.getContentSize().width + 10, team_level.y, bg, 26, gamePlayer.team_lv, gameColor.team_white,null,0,0,0);
        var tt_exp = "-/-";
        var lvCfg = gamePlayer.levelCfg();
        if(lvCfg.upg_exp > 0 && Config.level[gamePlayer.team_lv + 1]) {
            tt_exp = gamePlayer.team_exp + "/" + lvCfg.upg_exp;
        }
        var txt_exp = NumUnit.initLabel(team_exp.x + team_exp.getContentSize().width + 10, team_exp.y, bg, 26, tt_exp, gameColor.team_white,null,0,0,0);

        var ninja_lv = gamePlayer.team_lv;
        if(gamePlayer.team_lv < ConfigGlobalVar.HERO_UPGRADE_LIMIT) // 团队10级以下，英雄可升至10级
            ninja_lv = ConfigGlobalVar.HERO_UPGRADE_LIMIT;
        var txt_max_level = NumUnit.initLabel(team_max_level.x + team_max_level.getContentSize().width + 10, team_max_level.y, bg, 26, ninja_lv, gameColor.team_white,null,0,0,0);
        var txt_id = NumUnit.initLabel(player_id.x + player_id.getContentSize().width + 10, player_id.y, bg, 26, gamePlayer.id, gameColor.team_white,null,0,0,0);

        var btn_head = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.changeHead, this);
        btn_head.setPosition(img_head.x, img_head.y - 90);
        NumUnit.initLabelWithStrParser(btn_head.width/2, btn_head.height/2, btn_head, LANSTR.AboardView_chooseHead, null,null,null, null,null,null,null,gameColor.btn_yellow,3);

        var btn_frame = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.changeFrame, this);
        btn_frame.setPosition(img_head.x, img_head.y - 165);
        NumUnit.initLabelWithStrParser(btn_frame.width/2, btn_frame.height/2, btn_frame, LANSTR.AboardView_chooseFrame, null,null,null, null,null,null,null,gameColor.btn_yellow,3);

        var btn_name = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.changeName, this);
        btn_name.setPosition(bg.width - 130, img_head.y);
        NumUnit.initLabelWithStrParser(btn_name.width/2, btn_name.height/2, btn_name, LANSTR.AboardView_chooseName, null,null,null, null,null,null,null,gameColor.btn_yellow,3);

        this.btn_out = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onOutUnion, this);
        this.btn_out.setPosition(bg.width - 150, 160);
        NumUnit.initLabelWithStrParser(this.btn_out.width/2, this.btn_out.height/2, this.btn_out, LANSTR.AboardView_outUnion, null,null,null, null,null,null,null,gameColor.btn_yellow,3);

        // J86 #162: nhãn múi giờ lấy từ Cache.timezoneOffset (giây, server trả ở lệnh Time) chứ không
        // ghi cứng múi giờ Bắc Kinh — giờ bên cạnh tính bằng đúng offset đó. Cache dùng mặc định
        // 28800 khi chưa có offset, giữ y hệt để nhãn và giờ không lệch nhau.
        var tzOffset = Cache.timezoneOffset === null || Cache.timezoneOffset === undefined ? 28800 : Cache.timezoneOffset;
        var tzHours = tzOffset / 3600;
        NumUnit.initLabel(243, 48, bg, 18, "(GMT" + (tzHours >= 0 ? "+" : "") + tzHours + ")", gameColor.color11);
        this.time_str = NumUnit.initLabel(375, 47, bg, 26, NumUnit.getTimeDesc2(Cache.getServerTimeByZone()), gameColor.btn_yellow);

        // 若有公会
        if (!this._group["playerGroup"]) {
            this.btn_out.visible = false;
        }

        var btn_system = new cc.MenuItemImage(resPlist.sys_set, resPlist.sys_set, this.changeSystem, this);
        btn_system.setPosition(120, 50);

        var menu;

        //ios 需要添加一个用户中心的按钮
        if(Cache.isUseSdk && ((Cache.currentSdkName.indexOf("ios_") >= 0)
            && Cache.currentSdkName != "ios_hm" && Cache.currentSdkName != "ios_apple"
            )){
            var btn_player = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.playerPlace, this);
            btn_player.setPosition(bg.width - 115, 50);
            NumUnit.initLabelYellow(btn_player.width / 2, btn_player.height / 2, btn_player, 26, LANSTR.AboardView_playerPlace);
            menu = cc.Menu.create(btn_head, btn_name, btn_system, btn_frame, btn_player, this.btn_out);
        }else{
            menu = cc.Menu.create(btn_head, btn_name, btn_system, btn_frame, this.btn_out);
        }

        menu.setPosition(0,0);
        bg.addChild(menu);

        // 若有公会
        if (this._group["playerGroup"]) {
            this.txt_union_my = NumUnit.initLabelTwoColor(50, 180, bg, 26, LANSTR.AboardView_theUnion, gameColor.team_gold, this._group["group"]["name"], gameColor.team_white, 0, 0.5);
            this.txt_union_id = NumUnit.initLabelTwoColor(50, 140, bg, 26, LANSTR.AboardView_unionId, gameColor.team_gold, this._group["group"]["id"], gameColor.team_white, 0, 0.5);
        }

        // 换头像
        EventDispatcher.shared().addListener(SVRCMD.PlayerAttr, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            gamePlayer.updatePlayer(data.data);
            img_head.setSpriteFrame(gamePlayer.getIcon(null, true));
            img_kuang.setSpriteFrame(gamePlayer.getFrame(null, true));
        }, Delgate.delgate_AboardView);

        // 换队名
        EventDispatcher.shared().addListener(EventConst.updatePlayTeamName, function(cmd, data) {
            txt_name.setString(gamePlayer.team_name);
        }, Delgate.delgate_AboardView);

        this.schedule(this.update);
    },

    changeHead:function() {
        var head = new SelectHeadView();
        this.addChild(head, 3);
    },

    changeFrame:function() {
        var frame = new SelectFrameView();
        this.addChild(frame, 3);
    },

    changeName:function() {
        var layer = new CreateRoleView();
        this.addChild(layer, 3);
    },

    // 退公会
    onOutUnion:function() {
        var _this = this;
        var exitGroup = function() {
            EventDispatcher.shared().addListener(SVRCMD.ExitGroup, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.ExitGroup);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    return;
                }
                _this.txt_union_my[0].visible = _this.txt_union_my[1].visible = false;
                _this.txt_union_id[0].visible = _this.txt_union_id[1].visible = false;
                _this.btn_out.visible = false;
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.ExitGroup, [gamePlayer.id]);
        };
        if(this._group.playerGroup.role == UnionConst.GROUP_ROLE_BOSS) {
            NumUnit.confirm(LANSTR.AboardView_isDismissUnion, exitGroup);
        } else {
            NumUnit.confirm(LANSTR.AboardView_isOutUnion, exitGroup);
        }
    },

    // 系统设置
    changeSystem:function() {
        var layer = new SettingsView(this._target);
        this.addChild(layer, 3);
    },

    // 个人中心
    playerPlace:function() {
        SdkManager.instance().enterSDKPlatfrom();
    },

    update: function()
    {
        if(this.time_str)
            this.time_str.setString(NumUnit.getTimeDesc2(Cache.getServerTimeByZone()))

    },


    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_AboardView);
        this._super();
    }
});