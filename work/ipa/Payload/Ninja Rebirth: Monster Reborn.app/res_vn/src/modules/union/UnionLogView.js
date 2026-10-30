/**
 * Created by Administrator on 2014/9/19.
 *
 * "公会日志"界面
 */

var UnionLogView = BaseLayer.extend({

    _logs : null,       // 公会日志数组
    _day_logs : null,   // 日志以天为单位分开
    _bg : null,

    ctor : function(logs) {
        this._super();
        this.bgTouch = true;

        this._logs = logs;
        this.init_bg();
        this.init_scroll();
    },

    init_bg : function() {
        var sprite = NumUnit.initScale9Sprite(0, 0, 700, 500, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 - 40, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(bg.x, bg.y + bg.height / 2 - 40, this, 30, LANSTR.UnionLogView_title);
    },

    init_scroll : function() {
        var arr = [];
        for(var i = 0; i < this._logs.length; i++)
        {
            var myDate = new Date(this._logs[i].create_time*1000);
            var year = myDate.getYear();
            var month = myDate.getMonth() + 1;
            var date = myDate.getDate();
            this._logs[i].tab = year * 10000 + month * 100 + date;
            arr.push(this._logs[i]);
        }
        var obj = {};
        for(var i = 0; i < arr.length; i++)
        {
            if(!obj[arr[i].tab]) {
                obj[arr[i].tab] = [];
            }
            obj[arr[i].tab].push(arr[i]);
        }

        var scroll_W = 650;
        var scroll_H = 410;
        var u = 0;
        var logs = [];
        for(var i in obj)
        {
            u++;
            logs.push(obj[i]);
        }
        var all_scroll_height = this._logs.length * 30 + u * 70;

        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_scroll_height));
        scrollView.setPosition(cc.p(WINSIZE.width/2 - scroll_W/2, WINSIZE.height/2 - 230));
        scrollView.setTouchEnabled(true);
        this.addChild(scrollView);

        logs.sort(function(a, b) {
            if(a[0].create_time > b[0].create_time)
                return -1;
            else
                return 1;
        });

        var hh = 0;
        for(var i = 0; i < logs.length; i++)
        {
            var height = 70 + logs[i].length * 30;
            var item = new UnionLogItemRender(logs[i], height);
            item.x = scrollView.width/2;
            item.y = scrollView.getInnerContainerSize().height - height/2 - hh;
            scrollView.addChild(item);
            hh += height;
        }
    },

    onExit : function() {
        this._logs = null;
        this._super();
    }
});