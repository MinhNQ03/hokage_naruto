/**
 * Created by Administrator on 2014/6/27.
 */

ccui.Layout.extend = cc.Class.extend;

var ComingItemRender = ccui.Layout.extend({

    _chapter:null,
    _targe:null,
    shopName:null,

    ctor:function(chapter, targe) {
        this._super();
        this._chapter = chapter;
        this._targe = targe;

        this.anchorX = this.anchorY = 0.5;

        var bg = NumUnit.initButtonUI(resPlist.hun_coming_panel, resPlist.hun_coming_panel, this.onFight, this);
        bg.setPosition(bg.width/2, bg.height/2);
        this.addChild(bg);

        this.setSize(cc.size(bg.width, bg.height));

        NumUnit.initImage(bg.width/2, 0, resPlist.hun_coming_line, this, 1);

        if(!chapter.id) {   // 商店获得
            //影之竞技场没有 拿主场景来缩放
            if(chapter == 7) {
                var img = NumUnit.initImage(50, 40, resPlist.mainbg_shadow, this);
                img.setScale(0.4)
            }
            else
            {
                NumUnit.initImage(50, 40, "#shop_little_" + chapter + ".png", this);
            }

            this.shopName = ["", LANSTR.menuninjashop, LANSTR.menusecritshop, LANSTR.menusixshop, LANSTR.shoppk, LANSTR.shopwar, LANSTR.shopunion, LANSTR.shopshadow];
            NumUnit.initLabel(100, 40, this,Cache.languageConfig.ComingItemRender_shopSize, this.shopName[chapter], gameColor.orange, null,0,0,0);
        } else {            // 地图获得
            var img = NumUnit.initImage(50, 40, "#chapter_" + chapter.icon_id + ".png", this);
            img.scaleX = img.scaleY = 0.5;
            var index = parseInt(chapter.id % 1000 / 10);
            var title = NumUnit.initLabel(100, 55, this, Cache.languageConfig.ComingItemRender_chapterIndexSize, Chapter.CHAPTER_NAME[index], gameColor.brown, null, 0,0,0);
            NumUnit.initLabel(100, 25, this,Cache.languageConfig.ComingItemRender_chapterNameSize, chapter.name, gameColor.orange, null,0,0,0);
            var hard = parseInt(chapter.id % 10000 / 1000);
            if(hard == 1) {
                NumUnit.initLabel(title.x + title.getContentSize().width, title.y, this, Cache.languageConfig.ComingItemRender_difficultySize, "（" + LANSTR.ComingItemRender_jingying + "）", cc.color.RED, null, 0,0,0);
            } else if(hard == 2) {
                NumUnit.initLabel(title.x + title.getContentSize().width, title.y, this, Cache.languageConfig.ComingItemRender_difficultySize, "（" + LANSTR.ComingItemRender_yingxiong + "）", cc.color.RED, null, 0,0,0);
            }
        }
    },

    onFight:function() {
        var targe = cc.director.getRunningScene();
        var chapter_id = this._chapter.id;

        if(!chapter_id) {   // 商店获得
            if(this._chapter == ShopType.SHOP_MYSTERY) {
                if(gamePlayer.team_lv < ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV) {
                    NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV + LANSTR.jiopen);
                    return;
                }
            } else if(this._chapter == ShopType.SHOP_LIUDAO) {
                if(gamePlayer.team_lv < ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV) {
                    NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV + LANSTR.jiopen);
                    return;
                }
            } else if(this._chapter == ShopType.SHOP_PK) {
                if(gamePlayer.team_lv < ConfigGlobalVar.ARENA_OPEN_LV) {
                    NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.ARENA_OPEN_LV + LANSTR.jiopen);
                    return;
                }
            } else if(this._chapter == ShopType.SHOP_WAR) {
                if(gamePlayer.team_lv < ConfigGlobalVar.NINJA_FIGHT_OPEN_LV) {
                    NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.NINJA_FIGHT_OPEN_LV + LANSTR.jiopen);
                    return;
                }
            } else if(this._chapter == ShopType.SHOP_UNION) {
                if(gamePlayer.team_lv < ConfigGlobalVar.GROUP_OPEN_LV) {
                    NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.GROUP_OPEN_LV + LANSTR.jiopen);
                    return;
                }
            }

            var shop = new ShopNinja(this._chapter, 3001 + 1000*this._chapter);
            targe.addChild(shop, 25);

        } else {            // 地图获得
            var chapter_now = gameMap.findChapter(chapter_id);
            if(chapter_now.status == gameMap.NOTOPEN_STATUS || chapter_now.status == gameMap.DIFFICULT_STATUS) {
                NumUnit.prompts(LANSTR.ComingItemRender_weikaiqi);
                return;
            }
            if(chapter_now.config.lv_limit > gamePlayer.team_lv)
            {
                NumUnit.prompts(cc.formatStr(LANSTR.ComingItemRender_levelLimit, chapter_now.config.lv_limit));
                return;
            }

            NinjaMainLayer.seeEquip = true;

            var difficult = parseInt(this._chapter.id / 1000) % 10 + 1;
            var fightGo = new FightGoView(this._chapter.id, targe, difficult);
            targe.addChild(fightGo, 25);
        }
    }
});