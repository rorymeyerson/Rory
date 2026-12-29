/* The private orders page (/login). Data and sign-in: api/owner.js. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var usd = function (n) { var c = Math.abs(n % 1) > 0.004; return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: c ? 2 : 0 }); };
  var DAY = 864e5, PAGE = 25;
  var data = null, tab = 'all', shown = PAGE;

  /* ---------- talking to the server ---------- */
  var call = window.OWNER_DEMO || function (body) {
    return fetch('/api/owner', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.ok) return d;
        var e = new Error(d.error || 'Something went wrong. Please try again.'); e.code = r.status; throw e;
      });
    });
  };

  /* ---------- sign in ---------- */
  var token = '';
  function view(name, problem) {
    data = null; document.title = 'Sign in | Art by Avigail';
    $('desk').hidden = true; $('signin').hidden = false;
    ['enter', 'ask', 'sent', 'choose'].forEach(function (v) { $(v).hidden = v !== name; });
    var p = $(name).querySelector('.problem'); if (p) p.textContent = problem || '';
  }
  function signin(problem) { $('password').value = ''; view('enter', problem); }
  function form(name, send) {
    $(name + '-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var b = this.querySelector('.btn'), p = $(name).querySelector('.problem');
      b.disabled = true; p.textContent = '';
      send().catch(function (x) { if (x.code === 410) view('ask', x.message); else p.textContent = x.message; }).then(function () { b.disabled = false; });
    });
  }
  form('enter', function () { return call({ do: 'enter', user: $('user').value, password: $('password').value }).then(function () { $('password').value = ''; return load(); }); });
  form('ask', function () { var email = $('email').value.trim(); return call({ do: 'link', email: email }).then(function () { view('sent'); $('sent-to').textContent = email; }); });
  form('choose', function () { return call({ do: 'choose', token: token, user: $('new-user').value, password: $('new-password').value }).then(function () { token = ''; $('new-password').value = ''; return load(); }); });
  $('show').addEventListener('change', function () { $('new-password').type = this.checked ? 'text' : 'password'; });
  $('leave').addEventListener('click', function () { call({ do: 'leave' }).catch(function () {}).then(function () { signin(); }); });

  /* ---------- loading ---------- */
  function load() {
    document.body.classList.add('busy');
    if (!data) { $('signin').hidden = true; $('desk').hidden = false; $('hello').textContent = ''; $('headline').textContent = 'Getting your orders…'; }
    return call().then(function (d) { var first = !data; data = d; draw(); if (first) window.scrollTo(0, 0); }).catch(function (x) {
      if (x.code === 401) signin();
      else if (data) toast(x.message);
      else { $('headline').textContent = 'Your orders didn’t load'; $('hello').textContent = x.message + ' Press Refresh to try again.'; }
    }).then(function () { document.body.classList.remove('busy'); });
  }
  $('refresh').addEventListener('click', function () { load().then(function () { if (data) toast('Up to date'); }); });
  // Coming back to the page later shows fresh orders
  var last = Date.now();
  document.addEventListener('visibilitychange', function () { if (!document.hidden && data && Date.now() - last > 5 * 60e3 && !$('order').open) load(); last = Date.now(); });

  /* ---------- helpers ---------- */
  var ART = ['Chafetz Chaim', 'Nesivos Shalom', 'Rabbi Lopiansky', 'Rabbi Dessler', 'Rabbi Jaeger', 'Rabbi Shmuelevitz', 'Rabbi Moshe Feinstein', 'Chazon Ish', 'Rav Chaim Kanievsky', 'Stories of Our Mountain', 'Sample Kesubah'];
  function pic(title) { return ART.indexOf(title) < 0 ? '<span class="blank"></span>' : '<img src="/assets/email/' + title.toLowerCase().replace(/ /g, '-') + '.jpg" alt="" loading="lazy">'; }
  function title(o) { return o.items[0].artwork + (o.items.length > 1 ? ' + ' + (o.items.length - 1) + ' more' : ''); }
  function kind(i) { return (i.product === 'original' ? 'Original painting' : i.size + ' in') + (i.qty > 1 ? ' × ' + i.qty : ''); }
  function day(t, long) {
    var d = new Date(t), now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (!long && t >= start) return 'Today';
    if (!long && t >= start - DAY) return 'Yesterday';
    return d.toLocaleDateString('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }
  var NAMES = { printing: 'Printing', shipped: 'On the way', delivered: 'Delivered', finished: 'Finished', yours: 'Needs you', failed: 'Not sent', sending: 'Sending', refunded: 'Refunded', cancelled: 'Cancelled', cancelling: 'Cancel requested', unknown: 'Sent to print' };
  function status(o) {
    if (o.test) return '<span class="st">Test</span>';
    if (o.held) return '<span class="st need">On hold</span>';
    var hot = o.flags.length && o.state !== 'failed';
    return '<span class="st ' + (hot ? 'need' : o.state) + '">' + (hot && o.flags[0].id === 'address' ? 'Check address' : hot && o.flags[0].id === 'late' ? 'Late' : hot ? 'Needs you' : NAMES[o.state]) + '</span>';
  }
  var real = function () { return data.orders.filter(function (o) { return !o.test; }); };
  function toast(t) { var el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(el.t); el.t = setTimeout(function () { el.classList.remove('show'); }, 2600); }

  /* ---------- the page ---------- */
  function draw() {
    $('signin').hidden = true; $('desk').hidden = false; document.title = 'Orders | Art by Avigail';
    var h = new Date().getHours(), all = real(), now = new Date();
    $('hello').textContent = 'Good ' + (h < 5 ? 'evening' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening') + ', ' + data.you;
    var needs = [];
    data.orders.forEach(function (o) { o.flags.forEach(function (f) { needs.push([o, f]); }); });
    $('headline').textContent = !data.orders.length ? 'No orders yet' : needs.length === 1 ? 'One thing needs you' : needs.length ? (['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][needs.length] || needs.length) + ' things need you' : 'Nothing needs you';
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var sum = function (l) { return l.reduce(function (n, o) { return n + o.paid - o.refunded; }, 0); };
    var count = function (s) { return all.filter(function (o) { return o.state === s; }).length; };
    $('now').innerHTML = [['Sold today', usd(sum(all.filter(function (o) { return o.date >= today; })))], ['Being printed', count('printing') + count('unknown')], ['On the way', count('shipped')]]
      .map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('');
    $('needs').innerHTML = needs.map(function (x) {
      var o = x[0], f = x[1], main = f.id === 'yours' || f.id === 'failed';
      return '<li>' + pic(o.items[0].artwork) + '<div><h2>' + esc(f.title) + '</h2><p>' + esc(f.text) + '</p><p>' + esc(title(o)) + ' for ' + esc(o.customer) + '</p></div>' +
        '<div class="do"><button class="btn" type="button" data-open="' + esc(o.id) + '">See the order</button><button class="btn quiet" type="button" data-clear="' + esc(o.id) + '" data-flag="' + esc(f.id) + '">' + (main ? 'Mark finished' : f.id === 'address' ? 'Address is fine' : 'Dismiss') + '</button></div></li>';
    }).join('');
    $('notes').hidden = !(data.notes || []).length; $('notes').textContent = (data.notes || []).join(' ');
    drawList(); drawMoney();
  }

  var TABS = [['all', 'All', function () { return true; }], ['need', 'Needs you', function (o) { return o.flags.length > 0; }], ['printing', 'Printing', function (o) { return /printing|sending|unknown|cancelling/.test(o.state); }],
    ['shipped', 'On the way', function (o) { return o.state === 'shipped'; }], ['done', 'Done', function (o) { return /delivered|finished|refunded|cancelled/.test(o.state); }]];
  function matching() {
    var q = $('search').value.trim().toLowerCase().split(/\s+/), t = TABS.filter(function (x) { return x[0] === tab; })[0];
    return data.orders.filter(function (o) {
      var hay = [o.number, o.customer, o.email, o.phone, o.to && [o.to.name, o.to.line1, o.to.city, o.to.state, o.to.zip].join(' '), NAMES[o.state], o.items.map(function (i) { return i.artwork + ' ' + i.size; }).join(' '), o.tracking.map(function (s) { return s.number; }).join(' ')].join(' ').toLowerCase();
      return t[2](o) && q.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }
  function drawList() {
    $('tabs').innerHTML = TABS.map(function (t) { return '<button type="button" data-tab="' + t[0] + '" aria-pressed="' + (t[0] === tab) + '">' + t[1] + '<span>' + data.orders.filter(t[2]).length + '</span></button>'; }).join('');
    var list = matching();
    $('list').innerHTML = !list.length ? '<p class="empty">' + (!data.orders.length ? 'Orders will show up here as soon as someone buys.' : $('search').value.trim() ? 'No orders match that search.' : 'Nothing here right now.') + '</p>' :
      '<div class="head" aria-hidden="true"><span></span><span>Artwork</span><span>Customer</span><span class="n">Paid</span><span class="n">Profit</span><span>Status</span></div>' + list.slice(0, shown).map(function (o) {
        return '<button class="row" type="button" data-open="' + esc(o.id) + '">' + pic(o.items[0].artwork) +
          '<span><b>' + esc(title(o)) + '</b><small>' + esc(kind(o.items[0])) + ' · ' + day(o.date) + '</small></span>' +
          '<span><b>' + esc(o.customer) + '</b><small>' + esc(o.to ? [o.to.city, o.to.state].filter(Boolean).join(', ') : '') + '</small></span>' +
          '<span class="n">' + usd(o.paid) + '</span><span class="n">' + (o.profit == null ? '–' : usd(o.profit)) + '</span>' + status(o) + '</button>';
      }).join('');
    $('more').hidden = list.length <= shown;
  }

  function drawMoney() {
    var p = $('period').value, now = new Date(), all = real();
    var from = p === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1).getTime() : p === '30' ? Date.now() - 30 * DAY : p === 'year' ? new Date(now.getFullYear(), 0, 1).getTime() : 0;
    var l = all.filter(function (o) { return o.date >= from; });
    var add = function (f) { return l.reduce(function (n, o) { return n + (f(o) || 0); }, 0); };
    var known = l.filter(function (o) { return o.profit != null; }), missing = l.length - known.length;
    var profit = known.reduce(function (n, o) { return n + o.profit; }, 0), refunds = add(function (o) { return o.refunded; });
    var line = function (a, b) { return '<p><span>' + a + '</span><span>' + b + '</span></p>'; };
    $('money').innerHTML = '<p class="big' + (profit < 0 ? ' minus' : '') + '"><b>' + usd(profit) + '</b>profit' + (missing ? '<small>' + (missing === 1 ? '1 order isn’t' : missing + ' orders aren’t') + ' counted: the cost isn’t known.</small>' : '') + '</p>' +
      line(l.length + (l.length === 1 ? ' order' : ' orders'), usd(add(function (o) { return o.paid; }))) + (refunds ? line('Refunds', usd(-refunds)) : '') +
      line('Printing and shipping', usd(-add(function (o) { return o.cost; }))) + line('Card fees', usd(-add(function (o) { return o.fee; })));

    var months = [];
    for (var i = 5; i >= 0; i--) { var m = new Date(now.getFullYear(), now.getMonth() - i, 1), n = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      months.push([m.toLocaleDateString('en-US', { month: 'short' }), all.filter(function (o) { return o.date >= m && o.date < n; }).reduce(function (s, o) { return s + o.paid - o.refunded; }, 0)]); }
    var top = Math.max.apply(null, months.map(function (m) { return m[1]; }).concat(1));
    $('months').innerHTML = months.map(function (m) { return '<div>' + (m[1] ? usd(Math.round(m[1])) : '') + '<i style="height:' + (m[1] / top * 66).toFixed(1) + '%"></i>' + m[0] + '</div>'; }).join('');

    var sold = {};
    l.forEach(function (o) { if (!/refunded|cancelled/.test(o.state)) o.items.forEach(function (i) { sold[i.artwork] = (sold[i.artwork] || 0) + i.qty; }); });
    $('best').innerHTML = Object.keys(sold).sort(function (a, b) { return sold[b] - sold[a]; }).slice(0, 4).map(function (t) { return '<li>' + pic(t) + '<b style="font-weight:500">' + esc(t) + '</b><span>' + sold[t] + ' sold</span></li>'; }).join('') || '<li style="display:block;color:var(--muted)">No sales in this period.</li>';
  }

  /* ---------- one order ---------- */
  function open(id) {
    var o = data.orders.filter(function (x) { return x.id === id; })[0]; if (!o) return;
    var at = { printing: 1, unknown: 1, shipped: 2, delivered: 3 }[o.state], t = o.to;
    var line = function (a, b) { return '<p><span>' + a + '</span><span>' + b + '</span></p>'; };
    var mail = 'mailto:' + encodeURIComponent(o.email) + '?subject=' + encodeURIComponent('Your Art by Avigail order: ' + title(o));
    $('order').innerHTML = '<div class="pad"><button class="x" type="button" aria-label="Close">×</button>' +
      '<h2 id="o-title">' + esc(o.customer || 'Order') + '</h2><p class="when">' + day(o.date, true) + ' · ' + (o.printer ? 'FinerWorks ' : 'Order ') + esc(o.number) + '</p>' +
      o.items.map(function (i) { return '<div class="it">' + pic(i.artwork) + '<div><b>' + esc(i.artwork) + '</b><small>' + esc(kind(i)) + '</small></div></div>'; }).join('') +
      (at ? '<ol class="steps">' + ['Paid', 'Printing', 'On the way', 'Delivered'].map(function (s, n) { return '<li' + (n <= at ? ' class="on"' : '') + '>' + s + '</li>'; }).join('') + '</ol>' : '<p>' + status(o) + '</p>') +
      o.flags.map(function (f) { return '<p class="warn"><b style="font-weight:600">' + esc(f.title) + '.</b> ' + esc(f.text) + '</p>'; }).join('') +
      o.tracking.map(function (s) { return '<div class="do">' + (s.url ? '<a class="btn" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">Track package</a>' : '') + '<button class="btn quiet" type="button" data-copy="' + esc(s.number) + '">Copy tracking number</button></div>'; }).join('') +
      '<h3>Ship to</h3>' + (t ? '<address>' + [t.name, t.line1, t.line2, [t.city, [t.state, t.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '), t.country === 'CA' ? 'Canada' : ''].filter(Boolean).map(esc).join('<br>') + '</address><div class="do"><button class="btn quiet" type="button" data-copy="' + esc([t.name, t.line1, t.line2, t.city + ', ' + t.state + ' ' + t.zip].filter(Boolean).join('\n')) + '">Copy address</button>' : '<p>No address was collected.</p><div class="do">') +
      (o.email ? '<a class="btn quiet" href="' + esc(mail) + '">Email customer</a>' : '') + '</div>' + (o.email || o.phone ? '<p style="margin:12px 0 0;color:var(--muted);overflow-wrap:anywhere">' + esc([o.email, o.phone].filter(Boolean).join(' · ')) + '</p>' : '') +
      changes(o) +
      '<h3>Money</h3><div class="sum">' + line('Customer paid', usd(o.paid)) + (o.refunded ? line('Refunded', usd(-o.refunded)) : '') + (o.original ? '' : line('Printing and shipping', o.cost == null ? 'Not known' : usd(-o.cost))) + line('Card fee', o.fee == null ? 'Not known' : usd(-o.fee)) + line('Profit', o.profit == null ? '–' : usd(o.profit)) + '</div>' + (o.original ? '<p style="margin:8px 0 0;color:var(--muted);font-size:.92rem">Doesn’t include what you spend to ship it.</p>' : '') +
      '<h3>Emails to the customer</h3><ul class="mail"><li>Thank you: ' + (o.thanked ? 'sent' : 'not sent') + '</li>' + (o.printer ? '<li>On its way: ' + (o.shippedEmail ? 'sent' : /printing|unknown/.test(o.state) ? 'goes out when it ships' : 'not sent') + '</li>' : '') + '</ul>' +
      '<div class="do" style="margin-top:28px"><a class="btn quiet" href="https://dashboard.stripe.com/payments/' + esc(o.id) + '" target="_blank" rel="noopener noreferrer">Open in Stripe</a>' + (o.printer ? '<a class="btn quiet" href="https://account.finerworks.com/orders" target="_blank" rel="noopener noreferrer">Open FinerWorks</a>' : '') + '</div></div>';
    if (!$('order').open) $('order').showModal(); $('order').scrollTop = 0;
  }
  // Hold, cancel or re-address a print. The server checks with FinerWorks before doing anything.
  function changes(o) {
    if (o.state === 'cancelling') return '<h3>Change this print</h3><p class="small">FinerWorks was asked to cancel this print. Their team still has to confirm it, so watch for their email before you refund the customer or order again.</p>';
    var can = o.can || [], has = function (x) { return can.indexOf(x) >= 0; }; if (!can.length) return '';
    var again = o.state === 'cancelled' || o.state === 'failed', t = o.to || {};
    var btn = function (a, label) { return '<button class="btn quiet" type="button" data-change="' + a + '" data-id="' + esc(o.id) + '">' + label + '</button>'; };
    var input = function (n, label, v) { return '<label>' + label + '<input name="' + n + '" value="' + esc(v) + '" autocomplete="off"></label>'; };
    return '<h3>Change this print</h3><p class="small">' + (again ? 'Sending it places a new FinerWorks order.' : 'Only works until printing starts. Cancelling sends FinerWorks a request that their team confirms, and they may charge a fee more than 24 hours after the order. It doesn’t refund the customer. To correct an address, cancel first, then send the print again once it’s confirmed.') + '</p>' +
      '<div class="do">' + (has('hold') ? btn('hold', 'Put on hold') : '') + (has('release') ? btn('release', 'Release hold') : '') + (has('cancel') ? btn('cancel', 'Cancel print') : '') + '</div>' +
      (has('address') ? '<details><summary>' + 'Send this print again' + '</summary><form class="fix" data-id="' + esc(o.id) + '">' +
        input('name', 'Full name', t.name) + input('line1', 'Street address', t.line1) + input('line2', 'Apartment, suite (optional)', t.line2) + input('city', 'City', t.city) + input('state', 'State or province (2 letters)', t.state) + input('postal_code', 'ZIP or postal code', t.zip) +
        '<input type="hidden" name="country" value="' + esc(t.country || 'US') + '">' + 
        '<button class="btn" type="submit">Send print</button></form></details>' : '') + '<p class="problem" id="change-problem" role="alert"></p>';
  }
  function change(b, body, done) {
    var all = $('order').querySelectorAll('[data-change],.fix button'), p = $('change-problem');
    all.forEach(function (x) { x.disabled = true; }); p.textContent = '';
    call(Object.assign({ do: 'change' }, body)).then(function () { return load(); }).then(function () { if (data) { open(body.id); toast(done); } })
      .catch(function (x) { if (x.code === 401) { $('order').close(); signin('Please sign in again.'); return; } all.forEach(function (y) { y.disabled = false; }); p.textContent = x.message; });
  }
  // Two presses for anything that can't be undone
  function sure(b, words) {
    if (b.dataset.sure) return true;
    var was = b.textContent; b.dataset.sure = 1; b.textContent = words;
    setTimeout(function () { if (!b.disabled) { delete b.dataset.sure; b.textContent = was; } }, 5000);
    return false;
  }
  document.addEventListener('submit', function (e) {
    if (e.target.className !== 'fix') return;
    e.preventDefault();
    var f = e.target, a = {}; Array.prototype.forEach.call(f.elements, function (x) { if (x.name) a[x.name] = x.value; });
    if (sure(f.querySelector('button'), 'Yes, send it')) change(f, { id: f.dataset.id, action: 'address', address: a }, 'Sent to FinerWorks');
  });
  function copy(b, t) { var was = b.textContent, say = function (x) { b.textContent = x; setTimeout(function () { b.textContent = was; }, 2000); }; navigator.clipboard.writeText(t).then(function () { say('Copied'); }, function () { say('Couldn’t copy'); }); }
  function download() {
    var q = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v) && isNaN(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var rows = [['Date', 'Order', 'Artwork', 'Customer', 'Email', 'Ship to', 'Paid', 'Refunded', 'Printing and shipping', 'Card fee', 'Profit', 'Status', 'Tracking']].concat(matching().map(function (o) {
      return [new Date(o.date).toLocaleDateString('en-CA'), o.number, o.items.map(function (i) { return i.artwork + ' ' + i.size + ' x' + i.qty; }).join('; '), o.customer, o.email, o.to ? [o.to.name, o.to.line1, o.to.line2, o.to.city, o.to.state, o.to.zip, o.to.country].filter(Boolean).join(', ') : '', o.paid, o.refunded, o.cost, o.fee, o.profit, NAMES[o.state], o.tracking.map(function (s) { return s.number; }).join(' ')];
    }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv' }));
    a.download = 'art-by-avigail-orders.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1e4);
  }

  /* ---------- clicks ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) { if (e.target === $('order')) $('order').close(); return; }
    var d = b.dataset;
    if (d.view) { view(d.view); $(d.view === 'ask' ? 'email' : 'user').focus(); }
    else if (d.open) open(d.open);
    else if (d.tab) { tab = d.tab; shown = PAGE; drawList(); $('tabs').querySelector('[data-tab=' + tab + ']').focus(); }
    else if (d.copy) copy(b, d.copy);
    else if (d.change) { if (d.change !== 'cancel' || sure(b, 'Yes, ask to cancel')) change(b, { id: d.id, action: d.change }, { hold: 'On hold', release: 'Released to print', cancel: 'Cancellation requested' }[d.change]); }
    else if (d.clear && !d.sure) { var was = b.textContent; d.sure = 1; b.textContent = d.flag === 'failed' ? 'Yes, I placed it myself' : 'Yes, I’m sure'; setTimeout(function () { if (!b.disabled) { delete d.sure; b.textContent = was; } }, 5000); }
    else if (d.clear) { b.disabled = true; call({ do: 'clear', id: d.clear, flag: d.flag }).then(function () { toast('Done'); return load(); }).catch(function (x) { b.disabled = false; if (x.code === 401) signin('Please sign in again.'); else toast(x.message); }); }
    else if (b.className === 'x') $('order').close();
    else if (b.id === 'more') { shown += PAGE; drawList(); }
    else if (b.id === 'export') download();
  });
  $('search').addEventListener('input', function () { shown = PAGE; drawList(); });
  $('period').addEventListener('change', drawMoney);

  /* ---------- start ---------- */
  var link = /^#([\w-]+\.[\w-]+)$/.exec(location.hash);
  if (link) {
    token = link[1];
    history.replaceState(null, '', location.pathname);
    call({ do: 'peek', token: token }).then(function (d) {
      view('choose'); $('choose-title').textContent = d.user ? 'Choose a new password' : 'Create your login';
      if (d.user) $('new-user').value = d.user;
      $(d.user ? 'new-password' : 'new-user').focus();
    }).catch(function (x) { view('ask', x.message); });
  } else load();
})();
