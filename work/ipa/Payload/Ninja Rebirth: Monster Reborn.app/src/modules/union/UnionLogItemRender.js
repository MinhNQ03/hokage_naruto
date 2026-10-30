/**
 * Created by Administrator on 2014/9/22.
 */
ccui.Layout.extend = cc.Class.extend;

var UnionLogItemRender = ccui.Layout.extend({

    ctor : function(logs, height) {
        this._super();

        this.init_data(logs, height);
    },

    init_data : function(logs, height) {
        var myDate = new Date(logs[0].create_time * 1000);
        var month = myDate.getMonth() + 1;
        var date = myDate.getDate();
        var titleString = cc.formatStr(LANSTR.UnionLogItemRender_yueri, month, date);
        var title = NumUnit.initLabel(0, height/2 - 20, this, 30, titleString);

        var xx = -320;
        for(var i = 0; i < logs.length; i++)
        {
            var timeDate = new Date(logs[i].create_time * 1000);
            var h = timeDate.getHours();
            var m = timeDate.getMinutes();

            var arr = logs[i].params.split(",");

            var node = cc.Node.create();
            var fs = 24;    // 字体大小

            var time = NumUnit.initLabel(xx, 0, node, 26, (h > 9 ? h : "0" + 9) + ":" + (m > 9 ? m : "0" + 9), gameColor.gold, null,0,0,0);
            var txt_1 = null;
            var txt_2 = null;
            var txt_3 = null;
            var txt_4 = null;
            var txt_5 = null;
            var txt_6 = null;

            switch (logs[i].msg_type)
            {
                case UnionConst.GROUP_MSG_TYPE_JOIN_GROUP :
                    txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, arr[0], cc.color.WHITE, null,0,0,0);
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_pizhun, gameColor.gold, null,0,0,0);
                    txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, arr[1], cc.color.WHITE, null,0,0,0);
                    txt_4 = NumUnit.initLabel(txt_3.x + txt_3.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_jianrugonghui, gameColor.gold, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_APPLY :
                    txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, arr[0], cc.color.WHITE, null,0,0,0);
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_shenqingjiaru, gameColor.gold, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_APPLY_SUCCESS :
                    txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, arr[0], cc.color.WHITE, null,0,0,0);
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_jiarulegonghui, gameColor.gold, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_ROLE_CHANGE :
                    if(arr[0] == UnionConst.GROUP_ROLE_BOSS)
                        txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, LANSTR.UnionLogItemRender_huizhang, cc.color.WHITE, null,0,0,0);
                    else if(arr[0] == UnionConst.GROUP_ROLE_ELDERS)
                        txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, LANSTR.UnionLogItemRender_zhanglao, cc.color.WHITE, null,0,0,0);
                    if(!txt_1)
                        return;
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, arr[1], cc.color.WHITE, null,0,0,0);
                    txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_jiang, gameColor.gold, null,0,0,0);
                    txt_4 = NumUnit.initLabel(txt_3.x + txt_3.getContentSize().width, 0, node, fs, arr[2], cc.color.WHITE, null,0,0,0);
                    txt_5 = NumUnit.initLabel(txt_4.x + txt_4.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_genggaiwei, gameColor.gold, null,0,0,0);
                    if(arr[3] == UnionConst.GROUP_ROLE_ELDERS)
                        txt_6 = NumUnit.initLabel(txt_5.x + txt_5.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_zhanglao, cc.color.WHITE, null,0,0,0);
                    else if(arr[3] == UnionConst.GROUP_ROLE_NORMAL)
                        txt_6 = NumUnit.initLabel(txt_5.x + txt_5.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_putonghuiyuan, cc.color.WHITE, null,0,0,0);
                    else if(arr[3] == UnionConst.GROUP_ROLE_DARK)
                        txt_6 = NumUnit.initLabel(txt_5.x + txt_5.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_anbu, cc.color.WHITE, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_EXIT_BY_SELF :
                    txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, arr[0], cc.color.WHITE, null,0,0,0);
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_tuichule, gameColor.gold, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_EXIT_BY_OTHER :
                    txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, arr[0], cc.color.WHITE, null,0,0,0);
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_jiang, gameColor.gold, null,0,0,0);
                    txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, arr[1], cc.color.WHITE, null,0,0,0);
                    txt_4 = NumUnit.initLabel(txt_3.x + txt_3.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_tichugonghui, gameColor.gold, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_CHANGE_NOTICE :
                    if(arr[0] == UnionConst.GROUP_ROLE_BOSS)
                        txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, LANSTR.UnionLogItemRender_huizhang, cc.color.WHITE, null,0,0,0);
                    else if(arr[0] == UnionConst.GROUP_ROLE_ELDERS)
                        txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, LANSTR.UnionLogItemRender_zhanglao, cc.color.WHITE, null,0,0,0);
                    if(!txt_1)
                        return;
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, arr[1], cc.color.WHITE, null,0,0,0);
                    txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_xiugailegongui, gameColor.gold, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_CHANGE_MIN_LV :
                    txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, arr[0], cc.color.WHITE, null,0,0,0);
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_minlv, gameColor.gold, null,0,0,0);
                    txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, arr[1], cc.color.WHITE, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_CHANGE_JOIN_TYPE :
                    txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, arr[0], cc.color.WHITE, null,0,0,0);
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_xiugaitype, gameColor.gold, null,0,0,0);
                    var str = "";
                    if(arr[1] == UnionConst.JOIN_GROUP_NEED_COMFIRM)
                        str = LANSTR.UnionLogItemRender_yanzheng;
                    else if(arr[1] == UnionConst.JOIN_GROUP_FREE)
                        str = LANSTR.UnionLogItemRender_all;
                    else if(arr[1] == UnionConst.JOIN_GROUP_NOT)
                        str = LANSTR.UnionLogItemRender_nojoin;
                    txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, str, cc.color.WHITE, null,0,0,0);
                    break;
                case UnionConst.GROUP_MSG_TYPE_TRANSFER :
                    txt_1 = NumUnit.initLabel(time.x + time.getContentSize().width + 20, 0, node, fs, arr[0], cc.color.WHITE, null,0,0,0);
                    txt_2 = NumUnit.initLabel(txt_1.x + txt_1.getContentSize().width, 0, node, fs, LANSTR.UnionLogItemRender_zhuangranghuizhang, gameColor.gold, null,0,0,0);
                    txt_3 = NumUnit.initLabel(txt_2.x + txt_2.getContentSize().width, 0, node, fs, arr[1], cc.color.WHITE, null,0,0,0);
                    break;
            }
            node.y = title.y - 40 - i * 30;
            this.addNode(node);
        }
    }
});