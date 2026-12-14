var LABELS = {
  pork_per_kg: 'ราคาหมู บาท/กก.', skewer_g: 'น้ำหนักต่อไม้ (กรัม)', nonpork_per_skewer: 'ต้นทุนอื่นที่ไม่ใช่หมู บาท/ไม้',
  labour_skewering: 'ค่าเสียบไม้ บาท/ไม้', labour_grilling: 'ค่าปิ้ง บาท/ไม้',
  stall_wage_per_day: 'ค่าแรงคนขายหน้าร้าน บาท/วัน (ค่าตัวอย่าง ต้องแก้)', rice_cost_per_bag: 'ต้นทุนข้าวเหนียว บาท/ถุง',
  profit_floor: 'กำไรขั้นต่ำ บาท/ไม้',
  pork_trim_loss_pct: 'หมูเสียตอนตัดแต่ง % (ค่าตัวอย่าง ต้องแก้)', rice_bags_per_kg_dry: 'ข้าวเหนียวสาร 1 กก. ได้กี่ถุง',
  expected_walkin_skewers_per_day: 'ไม้ที่คาดว่าขายหน้าร้านต่อวัน (บวกเพิ่มจากออเดอร์)', expected_walkin_rice_per_day: 'ข้าวเหนียวที่คาดว่าขายหน้าร้านต่อวัน (ถุง)',
  safety_margin_pct: 'เผื่อเพิ่ม % (แผนผลิต)'
};
function openSettings() {
  $('urlIn').value = localStorage.getItem('apiUrl') || '';
  $('tokenIn').value = localStorage.getItem('apiToken') || '';
  $('ppIdIn').value = localStorage.getItem('promptpayId') || '';
  $('wsTiersIn').value = Wholesale.tiersToText(wsTiers());
  $('cutoffIn').value = cutoffTime();
  $('lapsedDaysIn').value = lapsedDays(); $('lapsedMsgIn').value = lapsedMsg();
  draftMenu = JSON.parse(JSON.stringify(config.menu));
  renderMenuEd(); renderCostEd();
  $('tokenIn').type = 'password'; $('tokShow').textContent = 'แสดง';
  updConn();
  $('setDlg').hidden = false;
}
function updConn() {
  var ok = !!(localStorage.getItem('apiUrl') && localStorage.getItem('apiToken'));
  var c = $('connStatus'); c.className = 'conn ' + (ok ? 'ok' : 'no');
  c.textContent = ok ? '✅ เชื่อมต่อระบบหลังบ้านแล้ว' : '⚠️ ยังไม่ได้เชื่อมต่อ (ใส่ URL และ Token หรือเปิดลิงก์ตั้งค่า)';
}
$('tokShow').onclick = function () { var t = $('tokenIn'); var h = t.type === 'password'; t.type = h ? 'text' : 'password'; this.textContent = h ? 'ซ่อน' : 'แสดง'; };
var draftMenu = [];
function renderMenuEd() {
  $('menuEd').innerHTML = draftMenu.map(function (m, i) {
    return '<div class="medit" data-i="' + i + '" style="border-bottom:1px solid #ddd;padding:4px 0">' +
      '<input data-f="name" value="' + esc(m.name) + '" placeholder="ชื่อ" style="width:35%"> ' +
      '<input data-f="unit_price" type="number" value="' + m.unit_price + '" style="width:18%"> ' +
      '<select data-f="kind">' + ['skewer', 'rice', 'other'].map(function (k) { return '<option' + (m.kind === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select> ' +
      '<label><input data-f="active" type="checkbox"' + (m.active !== false ? ' checked' : '') + '>ขาย</label><br>' +
      'โปร: <input data-f="pq" type="number" value="' + (m.promo ? m.promo.qty : '') + '" placeholder="ชิ้น" style="width:15%"> ชิ้น ' +
      '<input data-f="pp" type="number" value="' + (m.promo ? m.promo.price : '') + '" placeholder="บาท" style="width:15%"> บาท ' +
      (m.kind === 'other' ? 'ต้นทุน <input data-f="cost" type="number" value="' + (m.cost || 0) + '" style="width:15%">' : '') + '</div>';
  }).join('');
}
function readMenuEd() {
  var rows = document.querySelectorAll('#menuEd .medit');
  Array.prototype.forEach.call(rows, function (r) {
    var m = draftMenu[+r.dataset.i];
    function f(n) { return r.querySelector('[data-f="' + n + '"]'); }
    m.name = f('name').value.trim() || m.name;
    m.unit_price = Number(f('unit_price').value) || 0;
    m.kind = f('kind').value;
    m.active = f('active').checked;
    var q = Number(f('pq').value), pr = f('pp').value;
    m.promo = q > 0 && pr !== '' ? { qty: q, price: Number(pr) } : null;
    if (f('cost')) m.cost = Number(f('cost').value) || 0;
  });
}
function renderCostEd() {
  $('costEd').innerHTML = Object.keys(LABELS).map(function (k) {
    return '<label>' + LABELS[k] + '<input data-c="' + k + '" type="number" step="any" value="' + config.settings[k] + '"></label>';
  }).join('');
  updCostPreview();
}
function readCostEd() {
  var o = {};
  document.querySelectorAll('#costEd input').forEach(function (i) { o[i.dataset.c] = i.value; });
  return Cost.normalize(o);
}
function updCostPreview() {
  var s = readCostEd(), c = Cost.costPerSkewer(s);
  $('costPreview').textContent = 'ต้นทุนต่อไม้ (ไม่รวมค่าแรงหน้าร้าน) ' + c.toFixed(2) + ' บาท | กำไรที่ 7 บาท ' + (7 - c).toFixed(2) + ' | 3 ไม้ 20 บาท ' + (20 / 3 - c).toFixed(2);
}
$('costEd').oninput = updCostPreview;
$('menuAdd').onclick = function () {
  readMenuEd();
  draftMenu.push({ id: 'item' + Date.now().toString(36), name: 'รายการใหม่', unit_price: 0, kind: 'other', active: true, promo: null, cost: 0 });
  renderMenuEd();
};
$('menuEd').onchange = function (e) { if (e.target.dataset.f === 'kind') { readMenuEd(); renderMenuEd(); } };
$('settingsBtn').onclick = openSettings;
$('setCancel').onclick = function () { $('setDlg').hidden = true; };
$('setSave').onclick = function () {
  localStorage.setItem('apiUrl', $('urlIn').value.trim());
  localStorage.setItem('apiToken', $('tokenIn').value.trim());
  localStorage.setItem('promptpayId', $('ppIdIn').value.replace(/[^0-9]/g, ''));
  var wt = Wholesale.parseTiers($('wsTiersIn').value);
  localStorage.setItem('wsTiers', wt.length ? Wholesale.tiersToText(wt) : '');
  localStorage.setItem('cutoffTime', Rounds.normCutoff($('cutoffIn').value));
  localStorage.setItem('lapsedDays', String(Math.max(1, Math.round(Number($('lapsedDaysIn').value)) || 30)));
  localStorage.setItem('lapsedMsg', $('lapsedMsgIn').value.trim() || CrmLapsed.DEFAULT_MSG);
  readMenuEd();
  config = { menu: draftMenu, settings: readCostEd() };
  saveVer++;
  cacheConfig(); localStorage.setItem('configDirty', '1');
  renderMenuEd(); cart = {}; renderMenu(); render();
  $('setDlg').hidden = true;
  pushConfig();
};
