/**
 * Created by Administrator on 2014/5/21.
 *
 * "主地图" 界面
 */

var mapMainChapterId = null;      // 章节id
var mapMainIsAgain = false;       // 是否再来一次

var MapMainLayer = BaseLayer.extend({

    size: null,
    bg: null,
    _targe: null,
    mapView: null,
    map_bg: null,
    map: null,
    leftBtn: null,
    rightBtn: null,
    arrows: null,
    titleTxt: null,
    titleImg: null,
    common_btn: null,
    img_select: null, // 页签选中时，加一层图在上面
    img_select_txt: null,
    btn_select: null, // 当前选中页签
    now_pot: 0,       // 当前页码
    map_width: 920, // 单张地图的宽度
    difficult: 1,  // 地图难道 1：普通，2：困难，3：英雄

    // 不同标签所在地图章节
    common_page: null,
    elite_page: null,
    hell_page: null,

    // 不同标签已开通的章节数
    common_open: null,
    elite_open: null,
    hell_open: null,

    _pageDotView: null,
    _page_frame: null,     // 精英、英雄边框

    //    tabName : ["普通", "精英", "英雄"],
    tabName: [],
    //    chapterName : ["木叶村", "雾之国", "中忍考试-预赛", "中忍考试-决赛", "木叶村大战", "传说三忍", "新征程", "晓", "攻防战", "雨之国", "决战木叶", "忍界大战"],
    chapterName: ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13", "14", "15", "16"],

    btn_guide: null,

    _starCompleteArr: null,    // 星级奖励完成id数组
    _map_star_bg: null,
    _starTop: null,
    _starReward: null,
    _guang_box01: null,
    _guang_box02: null,
    _guang_box03: null,
    _btn_box01: null,
    _btn_box02: null,
    _btn_box03: null,
    _light_box01: null,
    _light_box02: null,
    _light_box03: null,
    _open_box01: null,
    _open_box02: null,
    _open_box03: null,
    _num_box01: null,
    _num_box02: null,
    _num_box03: null,
    _starNum: null,

    ctor: function(targe) {
        this.onEase = false;
        this._super();
        this.size = cc.director.getWinSize();
        this._targe = targe;
        this.now_pot = 0;

        // 初始化三个页签当前所打到的章节
        for (var i in gameMap.mapAllCommonArr)
        {
            if (gameMap.mapAllCommonArr[i].status == gameMap.STAY_STATUS
                || gameMap.mapAllCommonArr[i].status == gameMap.ALLOPEN_STATUS)
            {
                this.common_page = parseInt((gameMap.mapAllCommonArr[i].config.id % 500) / 10) - 1;
                this.common_open = parseInt((gameMap.mapAllCommonArr[i].config.id % 500) / 10);
            }
        }
        for (var i in gameMap.mapAllEliteArr)
        {
            if (gameMap.mapAllEliteArr[i].status == gameMap.STAY_STATUS
                || gameMap.mapAllEliteArr[i].status == gameMap.DIFFICULT_STATUS
                || gameMap.mapAllEliteArr[i].status == gameMap.ALLOPEN_STATUS)
            {
                this.elite_page = parseInt((gameMap.mapAllEliteArr[i].config.id % 510) / 10) - 1;
                this.elite_open = parseInt((gameMap.mapAllEliteArr[i].config.id % 510) / 10);
            }
        }
        for (var i in gameMap.mapAllHellArr)
        {
            if (gameMap.mapAllHellArr[i].status == gameMap.STAY_STATUS
                || gameMap.mapAllHellArr[i].status == gameMap.DIFFICULT_STATUS
                || gameMap.mapAllHellArr[i].status == gameMap.ALLOPEN_STATUS)
            {
                this.hell_page = parseInt((gameMap.mapAllHellArr[i].config.id % 520) / 10) - 1;
                this.hell_open = parseInt((gameMap.mapAllHellArr[i].config.id % 520) / 10);
            }
        }

        for (var i in gameMap.mapAllFrightArr)
        {
            if (gameMap.mapAllFrightArr[i].status == gameMap.STAY_STATUS
                || gameMap.mapAllFrightArr[i].status == gameMap.DIFFICULT_STATUS
                || gameMap.mapAllFrightArr[i].status == gameMap.ALLOPEN_STATUS)
            {
                this.fright_page = parseInt((gameMap.mapAllFrightArr[i].config.id % 530) / 10) - 1;
                this.fright_open = parseInt((gameMap.mapAllFrightArr[i].config.id % 530) / 10);
            }
        }


        // 初始化选中页签(打完关卡重新回到地图初始化页签和页数)
        if (mapMainChapterId)
        {
            var index = parseInt((mapMainChapterId - 50000) / 1000);
            if (index == 0)
            {
                this.btn_select = MAPCONST.TAB_COMMON;
                this.common_page = parseInt((mapMainChapterId % 500) / 10) - 1;
            }
            else if (index == 1)
            {
                this.btn_select = MAPCONST.TAB_ELITE;
                this.elite_page = parseInt((mapMainChapterId % 510) / 10) - 1;
            }
            else if (index == 2)
            {
                this.btn_select = MAPCONST.TAB_HELL;
                this.hell_page = parseInt((mapMainChapterId % 520) / 10) - 1;
            }
            else if(index == 3)
            {
                this.btn_select = MAPCONST.TAB_FRIGHT;
                this.fright_page = parseInt((mapMainChapterId % 530) / 10) - 1;
            }
            else
            {
                this.btn_select = MAPCONST.TAB_COMMON;
            }
        }
        else
        {
            this.btn_select = MAPCONST.TAB_COMMON;
        }

        this.difficult = this.getDiffcult(this.btn_select);

        this.tabName.push(LANSTR.MapMainLayer_tabName01);
        this.tabName.push(LANSTR.MapMainLayer_tabName02);
        this.tabName.push(LANSTR.MapMainLayer_tabName03);
        this.tabName.push(LANSTR.MapMainLayer_tabName04);
        

        EventDispatcher.shared().addListener(SVRCMD.ServerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ServerInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this._starCompleteArr = []; // 所有完成ID
            for (var name in data.data["playerInfo"])
            {
                if (NumUnit.startWith(name, "PLAYER_ACHIEVEMENT_"))
                {
                    this._starCompleteArr.push(name.split("_")[2]);
                }
            }

            this.init_data();   // 关卡图标
            this.init_bg();
            this.updatePageDot(1);

            // 打完关卡是否通过点“再一次”进入
            if (mapMainIsAgain)
            {
                MAINSCENE.currentViewStatus = MAINSCENE.FIGHT_AREA_VIEW;
                cc.log("闯关界面");
                var fightGo = new FightGoView(mapMainChapterId, this._targe, this.difficult);
                this.addChild(fightGo, 3);
            }

            // 新手引导: Chỉ kích hoạt nếu là tân thủ chưa xong bước 5
            if (GameGuideStep == 5 && (!gamePlayer.level || gamePlayer.level <= 1))
            {
                gameGuide.continueStep(3, this.btn_guide);
            }

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ServerInfo, []);
    },

    getDiffcult: function(index)
    {
        var difficult = index + 1;
        if(index == 3)
        {
            difficult = Chapter.DIFFICULT_FRIGHT;
        }

        return difficult;
    }, 
    init_bg: function() {
        if (this.bg)
        {
            this.bg.removeFromParent()
            this.bg = null
        }

        if (this._page_frame)
        {
            this._page_frame.removeFromParent()
            this._page_frame = null
        }

        this.bg = NumUnit.initImage(this.size.width / 2, this.size.height / 2 - 30, MapRes.aboard_chapter_map, this, 1);
        this._page_frame = NumUnit.initImage(this.bg.width / 2, -5, MapRes.map_frame_elite, this.bg, 3, 0.5, 0);
        if (this.btn_select == MAPCONST.TAB_COMMON)
        {
            this._page_frame.visible = false;
        } else
        {
            if (this.btn_select == MAPCONST.TAB_HELL)
                this._page_frame.setSpriteFrame("map_frame_hell.png");
            this._page_frame.visible = true;
        }

        //        var map_title = NumUnit.initImage(430, this.size.height - 100, MapRes.aboard_juanzhou, this);
        //        map_title.setLocalZOrder(1);
        this.titleTxt = ccui.Text.create();
        this.titleTxt.setString(this.chapterName[0]);
        this.titleTxt.attr({
            fontName: font.name,
            fontSize: 50
        });
        this.titleTxt.setColor(gameColor.brown);
        this.titleTxt.setPosition(this.bg.x - 200, this.bg.y + this.bg.height / 2 - 30);
        this.addChild(this.titleTxt, 1);
        this.titleTxt.setVisible(false);

        this.titleImg = NumUnit.initImage(this.bg.x - 200, this.bg.y + this.bg.height / 2 - 43, "#map_title_" + this.titleTxt.getString() + ".png", this, 2);

        // 普通页签
        this.common_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
        this.common_btn.x = this.bg.x + 130;
        this.common_btn.y = this.bg.y + this.bg.height / 2 - 47;
        this.common_btn.tag = MAPCONST.TAB_COMMON;
        NumUnit.initLabelWithStrParser(this.common_btn.width / 2, this.common_btn.height / 2, this.common_btn, LANSTR.MapMainLayer_tabName01, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字

        // 精英页签
        var elite_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
        elite_btn.x = this.common_btn.x + 104;
        elite_btn.y = this.common_btn.y;
        elite_btn.tag = MAPCONST.TAB_ELITE;
        NumUnit.initLabelWithStrParser(elite_btn.width / 2, elite_btn.height / 2, elite_btn, LANSTR.MapMainLayer_tabName02, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字

        // 英雄页签
        var hell_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
        hell_btn.x = this.common_btn.x + 208;
        hell_btn.y = this.common_btn.y;
        hell_btn.tag = MAPCONST.TAB_HELL;
        NumUnit.initLabelWithStrParser(hell_btn.width / 2, hell_btn.height / 2, hell_btn, LANSTR.MapMainLayer_tabName03, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字


        // 噩梦页签
        var fright_btn = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onTableSelect, this);
        fright_btn.x = this.common_btn.x + 312;
        fright_btn.y = this.common_btn.y;
        fright_btn.tag = MAPCONST.TAB_FRIGHT;
        NumUnit.initLabelWithStrParser(hell_btn.width / 2, hell_btn.height / 2, fright_btn, LANSTR.MapMainLayer_tabName04, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字
        //fright_btn.setVisible(false)


        var menu_tabs = cc.Menu.create(this.common_btn, elite_btn, hell_btn, fright_btn);
        menu_tabs.x = 0;
        menu_tabs.y = 0;
        this.addChild(menu_tabs, 2);

        // 选中页签时加一层假的覆盖其上
        this.img_select = cc.Sprite.create(UiRes.button_small_blue_choose);
        this.img_select.x = this.common_btn.x + this.btn_select * 104;
        this.img_select.y = this.common_btn.y;
        // 页签上的文字
        var tabName = NumUnit.stringParser(this.tabName[this.btn_select]);
        this.img_select_txt = NumUnit.initLabelBlue(this.img_select.width / 2, this.img_select.height / 2, this.img_select, Cache.languageConfig.MapMainLayer_labelSize, tabName, cc.color.YELLOW);
        this.addChild(this.img_select, 2);

        // 页签上的遮罩
        if (gamePlayer.team_lv < 5)
        {
            var elite_down_img = cc.Sprite.create(UiRes.button_small_blue_down);
            elite_down_img.color = cc.color.GRAY;
            elite_btn.setSelectedImage(elite_down_img);
            var elite_up_img = cc.Sprite.create(UiRes.button_small_blue_up);
            elite_up_img.color = cc.color.GRAY;
            elite_btn.setNormalImage(elite_up_img);
            NumUnit.initLabelWithStrParser(elite_btn.width / 2, elite_btn.height / 2, elite_btn, LANSTR.MapMainLayer_tabName02, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字
        }
        if (gamePlayer.team_lv < 10)
        {
            var hell_down_img = cc.Sprite.create(UiRes.button_small_blue_down);
            hell_down_img.color = cc.color.GRAY;
            hell_btn.setSelectedImage(hell_down_img);
            var hell_up_img = cc.Sprite.create(UiRes.button_small_blue_up);
            hell_up_img.color = cc.color.GRAY;
            hell_btn.setNormalImage(hell_up_img);
            NumUnit.initLabelWithStrParser(hell_btn.width / 2, hell_btn.height / 2, hell_btn, LANSTR.MapMainLayer_tabName03, null, null, null, 0, 0, null, null, gameColor.btn_blue, 3);   // 页签上的文字
        }

        //////////////////////////////////////////////////**星级奖励**///////////////////////////////////////////////////////////

        // 星级进度条
        this._map_star_bg = NumUnit.initImage(this.bg.x, this.bg.y + 200, MapRes.map_star_bg, this, 3);
        this._starTop = cc.ProgressTimer.create(cc.Sprite.create(MapRes.map_star_exp));
        this._starTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._starTop.x = this._map_star_bg.x;
        this._starTop.y = this._map_star_bg.y;
        this._starTop.midPoint = cc.p(0, 0.5);
        this._starTop.barChangeRate = cc.p(1, 0);
        this._starTop.setPercentage(0);
        this.addChild(this._starTop, 3);

        this._guang_box01 = NumUnit.initImage(this.bg.x - 120, this._map_star_bg.y, MapRes.map_guang, this, 3);
        var a01 = cc.RotateBy.create(10.0, 360);
        var action01 = cc.RepeatForever.create(cc.Sequence.create(a01));
        this._guang_box01.runAction(action01);
        this._guang_box01.setScale(0.7);
        this._guang_box01.setVisible(false);
        this._btn_box01 = new cc.MenuItemImage(MapRes.map_box, MapRes.map_box, function() {
            this.openBox(1);
        }, this);
        this._btn_box01.setPosition(this.bg.x - 120, this._map_star_bg.y + 5);
        this._btn_box01.setScale(0.7);
        this._open_box01 = NumUnit.initImage(this._btn_box01.x, this._btn_box01.y, MapRes.map_box_open, this, 3);
        this._open_box01.setScale(0.7);
        this._open_box01.setVisible(false);
        this._num_box01 = NumUnit.initLabelBlack(this._btn_box01.width / 2, this._btn_box01.height / 2 - 25, this._btn_box01, 28, "");

        this._guang_box02 = NumUnit.initImage(this.bg.x + 160, this._map_star_bg.y, MapRes.map_guang, this, 3);
        var a02 = cc.RotateBy.create(10.0, 360);
        var action02 = cc.RepeatForever.create(cc.Sequence.create(a02));
        this._guang_box02.runAction(action02);
        this._guang_box02.setScale(0.7);
        this._guang_box02.setVisible(false);
        this._btn_box02 = new cc.MenuItemImage(MapRes.map_box, MapRes.map_box, function() {
            this.openBox(2);
        }, this);
        this._btn_box02.setPosition(this.bg.x + 160, this._btn_box01.y);
        this._btn_box02.setScale(0.7);
        this._open_box02 = NumUnit.initImage(this._btn_box02.x, this._btn_box02.y, MapRes.map_box_open, this, 3);
        this._open_box02.setScale(0.7);
        this._open_box02.setVisible(false);
        this._num_box02 = NumUnit.initLabelBlack(this._btn_box02.width / 2, this._btn_box02.height / 2 - 25, this._btn_box02, 28, "");

        this._guang_box03 = NumUnit.initImage(this.bg.x + 450, this._map_star_bg.y, MapRes.map_guang, this, 3);
        var a03 = cc.RotateBy.create(10.0, 360);
        var action03 = cc.RepeatForever.create(cc.Sequence.create(a03));
        this._guang_box03.runAction(action03);
        this._guang_box03.setScale(0.7);
        this._guang_box03.setVisible(false);
        this._btn_box03 = new cc.MenuItemImage(MapRes.map_box, MapRes.map_box, function() {
            this.openBox(3);
        }, this);
        this._btn_box03.setPosition(this.bg.x + 450, this._btn_box01.y);
        this._btn_box03.setScale(0.7);
        this._open_box03 = NumUnit.initImage(this._btn_box03.x, this._btn_box03.y, MapRes.map_box_open, this, 3);
        this._open_box03.setScale(0.7);
        this._open_box03.setVisible(false);
        this._num_box03 = NumUnit.initLabelBlack(this._btn_box03.width / 2, this._btn_box03.height / 2 - 25, this._btn_box03, 28, "");

        var menu_btn = cc.Menu.create(this._btn_box01, this._btn_box02, this._btn_box03);
        menu_btn.setPosition(0, 0);
        this.addChild(menu_btn, 3);

        this._light_box01 = NumUnit.initImage(this._btn_box01.x, this._btn_box01.y, MapRes.map_box_light, this, 3);
        this._light_box01.setScale(0.7);
        this._light_box01.setVisible(false);
        this._light_box02 = NumUnit.initImage(this._btn_box02.x, this._btn_box02.y, MapRes.map_box_light, this, 3);
        this._light_box02.setScale(0.7);
        this._light_box02.setVisible(false);
        this._light_box03 = NumUnit.initImage(this._btn_box03.x, this._btn_box03.y, MapRes.map_box_light, this, 3);
        this._light_box03.setScale(0.7);
        this._light_box03.setVisible(false);

        // var animFrames01 = [];
        // for(var i = 1; i < 25 ; i++){
        //    var str = ""
        //    if(i < 10)
        //        str = "box_effect_1000" + i + ".png";
        //    else
        //        str = "box_effect_100" + i + ".png";
        //    var frame = cc.spriteFrameCache.getSpriteFrame(str);
        //    animFrames01.push(frame);
        // }
        // var animation01 = new cc.Animation(animFrames01, 0.05);
        // this._light_box01.runAction(cc.RepeatForever.create(cc.animate(animation01)));

        this.updateStar();

        // 更新星级奖励宝箱
        EventDispatcher.shared().addListener(EventConst.updateMapStarBox, function() {
            EventDispatcher.shared().addListener(SVRCMD.ServerInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ServerInfo);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }

                this._starCompleteArr = []; // 所有完成ID
                for (var name in data.data["playerInfo"])
                {
                    if (NumUnit.startWith(name, "PLAYER_ACHIEVEMENT_"))
                    {
                        this._starCompleteArr.push(name.split("_")[2]);
                    }
                }

                this.updateStar();
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.ServerInfo, []);
        }, this);

        ////////////////////////////////////////////////////////////////////////////////////////////////////////////////

        // 回退按钮
        NumUnit.initBtnBack(50, this.size.height - 50, this, this.onClose, 1);

        // 左翻页
        this.leftBtn = new cc.MenuItemImage(UiRes.button_arrow_left, UiRes.button_arrow_left, this.onBeforeMap, this);
        this.leftBtn.x = this.size.width / 2 - 420;
        this.leftBtn.y = this.size.height / 2 - 60;
        this.leftBtn.visible = false;

        // 右翻页
        this.rightBtn = new cc.MenuItemImage(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onNextMap, this);
        this.rightBtn.x = this.size.width / 2 + 420;
        this.rightBtn.y = this.leftBtn.y;
        this.rightBtn.visible = false;

        var menu_btn = cc.Menu.create(this.leftBtn, this.rightBtn);
        menu_btn.x = 0;
        menu_btn.y = 0;
        this.addChild(menu_btn, 1);

        var a1 = cc.MoveBy.create(1.0, cc.p(-15, 0));
        var a2 = cc.MoveBy.create(1.0, cc.p(15, 0));
        var action1 = cc.RepeatForever.create(cc.Sequence.create(a1, a1.reverse()));
        var action2 = cc.RepeatForever.create(cc.Sequence.create(a2, a2.reverse()));
        this.leftBtn.runAction(action1);
        this.rightBtn.runAction(action2);
    },

    init_data: function() {
        // 切换页签时 先删除之前关卡图标
        if (this.mapView)
        {
            this.mapView.stopAutoScroll();
            this.mapView.stopAllActions();
            this.mapView.removeFromParent();
        }

        this.mapView = new ccui.PageView();
        this.mapView.setTouchEnabled(true);
        this.mapView.setSize(cc.size(920, 520));
        this.mapView.x = this.size.width / 2 - this.mapView.width / 2;
        this.mapView.y = 20;

        var map_num = 0;
        if (this.btn_select == MAPCONST.TAB_COMMON)
        {
            map_num = this.common_open;
        } else if (this.btn_select == MAPCONST.TAB_ELITE)
        {
            map_num = this.elite_open;
        }
        else if (this.btn_select == MAPCONST.TAB_HELL)
        {
            map_num = this.hell_open;
        }
         else
        {
            map_num = this.fright_open;
        }
        for (var i = 1; i < map_num + 1; i++)
        {
            var layout = ccui.Layout.create();
            layout.setSize(cc.size(920, 520));

            this.map_bg = ccui.ImageView.create();
            this.map_bg.setTouchEnabled(true);
            if (i < 10)
                i = "0" + i;
            this.map_bg.loadTexture("map_10" + i + ".jpg", ccui.Widget.PLIST_TEXTURE);
            this.map_bg.anchorX = 0;
            this.map_bg.anchorY = 0;
            this.map_bg.x = 0;
            this.map_bg.y = -10;
            layout.addChild(this.map_bg);

            for (var j = 0; j < MAPCONST.MAP_CHAPTER_NUM; j++)
            {
                var index = mapDataArr[i - 1].icon_id[j];
                var btn = ccui.Button.create();
                btn.setTouchEnabled(true);
                btn.loadTextures("chapter_" + index + ".png", "chapter_" + index + ".png", "", ccui.Widget.PLIST_TEXTURE);
                btn.x = mapDataArr[i - 1].positions[j][0];
                btn.y = mapDataArr[i - 1].positions[j][1] - 30;
                btn.tab = mapDataArr[i - 1].id[this.difficult][j];
                btn.addTouchEventListener(this.touchEvent, this);
                layout.addChild(btn, 1);

                if (index == 1001)
                {
                    this.btn_guide = btn;
                }

                // 判断是否有打过(打过的加星星，待打加箭头，未打加滤镜)
                if (gameMap.findChapter(btn.tab).status == gameMap.ALREADY_STATUS || gameMap.findChapter(btn.tab).status == gameMap.ALLOPEN_STATUS)
                {
                    var star = new MapChapterStar(gameMap.findChapter(btn.tab).star);
                    star.x = btn.x;
                    star.y = btn.y - 50;
                    layout.addChild(star, 2);
                }
                else if (gameMap.findChapter(btn.tab).status == gameMap.NOTOPEN_STATUS)
                {
                    if (cc.sys.isNative)
                    {   // 加滤镜
                        var btnImg = NumUnit.initImage(btn.x, btn.y, "#chapter_" + index + ".png", layout, 2);
                        var grey = cc.shaderCache.getProgram('gray_shader');
                        btnImg.setShaderProgram(grey);
                    }
                    else
                    {   // Web canvas mode has no gray shader: overlay a darkened copy, like the native filter copy.
                        var lockedImg = NumUnit.initImage(btn.x, btn.y, "#chapter_" + index + ".png", layout, 2);
                        lockedImg.setColor(cc.color(110, 110, 110));
                    }
                }
                // 待打关卡上面显示箭头
                if (gameMap.findChapter(btn.tab).status == gameMap.STAY_STATUS
                    || gameMap.findChapter(btn.tab).status == gameMap.DIFFICULT_STATUS
                    || gameMap.findChapter(btn.tab).status == gameMap.ALLOPEN_STATUS)
                {
                    this.arrows = NumUnit.initImage(btn.x, btn.y, resPlist.stagepointer, layout, 3);
                    var move = cc.MoveBy.create(0.5, cc.p(0, 15));
                    var action = cc.RepeatForever.create(cc.Sequence.create(move, move.reverse()));
                    this.arrows.runAction(action);
                }
            }

            this.mapView.addPage(layout);
        }
        this.mapView.addEventListener(this.mapViewEvent.bind(this));
        this.addChild(this.mapView, 0);

        this.mapView.getInnerContainer().forceDoLayout()
        this.mapView.getInnerContainer().requestDoLayout()
        this.mapView.forceDoLayout()
        this.mapView.requestDoLayout()

        cc.log("this.mapView.getCurrentPageIndex()=" + this.mapView.getCurrentPageIndex())

        if (this.titleTxt)
        {
            this.titleTxt.setString(this.chapterName[this.mapView.getCurrentPageIndex()]);
            this.titleImg.setSpriteFrame("map_title_" + this.titleTxt.getString() + ".png");
        }

        // 设置当前页签地图所在章节
        if (this.btn_select == MAPCONST.TAB_COMMON)
        {
            this.mapView.scrollToPage(this.common_page);
        } else if (this.btn_select == MAPCONST.TAB_ELITE)
        {
            this.mapView.scrollToPage(this.elite_page);
        } 
        else if(this.btn_select == MAPCONST.TAB_HELL)
        {
            this.mapView.scrollToPage(this.hell_page);
        }
        else 
        {
            this.mapView.scrollToPage(this.fright_page);
        }



        // 判断左右翻页按钮状态
        if (this.leftBtn)
        {
            if (this.mapView.getCurrentPageIndex() == 0)
            {
                this.leftBtn.visible = false;
            } else
            {
                this.leftBtn.visible = true;
            }
        }
        if (this.rightBtn)
        {
            if (this.mapView.getCurrentPageIndex() == (map_num - 1))
            {
                this.rightBtn.visible = false;
            } else
            {
                this.rightBtn.visible = true;
            }
        }
    },

    touchEvent: function(sender, type) {
        switch (type)
        {
            case ccui.Widget.TOUCH_BEGAN:
                sender.setScale(0.9);
                return true;
                break;
            case ccui.Widget.TOUCH_ENDED:
                sender.setScale(1.0);

                if (sender.tab != 50011)
                {
                    if (gameMap.findChapter(sender.tab).status == gameMap.NOTOPEN_STATUS)
                    {
                        NumUnit.prompts(LANSTR.MapMainLayer_shangyigenoneopen);
                        //                        SoundManager.playEffect(res.selectNotBgm);
                        return;
                    }
                    else if (gameMap.findChapter(sender.tab).status == gameMap.DIFFICULT_STATUS)
                    {
                        if (this.difficult == 2)
                            NumUnit.prompts(LANSTR.MapMainLayer_putongnoneopen);
                        else if (this.difficult == 3)
                            NumUnit.prompts(LANSTR.MapMainLayer_jingyingnoneopen);
                        //                        SoundManager.playEffect(res.selectNotBgm);
                        return;
                    }
                    if (gameMap.findChapter(sender.tab).config.lv_limit > gamePlayer.team_lv)
                    {
                        NumUnit.prompts(LANSTR.MapMainLayer_leveldadao + gameMap.findChapter(sender.tab).config.lv_limit + LANSTR.MapMainLayer_ji);
                        //                        SoundManager.playEffect(res.selectNotBgm);
                        return;
                    }
                }

                MAINSCENE.currentViewStatus = MAINSCENE.FIGHT_AREA_VIEW;

                cc.log("闯关界面");
                var fightGo = new FightGoView(sender.tab, this._targe, this.difficult);
                this.addChild(fightGo, 4);

                break;
            case ccui.Widget.TOUCH_CANCELED:
                sender.setScale(1.0);
                break;
            default:
                break;
        }
    },

    mapViewEvent: function(sender, type) {
        cc.log("mapViewEvent type : " + type)
        switch (type)
        {
            case ccui.PageView.EVENT_TURNING:
            case ccui.ScrollView.EVENT_AUTOSCROLL_ENDED:
                var pageView = sender;
                this.titleTxt.setString(this.chapterName[pageView.getCurrentPageIndex()]);
                this.titleImg.setSpriteFrame("map_title_" + this.titleTxt.getString() + ".png");

                var map_num = 0;
                if (this.btn_select == MAPCONST.TAB_COMMON)
                {
                    this.common_page = pageView.getCurrentPageIndex();
                    map_num = this.common_open;
                } else if (this.btn_select == MAPCONST.TAB_ELITE)
                {
                    this.elite_page = pageView.getCurrentPageIndex();
                    map_num = this.elite_open;
                } else if(this.btn_select == MAPCONST.TAB_HELL)
                {
                    this.hell_page = pageView.getCurrentPageIndex();
                    map_num = this.hell_open;
                }
                else
                {
                    this.fright_page = pageView.getCurrentPageIndex();
                    map_num = this.fright_open;
                }



                if (pageView.getCurrentPageIndex() == 0)
                {
                    this.leftBtn.visible = false;
                } else
                {
                    this.leftBtn.visible = true;
                }
                if (pageView.getCurrentPageIndex() == (map_num - 1))
                {
                    this.rightBtn.visible = false;
                } else
                {
                    this.rightBtn.visible = true;
                }

                this.updatePageDot(pageView.getCurrentPageIndex() + 1);

                if (this.now_pot != pageView.getCurrentPageIndex())
                    SoundManager.playEffect(res.sndMapFlip);

                this.now_pot = pageView.getCurrentPageIndex();

                this.updateStar();
                break;
            default:
                break;
        }
    },

    onBeforeMap: function() {
        cc.log("上一张地图" + this.common_page);

        if (this.btn_select == MAPCONST.TAB_COMMON)
        {
            this.common_page--;
            this.mapView.scrollToPage(this.common_page);
        } else if (this.btn_select == MAPCONST.TAB_ELITE)
        {
            this.elite_page--;
            this.mapView.scrollToPage(this.elite_page);
        } 
        else if(this.btn_select == MAPCONST.TAB_HELL)
        {
            this.hell_page--;
            this.mapView.scrollToPage(this.hell_page);
        }
        else
        {
            this.fright_page--;
            this.mapView.scrollToPage(this.fright_page);
        }



        this.updateStar();
    },

    onNextMap: function() {
        cc.log("下一张地图: " + this.common_page);
        if (this.btn_select == MAPCONST.TAB_COMMON)
        {
            this.common_page++;
            this.mapView.scrollToPage(this.common_page);
        } else if (this.btn_select == MAPCONST.TAB_ELITE)
        {
            this.elite_page++;
            this.mapView.scrollToPage(this.elite_page);
        } 
        else if(this.btn_select == MAPCONST.TAB_HELL)
        {
            this.hell_page++;
            this.mapView.scrollToPage(this.hell_page);
        }
        else
        {
            this.fright_page++;
            this.mapView.scrollToPage(this.fright_page);
        }

        this.updateStar();
    },

    // 更新星级奖励进度条
    updateStar: function() {
        this._starNum = 0;    // 当前章节星星总数（包括该章节三个难度）
        for (var i in gameMap.mapAllCommonArr)
        {
            var index_common = parseInt((gameMap.mapAllCommonArr[i].config.id % 500) / 10) - 1;
            if (this.mapView.getCurrentPageIndex() == index_common)
                this._starNum += gameMap.mapAllCommonArr[i].star;
        }

        for (var u in gameMap.mapAllEliteArr)
        {
            var index_elite = parseInt((gameMap.mapAllEliteArr[u].config.id % 510) / 10) - 1;
            if (this.mapView.getCurrentPageIndex() == index_elite)
                this._starNum += gameMap.mapAllEliteArr[u].star;
        }

        for (var k in gameMap.mapAllHellArr)
        {
            var index_hell = parseInt((gameMap.mapAllHellArr[k].config.id % 520) / 10) - 1;
            if (this.mapView.getCurrentPageIndex() == index_hell)
                this._starNum += gameMap.mapAllHellArr[k].star;
        }

        for (var k in gameMap.mapAllFrightArr)
        {
            var index_fright = parseInt((gameMap.mapAllFrightArr[k].config.id % 530) / 10) - 1;
            if (this.mapView.getCurrentPageIndex() == index_fright)
                this._starNum += gameMap.mapAllFrightArr[k].star;
        }

        this._starReward = [];  // 星级奖励数组
        this._starCur = [];     // 当前章节星级奖励
        for (var j in Config.achievement)
        {      // 成就
            if (Config.achievement[j].target_type == 8)
            {    // 星级奖励
                this._starReward.push(Config.achievement[j]);
                if ((this.mapView.getCurrentPageIndex() + 1) == Config.achievement[j].target_quality)
                    this._starCur.push(Config.achievement[j]);
            }
        }

        if (this._starCur.length > 0)
        {
            this._starTop.setPercentage((this._starNum * 100) / this._starCur[this._starCur.length - 1].target_count);
        }

        if (this._starCur[0])
        {
            this._num_box01.setString(this._starCur[0].target_count);
        }

        if (this._starCur[1])
        {
            this._num_box02.setString(this._starCur[1].target_count);
        }

        if (this._starCur[2])
        {
            this._num_box03.setString(this._starCur[2].target_count);
        }

        this._map_star_bg.setVisible(true);
        this._starTop.setVisible(true);
        this._btn_box01.setVisible(true);
        this._btn_box02.setVisible(true);
        this._btn_box03.setVisible(true);
        this._open_box01.setVisible(false);
        this._open_box02.setVisible(false);
        this._open_box03.setVisible(false);
        this._light_box01.setVisible(false);
        this._light_box02.setVisible(false);
        this._light_box03.setVisible(false);
        this._guang_box01.setVisible(false);
        this._guang_box02.setVisible(false);
        this._guang_box03.setVisible(false);

        // 判断是否有光环
        if (this._starNum >= this._starCur[0].target_count)
        {
            this._guang_box01.setVisible(true);
            this._light_box01.setVisible(true);
        }
        if (this._starNum >= this._starCur[1].target_count)
        {
            this._guang_box02.setVisible(true);
            this._light_box02.setVisible(true);
        }
        if (this._starCur[2] && this._starNum >= this._starCur[2].target_count)
        {
            this._guang_box03.setVisible(true);
            this._light_box03.setVisible(true);
        }


        // 判断是否已领取
        var completeNum = 0;
        for (var v in this._starCompleteArr)
        {
            if (this._starCur[0].id == this._starCompleteArr[v])
            {
                this._guang_box01.setVisible(false);
                this._light_box01.setVisible(false);
                this._btn_box01.setVisible(false);
                this._open_box01.setVisible(true);
                completeNum++;
            }

            if (this._starCur[1].id == this._starCompleteArr[v])
            {
                this._light_box02.setVisible(false);
                this._guang_box02.setVisible(false);
                this._btn_box02.setVisible(false);
                this._open_box02.setVisible(true);
                completeNum++;
            }

            if (this._starCur[2] && this._starCur[2].id == this._starCompleteArr[v])
            {
                this._light_box03.setVisible(false);
                this._guang_box03.setVisible(false);
                this._btn_box03.setVisible(false);
                this._open_box03.setVisible(true);
                completeNum++;
            }
        }

        // 判断是否都已领取
        if (completeNum >= 3)
        {
            this._open_box01.setVisible(false);
            this._open_box02.setVisible(false);
            this._open_box03.setVisible(false);
            this._map_star_bg.setVisible(false);
            this._starTop.setVisible(false);
        }


    },

    // 查看星级奖励
    openBox: function(index) {
        var curPage = this.mapView.getCurrentPageIndex() + 1;
        cc.log("第" + curPage + "章" + "开宝箱" + index);

        var curBox = null;
        if (index == 1)
            curBox = this._starCur[0];
        else if (index == 2)
            curBox = this._starCur[1];
        else
            curBox = this._starCur[2];

        if (curBox)
        {
            var reward = new MapBoxRewardView(curPage, curBox, this._starNum);
            this.addChild(reward, 4);
        }
    },

    // 选择页签
    onTableSelect: function(btn) {
        if (this.btn_select == btn.tag)
            return;
        if (btn.tag == MAPCONST.TAB_ELITE && gamePlayer.team_lv < ConfigGlobalVar.DIFF_2_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.MapMainLayer_jingyingguanka + ConfigGlobalVar.DIFF_2_OPEN_LV + LANSTR.MapMainLayer_jikaifang);
            //            SoundManager.playEffect(res.selectNotBgm);
            return;
        }
        else if (btn.tag == MAPCONST.TAB_HELL && gamePlayer.team_lv < ConfigGlobalVar.DIFF_3_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.MapMainLayer_yixiongguanka + ConfigGlobalVar.DIFF_3_OPEN_LV + LANSTR.MapMainLayer_jikaifang);
            //            SoundManager.playEffect(res.selectNotBgm);
            return;
        }
        cc.log("切换页签！！");

        this.btn_select = btn.tag;
        this.difficult = this.getDiffcult(btn.tag);
        this.img_select.x = this.common_btn.x + this.btn_select * 104;
        var tabName = NumUnit.stringParser(this.tabName[this.btn_select]);
        this.img_select_txt.setString(tabName);

        if (this.btn_select == MAPCONST.TAB_COMMON)
        {
            this._page_frame.visible = false;
        } else
        {
            if (this.btn_select == MAPCONST.TAB_HELL)
                this._page_frame.setSpriteFrame("map_frame_hell.png");
            else
                this._page_frame.setSpriteFrame("map_frame_elite.png");
            this._page_frame.visible = true;
        }

        // 换地图信息
        this.init_data();

        this.updateStar();
    },

    // 更新地图下方页数显示（圆点）(参数为当前所在章节)
    updatePageDot: function(pageIndex) {
        if (this._pageDotView)
        {
            this._pageDotView.removeAllChildren();
            this._pageDotView.removeFromParent();
            this._pageDotView = null;
        }

        this._pageDotView = cc.Sprite.create();
        this._pageDotView.setPosition(0, 0);
        this.addChild(this._pageDotView);

        var map_num = 0;
        if (this.btn_select == MAPCONST.TAB_COMMON)
        {
            map_num = this.common_open;
        } else if (this.btn_select == MAPCONST.TAB_ELITE)
        {
            map_num = this.elite_open;
        } else if (this.btn_select == MAPCONST.TAB_HELL)
        {
            map_num = this.hell_open;
        }
        else{
            map_num = this.fright_open;
        }


        var n = map_num; // 已开通的章节数
        var index = n - pageIndex;
        var width = n * 22; // 整体宽度
        var sp = (width - n * 16) / n;
        for (var i = 0; i < n; i++)
        {
            NumUnit.initImage(16 * (n - i - 1) + sp * (n - i - 1) + sp / 2 + (this.size.width - width) / 2 + 10, 50, UiFightRes.page_normal, this._pageDotView);
        }
        NumUnit.initImage(16 * (n - index - 1) + sp * (n - index - 1) + sp / 2 + (this.size.width - width) / 2 + 10, 50, UiFightRes.page_select, this._pageDotView);
    },

    onExit: function() {
        mapMainChapterId = null;
        mapMainIsAgain = false;
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
