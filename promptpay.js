(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PromptPay = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var AID = 'A000000677010111';
  function tlv(tag, val) { return tag + ('0' + val.length).slice(-2) + val; }
  function crc16(str) {
    var crc = 0xFFFF;
    for (var i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (var b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return ('0000' + crc.toString(16).toUpperCase()).slice(-4);
  }
  function clean(id) { return String(id || '').replace(/[^0-9]/g, ''); }
  // returns { sub, value } for the proxy
  function proxy(id) {
    var d = clean(id);
    if (d.length === 10 && d.charAt(0) === '0') return { sub: '01', value: '0066' + d.slice(1) };
    if (d.length === 13) return { sub: '02', value: d };
    if (d.length === 15) return { sub: '03', value: d };
    throw new Error('PromptPay ID ต้องเป็นเบอร์โทร 10 หลัก, เลขบัตร/ภาษี 13 หลัก หรือ e-wallet 15 หลัก');
  }
  function payload(id, amount) {
    var p = proxy(id);
    var s = tlv('00', '01') + tlv('01', '12') +
      tlv('29', tlv('00', AID) + tlv(p.sub, p.value)) +
      tlv('53', '764');
    if (amount !== undefined && amount !== null) {
      var a = Number(amount);
      if (!(a > 0) || !isFinite(a)) throw new Error('amount ไม่ถูกต้อง');
      s += tlv('54', a.toFixed(2));
    }
    s += tlv('58', 'TH') + '6304';
    return s + crc16(s);
  }
  function mask(id) {
    var d = clean(id);
    if (d.length <= 6) return d;
    return d.slice(0, 3) + new Array(d.length - 5).join('x') + d.slice(-3);
  }
  return { crc16: crc16, payload: payload, mask: mask, proxy: proxy };
});
