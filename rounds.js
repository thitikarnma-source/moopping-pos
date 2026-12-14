(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rounds = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Round = one pickup date. Cutoff = (date - daysBefore) at HH:mm Thailand time (UTC+7, no DST), independent of device timezone.
  var TH_OFFSET_H = 7, DEFAULT_CUTOFF = '20:00';
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function normCutoff(s) {
    var m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(s == null ? '' : s));
    if (!m || +m[1] > 23 || +m[2] > 59) return DEFAULT_CUTOFF;
    return pad2(+m[1]) + ':' + m[2];
  }
  // dateKey 'YYYY-MM-DD' (pickup date) -> epoch ms of cutoff, or NaN
  function cutoffMs(dateKey, cutoffTime, daysBefore) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateKey || ''));
    if (!m) return NaN;
    var t = normCutoff(cutoffTime).split(':'), db = daysBefore == null ? 1 : Number(daysBefore);
    return Date.UTC(+m[1], +m[2] - 1, +m[3] - db, +t[0] - TH_OFFSET_H, +t[1]);
  }
  // atMs: epoch ms or ISO string. Exactly at cutoff counts as still open; closed only strictly after.
  function isPastCutoff(dateKey, atMs, cutoffTime, daysBefore) {
    var c = cutoffMs(dateKey, cutoffTime, daysBefore), a = typeof atMs === 'number' ? atMs : new Date(atMs).getTime();
    if (isNaN(c) || isNaN(a)) return false;
    return a > c;
  }
  // Thailand-local YYYY-MM-DD of an instant (ms or ISO)
  function thDate(atMs) {
    var d = new Date((typeof atMs === 'number' ? atMs : new Date(atMs).getTime()) + TH_OFFSET_H * 3600000);
    return isNaN(d) ? '' : d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function pickupDate(p) { return String(p == null ? '' : p).slice(0, 10); }
  // Orders for a pickup date, cancelled excluded (pending + picked_up count).
  // menu: [{id,kind,name}]. Returns skewer split by item and ws, rice, other, order count.
  function production(orders, menu, dateKey) {
    var kindOf = {}, nameOf = {};
    (menu || []).forEach(function (m) { kindOf[m.id] = m.kind; nameOf[m.id] = m.name; });
    var r = { date: dateKey, orders: 0, skewers: 0, skewers_normal: 0, skewers_ws: 0, rice: 0, by_item: [], other: [] }, idx = {}, oth = {};
    (orders || []).forEach(function (o) {
      if (o.status === 'cancelled' || pickupDate(o.pickup_at) !== dateKey) return;
      r.orders++;
      var items = []; try { items = JSON.parse(o.items_json || '[]'); } catch (e) {}
      items.forEach(function (l) {
        var q = Number(l.qty) || 0, k = kindOf[l.item] || 'other', key = l.item || l.name;
        if (k === 'skewer') {
          var ws = l.ws === 1;
          r.skewers += q; if (ws) r.skewers_ws += q; else r.skewers_normal += q;
          var ik = key + '|' + (ws ? 1 : 0);
          if (!idx[ik]) { idx[ik] = { item: key, name: nameOf[l.item] || l.name || key, ws: ws, qty: 0 }; r.by_item.push(idx[ik]); }
          idx[ik].qty += q;
        } else if (k === 'rice') r.rice += q;
        else {
          if (!oth[key]) { oth[key] = { item: key, name: nameOf[l.item] || l.name || key, qty: 0 }; r.other.push(oth[key]); }
          oth[key].qty += q;
        }
      });
    });
    return r;
  }
  // Round summary incl. cutoff status relative to nowMs
  function summary(orders, menu, dateKey, nowMs, cutoffTime, daysBefore) {
    var r = production(orders, menu, dateKey);
    r.cutoff_ms = cutoffMs(dateKey, cutoffTime, daysBefore);
    r.closed = isPastCutoff(dateKey, nowMs, cutoffTime, daysBefore);
    return r;
  }
  return { DEFAULT_CUTOFF: DEFAULT_CUTOFF, normCutoff: normCutoff, cutoffMs: cutoffMs, isPastCutoff: isPastCutoff, thDate: thDate, production: production, summary: summary };
});
