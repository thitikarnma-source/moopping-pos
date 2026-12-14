var store = Outbox.idbStorage(indexedDB);
function send(sale) {
  var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
  if (!url) return Promise.resolve({ ok: false, error: 'no url' });
  return Outbox.api(fetch.bind(window), url, Outbox.toBody(sale, token));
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
function pushConfig() {
  var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
  if (!url || localStorage.getItem('configDirty') !== '1') return Promise.resolve();
  return Outbox.api(fetch.bind(window), url, { token: token, action: 'saveConfig', menu: config.menu, settings: config.settings })
    .then(function (r) {
      if (r.ok) { localStorage.removeItem('configDirty'); showStatus('บันทึกเมนู/ต้นทุนลงชีตแล้ว'); } else showStatus('บันทึกลงชีตไม่สำเร็จ: ' + r.error, true);
    }, function () { showStatus('บันทึกในเครื่องแล้ว จะส่งขึ้นชีตเมื่อออนไลน์', true); });
}
function refreshConfig() {
  var url = localStorage.getItem('apiUrl'), token = localStorage.getItem('apiToken');
  if (!url || !navigator.onLine) return Promise.resolve();
  if (localStorage.getItem('configDirty') === '1') return pushConfig(); // local edits win until pushed
  var ver = saveVer;
  return Outbox.api(fetch.bind(window), url, Outbox.getBody(token, 'config'))
    .then(function (r) {
      if (ver !== saveVer || localStorage.getItem('configDirty') === '1') return; // local save happened meanwhile
      if (!r.ok || !Array.isArray(r.menu)) return;
      var hasMenu = r.menu.length > 0, hasSettings = !!r.settings && Object.keys(r.settings).length > 0;
      // Adopt whatever the server has; only the empty half falls back to the local config.
      if (hasMenu || hasSettings) {
        config = { menu: hasMenu ? r.menu : config.menu, settings: hasSettings ? Cost.normalize(r.settings) : config.settings };
        cacheConfig(); renderMenu(); render();
      }
      // Fresh/partly empty sheet: seed it (server values kept, Defaults only for the empty half).
      if (!hasMenu || !hasSettings) {
        cacheConfig(); localStorage.setItem('configDirty', '1'); return pushConfig();
      }
    }, function () {});
}
function enqueue(type, rec) {
  return store.add(Outbox.makeRecord(type, rec)).then(function () { updUi(); syncNow(); }, function (err) { showStatus('บันทึกในเครื่องไม่สำเร็จ: ' + err, true); });
}
