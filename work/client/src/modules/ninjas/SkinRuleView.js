/**
 * J269e — popup "Quy tắc Skin" (nút "?" trong SkinView).
 *
 * KHUNG DÙNG LẠI đúng popup luật có sẵn của game, không dựng kiểu mới: nền 9-slice NumUnit type 2,
 * dải tiêu đề text_di_red + 2 cánh explain_zs, nút X NumUnit.initBtnClose, chữ luật trong MỘT
 * ScrollView dọc — y hệt LostTowerRuleView.js:10-36 và SchoolRuleView.js:10-33.
 *
 * MỌI con số trong chữ luật đọc từ RuleVars qua RuleText.fmt (t181 = chữ luật theo cấu hình):
 * thiếu khoá thì RuleText.fmt để "?" chứ không viết số cứng.
 * Nguồn luật (không tự chế): work/server/skin_store.js — bonus()/themeBonus()/collection()/giveSkin();
 * work/server/handlers/zzz_skin.js — defaultSlotBonus()/SkinUnlock/SkinWear.
 * ES5 thuần (engine native).
 */
var SkinRuleView = BaseLayer.extend({
    // Thay {khoá} bằng số thật của RuleVars; chưa có vars ⇒ RuleText lo phần còn lại.
    fmt: function (str) {
        return (typeof RuleText !== "undefined" && RuleText.fmt) ? RuleText.fmt(str) : String(str);
    },
    value: function (key) {
        var v = (typeof RuleText !== "undefined" && RuleText.vars) ? RuleText.vars : null;
        return (v && v[key] !== undefined && v[key] !== null) ? v[key] : null;
    },
    // Bảng giá nâng cấp từng cấp: số cấp = skin_default_max, giá cấp i = skin_default_cost.<i>.
    costLine: function () {
        var max = Number(this.value("skin_default_max")) || 0;
        var out = [];
        for (var i = 1; i <= max; i++) out.push("cấp " + i + " = " + this.fmt("{skin_default_cost_" + i + "}") + " đá");
        return out.length ? out.join(", ") : "chưa xác định";
    },
    // Các mục luật (mỗi phần tử = 1 mục đánh số), đã thay số.
    ruleLines: function () {
        return [
            this.fmt("1. Skin Mặc định: ninja nào cũng có. Nâng cấp cấp 0 lên cấp {skin_default_max} bằng Đá Skin; "
                + "mỗi cấp +{skin_default_step_pct}% công chính (công vật lý hoặc công chakra, cái nào cao hơn của ninja) "
                + "và +{skin_default_step_pct}% HP."),
            "Bảng giá nâng cấp: " + this.costLine() + ".",
            "2. Chỉ số skin tính theo SỞ HỮU: có skin là được cộng, không phải đang dùng mới có. "
                + "Nút \"Dùng Skin\" chỉ đổi ngoại hình, không đổi chỉ số.",
            this.fmt("3. Skin mở khoá ở ô 2–5 có chủ đề riêng, cộng theo độ hiếm: Hiếm +{skin_rarity_pct_1}%, "
                + "Sử thi +{skin_rarity_pct_2}%, Huyền thoại +{skin_rarity_pct_3}% chỉ số của chủ đề — "
                + "Công: công chính · Thủ: thủ vật lý và thủ chakra · Sinh lực: HP · Chí mạng: điểm chí mạng. "
                + "Cộng dồn mọi skin ninja đó đã có."),
            this.fmt("4. Cách nhận: skin Hiếm mở bằng Đá Skin, giá {skin_unlock_cost} đá. Skin Sử thi và Huyền thoại "
                + "nhận từ phần thưởng chế độ hoặc sự kiện, không mở bằng đá."),
            this.fmt("5. Trùng skin ⇒ đổi thành Đá Skin: Hiếm {skin_dup_stone_1} đá, Sử thi {skin_dup_stone_2} đá, "
                + "Huyền thoại {skin_dup_stone_3} đá."),
            this.fmt("6. Điểm Sưu Tầm tính cho cả tài khoản: mỗi cấp Skin Mặc định +{skin_collect_points_default} điểm; "
                + "sở hữu Hiếm +{skin_collect_points_1}, Sử thi +{skin_collect_points_2}, Huyền thoại +{skin_collect_points_3} điểm. "
                + "Hạng: Đồng {skin_rank_1_score} điểm (+{skin_rank_1_pct}%), Bạc {skin_rank_2_score} (+{skin_rank_2_pct}%), "
                + "Vàng {skin_rank_3_score} (+{skin_rank_3_pct}%), Bạch Kim {skin_rank_4_score} (+{skin_rank_4_pct}%), "
                + "Kim Cương {skin_rank_5_score} (+{skin_rank_5_pct}%). Phần trăm của hạng cộng HP, công và chakra cho MỌI ninja."),
            this.fmt("7. Trần: tổng cộng dồn từ skin tối đa {skin_cap_pct}% mỗi chỉ số; chí mạng tối đa +{skin_cri_cap} điểm."),
            this.fmt("8. Nhận Đá Skin: đổi skin trùng ở mục 5, phần thưởng sự kiện hoặc quản trị phát. "
                + "Ô bán Đá Skin ở Shop Tranh Bá chỉ mở khi giá bán lớn hơn 0 (giá đang đặt: {skin_shop_price})."),
            "9. Skin chỉ có tác dụng khi hệ thống Skin đang bật; tắt thì không cộng chỉ số và không hiện nút Skin."
        ];
    },
    // Dựng lại chữ khi RuleVars trả số mới: mở popup sẽ hỏi lại RuleVars, reply về sau khi ctor đã
    // dựng chữ ⇒ phải thay lại, nhờ vậy chữ luật luôn theo cấu hình đang chạy (t181).
    applyVars: function () {
        if (!this._intro || this._closed) return;
        var lines = this._lines = this.ruleLines();
        this._body = lines.join("\n");
        this._intro.setString(this._body);
        this.fitScroll();
    },
    // Giãn khung cuộn vừa chữ mới (chữ ngắn thì giữ chiều cao tối thiểu của popup luật).
    fitScroll: function () {
        if (!this._scroll || !this._intro) return;
        var hei = this._intro.getContentSize().height + 50;
        if (hei < 420) hei = 420;
        this._scroll.setInnerContainerSize(cc.size(720, hei));
        this._intro.y = hei;
    },
    ctor: function () {
        this._super();
        // Hỏi lại RuleVars để chữ luật khớp cấu hình đang chạy (t181).
        if (typeof RuleText !== "undefined" && RuleText.refresh) RuleText.refresh(true);

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 800, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        var zs_left = NumUnit.initImage(title_floor.x - 220, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + 220, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 30, "Quy tắc Skin", cc.color.YELLOW);

        var lines = this._lines = this.ruleLines();
        var intro = this._intro = NumUnit.initLabel(0, 0, null, 22, lines.join("\n"), gameColor.orange, null, 720, 0, 0, 1);

        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setTouchEnabled(true);
        scrollView.setSize(cc.size(720, 420));
        scrollView.setPosition(bg.x - bg.width / 2 + 40, bg.y - bg.height / 2 + 10);
        this.addChild(scrollView, 2);
        scrollView.addChild(intro);
        this._scroll = scrollView;
        this._body = lines.join("\n");
        this.fitScroll();

        // Nghe reply RuleVars để thay số (BaseLayer.onExit tự removeListenerByDelgate khi đóng).
        var self = this;
        try {
            EventDispatcher.shared().addListener("RuleVars", function () { self.applyVars(); }, this);
        } catch (e) { cc.log("SkinRuleView.listen: " + e); }
    }
});
