/**
 * Created by Administrator on 2014/10/24.
 */

var ActiveView = BaseLayer.extend({

    scrollView: null,
    scroll_W: 0,
    scroll_H: 0,
    gap: 10,
    _itemH: 72,
    _allH: 0,        // 总高度
    _data: null,
    _last_recharge_time: 0,  // 最后充值时间
    _daily_recharge: 0,      // 今日累计充值

    _bg: null,
    _activitys: null,        // 所有活动
    _num: 0,                 // 活动数量
    _pastId: null,           // 活动过期ID

    _title: null,            // 标题
    _time_intro: null,       // 活动具体时间
    _activity_rate: null,    // 活动进度详情按钮
    _activity_id: null,      // 活动ID
    _btn_light: null,        // 按钮亮
    _btn_select: null,       // 选中按钮
    _activity_scroll: null,  // 活动滚动条

    _kindToLabel: null,      // kind -> label 映射
    _labelOrder: null,       // 标签显示顺序
    _expandState: null,      // 标签展开状态
    _groupTitleH: 46,        // 分类标题高度（act_bar_title 约 40）
    _titleGap: 4,            // 分类标题间距
    _selectedBtnTag: -1,     // 当前选中的子活动按钮 tag
    _hasInitExpand: false,   // 是否已初始化默认展开状态
    _subScale: 0.7,          // 子活动整体缩放
    _subBtnX: 125,           // 子木板中心 x（原 180，左移）
    _subFirstGap: 8,        // 分类标题与第一个子木板额外间距

    ctor: function() {
        this._super();
    },

    addRes: function() {
        this._super(res_activity);
    },

    // 解析 ACTIVITI_TITLE 全局配置，建立 kind -> label 映射
    _parseActivityTitle: function() {
        this._kindToLabel = {};
        this._labelOrder = [1, 2, 3, 4, 99];
        this._expandState = { 1: false, 2: false, 3: false, 4: false, 99: false };
        this._hasInitExpand = false;

        var titleStr = ConfigGlobalVar.ACTIVITI_TITLE || "";
        if (titleStr.length <= 0)
            return;

        var groups = titleStr.split(";");
        for (var i = 0; i < groups.length; i++)
        {
            var label = i + 1;
            var kinds = groups[i].split(",");
            for (var j = 0; j < kinds.length; j++)
            {
                var kind = parseInt(kinds[j]);
                if (!isNaN(kind) && kind > 0)
                {
                    this._kindToLabel[kind] = label;
                }
            }
        }
    },

    // 初始化默认展开状态：展开第一个有子活动的标签
    _initDefaultExpandState: function() {
        if (this._hasInitExpand)
            return;
        this._hasInitExpand = true;

        for (var i = 0; i < this._labelOrder.length; i++)
        {
            var label = this._labelOrder[i];
            if (this._getGroupsByLabel(label).length > 0)
            {
                this._expandState[label] = true;
                return;
            }
        }
    },

    // 根据 kind 获取活动标签编号（未出现在 ACTIVITI_TITLE 中的 kind → 99 Others）
    _getActivityLabel: function(kind) {
        kind = parseInt(kind);
        if (isNaN(kind))
            return 99;
        if (this._kindToLabel.hasOwnProperty(kind))
            return this._kindToLabel[kind];
        return 99;
    },

    // 从服务器活动分组读取 kind（优先用活动数据本身，不依赖数组扩展属性）
    _getGroupKind: function(group) {
        if (group && group[0] && group[0].kind !== undefined && group[0].kind !== null)
            return parseInt(group[0].kind);
        if (group && group.kind !== undefined && group.kind !== null && !isNaN(group.kind))
            return parseInt(group.kind);
        return 0;
    },

    initLayer: function() {
        this._super();

        var bg = this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.activity_bg, this);
        NumUnit.initBtnClose(bg.width - 10, bg.height - 10, bg, this.onClose, 3, this);

        this._activitys = [];
        this._parseActivityTitle();

        // 监听关闭活动界面
        EventDispatcher.shared().addListener(EventConst.ActiveViewColse, function() {
            this.onClose();
        }, this);

        // 领取活动奖励
        EventDispatcher.shared().addListener(EventConst.getActiveReward, function(cmd, data) {
            this.toGetReward(data[0]);
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.GetAllEvents, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetAllEvents);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            var events = data.data["events"];
            for (var i in events)
            {
                if (events[i].length <= 0)
                    continue;

                var activitys = [];
                for (var j in events[i])
                {
                    var act = new Activity(events[i][j]);
                    if (!activitys[act.kind])
                    {
                        activitys[act.kind] = [];
                    }
                    activitys[act.kind].push(act);
                }

                for (var k in activitys)
                {
                    // 按ID 由小到大排序
                    activitys[k].sort(function(active_1, active_2) {
                        if (active_1.id > active_2.id)
                        {
                            return 1;
                        } else
                        {
                            return -1;
                        }
                    });
                    activitys[k].kind = parseInt(k);
                    this._activitys.push(activitys[k]);
                }
            }

            //升序排序（比较器必须返回数字，避免部分引擎打乱数组扩展属性）
            this._activitys.sort(function(a, b) {
                var sa = (a[0] && a[0].sort) ? a[0].sort : 0;
                var sb = (b[0] && b[0].sort) ? b[0].sort : 0;
                return sb - sa;
            });

            EventDispatcher.shared().addListener(SVRCMD.GetAllEventsProcess, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetAllEventsProcess);
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    Loading.remove();
                    return;
                }

                var list = data.data["process_list"];
                var process = {};
                for (var m = 0; m < list.length; m++)
                {
                    var event_id = list[m]["event_id"];
                    if (!process[event_id])
                        process[event_id] = [];
                    process[event_id].push(list[m]);
                }

                for (var i in this._activitys)
                {
                    for (var j = 0; j < this._activitys[i].length; j++)
                    {
                        var id = this._activitys[i][j].id;
                        var pross = process[id];
                        if (!pross)
                            continue;

                        for (var k = 0; k < pross.length; k++)
                        {
                            if (pross[k]["player_id"] == gamePlayer.id)
                            {
                                this._activitys[i][j].has_received = pross[k]["has_received"];
                            }

                            if (this._activitys[i][j].is_global == 1)
                            {
                                if (pross[k].player_id == 0)
                                {
                                    this._activitys[i][j].process = pross[k]["process"];
                                }
                            } else
                            {
                                this._activitys[i][j].process = pross[k]["process"];
                            }
                        }
                    }
                }

                // 最后充值时间
                EventDispatcher.shared().addListener(SVRCMD.Get, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Get);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode)
                    {
                        return;
                    }

                    if (data.data["key"] == LAST_RECHARGE_TIME)
                    {
                        this._last_recharge_time = data.data["value"];
                    }

                    // 每日充值
                    EventDispatcher.shared().addListener(SVRCMD.MidnightGet, function(cmd, data) {
                        EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.MidnightGet);
                        Loading.remove();
                        var errorcode = pkgReader.getPkgError(data);
                        if (errorcode)
                        {
                            return;
                        }

                        if (data.data["key"] == DAILY_RECHARGE)
                        {
                            this._daily_recharge = data.data["value"];
                        }

                        this.initBg();
                    }, this);

                    Netty.shared().sendPackage(SVRCMD.MidnightGet, [DAILY_RECHARGE]);
                }, this);

                Netty.shared().sendPackage(SVRCMD.Get, [LAST_RECHARGE_TIME]);
            }, this);

            Netty.shared().sendPackage(SVRCMD.GetAllEventsProcess, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetAllEvents, []);
    },

    initBg: function() {
        var bg = this._bg;

        this.scroll_W = 250;
        this.scroll_H = bg.height - 100;

        //NumUnit.initImage(580, 420, resPlist.activity_line, bg);
        //NumUnit.initImage(580, 335, resPlist.activity_line, bg);
        this._title = NumUnit.initLabel(580, bg.height - 60, bg, Cache.languageConfig.ActiveView_localTitleSize, "", gameColor.gold);
        this._title.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        var time_title = NumUnit.initLabelWithStrParser(310, 450, bg, LANSTR.activity_time, null, null, null, 0, 0, 0);
        this._time_intro = NumUnit.initLabel(time_title.x + time_title.width, time_title.y, bg, Cache.languageConfig.ActiveView_timeIntroSize, LANSTR.open_forever, null, null, 0, 0, 0);
        //var intro_title = NumUnit.initLabel(310, 335, bg, 24, LANSTR.detail_message, gameColor.gold, null, 0,0,0);

        // 进度
        this._activity_id = NumUnit.initLabel(310, 380, bg, 24, "", gameColor.gold, null, 0, 0, 0);
        this._activity_rate = NumUnit.initButtonUI(resPlist.activity_details, resPlist.activity_details, this.onProcess, this);
        this._activity_rate.setPosition(800, 378);
        this._activity_rate.visible = false;
        bg.addChild(this._activity_rate);

        // 活动过期ID
        this._pastId = [];
        var index = 0;
        for (var i in this._activitys)
        {
            index++;
        }
        this._num = Object.keys(Config.activity).length + index;
        for (var j in Config.activity)
        {
            var activity = Config.activity[j];
            if (activity.to_day == 0)
                continue;

            if (activity.to_day < 100)
            {// 格式 1
                var end = gamePlayer.start_time + 3600 * 24 * 1000 * activity.to_day;
                var time_end = new Date(end);
                var time_now = new Date(Cache.getServerTime());

                if (time_now.getFullYear() > time_end.getFullYear())
                {
                    this._pastId.push(Config.activity[j].activity_id);
                    this._num--;
                }
                else if (time_now.getFullYear() == time_end.getFullYear())
                {
                    if (time_now.getMonth() > time_end.getMonth())
                    {
                        this._pastId.push(Config.activity[j].activity_id);
                        this._num--;
                    }
                    else if (time_now.getMonth() == time_end.getMonth())
                    {
                        if (time_now.getDate() > time_end.getDate())
                        {
                            this._pastId.push(Config.activity[j].activity_id);
                            this._num--;
                        }
                    }
                }
            } else
            {        // 格式 20141111
                var year = Math.floor(activity.to_day / 10000);
                var month = Math.floor(activity.to_day % 10000 / 100);
                var day = Math.floor(activity.to_day % 100) + 1;
                // Dựng Date theo thành phần: chuỗi "YYYY/MM/DD" không được parse giống nhau ở
                // mọi engine JS (SpiderMonkey 52 trên iOS trả Invalid Date → ngày hết hạn thành NaN).
                var endTime = new Date(year, month - 1, day);
                if (Cache.getServerTime() > endTime.getTime())
                {
                    this._pastId.push(Config.activity[j].activity_id);
                    this._num--;
                }
            }

        }

        this._initDefaultExpandState();
        this.initScroll();
        this.onSelect(0);
    },

    initScroll: function() {
        if (this.scrollView)
        {
            this.scrollView.removeFromParent();
            this.scrollView = null;
        }

        var all_H = this._allH = this._calcScrollHeight();
        if (all_H < this.scroll_H)
            all_H = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_H));
        this.scrollView.setPosition(cc.p(29, 52));
        this._bg.addChild(this.scrollView, 1);

        var y = all_H - 10;
        var subScale = this._subScale;

        // 按标签分组渲染
        for (var li = 0; li < this._labelOrder.length; li++)
        {
            var label = this._labelOrder[li];
            var groups = this._getGroupsByLabel(label);

            // 1-4 无内容时跳过；99(Others) 始终显示
            if (label != 99 && groups.length <= 0)
                continue;

            y -= this._groupTitleH / 2;

            // 分类标题（靠左）
            var titleKey = "act_bar_title_" + label;
            NumUnit.initImage(75, y, resPlist[titleKey], this.scrollView, 2);

            // 展开/折叠按钮（紧贴标题右侧）
            var expandImg = this._expandState[label] ? resPlist.act_button_sub : resPlist.act_button_plus;
            var expandBtn = NumUnit.initButtonUI(expandImg, expandImg, this.onToggleGroup, this);
            expandBtn.anchorX = expandBtn.anchorY = 0.5;
            expandBtn.setPosition(165, y);
            expandBtn.setTag(label);
            expandBtn.tag = label;
            expandBtn.isExpandBtn = true;
            this.scrollView.addChild(expandBtn, 3);

            // 分类红点
            if (this._hasGroupRed(groups))
            {
                var redIcon = NumUnit.initImage(expandBtn.x + 15, expandBtn.y + 15, UiRes.icon_red, this.scrollView, 6);
                redIcon.setScale(0.7);
            }

            y -= this._groupTitleH / 2 + this._titleGap;

            // 子活动（靠右，整体缩放）
            if (this._expandState[label])
            {
                y -= this._subFirstGap; // 与分类标题拉开一点距离
                for (var gi = 0; gi < groups.length; gi++)
                {
                    var group = groups[gi];
                    y -= this._itemH / 2 * subScale;

                    var btn = NumUnit.initButtonUI(resPlist.btn_wood_up, resPlist.btn_wood_up, this.onSelect, this);
                    btn.anchorX = btn.anchorY = 0.5;
                    btn.setPosition(this._subBtnX, y);
                    btn.setScale(subScale);
                    btn.setTag(group.index);
                    btn.tag = group.index;
                    btn.isActivityBtn = true;
                    btn.actType = group.type;   // "server" | "config"
                    btn.actKey = group.index;
                    this.scrollView.addChild(btn, 2);

                    // 图标/文字/红点挂在 scrollView 上（与原版一致），按按钮中心换算坐标并同步缩放
                    // 原版：btn.x=105 时 icon.x=28（相对中心 -77），文字 btn.x+22，红点右上角
                    var titleStr = "";
                    var fontSize = 20;
                    var iconRes = null;
                    if (group.type == "server")
                    {
                        titleStr = group.data[0].title || "";
                        fontSize = Cache.languageConfig.ActiveView_ServerTitleSize;
                        iconRes = "#icon_big_" + label + ".png";
                    }
                    else
                    {
                        titleStr = group.data.title || "";
                        fontSize = Cache.languageConfig.ActiveView_configTitleSize;
                        if (group.id <= 1007 || (group.id >= 1101 && group.id <= 1103))
                            iconRes = "#icon_btn_" + group.id + ".png";
                    }

                    var semicolonIdx = titleStr.indexOf(";");
                    if (semicolonIdx > 0)
                    {
                        titleStr = titleStr.substr(0, semicolonIdx);
                    }

                    var nameX = iconRes ? (btn.x + 22 * subScale) : btn.x;
                    var name = NumUnit.initLabel(nameX, btn.y, this.scrollView, fontSize, titleStr, cc.color.BLACK, null, 120);
                    name.setScale(subScale);
                    name.setLocalZOrder(3);

                    if (iconRes)
                    {
                        var icon = NumUnit.initImage(btn.x - 70 * subScale, btn.y, iconRes, this.scrollView, 4);
                        icon.setScale(subScale);
                    }

                    this._addRedDot(btn, group);

                    y -= this._itemH / 2 * subScale + this.gap;
                }
            }
        }

        this._btn_light = NumUnit.initImage(this._subBtnX, all_H - 10 - this._itemH / 2 * subScale, resPlist.btn_wood_down, this.scrollView, 1);
        this._btn_light.setScale(subScale);
        this._btn_select = NumUnit.initImage(this._subBtnX + 17, this._btn_light.y, resPlist.btn_wood_select, this.scrollView, 5);
        this._btn_select.setScale(subScale);

        // 全部折叠时没有子木板，隐藏选中高亮（否则右上角会多出一块空木板）
        var firstBtn = this._findFirstActivityBtn();
        if (firstBtn)
            this._syncSelectHighlight(firstBtn);
        else
            this._syncSelectHighlight(null);
    },

    // 同步选中木板高亮；btn 为空时隐藏（全部收起时）
    _syncSelectHighlight: function(btn) {
        if (!this._btn_light || !this._btn_select)
            return;

        if (!btn)
        {
            this._btn_light.visible = false;
            this._btn_select.visible = false;
            return;
        }

        this._btn_light.visible = true;
        this._btn_select.visible = true;
        this._btn_light.setPosition(btn.x, btn.y);
        this._btn_select.setPosition(btn.x + 17, btn.y);
    },

    // 计算滚动总高度
    _calcScrollHeight: function() {
        var height = 20;
        for (var li = 0; li < this._labelOrder.length; li++)
        {
            var label = this._labelOrder[li];
            var groups = this._getGroupsByLabel(label);
            if (label != 99 && groups.length <= 0)
                continue;

            height += this._groupTitleH + this._titleGap;
            if (this._expandState[label])
            {
                height += this._subFirstGap;
                height += (this._itemH * this._subScale + this.gap) * groups.length;
            }
        }
        return height;
    },

    // 获取某标签下的所有分组（服务器活动按 kind 归类；Config.activity 无 kind，固定归入 99）
    _getGroupsByLabel: function(label) {
        var groups = [];
        for (var i = 0; i < this._activitys.length; i++)
        {
            var group = this._activitys[i];
            if (!group || group.length <= 0)
                continue;

            // 必须用活动自身的 kind 实时算标签，不能依赖数组上的 .label 扩展字段
            if (this._getActivityLabel(this._getGroupKind(group)) == label)
            {
                groups.push({ type: "server", index: i, data: group });
            }
        }

        if (label == 99)
        {
            // 配置表活动归入 Others
            for (var i in Config.activity)
            {
                var id = parseInt(i);
                if (this._isConfigActivityPast(id))
                    continue;

                groups.push({ type: "config", index: id, id: id, data: Config.activity[id] });
            }
        }

        return groups;
    },

    // 判断配置表活动是否过期
    _isConfigActivityPast: function(id) {
        for (var j in this._pastId)
        {
            if (this._pastId[j] == id)
                return true;
        }
        return false;
    },

    // 判断服务器活动分组是否有红点
    _checkServerRed: function(data) {
        if (!data || data.length <= 0)
            return false;

        if (data[0].types == ActiveView.TYPE_ITEM_EXCHANGE)
        {
            if (gamePlayer.vip_lv < data[0].exchange_vip)
                return false;
            for (var k = 0; k < data[0].items_count.length; k++)
            {
                if (!Activity.getProcess(data[0].items_count[k]))
                    return false;
            }
            return true;
        } else if (data[0].types == ActiveView.TYPE_ZUAN_PAN || data[0].types == ActiveView.TYPE_ZUAN_TREE)
        {
            return true;
        } else
        {
            for (var j = 0; j < data.length; j++)
            {
                var arr = data[j].conditions.split(",");
                var condition = arr[0];
                if (data[j].process >= condition && data[j].has_received == 0)
                {
                    if (data[j].types == ActiveView.TYPE_LOGIN_DAYS && gamePlayer.team_lv < arr[1])
                        continue;
                    else if (data[j].types == ActiveView.TYPE_VIP_REWARD && gamePlayer.vip_lv < arr[1])
                        continue;
                    return true;
                }
            }
        }
        return false;
    },

    // 判断某标签下是否存在红点
    _hasGroupRed: function(groups) {
        for (var i = 0; i < groups.length; i++)
        {
            if (groups[i].type == "server" && this._checkServerRed(groups[i].data))
                return true;
        }
        return false;
    },

    // 给子活动按钮添加红点（scrollView 坐标，对齐缩放后的木板右上角）
    _addRedDot: function(btn, group) {
        if (group.type != "server")
            return;

        if (this._checkServerRed(group.data))
        {
            var subScale = this._subScale;
            NumUnit.initImage(
                btn.x + btn.width * subScale / 2 - 5,
                btn.y + btn.height * subScale / 2 - 5,
                UiRes.icon_red, this.scrollView, 6);
        }
    },

    // 找到第一个可见的服务器活动按钮
    _findFirstServerActivityBtn: function() {
        if (!this.scrollView)
            return null;
        var children = this.scrollView.getChildren();
        for (var i = 0; i < children.length; i++)
        {
            if (children[i].isActivityBtn && children[i].actType == "server")
                return children[i];
        }
        return null;
    },

    // 找到第一个可见的子活动按钮（任意类型）
    _findFirstActivityBtn: function() {
        if (!this.scrollView)
            return null;
        var children = this.scrollView.getChildren();
        for (var i = 0; i < children.length; i++)
        {
            if (children[i].isActivityBtn)
                return children[i];
        }
        return null;
    },

    // 根据按钮获取对应数据
    _getBtnData: function(btn) {
        if (!btn)
            return null;

        if (btn.actType == "config" || (btn.actKey !== undefined && btn.actKey > 1000))
            return Config.activity[btn.actKey !== undefined ? btn.actKey : btn.tag];

        var key = btn.actKey !== undefined ? btn.actKey : btn.tag;
        var group = this._activitys[key];
        if (group && group.length > 0)
            return group[0];
        return null;
    },

    // 根据 tag/key 查找当前 scrollView 中的子活动按钮
    _findBtnByTag: function(tag) {
        if (!this.scrollView)
            return null;
        var children = this.scrollView.getChildren();
        for (var i = 0; i < children.length; i++)
        {
            if (children[i].isActivityBtn && (children[i].actKey == tag || children[i].tag == tag))
                return children[i];
        }
        return null;
    },

    // 是否为服务器活动数据（有 types）
    _isServerActivityData: function(data) {
        return data && data.types != undefined && data.types != null;
    },

    // 展开/折叠分类
    onToggleGroup: function(sender) {
        var label = sender.tag;
        if (this._expandState[label] === undefined)
            return;

        this._expandState[label] = !this._expandState[label];
        this.initScroll();

        var selBtn = this._findBtnByTag(this._selectedBtnTag);
        if (selBtn)
        {
            this._syncSelectHighlight(selBtn);
        } else
        {
            selBtn = this._findFirstActivityBtn();
            if (selBtn)
                this.onSelect(selBtn);
            else
                this._syncSelectHighlight(null);
        }
    },

    // 选择更新 右边界面
    onSelect: function(targe, id) {
        var data = null;
        var isServerBtn = false;

        if (targe == 0)
        {
            // 优先默认选中服务器活动，避免配置表活动缺少 types/kind 导致右侧空白
            var firstBtn = this._findFirstServerActivityBtn();
            if (!firstBtn)
                firstBtn = this._findFirstActivityBtn();
            if (firstBtn)
            {
                data = this._getBtnData(firstBtn);
                this._syncSelectHighlight(firstBtn);
                this._selectedBtnTag = firstBtn.actKey !== undefined ? firstBtn.actKey : firstBtn.tag;
                isServerBtn = firstBtn.actType == "server";
            } else if (this._activitys.length > 0 && this._activitys[0].length > 0)
            {
                data = this._activitys[0][0];
                this._selectedBtnTag = 0;
                isServerBtn = true;
                this._syncSelectHighlight(null);
            } else
            {
                data = Config.activity[1001];
                this._selectedBtnTag = 1001;
                isServerBtn = false;
                this._syncSelectHighlight(null);
            }
        } else
        {
            data = this._getBtnData(targe);
            isServerBtn = targe.actType == "server" || (data && this._isServerActivityData(data));

            this._syncSelectHighlight(targe);
            this._selectedBtnTag = targe.actKey !== undefined ? targe.actKey : targe.tag;
        }

        this._data = data;

        if (!data)
        {
            if (this._activitys.length > 0 && this._activitys[0].length > 0)
            {
                data = this._activitys[0][0];
                isServerBtn = true;
            }
            else if (Config.activity[1001])
            {
                data = Config.activity[1001];
                isServerBtn = false;
            }
            this._data = data;
        }

        if (!data) { return }
        this._title.setString((data.name || data.title || "").replace(/;/ig, "\n"));

        // 活动时间（服务器活动优先用 from_time/to_time）
        var txt_time = "";
        if (data.from_time > 0 || data.to_time > 0)
        {
            var end = null;
            var start = new Date(data.from_time * 1000);
            if (data.to_time > 0)
                end = new Date(data.to_time * 1000);

            if (end)
            {
                txt_time = start.getFullYear() + "." + (start.getMonth() + 1) + "." + start.getDate() + " " + NumUnit.getTimeAll(start) +
                    " - " + end.getFullYear() + "." + (end.getMonth() + 1) + "." + end.getDate() + " " + NumUnit.getTimeAll(end);
            } else
            {
                txt_time = start.getFullYear() + "." + (start.getMonth() + 1) + "." + start.getDate() + " " + NumUnit.getTimeAll(start);
            }
            this._time_intro.setString(txt_time);
        } else if ((data.from_day == 0 || data.from_day == undefined) && (data.to_day == 0 || data.to_day == undefined))
        {
            this._time_intro.setString(LANSTR.open_forever);
        } else
        {
            if (data.from_day > 100 || data.to_day > 100)
            {  // 格式 20141111
                var from_year = Math.floor(data.from_day / 10000);
                var from_month = Math.floor(data.from_day % 10000 / 100);
                var from_day = Math.floor(data.from_day % 100);
                var to_year = Math.floor(data.to_day / 10000);
                var to_month = Math.floor(data.to_day % 10000 / 100);
                var to_day = Math.floor(data.to_day % 100);

                if (data.from_hour == 0 && data.to_hour == 0)
                    txt_time = from_year + "." + from_month + "." + from_day + " - " + to_year + "." + to_month + "." + to_day;
                else if (data.from_hour == 0)
                {
                    txt_time = to_year + "." + to_month + "." + to_day + "  " + data.to_hour + ":00  " + LANSTR.closeaccount;
                } else
                {
                    txt_time = from_year + "." + from_month + "." + from_day + " - " + to_year + "." + to_month + "." + to_day + "  " + LANSTR.everyday + " " + data.from_hour + ":00 - " + data.to_hour + ":00";
                }
            } else
            {
                var start = gamePlayer.start_time + 3600 * 24 * 1000 * data.from_day;
                var end = gamePlayer.start_time + 3600 * 24 * 1000 * data.to_day;
                var time_start = new Date(start);
                var time_end = new Date(end);

                if (data.from_hour == 0 && data.to_hour == 0)
                    txt_time = time_start.getFullYear() + "." + (time_start.getMonth() + 1) + "." + time_start.getDate() + " - " + time_end.getFullYear() + "." + (time_end.getMonth() + 1) + "." + time_end.getDate();
                else if (data.from_hour == 0)
                {
                    txt_time = time_end.getFullYear() + "." + (time_end.getMonth() + 1) + "." + time_end.getDate() + "  " + data.to_hour + ":00  " + LANSTR.closeaccount;
                } else
                {
                    txt_time = time_start.getFullYear() + "." + (time_start.getMonth() + 1) + "." + time_start.getDate() + " - " + time_end.getFullYear() + "." + (time_end.getMonth() + 1) + "." + time_end.getDate() + "  " + LANSTR.everyday + " " + data.from_hour + ":00 - " + data.to_hour + ":00";
                }
            }
            this._time_intro.setString(txt_time);
        }


        if ((isServerBtn || (targe == 0 && this._activitys.length > 0)) && this._isServerActivityData(data))
        {
            var activity_arr = [];
            for (var i = 0; i < this._activitys.length; i++)
            {
                for (var j = 0; j < this._activitys[i].length; j++)
                {
                    if (data.types == this._activitys[i][j].types && data.kind == this._activitys[i][j].kind)
                        activity_arr.push(this._activitys[i][j]);
                }
            }

            // 滚动条：显示types和kind相等的每个活动
            if (this._activity_scroll)
            {
                this._activity_scroll.removeFromParent();
                this._activity_scroll = null;
            }

            var scroll_W = 620;
            var scroll_H = 360;

            var heiAll = 130 * activity_arr.length;
            if (heiAll < scroll_H)
                heiAll = scroll_H;

            this._activity_scroll = ccui.ScrollView.create();
            this._activity_scroll.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
            this._activity_scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
            this._activity_scroll.setSize(cc.size(scroll_W, scroll_H));
            this._activity_scroll.setInnerContainerSize(cc.size(scroll_W, heiAll));
            this._activity_scroll.setPosition(275, 60);
            this._bg.addChild(this._activity_scroll, 2);

            var index = null
            for (var i = 0; i < activity_arr.length; i++)
            {
                var item = new ActivityItemRender(activity_arr[i]);
                item.x = this._activity_scroll.width / 2;
                item.y = this._activity_scroll.getInnerContainerSize().height - 65 - 130 * i;
                this._activity_scroll.addChild(item);

                if (activity_arr[i].id == id)
                {
                    index = i
                }
            }

            // J316: dòng ngoài khung nhìn không duyệt/vẽ (danh sách nạp có tới 38 dòng)
            NumUnit.cullScroll(this._activity_scroll, ActivityItemRender, 130);

            // 滚动到之前兑换
            if (index)
            {
                var onUpdate = function() {
                    var offy = 130 * (activity_arr.length - 1 - index)
                    offy = offy > (heiAll - scroll_H) ? heiAll - scroll_H : offy
                    this._activity_scroll.getInnerContainer().setPosition(0, -offy)
                }

                this.scheduleOnce(onUpdate, 0.1);
            }

            return;
        }

        // 下部文字 奖励
        if (this._activity_scroll)
        {
            this._activity_scroll.removeFromParent();
            this._activity_scroll = null;
        }

        var scroll_W = 580;
        var scroll_H = 300;

        this._activity_scroll = ccui.ScrollView.create();
        this._activity_scroll.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        NumUnit.initImage(0, scroll_H, resPlist.activity_line, this._activity_scroll, null, 0, 1);
        var intro_title = NumUnit.initLabel(0, scroll_H - 10, this._activity_scroll, 24, LANSTR.detail_message, gameColor.gold, null, 550, 0, 0, 1);

        // 说明
        var intro_scroll = NumUnit.initLabel(0, scroll_H - 50, this._activity_scroll, 22, data.intro, gameColor.gold, null, 550, 0, 0, 1);
        var hei_1 = intro_scroll.getContentSize().height;

        var heiAll = hei_1;
        if (heiAll < scroll_H)
            heiAll = scroll_H;

        var hei_3 = 0;
        var btn_get = null; // 领取按钮

        if (data.types == ActiveView.TYPE_ZUAN_PAN || data.types == ActiveView.TYPE_ZUAN_TREE)  // 转盘
        {
            var intt = data.intro2.replace(/\$/ig, "");
            intt = intt.replace(/%/ig, "");
            var intro_scroll_2 = NumUnit.initLabel(0, scroll_H - 50, this._activity_scroll, 22, intt, gameColor.gold, null, 550, 0, 0, 1);
            var hei_2 = intro_scroll_2.getContentSize().height;

            btn_get = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toZuan, this);
            btn_get.tag = data.types;
            btn_get.setPosition(scroll_W - 100, 70);
            this._activity_scroll.addChild(btn_get, 2);
            hei_3 = 100;

            heiAll = hei_1 + hei_2 + hei_3;     // 总高度

            if (heiAll < scroll_H)
                heiAll = scroll_H;

            intro_scroll.y = heiAll;
            intro_scroll_2.y = hei_2 + 20;
            btn_get.y = 70 + hei_2;

            var str_btn = LANSTR.dazuanpan;
            // 摇树
            if (data.types == ActiveView.TYPE_ZUAN_TREE)
            {
                str_btn = LANSTR.qudiaoshui;
            }
            var txt_zuan = NumUnit.initLabelYellow(btn_get.x, btn_get.y, this._activity_scroll, 24, str_btn);
            txt_zuan.setLocalZOrder(2);
        }
        else if (data.items)   // 如果有奖励
        {
            var intt = data.intro2.replace(/$/ig, "");
            var intro_scroll_2 = NumUnit.initLabel(0, scroll_H - 50, this._activity_scroll, 22, intt, gameColor.gold, null, 550, 0, 0, 1);
            var hei_2 = intro_scroll_2.getContentSize().height;

            // 可领时
            if (data.types == ActiveView.TYPE_ITEM_EXCHANGE)
            {
                if (gamePlayer.vip_lv < data.exchange_vip)
                {
                    hei_3 = 0;
                } else
                {
                    var cannot = false;
                    for (var k in data.items_count)
                    {
                        var pro = Activity.getProcess(data.items_count[k]);
                        if (!pro)
                        {
                            cannot = true;
                            break;
                        }
                    }
                    if (!cannot)
                    {
                        btn_get = NumUnit.initButtonUI(resPlist.activity_get, resPlist.activity_get, this.toGetReward, this);
                        btn_get.setPosition(scroll_W - 100, 45);
                        this._activity_scroll.addChild(btn_get, 2);
                        hei_3 = 120;
                    }
                }
            } else if (data.process && data.process >= condition)
            {
                if (data.types == ActiveView.TYPE_LOGIN_DAYS && gamePlayer.team_lv < arr[1])
                {
                    hei_3 = 0;
                } else if (data.types == ActiveView.TYPE_VIP_REWARD && gamePlayer.vip_lv < arr[1])
                {
                    hei_3 = 0;
                } else
                {
                    btn_get = NumUnit.initButtonUI(resPlist.activity_get, resPlist.activity_get, this.toGetReward, this);
                    btn_get.setPosition(scroll_W - 100, 45);
                    this._activity_scroll.addChild(btn_get, 2);
                    hei_3 = 120;
                }
            }

            var len = data.items.length;
            var hei_4 = Math.ceil(len / 5) * 130;
            heiAll = hei_1 + hei_2 + hei_3 + hei_4;     // 总高度

            if (heiAll < scroll_H)
                heiAll = scroll_H;

            intro_scroll.y = heiAll;
            intro_scroll_2.y = hei_2 + 20;

            for (var i = 0; i < len; i++)
            {
                var item = new ActiveItem(data.items[i]);
                item.setPosition(50 + (i % 5) * 100, heiAll - hei_1 - 40 - Math.floor(i / 5) * 110);
                this._activity_scroll.addChild(item);
            }
            NumUnit.cullScroll(this._activity_scroll, ActiveItem, 110);

            if (btn_get)
            {
                btn_get.y = 70 + hei_2;
            }
        }

        // 最底下一行字
        if (data.award_desc.length > 2)
            NumUnit.initLabel(scroll_W / 2, 20, this._activity_scroll, 22, data.award_desc, gameColor.gold);

        this._activity_scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._activity_scroll.setSize(cc.size(scroll_W, scroll_H));
        this._activity_scroll.setInnerContainerSize(cc.size(scroll_W, heiAll));
        this._activity_scroll.setPosition(310, 50);
        this._bg.addChild(this._activity_scroll, 2);
    },

    // 查看进度
    onProcess: function() {
        var pro = new ActiveProcess(this._data, this._last_recharge_time, this._daily_recharge);
        this.addChild(pro, 5);
    },

    // 去转盘
    toZuan: function(targe) {
        var tag = targe.tag;
        Loading.add();
        EventDispatcher.shared().addListener(SVRCMD.LuckyInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.LuckyInfo);
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode)
            {
                Loading.remove();
                return;
            }
            var lotteryId = this._data.id;
            var lotteryData = { basic: data.data.luckys[lotteryId], items: data.data.items[lotteryId], consume: null };
            EventDispatcher.shared().addListener(SVRCMD.PlayerLuckyInfo, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerLuckyInfo);
                Loading.remove();
                var errorCode = pkgReader.getPkgError(data);
                if (errorCode)
                {
                    return;
                }
                lotteryData.consume = data.data;
                this.onClose();
                var target = cc.director.getRunningScene();
                var layer = null;
                if (tag == ActiveView.TYPE_ZUAN_PAN)
                {
                    layer = new LotteryView(lotteryData);
                } else
                {
                    layer = new TreeView(lotteryData);
                }
                target.addChild(layer);
            }, this);
            Netty.shared().sendPackage(SVRCMD.PlayerLuckyInfo, [lotteryId]);
        }, this);
        Netty.shared().sendPackage(SVRCMD.LuckyInfo, []);
    },

    toGetReward: function(data) {
        this._data = data;
        if (this._data.types == ActiveView.TYPE_ITEM_EXCHANGE)
        {
            var layer = new BaseLayer();
            cc.director.getRunningScene().addChild(layer, 200);

            var hei = 300;
            if (this._data.items_need.length > 2)
                hei += (this._data.items_need.length - 2) * 55;
            var bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2, 450, hei, layer, 2);
            NumUnit.initLabel(bg.width / 2, bg.height - 40, bg, 28, LANSTR.activity_issure_exchange);
            var index = 0;
            for (var i in this._data.items_need)
            {
                Activity.getImage(this._data.items_need[i], bg.width / 2 - 50, bg.height - 90 - 55 * index, bg);
                index++;
            }

            var btn_ok = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function() {
                layer.removeFromParent();
                layer = null;
                this.onGet();
            }, this);
            btn_ok.setPosition(bg.width / 2 + 100, 50);
            NumUnit.initLabelYellow(btn_ok.width / 2, btn_ok.height / 2, btn_ok, 28, LANSTR.activity_exchange);

            var btn_canel = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function() {
                layer.removeFromParent();
                layer = null;
            }, this);
            btn_canel.setPosition(bg.width / 2 - 100, 50);
            NumUnit.initLabelYellow(btn_canel.width / 2, btn_canel.height / 2, btn_canel, 28, LANSTR.Confirm_cancel);

            var menu = new cc.Menu(btn_ok, btn_canel);
            menu.setPosition(0, 0);
            bg.addChild(menu, 1);
        } else
        {
            this.onGet();
        }
    },

    onGet: function() {
        // 领奖
        EventDispatcher.shared().addListener(SVRCMD.ReceivedEventAward, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ReceivedEventAward);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var title = LANSTR.ActivityView_reward + "\n" + LANSTR.activity_id_text + this._data.id;
            var need_name = "";
            if (this._data.types == ActiveView.TYPE_ITEM_EXCHANGE)
            {
                for (var i = 0; i < this._data.items_need.length; i++)
                {
                    if (i > 0)
                        need_name += ", ";
                    need_name += Activity.getItemName(this._data.items_need[i]);
                }
            }
            var layer = new ExchangeRewardView(this._data.items, title, need_name);
            this.addChild(layer, 20);

            // 刷新
            EventDispatcher.shared().addListener(SVRCMD.GetAllEventsProcess, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetAllEventsProcess);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }

                var list = data.data["process_list"];
                var process = {};
                for (var m = 0; m < list.length; m++)
                {
                    var event_id = list[m]["event_id"];
                    if (!process[event_id])
                        process[event_id] = [];
                    process[event_id].push(list[m]);
                }

                for (var i in this._activitys)
                {
                    for (var j = 0; j < this._activitys[i].length; j++)
                    {
                        var id = this._activitys[i][j].id;
                        var pross = process[id];
                        if (!pross)
                            continue;

                        for (var k = 0; k < pross.length; k++)
                        {
                            if (pross[k]["player_id"] == gamePlayer.id)
                            {
                                this._activitys[i][j].has_received = pross[k]["has_received"];
                            }

                            if (this._activitys[i][j].is_global == 1)
                            {
                                if (pross[k].player_id == 0)
                                {
                                    this._activitys[i][j].process = pross[k]["process"];
                                }
                            } else
                            {
                                this._activitys[i][j].process = pross[k]["process"];
                            }
                        }
                    }
                }

                var selIndex = -1;
                for (var n in this._activitys)
                {
                    for (var u in this._activitys[n])
                    {
                        if (this._activitys[n][u].types == this._data.types && this._activitys[n][u].kind == this._data.kind)
                        {
                            selIndex = n;
                            break;
                        }
                    }
                    if (selIndex >= 0)
                        break;
                }
                this.initScroll();

                var selBtn = null;
                if (selIndex >= 0)
                    selBtn = this._findBtnByTag(selIndex);

                if (selBtn)
                    this.onSelect(selBtn, this._data.id);
                else
                    this.onSelect(0);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.GetAllEventsProcess, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ReceivedEventAward, [this._data.types, this._data.id]);
    },

    onExit: function() {
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkActivity);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

ActiveView.TYPE_TOTAL_RECHARG = 1;      // 充值达到一定额度
ActiveView.TYPE_DAY_RECHARG = 2;        // 连续三天充值满六元
ActiveView.TYPE_TIMES_RECHARG = 3;      // 连续充值三次超过6元
ActiveView.TYPE_TOTAL_TIMES_RECHARG = 4;// 累计n天充值满m元
ActiveView.TYPE_STONE_COST = 5;         // 累计消耗钻石数量满m元
ActiveView.TYPE_GOLD_COST = 6;          // 累计消耗金币数量满m
ActiveView.TYPE_LOGIN_DAYS = 7;         // 累计登陆天数 n级以上累计m天
ActiveView.TYPE_BOX_TEN = 8;            // 累计钻石十连抽 m 次
ActiveView.TYPE_BOX_HUN = 9;            // 累计魂匣抽xx次
ActiveView.TYPE_ITEM_COST = 10;         // 消耗xx道具xx个
ActiveView.TYPE_ITEM_GET = 11;          // 获得xx道具xx个
ActiveView.TYPE_PK_TIMES = 12;          // 在竞技场战斗xx次
ActiveView.TYPE_VIP_REWARD = 13;        // VIP xx 可领取奖励
ActiveView.TYPE_RECHARGE_N_TIMES = 14;  // 连续充值n次满m元
ActiveView.TYPE_ITEM_EXCHANGE = 15;     // 兑换活动
ActiveView.TYPE_BUY_SP = 16;            // 买体力
ActiveView.TYPE_BUY_GOLD = 17;          // 买金币
ActiveView.TYPE_DARK_ARENA_COUNT = 18;  // 影竞技场战斗次数
ActiveView.TYPE_LUCKY_COUNT = 19;       // 抽取转盘次数
ActiveView.TYPE_PLUNDER_COUNT = 20;     // 掠夺次数
ActiveView.TYPE_SCHOOL_COUNT = 21;      // 忍者学院次数

ActiveView.TYPE_ONLY_SHOW = 100;        // 仅是显示活动
ActiveView.TYPE_ZUAN_PAN = 101;         // 转盘活动
ActiveView.TYPE_ZUAN_TREE = 102;         // 摇树活动
