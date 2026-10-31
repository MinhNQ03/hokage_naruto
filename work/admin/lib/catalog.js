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

module.exports = { LEVEL_MAX, VIP_MAX, SP_MAX, nameOfItem, nameOfHero };
