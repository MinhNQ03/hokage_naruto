/**
 * Created by Administrator on 2014/5/17.
 *
 *  所有忍者 界面 ...阵容
 */

var NinjaMainLayer;
NinjaMainLayer = BaseLayer.extend({
    _targe: null,
    scrollView: null,
    scrollBg: null,
    scroll_hua: null,        // 滑条
    hua_bg: null,            // 滑条背景
    sprite_select: null,    // 页签选中时，加一层图在上面
    sprite_select_txt: null, // 页签选中文字

    _select: 0,             // 当前选中页签
    _heroH: 136,            // 单个 hero item 的高度
    gap: 10,                // 滚动条各元素间距
    TXT_HEIGHT: 100,        // 中间文字高度
    scroll_W: 0,            // 滚动条宽 高
    scroll_H: 0,

    arr_getHeros: null,   // 已得忍者
    arr_noHeros: null,    // 未得忍者

    //    tabName: ["全部", "前排", "中排", "后排"],
    tabName: [],

    ctor: function(targe) {
        this.onEase = false;
        this._super();

        this.tabName.push(LANSTR.NinjaMainLayer_tabName01);
        this.tabName.push(LANSTR.NinjaMainLayer_tabName02);
        this.tabName.push(LANSTR.NinjaMainLayer_tabName03);
        this.tabName.push(LANSTR.NinjaMainLayer_tabName04);

        this._targe = targe;
        this._select = Hero.TROOP_ALL;
        MAINSCENE.currentViewStatus = MAINSCENE.NINJA_VIEW;

        this.initScrollBg();

        EventDispatcher.shared().addListener(SVRCMD.BeastInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BeastInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            var beasts = data.data["Beasts"];
            for (var id in beasts)
            {
                for (var hero_id in gamePlayer.getHeros)
                {
                    var hero = gamePlayer.getHeros[hero_id];
                    if (hero.id == id)
                    {
                        hero.beasts = [];
                        for (var i in beasts[id])
                        {
                            hero.beasts[beasts[id][i]["beast_id"]] = new Tails(Config.beast[beasts[id][i]["beast_id"]][beasts[id][i]["lv"]]);
                            hero.beasts[beasts[id][i]["beast_id"]].exp = beasts[id][i]["exp"];
                        }
                        break;
                    }
                }
            }

            this.initHero();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BeastInfo, []);
    },

    // 背景与页签
    initScrollBg: function() {
        this.scrollBg = cc.Sprite.create(resPlist.ninjia_bg);
        this.scrollBg.x = WINSIZE.width / 2 - 60;
        this.scrollBg.y = WINSIZE.height / 2 - 20;
        this.addChild(this.scrollBg, 1);

        this.scroll_W = this.scrollBg.width - 60;
        this.scroll_H = this.scrollBg.height - 50;

        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose);

        // 滑条
        this.hua_bg = cc.LayerColor.create(cc.color.BLACK, 3, this.scroll_H);
        this.hua_bg.setPosition(26, 27);
        this.scrollBg.addChild(this.hua_bg);
        this.scroll_hua = NumUnit.initImage(23, this.scrollBg.height - 23, UiRes.scroll_hua, this.scrollBg, 1, 0, 1);
        this.hua_bg.setOpacity(0);
        this.scroll_hua.setOpacity(0);

        // 页签
        var table_select = cc.Menu.create();
        for (var i = 0; i < 4; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this.scrollBg.x + this.scrollBg.width / 2 + btn.width - 35;
            btn.y = this.scrollBg.y + this.scrollBg.height / 2 - 90 * (i + 1);
            btn.tag = Hero.TROOP_ALL + i;
            NumUnit.initLabel(btn.width - Cache.languageConfig.NinjaMainLayer_labelDx, btn.height / 2, btn, Cache.languageConfig.NinjaMainLayer_labelSize, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
            table_select.addChild(btn);
        }
        table_select.setPosition(0, 0);
        this.addChild(table_select, 0);

        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.scrollBg.y + this.scrollBg.height / 2 - 90 * (this._select + 1);
        // 页签上的文字
        this.sprite_select_txt = NumUnit.initLabel(this.sprite_select.width - Cache.languageConfig.NinjaMainLayer_labelDx, this.sprite_select.height / 2, this.sprite_select, Cache.languageConfig.NinjaMainLayer_labelSize, this.tabName[0], null, null, 0, 0, 1);
        this.addChild(this.sprite_select, 3);

        // 召唤忍者（魂魄满时才用）
        var _this = this;
        EventDispatcher.shared().addListener(EventConst.callSoul, function(cmd, data) {
            var isNew = false;
            for (var i in _this.arr_getHeros)
            {
                if (_this.arr_getHeros[i].id == data.data.hero.hero_id)
                {
                    _this.arr_getHeros.splice(i, 1);
                    isNew = true;
                    break;
                }
            }
            if (!isNew)
                return;
            var hero = new Hero(Config.hero[data.data.hero.hero_id]);
            hero.initUpdate(data.data.hero);
            hero.status = Hero.HERO_HAD;
            _this.arr_getHeros.push(hero);

            var showHero = new BoxShowHero(hero);
            cc.director.getRunningScene().addChild(showHero, 5);

            //NumUnit.prompts("成功召唤：" + hero.config.name);
        }, this);

        // 刷新所有英雄
        EventDispatcher.shared().addListener(EventConst.updateNinjaView, function(cmd, data) {
            _this.initHero();
        }, this);

        // 监听觉醒事件
        EventDispatcher.shared().addListener(EventConst.updateNinjaMainView, function(cmd, data) {
            _this.initNinja();
        }, Delgate.delgate_SkillView);

        this.schedule(this.onDisappear, 0.02);
    },

    onDisappear: function() {
        var op = this.scroll_hua.getOpacity();
        if (op == 0)
            return;
        op -= 10;
        op = op < 0 ? 0 : op;
        this.hua_bg.setOpacity(op);
        this.scroll_hua.setOpacity(op);
    },

    // 初始化英雄数据
    initHero: function() {

        this.arr_getHeros = [];
        this.arr_noHeros = [];

        for (var i in gamePlayer.getHeros)
        {
            this.arr_getHeros.push(gamePlayer.getHeros[i].getUnzipObj());
        }
        for (var i in gamePlayer.unGetHeros)
        {
            this.arr_noHeros.push(gamePlayer.unGetHeros[i]);
        }

        // 已召唤 品质 等级排序
        this.arr_getHeros.sort(function(hero_1, hero_2) {
            if (hero_1.quality.quality > hero_2.quality.quality)
            {
                return -1;
            } else if (hero_1.quality.quality == hero_2.quality.quality)
            {
                return hero_1.level < hero_2.level ? 1 : -1;
            } else
            {
                return 1;
            }
        });

        // 魂魄足够时加到已召唤 arr_getHeros 中
        for (var i = this.arr_noHeros.length - 1; i >= 0; i--)
        {
            this.arr_noHeros[i].soul = gamePlayer.findSoulNum(this.arr_noHeros[i].id);
            if (this.arr_noHeros[i].soul >= this.arr_noHeros[i].config.sum_soul)
            {
                var arr = this.arr_noHeros.splice(i, 1);
                this.arr_getHeros.unshift(arr[0]);
            }
        }

        // 未召唤 魂魄排序
        this.arr_noHeros.sort(function(hero_1, hero_2) {
            return hero_1.soul < hero_2.soul ? 1 : -1;
        });

        this.initNinja();
    },

    // 按类型显示忍者
    initNinja: function() {

        // 按类型分配 Hero
        var arr_getHero = [];
        var arr_noHero = [];
        for (var i in this.arr_getHeros)
        {
            if ((this._select == Hero.TROOP_ALL) || (this._select == this.arr_getHeros[i].config.type))
            {
                arr_getHero.push(this.arr_getHeros[i]);
            }
        }

        for (var i in this.arr_noHeros)
        {
            if ((this._select == Hero.TROOP_ALL) || (this._select == this.arr_noHeros[i].config.type))
            {
                arr_noHero.push(this.arr_noHeros[i]);
            }
        }

        var get_num = arr_getHero.length;   // 已得忍者数
        var getno_num = arr_noHero.length;  // 未得忍者数
        var heroH = this._heroH;            // 单个 hero item 的高度
        var all_heroH = (heroH + this.gap) * (Math.ceil(get_num / 2) + Math.ceil(getno_num / 2)) + this.TXT_HEIGHT;  // 全部 heroes 的总高度

        // 切换页签时先删除之前的
        var offY = 0;
        if (this.scrollView)
        {
            offY = this.scrollView.getInnerContainerSize().height + this.scrollView.getInnerContainer().getPositionY();
            this.scrollView.removeFromParent();
        }

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        //this.scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        // 已得
        for (var i = 0; i < get_num; i++)
        {
            var getHero = new HeroItemRender(arr_getHero, i, this._targe);
            if (i % 2 == 0)
                getHero.x = this.scroll_W / 4;
            else
                getHero.x = this.scroll_W / 4 * 3;
            getHero.y = all_heroH - heroH / 2 - 5 - (heroH + this.gap) * parseInt(i / 2); // 从上往下排, 最后一个 pos(0,0)

            this.scrollView.addChild(getHero);
        }

        // 中间 未得文字
        var kuang_wen = NumUnit.initImage(this.scroll_W / 2, all_heroH - 5 - (heroH + this.gap) * Math.ceil(get_num / 2) - 60, resPlist.kuang_wen, this.scrollView);
        NumUnit.initLabelWithStrParser(kuang_wen.width / 2, kuang_wen.height / 2, kuang_wen, LANSTR.NinjaMainLayer_nogetheros);

        // 未得
        for (var j = 0; j < getno_num; j++)
        {
            var getnoHero = new HeroItemRender(arr_noHero, j, this._targe);

            if (j % 2 == 0)
                getnoHero.x = this.scroll_W / 4;
            else
                getnoHero.x = this.scroll_W / 4 * 3;
            getnoHero.y = all_heroH - 5 - ((heroH + this.gap) * Math.ceil(get_num / 2) + 100) - heroH / 2 - (heroH + this.gap) * parseInt(j / 2);

            this.scrollView.addChild(getnoHero);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        this.scrollView.setPosition(cc.p(this.scrollBg.x - this.scrollBg.width / 2 + 30, this.scrollBg.y - this.scrollBg.height / 2 + 27));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(this.scrollView, 2);
        if (offY != 0 && offY <= all_heroH)
        {
            offY = offY - all_heroH;
            this.scrollView.getInnerContainer().setPosition(0, offY);

            var now_p = all_heroH + offY - this.scroll_H;
            var all_p = all_heroH - this.scroll_H;
            var all_h = this.scroll_H - this.scroll_hua.height;
            this.scroll_hua.y = this.scrollBg.height - 23 - (now_p / all_p * all_h);
        } else
        {
            this.scroll_hua.y = this.scrollBg.height - 23;
        }

        this.scrollView.addEventListener(function(targe, event) {
            var point = targe.getInnerContainer().getPosition();

            var now_p = all_heroH + point.y - this.scroll_H;
            var all_p = all_heroH - this.scroll_H;
            var all_h = this.scroll_H - this.scroll_hua.height;
            this.scroll_hua.y = this.scrollBg.height - 23 - (now_p / all_p * all_h);

            this.hua_bg.setOpacity(255);
            this.scroll_hua.setOpacity(255);
        }.bind(this));


        // 通过跳转的上个hero id
        if (NinjaMainLayer.lastHeroId > 0)
        {
            for (var i = 0; i < get_num; i++)
            {
                if (arr_getHero[i].id == NinjaMainLayer.lastHeroId)
                {
                    var partner = new PartnerMain(arr_getHero, i);
                    this._targe.addChild(partner, 20); // 加至主场景 res_main
                    break;
                }
            }
        } else if (mapMainIsAgain)
        {
            mapMainIsAgain = false;
            var targe = cc.director.getRunningScene();
            var difficult = parseInt(mapMainChapterId / 1000) % 10 + 1;
            var fightGo = new FightGoView(mapMainChapterId, targe, difficult);
            targe.addChild(fightGo, 25);
        }

        // 新手引导
        var _this = this;
        if (GameGuideStep == 7 || GameGuideStep == 11)
        {
            gameGuide.continueStep(10, this.scrollBg);
            this.scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
            EventDispatcher.shared().addListener(EventConst.gameGuideStepComplete, function(cmd, data) {
                _this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
            }, Delgate.delgate_GameGuideStep);
        }
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.initNinja();
        this.sprite_select.y = this.scrollBg.y + this.scrollBg.height / 2 - 90 * (this._select + 1);
        this.sprite_select_txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

    onClose: function() {
        this.parent.selectNone();
        if (MainSceneLayer.openDropMenu && this.parent.drop_menu)
            this.parent.drop_menu.openMenu();
        this._super();
    },

    onExit: function() {
        mapMainChapterId = null;
        mapMainIsAgain = false;

        EventDispatcher.shared().removeListenerByDelgate(this);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_SkillView);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_GameGuideStep);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkActivity);
        EventDispatcher.shared().dispatchEvent(EventConst.updateDefTeam, [gameArmy.pk_def_str]);
        EventDispatcher.shared().dispatchEvent(EventConst.updateUnionWarArmy, [gameArmy.union_war_str]);
        this._super();
    }
});

// 伙伴界面是否需要刷新
NinjaMainLayer.needUpdate = false;

// 通过跳转 上个hero的id
NinjaMainLayer.lastHeroId = 0;

// 伙伴界面打开友情
NinjaMainLayer.openFriend = false;

// 上个打开装备
NinjaMainLayer.lastEquip = null;
// 上个打开装备槽位
NinjaMainLayer.lastEquipIndex = 0;
// 查看装备来源
NinjaMainLayer.seeEquip = false;
