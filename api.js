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
function showStatus(msg, bad) { $('status').textContent = msg; $('status').style.color = bad ? '#c0392b' : '#27ae60'; }
// skewers already sold today on this device (for amortising the stall wage)
function today() {
  var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function loadList(k) { try { var l = JSON.parse(localStorage.getItem(k)); if (Array.isArray(l)) return l; } catch (e) {} return []; }
var customers = loadList('customers'), orders = loadList('orders');
function saveLists() { localStorage.setItem('customers', JSON.stringify(customers)); localStorage.setItem('orders', JSON.stringify(orders)); }
function nowIso() { return new Date().toISOString(); }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function todayKey() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function tomorrowKey() { var d = new Date(); d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
