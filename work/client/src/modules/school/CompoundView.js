/**
 * Created by chen36 on 2015/4/2.
 *
 * "秘籍合成"界面
 */
var CompoundView = cc.Layer.extend({

    _property_bg : null,
    _stuff_bg : null,
    _item_H : null,
    _gap : null,
    _scroll_W : null,
    _scroll_H : null,
    _scrollView : null,
    _expTop : null,
    _txt_exp : null,
    _img_head : null,
    _btn_head : null,
    _select_tactic : null,      // 当前准备升级的秘籍
    _nameTxt : null,
    _heroNameTxt : null,        // 当前所装备英雄
    _lvTxt : null,
    _intorTxt : null,
    _tactic_arr : null,         // 被选择做材料的秘籍数组（即玩家所有秘籍排除准备要升级秘籍）
    _tactic_unequipped_arr : null,  // _tactic_arr中再排除已装备后剩下的秘籍数组

    _last_lv:0,         // 上一等级
    _virtual_lv:0,      // 虚拟等级
    _virtual_exp:0,     // 虚拟经验
    _move_lv:0,         // 动态等级
    _move_exp:0,        // 动态经验
    _virtual_exp_all:0, // 所有虚拟经验
    _virtual_exp_out:0, // 满级时多出的经验
    _moving:0,          // 1加经验 -1减经验 0
    _now_move:0,        // 当前加减经验情况

    _updateLevelEffect : null,

    _upPageBtn : null,      // 上一页按钮
    _downPageBtn : null,    // 下一页按钮
    _totalPage : null,      // 总页数
    _currentPage : null,    // 当前页数
    _totalData : null,      // 秘籍总数据
    _curData : null,        // 当前页秘籍数据
    _pageTxt : null,        // 页码

    ctor : function() {
        this._super();

        this._item_H = 90 * 0.8;
        this._gap = 10;
        this._scroll_W = 650;
        this._scroll_H = 220;

        for(var i in gamePlayer.tactics) {
            gamePlayer.tactics[i].bcancel = false;
        }

        var arr = [];
        var tactics = Tactic.getAllTactics();
        var expIds = [30104, 30105, 30106, 30107];
        for(var i in tactics) {
            if(expIds.indexOf(tactics[i].equipId) === -1)
                arr.push(tactics[i]);
        }
        this._select_tactic = arr.length > 0 ? arr[0] : null;

        this.getAssistTactic();

        this.init_bg();
        this.init_scroll();
        this.commitData();
    },

    init_bg : function () {
        this._property_bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2 + 75, 870, 170, this, 16);
        this._stuff_bg = NumUnit.initScale9Sprite(this._property_bg.x - 60, this._property_bg.y - 220, 750, 240, this, 16);
        //NumUnit.initImage(this._property_bg.x - this._property_bg.width/2 + 80, this._property_bg.y + this._property_bg.height/2 + 15, SchoolRes.needup_img, this);
        //NumUnit.initImage(this._stuff_bg.x - this._stuff_bg.width/2 + 60, this._stuff_bg.y + this._stuff_bg.height/2 + 15, SchoolRes.chooseMaterial_img, this);

        //this._select_head_img = NumUnit.initImage(this._property_bg.x-this._property_bg.width/2 + 80, this._property_bg.y + this._property_bg.height/2 - 60, SchoolRes.school_selectHead, this, 1);
        //this._select_head_img.setScale(0.85);
        // 选择秘籍按钮
        var select_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onChoose, this);
        select_btn.setPosition(this._property_bg.x-this._property_bg.width/2 + 80, this._property_bg.y + this._property_bg.height/2 - 140);
        NumUnit.initLabelYellow(select_btn.width/2, select_btn.height/2, select_btn, 26, LANSTR.SchoolView_xuanzemiji);
        select_btn.setScale(0.8);
        // 合成按钮
        var upgrade_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toUpgrade, this);
        upgrade_btn.setPosition(this._stuff_bg.x + 455, this._stuff_bg.y-30);
        NumUnit.initLabelYellow(upgrade_btn.width/2, upgrade_btn.height/2, upgrade_btn, 26, LANSTR.SchoolView_hecheng);

        // 选择所有
        var select_all_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.selectAll, this);
        select_all_btn.setPosition(this._stuff_bg.x + 455, this._stuff_bg.y+50);
        NumUnit.initLabelYellow(select_all_btn.width/2, select_all_btn.height/2, select_all_btn, 24, LANSTR.SchoolView_select_all);

        // 上一页
        this._upPageBtn = new cc.MenuItemImage(SchoolRes.school_btn_Left, SchoolRes.school_btn_Left_down, this.onUpPage, this);
        this._upPageBtn.setPosition(this._stuff_bg.x - 340, this._stuff_bg.y);
        this._upPageBtn.setVisible(false);
        // 下一页
        this._downPageBtn = new cc.MenuItemImage(SchoolRes.school_btn_Left, SchoolRes.school_btn_Left_down, this.onDownPage, this);
        this._downPageBtn.setPosition(this._stuff_bg.x + 340, this._upPageBtn.y);
        this._downPageBtn.setScaleX(-1);
        this._downPageBtn.setVisible(false);

        var menu = cc.Menu.create(select_btn, upgrade_btn, select_all_btn, this._upPageBtn, this._downPageBtn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        // 页码
        this._pageTxt = NumUnit.initLabel(this._stuff_bg.x, this._stuff_bg.y - this._stuff_bg.height/2 - 10, this, 24, "", null, null, 0, 0);

        // 秘籍名
        this._nameTxt = NumUnit.initLabel(this._property_bg.x - 270, this._property_bg.y + 70, this, 24, "", null, null, 150, 0, 0, 1);
        // 英雄名
        this._heroNameTxt = NumUnit.initLabel(this._nameTxt.x, this._nameTxt.y - 55, this, 24, "", null, null, 0, 0, 0, 1);
        // 等级
        this._lvTxt = NumUnit.initLabelBlack(this._property_bg.x-this._property_bg.width/2 + 40, this._property_bg.y + this._property_bg.height/2 - 80, null, 24, "", null, null, 0, 0, 0, 1);
        this.addChild(this._lvTxt, 1);
        // 属性
        this._propertyTxt = NumUnit.initLabel(this._property_bg.x - 110, this._nameTxt.y, this, 22, "", null, null, 0, 0, 0, 1);
        // 介绍
        //this._intorTxt = NumUnit.initLabel(this._property_bg.x + 120, this._nameTxt.y, this, 20, "", null, null, 300, 0, 0, 1);

        // 添加经验条
        this.addExpFloor();

        // 更新要升级秘籍数据
        EventDispatcher.shared().addListener(EventConst.chooseTactic, function (cmd, data) {
            for(var i in gamePlayer.tactics) {
                gamePlayer.tactics[i].bcancel = false;
            }
            this._select_tactic = data;
            this._last_lv = this._select_tactic.level;
            CompoundView.use_tactics = [];
            this.commitData();
            this.getAssistTactic();
            this.updateScroll();
            this.updateExp();
        }, this);

        // 材料喂养更新
        EventDispatcher.shared().addListener(EventConst.updateCompoundTactic, function (cmd, data) {
            this._move_exp = this._virtual_exp;
            this._move_lv = this._virtual_lv;   // 重置移动中的经验等级
            if(data[0] > 0)
                this._now_move = 1;
            else
                this._now_move = -1;

            var upgradeExp = 0; // 升到现在的等级所需要的经验
            for(var i = 1; i < data[1].level; i++) {
                upgradeExp += Config.equip_level[i][data[1].equipData.quality].exp
            }

            this._virtual_exp += data[0] * (data[1].equipData.forge_coin + data[1].curExp + upgradeExp);
            this._virtual_exp_all += data[0] * (data[1].equipData.forge_coin + data[1].curExp + upgradeExp);

            if(this._virtual_exp_out > 0) {
                this._virtual_exp_out += data[0] * (data[1].equipData.forge_coin + data[1].curExp + upgradeExp);
                if(this._virtual_exp_out > 0) {
                    this.updateExpVirtual();
                    return ;
                } else {
                    this._virtual_exp_out = 0;
                }
            }

            // 超出最大经验
            while (this._virtual_exp >= Config.equip_level[this._virtual_lv][this._select_tactic.equipData.quality].exp) {
                this._virtual_exp -= Config.equip_level[this._virtual_lv][this._select_tactic.equipData.quality].exp;
                this._virtual_lv += 1;
                if(this._virtual_lv >= this._getMaxLevel()) {
                    CompoundView.max_level = true;
                    this._virtual_exp_out = this._virtual_exp;
                    this._virtual_lv = this._getMaxLevel();
                    break;
                }
            }

            // 降经验
            while (this._virtual_exp < 0) {
                CompoundView.max_level = false;
                this._virtual_exp = Config.equip_level[this._virtual_lv-1][this._select_tactic.equipData.quality].exp + this._virtual_exp;
                this._virtual_lv -= 1;
            }

            this.updateExpVirtual();

        }, this);

        // 当直接完成忍术训练后得到新秘籍，更新秘籍
        EventDispatcher.shared().addListener(EventConst.updateTactics, function () {
            var tactics = Tactic.getAllTactics()
            if(tactics.length == 1 && tactics[0].equipId != 30105) {
                this._select_tactic = tactics[0];
            }
            //CompoundView.use_tactics = [];
            this.commitData();
            this.getAssistTactic();
            this.updateScroll();
            //this.updateExp();
        }, this);

        // Inventory pushes arrive after Player has updated its instance cache.
        // J417: ghép N bí kíp ⇒ server đẩy N gói DeleteSecret + 1 Secret LIỀN NHAU (25/11 pid 21: 283 gói). Trước đây
        // MỖI gói sắp xếp lại cả kho + dựng lại 21 ô ⇒ ~18 ms/gói, máy yếu 10–25 s đứng hình dưới Loading rồi trắng màn.
        // Nay gói chỉ đánh dấu bẩn; làm mới MỘT lần sau khi chuỗi gói dừng 0.12 s (hoặc ngay khi reply UpgradeSecret tới).
        EventDispatcher.shared().addListener(SVRCMD.Secret, this.queueInventoryRefresh, this);
        EventDispatcher.shared().addListener(SVRCMD.DeleteSecret, this.queueInventoryRefresh, this);
        // 穿上或卸下秘籍后，更新材料滚动条
        EventDispatcher.shared().addListener(EventConst.TacticRefresh, function () {
            //CompoundView.use_tactics = [];
            this.commitData();
            this.getAssistTactic();
            this.updateScroll();
            //this.updateExp();
        }, this);
    },

    // 初始化选择材料滚动条
    init_scroll : function () {
        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setPosition(50, 13);
        this._stuff_bg.addChild(this._scrollView);

        this.setData();
    },

    setData : function () {
        if(this._totalPage > 1){
            if(this._currentPage == 1) {
                this._upPageBtn.setVisible(false);
                this._downPageBtn.setVisible(true);
            } else if(this._currentPage == this._totalPage) {
                this._upPageBtn.setVisible(true);
                this._downPageBtn.setVisible(false);
            } else {
                this._upPageBtn.setVisible(true);
                this._downPageBtn.setVisible(true);
            }
        }

        this._pageTxt.setString(this._currentPage + "/" + this._totalPage);

        this._scrollView.removeAllChildren();
        var len = this._curData.length;
        var all_scroll_height = (this._item_H + this._gap) * Math.ceil(len/7);
        if(all_scroll_height < this._scroll_H)
            all_scroll_height = this._scroll_H;

        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_scroll_height));

        this._curItems= [];
        for(var i = 0; i < len; i++)
        {
            var item = new CompoundItemRender(this._curData[i]);
            if(!this._select_tactic) {
                item._btn_item.setEnabled(false);
                item._icon_del.setEnabled(false);
            }
            item.anchorX = item.anchorY = 0.5;
            item.scaleX = item.scaleY = 0.8;
            item.setPosition(this._scroll_W * (i%7*3 + 2) / 22, all_scroll_height - this._item_H/2 - this._gap - (this._item_H + this._gap) * Math.floor(i/7));
            this._scrollView.addChild(item);
            this._curItems.push(item)
        }
    },

    // 更新选择材料滚动条
    updateScroll : function () {
        if(this._scrollView) {
            this._scrollView.removeAllChildren();
        }

        if(this._totalPage > 1){
            if(this._currentPage == 1) {
                this._upPageBtn.setVisible(false);
                this._downPageBtn.setVisible(true);
            } else if(this._currentPage == this._totalPage) {
                this._upPageBtn.setVisible(true);
                this._downPageBtn.setVisible(false);
            } else {
                this._upPageBtn.setVisible(true);
                this._downPageBtn.setVisible(true);
            }
        }
        else{
            this._upPageBtn.setVisible(false);
            this._downPageBtn.setVisible(false);
        }

        this._pageTxt.setString(this._currentPage + "/" + this._totalPage);

        var len = this._curData.length;
        var all_scroll_height = (this._item_H + this._gap) * Math.ceil(len/7);
        if(all_scroll_height < this._scroll_H)
            all_scroll_height = this._scroll_H;

        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_scroll_height));


        this._curItems= [];
        for(var i = 0; i < len; i++)
        {
            var item = new CompoundItemRender(this._curData[i]);
            if(!this._select_tactic) {
                item._btn_item.setEnabled(false);
                item._icon_del.setEnabled(false);
            }
            item.anchorX = item.anchorY = 0.5;
            item.scaleX = item.scaleY = 0.8;
            item.setPosition(this._scroll_W * (i%7*3 + 2) / 22, all_scroll_height - this._item_H/2 - this._gap - (this._item_H + this._gap) * Math.floor(i/7));
            this._scrollView.addChild(item);
            this._curItems.push(item)
        }

    },

    /**
     * 上一页
     */
    onUpPage : function () {
        this._currentPage--;
        this._curData = this._totalData[(this._currentPage-1)];
        this.setData();

    },

    /**
     * 下一页
     */
    onDownPage : function () {
        this._currentPage++;
        this._curData = this._totalData[(this._currentPage-1)];
        this.setData();
    },

    commitData : function () {
        if(!this._select_tactic)
            return;

        this._last_lv = this._select_tactic.level;
        // 需要升级的秘籍图标
        this.onSelectCheats(this._select_tactic);
        this._nameTxt.setString(this._select_tactic.equipData.name);
        if(this._select_tactic.heroId > 0) {
            for(var i in gamePlayer.getHeros) {
                if(this._select_tactic.heroId == gamePlayer.getHeros[i].config.id) {
                    this._heroNameTxt.setString(gamePlayer.getHeros[i].config.name);
                    break;
                }
            }
        } else {
            this._heroNameTxt.setString("");
        }
        this._lvTxt.setString("Lv" + this._select_tactic.level);
        var property_txt = Tactic.getTacticProperty(this._select_tactic, this._select_tactic.level);
        this._propertyTxt.setString(property_txt);

        // 介绍
        if(this._intorTxt) {
            this._intorTxt.removeFromParent();
            this._intorTxt = null;
        }
        var intro = this._select_tactic.equipData.intro;
        this._intorTxt = NumUnit.initLabel(this._property_bg.x + 120, this._nameTxt.y, this, 20, intro, null, null, 300, 95, 0, 1);
    },

    onSelectCheats : function (data) {
        if(!data) return;
        if(!this._img_head && !this._btn_head) {
            this._img_head = NumUnit.initImage(this._property_bg.x-this._property_bg.width/2 + 80, this._property_bg.y + this._property_bg.height/2 - 60, "#equip_" + data.equipData.id + ".jpg", this);
            this._btn_head = NumUnit.initButtonUI("#item_frame_" + data.equipData.quality + ".png", "#item_frame_" + data.equipData.quality + ".png", this.onChoose, this);
            this._btn_head.setPosition(this._img_head.x, this._img_head.y);
            this.addChild(this._btn_head);

            //NumUnit.initLabel(this._img_head.x, this._img_head.y - 80, this, 20, LANSTR.CompoundView_changepictrue);
        } else {
            this._img_head.setSpriteFrame("equip_" + data.equipData.id + ".jpg");
            this._btn_head.loadTextureNormal("item_frame_" + data.equipData.quality + ".png", ccui.Widget.PLIST_TEXTURE);
            this._btn_head.loadTexturePressed("item_frame_" + data.equipData.quality + ".png", ccui.Widget.PLIST_TEXTURE);
        }
    },

    onChoose : function () {
        var tactic_arr = [];
        var expIds = [30104, 30105, 30106, 30107];
        var tactics = Tactic.getAllTactics();
        for(var i in tactics) {
            if(expIds.indexOf(tactics[i].equipId) === -1)
                tactic_arr.push(tactics[i]);
        }

        if(tactic_arr.length <= 1) {
            NumUnit.prompts(LANSTR.CompoundView_nomoremijikexuan);
            return;
        }

        var layer = new CompoundSelectTacticView(this._select_tactic);
        this.addChild(layer, 2);
    },

    // 添加经验条
    addExpFloor : function () {
        var expBottom = this._expBottom = NumUnit.initImage(this._property_bg.x + 80, this._property_bg.y - 45, SchoolRes.school_exp_bg, this);

        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(SchoolRes.school_exp));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = expBottom.x;
        this._expTop.y = expBottom.y;
        this._expTop.midPoint = cc.p(0, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this._expTop.setPercentage(0);
        this.addChild(this._expTop);

        this._txt_exp = NumUnit.initLabel(expBottom.x, expBottom.y, this, 22, "0/0");
        this._txt_exp.setLocalZOrder(1);

        this.updateExp();
    },

    // 更新经验条
    updateExp : function () {
        if(!this._select_tactic)
            return;

        if(this._select_tactic.level >= this._getMaxLevel())
            CompoundView.max_level = true;
        else
            CompoundView.max_level = false;

        if(CompoundView.max_level) {
            this._expTop.setPercentage(100);
            this._txt_exp.setString("-/-");
        } else {
            var totalExp = Config.equip_level[this._select_tactic.level][this._select_tactic.equipData.quality].exp;
            this._expTop.setPercentage(this._select_tactic.curExp/totalExp * 100);
            this._txt_exp.setString(this._select_tactic.curExp + "/" + totalExp);
        }

        // 重新初始化 虚拟经验等级
        this._virtual_lv = this._move_lv = this._select_tactic.level;
        this._virtual_exp = this._move_exp = this._select_tactic.curExp;
        this._virtual_exp_all = 0;
        this._virtual_exp_out = 0;
        this._last_lv = this._select_tactic.level;
    },

    // 更新经验条 (虚拟)
    updateExpVirtual : function () {
        this.updateExpLine();
        this.commitData();

        this._lvTxt.setString("Lv" + this._virtual_lv);
        var property_txt = Tactic.getTacticProperty(this._select_tactic, this._virtual_lv);
        this._propertyTxt.setString(property_txt);
    },

    // 动态更新经验条
    updateExpLine:function() {
        if(this._moving == this._now_move)
            return ;
        if(this._moving > 0)
            this.unschedule(this.upExp);
        else if(this._moving < 0)
            this.unschedule(this.downExp);

        this._moving = this._now_move;
        if(this._moving > 0) {
            this.schedule(this.upExp, 0.02);
        } else {
            if(this._virtual_exp_out > 0)   // 总经验超出最大
                this._moving = 0;
            else
                this.schedule(this.downExp, 0.02);
        }
    },

    // 加经验
    upExp:function() {
        if(!this._select_tactic || !this._select_tactic.equipData) return;
        var maxLevel = this._getMaxLevel();
        if(this._move_lv >= maxLevel) {
            this.unschedule(this.upExp);
            this._moving = 0;
            this._move_exp = 0;
            this._expTop.setPercentage(100);
            this._txt_exp.setString("-/-");
            return;
        }

        var quality = this._select_tactic.equipData.quality;
        var maxExp = (Config.equip_level[this._move_lv] && Config.equip_level[this._move_lv][quality]) ? Config.equip_level[this._move_lv][quality].exp : 0;
        if(maxExp <= 0) {
            this.unschedule(this.upExp);
            this._moving = 0;
            this._expTop.setPercentage(100);
            this._txt_exp.setString("-/-");
            return;
        }

        this._move_exp += maxExp/20;
        if(this._move_exp >= this._virtual_exp || this._virtual_exp_out > 0)
        {
            if(this._move_lv >= this._virtual_lv) {
                this.unschedule(this.upExp);
                this._moving = 0;
                this._move_exp = this._virtual_exp;
                this._move_lv = this._virtual_lv;
                if(this._move_lv >= maxLevel) {
                    this._expTop.setPercentage(100);
                    this._txt_exp.setString("-/-");
                    return;
                }
            } else if(this._move_exp >= maxExp) {
                this._move_exp = 0;
                this._move_lv++;
                if(this._move_lv >= maxLevel) {
                    this.unschedule(this.upExp);
                    this._moving = 0;
                    this._move_exp = maxExp;
                    this._expTop.setPercentage(100);
                    this._txt_exp.setString("-/-");
                    return ;
                }
            }
        } else if(this._move_exp >= maxExp && this._move_lv < maxLevel) {
            this._move_exp = 0;
            this._move_lv++;
        }

        this._expTop.setPercentage(this._move_exp/maxExp * 100);
        this._txt_exp.setString(parseInt(this._move_exp) + "/" + maxExp);
    },

    // 减经验
    downExp:function() {
        if(this._move_lv >= this._getMaxLevel())
            this._move_lv--;
        var maxExp = Config.equip_level[this._move_lv][this._select_tactic.equipData.quality].exp;    // 当前动态等级最大经验
        this._move_exp -= maxExp/20;
        if(this._move_exp <= this._virtual_exp) {
            if(this._move_lv <= this._virtual_lv) {
                this.unschedule(this.downExp);
                this._moving = 0;
                this._move_exp = this._virtual_exp;
                this._move_lv = this._virtual_lv;
            } else if(this._move_exp < 0) {
                this._move_lv--;
                this._move_exp = maxExp = Config.equip_level[this._move_lv][this._select_tactic.equipData.quality].exp;
            }
        }

        this._expTop.setPercentage(this._move_exp/maxExp * 100);
        this._txt_exp.setString(parseInt(this._move_exp) + "/" + maxExp);
    },

    selectAll : function(){
        var len = this._curItems.length;
        for(var i = 0; i < len; i++)
        {
            if(CompoundView.max_level)
            {
                break;
            }

            var item = this._curItems[i];
            item.onSelect();
        }

        // var len = this._curItems.length;
        // for(var i = 0; i < len; i++)
        // {
        //     var item = this._curItems[i];
        //     item.onDel();
        // }
    },

    _getMaxLevel: function() {
        return SchoolConst.getTacticMaxLevel(this._select_tactic.equipData.quality);
    },

    toUpgrade : function () {
        cc.log("升级");

        if(this._select_tactic && this._select_tactic.level >= this._getMaxLevel()) {
            NumUnit.prompts(LANSTR.CompoundView_mijiyidaozuigaodengji);
            return;
        }

        if(CompoundView.use_tactics.length == 0) {
            NumUnit.prompts(LANSTR.CompoundView_xuanzecailiao);
            return;
        }

        // 判断待消耗材料是否为已装备材料
        var tactics = Tactic.getAllTactics()
        for(var k in tactics) {
            for(var u in CompoundView.use_tactics) {
                if(tactics[k].id == CompoundView.use_tactics[u] && tactics[k].status == SchoolConst.TACTIC_PUTON)  {
                    NumUnit.prompts(LANSTR.CompoundView_yizhuangbeimijibunengzuoweicailiao);
                    return;
                }
            }
        }

        var tactic_id = "";
        for(var i in CompoundView.use_tactics) {
            if(i == (CompoundView.use_tactics.length - 1))
                tactic_id += CompoundView.use_tactics[i];
            else
                tactic_id += CompoundView.use_tactics[i] + ","
        }
        EventDispatcher.shared().addListener(SVRCMD.UpgradeSecret, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeSecret);
            Loading.remove();
            this.flushInventoryRefresh();   // J417: các push của lệnh này đã tới trước reply
            CompoundView.use_tactics = [];
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            // 播放升级效果
            if(this._last_lv < this._select_tactic.level) {
                if(this._updateLevelEffect) {
                    this._updateLevelEffect.visible = true;
                    this._updateLevelEffect.gotoAndPlay("effect");
                } else {
                    this._updateLevelEffect = NumUnit.onEffectOnce(this, this._img_head.x, this._img_head.y, "skeleton_effect_school_tactic_upgrade", "texture_effect_school_tactic_upgrade", "effect_school_tactic_upgrade");
                }
            }

            this.updateExp();
            this.getAssistTactic();
            this.updateScroll();
            this.commitData();
            EventDispatcher.shared().dispatchEvent(EventConst.TacticUpgrade);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UpgradeSecret, [this._select_tactic.id, tactic_id]);
    },

    // J417: gom push Secret/DeleteSecret — xem chú thích ở ctor.
    queueInventoryRefresh: function(cmd, data) {
        if(data && pkgReader.getPkgError(data)) return;
        // Debounce đuôi 0.12 s: gói tới rải rác mỗi khung một gói vẫn chỉ làm mới 1 lần; reply UpgradeSecret xả ngay.
        this._refreshQueued = true;
        this.unschedule(this.flushInventoryRefresh);
        this.scheduleOnce(this.flushInventoryRefresh, 0.12);
    },
    flushInventoryRefresh: function() {
        if(!this._refreshQueued) return;
        this._refreshQueued = false;
        this.unschedule(this.flushInventoryRefresh);
        this.refreshInventoryMaterials();
    },
    refreshInventoryMaterials: function(cmd, data) {
        if(data && pkgReader.getPkgError(data)) return;
        var tactics = Tactic.getAllTactics();
        var selected = null;
        var first = null;
        for(var i = 0; i < tactics.length; i++) {
            if(tactics[i].equipId == 30105) continue;
            if(!first) first = tactics[i];
            if(this._select_tactic && tactics[i].id == this._select_tactic.id) selected = tactics[i];
        }
        if(!selected) {
            this._select_tactic = first;
            CompoundView.use_tactics = [];
            this.commitData();
        } else this._select_tactic = selected;
        this.getAssistTactic();
        this.updateScroll();
    },
    // 获得被选择做材料的秘籍数组（即玩家所有秘籍排除准备要升级秘籍）
    getAssistTactic : function () {
        this._tactic_arr = [];
        var tactics = Tactic.getAllTactics()
        
        for(var i in tactics) {
            if(!this._select_tactic || this._select_tactic.id != tactics[i].id)
                this._tactic_arr.push(tactics[i]);
        }

        this._tactic_unequipped_arr = [];
        for(var j in this._tactic_arr) {
            if(this._tactic_arr[j].status == SchoolConst.TACTIC_DISCHARGE)
                this._tactic_unequipped_arr.push(this._tactic_arr[j]);
        }

        Tactic.onSortTactics(this._tactic_arr);
        Tactic.onSortTactics(this._tactic_unequipped_arr);

        this._currentPage = 1;
        this._totalPage = Math.floor(this._tactic_unequipped_arr.length / 21) + 1;
        this._totalData = [];
        var arr;
        for(var j = 0; j < this._totalPage; j++) {
            arr= [];
            var len = 21;
            if(j == (this._totalPage -1)) {
                len = this._tactic_unequipped_arr.length - 21*(this._totalPage -1);
            }
            for(var i = 0; i < len; i++) {
                arr.push(this._tactic_unequipped_arr[j*21+i]);
            }
            this._totalData.push(arr);
        }
        this._curData = this._totalData[(this._currentPage-1)];
    },

    onExit : function() {
        if(this._property_bg)
            cc.eventManager.removeListeners(this._property_bg);
        if(this._stuff_bg)
            cc.eventManager.removeListeners(this._stuff_bg);

        if(this._updateLevelEffect) {
            juggler.remove(this._updateLevelEffect);
        }

        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

CompoundView.max_level = false;         // 当前秘籍达到最大等级
CompoundView.use_tactics = [];          // 当前喂养所添加的所有材料


