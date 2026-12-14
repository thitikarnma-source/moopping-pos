(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Outbox = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // storage: { add(sale), all(), remove(sale_id), count() } (all may return Promises)
  // send(sale) -> Promise<{ok:boolean,...}>
  function createSyncer(storage, send) {
    var running = null;
    var failures = 0;
    function run() {
      return Promise.resolve(storage.all()).then(function (list) {
        var sent = 0, failed = 0, rejected = 0, errors = [];
        return list.reduce(function (p, sale) {
          return p.then(function () {
            if (failed) return; // network error: stop the pass
            return Promise.resolve().then(function () { return send(sale); }).then(function (res) {
              if (res && res.ok === true) return Promise.resolve(storage.remove(sale.sale_id)).then(function () { sent++; });
              // Server answered with an error: record it on the item and carry on with the next one.
              rejected++;
              var msg = String(res && res.error != null ? res.error : 'error');
              errors.push({ id: sale.sale_id, error: msg });
              sale.attempts = (Number(sale.attempts) || 0) + 1;
              sale.last_error = msg;
              return Promise.resolve(storage.add(sale)).then(function () {}, function () {});
            }, function () { failed++; });
          });
        }, Promise.resolve()).then(function () {
          failures = failed || rejected ? failures + 1 : 0;
          return { sent: sent, failed: failed, rejected: rejected, errors: errors, remaining: list.length - sent };
        });
      });
    }
    function sync() {
      if (running) return running; // no concurrent runs -> no duplicate sends
      running = run().then(function (r) { running = null; return r; }, function (e) { running = null; throw e; });
      return running;
    }
    function backoffMs() { return failures ? Math.min(30000 * Math.pow(2, failures), 300000) : 30000; }
    return { sync: sync, backoffMs: backoffMs };
  }

  // Outbox records: sales stay as-is (sale_id key, no type). customer/order records are wrapped
  // with a unique key per version so a later edit never races with an in-flight send.
  function makeRecord(type, rec) {
    return { type: type, sale_id: type + ':' + rec[type === 'order' ? 'order_id' : type === 'stock' ? 'stock_id' : 'customer_id'] + ':' + rec.updated_at,
      ts: rec.updated_at, record: rec };
  }
  function toBody(rec, token) {
    if (rec && (rec.type === 'customer' || rec.type === 'order' || rec.type === 'stock')) return { token: token, action: 'upsert', type: rec.type, record: rec.record };
    return { token: token, sale: rec };
  }

  // POST helper (text/plain => no CORS preflight). Token only ever goes in the body, never the URL.
  function api(fetchFn, url, body) {
    return fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function getBody(token, what) { return { token: token, action: 'get', what: what }; }

  function idbStorage(idb) {
    var DB = 'pos-db', STORE = 'outbox';
    var dbp = null;
    function db() {
      if (!dbp) dbp = new Promise(function (res, rej) {
        var r = idb.open(DB, 1);
        r.onupgradeneeded = function () { r.result.createObjectStore(STORE, { keyPath: 'sale_id' }); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
      return dbp;
    }
    function tx(mode, fn) {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          var t = d.transaction(STORE, mode), req = fn(t.objectStore(STORE));
          t.oncomplete = function () { res(req && req.result); };
          t.onerror = t.onabort = function () { rej(t.error); };
        });
      });
    }
    return {
      add: function (s) { return tx('readwrite', function (st) { return st.put(s); }); },
      all: function () { return tx('readonly', function (st) { return st.getAll(); }).then(function (l) { return (l || []).sort(function (a, b) { return a.ts < b.ts ? -1 : 1; }); }); },
      remove: function (id) { return tx('readwrite', function (st) { return st.delete(id); }); },
      count: function () { return tx('readonly', function (st) { return st.count(); }); }
    };
  }
  return { createSyncer: createSyncer, idbStorage: idbStorage, makeRecord: makeRecord, toBody: toBody, api: api, getBody: getBody };
});
