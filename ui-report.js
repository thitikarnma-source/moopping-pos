// ---- Slice 9: reports ----
var rpMode = 'day';
function rpKey() { return $('rpDate').value || ''; }
function rpSetMode(mode) {
  rpMode = mode;
  var t = Report.bangkokDay(new Date());
  $('rpDate').type = mode === 'month' ? 'month' : 'date';
  $('rpDate').value = mode === 'month' ? t.slice(0, 7) : t;
  $('rpDay').className = mode === 'day' ? 'on' : ''; $('rpMonth').className = mode === 'month' ? 'on' : '';
  loadReport();
}
function rpMoney(n) { return '฿' + (Number(n) || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 }); }
function rpBlock(title, b) {
  return '<div class="card"><b>' + title + '</b><br>ขาย ' + rpMoney(b.sales) + ' · กำไร ' + rpMoney(b.profit) + '<br><small>' + b.bills + ' บิล · หมูปิ้ง ' + b.skewers + ' ไม้ · ข้าวเหนียว ' + b.rice + '</small></div>';
}
function renderReport(r) {
  var t = r.totals;
  var h = '<div class="card"><div style="font-size:30px;font-weight:800">' + rpMoney(t.sales) + '</div>' +
    '<div>ต้นทุน ' + rpMoney(t.cost) + ' · <b style="color:#27ae60">กำไร ' + rpMoney(t.profit) + '</b></div>' +
    '<small>' + t.bills + ' บิล · หมูปิ้ง ' + t.skewers + ' ไม้ · ข้าวเหนียว ' + t.rice + '</small></div>' +
    rpBlock('หน้าร้าน (POS)', t.stall) + rpBlock('ออเดอร์ล่วงหน้า (รับแล้วและจ่ายแล้ว)', t.orders) +
    '<div class="card"><b>วิธีจ่าย</b><br>เงินสด ' + rpMoney(t.cash) + ' · QR พร้อมเพย์ ' + rpMoney(t.qr) + (t.other ? ' · ไม่ระบุ ' + rpMoney(t.other) : '') + '</div>';
  if (rpMode === 'month') h += '<div class="card"><b>ยอดขายรายวัน</b> <small>แท่ง = ยอดขาย, เส้นเขียว = กำไร</small>' + Report.chartSvg(r.days) + '</div>';
  $('rpOut').innerHTML = h;
}
function loadReport() {
  var rg = Report.range(rpMode, rpKey()), url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
  if (!rg) { $('rpOut').innerHTML = '<p>เลือกวันที่</p>'; return Promise.resolve(); }
  if (!url || !token || !navigator.onLine) { $('rpOut').innerHTML = '<p>ต้องต่อเน็ตเพื่อดูรายงาน</p>'; return Promise.resolve(); }
  $('rpOut').innerHTML = '<p>กำลังโหลด...</p>';
  var key = rpMode + rpKey();
  return Outbox.api(fetch.bind(window), url, { token: token, action: 'get', what: 'report', from: rg.from, to: rg.to }).then(function (r) {
    if (key !== rpMode + rpKey()) return; // stale response
    if (!r.ok) { $('rpOut').innerHTML = '<p style="color:#c0392b">โหลดรายงานไม่สำเร็จ</p>'; return; }
    renderReport(r);
  }, function () { $('rpOut').innerHTML = '<p>ต้องต่อเน็ตเพื่อดูรายงาน</p>'; });
}
$('rpDay').onclick = function () { rpSetMode('day'); };
$('rpMonth').onclick = function () { rpSetMode('month'); };
$('rpDate').onchange = loadReport;
$('rpGo').onclick = loadReport;
