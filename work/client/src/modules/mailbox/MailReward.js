/**
 * Created by Administrator on 2014/7/30.
 */

var MailReward = BaseLayer.extend({

    _data:null,
    _title:null,
    _bg:null,
    _justRead:false,    // 只读的通知，无奖励

    scroll_W:0,         // 滚动条宽 高
    scroll_H:0,

    ctor:function(data, title) {
        this._super();
        this.bgTouch = true;

        this._data = data;
        this._title = title;
        this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.mailbox_frame, this);

        this.scroll_W = 326;
        this.scroll_H = 400;
        this.addScroll();
    },

    addScroll:function() {
        var data = this._data;
        var scrollView = ccui.ScrollView.create();
        scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        var title_floor = NumUnit.initImage(this.scroll_W/2, 0, UiRes.mailbox_floor, scrollView, 0,0.5,1);
        var txt_title = NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 24, this._title, gameColor.mail_title2);

        // 详细
        var intro = "";
        switch (data.message_type)
        {
            case Mail.TYPE_SP:
                intro = LANSTR.MailReward_sp;
                break ;
            case Mail.TYPE_PK:
                // J81: mốc phát thư hạng là 20:00 giờ Việt Nam (luật chủ game 2/11) — câu chữ viết ngay tại chỗ
                // dùng vì ConfigData/language trong gói KHÔNG cập nhật nóng được.
                intro = "20:00 hôm nay (giờ VN), Xếp hạng Đấu trường của bạn là " + data.params.rank + LANSTR.MailReward_jiangliruxia;
                break ;
            case Mail.TYPE_SYS:
                intro = data.params.intro;
                break ;
            case Mail.TYPE_EXIT_GROUP:
                intro = LANSTR.MailReward_exitgroup_1 + data.params.group_name + LANSTR.MailReward_exitgroup_2;
                break ;
            case Mail.TYPE_EXIT_GROUP_BY:
                intro = LANSTR.MailReward_exitgroupby_1 + data.params.group_name + LANSTR.MailReward_exitgroupby_2;
                break ;
            case Mail.TYPE_ARENA_FIRST_IN_2K:
                intro = LANSTR.MailReward_pkfirst2k;
                break ;
            case Mail.TYPE_ARENA_BEST_RANK_CHANGE:
                intro = LANSTR.MailReward_pkbestrankchange;
                break ;
            case Mail.TYPE_GROUP_LEAVE_GOODS:
                intro = LANSTR.MailReward_unionoutitem;
                break ;
            case Mail.TYPE_GROUP_FIGHT:
            case Mail.TYPE_CS_GROUP_FIGHT:
                if(data.params["isWin"] == 1)
                    intro = LANSTR.MailReward_unionwarwin;
                else
                    intro = LANSTR.MailReward_unionwarlose;
                break ;
            case Mail.TYPE_ACTIVITY:
                if(Config.activity[data.params]) {
                    intro = Config.activity[data.params].name;
                } else {
                    intro = LANSTR.MailItemRender_activityreward;
                }
                break ;
            case Mail.TYPE_GOODS_3001:
                intro = cc.formatStr(LANSTR.MailItemRender_6yuansong, NumUnit.getYuanStr());
                break ;
            case Mail.TYPE_GROUP_MATCH:
                intro = LANSTR.MailItemRender_unionwarunmatch;
                break ;
            case Mail.TYPE_CS_GROUP_NOT_MATCH:
                intro = LANSTR.MailItemRender_cross_unionwarunmatch;
                break ;
            case Mail.TYPE_CS_SHADOW_BATTLE:
                intro = cc.formatStr(LANSTR.MailReward_CS_Shadow, data.params.server_id || "", data.params.name || "", data.params.lv + "~" + data.params.max_lv);
                break;
            case Mail.TYPE_SHADOW:
                // J81: Lôi Đài phát lúc 21:00 giờ Việt Nam — câu chữ viết tại chỗ (language trong gói không hotfix được).
                intro = "21:00 hôm nay (giờ VN), Xếp hạng Đấu trường Bóng tối của bạn là " + data.params.rank + LANSTR.MailReward_jiangliruxia;
                break;
            case Mail.TYPE_CS_SHADOW:
                intro = LANSTR.MailReward_x_shadow + data.params.rank + LANSTR.MailReward_jiangliruxia;
                break;
            case Mail.TYPE_CS_ARENA:
                intro = LANSTR.MailReward_x_arena_info + data.params.rank + LANSTR.MailReward_jiangliruxia;
                break;
            case Mail.TYPE_CS_BOSS:
                intro = LANSTR.MailReward_x_boss_arena_info + data.params.rank + LANSTR.MailReward_jiangliruxia;
                break;

            case Mail.TYPE_NOEND_TOWER:
                intro = cc.formatStr(LANSTR.MailReward_NoEnd, data.params.player_name, data.params.layer);
                break;
            case Mail.TYPE_CS_GROUP_FIGHT_Season:
                intro = cc.formatStr(LANSTR.MailItemRender_unionwar_season, data.params.rank || 1000);
                break;
            default :
                intro = data.params.intro;
                break ;
        }

        var txt_intro = NumUnit.initLabel(20, 0, scrollView, 20, intro, gameColor.mail_txt, null, this.scroll_W - 40, 0, 0, 1);

        var all_height = title_floor.height + txt_intro.getContentSize().height + 20;

        var name_line = null;
        var txt_reward = null;
        var dropImg = null;
        var reward = null;
        var len = 0;

        var xx = 0;
        var yy = 0;
        var item = null;
        var equip = null;

        this._justRead = false; // 只可读，无奖励

        // 如果有奖励 且是未读，显示奖励
        if(data.message_type == Mail.TYPE_GROUP_LEAVE_GOODS && data.has_read == Mail.READ_NONE) // 工会遗留物资
        {
            var num = data.params["beWorshipGold"] + data.params["campGold"] + data.params["hireGold"];

            if(num > 0) {
                name_line = NumUnit.initImage(this.scroll_W/2, 0, resPlist.mailbox_line, scrollView);

                all_height = this.scroll_H;

                name_line.y = all_height - (title_floor.height + txt_intro.getContentSize().height + 25);
                txt_reward = NumUnit.initLabel(20, name_line.y - 25, scrollView, 22, LANSTR.MailReward_fujian, gameColor.mail_fu, null, 0,0,0);

                xx = 40;
                yy = name_line.y - 60;

                dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), scrollView, 0,0);
                dropImg.scaleX = dropImg.scaleY = 0.55;

                // 数量
                NumUnit.initLabel(dropImg.x + 45, dropImg.y, scrollView, 20, "×" + num, gameColor.mail_amount, null, 0,0,0);
                NumUnit.initScale9Sprite(this.scroll_W/2, name_line.y - 5, 326, 40 + 45, scrollView, 8, -1, 0.5, 1);

                var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toGet, this);
                btn.setPosition(this._bg.width/2, 48);
                this._bg.addChild(btn);
                NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.MailReward_lingqu);
            } else {
                this._justRead = true;
                this.toGet();

                var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
                btn.setPosition(this._bg.width/2, 48);
                this._bg.addChild(btn);
                NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.confirm);
            }
        }
        else if((data.message_type == Mail.TYPE_GROUP_FIGHT || data.message_type == Mail.TYPE_GROUP_MATCH || data.message_type == Mail.TYPE_CS_GROUP_FIGHT || data.message_type == Mail.TYPE_CS_GROUP_NOT_MATCH) &&
            data.has_read == Mail.READ_NONE)  // 工会战奖励邮件
        {
            if(data.params["gold"] > 0 || data.params["group_point"] > 0) {
                name_line = NumUnit.initImage(this.scroll_W/2, 0, resPlist.mailbox_line, scrollView);

                len = 2;
                all_height += 50 + len * 45;

                if(all_height < this.scroll_H)
                    all_height = this.scroll_H;

                name_line.y = all_height - (title_floor.height + txt_intro.getContentSize().height + 25);
                txt_reward = NumUnit.initLabel(20, name_line.y - 25, scrollView, 22, LANSTR.MailReward_fujian, gameColor.mail_fu, null, 0,0,0);

                xx = 40;
                yy = name_line.y - 60;

                // 金币
                if(data.params["gold"] > 0) {
                    var dropImg_1 = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), scrollView, 0,0);
                    dropImg_1.scaleX = dropImg_1.scaleY = 0.6;
                    NumUnit.initLabel(dropImg_1.x + 45, dropImg_1.y, scrollView, 20, "×" + data.params["gold"], gameColor.mail_amount, null, 0,0,0);
                    yy -= 45;
                }

                // 公会点数
                if(data.params["group_point"] > 0) {
                    var image = (data.message_type == Mail.TYPE_CS_GROUP_FIGHT || data.message_type == Mail.TYPE_CS_GROUP_NOT_MATCH) ? ShopPriceType.PRICE_CS_UNION : ShopPriceType.PRICE_UNION;
                    var dropImg_2 = NumUnit.initImage(xx, yy, ShopPriceType.getTexture(image), scrollView, 0,0);
                    dropImg_2.scaleX = dropImg_2.scaleY = 0.7;
                    NumUnit.initLabel(dropImg_2.x + 45, dropImg_2.y, scrollView, 20, "×" + data.params["group_point"], gameColor.mail_amount, null, 0,0,0);
                }

                NumUnit.initScale9Sprite(this.scroll_W/2, name_line.y - 5, 326, 40 + len*45, scrollView, 8, -1, 0.5, 1);

                var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toGet, this);
                btn.setPosition(this._bg.width/2, 48);
                this._bg.addChild(btn);
                NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.MailReward_lingqu);
            } else {
                this._justRead = true;
                this.toGet();

                var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
                btn.setPosition(this._bg.width/2, 48);
                this._bg.addChild(btn);
                NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.confirm);
            }
        }
        else if((data.message_type == Mail.TYPE_CS_SHADOW_BATTLE || data.message_type == Mail.TYPE_CS_SHADOW || data.message_type == Mail.TYPE_CS_ARENA || data.message_type == Mail.TYPE_CS_BOSS || data.message_type == Mail.TYPE_CS_GROUP_FIGHT_Season ) && data.has_read == Mail.READ_NONE)  // 跨服决斗场第一名，给所在工会 发奖励
        {
            name_line = NumUnit.initImage(this.scroll_W/2, 0, resPlist.mailbox_line, scrollView);
            len = 2;
            all_height += 50 + len * 45;

            if(all_height < this.scroll_H)
                all_height = this.scroll_H;

            name_line.y = all_height - (title_floor.height + txt_intro.getContentSize().height + 25);
            txt_reward = NumUnit.initLabel(20, name_line.y - 25, scrollView, 22, LANSTR.MailReward_fujian, gameColor.mail_fu, null, 0,0,0);

            xx = 40;
            yy = name_line.y - 60;

            // 决斗币
            if(data.params["bonus_point"] > 0) {
                var dropImg_1 = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_CS_SHADOW), scrollView, 0,0);
                dropImg_1.scaleX = dropImg_1.scaleY = 0.6;
                NumUnit.initLabel(dropImg_1.x + 60, dropImg_1.y, scrollView, 20, "×" + data.params["bonus_point"], gameColor.mail_amount, null, 0,0,0);
                yy -= 45;
            }

            // 宝箱
            if(data.params.box_id > 0){
                var mulit = 1;
                var box_id = data.params.box_id;
                reward = Config.box_drop[box_id];

                for(var id in reward) {
                    var scale = 0.35;
                    if(reward[id].type == BOXDROPTYPE_GOLD)          // 金币
                    {
                        dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), scrollView, 0,0);
                        dropImg.scaleX = dropImg.scaleY = scale = 0.6;
                    }
                    else if(reward[id].type == BOXDROPTYPE_COIN)     // 钻石
                    {
                        dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), scrollView, 0,0);
                        dropImg.scaleX = dropImg.scaleY = scale = 0.55;
                    }
                    else if(reward[id].type == BOXDROPTYPE_PK)       // 竞技场点数
                    {
                        dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), scrollView, 0,0);
                        dropImg.scaleX = dropImg.scaleY = scale = 0.7;
                    }
                    else if(reward[id].type == BOXDROPTYPE_ITEM)     // 道具
                    {
                        item = Config.item[reward[id].item_id];
                        dropImg = NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", scrollView, 0,0);
                        dropImg.scaleX = dropImg.scaleY = scale;
                    }
                    else if(reward[id].type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
                    {
                        equip = Config.equip[reward[id].item_id];
                        dropImg = NumUnit.initImageTwo(xx, yy, "#equip_" + equip.img_id + ".jpg", "#item_frame_" + equip.quality + ".png", scrollView, 0,0);
                        dropImg.scaleX = dropImg.scaleY = scale;
                    }
                    else if(reward[id].type == BOXDROPTYPE_SOUL)     // 英雄魂魄
                    {
                        item = Config.item[reward[id].item_id];
                        dropImg = NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, scrollView, 0,0);
                        NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg);
                        dropImg.scaleX = dropImg.scaleY = scale;
                    }
                    else if(reward[id].type == BOXDROPTYPE_CHIP)     // 忍术碎片
                    {
                        item = Config.item[reward[id].item_id];
                        dropImg = NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, scrollView, 0,0);
                        NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
                        dropImg.scaleX = dropImg.scaleY = scale;
                    }
                    else if(reward[id].type == BOXDROPTYPE_SP)      // 体力
                    {
                        dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP), scrollView, 0,0);
                        dropImg.scaleX = dropImg.scaleY = scale = 0.55;
                    }

                    else if(reward[id].type == BOXDROPTYPE_SHADOW)      // 体力
                    {
                        dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), scrollView, 0,0);
                        dropImg.scaleX = dropImg.scaleY = scale = 0.6;
                    }


                    // 数量
                    if(dropImg)
                    {
                        NumUnit.initLabel(dropImg.x + 45, dropImg.y, scrollView, 20, "×" + (reward[id].amount * mulit), gameColor.mail_amount, null, 0,0,0);
                        yy -= 45;
                    }

                }
            }




            var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toGet, this);
            btn.setPosition(this._bg.width/2, 48);
            this._bg.addChild(btn);
            NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.MailReward_lingqu);
        }
        else if((data.box_id > 0 || data.params.boxId > 0) && data.has_read == Mail.READ_NONE)
        {
            name_line = NumUnit.initImage(this.scroll_W/2, 0, resPlist.mailbox_line, scrollView);

            var mulit = data.params.multi ? (data.params.multi + 1) : 1;
            var box_id = data.box_id > 0 ? data.box_id : data.params.boxId;
            reward = [];
            var configuredDrops = Config.box_drop[box_id] || {};
            for (var dropKey in configuredDrops) reward.push(configuredDrops[dropKey]);
            var attachedItems = data.params.items || [];
            for (var extraIndex = 0; extraIndex < attachedItems.length; extraIndex++) {
                if (attachedItems[extraIndex].type == 1) reward.push({
                    type: BOXDROPTYPE_ITEM, item_id: attachedItems[extraIndex].item_id,
                    amount: attachedItems[extraIndex].amount / mulit
                });
            }
            len = reward.length;

            all_height += 50 + len * 45;

            if(all_height < this.scroll_H)
                all_height = this.scroll_H;

            name_line.y = all_height - (title_floor.height + txt_intro.getContentSize().height + 25);
            txt_reward = NumUnit.initLabel(20, name_line.y - 25, scrollView, 22, LANSTR.MailReward_fujian, gameColor.mail_fu, null, 0,0,0);

            xx = 40;
            yy = name_line.y - 60;

            for(var id in reward) {
                var scale = 0.35;
                if(reward[id].type == BOXDROPTYPE_GOLD)          // 金币
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.6;
                }
                else if(reward[id].type == BOXDROPTYPE_COIN)     // 钻石
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.55;
                }
                else if(reward[id].type == BOXDROPTYPE_PK)       // 竞技场点数
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.7;
                }
                else if(reward[id].type == BOXDROPTYPE_ITEM)     // 道具
                {
                    item = Config.item[reward[id].item_id];
                    if (item && item.item_type == ITEMTYPE_HEADFRAME) {
                        dropImg = NumUnit.initImage(xx, yy, "#item_" + item.icon_id + ".png", scrollView, 0, 0);
                    } else dropImg = NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale;
                }
                else if(reward[id].type == BOXDROPTYPE_EQUIP)    // 忍术（装备）
                {
                    equip = Config.equip[reward[id].item_id];
                    dropImg = NumUnit.initImageTwo(xx, yy, "#equip_" + equip.img_id + ".jpg", "#item_frame_" + equip.quality + ".png", scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale;
                }
                else if(reward[id].type == BOXDROPTYPE_SOUL)     // 英雄魂魄
                {
                    item = Config.item[reward[id].item_id];
                    dropImg = NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, scrollView, 0,0);
                    NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg);
                    dropImg.scaleX = dropImg.scaleY = scale;
                }
                else if(reward[id].type == BOXDROPTYPE_CHIP)     // 忍术碎片
                {
                    item = Config.item[reward[id].item_id];
                    dropImg = NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, scrollView, 0,0);
                    NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
                    dropImg.scaleX = dropImg.scaleY = scale;
                }
                else if(reward[id].type == BOXDROPTYPE_SP)      // 体力
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.55;
                }

                else if(reward[id].type == BOXDROPTYPE_SHADOW)      // 体力
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.6;
                }


                // 数量
                if(dropImg)
                {
                    NumUnit.initLabel(dropImg.x + 45, dropImg.y, scrollView, 20, "×" + (reward[id].amount * mulit), gameColor.mail_amount, null, 0,0,0);
                    yy -= 45;
                }

            }

            NumUnit.initScale9Sprite(this.scroll_W/2, name_line.y - 5, 326, 40 + len*45, scrollView, 8, -1, 0.5, 1);

            var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toGet, this);
            btn.setPosition(this._bg.width/2, 48);
            this._bg.addChild(btn);
            NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.MailReward_lingqu);
        }
        else if(data.params.items && data.has_read == Mail.READ_NONE)       // GM 发放
        {
            name_line = NumUnit.initImage(this.scroll_W/2, 0, resPlist.mailbox_line, scrollView);

            reward = data.params.items;
            len = reward.length;

            all_height += 50 + len * 45;

            if(all_height < this.scroll_H)
                all_height = this.scroll_H;

            name_line.y = all_height - (title_floor.height + txt_intro.getContentSize().height + 25);
            txt_reward = NumUnit.initLabel(20, name_line.y - 25, scrollView, 22, LANSTR.MailReward_fujian, gameColor.mail_fu, null, 0,0,0);

            xx = 40;
            yy = name_line.y -60;

            for(var i in reward) {
                var scale = 0.35;
                if(reward[i].type == ActiveItem.TYPE_ITEM)
                {
                    item = Config.item[reward[i].item_id];
                    if(!item) continue;
                    if(item.item_type == ITEMTYPE_SOUL)         // 英雄魂魄
                    {
                        dropImg = NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, scrollView, 0,0);
                        NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_hun, dropImg);
                    }
                    else if(item.item_type == ITEMTYPE_CHIP)    // 忍术碎片
                    {
                        dropImg = NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, scrollView, 0,0);
                        NumUnit.initImage(20, dropImg.height - 20, UiRes.bag_icon_piece, dropImg);
                    }
                    else if(item.item_type == ITEMTYPE_HEADFRAME)
                    {
                        dropImg = NumUnit.initImage(xx, yy, "#item_" + item.icon_id + ".png", scrollView, 0,0);
                        scale = 0.25;
                    }
                    else if(item.item_type == ITEMTYPE_HEROHEAD)
                    {
                        dropImg = NumUnit.initImageTwo(xx, yy, "#head_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", scrollView, 0,0);
                    }
                    else    // 道具
                    {
                        dropImg = NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", scrollView, 0,0);
                    }
                    dropImg.scaleX = dropImg.scaleY = scale;
                }
                else if(reward[i].type == ActiveItem.TYPE_EQUIP)    // 忍术（装备）
                {
                    equip = Config.equip[reward[i].item_id];
                    if(!equip) continue;
                    dropImg = NumUnit.initImageTwo(xx, yy, "#equip_" + equip.img_id + ".jpg", "#item_frame_" + equip.quality + ".png", scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale;
                }
                else if(reward[i].type == ActiveItem.TYPE_GOLD)     // 金币
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.6;
                }
                else if(reward[i].type == ActiveItem.TYPE_STONE)    // 钻石
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.55;
                }
                else if(reward[i].type == ActiveItem.TYPE_SP)       // 体力
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.55;
                }
                else if(reward[i].type == ActiveItem.TYPE_PK)     // 普通竞技点
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.6;
                }
                else if(reward[i].type == ActiveItem.TYPE_PK2)     // 影之竞技点
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.6;
                }
                else if(reward[i].type == ActiveItem.TYPE_CS_SHADOW)     // 跨服角斗场点数
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_CS_SHADOW), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.5;
                }

                else if(reward[i].type == ActiveItem.TYPE_WORLD)     // 忍界点
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.6;
                }
                else if(reward[i].type == ActiveItem.TYPE_UNION)     // 公会点
                {
                    dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_UNION), scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.7;
                }
                else if(reward[i].type == ActiveItem.TYPE_TEAMEXP)     // 小队经验
                {
                    dropImg = NumUnit.initImage(xx, yy, UiRes.icon_exp, scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale = 0.55;
                }
                else if (reward[i].type == ActiveItem.TYPE_NINJA_TOOL) // 忍具
                {
                    itemData = Config.ninja_tool[reward[i].item_id];
                    dropImg = NumUnit.initImageTwo(xx, yy, "#equip_" + itemData.img_id + ".jpg", "#item_frame_" + itemData.quality + ".png", scrollView, 0,0);
                    dropImg.scaleX = dropImg.scaleY = scale;
                }

                // 数量
                NumUnit.initLabel(dropImg.x + 45, dropImg.y, scrollView, 20, "×" + reward[i].amount, gameColor.mail_amount, null, 0,0,0);
                yy -= 45;
            }

            NumUnit.initScale9Sprite(this.scroll_W/2, name_line.y - 5, 326, 40 + len*45, scrollView, 8, -1, 0.5, 1);

            var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toGet, this);
            btn.setPosition(this._bg.width/2, 48);
            this._bg.addChild(btn);
            NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.MailReward_lingqu);
        }
        else if(typeof(data.params) == "number")
        {
            name_line = NumUnit.initImage(this.scroll_W/2, 0, resPlist.mailbox_line, scrollView);

            all_height = this.scroll_H;

            name_line.y = all_height - (title_floor.height + txt_intro.getContentSize().height + 25);
            txt_reward = NumUnit.initLabel(20, name_line.y - 25, scrollView, 22, LANSTR.MailReward_fujian, gameColor.mail_fu, null, 0,0,0);

            xx = 40;
            yy = name_line.y - 60;

            dropImg = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), scrollView, 0,0);
            dropImg.scaleX = dropImg.scaleY = scale = 0.55;

            // 数量
            NumUnit.initLabel(dropImg.x + 45, dropImg.y, scrollView, 20, "×" + data.params, gameColor.mail_amount, null, 0,0,0);
            NumUnit.initScale9Sprite(this.scroll_W/2, name_line.y - 5, 326, 40 + 45, scrollView, 8, -1, 0.5, 1);

            var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toGet, this);
            btn.setPosition(this._bg.width/2, 48);
            this._bg.addChild(btn);
            NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.MailReward_lingqu);
        }
        else if(data.box_id <= 0 && data.has_read == Mail.READ_NONE) // 无奖励 且是未读的，设为已读
        {
            this._justRead = true;
            this.toGet();

            var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
            btn.setPosition(this._bg.width/2, 48);
            this._bg.addChild(btn);
            NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.confirm);
        }
        else
        {
            var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
            btn.setPosition(this._bg.width/2, 48);
            this._bg.addChild(btn);
            NumUnit.initLabelYellow(btn.x, btn.y, this._bg, 30, LANSTR.confirm);
        }

        if(all_height < this.scroll_H)
            all_height = this.scroll_H;

        title_floor.y = all_height - 5;
        txt_intro.y = all_height - title_floor.height - 15;

        // 设置滑动方向
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_height));
        scrollView.setPosition(this._bg.x - this._bg.width / 2 + 34, this._bg.y - this._bg.height / 2 + 100);
        // 是否回弹
        //scrollView.setBounceEnabled(true);
        this.addChild(scrollView, 2);
    },

    // 领取
    toGet:function() {
        EventDispatcher.shared().addListener(SVRCMD.ReadMessage, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ReadMessage);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            if(this._justRead) {
                EventDispatcher.shared().dispatchEvent(EventConst.updateMail, [this._data.id, Mail.READ_HAS]);  // 设置显示已读
            } else {
                NumUnit.prompts(LANSTR.MailReward_lingquchenggong);
                EventDispatcher.shared().dispatchEvent(EventConst.updateMail, [this._data.id, Mail.READ_NONE]);
                this.onClose();
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ReadMessage, [this._data.id]);
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }

});
