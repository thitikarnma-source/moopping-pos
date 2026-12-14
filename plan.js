(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cost.js'));
  else root.Plan = factory(root.Cost);
})(typeof self !== 'undefined' ? self : this, function (Cost) {
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  // Local YYYY-MM-DD of a pickup_at. Plain 'YYYY-MM-DDTHH:mm' is already local; strings with Z/offset are converted to local.
  function localDate(p) {
    var s = String(p == null ? '' : p);
    if (/(Z|[+-]\d\d:?\d\d)$/.test(s) && s.length > 10) {
      var d = new Date(s);
      return isNaN(d) ? '' : d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
    return s.slice(0, 10);
  }
  function ceil1(x) { return (Math.ceil(x * 10 - 1e-9) / 10) || 0; }
  function round1(x) { return Math.round(x * 10) / 10; }

  // orders: all orders; menu: [{id,kind,name}]; settings: cost settings; dateKey: 'YYYY-MM-DD' (local)
  function build(orders, menu, settings, dateKey) {
    var s = Cost.normalize(settings), kindOf = {}, nameOf = {};
    (menu || []).forEach(function (m) { kindOf[m.id] = m.kind; nameOf[m.id] = m.name; });
    var inc = (orders || []).filter(function (o) { return o.status === 'pending' && localDate(o.pickup_at) === dateKey; })
      .sort(function (a, b) { return String(a.pickup_at) < String(b.pickup_at) ? -1 : String(a.pickup_at) > String(b.pickup_at) ? 1 : 0; });
    var sk = 0, rice = 0, other = {}, otherList = [];
    inc.forEach(function (o) {
      var items = []; try { items = JSON.parse(o.items_json || '[]'); } catch (e) {}
      items.forEach(function (l) {
        var q = Number(l.qty) || 0, k = kindOf[l.item] || 'other';
        if (k === 'skewer') sk += q; else if (k === 'rice') rice += q;
        else {
          var key = l.item || l.name;
          if (!other[key]) { other[key] = { item: key, name: nameOf[l.item] || l.name || key, qty: 0 }; otherList.push(other[key]); }
          other[key].qty += q;
        }
      });
    });
    var wSk = s.expected_walkin_skewers_per_day, wRice = s.expected_walkin_rice_per_day;
    var totSk = sk + wSk, totRice = rice + wRice;
    var porkRaw = totSk * s.skewer_g / 1000 / (1 - Math.min(s.pork_trim_loss_pct, 99) / 100) * (1 + s.safety_margin_pct / 100);
    var riceRaw = totRice / s.rice_bags_per_kg_dry;
    return {
      date: dateKey, orders: inc, other: otherList,
      totals: { order_skewers: sk, walkin_skewers: wSk, skewers: totSk, order_rice: rice, walkin_rice: wRice, rice: totRice },
      pork_kg: ceil1(porkRaw), rice_kg_dry: ceil1(riceRaw)
    };
  }

  function shoppingText(plan, dateKey, nameFn) {
    var t = plan.totals, L = ['รายการซื้อของ วันรับ ' + dateKey, 'หมู ' + plan.pork_kg + ' กก.', 'ข้าวเหนียวสาร ' + plan.rice_kg_dry + ' กก.',
      '(ไม้หมูปิ้ง ' + t.skewers + ' ไม้, ข้าวเหนียว ' + t.rice + ' ถุง, ออเดอร์ ' + plan.orders.length + ' ราย)'];
    plan.other.forEach(function (o) { L.push(o.name + ' x' + o.qty); });
    return L.join('\n');
  }
  return { localDate: localDate, build: build, shoppingText: shoppingText, ceil1: ceil1, round1: round1 };
});
