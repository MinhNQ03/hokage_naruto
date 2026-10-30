/**
 * Created by YanNX on 2015/1/16.
 */
ccui.Layout.extend = cc.Class.extend;

var CrossWarLogItemRender =  ccui.Layout.extend({

    _data:null,
    _myName:null,
    _winIcon:null,
    _loseIcon:null,
    _btnShare:null,
    _btnVideo:null,
    _opponentName:null,

    ctor: function () {

        this._super();
        NumUnit.initScale9Sprite(0, 0, 740, 90, this, 5, null, 0, 0);

        this.setContentSize(cc.size(740, 90));
        this.setAnchorPoint(0, 0);

        NumUnit.initImage(220, this.height/2 - 15, WarRes.war_logbuch_name_bg, this);
        this._myName = NumUnit.initLabel(220, this.height/2 - 15, this, 24, "");
        this._myServerName = NumUnit.initLabel(220, this.height/2 +22, this, 28, "", gameColor.brown);
        var vs_text = NumUnit.initLabel(this._myName.x + 120, this.height/2 - 15, this, 30, "VS", gameColor.brown);
        NumUnit.initImage(vs_text.x + 120, this.height/2 - 15, WarRes.war_logbuch_name_bg, this);
        this._opponentName = NumUnit.initLabel(vs_text.x + 120, this.height/2 - 15, this, 24, "");
        this._opponentServerName = NumUnit.initLabel(vs_text.x + 120, this.height/2 +22, this, 28, "", gameColor.brown);

        //初始化黑星星
        for(var u = 0; u < 5; u++) {
            var darkStar = NumUnit.initImage(340 - 60 + 30*u, this.height/2 + 25, UiRes.icon_star_dark, this);
            darkStar.setScale(0.5);
        }

        this._winIcon = NumUnit.initImage(60, this.height/2, UnionRes.war_icon_win, this);
        this._loseIcon = NumUnit.initImage(60, this.height/2, UnionRes.war_icon_lose, this);
        this._winIcon.visible = false;
        this._loseIcon.visible = false;

        // 分享
        // this._btnShare = NumUnit.initButtonUI(WarRes.war_button_share, WarRes.war_button_share, this.onShare, this);
        // this._btnShare.setPosition(this.width - 130, this.height/2);
        // this._btnShare.setScale(0.8);
        // this.addChild(this._btnShare);
        // 回放
        this._btnVideo = NumUnit.initButtonUI(WarRes.war_button_video, WarRes.war_button_video, this.onVideo, this);
        this._btnVideo.setPosition(this.width - 50, this.height/2);
        this._btnVideo.setScale(0.8);
        this.addChild(this._btnVideo);
    },


    setData: function (data) {
        this._data = data;
        this.commitData();
    },

    commitData: function () {
        if(!this._data) return;

        //this._btnShare.data = this._data;
        this._btnVideo.data = this._data;
        this._myName.setString(this._data.atk_name);
        this._opponentName.setString(this._data.def_name);

        // 如果获胜显示星星
        for(var j = 0; j < this._data.star; j++) {
            var lightStar = NumUnit.initImage(340 - 60 + 30*j, this.height/2 + 25, UiRes.icon_star_light, this);
            lightStar.setScale(0.5);
        }
        
        if(this._data.star >= 3){ 
            this._winIcon.visible = true;
  
        }else{
            this._loseIcon.visible = true;
        }

        this._myServerName.setString("S" + this._data.atk_server_id)
        this._opponentServerName.setString("S" + this._data.def_server_id)
    },

    onShare:function(target) {
        cc.log("分享战斗录像");

        var layer = new WarSharePopup(target.data);
        cc.director.getRunningScene().addChild(layer);
    },

    onVideo:function(target) {
        cc.log("回放战斗录像");

        var layer = new CrossWarNotesView(target.data);
        cc.director.getRunningScene().addChild(layer, 2);


    }

});
