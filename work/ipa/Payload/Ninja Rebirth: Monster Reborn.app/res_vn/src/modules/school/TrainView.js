/**
 * Created by chen36 on 2015/4/2.
 *
 * "忍术训练"界面
 */
var TrainView = cc.Layer.extend({

    _data: null,
    _school_arr: null,
    _gap: null,
    _item_W: null,
    _scroll_W: null,
    _scroll_H: null,

    _scrollView: null,
    _all_content_width: null,

    ctor: function(data) {
        this._super();
        this._data = data;

        this._gap = 15;
        this._item_W = 230;
        this._scroll_W = 900;
        this._scroll_H = 450;

        this.init_schoolArr();
        this.init_scroll();

        // 监听更新课程列表
        EventDispatcher.shared().addListener(EventConst.updateSchoolLesson, function() {
            EventDispatcher.shared().addListener(SVRCMD.PlayerSchoolInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerSchoolInfo);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }

                this._data = data.data.playerSchool;
                this.init_schoolArr();
                this.update_scroll();
                EventDispatcher.shared().dispatchEvent(EventConst.updateTactics, []);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.PlayerSchoolInfo, []);
        }, this);
    },

    init_schoolArr: function() {
        this._school_arr = [];
        var obj1 = { index: 1, school_id: this._data.school_1, school_expire_time: -1 };
        var obj2 = { index: 2, school_id: this._data.school_2, school_expire_time: this._data.school_2_expire_time };
        var obj3 = { index: 3, school_id: this._data.school_3, school_expire_time: this._data.school_3_expire_time };
        var obj4 = { index: 4, school_id: this._data.school_4, school_expire_time: this._data.school_4_expire_time };
        var obj5 = { index: 5, school_id: this._data.school_5, school_expire_time: this._data.school_5_expire_time };

        this._school_arr.push(obj1);
        if (this._data.school_2 > 0)
            this._school_arr.push(obj2);
        else
            this._school_arr.push(null);

        if (this._data.school_3 > 0)
            this._school_arr.push(obj3);
        else
            this._school_arr.push(null);

        if (this._data.school_4 > 0)
            this._school_arr.push(obj4);
        else
            this._school_arr.push(null);

        if (this._data.school_5 > 0)
            this._school_arr.push(obj5);
        else
            this._school_arr.push(null);
    },

    init_scroll: function() {

        var len = this._school_arr.length;
        this._all_content_width = (this._item_W + this._gap) * len;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._all_content_width, this._scroll_H));
        this._scrollView.setPosition(cc.p(WINSIZE.width / 2 - 450, WINSIZE.height / 2 - 290));
        this._scrollView.setTouchEnabled(true);
        this.addChild(this._scrollView);

        for (var i = 0; i < len; i++)
        {
            var item = new TrainItemRender(this._school_arr[i], this._school_arr);
            item.x = (this._item_W + this._gap) / 2 + i * (this._item_W + this._gap);
            item.y = this._scrollView.height / 2;
            this._scrollView.addChild(item);
        }
    },

    // 更新滚动条
    update_scroll: function() {
        var orgInnerPos = this._scrollView.getInnerContainerPosition()
        if (this._scrollView)
        {
            this._scrollView.removeAllChildren();
        }

        var len = this._school_arr.length;
        this._all_content_width = (this._item_W + this._gap) * len;

        this._scrollView.setInnerContainerSize(cc.size(this._all_content_width, this._scroll_H));

        for (var i = 0; i < len; i++)
        {
            var item = new TrainItemRender(this._school_arr[i], this._school_arr);
            item.x = (this._item_W + this._gap) / 2 + i * (this._item_W + this._gap);
            item.y = this._scrollView.height / 2;
            this._scrollView.addChild(item);
        }

        this._scrollView.setInnerContainerPosition(orgInnerPos)
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
