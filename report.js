(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Report = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Bangkok (UTC+7, no DST) calendar date of an instant, 'YYYY-MM-DD'
  function bangkokDay(d) { return new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 10); }
  // mode 'day': key 'YYYY-MM-DD'; mode 'month': key 'YYYY-MM' (or a full date). -> {from, to} inclusive
  function range(mode, key) {
    var s = String(key || '');
    if (mode === 'month') {
      var y = +s.slice(0, 4), m = +s.slice(5, 7);
      if (!y || !(m >= 1 && m <= 12)) return null;
      var last = new Date(Date.UTC(y, m, 0)).getUTCDate(), p = s.slice(0, 7);
      return { from: p + '-01', to: p + '-' + (last < 10 ? '0' : '') + last };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    return { from: s, to: s };
  }
  // Inline SVG: sales bars + profit polyline per day. days: [{date, sales, profit}]
  function chartSvg(days) {
    var W = 320, H = 150, L = 4, B = 18, T = 8, n = days.length;
    if (!n) return '';
    var max = 1; days.forEach(function (d) { max = Math.max(max, d.sales, d.profit); });
    var min = 0; days.forEach(function (d) { min = Math.min(min, d.profit); });
    var span = max - min, ph = H - B - T, bw = (W - L * 2) / n;
    function y(v) { return T + ph - (v - min) / span * ph; }
    var bars = '', pts = [], ticks = '';
    days.forEach(function (d, i) {
      var x = L + i * bw, y0 = y(0), y1 = y(Math.max(0, d.sales));
      bars += '<rect x="' + (x + bw * 0.1).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + (bw * 0.8).toFixed(1) + '" height="' + Math.max(0, y0 - y1).toFixed(1) + '" fill="#e8a79c"/>';
      pts.push((x + bw / 2).toFixed(1) + ',' + y(d.profit).toFixed(1));
      var dn = +String(d.date).slice(8, 10);
      if (dn === 1 || dn % 5 === 0) ticks += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 4) + '" font-size="9" text-anchor="middle" fill="#8a8178">' + dn + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="กราฟยอดขายและกำไรรายวัน">' + bars +
      '<line x1="' + L + '" x2="' + (W - L) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" stroke="#ccc"/>' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#27ae60" stroke-width="2"/>' + ticks + '</svg>';
  }
  return { bangkokDay: bangkokDay, range: range, chartSvg: chartSvg };
});
