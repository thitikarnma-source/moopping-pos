(function () {
  // one-tap setup link: #setup=<base64url JSON {url,token}> (fragment never leaves the device)
  var setupMsg = '';
  (function () {
    var m = /^#setup=([A-Za-z0-9_\-]+={0,2})$/.exec(location.hash || '');
    if (!m) return;
    try {
      var b = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
      var j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), function (c) { return c.charCodeAt(0); })));
      if (j && typeof j.url === 'string' && typeof j.token === 'string' && j.url && j.token) {
        localStorage.setItem('apiUrl', j.url.trim()); localStorage.setItem('apiToken', j.token.trim());
        setupMsg = 'ตั้งค่าเรียบร้อย ✅ พร้อมขาย';
      } else setupMsg = 'ลิงก์ตั้งค่าไม่ถูกต้อง';
    } catch (e) { setupMsg = 'ลิงก์ตั้งค่าไม่ถูกต้อง'; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  })();
  var $ = function (id) { return document.getElementById(id); };
  var cart = {}; // itemId -> qty
  var LABELS = {
    pork_per_kg: 'ราคาหมู บาท/กก.', skewer_g: 'น้ำหนักต่อไม้ (กรัม)', nonpork_per_skewer: 'ต้นทุนอื่นที่ไม่ใช่หมู บาท/ไม้',
    labour_skewering: 'ค่าเสียบไม้ บาท/ไม้', labour_grilling: 'ค่าปิ้ง บาท/ไม้',
    stall_wage_per_day: 'ค่าแรงคนขายหน้าร้าน บาท/วัน (ค่าตัวอย่าง ต้องแก้)', rice_cost_per_bag: 'ต้นทุนข้าวเหนียว บาท/ถุง',
    profit_floor: 'กำไรขั้นต่ำ บาท/ไม้',
    pork_trim_loss_pct: 'หมูเสียตอนตัดแต่ง % (ค่าตัวอย่าง ต้องแก้)', rice_bags_per_kg_dry: 'ข้าวเหนียวสาร 1 กก. ได้กี่ถุง',
    expected_walkin_skewers_per_day: 'ไม้ที่คาดว่าขายหน้าร้านต่อวัน (บวกเพิ่มจากออเดอร์)', expected_walkin_rice_per_day: 'ข้าวเหนียวที่คาดว่าขายหน้าร้านต่อวัน (ถุง)',
    safety_margin_pct: 'เผื่อเพิ่ม % (แผนผลิต)'
  };

  // ---- config (menu + cost settings): cached locally, Sheets is source of truth ----
  function loadConfig() {
    try {
      var c = JSON.parse(localStorage.getItem('config'));
      if (c && Array.isArray(c.menu)) return { menu: c.menu, settings: Cost.normalize(c.settings) };
    } catch (e) {}
    return { menu: JSON.parse(JSON.stringify(Pricing.DEFAULT_MENU)), settings: Cost.normalize(null) };
  }
  var config = loadConfig();
  function cacheConfig() { localStorage.setItem('config', JSON.stringify(config)); }
  function activeMenu() { return config.menu.filter(function (m) { return m.active !== false; }); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }
  function priced() { return Pricing.priceCart(config.menu, cart); }
  function total() { return priced().total; }
  function status(msg, bad) { $('status').textContent = msg; $('status').style.color = bad ? '#c0392b' : '#27ae60'; }

  // skewers already sold today on this device (for amortising the stall wage)
  function today() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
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
    status(msg);
    store.add(sale).then(function () { updUi(); syncNow(); }, function (err) { status('บันทึกในเครื่องไม่สำเร็จ: ' + err, true); });
  }
  $('cashOk').onclick = function () {
    var chg = Pricing.change(total(), parseInt(cashStr, 10) || 0);
    var sale = buildSale('cash');
    $('cashDlg').hidden = true;
    commit(sale, 'บันทึกแล้ว ทอน ' + chg + ' บาท');
  };

  var ppSale = null; renderToday();
  function openSettings() {
    $('urlIn').value = localStorage.getItem('apiUrl') || '';
    $('tokenIn').value = localStorage.getItem('apiToken') || '';
    $('ppIdIn').value = localStorage.getItem('promptpayId') || '';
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
  $('ppBtn').onclick = function () {
    if (!total()) return;
    var id = localStorage.getItem('promptpayId');
    if (!id) { status('ตั้งค่า PromptPay ID ก่อน', true); openSettings(); return; }
    var data;
    try { data = PromptPay.payload(id, total()); } catch (e) { status(e.message, true); openSettings(); return; }
    var qr = qrcode(0, 'M'); qr.addData(data); qr.make();
    $('ppQr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
    $('ppTotal').textContent = total();
    $('ppMask').textContent = PromptPay.mask(id);
    ppSale = buildSale('promptpay'); ppOrder = null;
    $('ppDlg').hidden = false;
  };
  var ppOrder = null, ppPick = false;
  $('ppToCash').onclick = function () {
    if (ppOrder || !ppSale) { status('สลับเป็นเงินสดได้เฉพาะการขายหน้าร้าน', true); return; }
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

  var store = Outbox.idbStorage(indexedDB);
  function send(sale) {
    var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
    if (!url) return Promise.resolve({ ok: false, error: 'no url' });
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Outbox.toBody(sale, token)) }).then(function (r) { return r.json(); });
  }
  var syncer = Outbox.createSyncer(store, send);
  function updUi() {
    var on = navigator.onLine;
    $('netBadge').textContent = on ? 'ออนไลน์' : 'ออฟไลน์';
    $('netBadge').className = 'badge ' + (on ? 'on' : 'off');
    store.count().then(function (n) { $('pendingBadge').textContent = n ? 'รอส่ง ' + n + ' รายการ' : 'ส่งครบแล้ว'; });
  }
  var timer = null, saveVer = 0, syncErrors = [];
  $('syncFail').onclick = function () { alert(syncErrors.map(function (e) { return e.id.split(':').slice(0, 2).join(':').slice(0, 24) + ' -> ' + e.error; }).join('\n')); };
  function schedule() { clearTimeout(timer); timer = setTimeout(syncNow, syncer.backoffMs()); }
  function syncNow() {
    return syncer.sync().then(function (r) {
      updUi();
      var bad = r.failed && navigator.onLine && localStorage.getItem('apiUrl');
      $('syncErr').textContent = bad ? 'ส่งไม่สำเร็จ จะลองใหม่อัตโนมัติ' : '';
      syncErrors = r.errors || [];
      $('syncFail').textContent = syncErrors.length ? 'ส่งไม่ได้ ' + syncErrors.length + ' รายการ (แตะดูสาเหตุ)' : '';
      schedule();
      return r;
    }, function () { updUi(); schedule(); });
  }
  $('syncBtn').onclick = syncNow;
  window.addEventListener('online', function () { updUi(); syncNow(); refreshConfig(); });
  window.addEventListener('offline', updUi);

  $('settingsBtn').onclick = openSettings;
  $('setCancel').onclick = function () { $('setDlg').hidden = true; };
  $('setSave').onclick = function () {
    localStorage.setItem('apiUrl', $('urlIn').value.trim());
    localStorage.setItem('apiToken', $('tokenIn').value.trim());
    localStorage.setItem('promptpayId', $('ppIdIn').value.replace(/[^0-9]/g, ''));
    readMenuEd();
    config = { menu: draftMenu, settings: readCostEd() };
    saveVer++;
    cacheConfig(); localStorage.setItem('configDirty', '1');
    renderMenuEd(); cart = {}; renderMenu(); render();
    $('setDlg').hidden = true;
    pushConfig();
  };

  function pushConfig() {
    var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
    if (!url || localStorage.getItem('configDirty') !== '1') return Promise.resolve();
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: token, action: 'saveConfig', menu: config.menu, settings: config.settings }) })
      .then(function (r) { return r.json(); }).then(function (r) {
        if (r.ok) { localStorage.removeItem('configDirty'); status('บันทึกเมนู/ต้นทุนลงชีตแล้ว'); } else status('บันทึกลงชีตไม่สำเร็จ: ' + r.error, true);
      }, function () { status('บันทึกในเครื่องแล้ว จะส่งขึ้นชีตเมื่อออนไลน์', true); });
  }
  function refreshConfig() {
    var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
    if (!url || !navigator.onLine) return Promise.resolve();
    if (localStorage.getItem('configDirty') === '1') return pushConfig(); // local edits win until pushed
    var ver = saveVer;
    return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 'action=config&token=' + encodeURIComponent(token || ''))
      .then(function (r) { return r.json(); }).then(function (r) {
        if (ver !== saveVer || localStorage.getItem('configDirty') === '1') return; // local save happened meanwhile
        if (r.ok && Array.isArray(r.menu) && r.menu.length) {
          config = { menu: r.menu, settings: Cost.normalize(r.settings) };
          cacheConfig(); renderMenu(); render();
        }
      }, function () {});
  }

  // ---- Slice 5: customers + advance orders ----
  function loadList(k) { try { var l = JSON.parse(localStorage.getItem(k)); if (Array.isArray(l)) return l; } catch (e) {} return []; }
  var customers = loadList('customers'), orders = loadList('orders');
  function saveLists() { localStorage.setItem('customers', JSON.stringify(customers)); localStorage.setItem('orders', JSON.stringify(orders)); }
  function nowIso() { return new Date().toISOString(); }
  function custName(id) { var c = customers.filter(function (x) { return x.customer_id === id; })[0]; return c ? c.name : '(ไม่พบลูกค้า)'; }
  function enqueue(type, rec) {
    return store.add(Outbox.makeRecord(type, rec)).then(function () { updUi(); syncNow(); }, function (err) { status('บันทึกในเครื่องไม่สำเร็จ: ' + err, true); });
  }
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

  // tabs
  $('tabs').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    ['viewSell', 'viewOrders', 'viewCust', 'viewStock'].forEach(function (v) { $(v).hidden = v !== b.dataset.v; });
    Array.prototype.forEach.call($('tabs').children, function (x) { x.className = x === b ? 'on' : ''; });
    if (b.dataset.v === 'viewOrders') { renderPickups(); if (!$('planDate').value) $('planDate').value = tomorrowKey(); renderPlan(); }
    if (b.dataset.v === 'viewCust') renderCust();
    if (b.dataset.v === 'viewStock') { if (!$('stDate').value) $('stDate').value = todayKey(); loadStockForm(); refreshStock(); }
  };

  // customers
  var editCust = null, custDone = null;
  function renderCust() {
    var l = Orders.searchCustomers(customers, $('custQ').value);
    $('custList').innerHTML = l.map(function (c) {
      return '<div class="card" data-id="' + esc(c.customer_id) + '"><b>' + esc(c.name) + '</b> <small>' + esc(c.phone || '') + '</small><br><small>' +
        esc([c.line_id && 'LINE ' + c.line_id, c.facebook && 'FB ' + c.facebook, c.note].filter(Boolean).join(' | ')) + '</small></div>';
    }).join('') || '<p>ยังไม่มีลูกค้า</p>';
  }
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
    if (!name) { status('ใส่ชื่อลูกค้า', true); return; }
    var c = JSON.parse(JSON.stringify(editCust));
    c.name = name; c.phone = Orders.normPhone($('cPhone').value); c.line_id = $('cLine').value.trim();
    c.facebook = $('cFb').value.trim(); c.note = $('cNote').value.trim();
    $('custDlg').hidden = true;
    saveCustomer(c);
    if (custDone) custDone(c);
  };

  // order form
  var oCart = {}, oCustomer = null;
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function renderOrderForm() {
    $('oCust').textContent = oCustomer ? 'ลูกค้า: ' + oCustomer.name + ' ' + (oCustomer.phone || '') : 'ยังไม่ได้เลือกลูกค้า';
    var q = $('oCustQ').value;
    $('oCustList').innerHTML = q ? Orders.searchCustomers(customers, q).slice(0, 5).map(function (c) {
      return '<button class="ghost" data-id="' + esc(c.customer_id) + '">' + esc(c.name) + ' ' + esc(c.phone || '') + '</button>';
    }).join('') : '';
    var p = Pricing.priceCart(config.menu, oCart);
    $('oCart').innerHTML = p.lines.map(function (l) {
      return '<div class="row"><span class="n">' + esc(l.name) + ' x' + l.qty + ' = ' + l.line_total + '</span>' +
        '<button data-d="-1" data-k="' + esc(l.id) + '">−</button><button data-d="1" data-k="' + esc(l.id) + '">+</button></div>';
    }).join('');
    $('oTotal').textContent = p.total;
  }
  $('ordNew').onclick = function () {
    oCart = {}; oCustomer = null; $('oCustQ').value = ''; $('oNote').value = ''; $('oPaid').checked = false; $('oMethod').value = 'cash';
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
  $('oCustList').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    oCustomer = customers.filter(function (c) { return c.customer_id === b.dataset.id; })[0]; $('oCustQ').value = ''; renderOrderForm();
  };
  $('oCustNew').onclick = function () { openCust(null, function (c) { oCustomer = c; renderOrderForm(); }); };
  $('oCancel').onclick = function () { $('ordDlg').hidden = true; };
  $('oSave').onclick = function () {
    var p = Pricing.priceCart(config.menu, oCart);
    if (!oCustomer) { status('เลือกลูกค้าก่อน', true); return; }
    if (!p.lines.length) { status('เลือกสินค้าก่อน', true); return; }
    if (!$('oPickup').value) { status('ใส่วัน-เวลารับ', true); return; }
    var cost = Math.round(Cost.saleCost(p.lines, config.settings, Cost.skewerCount(p.lines)) * 100) / 100, paid = $('oPaid').checked;
    var t = nowIso();
    $('ordDlg').hidden = true;
    saveOrder({ order_id: uuid(), customer_id: oCustomer.customer_id, created_at: t, pickup_at: $('oPickup').value,
      items_json: JSON.stringify(p.lines.map(function (l) { return { item: l.id, name: l.name, qty: l.qty, unit_price: l.unit_price, line_total: l.line_total }; })),
      total: p.total, cost_total: cost, profit: Math.round((p.total - cost) * 100) / 100, status: 'pending', paid: paid ? 1 : 0,
      payment_method: paid ? $('oMethod').value : '', note: $('oNote').value.trim(), branch: 'main' });
  };

  // pickup list
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function renderPickups() {
    var gs = Orders.groupPickups(orders, todayKey()), h = '';
    gs.forEach(function (g) {
      h += '<div class="dhead ' + g.kind + '">' + (g.kind === 'today' ? 'วันนี้ ' : g.kind === 'past' ? 'เลยกำหนด ' : g.kind === 'unpaid' ? 'รับของแล้ว ' : '') + esc(g.date) + ' (' + g.orders.length + ' ออเดอร์, ' + g.total + ' บาท)</div>';
      g.orders.forEach(function (o) {
        var items = []; try { items = JSON.parse(o.items_json || '[]'); } catch (e) {}
        h += '<div class="card" data-id="' + esc(o.order_id) + '"><b>' + esc(String(o.pickup_at).slice(11, 16)) + ' ' + esc(custName(o.customer_id)) + '</b><br>' +
          items.map(function (l) { return esc(l.name) + ' x' + l.qty; }).join(', ') + '<br>' + o.total + ' บาท ' +
          (Number(o.paid) === 1 ? '<span style="color:#27ae60">จ่ายแล้ว</span>' : '<span style="color:#c0392b">ยังไม่จ่าย</span>') +
          (o.note ? '<br><small>' + esc(o.note) + '</small>' : '') +
          '<div class="actions">' + (o.status === 'pending' ? '<button data-a="pick">รับแล้ว</button>' : '') + (Number(o.paid) === 1 ? '' : '<button data-a="pay">จ่ายแล้ว</button>') +
          (o.status === 'pending' ? '<button class="ghost" data-a="cancel">ยกเลิก</button>' : '') + '</div></div>';
      });
    });
    $('pickups').innerHTML = h || '<p>ไม่มีออเดอร์ค้าง</p>';
  }
  function tomorrowKey() { var d = new Date(); d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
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
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(planText).then(function () { status('คัดลอกแล้ว'); }, function () { prompt('คัดลอกข้อความนี้', planText); });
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
      else { payTarget = o; payPick = true; $('payTotal').textContent = o.total; $('payLater').hidden = false; $('payDlg').hidden = false; } // unpaid: collect payment first
    }
    else if (b.dataset.a === 'cancel') { if (confirm('ยกเลิกออเดอร์นี้?')) { n.status = 'cancelled'; saveOrder(n); } }
    else if (b.dataset.a === 'pay') { payTarget = o; payPick = false; $('payLater').hidden = true; $('payTotal').textContent = o.total; $('payDlg').hidden = false; }
  };
  $('payCancel').onclick = function () { payTarget = null; payPick = false; $('payDlg').hidden = true; };
  $('payLater').onclick = function () { // picked up but unpaid: stays in the ค้างจ่าย group
    var o = payTarget; payTarget = null; payPick = false; $('payDlg').hidden = true;
    if (o) { var n = JSON.parse(JSON.stringify(o)); n.status = 'picked_up'; saveOrder(n); }
  };
  $('payCash').onclick = function () { var o = payTarget, pk = payPick; payTarget = null; payPick = false; $('payDlg').hidden = true; if (o) setPaid(o, 'cash', pk); };
  $('payPp').onclick = function () {
    var o = payTarget, id = localStorage.getItem('promptpayId');
    if (!o) return;
    if (!id) { status('ตั้งค่า PromptPay ID ก่อน', true); $('payDlg').hidden = true; openSettings(); return; }
    var data;
    try { data = PromptPay.payload(id, o.total); } catch (err) { status(err.message, true); return; }
    var qr = qrcode(0, 'M'); qr.addData(data); qr.make();
    $('ppQr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
    $('ppTotal').textContent = o.total; $('ppMask').textContent = PromptPay.mask(id);
    ppSale = null; ppOrder = o; ppPick = payPick; payTarget = null; payPick = false; $('payDlg').hidden = true; $('ppDlg').hidden = false;
  };

  function refreshRecs() {
    var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
    if (!url || !navigator.onLine) return Promise.resolve();
    function get(a) { return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 'action=' + a + '&token=' + encodeURIComponent(token || '')).then(function (r) { return r.json(); }); }
    return Promise.all([get('customers'), get('orders')]).then(function (rs) {
      if (rs[0].ok) customers = Orders.mergeById(customers, rs[0].customers, 'customer_id');
      if (rs[1].ok) orders = Orders.mergeById(orders, rs[1].orders.map(function (o) { ['paid', 'total', 'cost_total', 'profit'].forEach(function (k) { o[k] = Number(o[k]) || 0; }); return o; }), 'order_id');
      saveLists(); renderCust(); renderPickups();
    }, function () {});
  }
  window.addEventListener('online', refreshRecs);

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
    var date = $('stDate').value; if (!date) { status('เลือกวันที่', true); return; }
    var r = Stock.makeRecord(date, 'main', stVals(), nowIso());
    stockRecs = Orders.mergeById(stockRecs.map(function (s) { s.stock_id = s.stock_id || s.date + '_' + s.branch; return s; }), [r], 'stock_id');
    saveStockRecs(); renderStockList(); renderStockCalc(); enqueue('stock', r); status('บันทึกสต็อกแล้ว');
  };
  function refreshStock() {
    var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
    renderStockList();
    if (!url || !navigator.onLine) return Promise.resolve();
    return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 'action=stock&token=' + encodeURIComponent(token || '')).then(function (r) { return r.json(); }).then(function (r) {
      if (!r.ok) return;
      stockRecs = Orders.mergeById(stockRecs, r.stock.map(function (s) { ['produced', 'sent', 'sold_stall', 'sold_orders', 'leftover', 'spoiled', 'variance'].forEach(function (k) { s[k] = Number(s[k]) || 0; }); return s; }), 'stock_id');
      saveStockRecs(); renderStockList();
    }, function () {});
  }

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js');
  renderMenu(); render(); updUi(); syncNow(); refreshConfig(); refreshRecs();
  if (setupMsg) status(setupMsg, setupMsg.indexOf('✅') < 0);
})();
