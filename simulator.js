// Slice 12: cost-profit simulator (pure). Reuses Cost for the per-skewer formula.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cost.js'));
  else root.Simulator = factory(root.Cost);
})(typeof self !== 'undefined' ? self : this, function (Cost) {
  var DAYS_PER_MONTH = 26;
  function n(v, d) { var x = Number(v); return isFinite(x) && v !== '' && v !== null && v !== undefined ? x : d; }
  function r2(x) { return Math.round(x * 100) / 100; }

  // Initial simulator inputs from the cost settings (labour = skewering + grilling per skewer).
  function fromSettings(settings, sell, wholesale) {
    var s = Cost.normalize(settings);
    return { pork_per_kg: s.pork_per_kg, skewer_g: s.skewer_g, trim_pct: s.pork_trim_loss_pct, nonpork: s.nonpork_per_skewer,
      labour_per_skewer: r2(s.labour_skewering + s.labour_grilling), sell: n(sell, 7), wholesale: n(wholesale, 6.5),
      labour_day: 0, stall_wage_day: s.stall_wage_per_day, volume: 500, days: DAYS_PER_MONTH, floor: s.profit_floor };
  }
  // Settings patch for "use these values" (labour split evenly).
  function toSettings(inp) {
    return { pork_per_kg: n(inp.pork_per_kg, 0), skewer_g: n(inp.skewer_g, 0), pork_trim_loss_pct: n(inp.trim_pct, 0),
      nonpork_per_skewer: n(inp.nonpork, 0), labour_skewering: r2(n(inp.labour_per_skewer, 0) / 2),
      labour_grilling: r2(n(inp.labour_per_skewer, 0) / 2), stall_wage_per_day: n(inp.stall_wage_day, 0) };
  }
  // Variable cost per skewer (no daily fixed costs); trim loss raises effective pork price.
  function variableCost(inp) {
    var trim = Math.min(Math.max(n(inp.trim_pct, 0), 0), 99) / 100, lab = n(inp.labour_per_skewer, 0);
    return Cost.costPerSkewer({ pork_per_kg: n(inp.pork_per_kg, 0) / (1 - trim), skewer_g: n(inp.skewer_g, 0),
      nonpork_per_skewer: n(inp.nonpork, 0), labour_skewering: lab / 2, labour_grilling: lab / 2 });
  }
  function simulate(inp) {
    var vol = Math.max(0, n(inp.volume, 0)), days = n(inp.days, DAYS_PER_MONTH), floor = n(inp.floor, 1.5);
    var fixed = n(inp.stall_wage_day, 0) + n(inp.labour_day, 0), v = variableCost(inp);
    var share = Cost.wageShare({ stall_wage_per_day: fixed }, vol), cost = v + share;
    var sell = n(inp.sell, 0), ws = n(inp.wholesale, 0), profit = sell - cost, wsProfit = ws - cost;
    function be(price) { var m = price - v; return m > 0 ? Math.ceil(fixed / m - 1e-9) : null; }
    return { variable_cost: v, fixed_per_day: fixed, wage_share: share, cost_per_skewer: cost,
      profit_retail: profit, profit_wholesale: wsProfit, profit_day: profit * vol, profit_day_wholesale: wsProfit * vol,
      profit_month: profit * vol * days, profit_month_wholesale: wsProfit * vol * days,
      breakeven_retail: be(sell), breakeven_wholesale: be(ws),
      floor: floor, ok_retail: profit >= floor - 1e-9, ok_wholesale: wsProfit >= floor - 1e-9 };
  }
  // rows: pork price offsets, cols: sell prices -> profit per skewer (all else from inp, incl. daily-cost share).
  function sensitivity(inp, porkOffsets, sellPrices) {
    var offs = porkOffsets || [-20, -10, 0, 10, 20], prices = sellPrices || [6, 7, 8, 10];
    return { prices: prices, rows: offs.map(function (o) {
      var c = {}; Object.keys(inp).forEach(function (k) { c[k] = inp[k]; });
      c.pork_per_kg = n(inp.pork_per_kg, 0) + o;
      var cost = simulate(c).cost_per_skewer;
      return { pork_per_kg: c.pork_per_kg, offset: o, cost: cost, profits: prices.map(function (p) { return p - cost; }) };
    }) };
  }
  return { DAYS_PER_MONTH: DAYS_PER_MONTH, fromSettings: fromSettings, toSettings: toSettings, variableCost: variableCost,
    simulate: simulate, sensitivity: sensitivity };
});
