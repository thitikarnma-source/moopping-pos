var cart = {}; // itemId -> qty
function priced() { return Pricing.priceCart(config.menu, cart); }
function total() { return priced().total; }
// per-date tally of stall skewers sold (localStorage 'skTally'), also used for the wage share
function loadTally() {
  try { var t = JSON.parse(localStorage.getItem('skTally')); if (t && typeof t === 'object') return t; } catch (e) {}
  try { var d = JSON.parse(localStorage.getItem('daySk')); if (d && d.date) { var o = {}; o[d.date] = d.n; return o; } } catch (e) {} // migrate old counter
  return {};
}
function dayCount() { return Stock.tallyGet(loadTally(), today()); }
function addDayCount(n) { localStorage.setItem('skTally', JSON.stringify(Stock.tallyPrune(Stock.tallyAdd(loadTally(), today(), n), 60))); }

function promoText(m) {
  return m.unit_price + ' บาท' + (m.promo ? ' (' + m.promo.qty + ' ชิ้น ' + m.promo.price + ')' : '');
}
function renderMenu() {
  $('menu').innerHTML = activeMenu().map(function (m) {
    var id = esc(m.id);
    return '<div class="pcard" data-item="' + id + '"><span class="qty" data-q="' + id + '">0</span>' +
      '<button class="pbody item" data-item="' + id + '"><span class="pname">' + esc(m.name) + '</span><small>' + promoText(m) + '</small></button>' +
      '<div class="step"><button class="minus" data-d="-1" data-k="' + id + '" aria-label="ลด">−</button>' +
      '<button class="plus" data-d="1" data-k="' + id + '" aria-label="เพิ่ม">+</button></div></div>';
  }).join('');
}
function render() {
  var p = priced(), h = '';
  p.lines.forEach(function (l) {
    h += '<div class="sum"><span>' + esc(l.name) + ' ×' + l.qty + '</span><b>= ' + l.line_total + '฿</b></div>';
    var mi = config.menu.filter(function (m) { return m.id === l.id; })[0], sv = Pricing.promoSaving(mi, l.qty);
    if (sv > 0) h += '<div class="promo">โปร ' + mi.promo.qty + ' ไม้ ' + mi.promo.price + '฿ (ประหยัด ' + sv + '฿)</div>';
  });
  $('cart').innerHTML = h;
  Array.prototype.forEach.call(document.querySelectorAll('#menu .qty'), function (el) {
    var q = cart[el.dataset.q] || 0; el.textContent = q; el.parentNode.classList.toggle('has', q > 0);
  });
  $('total').textContent = p.total;
  var n = Cost.skewerCount(p.lines), pl = $('profitLine');
  if (!n) { pl.textContent = ''; return; }
  var pps = Cost.profitPerSkewer(p.lines, config.settings, dayCount() + n);
  var floor = config.settings.profit_floor;
  if (Cost.belowFloor(pps, config.settings)) {
    pl.style.color = '#c0392b';
    pl.textContent = 'กำไรต่อไม้ต่ำกว่า ' + floor.toFixed(2) + ' บาท (ตอนนี้ ' + pps.toFixed(2) + ')';
  } else { pl.style.color = '#27ae60'; pl.textContent = 'กำไรต่อไม้ ' + pps.toFixed(2) + ' บาท'; }
}
function add(k, d) { cart[k] = Math.max(0, (cart[k] || 0) + d); render(); }

$('menu').onclick = function (e) {
  var s = e.target.closest('.step button'); if (s) { add(s.dataset.k, +s.dataset.d); return; }
  var b = e.target.closest('.pbody'); if (b) add(b.dataset.item, 1);
};
$('cart').onclick = function (e) { var b = e.target.closest('button'); if (b) add(b.dataset.k, +b.dataset.d); };
$('clearBtn').onclick = function () { cart = {}; render(); };

var cashStr = '';
function updChange() {
  var cs = Pricing.cashState(total(), cashStr);
  $('cashRecv').textContent = parseInt(cashStr, 10) || 0;
  $('changeOut').textContent = cs.change;
  $('changeBox').className = 'chg ' + (cs.ok ? 'ok' : 'bad');
  $('changeLbl').textContent = cs.ok ? 'เงินทอน' : 'เงินไม่พอ ขาดอีก';
  if (!cs.ok) $('changeOut').textContent = cs.short;
  $('cashOk').disabled = !cs.ok;
}
function openCash() {
  if (!total()) return;
  $('cashTotal').textContent = total();
  cashStr = '';
  var q = '<button data-v="' + total() + '">พอดี</button>';
  [20, 50, 100, 500, 1000].forEach(function (v) { q += '<button data-v="' + v + '">' + v + '</button>'; });
  $('quick').innerHTML = q;
  if (!$('keypad').innerHTML) $('keypad').innerHTML = ['1','2','3','4','5','6','7','8','9','00','0','back'].map(function (k) { return '<button data-k="' + k + '">' + (k === 'back' ? '⌫' : k) + '</button>'; }).join('');
  updChange(); $('cashDlg').hidden = false;
}
$('cashBtn').onclick = openCash;
$('quick').onclick = function (e) { var b = e.target.closest('button'); if (b) { cashStr = String(b.dataset.v); updChange(); } };
$('keypad').onclick = function (e) { var b = e.target.closest('button'); if (b) { cashStr = Pricing.keypad(cashStr, b.dataset.k); updChange(); } };
$('cashCancel').onclick = function () { $('cashDlg').hidden = true; };

// today strip: local tally of bills/amount on this device, keyed by local date
function loadDay() { try { var t = JSON.parse(localStorage.getItem('dayTotals')); if (t && typeof t === 'object') return t; } catch (e) {} return {}; }
function renderToday() { var d = Pricing.dayGet(loadDay(), today()); $('todayBar').textContent = 'วันนี้ ฿' + d.sum + ' · ' + d.n + ' บิล'; }
var toastT = null;
function showDone() { var t = $('doneToast'); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 1200); }

function buildSale(method) {
  var p = priced(), n = Cost.skewerCount(p.lines), ds = dayCount() + n;
  var cost = Cost.saleCost(p.lines, config.settings, ds);
  return { sale_id: uuid(), ts: new Date().toISOString(), branch: 'main',
    items: p.lines.map(function (l) { return { item: l.id, qty: l.qty, unit_price: l.unit_price, line_total: l.line_total }; }),
    total: p.total, payment_method: method,
    cost_total: Math.round(cost * 100) / 100, profit: Math.round((p.total - cost) * 100) / 100, skewers: n };
}
function commit(sale, msg) {
  addDayCount(sale.skewers || 0);
  var dt = Pricing.dayAdd(loadDay(), today(), sale.total), ks = Object.keys(dt).sort();
  while (ks.length > 60) delete dt[ks.shift()];
  localStorage.setItem('dayTotals', JSON.stringify(dt)); renderToday(); showDone();
  cart = {}; render();
  showStatus(msg);
  store.add(sale).then(function () { updUi(); syncNow(); }, function (err) { showStatus('บันทึกในเครื่องไม่สำเร็จ: ' + err, true); });
}
$('cashOk').onclick = function () {
  var chg = Pricing.change(total(), parseInt(cashStr, 10) || 0);
  var sale = buildSale('cash');
  $('cashDlg').hidden = true;
  commit(sale, 'บันทึกแล้ว ทอน ' + chg + ' บาท');
};

var ppSale = null;
$('ppBtn').onclick = function () {
  if (!total()) return;
  var id = localStorage.getItem('promptpayId');
  if (!id) { showStatus('ตั้งค่า PromptPay ID ก่อน', true); openSettings(); return; }
  var data;
  try { data = PromptPay.payload(id, total()); } catch (e) { showStatus(e.message, true); openSettings(); return; }
  var qr = qrcode(0, 'M'); qr.addData(data); qr.make();
  $('ppQr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
  $('ppTotal').textContent = total();
  $('ppMask').textContent = PromptPay.mask(id);
  ppSale = buildSale('promptpay'); ppOrder = null;
  $('ppDlg').hidden = false;
};
var ppOrder = null, ppPick = false;
$('ppToCash').onclick = function () {
  if (ppOrder || !ppSale) { showStatus('สลับเป็นเงินสดได้เฉพาะการขายหน้าร้าน', true); return; }
  ppSale = null; $('ppDlg').hidden = true; openCash();
};
$('ppCancel').onclick = function () { ppSale = null; ppOrder = null; ppPick = false; $('ppDlg').hidden = true; };
$('ppOk').onclick = function () {
  if (ppOrder) { var po = ppOrder, pk = ppPick; ppOrder = null; ppPick = false; $('ppDlg').hidden = true; setPaid(po, 'promptpay', pk); return; }
  if (!ppSale) return;
  var sale = ppSale; ppSale = null;
  $('ppDlg').hidden = true;
  commit(sale, 'บันทึกแล้ว (พร้อมเพย์)');
};
