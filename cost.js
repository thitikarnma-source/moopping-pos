(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./defaults.js'));
  else root.Cost = factory(root.Defaults);
})(typeof self !== 'undefined' ? self : this, function (Defaults) {
  // Defaults live in defaults.js (with sources).
  var DEFAULT_SETTINGS = JSON.parse(JSON.stringify(Defaults.SETTINGS));

  function num(v, d) { var n = Number(v); return isFinite(n) && v !== '' && v !== null && v !== undefined ? n : d; }
  function norm(s) {
    var o = {};
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) { o[k] = num(s && s[k], DEFAULT_SETTINGS[k]); });
    return o;
  }
  // Cost of one skewer, excluding stall wage.
  function costPerSkewer(s) {
    s = norm(s);
    return s.pork_per_kg / 1000 * s.skewer_g + s.nonpork_per_skewer + s.labour_skewering + s.labour_grilling;
  }
  // Stall wage amortised over the day's skewer count.
  function wageShare(s, daySkewers) {
    s = norm(s);
    return daySkewers > 0 ? s.stall_wage_per_day / daySkewers : 0;
  }
  // lines: Pricing.priceCart lines (kind, qty, line_total; optional item cost for kind other)
  function skewerCount(lines) {
    return lines.reduce(function (a, l) { return a + (l.kind === 'skewer' ? l.qty : 0); }, 0);
  }
  function saleCost(lines, s, daySkewers) {
    s = norm(s);
    var perSk = costPerSkewer(s) + wageShare(s, daySkewers);
    return lines.reduce(function (a, l) {
      if (l.kind === 'skewer') return a + l.qty * perSk;
      if (l.kind === 'rice') return a + l.qty * s.rice_cost_per_bag;
      return a + l.qty * num(l.cost, 0);
    }, 0);
  }
  function saleProfit(lines, s, daySkewers) {
    var rev = lines.reduce(function (a, l) { return a + l.line_total; }, 0);
    return rev - saleCost(lines, s, daySkewers);
  }
  // Profit per skewer of the skewer lines only (promo price per skewer counts, e.g. 20/3). null if none.
  function profitPerSkewer(lines, s, daySkewers) {
    var n = skewerCount(lines);
    if (!n) return null;
    var rev = lines.reduce(function (a, l) { return a + (l.kind === 'skewer' ? l.line_total : 0); }, 0);
    return rev / n - costPerSkewer(s) - wageShare(s, daySkewers);
  }
  function belowFloor(profit, s) { return profit !== null && profit < norm(s).profit_floor - 1e-9; }
  return { DEFAULT_SETTINGS: DEFAULT_SETTINGS, normalize: norm, costPerSkewer: costPerSkewer, wageShare: wageShare,
    skewerCount: skewerCount, saleCost: saleCost, saleProfit: saleProfit, profitPerSkewer: profitPerSkewer, belowFloor: belowFloor };
});
