/**
 * Created by Administrator on 2014/12/4.
 */

var ActiveItem  = cc.Layer.extend({

    _data:null,
    popup:null,

    ctor:function(data) {
        this._super();

        this._data = data;
        var item = null;
        var img = null;

        // Số lượng: ảnh quá khổ (khung động 903 = 238x204) phải thu về vừa ô 100px như ô quà thường
        // (mọi ô quà khác setScale 0.7 ở cuối khối TYPE_ITEM).
        var lbFit = 0;
        if(data.type == ActiveItem.TYPE_ITEM)
        {
            item = Config.item[data.item_id];
            if(!item)
            {
                // J288: quà là khung/avatar ĐỘNG (901..903 / 9001..9004) — không có ConfigData.item nhưng
                // CÓ ảnh alias của LbReward (#item_903.png chạy animation). Trước J288 ô này bị bỏ trống
                // ("không add hình cái khung vào mục quà"). Bảng ảnh chưa nạp ⇒ vẫn bỏ ô như cũ.
                var lbIcon = Activity.getItemIcon(data, "active");
                if(!lbIcon)
                    return null ;
                img = NumUnit.initImage(0, 0, lbIcon, this);
                lbFit = 90 / Math.max(img.width || 1, img.height || 1);
                if(lbFit > 0.7) lbFit = 0.7;
            }
            else if(item.item_type == ITEMTYPE_SOUL)         // 英雄魂魄
            {
                img = NumUnit.initClippingImage(0, 0, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this);
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
            }
            else if(item.item_type == ITEMTYPE_CHIP)    // 忍术碎片
            {
                img = NumUnit.initClippingImage(0, 0, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, this);
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
            }
            else if(item.item_type == ITEMTYPE_HEADFRAME)    // 头像框
            {
                img = NumUnit.initImage(0, 0, "#item_" + item.icon_id + ".png", this);
            }
            else if(item.item_type == ITEMTYPE_HEROHEAD)    // 头像
            {
                img = NumUnit.initImageTwo(0, 0, "#head_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this);
            } 

            else    // 道具
            {
                img = NumUnit.initImageTwo(0, 0, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", this);
            }
            img.setScale(lbFit || 0.7);
        }
        else if(data.type == ActiveItem.TYPE_EQUIP)    // 忍术（装备）
        {
            item = Config.equip[data.item_id];
            if(!item)
                return null ;
            img = NumUnit.initImageTwo(0, 0, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", this);
            img.setScale(0.7);
        }
        else    // 金币/钻石/体力/竞技点/影/忍界/公会点/小队经验/决斗币/nhẫn cụ: ảnh tra ở bảng chung
        {
            // MỘT bảng số hiệu ActiveItem (Activity.getItemIcon) cho mọi ô thưởng — trước đây ô này tự
            // tra từng loại và bỏ sót 11/12 (bug #125 cùng lớp: ô thưởng thiếu hình).
            var iconFile = Activity.getItemIcon(data, "active");
            if(iconFile)
                img = NumUnit.initImage(0, 0, iconFile, this);
        }

        // 数量
        if(img)
            NumUnit.initLabel(img.x, -45, this, 22, "×" + NumUnit.getNumberStr(data.amount), gameColor.orange);

        if(data.type != ActiveItem.TYPE_ITEM && data.type != ActiveItem.TYPE_EQUIP)
            return ;

        // 按住掉落图标时 显示提示
        var _this = this;
        var onTouch = cc.EventListener.create({
            event : cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches : true, // 只会触发一个
            onTouchBegan : function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var img_wid = img.width * 0.7;
                var img_hei = img.height * 0.7;
                var rect = cc.rect(-img_wid/2, -img_hei/2, img_wid, img_hei);

                if(cc.rectContainsPoint(rect, locationInNode))
                {
                    var txt_name = null;
                    var intro = null;
                    var intro2 = null;
                    var hei2 = 0;
                    var item_num = 0;

                    if(_this._data.type == ActiveItem.TYPE_ITEM)          // 道具、英雄魂魄、忍术碎片
                    {
                        //如果是头像框不显示详情框
                        item = Config.item[_this._data.item_id];
                        if(!item)               // J288: id động không có hồ sơ vật phẩm (tên/mô tả) ⇒ không popup
                            return;
                        if(item.item_type == ITEMTYPE_HEADFRAME){
                            return;
                        }

                        txt_name = NumUnit.initLabel(20, 0, null, 18, Config.item[_this._data.item_id].name + "\n", cc.color.WHITE, null, 0, 0, 0, 1);
                        intro = NumUnit.initLabel(20, 0, null, 18, Config.item[_this._data.item_id].func + "\n\n" + Config.item[_this._data.item_id].intro, cc.color.WHITE, null, 220, 0, 0, 1);
                        if(Config.item[_this._data.item_id].intro2.length > 0)
                        {
                            intro2 = NumUnit.initLabel(20, 0, null, 18, Config.item[_this._data.item_id].intro2, gameColor.gold, null, 220, 0, 0, 1);
                            hei2 = intro2.getContentSize().height;
                        }
                        item_num = gamePlayer.findItemNum(_this._data.item_id);
                    }
                    else
                    {
                        txt_name = NumUnit.initLabel(20, 0, null, 18, Config.equip[_this._data.item_id].name + "\n", cc.color.WHITE, null, 0, 0, 0, 1);
                        intro = NumUnit.initLabel(20, 0, null, 18, Config.equip[_this._data.item_id].intro, cc.color.WHITE, null, 220, 0, 0, 1);
                        // J363: bí kíp (equip type 2) hiện chỉ số theo công thức Tactic.getTacticProperty (cấp 1 và cấp tối đa)
                        var eqCfg = Config.equip[_this._data.item_id];
                        if(eqCfg.type == ConfigEquip.TYPE_TACTIC && Config.skill[eqCfg.skill])
                        {
                            var tcData = {equipData: eqCfg};
                            var maxLv = Config.skill[eqCfg.skill].getValByKey("max_level") || 1;
                            var statTxt = Tactic.getTacticProperty(tcData, 1);
                            if(statTxt.length > 0)
                            {
                                statTxt = "Cấp 1:\n" + statTxt;
                                if(maxLv > 1)
                                    statTxt += "Cấp " + maxLv + ":\n" + Tactic.getTacticProperty(tcData, maxLv);
                                intro2 = NumUnit.initLabel(20, 0, null, 18, statTxt, gameColor.gold, null, 220, 0, 0, 1);
                                hei2 = intro2.getContentSize().height;
                            }
                        }
                        item_num = gamePlayer.findEquipNum(_this._data.item_id);
                    }

                    if(!intro)
                        return;

                    var txt_num = NumUnit.initLabel(235, 0, null, 18, LANSTR.FightGoView_hasnum + item_num, gameColor.gold, null, 0,0,1,1);

                    // 随文字大小而变
                    var hei_name = txt_name.getContentSize().height;
                    var hei = intro.getContentSize().height;
                    var hei_num = txt_num.getContentSize().height + 5;
                    var scene = cc.director.getRunningScene();
                    _this.popup = NumUnit.initScale9Sprite(WINSIZE.width/2 + 100, WINSIZE.height/2, 260, hei_name + hei + hei2 + hei_num + 40, scene, 2, NumUnit.topZ());

                    txt_name.y = _this.popup.height - 20;
                    intro.y = _this.popup.height - hei_name - 20;
                    txt_num.y = _this.popup.height - hei_name - hei - hei2 - 25;
                    _this.popup.addChild(txt_name);
                    _this.popup.addChild(intro);
                    _this.popup.addChild(txt_num);
                    if(intro2) {
                        intro2.y = _this.popup.height - hei_name - hei - 20;
                        _this.popup.addChild(intro2);
                    }

                    return true;
                }
                return false;
            },

            onTouchEnded : function () {
                if(_this.popup) {
                    _this.popup.removeFromParent();
                    _this.popup = null;
                }
            }
        });
        cc.eventManager.addListener(onTouch, this);
    },

    onExit : function() {
        cc.eventManager.removeListeners(this);
        this._super();
    }
});


ActiveItem.TYPE_ITEM = 1;       // 物品
ActiveItem.TYPE_EQUIP = 2;      // 装备
ActiveItem.TYPE_GOLD = 3;       // 金币
ActiveItem.TYPE_STONE = 4;      // 钻石
ActiveItem.TYPE_SP = 5;         // 体力
ActiveItem.TYPE_PK = 6;         // 普通竞技点
ActiveItem.TYPE_PK2 = 7;        // 影之竞技点
ActiveItem.TYPE_WORLD = 8;      // 忍界点
ActiveItem.TYPE_UNION = 9;      // 公会点
ActiveItem.TYPE_TEAMEXP = 10;   // 小队经验
ActiveItem.TYPE_CS_SHADOW = 11;   // 决斗币
ActiveItem.TYPE_NINJA_TOOL = 12;   // 忍具

