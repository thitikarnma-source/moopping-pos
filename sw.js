const C='pos-v18';
const FILES=['./','index.html','defaults.js','api.js','sync.js','ui-sale.js','ui-crm.js','ui-stock.js','ui-report.js','ui-settings.js','app.js','pricing.js','cost.js','outbox.js','orders.js','wholesale.js','crm-lapsed.js','plan.js','rounds.js','stock.js','report.js','simulator.js','ui-sim.js','promptpay.js','vendor/qrcode.js','style.css','manifest.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  if(new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(res=>{
    const copy=res.clone();caches.open(C).then(c=>c.put(e.request,copy));return res;
  }).catch(()=>caches.match('index.html'))));
});
