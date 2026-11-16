// J268 API contract: tools/reports/T268_skin_design.md §4.
const S = require('../state');
const K = require('../skin_store');
const { E } = require('../errors');
// index.js bọc params lạ thành MẢNG MỘT PHẦN TỬ [ {hero_id, skin_id} ] (index.js:452) ⇒ phải mở lớp đó.
function args(p) {
  const a = Array.isArray(p) ? p : [p];
  if (a.length === 1 && a[0] && typeof a[0] === 'object') return a[0];
  return { hero_id: a[0], skin_id: a[1] };
}
// Chỉ số ô Mặc định ở đúng một cấp (design §2.1: +0,3% HP và tấn công chính mỗi cấp).
function defaultSlotBonus(r, main) {
  const b = {}, n = r.lv * K.value('default_step_pct');
  for (const k of K.KEYS) b[k] = 0;
  b.hp = b[main] = n;
  return b;
}
function info(id) {
  const owner = S.getState(), r = K.record(owner, id), h = owner.heroes[id];
  const q = S.CONFIG.hero_quality.find(q => q.hero_id === id && q.quality === h.quality) || {};
  const main = Number(q.mp) > Number(q.atk) ? 'mp' : 'atk';
  return { enabled: !!K.value('enabled'), hero_id:id, wear:r.wear, default_lv:r.lv,
    default_max:Math.floor(K.value('default_max')), next_cost:r.lv < K.value('default_max') ? K.value('default_cost.' + (r.lv + 1)) : null,
    stone:Number(S.items[K.STONE_ID]) || 0, owned:r.owned,
    // Ô 1 = Skin Mặc định của MỌI ninja (design §2.1/§3), không nằm trong hero_skins.json.
    // Ô 2–5 = các dòng hero_skins.json của ninja; dòng chưa có ảnh (enabled:false) vẫn trả để client hiện
    // ổ khoá + "Sắp ra mắt" (design §3), nhưng KHÔNG mở/mặc được (SkinUnlock/SkinWear lọc `enabled`).
    slots:[{ skin_id:0, name:'Mặc định', rarity:0, theme:'', event:'', stars:0, star_max:0,
      bonus:defaultSlotBonus(r, main), owned:true, source_text:'', card:'', preview:'' }].concat(
      K.rows.filter(s => s.hero_id === id).map(s => ({ skin_id:s.skin_id, name:s.name,
      rarity:s.rarity, theme:s.theme, event:s.event || '', enabled:!!s.enabled,
      stars:r.stars[s.skin_id] || 0, star_max:K.starMax(),
      bonus:K.bonusOf(s, main, r.stars[s.skin_id] || 1), owned:r.owned.includes(s.skin_id),
      source_text:s.source_text, card:s.card, preview:s.preview }))),
    bonus:S.skinBonus(id, owner), collect:K.collection(owner) };
}
function validate(p, mutation) {
  if (mutation && !K.value('enabled')) return E.skinOff();
  if (!Number.isInteger(Number(p.hero_id)) || !S.heroes[Number(p.hero_id)]) return E.heroMissing();
  return null;
}
function spend(n) {
  if (!Number.isFinite(n) || n <= 0) return E.invalidMsg('Chi phí Skin chưa xác định');
  if ((Number(S.items[K.STONE_ID]) || 0) < n) return E.noItem('Đá Skin', n);
  S.addItem(K.STONE_ID, -n);
  return null;
}
module.exports = {
  SkinInfo(params) { const p=args(params), e=validate(p,false); return e || info(Number(p.hero_id)); },
  SkinUpgrade(params) {
    const p=args(params), e=validate(p,true); if(e) return e;
    const id=Number(p.hero_id), owner=S.getState(), r=K.record(owner,id);
    if (r.lv >= K.value('default_max')) return E.maxLevel();
    const err=spend(K.value('default_cost.' + (r.lv+1))); if(err) return err;
    r.lv++; K.save(owner,id,r); S.syncFriendship(owner); return info(id);
  },
  SkinUnlock(params) {
    const p=args(params), e=validate(p,true); if(e) return e;
    const id=Number(p.hero_id), sid=Number(p.skin_id), owner=S.getState(), r=K.record(owner,id);
    const skin=K.rows.find(s => s.enabled && s.hero_id===id && s.skin_id===sid);
    if (!skin) return E.itemMissing('Skin');
    // J268d: rarity 4 (Giới hạn) KHÔNG bán bằng Đá Skin — chỉ nhận qua sự kiện (skin_store.giveSkin).
    if (skin.rarity === 4) return E.invalidMsg('Skin Giới hạn chỉ nhận trong sự kiện' + (skin.event ? ' ' + skin.event : ''));
    if (skin.rarity !== 1) return E.invalidMsg('Skin này nhận từ phần thưởng chế độ hoặc sự kiện');
    if (r.owned.includes(sid)) return E.invalidMsg('Bạn đã sở hữu Skin này');
    const err=spend(K.value('unlock_cost')); if(err) return err;
    r.owned.push(sid); r.stars[sid] = 1; K.save(owner,id,r); S.syncFriendship(owner); return info(id);
  },
  SkinWear(params) {
    const p=args(params), e=validate(p,true); if(e) return e;
    const id=Number(p.hero_id), sid=Number(p.skin_id), owner=S.getState(), r=K.record(owner,id);
    if (!Number.isInteger(sid) || (sid!==0 && (!r.owned.includes(sid) || !K.rows.some(s=>s.enabled && s.hero_id===id && s.skin_id===sid)))) return E.itemMissing('Skin');
    r.wear=sid; K.save(owner,id,r); S.syncFriendship(owner); return info(id);
  },
};
