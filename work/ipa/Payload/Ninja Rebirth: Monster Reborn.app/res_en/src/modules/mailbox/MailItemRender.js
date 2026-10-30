/**
 * Created by Administrator on 2014/7/28.
 */

var MailItemRender = ccui.Layout.extend({

    _data:null,
    _str:"",

    ctor:function(data) {
        this._super();
        this.anchorX = this.anchorY = 0.5;
        this._data = data;

        var itemBg = ccui.Button.create("guild_panel.png", "guild_panel.png", "guild_panel.png", ccui.Widget.PLIST_TEXTURE);
        itemBg.setScale9Enabled(true);
        itemBg.setCapInsets(cc.rect(90, 30, 90, 30));
        itemBg.width = 344;
        itemBg.height = 108;

        var _this = this;
        var touchEvent = function(sender, type) {
            switch (type) {
                case ccui.Widget.TOUCH_BEGAN:
                    _this.setScale(0.95);
                    break;
                case ccui.Widget.TOUCH_MOVED:
                    break;
                case ccui.Widget.TOUCH_ENDED:
                    _this.setScale(1.0);
                    _this.toRead();
                    break;
                case ccui.Widget.TOUCH_CANCELED:
                    _this.setScale(1.0);
                    break;
                default:
                    break;
            }
        };
        itemBg.addTouchEventListener(touchEvent , this);

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);

        switch (data.message_type)
        {
            case Mail.TYPE_SP:
                this._str = LANSTR.MailItemRender_sp;
                break ;
            case Mail.TYPE_PK:
                this._str = LANSTR.MailItemRender_pk;
                break ;
            case Mail.TYPE_SYS:
                this._str = LANSTR.MailItemRender_xitongxiaoxi;
                break ;
            case Mail.TYPE_EXIT_GROUP:
                this._str = LANSTR.MailItemRender_unionover;
                break ;
            case Mail.TYPE_EXIT_GROUP_BY:
                this._str = LANSTR.MailItemRender_unionout;
                break ;
            case Mail.TYPE_ARENA_FIRST_IN_2K:
                this._str = LANSTR.MailItemRender_pkrankmax;
                break ;
            case Mail.TYPE_ARENA_BEST_RANK_CHANGE:
                this._str = LANSTR.MailItemRender_pkrankmax;
                break ;
            case Mail.TYPE_GROUP_LEAVE_GOODS:
                this._str = LANSTR.MailItemRender_unionitem;
                break ;
            case Mail.TYPE_GROUP_FIGHT:
                this._str = LANSTR.MailItemRender_unionwarreward;
                break ;
            case Mail.TYPE_CS_GROUP_FIGHT:
                this._str = LANSTR.MailItemRender_cross_unionwarreward;
                break ;
            case Mail.TYPE_CS_GROUP_FIGHT_Season:
                this._str = LANSTR.MailItemRender_cross_unionwarreward_season;
                break ;
            case Mail.TYPE_ACTIVITY:
                this._str = LANSTR.MailItemRender_activityreward;
                break ;
            case Mail.TYPE_GOODS_3001:
                this._str = cc.formatStr(LANSTR.MailItemRender_6yuansong, NumUnit.getYuanStr());
                break ;
            case Mail.TYPE_GROUP_MATCH:
                this._str = LANSTR.MailItemRender_unionwarunmatch;
                break ;
            case Mail.TYPE_CS_GROUP_NOT_MATCH:
                this._str = LANSTR.MailItemRender_cross_unionwarunmatch;
                break ;
            case Mail.TYPE_CS_SHADOW_BATTLE:
                this._str = LANSTR.MailItemRender_CS_reward;
                break;
            case Mail.TYPE_SHADOW:
                this._str = LANSTR.MailReward_Shadow_reward;
                break;
            case Mail.TYPE_CS_SHADOW:
                this._str = LANSTR.MailReward_x_shadow_reward;
                break;
            case Mail.TYPE_NOEND_TOWER:
                this._str = LANSTR.MailReward_Title_NoEnd;
                break
            case Mail.TYPE_CS_ARENA:
                this._str = LANSTR.MailReward_x_arena_reward;
                break
            case Mail.TYPE_CS_BOSS:
                this._str = LANSTR.MailReward_x_boos_arena_reward;
                break
        }

        var txt_read = "";
        if(data.has_read == Mail.READ_HAS) {
            txt_read = "（" + LANSTR.MailItemRender_yidu + "）";
            NumUnit.initImage(55, itemBg.height/2, resPlist.mailbox_letter_open, this);
        } else {
            NumUnit.initImage(55, itemBg.height/2, resPlist.mailbox_letter_close, this);
        }
        var title = NumUnit.initLabel(110, itemBg.height - 28, this, Cache.languageConfig.MailItemRender_titleSize, this._str + txt_read, gameColor.mail_title1,null,0,0,0);

        var name = data.send_name == "-1" ? LANSTR.MailItemRender_GMdashen : data.send_name;
        NumUnit.initLabelTwoColor(title.x, itemBg.height - 58, this, 20, LANSTR.MailItemRender_sendman, gameColor.mail_title1, name, gameColor.mail_name, 0, 0.5);

        var day = new Date(data.create_time * 1000);
        NumUnit.initLabel(title.x, 22, this, 20, day.getFullYear() + "-" + (day.getMonth() + 1) + "-" + day.getDate(), gameColor.mail_time,null, 0,0,0);
    },

    toRead:function() {
        var scene = cc.director.getRunningScene();
        var reward = new MailReward(this._data, this._str);
        scene.addChild(reward, 3);
    }
});
