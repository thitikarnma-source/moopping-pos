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
  // baht saved by the promo vs. paying unit price for every unit (0 if no promo applies)
  function promoSaving(item, n) {
    n = n || 0;
    var pr = item && item.promo;
    if (!pr || !(pr.qty > 0) || n < pr.qty) return 0;
    return Math.max(0, n * item.unit_price - itemTotal(item, n));
  }
  // cash keypad: str is the received amount typed so far; key is '0'-'9', '00' or 'back'
  function keypad(str, key) {
    str = String(str || '');
    if (key === 'back') return str.slice(0, -1);
    if (!/^(\d|00)$/.test(String(key))) return str;
    if (str === '' && /^0+$/.test(key)) return '';
    return (str + key).slice(0, 7);
  }
  // -> { ok, change, short } for the cash sheet
  function cashState(total, received) {
    received = Math.max(0, Math.floor(Number(received)) || 0);
    return { ok: received >= total, change: Math.max(0, received - total), short: Math.max(0, total - received) };
  }
  // per-date tally of {n, sum}: add one sale
  function dayAdd(tally, date, amount) {
    var t = {}; Object.keys(tally || {}).forEach(function (k) { t[k] = tally[k]; });
    var c = t[date] || { n: 0, sum: 0 };
    t[date] = { n: c.n + 1, sum: c.sum + (Number(amount) || 0) };
    return t;
  }
  function dayGet(tally, date) { var c = tally && tally[date]; return c ? { n: c.n || 0, sum: c.sum || 0 } : { n: 0, sum: 0 }; }
  return { promoSaving: promoSaving, keypad: keypad, cashState: cashState, dayAdd: dayAdd, dayGet: dayGet, SKEWER: SKEWER, RICE: RICE, DEFAULT_MENU: DEFAULT_MENU, itemTotal: itemTotal, priceCart: priceCart,
    skewerTotal: skewerTotal, riceTotal: riceTotal, total: total, change: change };
});
