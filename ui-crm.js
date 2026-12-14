function custName(id) { var c = customers.filter(function (x) { return x.customer_id === id; })[0]; return c ? c.name : '(ไม่พบลูกค้า)'; }
function saveCustomer(c) {
  c.updated_at = nowIso();
  customers = Orders.mergeById(customers, [c], 'customer_id');
  saveLists(); renderCust(); enqueue('customer', c);
}
function saveOrder(o) {
  o.updated_at = nowIso();
  orders = Orders.mergeById(orders, [o], 'order_id');
  saveLists(); renderPickups(); enqueue('order', o);
  // Revenue: picked up + paid => one sale with sale_id = order_id (server dedups by sale_id, so no double count).
  if (o.status === 'picked_up' && Number(o.paid) === 1) {
    var items = JSON.parse(o.items_json || '[]');
    store.add({ sale_id: o.order_id, ts: nowIso(), branch: o.branch || 'main',
      items: items.map(function (l) { return { item: l.item, qty: l.qty, unit_price: l.unit_price, line_total: l.line_total }; }),
      total: o.total, payment_method: o.payment_method || 'cash', cost_total: o.cost_total, profit: o.profit, skewers: 0 })
      .then(function () { updUi(); syncNow(); });
  }
}
function setPaid(o, method, pick) {
  var n = JSON.parse(JSON.stringify(o)); n.paid = 1; n.payment_method = method; if (pick) n.status = 'picked_up'; saveOrder(n);
}
// customers
var editCust = null, custDone = null;
function renderCust() {
  var l = Orders.searchCustomers(customers, $('custQ').value);
  $('custList').innerHTML = l.map(function (c) {
    return '<div class="card" data-id="' + esc(c.customer_id) + '"><b>' + esc(c.name) + '</b> <small>' + esc(c.phone || '') + '</small><br><small>' +
      esc([c.line_id && 'LINE ' + c.line_id, c.facebook && 'FB ' + c.facebook, c.note].filter(Boolean).join(' | ')) + '</small></div>';
  }).join('') || '<p>ยังไม่มีลูกค้า</p>';
  renderLapsed();
}
function lapsedDays() { return Math.max(1, Number(localStorage.getItem('lapsedDays')) || 30); }
function lapsedMsg() { return localStorage.getItem('lapsedMsg') || CrmLapsed.DEFAULT_MSG; }
function renderLapsed() {
  var r = CrmLapsed.compute(customers, orders, todayKey(), lapsedDays()), h = '';
  function btn(c) { return '<div class="actions"><button data-a="line" data-id="' + esc(c.customer_id) + '">ทักไลน์</button></div>'; }
  r.lapsed.forEach(function (x) {
    h += '<div class="card"><b>' + esc(x.customer.name) + '</b> <small>' + esc(x.customer.phone || '') + '</small><br>หายไป ' + x.days + ' วัน <small>(สั่งล่าสุด ' + esc(x.lastDate) + ')</small>' + btn(x.customer) + '</div>';
  });
  if (r.never.length) {
    h += '<div class="dhead">ยังไม่เคยสั่ง (' + r.never.length + ')</div>';
    r.never.forEach(function (c) { h += '<div class="card"><b>' + esc(c.name) + '</b> <small>' + esc(c.phone || '') + '</small>' + btn(c) + '</div>'; });
  }
  $('lapsedList').innerHTML = h || '<p>ไม่มีลูกค้าที่หายไป</p>';
}
$('lapsedList').onclick = function (e) {
  var b = e.target.closest('button[data-a="line"]'); if (!b) return;
  var c = customers.filter(function (x) { return x.customer_id === b.dataset.id; })[0]; if (!c) return;
  var msg = CrmLapsed.message(lapsedMsg(), c.name), url = c.line_id ? CrmLapsed.lineUrl(c.line_id) : 'https://line.me/R/';
  function go() { window.open(url, '_blank'); }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).then(function () { showStatus('คัดลอกข้อความแล้ว วางในไลน์ได้เลย'); go(); }, function () { prompt('คัดลอกข้อความนี้', msg); go(); });
  else { prompt('คัดลอกข้อความนี้', msg); go(); }
};
$('custQ').oninput = renderCust;
function openCust(c, done) {
  editCust = c || { customer_id: uuid(), created_at: nowIso(), branch: 'main' };
  custDone = done || null;
  $('cName').value = editCust.name || ''; $('cPhone').value = editCust.phone || ''; $('cLine').value = editCust.line_id || '';
  $('cFb').value = editCust.facebook || ''; $('cNote').value = editCust.note || '';
  $('custDlg').hidden = false;
}
$('custNew').onclick = function () { openCust(); };
$('custList').onclick = function (e) {
  var d = e.target.closest('.card'); if (!d) return;
  openCust(customers.filter(function (c) { return c.customer_id === d.dataset.id; })[0]);
};
$('custCancel').onclick = function () { $('custDlg').hidden = true; };
$('custSave').onclick = function () {
  var name = $('cName').value.trim();
  if (!name) { showStatus('ใส่ชื่อลูกค้า', true); return; }
  var c = JSON.parse(JSON.stringify(editCust));
  c.name = name; c.phone = Orders.normPhone($('cPhone').value); c.line_id = $('cLine').value.trim();
  c.facebook = $('cFb').value.trim(); c.note = $('cNote').value.trim();
  $('custDlg').hidden = true;
  saveCustomer(c);
  if (custDone) custDone(c);
};

// wholesale: tiers kept per device in localStorage (like lapsedDays); order type = ws:1 flag on item lines (no sheet change)
function wsTiers() { var t = Wholesale.parseTiers(localStorage.getItem('wsTiers') || ''); return t.length ? t : Wholesale.DEFAULT_TIERS; }
function isWholesale(o) { try { return JSON.parse(o.items_json || '[]').some(function (l) { return l.ws === 1; }); } catch (e) { return false; } }
// Cart price for the order form. wholesale: skewer lines use the tier price for the total skewer qty.
function orderPrice(cart, ws) {
  var p = Pricing.priceCart(config.menu, cart);
  if (!ws) return { p: p, info: null };
  var sq = 0; p.lines.forEach(function (l) { if (l.kind === 'skewer') sq += l.qty; });
  var info = Wholesale.priceFor(sq, wsTiers());
  info.qty = sq;
  if (info.ok) {
    p.total = 0;
    p.lines.forEach(function (l) {
      if (l.kind === 'skewer') { l.unit_price = info.unit_price; l.line_total = Math.round(l.qty * info.unit_price * 100) / 100; l.ws = 1; }
      p.total += l.line_total;
    });
    p.total = Math.round(p.total * 100) / 100;
  }
  return { p: p, info: info };
}
// order form
var oCart = {}, oCustomer = null;
function renderOrderForm() {
  $('oCust').textContent = oCustomer ? 'ลูกค้า: ' + oCustomer.name + ' ' + (oCustomer.phone || '') : 'ยังไม่ได้เลือกลูกค้า';
  var q = $('oCustQ').value;
  $('oCustList').innerHTML = q ? Orders.searchCustomers(customers, q).slice(0, 5).map(function (c) {
    return '<button class="ghost" data-id="' + esc(c.customer_id) + '">' + esc(c.name) + ' ' + esc(c.phone || '') + '</button>';
  }).join('') : '';
  var ws = $('oWs').checked, op = orderPrice(oCart, ws), p = op.p, info = op.info;
  $('oTier').innerHTML = !ws ? '' : info.ok ? 'ขายส่ง ' + info.qty + ' ไม้ ราคา ' + info.unit_price + ' บาท/ไม้ (ตั้งแต่ ' + info.tier.min + ' ไม้)'
    : '<span style="color:#c0392b">ขายส่งขั้นต่ำ ' + info.min_qty + ' ไม้ (ตอนนี้ ' + info.qty + ') บันทึกไม่ได้</span>';
  $('oCart').innerHTML = p.lines.map(function (l) {
    return '<div class="row"><span class="n">' + esc(l.name) + ' x' + l.qty + ' = ' + l.line_total + '</span>' +
      '<button data-d="-1" data-k="' + esc(l.id) + '">−</button><button data-d="1" data-k="' + esc(l.id) + '">+</button></div>';
  }).join('');
  $('oTotal').textContent = p.total;
}
$('ordNew').onclick = function () {
  oCart = {}; oCustomer = null; $('oCustQ').value = ''; $('oNote').value = ''; $('oPaid').checked = false; $('oWs').checked = false; $('oMethod').value = 'cash';
  var d = new Date(Date.now() + 86400000);
  $('oPickup').value = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T09:00';
  $('oMenu').innerHTML = activeMenu().map(function (m) {
    return '<button class="item" data-item="' + esc(m.id) + '">' + esc(m.name) + '<small>' + promoText(m) + '</small></button>';
  }).join('');
  renderOrderForm(); $('ordDlg').hidden = false;
};
$('oMenu').onclick = function (e) { var b = e.target.closest('.item'); if (b) { oCart[b.dataset.item] = (oCart[b.dataset.item] || 0) + 1; renderOrderForm(); } };
$('oCart').onclick = function (e) { var b = e.target.closest('button'); if (b) { oCart[b.dataset.k] = Math.max(0, (oCart[b.dataset.k] || 0) + +b.dataset.d); renderOrderForm(); } };
$('oCustQ').oninput = renderOrderForm;
$('oWs').onchange = renderOrderForm;
$('oCustList').onclick = function (e) {
  var b = e.target.closest('button'); if (!b) return;
  oCustomer = customers.filter(function (c) { return c.customer_id === b.dataset.id; })[0]; $('oCustQ').value = ''; renderOrderForm();
};
$('oCustNew').onclick = function () { openCust(null, function (c) { oCustomer = c; renderOrderForm(); }); };
$('oCancel').onclick = function () { $('ordDlg').hidden = true; };
$('oSave').onclick = function () {
  var ws = $('oWs').checked, op = orderPrice(oCart, ws), p = op.p;
  if (!oCustomer) { showStatus('เลือกลูกค้าก่อน', true); return; }
  if (!p.lines.length) { showStatus('เลือกสินค้าก่อน', true); return; }
  if (ws && !op.info.ok) { showStatus('ขายส่งขั้นต่ำ ' + op.info.min_qty + ' ไม้', true); return; }
  if (!$('oPickup').value) { showStatus('ใส่วัน-เวลารับ', true); return; }
  var cost = Math.round(Cost.saleCost(p.lines, config.settings, Cost.skewerCount(p.lines)) * 100) / 100, paid = $('oPaid').checked;
  var t = nowIso();
  if (Rounds.isPastCutoff(String($('oPickup').value).slice(0, 10), Date.now(), cutoffTime())) showStatus('เลยเวลาปิดรับรอบนี้ (บันทึกแล้ว)', true);
  $('ordDlg').hidden = true;
  saveOrder({ order_id: uuid(), customer_id: oCustomer.customer_id, created_at: t, pickup_at: $('oPickup').value,
    items_json: JSON.stringify(p.lines.map(function (l) { return { item: l.id, name: l.name, qty: l.qty, unit_price: l.unit_price, line_total: l.line_total, ws: l.ws }; })),
    total: p.total, cost_total: cost, profit: Math.round((p.total - cost) * 100) / 100, status: 'pending', paid: paid ? 1 : 0,
    payment_method: paid ? $('oMethod').value : '', note: $('oNote').value.trim(), branch: 'main' });
};

// pickup list
function renderPickups() {
  var gs = Orders.groupPickups(orders, todayKey()), h = '';
  gs.forEach(function (g) {
    h += '<div class="dhead ' + g.kind + '">' + (g.kind === 'today' ? 'วันนี้ ' : g.kind === 'past' ? 'เลยกำหนด ' : g.kind === 'unpaid' ? 'รับของแล้ว ' : '') + esc(g.date) + ' (' + g.orders.length + ' ออเดอร์, ' + g.total + ' บาท)</div>';
    g.orders.forEach(function (o) {
      var items = []; try { items = JSON.parse(o.items_json || '[]'); } catch (e) {}
      h += '<div class="card" data-id="' + esc(o.order_id) + '"><b>' + esc(String(o.pickup_at).slice(11, 16)) + ' ' + esc(custName(o.customer_id)) + '</b><br>' +
        items.map(function (l) { return esc(l.name) + ' x' + l.qty; }).join(', ') + '<br>' + o.total + ' บาท ' +
        (Number(o.paid) === 1 ? '<span style="color:#27ae60">จ่ายแล้ว</span>' : '<span style="color:#c0392b">ยังไม่จ่าย</span>') +
        (isWholesale(o) ? ' <small style="color:#8e44ad">[ขายส่ง]</small>' : '') + (o.note ? '<br><small>' + esc(o.note) + '</small>' : '') +
        '<div class="actions">' + (o.status === 'pending' ? '<button data-a="pick">' + (isWholesale(o) && Number(o.paid) !== 1 ? 'รับของ (ต้องจ่ายก่อน)' : 'รับแล้ว') + '</button>' : '') + (Number(o.paid) === 1 ? '' : '<button data-a="pay">จ่ายแล้ว</button>') +
        (o.status === 'pending' ? '<button class="ghost" data-a="cancel">ยกเลิก</button>' : '') + '</div></div>';
    });
  });
  $('pickups').innerHTML = h || '<p>ไม่มีออเดอร์ค้าง</p>';
}
var planText = '';
function renderPlan() {
  var d = $('planDate').value; if (!d) { $('planOut').innerHTML = ''; return; }
  var r = Plan.build(orders, config.menu, config.settings, d), t = r.totals;
  planText = Plan.shoppingText(r, d);
  $('planOut').innerHTML = '<div class="card">ไม้หมูปิ้ง <b>' + t.skewers + '</b> ไม้ (ออเดอร์ ' + t.order_skewers + ' + หน้าร้าน ' + t.walkin_skewers + ')<br>' +
    'ข้าวเหนียว <b>' + t.rice + '</b> ถุง<br>หมูที่ต้องซื้อ <b>' + r.pork_kg + '</b> กก.<br>ข้าวเหนียวสาร <b>' + r.rice_kg_dry + '</b> กก.' +
    r.other.map(function (o) { return '<br>' + esc(o.name) + ' x' + o.qty; }).join('') + '</div>' +
    r.orders.map(function (o) { var items = []; try { items = JSON.parse(o.items_json || '[]'); } catch (e) {}
      return '<div class="card"><b>' + esc(String(o.pickup_at).slice(11, 16)) + ' ' + esc(custName(o.customer_id)) + '</b><br>' + items.map(function (l) { return esc(l.name) + ' x' + l.qty; }).join(', ') + '</div>'; }).join('') +
    (r.orders.length ? '' : '<p>ไม่มีออเดอร์วันนี้</p>');
}
$('planDate').onchange = renderPlan;
$('planCopy').onclick = function () {
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(planText).then(function () { showStatus('คัดลอกแล้ว'); }, function () { prompt('คัดลอกข้อความนี้', planText); });
  else prompt('คัดลอกข้อความนี้', planText);
};
function findOrder(id) { return orders.filter(function (o) { return o.order_id === id; })[0]; }
var payTarget = null, payPick = false;
$('pickups').onclick = function (e) {
  var b = e.target.closest('button'), d = e.target.closest('.card'); if (!b || !d) return;
  var o = findOrder(d.dataset.id); if (!o) return;
  var n = JSON.parse(JSON.stringify(o));
  if (b.dataset.a === 'pick') {
    if (Number(o.paid) === 1) { n.status = 'picked_up'; saveOrder(n); }
    else { payTarget = o; payPick = true; $('payTotal').textContent = o.total; $('payLater').hidden = isWholesale(o); $('payDlg').hidden = false; } // unpaid: collect payment first
  }
  else if (b.dataset.a === 'cancel') { if (confirm('ยกเลิกออเดอร์นี้?')) { n.status = 'cancelled'; saveOrder(n); } }
  else if (b.dataset.a === 'pay') { payTarget = o; payPick = false; $('payLater').hidden = true; $('payTotal').textContent = o.total; $('payDlg').hidden = false; }
};
$('payCancel').onclick = function () { payTarget = null; payPick = false; $('payDlg').hidden = true; };
$('payLater').onclick = function () { // picked up but unpaid: stays in the ค้างจ่าย group
  var o = payTarget; payTarget = null; payPick = false; $('payDlg').hidden = true;
  if (o && !isWholesale(o)) { var n = JSON.parse(JSON.stringify(o)); n.status = 'picked_up'; saveOrder(n); }
};
$('payCash').onclick = function () { var o = payTarget, pk = payPick; payTarget = null; payPick = false; $('payDlg').hidden = true; if (o) setPaid(o, 'cash', pk); };
$('payPp').onclick = function () {
  var o = payTarget, id = localStorage.getItem('promptpayId');
  if (!o) return;
  if (!id) { showStatus('ตั้งค่า PromptPay ID ก่อน', true); $('payDlg').hidden = true; openSettings(); return; }
  var data;
  try { data = PromptPay.payload(id, o.total); } catch (err) { showStatus(err.message, true); return; }
  var qr = qrcode(0, 'M'); qr.addData(data); qr.make();
  $('ppQr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
  $('ppTotal').textContent = o.total; $('ppMask').textContent = PromptPay.mask(id);
  ppSale = null; ppOrder = o; ppPick = payPick; payTarget = null; payPick = false; $('payDlg').hidden = true; $('ppDlg').hidden = false;
};

function refreshRecs() {
  var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
  if (!url || !navigator.onLine) return Promise.resolve();
  function get(a) { return Outbox.api(fetch.bind(window), url, Outbox.getBody(token, a)); }
  return Promise.all([get('customers'), get('orders')]).then(function (rs) {
    if (rs[0].ok) customers = Orders.mergeById(customers, rs[0].customers, 'customer_id');
    if (rs[1].ok) orders = Orders.mergeById(orders, rs[1].orders.map(function (o) { ['paid', 'total', 'cost_total', 'profit'].forEach(function (k) { o[k] = Number(o[k]) || 0; }); return o; }), 'order_id');
    saveLists(); renderCust(); renderPickups();
  }, function () {});
}
window.addEventListener('online', refreshRecs);
// ---- Slice 13: pre-order rounds (round = pickup date; cutoff = day before at cutoffTime, Thailand time) ----
function cutoffTime() { return Rounds.normCutoff(localStorage.getItem('cutoffTime')); }
var roundSkewers = 0;
function renderRound() {
  var d = $('planDate').value; if (!d) { $('roundOut').innerHTML = ''; roundSkewers = 0; return; }
  var r = Rounds.summary(orders, config.menu, d, Date.now(), cutoffTime()); roundSkewers = r.skewers;
  $('roundOut').innerHTML = '<div class="card"><b>รอบรับ ' + esc(d) + '</b> ' +
    (r.closed ? '<b style="color:#c0392b">ปิดรับแล้ว</b>' : '<b style="color:#27ae60">เปิดรับ</b>') +
    ' <small>(ปิด ' + esc(Rounds.thDate(r.cutoff_ms)) + ' ' + esc(cutoffTime()) + ')</small><br>' +
    'ออเดอร์ <b>' + r.orders + '</b> · ไม้รวม <b>' + r.skewers + '</b> (ปลีก ' + r.skewers_normal + ' / ส่ง ' + r.skewers_ws + ') · ข้าวเหนียว <b>' + r.rice + '</b> ถุง' +
    r.by_item.map(function (b) { return '<br>' + esc(b.name) + (b.ws ? ' [ส่ง]' : '') + ' x' + b.qty; }).join('') +
    r.other.map(function (b) { return '<br>' + esc(b.name) + ' x' + b.qty; }).join('') + '</div>';
}
function updCutWarn() {
  var pk = String($('oPickup').value || '').slice(0, 10);
  $('oCutWarn').hidden = !(pk && Rounds.isPastCutoff(pk, Date.now(), cutoffTime()));
}
$('oPickup').onchange = updCutWarn; $('oPickup').oninput = updCutWarn;
$('ordNew').addEventListener('click', updCutWarn);
$('planDate').addEventListener('change', renderRound);
$('roundSim').onclick = function () {
  renderRound();
  if (!roundSkewers) { showStatus('ไม่มีไม้ในรอบนี้', true); return; }
  $('simBox').open = true;
  if (!$('simIn').innerHTML) simReset();
  var i = document.querySelector('#simIn input[data-k="volume"]'); if (i) { i.value = roundSkewers; simRender(); }
  showStatus('ส่งยอด ' + roundSkewers + ' ไม้ไปเครื่องคิดกำไรแล้ว (ดูในแท็บรายงาน)');
};
