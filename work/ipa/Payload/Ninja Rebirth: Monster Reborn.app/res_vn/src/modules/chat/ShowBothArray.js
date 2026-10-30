/**
 * Created by Administrator on 2014/8/1.
 *
 * "战斗记录双方阵容"界面
 */
var ShowBothArray = BaseLayer.extend({

    _data : null,
    _player_id : null,      // 分享者的id

    ctor : function(data, player_id) {
        this._super();

        this._player_id = player_id;
        if (data && !(data instanceof PkNoteVo)) {
            try {
                this._data = new PkNoteVo(data);
            } catch (e) {
                cc.log("PkNoteVo init error in ShowBothArray:", e);
                this._data = data;
            }
        } else {
            this._data = data;
        }

        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, ChatRes.chat_pvp_end_bg, this);
        NumUnit.initImage(bg.x, bg.y + 30, ChatRes.chat_pvp_vs, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var datasource = "";
        if (this._data && this._data.fight_data && this._data.fight_data !== "") {
            try { datasource = getVideoBattleRecData(this._data.fight_data); } catch (error) { datasource = ""; }
        }

        // Kiểm tra xem có dữ liệu hero line-up để xem không
        var hasAtkHero = this._data && ((this._data.atk_heros && this._data.atk_heros.length > 0) || (datasource !== ""));
        var hasDefHero = this._data && ((this._data.def_heros && this._data.def_heros.length > 0) || (datasource !== ""));

        if(datasource == "" && !hasAtkHero && !hasDefHero) {
            NumUnit.prompts(LANSTR.CANT_PLAYREPLAY || "Không thể xem lại trận đấu");
            return;
        }

        for(var i = 0; i < 2; i++) {
            var item = new ShowBothArrayItem(this._data, i, datasource);
            item.x = bg.x - 230 + 460*i;
            item.y = bg.y + 30;
            this.addChild(item);
        }

        // Nút Xem Lại (Replay) nổi bật, z-order cao đảm bảo luôn nhận tương tác touch
        var playback_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onPlayback, this);
        playback_btn.setPosition(WINSIZE.width/2 + 320, WINSIZE.height/2 - 80);
        var playText = (typeof LANSTR !== "undefined" && (LANSTR.ShowBothArray_playback || LANSTR.playback)) ? (LANSTR.ShowBothArray_playback || LANSTR.playback) : "Xem Lại";
        NumUnit.initLabelYellow(playback_btn.width/2, playback_btn.height/2, playback_btn, 22, playText);
        var menu_playback = cc.Menu.create(playback_btn);
        menu_playback.setPosition(0, 0);
        this.addChild(menu_playback, 50);
    },

    // 战斗回放
    onPlayback : function() {
        cc.log("ShowBothArray::onPlayback triggered");
        try {

        var datasource = "";
        if (this._data && this._data.fight_data && this._data.fight_data !== "") {
            try { datasource = getVideoBattleRecData(this._data.fight_data); } catch (error) { datasource = ""; }
        }

        // Trường hợp 1: Có datasource replay truyền thống từ fight_data binary string
        if (datasource != "" && typeof datasource.bm === "string" && datasource.bm) {
            var bm = BattleModle.getModleFromString(datasource.bm.split(","));

            bm.atk_name = this._data.atk_name || LANSTR.nonameteam;
            bm.atk_lv = this._data.atk_lv || 1;
            bm.def_name = this._data.def_name || LANSTR.nonameteam;
            bm.def_lv = this._data.def_lv || 1;
            var rpd = new ReplayData(bm);
            rpd.data = datasource;
            bm.replaydata = rpd;
            bm.result = rpd.data.result;

            if(this._data.def_id == this._player_id) {
                bm.isAttackAvatar = false;
            }

            bm.resetForReplay();

            cc.log("Bắt đầu xem lại từ datasource");

            var bg = Cache.pkBg || "res/background/bg_1001.jpg";
            var resources = NumUnit.prepareLoadingRes([bm]);
            resources = resources.concat(res_fight);
            resources = resources.concat([bg]);
            Loading.loadRes(resources, function () {
                var rs = new ReplayScene();
                rs.setReplayData(bg, bm, false);
                cc.director.runScene(rs);
            });
            return;
        }

        if (this._data && this._data._lsv) { NumUnit.prompts("Replay không hợp lệ, không thể phát lại"); return; }

        // Trường hợp 2: Tái hiện trận đấu trực tiếp (Live FightScene Replay) từ đội hình atk_heros & def_heros
        var parseHeroes = function(rawList) {
            if (!rawList) return [];
            var list = rawList;
            if (typeof list === "string" && list.length > 0) {
                try { list = JSON.parse(list); } catch(e) { list = []; }
            }
            if (!Array.isArray(list)) return [];
            var res = [];
            for (var i = 0; i < list.length; i++) {
                var item = list[i];
                if (!item) continue;
                if (item instanceof Hero) {
                    res.push(item);
                    continue;
                }
                var raw = item.hero ? item.hero : item;
                if (raw instanceof Hero) {
                    res.push(raw);
                    continue;
                }
                var hid = raw.hero_id || raw.id;
                if (hid && Config.hero && Config.hero[hid]) {
                    var h = new Hero(Config.hero[hid]);
                    h.initUpdate(raw);
                    h.status = Hero.HERO_HAD;
                    res.push(h);
                }
            }
            return res;
        };

        var parsedAtk = parseHeroes(this._data ? this._data.atk_heros : null);
        var parsedDef = parseHeroes(this._data ? this._data.def_heros : null);

        if (parsedAtk.length == 0 || parsedDef.length == 0) {
            NumUnit.prompts(LANSTR.ERROR_REPLAYDATA || "Không có dữ liệu trận đấu để xem lại");
            return;
        }

        var bm = new BattleModle();
        var uid = 0;
        var atkGroup = [];
        for (var i = 0; i < parsedAtk.length; i++) {
            var ha = parsedAtk[i];
            var bu = new BattleUnit(ha, ha.maxhp || 10000, 0);
            bu.id = ++uid;
            atkGroup.push(bu);
        }
        bm.attackGroup = atkGroup;
        bm.attackGroupBackup = atkGroup.slice(0);

        for (var k = 0; k < parsedDef.length; k++) {
            var hd = parsedDef[k];
            var mu = new BattleUnit(hd, hd.maxhp || 10000, 0);
            mu.id = ++uid;
            mu.isMonster = false;
            mu.isboss = false;
            bm.defenceGroup.push(mu);
        }

        bm.atk_name = this._data.atk_name || LANSTR.nonameteam;
        bm.atk_lv = this._data.atk_lv || 1;
        bm.def_name = this._data.def_name || LANSTR.nonameteam;
        bm.def_lv = this._data.def_lv || 1;
        if(this._data.def_id == this._player_id) {
            bm.isAttackAvatar = false;
        } else {
            bm.isAttackAvatar = true;
        }

        collectBattleModel(bm);
        var bmlist = [bm];
        var bglist = [Cache.pkBg || "res/background/bg_1001.jpg"];
        var resources = NumUnit.prepareLoadingRes(bmlist);
        resources = resources.concat(res_fight);
        resources = resources.concat(bglist);

        Loading.loadRes(resources, function () {
            if (!checkBattleModel(bmlist)) {
                Loading.remove();
                return;
            }
            var fs = new FightScene();
            // lock: true (tự động đánh), firstplay: false (đánh dấu là xem lại replay -> hiện PkVideoEndView)
            fs.setBattleData(bglist, bmlist, "", true, true, false, 12345);
            cc.director.runScene(fs);
        });
        } catch (error) { Loading.remove(); NumUnit.prompts("Không thể phát lại trận này"); }
    }
});
