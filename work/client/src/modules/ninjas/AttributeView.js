/**
 * Created by Administrator on 2014/5/19.
 */
/**
 * "详细属性"界面
 *
 **/
var AttributeView = cc.Layer.extend({

    _bg : null,
    _hero : null,

    ctor : function (hero) {
        this._super();
        this._hero = hero;

        var bg = this._bg = cc.Node.create();
        bg.setContentSize(cc.size(340, 910));

        var txt_name = NumUnit.initLabel(bg.width/2, bg.height - 20, bg, 28, hero.config.name, gameColor.gold);
        //var txt_intro = NumUnit.initLabel(10, txt_name.y - 30, bg, 24, "    " + hero.config.intro, null, null, 315, 0, 0, 1);
        var txt_intro = NumUnit.initLabel(10, txt_name.y - 30, bg, 24, hero.config.intro, null, null, 315, 0, 0, 1);            //英文版取消首行空格
        //var txt_intro2 = NumUnit.initLabel(10, txt_intro.y - txt_intro.getContentSize().height, bg, 24, "    " + hero.config.intro2, gameColor.gold, null, 315, 0, 0, 1);
        var txt_intro2 = NumUnit.initLabel(10, txt_intro.y - txt_intro.getContentSize().height, bg, 24, hero.config.intro2, gameColor.gold, null, 315, 0, 0, 1);
        var yy = txt_intro.getContentSize().height + txt_intro2.getContentSize().height + 60;

        // 重设 bg 大小
        bg.setContentSize(cc.size(340, 700 + yy));
        txt_name.y = bg.height - 20;
        txt_intro.y = txt_name.y - 30;
        txt_intro2.y = txt_intro.y - txt_intro.getContentSize().height;

        var floor = cc.Node.create();
        floor.setContentSize(cc.size(bg.width, bg.height - yy));
        floor.anchorY = 1;
        floor.y = bg.height - yy;
        bg.addChild(floor);

        var txt_skill = NumUnit.initLabelTwoColor(60, floor.height - 260, floor, 26, LANSTR.AttributeView_ren, cc.color.GREEN, hero.config.skill, null);
        var txt_body = NumUnit.initLabelTwoColor(txt_skill[0].x, txt_skill[0].y - 35, floor, 26, LANSTR.AttributeView_ti, cc.color.GREEN, hero.config.body, null);
        var txt_phantom = NumUnit.initLabelTwoColor(txt_body[0].x, txt_body[0].y - 35, floor, 26, LANSTR.AttributeView_huan, cc.color.GREEN, hero.config.phantom, null);
        var txt_smart = NumUnit.initLabelTwoColor(txt_phantom[0].x, txt_phantom[0].y - 35, floor, 26, LANSTR.AttributeView_xuan, cc.color.GREEN, hero.config.smart, null);
        var txt_strength = NumUnit.initLabelTwoColor(210, txt_skill[0].y, floor, 26, LANSTR.AttributeView_li, cc.color.GREEN, hero.config.strength, null);
        var txt_speed = NumUnit.initLabelTwoColor(txt_strength[0].x, txt_strength[0].y - 35, floor, 26, LANSTR.AttributeView_su, cc.color.GREEN, hero.config.speed, null);
        var txt_vigour = NumUnit.initLabelTwoColor(txt_speed[0].x, txt_speed[0].y - 35, floor, 26, LANSTR.AttributeView_jing, cc.color.GREEN, hero.config.vigour, null);
        var txt_seal = NumUnit.initLabelTwoColor(txt_vigour[0].x, txt_vigour[0].y - 35, floor, 26, LANSTR.AttributeView_yin, cc.color.GREEN, hero.config.seal, null);

        var txt_hp = NumUnit.initLabelTwoColor(10, txt_seal[0].y - 60, floor, 28, LANSTR.AttributeView_xueliang, gameColor.orange, Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_MAXHP,hero.id, hero.maxhp), null);
        var txt_atk = NumUnit.initLabelTwoColor(10, txt_hp[0].y - 40, floor, 28, LANSTR.AttributeView_wugong, gameColor.orange, Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_PHYSICDMGUP,hero.id, hero.physicDmg), null);
        var txt_mp = NumUnit.initLabelTwoColor(10, txt_atk[0].y - 40, floor, 28, LANSTR.AttributeView_chagong, gameColor.orange, Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_MAGICDMGUP,hero.id, hero.magicDmg), null);
        var txt_def = NumUnit.initLabelTwoColor(10, txt_mp[0].y - 40, floor, 28, LANSTR.AttributeView_wufang, gameColor.orange, Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_PHYSICDEFUP,hero.id, hero.physicDef), null);
        var txt_mp_def = NumUnit.initLabelTwoColor(10, txt_def[0].y - 40, floor, 28, LANSTR.AttributeView_chafang, gameColor.orange, Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_MAGICDEFUP,hero.id, hero.magicDef), null);
        var txt_cirt = NumUnit.initLabelTwoColor(10, txt_mp_def[0].y - 40, floor, 28, LANSTR.AttributeView_wubao, gameColor.orange, Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_PHYSICCRIT, hero.id, hero.physicCirt, true)+"%", null);
        var txt_mp_cirt = NumUnit.initLabelTwoColor(10, txt_cirt[0].y - 40, floor, 28, LANSTR.AttributeView_chabao, gameColor.orange,Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_MAGICCRIT, hero.id, hero.magicCirt, true) + "%", null);


        // 八卦图
        var zero = cc.p(floor.width / 2, floor.height - 110); // 中心点
        var ml = 65;    // 最大长度
        var mm = 10;    // 最大值

        // 八卦底图
        var icon_natrue = NumUnit.initImage(zero.x, zero.y, resPlist.icon_nature, floor);
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false,
            onTouchBegan: function (touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(icon_natrue.x-icon_natrue.width / 2, icon_natrue.y-icon_natrue.height / 2, icon_natrue.width, icon_natrue.height);

                if (cc.rectContainsPoint(rect, locationInNode)) {
                    var target = cc.director.getRunningScene();
                    _this.popup = NumUnit.initScale9Sprite(300,470,Cache.languageConfig.AttributeView_popupWidth,Cache.languageConfig.AttributeView_popupHeight, target, 2,0,0,1);
                    NumUnit.initLabelWithStrParser(30, _this.popup.height-30, _this.popup,LANSTR.AttributeView_str,null,null,null,360,0,0,1);

                    return true;
                }
                return false;
            },
//            onTouchMoved:function() {
//                if (_this.popup) {
//                    _this.popup.removeFromParent();
//                    _this.popup = null;
//                }
//            },
            onTouchEnded: function () {
                if (_this.popup) {
                    _this.popup.removeFromParent();
                    _this.popup = null;
                }
            },
            onTouchCancelled:function() {
                if (_this.popup) {
                    _this.popup.removeFromParent();
                    _this.popup = null;
                }
            }
        });
        cc.eventManager.addListener(onTouch, bg);


        var draw = cc.DrawNode.create();
        var updateDraw = function(data) {
            draw.clear();

            var ml1 = ml * data.config.skill / mm;
            var ml2 = ml * data.config.body / mm;
            var ml3 = ml * data.config.phantom / mm;
            var ml4 = ml * data.config.smart / mm;
            var ml5 = ml * data.config.strength / mm;
            var ml6 = ml * data.config.speed / mm;
            var ml7 = ml * data.config.vigour / mm;
            var ml8 = ml * data.config.seal / mm;

            var p = [];
            p[1] = cc.p(zero.x, zero.y + ml1);
            p[2] = cc.p(zero.x + ml2 * Math.cos(Math.PI/180*45), zero.y + ml2 * Math.sin(Math.PI/180*45));
            p[3] = cc.p(zero.x + ml3, zero.y);
            p[4] = cc.p(zero.x + ml4 * Math.cos(Math.PI/180*45), zero.y - ml4 * Math.sin(Math.PI/180*45));
            p[5] = cc.p(zero.x, zero.y - ml5);
            p[6] = cc.p(zero.x - ml6 * Math.cos(Math.PI/180*45), zero.y - ml6 * Math.sin(Math.PI/180*45));
            p[7] = cc.p(zero.x - ml7, zero.y);
            p[8] = cc.p(zero.x - ml8 * Math.cos(Math.PI/180*45), zero.y + ml8 * Math.sin(Math.PI/180*45));
            p[9] = cc.p(zero.x, zero.y + ml1);

            for(var i = 1; i <= 8; i++) {
                var verts = [zero,p[i],p[i+1]];
                draw.drawPoly(verts, cc.color(227,138,94,255), 0.01, cc.color(127,127,127,255));
                //draw.setAliasTexParameters();
            }
        };

        updateDraw(hero);
        floor.addChild(draw);

        // 更新
        var _this = this;
        var updateHero = function(data) {
            if(!data.link){
                _this._hero = data.getUnzipObj();
            }else{
                _this._hero = data.link.getUnzipObj();
            }

            txt_name.setString(data.config.name);
            var intro = "    " + data.config.intro;
            txt_intro.setString(intro);
            var intro2 = "    " + data.config.intro2;
            txt_intro2.setString(intro2);
            yy = txt_intro.height + txt_intro2.height + 60;

            // 重设 bg 大小
            bg.setContentSize(cc.size(340, 700 + yy));
            scrollView.setInnerContainerSize(cc.size(bg.width, bg.height));
            txt_name.y = bg.height - 20;
            txt_intro.y = txt_name.y - 30;
            txt_intro2.y = txt_intro.y - txt_intro.height;
            floor.y = bg.height - yy;

            txt_skill[1].setString(data.config.skill);
            txt_body[1].setString(data.config.body);
            txt_phantom[1].setString(data.config.phantom);
            txt_smart[1].setString(data.config.smart);
            txt_strength[1].setString(data.config.strength);
            txt_speed[1].setString(data.config.speed);
            txt_vigour[1].setString(data.config.vigour);
            txt_seal[1].setString(data.config.seal);
            txt_hp[1].setString(Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_MAXHP,_this._hero.id, _this._hero.maxhp));
            txt_atk[1].setString(Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_PHYSICDMGUP,_this._hero.id, _this._hero.physicDmg));
            txt_def[1].setString(Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_PHYSICDEFUP,_this._hero.id, _this._hero.physicDef));
            txt_mp[1].setString(Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_MAGICDMGUP,_this._hero.id, _this._hero.magicDmg));
            txt_mp_def[1].setString(Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_MAGICDEFUP,_this._hero.id, _this._hero.magicDef));
            txt_cirt[1].setString(Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_PHYSICCRIT, _this._hero.id, _this._hero.physicCirt, true) + "%");
            txt_mp_cirt[1].setString(Tactic.getTacticExtPropertyByEffectType(SKILLEFFECT_MAGICCRIT, _this._hero.id,_this._hero.magicCirt, true) + "%");

            updateDraw(_this._hero);
        };

        EventDispatcher.shared().addListener(EventConst.updateHeroView, function(cmd, data) {
            updateHero(data);
        }, Delgate.delgate_AttributeView);

        EventDispatcher.shared().addListener(EventConst.updateHero, function() {
            updateHero(_this._hero);
        }, Delgate.delgate_AttributeView);

        var scrollView = ccui.ScrollView.create();
        scrollView.addNode(bg);
        // 设置滑动方向
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        scrollView.setSize(cc.size(bg.width, 535));
        // 总区域大小
        scrollView.setInnerContainerSize(cc.size(bg.width, bg.height));
        scrollView.setPosition(cc.p(20, 25));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(scrollView);
    },

    getHPStr:function(hp, add)
    {
        if(add == 0)
        {
            return hp
        }

        return hp + "+" + add

    },

    getSicPreent: function(key, hero)
    {
        var sic = Tactic.getTacticPropertyByEffectType(key, hero.id)
        var list = [0]
        if(sic!=0) 
            list = sic.split("%")

        return Number(list[0]||0)   
    },

    onExit:function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_AttributeView);
        this._super();
    }
});