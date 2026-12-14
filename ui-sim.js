// ---- Slice 12: cost-profit simulator UI (not saved unless "ใช้ค่านี้") ----
var SIM_FIELDS = [
  ['pork_per_kg', 'ราคาหมู ฿/กก.'], ['skewer_g', 'กรัมต่อไม้'], ['trim_pct', '% สูญเสียเนื้อ'],
  ['nonpork', 'ค่าเครื่องปรุง/ไม้ ฿'], ['labour_per_skewer', 'ค่าแรงทำต่อไม้ ฿'], ['sell', 'ราคาขายปลีก ฿/ไม้'],
  ['wholesale', 'ราคาขายส่ง ฿/ไม้'], ['labour_day', 'ค่าแรงต่อวัน ฿'], ['stall_wage_day', 'ค่าจ้างคนเฝ้าร้านต่อวัน ฿'],
  ['volume', 'ไม้ต่อวัน'], ['days', 'วันขายต่อเดือน']
];
function simRead() {
  var o = {};
  document.querySelectorAll('#simIn input').forEach(function (i) { o[i.dataset.k] = i.value === '' ? 0 : Number(i.value); });
  o.floor = config.settings.profit_floor;
  return o;
}
function simFill(inp) {
  $('simIn').innerHTML = SIM_FIELDS.map(function (f) {
    return '<label>' + f[1] + '<input data-k="' + f[0] + '" type="number" step="any" value="' + inp[f[0]] + '"></label>';
  }).join('');
  simRender();
}
function simReset() { simFill(Simulator.fromSettings(config.settings, 7, 6.5)); }
function simFmt(x) { return (x < 0 ? '-' : '') + '฿' + Math.abs(x).toLocaleString('th-TH', { maximumFractionDigits: 2, minimumFractionDigits: 2 }); }
function simInt(x) { return x === null ? 'ไม่คุ้มที่ราคานี้' : x.toLocaleString('th-TH') + ' ไม้/วัน'; }
function simFlag(ok) { return '<b style="color:' + (ok ? '#27ae60' : '#c0392b') + '">' + (ok ? 'ถึงเกณฑ์' : 'ต่ำกว่าเกณฑ์') + '</b>'; }
function simRender() {
  var inp = simRead(), r = Simulator.simulate(inp), t = Simulator.sensitivity(inp);
  var h = '<div class="card"><b>ต้นทุนต่อไม้ ' + simFmt(r.cost_per_skewer) + '</b> <small>(รวมค่าแรง/คนเฝ้าร้านเฉลี่ย ' + simFmt(r.wage_share) + ')</small><br>' +
    '<small>เกณฑ์กำไรขั้นต่ำ ' + simFmt(r.floor) + '/ไม้</small></div>' +
    '<div class="card"><b>ปลีก</b> กำไร/ไม้ ' + simFmt(r.profit_retail) + ' ' + simFlag(r.ok_retail) + '<br>วัน ' + simFmt(r.profit_day) + ' · เดือน ' + simFmt(r.profit_month) + '<br><small>จุดคุ้มทุน ' + simInt(r.breakeven_retail) + '</small></div>' +
    '<div class="card"><b>ส่ง</b> กำไร/ไม้ ' + simFmt(r.profit_wholesale) + ' ' + simFlag(r.ok_wholesale) + '<br>วัน ' + simFmt(r.profit_day_wholesale) + ' · เดือน ' + simFmt(r.profit_month_wholesale) + '<br><small>จุดคุ้มทุน ' + simInt(r.breakeven_wholesale) + '</small></div>';
  h += '<div class="card"><b>กำไร/ไม้ ตามราคาหมู × ราคาขาย</b><table style="width:100%;text-align:center"><tr><th>หมู ฿/กก.</th>' +
    t.prices.map(function (p) { return '<th>' + p + '฿</th>'; }).join('') + '</tr>' +
    t.rows.map(function (row) {
      return '<tr><td>' + row.pork_per_kg + '</td>' + row.profits.map(function (p) {
        return '<td style="color:' + (p >= r.floor - 1e-9 ? '#27ae60' : '#c0392b') + '">' + p.toFixed(2) + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</table></div>';
  $('simOut').innerHTML = h;
}
$('simIn').oninput = simRender;
$('simReset').onclick = simReset;
$('simBox').ontoggle = function () { if ($('simBox').open && !$('simIn').innerHTML) simReset(); };
$('simApply').onclick = function () {
  if (!confirm('เขียนค่าที่จำลองนี้ลงตั้งค่าต้นทุนจริง (ราคาหมู กรัม % เสีย เครื่องปรุง ค่าแรง ค่าคนเฝ้าร้าน)?')) return;
  var patch = Simulator.toSettings(simRead()), s = {};
  Object.keys(config.settings).forEach(function (k) { s[k] = config.settings[k]; });
  Object.keys(patch).forEach(function (k) { s[k] = patch[k]; });
  config = { menu: config.menu, settings: Cost.normalize(s) };
  saveVer++;
  cacheConfig(); localStorage.setItem('configDirty', '1');
  renderMenu(); render();
  pushConfig();
};
