/**
 * Created by YanNX on 2014/7/19.
 */

var ExitBattlePanel = BaseLayer.extend({

    btn_sound:null,

    init: function () {
        if(this._super()){
            var self = this;
            //声音按钮
            var btn_sound = this.btn_sound = cc.Sprite.create((SoundManager.isEnabled ? UiFightRes.sound_on : UiFightRes.sound_off));
            var soundTxt = NumUnit.initLabel(0, 0, btn_sound, 30, (SoundManager.isEnabled?LANSTR.ExitBattlePanel_sound_open:LANSTR.ExitBattlePanel_sound_close));
            soundTxt.setAnchorPoint(cc.p(0,0));
            soundTxt.setPosition(cc.p((btn_sound.width-soundTxt.width)/2,-35));
            btn_sound.setPosition(cc.p(WINSIZE.width/2,WINSIZE.height/2));
            this.addChild(btn_sound);
            var onTouch = cc.EventListener.create({
                event : cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches : true, // 只会触发一个
                onTouchBegan : function(touch, event) {
                    var target = event.getCurrentTarget();
                    var locationInNode = target.convertToNodeSpace(touch.getLocation());
                    var rect = cc.rect(0, 0, btn_sound.width, btn_sound.height);

                    if(cc.rectContainsPoint(rect, locationInNode))
                    {
                        return true;
                    }
                    return false;
                },

                onTouchEnded : function (touch,event) {
                    if(!SoundManager.isEnabled){
                        btn_sound.setSpriteFrame("sound_on.png");
                        soundTxt.setString(LANSTR.ExitBattlePanel_sound_open);
                        SoundManager.setEnabled(true);
                    }else{
                        btn_sound.setSpriteFrame("sound_off.png");
                        soundTxt.setString(LANSTR.ExitBattlePanel_sound_close);
                        SoundManager.setEnabled(false);
                    }
                }
            });
            cc.eventManager.addListener(onTouch, btn_sound);

            //退出按钮
            var btn_quit = new cc.MenuItemImage(UiRes.button_failed_up, UiRes.button_failed_down, function(){

                var curscene = cc.director.getRunningScene();
                if(curscene instanceof ReplayScene){

                }else if(curscene instanceof FightScene){
                    // #119: trận Đấu trường phải được MÔ PHỎNG NỐT trước khi engine bị quit() (quit xoá
                    // isBattleInRunning + reset máu/trạng thái từng unit, nên sau đó không chạy nốt được
                    // nữa). Thứ tự sai trước đây ⇒ trận bỏ qua không có biên bản và kết quả là "Bại".
                    if (curscene.layer && curscene.layer.finishArenaFight) {
                        curscene.layer.finishArenaFight();
                    }
                    // J479: trận đã giao ArenaRunout chạy nền ⇒ singleton là manager MỚI (chưa có trận), quit() sẽ ném.
                    if(!(curscene.layer && curscene.layer._arenaBg) && BattleManager.shared()){
                        BattleManager.shared().quit();
                    }
                }
                self.onClose();
                if(MAINSCENE.currentViewStatus == MAINSCENE.WAR_VIEW) {
                    Loading.loadRes(res_war, function () {
                        cc.director.runScene(new UnionWarScene());
                    });
                    return;
                }

                if(MAINSCENE.currentViewStatus == MAINSCENE.CROSS_WAR_VIEW) {
                    Loading.loadRes(res_war, function () {
                        cc.director.runScene(new CrossUnionWarScene());
                    });
                    return;
                }

                Loading.loadRes(res_main, function () {
                    cc.director.runScene(new MainScene());
                });
            }, this);

            var menu_quit = cc.Menu.create(btn_quit);
            menu_quit.setPosition(WINSIZE.width/2 - 200,WINSIZE.height/2);
            var quitTxt = NumUnit.initLabel(0, 0, btn_quit, 30, LANSTR.ExitBattlePanel_exit);
            quitTxt.setAnchorPoint(cc.p(0,0));
            quitTxt.setPosition(cc.p((btn_quit.width-quitTxt.width)/2,-35));
            this.addChild(menu_quit);

            //继续按钮
            var btn_resume = new cc.MenuItemImage(UiRes.resume_battle_up, UiRes.resume_battle_down, function(){
                var curScene = cc.director.getRunningScene();
                if(curScene instanceof FightScene || curScene instanceof ReplayScene){
                    curScene.layer.onResume();
                }
                self.onClose();
            }, this);
            var menu_resume = cc.Menu.create(btn_resume);
            menu_resume.setPosition(WINSIZE.width/2 + 200,WINSIZE.height/2);
            var resumeTxt = NumUnit.initLabel(0, 0, btn_resume, 30, LANSTR.ExitBattlePanel_goon);
            resumeTxt.setAnchorPoint(cc.p(0,0));
            resumeTxt.setPosition(cc.p((btn_resume.width-resumeTxt.width)/2,-35));
            this.addChild(menu_resume);

            return true;
        }
        return false;
    },
    
    onExit: function () {
        if(this.btn_sound)
            cc.eventManager.removeListeners(this.btn_sound);
        this._super();
    }

});

ExitBattlePanel.create = function () {
    var panel = new ExitBattlePanel();
    if(panel && panel.init()){
        return panel;
    }
}