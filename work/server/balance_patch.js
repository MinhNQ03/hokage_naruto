'use strict';
// T158 — vá cân bằng dùng chung (nguồn duy nhất: work/server/balance_patch.json).
//
// VÌ SAO: ConfigData.json KHÔNG đi qua cập nhật nóng (chỉ src/ đi được) nên không thể sửa số cân bằng
// bằng cách sửa config. Tệp vá này được áp NGAY SAU khi nạp config ở cả hai phía:
//   · client: `Config.initData` (work/client/src/mainCtrl/Config.js) — đi cập nhật nóng src/;
//   · server: `work/server/state.js` (CONFIG dùng cho lực chiến hero_snapshot) và engine trận
//     (work/server/battle/vendor/src/mainCtrl/Config.js — bản vendor của đúng file client, engine_node
//     nạp rồi gọi Config.initData nên tự có vá, KHÔNG áp thêm lần 2).
//
// LUẬT DỮ LIỆU:
//   · patch.skill[id] = GHI ĐÈ trường của hàng bảng `skill` có id đó;
//   · patch.hero_quality_mul[hero_id] = NHÂN trường của MỌI hàng `hero_quality` có hero_id đó.
// Id không có trong config ⇒ bỏ qua + cảnh báo 1 dòng (không ném lỗi: game phải chạy như cũ).
//
// Hàm `applyBalancePatch` dưới đây PHẢI giống hệt bản chép trong Config.js (ES5, chạy được trên iOS cũ).
// Sửa hàm thì sửa cả hai nơi; khối JSON giữa 2 dấu BALANCE_PATCH_* do `node work/tools/balance/sync_patch.js`
// ghi tự động, đừng sửa tay.
function applyBalancePatch(alldata, patch) {
    if (!alldata || !patch || typeof patch !== "object") return alldata;
    var skipped = [];
    var i, k, id, row, rows, byId, over, mul, seen, add;
    // skill: ghi đè trường của hàng có id tương ứng.
    if (patch.skill) {
        rows = alldata.skill || [];
        byId = {};
        for (i = 0; i < rows.length; i++) byId[String(rows[i].id)] = rows[i];
        for (id in patch.skill) {
            if (!Object.prototype.hasOwnProperty.call(patch.skill, id)) continue;
            row = byId[String(id)];
            if (!row) { skipped.push("skill " + id); continue; }
            over = patch.skill[id];
            if (!over || typeof over !== "object") continue;
            for (k in over) {
                if (Object.prototype.hasOwnProperty.call(over, k)) row[k] = over[k];
            }
        }
    }
    // hero_quality: nhân trường của MỌI hàng cùng hero_id (mọi bậc phẩm).
    if (patch.hero_quality_mul) {
        rows = alldata.hero_quality || [];
        seen = {};
        for (i = 0; i < rows.length; i++) {
            row = rows[i];
            id = String(row.hero_id);
            mul = patch.hero_quality_mul[id];
            if (!mul || typeof mul !== "object") continue;
            seen[id] = true;
            for (k in mul) {
                // Làm tròn: UI (UpgradeView.js:341) hiện thẳng số; client và server tròn giống nhau.
                if (Object.prototype.hasOwnProperty.call(mul, k)) row[k] = Math.round(Number(row[k]) * mul[k]);
            }
        }
        for (id in patch.hero_quality_mul) {
            if (Object.prototype.hasOwnProperty.call(patch.hero_quality_mul, id) && !seen[id]) skipped.push("hero_quality " + id);
        }
    }
    // J239: khóa thật theo bảng; hero_quality/skill_effect có nhiều hàng cùng hero/skill.
    var keyFields, j, parts;
    function rowKey(value) {
        if (!value || typeof value !== "object") return null;
        parts = [];
        for (j = 0; j < keyFields.length; j++) {
            if (value[keyFields[j]] === undefined) return null;
            parts.push(String(value[keyFields[j]]));
        }
        return parts.join(":");
    }
    if (patch.rows_add) {
        for (k in patch.rows_add) {
            if (!Object.prototype.hasOwnProperty.call(patch.rows_add, k)) continue;
            keyFields = (patch.row_keys && patch.row_keys[k]) || ["id"];
            rows = alldata[k] || (alldata[k] = []);
            byId = {};
            for (i = 0; i < rows.length; i++) byId[rowKey(rows[i])] = true;
            add = patch.rows_add[k] || [];
            for (i = 0; i < add.length; i++) {
                row = add[i];
                id = rowKey(row);
                if (id === null) { skipped.push(k + " (thiếu khóa)"); continue; }
                if (byId[id]) { skipped.push(k + " " + id); continue; }
                byId[id] = true;
                rows.push(row);
            }
        }
    }
    // Ghi đè có khóa tường minh, chỉ các trường được nêu (J239: thêm vào danh sách tháp gốc).
    if (patch.rows_update) {
        for (k in patch.rows_update) {
            if (!Object.prototype.hasOwnProperty.call(patch.rows_update, k)) continue;
            keyFields = (patch.row_keys && patch.row_keys[k]) || ["id"];
            rows = alldata[k] || [];
            byId = {};
            for (i = 0; i < rows.length; i++) byId[rowKey(rows[i])] = rows[i];
            add = patch.rows_update[k] || [];
            for (i = 0; i < add.length; i++) {
                id = rowKey(add[i].key);
                row = byId[id];
                if (!row) { skipped.push(k + " " + id); continue; }
                over = add[i].values;
                for (var field in over) {
                    if (Object.prototype.hasOwnProperty.call(over, field)) row[field] = over[field];
                }
            }
        }
    }
    if (skipped.length && typeof console !== "undefined" && console.log) {
        console.log("[balance_patch] bỏ qua id không có trong config: " + skipped.join(", "));
    }
    return alldata;
}

module.exports = { apply: applyBalancePatch };
