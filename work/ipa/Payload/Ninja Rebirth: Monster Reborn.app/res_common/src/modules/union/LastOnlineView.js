/**
 * Created by Administrator on 2014/9/18.
 *
 * "最后上线时间"界面
 */
var LastOnlineView = cc.Layer.extend({

    _result : null,             // 个人公会信息数据
    _group_members : null,      // 公会成员数组信息数据

    _scroll_W : null,
    _scroll_H : null,

    _scrollView : null,
    _all_content_height : null,

    ctor : function(result, group_members) {
        this._super();

        group_members.sort(function(a, b) {
            if(a.role < b.role)
                return -1;
            else if(a.role > b.role)
                return 1;
            else {
                if(a.last_signin_time < b.last_signin_time)
                    return 1;
                else
                    return -1;
            }
        });

        this._result = result;
        this._group_members = group_members;
        this._scroll_W = 700;
        this._scroll_H = 310;
        this.init_scroll();

        var _this = this;
        // 更新成员列表
        EventDispatcher.shared().addListener(EventConst.updateUnionMembers, function() {

            EventDispatcher.shared().addListener(SVRCMD.GroupMembers, function(cmd, data){
                EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.GroupMembers);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if(errorcode) {
                    return ;
                }
                _this._group_members = data.data.members;
                _this._group_members.sort(function(a, b) {
                    if(a.role < b.role)
                        return -1;
                    else if(a.role > b.role)
                        return 1;
                    else {
                        if(a.last_signin_time < b.last_signin_time)
                            return 1;
                        else
                            return -1;
                    }
                });
                _this.init_scroll();
            }, _this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.GroupMembers, [_this._result.playerGroup.group_id]);

        }, Delgate.delgate_UnionManageView);
    },

    init_scroll : function() {
        if(this._scrollView) {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        var len = this._group_members.length;
        this._all_content_height = 80 * len;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, this._all_content_height));
        this._scrollView.setPosition(cc.p(WINSIZE.width/2 - 350, 110));
//        this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this._scrollView.setTouchEnabled(true);
        this.addChild(this._scrollView);

        for(var i = 0; i < len; i++)
        {
            var item = new LastOnlineItemRender(this._result, this._group_members[i]);
            item.x = this._scrollView.width/2;
            item.y = this._scrollView.getInnerContainerSize().height - 40 - 80 * i;
            this._scrollView.addChild(item);
        }
    },

    onExit : function() {
        this._group_members = null;
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_UnionManageView);
        this._super();
    }
});