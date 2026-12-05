/**
 * TRẬN LÔI ĐÀI 3 VÁN do CHÍNH CLIENT chạy (J64 #139) — đúng cách Đấu trường thường (#117) nhưng 3 ván:
 * Đội 1 đấu đội thủ 1, Đội 2 đấu đội thủ 2, Đội 3 đấu đội thủ 3 (`ShadowExplain_rule` điều 3-4). Server
 * trả `local_fight` + 3 seed + 3 đội thủ ĐẦY ĐỦ chỉ số; mỗi ván mở một FightScene THẬT (auto, không đánh
 * tay — điều 2), hết ván gom kết quả + biên bản rồi mở ván kế. Ván 3 xong mới báo server bằng
 * `ArenaFightReport [foe_id, thắng_chung, "ván1,ván2,ván3", "seed1,seed2,seed3", replay1..3]` — server
 * áp hạng (điều 7) + ghi Lịch sử. Người chơi thoát giữa trận: `finishAll` mô phỏng nốt ván đang chạy và
 * các ván còn lại bằng chính engine với cùng seed (chỉ bỏ phần XEM), rồi báo kết quả THẬT.
 */
var ShadowArenaLocal = {
    // Bản ghi ninja đối thủ (server gửi bản ghi `newHero` đầy đủ) → Hero có chỉ số như PvE.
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
            // HERO_HAD để BattleUnit giải nén chỉ số (hp/atk/def nằm trong `micol`), như PvE/PkTeamSet.
            hero.status = Hero.HERO_HAD;
            out.push(hero);
        }
        return out;
    },

    // Một BattleModle cho MỘT ván: đội công lấy từ chính màn đội hình (Hero thật của người chơi), đội
    // thủ lấy từ bản ghi server. Trả null nếu có đơn vị hỏng (không dựng một trận sai).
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
        bm.arenaSeed = Number(seed) || 0;
        // J302: FightScene CHỈ BẬT GHI biên bản khi `bm.arenaFoeId` (beginWithModle `!!bm.arenaFoeId`).
        // Thiếu dòng này ⇒ mỗi ván KHÔNG có replaydata ⇒ arenaReplayJson trả "" ⇒ ArenaFightReport bị
        // server TỪ CHỐI (validRecord replay0/1/2 rỗng) ⇒ server chốt bằng mô phỏng của nó, "xem lại" ra
        // trận khác trận vừa xem. Giống CrossPKEmbattleView (J109): đặt foe + arenaSettled=true để mỗi ván
        // ghi biên bản và đường báo MỘT trận của Đấu trường không gửi trùng.
        bm.arenaFoeId = match.foeId;
        bm.arenaSettled = true;
        bm.darkArenaMatch = match;
        bm.darkRound = Number(index) || 0;
        collectBattleModel(bm);
        return bm;
    },

    // Nhận reply `local_fight` của DarkArenaFight: dựng đủ 3 ván rồi mở ván 1.
    start: function(view, data) {
        var d = data || {};
        var seeds = (Array.isArray(d.seeds) ? d.seeds : String(d.seeds || "").split(",")).map(Number).filter(Boolean);
        if (seeds.length !== 3) { NumUnit.prompts(LANSTR.ERROR_REPLAYDATA); return; }
        var npc = view._npcData || {};
        var match = {
            foeId: Number(d.foe_id || npc.player_id) || 0,
            defName: String(d.def_name || npc.player_name || ""),
            defLv: Number(d.def_lv || npc.player_lv) || 1,
            seeds: seeds,
            bms: [], wins: [0, 0, 0], replays: ["", "", ""],
            reported: false, finished: false,
            serverSettle: Number(d.server_settle) === 1, // T45d: server tự chốt ⇒ thoát giữa trận không mô phỏng nốt/không báo
        };
        var armies = [view.army_arr_one, view.army_arr_two, view.army_arr_three];
        var defs = [d.def_heros_1, d.def_heros_2, d.def_heros_3];
        for (var i = 0; i < 3; i++) {
            var defHeros = this.parseHeros(defs[i]);
            var bm = defHeros.length ? this.buildBm(armies[i], defHeros, seeds[i], i, match) : null;
            if (!bm) { NumUnit.prompts(LANSTR.ERROR_REPLAYDATA); return; }
            match.bms.push(bm);
        }
        this.openRound(match, 0);
    },

    // Mở một ván bằng FightScene thật (lock = auto — điều 2; firstplay = true để có màn kết quả).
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

    // Bảng kết quả như PkTeamSet/FightScene (bm + đội hình; không thưởng vàng/exp cho trận Lôi Đài).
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

    // Lưu kết quả + biên bản của MỘT ván (điền một lần; wins: 1 = thắng ván, 2 = thua — quy ước client).
    capture: function(bm, layer) {
        var m = bm && bm.darkArenaMatch;
        if (!m) return;
        var i = Number(bm.darkRound) || 0;
        if (m.wins[i]) return;
        m.wins[i] = bm.result ? 1 : 2;
        m.replays[i] = (layer && layer.arenaReplayData) ? layer.arenaReplayData(bm) : arenaReplayJson(bm);
        cc.log("[dark-vc2] capture round=" + i + " bm.result=" + bm.result + " wins[" + i + "]=" + m.wins[i] + " replayLen=" + String(m.replays[i] || "").length);
    },

    overall: function(m) {
        var w = 0;
        for (var i = 0; i < 3; i++) if (m.wins[i] === 1) w += 1;
        return w >= 2; // điều 4: thắng 2/3 ván là thắng cả trận
    },

    // Best-of-3: 2 ván đầu cùng thắng (2-0) hoặc cùng thua (0-2) là quyết định ngay — KHÔNG cần ván 3.
    // Chỉ khi 1-1 mới đánh ván 3. (J303)
    decided: function(m) {
        return !!m && m.wins[0] !== 0 && m.wins[0] === m.wins[1];
    },

    // Ván tự kết thúc (engine báo BATTLELOGENDEVENT): gom kết quả, mở ván kế, ván 3 thì báo server.
    roundEnd: function(bm, layer) {
        var m = bm && bm.darkArenaMatch;
        if (!m || m.finished) return;
        this.capture(bm, layer);
        var i = Number(bm.darkRound) || 0;
        if (i < 2) {
            var next = i + 1;
            // J303: sau ván 2, nếu đã quyết định (2-0/0-2) thì chốt LUÔN, KHÔNG đánh ván 3 — báo ngay với
            // ván 3 = 0 ("chưa đánh"); server + lịch sử đã hỗ trợ hiện đúng 2 ván (NotesView bỏ cột 3 khi 0).
            if (i === 1 && this.decided(m)) {
                m.finished = true;
                this.report(m);
                layer.addChild(this.resultView(bm, this.overall(m), null, 0), 2);
                return;
            }
            // Đánh dấu ván này đã xong: cảnh này bị thay bằng ván kế nên onExit KHÔNG được coi là "thoát
            // giữa trận" mà mô phỏng nốt (sẽ chạy trùng ván kế).
            bm.darkLeft = true;
            layer.addChild(this.resultView(bm, bm.result, function() { ShadowArenaLocal.openRound(m, next); }, 2 - i), 2);
            return;
        }
        // Ván 3: hiện kết quả CẢ TRẬN (2/3 ván) và báo server — nơi duy nhất đổi hạng/ghi Lịch sử.
        var overall = this.overall(m);
        m.finished = true;
        this.report(m);
        layer.addChild(this.resultView(bm, overall, null, 0), 2);
    },

    // Gửi kết quả THẬT của cả trận. Server áp hạng/lịch sử + lưu biên bản từng ván để xem lại.
    report: function(m) {
        if (!m || m.reported) return;
        m.reported = true;
        // J303: ván chưa đánh (wins[i] = 0) giữ nguyên 0 để server ghi "chưa đánh" và lịch sử bỏ cột đó.
        var wins = [0, 1, 2].map(function(i) { return m.wins[i] === 1 ? 1 : (m.wins[i] === 2 ? 2 : 0); }).join(",");
        var seeds = (m.seeds || []).join(",");
        var overall = this.overall(m) ? 1 : 0;
        cc.log("[dark-vc2] report wins=" + wins + " overall=" + overall + " replays=" + [m.replays[0], m.replays[1], m.replays[2]].map(function(r) { return String(r || "").length; }).join(",") + " seeds=" + seeds);
        try {
            Netty.shared().sendPackage("ArenaFightReport",
                [Number(m.foeId) || 0, overall, wins, seeds, m.replays[0] || "", m.replays[1] || "", m.replays[2] || ""]);
            return true;
        } catch (e) {
            cc.log("dark arena report error: " + e);
            return false;
        }
    },

    // Thoát giữa trận (nút "Thoát chiến đấu" / rời cảnh): mô phỏng nốt ván đang chạy + CÁC VÁN CÒN LẠI
    // bằng chính engine với cùng seed — chỉ bỏ phần XEM, kết quả do trận quyết định.
    finishAll: function(bm, layer) {
        var m = bm && bm.darkArenaMatch;
        if (!m || m.finished) return;
        m.finished = true;
        // T45d+T66 TRƯỚC ĐÂY: server_settle ⇒ gửi ArenaFightQuit rồi thôi ⇒ server chốt bằng MÔ PHỎNG CỦA
        // NÓ, khác trận người chơi vừa xem (17/11: xem thắng 2 ván, thoát ra thành thua 3-0). Nay: mô phỏng
        // nốt bằng CHÍNH engine + cùng seed rồi báo ArenaFightReport (server chốt theo báo cáo hợp lệ —
        // đúng luật T61 "lịch sử phải khớp trận người chơi vừa xem"); chỉ khi không có biên bản để báo mới
        // quay lại Quit cho server tự chốt.
        // Mô phỏng nốt KHÔNG VẼ: cảnh trận sắp bị huỷ, nên bỏ listener UI của engine trước khi chạy nốt
        // các ván — nếu để nguyên, BATTLELOGINITEVENT/__b11 sẽ dựng nhân vật trên cảnh đang tháo và ném
        // "Cannot read properties of null (reading 'setPosition')" (toast "Có lỗi khi hiển thị dữ liệu").
        // Chỉ mất phần hiển thị của cảnh đang đóng; kết quả trận do engine vẫn tính đủ.
        try {
            var ed = EventDispatcher.shared();
            for (var k in BattleEvent) if (typeof BattleEvent[k] === "string") ed.removeListener(BattleEvent[k]);
            if (typeof FightDataManager !== "undefined" && FightDataManager.destroyInstance) FightDataManager.destroyInstance();
        } catch (e) { cc.log("dark arena mute battle listeners: " + e); }
        // J479: chạy nốt Ở NỀN theo lát (ArenaRunout, FightScene.js) — cùng thứ tự/ngữ nghĩa bản đồng bộ cũ:
        // ván đang chạy → capture → (J303 chưa quyết định) các ván còn lại → report/Quit. Về làng NGAY.
        var self = this, mgr = BattleManager.shared(), steps = [];
        if (mgr && mgr.isBattleInRunning) { layer._arenaQuit = true; steps.push(ArenaRunout.RUN); }
        steps.push(function(job) {
            job.runErr = null;                     // bản cũ: lỗi runOutBattle ván đang chạy chỉ ghi log rồi vẫn capture
            self.capture(bm, layer);
            return self.decided(m) ? [] : self.roundSteps(m, (Number(bm.darkRound) || 0) + 1, layer);
        });
        steps.push(function() {
            if (!self.report(m) && m.serverSettle) {
                try { Netty.shared().sendPackage("ArenaFightQuit", [Number(m.foeId) || 0]); } catch (e) { cc.log("ArenaFightQuit error: " + e); }
            }
        });
        return ArenaRunout.start(mgr, steps, "dark") ? "bg" : undefined;
    },

    // J479: bước nền cho ván j (bản cũ: vòng for trong finishAll — begin → runOutBattle → capture, lỗi ⇒ ván thua,
    // J303 quyết định ⇒ dừng).
    roundSteps: function(m, j, layer) {
        var self = this;
        while (j < 3 && !m.bms[j]) j++;
        if (j >= 3) return [];
        var bmj = m.bms[j];
        var fail = function(e) {
            cc.log("dark arena next round error: " + e);
            if (!m.wins[j]) { m.wins[j] = 2; m.replays[j] = ""; }
        };
        try { BattleManager.shared().beginWithModle(bmj, true, m.seeds[j]); }
        catch (e) { fail(e); return self.decided(m) ? [] : self.roundSteps(m, j + 1, layer); }
        return [ArenaRunout.RUN, function(job) {
            if (job.runErr) { fail(job.runErr); job.runErr = null; }
            else { try { self.capture(bmj, layer); } catch (e2) { fail(e2); } }
            return self.decided(m) ? [] : self.roundSteps(m, j + 1, layer);
        }];
    },
};

/**
 * Created by Administrator on 2014/12/12.
 *
 * "布阵攻击阵容"界面
 */
var ShadowEmbattleView = BaseLayer.extend({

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

    army_arr_one : [],      // 准备战斗队伍一队
    army_arr_two : [],      // 准备战斗队伍二队
    army_arr_three : [],    // 准备战斗队伍三队

    army_index_one : 0,     // 已进一队战斗队伍的个数
    army_index_two : 0,     // 已进二队战斗队伍的个数
    army_index_three : 0,   // 已进三队战斗队伍的个数

    // 按钮文字
    _team_one : null,       // 1队
    _team_two : null,       // 2队
    _team_three : null,     // 3队
    _team_floor_one : null,
    _team_floor_two : null,
    _team_floor_three : null,
    _select_team : 0,       // 当前选中队伍

    _next_btn : null,       // 下一步按钮
    _next_btn_txt : null,   // 下一步按钮上文字

    // 对方阵容队伍图片
    _def_bg : null,
    _team_one_img : null,   // 1队
    _team_two_img : null,   // 2队
    _team_three_img : null, // 3队

    _allPower : null,       // 总战斗力

    tabName:[],

    ctor : function(npcData, npcRank, myDataInfo) {
        this._super();

        this.size = cc.director.getWinSize();

        this.tabName.push(LANSTR.FightEmbattleView_tabName01);
        this.tabName.push(LANSTR.FightEmbattleView_tabName02);
        this.tabName.push(LANSTR.FightEmbattleView_tabName03);
        this.tabName.push(LANSTR.FightEmbattleView_tabName04);

        this._npcData = npcData;
        this._npcRank = npcRank;
        this._myDataInfo = myDataInfo;
        //this._def_id_arr = def_id_arr;

        this.army_arr_one = [];
        this.army_arr_two = [];
        this.army_arr_three = [];

        // 初始化进攻队伍
        if(this._myDataInfo.rank.atk_heros_1.length > 0) {
            var arr = this._myDataInfo.rank.atk_heros_1.split(",");
            for(var i in arr) {
                var id = Number(arr[i]);
                for(var j in gamePlayer.getHeros) {
                    if(id == gamePlayer.getHeros[j].id)
                        this.army_arr_one.push(gamePlayer.getHeros[j]);
                }
            }
        }

        if(this._myDataInfo.rank.atk_heros_2.length > 0) {
            var arr = this._myDataInfo.rank.atk_heros_2.split(",");
            for(var i in arr) {
                var id = Number(arr[i]);
                for(var j in gamePlayer.getHeros) {
                    if(id == gamePlayer.getHeros[j].id)
                        this.army_arr_two.push(gamePlayer.getHeros[j]);
                }
            }
        }

        if(this._myDataInfo.rank.atk_heros_3.length > 0) {
            var arr = this._myDataInfo.rank.atk_heros_3.split(",");
            for(var i in arr) {
                var id = Number(arr[i]);
                for(var j in gamePlayer.getHeros) {
                    if(id == gamePlayer.getHeros[j].id)
                        this.army_arr_three.push(gamePlayer.getHeros[j]);
                }
            }
        }

        if(this.army_arr_one.length > 5)
            this.army_arr_one = [];
        if(this.army_arr_two.length > 5)
            this.army_arr_two = [];
        if(this.army_arr_three.length > 5)
            this.army_arr_three = [];

        this.army_index_one = this.army_arr_one.length;
        this.army_index_two = this.army_arr_two.length;
        this.army_index_three = this.army_arr_three.length;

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
        var team_btn_one = new cc.MenuItemImage(ShadowRes.choose_bg, ShadowRes.choose_bg, this.chooseTeam, this);
        team_btn_one.setPosition(this.bg.x - this.bg.width/2 - 50, this.bg.y + 100);
        team_btn_one.tag = MAPCONST.TEAM_TAB_ONE;
        this._team_floor_one = NumUnit.initImage(team_btn_one.width/2, team_btn_one.height/2, ShadowRes.team_floor_1, team_btn_one);
        //this._team_floor_one.setVisible(false);
        var teamOneString = cc.formatStr(LANSTR.ShadowSetView_team1, this.army_index_one);
        this._team_one = NumUnit.initLabelBlack(team_btn_one.width/2, team_btn_one.height/2, team_btn_one, 22, teamOneString);

        var team_btn_two = new cc.MenuItemImage(ShadowRes.choose_bg, ShadowRes.choose_bg, this.chooseTeam, this);
        team_btn_two.setPosition(team_btn_one.x, team_btn_one.y - 140);
        team_btn_two.tag = MAPCONST.TEAM_TAB_TWO;
        this._team_floor_two = NumUnit.initImage(team_btn_two.width/2, team_btn_two.height/2, ShadowRes.team_floor_2, team_btn_two);
        this._team_floor_two.setVisible(false);
        var teamTwoString = cc.formatStr(LANSTR.ShadowSetView_team2, this.army_index_two);
        this._team_two = NumUnit.initLabelBlack(team_btn_two.width/2, team_btn_two.height/2, team_btn_two, 22, teamTwoString);

        var team_btn_three = new cc.MenuItemImage(ShadowRes.choose_bg, ShadowRes.choose_bg, this.chooseTeam, this);
        team_btn_three.setPosition(team_btn_one.x, team_btn_one.y - 280);
        team_btn_three.tag = MAPCONST.TEAM_TAB_THREE;
        this._team_floor_three = NumUnit.initImage(team_btn_three.width/2, team_btn_three.height/2, ShadowRes.team_floor_3, team_btn_three);
        this._team_floor_three.setVisible(false);
        var teamThreeString = cc.formatStr(LANSTR.ShadowSetView_team3, this.army_index_three);
        this._team_three = NumUnit.initLabelBlack(team_btn_three.width/2, team_btn_three.height/2, team_btn_three, 22, teamThreeString);

        var menu_team = cc.Menu.create(team_btn_one, team_btn_two, team_btn_three);
        menu_team.setPosition(0, 0);
        this.addChild(menu_team);

        NumUnit.initImage(team_btn_one.x, team_btn_one.y - (team_btn_one.y - team_btn_two.y)/2, ShadowRes.next_arrows, this);
        NumUnit.initImage(team_btn_one.x, team_btn_two.y - (team_btn_two.y - team_btn_three.y)/2, ShadowRes.next_arrows, this);

        // 下一步按钮
        this._next_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onNextStep, this);
        this._next_btn.setPosition(this.size.width - 110, 80);
        this._next_btn_txt = NumUnit.initLabelYellow(this._next_btn.width/2, this._next_btn.height/2, this._next_btn, Cache.languageConfig.ShadowNext_labelSize, LANSTR.ShadowSetView_next);
        var menu_next = cc.Menu.create(this._next_btn);
        menu_next.setPosition(0, 0);
        this.addChild(menu_next);

        // 总战斗力
        this._allPower = NumUnit.initLabel(this._next_btn.x, 150, this, Cache.languageConfig.PkTeamSet_powerSize, LANSTR.PkFoeDetial_power + "\n0");
        this._allPower.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
    },

    chooseTeam : function (btn) {
        if(this._select_team == btn.tag)
            return;

        this._team_floor_one.setVisible(false);
        this._team_floor_two.setVisible(false);
        this._team_floor_three.setVisible(false);

        this._select_team = btn.tag;
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)
        {
            this._team_floor_one.setVisible(true);
            this._next_btn_txt.setString(LANSTR.ShadowSetView_next);
        }
        else if(this._select_team == MAPCONST.TEAM_TAB_TWO)
        {
            this._team_floor_two.setVisible(true);
            this._next_btn_txt.setString(LANSTR.ShadowSetView_next);
        }
        else
        {
            this._team_floor_three.setVisible(true);
            this._next_btn_txt.setString(LANSTR.ShadowSetView_sure);
        }

        this.initNinja();
        // 更新战斗队伍
        this.updateArmy();

        if(this._select_team == MAPCONST.TEAM_TAB_ONE)
            this._team_one_img.setSpriteFrame("tean_1.png");
        else if(this._select_team == MAPCONST.TEAM_TAB_TWO)
            this._team_one_img.setSpriteFrame("tean_2.png");
        else
            this._team_one_img.setSpriteFrame("tean_3.png");
    },

    _finishFightRequest: function() {
        if (this._fightRequestTimeout) this.unschedule(this._fightRequestTimeout);
        this._fightRequestTimeout = null;
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DarkArenaFight);
        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SetDarkArenaLineup);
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
        if (this._isReq) return;
        this._team_floor_one.setVisible(false);
        this._team_floor_two.setVisible(false);
        this._team_floor_three.setVisible(false);

        if(this._select_team == MAPCONST.TEAM_TAB_ONE)
        {
            this._team_floor_two.setVisible(true);
            this._select_team = MAPCONST.TEAM_TAB_TWO;
            this.initNinja();
            // 更新战斗队伍
            this.updateArmy();
            this._team_one_img.setSpriteFrame("tean_2.png");
        }
        else if(this._select_team == MAPCONST.TEAM_TAB_TWO)
        {
            this._team_floor_three.setVisible(true);
            this._select_team = MAPCONST.TEAM_TAB_THREE;
            this._next_btn_txt.setString(LANSTR.ShadowSetView_sure);
            this.initNinja();
            // 更新战斗队伍
            this.updateArmy();
            this._team_one_img.setSpriteFrame("tean_3.png");
        }
        else
        {
            this._team_one_img.setSpriteFrame("tean_3.png");
            this._team_floor_three.setVisible(true);

            if(this.army_arr_one.length > 5) {
                NumUnit.prompts(LANSTR.ShadowSetView_1duichaowuren);
                return;
            }
            if(this.army_arr_two.length > 5) {
                NumUnit.prompts(LANSTR.ShadowSetView_2duichaowuren);
                return;
            }
            if(this.army_arr_three.length > 5) {
                NumUnit.prompts(LANSTR.ShadowSetView_3duichaowuren);
                return;
            }
            if(this.army_arr_one.length <= 0) {
                NumUnit.prompts(LANSTR.ShadowSetView_1duimeiren);
                return;
            }
            if(this.army_arr_two.length <= 0) {
                NumUnit.prompts(LANSTR.ShadowSetView_2duimeiren);
                return;
            }
            if(this.army_arr_three.length <= 0) {
                NumUnit.prompts(LANSTR.ShadowSetView_3duimeiren);
                return;
            }

            // 进入战斗
            var heroIds1 = "";
            var heroIds2 = "";
            var heroIds3 = "";
            for(var i in this.army_arr_one) {
                if(i == (this.army_arr_one.length-1))
                    heroIds1 += this.army_arr_one[i].config.id;
                else
                    heroIds1 += this.army_arr_one[i].config.id + ",";
            }
            for(var i in this.army_arr_two) {
                if(i == (this.army_arr_two.length-1))
                    heroIds2 += this.army_arr_two[i].config.id;
                else
                    heroIds2 += this.army_arr_two[i].config.id + ",";
            }
            for(var i in this.army_arr_three){
                if(i == (this.army_arr_three.length-1))
                    heroIds3 += this.army_arr_three[i].config.id;
                else
                    heroIds3 += this.army_arr_three[i].config.id + ",";
            }

            EventDispatcher.shared().addListener(SVRCMD.SetDarkArenaLineup, function (cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SetDarkArenaLineup);
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    this._finishFightRequest();
                    return;
                }

                SoundManager.playEffect(res.battleStartBgm);
                try { if (typeof ArenaRunout !== "undefined") ArenaRunout.flush(); } catch (eF) { cc.log("ArenaRunout.flush: " + eF); }   // J479: trận nền báo trước
                Netty.shared().sendPackage(SVRCMD.DarkArenaFight, [this._npcData.player_id]);  // 发送战斗数据
            }, this);

            this._beginFightRequest();
            Netty.shared().sendPackage(SVRCMD.SetDarkArenaLineup, [1, heroIds1, heroIds2, heroIds3]);

            EventDispatcher.shared().addListener(SVRCMD.DarkArenaFight, function(cmd, data) {
                if (!this._isReq) return;
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DarkArenaFight);
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    this._finishFightRequest();
                    return;
                }

                // J64: server không sinh replay — nó cấp 3 seed + 3 đội thủ để CLIENT chạy 3 ván thật như
                // PvE (đúng cách Đấu trường thường #117), rồi báo kết quả qua ArenaFightReport.
                if (data.data && data.data.local_fight) {
                    this._finishFightRequest();
                    ShadowArenaLocal.start(this, data.data);
                    return;
                }

                var bm_arr = [];

////////////////////////////////////////// **第一场** //////////////////////////////////////
                var datasource1 = getBattleRecData(data.data.useZip, data.data.fightData1);
                if(!datasource1) {
                    this._finishFightRequest();
                    NumUnit.prompts(LANSTR.ERROR_REPLAYDATA+"1");
                    return;
                }
                var bm1 = BattleModle.getModleFromString(datasource1.bm.split(","));
                var rpd1 = new ReplayData(bm1);
                rpd1.data = datasource1;
                bm1.replaydata = rpd1;
                bm1.result = rpd1.data.result;
                bm1.resetForReplay();

                bm_arr.push(bm1);

////////////////////////////////////////// **第二场** //////////////////////////////////////
                var datasource2 = getBattleRecData(data.data.useZip, data.data.fightData2);
                if(!datasource2) {
                    this._finishFightRequest();
                    NumUnit.prompts(LANSTR.ERROR_REPLAYDATA+"2");
                    return;
                }
                var bm2 = BattleModle.getModleFromString(datasource2.bm.split(","));
                var rpd2 = new ReplayData(bm2);
                rpd2.data = datasource2;
                bm2.replaydata = rpd2;
                bm2.result = rpd2.data.result;
                bm2.resetForReplay();

                bm_arr.push(bm2);

////////////////////////////////////////// **第三场** //////////////////////////////////////
                var allstr3 = data.data.fightData3;
                if(allstr3.length > 0) {
                    var datasource3 = getBattleRecData(data.data.useZip, data.data.fightData3);
                    if (!datasource3) {
                        this._finishFightRequest();
                        NumUnit.prompts(LANSTR.ERROR_REPLAYDATA + "3");
                        return;
                    }
                    var bm3 = BattleModle.getModleFromString(datasource3.bm.split(","));
                    var rpd3 = new ReplayData(bm3);
                    rpd3.data = datasource3;
                    bm3.replaydata = rpd3;
                    bm3.result = rpd3.data.result;
                    bm3.resetForReplay();

                    bm_arr.push(bm3);
                }

                //跳转至战斗场景并播放录像
                cc.log("开始播放录像（首次）");

                var bg = Cache.pkBg;
                var resources = NumUnit.prepareLoadingRes([bm1]);
                resources = resources.concat(res_fight);
                resources = resources.concat([bg]);
                // Finish the network request before Loading replaces this view and invokes onExit.
                this._finishFightRequest();
                var replayOpened = false;
                Loading.loadRes(resources, function () {
                    if (replayOpened) return;
                    replayOpened = true;
                    cc.log("[ArenaLoad] opening shadow replay");
                    var rs = new ReplayScene();
                    rs.setReplayData(bg, bm1, true, bm_arr);
                    cc.director.runScene(rs);
                });

            }, this);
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
            if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
                for(var j in this.army_arr_one) {
                    if(arr_getHero[i].id == this.army_arr_one[j].id) {
                        arr_getHero[i].ischoosed = true;
                    }
                }
            } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
                for(var j in this.army_arr_two) {
                    if(arr_getHero[i].id == this.army_arr_two[j].id) {
                        arr_getHero[i].ischoosed = true;
                    }
                }
            } else {
                for(var j in this.army_arr_three) {
                    if(arr_getHero[i].id == this.army_arr_three[j].id) {
                        arr_getHero[i].ischoosed = true;
                    }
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
            var item = new ShadowSetHeroItem(arr_getHero[j], this.army_arr_one, this.army_arr_two, this.army_arr_three, this._select_team);
            item.x = innerWidth/2 - (item.width + this.gap) * (2 - j%5);
            item.y = this.scrollView.getInnerContainerSize().height - item.height/2 - (item.height + this.gap) * parseInt(j/5) - this.gap/2;
            this.hero_arr.push(item);
            this.scrollView.addChild(this.hero_arr[j]);
        }
    },

    // 对手阵容
    npcArmy : function () {
        // 第一名都不显示，前50名2、3队都不显示，50-500不显示3队，500名以后都显示
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)
        {
            var def_heros_1 = null;
            if(this._npcData.def_heros_1.length > 0) {
                def_heros_1 = JSON.parse(this._npcData.def_heros_1);
            }
            if(this._npcRank == 1) {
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
        }
        else if(this._select_team == MAPCONST.TEAM_TAB_TWO)
        {
            var def_heros_2 = null;
            if(this._npcData.def_heros_2.length > 0) {
                def_heros_2 = JSON.parse(this._npcData.def_heros_2);
            }
            if(this._npcRank <= 50) {
                for(var i = 0; i < 5; i++) {
                    NumUnit.initImage(this._def_bg.x - 120 + 90*i, this._def_bg.y, ShadowRes.unknown, this);
                }
            } else {
                if(def_heros_2) {
                    for (var i = 0; i < def_heros_2.length; i++) {
                        var icon_id = Hero.getIconByHeroIdNQuality(def_heros_2[i].hero_id, def_heros_2[i].quality);
                        var headImg = NumUnit.initImageTwo(this._def_bg.x - 120 + 90*i, this._def_bg.y, "#head_" + icon_id + ".jpg", "#head_quality_" + def_heros_2[i].quality + ".png", this, 0, 0.5, 0.5);
                        headImg.setScale(0.75);
                        var floor = NumUnit.initImage(20, 20, UiRes.team_level, headImg);
                        NumUnit.initLabel(floor.width/2, floor.height/2, floor, 24, def_heros_2[i].lv);

                        var hero = def_heros_2[i]
                        if(hero.bagate_level && hero.bagate_level> 0){
                            NumUnit.initImage(headImg.width-15, headImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), headImg);
                        }
                        else{
                            NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
                        }
                    }
                }
            }
        }
        else
        {
            var def_heros_3 = null;
            if(this._npcData.def_heros_3.length > 0) {
                def_heros_3 = JSON.parse(this._npcData.def_heros_3);
            }
            if(this._npcRank <= 500) {
                for(var i = 0; i < 5; i++) {
                    NumUnit.initImage(this._def_bg.x - 120 + 90*i, this._def_bg.y, ShadowRes.unknown, this);
                }
            } else {
                if(def_heros_3) {
                    for (var i = 0; i < def_heros_3.length; i++) {
                        var icon_id = Hero.getIconByHeroIdNQuality(def_heros_3[i].hero_id, def_heros_3[i].quality);
                        var headImg = NumUnit.initImageTwo(this._def_bg.x - 120 + 90*i, this._def_bg.y, "#head_" + icon_id + ".jpg", "#head_quality_" + def_heros_3[i].quality + ".png", this, 0, 0.5, 0.5);
                        headImg.setScale(0.75);
                        var floor = NumUnit.initImage(20, 20, UiRes.team_level, headImg);
                        NumUnit.initLabel(floor.width/2, floor.height/2, floor, 24, def_heros_3[i].lv);


                        var hero = def_heros_3[i]
                        if(hero.bagate_level && hero.bagate_level> 0){
                            NumUnit.initImage(headImg.width-15, headImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), headImg);
                        }
                        else{
                            NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
                        }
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

        if(this._select_team == MAPCONST.TEAM_TAB_ONE)
            this._team_one_img.setSpriteFrame("tean_1.png");
        else if(this._select_team == MAPCONST.TEAM_TAB_TWO)
            this._team_one_img.setSpriteFrame("tean_2.png");
        else
            this._team_one_img.setSpriteFrame("tean_3.png");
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

        var army_arr = [];
        if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
            army_arr = this.army_arr_one;
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            army_arr = this.army_arr_two;
        } else {
            army_arr = this.army_arr_three;
        }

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
        if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
            army_arr = this.army_arr_one;
            army_other_arr = this.army_arr_two.slice(0);
            for(var i in this.army_arr_three) {
                army_other_arr.push(this.army_arr_three[i]);
            }
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            army_arr = this.army_arr_two;
            army_other_arr = this.army_arr_one.slice(0);
            for(var i in this.army_arr_three) {
                army_other_arr.push(this.army_arr_three[i]);
            }
        } else {
            army_arr = this.army_arr_three;
            army_other_arr = this.army_arr_one.slice(0);
            for(var i in this.army_arr_two) {
                army_other_arr.push(this.army_arr_two[i]);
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

        if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
            if(this.army_index_one >= 5) {    //队伍已满
                NumUnit.prompts(LANSTR.ShadowSetView_onlyfive);
                return;
            }
            this.army_index_one++;
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            if(this.army_index_two >= 5) {   //队伍已满
                NumUnit.prompts(LANSTR.ShadowSetView_onlyfive);
                return;
            }
            this.army_index_two++;
        } else {
            if(this.army_index_three >= 5) {   //队伍已满
                NumUnit.prompts(LANSTR.ShadowSetView_onlyfive);
                return;
            }
            this.army_index_three++;
        }

        var teamOneString = cc.formatStr(LANSTR.ShadowSetView_team1, this.army_index_one);
        var teamTwoString = cc.formatStr(LANSTR.ShadowSetView_team2, this.army_index_two);
        var teamThreeString = cc.formatStr(LANSTR.ShadowSetView_team3, this.army_index_three);
        this._team_one.setString(teamOneString);
        this._team_two.setString(teamTwoString);
        this._team_three.setString(teamThreeString);

        data.ischoosed = true;

        if(this._select_team == MAPCONST.TEAM_TAB_ONE) {
            this.army_arr_one.push(data);
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            this.army_arr_two.push(data);
        } else {
            this.army_arr_three.push(data);
        }

        //this.army_arr.push(data);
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

        var army_arr = [];
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)  {
            army_arr = this.army_arr_one;
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            army_arr = this.army_arr_two;
        } else {
            army_arr = this.army_arr_three;
        }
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
        var army_arr = [];
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)  {
            army_arr = this.army_arr_one;
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            army_arr = this.army_arr_two;
        } else {
            army_arr = this.army_arr_three;
        }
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
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)  {
            for(var i in this.army_arr_one) {
                if (this.army_arr_one[i].id == data.id) {
                    this.army_arr_one.splice(i, 1);
                    this.army_index_one--;
                }
            }
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            for(var i in this.army_arr_two) {
                if (this.army_arr_two[i].id == data.id) {
                    this.army_arr_two.splice(i, 1);
                    this.army_index_two--;
                }
            }
        } else {
            for(var i in this.army_arr_three) {
                if (this.army_arr_three[i].id == data.id) {
                    this.army_arr_three.splice(i, 1);
                    this.army_index_three--;
                }
            }
        }

        var teamOneString = cc.formatStr(LANSTR.ShadowSetView_team1, this.army_index_one);
        var teamTwoString = cc.formatStr(LANSTR.ShadowSetView_team2, this.army_index_two);
        var teamThreeString = cc.formatStr(LANSTR.ShadowSetView_team3, this.army_index_three);
        this._team_one.setString(teamOneString);
        this._team_two.setString(teamTwoString);
        this._team_three.setString(teamThreeString);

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
        if(this._select_team == MAPCONST.TEAM_TAB_ONE)  {
            this.army_arr_one.sort(function(a, b){
                if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                    return 1;
                }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                    return -1;
                }else{
                    return a.config.id - b.config.id;
                }
            });
        } else if(this._select_team == MAPCONST.TEAM_TAB_TWO) {
            this.army_arr_two.sort(function(a, b){
                if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                    return 1;
                }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                    return -1;
                }else{
                    return a.config.id - b.config.id;
                }
            });
        } else {
            this.army_arr_three.sort(function(a, b){
                if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                    return 1;
                }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                    return -1;
                }else{
                    return a.config.id - b.config.id;
                }
            });
        }
    },

    onExit : function () {
        this._finishFightRequest();
        for(var i = 0; i < this.hero_arr.length; i++)
        {
            this.hero_arr[i]._hero.ischoosed = false;
        }
        EventDispatcher.shared().removeListener(EventConst.chooseHero);
        this.army_arr_one = [];
        this.army_arr_two = [];
        this.army_arr_three = [];
        this._super();
    }
});
