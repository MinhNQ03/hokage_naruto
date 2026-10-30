/**
 * Created by Administrator on 2014/7/28.
 */

var MailView = BaseLayer.extend({

    mails:null,     // 所有邮件
    _bg:null,
    scrollView:null,
    txt_none:null,

    _mailH:108,     // 单个头像高度
    gap:10,         // 间距
    scroll_W:0,     // 滚动条宽 高
    scroll_H:0,

    ctor:function() {
        this._super();
    },

    addRes:function() {
        this._super(res_mail);
    },

    initLayer:function() {
        this._super();
        this.bgTouch = true;
        this.initBg();
        this.addScroll();
    },

    initBg:function() {
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width/2-10, WINSIZE.height/2, resPlist.mailbox_bg, this);
        var title = NumUnit.initImage(bg.width / 2 + 9, bg.height - 70, resPlist.mailbox_title, bg);
        var tit1 = NumUnit.initImage(title.width / 2 - 120, title.height / 2 + 10, resPlist.mailbox_title2, title);
        var tit2 = NumUnit.initImage(title.width / 2 + 120, tit1.y, resPlist.mailbox_title2, title);
        tit2.setScaleX(-1);
        NumUnit.initLabel(title.width / 2, tit1.y, title, 26, LANSTR.menumailbox, gameColor.mail_title);
        NumUnit.initLabel(title.width / 2, 12, title, 18, LANSTR.savetenday, gameColor.mail_title3);
        NumUnit.initBtnClose(bg.width - 15, bg.height - 15, bg, this.onClose, 3, this);

        this.scroll_W = bg.width - 60;
        this.scroll_H = 435;
    },

    addScroll:function() {
        EventDispatcher.shared().addListener(SVRCMD.MessageInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.MessageInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.mails = [];
            var messages = data.data["messages"];
            for(var id in messages) {
                var mail = new Mail(messages[id]);
                if(mail.has_read == Mail.READ_HAS && (mail.message_type != Mail.TYPE_SYS || mail.params.items)) // 已读 且 不是系统邮件 或 有奖励 （能显示已读的只有 没有奖励的系统邮件）
                    continue;
                this.mails.push(mail);
            }

            this.initScroll();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.MessageInfo, []);

        // 领取
        EventDispatcher.shared().addListener(EventConst.updateMail, function(cmd, data) {
            for(var i in this.mails) {
                if(this.mails[i].id == data[0]) {
                    if(data[1] == Mail.READ_HAS)
                        this.mails[i].has_read = Mail.READ_HAS;
                    else
                        this.mails.splice(i, 1);
                    break ;
                }
            }
            
            this.initScroll();
        }, this);
    },

    initScroll:function() {
        if(this.scrollView) {
            this.scrollView.removeFromParent();
        }
        if(this.txt_none) {
            this.txt_none.removeFromParent();
        }

        // 删除已读邮件
        var len = this.mails.length;
        if(len <= 0) {
            this.txt_none = NumUnit.initLabel(this._bg.width / 2 + 9, this._bg.height - 140, this._bg, 26, LANSTR.MailView_nonemail);
            return ;
        }

        // 排序
        this.mails.sort(function(mail_1,mail_2) {
            if(mail_1.has_read < mail_2.has_read)
                return -1;
            else if(mail_1.has_read > mail_2.has_read)
                return 1;
            else
                return mail_1.create_time < mail_2.create_time ? 1 : -1;
        });

        var all_heroH = (this._mailH + this.gap) * len;      // 全部 head 的总高度
        if(all_heroH < this.scroll_H)
            all_heroH = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();

        for(var i in this.mails) {
            var item = new MailItemRender(this.mails[i]);
            item.x = this.scroll_W / 2;
            item.y = all_heroH - this._mailH/2 - (this._mailH + this.gap) * i;
            this.scrollView.addChild(item);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        this.scrollView.setPosition(cc.p(39, 35));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this._bg.addChild(this.scrollView, 2);
    },

    onExit:function() {
        EventDispatcher.shared().removeListener(this);
        Netty.shared().sendPackage(SVRCMD.MessageInfo, []);
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});