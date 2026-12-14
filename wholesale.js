(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Wholesale = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var DEFAULT_TIERS = [{ min: 100, price: 6.5 }, { min: 500, price: 6.2 }, { min: 1000, price: 6 }];
  function clean(tiers) {
    return (tiers || []).map(function (t) { return { min: Number(t.min), price: Number(t.price) }; })
      .filter(function (t) { return t.min > 0 && t.price > 0; })
      .sort(function (a, b) { return a.min - b.min; });
  }
  // '100:6.5, 500:6.2' (also newline/semicolon separated) -> tiers; invalid pieces dropped
  function parseTiers(text) {
    return clean(String(text || '').split(/[,;\n]+/).map(function (p) {
      var m = /^\s*(\d+(?:\.\d+)?)\s*[:=]\s*(\d+(?:\.\d+)?)\s*$/.exec(p);
      return m ? { min: m[1], price: m[2] } : null;
    }).filter(Boolean));
  }
  function tiersToText(tiers) { return clean(tiers).map(function (t) { return t.min + ':' + t.price; }).join(', '); }
  // Highest tier with min <= qty. Below the lowest tier -> not ok (wholesale order is blocked).
  // Returns {ok, min_qty, unit_price, tier, total}
  function priceFor(qty, tiers) {
    var ts = clean(tiers), q = Math.floor(Number(qty) || 0), hit = null;
    ts.forEach(function (t) { if (q >= t.min) hit = t; });
    var minQty = ts.length ? ts[0].min : 0;
    if (!hit) return { ok: false, min_qty: minQty, unit_price: 0, tier: null, total: 0 };
    return { ok: true, min_qty: minQty, unit_price: hit.price, tier: hit, total: Math.round(q * hit.price * 100) / 100 };
  }
  return { DEFAULT_TIERS: DEFAULT_TIERS, parseTiers: parseTiers, tiersToText: tiersToText, priceFor: priceFor };
});
