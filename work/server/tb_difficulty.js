'use strict';
// J234b — user-confirmed 15/11: one pure formula for live expedition and simulation.
const DEFAULTS = Object.freeze({
  depth_n: 12, depth_pmode: 0,
  q_over_max: 2, lv_over_max: 10,
  d4_depth_ratio_start: 0.1, d4_depth_ratio_end: 0.2,
  d5_depth_ratio_start: 0.15, d5_depth_ratio_end: 0.3,
  mul_max: 24, k_min: 0.7, k_max: 3, k_up: 0.08, k_down: 0.08,
});
const value = (cfg, key) => cfg && Number.isFinite(Number(cfg[key])) ? Number(cfg[key]) : DEFAULTS[key];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function depthPower(powers, n = DEFAULTS.depth_n) {
  return powers.map(Number).filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => b - a).slice(0, Math.max(1, Math.floor(Number(n) || DEFAULTS.depth_n)))
    .reduce((sum, p) => sum + p, 0);
}
function newTarget(d, wave, depth, k = 1, cfg = {}) {
  if (Number(d) !== 4 && Number(d) !== 5) return 0;
  const t = (clamp(Number(wave) || 1, 1, 15) - 1) / 14;
  const a = value(cfg, 'd' + d + '_depth_ratio_start');
  const b = value(cfg, 'd' + d + '_depth_ratio_end');
  return depth * (a + (b - a) * t) * clamp(Number(k) || 1, value(cfg, 'k_min'), value(cfg, 'k_max'));
}
function targetFor(d, wave, depth, legacy, k = 1, cfg = {}) {
  if (Number(d) !== 4 && Number(d) !== 5) return legacy;
  return Math.max(legacy, newTarget(d, wave, depth, k, cfg));
}
function mulFor(target, ceiling, cfg = {}) {
  if (!(ceiling > 0 && target > ceiling)) return 1;
  return Math.min(Math.max(1, value(cfg, 'mul_max')), Math.max(1, Math.round(target / ceiling * 100) / 100));
}
function nextK(d, k, run, cfg = {}) {
  const lo = value(cfg, 'k_min'), hi = value(cfg, 'k_max');
  k = clamp(Number(k) || 1, lo, hi);
  if (!run || !(Number(run.fights) > 0)) return k;
  const won = Number(run.maxWin) || 0;
  let change = 0;
  if (Number(d) === 5) change = won >= 13 ? 1 : won <= 9 ? -1 : 0;
  if (Number(d) === 4) change = won < 15 ? -1 : !(Number(run.losses) > 0) ? 1 : 0;
  return clamp(k * (change > 0 ? 1 + value(cfg, 'k_up') : change < 0 ? 1 - value(cfg, 'k_down') : 1), lo, hi);
}
module.exports = { DEFAULTS, depthPower, newTarget, targetFor, mulFor, nextK };
