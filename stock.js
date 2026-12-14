(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cost.js'));
  else root.Stock = factory(root.Cost);
})(typeof self !== 'undefined' ? self : this, function (Cost) {
  var HEADERS = ['stock_id', 'date', 'branch', 'produced', 'sent', 'sold_stall', 'sold_orders', 'leftover', 'spoiled', 'variance', 'note', 'updated_at'];
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); } // local date
  function num(v) { var n = Number(v); return isFinite(n) && v !== '' && v !== null && v !== undefined ? n : 0; }
  function localDate(p) {
    var s = String(p == null ? '' : p);
    if (/(Z|[+-]\d\d:?\d\d)$/.test(s) && s.length > 10) { var d = new Date(s); return isNaN(d) ? '' : dateKey(d); }
    return s.slice(0, 10);
  }
  // Per-date tally of stall skewers sold: { 'YYYY-MM-DD': n }. Keyed by local date, so midnight rolls over by itself.
  function tallyGet(t, key) { return (t && Number(t[key])) || 0; }
  function tallyAdd(t, key, n) { var o = {}; Object.keys(t || {}).forEach(function (k) { o[k] = t[k]; }); o[key] = tallyGet(t, key) + (Number(n) || 0); return o; }
  // keep only the newest `keep` dates
  function tallyPrune(t, keep) {
    var ks = Object.keys(t || {}).sort().slice(-keep), o = {};
    ks.forEach(function (k) { o[k] = t[k]; });
    return o;
  }
  // Skewers of picked_up orders whose pickup falls on key. menu: [{id,kind}]
  function orderSkewers(orders, menu, key) {
    var kindOf = {}; (menu || []).forEach(function (m) { kindOf[m.id] = m.kind; });
    var n = 0;
    (orders || []).forEach(function (o) {
      if (o.status !== 'picked_up' || localDate(o.pickup_at) !== key) return;
      var items = []; try { items = JSON.parse(o.items_json || '[]'); } catch (e) {}
      items.forEach(function (l) { if (kindOf[l.item] === 'skewer') n += Number(l.qty) || 0; });
    });
    return n;
  }
  // Base = sent to branch; if nothing was sent (single stall) use produced.
  function variance(r) { return (num(r.sent) || num(r.produced)) - num(r.sold_stall) - num(r.sold_orders) - num(r.leftover) - num(r.spoiled); }
  function spoilageCost(r, settings) { return Math.round(num(r.spoiled) * Cost.costPerSkewer(settings) * 100) / 100; }
  function check(r, settings) {
    var v = variance(r), w = [];
    if (v !== 0) w.push('ยอดไม่ตรง ' + v + ' ไม้');
    if (num(r.sent) > num(r.produced)) w.push('ส่งไปสาขา (' + num(r.sent) + ') มากกว่าที่ผลิต (' + num(r.produced) + ')');
    return { variance: v, spoilage_cost: spoilageCost(r, settings), warnings: w };
  }
  function makeRecord(date, branch, f, nowIso) {
    var r = { stock_id: date + '_' + branch, date: date, branch: branch, produced: num(f.produced), sent: num(f.sent),
      sold_stall: num(f.sold_stall), sold_orders: num(f.sold_orders), leftover: num(f.leftover), spoiled: num(f.spoiled),
      note: f.note || '', updated_at: nowIso };
    r.variance = variance(r);
    return r;
  }
  return { HEADERS: HEADERS, dateKey: dateKey, localDate: localDate, tallyGet: tallyGet, tallyAdd: tallyAdd, tallyPrune: tallyPrune,
    orderSkewers: orderSkewers, variance: variance, spoilageCost: spoilageCost, check: check, makeRecord: makeRecord };
});
