/**
 * Created by Administrator on 2014/9/18.
 *
 * "公会管理"界面
 */
var UnionManageView = BaseLayer.extend({

    _result : null,             // 个人公会信息数据
    _group_members : null,      // 公会成员数组信息数据
    _bg : null,

    ctor : function(result, group_members) {
        this._super();
        this.bgTouch = true;

        this._result = result;
        this._group_members = group_members;
        this.init_bg();
    },

    init_bg : function() {
        var sprite = NumUnit.initScale9Sprite(0,0, 400, 580, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        var apply_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toApply, this);
        apply_btn.setPosition(bg.x, bg.y + 240);
        NumUnit.initLabelWithStrParser(apply_btn.width/2, apply_btn.height/2, apply_btn,LANSTR.UnionManageView_apply,null,null,null,null,null,null,null,gameColor.btn_yellow,3);

        var manage_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toManage, this);
        manage_btn.setPosition(bg.x, bg.y + 160);
        NumUnit.initLabelWithStrParser(manage_btn.width/2, manage_btn.height/2, manage_btn,LANSTR.UnionManageView_manage,null,null,null,null,null,null,null,gameColor.btn_yellow,3);

        var alter_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toAlter, this);
        alter_btn.setPosition(bg.x, bg.y + 80);
        NumUnit.initLabelWithStrParser(alter_btn.width/2, alter_btn.height/2, alter_btn,LANSTR.UnionManageView_alter,null,null,null,null,null,null,null,gameColor.btn_yellow,3);

        var set_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toSetUnion, this);
        set_btn.setPosition(bg.x, bg.y + 0);
        NumUnit.initLabelWithStrParser(set_btn.width/2, set_btn.height/2, set_btn,LANSTR.UnionManageView_set,null,null,null,null,null,null,null,gameColor.btn_yellow,3);

        var inherit_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toInherit, this);
        inherit_btn.setPosition(bg.x, bg.y - 80);
        NumUnit.initLabelWithStrParser(inherit_btn.width/2, inherit_btn.height/2, inherit_btn, LANSTR.UnionManageView_inherit,null,null,null,null,null,null,null,gameColor.btn_yellow,3);

        var dissolve_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toDissolveUnion, this);
        dissolve_btn.setPosition(bg.x, bg.y - 160);
        NumUnit.initLabelWithStrParser(dissolve_btn.width/2, dissolve_btn.height/2, dissolve_btn,LANSTR.UnionManageView_dissolve,null,null,null,null,null,null,null,gameColor.btn_yellow,3);

        var growth_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function() { this.addChild(new GuildGrowthView(), 100); }, this);
        growth_btn.setPosition(bg.x, bg.y - 240);
        NumUnit.initLabelYellow(growth_btn.width / 2, growth_btn.height / 2, growth_btn, 22, 'Phát triển bang');
        var ordinary = this._result.playerGroup.role === UnionConst.GROUP_ROLE_NORMAL;
        [apply_btn, manage_btn, alter_btn, set_btn, inherit_btn, dissolve_btn].forEach(function(b) { b.setEnabled(!ordinary); });
        var menu = cc.Menu.create(apply_btn, manage_btn, alter_btn, set_btn, inherit_btn, dissolve_btn, growth_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    toApply : function() {
        cc.log("入会申请");
        EventDispatcher.shared().addListener(SVRCMD.GroupApplyLogList, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupApplyLogList);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            var applyView = new InitiationApplyView(data.data.logs);
            this.addChild(applyView);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GroupApplyLogList, [this._result.playerGroup.group_id]);
    },

    toManage : function() {
        cc.log("成员管理");

        EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                Loading.remove();
                return ;
            }
            this._result = data.data;
            Netty.shared().sendPackage(SVRCMD.GroupMembers, [this._result.playerGroup.group_id]);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);

        EventDispatcher.shared().addListener(SVRCMD.GroupMembers, function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupMembers);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            this._group_members = data.data.members;
            // 对公会成员排序
            this._group_members.sort(function(a, b) {
                if(a.role < b.role)
                    return -1;
                else if(a.role > b.role)
                    return 1;
                else {
                    if(a.team_lv < b.team_lv)
                        return 1;
                    else if(a.team_lv > b.team_lv)
                        return -1;
                    else {
                        if(a.player_id < b.player_id)
                            return 1;
                        else
                            return -1;
                    }
                }
            });
            var manageView = new MemberManageView(this._result, this._group_members);
            this.addChild(manageView);
        }, this);
    },

    toAlter : function() {
        cc.log("修改公告");
        var alterView = new AlterNoticeView();
        this.addChild(alterView);
    },

    toSetUnion : function() {
        cc.log("公会设置");
        if(this._result.playerGroup.role != UnionConst.GROUP_ROLE_BOSS) {
            NumUnit.prompts(LANSTR.UnionManageView_onlyset);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            var setView = new SetUnionView(data.data.group);
            this.addChild(setView);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);
    },

    toInherit : function () {
        cc.log("继承公会");
        if(this._result.playerGroup.role != UnionConst.GROUP_ROLE_ELDERS) {
            var txt = cc.formatStr(LANSTR.UnionManageView_onlyinherit, ConfigGlobalVar.GROUP_BOSS_EXTEND_DAY);
            NumUnit.prompts(txt);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.ExtendGroupBoss, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ExtendGroupBoss);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }
            NumUnit.prompts(LANSTR.UnionManageView_jichengchenggong);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ExtendGroupBoss, []);
    },

    toDissolveUnion : function() {
        if(this._result.playerGroup.role != UnionConst.GROUP_ROLE_BOSS) {
            NumUnit.prompts(LANSTR.UnionManageView_onlydissolve);
            return;
        }
        cc.log("解散公会");
        var _this = this;
        NumUnit.confirm(LANSTR.UnionManageView_isdissolve, function() {
            EventDispatcher.shared().addListener(SVRCMD.ExitGroup, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ExitGroup);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    return;
                }
                EventDispatcher.shared().dispatchEvent(EventConst.dissolveUnion, []);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.ExitGroup, [gamePlayer.id]);
        });
    },

    onExit : function() {
        this._group_members = null;

        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        EventDispatcher.shared().dispatchEvent(EventConst.updateUnionMain, []);   // 更新公会主界面信息
        this._super();
    }
});