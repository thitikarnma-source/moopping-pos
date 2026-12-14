// Single source of menu/cost defaults (browser: window.Defaults, node: require).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Defaults = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var SKEWER = 7, PROMO_QTY = 3, PROMO_PRICE = 20, RICE = 10;

  // promo: null or {qty, price} = every `qty` units cost `price` in total.
  var MENU = [
    { id: 'skewer', name: 'หมูปิ้ง', unit_price: SKEWER, kind: 'skewer', active: true, promo: { qty: PROMO_QTY, price: PROMO_PRICE } },
    { id: 'rice', name: 'ข้าวเหนียว', unit_price: RICE, kind: 'rice', active: true, promo: null }
  ];

  // Sources are in research.md.
  //  pork_per_kg 165      : research.md "pork loin ~165/kg" (estimate; owner sheet 2564 was 154)
  //  skewer_g 21.6        : owner cost sheet (462 skewers from 10 kg)
  //  nonpork_per_skewer 1.43 : research.md "non-spicy +20% inflation, ~1.43 without labour"
  //  labour_skewering/grilling 0.50 each : owner cost sheet
  //  profit_floor 1.50    : research.md / spec
  //  rice_cost_per_bag 4  : research.md "rice ~3-6 baht/box" midpoint
  //  stall_wage_per_day 0 : ค่าตัวอย่าง ต้องแก้ (0 = owner works the stall; research uses 400/day for hired staff)
  var SETTINGS = {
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
  return { SKEWER: SKEWER, RICE: RICE, PROMO_QTY: PROMO_QTY, PROMO_PRICE: PROMO_PRICE, MENU: MENU, SETTINGS: SETTINGS };
});
