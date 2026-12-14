(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Cost = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Defaults. Sources are in research.md.
  //  pork_per_kg 165      : research.md "pork loin ~165/kg" (estimate; owner sheet 2564 was 154)
  //  skewer_g 21.6        : owner cost sheet (462 skewers from 10 kg)
  //  nonpork_per_skewer 1.43 : research.md "non-spicy +20% inflation, ~1.43 without labour"
  //  labour_skewering/grilling 0.50 each : owner cost sheet
  //  profit_floor 1.50    : research.md / spec
  //  rice_cost_per_bag 4  : research.md "rice ~3-6 baht/box" midpoint
  //  stall_wage_per_day 0 : ค่าตัวอย่าง ต้องแก้ (0 = owner works the stall; research uses 400/day for hired staff)
  var DEFAULT_SETTINGS = {
    pork_per_kg: 165,
    skewer_g: 21.6,
    nonpork_per_skewer: 1.43,
    labour_skewering: 0.5,
    labour_grilling: 0.5,
    stall_wage_per_day: 0,
    rice_cost_per_bag: 4,
    profit_floor: 1.5,
    pork_trim_loss_pct: 0,      // ค่าตัวอย่าง: % หมูเสียตอนตัดแต่ง
    rice_bags_per_kg_dry: 17,   // spec: 16-18 ถุง/กก. ข้าวสาร
    expected_walkin_skewers_per_day: 0,
    expected_walkin_rice_per_day: 0,
    safety_margin_pct: 5
  };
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
