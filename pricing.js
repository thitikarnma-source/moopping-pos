(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Pricing = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var SKEWER = 7, PROMO_QTY = 3, PROMO_PRICE = 20, RICE = 10;

  // Menu is data (Slice 4). promo: null or {qty, price} = every `qty` units cost `price` in total.
  var DEFAULT_MENU = [
    { id: 'skewer', name: 'หมูปิ้ง', unit_price: SKEWER, kind: 'skewer', active: true, promo: { qty: PROMO_QTY, price: PROMO_PRICE } },
    { id: 'rice', name: 'ข้าวเหนียว', unit_price: RICE, kind: 'rice', active: true, promo: null }
  ];

  function itemTotal(item, n) {
    n = n || 0;
    var p = item.promo;
    if (p && p.qty > 0 && p.price >= 0) return Math.floor(n / p.qty) * p.price + (n % p.qty) * item.unit_price;
    return n * item.unit_price;
  }
  // qtys: { itemId: qty } -> { lines:[{id,name,kind,qty,unit_price,line_total}], total }
  function priceCart(menu, qtys) {
    var lines = [], total = 0;
    (menu || []).forEach(function (it) {
      var q = (qtys && qtys[it.id]) || 0;
      if (!q) return;
      var lt = itemTotal(it, q);
      total += lt;
      lines.push({ id: it.id, name: it.name, kind: it.kind, cost: it.cost || 0, qty: q, unit_price: it.unit_price, line_total: lt });
    });
    return { lines: lines, total: total };
  }

  // Legacy helpers (hard-coded default menu), kept so old results stay identical.
  function skewerTotal(n) { return itemTotal(DEFAULT_MENU[0], n); }
  function riceTotal(n) { return itemTotal(DEFAULT_MENU[1], n); }
  function total(skewers, rice) { return skewerTotal(skewers || 0) + riceTotal(rice || 0); }
  function change(total, received) { return received - total; }
  return { SKEWER: SKEWER, RICE: RICE, DEFAULT_MENU: DEFAULT_MENU, itemTotal: itemTotal, priceCart: priceCart,
    skewerTotal: skewerTotal, riceTotal: riceTotal, total: total, change: change };
});
