/**
 * TRẬN LIÊN SERVER do CHÍNH CLIENT chạy (J109 #170) — cùng cơ chế Đấu trường thường (#117) và Lôi Đài
 * (J64): server Liên server KHÔNG có engine mô phỏng trận nên không sinh được replay; reply
 * `CrossArenaFight` (1v1) / `CrossDarkArenaFight` (7v7) mang `local_fight` + `def_heros_N` + `seed_N`
 * (server/cross_arena.js hàm `fight`) ⇒ client dựng trận THẬT rồi báo kết quả bằng `ArenaFightReport`
 * (handlers/zzz_dark_arena.js:44-52 chuyển tiếp sang cross_arena.report — lệnh DUY NHẤT server chờ).
 *  · 1v1 (modules/crossPK): 1 ván — đội mình (army_arr_1) vs `def_heros_1`; hết trận FightScene báo như
 *    Đấu trường (bm.arenaFoeId) nên không cần hook riêng.
 *  · 7v7 (modules/crossShadow): 7 ván, đội N đấu đội thủ N; vn.json `CS_ShadowExplain_rule` điều 4
 *    "đầu tiên đạt 4 chiến thắng là thắng" ⇒ dừng khi một bên đủ 4 ván (hoặc hết 7 ván), ván cuối báo
 *    `ArenaFightReport [foe_id, thắng_chung, seed, biên bản]` — cùng thứ tự tham số với 1v1 vì
 *    cross_arena.report đọc p[3] là biên bản.
 * Giữ nguyên nhánh phát lại `fightData1..7` cho server CÓ replay.
 */
var CrossArenaLive = {
    // Bản ghi ninja đối thủ (server gửi bản ghi đầy đủ chỉ số) → Hero dùng được như PvE.
    parseHeros: function(raw) {
        var list = raw;
        if (typeof list === "string" && list.length > 0) {
            try { list = JSON.parse(list); } catch (e) { list = []; }
        }
        if (!Array.isArray(list)) return [];
        var out = [];
        for (var i = 0; i < list.length; i++) {
            var rec = list[i];
            if (!rec) continue;
            var hid = rec.hero_id || rec.id;
            if (!hid || !Config.hero || !Config.hero[hid]) return [];
            var hero = new Hero(Config.hero[hid]);
            hero.initUpdate(rec);
            Hero.applyFoeGems(hero, rec);
            // HERO_HAD để BattleUnit giải nén chỉ số (hp/atk/def trong `micol`), như PvE/PkTeamSet.
            hero.status = Hero.HERO_HAD;
            out.push(hero);
        }
        return out;
    },

    // Một BattleModle cho MỘT ván (null nếu có đơn vị hỏng ⇒ không dựng một trận sai).
    buildBm: function(army, defHeros, seed, index, match) {
        if (!army || !army.length || !defHeros || !defHeros.length) return null;
        var bm = new BattleModle();
        var uid = 0;
        var atkGroup = [];
        for (var i = 0; i < army.length; i++) {
            var hero = army[i].origin || army[i];
            if (!hero) return null;
            var bu = new BattleUnit(hero, hero.maxhp, 0);
            if (!(bu.getMaxHp() > 0)) return null;
            bu.id = ++uid;
            atkGroup.push(bu);
        }
        bm.attackGroup = atkGroup;
        bm.attackGroupBackup = atkGroup.slice(0);
        for (var k = 0; k < defHeros.length; k++) {
            var mu = new BattleUnit(defHeros[k], defHeros[k].maxhp, 0);
            if (!(mu.getMaxHp() > 0)) return null;
            mu.id = ++uid;
            mu.isMonster = false;
            mu.isboss = false;
            bm.defenceGroup.push(mu);
        }
        bm.atk_name = gamePlayer.team_name;
        bm.atk_lv = gamePlayer.team_lv;
        bm.def_name = match.defName;
        bm.def_lv = match.defLv;
        bm.isAttackAvatar = true;
        bm.crossRound = Number(index) || 0;
        bm.serverSettle = !!(match && match.serverSettle); // 1v1 đi đường Đấu trường: FightScene.finishArenaFight đọc cờ này
        if (match.rounds > 1) {
            // Nhiều ván: FightScene gom kết quả vào bm.crossArenaMatch (hook ở FightScene.onBattleEnd).
            bm.crossArenaMatch = match;
            // FightScene chỉ BẬT GHI biên bản khi `bm.arenaFoeId` (FightScene.js:1550 beginWithModle
            // `!!bm.arenaFoeId`) ⇒ vẫn đặt foe/seed của cả trận để mỗi ván có replay báo server; đánh
            // dấu arenaSettled để đường báo MỘT trận của Đấu trường không gửi trùng.
            bm.arenaFoeId = match.foeId;
            bm.arenaSeed = Number(seed) || 0;
            bm.arenaSettled = true;
        } else {
            // 1 ván: báo qua đúng đường Đấu trường #117 — FightScene thấy bm.arenaFoeId.
            bm.arenaFoeId = match.foeId;
            bm.arenaSeed = Number(seed) || 0;
            bm.arenaSettled = false;
        }
        collectBattleModel(bm);
        return bm;
    },

    // Dựng đủ N ván từ reply rồi mở ván 1. rounds = 1 (1v1) hoặc số đội 7v7 (reply team_num).
    start: function(view, data, rounds) {
        var d = data || {};
        var n = Math.max(1, Math.floor(Number(rounds) || 1));
        var npc = view._npcData || {};
        var match = {
            foeId: Number(d.foe_id || npc.player_id || npc.fighter_id) || 0,
            defName: String(d.def_name || npc.player_name || ""),
            defLv: Number(d.def_lv || npc.player_lv) || 1,
            rounds: n, needed: Math.floor(n / 2) + 1,
            seeds: [], bms: [], wins: [], replays: [],
            reported: false, finished: false,
            serverSettle: Number(d.server_settle) === 1, // T45d: server tự chốt ⇒ thoát giữa trận không mô phỏng nốt/không báo
        };
        for (var i = 0; i < n; i++) {
            match.seeds[i] = Number(d["seed_" + (i + 1)]) || Number(d.seed) || 0;
            match.wins[i] = 0;
            match.replays[i] = "";
            var rawDef = d["def_heros_" + (i + 1)] || (i === 0 ? d.def_heros : "");
            var defHeros = this.parseHeros(rawDef);
            var army = view["army_arr_" + (i + 1)];
            var bm = defHeros.length ? this.buildBm(army, defHeros, match.seeds[i], i, match) : null;
            if (!bm) { NumUnit.prompts(LANSTR.ERROR_REPLAYDATA); return false; }
            match.bms.push(bm);
        }
        this.openRound(match, 0);
        return true;
    },

    // Một ván bằng FightScene thật (lock = tự đánh — điều 2; firstplay = có màn kết quả).
    openRound: function(match, index) {
        var bm = match && match.bms ? match.bms[index] : null;
        if (!bm) { NumUnit.prompts(LANSTR.ERROR_REPLAYDATA); return; }
        var bg = Cache.pkBg || "res/background/bg_1001.jpg";
        var resources = NumUnit.prepareLoadingRes([bm]).concat(res_fight).concat([bg]);
        Loading.loadRes(resources, function() {
            if (!checkBattleModel([bm])) { Loading.remove(); return; }
            var fs = new FightScene();
            fs.setBattleData([bg], [bm], "", true, true, true, match.seeds[index]);
            cc.director.runScene(fs);
        });
    },

    // Bảng kết quả như PkTeamSet/FightScene (trận Liên server không thưởng vàng/exp).
    resultView: function(bm, isWin, func, remain) {
        var fightEnd = new FightEndView(null, func, remain);
        var attackGroup = [];
        for (var i in bm.attackGroup) attackGroup.push(bm.attackGroup[i].clone());
        fightEnd.setBm(bm);
        fightEnd.setAttackGroup(attackGroup);
        fightEnd.setGold(0);
        fightEnd.setHeroExp(0);
        fightEnd.setDrop([]);
        fightEnd.setCostSp(0);
        fightEnd.setGroup(bm.attackGroupBackup);
        fightEnd.setChapterId(0);
        fightEnd.refreshView(isWin ? Cache.WIN_WORD : Cache.FAIl);
        return fightEnd;
    },

    // Lưu kết quả + biên bản của MỘT ván (điền một lần; 1 = thắng ván, 2 = thua — quy ước client).
    capture: function(bm, layer) {
        var m = bm && bm.crossArenaMatch;
        if (!m) return;
        var i = Number(bm.crossRound) || 0;
        if (m.wins[i]) return;
        m.wins[i] = bm.result ? 1 : 2;
        m.replays[i] = (layer && layer.arenaReplayData) ? layer.arenaReplayData(bm) : arenaReplayJson(bm);
    },

    // Một bên đã đủ số ván cần thắng ⇒ trận kết thúc sớm (điều 4: đạt 4 trận thắng trước).
    decided: function(m) {
        var atk = 0, def = 0;
        for (var i = 0; i < m.rounds; i++) {
            if (m.wins[i] === 1) atk += 1;
            else if (m.wins[i] === 2) def += 1;
        }
        return atk >= m.needed || def >= m.needed;
    },

    overall: function(m) {
        var atk = 0;
        for (var i = 0; i < m.rounds; i++) if (m.wins[i] === 1) atk += 1;
        return atk >= m.needed;
    },

    // Ván tự kết thúc (engine báo BATTLELOGENDEVENT): gom kết quả, mở ván kế, ván quyết định thì báo.
    roundEnd: function(bm, layer) {
        var m = bm && bm.crossArenaMatch;
        if (!m || m.finished) return;
        this.capture(bm, layer);
        var i = Number(bm.crossRound) || 0;
        var last = i >= m.rounds - 1;
        if (!last && !this.decided(m)) {
            var next = i + 1;
            // Ván này đã xong: cảnh bị thay bằng ván kế nên onExit KHÔNG được coi là "thoát giữa trận".
            bm.crossLeft = true;
            layer.addChild(this.resultView(bm, bm.result, function() { CrossArenaLive.openRound(m, next); }, m.rounds - 1 - i), 2);
            return;
        }
        m.finished = true;
        this.report(m);
        layer.addChild(this.resultView(bm, this.overall(m), null, 0), 2);
    },

    // Gửi kết quả THẬT của cả trận. Server áp hạng/lịch sử + lưu biên bản để xem lại.
    report: function(m) {
        if (!m || m.reported) return;
        var overall = this.overall(m);
        // #119: chỉ báo trận CÓ biên bản do chính engine ghi (không bịa). Chọn ván có kết quả ĐÚNG
        // bằng kết quả chung để server kiểm biên bản khớp.
        var idx = -1;
        for (var i = 0; i < m.rounds; i++) {
            if ((m.wins[i] === 1) === overall && m.replays[i]) { idx = i; break; }
        }
        var replay = idx >= 0 ? m.replays[idx] : "";
        if (!replay) {
            cc.log("cross arena: chưa có biên bản replay — không báo kết quả trận (không bịa)");
            return;
        }
        m.reported = true;
        var seed = Number(m.seeds[idx]) || Number(m.seeds[0]) || 0;
        try {
            var pkt = [Number(m.foeId) || 0, overall ? 1 : 0, seed, replay];
            // J391: nhiều ván (7v7/3v3) ⇒ gửi kèm kết quả + biên bản TỪNG ván để server ghi đủ dòng lịch sử
            // (trước chỉ 1 biên bản ⇒ màn Lịch sử 7v7 không có ván nào, trống/đen). 0 = ván không đánh.
            if (m.rounds > 1) { pkt.push(m.wins.join(",")); pkt.push(JSON.stringify(m.replays)); }
            Netty.shared().sendPackage("ArenaFightReport", pkt);
            return true;
        } catch (e) {
            cc.log("cross arena report error: " + e);
            return false;
        }
    },

    // Thoát giữa trận (nút "Thoát chiến đấu" / rời cảnh): mô phỏng nốt ván đang chạy + các ván còn lại
    // bằng chính engine với cùng seed (chỉ bỏ phần XEM), rồi báo kết quả THẬT.
    finishAll: function(bm, layer) {
        var m = bm && bm.crossArenaMatch;
        if (!m || m.finished) return;
        m.finished = true;
        // T45d+T66 TRƯỚC ĐÂY: server_settle ⇒ ArenaFightQuit rồi thôi ⇒ server chốt bằng mô phỏng của nó,
        // khác trận người chơi vừa xem. Nay mô phỏng nốt ván đang chạy + các ván còn lại bằng CHÍNH engine
        // (cùng seed) và báo ArenaFightReport để server chốt theo trận người chơi vừa xem (T61); chỉ khi
        // không có biên bản mới Quit cho server tự chốt.
        // Cảnh sắp bị huỷ ⇒ bỏ listener UI của engine trước khi chạy nốt (như ShadowArenaLocal: nếu để
        // nguyên, engine dựng nhân vật trên cảnh đang tháo và ném lỗi hiển thị).
        try {
            var ed = EventDispatcher.shared();
            for (var k in BattleEvent) if (typeof BattleEvent[k] === "string") ed.removeListener(BattleEvent[k]);
            if (typeof FightDataManager !== "undefined" && FightDataManager.destroyInstance) FightDataManager.destroyInstance();
        } catch (e) { cc.log("cross arena mute battle listeners: " + e); }
        // J479: chạy nốt Ở NỀN theo lát (ArenaRunout, FightScene.js) — cùng thứ tự/ngữ nghĩa bản đồng bộ cũ.
        var self = this, mgr = BattleManager.shared(), steps = [];
        if (mgr && mgr.isBattleInRunning) { layer._arenaQuit = true; steps.push(ArenaRunout.RUN); }
        steps.push(function(job) {
            job.runErr = null;
            self.capture(bm, layer);
            return self.roundSteps(m, (Number(bm.crossRound) || 0) + 1, layer);
        });
        steps.push(function() {
            if (!self.report(m) && m.serverSettle) {
                try { Netty.shared().sendPackage("ArenaFightQuit", [Number(m.foeId) || 0]); } catch (e) { cc.log("ArenaFightQuit error: " + e); }
            }
        });
        return ArenaRunout.start(mgr, steps, "cross") ? "bg" : undefined;
    },

    // J479: bước nền cho ván j (bản cũ: `for (j; j < m.rounds && !decided(m); j++)`).
    roundSteps: function(m, j, layer) {
        var self = this;
        while (j < m.rounds && !this.decided(m) && !m.bms[j]) j++;
        if (j >= m.rounds || this.decided(m)) return [];
        var bmj = m.bms[j];
        var fail = function(e) {
            cc.log("cross arena next round error: " + e);
            if (!m.wins[j]) { m.wins[j] = 2; m.replays[j] = ""; }
        };
        try { BattleManager.shared().beginWithModle(bmj, true, m.seeds[j]); }
        catch (e) { fail(e); return self.roundSteps(m, j + 1, layer); }
        return [ArenaRunout.RUN, function(job) {
            if (job.runErr) { fail(job.runErr); job.runErr = null; }
            else { try { self.capture(bmj, layer); } catch (e2) { fail(e2); } }
            return self.roundSteps(m, j + 1, layer);
        }];
    },
};

/**
 * Created by Administrator on 2014/12/12.
 *
 * "布阵攻击阵容"界面
 */
var CrossPKEmbattleView = BaseLayer.extend({

    _npcData : null,        // 对手信息
    _npcRank : null,        // 对手排名
    _myDataInfo : null,
    _def_id_arr : null,     // 三组防守阵容Id
    size : null,
    bg : null,
    army_bg : null,
    _select : 0,            // 当前选中页签
    sprite_select : null,   // 页签选中时，加一层图在上面

    hero_arr : null,        // 所获得的hero(根据页签变化)
    scrollView : null,      // 所有忍者列表
    armyScrollView : null,  // 准备战斗队伍列表
    gap : 30,               // 滚动条各元素间距

    army_arr_1 : [],      // 准备战斗队伍一队
    army_arr_2 : [],      // 准备战斗队伍二队
    army_arr_3 : [],    // 准备战斗队伍三队
    army_arr_4 : [],    // 准备战斗队伍四队
    army_arr_5 : [],    // 准备战斗队伍五队
    army_arr_6 : [],    // 准备战斗队伍六队
    army_arr_7 : [],    // 准备战斗队伍七队

    _limitTeam_1: [],  // 禁用队伍1
    _limitTeam_2: [],  // 禁用队伍2

    army_index_1 : 0,     // 已进一队战斗队伍的个数
    army_index_2 : 0,     // 已进二队战斗队伍的个数
    army_index_3 : 0,   // 已进三队战斗队伍的个数
    army_index_4 : 0,     // 已进一队战斗队伍的个数
    army_index_5 : 0,     // 已进二队战斗队伍的个数
    army_index_6 : 0,   // 已进三队战斗队伍的个数
    army_index_7 : 0,   // 已进三队战斗队伍的个数



    // 按钮文字
    _team_1 : null,       // 1队
    _team_2 : null,       // 2队
    _team_3 : null,     // 3队
    _team_4 : null,       // 1队
    _team_5 : null,       // 2队
    _team_6 : null,     // 3队
    _team_7 : null,     // 3队


    _team_floor_1 : null,
    _team_floor_2 : null,
    _team_floor_3 : null,
    _team_floor_4 : null,
    _team_floor_5 : null,
    _team_floor_6 : null,
    _team_floor_7 : null,
    _select_team : 0,       // 当前选中队伍

    _next_btn : null,       // 下一步按钮
    _next_btn_txt : null,   // 下一步按钮上文字

    // 对方阵容队伍图片
    _def_bg : null,
    _team_one_img : null,   // 1队
    // _team_2_img : null,   // 2队
    // _team_3_img : null, // 3队

    _allPower : null,       // 总战斗力

    _teamNum : 5,
    _isReq : false,

    tabName:[],

    ctor : function(npcData, npcRank, myDataInfo) {
        this._super();
        this._isReq = false;

        this.size = cc.director.getWinSize();

        this.tabName.push(LANSTR.FightEmbattleView_tabName01);
        this.tabName.push(LANSTR.FightEmbattleView_tabName02);
        this.tabName.push(LANSTR.FightEmbattleView_tabName03);
        this.tabName.push(LANSTR.FightEmbattleView_tabName04);

        this._teamNum = npcData.team_num

        this._npcData = npcData;
        this._npcRank = npcRank;
        this._myDataInfo = myDataInfo;
        //this._def_id_arr = def_id_arr;

        this.army_arr_1 = [];
        this.army_arr_2 = [];
        this.army_arr_3 = [];
        this.army_arr_4 = [];
        this.army_arr_5 = [];
        this.army_arr_6 = [];
        this.army_arr_7 = [];
        this._limitTeam_1=[];
        this._limitTeam_2=[];

        // 初始化进攻队伍

        // for(var n = 0; n < this._teamNum; n++)
        // {
        //     var index = n + 1
        //     if(this._myDataInfo.rank["atk_heros_" + index].length > 0)
        //     {
        //         var arr = this._myDataInfo.rank["atk_heros_" + index].split(",");
        //         for(var i in arr) {
        //             var id = Number(arr[i]);
        //             for(var j in gamePlayer.getHeros) {
        //                 if(id == gamePlayer.getHeros[j].id)
        //                     this["army_arr_"+index].push(gamePlayer.getHeros[j]);
        //             }
        //         }
        //     }
        // }

        // for(var i = 0; i < this._teamNum; i++)
        // {
        //     var index = i + 1
        //     if(this["army_arr_"+index].length > 5)
        //         this["army_arr_"+index]= [];
        //     this["army_index_" + index] = this["army_arr_"+index].length;
        // }

        this["army_index_1"] = 0

        // 禁用队伍1
        if(this._npcData["def_heros_" + 2].length > 0) {
            var list = this._npcData["def_heros_" + 2].split(",")
            for(var i = 0; i < list.length; i++)
            {
                var id = Number(list[i]);
                this._limitTeam_1.push(id);
            }

        }

        // 禁用队伍2
        // if(this._npcData["def_heros_" + 3].length > 0) {
        //     var list = this._npcData["def_heros_" + 3].split(",")
        //     for(var i = 0; i < list.length; i++)
        //     {
        //         var id = Number(list[i]);
        //         this._limitTeam_2.push(id);
        //     }
        // }


        this.init_bg();
        gamePlayer.updateHerosSort();

        this.initNinja();   // 按类型显示忍者
        this.updateArmy();  // 战斗队伍

        EventDispatcher.shared().addListener(EventConst.chooseHero, function(cmd, data){
            this.onChooseHero(data[0]);
        }, this);
    },

    init_bg : function() {
        this.bg = cc.Sprite.create(MapRes.board_fight_choose);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0.5;
        this.bg.x = WINSIZE.width/2 - 30;
        this.bg.y = WINSIZE.height/2 + 80;
        this.addChild(this.bg);

        // 回退按钮
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose);

        // 准备作战忍者背景图
        this.army_bg = NumUnit.initImage(this.size.width/2 - 80, 40, MapRes.board_choosed, this);
        for(var j = 0; j < 5; j++) {
            var icon_bg = NumUnit.initImage(this.army_bg.x - 275 + j*137, 48, UiRes.kuang_ninja, this);
            icon_bg.setTag(1004 - j);
            NumUnit.initImage(icon_bg.x, 93, MapRes.board_choosed_frame, this);
        }

        // 页签
        var table_select = cc.Menu.create();
        for(var i = 0; i < MAPCONST.PK_EMBATTLE_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this.bg.x + this.bg.width/2 + btn.width - 38;
            btn.y = this.bg.y + this.bg.height/2 - 75 * i - 170;
            btn.tag = Hero.TROOP_ALL + i;
            NumUnit.initLabelBlack(btn.width - 30, btn.height / 2, btn, 28, this.tabName[i], null, null, 0, 0, 1);   // 页签上的文字
            table_select.addChild(btn);
        }
        table_select.setPosition(0,0);
        this.addChild(table_select, 0);

        // 选中页签时加一层假的覆盖其上
        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 75 * (this._select % 1000) - 170;
        // 页签上的文字
        this.sprite_select.txt = NumUnit.initLabelBlack(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, 28, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);

        // 左侧队伍页签按钮
        this.initTeamTab()

        // 下一步按钮
        this._next_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onNextStep, this);
        this._next_btn.setPosition(this.size.width - 110, 80);
        this._next_btn_txt = NumUnit.initLabelYellow(this._next_btn.width/2, this._next_btn.height/2, this._next_btn, Cache.languageConfig.ShadowNext_labelSize, LANSTR.UnionWarView_kaishi);
        var menu_next = cc.Menu.create(this._next_btn);
        menu_next.setPosition(0, 0);
        this.addChild(menu_next);

        // 总战斗力
        this._allPower = NumUnit.initLabel(this._next_btn.x, 150, this, Cache.languageConfig.PkTeamSet_powerSize, LANSTR.PkFoeDetial_power + "\n0");
        this._allPower.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
    },

    // 队伍标签
    initTeamTab : function()
    {
        var scroll_W = 200
        var itemH = 90
        var scroll_H = 430;
        var allowH = 50
        var tabgap = 1

        var all_itemH = (itemH + tabgap) * this._teamNum + (allowH+tabgap) * (this._teamNum -1)   // 全部 items 的总高度

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setAnchorPoint(cc.p(0.5, 0.5))
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_itemH));
        var x = this.bg.x - this.bg.width/2 - 5;
        scrollView.setPosition(x, this.bg.y - 130);
        this.addChild(scrollView, 0);

        var posy = all_itemH  - itemH / 2
        for(var n = 0; n < this._teamNum; n++)
        {
            var index = n + 1
            var btn = NumUnit.initButtonUI(ShadowRes.choose_bg, ShadowRes.choose_bg, this.chooseTeam, this);
            btn.x = btn.getContentSize().width / 2 + 2
            btn.y = posy
            btn.tag = n

            var image =  index
            this["_team_floor_" + index] = NumUnit.initImage(btn.width/2, btn.height/2, ShadowRes["team_floor_" + image], btn);
            var teamOneString = cc.formatStr(LANSTR["ShadowSetView_team" + index], this["army_index_" + index])
            this["_team_" + index] = NumUnit.initLabelBlack(btn.width/2, btn.height/2, btn, 22, teamOneString);
            this["_team_floor_" + index].setVisible(n==0)

            scrollView.addChild(btn);

            //箭头
            posy = posy - tabgap - itemH
            NumUnit.initImage(btn.x, posy + 20, ShadowRes.next_arrows, scrollView);

            posy = posy - tabgap - allowH
        }

        this._scrollView = scrollView

        this._scrollView .setVisible(false)
    },

    updateScoll:function()
    {
        if(!this._scrollView) return
        var scroll_W = 200
        var itemH = 90
        var scroll_H = 380;
        var allowH = 50
        var tabgap = 1
        var all_itemH = (itemH + tabgap) * this._teamNum + (allowH+tabgap) * (this._teamNum -1)   // 全部 items 的总高度

        var offy = (itemH + tabgap +allowH) * (this._teamNum - 1 - this._select_team)
        offy = offy > (all_itemH - scroll_H) ? all_itemH - scroll_H : offy

        var onUpdate = function()
        {

            this._scrollView.getInnerContainer().setPosition(0, -offy)
        }

        this.scheduleOnce(onUpdate, 0.02);
    },

    chooseTeam : function (btn) {
        if(this._select_team == btn.tag)
            return;

        for(var n = 0; n < this._teamNum; n++)
        {
            var index = n + 1
            this["_team_floor_" + index].setVisible(false)
        }

        this._select_team = btn.tag;
        this["_team_floor_" + (this._select_team+1)].setVisible(true)
        var str = (this._select_team + 1) == this._teamNum ? LANSTR.ShadowSetView_sure : LANSTR.ShadowSetView_next
        this._next_btn_txt.setString(str);


        this.initNinja();
        // 更新战斗队伍
        this.updateArmy();

        var str = "tean_" + (this._select_team + 1) + ".png"
        this._team_one_img.setSpriteFrame(str);
    },

    _finishFightRequest: function() {
        if (this._fightRequestTimeout) this.unschedule(this._fightRequestTimeout);
        this._fightRequestTimeout = null;
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossArenaFight);
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossSetArenaLineup);
        if (this._isReq) Loading.remove();
        this._isReq = false;
        if (this._next_btn) this._next_btn.setEnabled(true);
    },

    _beginFightRequest: function() {
        this._isReq = true;
        if (this._next_btn) this._next_btn.setEnabled(false);
        Loading.add(LANSTR.Loading_txt2, 0);
        var self = this;
        this._fightRequestTimeout = function() {
            self._finishFightRequest();
            NumUnit.prompts(LANSTR.Netty_fail);
            Loading.loadRes(res_main, function() { cc.director.runScene(new MainScene()); });
        };
        this.scheduleOnce(this._fightRequestTimeout, 120);
    },

    onNextStep : function () {
        if (this._isReq || this._replayLoading) {
            return;
        }

        // this._team_floor_1.setVisible(false);
        // this._team_floor_2.setVisible(false);
        // this._team_floor_3.setVisible(false);
        for(var n = 0; n < this._teamNum; n++)
        {
            var index = n + 1
            this["_team_floor_" + index].setVisible(false)
        }

        if(this._select_team != this._teamNum - 1)
        {
            this._select_team = this._select_team + 1;

            this.updateScoll()
            this.initNinja();
            // 更新战斗队伍
            this.updateArmy();

            var index = this._select_team + 1
            this["_team_floor_" + index].setVisible(true);
            var image = "tean_" + index + ".png"
            this._team_one_img.setSpriteFrame(image);

            if(this._select_team == this._teamNum - 1)
            {
                this._next_btn_txt.setString(LANSTR.ShadowSetView_sure);
            }
        }
        else
        {
            var index = this._select_team + 1
            this["_team_floor_" + index].setVisible(true);
            var image = "tean_" + index + ".png"
            this._team_one_img.setSpriteFrame(image);

            for(var n = 0; n < this._teamNum; n++)
            {
                var index = n + 1
                var army = this["army_arr_" + index]
                if(army.length <= 0)
                {
                    NumUnit.prompts(LANSTR["ShadowSetView_"+ index + "duimeiren"]);
                    return
                }
            }


            // 进入战斗
            this._isReq = true;
            if (this._next_btn) {
                this._next_btn.setEnabled(false);
            }

            var heroIdsList = []

            for(var n = 0; n < this._teamNum; n++)
            {
                heroIdsList[n] = ""
                var army_arr = this["army_arr_" + (n+1)]
                for(var i in army_arr) {
                    if(i == (army_arr.length-1))
                        heroIdsList[n] += army_arr[i].config.id;
                    else
                        heroIdsList[n] += army_arr[i].config.id + ",";
                }
            }


            this._beginFightRequest();
            EventDispatcher.shared().addListener(SVRCMD.CrossArenaFight, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossArenaFight);
                if (pkgReader.getPkgError(data)) { this._finishFightRequest(); return; }
                // J109: server Liên server không có engine mô phỏng trận ⇒ reply chỉ mang `local_fight` +
                // `def_heros_1` + `seed` (không có fightData1). Client chạy trận THẬT như Đấu trường
                // (#117) rồi FightScene báo ArenaFightReport. Nhánh phát lại fightData1 bên dưới giữ
                // nguyên cho server CÓ replay.
                if (data.data.local_fight) {
                    this._finishFightRequest();
                    CrossArenaLive.start(this, data.data, 1);
                    return;
                }
                try {
                    var records = [data.data.fightData1];
                    var models = [];
                    for (var i = 0; i < records.length; i++) {
                        if (typeof records[i] !== "string" || !records[i]) throw new Error("Missing battle recording");
                        var recording = getBattleRecData(data.data.useZip, records[i]);
                        if (!recording || typeof recording.bm !== "string" || !recording.bm || typeof recording.result !== "boolean") throw new Error("Invalid battle recording");
                        var model = BattleModle.getModleFromString(recording.bm.split(","));
                        var replay = new ReplayData(model);
                        replay.data = recording;
                        model.replaydata = replay;
                        model.result = recording.result;
                        model.resetForReplay();
                        models.push(model);
                    }
                    var bg = Cache.pkBg;
                    var resources = NumUnit.prepareLoadingRes(models).concat(res_fight).concat([bg]);
                    // Loading replaces this scene and runs onExit before its callback.
                    // Finish the request while native controls are still alive; the loader owns replay next.
                    this._replayLoading = true;
                    this._finishFightRequest();
                    if (this._next_btn) this._next_btn.setEnabled(false);
                    var replayStarted = false;
                    Loading.loadRes(resources, function() {
                        if (replayStarted) return;
                        replayStarted = true;
                        var scene = new ReplayScene();
                        scene.setReplayData(bg, models[0], true, models);
                        cc.director.runScene(scene);
                    });
                } catch (error) {
                    this._replayLoading = false;
                    this._finishFightRequest();
                    NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
                }
            }, this);
            EventDispatcher.shared().addListener(SVRCMD.CrossSetArenaLineup, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossSetArenaLineup);
                if (pkgReader.getPkgError(data)) { this._finishFightRequest(); return; }
                SoundManager.playEffect(res.battleStartBgm);
                try { if (typeof ArenaRunout !== "undefined") ArenaRunout.flush(); } catch (eF) { cc.log("ArenaRunout.flush: " + eF); }   // J479: trận nền báo trước
                Netty.shared().sendPackage(SVRCMD.CrossArenaFight, [this._npcData.server_id, this._npcData.player_id]);
            }, this);
            Netty.shared().sendPackage(SVRCMD.CrossSetArenaLineup, [1, heroIdsList[0], "", ""]);

        }
    },

    initNinja : function () {
        // 忍者
        this.hero_arr = [];
        var arr_getHero = [];
        for(var i in gamePlayer.getHeros) {     // 玩家自己的英雄
            if((this._select == Hero.TROOP_ALL) || (this._select == gamePlayer.getHeros[i].config.type)) {
                arr_getHero.push(gamePlayer.getHeros[i]);
            }
        }

        // 避免受其他战斗模块选英雄后改变英雄选中状态影响
        for(var i in arr_getHero) {
            arr_getHero[i].ischoosed = false;
            if(this._limitTeam_1.indexOf(arr_getHero[i].id) != -1 || this._limitTeam_2.indexOf(arr_getHero[i].id) != -1)
                arr_getHero[i].isLimited = true;
            else
                arr_getHero[i].isLimited = false;


                var index = this._select_team + 1
                for(var j in this["army_arr" +index])
                {
                    if(arr_getHero[i].id == this["army_arr" +index][j].id) {
                        arr_getHero[i].ischoosed = true;
                    }
                }
        }
        this.onSortHero(arr_getHero);

        // 切换页签时先删除之前的
        if(this.scrollView) {
            this.scrollView.removeFromParent();
            this.scrollView = null;
        }

        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setTouchEnabled(true);
        this.scrollView.setSize(cc.size(700, 370 - 90));
        this.scrollView.x = this.bg.x - this.scrollView.width/2;
        this.scrollView.y = this.scrollView.height/2 + 30 + 30;
        this.addChild(this.scrollView);

        // 显示对手信息
        this._def_bg = NumUnit.initImage(this.bg.x, this.bg.y + this.bg.height/2 - 76, ShadowRes.opponent_floor, this);
        this._team_one_img = NumUnit.initImage(this._def_bg.x - this._def_bg.width/2 + 90, this._def_bg.y + 25, ShadowRes.tean_1, this);
        var def_txt = NumUnit.initLabel(this._team_one_img.x, this._team_one_img.y - 60, this, Cache.languageConfig.Shadow_duifang, LANSTR.ShadowEmbattleView_duifangzhenrong);
        this.npcArmy(); // 对手阵容

        var innerWidth = this.scrollView.width;
        var innerHeight = (parseInt(arr_getHero.length / 5) + 1) * (100 + this.gap);
        this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        for(var j = 0; j < arr_getHero.length; j++)
        {
            var item = new CrossPKSetHeroItem(arr_getHero[j], this.army_arr_1, this.army_arr_2, this.army_arr_3, this.army_arr_4, this.army_arr_5, this.army_arr_6, this.army_arr_7, this._select_team, this._teamNum);
            item.x = innerWidth/2 - (item.width + this.gap) * (2 - j%5);
            item.y = this.scrollView.getInnerContainerSize().height - item.height/2 - (item.height + this.gap) * parseInt(j/5) - this.gap/2;
            this.hero_arr.push(item);
            this.scrollView.addChild(this.hero_arr[j]);
        }
    },

    // 对手阵容
    npcArmy : function () {
        // 第一名都不显示，前50名2、3队都不显示，50-500不显示3队，500名以后都显示
        var index = this._select_team + 1

        var def_heros_1 = null;
        if(this._npcData["def_heros_" + index].length > 0) {
            def_heros_1 = JSON.parse(this._npcData["def_heros_" + index]);
        }

        var showTeam = this._teamNum
        if(index == 1)
        {
            for(var i = 0; i < 5; i++) {
                NumUnit.initImage(this._def_bg.x - 120 + 90*i, this._def_bg.y, ShadowRes.unknown, this);
            }
        } else {
            if(def_heros_1) {
                for (var i = 0; i < def_heros_1.length; i++) {
                    var icon_id = Hero.getIconByHeroIdNQuality(def_heros_1[i].hero_id, def_heros_1[i].quality);
                    var headImg = NumUnit.initImageTwo(this._def_bg.x - 120 + 90*i, this._def_bg.y, "#head_" + icon_id + ".jpg", "#head_quality_" + def_heros_1[i].quality + ".png", this, 0, 0.5, 0.5);
                    headImg.setScale(0.75);
                    var floor = NumUnit.initImage(20, 20, UiRes.team_level, headImg);
                    NumUnit.initLabel(floor.width/2, floor.height/2, floor, 24, def_heros_1[i].lv);

                    var hero = def_heros_1[i]
                    if(hero.bagate_level && hero.bagate_level> 0){
                        NumUnit.initImage(headImg.width-15, headImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), headImg);
                    }
                    else{
                        NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
                    }
                }
            }
            
        }

    },

    // 英雄按先品质、后等级、最后id排列
    onSortHero : function(arr) {
        arr.sort(function(a, b){
            if(a.quality.quality < b.quality.quality)
                return 1;
            else if(a.quality.quality > b.quality.quality)
                return -1;
            else {
                if(a.level < b.level)
                    return 1;
                else if(a.level > b.level)
                    return -1;
                else {
                    if(a.config.id < b.config.id)
                        return -1;
                    else
                        return 1;
                }
            }
        });

        return arr;
    },

    // 选择页签
    onTableSelect:function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 75 * (this._select) - 170;
        this.sprite_select.txt.setString(this.tabName[this._select]);

        var str = "tean_" + (this._select_team + 1) + ".png"
        this._team_one_img.setSpriteFrame(str);

        cc.log("切页" + btn.tag);
    },

    // 更新战斗队伍
    updateArmy : function () {
        if(this.armyScrollView)
            this.armyScrollView.removeFromParent();

        this.armyScrollView = ccui.ScrollView.create();
        this.armyScrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        this.armyScrollView.setTouchEnabled(true);
        this.armyScrollView.setAnchorPoint(cc.p(0, 0));
        this.armyScrollView.setSize(cc.size(750, 180));
        this.armyScrollView.setPosition(this.army_bg.x - this.army_bg.width/2 + 30, this.army_bg.y - 35);
        this.addChild(this.armyScrollView);

        var innerWidth = this.armyScrollView.width;
        var innerHeight = this.armyScrollView.height;
        this.armyScrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        var army_arr = this["army_arr_" + (this._select_team+1)]


        var power = 0;
        for(var i = 0; i < army_arr.length; i++)
        {
            var frame = this.getChildByTag(1000 + i);
            var item = new FightArmyHeroItem(army_arr, i);
            item.setAnchorPoint(cc.p(0,0.5));
            item.x = 8 + (4-i) * 137;
            item.y = this.armyScrollView.height / 2
            this.armyScrollView.addChild(item);
            power += army_arr[i].getPower();
        }

        this._allPower.setString(LANSTR.PkFoeDetial_power + "\n" + power);
    },

    // 选择忍者
    onChooseHero : function (data) {
        var army_arr = [];          // 当前队伍
        var army_other_arr = [];    // 其余队伍

        var index = this._select_team + 1
        army_arr = this["army_arr_" + index];
        //army_other_arr = this.army_arr_2.slice(0);

        for(var i = 0; i < this._teamNum; i++)
        {
            if(i != this._select_team)
            {
                var army = this["army_arr_"+(i+1)]
                for(var n in army) {
                    army_other_arr.push(army[n]);
                }
            }
        }

        for(var i in army_arr) {
            if(army_arr[i].id == data.id) {    // 选择相同忍者
                // 从战斗队伍飞到选择区域
                this.flyBackEffect(data);
                return;
            } else if(army_arr[i].config.id == data.config.id) {
                NumUnit.prompts(LANSTR.FightEmbattleView_notongshishangchang);
                return;
            }
        }

        for(var i in army_other_arr) {
            if(army_other_arr[i].config.id == data.config.id) {
                NumUnit.prompts(LANSTR.ShadowSetView_notchooseotherarmy);
                return;
            }
        }

        if(this["army_index_" + index] >= 5)
        {
            NumUnit.prompts(LANSTR.ShadowSetView_onlyfive);
            return;
        }

        this["army_index_" + index]++;


        for(var i = 0; i < this._teamNum; i++)
        {
            var index = i + 1
            var teamOneString = cc.formatStr(LANSTR["ShadowSetView_team" + index], this["army_index_" + index]);
            this["_team_"+index].setString(teamOneString)
        }

        data.ischoosed = true;
        army_arr.push(data)


        this.onArmySort();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [this._select_team, data]);

        // 忍者飞到战斗队伍效果
        this.enterArmyEffect(data);
    },

    // 忍者飞到战斗队伍效果
    enterArmyEffect : function(data) {
        // 计算出起始点
        var obj = null;
        for(var i in this.hero_arr) {
            if(data.id == this.hero_arr[i]._hero.id){
                obj = this.hero_arr[i];
            }
        }
        var star_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        var icon_id = Hero.getHeroAwakenIconId(data);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality.quality + ".png", this, 10);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;
        if(data.id > Hero.Hire_ID_BASE) {
            NumUnit.initImage(icon_lv.x + 20, img.height - 20, UiRes.icon_hire, img, 1);
        }

        var army_arr = this["army_arr_" + (this._select_team + 1)]

        var index = null;
        for(var i in army_arr) {
            if(army_arr[i].id == data.id) {
                index = i;
            }
        }

        // 计算出终点
        var _this = this;
        var end_pos = {x:this.army_bg.x - 275 + (4 - index)*137, y:93};
        var action = cc.MoveTo.create(0.15, cc.p(end_pos.x, end_pos.y));
        img.runAction(cc.Sequence.create(action, cc.CallFunc.create(function(){
            img.removeFromParent();
            img = null;

            _this.updateArmy();
        }, this)));
    },

    // 从战斗队伍飞到选择区域
    flyBackEffect : function(data) {
        var army_arr = this["army_arr_" + (this._select_team + 1)]

        // 起始点
        var index = null;
        for(var i in army_arr) {
            if(army_arr[i].id == data.id) {
                index = i;
            }
        }
        var star_pos = {x:this.army_bg.x - 275 + (4 - index)*137, y:93};
        var icon_id = Hero.getHeroAwakenIconId(data);
        var img = NumUnit.initImageTwo(star_pos.x, star_pos.y, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality.quality + ".png", this, 10);
        img.setCascadeOpacityEnabled(true);
        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, img, 1);
        icon_lv.setCascadeOpacityEnabled(true);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;
        if(data.id > Hero.Hire_ID_BASE) {
            NumUnit.initImage(icon_lv.x + 20, img.height - 20, UiRes.icon_hire, img, 1);
        }

        // 获取完起始点后更新作战队伍
        data.ischoosed = false;

        for(var i in army_arr) {
            if (army_arr[i].id == data.id) {
                army_arr.splice(i, 1);
                this["army_index_"+(this._select_team + 1)]--;
            }
        }


        for(var i = 0; i < this._teamNum; i++)
        {
            var index1 = i + 1
            var teamOneString = cc.formatStr(LANSTR["ShadowSetView_team" + index1], this["army_index_" + index1]);
            this["_team_"+index1].setString(teamOneString)
        }

        this.onArmySort();
        this.updateArmy();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [this._select_team, data]);

        // 终点
        var obj = null;
        var end_pos = null;
        for(var i in this.hero_arr) {
            if(this.hero_arr[i]._hero.id == data.id) {
                obj = this.hero_arr[i];
            }
        }
        if(obj)
            end_pos = obj.convertToWorldSpaceAR(cc.p(0.5, 0.5));
        else
            end_pos = {x:WINSIZE.width/2, y:WINSIZE.height/2};

        var action = cc.MoveTo.create(0.3, cc.p(end_pos.x, end_pos.y));
        var action1 = cc.FadeOut.create(0.15);
        img.runAction(action1);
        img.runAction(cc.Sequence.create(action, cc.CallFunc.create(function(){
            img.removeFromParent();
            img = null;

        }, this)));
    },

    // 战斗队伍忍者排序
    onArmySort : function () {

        var army_arr = this["army_arr_" + (this._select_team + 1)]
        army_arr.sort(function(a, b){
                if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                    return 1;
                }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                    return -1;
                }else{
                    return a.config.id - b.config.id;
                }
        });

    },

    onExit : function () {
        this._finishFightRequest();
        for(var i = 0; i < this.hero_arr.length; i++)
        {
            this.hero_arr[i]._hero.ischoosed = false;
        }
        EventDispatcher.shared().removeListener(EventConst.chooseHero);
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossSetArenaLineup);
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossArenaFight);
        Loading.remove();
        this._isReq = false;
        this._super();
    }
});
