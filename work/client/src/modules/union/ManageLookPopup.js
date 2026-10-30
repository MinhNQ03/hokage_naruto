/**
 * Created by Administrator on 2014/9/19.
 *
 * "查看"弹窗
 */
var ManageLookPopup = BaseLayer.extend({

    _type : null,
    _obj : null,    // 公会成员信息数据

    ctor : function(type, obj) {
        this._super();
        this.bgTouch = true;

        this._type = type;  // 1:会长查看长老 2.会长查看普通会员  3.长老查看普通会员
        this._obj = obj;
        this.init_bg();
    },

    init_bg : function() {

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 600, 320, this, 2);
//        var bg = NumUnit.initPopupBg(WINSIZE.width/2, WINSIZE.height/2, sprite, this);

        var icon = this._obj.icon;
        if(icon <= 10000)
            icon = 10010;
        var headImg = NumUnit.initImageTwo(bg.x - 150, bg.y + 80, gamePlayer.getIcon(icon), gamePlayer.getFrame(icon), this);
        headImg.setScale(0.6);

        var level_floor = NumUnit.initImage(headImg.x + 50, headImg.y, UiRes.team_level, this);
//        level_floor.setScale(0.8);
        var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._obj.team_lv);
        var name = NumUnit.initLabel(level_floor.x + 30, headImg.y, this, 22, this._obj.team_name, gameColor.gold, null, 0, 0, 0);

        var role = NumUnit.initLabel(bg.x + 150, headImg.y, this, 24, "", cc.color.YELLOW);
        if(this._obj.role == UnionConst.GROUP_ROLE_BOSS)
            role.setString(LANSTR.ManageLookPopup_huizhang);
        else if(this._obj.role == UnionConst.GROUP_ROLE_ELDERS)
            role.setString(LANSTR.ManageLookPopup_zhanglao);

        // 撤销长老按钮
        var relieve_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRelieveElders, this);
        relieve_btn.setPosition(bg.x - 150, bg.y - 20);
        NumUnit.initLabelYellow(relieve_btn.width/2, relieve_btn.height/2, relieve_btn, 30, LANSTR.ManageLookPopup_relieve);
        var menu_relieve = cc.Menu.create(relieve_btn);
        menu_relieve.setPosition(0, 0);
        this.addChild(menu_relieve);
        relieve_btn.setVisible(false);

        // 任命长老按钮
        var appoint_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toAppointElders, this);
        appoint_btn.setPosition(bg.x - 150, relieve_btn.y);
        NumUnit.initLabelYellow(appoint_btn.width/2, appoint_btn.height/2, appoint_btn, 30, LANSTR.ManageLookPopup_appoint);
        var menu_appoint = cc.Menu.create(appoint_btn);
        menu_appoint.setPosition(0, 0);
        this.addChild(menu_appoint);
        appoint_btn.setVisible(false);

        // 升为会长
        var CDR_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toAppointCDR, this);
        CDR_btn.setPosition(bg.x + 150, relieve_btn.y);
        NumUnit.initLabelYellow(CDR_btn.width/2, CDR_btn.height/2, CDR_btn, 30, LANSTR.ManageLookPopup_CDR);
        var menu_CDR = cc.Menu.create(CDR_btn);
        menu_CDR.setPosition(0, 0);
        this.addChild(menu_CDR);
        CDR_btn.setVisible(false);

        // 设置暗部
        var setShade_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.setShade, this);
        setShade_btn.setPosition(relieve_btn.x, relieve_btn.y - 80);
        NumUnit.initLabelYellow(setShade_btn.width/2, setShade_btn.height/2, setShade_btn, 30, LANSTR.ManageLookPopup_setshade);
        var menu_setshade = cc.Menu.create(setShade_btn);
        menu_setshade.setPosition(0, 0);
        this.addChild(menu_setshade);
        setShade_btn.setVisible(false);

        // 取消暗部
        var cancelShade_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.cancelShade, this);
        cancelShade_btn.setPosition(setShade_btn.x, setShade_btn.y);
        NumUnit.initLabelYellow(cancelShade_btn.width/2, cancelShade_btn.height/2, cancelShade_btn, 30, LANSTR.ManageLookPopup_cancelshade);
        var menu_cancelshade = cc.Menu.create(cancelShade_btn);
        menu_cancelshade.setPosition(0, 0);
        this.addChild(menu_cancelshade);
        cancelShade_btn.setVisible(false);

        // 踢掉按钮
        var kick_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.kickOutGroup, this);
        kick_btn.setPosition(CDR_btn.x, setShade_btn.y);
        NumUnit.initLabelYellow(kick_btn.width/2, kick_btn.height/2, kick_btn, 30, LANSTR.ManageLookPopup_kick);
        var menu_kick = cc.Menu.create(kick_btn);
        menu_kick.setPosition(0, 0);
        this.addChild(menu_kick);
        kick_btn.setVisible(false);

        if(this._type == 1)
        {
            relieve_btn.setVisible(true);
            CDR_btn.setVisible(true);
            kick_btn.setVisible(true);
        }
        else if(this._type == 2)
        {
            appoint_btn.setVisible(true);
            CDR_btn.setVisible(true);
            kick_btn.setVisible(true);

//            var CDR_down_img = cc.Sprite.create(UiRes.button_middle_up);
//            CDR_down_img.color = cc.color.GRAY;
//            CDR_btn.setSelectedImage(CDR_down_img);
//            var CDR_up_img = cc.Sprite.create(UiRes.button_middle_down);
//            CDR_up_img.color = cc.color.GRAY;
//            CDR_btn.setNormalImage(CDR_up_img);
//            NumUnit.initLabelYellow(CDR_btn.width/2, CDR_btn.height/2, CDR_btn, 30, LANSTR.ManageLookPopup_CDR, cc.color.BLACK);
        }
        else if(this._type == 3)
        {
            appoint_btn.setVisible(true);
            CDR_btn.setVisible(true);
            kick_btn.setVisible(true);

            var appoint_down_img = cc.Sprite.create(UiRes.button_middle_up);
            appoint_down_img.color = cc.color.GRAY;
            appoint_btn.setSelectedImage(appoint_down_img);
            var appoint_up_img = cc.Sprite.create(UiRes.button_middle_down);
            appoint_up_img.color = cc.color.GRAY;
            appoint_btn.setNormalImage(appoint_up_img);
            NumUnit.initLabelYellow(appoint_btn.width/2, appoint_btn.height/2, appoint_btn, 30, LANSTR.ManageLookPopup_appoint, cc.color.BLACK);

            var CDR_down_img = cc.Sprite.create(UiRes.button_middle_up);
            CDR_down_img.color = cc.color.GRAY;
            CDR_btn.setSelectedImage(CDR_down_img);
            var CDR_up_img = cc.Sprite.create(UiRes.button_middle_down);
            CDR_up_img.color = cc.color.GRAY;
            CDR_btn.setNormalImage(CDR_up_img);
            NumUnit.initLabelYellow(CDR_btn.width/2, CDR_btn.height/2, CDR_btn, 30, LANSTR.ManageLookPopup_CDR, cc.color.BLACK);
        }

        // 判断是否为暗部
        if(this._obj.role == UnionConst.GROUP_ROLE_DARK) {
            setShade_btn.setVisible(false);
            cancelShade_btn.setVisible(true);
        } else {
            setShade_btn.setVisible(true);
            cancelShade_btn.setVisible(false);
        }
    },

    toRelieveElders : function() {
        cc.log("解除长老");
        if(this._type == 3) {
            return;
        }
        EventDispatcher.shared().addListener(SVRCMD.SetGroupRole, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SetGroupRole);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            EventDispatcher.shared().dispatchEvent(EventConst.updateUnionMembers, [this._obj.player_id]);
            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SetGroupRole, [this._obj.player_id, UnionConst.GROUP_ROLE_NORMAL]);
    },

    toAppointElders : function() {
        cc.log("任命长老");
        if(this._type == 3) {
            return;
        }
        var _this = this;
        var appointEldersString = cc.formatStr(LANSTR.ManageLookPopup_issureshengzhanglao, this._obj.team_name);
        NumUnit.confirm(appointEldersString, function() {
            EventDispatcher.shared().addListener(SVRCMD.SetGroupRole, function (cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.SetGroupRole);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }
                EventDispatcher.shared().dispatchEvent(EventConst.updateUnionMembers, [_this._obj.player_id]);
                _this.onClose();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.SetGroupRole, [_this._obj.player_id, UnionConst.GROUP_ROLE_ELDERS]);
        });
    },

    toAppointCDR : function() {
        cc.log("升为会长");
        if(this._type == 3) {
            return;
        }
        if(this._type == 2) {
            NumUnit.prompts(LANSTR.ManageLookPopup_onlyzhuanrangzhanglao);
            return;
        }
        var _this = this;
        var appointCDRString = cc.formatStr(LANSTR.ManageLookPopup_issureshenghuizhang, this._obj.team_name);
        NumUnit.confirm(appointCDRString, function() {
            EventDispatcher.shared().addListener(SVRCMD.TransferBoss, function (cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.TransferBoss);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }
                EventDispatcher.shared().dispatchEvent(EventConst.updateUnionMembers, [_this._obj.player_id]);
                _this.onClose();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.TransferBoss, [_this._obj.player_id]);
        });
    },

    setShade : function() {
        cc.log("设置暗部");
        EventDispatcher.shared().addListener(SVRCMD.SetGroupRole, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SetGroupRole);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            EventDispatcher.shared().dispatchEvent(EventConst.updateUnionMembers, [this._obj.player_id]);
            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SetGroupRole, [this._obj.player_id, UnionConst.GROUP_ROLE_DARK]);
    },

    cancelShade : function() {
        cc.log("取消暗部");
        EventDispatcher.shared().addListener(SVRCMD.SetGroupRole, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SetGroupRole);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            EventDispatcher.shared().dispatchEvent(EventConst.updateUnionMembers, [this._obj.player_id]);
            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SetGroupRole, [this._obj.player_id, UnionConst.GROUP_ROLE_NORMAL]);
    },

    kickOutGroup : function() {
        cc.log("踢出公会");
        var _this = this;
        var kickOutGroupString = cc.formatStr(LANSTR.ManageLookPopup_issuretichu, this._obj.team_name);
        NumUnit.confirm(kickOutGroupString, function() {
            EventDispatcher.shared().addListener(SVRCMD.ExitGroup, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.ExitGroup);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode){
                    return;
                }
                EventDispatcher.shared().dispatchEvent(EventConst.updateUnionMembers, [_this._obj.player_id]);
                _this.onClose();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.ExitGroup, [_this._obj.player_id]);
        });
    }
});