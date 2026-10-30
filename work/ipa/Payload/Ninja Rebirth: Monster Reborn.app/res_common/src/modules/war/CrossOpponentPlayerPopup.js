/**
 * Created by Administrator on 2014/10/17.
 *
 * "查看对方玩家防守队伍"弹窗
 */
var CrossOpponentPlayerPopup = BaseLayer.extend({

    _personData : null,         // 自己个人战斗信息
    _opponent_player_id : null, // 对手玩家player_id
    _battleInfo : null,         // 双方战斗信息
    _denend_arr : null,
    _role : null,               // 自己角色

    ctor : function(obj, personData, opponent_player_id, battleInfo, role, serverId) {
        this._super();

        this._personData = personData;
        this._opponent_player_id = opponent_player_id;
        this._battleInfo = battleInfo;
        this._role = role;
        this._serverId = serverId;

        this._denend_arr = [];
        this._teamNum = 5;

        for(var i = 0; i <this._teamNum; i++)
        {
            var heroStr = obj["def_heros" + (i+1)];
            if(heroStr == "")
            {
                continue
            }

            var denfend_arr_temp = JSON.parse(heroStr);

            this._denend_arr.push(denfend_arr_temp);
        }

        var denfend_arr = this._denend_arr[0];

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 700, 150, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2, bg.y + bg.height/2, this, this.onClose);

        // 战斗按钮
        var fight_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toEmbattle, this);
        fight_btn.setPosition(bg.x + bg.width/2 - 100, bg.y);
        NumUnit.initLabelYellow(fight_btn.width/2, fight_btn.height/2, fight_btn, 24, LANSTR.OpponentPlayerPopup_zhandou);
        var menu_fight = cc.Menu.create(fight_btn);
        menu_fight.setPosition(0, 0);
        this.addChild(menu_fight);

        for(var i = 0; i < denfend_arr.length; i++)
        {
            var icon_id = Hero.getIconByHeroIdNQuality(denfend_arr[i].hero_id, denfend_arr[i].quality);
            var headImg = NumUnit.initImageTwo(bg.x - bg.width/2 + 80 + 90*i, bg.y, "#head_" + icon_id + ".jpg", "#head_quality_" + denfend_arr[i].quality + ".png", this);
            headImg.setScale(0.8);
            var level_floor = NumUnit.initImage(headImg.x - headImg.width/2 + 20, headImg.y - headImg.height/2 + 20, UiRes.team_level, this);
            var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, denfend_arr[i].lv);
        }
    },

    toEmbattle : function() {
        var total_count = 1;
        var fightAtkArr = ConfigGlobalVar.CS_GROUP_FIGHT_ATK_COUNT.split(",");
        total_count = parseInt(fightAtkArr[this._role-1]);

        if(this._personData.atk_count >= total_count) {
            NumUnit.prompts(LANSTR.OpponentPlayerPopup_jingongcishuyiman);
            return;
        }

        cc.log("去布阵");
        EventDispatcher.shared().addListener(SVRCMD.CsGetGroupFighter, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsGetGroupFighter);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            //this._personData = data.data.fighter;

            var embattle = new CrossWarEmbattleVie(this._denend_arr, this._serverId, this._opponent_player_id);
            this.addChild(embattle);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CsGetGroupFighter, []);
    }
})