(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Orders = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Phone digits only; +66 / 66 prefix -> leading 0
  function normPhone(s) {
    var d = String(s == null ? '' : s).replace(/\D/g, '');
    if (d.indexOf('66') === 0 && d.length === 11) d = '0' + d.slice(2);
    return d;
  }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ''); }

  // Name/LINE/Facebook substring (case + whitespace insensitive); digit-like query matches phone digits.
  function searchCustomers(list, q) {
    var arr = (list || []).slice();
    var raw = String(q == null ? '' : q).trim();
    if (raw) {
      var phoneLike = /^[\d\s\-+()]+$/.test(raw), digits = normPhone(raw), nq = norm(raw);
      arr = arr.filter(function (c) {
        if (phoneLike && digits) return normPhone(c.phone).indexOf(digits) >= 0;
        return norm(c.name).indexOf(nq) >= 0 || norm(c.line_id).indexOf(nq) >= 0 || norm(c.facebook).indexOf(nq) >= 0;
      });
    }
    return arr.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'th'); });
  }

  function dateKey(pickupAt) { return String(pickupAt || '').slice(0, 10); }

  // Pending orders (+ picked-up-but-unpaid in a final 'unpaid' group) grouped by pickup date: today, then future ascending, then overdue (most recent first).
  // Each group: { date, kind: 'today'|'future'|'past', orders, total }
  function groupPickups(orders, todayKey) {
    var by = {};
    var unpaid = [];
    (orders || []).forEach(function (o) {
      if (o.status === 'picked_up' && Number(o.paid) !== 1) { unpaid.push(o); return; }
      if (o.status !== 'pending') return;
      var k = dateKey(o.pickup_at) || 'ไม่ระบุวัน';
      (by[k] = by[k] || []).push(o);
    });
    function rank(k) { return k === todayKey ? 0 : (k > todayKey ? 1 : 2); }
    function cmpPick(a, b) {
      return String(a.pickup_at || '') < String(b.pickup_at || '') ? -1 : String(a.pickup_at || '') > String(b.pickup_at || '') ? 1 : (String(a.created_at || '') < String(b.created_at || '') ? -1 : 1);
    }
    var groups = Object.keys(by).sort(function (a, b) {
      var ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra - rb;
      return ra === 2 ? (a < b ? 1 : -1) : (a < b ? -1 : a > b ? 1 : 0);
    }).map(function (k) {
      var os = by[k].sort(function (a, b) {
        return String(a.pickup_at || '') < String(b.pickup_at || '') ? -1 : String(a.pickup_at || '') > String(b.pickup_at || '') ? 1 : (String(a.created_at || '') < String(b.created_at || '') ? -1 : 1);
      });
      return { date: k, kind: ['today', 'future', 'past'][rank(k)], orders: os,
        total: os.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0) };
    });
    // Picked up but not yet paid: last group, kind 'unpaid' (still visible so it can be paid later).
    if (unpaid.length) groups.push({ date: 'ค้างจ่าย', kind: 'unpaid', orders: unpaid.sort(cmpPick),
      total: unpaid.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0) });
    return groups;
  }

  function stamp(r) { return String((r && (r.updated_at || r.created_at)) || ''); }
  // Last-write-wins merge by id using updated_at (falls back to created_at). Ties keep local.
  function mergeById(local, incoming, idField) {
    var f = idField || 'id', m = {}, order = [];
    (local || []).forEach(function (r) { if (!(r[f] in m)) order.push(r[f]); m[r[f]] = r; });
    (incoming || []).forEach(function (r) {
      if (!(r[f] in m)) { order.push(r[f]); m[r[f]] = r; }
      else if (stamp(r) > stamp(m[r[f]])) m[r[f]] = r;
    });
    return order.map(function (k) { return m[k]; });
  }

  return { normPhone: normPhone, searchCustomers: searchCustomers, dateKey: dateKey, groupPickups: groupPickups, mergeById: mergeById };
});
