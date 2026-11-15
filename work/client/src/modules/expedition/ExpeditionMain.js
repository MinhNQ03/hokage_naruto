/**
 * Created by Administrator on 2014/7/8.
 *
 * "远征"主界面
 */
var ExpeditionMainLayer = BaseLayer.extend({

    _size : null,
    _frame_bg : null,
    _title_bg : null,
    _title_difficult : null,
    _scrollView : null,
    _remainTxt : null,
    _remainCount : null,    // 重置次数
    _targe : null,
    _groupHires : null,

    btn : null,             // 地图上关卡、宝箱按钮
    box_ready : null,       // 可打开宝箱
    box_arr : null,         // 宝箱状态数组

    _chapter_arr : null,    // 已打过和准备要打关卡信息
    _current_waves : 0,     // 当前打到波数

    _data : null,
    effect_down:null,
    effect_up:null,
    effect_star:null,

    _difficultTxt : null,
    _diff_index : null,
    difficultName : [],

    _again_btn : null,
    _again_img : null,

    ctor : function (targe) {
        this.onEase = false;
        this._super();
        this._size = cc.director.getWinSize();
        this._targe = targe;
//        this._groupHires = groupHires;

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateFightGoViewInfro, function(cmd, data) {
            if (data[1] == 2) {
                // 特殊任务扫荡
                EventDispatcher.shared().addListener(SVRCMD.NinjaFightInfo, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NinjaFightInfo);
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode) {
                        Loading.remove();
                        return;
                    }
                    this._data = data.data;
                    this._diff_index = data.data.ninjaFight.difficult;
                    this._hasPass3 = data.data.hasPass3;
                    // 2.0: giữ "đã qua độ khó đang chơi" + tổng lượt bắt đầu lại trong ngày
                    this._hasPassCur = data.data.hasPassCur;
                    this._resetTotal = data.data.ninjaFight.resetTotal;
                    this.updateRemainCount();

                    this.updateBtnStatus()

                    this.box_arr = [];
                    for(var i in data.data.fightWaves)
                    {
                        if(data.data.fightWaves[i].has_pick == 1)
                        {
                            this.box_arr.push(EXPEDITIONCONST.BOX_STATUS_OPEN);
                        } else {
                            this.box_arr.push(EXPEDITIONCONST.BOX_STATUS_CLOSE);
                        }
                    }

                    this._chapter_arr = [];

                    if (data.data.ninjaFight["hero_info"] != "") {
                        gameHegemony.hero_info = data.data.ninjaFight.hero_info;
                    } else {
                        gameHegemony.hero_info = "";
                    }

                    // 更新准备作战队伍（即排除掉佣兵）
                    var arr = gameArmy.hegemony_str.split(",");
                    for(var i in arr) {
                        var id = parseInt(arr[i]);
                        if(id > Hero.Hire_ID_BASE){
                            arr.splice(i, 1);
                        }
                    }
                    var str = "";
                    for(var i in arr) {
                        if(i == (arr.length-1))
                            str += arr[i];
                        else
                            str += arr[i] + ",";
                    }
                    EventDispatcher.shared().dispatchEvent(EventConst.updateHegemonyArmy, [str]);

                    for (var i in data.data.fightWaves) {
                        this._chapter_arr.push(data.data.fightWaves[i]);
                    }
                    var len = this._chapter_arr.length;
                    if (this._chapter_arr[len - 1].npc_info != "") {
                        gameHegemony.npc_info = this._chapter_arr[len - 1].npc_info;
                    } else {
                        gameHegemony.npc_info = "";
                    }
                    gameHegemony.rander();

                    gamePlayer.bu_getHeros = [];
                    gamePlayer.init_bu_getHeros();
                    gamePlayer.updateBattleUnitHeros();

                    this._current_waves = data.data.ninjaFight["current_wave"];

        //            // 佣兵
        //            gamePlayer.bu_getHires = [];
        //            gamePlayer.init_bu_getHires();

                    this.init_map();
                }, _this);
                Netty.shared().sendPackage(SVRCMD.NinjaFightInfo, []);
            }
        }, Delgate.delgate_FightGoView);
    },

    addRes:function() {
        this._super(res_expedition);
    },

    initLayer:function() {
        this._super();

        // 2.0 có 5 độ khó. Mảng phải là của RIÊNG layer này: trước đây nó khai báo ở prototype
        // nên mỗi lần mở lại màn là push thêm 3 phần tử, chỉ số lệch dần (bug ẩn).
        this.difficultName = [];
        this.difficultName.push(LANSTR.ExpeditionMain_nandu01);
        this.difficultName.push(LANSTR.ExpeditionMain_nandu02);
        this.difficultName.push(LANSTR.ExpeditionMain_nandu03);
        // Độ khó 4/5 viết thẳng trong JS — file ngôn ngữ không đi qua cập nhật nóng.
        this.difficultName.push("Độ khó: Địa Ngục");
        this.difficultName.push("Độ khó: Ác Mộng");

        this._frame_bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 30, ExpeditionRes.training_map_frame, this, 5);
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose, 5);
        this._title_bg = NumUnit.initImage(this._frame_bg.x, this._frame_bg.y + this._frame_bg.height/2 - 30, ExpeditionRes.crusade_title_bg, this, 5);

        //获取每日信息
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            var errorcode = pkgReader.getErrorCode(data);
            if(errorcode){
                if(errorcode == ERRORCODE.SEVER_ERROR) {
                    cc.log(pkgReader.getErrorMsg(data));
                }
                return;
            }
            if(data.data.key != "NINJA_FIGHT_RESET_COUNT") return;
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);

            // Tổng số lần "Bắt đầu lại" lấy từ ninjaFight.resetTotal của server (2.0: VIP10+ được 2),
            // nên chỉ giữ lại số lần ĐÃ dùng ở đây rồi tính lại khi có NinjaFightInfo.
            this._resetUsed = data.data["value"] || 0;
            this.updateRemainCount();
            Netty.shared().sendPackage(SVRCMD.NinjaFightInfo, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["NINJA_FIGHT_RESET_COUNT"]);

        EventDispatcher.shared().addListener(SVRCMD.NinjaFightInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NinjaFightInfo);
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                Loading.remove();
                return ;
            }
            this._data = data.data;

            // 每个账号第一次进忍界争霸（相当于重置）
            if(data.data.ninjaFight == null)
            {
                this._diff_index = 1;
                this.toReset(this._diff_index);
                this.init_bg();
                return;
            }

            this._diff_index = data.data.ninjaFight.difficult;
            this._hasPass3 = data.data.hasPass3
            // 2.0: server trả "đã qua độ khó đang chơi" và tổng số lần bắt đầu lại trong ngày.
            this._hasPassCur = data.data.hasPassCur;
            this._resetTotal = data.data.ninjaFight.resetTotal;
            this.updateRemainCount();
            gamePlayer.bu_getHeros = [];
            gamePlayer.init_bu_getHeros();
            gamePlayer.updateBattleUnitHeros();

            this.box_arr = [];
            for(var i in data.data.fightWaves)
            {
                if(data.data.fightWaves[i].has_pick == 1) {
                    this.box_arr.push(EXPEDITIONCONST.BOX_STATUS_OPEN);
                } else {
                    this.box_arr.push(EXPEDITIONCONST.BOX_STATUS_CLOSE);
                }
            }

            this._chapter_arr = [];

            if(data.data.ninjaFight["hero_info"] != "" || data.data.ninjaFight["hire_info"] != ""){
                if(data.data.ninjaFight["hire_info"] != "") {   // 判断是否有佣兵
                    var hero_json = JSON.parse(data.data.ninjaFight["hero_info"]);
                    var hire_json = JSON.parse(data.data.ninjaFight["hire_info"]);
                    for(var i in hire_json){
                        hero_json[hire_json[i].id] = {
                            id : hire_json[i].id,
                            hp : hire_json[i].hp,
                            power : hire_json[i].power
                        }
                    }
                    gameHegemony.hero_info = JSON.stringify(hero_json);
                } else  {
                    gameHegemony.hero_info = data.data.ninjaFight.hero_info;
                }
            } else {
                gameHegemony.hero_info = "";
            }

            for(var i in data.data.fightWaves){
                this._chapter_arr.push(data.data.fightWaves[i]);
            }
            var len = this._chapter_arr.length;
            if(this._chapter_arr[len-1].npc_info != ""){
                gameHegemony.npc_info = this._chapter_arr[len-1].npc_info;
            } else {
                gameHegemony.npc_info = "";
            }
            gameHegemony.rander();

            // 佣兵
//            gamePlayer.bu_getHires = [];
//            if(data.data.ninjaFight["hire_key"] != "") {   // 本次争霸有用过佣兵时，不可再用其他佣兵（重置后即清空hire_key和hire_info）
//                var hire_hero = JSON.parse(data.data.ninjaFight["hire_hero"]);
//                var hire_arr = [];
//                hire_arr.push(hire_hero);
//                gamePlayer.init_getHires(hire_arr);
//                gamePlayer.init_bu_getHires();
//                gamePlayer.updateBattleUnitHire();
//            } else {
//                gamePlayer.init_bu_getHires();
//            }

            this._current_waves = data.data.ninjaFight["current_wave"];

            this.init_map();
            this.init_bg();

            Loading.remove();
        }, this);
    },

    init_bg : function () {

        // 标题
        var title = NumUnit.initImage(this._title_bg.x - 50, this._title_bg.y, ExpeditionRes.crusade_rjzb, this, 5);
        this._title_difficult = NumUnit.initImage(this._title_bg.x + 80, title.y, this.difficultIconRes(this._diff_index), this, 5);
        this.refreshDifficultIcon(this._title_difficult);

        var foot_bg = NumUnit.initScale9Sprite(this._size.width/2, 92, 750, 86, this, 1, 5);
        this._foot_bg = foot_bg;

        var lower_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toLowerDifficulty, this);
        this._lower_btn = lower_btn;
        lower_btn.setPosition(this._size.width/2 - 270, foot_bg.y);
        NumUnit.initLabelWithStrParser(lower_btn.width/2, lower_btn.height/2, lower_btn, LANSTR.ExpeditionMain_lower, null, cc.color.WHITE, null, 0, 0, null, null, gameColor.btn_yellow, 3);

        var rule_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toLookRule, this);
        this._rule_btn = rule_btn;
        rule_btn.setPosition(this._size.width/2 - 90, lower_btn.y);
        NumUnit.initLabelWithStrParser(rule_btn.width/2, rule_btn.height/2, rule_btn, LANSTR.ExpeditionMain_rule, null, cc.color.WHITE, null, 0, 0, null, null, gameColor.btn_yellow, 3);

        var reward_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toExchangeReward, this);
        this._reward_btn = reward_btn;
        reward_btn.setPosition(this._size.width/2 + 90, lower_btn.y);
        NumUnit.initLabelWithStrParser(reward_btn.width/2, reward_btn.height/2, reward_btn, LANSTR.ExpeditionMain_reward, null, cc.color.WHITE, null, 0, 0, null, null, gameColor.btn_yellow, 3);

        this._again_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toAgainStart, this);
        this._again_btn.setPosition(this._size.width/2 + 270, lower_btn.y);
        NumUnit.initLabelWithStrParser(this._again_btn.width/2, this._again_btn.height/2, this._again_btn, LANSTR.ExpeditionMain_again, null, cc.color.WHITE, null, 0, 0, null, null, gameColor.btn_yellow, 3);
        this._again_btn.setVisible(false);

        this._sweep_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toSweep, this);
        this._sweep_btn.setPosition(this._size.width/2 + 340, lower_btn.y);
        NumUnit.initLabelWithStrParser(this._sweep_btn.width / 2, this._sweep_btn.height / 2, this._sweep_btn, LANSTR.FightGoView_mopupTxtOnce, null, cc.color.WHITE, null, 0, 0, null, null, cc.color.BLACK, 3);
        this._sweep_btn.setVisible(false);

        var menu_btn = cc.Menu.create(lower_btn, rule_btn, reward_btn, this._again_btn, this._sweep_btn);
        menu_btn.setPosition(0, 0);
        this.addChild(menu_btn, 5);

        this._again_img = NumUnit.initImage(this._again_btn.x, this._again_btn.y, ExpeditionRes.button_middle_choose_hui, this, 5);
        NumUnit.initLabelWithStrParser(this._again_img.width/2, this._again_img.height/2, this._again_img, LANSTR.ExpeditionMain_again, null, cc.color.WHITE, null, 0, 0, null, null, cc.color.BLACK, 3);
        this._again_img.setVisible(false);

        // 判断重置次数是否用完
        if(this._remainCount <= 0) {
            this._again_img.setVisible(true);
        } else {
            this._again_btn.setVisible(true);
        }

        this.updateBtnStatus()

        //this._remainTxt = NumUnit.initLabelWithStrParser(this._size.width/2 + 80, rule_btn.y, null, LANSTR.ExpeditionMain_remain, [this._remainCount], cc.color.WHITE, null, 140);
        //this.addChild(this._remainTxt, 5);

        // 监听升级难度事件
        EventDispatcher.shared().addListener(EventConst.updateExpeditionDifficult, function() {
            this._diff_index++;
            if (this._difficultTxt)
                this._difficultTxt.setString(this.difficultName[(this._diff_index-1)]);
            this.updateDifficult();
        }, this);

        // 监听重新开始事件
        EventDispatcher.shared().addListener(EventConst.againExpedition, function(cmd, data) {
            this._diff_index = data[0];
            // 标题
            this.refreshDifficultIcon(this._title_difficult);
            if (this._difficultTxt)
                this._difficultTxt.setString(this.difficultName[(this._diff_index-1)]);

            // 判断重置次数是否用完
            this._again_btn.setVisible(false);
            this._again_img.setVisible(true);

            this.toReset(this._diff_index);
        }, this);
    },

    // 2.0: ảnh độ khó chỉ có 1..3; 4 (Địa Ngục) và 5 (Ác Mộng) dùng lại ảnh số 3 + tô màu.
    difficultIconRes : function (difficult) {
        if (difficult >= 4) return ExpeditionRes.crusade_difficult_3;
        return "#crusade_difficult_" + difficult + ".png";
    },

    // Độ khó 4 (Địa Ngục) / 5 (Ác Mộng): ẩn ảnh, hiện chữ tên màu đỏ/tím. 1..3: hiện ảnh như cũ.
    refreshDifficultIcon : function (node) {
        if (!node) return;
        if (this._diff_index >= 4)
        {
            var isHell = (this._diff_index == 4);
            var name = isHell ? "Địa Ngục" : "Ác Mộng";
            node.setVisible(false);
            if (!this._diffNameLbl)
            {
                this._diffNameLbl = cc.LabelTTF.create(name, font.font_name, 24);
                this._diffNameLbl.enableStroke(cc.color.BLACK, 3);
                this.addChild(this._diffNameLbl, 5);
            }
            this._diffNameLbl.setString(name);
            this._diffNameLbl.setColor(isHell ? cc.color(230, 60, 60) : cc.color(190, 90, 240));
            this._diffNameLbl.setPosition(node.getPosition());
            this._diffNameLbl.setVisible(true);
            return;
        }
        if (this._diffNameLbl) this._diffNameLbl.setVisible(false);
        node.setVisible(true);
        var frameName = this.difficultIconRes(this._diff_index);
        if (frameName.charAt(0) == "#") frameName = frameName.substring(1);
        node.setSpriteFrame(frameName);
        node.setColor(cc.color.WHITE);
    },

    // Số lượt "Bắt đầu lại" còn lại = resetTotal (server 2.0) - số lượt đã dùng trong ngày.
    updateRemainCount : function () {
        var total = this._resetTotal || 1;
        var used = this._resetUsed || 0;
        this._remainCount = total - used;
        if (this._remainCount < 0)
            this._remainCount = 0;
    },

    updateBtnStatus: function() {
        // 2.0: qua được độ khó đang chơi thì mở Càn quét. Server cũ không trả hasPassCur thì
        // giữ nguyên điều kiện cũ (độ khó 3 + đã qua độ khó 3).
        var canSweep;
        if (this._hasPassCur === undefined || this._hasPassCur === null)
            canSweep = (this._diff_index == 3 && this._hasPass3 == 1);
        else
            canSweep = (this._hasPassCur == 1);
        if (this._diff_index >= 5)
            canSweep = false;

        if (canSweep) {
            // 折磨
            // 重新布局
            this._foot_bg.setScale(1.22, 1)
            this._lower_btn.setPosition(this._size.width/2 - 360, this._foot_bg.y)
            this._rule_btn.setPosition(this._size.width/2 - 180, this._lower_btn.y)
            this._reward_btn.setPosition(this._size.width/2 - 0, this._lower_btn.y)
            this._again_btn.setPosition(this._size.width/2 + 180, this._lower_btn.y)
            this._again_img.setPosition(this._again_btn.x, this._again_btn.y)
            this._sweep_btn.setPosition(this._size.width/2 + 360, this._lower_btn.y);
            this._sweep_btn.setVisible(true);
        } else
        {
            this._foot_bg.setScale(1, 1)
            this._lower_btn.setPosition(this._size.width/2 - 270, this._foot_bg.y)
            this._rule_btn.setPosition(this._size.width/2 - 90, this._lower_btn.y)
            this._reward_btn.setPosition(this._size.width/2 + 90, this._lower_btn.y)
            this._again_btn.setPosition(this._size.width/2 + 270, this._lower_btn.y)
            this._again_img.setPosition(this._again_btn.x, this._again_btn.y)
            this._sweep_btn.setPosition(this._size.width/2 + 340, this._lower_btn.y);
            this._sweep_btn.setVisible(false);
        }
    },

    init_map : function () {

        if(this._scrollView)
            this._scrollView.removeFromParent();

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        this._scrollView.setTouchEnabled(true);
        this._scrollView.setSize(cc.size(870, 520));
        this._scrollView.x = this._size.width/2 - this._scrollView.width/2;
        this._scrollView.y = 21.5;
        this.addChild(this._scrollView);
        this._scrollView.setInnerContainerSize(cc.size(2880, 520));

        for(var i = 1; i < 4; i++)
        {
            var imageView = NumUnit.initImage(0, 0, "#crusade_map_0" + i + ".jpg", this._scrollView, 0, 0, 0);
            if(i == 1)
                imageView.x = 960*(i - 1);
            else if(i == 2)
                imageView.x = 960*(i - 1) - 2;
            else
                imageView.x = 960*(i - 1) - 4;
            imageView.texture.setAliasTexParameters();
        }

        for(var i = 0; i < ExpeditionMapContent.length; i++)
        {
            var type = ExpeditionMapContent[i].type;
            this.btn = ccui.Button.create();
            this.btn.setTouchEnabled(true);
            if(type == 1){
                this.btn.loadTextures("crusade_" + ExpeditionMapContent[i].icon_id + ".png", "crusade_" + ExpeditionMapContent[i].icon_id + ".png", "", ccui.Widget.PLIST_TEXTURE);
            } else if(type == 2) {
                // 初始化宝箱状态
                if(this.box_arr[parseInt(i/2)] == 0) {
                    this.btn.loadTextures("crusade_box_" + ExpeditionMapContent[i].icon_id + "_open.png", "crusade_box_" + ExpeditionMapContent[i].icon_id + "_open.png", "", ccui.Widget.PLIST_TEXTURE);
                } else {
                    this.btn.loadTextures("crusade_box_" + ExpeditionMapContent[i].icon_id + "_closed.png", "crusade_box_" + ExpeditionMapContent[i].icon_id + "_closed.png", "", ccui.Widget.PLIST_TEXTURE);

                    // 判断是否打到此宝箱
                    if(this._chapter_arr.length >= (ExpeditionMapContent[i].chapter_id - 60000)) {
                        // 已经打到此宝箱 判断此关卡是否打赢
                        if(this._chapter_arr[ExpeditionMapContent[i].chapter_id - 60001].is_win == 1) {
                            this.btn.setOpacity(1);
                            this.box_ready = NumUnit.initImage(ExpeditionMapContent[i].positions[0], ExpeditionMapContent[i].positions[1]-28, "#crusade_box_" + ExpeditionMapContent[i].icon_id + "_ready.png", this._scrollView, 1, 0.5, 0.2);
                            this.box_ready.icon_id = ExpeditionMapContent[i].icon_id;
                            var rotate1 = cc.rotateBy(0.05, 5);
                            var rotate2 = cc.rotateBy(0.1, -10);
                            var rotate3 = cc.rotateBy(0.1, 10);
                            var rotate4 = cc.rotateBy(0.1, -10);
                            var rotate5 = cc.rotateBy(0.05, 5);
                            var delay = cc.delayTime(0.5);
                            var seq = cc.sequence(rotate1, rotate2, rotate3, rotate4, rotate5, delay);
                            this.box_ready.runAction(cc.repeatForever(seq));
                        }
                    }
                }
            }
            this.btn.setAnchorPoint(cc.p(0.5, 0.5));
            this.btn.x = ExpeditionMapContent[i].positions[0];
            this.btn.y = ExpeditionMapContent[i].positions[1];
            this.btn.tab = ExpeditionMapContent[i].chapter_id;
            this.btn.type = type;
            this.btn.addTouchEventListener(this.touchEvent, this);
            this._scrollView.addChild(this.btn);

            // 没打到的关卡或上一个宝箱没打开 加滤镜
            if(this._chapter_arr.length < (this.btn.tab - 60000) || (this.box_arr[this.btn.tab - 60000 - 2] != 0 && this.btn.tab != 60001))
            {
                if(type == 1) {
                    this.btn.loadTextures("crusade_grey_" + ExpeditionMapContent[i].icon_id + ".png", "crusade_grey_" + ExpeditionMapContent[i].icon_id + ".png", "", ccui.Widget.PLIST_TEXTURE);
//                    if(cc.sys.isNative){
//                        var btnImg = NumUnit.initImage(this.btn.x, this.btn.y, "#chapter_" + ExpeditionMapContent[i].icon_id + ".png", this._scrollView);
//                        var grey = cc.shaderCache.getProgram('gray_shader');
//                        btnImg.setShaderProgram(grey);
//                    }
                }
            }
        }

        // 计算当前打到的关卡或是开到的宝箱在地图的坐标
        var index = 0;  // 已开启的宝箱个数
        for(var i in this.box_arr){
            if(this.box_arr[i] == EXPEDITIONCONST.BOX_STATUS_OPEN){
                index++;
            }
        }
        var len = this._chapter_arr.length;
        var xx = ExpeditionMapContent[len - 1 + index].positions[0];
        var yy = ExpeditionMapContent[len - 1 + index].positions[1];

        if(len == 15 && index == 14) {    // 如果打赢最后一关且没开宝箱时（写死的）
            if(this._chapter_arr[14].is_win == 0) {
                xx = ExpeditionMapContent[28].positions[0];
                yy = ExpeditionMapContent[28].positions[1];
            } else if(this._chapter_arr[14].is_win == 1) {
                xx = ExpeditionMapContent[len + index].positions[0];
                yy = ExpeditionMapContent[len + index].positions[1];
            }
        }

        // 待打关卡上加箭头
        var arrows = NumUnit.initImage(xx, yy + 30, resPlist.stagepointer, this._scrollView, 4);
        var move = cc.moveBy(0.5, cc.p(0, 15));
        var action = cc.repeatForever(cc.sequence(move, move.reverse()));
        arrows.runAction(action);

        // 初始化显示区域
        var percent = 100*(xx + 480)/2880;
        if(xx < 480) {
            percent = 0;
        } else if (percent >= (5*100/6)) {
            percent = 100;
        }
        var _this = this;
        _this._scrollView.scrollToPercentHorizontal(percent, 0.1, true);

        // 显示云
        var cloud_X = xx + 400;
        if(cloud_X < 2700) {
            if(cloud_X < 870) {
                cloud_X = 870;
            }
            NumUnit.initImage(cloud_X, _this._scrollView.height/2, ExpeditionRes.cloud, this._scrollView);

            _this._scrollView.setInnerContainerSize(cc.size(cloud_X + 100, 520));
        }
    },

    touchEvent : function (sender, type) {
        switch (type) {
            case ccui.Widget.TOUCH_BEGAN:
                if(sender.type == 1)
                {
                    if(this._chapter_arr.length < (sender.tab - 60000))
                        return;

                    // 判断前一关卡宝箱是否已打开
                    if(sender.tab != 60001){    // 排除第一个关卡
                        if(this.box_arr[sender.tab - 60000 - 2] != 0)
                            return;
                    }

                    sender.setScale(0.9);
                    return true;
                }
                return false;
                break;
            case ccui.Widget.TOUCH_ENDED:
                if(sender.type == 1)
                {
                    if(this._chapter_arr.length < (sender.tab - 60000))
                        return;

                    // 判断前一关卡宝箱是否已打开
                    if(sender.tab != 60001){    // 排除第一个关卡
                        if(this.box_arr[sender.tab - 60000 - 2] != 0)
                            return;
                    }

                    cc.log("开启关卡" + sender.tab);
                    sender.setScale(1.0);

                    var layer = new EnemyInforView(this._targe, this._chapter_arr[sender.tab - 60001], sender.tab, this._groupHires, this._data);
                    this._targe.addChild(layer, 100);
                }
                else if(sender.type == 2)
                {
                    // 判断是否打到此宝箱
                    if(this._chapter_arr.length < (sender.tab - 60000)) {
                        var layer = new ExpeditionBoxView(this._chapter_arr[sender.tab - 60001], sender.tab, null, false);
                        this._targe.addChild(layer, 100);
                        return;
                    }

                    // 已经打到此宝箱 判断此关卡是否打赢
                    if(this._chapter_arr[sender.tab - 60001].is_win == 0)
                    {
                        var layer = new ExpeditionBoxView(this._chapter_arr[sender.tab - 60001], sender.tab, null, false);
                        this._targe.addChild(layer, 100);
                    }
                    else
                    {
                        var index = sender.tab - 60001;
                        cc.log("开启宝箱" + sender.tab);

                        EventDispatcher.shared().addListener(SVRCMD.OpenNinjaFightBox, function(cmd, data) {
                            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.OpenNinjaFightBox);
                            Loading.remove();
                            var errorcode = pkgReader.getPkgError(data);
                            if (errorcode) {
                                return;
                            }

                            sender.touchEnabled = false;

                            var icon_id = this.box_ready.icon_id;
                            var img_box = NumUnit.initImage(sender.x, sender.y-28, "#crusade_box_" + icon_id + "_open.png", this._scrollView, 1, 0.5, 0.2);
                            this.box_ready.removeFromParent();
                            this.box_ready = null;

                            this.effect_down = NumUnit.onEffectforever(this._scrollView, sender.x, sender.y, "skeleton_openbox_down_" + icon_id, "texture_openbox_down_" + icon_id, "effect_openbox_down_" + icon_id, 0);
                            this.effect_up = NumUnit.onEffectOnce(this._scrollView, sender.x, sender.y-5, "skeleton_openbox_up_" + icon_id, "texture_openbox_up_" + icon_id, "effect_openbox_up_" + icon_id);
                            this.effect_up.setLocalZOrder(2);
                            this.effect_star = NumUnit.onEffectOnce(this._scrollView, sender.x, sender.y, "skeleton_openbox_star_" + icon_id, "texture_openbox_star_" + icon_id, "effect_openbox_star_" + icon_id, function() {
                                this.scheduleOnce(function() {
                                    if(this.effect_down) {
                                        juggler.remove(this.effect_down);
                                        this.effect_down.removeFromParent();
                                        this.effect_down = null;
                                    }
                                    if(this.effect_up) {
                                        juggler.remove(this.effect_up);
                                        this.effect_up.removeFromParent();
                                        this.effect_up = null;
                                    }
                                    if(this.effect_star) {
                                        juggler.remove(this.effect_star);
                                        this.effect_star.removeFromParent();
                                        this.effect_star = null;
                                    }
                                    this.init_map();

                                    var layer = new ExpeditionBoxView(this._chapter_arr[sender.tab - 60001], sender.tab, data.data.items, true);
                                    this._targe.addChild(layer, 100);
                                }, 0.2);
                            }, this);
                            this.effect_star.setLocalZOrder(3);

                            // 更新宝箱状态
                            this.box_arr[parseInt(index)] = EXPEDITIONCONST.BOX_STATUS_OPEN;

                            // 标题
                            this.refreshDifficultIcon(this._title_difficult);

                        }, this);

                        Loading.add();
                        Netty.shared().sendPackage(SVRCMD.OpenNinjaFightBox, [this._chapter_arr[index].wave]);
                    }
                }
                break;
            case ccui.Widget.TOUCH_CANCELED:
                if(sender.type == 1)
                    sender.setScale(1.0);
                break;
            default :
                break;
        }
    },

    // 更新难度
    updateDifficult : function () {
        EventDispatcher.shared().addListener(SVRCMD.NinjaFightInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NinjaFightInfo);
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                Loading.remove();
                return ;
            }

            this._data = data.data;
            this._diff_index = data.data.ninjaFight.difficult;
            this._hasPass3 = data.data.hasPass3;
            this._hasPassCur = data.data.hasPassCur;
            this._resetTotal = data.data.ninjaFight.resetTotal;
            this.updateRemainCount();

            this.updateBtnStatus()

            // 标题
            this.refreshDifficultIcon(this._title_difficult);
            if (this._difficultTxt)
                this._difficultTxt.setString(this.difficultName[this._diff_index - 1]);

            this.box_arr = [];
            for(var i in data.data.fightWaves)
            {
                if(data.data.fightWaves[i].has_pick == 1)
                {
                    this.box_arr.push(EXPEDITIONCONST.BOX_STATUS_OPEN);
                } else {
                    this.box_arr.push(EXPEDITIONCONST.BOX_STATUS_CLOSE);
                }
            }

            this._chapter_arr = [];

            for(var i in data.data.fightWaves){
                this._chapter_arr.push(data.data.fightWaves[i]);
            }
            var len = this._chapter_arr.length;
            if(this._chapter_arr[len-1].npc_info != ""){
                gameHegemony.npc_info = this._chapter_arr[len-1].npc_info;
            } else {
                gameHegemony.npc_info = "";
            }
            gameHegemony.rander();

            this._current_waves = data.data.ninjaFight["current_wave"];

            this.init_map();
            Loading.remove();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.NinjaFightInfo, []);
    },

    // 降低难度
    toLowerDifficulty : function () {
        if(this._diff_index <= 1) {
            NumUnit.prompts(LANSTR.ExpeditionMain_yijiangweizuidinandu);
            return;
        }

        var _this = this;
        NumUnit.confirm(LANSTR.ExpeditionMain_jiangdinanduhouwufahuifu, function(){
            EventDispatcher.shared().addListener(SVRCMD.SetNinjaFightDifficult,function(cmd, data){
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.SetNinjaFightDifficult);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    return ;
                }

                _this.updateDifficult();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.SetNinjaFightDifficult, [(_this._diff_index-1)]);
        });
    },

    // 查看规则
    toLookRule : function () {
        var layer = new RuleView();
        this._targe.addChild(layer, 100);
    },

    // 兑换奖励
    toExchangeReward : function () {
        var shop = new ShopNinja(ShopType.SHOP_WAR, ConfigGoods2.ID_SHOP_WAR);
        this._targe.addChild(shop, 100);
    },

    // 重新开始
    toAgainStart : function () {
        if(this._remainCount <= 0) {
            return;
        }

        var layer = new ExpeditionAgainView();
        this._targe.addChild(layer, 100);

        //return;
        //
        //if(this._remainCount <= 0) {
        //    NumUnit.prompts(LANSTR.ExpeditionMain_yiyongwan);
        //    return;
        //}
        //var _this = this;
        //NumUnit.confirm(LANSTR.ExpeditionMain_congxinkaishi, function(){
        //    _this.toReset();
        //});
    },

    toSweep : function () {
        cc.log("toSweep")

        if (this._current_waves >= 15 && this._chapter_arr[14].is_win == 1) {
            NumUnit.prompts(LANSTR.error_22001);
            return;
        }

        if (gamePlayer.findItemNum(ConfigGlobalVar.SWEEP_NINJA_COST_ITEM_ID) < ConfigGlobalVar.SWEEP_NINJA_COST_ITEM_NUM)
        {
            var stone = ConfigGlobalVar.SWEEP_NINJA_COST_STONE_NUM;
            var _this = this
            NumUnit.confirm(LANSTR.FightGoView_meiyoushiyong + stone + LANSTR.FightGoView_zuanshisaodang, function() {
                var layer = new MopupView(0, 0, 1, 2);
                _this._targe.addChild(layer, 27); // 加至主场景 res_main
            });
        } else
        {
            var itemCfg = Config.item[ConfigGlobalVar.SWEEP_NINJA_COST_ITEM_ID]
            var itemName = itemCfg.name || "Vật phẩm"
            var _this = this
            var msg = cc.formatStr(LANSTR.Ninja_Saodangquan_cost, ConfigGlobalVar.SWEEP_NINJA_COST_ITEM_NUM, itemName)
            NumUnit.confirm(msg, function() {
                var layer = new MopupView(0, 0, 1, 2);
                _this._targe.addChild(layer, 27); // 加至主场景 res_main
            });
        }
    },

    toReset : function (difficult) {
        EventDispatcher.shared().addListener(SVRCMD.ResetNinjaFight, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ResetNinjaFight);
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                Loading.remove();
                return ;
            }

//            Netty.shared().sendPackage(SVRCMD.GetGroupHires, []);
            Netty.shared().sendPackage(SVRCMD.NinjaFightInfo, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ResetNinjaFight, [difficult]);

//        EventDispatcher.shared().addListener(SVRCMD.GetGroupHires, function(cmd, data) {
//            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupHires);
//            var errorcode = pkgReader.getPkgError(data);
//            if(errorcode) {
//                Loading.remove();
//                return;
//            }
//
//            gamePlayer.init_getHires(data.data.hires);
//            Netty.shared().sendPackage(SVRCMD.NinjaFightInfo, []);
//        }, this);


        EventDispatcher.shared().addListener(SVRCMD.NinjaFightInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.NinjaFightInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }
            this._data = data.data;
            this._diff_index = data.data.ninjaFight.difficult;
            this._hasPass3 = data.data.hasPass3;
            this._hasPassCur = data.data.hasPassCur;
            this._resetTotal = data.data.ninjaFight.resetTotal;
            this.updateRemainCount();

            this.updateBtnStatus()

            // 标题 + tên độ khó (sau khi bắt đầu lại, độ khó có thể khác lúc mở màn)
            this.refreshDifficultIcon(this._title_difficult);
            if (this._difficultTxt)
                this._difficultTxt.setString(this.difficultName[this._diff_index - 1]);

            this.box_arr = [];
            for(var i in data.data.fightWaves)
            {
                if(data.data.fightWaves[i].has_pick == 1)
                {
                    this.box_arr.push(EXPEDITIONCONST.BOX_STATUS_OPEN);
                } else {
                    this.box_arr.push(EXPEDITIONCONST.BOX_STATUS_CLOSE);
                }
            }

            this._chapter_arr = [];

            if (data.data.ninjaFight["hero_info"] != "") {
                gameHegemony.hero_info = data.data.ninjaFight.hero_info;
            } else {
                gameHegemony.hero_info = "";
            }

            // 更新准备作战队伍（即排除掉佣兵）
            var arr = gameArmy.hegemony_str.split(",");
            for(var i in arr) {
                var id = parseInt(arr[i]);
                if(id > Hero.Hire_ID_BASE){
                    arr.splice(i, 1);
                }
            }
            var str = "";
            for(var i in arr) {
                if(i == (arr.length-1))
                    str += arr[i];
                else
                    str += arr[i] + ",";
            }
            EventDispatcher.shared().dispatchEvent(EventConst.updateHegemonyArmy, [str]);

            for (var i in data.data.fightWaves) {
                this._chapter_arr.push(data.data.fightWaves[i]);
            }
            var len = this._chapter_arr.length;
            if (this._chapter_arr[len - 1].npc_info != "") {
                gameHegemony.npc_info = this._chapter_arr[len - 1].npc_info;
            } else {
                gameHegemony.npc_info = "";
            }
            gameHegemony.rander();

            gamePlayer.bu_getHeros = [];
            gamePlayer.init_bu_getHeros();
            gamePlayer.updateBattleUnitHeros();

            this._current_waves = data.data.ninjaFight["current_wave"];

//            // 佣兵
//            gamePlayer.bu_getHires = [];
//            gamePlayer.init_bu_getHires();

            this.init_map();

            Netty.shared().sendPackage(SVRCMD.DailyGet, ["NINJA_FIGHT_RESET_COUNT"]);
        }, this);

        //获取每日信息
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
            Loading.remove();
            var errorcode = pkgReader.getErrorCode(data);
            if(errorcode){
                if(errorcode == ERRORCODE.SEVER_ERROR) {
                    cc.log(pkgReader.getErrorMsg(data));
                }
                return;
            }

            // Tổng lượt "Bắt đầu lại" lấy từ ninjaFight.resetTotal (server 2.0 quyết định theo VIP).
            this._resetUsed = data.data["value"] || 0;
            this.updateRemainCount();
            //this._remainTxt = NumUnit.stringParser(LANSTR.ExpeditionMain_remain, this._remainCount);
        }, this);
    },

    onExit : function () {
        if(this.effect_down) {
            juggler.remove(this.effect_down);
        }
        if(this.effect_up) {
            juggler.remove(this.effect_up);
        }
        if(this.effect_star) {
            juggler.remove(this.effect_star);
        }
        gameHegemony.hero_arr = [];
        gameHegemony.npc_arr = [];
        this._groupHires = [];
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
