/**
 * J269f — popup "Quy tắc Skin" (nút "?" trong SkinView), VIẾT LẠI theo luật MỚI (server J268d:
 * skin có chỉ số riêng theo độ hiềm + sao skin). Chia MỤC có tiêu đề để đọc, không còn một khối
 * chữ dày như T269_17.
 *
 * KHUNG DÙNG LẠI đúng popup luật có sẵn của game (LostTowerRuleView.js:10-36, SchoolRuleView.js:10-33):
 * nền 9-slice NumUnit type 2, dải tiêu đề text_di_red + 2 cánh explain_zs, nút X NumUnit.initBtnClose,
 * chữ luật trong MỘT ScrollView dọc.
 *
 * NGẮT DÒNG THEO TỪ: đo bề rộng từng từ bằng LabelTTF rồi tự cắt dòng (wrap()), không để label tự
 * ngắt giữa từ (lỗi "đ á", "Th ủ" của T269_17). Mỗi dòng vì thế luôn ngắn hơn WRAP.
 *
 * MỌI con số đọc từ RuleVars (t181). Khoá nào chưa có (client này chạy với server chưa gộp J268d)
 * thì ghi "chưa xác định" — KHÔNG in "?" và KHÔNG bịa số.
 * Nguồn luật: work/server/skin_store.js (bonus/starMul/starMax/giveSkin/collection),
 * work/server/handlers/zzz_skin.js (SkinUnlock/SkinWear), work/server/tunables.js (skin.budget.*,
 * skin.star_pct, skin.dup_stone.*), work/server/rule_vars.js (skin_* đẩy lên client).
 * ES5 thuần (engine native).
 */
var SkinRuleView = BaseLayer.extend({
    WRAP: 700,          // bề rộng vùng chữ của ScrollView (720) trừ lề
    SIZE_TITLE: 24,     // cỡ chữ tiêu đề mục
    SIZE_BODY: 21,      // cỡ chữ thân mục
    LINE_TITLE: 32,
    LINE_BODY: 28,
    GAP_TITLE: 6,
    GAP_PARA: 8,
    GAP_SECTION: 14,

    vars: function () {
        return (typeof RuleText !== "undefined" && RuleText.vars) ? RuleText.vars : null;
    },
    value: function (key) {
        var v = this.vars();
        return (v && v[key] !== undefined && v[key] !== null) ? v[key] : null;
    },
    // Thay {khoá} bằng số của RuleVars; thiếu khoá ⇒ "chưa xác định" (không in "?").
    fill: function (str) {
        var self = this;
        return String(str).replace(/\{([a-z0-9_]+)\}/g, function (m, k) {
            var v = self.value(k);
            return (v === null) ? "chưa xác định" : String(v);
        });
    },
    // Bảng giá nâng cấp từng cấp: số cấp = skin_default_max, giá cấp i = skin_default_cost.<i>.
    costLine: function () {
        var max = Number(this.value("skin_default_max")) || 0;
        var out = [];
        for (var i = 1; i <= max; i++) out.push("cấp " + i + " = " + this.fill("{skin_default_cost_" + i + "}") + " đá");
        return out.length ? out.join(", ") : "chưa xác định";
    },
    // Các MỤC của luật mới. Mỗi mục: {title, paras[]}.
    sections: function () {
        return [
            { title: "Skin Mặc định", paras: [
                this.fill("Ninja nào cũng có ô 1. Nâng cấp cấp 0 lên cấp {skin_default_max} bằng Đá Skin; mỗi cấp "
                    + "+{skin_default_step_pct}% công chính (công vật lý hoặc công chakra, cái nào cao hơn của ninja) "
                    + "và +{skin_default_step_pct}% HP."),
                "Bảng giá nâng cấp: " + this.costLine() + ".",
                "Chỉ số skin tính theo SỞ HỮU: có skin là được cộng, không phải đang dùng mới có. Nút \"Dùng Skin\" "
                    + "chỉ đổi ngoại hình, không đổi chỉ số."
            ] },
            { title: "Skin mở khoá & độ hiềm (bảng ngân sách)", paras: [
                this.fill("Ô 2–5 là skin mở khoá, mỗi skin một chủ đề: Công (công chính) · Thủ (thủ vật lý và thủ chakra) "
                    + "· Sinh lực (HP) · Chí mạng (điểm chí mạng). Ngân sách là TỔNG phần trăm chỉ số của skin đó, "
                    + "cộng dồn mọi skin ninja đó đã có."),
                this.fill("Hiếm: ngân sách {skin_budget_1_min}–{skin_budget_1_max}%, mở bằng Đá Skin, giá {skin_unlock_cost} đá."),
                this.fill("Sử thi: ngân sách {skin_budget_2_min}–{skin_budget_2_max}%, nhận từ phần thưởng chế độ hoặc sự kiện, không mở bằng đá."),
                this.fill("Huyền thoại: ngân sách {skin_budget_3_min}–{skin_budget_3_max}%, nhận từ phần thưởng chế độ hoặc sự kiện."),
                this.fill("Giới hạn: ngân sách {skin_budget_4_min}–{skin_budget_4_max}%, chỉ có trong sự kiện — thẻ có nhãn tên sự kiện."),
                "Màu khung thẻ theo độ hiềm: Hiếm xanh lam · Sử thi tím · Huyền thoại cam · Giới hạn đỏ-vàng có lấp lánh."
            ] },
            { title: "Sao skin", paras: [
                this.fill("Mỗi skin mở khoá có tối đa {skin_star_max} sao; mở skin lần đầu được 1 sao. Hàng sao trên thẻ "
                    + "hiện sao đã có, sao rỗng là sao chưa có."),
                this.fill("Mỗi sao cộng thêm {skin_star_pct}% chỉ số của RIÊNG skin đó. Bảng mô tả ghi dòng \"Sao kế tiếp: "
                    + "+{skin_star_pct}%\" kèm chỉ số tăng thêm của từng chỉ số."),
                this.fill("Trùng skin khi chưa đủ {skin_star_max} sao thì lên 1 sao; đã đủ {skin_star_max} sao thì đổi thành "
                    + "Đá Skin: Hiếm {skin_dup_stone_1} đá, Sử thi {skin_dup_stone_2} đá, Huyền thoại {skin_dup_stone_3} đá, "
                    + "Giới hạn {skin_dup_stone_4} đá.")
            ] },
            { title: "Điểm Sưu Tầm", paras: [
                this.fill("Điểm tính cho cả tài khoản: mỗi cấp Skin Mặc định +{skin_collect_points_default} điểm; sở hữu "
                    + "Hiếm +{skin_collect_points_1}, Sử thi +{skin_collect_points_2}, Huyền thoại +{skin_collect_points_3}, "
                    + "Giới hạn +{skin_collect_points_4} điểm; mỗi sao +{skin_collect_points_star} điểm."),
                this.fill("Hạng: Đồng {skin_rank_1_score} điểm (+{skin_rank_1_pct}%), Bạc {skin_rank_2_score} (+{skin_rank_2_pct}%), "
                    + "Vàng {skin_rank_3_score} (+{skin_rank_3_pct}%), Bạch Kim {skin_rank_4_score} (+{skin_rank_4_pct}%), "
                    + "Kim Cương {skin_rank_5_score} (+{skin_rank_5_pct}%). Phần trăm của hạng cộng HP, công và chakra cho MỌI ninja.")
            ] },
            { title: "Trần", paras: [
                this.fill("Tổng cộng dồn từ mọi lớp skin tối đa {skin_cap_pct}% mỗi chỉ số; chí mạng tối đa +{skin_cri_cap} điểm.")
            ] },
            { title: "Nhận Đá Skin", paras: [
                "Đá Skin có từ: đổi skin trùng (mục Sao skin), phần thưởng sự kiện hoặc quản trị phát.",
                this.fill("Ô bán Đá Skin ở Shop Tranh Bá chỉ mở khi giá bán lớn hơn 0 (giá đang đặt: {skin_shop_price})."),
                "Skin chỉ có tác dụng khi hệ thống Skin đang bật; tắt thì không cộng chỉ số và không hiện nút Skin."
            ] }
        ];
    },
    // Đo bề rộng chữ thật của 1 chuỗi (dùng 1 label dò, tạo lại khi đổi cỡ chữ).
    measure: function (str, size) {
        if (!this._probe || this._probeSize !== size) {
            this._probe = cc.LabelTTF.create("", font.font_name, size);
            this._probe.setDimensions(cc.size(0, 0));
            this._probeSize = size;
        }
        this._probe.setString(str);
        return this._probe.getContentSize().width;
    },
    // Ngắt dòng theo TỪ: chỉ cắt ở khoảng trắng, không bao giờ cắt giữa từ.
    wrap: function (text, size) {
        var words = String(text).split(/\s+/), out = [], line = "";
        for (var i = 0; i < words.length; i++) {
            var w = words[i];
            if (!w) continue;
            var test = line ? line + " " + w : w;
            if (line && this.measure(test, size) > this.WRAP) { out.push(line); line = w; }
            else line = test;
        }
        if (line) out.push(line);
        return out;
    },
    // Chữ gắn THẲNG vào ScrollView (như LostTowerRuleView): node trung gian cỡ 0 bị ScrollView loại khỏi vẽ ⇒ popup trống.
    makeLabel: function (text, size, color, top) {
        var label = NumUnit.initLabel(0, 0, null, size, text, color, null, this.WRAP + 20, 0, 0, 1);
        label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);
        this._scroll.addChild(label);
        label._top = top;
        this._labels.push(label);
        return label;
    },
    // Dựng lại toàn bộ chữ theo số mới của RuleVars (mở popup hỏi lại; reply về sau thì dựng lại).
    render: function () {
        if (!this._scroll || this._closed) return;
        if (this._labels) for (var r = 0; r < this._labels.length; r++) this._labels[r].removeFromParent(true);
        this._labels = [];
        var top = 0, lines = [], layout = [], maxW = 0;
        var secs = this.sections();
        for (var s = 0; s < secs.length; s++) {
            var sec = secs[s], tl = this.wrap(sec.title, this.SIZE_TITLE), t;
            for (t = 0; t < tl.length; t++) {
                this.makeLabel(tl[t], this.SIZE_TITLE, gameColor.gold, top);
                lines.push(tl[t]);
                maxW = Math.max(maxW, this.measure(tl[t], this.SIZE_TITLE));
                top += this.LINE_TITLE;
            }
            top += this.GAP_TITLE;
            var paraLines = [];
            for (var p = 0; p < sec.paras.length; p++) {
                var raw = String(sec.paras[p]).replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
                var wl = this.wrap(raw, this.SIZE_BODY), k;
                for (k = 0; k < wl.length; k++) {
                    this.makeLabel(wl[k], this.SIZE_BODY, gameColor.orange, top);
                    lines.push(wl[k]);
                    maxW = Math.max(maxW, this.measure(wl[k], this.SIZE_BODY));
                    top += this.LINE_BODY;
                }
                paraLines.push({ raw: raw, lines: wl });
                top += this.GAP_PARA;
            }
            layout.push({ title: sec.title, paras: paraLines });
            top += this.GAP_SECTION;
        }
        this._lines = lines;
        this._layout = layout;
        this._body = lines.join("\n");
        this._wrapWidth = this.WRAP;
        this._maxLineWidth = Math.round(maxW * 10) / 10;
        var hei = top + 30;
        if (hei < 420) hei = 420;
        this._totalHeight = hei;
        this._scroll.setInnerContainerSize(cc.size(this.WRAP, hei));
        for (var q = 0; q < this._labels.length; q++) this._labels[q].y = hei - this._labels[q]._top;
        if (this._scroll.jumpToTop) this._scroll.jumpToTop();
    },
    applyVars: function () { this.render(); },
    ctor: function () {
        this._super();
        this._closed = false;
        // Hỏi lại RuleVars để chữ luật khớp cấu hình đang chạy (t181).
        if (typeof RuleText !== "undefined" && RuleText.refresh) RuleText.refresh(true);

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 800, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        var zs_left = NumUnit.initImage(title_floor.x - 220, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + 220, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 30, "Quy tắc Skin", cc.color.YELLOW);

        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setTouchEnabled(true);
        scrollView.setSize(cc.size(720, 420));
        scrollView.setPosition(bg.x - bg.width / 2 + 40, bg.y - bg.height / 2 + 10);
        this.addChild(scrollView, 2);
        this._scroll = scrollView;
        this.render();

        // Nghe reply RuleVars để thay số (BaseLayer.onExit tự removeListenerByDelegate khi đóng).
        var self = this;
        try {
            EventDispatcher.shared().addListener("RuleVars", function () { self.applyVars(); }, this);
        } catch (e) { cc.log("SkinRuleView.listen: " + e); }
    },
    onExit: function () {
        this._closed = true;
        this._probe = null;
        this._super();
    }
});
