/*
 * Shopping cart for prints (watercolor portrait prints and kesubah prints).
 * Kept in this browser only (localStorage); prices here are for display —
 * the server (api/create-checkout-session.js) re-checks every title, size and price.
 *
 *   Cart.add({ product, artwork, size, price, qty, image, url })
 *   Cart.items()  Cart.count()  Cart.subtotal()  Cart.setQty(key, n)  Cart.remove(key)  Cart.clear()
 *   Cart.toast(message)  — small "Added to cart" note with a link to /cart
 *
 * Any element with [data-cart-link] is shown only when the cart has something in it
 * (add data-cart-always to keep it visible); [data-cart-count] shows the number of prints.
 */
(function () {
  var KEY = 'aba-cart-v1';
  var MAX_QTY = 5, MAX_LINES = 10;
  var memory = [];

  // Current print prices (keep in step with PRICES in api/create-checkout-session.js), so a cart
  // saved in this browser before a price change shows what checkout will actually charge.
  var PRICES = { watercolor: { '10 × 14': 79, '14 × 20': 129, '18 × 26': 199 }, kesubah: { '12 × 18': 300 } };
  // Paintings with their own prices (keep in step with SPECIAL_PRICES in api/create-checkout-session.js).
  var SPECIAL_PRICES = { 'Nesivos Shalom': { '10 × 14': 10, '14 × 20': 10, '18 × 26': 10 } };
  // Paintings offered in fewer sizes (keep in step with PRINT_SKUS in api/_finerworks.js).
  var ONLY_SIZES = {};  // e.g. { 'Painting title': ['10 × 14'] }
  function offered(it) {
    if (it.product === 'kesubah') return false;  // kesubahs are painted to order now, not sold as prints
    var only = (it.product || 'watercolor') === 'watercolor' && ONLY_SIZES[it.artwork];
    return !only || only.indexOf(it.size) !== -1;
  }

  function read() {
    var v;
    try { v = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(v)) v = []; }
    catch (e) { v = memory.slice(); }
    v = v.filter(offered);
    v.forEach(function (it) {
      var product = it.product || 'watercolor';
      var p = (product === 'watercolor' && SPECIAL_PRICES[it.artwork]) || PRICES[product];
      if (p && p[it.size]) it.price = p[it.size];
    });
    return v;
  }
  function write(items) {
    memory = items.slice();
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* private mode: keep in memory */ }
    render();
    try { window.dispatchEvent(new CustomEvent('cart:change', { detail: items })); } catch (e) {}
  }
  function keyOf(it) { return [it.product, it.artwork, it.size].join('|'); }

  var Cart = {
    MAX_QTY: MAX_QTY,
    items: function () { return read(); },
    count: function () { return read().reduce(function (n, it) { return n + (it.qty || 1); }, 0); },
    subtotal: function () { return read().reduce(function (n, it) { return n + it.price * (it.qty || 1); }, 0); },
    add: function (item) {
      var items = read(), k = keyOf(item);
      var found = items.filter(function (it) { return it.key === k; })[0];
      if (found) found.qty = Math.min(MAX_QTY, found.qty + (item.qty || 1));
      else {
        if (items.length >= MAX_LINES) return false;
        items.push({ key: k, product: item.product || 'watercolor', artwork: item.artwork, size: item.size,
                     price: Number(item.price), qty: Math.min(MAX_QTY, item.qty || 1), image: item.image || '',
                     thumb: item.thumb || item.image || '', url: item.url || '' });
      }
      write(items);
      return true;
    },
    setQty: function (k, n) {
      var items = read();
      items.forEach(function (it) { if (it.key === k) it.qty = Math.max(1, Math.min(MAX_QTY, n)); });
      write(items);
    },
    remove: function (k) { write(read().filter(function (it) { return it.key !== k; })); },
    clear: function () { write([]); },
    toast: function (message) {
      var t = document.getElementById('cart-toast');
      if (!t) {
        t = document.createElement('div');
        t.id = 'cart-toast';
        t.setAttribute('role', 'status');
        document.body.appendChild(t);
      }
      t.innerHTML = '<span>' + message + '</span><a href="/cart">View cart &rarr;</a>';
      t.classList.add('show');
      clearTimeout(t._timer);
      t._timer = setTimeout(function () { t.classList.remove('show'); }, 5000);
    }
  };

  function render() {
    var n = Cart.count();
    document.querySelectorAll('[data-cart-count]').forEach(function (el) { el.textContent = n; });
    document.querySelectorAll('[data-cart-link]').forEach(function (el) {
      el.hidden = !n && !el.hasAttribute('data-cart-always');
      el.setAttribute('aria-label', 'Cart, ' + n + (n === 1 ? ' print' : ' prints'));
    });
  }

  var style = document.createElement('style');
  style.textContent =
    '[data-cart-link][hidden]{display:none!important}' +
    '.cart-count{display:inline-flex;align-items:center;justify-content:center;min-width:1.45em;height:1.45em;margin-left:6px;padding:0 5px;border-radius:999px;background:#b88132;color:#fff;font:600 .72rem/1 "DM Sans",system-ui,sans-serif;letter-spacing:0;vertical-align:1px}' +
    '.nav-cart-mobile{display:none}' +
    '@media (max-width:1100px){.nav-cart-mobile{display:inline-flex;align-items:center;margin-left:auto;margin-right:14px;color:inherit;text-decoration:none;font:500 .82rem/1 "DM Sans",system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase}}' +
    '#cart-toast{position:fixed;left:50%;bottom:24px;z-index:10000;display:flex;align-items:center;gap:16px;padding:14px 20px;border-radius:999px;background:#271d19;color:#f5f0e8;font:500 .95rem/1.3 "DM Sans",system-ui,sans-serif;box-shadow:0 10px 30px rgba(39,29,25,.25);transform:translate(-50%,140%);opacity:0;transition:transform .3s ease,opacity .3s ease;max-width:calc(100% - 32px)}' +
    '#cart-toast.show{transform:translate(-50%,0);opacity:1}' +
    '#cart-toast a{color:#e3b56a;font-weight:600;white-space:nowrap;text-decoration:none}';
  document.head.appendChild(style);

  window.Cart = Cart;

  // After a Stripe payment, the thank-you page opens with ?order=success&session_id=cs_...
  // Tell the site the order is paid (/api/confirm-order), so it is sent on even if Stripe's
  // webhook never arrives. Safe to repeat: an order is never sent twice. Quiet for the buyer;
  // the page fires 'order:confirmed' with the short status for anything that wants it.
  (function () {
    var q = location.search;
    var m = /[?&]session_id=(cs_(?:test|live)_[A-Za-z0-9]+)/.exec(q);
    if (!m || !/[?&]order=success\b/.test(q)) return;
    var send = function (tries) {
      var again = function () { if (tries < 4) setTimeout(function () { send(tries + 1); }, 4000); };
      fetch('/api/confirm-order', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: m[1] }), keepalive: true
      }).then(function (r) { return r.json(); }).then(function (d) {
        try { window.dispatchEvent(new CustomEvent('order:confirmed', { detail: d })); } catch (e) {}
        if (!d || d.state === 'in_progress' || d.state === 'not_paid' || d.state === 'error') again();
      }).catch(again);
    };
    send(1);
  })();
  window.addEventListener('storage', function (e) { if (e.key === KEY) render(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();
