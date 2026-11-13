/**
 * Created by Administrator on 2014/7/8.
 */

var ShopNinja = BaseLayer.extend({

    _bg:null,
    _speak_bg:null,
    _txt_speak:null,
    _txt_money:null,
    _good:null,         // 刷新信息
    _count:0,           // 刷新次数
    shop_type:0,        // 商店类型
    shop_id:0,          // 商店ID

    scrollView:null,
    shopItems:null,
    _isCheck:false,     // 是否检查过有可卖物品
    tabName:null,
    sprite_select:null, // 选中
    selectedLabel:null,
    _select:0,          // 当前选中

    _itemW:264,        // 单个 item 的高度
    gap:10,            // 滚动条间距
    scroll_W:832,      // 滚动条宽 高
    scroll_H:430,
    posY:45,            //屏蔽最下层标签临时添加
    tabgap:0,

    //添加一个商店列表，5是工会商店，不需要就不显示，6是影之商店。by cxf 2017年8月7日
    shopList:[0,1,2,3,4,5,6,8, 9],

    ctor:function(type, id) {
        this.onEase = false;
        this.shop_type = type;
        this.shop_id = id;
        this._select = this.shopList.indexOf(type-1);
        this.tabName = [LANSTR.menuninjashop, LANSTR.menusecritshop, LANSTR.menusixshop, LANSTR.shoppk, LANSTR.shopwar, LANSTR.shopunion, LANSTR.shopshadow, LANSTR.borenshop,LANSTR.shop_cs_shadow, LANSTR.shop_cs_union];

        this._super();
    },

    addRes:function() {
        this._super(res_shop_ninja);
    },

    initLayer:function() {
        this._super();

        // wid = 1083 该界面最大宽度
        if(WINSIZE.width < 1085)
            this.scale = WINSIZE.width/1085;

        this.initBg();
        this.initTab();

        // 获取今日刷新信息
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }

            this._count = data.data["value"];
            this._good = Config.goods2[this.shop_id][this._count + 1];

            // 1 = client có bản vá rows_add (J169) — server mới trả hàng vá
            Netty.shared().sendPackage(SVRCMD.ShopInfo, [this.shop_type, 1]);
        }, this);

        // 获取商店作息
        EventDispatcher.shared().addListener(SVRCMD.ShopInfo, function(cmd, data) {
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.shopItems = [];
            var info = JSON.parse(data.data["playerShop"]["info"]);
            var info_var = data.data["playerShop"]["discount_info"];
            var discount_info = null;
            if(info_var.length > 0)
                discount_info = JSON.parse(info_var);
            for(var i in info) {
                var shopItem = new ShopItem(i);
                shopItem.onSell = info[i];
                if(discount_info && discount_info[i])
                    shopItem.discount = discount_info[i];
                else
                    shopItem.discount = 1;
                this.shopItems.push(shopItem);
            }

            // Thứ tự: trường shop.sort (bản vá cân bằng) trước; không có thì theo id (hàng gốc giữ nguyên).
            function k(x){ return (x.shop && x.shop.sort !== undefined && x.shop.sort !== null) ? Number(x.shop.sort) : Number(x.id); }
            this.shopItems.sort(function(a, b){
                return k(a) - k(b) || (Number(a.id) - Number(b.id));
            })


            this.initScroll();
            this.updateMoney();
            if(!this._isCheck) {
                this._isCheck = true;
                this.checkoutSellItem();
            }
        }, this);

        // 手动刷新商店(购买)
        EventDispatcher.shared().addListener(SVRCMD.BuyGoods2, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_" + this.shop_id]);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_" + this.shop_id]);
    },

    initBg:function() {
        var bg = null;
        if(this.shop_type == ShopType.SHOP_NINJA) {
            bg = this._bg = NumUnit.initImage(WINSIZE.width/2+40, WINSIZE.height/2 - 60, resPlist.shop_ninja_bg, this, 1);
        } else {
            bg = this._bg = NumUnit.initImage(WINSIZE.width/2+40, WINSIZE.height/2 - 60, resPlist.shop_bg, this, 1);
        }

        this._speak_bg = cc.Scale9Sprite.createWithSpriteFrameName("shop_talk_bg.png", cc.rect(50, 10, 70, 30));
        this._txt_speak = NumUnit.initLabel(25, 30, this._speak_bg, 24, LANSTR.ShopNinja_yishouwan, null, null, 500,0,0);
        this._speak_bg.width = 50 + this._txt_speak.getContentSize().width;
        this._speak_bg.height = 26 + this._txt_speak.getContentSize().height;
        this._speak_bg.anchorX = 0;
        this._speak_bg.anchorY = 0.5;
        this._speak_bg.x = 190;
        this._speak_bg.y = bg.height + 10;
        this._speak_bg.setOpacity(0);
        this._txt_speak.setOpacity(0);
        bg.addChild(this._speak_bg, 2);

        // 刷新按钮
        var btn_ref = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onRefesh, this);
        btn_ref.setPosition(bg.width - 135, bg.height);
        NumUnit.initLabelWithStrParser(btn_ref.width/2+15, btn_ref.height/2, btn_ref,LANSTR.ShopNinja_ref,null,null,null,null,null,null,null,gameColor.btn_yellow,3);
        NumUnit.initImage(btn_ref.width/2-30, btn_ref.height/2, resPlist.icon_shuaxin, btn_ref);

        var menu = cc.Menu.create(btn_ref);
        menu.setPosition(0, 0);
        bg.addChild(menu, 1);

        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose, 1);

        var intro_pos = cc.p(bg.width/2, bg.height - 55);   // N点刷新坐标
        var btn_head = null;    // 头像

        if(this.shop_type == ShopType.SHOP_NINJA)
        {
            var title = NumUnit.initImage(bg.width/2, bg.height+35, resPlist.shop_title_floor, bg);
            NumUnit.initImage(title.width / 2, 45, resPlist.shop_ninja, title);
            btn_head = new cc.MenuItemImage(resPlist.shop_ninja_head, resPlist.shop_ninja_head, this.toSpeak, this);

            //var myDate = new Date(Cache.getServerTime());
            //根据时区获取服务器时间
            var myDate = new Date(Cache.getServerTimeByZone());
            var hour = myDate.getHours();
            var strTime = "";
            if(hour < 9)            strTime = LANSTR.ShopNinja_h9;
            else if(hour < 12)      strTime = LANSTR.ShopNinja_h12;
            else if(hour < 18)      strTime = LANSTR.ShopNinja_h18;
            else if(hour < 21)      strTime = LANSTR.ShopNinja_h21;
            else                    strTime = LANSTR.ShopNinja_mingri9;

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_xiacigx + strTime, gameColor.gold);
        }
        else if(this.shop_type == ShopType.SHOP_PK)
        {
            NumUnit.initImage(bg.width/2, bg.height+10, resPlist.shop_title_normal, bg);
            NumUnit.initImage(bg.width/2, bg.height+25, resPlist.shop_pk, bg, 1);
            btn_head = new cc.MenuItemImage(resPlist.shop_pk_head, resPlist.shop_pk_head, this.toSpeak, this);

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_h21shuaixin, gameColor.gold);
            var icon = NumUnit.initImage(750, intro_pos.y, ShopPriceType.getTexture(ShopPriceType.PRICE_PK), bg);
            icon.scaleX = icon.scaleY = 0.8;
            this._txt_money = NumUnit.initLabel(icon.x + 30, icon.y, bg, 26, gamePlayer.arena_point, null, null, 0,0,0);
        }
        else if(this.shop_type == ShopType.SHOP_MYSTERY)
        {
            NumUnit.initImage(bg.width/2, bg.height+10, resPlist.shop_title_normal, bg);
            NumUnit.initImage(bg.width/2, bg.height+25, resPlist.shop_mystery, bg, 1);
            btn_head = new cc.MenuItemImage(resPlist.shop_mystery_head, resPlist.shop_mystery_head, this.toSpeak, this);

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_h21shuaixin, gameColor.gold);
        }
        else if(this.shop_type == ShopType.SHOP_LIUDAO)
        {
            NumUnit.initImage(bg.width/2, bg.height+10, resPlist.shop_title_normal, bg);
            NumUnit.initImage(bg.width/2, bg.height+25, resPlist.shop_liudao, bg, 1);
            btn_head = new cc.MenuItemImage(resPlist.shop_liudao_head, resPlist.shop_liudao_head, this.toSpeak, this);

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_h21shuaixin, gameColor.gold);
        }
        else if(this.shop_type == ShopType.SHOP_WAR)
        {
            NumUnit.initImage(bg.width/2, bg.height+10, resPlist.shop_title_normal, bg);
            NumUnit.initImage(bg.width/2, bg.height+25, resPlist.shop_war, bg, 1);
            btn_head = new cc.MenuItemImage(resPlist.shop_war_head, resPlist.shop_war_head, this.toSpeak, this);

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_h21shuaixin, gameColor.gold);
            var icon = NumUnit.initImage(750, intro_pos.y, ShopPriceType.getTexture(ShopPriceType.PRICE_WAR), bg);
            icon.scaleX = icon.scaleY = 0.8;
            this._txt_money = NumUnit.initLabel(icon.x + 30, icon.y, bg, 26, gamePlayer.ninja_point, null, null, 0,0,0);
        }
        else if(this.shop_type == ShopType.SHOP_UNION)
        {
            NumUnit.initImage(bg.width/2, bg.height+10, resPlist.shop_union, bg);
            btn_head = new cc.MenuItemImage(resPlist.shop_union_head, resPlist.shop_union_head, this.toSpeak, this);

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_h21shuaixin, gameColor.gold);
            var icon = NumUnit.initImage(750, intro_pos.y, ShopPriceType.getTexture(ShopPriceType.PRICE_UNION), bg);
            icon.scaleX = icon.scaleY = 0.8;
            this._txt_money = NumUnit.initLabel(icon.x + 30, icon.y, bg, 26, gamePlayer.group_point, null, null, 0,0,0);
        }
        else if(this.shop_type == ShopType.SHOP_CS_UNION)
        {
            NumUnit.initImage(bg.width/2, bg.height+10, resPlist.shop_union, bg);
            btn_head = new cc.MenuItemImage(resPlist.shop_union_head, resPlist.shop_union_head, this.toSpeak, this);

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_h21shuaixin, gameColor.gold);
            var icon = NumUnit.initImage(750, intro_pos.y, ShopPriceType.getTexture(ShopPriceType.PRICE_CS_UNION), bg);
            icon.scaleX = icon.scaleY = 0.8;
            this._txt_money = NumUnit.initLabel(icon.x + 30, icon.y, bg, 26, gamePlayer.group_point, null, null, 0,0,0);
        }
        else if(this.shop_type == ShopType.SHOP_SHADOW)
        {
            NumUnit.initImage(bg.width/2, bg.height+10, resPlist.shop_title_normal, bg);
            NumUnit.initImage(bg.width/2, bg.height+25, resPlist.shop_shadow, bg, 1);
            btn_head = new cc.MenuItemImage(resPlist.shop_shadow_head, resPlist.shop_shadow_head, this.toSpeak, this);

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_h21shuaixin, gameColor.gold);
            var icon = NumUnit.initImage(750, intro_pos.y, ShopPriceType.getTexture(ShopPriceType.PRICE_SHADOW), bg);
            icon.scaleX = icon.scaleY = 0.8;
            this._txt_money = NumUnit.initLabel(icon.x + 30, icon.y, bg, 26, gamePlayer.dark_arena_point, null, null, 0,0,0);
        }
        else if(this.shop_type == ShopType.SHOP_CS_SHADOW)
        {
            NumUnit.initImage(bg.width/2, bg.height+10, resPlist.shop_title_normal, bg);
            NumUnit.initImage(bg.width/2, bg.height+25, resPlist.shop_cs_shadow, bg, 1);
            btn_head = new cc.MenuItemImage(resPlist.shop_mystery_head, resPlist.shop_mystery_head, this.toSpeak, this);

            NumUnit.initLabel(intro_pos.x, intro_pos.y, bg, 26, LANSTR.ShopNinja_h21shuaixin, gameColor.gold);
            var icon = NumUnit.initImage(745, intro_pos.y + 1, ShopPriceType.getTexture(ShopPriceType.PRICE_CS_SHADOW), bg);
            icon.scaleX = icon.scaleY = 0.7;
            this._txt_money = NumUnit.initLabel(icon.x + 40, icon.y, bg, 26, gamePlayer.cs_dark_arena_point, null, null, 0,0,0);
        }

        btn_head.setPosition(120, bg.height+30);
        menu.addChild(btn_head);
    },

    // 页签
    initTab:function() {

        var scroll_W = 330
        var itemH = 77
        var scroll_H = this._bg.height - 35;

        var all_itemH = (itemH + this.tabgap) * this.shopList.length;      // 全部 items 的总高度
        if(all_itemH < scroll_H)
            all_itemH = scroll_H;

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0.5, 0))
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_itemH));
        var x = this._bg.x - this._bg.width/2 + 35;
        scrollView.setPosition(x, this._bg.y - this._bg.height / 2 +10);
        this.addChild(scrollView, 0);

        var offy = 0
        for(var n = 0; n < this.shopList.length; n++)
        {
            var btn = NumUnit.initButtonUI(resPlist.hire_tap_up, resPlist.hire_tap_up, this.onTableSelect, this);
            btn.scaleX = -1;
            btn.x = 82
            btn.y = all_itemH  - itemH / 2 - (itemH + this.tabgap) * n

            btn.tag = n
            var txt = NumUnit.initLabelBlack(btn.x - 5, btn.y, scrollView, Cache.languageConfig.ShopNinja_labelSize, this.tabName[this.shopList[n]], null, null, 110);       // 页签上的文字
            txt.setLocalZOrder(4);

            if(this._select == n)
            {             
                this.addSelectImge(scrollView, btn);

                offy = (itemH + this.tabgap) * (this.shopList.length - 1 - n)
                offy = offy > (all_itemH - scroll_H) ? all_itemH - scroll_H : offy
            }

            scrollView.addChild(btn);
        }

        var onUpdate = function()
        {

            scrollView.getInnerContainer().setPosition(0, -offy)
        }

        this.scheduleOnce(onUpdate, 0.1);
    },

    addSelectImge: function(node, btn)
    {
        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.hire_tap_down);
        this.sprite_select.scaleX = -1
        this.sprite_select.setPosition(btn.getPosition())

        // 页签上的文字
        this.selectedLabel = NumUnit.initLabelBlack(this.sprite_select.x-Cache.languageConfig.ShopNinja_labelDx+10, this.sprite_select.y, node, Cache.languageConfig.ShopNinja_labelSize, this.tabName[this.shopList[this._select]], gameColor.gold2, null, 110);
        node.addChild(this.sprite_select, 5);
        this.selectedLabel.setLocalZOrder(6);
    },

    // 选择页签
    onTableSelect:function(btn) {
        if(this._select == btn.tag)
            return ;
        // Tab còn khoá thì KHÔNG được đổi state của shop: trước đây `_select`/`shop_type` được gán TRƯỚC
        // khi kiểm cấp rồi `return`, nên bấm một tab bị khoá xong bấm "Làm mới" thì BuyGoods2 vẫn gửi
        // shop_id của shop CŨ trong khi ShopInfo hỏi shop_type MỚI ⇒ danh sách nhảy sang hàng của shop
        // khác (bug #121: Shop Ninja → Làm mới → ra hàng shop Lục Đạo).

        // 商店类型 ID 重定义
        //this.shop_type = this._select+1;
        var shop_type = this.shopList[btn.tag]+1;
        if(shop_type == ShopType.SHOP_NINJA) {
            this.shop_id = ConfigGoods2.ID_SHOP_NINJA;
        }
        else if(shop_type == ShopType.SHOP_MYSTERY) {
            if(gamePlayer.team_lv < ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV) {
                NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV + LANSTR.jiopen);
                return;
            }
            this.shop_id = ConfigGoods2.ID_SHOP_MYSTERY;
        }
        else if(shop_type == ShopType.SHOP_LIUDAO) {
            if(gamePlayer.team_lv < ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV) {
                NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV + LANSTR.jiopen);
                return;
            }
            this.shop_id = ConfigGoods2.ID_SHOP_LIUDAO;
        }
        else if(shop_type == ShopType.SHOP_PK) {
            if(gamePlayer.team_lv < ConfigGlobalVar.ARENA_OPEN_LV) {
                NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.ARENA_OPEN_LV + LANSTR.jiopen);
                return;
            }
            this.shop_id = ConfigGoods2.ID_SHOP_PK;
        }
        else if(shop_type == ShopType.SHOP_WAR) {
            if(gamePlayer.team_lv < ConfigGlobalVar.NINJA_FIGHT_OPEN_LV) {
                NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.NINJA_FIGHT_OPEN_LV + LANSTR.jiopen);
                return;
            }
            this.shop_id = ConfigGoods2.ID_SHOP_WAR;
        }
        else if(shop_type == ShopType.SHOP_UNION) {
            if(gamePlayer.team_lv < ConfigGlobalVar.GROUP_OPEN_LV) {
                NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.GROUP_OPEN_LV + LANSTR.jiopen);
                return;
            }
            this.shop_id = ConfigGoods2.ID_SHOP_UNION;
        }
        else if(shop_type == ShopType.SHOP_SHADOW)
        {
            if(gamePlayer.team_lv < ConfigGlobalVar.DARK_ARENA_OPEN_LV) {
                NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.DARK_ARENA_OPEN_LV + LANSTR.jiopen);
                return;
            }
            this.shop_id = ConfigGoods2.ID_SHOP_SHADOW;
        }
        else if(shop_type == ShopType.SHOP_CS_SHADOW)
        {
            if(gamePlayer.team_lv < ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV) {
                NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV + LANSTR.jiopen);
                return;
            }
            this.shop_id = ConfigGoods2.ID_CS_SHOP_SHADOW;
        }else if(shop_type == ShopType.SHOP_CS_UNION) {
            if(gamePlayer.team_lv < ConfigGlobalVar.GROUP_OPEN_LV) {
                NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.GROUP_OPEN_LV + LANSTR.jiopen);
                return;
            }
            this.shop_id = ConfigGoods2.ID_SHOP_CS_UNION;
        }

        // Đủ điều kiện mở khoá mới đổi tab: _select / shop_type / shop_id luôn đi cùng nhau.
        this._select = btn.tag;
        this.shop_type = shop_type;


        this.sprite_select.setPosition(btn.getPosition())
        this.selectedLabel.setPosition(this.sprite_select.x-Cache.languageConfig.ShopNinja_labelDx+10, this.sprite_select.y)
        this.selectedLabel.setString(this.tabName[this.shopList[this._select]])

        this._bg.removeFromParent();
        this._bg = null;

        // 重新创建页面
        this.initBg();
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_" + this.shop_id]);
    },

    // 更新玩家身上的对应的钱
    updateMoney:function() {
        if(this.shop_type == ShopType.SHOP_PK) {
            this._txt_money.setString(gamePlayer.arena_point);
        } else if(this.shop_type == ShopType.SHOP_WAR) {
            this._txt_money.setString(gamePlayer.ninja_point);
        } else if(this.shop_type == ShopType.SHOP_UNION) {
            this._txt_money.setString(gamePlayer.group_point);
        } else if(this.shop_type == ShopType.SHOP_SHADOW) {
            this._txt_money.setString(gamePlayer.dark_arena_point);
        }
        else if(this.shop_type == ShopType.SHOP_CS_SHADOW) {
            this._txt_money.setString(gamePlayer.cs_dark_arena_point);
        }else if(this.shop_type == ShopType.SHOP_CS_UNION) {
            this._txt_money.setString(gamePlayer.cs_group_point);
        }
    },

    // 点击卖完物品时，显示
    toSpeak:function(str) {
        this._speak_bg.stopAllActions();
        this._txt_speak.stopAllActions();

        if(typeof (str) === "string") {
            this._txt_speak.setString(str);
        } else {
            var dialogs = Config.dialogShop[this.shop_type];
            var len = dialogs.length;
            var index = Math.floor(Math.random()*len);
            var str_new = NumUnit.splitStr(dialogs[index]["text"], 500, null, 24).join('\n');
            this._txt_speak.setString(str_new);
        }
        this._speak_bg.width = 50 + this._txt_speak.getContentSize().width;
        this._speak_bg.height = 26 + this._txt_speak.getContentSize().height;
        this._txt_speak.y = this._speak_bg.height/2;

        this._speak_bg.setOpacity(255);
        this._txt_speak.setOpacity(255);
        var delay = cc.DelayTime.create(4.0);
        var fade = cc.FadeTo.create(1.0, 0);
        this._speak_bg.runAction(cc.Sequence.create(delay, fade));
        this._txt_speak.runAction(cc.Sequence.create(delay.clone(), fade.clone()));
    },

    // 刷新商店
    onRefesh:function() {
        if(!this._good) {
            NumUnit.prompts(LANSTR.ShopNinja_shuaixinyiyongwan);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        }
        var refreshTxt = NumUnit.stringParser(LANSTR.ShopNinja_xuxiaohao, this._good.price, ConfigGoods2.getPriceName(this._good.price_type), this._count);
        NumUnit.confirmNew(refreshTxt, function() {
            if(gamePlayer.vip_lv < this._good.need_vip_lv) {
                NumUnit.prompts(LANSTR.ShopNinja_ViPlevel + this._good.need_vip_lv);
//                SoundManager.playEffect(res.selectNotBgm);
                return;
            }
            if(this.getRefreshMoney(this._good.price_type) < this._good.price) {
                NumUnit.prompts(ConfigGoods2.getPriceName(this._good.price_type) + LANSTR.ShopNinja_buzu);
//                SoundManager.playEffect(res.selectNotBgm);
                return;
            }
            Loading.add();
            Netty.shared().sendPackage(SVRCMD.BuyGoods2, [this.shop_id]);
        }, this, 22);
    },

    // 获得当前金钱数
    getRefreshMoney:function(type) {
        if(type == ConfigGoods2.PRICE_GOLD)
            return gamePlayer.gold;
        else if(type == ConfigGoods2.PRICE_STONE)
            return gamePlayer.stone;
        else if(type == ConfigGoods2.PRICE_WAR)
            return gamePlayer.ninja_point;
        else if(type == ConfigGoods2.PRICE_PK)
            return gamePlayer.arena_point;
        else if(type == ConfigGoods2.PRICE_UNION)
            return gamePlayer.group_point;
        else if(type == ConfigGoods2.PRICE_SHADOW)
            return gamePlayer.dark_arena_point;
        else if(type == ConfigGoods2.PRICE_CS_UNION)
            return gamePlayer.cs_group_point;
    },  


    initScroll:function() {
        if(this.scrollView) {
            this.scrollView.removeFromParent();
            this.scrollView = null;
        }

        var len = this.shopItems.length;
        if(len <= 0)
            return ;
        var all_itemW = (this._itemW + this.gap) * Math.ceil(len/2) - this.gap;      // 全部 honors 的总高度
        if(all_itemW < this.scroll_W)
            all_itemW = this.scroll_W;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        for(var i = 0; i < len; i++) {
            var item = new ShopItemRender(this.shopItems[i], this);
            if(i % 2 == 0)
                item.y = this.scroll_H/2 + 95;
            else
                item.y = this.scroll_H/2 - 105;
            item.x = this._itemW/2 + 10 + (this._itemW + this.gap) * Math.floor(i/2);
            this.scrollView.addChild(item);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(all_itemW, this.scroll_H));
        this.scrollView.setPosition(cc.p(this._bg.x - this.scroll_W/2, this._bg.y - this._bg.height/2 + 20));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(this.scrollView, 2);
    },

    // 检查是否有可卖物品
    checkoutSellItem:function() {
        // J77: chỉ món CÒN số lượng mới là món bán được — dòng amount 0 (túi cũ còn sót) không được
        // hiện trong popup, và tổng tiền = 0 thì không mở popup "Bán Da Thú ngay?".
        var sellItems = [];
        for(var i in gamePlayer.items) {
            if(gamePlayer.items[i].bag_type == ITEMTYPE_SELLMONEY && Number(gamePlayer.items[i].amount) > 0) {
                sellItems.push(gamePlayer.items[i]);
            }
        }

        var arr = [];
        for(var i in sellItems) {
            if(sellItems[i].config.id >= 10040 && sellItems[i].config.id <= 19999)
                continue ;
            arr.push(sellItems[i]);
        }

        var money = 0;
        for(var i = 0; i < arr.length; i++) {
            money += Number(arr[i].amount) * Number(arr[i].config.sell_price || 0);
        }

        if(arr.length > 0 && money > 0) {
            var view = new ShopSellView(arr, this);
            this.addChild(view, 5);
        }
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

var ShopType = {};
ShopType.SHOP_NINJA = 1;        // 木叶忍术店
ShopType.SHOP_MYSTERY = 2;      // 神秘忍者商人
ShopType.SHOP_LIUDAO = 3;       // 六道商人
ShopType.SHOP_PK = 4;           // 竞技场商店
ShopType.SHOP_WAR = 5;          // 忍者争霸战商店
ShopType.SHOP_UNION = 6;        // 工会商店
ShopType.SHOP_SHADOW = 7;       // 影之竞技场商店
ShopType.SHOP_BOREN = 8;        // 博人商店
ShopType.SHOP_CS_SHADOW = 9;         // 跨服影之商店
ShopType.SHOP_CS_UNION = 10;         // 跨服工会商店
