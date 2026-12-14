(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CrmLapsed = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var DEFAULT_MSG = 'สวัสดีค่ะคุณ{name} หมูปิ้งร้อนๆ พร้อมส่งแล้วนะคะ สนใจสั่งทักมาได้เลยค่ะ';
  function dayNum(s) { // 'YYYY-MM-DD...' -> day number (UTC based, timezone-free)
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
  }
  // today: 'YYYY-MM-DD'. Cancelled orders ignored. Date = pickup_at (fallback created_at).
  // Returns { lapsed: [{customer, lastDate, days}] days desc, never: [customer] }
  function compute(customers, orders, today, threshold) {
    var t = dayNum(today), th = Number(threshold) > 0 ? Number(threshold) : 30, last = {};
    (orders || []).forEach(function (o) {
      if (o.status === 'cancelled') return;
      var d = dayNum(o.pickup_at) != null ? dayNum(o.pickup_at) : dayNum(o.created_at);
      if (d == null) return;
      if (last[o.customer_id] == null || d > last[o.customer_id]) last[o.customer_id] = d;
    });
    var lapsed = [], never = [];
    (customers || []).forEach(function (c) {
      var d = last[c.customer_id];
      if (d == null) { never.push(c); return; }
      var days = t - d;
      if (days >= th) lapsed.push({ customer: c, lastDate: new Date(d * 86400000).toISOString().slice(0, 10), days: days });
    });
    lapsed.sort(function (a, b) { return b.days - a.days; });
    return { lapsed: lapsed, never: never };
  }
  function message(tpl, name) {
    return String(tpl || DEFAULT_MSG).split('{name}').join(name || '');
  }
  function lineUrl(lineId) {
    var id = String(lineId || '').trim().replace(/^@/, '@');
    return id ? 'https://line.me/R/ti/p/~' + encodeURIComponent(id).replace(/%40/g, '@') : 'https://line.me/R/';
  }
  return { DEFAULT_MSG: DEFAULT_MSG, compute: compute, message: message, lineUrl: lineUrl };
});
