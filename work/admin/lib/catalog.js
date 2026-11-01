// Vietnamese names for heroes/items shown in the account detail (the DB stores ids only) and the
// hard caps used when an admin edits level/VIP. Read once from the game config — the same file the
// mock backend already uses — so no id or limit is invented here.
const path = require("path");
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const itemName = new Map();
for (const it of CONFIG.item) itemName.set(Number(it.id), it.name);
const heroName = new Map();
for (const h of CONFIG.hero) heroName.set(Number(h.id), h.name);

// Level cap = highest row in the level table (270); VIP cap = highest vip in vip_level (19).
let LEVEL_MAX = 1;
for (const r of CONFIG.level) LEVEL_MAX = Math.max(LEVEL_MAX, Number(r.level) || 0);
let VIP_MAX = 0;
for (const r of CONFIG.vip_level) VIP_MAX = Math.max(VIP_MAX, Number(r.vip) || 0);

// SP has no cap in the config (INIT_SP=60 is only the starting value); keep a generous ceiling so a
// typo cannot write a billion.
const SP_MAX = 99999;

function nameOfItem(id) {
  return itemName.get(Number(id)) || "Vật phẩm #" + id;
}

function nameOfHero(id) {
  return heroName.get(Number(id)) || "Tướng #" + id;
}

// ---------- pickers for the mail / gift code forms (id phải chọn từ danh sách, không gõ tay) ----------
// Each list is the real config table with the Vietnamese name the game shows, filtered by a search
// string, capped so a form never ships the whole config to the browser.
const itemRows = CONFIG.item.map((r) => ({ id: Number(r.id), name: r.name, item_type: Number(r.item_type), quality: Number(r.quality) }));
const equipRows = CONFIG.equip.map((r) => ({ id: Number(r.id), name: r.name, quality: Number(r.quality) }));
const toolRows = CONFIG.ninja_tool.map((r) => ({ id: Number(r.id), name: r.name, quality: Number(r.quality) }));

function pick(rows, q, limit) {
  const needle = String(q || "").trim().toLowerCase();
  const cap = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const hit = needle
    ? rows.filter((r) => r.name.toLowerCase().includes(needle) || String(r.id) === needle)
    : rows;
  return hit.slice(0, cap);
}

// Ninja chơi được (có trong bảng hero của config) — cho ô "Thêm ninja" ở trang Tài khoản.
const heroRows = CONFIG.hero.map((r) => ({ id: Number(r.id), name: r.name, quality: Number(r.quality) || 0 }));
const searchItems = (q, limit) => pick(itemRows, q, limit);
const searchEquips = (q, limit) => pick(equipRows, q, limit);
const searchTools = (q, limit) => pick(toolRows, q, limit);
// Tên để hiện lại phần thưởng đã lưu (mail đã gửi, giftcode đã tạo).
function nameOfEquip(id) {
  const r = equipRows.find((x) => x.id === Number(id));
  return r ? r.name : "Trang bị #" + id;
}
function nameOfTool(id) {
  const r = toolRows.find((x) => x.id === Number(id));
  return r ? r.name : "Bí kíp #" + id;
}

const searchHeroes = (q, limit) => pick(heroRows, q, limit);
// id có trong config không (GM chỉ chọn từ danh sách, nhưng API vẫn phải tự kiểm).
const ROWS_BY_KIND = { item: itemRows, equip: equipRows, tool: toolRows, hero: heroRows };
function findRef(kind, id) {
  const rows = ROWS_BY_KIND[kind];
  return rows ? rows.find((r) => r.id === Number(id)) || null : null;
}
function searchByKind(kind, q, limit) {
  const rows = ROWS_BY_KIND[kind];
  return rows ? pick(rows, q, limit) : [];
}

module.exports = {
  LEVEL_MAX, VIP_MAX, SP_MAX, nameOfItem, nameOfHero, nameOfEquip, nameOfTool,
  searchItems, searchEquips, searchTools, searchHeroes, findRef, searchByKind,
};
