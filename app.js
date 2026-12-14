// tabs
$('tabs').onclick = function (e) {
  var b = e.target.closest('button'); if (!b) return;
  ['viewSell', 'viewOrders', 'viewCust', 'viewStock', 'viewReport'].forEach(function (v) { $(v).hidden = v !== b.dataset.v; });
  Array.prototype.forEach.call($('tabs').children, function (x) { x.className = x === b ? 'on' : ''; });
  if (b.dataset.v === 'viewOrders') { renderPickups(); if (!$('planDate').value) $('planDate').value = tomorrowKey(); renderPlan(); renderRound(); }
  if (b.dataset.v === 'viewCust') renderCust();
  if (b.dataset.v === 'viewReport') rpSetMode(rpMode);
  if (b.dataset.v === 'viewStock') { if (!$('stDate').value) $('stDate').value = todayKey(); loadStockForm(); refreshStock(); }
};
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js');
renderToday(); renderMenu(); render(); updUi(); syncNow(); refreshConfig(); refreshRecs();
if (setupMsg) showStatus(setupMsg, setupMsg.indexOf('✅') < 0);
