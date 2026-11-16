/**
 * Created by Administrator on 2014/12/8.
 *
 * "规则说明"界面
 */
var Cross3v3Explain = BaseLayer.extend({

    _bg : null,

    ctor : function() {
        this._super();

        this.init_bg();
    },

    init_bg : function() {
        var bg = this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 800, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        var zs_left = NumUnit.initImage(title_floor.x - 220, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + 220, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 30, LANSTR.CS_3v3Explain_title, cc.color.YELLOW);

        // J274: chữ luật lấy từ RuleText (OVERRIDE CS_3v3Explain_rule, số theo RuleVars cs3_*); gói ngôn
        // ngữ vn.json không có khoá này nên RuleText.install() cài sẵn bản tiếng Việt.
        if (typeof RuleText !== "undefined") RuleText.refresh();
        var intro = NumUnit.initLabel(0, 0, null, 22, LANSTR.CS_3v3Explain_rule, gameColor.orange, null, 720,0,0,1);

        var hei = intro.getContentSize().height + 50;
        if(hei < 420)
            hei = 420;

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(720, 420));
        scrollView.setInnerContainerSize(cc.size(720, hei));
        scrollView.setPosition(this._bg.x - this._bg.width / 2 + 40, this._bg.y - this._bg.height / 2 + 10);
        this.addChild(scrollView, 2);

        intro.y = hei;
        scrollView.addChild(intro);
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});