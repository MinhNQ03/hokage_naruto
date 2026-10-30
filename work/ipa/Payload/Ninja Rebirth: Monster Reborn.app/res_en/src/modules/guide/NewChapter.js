/**
 * Created by Administrator on 2014/8/7.
 */
var NewChapterLayer = cc.Layer.extend({

    comic_bg: null,
    txt_speak: null,
    _index: 0,
    _txt_index: 0,
    _effect: null,
    _isFading: true,    // 渐变中

    ctor: function() {
        this._super();

        cc.spriteFrameCache.addSpriteFrames(res.Comic_plist);

        this._index = this._txt_index = 0;
        this.schedule(this.update);

        SoundManager.stopAllSound();
        SoundManager.playMusic(res.guideBgm);

        this.addComic();
        var txt_floor = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2 - 200, resPlist.comic_floor, this, 1);
        this.txt_speak = NumUnit.initLabel(txt_floor.width / 2, txt_floor.height / 2 - 3, txt_floor, 26, "", cc.color.BLACK);
        this.updateSpeak();

        this._effect = NumUnit.onEffectforever(txt_floor, txt_floor.width - 40, txt_floor.height / 2, "skeleton_guide_bi", "texture_guide_bi", "effect_guide_bi");
        this._effect.visible = false;

        var _this = this;
        this._isFading = true;
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function() {
                return true;
            },
            onTouchEnded: function() {
                if (_this._isFading)
                    return;

                _this._isFading = true;
                _this._txt_index++;
                _this._effect.visible = false;

                _this.updateSpeak();
            }
        }), this);

        var skip = new cc.MenuItemImage(resPlist.comic_skip, resPlist.comic_skip, this.onSkipButton, this);
        var menu = cc.Menu.create(skip);
        menu.setPosition(WINSIZE.width - 80, WINSIZE.height - 40);
        this.addChild(menu, 4);

        // update
    },

    update: function(dt) {
        juggler.update(dt);
    },

    onSkipButton: function() {
        if (Cache.isUseSdk)
        {
            SdkManager.instance().newChapterSuccess();
        }
        gameGuide.setGuideStep(1);
        isInGuildMode = false;
        // go MainScene
        Loading.add();
        LoginLogic.initPlayerStart();
    },

    addComic: function() {
        var _this = this;

        var addNew = function() {
            _this.comic_bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, "#comic_" + _this._index + ".jpg", _this);
            _this.comic_bg.opacity = 0;

            var fade = cc.fadeTo(1.0, 255);
            _this.comic_bg.runAction(fade);

            _this._index++;
        };

        if (this.comic_bg)
        {
            var fade1 = cc.fadeTo(1.0, 0);
            var callfun1 = cc.callFunc(function() {
                this.comic_bg.removeFromParent();
                this.comic_bg = null;

                addNew();
            }, this);

            this.comic_bg.runAction(cc.sequence(fade1, callfun1));
        } else
        {
            addNew();
        }

    },

    updateSpeak: function() {
        var str = "";
        switch (this._txt_index)
        {
            case 0:
                str = LANSTR.new_guide_00;
                break;
            case 1:
                str = LANSTR.new_guide_01;
                break;
            case 2:
                str = LANSTR.new_guide_02;
                break;
            case 3:
                str = LANSTR.new_guide_03;
                this.addComic();
                break;
            case 4:
                str = LANSTR.new_guide_04;
                this.addComic();
                break;
            case 5:
                str = LANSTR.new_guide_05;
                this.addComic();
                break;
            case 6:
                str = LANSTR.new_guide_06;
                break;
            case 7:
                str = LANSTR.new_guide_07;
                break;
            case 8:
                str = LANSTR.new_guide_08;
                this.addComic();
                break;
            case 9:
                str = LANSTR.new_guide_09;
                break;
            case 10:
                str = LANSTR.new_guide_10;
                break;
            case 11:
                str = LANSTR.new_guide_11;
                this.addComic();
                break;
            case 12:
                str = LANSTR.new_guide_12;
                break;
            default:
                var fade = cc.fadeTo(1.0, 0);
                var callfunc = cc.callFunc(this.initWith, this);
                this.txt_speak.runAction(cc.sequence(fade, callfunc));
                return;
        }

        var fade1 = cc.fadeTo(1.0, 0);
        var fade2 = cc.fadeTo(1.0, 255);
        var callfun1 = cc.callFunc(function() {
            this.txt_speak.setString(str);
        }, this);
        var callfun2 = cc.callFunc(function() {
            this._isFading = false;
            this._effect.visible = true;
        }, this);
        this.txt_speak.runAction(cc.sequence(fade1, callfun1, fade2, callfun2));
    },

    initWith: function() {
        //        var hero_id_arr = [10070, 10250, 10220, 10040, 10020];
        var hero_id_arr = [10070, 10100, 10250, 10020, 10040];
        var hero_arr = [];
        for (var m = 0; m < hero_id_arr.length; m++)
        {
            var hero = MonsterUnitGenerater.gen(hero_id_arr[m], 7, 50, false);
            hero.isMonster = false;
            hero_arr.push(hero)
        }

        var atkGroup = [];
        var bmlist = [];
        var heroids = [];
        var uid = 0;
        // 我方阵容
        for (var i = 0; i < hero_arr.length; i++)
        {
            var bu = new BattleUnit(hero_arr[i].hero, hero_arr[i].hero.maxhp, 0);
            bu.id = ++uid;
            atkGroup.push(bu);
            heroids.push(hero_arr[i].hero.config.id);
        }

        // 敌方阵容
        var allmonsters = [];
        var wave = [];
        var bossmonster = null;
        for (var index in Config.chapter_npc[50001][1])
        {
            wave.push(Config.chapter_npc[50001][1][index]);
        }
        var len = wave.length;  // 关卡层数
        for (var j = 0; j < len; j++)
        {
            var bm = new BattleModle();
            bm.attackGroup = atkGroup;
            bm.attackGroupBackup = atkGroup.slice(0);
            for (var k = 0; k < wave[j].length; k++)
            {
                var mu = MonsterUnitGenerater.gen(wave[j][k].hero_id, wave[j][k].hero_quality, wave[j][k].hero_level, wave[j][k].isboss == 1);
                mu.id = ++uid;
                bm.defenceGroup.push(mu);
                if (mu.isboss)
                {
                    bossmonster = mu;
                } else
                {
                    allmonsters.push(mu);
                }
            }

            bmlist.push(bm);
        }

        this.toStart(bmlist, "");
    },

    toStart: function(bmlist, signCode) {
        var bglist = [Cache.guideChapterBg];
        var resources = NumUnit.prepareLoadingRes(bmlist);
        resources = resources.concat(res_fight);
        resources = resources.concat(bglist);

        Loading.loadRes(resources, function() {
            if (!checkBattleModel(bmlist))
            {
                return
            }

            var fs = new FightScene();
            fs.setBattleData(bglist, bmlist, signCode, false, gameMap.findChapter(50001).star == 3);
            cc.director.runScene(fs);
        }, null, false, 2);
    },

    onExit: function() {
        cc.eventManager.removeListeners(this);
        if (this._effect)
        {
            juggler.remove(this._effect);
        }
        this._super();
    }
});

var NewChapter = cc.Scene.extend({
    onEnter: function() {
        this._super();

        var layer = new NewChapterLayer();
        this.addChild(layer);
    }
});
