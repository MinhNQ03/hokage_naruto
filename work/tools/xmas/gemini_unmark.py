#!/usr/bin/env python3
"""J425d: gỡ dấu ✦ Gemini (sao 4 cánh trắng mờ, alpha ≤ ~0.3, góc dưới phải) bằng ĐẢO PHÉP TRỘN: P = a·255 + (1−a)·C
⇒ C = (P − a·255)/(1−a). Mẫu alpha đo một lần trên nền hồng phẳng (tree_fx.png: a = (G − G_nền)/(255 − G_nền)),
rồi dò vị trí trong từng ảnh bằng tương quan quanh góc. Dùng làm thư viện: from gemini_unmark import unmark."""
import numpy as np
from PIL import Image
_T = None
def template(src):
    global _T
    if _T is not None: return _T
    a = np.asarray(Image.open(src).convert('RGB')).astype(float); h, w, _ = a.shape
    r = a[h - 200:, w - 200:, 1]; bg = np.median(r)
    al = np.clip((r - bg) / (255 - bg), 0, 1)
    al = np.where(np.abs(np.diff(r, axis=1, prepend=r[:, :1])) > 60, 0, al)   # bỏ nét viền ô cyan nếu lọt vào
    # tâm sao = điểm sáng nhất sau làm mờ 9×9 ⇒ cắt 72×72 quanh tâm (sao ~50 px)
    k = np.ones(9) / 9; sm = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 0, al)
    sm = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 1, sm)
    cy, cx = np.unravel_index(np.argmax(sm), sm.shape)
    al = al[cy - 36:cy + 36, cx - 36:cx + 36].copy()
    al[al < 0.035] = 0
    _T = al
    return _T
def _fit(lum, T, cx, cy, search):
    th, tw = T.shape; best = None; Tm = T - T.mean()
    for y in range(cy - search, cy + search + 1):
        for x in range(cx - search, cx + search + 1):
            p = lum[y - th // 2:y - th // 2 + th, x - tw // 2:x - tw // 2 + tw]
            if p.shape != T.shape: continue
            v = ((p - p.mean()) * Tm).sum() / (p.std() + 8)   # chuẩn hoá: cạnh vật thể tương phản cao không thắng sao mờ
            if best is None or v > best[0]: best = (v, x, y)
    return best
def unmark(im, src, search=8, log=None):
    """Dấu Gemini cố định ~ (w−121, h−118) tính từ góc dưới phải (đo 28/11 trên 6 ảnh) ⇒ chỉ dò ±search px (cỡ cố định)."""
    T0 = template(src)
    a = np.asarray(im.convert('RGB')).astype(float); h, w, _ = a.shape
    lum = a.min(2); best = None
    for sc in (1.0,):   # dấu cùng cỡ ở mọi ảnh 1200–1536 px (thử 0.9–1.1 ⇒ chọn nhầm 1.1, để viền tối)
        n = int(round(T0.shape[0] * sc)) // 2 * 2
        T = np.asarray(Image.fromarray((T0 * 1000).astype('float32'), 'F').resize((n, n), Image.BILINEAR)) / 1000
        r = _fit(lum, T, w - 121, h - 118, search)
        if r and (best is None or r[0] > best[0]): best = r + (T,)
    v, x, y, T = best; th, tw = T.shape; bx, by = x - tw // 2, y - th // 2
    if v < 60:   # ảnh không có dấu (water_ui/ornaments điểm 1–3; ảnh có dấu ≥ 196) ⇒ không đụng
        if log: log('không thấy ✦ (điểm %.1f) — bỏ qua' % v)
        return im.convert('RGB'), (bx, by, 0, 0)
    reg = a[by:by + th, bx:bx + tw]; A = T[..., None]
    a[by:by + th, bx:bx + tw] = np.clip((reg - A * 255) / (1 - A), 0, 255)
    if log: log('✦ gỡ tâm (%d,%d) cỡ %d điểm=%.1f' % (x, y, tw, v))
    return Image.fromarray(a.round().astype('uint8'), 'RGB'), (bx, by, tw, th)
