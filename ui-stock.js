// ---- Slice 8: daily stock ----
var stockRecs = loadList('stock'), ST_F = [['produced', 'ผลิต'], ['sent', 'ส่งไปสาขา (0 = ไม่ส่ง ใช้ยอดผลิตเป็นฐาน)'], ['sold_stall', 'ขายหน้าร้าน (POS)'], ['sold_orders', 'ขายตามออเดอร์ (รับแล้ว)'], ['leftover', 'เหลือ'], ['spoiled', 'เสีย']];
function saveStockRecs() { localStorage.setItem('stock', JSON.stringify(stockRecs)); }
function stockRec(date) { return stockRecs.filter(function (s) { return s.date === date && s.branch === 'main'; })[0]; }
function stVals() {
  var f = { note: $('stNote').value.trim() };
  ST_F.forEach(function (x) { f[x[0]] = Math.max(0, parseInt($('st_' + x[0]).value, 10) || 0); });
  return f;
}
function renderStockCalc() {
  var c = Stock.check(stVals(), config.settings);
  $('stCalc').innerHTML = 'ส่วนต่าง (ส่ง หรือผลิตถ้าไม่ได้ส่ง − ขาย − เหลือ − เสีย) <b>' + c.variance + '</b> ไม้<br>ต้นทุนของเสีย <b>' + c.spoilage_cost.toFixed(2) + '</b> บาท' +
    c.warnings.map(function (w) { return '<br><span style="color:#c0392b;font-weight:bold">' + esc(w) + '</span>'; }).join('');
}
function loadStockForm() {
  var date = $('stDate').value || todayKey(), r = stockRec(date);
  var h = '';
  ST_F.forEach(function (x) {
    h += '<div class="row"><span class="n">' + x[1] + '</span><button data-st="' + x[0] + '" data-d="-1">−</button>' +
      '<input id="st_' + x[0] + '" type="number" inputmode="numeric" min="0" style="width:80px;font-size:20px;text-align:center">' +
      '<button data-st="' + x[0] + '" data-d="1">+</button></div>';
  });
  $('stFields').innerHTML = h;
  ST_F.forEach(function (x) { $('st_' + x[0]).value = r ? Number(r[x[0]]) || 0 : 0; });
  if (!r) { // prefill sold figures; everything else is entered by hand
    $('st_sold_stall').value = Stock.tallyGet(loadTally(), date);
    $('st_sold_orders').value = Stock.orderSkewers(orders, config.menu, date);
  }
  $('stNote').value = r ? r.note || '' : '';
  var y = new Date(date + 'T00:00:00'); y.setDate(y.getDate() - 1);
  var yr = stockRec(Stock.dateKey(y));
  $('stPrev').textContent = yr ? 'เหลือเมื่อวาน ' + (Number(yr.leftover) || 0) + ' ไม้ (ไม่ยกมาอัตโนมัติ ตรวจความสดก่อนใช้)' : 'ไม่มีข้อมูลเมื่อวาน';
  renderStockCalc();
}
function renderStockList() {
  var l = stockRecs.filter(function (s) { return s.branch === 'main'; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 7);
  $('stList').innerHTML = l.map(function (s) {
    var v = Number(s.variance) || 0;
    return '<div class="card" data-date="' + esc(s.date) + '"><b>' + esc(s.date) + '</b> ผลิต ' + (Number(s.produced) || 0) + ' ส่ง ' + (Number(s.sent) || 0) +
      ' ขาย ' + ((Number(s.sold_stall) || 0) + (Number(s.sold_orders) || 0)) + ' เหลือ ' + (Number(s.leftover) || 0) + ' เสีย ' + (Number(s.spoiled) || 0) +
      (v ? ' <span style="color:#c0392b">ยอดไม่ตรง ' + v + ' ไม้</span>' : '') + '</div>';
  }).join('') || '<p>ยังไม่มีข้อมูล</p>';
}
$('stDate').onchange = loadStockForm;
$('stList').onclick = function (e) { var d = e.target.closest('.card'); if (d) { $('stDate').value = d.dataset.date; loadStockForm(); } };
$('stFields').onclick = function (e) {
  var b = e.target.closest('button'); if (!b) return;
  var i = $('st_' + b.dataset.st); i.value = Math.max(0, (parseInt(i.value, 10) || 0) + +b.dataset.d); renderStockCalc();
};
$('stFields').oninput = renderStockCalc;
$('stNote').oninput = renderStockCalc;
$('stSave').onclick = function () {
  var date = $('stDate').value; if (!date) { showStatus('เลือกวันที่', true); return; }
  var r = Stock.makeRecord(date, 'main', stVals(), nowIso());
  stockRecs = Orders.mergeById(stockRecs.map(function (s) { s.stock_id = s.stock_id || s.date + '_' + s.branch; return s; }), [r], 'stock_id');
  saveStockRecs(); renderStockList(); renderStockCalc(); enqueue('stock', r); showStatus('บันทึกสต็อกแล้ว');
};
function refreshStock() {
  var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
  renderStockList();
  if (!url || !navigator.onLine) return Promise.resolve();
  return Outbox.api(fetch.bind(window), url, Outbox.getBody(token, 'stock')).then(function (r) {
    if (!r.ok) return;
    stockRecs = Orders.mergeById(stockRecs, r.stock.map(function (s) { ['produced', 'sent', 'sold_stall', 'sold_orders', 'leftover', 'spoiled', 'variance'].forEach(function (k) { s[k] = Number(s[k]) || 0; }); return s; }), 'stock_id');
    saveStockRecs(); renderStockList();
  }, function () {});
}
